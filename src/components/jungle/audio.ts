"use client";

import type { JourneySceneId } from "./forestScenes";
import { forestWorld, type WorldEvent } from "./world";

/**
 * Optional nature soundscape for the 2D Living Forest.
 *
 * Primary source (2D world only): the official YouTube embed of The Guild of
 * Ambience's "Forest Sounds | Woodland Ambience, Bird Song" (video
 * `xNN7iTA57jM`). We never download or re-host the copyrighted recording — a
 * clipped, off-screen YouTube IFrame player streams it after the visitor's
 * first gesture, and the existing
 * 100% synthesised Web Audio soundscape (wind, leaf rustle, forest bed,
 * waterfall body + rumble + hiss, temple lamp crackle, quiet original pad,
 * bird calls, water splashes and soft chimes) acts as an offline/blocked
 * fallback and for reactive world chimes when the film is unavailable.
 *
 * Nothing plays until the visitor explicitly enables sound (or returns within
 * the same browser session and makes a first gesture). The YouTube script and
 * iframe are only created on that gesture, never on page load.
 */

export const FILM_AUDIO = {
  id: "xNN7iTA57jM",
  title: "Forest Sounds | Woodland Ambience, Bird Song",
  author: "The Guild of Ambience",
  url: "https://youtu.be/xNN7iTA57jM",
} as const;

export type AmbienceSource = "idle" | "film" | "synth";

interface YTPlayerLike {
  playVideo: () => void;
  pauseVideo: () => void;
  setVolume: (volume: number) => void;
  mute: () => void;
  unMute: () => void;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  destroy: () => void;
}

interface YTNamespace {
  Player: new (
    element: HTMLElement | string,
    options: {
      videoId: string;
      width?: number | string;
      height?: number | string;
      playerVars?: Record<string, number | string>;
      events?: {
        onReady?: () => void;
        onStateChange?: (event: { data: number }) => void;
        onError?: (event: { data: number }) => void;
      };
    },
  ) => YTPlayerLike;
  PlayerState: { ENDED: number; PLAYING: number; PAUSED: number; BUFFERING: number; CUED: number };
}

declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

