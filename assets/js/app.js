import { PART_LABELS, PART_ORDER, activeParts, buildArrangement } from "./composer.js";
import { Transport } from "./engine.js";
import { midiBlob, wavBlob } from "./export.js";
import { lyricSummary } from "./lyrics.js";
import { PRESETS, PRESET_ORDER } from "./presets.js";
import { renderArrangement } from "./render.js";
import { SCALE_LABELS, SCALE_IDS } from "./theory.js";
import {
  applyGuideAutoMute,
  arrangementOptions,
  decodeHash,
  defaultMix,
  encodeHash,
  loadDrafts,
  loadSettings,
  normalizeMix,
  normalizeSettings,
  saveDrafts,
  saveSettings
} from "./state.js";
import {
  addLine,
  addSection,
  createDraft,
  draftToText,
  lineStats,
  moveSection,
  removeLine,
  removeSection,
  replaceLastWord,
  setLine,
  setSectionType,
  suggestRhymes,
  textToDraft
} from "./songwriter.js";
import { NOTE_NAMES, $, clamp, downloadBlob, formatBars, formatTime, slugify } from "./util.js";
import { VOICE_LABELS } from "./voice.js";
import {
  celebrate,
  drawArrangement,
  renderMelodyEditor,
  renderMixer,
  renderPresets,
  renderRhymeChips,
  renderSongwriter,
  renderTags,
  showToast,
  updateMixer,
  updatePresetSelection,
  updateSongLine
} from "./ui.js";

const BARS_OPTIONS = [8, 16, 24, 32, 48, 64, 96, 128];

const els = {
  prompt: $("#prompt-input"),
  modeToggle: $("#mode-toggle"),
  lyrics: $("#lyrics-input"),
  lyricsField: $("#lyrics-field"),
  lyricsHint: $("#lyrics-hint"),
  lyricsNote: $("#lyrics-note"),
  voice: $("#voice-select"),
  voiceVibrato: $("#voice-vibrato"),
  voiceVibratoOut: $("#voice-vibrato-output"),
  voiceBreath: $("#voice-breath"),
  voiceBreathOut: $("#voice-breath-output"),
  choirSize: $("#choir-size"),
  legendVocals: $("#legend-vocals"),
  songwriter: $("#songwriter"),
  lyricsRaw: $("#lyrics-raw"),
  draftSelect: $("#draft-select"),
  draftSave: $("#draft-save"),
  draftDelete: $("#draft-delete"),
  rawToggle: $("#raw-toggle"),
  presetCount: $("#preset-count"),
  generate: $("#generate-btn"),
  reroll: $("#reroll-btn"),
  presets: $("#preset-list"),
  key: $("#key-select"),
  scale: $("#scale-select"),
  tempo: $("#tempo-range"),
  tempoOut: $("#tempo-output"),
  bars: $("#bars-select"),
  seed: $("#seed-input"),
  seedHint: $("#seed-hint"),
  variation: $("#variation-output"),
  share: $("#share-btn"),
  title: $("#track-title"),
  eyebrow: $("#track-eyebrow"),
  meta: $("#track-meta"),
  tags: $("#track-tags"),
  play: $("#play-btn"),
  playLabel: $("#play-label"),
  playIcon: $("#play-icon"),
  stop: $("#stop-btn"),
  loop: $("#loop-btn"),
  seek: $("#seek-range"),
  current: $("#time-current"),
  total: $("#time-total"),
  master: $("#master-range"),
  masterOut: $("#master-output"),
  canvas: $("#arrangement-canvas"),
  canvasHint: $("#canvas-hint"),
  mixer: $("#mixer-list"),
  exportWav: $("#export-wav"),
  exportMidi: $("#export-midi"),
  exportStatus: $("#export-status"),
  exportCard: document.querySelector(".export-card"),
  help: $("#help-btn"),
  footerHelp: $("#footer-help"),
  helpDialog: $("#help-dialog"),
  closeHelp: $("#close-help"),
  install: $("#install-btn"),
  toast: $("#toast-stack"),
  live: $("#live-region"),
  melodyEditor: $("#melody-editor"),
  melodyEmpty: $("#melody-empty"),
  melodyStage: $("#melody-stage"),
  melodyStatus: $("#melody-status"),
  melodySelected: $("#melody-selected"),
  melodyLower: $("#melody-lower"),
  melodyHigher: $("#melody-higher"),
  melodyReset: $("#melody-reset"),
  melodyNew: $("#melody-new"),
  stepButtons: document.querySelectorAll("[data-go-step]"),
  stepPanels: document.querySelectorAll("[data-step-panel]"),
  nextButtons: document.querySelectorAll("[data-next-step]"),
  voiceChoices: document.querySelectorAll("[data-voice-choice]"),
  moreToggle: document.querySelector("[data-more-magic]")
};

const transport = new Transport();
let settings = loadSettings();
let arrangement = null;
let dirty = true;
let lastPaint = 0;
let exportBusy = false;
let installPrompt = null;
let tempoTimer = 0;
let seedTimer = 0;
let promptTimer = 0;
let lyricsTimer = 0;
let voiceTimer = 0;
let mixerPartsKey = "";
let guideOverride = false;
let draft = createDraft();
let drafts = loadDrafts();
let selectedDraftId = "";
let rawMode = false;
let currentStep = "vibe";
let selectedMelodyIndex = 0;

