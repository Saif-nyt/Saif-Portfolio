"use client";

import type { JourneySceneId } from "./forestScenes";

/**
 * The Forgotten Jungle world controller — the single coordination point for
 * the quick-mode journey.
 *
 * Scroll (GSAP / ScrollTrigger in JungleJourney) reports chapter + progress
 * here. Everything else — wind gusts, environmental events, pointer state,
 * audio mix, creatures — reads from this object, so no two systems invent
 * contradictory timing. Hot values (wind, pointer) live on plain fields read
 * inside each render loop; only coarse events go through listeners, so
 * nothing here causes React re-renders at frame rate.
 */

export type WorldEventName =
  | "scene"
  | "gust"
  | "leaves"
  | "bird-flock"
  | "butterfly-flush"
  | "silhouette"
  | "spirit-peek"
  | "spirit-play"
  | "bird-takeoff"
  | "water-spirit"
  | "mist-surge"
  | "firefly-bloom"
  | "fireflies"
  | "inscription"
  | "guardian-ack";

export interface WorldEvent {
  type: WorldEventName;
  /** 0..1 typical strength (gust strength for "gust", etc.). */
  strength?: number;
  scene?: JourneySceneId;
}

interface Gust {
  t0: number;
  strength: number;
  attack: number;
  hold: number;
  release: number;
}

interface ScheduledEvent {
  type: WorldEventName;
  nextAt: number;
  gapMin: number;
  gapMax: number;
}

const EVENT_SCHEDULE: Record<
  JourneySceneId,
  Array<{ type: WorldEventName; first: [number, number]; gap: [number, number] }>
> = {
  entrance: [
    { type: "butterfly-flush", first: [5, 9], gap: [12, 22] },
    { type: "leaves", first: [6, 10], gap: [11, 19] },
    { type: "bird-flock", first: [9, 15], gap: [24, 38] },
  ],
  clearing: [
    { type: "butterfly-flush", first: [4, 8], gap: [11, 20] },
    { type: "leaves", first: [6, 11], gap: [12, 21] },
    { type: "bird-flock", first: [9, 16], gap: [22, 36] },
  ],
  archive: [
    { type: "bird-takeoff", first: [6, 11], gap: [13, 24] },
    { type: "butterfly-flush", first: [6, 11], gap: [12, 21] },
    { type: "bird-flock", first: [11, 18], gap: [24, 38] },
    { type: "leaves", first: [7, 12], gap: [13, 22] },
  ],
  workshop: [
    { type: "leaves", first: [5, 9], gap: [10, 18] },
    { type: "butterfly-flush", first: [7, 12], gap: [14, 24] },
    { type: "bird-flock", first: [12, 19], gap: [26, 40] },
  ],
  waterfall: [
    { type: "mist-surge", first: [5, 9], gap: [11, 19] },
    { type: "water-spirit", first: [9, 15], gap: [24, 40] },
    { type: "bird-takeoff", first: [7, 13], gap: [14, 25] },
    { type: "bird-flock", first: [14, 21], gap: [24, 38] },
    { type: "butterfly-flush", first: [8, 13], gap: [14, 24] },
  ],
  journal: [
    { type: "firefly-bloom", first: [5, 9], gap: [12, 22] },
    { type: "leaves", first: [6, 11], gap: [11, 19] },
    { type: "butterfly-flush", first: [8, 13], gap: [14, 24] },
    { type: "bird-flock", first: [13, 20], gap: [25, 39] },
  ],
  sanctuary: [
    { type: "firefly-bloom", first: [5, 9], gap: [12, 22] },
    { type: "butterfly-flush", first: [7, 12], gap: [14, 24] },
    { type: "bird-flock", first: [8, 14], gap: [20, 34] },
  ],
};

