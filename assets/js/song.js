import { parseSectionTag } from "./lyrics.js";

export const FULL_SONG_BARS = 64;
const MIN_FULL_BARS = 64;
const SOFT_MAX_BARS = 96;
const HARD_MAX_BARS = 128;
const MAX_SONG_CHARS = 4000;
const MAX_LINES_PER_SECTION = 4;

const TAGGED_LINE = /^\[([^\]]*)\]$/;
const SECTION_WORD = /^(intro|verse|chorus|hook|refrain|bridge|breakdown|break|drop|pre[\s-]?chorus|post[\s-]?chorus|outro|instrumental|interlude|solo|build|tag)(\s*\d+)?\s*:?$/i;
const CHORUS_HINTS = ["Chorus", "Drop"];
const CHORUS_KINDS = new Set(["Chorus", "Post-Chorus", "Drop"]);
const SUNG_OUTRO_KINDS = new Set(["Outro"]);
const INSTRUMENTAL_KINDS = new Set(["Intro", "Instrumental"]);

function hasMeta(tag) {
  if (!tag) return false;
  return Boolean(
    (Array.isArray(tag.styles) && tag.styles.length) ||
      tag.tempo ||
      (tag.tempoMultiplier && tag.tempoMultiplier !== 1)
  );
}

function metaOf(tag) {
  if (!tag) return null;
  return {
    styles: Array.isArray(tag.styles) ? tag.styles.slice() : [],
    tempo: tag.tempo ?? null,
    mult: tag.tempoMultiplier ?? 1
  };
}

function suffixOf(meta) {
  if (!meta) return "";
  const chunks = Array.isArray(meta.styles) ? meta.styles.slice() : [];
  if (meta.tempo) {
    if (chunks.length) chunks[chunks.length - 1] = `${chunks[chunks.length - 1]} @${meta.tempo}`;
    else chunks.push(`@${meta.tempo}`);
  }
  if (meta.mult === 0.5) chunks.push("half-time");
  else if (meta.mult === 2) chunks.push("double-time");
  return chunks.join(", ");
}

function parseInput(raw) {
  const stanzas = [];
  const allTags = [];
  let pending = null;
  let current = null;
  let wantsInstrumental = false;
  let sawLyric = false;

  const finish = () => {
    if (current && current.lines.length) stanzas.push(current);
    current = null;
  };

  const source = String(raw ?? "")
    .replace(/^\uFEFF/, "")
    .replace(/\r\n?/g, "\n");
  for (const rawLine of source.split("\n")) {
    const line = rawLine.trim();
    if (!line) {
      finish();
      continue;
    }
    let tagText = null;
    const bracket = line.match(TAGGED_LINE);
    if (bracket) tagText = bracket[1].trim();
    else if (SECTION_WORD.test(line)) tagText = line.replace(/:$/, "");
    if (tagText !== null) {
      finish();
      if (pending && INSTRUMENTAL_KINDS.has(pending.kind)) wantsInstrumental = true;
      if (!tagText) {
        pending = null;
        continue;
      }
      const tag = parseSectionTag(tagText);
      allTags.push(tag);
      if (INSTRUMENTAL_KINDS.has(tag.kind)) wantsInstrumental = true;
      pending = tag;
      continue;
    }
    if (!current) {
      current = {
        lines: [],
        hintKind: pending?.kind ?? null,
        tag: pending
      };
      if (pending && INSTRUMENTAL_KINDS.has(pending.kind)) wantsInstrumental = true;
      pending = null;
    }
    current.lines.push(line);
    sawLyric = true;
  }
  finish();
  return { stanzas, allTags, wantsInstrumental, sawLyric };
}

function fingerprint(lines) {
  return lines
    .map((line) =>
      line
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, " ")
        .trim()
    )
    .join("|");
}

function chunkLines(lines) {
  if (lines.length <= MAX_LINES_PER_SECTION + 2) return [lines.slice()];
  const count = Math.ceil(lines.length / MAX_LINES_PER_SECTION);
  const base = Math.floor(lines.length / count);
  const extra = lines.length % count;
  const chunks = [];
  let cursor = 0;
  for (let index = 0; index < count; index += 1) {
    const take = base + (index < extra ? 1 : 0);
    chunks.push(lines.slice(cursor, cursor + take));
    cursor += take;
  }
  return chunks;
}

function sectionBars(lines) {
  if (!lines || !lines.length) return 0;
  return Math.max(4, Math.ceil((lines.length * 2) / 4) * 4);
}

