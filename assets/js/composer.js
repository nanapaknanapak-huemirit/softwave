import { Rng, hashString, normalizeSeed } from "./seed.js";
import {
  SCALES,
  SCALE_LABELS,
  chordMidi,
  chordPitchClasses,
  fitVoicing,
  nearestScalePitch,
  scaleDegree,
  stepScalePitch
} from "./theory.js";
import { NOTE_NAMES, clamp } from "./util.js";
import { PRESETS, blendPresets, getPreset, makeTitle, resolveGenreName } from "./presets.js";
import {
  analyzeLyrics,
  buildLyricRhythm,
  classifySectionName,
  melodyFingerprint,
  planLyricPhrases
} from "./lyrics.js";
import { normalizeVoiceSettings } from "./voice.js";
import { fitWordsToMelody } from "./melody.js";

export const PART_ORDER = ["pad", "chords", "bass", "arp", "melody", "vocals", "harmony", "drums"];

export const PART_LABELS = {
  pad: "Pad",
  chords: "Chords",
  bass: "Bass",
  arp: "Arp",
  melody: "Melody",
  vocals: "Vocals",
  harmony: "Harmony",
  drums: "Drums"
};

export const PART_COLORS = {
  pad: "#8f79c6",
  chords: "#8f7c2f",
  bass: "#2f6c91",
  arp: "#2f7a63",
  melody: "#a24e32",
  vocals: "#9b5f9e",
  harmony: "#c08ac7",
  drums: "#a86b1f"
};

const LYRIC_LOW = 55;
const LYRIC_HIGH = 80;

const LYRIC_CONTOURS = [
  [0, 1, 2, 3, 2, 1, 0],
  [4, 3, 2, 1, 0, 1, 2],
  [1, 2, 3, 2, 1, 2, 3],
  [0, 2, 1, 3, 2, 4, 3],
  [2, 1, 3, 2, 4, 3, 2]
];

export function activeParts(arrangement) {
  return PART_ORDER.filter((part) => {
    if (part !== "vocals" && part !== "harmony") return true;
    return arrangement?.mode === "lyrics";
  });
}

export function mixerParts() {
  return PART_ORDER;
}

export function inactiveMixParts(arrangement) {
  const parts = arrangement?.parts;
  if (!parts) return ["vocals", "harmony"];
  return ["vocals", "harmony"].filter((part) => !parts[part]?.length);
}

export function hasLeadVocal(arrangement) {
  if (!arrangement || arrangement.mode !== "lyrics") return false;
  if (!arrangement.parts?.vocals?.length) return false;
  const voice = arrangement.voice?.voice;
  return voice === "female" || voice === "male" || voice === "choir";
}

function isStrongBeat(beat) {
  const rounded = Math.round(beat);
  return Math.abs(beat - rounded) < 1e-6 && rounded % 2 === 0;
}

function nearestChordMidi(midi, rootMidi, scaleName, degree, low, high, options = {}) {
  const classes = chordPitchClasses(rootMidi, scaleName, degree, 4);
  const center = Math.round(midi);
  const origin = Number.isFinite(options.origin) ? options.origin : null;
  const direction = Math.sign(options.direction || 0);
  let best = null;
  let bestDistance = Infinity;
  let fallback = clamp(center, low, high);
  let fallbackDistance = Infinity;
  for (let candidate = center - 12; candidate <= center + 12; candidate += 1) {
    if (candidate < low || candidate > high) continue;
    if (!classes.has(((candidate % 12) + 12) % 12)) continue;
    const distance = Math.abs(candidate - midi);
    if (distance < fallbackDistance) {
      fallback = candidate;
      fallbackDistance = distance;
    }
    if (direction > 0 && origin !== null && candidate <= origin) continue;
    if (direction < 0 && origin !== null && candidate >= origin) continue;
    if (distance < bestDistance) {
      best = candidate;
      bestDistance = distance;
    }
  }
  return best ?? fallback;
}

export function applyMelodyEdits(
  notes,
  edits,
  rootMidi,
  scaleName,
  low = 55,
  high = 88,
  harmony = null
) {
  if (!Array.isArray(notes) || !notes.length) return [];
  if (!Array.isArray(edits) || !edits.length) return notes;
  return notes.map((note, index) => {
    const editIndex = Number.isInteger(note.melodyIndex) ? note.melodyIndex : index;
    const steps = Math.round(Number(edits[editIndex]) || 0);
    if (!steps) return note;
    let midi = stepScalePitch(note.midi, rootMidi, scaleName, steps, low, high);
    if (harmony?.enabled && harmony.chordAt && isStrongBeat(note.beat)) {
      const bar = Math.floor(note.beat / harmony.beatsPerBar + 1e-9);
      const degree = harmony.chordAt(bar);
      midi = nearestChordMidi(midi, rootMidi, scaleName, degree, low, high, {
        origin: note.midi,
        direction: steps
      });
    }
    return { ...note, midi };
  });
}

function sectionForBeat(sections, beat, beatsPerBar) {
  let cursor = 0;
  for (const section of sections) {
    const end = (cursor + section.bars) * beatsPerBar;
    if (beat < end - 1e-9) return section;
    cursor += section.bars;
  }
  return sections[sections.length - 1] || null;
}

function harmonizeMelody(notes, rootMidi, scaleName, beatsPerBar, chordAt, low = 55, high = 88) {
  return notes.map((note) => {
    if (!isStrongBeat(note.beat)) return note;
    const bar = Math.floor(note.beat / beatsPerBar + 1e-9);
    const degree = chordAt(bar);
    const midi = nearestChordMidi(note.midi, rootMidi, scaleName, degree, low, high);
    return midi === note.midi ? note : { ...note, midi };
  });
}

function harmonyMidiFor(note, rootMidi, scaleName, beatsPerBar, chordAt) {
  const bar = Math.floor(note.beat / beatsPerBar + 1e-9);
  const degree = chordAt(bar);
  const classes = chordPitchClasses(rootMidi, scaleName, degree, 4);
  const strong = isStrongBeat(note.beat);
  for (const interval of [3, 4, 8, 9, 12]) {
    const midi = note.midi - interval;
    if (midi < 40 || midi > 76) continue;
    const pitch = ((midi % 12) + 12) % 12;
    const chordTone = classes.has(pitch);
    if (strong && !chordTone) continue;
    const diatonic = Math.abs(nearestScalePitch(midi, rootMidi, scaleName) - midi) < 1e-9;
    if (!chordTone && !diatonic) continue;
    return midi;
  }
  return nearestChordMidi(note.midi - 5, rootMidi, scaleName, degree, 40, Math.min(76, note.midi - 1), {
    origin: note.midi,
    direction: -1
  });
}

function groupVocalPhrases(part, notes) {
  const phrases = [];
  let current = null;
  for (const note of notes) {
    const lastEnd = current ? current.lastEnd : -Infinity;
    const startsNew =
      !current || note.lineIndex !== current.lineIndex || note.beat - lastEnd > 1;
    if (startsNew) {
      current = {
        id: `${part}:${phrases.length}`,
        part,
        lineIndex: note.lineIndex,
        notes: [],
        startBeat: note.beat,
        endBeat: note.beat,
        lastEnd: note.beat
      };
      phrases.push(current);
    }
    const hash = hashString(`${part}|${note.midi}|${note.beat}`);
    note.humanizeMs = ((hash & 0xffff) / 0xffff - 0.5) * 16;
    note.driftCents = (((hash >>> 16) & 0xffff) / 0xffff - 0.5) * 10;
    note.phraseId = current.id;
    note.phraseIndex = current.notes.length;
    current.notes.push(note);
    current.endBeat = Math.max(current.endBeat, note.beat + note.dur);
    current.lastEnd = note.beat + note.dur;
  }
  return phrases;
}

const DRUM_TYPES = ["kick", "snare", "hat", "clap", "perc", "tom", "crash"];

const MELODY_RHYTHMS = [
  [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5],
  [0, 1, 1.5, 2.5, 3],
  [0, 0.75, 1.5, 2, 3, 3.5],
  [0, 0.5, 1.5, 2, 3],
  [0, 1, 2, 2.5, 3, 3.5],
  [0, 0.5, 1, 2, 2.5, 3],
  [0, 1.5, 2.5, 3],
  [0, 1, 2, 3]
];

export function normalizeBars(bars) {
  const value = Number(bars);
  if (!Number.isFinite(value)) return 32;
  return clamp(Math.round(value / 4) * 4, 8, 128);
}