const STEP_LABELS = {
  vibe: "Pick a vibe",
  words: "Write your words",
  melody: "Shape the melody",
  play: "Play your song"
};

function setStep(step, options = {}) {
  const target = STEP_LABELS[step] ? step : "vibe";
  currentStep = target;
  for (const panel of els.stepPanels) {
    panel.hidden = panel.dataset.stepPanel !== target;
  }
  for (const button of els.stepButtons) {
    const active = button.dataset.goStep === target;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-current", active ? "step" : "false");
  }
  if (target === "melody" || target === "play") {
    syncMelodyEditor();
    dirty = true;
  }
  if (target === "play") {
    updateTransport();
    dirty = true;
  }
  if (options.focus) {
    const panel = document.querySelector(`[data-step-panel="${target}"]`);
    panel?.scrollIntoView({ behavior: "smooth", block: "start" });
  }
}

function hasMelodyEdits() {
  return Array.isArray(settings.melodyEdits) && settings.melodyEdits.some((value) => value);
}

function clearMelodyEdits() {
  if (!hasMelodyEdits()) return;
  settings = normalizeSettings({ ...settings, melodyEdits: [] });
  selectedMelodyIndex = 0;
  saveSettings(settings);
}

function selectedMelodyNote() {
  const notes = arrangement?.parts?.melody || [];
  if (!notes.length) return null;
  return (
    notes.find(
      (note, index) =>
        (Number.isInteger(note.melodyIndex) ? note.melodyIndex : index) === selectedMelodyIndex
    ) || notes[0]
  );
}

function syncMelodyEditor() {
  if (!els.melodyEditor) return;
  const notes = arrangement?.parts?.melody || [];
  const lyricsReady = arrangement?.mode === "lyrics" && notes.length > 0;
  if (els.melodyEmpty) els.melodyEmpty.hidden = lyricsReady;
  if (els.melodyStage) els.melodyStage.hidden = !lyricsReady;
  if (!lyricsReady) {
    els.melodyEditor.textContent = "";
    if (els.melodySelected) els.melodySelected.textContent = "No melody yet";
    if (els.melodyStatus) {
      els.melodyStatus.textContent = settings.lyrics.trim()
        ? "Pick a voice or regenerate to hear these words."
        : "Write a line of lyrics first, then come back here.";
    }
    return;
  }
  if (!notes.some((note, index) => (Number.isInteger(note.melodyIndex) ? note.melodyIndex : index) === selectedMelodyIndex)) {
    selectedMelodyIndex = Number.isInteger(notes[0].melodyIndex) ? notes[0].melodyIndex : 0;
  }
  const edited = hasMelodyEdits();
  renderMelodyEditor(els.melodyEditor, arrangement, selectedMelodyIndex, (index) => {
    selectedMelodyIndex = index;
    syncMelodyEditor();
  });
  const note = selectedMelodyNote();
  if (els.melodySelected) {
    els.melodySelected.textContent = note
      ? `${note.syllable || note.vowel || "la"} · ${noteName(note.midi)}`
      : "Pick a note";
  }
  if (els.melodyStatus) {
    els.melodyStatus.textContent = `${notes.length} note${notes.length === 1 ? "" : "s"}${
      edited ? " · your melody" : " · generated from your words"
    } · tap a note, then Higher or Lower`;
  }
  if (els.melodyReset) els.melodyReset.disabled = !edited;
}

function noteName(midi) {
  const names = NOTE_NAMES;
  const value = Math.round(Number(midi) || 60);
  return `${names[((value % 12) + 12) % 12]}${Math.floor(value / 12) - 1}`;
}

function nudgeSelectedNote(delta) {
  const note = selectedMelodyNote();
  if (!note) {
    showToast(els.toast, "Write some lyrics first so there is a melody to shape.", "info");
    setStep("words", { focus: true });
    return;
  }
  const edits = Array.isArray(settings.melodyEdits) ? [...settings.melodyEdits] : [];
  const index = Number.isInteger(note.melodyIndex) ? note.melodyIndex : selectedMelodyIndex;
  while (edits.length <= index) edits.push(0);
  const next = clamp((Number(edits[index]) || 0) + delta, -12, 12);
  if (next === edits[index]) {
    showToast(els.toast, "That note is already as high or low as it can go.", "info");
    return;
  }
  edits[index] = next;
  settings = normalizeSettings({ ...settings, melodyEdits: edits });
  saveSettings(settings);
  generate({ autoplay: transport.playing, announce: false }).then(() => {
    syncMelodyEditor();
  });
}

function resetMelody() {
  if (!hasMelodyEdits()) return;
  clearMelodyEdits();
  generate({ autoplay: transport.playing, announce: false });
  showToast(els.toast, "Melody reset to the generated version.", "success");
}

function newMelody() {
  captureForm();
  clearMelodyEdits();
  settings = normalizeSettings({ ...settings, variation: (settings.variation + 1) % 1000 });
  syncControls();
  generate({ autoplay: transport.playing, announce: false }).then(() => {
    syncMelodyEditor();
    showToast(els.toast, "A fresh melody grew from your words.", "success");
  });
}

function syncVoiceChoices() {
  for (const choice of els.voiceChoices) {
    const active = choice.dataset.voiceChoice === settings.voice;
    choice.classList.toggle("is-active", active);
    choice.setAttribute("aria-pressed", String(active));
  }
}