function roleDefaultBars(role) {
  if (role === "Instrumental") return 8;
  return 4;
}

function barsForSection(section) {
  const lines = section.lines || section.unit?.lines;
  if (lines && lines.length) return sectionBars(lines);
  return roleDefaultBars(section.role);
}

function classifyStanzas(stanzas) {
  const units = [];
  stanzas.forEach((stanza, source) => {
    for (const lines of chunkLines(stanza.lines)) {
      units.push({
        lines,
        hintKind: stanza.hintKind,
        tag: stanza.tag,
        source,
        fp: fingerprint(lines),
        hints: new Set(stanza.hintKind ? [stanza.hintKind] : [])
      });
    }
  });
  if (!units.length) return null;

  const byFp = new Map();
  for (const unit of units) {
    if (!byFp.has(unit.fp)) byFp.set(unit.fp, []);
    byFp.get(unit.fp).push(unit);
  }
  const counts = new Map([...byFp].map(([fp, list]) => [fp, list.length]));
  const unique = [];
  const seen = new Set();
  for (const unit of units) {
    if (seen.has(unit.fp)) continue;
    seen.add(unit.fp);
    const hints = new Set();
    for (const match of byFp.get(unit.fp) || []) {
      for (const hint of match.hints || []) hints.add(hint);
    }
    unique.push({ ...unit, hints });
  }
  const hasHint = (unit, kinds) => kinds.some((kind) => unit.hints?.has(kind) || unit.hintKind === kind);

  const single = stanzas.length === 1;
  let chorus =
    unique.find((unit) => hasHint(unit, CHORUS_HINTS)) ||
    unique.find((unit) => hasHint(unit, ["Post-Chorus"]));
  if (!chorus && single) chorus = unique[0];
  if (!chorus) {
    chorus =
      unique.find((unit) => counts.get(unit.fp) >= 2 && unit !== unique[0]) ||
      unique.find((unit) => counts.get(unit.fp) >= 2) ||
      unique[1] ||
      unique[0];
  }
  const postChorus =
    unique.find((unit) => hasHint(unit, ["Post-Chorus"]) && unit !== chorus) || null;
  const preChorus =
    unique.find((unit) => hasHint(unit, ["Pre-Chorus"]) && unit !== chorus) || null;
  const outroStanza =
    unique.find((unit) => hasHint(unit, [...SUNG_OUTRO_KINDS]) && unit !== chorus) || null;
  let bridge =
    unique.find(
      (unit) =>
        hasHint(unit, ["Bridge", "Breakdown"]) &&
        unit !== chorus &&
        unit !== preChorus &&
        unit !== postChorus &&
        unit !== outroStanza
    ) || null;

  const excluded = new Set([chorus, postChorus, preChorus, bridge, outroStanza].filter(Boolean));
  let verses = unique.filter((unit) => !excluded.has(unit));
  if (!bridge && stanzas.length >= 2 && verses.length >= 3) {
    bridge = verses.pop();
  }
  if (single && unique.length > 1) {
    verses = unique.filter((unit) => unit !== outroStanza && unit !== preChorus);
    if (!verses.includes(chorus)) verses.unshift(chorus);
  }
  if (!verses.length) verses = [chorus];
  return { chorus, postChorus, preChorus, bridge, verses, outroStanza };
}

function chorusBlock(chosen) {
  const block = [{ role: "Chorus", unit: chosen.chorus }];
  if (chosen.postChorus) block.push({ role: "Post-Chorus", unit: chosen.postChorus });
  return block;
}

function cycleSections(verse, chosen) {
  const cycle = [{ role: "Verse", unit: verse }];
  if (chosen.preChorus) cycle.push({ role: "Pre-Chorus", unit: chosen.preChorus });
  cycle.push(...chorusBlock(chosen));
  return cycle;
}

function totalBars(sections) {
  return sections.reduce((sum, section) => sum + barsForSection(section), 0);
}

function finalCycleStart(sections) {
  let chorus = -1;
  for (let index = sections.length - 1; index >= 0; index -= 1) {
    if (sections[index].role === "Chorus") {
      chorus = index;
      break;
    }
  }
  if (chorus < 0) return Math.max(0, sections.length - 1);
  let start = chorus;
  while (start > 0) {
    const previous = sections[start - 1].role;
    if (previous === "Pre-Chorus" || previous === "Verse") start -= 1;
    else break;
  }
  return start;
}