export function planSections(totalBars) {
  const bars = normalizeBars(totalBars);
  if (bars <= 8) {
    const half = bars / 2;
    return [
      { name: "A", bars: half, intensity: intensityFor("A") },
      { name: "B", bars: half, intensity: intensityFor("B") }
    ];
  }

  const intro = bars >= 16 ? 4 : 2;
  const outro = bars >= 16 ? 4 : 2;
  let middle = bars - intro - outro;
  const names = ["A", "B", "A2", "B2", "A3", "B3"];
  const chunk = middle >= 16 && middle % 8 === 0 ? 8 : 4;
  const sections = [];
  let index = 0;

  while (middle > 0) {
    const length = Math.min(chunk, middle);
    const name = names[index % names.length];
    sections.push({ name, bars: length, intensity: intensityFor(name) });
    middle -= length;
    index += 1;
  }

  return [
    { name: "Intro", bars: intro, intensity: intensityFor("Intro") },
    ...sections,
    { name: "Outro", bars: outro, intensity: intensityFor("Outro") }
  ];
}

export function normalizeMedleyIds(medley, max = 15) {
  const ids = [];
  for (const value of Array.isArray(medley) ? medley : []) {
    const id = String(value ?? "");
    if (!Object.prototype.hasOwnProperty.call(PRESETS, id)) continue;
    if (ids.includes(id) || ids.length >= max) continue;
    ids.push(id);
  }
  return ids;
}

export function planMedleySections(totalBars, medley) {
  const ids = normalizeMedleyIds(medley);
  const anchorId = ids[0] || "lofi";
  if (ids.length < 2) {
    return planSections(totalBars).map((section) => ({ ...section, genreId: anchorId }));
  }

  const minimum = 8 + ids.length * 8;
  const requested = normalizeBars(totalBars);
  const bars = Math.min(128, Math.max(minimum, Math.ceil(requested / 8) * 8));
  const middleCount = Math.max(ids.length, Math.floor((bars - 8) / 8));
  const names = ["A", "B", "A2", "B2", "A3", "B3", "A4", "B4", "A5", "B5", "A6", "B6", "A7", "B7", "A8", "B8"];
  const sections = [
    { name: "Intro", bars: 4, intensity: intensityFor("Intro"), genreId: ids[0] }
  ];
  for (let index = 0; index < middleCount; index += 1) {
    const name = names[index % names.length];
    sections.push({
      name,
      bars: 8,
      intensity: intensityFor(name),
      genreId: ids[index % ids.length]
    });
  }
  sections.push({ name: "Outro", bars: 4, intensity: intensityFor("Outro"), genreId: ids[0] });
  return sections;
}

function intensityFor(name) {
  switch (name) {
    case "Intro":
      return 0.32;
    case "A":
      return 0.56;
    case "B":
      return 0.86;
    case "A2":
      return 0.68;
    case "B2":
      return 0.9;
    case "A3":
      return 0.72;
    case "B3":
      return 0.92;
    case "Outro":
      return 0.28;
    default:
      return 0.6;
  }
}

const LIFT_KINDS = new Set(["Chorus", "Post-Chorus", "Drop"]);

function sectionKindOf(section) {
  return section?.kind || section?.name || "";
}

function sectionArrangement(kind) {
  return {
    lift: LIFT_KINDS.has(kind),
    build: kind === "Pre-Chorus",
    breakdown: kind === "Bridge" || kind === "Breakdown",
    verse: kind === "Verse",
    instrumental: kind === "Instrumental",
    intro: kind === "Intro",
    outro: kind === "Outro"
  };
}

function intensityForKind(kind) {
  switch (kind) {
    case "Intro":
      return 0.3;
    case "Outro":
      return 0.26;
    case "Verse":
      return 0.62;
    case "Pre-Chorus":
      return 0.74;
    case "Chorus":
      return 0.9;
    case "Post-Chorus":
      return 0.86;
    case "Bridge":
      return 0.64;
    case "Breakdown":
      return 0.5;
    case "Drop":
      return 0.94;
    case "Instrumental":
      return 0.78;
    default:
      return 0.62;
  }
}

function defaultBarsForKind(kind) {
  switch (kind) {
    case "Intro":
    case "Outro":
    case "Pre-Chorus":
    case "Bridge":
    case "Breakdown":
      return 4;
    case "Drop":
    case "Instrumental":
    case "Verse":
    case "Chorus":
    case "Post-Chorus":
      return 8;
    default:
      return 8;
  }
}

function barsForLines(count) {
  const lines = Math.max(0, Math.floor(Number(count) || 0));
  if (lines <= 0) return 0;
  return clamp(Math.ceil((lines * 2) / 4) * 4, 4, 16);
}

function normalizeBlendEntries(raw) {
  const merged = new Map();
  for (const value of Array.isArray(raw) ? raw : []) {
    const id = typeof value === "string" ? value : value?.id;
    if (!Object.prototype.hasOwnProperty.call(PRESETS, id)) continue;
    const weight = Math.max(0, Number(typeof value === "string" ? 1 : value?.weight) || 0);
    if (weight <= 0) continue;
    merged.set(id, (merged.get(id) || 0) + weight);
  }
  const entries = [...merged.entries()]
    .map(([id, weight]) => ({ id, weight }))
    .sort((a, b) => b.weight - a.weight || (a.id < b.id ? -1 : 1))
    .slice(0, 8);
  const total = entries.reduce((sum, entry) => sum + entry.weight, 0);
  if (!total) return [];
  return entries.map((entry) => ({
    id: entry.id,
    weight: Math.round((entry.weight / total) * 1000) / 1000
  }));
}

function styleEntriesFor(styles) {
  const ids = [];
  for (const style of Array.isArray(styles) ? styles : []) {
    const id = resolveGenreName(style);
    if (id && !ids.includes(id)) ids.push(id);
  }
  const weight = ids.length ? 1 / ids.length : 0;
  return ids.map((id) => ({ id, weight }));
}

function presetForEntries(entries, rng) {
  if (!entries.length) return null;
  if (entries.length === 1) return getPreset(entries[0].id);
  return blendPresets(entries, rng);
}

function trimSectionsToBars(sections, maxBars = 128) {
  const total = sections.reduce((sum, section) => sum + section.bars, 0);
  let excess = total - maxBars;
  if (excess <= 0) return sections;
  for (let pass = 0; pass < 4 && excess > 0; pass += 1) {
    for (const section of sections) {
      if (excess <= 0) break;
      const cut = Math.min(excess, section.bars - 1);
      if (cut <= 0) continue;
      section.bars -= cut;
      excess -= cut;
    }
  }
  return sections;
}

function planStructuredSections(structure, basePreset, anchorTempo, rng) {
  const plan = [];
  for (let index = 0; index < structure.sections.length; index += 1) {
    const section = structure.sections[index];
    const kind = section.kind || classifySectionName(section.name);
    const lineCount = section.lines?.length || 0;
    const bars =
      lineCount > 0 ? barsForLines(lineCount) : defaultBarsForKind(kind);
    const styleEntries = styleEntriesFor(section.styles);
    const preset =
      presetForEntries(styleEntries, rng.fork(`section-style:${index}`)) || basePreset;
    const tempoBase = section.tempo
      ? section.tempo
      : anchorTempo * (Number(section.tempoMultiplier) || 1);
    plan.push({
      name: section.name,
      kind,
      bars,
      intensity: intensityForKind(kind),
      genreId: preset.id,
      preset,
      styles: Array.isArray(section.styles) ? section.styles.slice() : [],
      tempo: clamp(Math.round(tempoBase), 40, 200),
      lines: Array.isArray(section.lines) ? section.lines.slice() : [],
      tag: section.tag || null
    });
  }

  const trimmed = trimSectionsToBars(plan, 128);
  const total = trimmed.reduce((sum, section) => sum + section.bars, 0);
  if (total > 128) {
    const fallback = plan.map((section) => ({
      ...section,
      bars: Math.max(1, Math.min(section.bars, section.lines?.length || 1))
    }));
    return trimSectionsToBars(fallback, 128);
  }
  return trimmed;
}

function applySectionTiming(sections, beatsPerBar) {
  let beat = 0;
  let second = 0;
  for (const section of sections) {
    const beats = section.bars * beatsPerBar;
    section.beats = beats;
    section.startBeat = beat;
    section.startSecond = second;
    section.secondsPerBeat = 60 / clamp(section.tempo || 120, 40, 200);
    beat += beats;
    second += beats * section.secondsPerBeat;
  }
  return { totalBeats: beat, duration: second };
}

