export const MAX_MELODY_LOCK_NOTES = 512;
export const MIN_FIT_DURATION = 0.25;

const MAX_LINE = 255;
const MAX_BEAT = 4096;
const MIN_NOTE_DURATION = 0.05;
const PARAM_VERSION = "1";

function clamp(value, low, high) {
  return Math.min(high, Math.max(low, value));
}

function round3(value) {
  return Math.round(Number(value) * 1000) / 1000;
}

function toNumber(value, fallback) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function normalizeKey(value, fallback = 0) {
  const number = Math.round(toNumber(value, fallback));
  return ((number % 12) + 12) % 12;
}

function normalizeScale(value, fallback = "auto") {
  return typeof value === "string" && value ? value.slice(0, 32) : fallback;
}

function normalizeMedley(value) {
  if (Array.isArray(value)) return value.map((item) => String(item)).filter(Boolean).slice(0, 15);
  if (typeof value === "string") {
    return value
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean)
      .slice(0, 15);
  }
  return [];
}

function normalizeContext(raw, fallback = null) {
  if (!raw || typeof raw !== "object") {
    return fallback ? { ...fallback, medley: normalizeMedley(fallback.medley) } : null;
  }
  return {
    key: normalizeKey(raw.key, fallback?.key ?? 0),
    scale: normalizeScale(raw.scale, fallback?.scale ?? "auto"),
    presetId: String(raw.presetId ?? fallback?.presetId ?? "lofi").slice(0, 64),
    medley: normalizeMedley(raw.medley ?? fallback?.medley ?? []),
    bars: clamp(Math.round(toNumber(raw.bars, fallback?.bars ?? 32)), 1, 128)
  };
}

export function melodyLockContext(settings = {}) {
  return normalizeContext(settings, null);
}

export function normalizeMelodyLock(raw, fallbackContext = null) {
  if (!raw) return null;
  const source = Array.isArray(raw) ? { notes: raw } : raw;
  if (!source || typeof source !== "object" || !Array.isArray(source.notes)) return null;

  const notes = [];
  for (const entry of source.notes) {
    if (!entry || typeof entry !== "object") continue;
    const beat = toNumber(entry.beat, NaN);
    const dur = toNumber(entry.dur, NaN);
    const midi = toNumber(entry.midi, NaN);
    if (!Number.isFinite(beat) || !Number.isFinite(dur) || !Number.isFinite(midi)) continue;
    notes.push({
      beat: round3(clamp(beat, 0, MAX_BEAT)),
      dur: round3(clamp(dur, MIN_NOTE_DURATION, 16)),
      midi: Math.round(clamp(midi, 24, 108)),
      line: Math.round(clamp(toNumber(entry.line, 0), 0, MAX_LINE))
    });
    if (notes.length >= MAX_MELODY_LOCK_NOTES) break;
  }
  if (!notes.length) return null;
  notes.sort((a, b) => {
    if (a.beat !== b.beat) return a.beat - b.beat;
    if (a.line !== b.line) return a.line - b.line;
    return a.midi - b.midi;
  });

  const lines = Math.max(
    1,
    Math.round(
      clamp(
        toNumber(source.lines, Math.max(...notes.map((note) => note.line)) + 1),
        1,
        MAX_LINE + 1
      )
    )
  );
  const barsPerLine = clamp(Math.round(toNumber(source.barsPerLine, 1)), 0, 8);
  const capacity = clamp(Math.round(toNumber(source.capacity, lines)), 0, MAX_MELODY_LOCK_NOTES);

  return {
    notes,
    lines,
    barsPerLine,
    capacity,
    context: normalizeContext(source.context, fallbackContext)
  };
}

export function melodyLockFromNotes(notes, options = {}) {
  const list = Array.isArray(notes) ? notes : [];
  return normalizeMelodyLock(
    {
      notes: list.map((note) => ({
        beat: note.beat,
        dur: note.dur,
        midi: note.midi,
        line: Number.isInteger(note.lineIndex) ? note.lineIndex : 0
      })),
      barsPerLine: options.barsPerLine,
      capacity: options.capacity,
      lines: options.lines,
      context: options.context
    },
    options.context ?? null
  );
}

export function melodyLockMatches(lock, context) {
  if (!lock?.context || !context) return false;
  const current = melodyLockContext(context);
  if (!current) return false;
  const saved = lock.context;
  return (
    saved.key === current.key &&
    saved.scale === current.scale &&
    saved.presetId === current.presetId &&
    saved.bars === current.bars &&
    saved.medley.join(",") === current.medley.join(",")
  );
}

function toBase36(value) {
  return Math.round(value).toString(36);
}

export function melodyLockParam(rawLock) {
  const lock = normalizeMelodyLock(rawLock);
  if (!lock?.notes.length) return "";
  const tokens = [
    PARAM_VERSION,
    toBase36(lock.barsPerLine),
    toBase36(lock.capacity),
    toBase36(lock.lines)
  ];
  for (const note of lock.notes) {
    tokens.push(
      [
        toBase36(note.beat * 4),
        toBase36(Math.max(1, note.dur * 4)),
        toBase36(note.midi),
        toBase36(note.line)
      ].join(".")
    );
  }
  return tokens.join("~");
}