function instrumentalIndex(sections, hasBridgeBlock) {
  if (hasBridgeBlock) {
    let chorus = -1;
    for (let index = sections.length - 1; index >= 0; index -= 1) {
      if (sections[index].role === "Chorus") {
        chorus = index;
        break;
      }
    }
    const bridge = sections.findIndex((section) => section.role === "Bridge");
    if (bridge >= 0 && chorus > bridge) return chorus;
  }
  return finalCycleStart(sections);
}

function buildSections(chosen, wantsInstrumental) {
  const { verses, bridge, outroStanza } = chosen;
  const intro = { role: "Intro", unit: null };
  const outro = outroStanza ? { role: "Outro", unit: outroStanza } : { role: "Outro", unit: null };
  const initialCycles = verses.length < 2 ? 2 : verses.length;
  const cycles = [];
  for (let index = 0; index < initialCycles; index += 1) {
    cycles.push(cycleSections(verses[index % verses.length], chosen));
  }
  const bridgeSections = bridge
    ? [{ role: "Bridge", unit: bridge }, ...chorusBlock(chosen)]
    : [];
  const assemble = (list) =>
    bridgeSections.length
      ? [intro, ...list.flat(), ...bridgeSections, outro]
      : [intro, ...list.flat(), outro];

  let sections = assemble(cycles);
  let hasInstrumental = false;

  const insertInstrumental = () => {
    const index = instrumentalIndex(sections, bridgeSections.length > 0);
    sections.splice(index, 0, { role: "Instrumental", unit: null });
    hasInstrumental = true;
  };

  if (wantsInstrumental) insertInstrumental();

  let guard = 0;
  let extraCycle = 0;
  while (totalBars(sections) < MIN_FULL_BARS && guard < 80) {
    guard += 1;
    const gap = MIN_FULL_BARS - totalBars(sections);
    if (!hasInstrumental && (wantsInstrumental || gap <= 12)) {
      insertInstrumental();
      continue;
    }
    const verse = verses[extraCycle % verses.length];
    extraCycle += 1;
    const cycle = cycleSections(verse, chosen).map((section) => ({ ...section, extra: true }));
    let insertAt;
    if (bridgeSections.length) {
      insertAt = sections.findIndex((section) => section.role === "Bridge");
    } else {
      insertAt = sections.findIndex((section) => section.role === "Instrumental");
      if (insertAt < 0) insertAt = finalCycleStart(sections);
    }
    if (insertAt < 0) insertAt = Math.max(0, sections.length - 1);
    sections.splice(insertAt, 0, ...cycle);
  }

  if (totalBars(sections) > SOFT_MAX_BARS && hasInstrumental) {
    const index = sections.findIndex((section) => section.role === "Instrumental");
    if (index >= 0) {
      sections.splice(index, 1);
      hasInstrumental = false;
    }
  }
  while (totalBars(sections) > SOFT_MAX_BARS) {
    const index = sections.findIndex((section) => section.extra);
    if (index < 0) break;
    sections.splice(index, 1);
  }
  if (totalBars(sections) > HARD_MAX_BARS) {
    for (let index = sections.length - 1; index >= 0 && totalBars(sections) > HARD_MAX_BARS; index -= 1) {
      if (sections[index].role === "Pre-Chorus" || sections[index].role === "Instrumental") {
        sections.splice(index, 1);
      }
    }
    while (totalBars(sections) > HARD_MAX_BARS) {
      const index = sections.findIndex(
        (section, at) =>
          at > 0 &&
          at < sections.length - 1 &&
          (section.role === "Verse" || section.role === "Bridge")
      );
      if (index < 0) break;
      sections.splice(index, 1);
    }
  }
  return sections;
}

function resolveSuffix(section, chosen, globalMeta, roleHints) {
  const unit = section.unit;
  if (unit?.tag && hasMeta(unit.tag)) return suffixOf(metaOf(unit.tag));
  const key = section.role;
  if (roleHints[key]) return suffixOf(roleHints[key]);
  const unitKind = unit?.hintKind;
  if (unitKind && roleHints[unitKind]) return suffixOf(roleHints[unitKind]);
  if (key === "Post-Chorus" && roleHints.Chorus) return suffixOf(roleHints.Chorus);
  if (key === "Pre-Chorus" && roleHints["Pre-Chorus"]) return suffixOf(roleHints["Pre-Chorus"]);
  return suffixOf(globalMeta);
}

