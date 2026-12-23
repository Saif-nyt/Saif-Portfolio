"use client";

import { BUTTERFLY_SPECIES } from "../forestScenes";
import { clamp, rand, type CoverMap } from "./draw";

type BState = "fly" | "hover" | "land" | "takeoff";

/**
 * Autonomous butterflies. Each one owns a small territory around a flower
 * anchor (authored in plate-UV space), alternates between wandering flight,
 * hovering and short rests on the flower, drifts with the shared wind, banks
 * into turns and veers away from a close pointer. They are drawn procedurally
 * — soft translucent wing membranes with darker edges, veins and eyespots —
 * at 18-40px wingspan in the same canvas as the chapter's wildlife.
 */
export class Butterfly {
  species = 0;
  anchor = 0;
  seed = Math.random() * 100;
  x = 0;
  y = 0;
  vx = 0;
  vy = 0;
  tx = 0;
  ty = 0;
  state: BState = "fly";
  timer = rand(0.5, 2);
  retarget = 0;
  flap = Math.random() * 6.28;
  flapSpeed = rand(15, 19);
  boost = 0;
  bank = 0;
  baseSize = 1;
  opacity = 1;
  initialized = false;

  constructor(anchors: number, private anchorCount: number) {
    this.anchorCount = Math.max(1, anchors);
  }

  reset(map: CoverMap, anchors: Array<[number, number]>) {
    const [u, v] = anchors[this.anchor % this.anchorCount] ?? [0.5, 0.6];
    const hx = map.toX(u);
    const hy = map.toY(v);
    this.x = hx + rand(-50, 50);
    this.y = hy + rand(-40, 40);
    this.vx = rand(-20, 20);
    this.vy = rand(-12, 12);
    this.tx = hx;
    this.ty = hy;
    this.initialized = true;
  }

  flush(map: CoverMap) {
    const angle = rand(-Math.PI * 0.85, -Math.PI * 0.15);
    const dist = rand(120, 220);
    this.state = "fly";
    this.timer = 0;
    this.boost = 1;
    this.tx = clamp(this.x + Math.cos(angle) * dist, map.toX(0.04), map.toX(0.96));
    this.ty = clamp(this.y + Math.sin(angle) * dist, map.toY(0.1), map.toY(0.92));
    this.retarget = 2.2;
  }

  private pickTarget(map: CoverMap, anchors: Array<[number, number]>, spread: number) {
    const [u, v] = anchors[this.anchor % this.anchorCount] ?? [0.5, 0.6];
    const hx = map.toX(u);
    const hy = map.toY(v);
    const r = Math.max(42, spread);
    const a = rand(0, Math.PI * 2);
    const d = Math.sqrt(Math.random()) * r;
    this.tx = clamp(hx + Math.cos(a) * d, map.toX(0.03), map.toX(0.97));
    this.ty = clamp(hy + Math.sin(a) * d * 0.72, map.toY(0.12), map.toY(0.94));
    this.retarget = rand(2.4, 5.5);
  }

