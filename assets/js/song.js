import { parseSectionTag } from "./lyrics.js";

export const FULL_SONG_BARS = 64;
const MIN_FULL_BARS = 64;
const SOFT_MAX_BARS = 96;
const HARD_MAX_BARS = 128;
const MAX_SONG_CHARS = 4000;
const MAX_LINES_PER_SECTION = 4;

const TAGGED_LINE = /^\[([^\]]*)\]$/;
const SECTION_WORD = /^(intro|verse|chorus|hook|refrain|bridge|breakdown|break|drop|pre[\s-]?chorus|post[\s-]?chorus|outro|instrumental|interlude|solo|build|tag)(\s*\d+)?\s*:?$/i;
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

  for (const rawLine of String(raw ?? "").replace(/\r\n?/g, "\n").split("\n")) {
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
      if (!tagText) continue;
      const tag = parseSectionTag(tagText);
      allTags.push(tag);
      if (tag.kind === "Instrumental") {
        wantsInstrumental = true;
      }
      pending = tag;
      continue;
    }
    if (!current) {
      current = {
        lines: [],
        hintKind: pending?.kind ?? null,
        tag: pending
      };
      if (pending?.kind === "Instrumental") wantsInstrumental = true;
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
        fp: fingerprint(lines)
      });
    }
  });
  const counts = new Map();
  for (const unit of units) counts.set(unit.fp, (counts.get(unit.fp) || 0) + 1);
  const unique = [];
  const seen = new Set();
  for (const unit of units) {
    if (seen.has(unit.fp)) continue;
    seen.add(unit.fp);
    unique.push(unit);
  }
  if (!unique.length) return null;

  const single = stanzas.length === 1;
  const hintedChorus =
    unique.find((unit) => unit.hintKind === "Chorus" || unit.hintKind === "Drop") ||
    unique.find((unit) => unit.hintKind === "Post-Chorus");
  let chorus = hintedChorus;
  if (!chorus && single) chorus = unique[0];
  if (!chorus) {
    chorus =
      unique.find((unit) => counts.get(unit.fp) >= 2 && unit !== unique[0]) ||
      unique.find((unit) => counts.get(unit.fp) >= 2) ||
      unique[1] ||
      unique[0];
  }
  const postChorus =
    unique.find((unit) => unit.hintKind === "Post-Chorus" && unit !== chorus) || null;
  const preChorus = unique.find((unit) => unit.hintKind === "Pre-Chorus" && unit !== chorus) || null;
  const outroStanza =
    unique.find((unit) => SUNG_OUTRO_KINDS.has(unit.hintKind) && unit !== chorus) || null;
  let bridge =
    unique.find(
      (unit) =>
        (unit.hintKind === "Bridge" || unit.hintKind === "Breakdown") &&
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

function buildSections(chosen, wantsInstrumental) {
  const { verses, preChorus, bridge, outroStanza } = chosen;
  const intro = { role: "Intro", unit: null };
  const outro = outroStanza
    ? { role: "Outro", unit: outroStanza }
    : { role: "Outro", unit: null };

  const cycleSections = (verse) => {
    const cycle = [{ role: "Verse", unit: verse }];
    if (preChorus) cycle.push({ role: "Pre-Chorus", unit: preChorus });
    cycle.push(...chorusBlock(chosen));
    return cycle;
  };

  const initialCycles = verses.length < 2 ? 2 : verses.length;
  const cyclesList = [];
  for (let index = 0; index < initialCycles; index += 1) {
    cyclesList.push(cycleSections(verses[index % verses.length]));
  }
  const bridgeSections = bridge
    ? [{ role: "Bridge", unit: bridge }, ...chorusBlock(chosen)]
    : [];

  const assemble = () => {
    const flatCycles = cyclesList.flat();
    if (!bridgeSections.length && flatCycles.length) {
      return [intro, ...flatCycles, outro];
    }
    return [intro, ...flatCycles, ...bridgeSections, outro];
  };
  const totalBars = (list) => list.reduce((sum, section) => sum + barsForSection(section), 0);

  let sections = assemble();
  let hasInstrumental = false;

  const finalCycleStart = () => {
    let chorus = -1;
    for (let i = sections.length - 1; i >= 0; i -= 1) {
      if (sections[i].role === "Chorus") {
        chorus = i;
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
  };

  const insertInstrumental = () => {
    let index = finalCycleStart();
    if (bridgeSections.length) {
      let chorus = -1;
      for (let i = sections.length - 1; i >= 0; i -= 1) {
        if (sections[i].role === "Chorus") {
          chorus = i;
          break;
        }
      }
      const bridge = sections.findIndex((section) => section.role === "Bridge");
      if (bridge >= 0 && chorus > bridge) index = chorus;
    }
    sections.splice(index, 0, { role: "Instrumental", unit: null });
    hasInstrumental = true;
  };

  if (wantsInstrumental) insertInstrumental();

  let guard = 0;
  let extraCycle = 0;
  while (totalBars(sections) < MIN_FULL_BARS && guard < 60) {
    guard += 1;
    const gap = MIN_FULL_BARS - totalBars(sections);
    if (!hasInstrumental && (wantsInstrumental || gap <= 12)) {
      insertInstrumental();
      continue;
    }
    const verse = verses[extraCycle % verses.length];
    extraCycle += 1;
    const cycle = cycleSections(verse);
    let insertAt = -1;
    if (bridgeSections.length) {
      insertAt = sections.findIndex((section) => section.role === "Bridge");
    } else {
      insertAt = sections.findIndex((section) => section.role === "Instrumental");
      if (insertAt < 0) insertAt = finalCycleStart();
    }
    if (insertAt < 0) insertAt = Math.max(0, sections.length - 1);
    sections.splice(insertAt, 0, ...cycle);
    if (extraCycle > 40) break;
  }

  if (totalBars(sections) > SOFT_MAX_BARS && hasInstrumental) {
    const index = sections.findIndex((section) => section.role === "Instrumental");
    if (index >= 0) {
      sections.splice(index, 1);
      hasInstrumental = false;
    }
  }
  if (totalBars(sections) > HARD_MAX_BARS) {
    for (let i = sections.length - 1; i >= 0 && totalBars(sections) > HARD_MAX_BARS; i -= 1) {
      const section = sections[i];
      if (section.role === "Pre-Chorus" || section.role === "Instrumental") {
        sections.splice(i, 1);
      }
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

function fitBudget(outline, suffixFor) {
  const text = render(outline, suffixFor);
  if (text.length <= MAX_SONG_CHARS) return outline;
  const allLines = outline.flatMap((section) => section.lines || []);
  if (!allLines.length) return outline;
  const skeleton = render(
    outline.map((section) => ({
      ...section,
      lines: (section.lines || []).map(() => "")
    })),
    suffixFor
  ).length;
  const available = Math.max(40, MAX_SONG_CHARS - skeleton - 16);
  const maxLine = Math.max(12, Math.floor(available / Math.max(1, allLines.length)));
  for (const section of outline) {
    if (!section.lines || !section.lines.length) continue;
    section.lines = section.lines.map((line) => {
      if (line.length <= maxLine) return line;
      const cut = line.slice(0, maxLine);
      const space = cut.lastIndexOf(" ");
      const trimmed = (space > maxLine * 0.5 ? cut.slice(0, space) : cut).trim();
      return trimmed || line.slice(0, maxLine).trim();
    });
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