function buildTimingHelpers(sections, totalBeats, duration) {
  const beatToSeconds = (value) => {
    const beat = Number(value) || 0;
    if (!sections.length) return beat;
    if (beat <= 0) return beat * sections[0].secondsPerBeat;
    for (const section of sections) {
      const end = section.startBeat + section.beats;
      if (beat < end - 1e-9) {
        return section.startSecond + (beat - section.startBeat) * section.secondsPerBeat;
      }
    }
    const last = sections[sections.length - 1];
    return last.startSecond + (beat - last.startBeat) * last.secondsPerBeat;
  };

  const secondsToBeat = (value) => {
    const seconds = Math.max(0, Number(value) || 0);
    if (!sections.length) return seconds;
    for (const section of sections) {
      const end = section.startSecond + section.beats * section.secondsPerBeat;
      if (seconds < end - 1e-9) {
        return section.startBeat + (seconds - section.startSecond) / section.secondsPerBeat;
      }
    }
    return totalBeats;
  };

  const secondsPerBeatAt = (value) => {
    const beat = Number(value) || 0;
    if (!sections.length) return 0;
    for (const section of sections) {
      if (beat < section.startBeat + section.beats - 1e-9) return section.secondsPerBeat;
    }
    return sections[sections.length - 1].secondsPerBeat;
  };

  return { beatToSeconds, secondsToBeat, secondsPerBeatAt, duration };
}

export function buildArrangement(options = {}) {
  const {
    seed = "softwave",
    presetId = "lofi",
    key = 0,
    scale = null,
    tempo = null,
    bars = 64,
    prompt = "",
    variation = 0,
    mode = "instrumental",
    lyrics = "",
    smartChord = true,
    voice = "none",
    voiceVibrato = 0.35,
    voiceBreath = 0.3,
    voiceDiction = 0.75,
    choirSize = 4,
    melodyEdits = [],
    melodyLock = null
  } = options;

  const rng = new Rng(`${normalizeSeed(seed)}:${variation}`);
  const medley = normalizeMedleyIds(options.medley);
  const activeMedley = medley.length >= 2 ? medley : [];
  const blendEntries = activeMedley.length ? [] : normalizeBlendEntries(options.blend);
  const basePreset = activeMedley.length
    ? getPreset(activeMedley[0])
    : presetForEntries(blendEntries, rng.fork("blend")) || getPreset(presetId);
  const preset = activeMedley.length ? getPreset(activeMedley[0]) : basePreset;
  const melodyKey = activeMedley.length ? `medley:${activeMedley.join("+")}` : preset.id;

  const lyricsText = String(lyrics ?? "").trim();
  const lyricAnalysis = analyzeLyrics(lyricsText);
  const structureActive = Boolean(lyricAnalysis.hasStructure);

  const tempoFinal = clamp(Math.round(tempo ?? basePreset.tempo), 40, 200);
  const scaleFinal = SCALES[scale] ? scale : basePreset.scale;
  const keyFinal = ((Math.round(Number(key) || 0) % 12) + 12) % 12;
  const beatsPerBar = 4;
  const smartChordFinal = smartChord === undefined ? true : Boolean(smartChord);

  let sectionPlan;
  if (structureActive) {
    sectionPlan = planStructuredSections(
      lyricAnalysis,
      basePreset,
      tempoFinal,
      rng.fork("structure")
    );
  } else if (activeMedley.length) {
    sectionPlan = planMedleySections(bars, activeMedley).map((section) => ({
      ...section,
      tempo: tempoFinal
    }));
  } else {
    sectionPlan = planSections(bars).map((section) => ({
      ...section,
      genreId: basePreset.id,
      preset: basePreset,
      tempo: tempoFinal,
      styles: [],
      lines: []
    }));
  }

  const barsFinal = sectionPlan.reduce((sum, section) => sum + section.bars, 0);
  const timing = applySectionTiming(sectionPlan, beatsPerBar);
  const totalBeats = timing.totalBeats;
  const duration = timing.duration;
  const secondsPerBeat = sectionPlan[0]?.secondsPerBeat ?? 60 / tempoFinal;
  const tempoValues = sectionPlan.map((section) => section.tempo);
  const tempoRange = {
    min: Math.min(...tempoValues),
    max: Math.max(...tempoValues)
  };

  const activePresetIds = activeMedley.length
    ? activeMedley
    : blendEntries.length
      ? blendEntries.map((entry) => entry.id)
      : [basePreset.id];
  const activePresets = activePresetIds.map((id) => getPreset(id));
  const presetMap = {};
  const registerPreset = (item) => {
    if (item?.id) presetMap[item.id] = item;
  };
  activePresets.forEach(registerPreset);
  registerPreset(basePreset);
  sectionPlan.forEach((section) => {
    if (section.preset) registerPreset(section.preset);
  });

  const sections = sectionPlan.map((section) => ({
    ...section,
    preset: section.preset || presetMap[section.genreId] || basePreset,
    intensity: clamp(section.intensity + rng.float(-0.04, 0.04), 0.15, 1)
  }));

  const voiceSettings = normalizeVoiceSettings({
    voice,
    vibrato: voiceVibrato,
    breath: voiceBreath,
    diction: voiceDiction,
    choirSize
  });
  const parts = {
    pad: [],
    chords: [],
    bass: [],
    arp: [],
    melody: [],
    vocals: [],
    harmony: [],
    drums: []
  };
  const progression = preset.progression;
  const chordAt = (globalBar) => progression[globalBar % progression.length];

  const lyricsMode = mode === "lyrics" && lyricsText.length > 0;
  let lyricsResult = null;

  composePad(parts.pad, sections, keyFinal, scaleFinal, beatsPerBar, chordAt, rng.fork("pad"));
  if (smartChordFinal) {
    composeSmartChords(
      parts.chords,
      sections,
      keyFinal,
      scaleFinal,
      beatsPerBar,
      chordAt,
      rng.fork("chords")
    );
  }
  composeBass(parts.bass, sections, keyFinal, scaleFinal, beatsPerBar, chordAt, rng.fork("bass"));
  composeArp(parts.arp, sections, keyFinal, scaleFinal, beatsPerBar, chordAt, rng.fork("arp"));
  const editList = Array.isArray(melodyEdits) ? melodyEdits : [];
  const hasEdits = editList.some((value) => Math.round(Number(value) || 0) !== 0);
  const harmony = smartChordFinal
    ? { enabled: true, beatsPerBar, chordAt }
    : null;
  let melodyLocked = false;

  if (lyricsMode) {
    const analysis = lyricAnalysis;
    if (Array.isArray(melodyLock?.notes) && melodyLock.notes.length) {
      melodyLocked = true;
      const lockedNotes = melodyLock.notes.map((note, index) => ({
        part: "melody",
        melodyIndex: index,
        lockIndex: index,
        line: note.line,
        lineIndex: note.line,
        beat: note.beat,
        dur: note.dur,
        midi: note.midi,
        velocity: 0.8
      }));
      const prepared = hasEdits
        ? applyMelodyEdits(lockedNotes, editList, keyFinal, scaleFinal, LYRIC_LOW, LYRIC_HIGH, harmony)
        : lockedNotes;
      const fitted = fitWordsToMelody(prepared, analysis, {
        barsPerLine: melodyLock.barsPerLine,
        capacity: melodyLock.capacity
      });
      parts.melody = fitted.notes.map((note) => {
        const section = sectionForBeat(sections, note.beat, beatsPerBar);
        const intensity = section?.intensity ?? 0.6;
        return {
          ...note,
          midi: fitSingle(note.midi, LYRIC_LOW, LYRIC_HIGH),
          genreId: section?.genreId,
          velocity: clamp(note.velocity * (0.82 + intensity * 0.18), 0.2, 1)
        };
      });
      lyricsResult = {
        ...fitted.meta,
        ...(hasEdits ? { edited: true } : {}),
        lines: analysis.lines,
        fingerprint: melodyFingerprint(seed, lyricsText, parts.melody)
      };
    } else if (structureActive) {
      lyricsResult = composeStructuredLyrics(
        parts.melody,
        sections,
        preset,
        keyFinal,
        scaleFinal,
        beatsPerBar,
        chordAt,
        analysis,
        rng.fork(`lyrics:${melodyKey}:${hashString(lyricsText)}`),
        seed,
        lyricsText,
        { smartChord: smartChordFinal }
      );
    } else {
      lyricsResult = composeLyricMelody(
        parts.melody,
        sections,
        preset,
        keyFinal,
        scaleFinal,
        beatsPerBar,
        chordAt,
        analysis,
        rng.fork(`lyrics:${melodyKey}:${hashString(lyricsText)}`),
        seed,
        lyricsText,
        { medley: activeMedley.length > 0, smartChord: smartChordFinal }
      );
    }
  } else {
    composeMelody(
      parts.melody,
      sections,
      preset,
      keyFinal,
      scaleFinal,
      beatsPerBar,
      chordAt,
      rng.fork(`melody:${melodyKey}`),
      { medley: activeMedley.length > 0, smartChord: smartChordFinal }
    );
  }

  if (!melodyLocked && lyricsMode && hasEdits) {
    parts.melody = applyMelodyEdits(
      parts.melody,
      editList,
      keyFinal,
      scaleFinal,
      55,
      88,
      harmony
    );
    if (lyricsResult) {
      lyricsResult = {
        ...lyricsResult,
        edited: true,
        fingerprint: melodyFingerprint(seed, lyricsText, parts.melody)
      };
    }
  }

  if (!melodyLocked && smartChordFinal) {
    parts.melody = harmonizeMelody(
      parts.melody,
      keyFinal,
      scaleFinal,
      beatsPerBar,
      chordAt,
      55,
      88
    );
    if (lyricsResult) {
      lyricsResult = {
        ...lyricsResult,
        fingerprint: melodyFingerprint(seed, lyricsText, parts.melody)
      };
    }
  }

  composeDrums(parts.drums, sections, beatsPerBar, rng.fork("drums"));

  if (lyricsMode) applyVocalDurations(parts.melody);

  if (lyricsMode && voiceSettings.voice !== "none") {
    for (const note of parts.melody) {
      const section = sectionForBeat(sections, note.beat, beatsPerBar);
      const kind = section?.kind || section?.name || "";
      const double =
        kind === "Chorus" || kind === "Post-Chorus" || kind === "Drop";
      parts.vocals.push({
        ...note,
        part: "vocals",
        dur: note.vocalDur ?? note.dur,
        double
      });
    }
    for (const note of parts.vocals) {
      const section = sectionForBeat(sections, note.beat, beatsPerBar);
      const kind = section?.kind || section?.name || "";
      const harmonyFactor =
        kind === "Chorus" || kind === "Post-Chorus" || kind === "Drop"
          ? 0.95
          : kind === "Pre-Chorus"
            ? 0.76
            : kind === "Bridge"
              ? 0.55
              : 0.62;
      parts.harmony.push({
        ...note,
        part: "harmony",
        double: false,
        midi: harmonyMidiFor(note, keyFinal, scaleFinal, beatsPerBar, chordAt),
        velocity: clamp(note.velocity * harmonyFactor, 0.1, 1)
      });
    }
  }

  for (const name of PART_ORDER) {
    parts[name].sort((a, b) => {
      if (a.beat !== b.beat) return a.beat - b.beat;
      if (name === "drums") return (a.type || "").localeCompare(b.type || "");
      return (a.midi || 0) - (b.midi || 0);
    });
  }

  const vocalPhrases = {};
  for (const phrase of groupVocalPhrases("vocals", parts.vocals)) {
    vocalPhrases[phrase.id] = phrase;
  }
  for (const phrase of groupVocalPhrases("harmony", parts.harmony)) {
    vocalPhrases[phrase.id] = phrase;
  }

  return {
    title: makeTitle(prompt, rng.fork("title")),
    seed: String(seed),
    variation,
    prompt,
    mode: lyricsMode ? "lyrics" : "instrumental",
    smartChord: smartChordFinal,
    lyrics: lyricsMode ? lyricsText : "",
    lyricsMeta: lyricsResult,
    voice: voiceSettings,
    melodyOriginal: lyricsMode,
    melodyLocked,
    melodyEdits: editList.map((value) => Math.round(Number(value) || 0)),
    presetId: preset.id,
    presetName: activeMedley.length
      ? activePresets.map((item) => item.name).join(" · ")
      : preset.name,
    preset,
    presets: presetMap,
    medley: activeMedley,
    blend: blendEntries,
    structure: structureActive
      ? {
          hasStructure: true,
          sections: sections.map((section) => ({
            name: section.name,
            kind: section.kind,
            bars: section.bars,
            tempo: section.tempo,
            startBeat: section.startBeat,
            genreId: section.genreId,
            styles: section.styles || [],
            lines: section.lines?.length || 0
          }))
        }
      : null,
    sectionGenres: sections.map((section) => section.genreId),
    key: keyFinal,
    keyName: NOTE_NAMES[keyFinal],
    scale: scaleFinal,
    scaleName: SCALE_LABELS[scaleFinal] || scaleFinal,
    tempo: tempoFinal,
    tempoRange,
    tempoMap: sections.map((section) => ({
      name: section.name,
      startBeat: section.startBeat,
      tempo: section.tempo,
      genreId: section.genreId
    })),
    bars: barsFinal,
    beatsPerBar,
    totalBeats,
    duration,
    secondsPerBeat,
    ...buildTimingHelpers(sections, totalBeats, duration),
    swing: preset.swing,
    sections,
    parts,
    vocalPhrases,
    mix: defaultMix(mixPresetsFor(basePreset, sections))
  };
}

