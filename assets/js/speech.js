export function speechSupported() {
  return (
    typeof window !== "undefined" &&
    "speechSynthesis" in window &&
    typeof window.SpeechSynthesisUtterance === "function"
  );
}

export function lineTexts(source) {
  let lines;
  if (Array.isArray(source)) {
    lines = source;
  } else if (source && Array.isArray(source.lines)) {
    lines = source.lines;
  } else if (typeof source === "string") {
    lines = source.split(/\r?\n/);
  } else {
    return [];
  }
  const out = [];
  for (const entry of lines) {
    const raw = typeof entry === "string" ? entry : entry?.text;
    const text = String(raw ?? "").trim();
    if (!text) continue;
    if (/^\[[^\]]+\]$/.test(text)) continue;
    out.push(text);
  }
  return out;
}

export function pickSpeechVoice(voices, lang = "en") {
  if (!Array.isArray(voices) || !voices.length) return null;
  const target = String(lang || "en").toLowerCase();
  const primary = target.split(/[-_]/)[0];
  let best = voices[0];
  let bestScore = 0;
  for (const voice of voices) {
    const code = String(voice?.lang || "").toLowerCase();
    const voicePrimary = code.split(/[-_]/)[0];
    let score = 0;
    if (code === target) score = 3;
    else if (voicePrimary === primary) score = 2;
    else if (code && voicePrimary === "en") score = 1;
    if (score > bestScore) {
      bestScore = score;
      best = voice;
    }
  }
  return best;
}

export class Speaker {
  constructor({ rate = 0.95, pitch = 1, volume = 1, lang } = {}) {
    this.rate = rate;
    this.pitch = pitch;
    this.volume = volume;
    this.lang = lang || (typeof navigator !== "undefined" && navigator.language) || "en";
    this.supported = speechSupported();
    this.synth = this.supported ? window.speechSynthesis : null;
    this.voices = [];
    this.queue = [];
    this.active = null;
    this.keepAlive = [];
    this.token = 0;
    this.onchange = null;
    if (this.synth) {
      this.refreshVoices();
      const handler = () => this.refreshVoices();
      if (typeof this.synth.addEventListener === "function") {
        this.synth.addEventListener("voiceschanged", handler);
      } else {
        this.synth.onvoiceschanged = handler;
      }
    }
  }

  get speaking() {
    return Boolean(this.active);
  }

  refreshVoices() {
    if (!this.synth) return;
    try {
      this.voices = this.synth.getVoices() || [];
    } catch {
      this.voices = [];
    }
  }

  notify() {
    if (typeof this.onchange === "function") this.onchange(this);
  }

  cancel() {
    this.token += 1;
    this.queue.length = 0;
    this.keepAlive.length = 0;
    this.active = null;
    if (this.synth) {
      try {
        this.synth.cancel();
      } catch {
        /* synthesis is unavailable or already stopped */
      }
    }
    this.notify();
  }

  next(token = this.token) {
    if (!this.synth || token !== this.token) return;
    const text = this.queue.shift();
    if (text === undefined) {
      this.active = null;
      this.notify();
      return;
    }
    const utter = new window.SpeechSynthesisUtterance(text);
    const voice = pickSpeechVoice(this.voices, this.lang);
    if (voice) {
      utter.voice = voice;
      if (voice.lang) utter.lang = voice.lang;
    } else if (this.lang) {
      utter.lang = this.lang;
    }
    utter.rate = this.rate;
    utter.pitch = this.pitch;
    utter.volume = this.volume;
    const done = () => {
      if (token !== this.token) return;
      this.active = null;
      this.next(token);
    };
    utter.onend = done;
    utter.onerror = done;
    this.active = utter;
    this.keepAlive.push(utter);
    if (this.keepAlive.length > 8) this.keepAlive.shift();
    this.synth.speak(utter);
    this.notify();
  }

  speak(text) {
    const value = String(text ?? "").trim();
    if (!value || !this.synth) return false;
    this.cancel();
    this.queue = [value];
    this.next(this.token);
    return true;
  }

  speakLines(texts) {
    const list = (Array.isArray(texts) ? texts : [texts])
      .map((entry) => String(entry ?? "").trim())
      .filter(Boolean);
    if (!list.length || !this.synth) return false;
    this.cancel();
    this.queue = list;
    this.next(this.token);
    return true;
  }
}