function rand(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function gustEnvelope(t: number, attack: number, hold: number, release: number): number {
  if (t <= 0) return 0;
  if (t < attack) {
    const k = t / attack;
    return k * k * (3 - 2 * k);
  }
  if (t < attack + hold) return 1;
  const r = t - attack - hold;
  if (r >= release) return 0;
  const k = 1 - r / release;
  return k * k * (3 - 2 * k);
}

export class LivingForestWorld {
  /** Current chapter (driven by ScrollTrigger chapter triggers). */
  scene: JourneySceneId = "entrance";
  /** 0..1 progress through the active chapter's scrubbed timeline. */
  progress = 0;

  /** Pointer in client pixels + normalized (-1..1). */
  pointer = { x: 0, y: 0, nx: 0, ny: 0, active: false, lastMove: -1e9 };
  /** True after a coarse (touch) tap/pointerdown; used for tap reactions. */
  lastTapAt = -1e9;

  /** Latest sampled wind strength (updated in tick; 0..~1.6). */
  wind = 0.4;

  private progressByScene: Partial<Record<JourneySceneId, number>> = {};
  private gusts: Gust[] = [];
  private listeners = new Set<(event: WorldEvent) => void>();
  private schedule: ScheduledEvent[] = [];
  private nextGustAt = 4;
  private lastEventAt = -1e9;
  private started = false;
  private raf = 0;
  private lastTick = 0;
  private onVisibility: (() => void) | null = null;

  now(): number {
    return performance.now() / 1000;
  }

  /* ------------------------------------------------------------ lifecycle */
  start(): void {
    if (this.started || typeof window === "undefined") return;
    this.started = true;
    this.lastTick = performance.now();
    this.buildSchedule(this.now());
    this.nextGustAt = this.now() + rand(3, 6);
    this.onVisibility = () => {
      if (document.hidden) {
        if (this.raf) cancelAnimationFrame(this.raf);
        this.raf = 0;
      } else if (this.started && !this.raf) {
        this.lastTick = performance.now();
        this.raf = requestAnimationFrame(this.tick);
      }
    };
    document.addEventListener("visibilitychange", this.onVisibility);
    this.raf = requestAnimationFrame(this.tick);
  }

  stop(): void {
    this.started = false;
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
    if (this.onVisibility) document.removeEventListener("visibilitychange", this.onVisibility);
    this.onVisibility = null;
  }

  /* --------------------------------------------------------------- events */
  on(listener: (event: WorldEvent) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  emit(type: WorldEventName, detail: Partial<WorldEvent> = {}): void {
    const event: WorldEvent = { type, scene: this.scene, ...detail };
    for (const listener of this.listeners) {
      try {
        listener(event);
      } catch {
        /* a failing effect must never stall the world clock */
      }
    }
  }

  /* ---------------------------------------------------------------- scene */
  setScene(scene: JourneySceneId): void {
    if (scene === this.scene) return;
    this.scene = scene;
    this.progress = this.progressByScene[scene] ?? 0;
    this.buildSchedule(this.now());
    // An entering chapter should feel alive quickly rather than wait a full gap.
    this.lastEventAt = this.now() - 2.4;
    this.emit("scene");
  }

  setProgress(scene: JourneySceneId, progress: number): void {
    this.progressByScene[scene] = progress;
    if (scene === this.scene) this.progress = progress;
  }

  progressOf(scene: JourneySceneId): number {
    return this.progressByScene[scene] ?? 0;
  }

  /* --------------------------------------------------------------- pointer */
  notePointer(clientX: number, clientY: number): void {
    const t = this.now();
    this.pointer.x = clientX;
    this.pointer.y = clientY;
    this.pointer.nx = (clientX / window.innerWidth - 0.5) * 2;
    this.pointer.ny = (clientY / window.innerHeight - 0.5) * 2;
    this.pointer.active = true;
    this.pointer.lastMove = t;
  }

  notePointerLeave(): void {
    this.pointer.active = false;
  }

  noteTap(clientX: number, clientY: number): void {
    const t = this.now();
    this.lastTapAt = t;
    this.pointer.lastMove = t;
    this.notePointer(clientX, clientY);
  }

  /* ------------------------------------------------------------------ wind */
  /** Smooth, wave-travelling wind sample. `x` is 0..1 across the viewport. */
  windAt(t: number, phase = 0, x = 0.5): number {
    const base =
      0.36 +
      0.15 * Math.sin(t * 0.11 + phase * 0.31) +
      0.09 * Math.sin(t * 0.27 + 1.3 + phase * 0.2) +
      0.05 * Math.sin(t * 0.53 + 0.7 + phase);
    let gust = 0;
    for (const g of this.gusts) {
      const local = t - g.t0 - x * 0.55;
      if (local <= 0) continue;
      const env = gustEnvelope(local, g.attack, g.hold, g.release);
      gust += g.strength * env * (0.82 + 0.18 * Math.sin(local * 2.1 + phase));
    }
    return Math.max(0.06, base + gust);
  }

  /** 0..1 cumulative gust envelope at the centre of the frame. */
  gustLevel(t: number): number {
    let g = 0;
    for (const gust of this.gusts) {
      const local = t - gust.t0 - 0.27;
      g += gust.strength * gustEnvelope(local, gust.attack, gust.hold, gust.release);
    }
    return Math.min(1, g);
  }

  requestGust(strength = 0.55): void {
    const t = this.now();
    if (this.gusts.length >= 2) this.gusts.shift();
    this.gusts.push({
      t0: t,
      strength,
      attack: rand(0.7, 1.3),
      hold: rand(0.7, 1.5),
      release: rand(2.2, 3.4),
    });
    this.nextGustAt = t + rand(6.5, 12);
    this.emit("gust", { strength });
  }

  /* ------------------------------------------------------------- scheduler */
  private buildSchedule(now: number): void {
    const defs = EVENT_SCHEDULE[this.scene] ?? [];
    this.schedule = defs.map((def) => ({
      type: def.type,
      nextAt: now + rand(def.first[0], def.first[1]),
      gapMin: def.gap[0],
      gapMax: def.gap[1],
    }));
  }

  private checkEvents(now: number): void {
    if (this.gusts.length === 0 && now >= this.nextGustAt) {
      this.requestGust(rand(0.42, 0.85));
    }

    if (now - this.lastEventAt < 2.6) return;
    const due = this.schedule.filter((item) => item.nextAt <= now);
    if (due.length === 0) return;
    const pick = due[Math.floor(Math.random() * due.length)];
    pick.nextAt = now + rand(pick.gapMin, pick.gapMax);
    this.lastEventAt = now;
    this.emit(pick.type, { strength: rand(0.65, 1) });
  }

  private tick = (frameNow: number): void => {
    if (!this.started) return;
    this.raf = requestAnimationFrame(this.tick);
    this.lastTick = frameNow;
    const now = frameNow / 1000;

    // Prune finished gusts (keep one second of tail for wave sampling).
    if (this.gusts.length > 0) {
      this.gusts = this.gusts.filter(
        (g) => now - g.t0 < g.attack + g.hold + g.release + 1.0,
      );
    }
    this.wind = this.windAt(now, 0, 0.5);
    // Pointer goes quiet after a few still seconds so creatures return to
    // their own business; any movement wakes them again.
    this.pointer.active = this.pointer.lastMove > 0 && now - this.pointer.lastMove < 4.5;
    this.checkEvents(now);
  };
}

export const forestWorld = new LivingForestWorld();
