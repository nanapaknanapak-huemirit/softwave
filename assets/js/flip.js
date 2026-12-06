import { analyzeLyrics } from "./lyrics.js";

function lineList(arrangement) {
  if (Array.isArray(arrangement?.lyricsMeta?.lines)) return arrangement.lyricsMeta.lines;
  if (arrangement?.lyrics) return analyzeLyrics(arrangement.lyrics).lines;
  return [];
}

function notesForLine(notes, lineIndex) {
  return (Array.isArray(notes) ? notes : []).filter(
    (note) => Number(note?.lineIndex) === lineIndex
  );
}

function bounds(notes) {
  if (!notes.length) return { startBeat: null, endBeat: null };
  let startBeat = Infinity;
  let endBeat = -Infinity;
  for (const note of notes) {
    const beat = Number(note.beat);
    const dur = Math.max(0, Number(note.dur) || 0);
    if (!Number.isFinite(beat)) continue;
    startBeat = Math.min(startBeat, beat);
    endBeat = Math.max(endBeat, beat + dur);
  }
  if (!Number.isFinite(startBeat) || !Number.isFinite(endBeat)) {
    return { startBeat: null, endBeat: null };
  }
  return { startBeat, endBeat };
}

export function buildLineCards(arrangement) {
  const lines = lineList(arrangement);
  const melody = arrangement?.parts?.melody || [];
  const vocals = arrangement?.parts?.vocals || [];
  const harmony = arrangement?.parts?.harmony || [];
  return lines.map((line, position) => {
    const index = Number.isInteger(line?.index) ? line.index : position;
    const notes = notesForLine(melody, index);
    const { startBeat, endBeat } = bounds(notes);
    return {
      index,
      text: line?.text || "",
      stanza: Number.isInteger(line?.stanza) ? line.stanza : 0,
      syllables: line?.syllables || 0,
      syllableTokens: Array.isArray(line?.syllableTokens) ? line.syllableTokens.slice() : [],
      stress: Array.isArray(line?.stress) ? line.stress.slice() : [],
      placed: notes.length > 0,
      startBeat,
      endBeat,
      notes,
      vocalNotes: notesForLine(vocals, index),
      harmonyNotes: notesForLine(harmony, index)
    };
  });
}

export function lineAtBeat(cards, beat) {
  const value = Number(beat);
  if (!Array.isArray(cards) || !Number.isFinite(value)) return null;
  return (
    cards.find(
      (card) =>
        card.placed &&
        Number.isFinite(card.startBeat) &&
        Number.isFinite(card.endBeat) &&
        value >= card.startBeat - 1e-6 &&
        value < card.endBeat + 1e-6
    ) || null
  );
}

export function syllableAtBeat(card, beat) {
  const value = Number(beat);
  if (!card || !Array.isArray(card.notes) || !Number.isFinite(value)) return -1;
  return card.notes.findIndex(
    (note) =>
      Number.isFinite(Number(note.beat)) &&
      value >= Number(note.beat) - 1e-6 &&
      value < Number(note.beat) + Math.max(0, Number(note.dur) || 0) + 1e-6
  );
}

export function previewEvents(arrangement, lineIndex) {
  const index = Number(lineIndex);
  if (!Number.isInteger(index)) return null;
  const events = [];
  for (const part of ["melody", "vocals", "harmony"]) {
    for (const note of arrangement?.parts?.[part] || []) {
      if (Number(note?.lineIndex) !== index) continue;
      events.push({ ...note, part });
    }
  }
  if (!events.length) return null;
  events.sort((a, b) => {
    if (a.beat !== b.beat) return a.beat - b.beat;
    return String(a.part).localeCompare(String(b.part));
  });
  let startBeat = Infinity;
  let endBeat = -Infinity;
  for (const event of events) {
    const beat = Number(event.beat);
    const dur = Math.max(0, Number(event.dur) || 0);
    if (!Number.isFinite(beat)) continue;
    startBeat = Math.min(startBeat, beat);
    endBeat = Math.max(endBeat, beat + dur);
  }
  if (!Number.isFinite(startBeat) || !Number.isFinite(endBeat)) return null;
  return { lineIndex: index, startBeat, endBeat, events };
}