export function parseMelodyLockParam(value) {
  if (!value) return null;
  const parts = String(value).split("~");
  if (parts.length < 5 || parts[0] !== PARAM_VERSION) return null;
  const barsPerLine = parseInt(parts[1], 36);
  const capacity = parseInt(parts[2], 36);
  const lines = parseInt(parts[3], 36);
  const notes = [];
  for (let index = 4; index < parts.length; index += 1) {
    const fields = parts[index].split(".");
    if (fields.length !== 4) continue;
    const beatQ = parseInt(fields[0], 36);
    const durQ = parseInt(fields[1], 36);
    const midi = parseInt(fields[2], 36);
    const line = parseInt(fields[3], 36);
    if (![beatQ, durQ, midi, line].every(Number.isFinite)) continue;
    notes.push({ beat: beatQ / 4, dur: Math.max(durQ, 1) / 4, midi, line });
  }
  if (!notes.length) return null;
  return normalizeMelodyLock({
    notes,
    barsPerLine: Number.isFinite(barsPerLine) ? barsPerLine : 1,
    capacity: Number.isFinite(capacity) ? capacity : notes.length,
    lines: Number.isFinite(lines) ? lines : undefined
  });
}

function balancedSizes(total, buckets) {
  const count = Math.max(0, Math.floor(total));
  const parts = Math.max(1, Math.floor(buckets));
  const base = Math.floor(count / parts);
  const remainder = count % parts;
  return Array.from({ length: parts }, (_, index) => base + (index < remainder ? 1 : 0));
}

function mergeNotes(group) {
  const first = group[0];
  let anchor = group[0];
  let end = first.beat + first.dur;
  for (const note of group) {
    if (note.dur > anchor.dur) anchor = note;
    end = Math.max(end, note.beat + note.dur);
  }
  return {
    ...anchor,
    beat: first.beat,
    dur: Math.max(MIN_NOTE_DURATION, end - first.beat)
  };
}

function splitNote(note, pieces) {
  const out = [];
  const dur = note.dur / pieces;
  for (let index = 0; index < pieces; index += 1) {
    out.push({
      ...note,
      beat: note.beat + index * dur,
      dur
    });
  }
  return out;
}

function resampleNotes(notes, target, minDuration) {
  const ordered = notes.slice().sort((a, b) => a.beat - b.beat);
  const wanted = Math.max(0, Math.floor(target));
  if (!ordered.length || !wanted) return { notes: [], overflow: wanted };

  const start = ordered[0].beat;
  let end = start;
  for (const note of ordered) end = Math.max(end, note.beat + note.dur);
  const span = Math.max(minDuration, end - start);
  const capacities = ordered.map((note) => Math.max(1, Math.floor(note.dur / minDuration)));
  const totalCapacity = Math.min(
    Math.max(1, Math.floor(span / minDuration)),
    capacities.reduce((sum, value) => sum + value, 0)
  );
  const count = Math.min(wanted, totalCapacity);
  const overflow = wanted - count;

  if (count === ordered.length) {
    return { notes: ordered.map((note) => ({ ...note })), overflow };
  }

  if (count < ordered.length) {
    const sizes = balancedSizes(ordered.length, count);
    const merged = [];
    let cursor = 0;
    for (const size of sizes) {
      merged.push(mergeNotes(ordered.slice(cursor, cursor + size)));
      cursor += size;
    }
    return { notes: merged, overflow };
  }

  const pieces = ordered.map(() => 1);
  let remaining = count - ordered.length;
  while (remaining > 0) {
    let progressed = false;
    for (let index = 0; index < ordered.length && remaining > 0; index += 1) {
      if (pieces[index] < capacities[index]) {
        pieces[index] += 1;
        remaining -= 1;
        progressed = true;
      }
    }
    if (!progressed) break;
  }

  const spread = [];
  ordered.forEach((note, index) => {
    spread.push(...splitNote(note, pieces[index]));
  });
  return { notes: spread, overflow };
}

function originalLineCount(notes) {
  let maxLine = 0;
  for (const note of notes) {
    if (Number.isInteger(note.line) && note.line > maxLine) maxLine = note.line;
  }
  return maxLine + 1;
}

function groupByLine(notes, count) {
  const groups = Array.from({ length: count }, () => []);
  for (const note of notes) {
    const index = clamp(Math.floor(Number(note.line) || 0), 0, count - 1);
    groups[index].push(note);
  }
  return groups;
}