const FILM_FALLBACK_MS = 2200;
const FILM_HOST_ID = "jj-film-audio";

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
  /** What is currently producing sound: official film embed or synth fallback. */
  source: AmbienceSource;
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
  // Sound is on by default; `armed` stays true until the first user gesture
  // (browsers block audible autoplay) or until the visitor explicitly mutes.
  private snapshot: AmbientAudioSnapshot = {
    enabled: true,
    armed: true,
    volume: 0.65,
    source: "idle",
  };
  private sessionLoaded = false;
  private synthAudible = false;

  /* Official YouTube embed used only after an explicit gesture. */
  private filmPlayer: YTPlayerLike | null = null;
  private filmHost: HTMLDivElement | null = null;
  private filmApiPromise: Promise<YTNamespace | null> | null = null;
  private filmWanted = false;
  private filmReady = false;
  private filmPlaying = false;
  private filmUnavailable = false;
  private filmFallbackTimer = 0;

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
      merged.volume === this.snapshot.volume &&
      merged.source === this.snapshot.source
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
      // Sound is on by default; only an explicit mute ("0") persists as off.
      const storedOff = window.sessionStorage.getItem(SESSION_ON) === "0";
      if (storedOff) {
        this.publish({ enabled: false, armed: false, source: "idle" });
      } else {
        // Enabled but waiting for the first user gesture (browsers require an
        // interaction before audible playback can begin).
        this.publish({ enabled: true, armed: true, source: "idle" });
      }
    } catch {
      /* storage blocked — default sound-on intent remains armed */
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
      this.publish({ enabled: true, armed: false });
      this.startEngine();
    } else {
      this.stopAll();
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
    if (this.filmPlayer && this.filmReady) {
      try {
        this.filmPlayer.setVolume(Math.round(vol * 100));
      } catch {
        /* player disposed */
      }
    }
    if (this.synthAudible && this.ctx && this.master && this.snapshot.enabled) {
      this.master.gain.setTargetAtTime(vol * 0.9, this.ctx.currentTime, 0.08);
    }
  }

  /**
   * Warm the YouTube iframe in advance (paused) so the ambience click can call
   * playVideo() synchronously inside the gesture. Never plays any sound.
   */
  prepareFilm(): void {
    if (typeof window === "undefined" || this.filmUnavailable) return;
    if (this.filmPlayer || this.filmApiPromise) return;
    this.startFilm(true);
  }

  /** Start (or resume) after a user gesture. Tries the film embed first. */
  startEngine(): void {
    if (!this.snapshot.enabled) return;
    this.publish({ armed: false });
    if (typeof window === "undefined") return;
    // Unlock the Web Audio graph inside the gesture but keep it silent while
    // the film player starts; if playback is blocked/slow the fallback fades in.
    this.primeSynth();
    if (!this.filmUnavailable) {
      this.startFilm();
      if (this.filmFallbackTimer) window.clearTimeout(this.filmFallbackTimer);
      this.filmFallbackTimer = window.setTimeout(() => {
        this.filmFallbackTimer = 0;
        if (this.snapshot.enabled && this.filmWanted && !this.filmPlaying) {
          this.startSynth();
        }
      }, FILM_FALLBACK_MS);
    } else {
      this.startSynth();
    }
  }

  /** Build/resume the synth graph in a gesture without making it audible yet. */
  private primeSynth(): void {
    try {
      if (!this.ctx) this.buildGraph();
      const ctx = this.ctx;
      if (!ctx) return;
      void ctx.resume();
      if (!this.synthAudible && this.master) {
        this.master.gain.cancelScheduledValues(ctx.currentTime);
        this.master.gain.setTargetAtTime(0, ctx.currentTime, 0.02);
      }
    } catch {
      /* audio unsupported */
    }
  }

  /* ----------------------------------------------------- film (YouTube) */

  private ensureFilmHost(): HTMLDivElement | null {
    if (typeof document === "undefined") return null;
    if (this.filmHost && document.body.contains(this.filmHost)) return this.filmHost;
    const old = document.getElementById(FILM_HOST_ID);
    if (old) old.remove();
    const host = document.createElement("div");
    host.id = FILM_HOST_ID;
    host.setAttribute("aria-hidden", "true");
    // Clipped off-screen rather than display:none so the browser keeps
    // decoding the audio stream; it is 1×1 and pointer-transparent.
    host.style.cssText =
      "position:fixed;left:-10px;bottom:-10px;width:2px;height:2px;overflow:hidden;opacity:0.01;pointer-events:none;z-index:-1;clip-path:inset(50%);";
    document.body.appendChild(host);
    this.filmHost = host;
    return host;
  }

  private loadFilmApi(): Promise<YTNamespace | null> {
    if (this.filmApiPromise) return this.filmApiPromise;
    this.filmApiPromise = new Promise<YTNamespace | null>((resolve) => {
      if (typeof window === "undefined" || typeof document === "undefined") {
        resolve(null);
        return;
      }
      if (window.YT?.Player) {
        resolve(window.YT);
        return;
      }
      let settled = false;
      const done = (yt: YTNamespace | null) => {
        if (settled) return;
        settled = true;
        resolve(yt);
      };
      const previous = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        try {
          previous?.();
        } catch {
          /* ignore host callback errors */
        }
        done(window.YT ?? null);
      };
      let script = document.querySelector<HTMLScriptElement>(
        'script[src="https://www.youtube.com/iframe_api"]',
      );
      if (!script) {
        script = document.createElement("script");
        script.src = "https://www.youtube.com/iframe_api";
        script.async = true;
        document.head.appendChild(script);
      }
      script.addEventListener("error", () => done(null), { once: true });
      // Hard timeout so a blocked network never leaves the UI silent.
      window.setTimeout(() => done(window.YT ?? null), 6000);
    });
    return this.filmApiPromise;
  }

  private startFilm(prepareOnly = false): void {
    // `prepareOnly` warms the paused iframe but never requests playback.
    if (!prepareOnly) this.filmWanted = true;
    const host = this.ensureFilmHost();
    if (!host) {
      if (prepareOnly) return;
      this.filmUnavailable = true;
      this.startSynth();
      return;
    }
    if (this.filmPlayer) {
      if (!prepareOnly && this.filmReady) this.playFilm();
      return;
    }
    if (this.filmApiPromise) {
      // API already loading (e.g. from prepareFilm): a concurrent real start
      // sets filmWanted and playFilm runs when onReady fires.
    }
    void this.loadFilmApi().then((YT) => {
      if (!YT?.Player) {
        if (prepareOnly) return;
        this.filmUnavailable = true;
        if (this.snapshot.enabled) this.startSynth();
        return;
      }
      if (this.filmPlayer) {
        if (!prepareOnly && this.filmReady) this.playFilm();
        return;
      }
      if (!this.filmWanted && !prepareOnly) return;
      const mount = document.createElement("div");
      host.appendChild(mount);
      try {
        this.filmPlayer = new YT.Player(mount, {
          videoId: FILM_AUDIO.id,
          width: 1,
          height: 1,
          playerVars: {
            autoplay: 0,
            controls: 0,
            disablekb: 1,
            fs: 0,
            modestbranding: 1,
            playsinline: 1,
            rel: 0,
            iv_load_policy: 3,
            loop: 1,
            playlist: FILM_AUDIO.id,
          },
          events: {
            onReady: () => {
              this.filmReady = true;
              // Explicitly allow playback on the generated iframe (helps on
              // browsers that consult the iframe allow attribute).
              const frame = host.querySelector("iframe");
              if (frame) {
                frame.setAttribute("allow", "autoplay; encrypted-media; picture-in-picture");
                frame.setAttribute("tabindex", "-1");
                frame.setAttribute("title", "Forest film ambient audio");
              }
              if (this.filmWanted && this.snapshot.enabled) this.playFilm();
            },
            onStateChange: (event) => this.onFilmState(event.data),
            onError: () => {
              if (this.filmWanted || this.snapshot.enabled) this.onFilmError();
              else this.filmUnavailable = true;
            },
          },
        });
      } catch {
        if (prepareOnly) return;
        this.filmUnavailable = true;
        if (this.snapshot.enabled) this.startSynth();
      }
    });
  }

  private playFilm(): void {
    const player = this.filmPlayer;
    if (!player || !this.filmReady || !this.filmWanted || !this.snapshot.enabled) return;
    try {
      player.setVolume(Math.round(this.snapshot.volume * 100));
      if (this.snapshot.volume > 0) player.unMute();
      player.playVideo();
    } catch {
      this.onFilmError();
    }
  }

  private onFilmState(state: number): void {
    const YT = window.YT;
    if (!YT) return;
    const states = YT.PlayerState;
    if (state === states.PLAYING) {
      this.filmPlaying = true;
      if (this.filmFallbackTimer) {
        window.clearTimeout(this.filmFallbackTimer);
        this.filmFallbackTimer = 0;
      }
      this.muteSynth();
      this.publish({ armed: false, source: "film" });
      return;
    }
    if (state === states.ENDED) {
      this.filmPlaying = false;
      if (this.snapshot.enabled && this.filmWanted) {
        try {
          this.filmPlayer?.seekTo(0, true);
          this.filmPlayer?.playVideo();
        } catch {
          this.onFilmError();
        }
      }
      return;
    }
    if (state === states.PAUSED || state === states.CUED || state === states.BUFFERING) {
      this.filmPlaying = false;
    }
  }

  private onFilmError(): void {
    this.filmWanted = false;
    this.filmPlaying = false;
    this.filmUnavailable = true;
    if (this.filmFallbackTimer) {
      window.clearTimeout(this.filmFallbackTimer);
      this.filmFallbackTimer = 0;
    }
    try {
      this.filmPlayer?.destroy();
    } catch {
      /* ignore */
    }
    this.filmPlayer = null;
    this.filmReady = false;
    this.filmHost?.remove();
    this.filmHost = null;
    this.filmApiPromise = null;
    if (this.snapshot.enabled && this.filmWanted) this.startSynth();
  }

  /**
   * Pause every sound source without changing the visitor's on/off choice.
   * Used when the 2D world unmounts (navigating to another route) or when the
   * light theme hides the controls, so audio is never left playing without a
   * visible mute button. Returning to the dark 2D world re-arms the default.
   */
  suspend(): void {
    this.filmWanted = false;
    this.filmPlaying = false;
    if (this.filmFallbackTimer) {
      window.clearTimeout(this.filmFallbackTimer);
      this.filmFallbackTimer = 0;
    }
    try {
      this.filmPlayer?.pauseVideo();
    } catch {
      /* ignore */
    }
    this.synthAudible = false;
    const ctx = this.ctx;
    if (ctx && this.master) {
      this.master.gain.cancelScheduledValues(ctx.currentTime);
      this.master.gain.setTargetAtTime(0, ctx.currentTime, 0.12);
    }
    const timer = this.timer;
    if (timer) {
      window.setTimeout(() => {
        if (!this.synthAudible && this.timer === timer) {
          window.clearInterval(timer);
          this.timer = 0;
        }
      }, 700);
    }
    if (this.snapshot.enabled && (!this.snapshot.armed || this.snapshot.source !== "idle")) {
      this.publish({ armed: true, source: "idle" });
    }
  }

  /**
   * Destroy the YouTube player and remove its host entirely. Called when the
   * 2D world unmounts (switching to the 3D Explore world or another route) or
   * when the light theme hides the 2D dock — so the 2D ambience never lingers
   * in the 3D world, which keeps its own separate soundscape.
   */
  teardownFilm(): void {
    this.filmWanted = false;
    this.filmPlaying = false;
    this.filmReady = false;
    if (this.filmFallbackTimer) {
      window.clearTimeout(this.filmFallbackTimer);
      this.filmFallbackTimer = 0;
    }
    try {
      this.filmPlayer?.destroy();
    } catch {
      /* ignore */
    }
    this.filmPlayer = null;
    this.filmHost?.remove();
    this.filmHost = null;
    this.filmApiPromise = null;
    if (this.snapshot.enabled && (!this.snapshot.armed || this.snapshot.source !== "idle")) {
      this.publish({ armed: true, source: "idle" });
    }
  }

  /* ----------------------------------------------------- synth fallback */

  private startSynth(): void {
    if (!this.snapshot.enabled) return;
    try {
      if (!this.ctx) this.buildGraph();
      const ctx = this.ctx;
      if (!ctx) {
        this.publish({ armed: true, source: "idle" });
        return;
      }
      this.synthAudible = true;
      void ctx.resume();
      if (this.master) {
        this.master.gain.cancelScheduledValues(ctx.currentTime);
        this.master.gain.setTargetAtTime(this.snapshot.volume * 0.9, ctx.currentTime, 0.45);
      }
      this.publish({ armed: false, source: "synth" });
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

  private muteSynth(): void {
    const ctx = this.ctx;
    this.synthAudible = false;
    if (ctx && this.master) {
      this.master.gain.cancelScheduledValues(ctx.currentTime);
      this.master.gain.setTargetAtTime(0, ctx.currentTime, 0.22);
    }
    const timer = this.timer;
    if (timer) {
      window.setTimeout(() => {
        if (!this.synthAudible && this.timer === timer) {
          window.clearInterval(timer);
          this.timer = 0;
        }
      }, 900);
    }
  }

  private stopAll(): void {
    this.filmWanted = false;
    this.filmPlaying = false;
    if (this.filmFallbackTimer) {
      window.clearTimeout(this.filmFallbackTimer);
      this.filmFallbackTimer = 0;
    }
    try {
      this.filmPlayer?.pauseVideo();
    } catch {
      /* ignore */
    }
    this.publish({ enabled: false, armed: false, source: "idle" });
    this.synthAudible = false;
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
    if (!this.snapshot.enabled || !this.ctx || !this.synthAudible) return;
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
