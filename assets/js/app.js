import { PART_LABELS, PART_ORDER, buildArrangement, inactiveMixParts, mixerParts } from "./composer.js";
import { aiStatus, generateLyrics } from "./ai.js";
import { Transport } from "./engine.js";
import { midiBlob, wavBlob } from "./export.js";
import { buildLineCards, lineAtBeat, syllableAtBeat } from "./flip.js";
import { lyricSummary } from "./lyrics.js";
import { melodyLockContext, melodyLockFromNotes, melodyLockMatches } from "./melody.js";
import { encodeMp3, mp3Blob } from "./mp3.js";
import { LinePreview } from "./preview.js";
import { getNeuralBank, loadNeuralBank } from "./neural-voice.js";
import { PRESETS, PRESET_ORDER, detectGenres } from "./presets.js";
import { renderArrangement } from "./render.js";
import { FULL_SONG_BARS, expandToFullSong, fullSongSummary } from "./song.js";
import { Speaker, lineTexts, speechSupported } from "./speech.js";
import { SCALE_LABELS, SCALE_IDS } from "./theory.js";
import {
  activateVoiceMix,
  applyGuideAutoMute,
  autoEnableSinging,
  applyTextBlend,
  arrangementOptions,
  decodeHash,
  defaultMix,
  encodeHash,
  ensureAudibleMix,
  isAudibleMix,
  isLeadVoice,
  isSingingWords,
  loadSettings,
  normalizeBlend,
  normalizeMix,
  normalizeSettings,
  requiredMedleyBars,
  saveSettings
} from "./state.js";
import { NOTE_NAMES, $, clamp, downloadBlob, formatBars, formatTime, slugify } from "./util.js";
import { VOICE_LABELS } from "./voice.js";
import {
  celebrate,
  drawArrangement,
  renderMedleyTray,
  renderMelodyEditor,
  renderMixer,
  renderGenreSelect,
  renderPresets,
  renderTags,
  showToast,
  updateGenreSelection,
  updateMixer,
  updatePresetSelection
} from "./ui.js";

const BARS_OPTIONS = [8, 16, 24, 32, 48, 64, 96, 128];

const els = {
  prompt: $("#prompt-input"),
  blendChips: $("#blend-chips"),
  structureStrip: $("#structure-strip"),
  modeToggle: $("#mode-toggle"),
  lyrics: $("#lyrics-input"),
  lyricsHint: $("#lyrics-hint"),
  lyricsNote: $("#lyrics-note"),
  speakLyrics: $("#speak-lyrics"),
  singWords: $("#sing-words-toggle"),
  playSingWords: $("#play-sing-words-toggle"),
  playSingWordsHint: $("#play-sing-words-hint"),
  vocalStatus: $("#vocal-status"),
  voice: $("#voice-select"),
  voiceVibrato: $("#voice-vibrato"),
  voiceVibratoOut: $("#voice-vibrato-output"),
  voiceBreath: $("#voice-breath"),
  voiceBreathOut: $("#voice-breath-output"),
  voiceDiction: $("#voice-diction"),
  voiceDictionOut: $("#voice-diction-output"),
  choirSize: $("#choir-size"),
  legendVocals: $("#legend-vocals"),
  legendHarmony: $("#legend-harmony"),
  presetCount: $("#preset-count"),
  medleyToggle: $("#medley-toggle"),
  medleyPanel: $("#medley-panel"),
  medleyTray: $("#medley-tray"),
  medleyClear: $("#medley-clear"),
  medleyPreview: $("#medley-preview"),
  medleyNote: $("#medley-note"),
  generate: $("#generate-btn"),
  reroll: $("#reroll-btn"),
  songText: $("#song-text"),
  composeVoice: $("#compose-voice"),
  composeBtn: $("#compose-btn"),
  composeHint: $("#compose-hint"),
  aiComposeBtn: $("#ai-compose-btn"),
  aiComposeStatus: $("#ai-compose-status"),
  aiLyricsBtn: $("#ai-lyrics-btn"),
  aiLyricsStatus: $("#ai-lyrics-status"),
  aiBaseUrl: $("#ai-base-url"),
  aiModel: $("#ai-model"),
  aiKey: $("#ai-key"),
  aiClear: $("#ai-clear"),
  aiSettingsStatus: $("#ai-settings-status"),
  genreSelect: $("#genre-select"),
  genreHint: $("#genre-hint"),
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
  exportMp3: $("#export-mp3"),
  exportMidi: $("#export-midi"),
  exportStatus: $("#export-status"),
  exportCard: document.querySelector(".export-card"),
  help: $("#help-btn"),
  footerHelp: $("#footer-help"),
  footerReload: $("#footer-reload"),
  buildBtn: $("#build-btn"),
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
  melodyMatch: $("#melody-match"),
  stepButtons: document.querySelectorAll("[data-go-step]"),
  stepPanels: document.querySelectorAll("[data-step-panel]"),
  nextButtons: document.querySelectorAll("[data-next-step]"),
  voiceChoices: document.querySelectorAll("[data-voice-choice]"),
  smartChordToggle: $("#smart-chord-toggle"),
  moreToggle: document.querySelector("[data-more-magic]"),
  flipCount: $("#flip-count"),
  flipEmpty: $("#flip-empty"),
  flipStage: $("#flip-stage"),
  flipCardsEl: $("#flip-cards"),
  flipHearSynth: $("#flip-hear-synth"),
  flipReference: $("#flip-reference"),
  flipReferenceHint: $("#flip-reference-hint")
};

const transport = new Transport();
const preview = new LinePreview(transport);
const speaker = new Speaker();
let settings = loadSettings();
let arrangement = null;
let dirty = true;
let lastPaint = 0;
let exportBusy = false;
let aiBusy = false;
let aiNote = "";
let installPrompt = null;
let tempoTimer = 0;
let seedTimer = 0;
let promptTimer = 0;
let lyricsTimer = 0;
let voiceTimer = 0;
let guideOverride = false;
let blendManual = false;
let currentStep = "vibe";
let selectedMelodyIndex = 0;
let flipCardsData = [];
let flipCardEls = new Map();
let flipActiveIndex = -1;
let flipSyllableIndex = -1;

const STEP_LABELS = {
  vibe: "Pick a vibe",
  words: "Write your song",
  melody: "Shape the melody",
  flip: "Flip your lines",
  play: "Play your song"
};