function partitionBySyllables(notes, lines) {
  const ordered = notes.slice().sort((a, b) => a.beat - b.beat);
  const totalSyllables = lines.reduce((sum, line) => sum + Math.max(0, line?.syllables ?? 0), 0);
  if (!ordered.length || !totalSyllables) return lines.map(() => []);

  const totalWeight = ordered.reduce((sum, note) => sum + Math.max(MIN_NOTE_DURATION, note.dur), 0);
  const segments = [];
  let noteIndex = 0;
  let noteOffset = 0;
  let consumed = 0;
  let cumulative = 0;

  for (const line of lines) {
    cumulative += Math.max(0, line?.syllables ?? 0);
    const target = totalWeight * (cumulative / totalSyllables);
    const segment = [];

    while (noteIndex < ordered.length && consumed < target - 1e-9) {
      const note = ordered[noteIndex];
      const available = note.dur - noteOffset;
      const remaining = target - consumed;
      if (available <= remaining + 1e-9) {
        segment.push({ ...note, beat: note.beat + noteOffset, dur: available });
        consumed += available;
        noteIndex += 1;
        noteOffset = 0;
      } else {
        segment.push({ ...note, beat: note.beat + noteOffset, dur: remaining });
        noteOffset += remaining;
        consumed += remaining;
      }
    }
    segments.push(segment);
  }

  if (noteIndex < ordered.length) {
    const note = ordered[noteIndex];
    const segment = segments[segments.length - 1];
    if (segment) {
      segment.push({ ...note, beat: note.beat + noteOffset, dur: note.dur - noteOffset });
      for (let index = noteIndex + 1; index < ordered.length; index += 1) {
        segment.push({ ...ordered[index] });
      }
    }
  }

  return segments;
}

export function fitWordsToMelody(notes, analysis, options = {}) {
  const ordered = (Array.isArray(notes) ? notes : [])
    .filter(
      (note) =>
        note &&
        Number.isFinite(Number(note.beat)) &&
        Number.isFinite(Number(note.dur)) &&
        Number.isFinite(Number(note.midi))
    )
    .map((note) => ({
      ...note,
      beat: Number(note.beat),
      dur: Math.max(MIN_NOTE_DURATION, Number(note.dur)),
      midi: Math.round(Number(note.midi)),
      line: Number.isInteger(note.line) ? note.line : 0
    }))
    .sort((a, b) => a.beat - b.beat);

  const lines = Array.isArray(analysis?.lines) ? analysis.lines : [];
  const minDuration = Math.max(0.05, Number(options.minDuration) || MIN_FIT_DURATION);
  const result = [];
  let overflowSyllables = 0;

  if (!ordered.length || !lines.length) {
    return {
      notes: [],
      meta: {
        lineCount: lines.length,
        syllableCount: analysis?.syllableCount ?? 0,
        stanzaCount: analysis?.stanzaCount ?? 0,
        barsPerLine: options.barsPerLine ?? 1,
        capacity: options.capacity ?? 0,
        placedLines: 0,
        overflowLines: lines.length,
        overflowSyllables: analysis?.syllableCount ?? 0,
        locked: true
      }
    };
  }

  const savedLines = originalLineCount(ordered);
  let segments;
  if (savedLines === lines.length) {
    segments = groupByLine(ordered, lines.length);
    if (segments.some((segment) => !segment.length)) {
      segments = partitionBySyllables(ordered, lines);
    }
  } else {
    segments = partitionBySyllables(ordered, lines);
  }

  lines.forEach((line, lineIndex) => {
    const syllables = Math.max(0, line?.syllables ?? 0);
    if (!syllables) return;
    const resampled = resampleNotes(segments[lineIndex] || [], syllables, minDuration);
    overflowSyllables += resampled.overflow;
    resampled.notes.forEach((note, noteIndex) => {
      const phoneme = line?.phonemes?.[noteIndex];
      const stress = Boolean(line?.stress?.[noteIndex]);
      result.push({
        part: "melody",
        melodyIndex: result.length,
        lockIndex: Number.isInteger(note.lockIndex) ? note.lockIndex : undefined,
        lineIndex,
        beat: round3(note.beat),
        dur: round3(note.dur),
        midi: note.midi,
        velocity: stress ? 0.9 : 0.72,
        vowel: line?.vowels?.[noteIndex] ?? "schwa",
        glide: phoneme?.glide ?? null,
        syllable: line?.syllableTokens?.[noteIndex] ?? "",
        wordStart: line?.wordStart?.[noteIndex] ?? noteIndex === 0,
        wordEnd: line?.wordEnd?.[noteIndex] ?? true,
        onset: Array.isArray(phoneme?.onset) ? phoneme.onset.slice() : [],
        coda: Array.isArray(phoneme?.coda) ? phoneme.coda.slice() : [],
        stress
      });
    });
  });

  return {
    notes: result,
    meta: {
      lineCount: lines.length,
      syllableCount: analysis?.syllableCount ?? 0,
      stanzaCount: analysis?.stanzaCount ?? 0,
      barsPerLine: options.barsPerLine ?? 1,
      capacity: options.capacity ?? lines.length,
      placedLines: lines.length,
      overflowLines: 0,
      overflowSyllables,
      locked: true
    }
  };
}