function debounceWithTimer(callback, wait, getTimer, setTimer) {
  return (...args) => {
    clearTimeout(getTimer());
    setTimer(
      setTimeout(() => {
        setTimer(0);
        callback(...args);
      }, wait)
    );
  };
}

const commitTempo = debounceWithTimer(
  () => {
    captureForm();
    generate({ autoplay: transport.playing });
  },
  240,
  () => tempoTimer,
  (value) => {
    tempoTimer = value;
  }
);

const commitSeed = debounceWithTimer(
  () => {
    captureForm();
    generate({ autoplay: transport.playing });
  },
  320,
  () => seedTimer,
  (value) => {
    seedTimer = value;
  }
);

const persistPrompt = debounceWithTimer(
  () => {
    captureForm();
    saveSettings(settings);
  },
  420,
  () => promptTimer,
  (value) => {
    promptTimer = value;
  }
);

const commitLyrics = debounceWithTimer(
  () => {
    captureForm();
    if (els.lyrics?.value.trim() && settings.mode !== "lyrics") {
      settings = applyGuideAutoMute(normalizeSettings({ ...settings, mode: "lyrics" }));
      updateModeControls();
    }
    clearMelodyEdits();
    if (!guideOverride) settings = applyGuideAutoMute(settings);
    generate({ autoplay: transport.playing });
  },
  520,
  () => lyricsTimer,
  (value) => {
    lyricsTimer = value;
  }
);

const commitVoice = debounceWithTimer(
  () => {
    captureForm();
    generate({ autoplay: transport.playing });
  },
  180,
  () => voiceTimer,
  (value) => {
    voiceTimer = value;
  }
);

function option(value, label) {
  const node = document.createElement("option");
  node.value = String(value);
  node.textContent = label;
  return node;
}

function populateControls() {
  els.key.append(...NOTE_NAMES.map((name, index) => option(index, name)));
  els.scale.append(option("auto", "Preset scale"));
  for (const id of SCALE_IDS) {
    els.scale.append(option(id, SCALE_LABELS[id] || id));
  }
  els.bars.append(...BARS_OPTIONS.map((bars) => option(bars, `${bars} bars`)));
}

function syncControls() {
  els.prompt.value = settings.prompt;
  if (els.lyrics) els.lyrics.value = settings.lyrics;
  syncDraftFromSettings();
  els.key.value = String(settings.key);
  els.scale.value = settings.scale;
  els.tempo.value = String(settings.tempo);
  els.tempoOut.textContent = `${settings.tempo} BPM`;
  els.bars.value = String(settings.bars);
  els.seed.value = settings.seed;
  els.master.value = String(Math.round(settings.master * 100));
  els.masterOut.textContent = `${Math.round(settings.master * 100)}%`;
  els.variation.textContent = `Variation ${settings.variation}`;
  els.loop.setAttribute("aria-pressed", String(settings.loop));
  els.loop.classList.toggle("is-on", settings.loop);
  updateModeControls();
  updateLyricsUI();
  updateVoiceUI();
  updatePresetSelection(els.presets, settings.presetId);
  updateSeedHint();
}

function updateVoiceUI() {
  const voice = settings.voice;
  const vocalsOff = voice === "none";
  if (els.voice) els.voice.value = voice;
  if (els.voiceVibrato) {
    els.voiceVibrato.value = String(Math.round(settings.voiceVibrato * 100));
    els.voiceVibrato.disabled = vocalsOff;
  }
  if (els.voiceVibratoOut) {
    els.voiceVibratoOut.textContent = `${Math.round(settings.voiceVibrato * 100)}%`;
  }
  if (els.voiceBreath) {
    els.voiceBreath.value = String(Math.round(settings.voiceBreath * 100));
    els.voiceBreath.disabled = vocalsOff;
  }
  if (els.voiceBreathOut) {
    els.voiceBreathOut.textContent = `${Math.round(settings.voiceBreath * 100)}%`;
  }
  if (els.choirSize) {
    els.choirSize.value = String(settings.choirSize);
    els.choirSize.disabled = voice !== "choir";
  }
  syncVoiceChoices();
}

function updateModeControls() {
  if (!els.modeToggle) return;
  for (const button of els.modeToggle.querySelectorAll("[data-mode]")) {
    const active = button.dataset.mode === settings.mode;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-pressed", String(active));
  }
}

function updateLyricsUI(meta = null) {
  const lyricsMode = settings.mode === "lyrics";
  if (els.lyricsField) els.lyricsField.hidden = false;
  if (els.lyricsHint) els.lyricsHint.hidden = false;
  if (els.lyricsNote) {
    els.lyricsNote.hidden = !lyricsMode;
    els.lyricsNote.textContent =
      settings.voice === "none"
        ? "Original melody generated on-device from your lyrics and seed. Nothing is looked up or sampled."
        : "Formant vocals sing the vowels of each syllable on-device. The melody guide is muted automatically so the vocal leads — unmute Melody in the mixer to hear both.";
  }
  if (!els.lyrics) return;
  const summary = lyricSummary(els.lyrics.value);
  let text = `${summary.text} · original melody guide`;
  if (meta) {
    const extra = meta.overflowLines
      ? ` · ${meta.overflowLines} extra line${meta.overflowLines === 1 ? "" : "s"} not used`
      : "";
    text = `${summary.text} · ${meta.placedLines} phrase${meta.placedLines === 1 ? "" : "s"} · fingerprint ${meta.fingerprint}${extra}`;
  }
  if (els.lyricsHint) els.lyricsHint.textContent = text;
}