function setStep(step, options = {}) {
  const target = STEP_LABELS[step] ? step : "vibe";
  currentStep = target;
  stopSpeech();
  if (target !== "flip") preview.stop();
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
  if (target === "flip") {
    renderFlipPanel();
    dirty = true;
  } else {
    clearFlipHighlight();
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

function clearMelodyLock() {
  if (!settings.melodyLock && !hasMelodyEdits()) return;
  settings = normalizeSettings({ ...settings, melodyLock: null, melodyEdits: [] });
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
    if (els.melodyMatch) {
      els.melodyMatch.disabled = true;
      els.melodyMatch.setAttribute("aria-pressed", "false");
      els.melodyMatch.classList.remove("is-on");
      els.melodyMatch.textContent = "Match words to melody";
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
  const locked = Boolean(settings.melodyLock);
  if (els.melodyStatus) {
    els.melodyStatus.textContent = `${notes.length} note${notes.length === 1 ? "" : "s"}${
      locked
        ? edited
          ? " · locked melody · your edits"
          : " · locked melody · words fitted"
        : edited
          ? " · your melody"
          : " · generated from your words"
    } · tap a note, then Higher or Lower`;
  }
  if (els.melodyReset) els.melodyReset.disabled = !edited;
  if (els.melodyMatch) {
    els.melodyMatch.disabled = !lyricsReady;
    els.melodyMatch.setAttribute("aria-pressed", String(locked));
    els.melodyMatch.classList.toggle("is-on", locked);
    els.melodyMatch.textContent = locked ? "Unlock melody" : "Match words to melody";
  }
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
  const index = settings.melodyLock && Number.isInteger(note.lockIndex)
    ? note.lockIndex
    : Number.isInteger(note.melodyIndex)
      ? note.melodyIndex
      : selectedMelodyIndex;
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
  clearMelodyLock();
  settings = normalizeSettings({ ...settings, variation: (settings.variation + 1) % 1000 });
  syncControls();
  generate({ autoplay: transport.playing, announce: false }).then(() => {
    syncMelodyEditor();
    showToast(els.toast, "A fresh melody grew from your words.", "success");
  });
}

async function toggleMelodyMatch() {
  if (settings.melodyLock) {
    clearMelodyLock();
    await generate({ autoplay: transport.playing, announce: false });
    syncMelodyEditor();
    showToast(els.toast, "Melody unlocked. Your words grow a new tune again.", "success");
    return;
  }

  captureForm();
  if (settings.mode !== "lyrics" || !settings.lyrics.trim()) {
    showToast(els.toast, "Write some lyrics first so there is a melody to match.", "info");
    setStep("words", { focus: true });
    return;
  }
  if (!arrangement || arrangement.mode !== "lyrics" || arrangement.lyrics !== settings.lyrics.trim()) {
    await generate({ autoplay: transport.playing, announce: false });
  }
  if (!arrangement?.parts?.melody?.length) {
    showToast(els.toast, "There is no melody to match yet.", "info");
    return;
  }

  const lock = melodyLockFromNotes(arrangement.parts.melody, {
    barsPerLine: arrangement.lyricsMeta?.barsPerLine,
    capacity: arrangement.lyricsMeta?.capacity,
    context: melodyLockContext(settings)
  });
  if (!lock) {
    showToast(els.toast, "That melody could not be locked. Try again.", "error");
    return;
  }

  settings = normalizeSettings({ ...settings, melodyLock: lock, melodyEdits: [] });
  selectedMelodyIndex = 0;
  saveSettings(settings);
  await generate({ autoplay: transport.playing, announce: false });
  syncMelodyEditor();
  showToast(els.toast, "Melody locked. New words will fit these notes.", "success");
}

function syncVoiceChoices() {
  for (const choice of els.voiceChoices) {
    const active = choice.dataset.voiceChoice === settings.voice;
    choice.classList.toggle("is-active", active);
    choice.setAttribute("aria-pressed", String(active));
  }
}

function syncSmartChordUI() {
  if (!els.smartChordToggle) return;
  els.smartChordToggle.setAttribute("aria-pressed", String(settings.smartChord));
  els.smartChordToggle.classList.toggle("is-on", settings.smartChord);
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
      settings = normalizeSettings({ ...settings, mode: "lyrics" });
      updateModeControls();
    }
    if (!settings.melodyLock) clearMelodyEdits();
    settings = withAudibleVoice(settings);
    if (!guideOverride) settings = applyGuideAutoMute(settings);
    updateVoiceUI();
    updateLyricsUI();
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

function medleyActive() {
  return Array.isArray(settings.medley) && settings.medley.length > 0;
}

function updateBlendChips() {
  const container = els.blendChips;
  if (!container) return;
  container.textContent = "";
  const entries = Array.isArray(settings.blend) ? settings.blend : [];
  if (!entries.length) {
    container.hidden = true;
    return;
  }
  container.hidden = false;
  for (const entry of entries) {
    const preset = PRESETS[entry.id];
    if (!preset) continue;
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "blend-chip";
    chip.dataset.preset = entry.id;
    chip.style.setProperty("--preset-accent", preset.accent || "#7a5cc4");
    chip.textContent = `${preset.name} ${Math.round(entry.weight * 100)}%`;
    chip.title = "Remove from the blend";
    chip.addEventListener("click", () => {
      blendManual = true;
      settings = normalizeSettings({
        ...settings,
        blend: settings.blend.filter((item) => item.id !== entry.id)
      });
      syncControls();
      saveSettings(settings);
      generate({ autoplay: transport.playing });
    });
    container.append(chip);
  }
}

function sectionBarsPreview(section) {
  const lines = section.lines?.length || 0;
  if (lines > 0) return Math.min(16, Math.max(4, Math.ceil((lines * 2) / 4) * 4));
  const kind = section.kind || "Section";
  if (["Intro", "Outro", "Pre-Chorus", "Bridge", "Breakdown"].includes(kind)) return 4;
  return 8;
}

function syncBarsControl() {
  if (!els.bars) return;
  let auto = els.bars.querySelector('option[data-auto]');
  const text = els.lyrics ? els.lyrics.value : settings.lyrics;
  const structured = Boolean(arrangement?.structure) || lyricSummary(text).hasStructure;
  if (structured) {
    if (!auto) {
      auto = document.createElement("option");
      auto.dataset.auto = "1";
      auto.value = "__auto";
      els.bars.append(auto);
    }
    auto.textContent = arrangement?.structure
      ? `Auto · ${arrangement.bars} bars`
      : "Auto (from tags)";
    els.bars.value = "__auto";
    els.bars.disabled = true;
  } else {
    if (auto) auto.remove();
    els.bars.disabled = false;
    const value = String(settings.bars);
    if (![...els.bars.options].some((option) => option.value === value)) {
      for (const extra of els.bars.querySelectorAll("option[data-dynamic]")) extra.remove();
      const extra = document.createElement("option");
      extra.dataset.dynamic = "1";
      extra.value = value;
      extra.textContent = `${value} bars`;
      els.bars.append(extra);
    }
    els.bars.value = value;
  }
}

function updateStructureStrip() {
  const container = els.structureStrip;
  if (!container) return;
  const text = els.lyrics ? els.lyrics.value : settings.lyrics;
  const analysis = lyricSummary(text);
  if (!analysis.hasStructure) {
    container.hidden = true;
    container.textContent = "";
    return;
  }
  container.hidden = false;
  container.textContent = "";
  const list = document.createElement("div");
  list.className = "structure-list";
  for (const section of analysis.sections) {
    const chip = document.createElement("span");
    chip.className = "structure-chip";
    const bars = sectionBarsPreview(section);
    chip.textContent = `${section.name} · ${bars}`;
    if (section.styles?.length) chip.dataset.styles = section.styles.join(",");
    if (section.tempo) chip.dataset.tempo = `${section.tempo} BPM`;
    else if ((section.tempoMultiplier || 1) !== 1) {
      chip.dataset.tempo = section.tempoMultiplier < 1 ? "half-time" : "double-time";
    }
    list.append(chip);
  }
  container.append(list);
  const note = document.createElement("p");
  note.className = "structure-note";
  const total = analysis.sections.reduce((sum, section) => sum + sectionBarsPreview(section), 0);
  note.textContent = `${analysis.sections.length} sections · about ${total} bars`;
  container.append(note);
  syncBarsControl();
}

function sectionPreviewText() {
  if (arrangement?.sections?.length && arrangement.medley?.length) {
    return arrangement.sections
      .map((section) => {
        if (section.name === "Intro") return "Intro";
        if (section.name === "Outro") return "Outro";
        return arrangement.presets?.[section.genreId]?.name || PRESETS[section.genreId]?.name || section.genreId;
      })
      .join(" · ");
  }
  if (!settings.medley.length) return "";
  const names = settings.medley.map((id) => PRESETS[id]?.name || id);
  return ["Intro", ...names, "Outro"].join(" · ");
}

function syncMedleyUI() {
  const on = medleyActive();
  if (els.medleyToggle) {
    els.medleyToggle.setAttribute("aria-pressed", String(on));
    els.medleyToggle.classList.toggle("is-on", on);
  }
  if (els.medleyPanel) els.medleyPanel.hidden = !on;
  if (els.medleyClear) els.medleyClear.disabled = !on;
  if (els.medleyTray) {
    renderMedleyTray(els.medleyTray, on ? settings.medley : [], {
      onMove: moveMedley,
      onRemove: removeMedley
    });
  }
  if (els.medleyPreview) {
    els.medleyPreview.textContent = on ? sectionPreviewText() : "";
  }
  if (els.medleyNote) {
    if (!on) {
      els.medleyNote.textContent = "";
    } else if (settings.medley.length < 2) {
      els.medleyNote.textContent = "Add another genre to hear a medley.";
    } else {
      const minimum = requiredMedleyBars(settings.medley.length);
      els.medleyNote.textContent = `Each genre gets an 8-bar section · song is at least ${minimum} bars.`;
    }
  }
  updatePresetSelection(els.presets, on ? settings.medley : (settings.blend.length ? settings.blend.map((entry) => entry.id) : settings.presetId));
}

function syncGenreSelect() {
  const activeId = medleyActive()
    ? settings.medley[0]
    : settings.blend[0]?.id ?? settings.presetId;
  updateGenreSelection(els.genreSelect, activeId);
  if (!els.genreHint) return;
  let hint = "";
  if (medleyActive()) {
    const names = settings.medley.map((id) => PRESETS[id]?.name || id);
    hint =
      settings.medley.length > 1
        ? `Medley: ${names.join(" + ")}`
        : `Medley: ${names[0]} — add another genre to blend sections`;
  } else if (settings.blend.length > 1) {
    const parts = settings.blend.map(
      (entry) => `${PRESETS[entry.id]?.name || entry.id} ${Math.round(entry.weight * 100)}%`
    );
    hint = `Blending: ${parts.join(" + ")}`;
  }
  els.genreHint.textContent = hint;
  els.genreHint.hidden = !hint;
}

function updateMedley(nextIds) {
  captureForm();
  const wasPlaying = transport.playing;
  const medley = normalizeSettings({ ...settings, medley: nextIds }).medley;
  const presetId = medley[0] ?? settings.presetId;
  settings = normalizeSettings({
    ...settings,
    medley,
    presetId,
    scale: medley.length ? "auto" : settings.scale,
    mix: defaultMix(presetId, medley)
  });
  syncControls();
  if (arrangement) syncMixer();
  generate({ autoplay: wasPlaying });
}

function toggleMedley() {
  updateMedley(medleyActive() ? [] : [settings.presetId]);
}

function clearMedley() {
  if (medleyActive()) updateMedley([]);
}

function moveMedley(index, delta) {
  const ids = settings.medley.slice();
  const target = index + delta;
  if (target < 0 || target >= ids.length) return;
  const [id] = ids.splice(index, 1);
  ids.splice(target, 0, id);
  updateMedley(ids);
}

function removeMedley(id) {
  updateMedley(settings.medley.filter((value) => value !== id));
}

function syncControls() {
  els.prompt.value = settings.prompt;
  if (els.lyrics) els.lyrics.value = settings.lyrics;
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
  updateStructureStrip();
  updateVoiceUI();
  updateBlendChips();
  syncBarsControl();
  syncMedleyUI();
  syncGenreSelect();
  syncSmartChordUI();
  updateSeedHint();
  updateComposeHint();
  syncAiInputs();
  updateAiUI();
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
  if (els.voiceDiction) {
    els.voiceDiction.value = String(Math.round(settings.voiceDiction * 100));
    els.voiceDiction.disabled = vocalsOff;
  }
  if (els.voiceDictionOut) {
    els.voiceDictionOut.textContent = `${Math.round(settings.voiceDiction * 100)}%`;
  }
  if (els.choirSize) {
    els.choirSize.value = String(settings.choirSize);
    els.choirSize.disabled = voice !== "choir";
  }
  if (els.composeVoice) els.composeVoice.value = settings.composeVoice;
  syncVoiceChoices();
  updateFlipReferenceUI();
  updateSingWordsUI();
}

function updateModeControls() {
  if (!els.modeToggle) return;
  for (const button of els.modeToggle.querySelectorAll("[data-mode]")) {
    const active = button.dataset.mode === settings.mode;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-pressed", String(active));
  }
  updateSingWordsUI();
}

function updateSingWordsUI() {
  const lyricText = els.lyrics ? els.lyrics.value : settings.lyrics;
  const hasLyrics = String(lyricText ?? "").trim().length > 0;
  const singing = settings.mode === "lyrics" && isLeadVoice(settings.voice) && hasLyrics;
  for (const button of [els.singWords, els.playSingWords]) {
    if (!button) continue;
    button.setAttribute("aria-pressed", String(singing));
    button.classList.toggle("is-on", singing);
    button.disabled = !hasLyrics;
    button.title = !hasLyrics
      ? "Write some words first, then sing them."
      : singing
        ? "Your words are the vocal. Turn off to keep the lyric melody without vocals."
        : "Use your typed words as the sung vocal (included in exports).";
  }
  if (els.playSingWordsHint) {
    if (!hasLyrics) {
      els.playSingWordsHint.textContent = "Write words in Step 2 to sing them.";
    } else if (singing) {
      const voice = VOICE_LABELS[settings.voice] || settings.voice;
      els.playSingWordsHint.textContent = `Sung with ${voice} · included in playback and exports`;
    } else if (settings.mode === "lyrics") {
      els.playSingWordsHint.textContent =
        settings.voice === "blend"
          ? "Quiet text blend · press to sing with a lead voice"
          : "Lyric melody only · turn on to add the singing voice";
    } else {
      els.playSingWordsHint.textContent = "Words drive the melody in Lyrics melody · turn on to sing them";
    }
  }
  updateVocalStatus();
}

function updateVocalStatus() {
  const node = els.vocalStatus;
  if (!node) return;
  const lyricText = els.lyrics ? els.lyrics.value : settings.lyrics;
  const hasLyrics = String(lyricText ?? "").trim().length > 0;
  const voice = settings.voice;
  const inLyrics = arrangement ? arrangement.mode === "lyrics" : settings.mode === "lyrics";
  const notes = arrangement?.parts?.vocals?.length;
  let state = "idle";
  let message;
  if (!hasLyrics) {
    message = "Vocals off — write words in Step 2 to add them.";
  } else if (!inLyrics) {
    message = "Vocals off — switch to Lyrics melody or press Sing my words.";
  } else if (voice === "none") {
    message = "Vocals off — choose a lead voice or press Sing my words.";
  } else if (notes === 0) {
    message = "Vocals lane is empty — add singable words or reroll the seed.";
    state = "warn";
  } else if (voice === "blend") {
    const engine = getNeuralBank() ? "CHiAKi bank" : "synth fallback";
    message =
      notes == null
        ? `Text blend on — quiet vocal layer under the band · ${engine}.`
        : `Text blend on — ${notes} quiet vocal note${notes === 1 ? "" : "s"} under the band · ${engine}.`;
    state = "on";
  } else if (
    PART_ORDER.some((part) => settings.mix?.[part]?.solo) &&
    !settings.mix?.vocals?.solo
  ) {
    message = "Another lane is soloed in the Mixer — unmute it to hear the vocals.";
    state = "warn";
  } else if (settings.mix?.vocals?.muted) {
    message = "Vocals lane is muted in the Mixer — unmute Vocals to hear them.";
    state = "warn";
  } else if ((settings.mix?.vocals?.volume ?? 0) <= 0.02) {
    message = "Vocals volume is 0% — raise the Vocals lane.";
    state = "warn";
  } else {
    const label = VOICE_LABELS[voice] || voice;
    const count = notes == null ? "" : ` · ${notes} vocal note${notes === 1 ? "" : "s"}`;
    const engine = getNeuralBank() ? "CHiAKi bank" : "synth fallback";
    message = `Singing: ${label}${count} · ${engine} · in playback and exports`;
    state = "on";
  }
  node.textContent = message;
  node.dataset.state = state;
}

function toggleSingWords() {
  captureForm();
  const turningOn = !isSingingWords(settings);
  if (!turningOn) {
    guideOverride = false;
    settings = normalizeSettings({ ...settings, voice: "none" });
    settings = applyGuideAutoMute(settings);
    showToast(els.toast, "Vocals off — the lyric melody stays, without a vocal.", "info");
  } else {
    if (!settings.lyrics.trim()) {
      showToast(els.toast, "Write some words first, then sing them.", "info");
      focusLyricsEditor();
      return;
    }
    guideOverride = false;
    const voice = isLeadVoice(settings.voice) ? settings.voice : "female";
    settings = normalizeSettings({ ...settings, mode: "lyrics", voice });
    settings = activateVoiceMix(settings);
    settings = applyGuideAutoMute(settings);
    showToast(els.toast, `Singing your words with ${VOICE_LABELS[voice] || voice}.`, "success");
  }
  syncControls();
  saveSettings(settings);
  generate({ autoplay: transport.playing || turningOn });
}

function updateLyricsUI(meta = null) {
  updateSingWordsUI();
  updateStructureStrip();
  const lyricsMode = settings.mode === "lyrics";
  if (els.lyricsNote) {
    els.lyricsNote.hidden = !lyricsMode;
    els.lyricsNote.textContent =
      settings.voice === "none"
        ? "Original melody generated on-device from your lyrics and seed. Nothing is looked up or sampled."
        : settings.voice === "blend"
          ? "Text blend adds a quiet, chord-aware vocal layer from the local CHiAKi voice bank under the melody. If the bank is unavailable, the formant synth takes over. The melody guide stays audible and a diatonic Harmony lane doubles the vocal a third or sixth below — mute Harmony in the mixer to remove it."
          : "Soft female, Male and Choir sing from a local CHiAKi voice bank; Diction applies sampled consonants (raise it for the clearest words), and the formant synth takes over if the bank cannot load. The melody guide is muted automatically so the vocal leads — unmute Melody in the mixer to hear both. A diatonic Harmony lane doubles it a third or sixth below.";
  }
  if (!els.lyrics) return;
  const summary = lyricSummary(els.lyrics.value);
  const lines = `${summary.lineCount} line${summary.lineCount === 1 ? "" : "s"}`;
  const syllables = `${summary.syllableCount} syllable${summary.syllableCount === 1 ? "" : "s"}`;
  const sectionTotal = summary.hasStructure ? summary.sectionCount : summary.stanzaCount;
  const sections = `${sectionTotal} section${sectionTotal === 1 ? "" : "s"}`;
  let text = `${lines} · ${syllables} · ${sections}`;
  if (meta) {
    if (meta.barsPerLine) {
      text += ` · ${meta.barsPerLine} bar${meta.barsPerLine === 1 ? "" : "s"} per line`;
    }
    if (meta.overflowLines) {
      text += ` · ${meta.overflowLines} line${meta.overflowLines === 1 ? "" : "s"} do not fit the arrangement`;
    } else if (meta.placedLines) {
      text += ` · ${meta.placedLines} phrase${meta.placedLines === 1 ? "" : "s"} placed`;
    }
    if (meta.overflowSyllables) {
      text += ` · ${meta.overflowSyllables} syllable${meta.overflowSyllables === 1 ? "" : "s"} do not fit this melody`;
    }
  }
  const length = els.lyrics.value.length;
  if (length >= 3600) text += ` · ${length}/4000 characters`;
  if (els.lyricsHint) els.lyricsHint.textContent = text;
}

function updateComposeHint() {
  if (!els.composeHint || !els.songText) return;
  const raw = els.songText.value;
  if (!raw.trim()) {
    els.composeHint.textContent =
      "Write a few lines and press Compose — Softwave builds a full 64-bar song and sings it in your chosen voice.";
    return;
  }
  const summary = fullSongSummary(raw);
  if (!summary.text) {
    els.composeHint.textContent = "Add at least one lyric line to compose a song.";
    return;
  }
  const seconds = FULL_SONG_BARS * 4 * (60 / Math.max(1, settings.tempo));
  els.composeHint.textContent = `${summary.sections} sections · ${summary.lines} lines · ${FULL_SONG_BARS} bars · about ${formatTime(seconds)} at ${settings.tempo} BPM`;
}

function syncAiInputs() {
  if (els.aiBaseUrl) els.aiBaseUrl.value = settings.ai.baseUrl;
  if (els.aiModel) els.aiModel.value = settings.ai.model;
  if (els.aiKey) els.aiKey.value = settings.ai.apiKey;
}

function captureAiForm() {
  settings = normalizeSettings({
    ...settings,
    ai: {
      baseUrl: els.aiBaseUrl ? els.aiBaseUrl.value : settings.ai.baseUrl,
      model: els.aiModel ? els.aiModel.value : settings.ai.model,
      apiKey: els.aiKey ? els.aiKey.value : settings.ai.apiKey
    }
  });
  saveSettings(settings);
  updateAiUI();
}

function aiConfigMessage() {
  const status = aiStatus(settings.ai);
  if (status.configured) {
    return `AI lyrics ready: ${status.model} via ${status.host}. The key stays in this browser and is never shared.`;
  }
  if (status.needsKey) {
    return "Offline lyric writer — add an API key or point the base URL at a local OpenAI-compatible server.";
  }
  return "Offline lyric writer.";
}

function updateAiUI() {
  const composeLabel = aiBusy ? "Writing lyrics…" : "Write lyrics with AI";
  const lyricsLabel = aiBusy ? "Writing…" : "Write with AI";
  if (els.aiComposeBtn) {
    els.aiComposeBtn.disabled = aiBusy;
    els.aiComposeBtn.setAttribute("aria-busy", String(aiBusy));
    els.aiComposeBtn.textContent = composeLabel;
  }
  if (els.aiLyricsBtn) {
    els.aiLyricsBtn.disabled = aiBusy;
    els.aiLyricsBtn.setAttribute("aria-busy", String(aiBusy));
    els.aiLyricsBtn.textContent = lyricsLabel;
  }
  if (els.aiClear) els.aiClear.disabled = aiBusy;
  const message = aiBusy ? "Writing lyrics…" : aiNote || aiConfigMessage();
  if (els.aiComposeStatus) els.aiComposeStatus.textContent = message;
  if (els.aiLyricsStatus) els.aiLyricsStatus.textContent = message;
  if (els.aiSettingsStatus) els.aiSettingsStatus.textContent = aiConfigMessage();
}

function composeSong() {
  const raw = els.songText ? els.songText.value : "";
  if (!raw.trim()) {
    showToast(els.toast, "Write some words first, then compose.", "info");
    els.songText?.focus();
    return;
  }
  const expanded = expandToFullSong(raw);
  if (!expanded) {
    showToast(els.toast, "Add at least one lyric line to compose a song.", "info");
    els.songText?.focus();
    return;
  }
  const chosen = els.composeVoice?.value;
  const voice = ["female", "male", "choir"].includes(chosen) ? chosen : settings.composeVoice;
  captureForm();
  guideOverride = false;
  settings = normalizeSettings({
    ...settings,
    lyrics: expanded,
    mode: "lyrics",
    voice,
    composeVoice: voice,
    melodyEdits: [],
    melodyLock: null
  });
  settings = activateVoiceMix(settings);
  settings = applyGuideAutoMute(settings);
  syncControls();
  saveSettings(settings);
  setStep("play");
  generate({ autoplay: true });
  showToast(
    els.toast,
    `Composed a full ${FULL_SONG_BARS}-bar song with ${VOICE_LABELS[voice] || voice}.`,
    "success"
  );
}

function currentLyricStyles() {
  const ids = settings.medley.length
    ? settings.medley
    : settings.blend.length
      ? settings.blend
          .slice()
          .sort((a, b) => b.weight - a.weight)
          .map((entry) => entry.id)
      : [settings.presetId];
  return ids.map((id) => PRESETS[id]?.name || id);
}

async function applyLyricsToWords(text, { autoplay = transport.playing } = {}) {
  els.lyrics.value = text;
  updateLyricsUI();
  syncSpeechUI();
  captureForm();
  if (settings.mode !== "lyrics") {
    settings = normalizeSettings({ ...settings, mode: "lyrics" });
    updateModeControls();
  }
  if (!settings.melodyLock) clearMelodyEdits();
  settings = withAudibleVoice(settings);
  if (!guideOverride) settings = applyGuideAutoMute(settings);
  updateVoiceUI();
  updateLyricsUI();
  await generate({ autoplay });
}

async function writeAiLyrics(target) {
  if (aiBusy) return;
  captureForm();
  captureAiForm();
  const prompt = settings.prompt.trim();
  const styles = currentLyricStyles();
  aiBusy = true;
  aiNote = "";
  updateAiUI();
  try {
    await transport.resumeIfSuspended();
  } catch {
    /* Audio may unlock on the next explicit Play or tap. */
  }
  let result = null;
  try {
    result = await generateLyrics({
      config: settings.ai,
      prompt,
      genres: styles,
      tempo: settings.tempo,
      seed: settings.seed,
      presetName: PRESETS[settings.presetId]?.name || settings.presetId
    });
  } catch (error) {
    console.error("AI lyric writer failed:", error);
  }
  aiBusy = false;
  if (!result || !result.text) {
    aiNote = "Could not write lyrics just now. Try again.";
    updateAiUI();
    showToast(els.toast, "Could not write lyrics just now. Try again.", "error");
    return;
  }
  if (target === "compose") {
    els.songText.value = result.text;
    updateComposeHint();
    els.composeBtn?.focus();
  } else {
    await applyLyricsToWords(result.text, { autoplay: true });
    focusLyricsEditor();
  }
  if (result.source === "ai") {
    aiNote = `AI lyrics ready from ${result.model}.`;
  } else if (result.error) {
    aiNote = `Wrote lyrics locally after an AI error: ${result.error}`;
  } else {
    aiNote = "Wrote lyrics locally.";
  }
  updateAiUI();
  if (result.source === "ai") {
    showToast(
      els.toast,
      target === "compose"
        ? "AI wrote the lyrics — review them, then press Compose full song."
        : "AI wrote the lyrics and refreshed the melody.",
      "success"
    );
  } else if (result.error) {
    showToast(els.toast, `${result.error} Wrote lyrics locally instead.`, "info", 7000);
  } else {
    showToast(
      els.toast,
      "Wrote lyrics locally. Add an AI key under Song text to draft with a cloud model.",
      "info",
      6000
    );
  }
}

function clearFlipHighlight() {
  for (const entry of flipCardEls.values()) {
    entry.article.classList.remove("is-current");
    for (const item of entry.syllables) item.el.classList.remove("is-sung");
  }
  flipActiveIndex = -1;
  flipSyllableIndex = -1;
}

function syncFlipHighlight(beat) {
  if (!flipCardsData.length) return;
  const card = lineAtBeat(flipCardsData, beat);
  const nextActive = card ? card.index : -1;
  const nextSyllable = card ? syllableAtBeat(card, beat) : -1;
  if (nextActive === flipActiveIndex && nextSyllable === flipSyllableIndex) return;
  flipActiveIndex = nextActive;
  flipSyllableIndex = nextSyllable;
  for (const [index, entry] of flipCardEls) {
    const active = index === flipActiveIndex;
    entry.article.classList.toggle("is-current", active);
    entry.syllables.forEach((item, syllableIndex) => {
      item.el.classList.toggle("is-sung", active && syllableIndex === flipSyllableIndex);
    });
  }
}

function updateFlipReferenceUI() {
  const voice = settings.voice;
  if (els.flipReference) els.flipReference.disabled = voice === "none";
  if (!els.flipReferenceHint) return;
  if (voice === "none") {
    els.flipReferenceHint.textContent =
      "Pick a voice to hear a reference sample. The audition still plays the melody guide.";
  } else if (voice === "choir" || voice === "blend") {
    els.flipReferenceHint.textContent =
      "Choir and Text blend references are derived from the female reference clip; the song uses the CHiAKi voice bank with formant fallback.";
  } else {
    els.flipReferenceHint.textContent =
      "Reference clips are short Edge TTS previews for comparison; the song uses the local CHiAKi voice bank with formant fallback.";
  }
}

function speechSources() {
  return lineTexts(arrangement?.lyricsMeta || els.lyrics?.value || settings.lyrics || "");
}

function stopSpeech() {
  speaker.cancel();
}

function syncSpeechUI() {
  if (!els.speakLyrics) return;
  const supported = speechSupported();
  const hasLines = speechSources().length > 0;
  els.speakLyrics.disabled = !supported || !hasLines;
  els.speakLyrics.title = !supported
    ? "Spoken preview is not available in this browser."
    : hasLines
      ? "Speak your words with the device voice (not part of the song or exports)."
      : "Write some words first.";
}

function speakLyricsNow() {
  const texts = speechSources();
  if (!texts.length) {
    showToast(els.toast, "Write some words first.", "info");
    return;
  }
  preview.stop();
  if (transport.playing) transport.pause();
  updateTransport();
  if (!speaker.speakLines(texts)) {
    showToast(els.toast, "Spoken preview is not available in this browser.", "error");
  }
}

function speakLineText(text) {
  const value = String(text ?? "").trim();
  if (!value) return;
  preview.stop();
  if (transport.playing) transport.pause();
  updateTransport();
  if (!speaker.speak(value)) {
    showToast(els.toast, "Spoken preview is not available in this browser.", "error");
  }
}

function renderFlipPanel() {
  const lyricsReady = arrangement?.mode === "lyrics" && arrangement?.lyricsMeta?.lines?.length;
  if (els.flipEmpty) els.flipEmpty.hidden = Boolean(lyricsReady);
  if (els.flipStage) els.flipStage.hidden = !lyricsReady;
  flipCardsData = [];
  flipCardEls = new Map();
  flipActiveIndex = -1;
  flipSyllableIndex = -1;
  if (els.flipCardsEl) els.flipCardsEl.textContent = "";
  if (!lyricsReady) {
    if (els.flipCount) {
      els.flipCount.textContent = arrangement?.mode === "lyrics" ? "No lines yet" : "Instrumental";
    }
    updateFlipReferenceUI();
    return;
  }

  flipCardsData = buildLineCards(arrangement);
  const placed = flipCardsData.filter((card) => card.placed).length;
  if (els.flipCount) {
    els.flipCount.textContent = `${flipCardsData.length} line${
      flipCardsData.length === 1 ? "" : "s"
    } · ${placed} placed`;
  }

  for (const card of flipCardsData) {
    const article = document.createElement("article");
    article.className = "flip-card";
    article.dataset.flipIndex = String(card.index);
    if (!card.placed) article.classList.add("is-unplaced");

    const backId = `flip-back-${card.index}`;
    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "flip-toggle";
    toggle.setAttribute("aria-controls", backId);
    toggle.setAttribute("aria-expanded", "false");

    const meta = document.createElement("span");
    meta.className = "flip-card-meta";
    meta.textContent = `Line ${card.index + 1} · Stanza ${card.stanza + 1}`;
    const text = document.createElement("span");
    text.className = "flip-card-text";
    text.textContent = card.text;
    const hint = document.createElement("span");
    hint.className = "flip-card-hint";
    hint.textContent = card.placed ? "Tap to flip" : "Doesn't fit the arrangement";
    toggle.append(meta, text, hint);

    const detail = document.createElement("div");
    detail.className = "flip-detail";
    detail.id = backId;
    detail.hidden = true;

    const syllableRow = document.createElement("div");
    syllableRow.className = "flip-syllables";
    const tokens = card.syllableTokens.length
      ? card.syllableTokens
      : card.notes.map((note) => note.syllable || "la");
    const syllableEls = [];
    tokens.forEach((token, syllableIndex) => {
      const note = card.notes[syllableIndex];
      const chip = document.createElement(note ? "button" : "span");
      chip.className = "flip-syllable";
      chip.textContent = token || "•";
      if (note) {
        chip.type = "button";
        chip.dataset.flipSyllable = String(syllableIndex);
        chip.addEventListener("click", (event) => {
          event.stopPropagation();
          seekToBeat(note.beat);
          syncFlipHighlight(Number(note.beat) + 1e-4);
        });
      } else {
        chip.classList.add("is-missing");
      }
      syllableRow.append(chip);
      syllableEls.push({ el: chip, note });
    });

    const actions = document.createElement("div");
    actions.className = "flip-card-actions";
    const hear = document.createElement("button");
    hear.type = "button";
    hear.className = "button button-quiet button-small";
    hear.textContent = "Hear line";
    hear.disabled = !card.placed;
    hear.addEventListener("click", (event) => {
      event.stopPropagation();
      playFlipLine(card);
    });
    const seek = document.createElement("button");
    seek.type = "button";
    seek.className = "button button-quiet button-small";
    seek.textContent = "Seek here";
    seek.disabled = !card.placed;
    seek.addEventListener("click", (event) => {
      event.stopPropagation();
      seekToBeat(card.startBeat);
      syncFlipHighlight(Number(card.startBeat) + 1e-4);
    });
    const say = document.createElement("button");
    say.type = "button";
    say.className = "button button-quiet button-small";
    say.textContent = "Say words";
    say.disabled = !card.text || !speechSupported();
    say.title = speechSupported()
      ? "Speak this line with your device voice (not part of the song)"
      : "Spoken preview is not available in this browser.";
    say.addEventListener("click", (event) => {
      event.stopPropagation();
      speakLineText(card.text);
    });
    actions.append(hear, seek, say);
    detail.append(syllableRow, actions);

    if (!card.placed) {
      const note = document.createElement("p");
      note.className = "flip-card-note";
      note.textContent =
        "This line doesn't fit the arrangement. Shorten it, add bars, or lock a melody.";
      detail.append(note);
    }

    toggle.addEventListener("click", () => {
      const open = toggle.getAttribute("aria-expanded") === "true";
      toggle.setAttribute("aria-expanded", String(!open));
      detail.hidden = open;
      article.classList.toggle("is-flipped", !open);
      hint.textContent = open ? "Tap to flip" : "Tap to close";
    });

    article.append(toggle, detail);
    els.flipCardsEl?.append(article);
    flipCardEls.set(card.index, { article, toggle, detail, syllables: syllableEls });
  }

  updateFlipReferenceUI();
  syncFlipHighlight(transport.position().beat);
}

function seekToBeat(beat) {
  if (!arrangement) return;
  stopSpeech();
  preview.stop();
  const target = clamp(Number(beat) || 0, 0, arrangement.totalBeats - 0.0001);
  transport.seek(target);
  const current = transport.currentBeat();
  els.seek.value = String(current);
  updatePosition(current);
  dirty = true;
  updateTransport();
}

async function playFlipLine(card) {
  if (!arrangement || !card?.placed) return;
  stopSpeech();
  const started = await preview.playLine(arrangement, card.index);
  if (!started) {
    showToast(els.toast, "This line has no audio to preview.", "info");
    return;
  }
  transport.pausedBeat = card.startBeat;
  els.seek.value = String(card.startBeat);
  updatePosition(card.startBeat);
  dirty = true;
  updateTransport();
  syncFlipHighlight(Number(card.startBeat) + 1e-4);
}

async function hearFlipSynth() {
  if (!arrangement) return;
  stopSpeech();
  const started = await preview.audition(arrangement, settings.voice);
  if (!started) {
    showToast(els.toast, "The voice audition could not start.", "error");
    return;
  }
  updateTransport();
  const beat = transport.currentBeat();
  els.seek.value = String(beat);
  updatePosition(beat);
  dirty = true;
}

async function hearFlipReference() {
  if (!arrangement) return;
  stopSpeech();
  const ok = await preview.reference(settings.voice);
  if (!ok) {
    showToast(els.toast, "Reference sample unavailable. Check the local audio files.", "error");
    return;
  }
  updateTransport();
  const beat = transport.currentBeat();
  els.seek.value = String(beat);
  updatePosition(beat);
  dirty = true;
}

function focusLyricsEditor() {
  els.lyrics?.focus();
}

function updateSeedHint() {
  const seed = settings.seed.trim() || settings.prompt.trim() || "softwave";
  els.seedHint.textContent = seed;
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
    bars: els.bars.value === "__auto" ? settings.bars : els.bars.value,
    voice: els.voice ? els.voice.value : settings.voice,
    voiceVibrato: els.voiceVibrato ? Number(els.voiceVibrato.value) / 100 : settings.voiceVibrato,
    voiceBreath: els.voiceBreath ? Number(els.voiceBreath.value) / 100 : settings.voiceBreath,
    voiceDiction: els.voiceDiction ? Number(els.voiceDiction.value) / 100 : settings.voiceDiction,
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

function withAudibleVoice(next = settings) {
  const normalized = applyTextBlend(normalizeSettings(next));
  return normalized.mode === "lyrics" ? activateVoiceMix(normalized) : normalized;
}

let audioUnlockArmed = false;

function armAudioUnlock(retry) {
  if (audioUnlockArmed) return;
  audioUnlockArmed = true;
  showToast(els.toast, "Tap anywhere or press any key to enable sound.", "info", 6000);
  const events = ["pointerdown", "keydown", "touchstart"];
  const handler = async () => {
    for (const type of events) window.removeEventListener(type, handler, true);
    audioUnlockArmed = false;
    try {
      await transport.resumeIfSuspended();
      await retry?.();
    } catch (error) {
      console.error("Audio unlock failed:", error);
    }
  };
  for (const type of events) window.addEventListener(type, handler, true);
}

function isAudioBlocked(error) {
  return String(error?.message || "") === "audio-blocked";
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
  const maxTempo = arrangement.tempoRange?.max ?? arrangement.tempo;
  const minTempo = arrangement.tempoRange?.min ?? arrangement.tempo;
  const tempoLabel =
    maxTempo !== minTempo ? `${minTempo}–${maxTempo} BPM` : `${arrangement.tempo} BPM`;
  els.meta.textContent = `${arrangement.keyName} ${arrangement.scaleName} · ${tempoLabel} · ${arrangement.bars} bars · ${formatTime(arrangement.duration)}`;
  const seedTag = arrangement.seed.length > 20 ? `${arrangement.seed.slice(0, 20)}…` : arrangement.seed;
  const tags = [
    tempoLabel,
    `${arrangement.keyName} ${arrangement.scaleName}`,
    `${arrangement.bars} bars`,
    `seed · ${seedTag}`
  ];
  if (arrangement.medley?.length >= 2) {
    tags.push(`medley · ${arrangement.medley.length} genres`);
  }
  if (els.legendVocals) els.legendVocals.hidden = arrangement.mode !== "lyrics";
  if (els.legendHarmony) els.legendHarmony.hidden = arrangement.mode !== "lyrics";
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
  syncMedleyUI();
  document.title = `${arrangement.title} — Softwave`;
}

function updatePosition(beat) {
  if (!arrangement) return;
  const value = clamp(Number(beat) || 0, 0, arrangement.totalBeats);
  els.current.textContent = formatTime(
    arrangement.beatToSeconds ? arrangement.beatToSeconds(value) : value * arrangement.secondsPerBeat
  );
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

function syncMixer() {
  if (!els.mixer) return;
  const lanes = mixerParts();
  const inactive = inactiveMixParts(arrangement);
  const rendered = Array.from(
    els.mixer.querySelectorAll(".mix-strip"),
    (strip) => strip.dataset.part
  );
  const stale = rendered.length !== lanes.length || rendered.some((part, i) => part !== lanes[i]);
  if (stale) {
    renderMixer(els.mixer, settings.mix, handleMixChange, lanes, inactive);
  } else {
    updateMixer(els.mixer, settings.mix, lanes, inactive);
  }
}

let neuralFallbackWarned = false;

async function ensureNeuralBank() {
  if (getNeuralBank()) return true;
  try {
    await loadNeuralBank();
    return true;
  } catch (error) {
    console.warn("Neural voice bank unavailable; using the softer synth fallback.", error);
    if (!neuralFallbackWarned) {
      neuralFallbackWarned = true;
      showToast(
        els.toast,
        "Voice bank unavailable; using the softer synth fallback. Serve the app over HTTP for the natural voices.",
        "info",
        6000
      );
    }
    return false;
  }
}

async function refreshMixer() {
  syncMixer();
}

async function generate({ autoplay = false, announce = true } = {}) {
  preview.stop();
  stopSpeech();
  await ensureNeuralBank();
  if (settings.melodyLock && !melodyLockMatches(settings.melodyLock, settings)) {
    settings = normalizeSettings({ ...settings, melodyLock: null, melodyEdits: [] });
    selectedMelodyIndex = 0;
    showToast(els.toast, "Melody unlocked because the song settings changed.", "info");
  }
  const next = buildArrangement(arrangementOptions(settings));
  next.mix = normalizeMix(settings.mix, settings.presetId, settings.medley, settings.blend);
  settings.mix = next.mix;
  if (settings.bars !== next.bars) {
    settings.bars = next.bars;
  }
  syncBarsControl();
  arrangement = next;
  updateTrack();
  syncSpeechUI();
  if (currentStep === "melody" || currentStep === "play") syncMelodyEditor();
  if (currentStep === "flip") renderFlipPanel();
  refreshMixer();
  setStatus("Ready when you are.");
  dirty = true;
  writeHash();
  saveSettings(settings);

  const resumeBeat = transport.currentBeat();
  let audioError = null;
  try {
    await transport.load(arrangement);
    transport.setLoop(settings.loop);
    transport.setMasterVolume(settings.master);
  } catch (error) {
    audioError = error;
    console.error("Softwave audio unavailable:", error);
    setStatus(`Audio unavailable: ${error.message}`, "error");
  }

  updateTransport();
  if (autoplay && !audioError) {
    try {
      await transport.play(resumeBeat);
    } catch (error) {
      console.error("Softwave playback failed:", error);
      if (isAudioBlocked(error)) armAudioUnlock(() => transport.play(resumeBeat));
      else showToast(els.toast, "Press Play to start audio in this browser.", "error");
    }
    updateTransport();
  }

  if (announce) {
    const message = `“${arrangement.title}” · ${arrangement.tempo} BPM · ${arrangement.bars} bars`;
    els.live.textContent = message;
    showToast(els.toast, message, "success");
  }
}

function selectPreset(id, { single = false } = {}) {
  if (!PRESETS[id]) return;
  if (!single && medleyActive()) {
    const next = settings.medley.includes(id)
      ? settings.medley.filter((value) => value !== id)
      : [...settings.medley, id];
    updateMedley(next);
    return;
  }
  captureForm();
  const wasPlaying = transport.playing;
  const preset = PRESETS[id];
  const blend = [{ id, weight: 1 }];
  blendManual = true;
  selectedMelodyIndex = 0;
  settings = normalizeSettings({
    ...settings,
    presetId: id,
    medley: [],
    blend,
    tempo: preset.tempo,
    scale: "auto",
    melodyLock: null,
    melodyEdits: [],
    mix: defaultMix(id, [], blend)
  });
  syncControls();
  syncMixer();
  generate({ autoplay: wasPlaying });
}

async function togglePlay() {
  preview.stop();
  stopSpeech();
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
      if (isAudioBlocked(error)) armAudioUnlock(() => togglePlay());
      else showToast(els.toast, "Audio could not start in this browser.", "error");
    }
  }
  updateTransport();
}

function stopPlayback() {
  preview.stop();
  stopSpeech();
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
    settings.presetId,
    settings.medley,
    settings.blend
  );
  if (part === "melody" && ("muted" in patch || "solo" in patch)) {
    guideOverride = true;
    settings.guideAutoMuted = false;
  }
  if (arrangement) arrangement.mix = settings.mix;
  transport.setMix(settings.mix);
  syncMixer();
  updateVocalStatus();
  saveSettings(settings);
}

function setExportBusy(busy) {
  exportBusy = busy;
  els.exportWav.disabled = busy;
  els.exportMp3.disabled = busy;
  els.exportMidi.disabled = busy;
  els.exportCard.classList.toggle("is-busy", busy);
}

function currentExportArrangement() {
  captureForm();
  const target = buildArrangement(arrangementOptions(settings));
  target.mix = normalizeMix(settings.mix, settings.presetId, settings.medley, settings.blend);
  settings.mix = target.mix;
  saveSettings(settings);
  return target;
}

async function exportWav() {
  if (exportBusy || !arrangement) return;
  const target = currentExportArrangement();
  setExportBusy(true);
  setStatus("Rendering offline audio…", "busy");
  await new Promise((resolve) => setTimeout(resolve, 40));
  try {
    const buffer = await renderArrangement(target, { sampleRate: 48000, master: settings.master });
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

async function exportMp3() {
  if (exportBusy || !arrangement) return;
  const target = currentExportArrangement();
  const hasVocals =
    target.mode === "lyrics" && target.voice?.voice && target.voice.voice !== "none";
  setExportBusy(true);
  setStatus("Rendering offline audio…", "busy");
  await new Promise((resolve) => setTimeout(resolve, 40));
  try {
    const buffer = await renderArrangement(target, { sampleRate: 48000, master: settings.master });
    setStatus("Encoding MP3… 0%", "busy");
    const bytes = await encodeMp3(buffer, {
      bitrate: 256,
      onProgress: (percent) => setStatus(`Encoding MP3… ${percent}%`, "busy")
    });
    const blob = mp3Blob(bytes);
    const name = `${slugify(target.title)}-${target.tempo}bpm.mp3`;
    downloadBlob(blob, name);
    const size = (blob.size / (1024 * 1024)).toFixed(1);
    const vocalNote = hasVocals ? " · vocals + harmony" : "";
    setStatus(`MP3 ready · ${formatTime(buffer.duration)} · ${size} MB${vocalNote}`, "ok");
    showToast(els.toast, `Downloaded ${name}`, "success");
    celebrate();
    els.live.textContent = "MP3 export finished.";
  } catch (error) {
    console.error("MP3 export failed:", error);
    setStatus(`MP3 export failed: ${error.message}`, "error");
    showToast(els.toast, "MP3 export failed. See the status line.", "error");
  } finally {
    setExportBusy(false);
  }
}

function exportMidi() {
  if (exportBusy || !arrangement) return;
  try {
    const target = currentExportArrangement();
    setStatus("Writing MIDI…", "busy");
    const blob = midiBlob(target);
    const name = `${slugify(target.title)}-${target.tempo}bpm.mid`;
    downloadBlob(blob, name);
    const tracks =
      (target.smartChord === false ? 5 : 6) +
      (target.mode === "lyrics" && target.voice?.voice !== "none" ? 1 : 0);
    setStatus(`MIDI ready · ${tracks} tracks · ${target.bars} bars`, "ok");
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
  } else if (key === "p") {
    event.preventDefault();
    exportMp3();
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
  const primeAudio = () => {
    transport.resumeIfSuspended().catch(() => {});
    window.removeEventListener("pointerdown", primeAudio, true);
    window.removeEventListener("keydown", primeAudio, true);
  };
  window.addEventListener("pointerdown", primeAudio, true);
  window.addEventListener("keydown", primeAudio, true);
  els.generate.addEventListener("click", () => {
    captureForm();
    generate({ autoplay: true });
  });
  els.reroll.addEventListener("click", reroll);
  els.composeBtn?.addEventListener("click", composeSong);
  els.songText?.addEventListener("input", updateComposeHint);
  els.composeVoice?.addEventListener("change", () => {
    settings = normalizeSettings({ ...settings, composeVoice: els.composeVoice.value });
    saveSettings(settings);
  });
  els.aiComposeBtn?.addEventListener("click", () => {
    writeAiLyrics("compose");
  });
  els.aiLyricsBtn?.addEventListener("click", () => {
    writeAiLyrics("lyrics");
  });
  for (const input of [els.aiBaseUrl, els.aiModel, els.aiKey]) {
    input?.addEventListener("change", () => {
      aiNote = "";
      captureAiForm();
      syncAiInputs();
      updateAiUI();
    });
  }
  els.aiClear?.addEventListener("click", () => {
    if (els.aiKey) els.aiKey.value = "";
    aiNote = "API key cleared.";
    captureAiForm();
    syncAiInputs();
    updateAiUI();
    showToast(els.toast, "API key cleared from this browser.", "info");
  });
  renderPresets(els.presets, medleyActive() ? settings.medley : (settings.blend.length ? settings.blend.map((entry) => entry.id) : settings.presetId), selectPreset);
  renderGenreSelect(els.genreSelect, (id) => selectPreset(id, { single: true }));
  syncGenreSelect();
  syncMedleyUI();
  els.medleyToggle?.addEventListener("click", toggleMedley);
  els.medleyClear?.addEventListener("click", clearMedley);
  els.smartChordToggle?.addEventListener("click", () => {
    captureForm();
    settings = normalizeSettings({ ...settings, smartChord: !settings.smartChord });
    syncSmartChordUI();
    saveSettings(settings);
    generate({ autoplay: transport.playing });
  });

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
  els.flipHearSynth?.addEventListener("click", hearFlipSynth);
  els.flipReference?.addEventListener("click", () => {
    hearFlipReference().catch((error) => console.error("Reference sample failed:", error));
  });
  els.speakLyrics?.addEventListener("click", speakLyricsNow);
  els.melodyHigher?.addEventListener("click", () => nudgeSelectedNote(1));
  els.melodyLower?.addEventListener("click", () => nudgeSelectedNote(-1));
  els.melodyReset?.addEventListener("click", resetMelody);
  els.melodyNew?.addEventListener("click", newMelody);
  els.melodyMatch?.addEventListener("click", toggleMelodyMatch);
  setStep(currentStep);
  syncSpeechUI();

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
    blendManual = false;
    settings.blend = detectGenres(els.prompt.value);
    updateBlendChips();
    syncGenreSelect();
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
    settings = applyGuideAutoMute(withAudibleVoice({ ...settings, mode }));
    syncControls();
    saveSettings(settings);
    generate({ autoplay: transport.playing });
  });
  els.lyrics?.addEventListener("input", () => {
    updateLyricsUI();
    syncSpeechUI();
    commitLyrics();
  });
  els.singWords?.addEventListener("click", toggleSingWords);
  els.playSingWords?.addEventListener("click", toggleSingWords);
  els.voice?.addEventListener("change", () => {
    captureForm();
    guideOverride = false;
    settings = normalizeSettings(settings);
    let switched = false;
    if (settings.voice !== "none" && settings.mode !== "lyrics") {
      settings = normalizeSettings({ ...settings, mode: "lyrics" });
      switched = true;
    }
    if (settings.mode === "lyrics") settings = activateVoiceMix(settings);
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
  els.voiceDiction?.addEventListener("input", () => {
    if (els.voiceDictionOut) {
      els.voiceDictionOut.textContent = `${els.voiceDiction.value}%`;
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
    transport.setMasterVolume(settings.master);
    saveSettings(settings);
  });

  renderMixer(els.mixer, settings.mix, handleMixChange, mixerParts(), inactiveMixParts(arrangement));

  els.exportWav.addEventListener("click", exportWav);
  els.exportMp3.addEventListener("click", exportMp3);
  els.exportMidi.addEventListener("click", exportMidi);
  els.help.addEventListener("click", openHelp);
  els.footerHelp.addEventListener("click", openHelp);
  els.footerReload?.addEventListener("click", reloadLatest);
  els.buildBtn?.addEventListener("click", reloadLatest);
  els.closeHelp.addEventListener("click", closeHelp);
  els.helpDialog.addEventListener("click", (event) => {
    if (event.target === els.helpDialog) closeHelp();
  });

  document.addEventListener("keydown", handleShortcut);
  window.addEventListener("hashchange", () => {
    const shared = decodeHash(location.hash);
    if (!shared) return;
    preview.stop();
    guideOverride = false;
    const hadSilentMix = !isAudibleMix(settings);
    settings = ensureAudibleMix(
      applyGuideAutoMute(
        autoEnableSinging(withAudibleVoice({ ...settings, melodyEdits: [], melodyLock: null, ...shared }))
      )
    );
    if (hadSilentMix) {
      showToast(els.toast, "Restored an audible mix so you can hear the song.", "info", 5000);
    }
    syncControls();
    syncMixer();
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

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stopSpeech();
  });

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
    if (currentStep === "flip") syncFlipHighlight(position.beat);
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
  settings = applyGuideAutoMute(
    autoEnableSinging(withAudibleVoice({ ...settings, melodyEdits: [], melodyLock: null, ...shared }))
  );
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

async function reloadLatest() {
  try {
    if ("caches" in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map((key) => caches.delete(key)));
    }
    if (navigator.serviceWorker) {
      const registrations = await navigator.serviceWorker.getRegistrations();
      await Promise.all(registrations.map((registration) => registration.unregister()));
    }
  } catch (error) {
    console.warn("Cache reset failed:", error);
  }
  const url = new URL(location.href);
  url.searchParams.set("fresh", Date.now().toString(36));
  location.replace(url.toString());
}

async function init() {
  populateControls();
  els.presetCount.textContent = String(PRESET_ORDER.length);
  applySharedHash();
  const hadSilentMix = !isAudibleMix(settings);
  settings = ensureAudibleMix(applyGuideAutoMute(autoEnableSinging(withAudibleVoice(settings))));
  if (hadSilentMix) {
    showToast(els.toast, "Restored an audible mix so you can hear the song.", "info", 5000);
  }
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
