import { PART_ORDER, PART_LABELS, PART_COLORS, activeParts } from "./composer.js";
import { PRESETS, PRESET_CATEGORIES, PRESET_ORDER } from "./presets.js";
import { clamp, midiToName } from "./util.js";

const PRESET_EMOJI = {
  lofi: "☕",
  ambient: "🌌",
  cinematic: "🎬",
  synthwave: "🕹️",
  chill: "🌴",
  uplifting: "🌞",
  citypop: "🌇",
  downtempo: "🌙",
  triphop: "💨",
  vaporwave: "📼",
  dreamy: "☁️",
  melancholic: "🌧️",
  suspense: "🕯️",
  focus: "🎯",
  sleep: "😴",
  meditation: "🧘",
  workout: "🏃",
  gaming: "🎮",
  pop: "🎤",
  viralpop: "🚀",
  cinematiclofi: "🎞️",
  edmambient: "🛸",
  synthlayers: "🎛️",
  soundtrack: "🎻",
  slowburn: "🐢",
  epiclayers: "🏔️",
  liveconcert: "🎫",
  addictivemantra: "📿",
  etherealpads: "🌫️",
  airypads: "🪁",
  cathedralreverb: "⛪",
  widestereo: "🔊",
  midtempo: "⏱️",
  modaldrift: "🌀",
  duetglow: "👥"
};

const CATEGORY_EMOJI = {
  subgenre: "🎧",
  atmosphere: "🌈",
  production: "🎚️",
  functional: "✨"
};

export function renderPresets(container, activeId, onSelect) {
  if (!container) return;
  container.textContent = "";
  for (const category of PRESET_CATEGORIES) {
    const ids = PRESET_ORDER.filter((id) => PRESETS[id]?.category === category.id);
    if (!ids.length) continue;

    const group = document.createElement("div");
    group.className = "preset-group";
    group.dataset.category = category.id;

    const label = document.createElement("p");
    label.className = "preset-group-label";
    label.textContent = `${CATEGORY_EMOJI[category.id] || "🎵"} ${category.name}`;

    const list = document.createElement("div");
    list.className = "preset-list";
    list.setAttribute("role", "group");
    list.setAttribute("aria-label", category.name);

    for (const id of ids) {
      const preset = PRESETS[id];
      const button = document.createElement("button");
      button.type = "button";
      button.className = "preset-chip";
      button.dataset.preset = id;
      button.style.setProperty("--preset-accent", preset.accent || "#7a5cc4");
      button.setAttribute("aria-pressed", "false");

      const emoji = document.createElement("span");
      emoji.className = "preset-emoji";
      emoji.setAttribute("aria-hidden", "true");
      emoji.textContent = PRESET_EMOJI[id] || "🎵";

      const name = document.createElement("span");
      name.className = "preset-name";
      name.textContent = preset.name;

      const tagline = document.createElement("span");
      tagline.className = "preset-tagline";
      tagline.textContent = preset.tagline;

      button.append(emoji, name, tagline);
      button.addEventListener("click", () => onSelect(id));
      list.append(button);
    }

    group.append(label, list);
    container.append(group);
  }
  updatePresetSelection(container, activeId);
}

export function updatePresetSelection(container, active) {
  if (!container) return;
  const ids = Array.isArray(active) ? active : active == null ? [] : [active];
  for (const button of container.querySelectorAll("[data-preset]")) {
    const index = ids.indexOf(button.dataset.preset);
    const isActive = index >= 0;
    button.classList.toggle("is-active", isActive);
    button.setAttribute("aria-pressed", String(isActive));
    if (isActive && ids.length > 1) {
      button.dataset.medleyIndex = String(index + 1);
    } else {
      delete button.dataset.medleyIndex;
    }
  }
}

export function renderGenreSelect(container, onSelect) {
  if (!container) return;
  container.textContent = "";
  for (const category of PRESET_CATEGORIES) {
    const ids = PRESET_ORDER.filter((id) => PRESETS[id]?.category === category.id);
    if (!ids.length) continue;
    const group = document.createElement("optgroup");
    group.label = category.name;
    for (const id of ids) {
      const preset = PRESETS[id];
      const option = document.createElement("option");
      option.value = id;
      option.textContent = `${PRESET_EMOJI[id] || "🎵"} ${preset.name}`;
      group.append(option);
    }
    container.append(group);
  }
  container.addEventListener("change", () => {
    if (container.value) onSelect(container.value);
  });
}