function mixPresetsFor(basePreset, sections) {
  const seen = new Map();
  const add = (preset) => {
    if (preset?.id && !seen.has(preset.id)) seen.set(preset.id, preset);
  };
  add(basePreset);
  for (const section of sections) add(section.preset);
  return [...seen.values()];
}

function defaultMix(presets) {
  const list = Array.isArray(presets) ? presets : [presets];
  const mix = {};
  for (const part of PART_ORDER) {
    const volume =
      list.reduce(
        (sum, preset) =>
          sum +
          (preset.levels?.[part] ??
            (part === "vocals"
              ? 0.6
              : part === "harmony"
                ? 0.28
                : part === "chords"
                  ? 0.34
                  : 0.5)),
        0
      ) / list.length;
    mix[part] = {
      volume: clamp(volume, 0, 1),
      muted: false,
      solo: false
    };
  }
  return mix;
}

function composePad(part, sections, key, scale, beatsPerBar, chordAt, rng) {
  let cursor = 0;
  for (const section of sections) {
    const preset = section.preset;
    const kind = sectionKindOf(section);
    const lift = LIFT_KINDS.has(kind);
    const rootMidi = key + 12 * (preset.pad.octave + 1);
    for (let i = 0; i < section.bars; i += 1) {
      const globalBar = cursor + i;
      const degree = chordAt(globalBar);
      const chord = fitVoicing(chordMidi(rootMidi, scale, degree, preset.chordSize), 45, 79);
      const beat = globalBar * beatsPerBar;
      const dur = beatsPerBar * 0.96;
      const velocity = 0.5 + section.intensity * 0.24;
      for (const midi of chord) {
        part.push({ part: "pad", beat, dur, midi, velocity, genreId: section.genreId });
      }
      const addOctave =
        lift ||
        (section.intensity >= 0.82 && kind !== "Bridge" && kind !== "Breakdown") ||
        (kind === "Pre-Chorus" && i >= Math.floor(section.bars / 2));
      if (addOctave) {
        for (const midi of chord.slice(0, 2)) {
          part.push({
            part: "pad",
            beat,
            dur,
            midi: midi + 12,
            velocity: velocity * 0.45,
            genreId: section.genreId
          });
        }
      }
    }
    cursor += section.bars;
  }
}

function composeSmartChords(part, sections, key, scale, beatsPerBar, chordAt, rng) {
  let cursor = 0;
  for (const section of sections) {
    const preset = section.preset;
    const rootMidi = key + 12 * (preset.pad.octave + 1);
    const size = Math.max(3, Math.min(5, Math.round(preset.chordSize || 3)));
    const kind = sectionKindOf(section);
    const flags = sectionArrangement(kind);
    const { lift, build, breakdown } = flags;
    const half = Math.floor(section.bars / 2);
    for (let i = 0; i < section.bars; i += 1) {
      const globalBar = cursor + i;
      const degree = chordAt(globalBar);
      const chord = fitVoicing(chordMidi(rootMidi, scale, degree, size), 48, 76);
      const hits = [];
      if (breakdown) {
        hits.push({ beat: 0, dur: i < half ? 3.5 : 1.9 });
        if (i >= half) {
          hits.push({ beat: i % 2 === 1 ? 2.5 : 2, dur: i % 2 === 1 ? 1.3 : 1.8 });
        }
      } else {
        const active = section.intensity >= 0.55 || lift || build;
        hits.push({ beat: 0, dur: active ? 1.9 : 3.5 });
        if (active) {
          const syncopated = flags.verse && i % 2 === 1;
          hits.push({ beat: syncopated ? 2.5 : 2, dur: syncopated ? 1.3 : 1.8 });
        }
        if (lift) {
          hits.push({ beat: 3.5, dur: 0.42 });
          if (i % 2 === 1) hits.push({ beat: 1.5, dur: 0.38 });
        } else if (build && i >= half) {
          hits.push({ beat: 3.5, dur: 0.42 });
          if (i === section.bars - 1) hits.push({ beat: 1.5, dur: 0.36 });
        } else if (section.intensity >= 0.88 && !breakdown) {
          hits.push({ beat: 3.5, dur: 0.42 });
        } else if (flags.instrumental && i % 4 === 3) {
          hits.push({ beat: 3.5, dur: 0.42 });
        }
      }
      for (const hit of hits) {
        const beat = globalBar * beatsPerBar + hit.beat;
        const velocity = clamp(
          (0.34 + section.intensity * 0.26) *
            (hit.beat === 0 ? 1 : 0.82) *
            rng.float(0.96, 1.04),
          0.12,
          1
        );
        chord.forEach((midi, index) => {
          part.push({
            part: "chords",
            beat,
            dur: hit.dur,
            midi,
            velocity,
            strum: index * 0.014,
            genreId: section.genreId
          });
        });
      }
    }
    cursor += section.bars;
  }
}

