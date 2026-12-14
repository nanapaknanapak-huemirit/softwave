import { flatten, hasLeadVocal } from "./composer.js";
import { applyMix, buildMix } from "./effects.js";
import { Kit } from "./instruments.js";
import { clamp } from "./util.js";

const MASTER_LEVEL = 0.85;

export class Transport {
  constructor() {
    this.ctx = null;
    this.arrangement = null;
    this.kit = null;
    this.mix = null;
    this.vocalFocus = false;
    this.events = [];
    this.playing = false;
    this.loop = true;
    this.pausedBeat = 0;
    this.startBeat = 0;
    this.startTime = 0;
    this.iteration = 0;
    this.nextIndex = 0;
    this.timer = 0;
    this.restoreTimer = 0;
    this.registry = [];
    this.lookahead = 0.2;
    this.intervalMs = 25;
    this.masterTarget = MASTER_LEVEL;
    this.onEnd = null;
  }

  ensureContext() {
    if (this.ctx) return this.ctx;
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) throw new Error("Web Audio is not available in this browser.");
    this.ctx = new Context({ latencyHint: "interactive" });
    return this.ctx;
  }

  async resumeIfSuspended() {
    const ctx = this.ensureContext();
    if (ctx.state !== "running") {
      try {
        await ctx.resume();
      } catch {
        /* resuming still needs a user gesture in some browsers */
      }
    }
    return ctx.state === "running";
  }

  setMasterVolume(value) {
    this.masterTarget = clamp(Number(value) || 0, 0, 1);
    if (this.mix) this.mix.setMasterVolume(this.masterTarget);
  }

  async load(arrangement) {
    this.stop();
    this.ensureContext();
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {
        /* resume requires a gesture on some browsers */
      });
    }
    if (this.mix) this.mix.dispose();
    this.arrangement = arrangement;
    this.events = flatten(arrangement);
    this.kit = new Kit(
      this.ctx,
      arrangement.preset,
      arrangement.secondsPerBeat,
      arrangement.voice,
      arrangement.presets,
      arrangement.vocalPhrases
    );
    this.mix = buildMix(this.ctx, arrangement.preset);
    this.vocalFocus = hasLeadVocal(arrangement);
    applyMix(arrangement.mix, this.mix.parts, {
      immediate: true,
      vocalFocus: this.vocalFocus
    });
    this.pausedBeat = 0;
    this.loop = true;
  }

  async play(fromBeat = this.pausedBeat) {
    if (!this.arrangement) return;
    const running = await this.resumeIfSuspended();
    if (!running) throw new Error("audio-blocked");
    if (this.playing) return;

    const total = this.arrangement.totalBeats;
    let beat = clamp(Number(fromBeat) || 0, 0, total - 0.0001);
    if (beat >= total) beat = 0;

    this.startBeat = beat;
    this.startTime = this.ctx.currentTime + 0.12;
    this.iteration = 0;
    this.nextIndex = this.events.findIndex((event) => event.beat >= beat - 1e-9);
    if (this.nextIndex < 0) this.nextIndex = this.events.length;
    this.playing = true;

    if (this.mix) {
      const now = this.ctx.currentTime;
      this.mix.master.gain.cancelScheduledValues(now);
      this.mix.master.gain.setValueAtTime(this.masterTarget, now);
    }

    clearInterval(this.timer);
    this.timer = setInterval(() => this.tick(), this.intervalMs);
    this.tick();
  }

  pause() {
    const beat = this.currentBeat();
    this.stop();
    this.pausedBeat = beat;
  }

  stop() {
    this.playing = false;
    clearInterval(this.timer);
    this.timer = 0;
    this.stopSources();
    if (this.kit) this.kit.resetPhrases();
    this.pausedBeat = 0;
    this.fadeOutMaster();
  }

  stopSources() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const sources = this.registry.slice();
    this.registry.length = 0;
    for (const source of sources) {
      try {
        source.stop(now + 0.05);
      } catch {
        /* source already stopped */
      }
      setTimeout(() => {
        try {
          source.disconnect();
        } catch {
          /* already detached */
        }
      }, 100);
    }
  }

  fadeOutMaster() {
    if (!this.ctx || !this.mix) return;
    const now = this.ctx.currentTime;
    const gain = this.mix.master.gain;
    gain.cancelScheduledValues(now);
    gain.setValueAtTime(Math.max(0, gain.value), now);
    gain.linearRampToValueAtTime(0.0001, now + 0.03);
    clearTimeout(this.restoreTimer);
    this.restoreTimer = setTimeout(() => {
      if (!this.mix || !this.ctx) return;
      const time = this.ctx.currentTime;
      const master = this.mix.master.gain;
      master.cancelScheduledValues(time);
      master.setValueAtTime(0.0001, time);
      master.linearRampToValueAtTime(this.masterTarget, time + 0.05);
    }, 80);
  }

  tick() {
    if (!this.playing || !this.ctx || !this.arrangement) return;
    const arrangement = this.arrangement;
    const beatToSeconds = arrangement.beatToSeconds;
    const loopBeats = arrangement.totalBeats;
    const duration = arrangement.duration;
    const startOffset = beatToSeconds(this.startBeat);
    const now = this.ctx.currentTime;
    const horizon = now + this.lookahead;
    let guard = 0;

    while (guard < 20000) {
      guard += 1;
      if (this.nextIndex >= this.events.length) {
        const iterationEnd = this.startTime + this.iteration * duration + duration - startOffset;
        if (this.loop) {
          if (iterationEnd > horizon) break;
          this.iteration += 1;
          if (this.kit) this.kit.resetPhrases();
          this.nextIndex = 0;
          continue;
        }
        if (now >= iterationEnd) {
          this.stop();
          if (typeof this.onEnd === "function") this.onEnd();
        }
        break;
      }

      const event = this.events[this.nextIndex];
      const absoluteSeconds =
        this.iteration * duration + beatToSeconds(event.beat) - startOffset;
      const time = this.startTime + absoluteSeconds;
      if (time > horizon) break;

      const staleWindow = event.phraseId ? 0.09 : 0.03;
      if (time >= now - staleWindow) {
        const when = event.phraseId ? Math.max(time, now - staleWindow) : Math.max(time, now);
        this.kit.play(
          event,
          when,
          this.mix.parts[event.part],
          this.registry
        );
      }
      this.nextIndex += 1;
    }
  }

  currentBeat() {
    if (!this.playing || !this.ctx || !this.arrangement) return this.pausedBeat;
    const arrangement = this.arrangement;
    const beatToSeconds = arrangement.beatToSeconds;
    const secondsToBeat = arrangement.secondsToBeat;
    const duration = arrangement.duration;
    const loopBeats = arrangement.totalBeats;
    const elapsed = this.ctx.currentTime - this.startTime;
    if (elapsed <= 0) return this.startBeat;
    let seconds = beatToSeconds(this.startBeat) + elapsed;
    if (this.loop) {
      seconds = ((seconds % duration) + duration) % duration;
    }
    return clamp(secondsToBeat(seconds), 0, loopBeats);
  }

  position() {
    if (!this.arrangement) return { beat: 0, seconds: 0, totalSeconds: 0, playing: false };
    const beat = this.currentBeat();
    return {
      beat,
      seconds: this.arrangement.beatToSeconds
        ? this.arrangement.beatToSeconds(beat)
        : beat * this.arrangement.secondsPerBeat,
      totalSeconds: this.arrangement.duration,
      playing: this.playing
    };
  }

  seek(beat) {
    if (!this.arrangement) return;
    const target = clamp(Number(beat) || 0, 0, this.arrangement.totalBeats - 0.0001);
    const wasPlaying = this.playing;
    this.stop();
    this.pausedBeat = target;
    if (wasPlaying) this.play(target);
  }

  toggle() {
    if (this.playing) {
      this.pause();
    } else {
      this.play();
    }
  }

  setLoop(value) {
    this.loop = Boolean(value);
  }

  setMix(mixState) {
    if (this.mix) applyMix(mixState, this.mix.parts, { vocalFocus: this.vocalFocus });
  }

  dispose() {
    this.stop();
    clearTimeout(this.restoreTimer);
    if (this.mix) this.mix.dispose();
    this.mix = null;
    this.kit = null;
    if (this.ctx) {
      try {
        this.ctx.close();
      } catch {
        /* ignore */
      }
      this.ctx = null;
    }
  }
}