export function updateGenreSelection(container, activeId) {
  if (!container) return;
  const id = PRESETS[activeId] ? activeId : PRESETS[container.value] ? container.value : "lofi";
  container.value = id;
}

export function renderMedleyTray(container, medley, handlers = {}) {
  if (!container) return;
  container.textContent = "";
  medley.forEach((id, index) => {
    const preset = PRESETS[id];
    if (!preset) return;
    const chip = document.createElement("div");
    chip.className = "medley-chip";
    chip.dataset.preset = id;
    chip.style.setProperty("--preset-accent", preset.accent || "#7a5cc4");

    const number = document.createElement("span");
    number.className = "medley-index";
    number.textContent = String(index + 1);
    number.setAttribute("aria-hidden", "true");

    const emoji = document.createElement("span");
    emoji.className = "medley-emoji";
    emoji.setAttribute("aria-hidden", "true");
    emoji.textContent = PRESET_EMOJI[id] || "🎵";

    const words = document.createElement("span");
    words.className = "medley-words";
    const name = document.createElement("span");
    name.className = "medley-name";
    name.textContent = preset.name;
    words.append(name);
    if (index === 0) {
      const badge = document.createElement("span");
      badge.className = "medley-anchor";
      badge.textContent = "Anchor";
      words.append(badge);
    }

    const actions = document.createElement("span");
    actions.className = "medley-actions";

    const up = document.createElement("button");
    up.type = "button";
    up.className = "medley-action";
    up.textContent = "↑";
    up.title = `Move ${preset.name} earlier`;
    up.setAttribute("aria-label", `Move ${preset.name} earlier`);
    up.disabled = index === 0;
    up.addEventListener("click", () => handlers.onMove?.(index, -1));

    const down = document.createElement("button");
    down.type = "button";
    down.className = "medley-action";
    down.textContent = "↓";
    down.title = `Move ${preset.name} later`;
    down.setAttribute("aria-label", `Move ${preset.name} later`);
    down.disabled = index === medley.length - 1;
    down.addEventListener("click", () => handlers.onMove?.(index, 1));

    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "medley-action medley-remove";
    remove.textContent = "✕";
    remove.title = `Remove ${preset.name}`;
    remove.setAttribute("aria-label", `Remove ${preset.name} from the medley`);
    remove.addEventListener("click", () => handlers.onRemove?.(id));

    actions.append(up, down, remove);
    chip.append(number, emoji, words, actions);
    container.append(chip);
  });
}

export function renderMixer(container, mix, onChange, parts = PART_ORDER, inactiveParts = []) {
  if (!container) return;
  const inactive = new Set(inactiveParts);
  container.textContent = "";
  for (const part of parts) {
    const state = mix?.[part] || { volume: 0.5, muted: false, solo: false };
    const strip = document.createElement("div");
    strip.className = "mix-strip";
    strip.classList.toggle("is-inactive", inactive.has(part));
    strip.dataset.part = part;
    strip.style.setProperty("--mix-color", PART_COLORS[part]);

    const head = document.createElement("div");
    head.className = "mix-head";

    const dot = document.createElement("span");
    dot.className = "mix-dot";
    dot.setAttribute("aria-hidden", "true");

    const words = document.createElement("div");
    words.className = "mix-words";
    const name = document.createElement("span");
    name.className = "mix-name";
    name.textContent = PART_LABELS[part];
    const value = document.createElement("span");
    value.className = "mix-value";
    value.textContent = `${Math.round(state.volume * 100)}%`;
    words.append(name, value);
    head.append(dot, words);

    const range = document.createElement("input");
    range.type = "range";
    range.min = "0";
    range.max = "100";
    range.step = "1";
    range.value = String(Math.round(state.volume * 100));
    range.setAttribute("aria-label", `${PART_LABELS[part]} volume`);
    range.addEventListener("input", () => {
      onChange(part, { volume: Number(range.value) / 100 });
    });

    const buttons = document.createElement("div");
    buttons.className = "mix-buttons";

    const mute = document.createElement("button");
    mute.type = "button";
    mute.className = "mix-toggle";
    mute.textContent = "M";
    mute.title = `Mute ${PART_LABELS[part]}`;
    mute.setAttribute("aria-label", `Mute ${PART_LABELS[part]}`);
    mute.setAttribute("aria-pressed", "false");
    mute.addEventListener("click", () => {
      const current = container.querySelector(`[data-part="${part}"]`);
      const muted = current?.classList.contains("is-muted") ?? false;
      onChange(part, { muted: !muted });
    });

    const solo = document.createElement("button");
    solo.type = "button";
    solo.className = "mix-toggle";
    solo.textContent = "S";
    solo.title = `Solo ${PART_LABELS[part]}`;
    solo.setAttribute("aria-label", `Solo ${PART_LABELS[part]}`);
    solo.setAttribute("aria-pressed", "false");
    solo.addEventListener("click", () => {
      const current = container.querySelector(`[data-part="${part}"]`);
      const soloed = current?.classList.contains("is-solo") ?? false;
      onChange(part, { solo: !soloed });
    });

    buttons.append(mute, solo);
    strip.append(head, range, buttons);
    container.append(strip);
  }
  updateMixer(container, mix, parts, inactiveParts);
}