function composeBass(part, sections, key, scale, beatsPerBar, chordAt, rng) {
  let cursor = 0;
  for (const section of sections) {
    const preset = section.preset;
    const kind = sectionKindOf(section);
    const flags = sectionArrangement(kind);
    const { lift, build, breakdown } = flags;
    const half = Math.floor(section.bars / 2);
    if (section.intensity < 0.42 || flags.intro || flags.outro) {
      cursor += section.bars;
      continue;
    }
    for (let i = 0; i < section.bars; i += 1) {
      if (breakdown && i < half) continue;
      const globalBar = cursor + i;
      const degree = chordAt(globalBar);
      const base = key + 12 * (preset.bass.octave + 1);
      const chord = chordMidi(base, scale, degree, 3);
      const root = fitSingle(chord[0], 28, 52);
      const fifth = fitSingle(chord[2], 28, 52);
      let positions = [];
      for (let step = 0; step < 16; step += 1) {
        if (preset.bassPattern[step] !== ".") positions.push(step);
      }
      positions.sort((a, b) => a - b);
      if (flags.verse && i % 4 === 3 && positions.length > 2) {
        positions.splice(positions.length - 2, 1);
      }
      if (breakdown && i === half && positions.length > 2) {
        positions = positions.filter((step, index) => index === 0 || index % 2 === 1);
      }
      if (build && i >= section.bars - 2 && !positions.includes(14)) positions.push(14);
      if (lift && i % 4 === 3 && !positions.includes(14)) positions.push(14);
      if (flags.instrumental && i === section.bars - 1 && !positions.includes(15)) positions.push(15);
      positions.sort((a, b) => a - b);
      const progress = section.bars > 1 ? i / (section.bars - 1) : 1;
      const buildScale = build ? 0.78 + 0.27 * progress : breakdown ? 0.85 + 0.15 * progress : 1;
      for (let index = 0; index < positions.length; index += 1) {
        const step = positions[index];
        const nextStep = positions[index + 1] ?? 16;
        let char = preset.bassPattern[step] ?? "R";
        const isLast = index === positions.length - 1;
        if (isLast && (char === "R" || char === "F")) {
          if (lift && i % 2 === 1) char = "O";
          else if (build && i >= section.bars - 2) char = "O";
          else if (flags.instrumental && i === section.bars - 1) char = "O";
          else if (flags.verse && i % 4 === 2 && char === "F") char = "R";
        }
        let midi = root;
        if (char === "F") midi = fifth;
        else if (char === "O") midi = root + 12;
        else if (char === "L") midi = root - 12;
        midi = clamp(midi, 24, 60);
        const beat = globalBar * beatsPerBar + step * 0.25;
        const gap = (nextStep - step) * 0.25;
        const dur = Math.max(0.12, gap * preset.bass.gate);
        const velocity =
          (0.62 + section.intensity * 0.2) * buildScale * rng.float(0.94, 1.04);
        part.push({
          part: "bass",
          beat: applySwing(beat, preset.swing),
          dur,
          midi,
          velocity: clamp(velocity, 0.1, 1),
          genreId: section.genreId
        });
      }
    }
    cursor += section.bars;
  }
}

function composeArp(part, sections, key, scale, beatsPerBar, chordAt, rng) {
  let cursor = 0;
  for (const section of sections) {
    const preset = section.preset;
    const kind = sectionKindOf(section);
    const flags = sectionArrangement(kind);
    const { lift, build, breakdown } = flags;
    const half = Math.floor(section.bars / 2);
    if (
      flags.intro ||
      flags.outro ||
      section.intensity < preset.arp.minIntensity - (breakdown ? 0.14 : 0)
    ) {
      cursor += section.bars;
      continue;
    }
    const rootMidi = key + 12 * (preset.arp.octave + 1);
    const baseOrder = preset.arp.order;
    for (let i = 0; i < section.bars; i += 1) {
      if ((build || breakdown) && i < half) continue;
      const globalBar = cursor + i;
      const degree = chordAt(globalBar);
      const chord = chordMidi(rootMidi, scale, degree, 4);
      const tones = [...chord];
      if (tones.length < 4) tones.push(tones[0] + 12);
      const reversePattern =
        (lift && i % 2 === 1) ||
        (flags.instrumental && i % 4 === 3) ||
        (breakdown && i % 2 === 1);
      const order = reversePattern ? [...baseOrder].reverse() : baseOrder;
      const progress = section.bars > 1 ? i / (section.bars - 1) : 1;
      const scaleLevel = build ? 0.78 + 0.3 * progress : 1;
      const sparseBuild = build && i < half + Math.ceil((section.bars - half) / 2);
      const steps = preset.arp.steps;
      const stepBeats = beatsPerBar / steps;
      for (let index = 0; index < steps; index += 1) {
        if (flags.verse && i % 4 === 3 && index % 2 === 1) continue;
        if (sparseBuild && index % 2 === 1) continue;
        if (breakdown && i - half < 2 && index % 3 === 1) continue;
        const toneIndex = order[index % order.length];
        const octave = Math.floor(toneIndex / tones.length);
        let midi = clamp(tones[toneIndex % tones.length] + octave * 12, 55, 96);
        if (lift && index % 4 === 0) midi = clamp(midi + 12, 55, 96);
        if (flags.instrumental && i === section.bars - 1 && index >= steps - 4) {
          midi = clamp(midi + 12, 55, 96);
        }
        const beat = globalBar * beatsPerBar + index * stepBeats;
        const velocity =
          ((index % 2 === 0 ? 0.66 : 0.52) + section.intensity * 0.18) * scaleLevel;
        part.push({
          part: "arp",
          beat: applySwing(beat, preset.swing),
          dur: stepBeats * preset.arp.gate,
          midi,
          velocity: clamp(velocity * rng.float(0.92, 1.05), 0.1, 1),
          genreId: section.genreId
        });
      }
    }
    cursor += section.bars;
  }
}

function composeMelody(part, sections, preset, key, scale, beatsPerBar, chordAt, rng, options = {}) {
  const medley = Boolean(options.medley);
  const smartChord = Boolean(options.smartChord);
  const base = melodyBase(key, preset.melody.octave);
  let previousStep = rng.int(0, 6);
  let motif = null;
  let cursor = 0;
  const middleSections = sections.filter(
    (section) => section.name !== "Intro" && section.name !== "Outro"
  );
  const finalSection = middleSections[middleSections.length - 1] || null;

  for (const section of sections) {
    const sectionPreset = section.preset || preset;
    const kind = sectionKindOf(section);
    const flags = sectionArrangement(kind);
    const bookend = section.name === "Intro" || section.name === "Outro";
    if (medley && bookend) {
      cursor += section.bars;
      continue;
    }
    if (!medley && section.intensity < sectionPreset.melody.minIntensity) {
      cursor += section.bars;
      continue;
    }

    const phraseBars = 2;
    const phraseCount = Math.max(1, Math.ceil(section.bars / phraseBars));
    for (let phrase = 0; phrase * phraseBars < section.bars; phrase += 1) {
      const barsHere = Math.min(phraseBars, section.bars - phrase * phraseBars);
      const startBar = cursor + phrase * phraseBars;
      const chords = [];
      for (let b = 0; b < barsHere; b += 1) {
        chords.push(chordAt(startBar + b));
      }
      const phraseProgress = phraseCount > 1 ? phrase / (phraseCount - 1) : 1;
      let densityBoost = 0;
      let restScale = 1;
      if (flags.build) {
        densityBoost = -0.1 + 0.3 * phraseProgress;
        restScale = 1.16 - 0.32 * phraseProgress;
      } else if (flags.lift) {
        densityBoost = 0.12;
        restScale = 0.82;
      } else if (flags.verse) {
        densityBoost = -0.04;
        restScale = 1.08;
      } else if (flags.breakdown) {
        densityBoost = -0.1;
        restScale = 1.22;
      } else if (flags.instrumental) {
        densityBoost = 0.08;
        restScale = 0.9;
      }

      let phraseNotes;
      if (motif && (medley || phrase % 2 === 1 || (flags.lift && phrase > 0))) {
        phraseNotes = varyPhrase(rng, motif, chords, scale, barsHere, {
          lift: flags.lift,
          breakdown: flags.breakdown
        });
      } else {
        phraseNotes = makePhrase(rng, chords, scale, sectionPreset.melody, barsHere, previousStep, {
          densityBoost,
          restScale
        });
        motif = phraseNotes;
      }

      if (smartChord && phraseNotes.length) {
        const lastNote = phraseNotes[phraseNotes.length - 1];
        const barOffset = Math.min(
          barsHere - 1,
          Math.max(0, Math.floor(lastNote.beat / beatsPerBar))
        );
        lastNote.step = snapToChord(
          rng,
          lastNote.step,
          chordAt(startBar + barOffset),
          scale
        );
      }

      for (const note of phraseNotes) {
        const midi = clamp(base + scaleDegree(0, scale, note.step), 60, 91);
        part.push({
          part: "melody",
          beat: startBar * beatsPerBar + note.beat,
          dur: Math.max(0.18, note.dur * sectionPreset.melody.gate),
          midi,
          velocity: clamp(note.vel, 0.1, 1),
          genreId: section.genreId
        });
        previousStep = note.step;
      }
    }
    cursor += section.bars;
  }

  if (medley && finalSection) {
    const last = part[part.length - 1];
    if (last) {
      const tonic = base + 12 * Math.round((last.midi - base) / 12);
      last.midi = clamp(tonic, 60, 91);
    }
  }
}