function focusLyricsEditor() {
  const firstLine = els.songwriter?.querySelector(".song-line-input");
  if (firstLine) {
    firstLine.focus();
    return;
  }
  if (els.lyrics) els.lyrics.focus();
}

function updateSeedHint() {
  const seed = settings.seed.trim() || settings.prompt.trim() || "softwave";
  els.seedHint.textContent = seed;
}

function formatDraftDate(value) {
  const date = new Date(Number(value) || Date.now());
  try {
    return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  } catch {
    return "";
  }
}

function renderDraftOptions() {
  if (!els.draftSelect) return;
  els.draftSelect.textContent = "";
  els.draftSelect.append(option("", "Current lyrics"));
  for (const entry of drafts) {
    els.draftSelect.append(option(entry.id, `${entry.name} · ${formatDraftDate(entry.updatedAt)}`));
  }
  els.draftSelect.value = drafts.some((entry) => entry.id === selectedDraftId)
    ? selectedDraftId
    : "";
}

function renderWriter() {
  if (!els.songwriter) return;
  renderSongwriter(els.songwriter, draft);
}

function syncDraftFromSettings() {
  draft = textToDraft(settings.lyrics, { title: draft.title });
  renderWriter();
  renderDraftOptions();
}

function commitDraft() {
  if (els.lyrics) els.lyrics.value = draftToText(draft);
  updateLyricsUI();
  commitLyrics();
}

function refreshRhymes(row, text) {
  if (!row) return;
  const stats = lineStats(text);
  renderRhymeChips(row, stats.lastWord ? suggestRhymes(stats.lastWord, 6) : []);
}

function applyRhymeChip(chip) {
  const row = chip.closest(".song-line");
  const section = chip.closest(".song-section");
  const input = row?.querySelector(".song-line-input");
  if (!row || !section || !input) return;
  input.value = replaceLastWord(input.value, chip.dataset.word || "");
  draft = setLine(draft, section.dataset.sectionId, row.dataset.lineId, input.value);
  updateSongLine(row, input.value);
  refreshRhymes(row, input.value);
  commitDraft();
  input.focus();
}

