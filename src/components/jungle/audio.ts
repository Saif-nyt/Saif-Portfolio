"use client";

import type { JourneySceneId } from "./forestScenes";
import { forestWorld, type WorldEvent } from "./world";

/**
 * Optional nature soundscape — 100% synthesised with the Web Audio API, so
 * there are no downloaded recordings and no licence questions. Layers: wind,
 * leaf rustle, forest bed, waterfall body + rumble + hiss (louder as the
 * waterfall chapter is approached), temple lamp crackle, a very quiet original
 * enchanted pad, scheduled bird calls, water splashes and soft chimes.
 *
 * Nothing plays until the visitor explicitly enables sound (or returns within
 * the same browser session and makes a first gesture). Scene mixes crossfade
 * smoothly; wind follows the shared world wind clock; every event is quiet.
 */

type Mix = { forest: number; water: number; temple: number; pad: number; birds: number };

const SCENE_MIX: Record<JourneySceneId, Mix> = {
  entrance: { forest: 1.0, water: 0.1, temple: 0.0, pad: 0.0, birds: 0.9 },
  clearing: { forest: 0.86, water: 0.12, temple: 0.0, pad: 0.2, birds: 0.85 },
  archive: { forest: 0.72, water: 0.08, temple: 0.85, pad: 0.05, birds: 0.6 },
  workshop: { forest: 0.8, water: 0.16, temple: 0.42, pad: 0.1, birds: 0.55 },
  waterfall: { forest: 0.34, water: 1.0, temple: 0.0, pad: 0.0, birds: 0.35 },
  journal: { forest: 0.82, water: 0.3, temple: 0.0, pad: 0.32, birds: 0.62 },
  sanctuary: { forest: 0.68, water: 0.12, temple: 0.5, pad: 0.42, birds: 0.7 },
};

const SESSION_ON = "lf:audio-on";
const SESSION_VOL = "lf:audio-vol";

export interface AmbientAudioSnapshot {
  enabled: boolean;
  /** Enabled but the browser is waiting for the first user gesture. */
  armed: boolean;
  volume: number;
}