function buildLyricSlots(sections, barsPerLine) {
  const slots = [];
  let cursor = 0;
  for (const section of sections) {
    const usable = section.name !== "Intro" && section.name !== "Outro";
    if (usable && barsPerLine > 0) {
      for (let bar = 0; bar + barsPerLine <= section.bars; bar += barsPerLine) {
        slots.push({
          startBar: cursor + bar,
          intensity: section.intensity,
          genreId: section.genreId,
          section
        });
      }
    }
    cursor += section.bars;
  }
  return slots;
}

function composeStructuredLyrics(
  part,
  sections,
  preset,
  key,
  scale,
  beatsPerBar,
  chordAt,
  analysis,
  rng,
  seed,
  lyricsText,
  options = {}
) {
  const smartChord = Boolean(options.smartChord);
  const base = melodyBase(key, 4);
  let previousStep = rng.int(0, 6);
  let capacity = 0;
  let placedLines = 0;
  let overflowLines = 0;
  let barsPerLine = 0;
  const chorusHookCache = new Map();
  const hookKey = (text, phraseBeats) =>
    `${String(text || "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .trim()}|${phraseBeats}`;

  for (const section of sections) {
    const lines = Array.isArray(section.lines) ? section.lines : [];
    if (!lines.length) continue;
    const plan = planLyricPhrases(lines, section.bars);
    capacity += plan.capacity;
    placedLines += plan.placed.length;
    overflowLines += plan.extra.length;
    barsPerLine = Math.max(barsPerLine, plan.barsPerLine);
    const sectionPreset = section.preset || preset;
    const sectionStartBar = Math.floor((section.startBeat || 0) / beatsPerBar + 1e-9);
    const chorusLike = ["Chorus", "Post-Chorus", "Drop"].includes(section.kind);
    let motif = null;
    let sectionStep = previousStep;

    for (let i = 0; i < plan.placed.length; i += 1) {
      const line = plan.placed[i];
      const lineStartBar = sectionStartBar + i * plan.barsPerLine;
      const phraseBeats = plan.barsPerLine * beatsPerBar;
      const cacheKey = chorusLike ? hookKey(line.text, phraseBeats) : null;
      const cached = cacheKey ? chorusHookCache.get(cacheKey) : null;
      let rhythm;
      let steps;
      let lineRng = null;
      if (cached) {
        rhythm = {
          notes: cached.notes.map((note) => ({
            ...note,
            onset: note.onset?.slice() || [],
            coda: note.coda?.slice() || []
          })),
          overflow: cached.overflow
        };
        steps = cached.steps.slice();
      } else {
        lineRng = rng.fork(`line:${section.kind || section.name}:${line.text}:${i}`);
        const stepRng = lineRng.fork("steps");
        if (i === 0 && chorusLike) sectionStep = 2 + lineRng.fork("entry").int(0, 2);
        rhythm = buildLyricRhythm(line, phraseBeats, lineRng.fork("rhythm"), beatsPerBar);
        const degreeFor = (note) => {
          const barOffset = Math.min(plan.barsPerLine - 1, Math.floor(note.beat / beatsPerBar));
          return chordAt(lineStartBar + barOffset);
        };
        steps = lyricStepLine(rhythm, stepRng, degreeFor, scale, sectionStep, motif, i);
        if (smartChord && rhythm.notes.length) {
          const lastIndex = rhythm.notes.length - 1;
          const lastNote = rhythm.notes[lastIndex];
          const barOffset = Math.min(
            plan.barsPerLine - 1,
            Math.max(0, Math.floor(lastNote.beat / beatsPerBar))
          );
          steps[lastIndex] = snapToChord(
            stepRng,
            steps[lastIndex],
            chordAt(lineStartBar + barOffset),
            scale,
            lastIndex > 0 ? steps[lastIndex - 1] : null
          );
        }
        if (cacheKey && rhythm.notes.length) {
          chorusHookCache.set(cacheKey, {
            notes: rhythm.notes.map((note) => ({
              ...note,
              onset: note.onset?.slice() || [],
              coda: note.coda?.slice() || []
            })),
            steps: steps.slice(),
            overflow: rhythm.overflow
          });
        }
      }
      if (steps.length) sectionStep = steps[steps.length - 1];
      motif = { steps };
      const velRng = lineRng
        ? lineRng.fork("velocity")
        : rng.fork(`velocity:${line.text}:${i}:${phraseBeats}`);

      for (let n = 0; n < rhythm.notes.length; n += 1) {
        const note = rhythm.notes[n];
        const midi = clamp(base + scaleDegree(0, scale, steps[n]), LYRIC_LOW, LYRIC_HIGH);
        part.push({
          part: "melody",
          melodyIndex: part.length,
          beat: lineStartBar * beatsPerBar + note.beat,
          dur: Math.max(0.15, note.dur * sectionPreset.melody.gate),
          midi,
          velocity: clamp(
            (note.stress ? 0.9 : 0.72) + section.intensity * 0.08 + velRng.float(-0.04, 0.04),
            0.2,
            1
          ),
          vowel: note.vowel,
          glide: note.glide ?? null,
          syllable: note.syllable,
          stress: Boolean(note.stress),
          wordStart: Boolean(note.wordStart),
          wordEnd: Boolean(note.wordEnd),
          onset: note.onset,
          coda: note.coda,
          lineIndex: line.index,
          genreId: section.genreId
        });
      }
    }
    if (plan.placed.length) previousStep = sectionStep;
  }

  return {
    lineCount: analysis.lineCount,
    syllableCount: analysis.syllableCount,
    stanzaCount: analysis.stanzaCount,
    barsPerLine,
    capacity,
    placedLines,
    overflowLines,
    lines: analysis.lines,
    fingerprint: melodyFingerprint(seed, lyricsText, part)
  };
}