function saveCurrentDraft() {
  const text = draftToText(draft);
  if (!text.trim()) {
    showToast(els.toast, "Write a line before saving a draft.", "info");
    return;
  }
  const suggested = draft.title && draft.title !== "Untitled draft" ? draft.title : "Draft";
  const answer = window.prompt("Name this lyric draft", suggested);
  if (answer === null) return;
  const name = answer.trim().slice(0, 60) || `Draft ${drafts.length + 1}`;
  const entry = {
    id: `draft-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    name,
    text,
    updatedAt: Date.now()
  };
  drafts = [entry, ...drafts].slice(0, 50);
  draft = { ...draft, title: name };
  saveDrafts(drafts);
  selectedDraftId = entry.id;
  renderDraftOptions();
  showToast(els.toast, `Saved “${name}”.`, "success");
}

function deleteSelectedDraft() {
  if (!selectedDraftId) {
    showToast(els.toast, "Select a saved draft to delete.", "info");
    return;
  }
  const entry = drafts.find((item) => item.id === selectedDraftId);
  drafts = drafts.filter((item) => item.id !== selectedDraftId);
  saveDrafts(drafts);
  selectedDraftId = "";
  renderDraftOptions();
  showToast(els.toast, `Deleted “${entry?.name || "draft"}”.`, "success");
}

function loadSelectedDraft() {
  const id = els.draftSelect?.value || "";
  selectedDraftId = id;
  if (!id) return;
  const entry = drafts.find((item) => item.id === id);
  if (!entry) return;
  draft = textToDraft(entry.text, { title: entry.name });
  if (els.lyrics) els.lyrics.value = draftToText(draft);
  renderWriter();
  updateLyricsUI();
  captureForm();
  saveSettings(settings);
  generate({ autoplay: transport.playing });
  showToast(els.toast, `Loaded “${entry.name}”.`, "success");
}

function bindSongwriter() {
  if (els.songwriter) {
    els.songwriter.addEventListener("input", (event) => {
      const input = event.target.closest(".song-line-input");
      if (!input) return;
      const row = input.closest(".song-line");
      const section = input.closest(".song-section");
      if (!row || !section) return;
      draft = setLine(draft, section.dataset.sectionId, row.dataset.lineId, input.value);
      updateSongLine(row, input.value);
      refreshRhymes(row, input.value);
      commitDraft();
    });

    els.songwriter.addEventListener("focusin", (event) => {
      const input = event.target.closest(".song-line-input");
      if (!input) return;
      refreshRhymes(input.closest(".song-line"), input.value);
    });

    els.songwriter.addEventListener("click", (event) => {
      const chip = event.target.closest?.("[data-action='rhyme']");
      if (chip) {
        event.preventDefault();
        applyRhymeChip(chip);
        return;
      }
      const button = event.target.closest?.("[data-action]");
      if (!button) return;
      const action = button.dataset.action;
      if (action === "line-input" || action === "section-type") return;
      const section = button.closest(".song-section");
      const sectionId = section?.dataset.sectionId;
      if (!sectionId) return;
      if (action === "section-up" || action === "section-down") {
        draft = moveSection(draft, sectionId, action === "section-up" ? -1 : 1);
      } else if (action === "line-add") {
        draft = addLine(draft, sectionId);
      } else if (action === "line-remove") {
        const row = button.closest(".song-line");
        if (!row) return;
        draft = removeLine(draft, sectionId, row.dataset.lineId);
      } else if (action === "section-remove") {
        draft = removeSection(draft, sectionId);
      } else {
        return;
      }
      renderWriter();
      commitDraft();
    });

    els.songwriter.addEventListener("change", (event) => {
      const select = event.target.closest(".song-section-select");
      if (!select) return;
      const section = select.closest(".song-section");
      if (!section) return;
      draft = setSectionType(draft, section.dataset.sectionId, select.value);
      commitDraft();
    });
  }

  for (const button of document.querySelectorAll("[data-add-section]")) {
    button.addEventListener("click", () => {
      draft = addSection(draft, button.dataset.addSection);
      renderWriter();
      commitDraft();
    });
  }

  els.draftSave?.addEventListener("click", saveCurrentDraft);
  els.draftDelete?.addEventListener("click", deleteSelectedDraft);
  els.draftSelect?.addEventListener("change", loadSelectedDraft);
  els.rawToggle?.addEventListener("click", () => {
    rawMode = !rawMode;
    if (els.lyricsRaw) els.lyricsRaw.hidden = !rawMode;
    els.rawToggle.setAttribute("aria-pressed", String(rawMode));
    if (rawMode && els.lyrics) els.lyrics.focus();
  });
}

function formValues() {
  return {
    prompt: els.prompt.value,
    mode: settings.mode,
    lyrics: els.lyrics ? els.lyrics.value : "",
    seed: els.seed.value,
    key: els.key.value,
    scale: els.scale.value,
    tempo: els.tempo.value,
    bars: els.bars.value,
    voice: els.voice ? els.voice.value : settings.voice,
    voiceVibrato: els.voiceVibrato ? Number(els.voiceVibrato.value) / 100 : settings.voiceVibrato,
    voiceBreath: els.voiceBreath ? Number(els.voiceBreath.value) / 100 : settings.voiceBreath,
    choirSize: els.choirSize ? Number(els.choirSize.value) : settings.choirSize
  };
}

function captureForm() {
  settings = normalizeSettings({ ...settings, ...formValues() });
  updateSeedHint();
  updateLyricsUI();
  updateVoiceUI();
  els.tempoOut.textContent = `${settings.tempo} BPM`;
  els.variation.textContent = `Variation ${settings.variation}`;
}

function setStatus(message, tone = "") {
  els.exportStatus.textContent = message;
  els.exportStatus.className = tone ? `status-line is-${tone}` : "status-line";
}

function updateTrack() {
  if (!arrangement) return;
  const lyricsMode = arrangement.mode === "lyrics" && arrangement.lyricsMeta;
  els.title.textContent = arrangement.title;
  els.eyebrow.textContent = lyricsMode ? `${arrangement.presetName} · Lyrics` : arrangement.presetName;
  els.meta.textContent = `${arrangement.keyName} ${arrangement.scaleName} · ${arrangement.tempo} BPM · ${arrangement.bars} bars · ${formatTime(arrangement.duration)}`;
  const seedTag = arrangement.seed.length > 20 ? `${arrangement.seed.slice(0, 20)}…` : arrangement.seed;
  const tags = [
    `${arrangement.tempo} BPM`,
    `${arrangement.keyName} ${arrangement.scaleName}`,
    `${arrangement.bars} bars`,
    `seed · ${seedTag}`
  ];
  if (els.legendVocals) els.legendVocals.hidden = arrangement.mode !== "lyrics";
  if (lyricsMode) {
    tags.push(
      `lyrics · ${arrangement.lyricsMeta.syllableCount} syllables`,
      `original · ${arrangement.lyricsMeta.fingerprint}`
    );
    if (arrangement.voice?.voice && arrangement.voice.voice !== "none") {
      tags.push(`voice · ${VOICE_LABELS[arrangement.voice.voice] || arrangement.voice.voice}`);
    }
    updateLyricsUI(arrangement.lyricsMeta);
  }
  renderTags(els.tags, tags);
  els.seek.max = String(arrangement.totalBeats);
  els.seek.value = "0";
  els.total.textContent = formatTime(arrangement.duration);
  els.current.textContent = "0:00";
  els.canvasHint.textContent = `Bar ${formatBars(0)} · ${settings.loop ? "loop on" : "loop off"}`;
  document.title = `${arrangement.title} — Softwave`;
}

function updatePosition(beat) {
  if (!arrangement) return;
  const value = clamp(Number(beat) || 0, 0, arrangement.totalBeats);
  els.current.textContent = formatTime(value * arrangement.secondsPerBeat);
  els.canvasHint.textContent = `Bar ${formatBars(value)} · ${settings.loop ? "loop on" : "loop off"}`;
}

function updateTransport() {
  const playing = transport.playing;
  els.play.classList.toggle("is-playing", playing);
  els.playLabel.textContent = playing ? "Pause" : "Play";
  els.playIcon.textContent = playing ? "❚❚" : "▶";
  els.play.setAttribute("aria-label", playing ? "Pause" : "Play");
  els.stop.disabled = !playing && transport.pausedBeat === 0;
  els.loop.setAttribute("aria-pressed", String(settings.loop));
  els.loop.classList.toggle("is-on", settings.loop);
}

function writeHash() {
  try {
    const next = `#${encodeHash(settings)}`;
    if (location.hash !== next) history.replaceState(null, "", next);
  } catch {
    /* history is unavailable in some embeds */
  }
}