function rand(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

export class AmbientAudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private layers: {
    wind: GainNode;
    windFilter: BiquadFilterNode;
    leaves: GainNode;
    forest: GainNode;
    water: GainNode;
    waterFilter: BiquadFilterNode;
    rumble: GainNode;
    pad: GainNode;
  } | null = null;
  private noise: { white: AudioBuffer; pink: AudioBuffer; brown: AudioBuffer } | null = null;
  private mix: Mix = { forest: 0, water: 0, temple: 0, pad: 0, birds: 0 };
  private timer = 0;
  private lastTick = 0;
  private nextChirp = 0;
  private nextCrackle = 0;
  private nextTwinkle = 0;
  private nextSplash = 0;
  private offWorld: (() => void) | null = null;
  private listeners = new Set<() => void>();
  private snapshot: AmbientAudioSnapshot = { enabled: false, armed: false, volume: 0.65 };
  private sessionLoaded = false;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = (): AmbientAudioSnapshot => this.snapshot;

  private publish(next: Partial<AmbientAudioSnapshot>): void {
    const merged = { ...this.snapshot, ...next };
    if (
      merged.enabled === this.snapshot.enabled &&
      merged.armed === this.snapshot.armed &&
      merged.volume === this.snapshot.volume
    ) {
      return;
    }
    this.snapshot = merged;
    for (const l of this.listeners) l();
  }

  /** Restore the visitor's session choice. Never starts audio without a gesture. */
  restoreSession(): void {
    if (this.sessionLoaded || typeof window === "undefined") return;
    this.sessionLoaded = true;
    try {
      const volRaw = window.sessionStorage.getItem(SESSION_VOL);
      const vol = volRaw !== null ? Number.parseFloat(volRaw) : 0.65;
      if (Number.isFinite(vol)) this.publish({ volume: Math.min(1, Math.max(0, vol)) });
      const on = window.sessionStorage.getItem(SESSION_ON) === "1";
      if (on) {
        // Restored from the active session: show the armed state so the
        // visitor's next explicit click on the toggle starts audio (browsers
        // require a gesture; no surprise autoplay from unrelated clicks).
        this.publish({ enabled: true, armed: true });
      }
    } catch {
      /* storage blocked — start muted */
    }
  }

  /** Explicit user toggle. */
  setEnabled(on: boolean): void {
    this.restoreSession();
    try {
      window.sessionStorage.setItem(SESSION_ON, on ? "1" : "0");
      if (on) window.sessionStorage.setItem(SESSION_VOL, String(this.snapshot.volume));
    } catch {
      /* ignore */
    }
    if (on) {
      this.publish({ enabled: true, armed: !this.ctx });
      this.startEngine();
    } else {
      this.publish({ enabled: false, armed: false });
      this.fadeOutAndStop();
    }
  }

  setVolume(v: number): void {
    this.restoreSession();
    const vol = Math.min(1, Math.max(0, v));
    this.publish({ volume: vol });
    try {
      window.sessionStorage.setItem(SESSION_VOL, String(vol));
    } catch {
      /* ignore */
    }
    if (this.ctx && this.master && this.snapshot.enabled) {
      this.master.gain.setTargetAtTime(vol * 0.9, this.ctx.currentTime, 0.08);
    }
  }

  /** Start (or resume) after a user gesture. */
  startEngine(): void {
    if (!this.snapshot.enabled) return;
    try {
      if (!this.ctx) this.buildGraph();
      const ctx = this.ctx;
      if (!ctx) return;
      void ctx.resume();
      if (this.master) {
        this.master.gain.cancelScheduledValues(ctx.currentTime);
        this.master.gain.setTargetAtTime(this.snapshot.volume * 0.9, ctx.currentTime, 0.45);
      }
      this.publish({ armed: false });
      if (!this.timer) {
        this.lastTick = ctx.currentTime;
        this.nextChirp = 0;
        this.nextCrackle = 0;
        this.nextTwinkle = 0;
        this.nextSplash = 0;
        this.timer = window.setInterval(() => this.tick(), 110);
      }
    } catch {
      /* audio unsupported — leave UI in armed state */
    }
  }

  private fadeOutAndStop(): void {
    const ctx = this.ctx;
    if (!ctx || !this.master) return;
    this.master.gain.cancelScheduledValues(ctx.currentTime);
    this.master.gain.setTargetAtTime(0, ctx.currentTime, 0.18);
    window.setTimeout(() => {
      if (!this.snapshot.enabled && this.timer) {
        window.clearInterval(this.timer);
        this.timer = 0;
      }
    }, 700);
  }

  /* ------------------------------------------------------------ graph */
  private makeNoiseBuffers(ctx: AudioContext) {
    const len = Math.floor(ctx.sampleRate * 4);
    const white = ctx.createBuffer(1, len, ctx.sampleRate);
    const pink = ctx.createBuffer(1, len, ctx.sampleRate);
    const brown = ctx.createBuffer(1, len, ctx.sampleRate);
    const w = white.getChannelData(0);
    const p = pink.getChannelData(0);
    const b = brown.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let lastBrown = 0;
    for (let i = 0; i < len; i++) {
      const r = Math.random() * 2 - 1;
      w[i] = r;
      // Paul Kellet pink filter
      b0 = 0.99765 * b0 + r * 0.099046;
      b1 = 0.963 * b1 + r * 0.2965164;
      b2 = 0.57 * b2 + r * 1.0526913;
      p[i] = (b0 + b1 + b2 + r * 0.1848) * 0.22;
      lastBrown = (lastBrown + 0.02 * r) / 1.02;
      b[i] = lastBrown * 3.2;
    }
    return { white, pink, brown };
  }

  private loop(buffer: AudioBuffer, offset = 0): AudioBufferSourceNode | null {
    const ctx = this.ctx;
    if (!ctx) return null;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    src.start(0, offset);
    return src;
  }

  private buildGraph(): void {
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    const ctx = new Ctor();
    this.ctx = ctx;
    this.noise = this.makeNoiseBuffers(ctx);

    const master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);
    this.master = master;

    /* Wind bed: pink noise through a moving band-pass. */
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = "bandpass";
    windFilter.frequency.value = 360;
    windFilter.Q.value = 0.55;
    const wind = ctx.createGain();
    wind.gain.value = 0.02;
    this.loop(this.noise.pink, 0.4)?.connect(windFilter);
    windFilter.connect(wind).connect(master);

    /* Leaf rustle: airy high band that swells during gusts. */
    const leafFilter = ctx.createBiquadFilter();
    leafFilter.type = "bandpass";
    leafFilter.frequency.value = 3400;
    leafFilter.Q.value = 0.45;
    const leaves = ctx.createGain();
    leaves.gain.value = 0.006;
    this.loop(this.noise.white, 1.3)?.connect(leafFilter);
    leafFilter.connect(leaves).connect(master);

    /* Low forest air. */
    const forestFilter = ctx.createBiquadFilter();
    forestFilter.type = "lowpass";
    forestFilter.frequency.value = 380;
    forestFilter.Q.value = 0.4;
    const forest = ctx.createGain();
    forest.gain.value = 0;
    this.loop(this.noise.brown, 0.2)?.connect(forestFilter);
    forestFilter.connect(forest).connect(master);

    /* Waterfall body + hiss through its own low-pass "veil". */
    const waterFilter = ctx.createBiquadFilter();
    waterFilter.type = "lowpass";
    waterFilter.frequency.value = 780;
    waterFilter.Q.value = 0.35;
    const water = ctx.createGain();
    water.gain.value = 0;
    this.loop(this.noise.pink, 2.1)?.connect(waterFilter);
    waterFilter.connect(water).connect(master);

    /* Rumble under the falls. */
    const rumbleFilter = ctx.createBiquadFilter();
    rumbleFilter.type = "lowpass";
    rumbleFilter.frequency.value = 130;
    rumbleFilter.Q.value = 0.5;
    const rumble = ctx.createGain();
    rumble.gain.value = 0;
    this.loop(this.noise.brown, 2.8)?.connect(rumbleFilter);
    rumbleFilter.connect(rumble).connect(master);

    /* Very quiet original pad for the enchanted clearing / sanctuary. */
    const padFilter = ctx.createBiquadFilter();
    padFilter.type = "lowpass";
    padFilter.frequency.value = 820;
    padFilter.Q.value = 0.3;
    const pad = ctx.createGain();
    pad.gain.value = 0;
    const padVoices: Array<[number, number]> = [
      [146.83, 0.34],
      [220.0, 0.26],
      [293.66, 0.16],
      [369.99, 0.14],
      [440.0, 0.08],
    ];
    for (const [freq, lvl] of padVoices) {
      for (const detune of [-4, 5]) {
        const osc = ctx.createOscillator();
        osc.type = "triangle";
        osc.frequency.value = freq;
        osc.detune.value = detune;
        const g = ctx.createGain();
        g.gain.value = lvl * 0.5;
        osc.connect(g).connect(padFilter);
        osc.start();
      }
    }
    padFilter.connect(pad).connect(master);

    this.layers = { wind, windFilter, leaves, forest, water, waterFilter, rumble, pad };

    this.offWorld?.();
    this.offWorld = forestWorld.on((evt) => this.onWorldEvent(evt));
  }

  /* --------------------------------------------------------- generated sounds */
  private envGain(level: number, attack: number, decay: number, when = 0): GainNode | null {
    const ctx = this.ctx;
    if (!ctx) return null;
    const g = ctx.createGain();
    const t = ctx.currentTime + when;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(level, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    return g;
  }

  private pan(node: AudioNode, p: number): AudioNode {
    const ctx = this.ctx;
    if (!ctx) return node;
    if (typeof ctx.createStereoPanner === "function") {
      const sp = ctx.createStereoPanner();
      sp.pan.value = Math.max(-1, Math.min(1, p));
      node.connect(sp);
      return sp;
    }
    return node;
  }

  private playChirp(): void {
    const ctx = this.ctx;
    const master = this.master;
    if (!ctx || !master) return;
    const notes = 2 + Math.floor(Math.random() * 3);
    const base = rand(1900, 3200);
    const p = rand(-0.75, 0.75);
    const start = ctx.currentTime + rand(0, 0.05);
    const out = ctx.createGain();
    out.gain.value = 0.032;
    const panNode = this.pan(out, p);
    panNode.connect(master);
    for (let i = 0; i < notes; i++) {
      const osc = ctx.createOscillator();
      osc.type = "sine";
      const t0 = start + i * rand(0.09, 0.16);
      const f = base * rand(0.9, 1.25);
      osc.frequency.setValueAtTime(f, t0);
      osc.frequency.exponentialRampToValueAtTime(f * rand(1.15, 1.6), t0 + 0.055);
      osc.frequency.exponentialRampToValueAtTime(f * 0.9, t0 + 0.12);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(0.9, t0 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.14);
      osc.connect(g).connect(out);
      osc.start(t0);
      osc.stop(t0 + 0.2);
    }
  }

  private playCrackle(): void {
    const ctx = this.ctx;
    const master = this.master;
    if (!ctx || !master || !this.noise) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noise.white;
    const offset = rand(0, 3.4);
    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = rand(1400, 3000);
    const g = this.envGain(rand(0.02, 0.06), 0.002, rand(0.012, 0.04));
    if (!g) return;
    src.connect(hp).connect(g);
    this.pan(g, rand(-0.18, 0.18)).connect(master);
    src.start(ctx.currentTime, offset, 0.08);
  }

  private playSplash(): void {
    const ctx = this.ctx;
    const master = this.master;
    if (!ctx || !master || !this.noise) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noise.pink;
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = rand(900, 2000);
    bp.Q.value = 0.7;
    const g = this.envGain(rand(0.03, 0.06), 0.03, rand(0.25, 0.55));
    if (!g) return;
    src.connect(bp).connect(g);
    this.pan(g, rand(-0.5, 0.5)).connect(master);
    src.start(ctx.currentTime, rand(0, 3), 0.7);
  }

  private playChime(freqs: number[], level = 0.035, spacing = 0.16): void {
    const ctx = this.ctx;
    const master = this.master;
    if (!ctx || !master) return;
    const p = rand(-0.6, 0.6);
    const start = ctx.currentTime + 0.02;
    freqs.forEach((f, i) => {
      const osc = ctx.createOscillator();
      osc.type = "sine";
      const t0 = start + i * spacing;
      osc.frequency.value = f;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(level, t0 + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + rand(1.1, 1.7));
      osc.connect(g);
      this.pan(g, p).connect(master);
      osc.start(t0);
      osc.stop(t0 + 1.9);
    });
  }

  private playBell(freq: number): void {
    const ctx = this.ctx;
    const master = this.master;
    if (!ctx || !master) return;
    const start = ctx.currentTime + 0.02;
    for (const [mult, lvl] of [
      [1, 0.05],
      [2.01, 0.018],
      [3.02, 0.008],
    ] as Array<[number, number]>) {
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.value = freq * mult;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, start);
      g.gain.linearRampToValueAtTime(lvl, start + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0001, start + 2.4);
      osc.connect(g).connect(master);
      osc.start(start);
      osc.stop(start + 2.6);
    }
  }

  private onWorldEvent(evt: WorldEvent): void {
    if (!this.snapshot.enabled || !this.ctx) return;
    if (evt.type === "spirit-peek" || evt.type === "spirit-play") {
      this.playChime([783.99, 987.77], 0.026, 0.14);
    } else if (evt.type === "water-spirit") {
      this.playChime([587.33, 739.99, 880.0], 0.03, 0.22);
    } else if (evt.type === "firefly-bloom" || evt.type === "fireflies") {
      this.playChime([659.25, 880.0, 1174.66], 0.022, 0.3);
    } else if (evt.type === "inscription") {
      this.playBell(392);
    } else if (evt.type === "bird-flock") {
      this.playChirp();
      window.setTimeout(() => this.playChirp(), 350);
    }
  }

  /* ------------------------------------------------------------- clock */
  private tick(): void {
    const ctx = this.ctx;
    const L = this.layers;
    if (!ctx || !L || ctx.state !== "running") return;
    const now = ctx.currentTime;
    const nowMs = performance.now() / 1000;
    const dt = Math.min(0.4, Math.max(0.02, now - (this.lastTick || now - 0.11)));
    this.lastTick = now;

    const targetRaw = SCENE_MIX[forestWorld.scene] ?? SCENE_MIX.entrance;
    const wfBoost = forestWorld.scene === "waterfall" ? 0.25 + forestWorld.progress * 0.35 : 0;
    const target: Mix = {
      forest: targetRaw.forest,
      water: targetRaw.water + wfBoost,
      temple: targetRaw.temple,
      pad: targetRaw.pad,
      birds: targetRaw.birds,
    };
    const k = 1 - Math.exp(-dt / 0.85);
    for (const key of Object.keys(this.mix) as Array<keyof Mix>) {
      this.mix[key] += (target[key] - this.mix[key]) * k;
    }
    const wind = forestWorld.windAt(nowMs, 0.3, 0.5);
    const gust = forestWorld.gustLevel(nowMs);

    L.wind.gain.setTargetAtTime(0.018 + wind * 0.06, now, 0.18);
    L.windFilter.frequency.setTargetAtTime(240 + wind * 320, now, 0.25);
    L.leaves.gain.setTargetAtTime(0.006 + wind * 0.008 + gust * 0.03, now, 0.15);
    L.forest.gain.setTargetAtTime(this.mix.forest * 0.085, now, 0.3);
    L.water.gain.setTargetAtTime(this.mix.water * 0.085, now, 0.3);
    L.waterFilter.frequency.setTargetAtTime(620 + this.mix.water * 280, now, 0.3);
    L.rumble.gain.setTargetAtTime(this.mix.water * 0.075, now, 0.35);
    L.pad.gain.setTargetAtTime(this.mix.pad * 0.03, now, 0.6);

    // Scheduled one-shots (quiet, spaced, never overlapping into noise).
    const t = nowMs;
    if (this.mix.birds > 0.22 && t > this.nextChirp) {
      this.nextChirp = t + rand(2.4, 6.8) / Math.max(0.35, this.mix.birds);
      this.playChirp();
    }
    if (this.mix.temple > 0.16 && t > this.nextCrackle) {
      this.nextCrackle = t + rand(0.05, 0.36);
      this.playCrackle();
    }
    if (this.mix.pad > 0.3 && t > this.nextTwinkle) {
      this.nextTwinkle = t + rand(0.55, 2.1);
      const scale = [587.33, 659.25, 739.99, 880.0, 987.77, 1174.66];
      this.playChime([scale[Math.floor(Math.random() * scale.length)]], 0.018, 0);
    }
    if (this.mix.water > 0.55 && t > this.nextSplash) {
      this.nextSplash = t + rand(1.2, 3.6);
      this.playSplash();
    }
  }
}

export const ambientAudio = new AmbientAudioEngine();