  update(
    dt: number,
    time: number,
    map: CoverMap,
    anchors: Array<[number, number]>,
    wind: number,
    pointer: { x: number; y: number; active: boolean; justMoved: boolean },
  ) {
    if (!this.initialized) this.reset(map, anchors);
    const [hu, hv] = anchors[this.anchor % this.anchorCount] ?? [0.5, 0.6];
    const homeX = map.toX(hu);
    const homeY = map.toY(hv);
    const spread = map.mobile ? map.unitX * 0.06 : map.unitX * 0.035;
    const sizePx = clamp(map.unitX * 0.0115, 17, 31);
    this.baseSize = sizePx;
    this.flap += dt * (this.state === "land" ? 2.4 : this.flapSpeed + this.boost * 9 + wind * 3);

    this.timer -= dt;
    this.retarget -= dt;
    this.boost = Math.max(0, this.boost - dt * 0.55);

    // Gentle wind push (butterflies compensate but drift a little).
    const windBias = (wind - 0.38) * 26;

    if (this.state === "fly" || this.state === "takeoff") {
      if (this.retarget <= 0 || Math.hypot(this.tx - this.x, this.ty - this.y) < 12) {
        if (Math.random() < 0.32 && this.state === "fly") {
          this.state = "hover";
          this.timer = rand(0.8, 2.2);
        } else if (Math.random() < 0.22) {
          this.state = "land";
          this.timer = rand(2.6, 5.5);
          this.tx = homeX + rand(-8, 8);
          this.ty = homeY + rand(-6, 6);
        } else {
          this.pickTarget(map, anchors, spread);
        }
      }
      const speed = (this.state === "takeoff" ? 74 : 40) + this.boost * 80;
      const dx = this.tx - this.x;
      const dy = this.ty - this.y;
      const len = Math.max(1, Math.hypot(dx, dy));
      // sinusoidal flutter across the flight path
      const wob = Math.sin(time * 5.2 + this.seed) * 26;
      const nx = -dy / len;
      const ny = dx / len;
      let ax = (dx / len) * speed + nx * wob + windBias * 0.9;
      let ay = (dy / len) * speed * 0.82 + ny * wob + Math.sin(time * 3.4 + this.seed) * 18;

      // Pointer proximity: gentle evasive steer, never chasing the cursor.
      if (pointer.active) {
        const pdx = this.x - pointer.x;
        const pdy = this.y - pointer.y;
        const pd = Math.hypot(pdx, pdy);
        const safe = map.mobile ? 74 : 86;
        if (pd < safe) {
          const k = (1 - pd / safe) * 240;
          ax += (pdx / Math.max(1, pd)) * k;
          ay += (pdy / Math.max(1, pd)) * k - 30;
          if (this.state === "land") {
            this.state = "takeoff";
            this.timer = 0.6;
            this.retarget = 0.6;
            this.boost = Math.max(this.boost, 0.8);
            this.tx = clamp(this.x + (pdx >= 0 ? 1 : -1) * 180, map.toX(0.05), map.toX(0.95));
            this.ty = clamp(this.y - rand(60, 150), map.toY(0.12), map.toY(0.9));
          }
        }
      }

      this.vx += (ax - this.vx) * Math.min(1, dt * 2.6);
      this.vy += (ay - this.vy) * Math.min(1, dt * 2.6);
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      this.bank += (clamp(this.vx * 0.012, -0.5, 0.5) - this.bank) * Math.min(1, dt * 4);
      if (this.state === "takeoff" && this.timer <= 0) this.state = "fly";
      // Leash: never wander far from the chapter frame.
      this.x = clamp(this.x, map.toX(0.02), map.toX(0.98));
      this.y = clamp(this.y, map.toY(0.08), map.toY(0.95));
    } else if (this.state === "hover") {
      this.vx *= Math.max(0, 1 - dt * 4);
      this.vy *= Math.max(0, 1 - dt * 4);
      this.x += (this.vx + Math.sin(time * 2.1 + this.seed) * 9 + windBias * 0.25) * dt;
      this.y += (this.vy + Math.cos(time * 2.7 + this.seed * 1.3) * 7) * dt;
      this.bank += (0 - this.bank) * Math.min(1, dt * 5);
      if (this.timer <= 0) {
        this.state = "fly";
        this.pickTarget(map, anchors, spread);
      }
    } else {
      // Landed: drift softly to the flower and rest with wings opening slowly.
      this.x += (this.tx - this.x) * Math.min(1, dt * 2.4);
      this.y += (this.ty - this.y) * Math.min(1, dt * 2.4);
      this.vx *= Math.max(0, 1 - dt * 6);
      this.vy *= Math.max(0, 1 - dt * 6);
      this.bank += (0 - this.bank) * Math.min(1, dt * 5);
      if (this.timer <= 0) {
        this.state = "takeoff";
        this.timer = 0.7;
        this.boost = 0.6;
        this.ty -= rand(35, 70);
        this.tx += rand(-60, 60);
        this.retarget = 1.6;
      }
    }
  }