async function refreshMixer() {
  const parts = activeParts(arrangement);
  const key = parts.join(",");
  if (key !== mixerPartsKey) {
    mixerPartsKey = key;
    renderMixer(els.mixer, settings.mix, handleMixChange, parts);
  } else {
    updateMixer(els.mixer, settings.mix, parts);
  }
}

async function generate({ autoplay = false, announce = true } = {}) {
  const next = buildArrangement(arrangementOptions(settings));
  next.mix = normalizeMix(settings.mix, settings.presetId);
  settings.mix = next.mix;
  arrangement = next;
  updateTrack();
  if (currentStep === "melody" || currentStep === "play") syncMelodyEditor();
  refreshMixer();
  setStatus("Ready when you are.");
  dirty = true;
  writeHash();
  saveSettings(settings);

  let audioError = null;
  try {
    await transport.load(arrangement);
    transport.setLoop(settings.loop);
    transport.mix?.setMasterVolume(settings.master);
  } catch (error) {
    audioError = error;
    console.error("Softwave audio unavailable:", error);
    setStatus(`Audio unavailable: ${error.message}`, "error");
  }

  updateTransport();
  if (autoplay && !audioError) {
    try {
      await transport.play(0);
    } catch (error) {
      console.error("Softwave playback failed:", error);
      showToast(els.toast, "Press Play to start audio in this browser.", "error");
    }
    updateTransport();
  }

  if (announce) {
    const message = `“${arrangement.title}” · ${arrangement.tempo} BPM · ${arrangement.bars} bars`;
    els.live.textContent = message;
    showToast(els.toast, message, "success");
  }
}

function selectPreset(id) {
  if (!PRESETS[id]) return;
  captureForm();
  const wasPlaying = transport.playing;
  const preset = PRESETS[id];
  settings = normalizeSettings({
    ...settings,
    presetId: id,
    tempo: preset.tempo,
    scale: "auto",
    mix: defaultMix(id)
  });
  syncControls();
  updateMixer(els.mixer, settings.mix, activeParts(arrangement));
  generate({ autoplay: wasPlaying });
}

async function togglePlay() {
  if (!arrangement) {
    await generate({ autoplay: false, announce: false });
  }
  if (transport.playing) {
    transport.pause();
    const beat = transport.currentBeat();
    els.seek.value = String(beat);
    updatePosition(beat);
    dirty = true;
  } else {
    try {
      await transport.play();
      if (currentStep === "play") celebrate();
    } catch (error) {
      console.error(error);
      showToast(els.toast, "Audio could not start in this browser.", "error");
    }
  }
  updateTransport();
}

function stopPlayback() {
  transport.stop();
  els.seek.value = "0";
  updatePosition(0);
  dirty = true;
  updateTransport();
}

function toggleLoop() {
  settings.loop = !settings.loop;
  transport.setLoop(settings.loop);
  els.loop.setAttribute("aria-pressed", String(settings.loop));
  els.loop.classList.toggle("is-on", settings.loop);
  saveSettings(settings);
  updatePosition(transport.currentBeat());
}

function reroll() {
  captureForm();
  settings.variation = (settings.variation + 1) % 1000;
  syncControls();
  generate({ autoplay: true });
}

function handleMixChange(part, patch) {
  settings.mix = normalizeMix(
    { ...settings.mix, [part]: { ...settings.mix[part], ...patch } },
    settings.presetId
  );
  if (part === "melody" && ("muted" in patch || "solo" in patch)) {
    guideOverride = true;
    settings.guideAutoMuted = false;
  }
  if (arrangement) arrangement.mix = settings.mix;
  transport.setMix(settings.mix);
  updateMixer(els.mixer, settings.mix, activeParts(arrangement));
  saveSettings(settings);
}

function setExportBusy(busy) {
  exportBusy = busy;
  els.exportWav.disabled = busy;
  els.exportMidi.disabled = busy;
  els.exportCard.classList.toggle("is-busy", busy);
}

async function exportWav() {
  if (exportBusy || !arrangement) return;
  const target = arrangement;
  setExportBusy(true);
  setStatus("Rendering offline audio…", "busy");
  await new Promise((resolve) => setTimeout(resolve, 40));
  try {
    const buffer = await renderArrangement(target);
    const blob = wavBlob(buffer);
    const name = `${slugify(target.title)}-${target.tempo}bpm.wav`;
    downloadBlob(blob, name);
    const size = (blob.size / (1024 * 1024)).toFixed(1);
    setStatus(`WAV ready · ${formatTime(buffer.duration)} · ${size} MB`, "ok");
    showToast(els.toast, `Downloaded ${name}`, "success");
    celebrate();
    els.live.textContent = "WAV export finished.";
  } catch (error) {
    console.error("WAV export failed:", error);
    setStatus(`WAV export failed: ${error.message}`, "error");
    showToast(els.toast, "WAV export failed. See the status line.", "error");
  } finally {
    setExportBusy(false);
  }
}

