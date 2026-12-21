import { Kit } from "./instruments.js";
import { previewEvents } from "./flip.js";
import { getNeuralBank, loadNeuralBank } from "./neural-voice.js";

const REFERENCE_FILES = {
  female: "female-ref.mp3",
  male: "male-ref.mp3"
};

const DERIVED_REFERENCE_SOURCE = "female";

function audioUrl(file) {
  return new URL(`assets/audio/voices/${file}`, document.baseURI).href;
}

export class LinePreview {
  constructor(transport) {
    this.transport = transport;
    this.gain = null;
    this.kit = null;
    this.registry = [];
    this.audios = [];
    this.nodes = [];
    this.timer = 0;
    this.auditionRun = 0;
  }

  ensureContext() {
    return this.transport.ensureContext();
  }

  stopTimer() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = 0;
  }

  stop() {
    this.stopTimer();
    this.auditionRun += 1;
    const now = this.transport.ctx?.currentTime || 0;
    const sources = this.registry.slice();
    this.registry.length = 0;
    for (const source of sources) {
      try {
        source.stop(now + 0.01);
      } catch {
        /* already stopped */
      }
      try {
        source.disconnect();
      } catch {
        /* already detached */
      }
    }
    if (this.gain) {
      try {
        this.gain.disconnect();
      } catch {
        /* already detached */
      }
      this.gain = null;
    }
    if (this.kit) {
      this.kit.resetPhrases();
      this.kit = null;
    }
    for (const audio of this.audios) {
      audio.pause();
      audio.removeAttribute("src");
      try {
        audio.load();
      } catch {
        /* media element already released */
      }
    }
    this.audios = [];
    for (const node of this.nodes) {
      try {
        node.disconnect();
      } catch {
        /* already detached */
      }
    }
    this.nodes = [];
  }

  pauseTransport() {
    if (this.transport.playing) this.transport.pause();
  }

  playLine(arrangement, lineIndex) {
    this.stop();
    if (!arrangement) return false;
    const preview = previewEvents(arrangement, lineIndex);
    if (!preview) return false;
    this.pauseTransport();
    const ctx = this.ensureContext();
    const now = ctx.currentTime + 0.06;
    const spb = arrangement.secondsPerBeat;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.9, now + 0.03);
    gain.connect(ctx.destination);
    this.gain = gain;
    const kit = new Kit(
      ctx,
      arrangement.preset,
      spb,
      arrangement.voice,
      arrangement.presets,
      arrangement.vocalPhrases
    );
    this.kit = kit;
    const voiceOn = arrangement.voice?.voice && arrangement.voice.voice !== "none";
    const beatToSeconds = arrangement.beatToSeconds
      ? (beat) => arrangement.beatToSeconds(beat)
      : (beat) => beat * spb;
    const startOffset = beatToSeconds(preview.startBeat);
    for (const event of preview.events) {
      const playEvent = {
        ...event,
        secondsPerBeat: arrangement.secondsPerBeatAt
          ? arrangement.secondsPerBeatAt(event.beat)
          : spb,
        ...(event.part === "melody" && voiceOn ? { velocity: event.velocity * 0.28 } : {})
      };
      kit.play(playEvent, now + beatToSeconds(event.beat) - startOffset, gain, this.registry);
    }
    const duration = Math.max(
      0.2,
      beatToSeconds(preview.endBeat) - beatToSeconds(preview.startBeat)
    );
    const end = now + duration + 0.15;
    gain.gain.setValueAtTime(0.9, end);
    gain.gain.linearRampToValueAtTime(0.0001, end + 0.15);
    this.timer = setTimeout(() => this.stop(), (duration + 0.6) * 1000);
    return true;
  }

  async audition(arrangement, voice = arrangement?.voice?.voice || "female") {
    this.stop();
    if (!arrangement) return false;
    this.pauseTransport();
    const run = this.auditionRun;
    if (voice !== "none" && !getNeuralBank()) {
      try {
        await loadNeuralBank();
      } catch (error) {
        console.warn("Neural voice bank unavailable; audition using the formant fallback.", error);
      }
    }
    if (run !== this.auditionRun) return false;
    const ctx = this.ensureContext();
    const now = ctx.currentTime + 0.05;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.85, now + 0.03);
    gain.connect(ctx.destination);
    this.gain = gain;
    const notes = [
      { beat: 0, dur: 0.45, midi: 60, velocity: 0.85, vowel: "aa", onset: ["l"], syllable: "la" },
      { beat: 0.5, dur: 0.45, midi: 64, velocity: 0.85, vowel: "aa", onset: ["l"], syllable: "la" },
      { beat: 1, dur: 0.45, midi: 67, velocity: 0.85, vowel: "aa", onset: ["l"], syllable: "la" }
    ];
    const phrases = voice === "none"
      ? {}
      : { audition: { id: "audition", startBeat: 0, notes } };
    const kit = new Kit(
      ctx,
      arrangement.preset,
      arrangement.secondsPerBeat,
      { ...arrangement.voice, voice },
      arrangement.presets,
      phrases
    );
    this.kit = kit;
    if (voice === "none") {
      for (const note of notes) {
        kit.play(
          {
            part: "melody",
            beat: note.beat,
            dur: 0.42,
            midi: note.midi,
            velocity: 0.85,
            vowel: "aa",
            syllable: "la"
          },
          now + note.beat,
          gain,
          this.registry
        );
      }
    } else {
      kit.play(
        {
          part: "vocals",
          beat: 0,
          dur: 0.45,
          midi: notes[0].midi,
          velocity: 0.85,
          vowel: "aa",
          onset: ["l"],
          syllable: "la",
          phraseId: "audition",
          secondsPerBeat: 1
        },
        now,
        gain,
        this.registry
      );
    }
    const end = now + 1.65;
    gain.gain.setValueAtTime(0.85, end);
    gain.gain.linearRampToValueAtTime(0.0001, end + 0.15);
    this.timer = setTimeout(() => this.stop(), 1950);
    return true;
  }

  async reference(voice) {
    this.stop();
    const file =
      REFERENCE_FILES[voice] ||
      (voice === "choir" || voice === "blend"
        ? REFERENCE_FILES[DERIVED_REFERENCE_SOURCE]
        : null);
    if (!file) return false;
    this.pauseTransport();
    const src = audioUrl(file);
    if (voice === "female" || voice === "male") return this.playPlainReference(src, voice);
    return this.playDerivedReference(src, voice);
  }

  async playPlainReference(src, voice) {
    const audio = new Audio(src);
    audio.preload = "auto";
    audio.volume = voice === "male" ? 0.88 : 0.9;
    this.audios.push(audio);
    audio.addEventListener(
      "ended",
      () => {
        if (this.audios.every((entry) => entry.ended)) this.stop();
      },
      { once: true }
    );
    try {
      await audio.play();
      return true;
    } catch {
      this.stop();
      return false;
    }
  }

  async playDerivedReference(src, voice) {
    const ctx = this.ensureContext();
    if (ctx.state === "suspended") {
      try {
        await ctx.resume();
      } catch {
        return false;
      }
    }
    const choir = voice === "choir";
    const rates = choir ? [0.985, 1, 1.015] : [1];
    const pans = choir ? [-0.65, 0, 0.65] : [0];
    const audios = [];
    try {
      for (let index = 0; index < rates.length; index += 1) {
        const audio = new Audio(src);
        audio.preload = "auto";
        audio.playbackRate = rates[index];
        audio.volume = 1;
        audios.push(audio);
        this.audios.push(audio);
        const source = ctx.createMediaElementSource(audio);
        const gain = ctx.createGain();
        gain.gain.value = choir ? 0.34 : 0.55;
        if (voice === "blend") {
          const filter = ctx.createBiquadFilter();
          filter.type = "lowpass";
          filter.frequency.value = 1600;
          source.connect(filter);
          filter.connect(gain);
          this.nodes.push(filter);
        } else {
          source.connect(gain);
        }
        let output = gain;
        if (typeof ctx.createStereoPanner === "function") {
          const panner = ctx.createStereoPanner();
          panner.pan.value = pans[index] ?? 0;
          gain.connect(panner);
          output = panner;
          this.nodes.push(panner);
        }
        output.connect(ctx.destination);
        this.nodes.push(source, gain);
        audio.addEventListener(
          "ended",
          () => {
            if (this.audios.every((entry) => entry.ended)) this.stop();
          },
          { once: true }
        );
      }
      await Promise.all(audios.map((audio) => audio.play()));
      return true;
    } catch {
      this.stop();
      return false;
    }
  }
}