function joinTag(role, suffix) {
  return suffix ? `[${role}: ${suffix}]` : `[${role}]`;
}

function render(outline, suffixFor) {
  return outline
    .map((section) => {
      const tag = joinTag(section.role, suffixFor(section));
      if (!section.lines || !section.lines.length) return tag;
      return `${tag}\n${section.lines.join("\n")}`;
    })
    .join("\n\n");
}

function trimLine(line, maxLine) {
  if (line.length <= maxLine) return line;
  const cut = line.slice(0, maxLine);
  const space = cut.lastIndexOf(" ");
  const trimmed = (space > maxLine * 0.5 ? cut.slice(0, space) : cut).trim();
  return trimmed || line.slice(0, maxLine).trim();
}

function fitBudget(outline, suffixFor) {
  if (render(outline, suffixFor).length <= MAX_SONG_CHARS) return outline;
  const original = new Map(outline.map((section) => [section, (section.lines || []).slice()]));
  const lineCount = [...original.values()].reduce((sum, lines) => sum + lines.length, 0);
  if (!lineCount) return outline;
  const skeleton = render(
    outline.map((section) => ({
      ...section,
      lines: (section.lines || []).map(() => "")
    })),
    suffixFor
  ).length;
  const available = Math.max(40, MAX_SONG_CHARS - skeleton - 16);
  let maxLine = Math.max(12, Math.floor(available / lineCount));
  for (let pass = 0; pass < 6; pass += 1) {
    for (const section of outline) {
      const lines = original.get(section);
      if (!lines || !lines.length) continue;
      section.lines = lines.map((line) => trimLine(line, maxLine));
    }
    if (render(outline, suffixFor).length <= MAX_SONG_CHARS) return outline;
    maxLine = Math.max(4, Math.floor(maxLine * 0.82));
  }
  let excess = render(outline, suffixFor).length - MAX_SONG_CHARS;
  for (let index = outline.length - 1; index >= 0 && excess > 0; index -= 1) {
    const section = outline[index];
    while (section.lines?.length && excess > 0) {
      const line = section.lines[section.lines.length - 1];
      if (line.length > 4) {
        const target = Math.max(4, line.length - excess);
        const replacement = trimLine(line, target);
        excess -= line.length - replacement.length;
        section.lines[section.lines.length - 1] = replacement;
      } else {
        section.lines.pop();
        excess -= 1;
      }
    }
  }
  return outline;
}

function planSong(input) {
  const raw = String(input ?? "");
  if (!raw.trim()) return null;
  const parsed = parseInput(raw);
  if (!parsed.stanzas.length || !parsed.sawLyric) return null;

  const globalMeta = parsed.allTags.map(metaOf).find((meta) => meta && suffixOf(meta)) || null;
  const roleHints = {};
  for (const tag of parsed.allTags) {
    const meta = metaOf(tag);
    if (!meta || !suffixOf(meta)) continue;
    const keys = new Set([tag.kind, tag.name]);
    if (CHORUS_KINDS.has(tag.kind)) keys.add("Chorus");
    if (INSTRUMENTAL_KINDS.has(tag.kind)) {
      keys.add("Instrumental");
      keys.add("Intro");
    }
    for (const key of keys) {
      if (key && !roleHints[key]) roleHints[key] = meta;
    }
  }

  const chosen = classifyStanzas(parsed.stanzas);
  if (!chosen) return null;
  const outline = buildSections(chosen, parsed.wantsInstrumental).map((section) => ({
    role: section.role,
    lines: section.unit ? section.unit.lines.slice() : [],
    unit: section.unit
  }));
  const suffixFor = (section) => resolveSuffix(section, chosen, globalMeta, roleHints);
  fitBudget(outline, suffixFor);
  const text = render(outline, suffixFor);
  if (!text.trim()) return null;
  const bars = Math.min(
    HARD_MAX_BARS,
    outline.reduce((sum, section) => sum + barsForSection(section), 0)
  );
  const lines = outline.reduce((sum, section) => sum + section.lines.length, 0);
  return { text, sections: outline.length, lines, bars, outline };
}

export function expandToFullSong(input) {
  return planSong(input)?.text || "";
}

export function fullSongSummary(input) {
  const plan = planSong(input);
  if (!plan) return { text: "", sections: 0, lines: 0, bars: FULL_SONG_BARS };
  return { text: plan.text, sections: plan.sections, lines: plan.lines, bars: plan.bars };
}