function exportMidi() {
  if (exportBusy || !arrangement) return;
  try {
    setStatus("Writing MIDI…", "busy");
    const blob = midiBlob(arrangement);
    const name = `${slugify(arrangement.title)}-${arrangement.tempo}bpm.mid`;
    downloadBlob(blob, name);
    const tracks = arrangement.mode === "lyrics" && arrangement.voice?.voice !== "none" ? 6 : 5;
    setStatus(`MIDI ready · ${tracks} tracks · ${arrangement.bars} bars`, "ok");
    showToast(els.toast, `Downloaded ${name}`, "success");
    els.live.textContent = "MIDI export finished.";
  } catch (error) {
    console.error("MIDI export failed:", error);
    setStatus(`MIDI export failed: ${error.message}`, "error");
  }
}

async function copyShareLink() {
  writeHash();
  const url = location.href;
  try {
    await navigator.clipboard.writeText(url);
    showToast(els.toast, "Share link copied — same seed, same track.", "success");
  } catch {
    window.prompt("Copy this share link", url);
  }
}

function openHelp() {
  if (typeof els.helpDialog.showModal === "function") {
    els.helpDialog.showModal();
  } else {
    els.helpDialog.setAttribute("open", "");
  }
}

function closeHelp() {
  if (typeof els.helpDialog.close === "function") {
    els.helpDialog.close();
  } else {
    els.helpDialog.removeAttribute("open");
  }
}

function isTyping(target) {
  if (!target) return false;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable;
}

function handleShortcut(event) {
  if (event.metaKey || event.ctrlKey || event.altKey) return;
  if (isTyping(event.target)) return;
  const key = event.key.toLowerCase();

  if (event.key === " " || event.code === "Space") {
    if (event.target.closest?.("button, a, summary")) return;
    event.preventDefault();
    togglePlay();
    return;
  }

  if (key === "g") {
    event.preventDefault();
    captureForm();
    generate({ autoplay: true });
  } else if (key === "r") {
    event.preventDefault();
    reroll();
  } else if (key === "l") {
    event.preventDefault();
    toggleLoop();
  } else if (key === "w") {
    event.preventDefault();
    exportWav();
  } else if (key === "m") {
    event.preventDefault();
    exportMidi();
  } else if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
    if (!arrangement) return;
    event.preventDefault();
    const step = event.shiftKey ? 4 : 1;
    const beat = transport.currentBeat() + (event.key === "ArrowRight" ? step : -step);
    transport.seek(beat);
    els.seek.value = String(clamp(beat, 0, arrangement.totalBeats));
    updatePosition(beat);
    dirty = true;
    updateTransport();
  }
}