export function updateMixer(container, mix, parts = PART_ORDER, inactiveParts = []) {
  if (!container || !mix) return;
  const inactive = new Set(inactiveParts);
  for (const part of parts) {
    const strip = container.querySelector(`[data-part="${part}"]`);
    if (!strip) continue;
    const state = mix[part] || { volume: 0.5, muted: false, solo: false };
    const range = strip.querySelector('input[type="range"]');
    const value = strip.querySelector(".mix-value");
    const [mute, solo] = strip.querySelectorAll(".mix-toggle");
    const percent = Math.round(clamp(state.volume, 0, 1) * 100);
    if (range) range.value = String(percent);
    if (value) value.textContent = `${percent}%`;
    strip.classList.toggle("is-muted", Boolean(state.muted));
    strip.classList.toggle("is-solo", Boolean(state.solo));
    strip.classList.toggle("is-inactive", inactive.has(part));
    if (mute) {
      mute.classList.toggle("is-on", Boolean(state.muted));
      mute.setAttribute("aria-pressed", String(Boolean(state.muted)));
    }
    if (solo) {
      solo.classList.toggle("is-on", Boolean(state.solo));
      solo.setAttribute("aria-pressed", String(Boolean(state.solo)));
    }
  }
}

export function renderTags(container, values) {
  if (!container) return;
  container.textContent = "";
  for (const value of values) {
    if (!value) continue;
    const tag = document.createElement("span");
    tag.className = "tag";
    tag.textContent = value;
    container.append(tag);
  }
}

const DRUM_HEIGHT = {
  kick: 0.76,
  snare: 0.44,
  clap: 0.44,
  hat: 0.16,
  perc: 0.3,
  tom: 0.58,
  crash: 0.08
};