  draw(ctx: CanvasRenderingContext2D, time: number) {
    const sp = BUTTERFLY_SPECIES[this.species % BUTTERFLY_SPECIES.length];
    const s = this.baseSize * sp.span;
    const landed = this.state === "land";
    const open = landed
      ? 0.72 + 0.16 * Math.sin(time * 1.6 + this.seed)
      : 0.2 + 0.8 * Math.abs(Math.sin(this.flap));
    const heading = Math.atan2(this.vy, this.vx);
    const speed = Math.hypot(this.vx, this.vy);
    const tilt = landed ? 0.0 : clamp(heading + Math.PI / 2, -1.2, 1.2) * 0.32 + this.bank;

    ctx.save();
    ctx.translate(this.x, this.y + (landed ? 0 : Math.sin(time * 4.4 + this.seed) * 2.2));
    ctx.rotate(tilt);
    ctx.scale(1, 0.92);
    ctx.globalAlpha = 0.94 * this.opacity;

    // soft shadow when landed
    if (landed) {
      ctx.globalAlpha = 0.16;
      ctx.fillStyle = "#000";
      ctx.beginPath();
      ctx.ellipse(0, s * 0.16, s * 0.34, s * 0.13, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.94;
    }

    // Wing membranes (both sides). Local forward is -Y.
    const wing = (side: 1 | -1) => {
      const w = open;
      // hindwing
      const hg = ctx.createLinearGradient(0, 0, side * s * 0.5, s * 0.46);
      hg.addColorStop(0, sp.base);
      hg.addColorStop(0.62, sp.base);
      hg.addColorStop(1, sp.edge);
      ctx.fillStyle = hg;
      ctx.beginPath();
      ctx.moveTo(side * s * 0.04 * w, s * 0.03);
      ctx.bezierCurveTo(side * s * 0.26 * w, s * 0.02, side * s * 0.46 * w, s * 0.2, side * s * 0.31 * w, s * 0.42);
      ctx.bezierCurveTo(side * s * 0.2 * w, s * 0.5, side * s * 0.06 * w, s * 0.3, side * s * 0.03 * w, s * 0.12);
      ctx.closePath();
      ctx.fill();

      // forewing
      const fg = ctx.createLinearGradient(side * s * 0.08 * w, -s * 0.06, side * s * 0.56 * w, -s * 0.44);
      fg.addColorStop(0, sp.base);
      fg.addColorStop(0.55, sp.base);
      fg.addColorStop(1, sp.edge);
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.moveTo(side * s * 0.04 * w, -s * 0.08);
      ctx.bezierCurveTo(side * s * 0.24 * w, -s * 0.2, side * s * 0.5 * w, -s * 0.5, side * s * 0.56 * w, -s * 0.38);
      ctx.bezierCurveTo(side * s * 0.58 * w, -s * 0.2, side * s * 0.36 * w, -s * 0.02, side * s * 0.12 * w, s * 0.03);
      ctx.closePath();
      ctx.fill();

      // wing veins
      ctx.strokeStyle = "rgba(6, 14, 12, 0.42)";
      ctx.lineWidth = Math.max(0.6, s * 0.022);
      ctx.beginPath();
      ctx.moveTo(side * s * 0.06 * w, -s * 0.05);
      ctx.quadraticCurveTo(side * s * 0.3 * w, -s * 0.24, side * s * 0.52 * w, -s * 0.37);
      ctx.moveTo(side * s * 0.05 * w, 0.02 * s);
      ctx.quadraticCurveTo(side * s * 0.22 * w, s * 0.16, side * s * 0.32 * w, s * 0.39);
      ctx.stroke();

      // accent eyespot near the forewing tip + pale fringe specks
      ctx.fillStyle = sp.accent;
      ctx.globalAlpha *= 0.85;
      ctx.beginPath();
      ctx.ellipse(side * s * 0.44 * w, -s * 0.34, s * 0.055, s * 0.075, side * 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = sp.edge;
      ctx.beginPath();
      ctx.ellipse(side * s * 0.445 * w, -s * 0.345, s * 0.026, s * 0.036, side * 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha /= 0.85;
    };
    wing(1);
    wing(-1);

    // Body + antennae
    ctx.fillStyle = "rgba(12, 18, 14, 0.94)";
    ctx.beginPath();
    ctx.ellipse(0, s * 0.03, s * 0.045, s * 0.26, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, -s * 0.22, s * 0.055, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(14, 20, 16, 0.8)";
    ctx.lineWidth = Math.max(0.5, s * 0.016);
    ctx.beginPath();
    ctx.moveTo(-s * 0.02, -s * 0.25);
    ctx.quadraticCurveTo(-s * 0.1, -s * 0.44, -s * 0.2, -s * 0.5);
    ctx.moveTo(s * 0.02, -s * 0.25);
    ctx.quadraticCurveTo(s * 0.1, -s * 0.44, s * 0.2, -s * 0.5);
    ctx.stroke();

    ctx.restore();
    void speed;
  }
}

export class ButterflySystem {
  readonly items: Butterfly[] = [];
  private anchors: Array<[number, number]>;

  constructor(count: number, anchors: Array<[number, number]>) {
    this.anchors = anchors.length > 0 ? anchors : [[0.5, 0.6]];
    const n = Math.round(count);
    for (let i = 0; i < n; i++) {
      const b = new Butterfly(this.anchors.length, this.anchors.length);
      b.anchor = i % this.anchors.length;
      b.species = Math.floor(Math.random() * BUTTERFLY_SPECIES.length);
      this.items.push(b);
    }
  }

  get count(): number {
    return this.items.length;
  }

  flush(): void {
    // caller passes map through update's initialized state — use current map
  }

  /** Startle every butterfly upward and outward. */
  scatter(map: CoverMap): void {
    for (const b of this.items) {
      if (!b.initialized) b.reset(map, this.anchors);
      b.flush(map);
    }
  }

  update(
    dt: number,
    time: number,
    map: CoverMap,
    wind: number,
    pointer: { x: number; y: number; active: boolean; justMoved: boolean },
  ): void {
    for (const b of this.items) {
      b.update(dt, time + b.seed, map, this.anchors, wind, pointer);
    }
  }

  draw(ctx: CanvasRenderingContext2D, time: number): void {
    // Sort by y so lower (nearer) butterflies paint in front.
    const sorted = [...this.items].sort((a, b) => a.y - b.y);
    for (const b of sorted) b.draw(ctx, time + b.seed * 0.1);
  }
}