function bindEvents() {
  els.generate.addEventListener("click", () => {
    captureForm();
    generate({ autoplay: true });
  });
  els.reroll.addEventListener("click", reroll);
  renderPresets(els.presets, settings.presetId, selectPreset);
  bindSongwriter();

  for (const button of els.stepButtons) {
    button.addEventListener("click", () => setStep(button.dataset.goStep, { focus: true }));
  }
  for (const button of els.nextButtons) {
    button.addEventListener("click", () => setStep(button.dataset.nextStep, { focus: true }));
  }
  for (const choice of els.voiceChoices) {
    choice.addEventListener("click", () => {
      if (!els.voice) return;
      els.voice.value = choice.dataset.voiceChoice;
      els.voice.dispatchEvent(new Event("change"));
    });
  }
  els.melodyHigher?.addEventListener("click", () => nudgeSelectedNote(1));
  els.melodyLower?.addEventListener("click", () => nudgeSelectedNote(-1));
  els.melodyReset?.addEventListener("click", resetMelody);
  els.melodyNew?.addEventListener("click", newMelody);
  setStep(currentStep);

  els.key.addEventListener("change", () => {
    captureForm();
    generate({ autoplay: transport.playing });
  });
  els.scale.addEventListener("change", () => {
    captureForm();
    generate({ autoplay: transport.playing });
  });
  els.bars.addEventListener("change", () => {
    captureForm();
    generate({ autoplay: transport.playing });
  });
  els.tempo.addEventListener("input", () => {
    els.tempoOut.textContent = `${els.tempo.value} BPM`;
    commitTempo();
  });
  els.prompt.addEventListener("input", () => {
    updateSeedHint();
    persistPrompt();
  });
  els.modeToggle?.addEventListener("click", (event) => {
    const button = event.target.closest("[data-mode]");
    if (!button) return;
    const mode = button.dataset.mode === "lyrics" ? "lyrics" : "instrumental";
    if (mode === settings.mode) return;
    captureForm();
    guideOverride = false;
    settings = applyGuideAutoMute(normalizeSettings({ ...settings, mode }));
    syncControls();
    saveSettings(settings);
    generate({ autoplay: transport.playing });
  });
  els.lyrics?.addEventListener("input", () => {
    draft = textToDraft(els.lyrics.value, { title: draft.title });
    renderWriter();
    updateLyricsUI();
    commitLyrics();
  });
  els.voice?.addEventListener("change", () => {
    captureForm();
    guideOverride = false;
    let switched = false;
    if (settings.voice !== "none" && settings.mode !== "lyrics") {
      settings = normalizeSettings({ ...settings, mode: "lyrics" });
      switched = true;
    }
    settings = applyGuideAutoMute(settings);
    syncControls();
    saveSettings(settings);
    if (switched) {
      showToast(els.toast, "Switched to Lyrics melody so the voice can sing your text.", "success");
      focusLyricsEditor();
    }
    generate({ autoplay: transport.playing });
  });
  els.voiceVibrato?.addEventListener("input", () => {
    if (els.voiceVibratoOut) {
      els.voiceVibratoOut.textContent = `${els.voiceVibrato.value}%`;
    }
    commitVoice();
  });
  els.voiceBreath?.addEventListener("input", () => {
    if (els.voiceBreathOut) {
      els.voiceBreathOut.textContent = `${els.voiceBreath.value}%`;
    }
    commitVoice();
  });
  els.choirSize?.addEventListener("change", () => {
    captureForm();
    saveSettings(settings);
    generate({ autoplay: transport.playing });
  });
  els.seed.addEventListener("input", () => {
    updateSeedHint();
    commitSeed();
  });
  els.share.addEventListener("click", copyShareLink);

  els.play.addEventListener("click", togglePlay);
  els.stop.addEventListener("click", stopPlayback);
  els.loop.addEventListener("click", toggleLoop);
  els.seek.addEventListener("input", () => {
    if (!arrangement) return;
    const beat = Number(els.seek.value);
    transport.seek(beat);
    updatePosition(beat);
    dirty = true;
    updateTransport();
  });
  els.master.addEventListener("input", () => {
    settings.master = clamp(Number(els.master.value) / 100, 0, 1);
    els.masterOut.textContent = `${Math.round(settings.master * 100)}%`;
    transport.mix?.setMasterVolume(settings.master);
    saveSettings(settings);
  });

  const initialParts = activeParts(arrangement);
  mixerPartsKey = initialParts.join(",");
  renderMixer(els.mixer, settings.mix, handleMixChange, initialParts);

  els.exportWav.addEventListener("click", exportWav);
  els.exportMidi.addEventListener("click", exportMidi);
  els.help.addEventListener("click", openHelp);
  els.footerHelp.addEventListener("click", openHelp);
  els.closeHelp.addEventListener("click", closeHelp);
  els.helpDialog.addEventListener("click", (event) => {
    if (event.target === els.helpDialog) closeHelp();
  });

  document.addEventListener("keydown", handleShortcut);
  window.addEventListener("hashchange", () => {
    const shared = decodeHash(location.hash);
    if (!shared) return;
    guideOverride = false;
    settings = applyGuideAutoMute(normalizeSettings({ ...settings, ...shared }));
    syncControls();
    updateMixer(els.mixer, settings.mix, activeParts(arrangement));
    generate({ autoplay: false, announce: true });
  });

  transport.onEnd = () => {
    updateTransport();
    els.seek.value = "0";
    updatePosition(0);
    dirty = true;
  };

  if (typeof ResizeObserver === "function") {
    new ResizeObserver(() => {
      dirty = true;
    }).observe(els.canvas);
  } else {
    window.addEventListener("resize", () => {
      dirty = true;
    });
  }

  const theme = window.matchMedia?.("(prefers-color-scheme: dark)");
  theme?.addEventListener?.("change", () => {
    dirty = true;
  });

  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    installPrompt = event;
    els.install.hidden = false;
  });
  window.addEventListener("appinstalled", () => {
    installPrompt = null;
    els.install.hidden = true;
    showToast(els.toast, "Softwave installed.", "success");
  });
  if (window.matchMedia?.("(display-mode: standalone)").matches) {
    els.install.hidden = true;
  }
  els.install.addEventListener("click", async () => {
    if (!installPrompt) {
      showToast(els.toast, "Use your browser menu → Install app.", "info", 4600);
      return;
    }
    installPrompt.prompt();
    try {
      await installPrompt.userChoice;
    } catch {
      /* the user dismissed the prompt */
    }
    installPrompt = null;
    els.install.hidden = true;
  });
}

function frameLoop(timestamp) {
  if (timestamp - lastPaint >= 32) {
    lastPaint = timestamp;
    const position = transport.position();
    if (transport.playing) {
      els.seek.value = String(position.beat);
      updatePosition(position.beat);
      dirty = true;
    }
    if (dirty && arrangement) {
      drawArrangement(els.canvas, arrangement, position.beat);
      dirty = false;
    }
  }
  requestAnimationFrame(frameLoop);
}

function applySharedHash() {
  const shared = decodeHash(location.hash);
  if (!shared) return;
  settings = applyGuideAutoMute(normalizeSettings({ ...settings, ...shared }));
}

function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) return;
  const secure =
    location.protocol === "https:" ||
    location.hostname === "localhost" ||
    location.hostname === "127.0.0.1";
  if (!secure) return;
  const hadController = Boolean(navigator.serviceWorker.controller);
  let refreshing = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!hadController || refreshing) return;
    refreshing = true;
    location.reload();
  });
  navigator.serviceWorker
    .register("sw.js", { updateViaCache: "none" })
    .catch((error) => {
      console.warn("Service worker registration failed:", error);
    });
}

async function init() {
  populateControls();
  els.presetCount.textContent = String(PRESET_ORDER.length);
  applySharedHash();
  syncControls();
  bindEvents();
  updateTransport();
  await generate({ autoplay: false, announce: false });
  registerServiceWorker();
  requestAnimationFrame(frameLoop);
  if (PART_ORDER.length !== Object.keys(PART_LABELS).length) {
    console.warn("Softwave part labels are out of sync.");
  }
  if (PRESET_ORDER.length !== Object.keys(PRESETS).length) {
    console.warn("Softwave preset order is out of sync.");
  }
}

init().catch((error) => {
  console.error("Softwave failed to start:", error);
  setStatus(`Softwave failed to start: ${error.message}`, "error");
});