export function drawArrangement(canvas, arrangement, beat = 0) {
  if (!canvas) return;
  const rect = canvas.getBoundingClientRect();
  const width = Math.max(1, Math.round(rect.width));
  const height = Math.max(1, Math.round(rect.height || 248));
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const pixelWidth = Math.max(1, Math.round(width * dpr));
  const pixelHeight = Math.max(1, Math.round(height * dpr));
  if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
  if (canvas.height !== pixelHeight) canvas.height = pixelHeight;

  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);

  const dark = false;
  const labelColor = dark ? "#a89db8" : "#6d6476";
  const laneFill = dark ? "rgba(255,255,255,0.05)" : "rgba(123,92,255,0.055)";
  const laneLine = dark ? "rgba(244,239,248,0.09)" : "rgba(42,36,49,0.09)";
  const sectionFill = dark ? "rgba(255,255,255,0.032)" : "rgba(255,95,162,0.05)";
  const gridColor = dark ? "rgba(244,239,248,0.07)" : "rgba(42,36,49,0.07)";
  const playheadColor = "#ff5fa2";

  const pad = { left: 46, right: 12, top: 26, bottom: 10 };
  const plotWidth = Math.max(1, width - pad.left - pad.right);
  const plotHeight = Math.max(1, height - pad.top - pad.bottom);
  const font = '600 9px "SFMono-Regular", ui-monospace, monospace';

  if (!arrangement) {
    ctx.fillStyle = labelColor;
    ctx.font = font;
    ctx.textAlign = "center";
    ctx.fillText("Generate a track to see its arrangement", width / 2, height / 2);
    return;
  }

  const totalBeats = Math.max(1, arrangement.totalBeats);
  const beatToX = (value) => pad.left + (clamp(value, 0, totalBeats) / totalBeats) * plotWidth;
  const parts = activeParts(arrangement);
  const laneHeight = plotHeight / parts.length;

  for (const part of parts) {
    const laneTop = pad.top + parts.indexOf(part) * laneHeight;
    ctx.fillStyle = laneFill;
    ctx.fillRect(pad.left, laneTop + 2, plotWidth, laneHeight - 4);
    if (parts.indexOf(part) > 0) {
      ctx.strokeStyle = laneLine;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(pad.left, laneTop);
      ctx.lineTo(pad.left + plotWidth, laneTop);
      ctx.stroke();
    }
    ctx.fillStyle = labelColor;
    ctx.font = font;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(PART_LABELS[part].toUpperCase(), 8, laneTop + laneHeight / 2);
  }

  let cursorBar = 0;
  arrangement.sections.forEach((section, index) => {
    const startBeat = cursorBar * arrangement.beatsPerBar;
    const endBeat = (cursorBar + section.bars) * arrangement.beatsPerBar;
    const x = beatToX(startBeat);
    const w = beatToX(endBeat) - x;
    if (index % 2 === 0) {
      ctx.fillStyle = sectionFill;
      ctx.fillRect(x, pad.top, w, plotHeight);
    }
    ctx.strokeStyle = laneLine;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, pad.top);
    ctx.lineTo(x, pad.top + plotHeight);
    ctx.stroke();
    if (w > 34) {
      ctx.fillStyle = labelColor;
      ctx.font = font;
      ctx.textAlign = "center";
      ctx.textBaseline = "alphabetic";
      ctx.fillText(section.name.toUpperCase(), x + w / 2, 16);
    }
    cursorBar += section.bars;
  });

  const totalBars = Math.max(1, arrangement.bars);
  const barStep = totalBars > 64 ? 8 : totalBars > 32 ? 4 : totalBars > 16 ? 2 : 1;
  ctx.strokeStyle = gridColor;
  ctx.lineWidth = 1;
  for (let bar = barStep; bar < totalBars; bar += barStep) {
    const x = beatToX(bar * arrangement.beatsPerBar);
    ctx.beginPath();
    ctx.moveTo(x, pad.top);
    ctx.lineTo(x, pad.top + plotHeight);
    ctx.stroke();
  }

  const ranges = {};
  for (const part of parts) {
    if (part === "drums") continue;
    const notes = arrangement.parts[part] || [];
    let min = Infinity;
    let max = -Infinity;
    for (const note of notes) {
      if (note.midi < min) min = note.midi;
      if (note.midi > max) max = note.midi;
    }
    ranges[part] = { min, max };
  }

  for (const part of parts) {
    const laneTop = pad.top + parts.indexOf(part) * laneHeight;
    const notes = arrangement.parts[part] || [];
    ctx.fillStyle = PART_COLORS[part];
    if (part === "drums") {
      for (const hit of notes) {
        const x = beatToX(hit.beat);
        const y = laneTop + laneHeight * (DRUM_HEIGHT[hit.type] ?? 0.5);
        ctx.globalAlpha = 0.45 + clamp(hit.velocity, 0, 1) * 0.5;
        ctx.beginPath();
        ctx.arc(x, y, 2.1, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      const range = ranges[part];
      const span = Math.max(1, range.max - range.min);
      for (const note of notes) {
        const x = beatToX(note.beat);
        const w = Math.max(2, (note.dur / totalBeats) * plotWidth);
        const ratio = (note.midi - range.min) / span;
        const y = laneTop + 4 + (1 - ratio) * (laneHeight - 8);
        ctx.globalAlpha = 0.5 + clamp(note.velocity, 0, 1) * 0.45;
        ctx.fillRect(x, y - 2.4, w, 4.8);
      }
    }
  }
  ctx.globalAlpha = 1;

  const playheadX = beatToX(beat);
  ctx.strokeStyle = playheadColor;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(playheadX, pad.top - 4);
  ctx.lineTo(playheadX, pad.top + plotHeight);
  ctx.stroke();
  ctx.fillStyle = playheadColor;
  ctx.beginPath();
  ctx.moveTo(playheadX - 4, pad.top - 8);
  ctx.lineTo(playheadX + 4, pad.top - 8);
  ctx.lineTo(playheadX, pad.top - 2);
  ctx.closePath();
  ctx.fill();
}

export function renderMelodyEditor(container, arrangement, selectedIndex = 0, onSelect = () => {}) {
  if (!container) return;
  container.textContent = "";
  const notes = arrangement?.parts?.melody || [];
  if (!notes.length) return;

  let low = Infinity;
  let high = -Infinity;
  for (const note of notes) {
    if (note.midi < low) low = note.midi;
    if (note.midi > high) high = note.midi;
  }
  const span = Math.max(7, high - low);
  const stage = document.createElement("div");
  stage.className = "melody-grid";
  stage.style.setProperty("--melody-count", String(notes.length));

  notes.forEach((note, index) => {
    const noteIndex = Number.isInteger(note.melodyIndex) ? note.melodyIndex : index;
    const column = document.createElement("div");
    column.className = "melody-col";

    const button = document.createElement("button");
    button.type = "button";
    button.className = "melody-note";
    button.dataset.noteIndex = String(noteIndex);
    button.setAttribute("aria-pressed", String(noteIndex === selectedIndex));
    button.classList.toggle("is-selected", noteIndex === selectedIndex);
    const pitch = ((note.midi - low) / span) * 76 + 8;
    const hue = ((note.midi % 12) / 12) * 300 + 20;
    button.style.setProperty("--pitch", `${pitch}%`);
    button.style.setProperty("--note-hue", String(Math.round(hue)));
    button.setAttribute(
      "aria-label",
      `Note ${index + 1}, ${midiToName(note.midi)}, syllable ${note.syllable || note.vowel || "la"}`
    );
    button.title = `${midiToName(note.midi)} · tap to select, then Higher or Lower`;

    const pitchLabel = document.createElement("span");
    pitchLabel.className = "melody-note-pitch";
    pitchLabel.textContent = midiToName(note.midi);

    const syllable = document.createElement("span");
    syllable.className = "melody-note-syllable";
    syllable.textContent = note.syllable || note.vowel || "la";

    button.append(pitchLabel, syllable);
    button.addEventListener("click", () => onSelect(noteIndex));
    column.append(button);
    stage.append(column);
  });

  container.append(stage);
}

export function celebrate(count = 42) {
  if (typeof document === "undefined") return;
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches) return;
  let layer = document.getElementById("confetti-layer");
  if (!layer) {
    layer = document.createElement("div");
    layer.id = "confetti-layer";
    layer.className = "confetti-layer";
    layer.setAttribute("aria-hidden", "true");
    document.body.append(layer);
  }
  const colors = ["#ff5fa2", "#ffcf5c", "#2fc4a8", "#7b5cff", "#ff8a3d", "#4cc9f0"];
  for (let index = 0; index < count; index += 1) {
    const piece = document.createElement("span");
    piece.className = "confetti-piece";
    piece.style.left = `${Math.random() * 100}%`;
    piece.style.background = colors[index % colors.length];
    piece.style.animationDelay = `${Math.random() * 120}ms`;
    piece.style.setProperty("--drift", `${Math.round((Math.random() - 0.5) * 160)}px`);
    piece.style.setProperty("--spin", `${Math.round(Math.random() * 720 - 360)}deg`);
    piece.style.borderRadius = index % 3 === 0 ? "50%" : "3px";
    layer.append(piece);
    setTimeout(() => piece.remove(), 1800);
  }
}

export function showToast(stack, message, tone = "info", timeout = 3600) {
  if (!stack) return;
  const toast = document.createElement("div");
  toast.className = `toast toast-${tone}`;
  toast.setAttribute("role", "status");
  toast.textContent = message;
  stack.append(toast);
  requestAnimationFrame(() => toast.classList.add("is-visible"));
  setTimeout(() => {
    toast.classList.remove("is-visible");
    setTimeout(() => toast.remove(), 260);
  }, timeout);
}