function composeLyricMelody(
  part,
  sections,
  preset,
  key,
  scale,
  beatsPerBar,
  chordAt,
  analysis,
  rng,
  seed,
  lyricsText,
  options = {}
) {
  const middleBars = sections
    .filter((section) => section.name !== "Intro" && section.name !== "Outro")
    .reduce((sum, section) => sum + section.bars, 0);
  const plan = planLyricPhrases(analysis.lines, middleBars);
  const slots = buildLyricSlots(sections, plan.barsPerLine);
  const smartChord = Boolean(options.smartChord);
  const base = melodyBase(key, 4);
  let previousStep = rng.int(0, 6);
  let motif = null;
  let previousStanza = null;

  for (let i = 0; i < plan.placed.length; i += 1) {
    const line = plan.placed[i];
    const slot = slots[i];
    if (!slot) break;
    const phraseBeats = plan.barsPerLine * beatsPerBar;
    const lineRng = rng.fork(`line:${line.text}`);
    const stepRng = lineRng.fork("steps");
    if (line.stanza !== previousStanza) {
      previousStanza = line.stanza;
      previousStep = 2 + lineRng.fork("entry").int(0, 2);
      motif = null;
    }
    const rhythm = buildLyricRhythm(line, phraseBeats, lineRng.fork("rhythm"), beatsPerBar);
    const degreeFor = (note) => {
      const barOffset = Math.min(plan.barsPerLine - 1, Math.floor(note.beat / beatsPerBar));
      return chordAt(slot.startBar + barOffset);
    };
    const steps = lyricStepLine(rhythm, stepRng, degreeFor, scale, previousStep, motif, i);
    if (steps.length) previousStep = steps[steps.length - 1];

    if (smartChord && rhythm.notes.length) {
      const lastIndex = rhythm.notes.length - 1;
      const lastNote = rhythm.notes[lastIndex];
      const barOffset = Math.min(
        plan.barsPerLine - 1,
        Math.max(0, Math.floor(lastNote.beat / beatsPerBar))
      );
      steps[lastIndex] = snapToChord(
        stepRng,
        steps[lastIndex],
        chordAt(slot.startBar + barOffset),
        scale,
        lastIndex > 0 ? steps[lastIndex - 1] : null
      );
    }

    motif = { steps };
    const velRng = lineRng.fork("velocity");
    const sectionPreset = slot.section?.preset || preset;
    for (let n = 0; n < rhythm.notes.length; n += 1) {
      const note = rhythm.notes[n];
      const midi = clamp(base + scaleDegree(0, scale, steps[n]), LYRIC_LOW, LYRIC_HIGH);
      const velocity = clamp(
        (note.stress ? 0.9 : 0.72) + slot.intensity * 0.08 + velRng.float(-0.04, 0.04),
        0.2,
        1
      );
      part.push({
        part: "melody",
        melodyIndex: part.length,
        beat: slot.startBar * beatsPerBar + note.beat,
        dur: Math.max(0.15, note.dur * sectionPreset.melody.gate),
        midi,
        velocity,
        vowel: note.vowel,
        glide: note.glide ?? null,
        syllable: note.syllable,
        stress: Boolean(note.stress),
        wordStart: Boolean(note.wordStart),
        wordEnd: Boolean(note.wordEnd),
        onset: note.onset,
        coda: note.coda,
        lineIndex: i,
        genreId: slot.genreId
      });
    }
  }

  return {
    lineCount: analysis.lineCount,
    syllableCount: analysis.syllableCount,
    stanzaCount: analysis.stanzaCount,
    barsPerLine: plan.barsPerLine,
    capacity: plan.capacity,
    placedLines: plan.placed.length,
    overflowLines: plan.extra.length,
    lines: analysis.lines,
    fingerprint: melodyFingerprint(seed, lyricsText, part)
  };
}

function composeDrums(part, sections, beatsPerBar, rng) {
  let cursor = 0;
  for (const section of sections) {
    const preset = section.preset;
    const kind = sectionKindOf(section);
    const intensity = section.intensity;
    const flags = sectionArrangement(kind);
    const { lift, build, breakdown } = flags;
    const verse = kind === "Verse" || kind === "Section";
    const soft = verse || build || breakdown;
    if (flags.intro || flags.outro) {
      cursor += section.bars;
      continue;
    }
    const needed = preset.drums.minIntensity - (soft ? 0.16 : 0);
    if (intensity < needed) {
      cursor += section.bars;
      continue;
    }
    const half = Math.floor(section.bars / 2);

    for (let i = 0; i < section.bars; i += 1) {
      const globalBar = cursor + i;
      const progress = section.bars > 1 ? i / (section.bars - 1) : 1;
      const early = (build || breakdown) && i < half;
      const verseRest = verse && i % 4 === 3;
      for (const type of DRUM_TYPES) {
        const pattern = preset.drums[type];
        if (typeof pattern !== "string" || !pattern) continue;
        if (verse && (type === "clap" || type === "tom" || type === "crash")) continue;
        if (early && (type === "snare" || type === "clap" || type === "tom" || type === "crash")) {
          continue;
        }
        if (breakdown && i < half && type !== "hat" && type !== "perc") continue;
        let levelScale = 0.84 + intensity * 0.16;
        if (verse) levelScale *= 0.78;
        else if (early) levelScale *= 0.75;
        else if (build || breakdown) levelScale *= 0.8 + 0.25 * progress;
        for (let step = 0; step < 16; step += 1) {
          const char = pattern[step];
          if (!char || char === ".") continue;
          if ((verse || early) && type === "hat" && step % 2 === 1) continue;
          if (verseRest && type === "kick" && step === 8) continue;
          if (verse && i % 4 === 1 && type === "kick" && step === 8) continue;
          if (verse && i % 2 === 1 && type === "snare" && step === 12) continue;
          if (breakdown && i === half && (type === "snare" || type === "clap")) continue;
          const accent = char === "X";
          const baseBeat = globalBar * beatsPerBar + step * 0.25;
          const beat = applySwing(baseBeat, preset.swing) + rng.float(-0.006, 0.006);
          const velocity = (accent ? 1 : 0.78) * levelScale * rng.float(0.9, 1.06);
          part.push({
            part: "drums",
            beat: Math.max(0, beat),
            type,
            velocity: clamp(velocity, 0.1, 1),
            genreId: section.genreId
          });
        }
      }

      if (lift && i % 2 === 1 && preset.drums.hat && !preset.drums.hat[15]) {
        part.push({
          part: "drums",
          beat: applySwing(globalBar * beatsPerBar + 3.75, preset.swing),
          type: "hat",
          velocity: clamp(0.36 + intensity * 0.16, 0.1, 1),
          genreId: section.genreId
        });
      }
      if (lift && i % 2 === 0 && preset.drums.hat && !preset.drums.hat[14]) {
        part.push({
          part: "drums",
          beat: applySwing(globalBar * beatsPerBar + 3.5, preset.swing),
          type: "hat",
          velocity: clamp(0.32 + intensity * 0.14, 0.1, 1),
          genreId: section.genreId
        });
      }
      if (lift && i % 2 === 0 && !String(preset.drums.clap || "").trim()) {
        for (const step of [4, 12]) {
          part.push({
            part: "drums",
            beat:
              applySwing(globalBar * beatsPerBar + step * 0.25, preset.swing) +
              rng.float(-0.006, 0.006),
            type: "clap",
            velocity: clamp(0.4 + intensity * 0.26, 0.1, 1),
            genreId: section.genreId
          });
        }
      }

      if (build && i === section.bars - 1) {
        for (let step = 12; step < 16; step += 1) {
          const beat =
            applySwing(globalBar * beatsPerBar + step * 0.25, preset.swing) +
            rng.float(-0.006, 0.006);
          part.push({
            part: "drums",
            beat: Math.max(0, beat),
            type: "snare",
            velocity: clamp(0.44 + (step - 12) * 0.14, 0.1, 1),
            genreId: section.genreId
          });
        }
      }

      if (i === 0 && (lift || kind === "Instrumental") && intensity >= 0.7) {
        part.push({
          part: "drums",
          beat: globalBar * beatsPerBar,
          type: "crash",
          velocity: lift ? 0.7 : 0.5,
          genreId: section.genreId
        });
      }

      const fillAllowed =
        !verse && kind !== "Intro" && kind !== "Outro" && (!breakdown || i >= half);
      const isFill = i % 4 === 3 || i === section.bars - 1;
      if (fillAllowed && isFill && (intensity >= 0.7 || lift)) {
        const count =
          flags.instrumental && i === section.bars - 1 ? 4 : lift || intensity > 0.86 ? 3 : 2;
        const start = 16 - count;
        for (let k = 0; k < count; k += 1) {
          const step = start + k;
          part.push({
            part: "drums",
            beat: globalBar * beatsPerBar + step * 0.25 + rng.float(-0.008, 0.008),
            type: k % 2 === 0 ? "snare" : "tom",
            velocity: clamp(0.48 + k * 0.14, 0.1, 1),
            genreId: section.genreId
          });
        }
      }
    }
    cursor += section.bars;
  }
}

function makePhrase(rng, chordDegrees, scale, melody, barsHere, startStep, options = {}) {
  const notes = [];
  let step = startStep;
  const density = clamp(melody.density + (Number(options.densityBoost) || 0), 0.05, 0.95);
  const rest = clamp(melody.rest * (Number(options.restScale) || 1), 0, 0.92);

  for (let bar = 0; bar < barsHere; bar += 1) {
    const rhythm = pickRhythm(rng, density);
    let onsets = rhythm.filter((beat) => beat % 2 === 0 || !rng.chance(rest));
    if (!onsets.length) onsets = [0];
    onsets.sort((a, b) => a - b);

    for (let i = 0; i < onsets.length; i += 1) {
      const beat = onsets[i];
      const strong = beat % 2 === 0;
      const previous = step;
      step += rng.pick(strong ? [-2, -1, 1, 2] : [-1, 1, 1, 0]);
      step = clamp(step, -3, 11);
      if (strong) step = snapToChord(rng, step, chordDegrees[bar], scale);
      if (step === previous && rng.chance(0.7)) {
        const alternative = snapToChord(rng, previous + rng.pick([-1, 1]), chordDegrees[bar], scale);
        if (alternative !== previous) step = alternative;
      }
      const next = onsets[i + 1] ?? 4;
      const dur = Math.max(0.25, (next - beat) * 0.95);
      notes.push({
        beat: bar * 4 + beat,
        step,
        dur,
        vel: clamp((strong ? 0.9 : 0.7) + rng.float(-0.05, 0.05), 0.1, 1)
      });
    }
  }

  return notes;
}

function varyPhrase(rng, motif, chordDegrees, scale, barsHere, options = {}) {
  const maxBeat = barsHere * 4;
  return motif
    .filter((note) => note.beat < maxBeat)
    .map((note) => {
      let step = note.step;
      if (rng.chance(0.35)) step += rng.pick([-1, 1]);
      if (options.breakdown && rng.chance(0.22)) step -= 1;
      else if (options.lift && rng.chance(0.2)) step += 1;
      step = clamp(step, -3, 11);
      if (note.beat % 2 === 0) {
        const bar = Math.min(chordDegrees.length - 1, Math.floor(note.beat / 4));
        step = snapToChord(rng, step, chordDegrees[bar], scale);
      }
      return { ...note, step };
    });
}

function snapToChord(rng, step, chordDegree, scale, avoidStep = null) {
  const chordClasses = chordPitchClasses(0, scale, chordDegree, 4);
  const candidates = [];
  for (let delta = -2; delta <= 2; delta += 1) {
    const candidate = step + delta;
    const pitch = ((scaleDegree(0, scale, candidate) % 12) + 12) % 12;
    if (chordClasses.has(pitch)) {
      candidates.push({ step: candidate, distance: Math.abs(delta) });
    }
  }
  if (!candidates.length) return step;
  const alternatives = candidates.filter((candidate) => candidate.step !== avoidStep);
  const pool = alternatives.length ? alternatives : candidates;
  pool.sort((a, b) => a.distance - b.distance);
  const bestDistance = pool[0].distance;
  const best = pool.filter((candidate) => candidate.distance === bestDistance);
  return rng.pick(best).step;
}

function contourAt(shape, progress) {
  const position = clamp(progress, 0, 1) * (shape.length - 1);
  const index = Math.min(shape.length - 2, Math.floor(position));
  const mix = position - index;
  return shape[index] + (shape[index + 1] - shape[index]) * mix;
}

function lyricStepLine(rhythm, rng, degreeFor, scale, previousStep, motif, lineIndex) {
  const shape = rng.pick(LYRIC_CONTOURS);
  const center = 2 + rng.int(0, 2);
  const spread = 2 + rng.int(0, 2);
  const steps = [];
  let current = previousStep;
  const total = rhythm.notes.length;

  for (let n = 0; n < total; n += 1) {
    const note = rhythm.notes[n];
    const progress = total > 1 ? n / (total - 1) : 0;
    const target = clamp(
      Math.round(center + ((contourAt(shape, progress) - 2) / 2) * spread),
      -2,
      9
    );
    let step;
    if (motif && lineIndex % 2 === 1) {
      const prior = motif.steps[n] ?? motif.steps[motif.steps.length - 1] ?? previousStep;
      step = Math.round((target + prior) / 2) + rng.pick([-1, 0, 0, 1]);
      step = clamp(step, current - 4, current + 4);
    } else {
      const leap = clamp(target - current, -3, 3);
      step = current + leap + rng.pick([-1, 0, 0, 1]);
    }
    step = clamp(step, -3, 9);
    if (n > 0 && step === current) {
      const direction = Math.sign(target - current) || rng.pick([-1, 1]);
      step = clamp(step + direction, -3, 9);
    }
    if (note.stress || Math.abs(note.beat % 2) < 1e-6) {
      step = snapToChord(rng, step, degreeFor(note), scale, n > 0 ? current : null);
    }
    steps.push(step);
    current = step;
  }

  return steps;
}

function applyVocalDurations(notes) {
  const ordered = notes.slice().sort((a, b) => a.beat - b.beat);
  for (let i = 0; i < ordered.length; i += 1) {
    const note = ordered[i];
    let next = null;
    for (let j = i + 1; j < ordered.length; j += 1) {
      if (ordered[j].lineIndex !== note.lineIndex) continue;
      if (ordered[j].beat > note.beat + 1e-6) {
        next = ordered[j];
        break;
      }
    }
    note.vocalDur = next ? Math.max(0.15, next.beat - note.beat) : Math.max(0.15, note.dur);
  }
}

function pickRhythm(rng, density) {
  const target = clamp(Math.round(3 + density * 5), 3, 8);
  const weighted = MELODY_RHYTHMS.map((rhythm) => ({
    value: rhythm,
    weight: 1 / (1 + Math.abs(rhythm.length - target))
  }));
  const rhythm = rng.weighted(weighted);
  return (rhythm || MELODY_RHYTHMS[0]).slice();
}

function melodyBase(key, octave) {
  let base = key + 12 * (octave + 1);
  while (base > 76) base -= 12;
  while (base < 60) base += 12;
  return base;
}

function fitSingle(midi, low, high) {
  let note = midi;
  while (note < low) note += 12;
  while (note > high) note -= 12;
  return note;
}

function applySwing(beat, swing) {
  if (!swing) return beat;
  const fraction = beat % 1;
  if (Math.abs(fraction - 0.5) < 1e-6) return beat + swing * 0.5;
  return beat;
}

export function flatten(arrangement) {
  const events = [];
  const beatsPerBar = arrangement.beatsPerBar || 4;
  const sectionFor = (beat) =>
    Array.isArray(arrangement.sections)
      ? sectionForBeat(arrangement.sections, beat, beatsPerBar)
      : null;
  for (const name of ["pad", "chords", "bass", "arp", "melody", "vocals", "harmony"]) {
    for (const note of arrangement.parts[name] || []) {
      const section = sectionFor(note.beat);
      const event = {
        part: name,
        beat: note.beat,
        dur: note.dur,
        midi: note.midi,
        velocity: note.velocity,
        genreId: note.genreId || section?.genreId,
        secondsPerBeat: section?.secondsPerBeat ?? arrangement.secondsPerBeat
      };
      if (note.vowel) event.vowel = note.vowel;
      if (note.glide) event.glide = note.glide;
      if (note.syllable) event.syllable = note.syllable;
      if (note.stress) event.stress = true;
      if (note.double) event.double = true;
      if (note.wordStart) event.wordStart = true;
      if (note.wordEnd) event.wordEnd = true;
      if (note.onset?.length) event.onset = note.onset.slice();
      if (note.coda?.length) event.coda = note.coda.slice();
      if (note.strum) event.strum = note.strum;
      if (note.phraseId) event.phraseId = note.phraseId;
      if (Number.isInteger(note.phraseIndex)) event.phraseIndex = note.phraseIndex;
      if (Number.isFinite(note.humanizeMs)) event.humanizeMs = note.humanizeMs;
      if (Number.isFinite(note.driftCents)) event.driftCents = note.driftCents;
      events.push(event);
    }
  }
  for (const hit of arrangement.parts.drums) {
    const section = sectionFor(hit.beat);
    events.push({
      part: "drums",
      beat: hit.beat,
      dur: 0.12,
      type: hit.type,
      velocity: hit.velocity,
      genreId: hit.genreId || section?.genreId,
      secondsPerBeat: section?.secondsPerBeat ?? arrangement.secondsPerBeat
    });
  }
  events.sort((a, b) => {
    if (a.beat !== b.beat) return a.beat - b.beat;
    return PART_ORDER.indexOf(a.part) - PART_ORDER.indexOf(b.part);
  });

  const previous = {};
  for (const event of events) {
    if (event.part !== "vocals" && event.part !== "harmony") continue;
    const prior = previous[event.part];
    if (prior) {
      const gap = Math.max(0, event.beat - (prior.beat + prior.dur));
      event.prevMidi = prior.midi;
      event.prevVowel = prior.vowel || null;
      event.gapBeats = gap;
      event.legato = gap <= 0.35;
    } else {
      event.prevMidi = null;
      event.prevVowel = null;
      event.gapBeats = null;
      event.legato = false;
    }
    previous[event.part] = event;
  }

  return events;
}

export function countNotes(arrangement) {
  return PART_ORDER.reduce((sum, part) => sum + arrangement.parts[part].length, 0);
}
