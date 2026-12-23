"use client";

import { clamp, rand, type CoverMap } from "./draw";

export type SpiritPalette = "gold" | "jade" | "dusk";

const PALETTE: Record<SpiritPalette, { core: string; mid: string; edge: string; wing: string; wingEdge: string }> = {
  gold: {
    core: "#fff6d8",
    mid: "#ffd584",
    edge: "#e89b3c",
    wing: "rgba(255, 231, 176, 0.62)",
    wingEdge: "rgba(120, 176, 150, 0.1)",
  },
  jade: {
    core: "#f2fff7",
    mid: "#aef2d4",
    edge: "#4fc8b4",
    wing: "rgba(196, 246, 232, 0.58)",
    wingEdge: "rgba(70, 130, 150, 0.08)",
  },
  dusk: {
    core: "#fff1e0",
    mid: "#d8c4ff",
    edge: "#9d8ae0",
    wing: "rgba(213, 208, 255, 0.5)",
    wingEdge: "rgba(90, 110, 170, 0.08)",
  },
};

type SState = "hidden" | "emerge" | "wander" | "observe" | "peek" | "flee";

interface TrailDot {
  x: number;
  y: number;
  age: number;
  life: number;
  size: number;
}

/**
 * The Little Forest Spirit — an original "lantern moth": a palm-sized,
 * four-winged moth-like being with translucent veined wings, feathery
 * antennae and a softly glowing abdomen. It is drawn procedurally with soft
 * additive light so it can sit inside mist, foliage and dusk without looking
 * pasted on.
 *
 * Two behaviour modes:
 *  - "peek" (temple): hides behind foliage, peeks out to watch the visitor,
 *    retreats if approached, reappears somewhere else next time.
 *  - "play" (enchanted clearing): drifts between bank flowers, briefly
 *    follows / observes a still visitor from a shy distance, darts away to
 *    hide when approached, then reappears elsewhere.
 */
export class ForestSpirit {
  mode: "peek" | "play";
  palette: SpiritPalette;
  spots: Array<[number, number]>;
  spot = 0;
  state: SState = "hidden";
  x = 0;
  y = 0;
  bx = 0;
  by = 0;
  tx = 0;
  ty = 0;
  vx = 0;
  vy = 0;
  alpha = 0;
  bank = 0;
  timer = 0;
  hiddenFor = 0;
  peekOut = 0;
  hover = 0;
  seed = Math.random() * 100;
  flap = Math.random() * 6.28;
  trailClock = 0;
  trail: TrailDot[] = [];
  size = 34;
  private lastPointerNear = 1e9;

  constructor(mode: "peek" | "play", palette: SpiritPalette, spots: Array<[number, number]>) {
    this.mode = mode;
    this.palette = palette;
    this.spots = spots.length > 0 ? spots : [[0.4, 0.5]];
    this.spot = Math.floor(Math.random() * this.spots.length);
  }

  /** Bring the spirit out (event, chapter entry, or its own hidden timer). */
  trigger(map: CoverMap, preferNewSpot = true): void {
    if (this.state !== "hidden" && this.state !== "flee") return;
    if (preferNewSpot && this.spots.length > 1) {
      let next = this.spot;
      while (next === this.spot) next = Math.floor(Math.random() * this.spots.length);
      this.spot = next;
    }
    const [u, v] = this.spots[this.spot] ?? [0.4, 0.5];
    this.bx = map.toX(u);
    this.by = map.toY(v);
    this.x = this.bx;
    this.y = this.by;
    this.vx = 0;
    this.vy = 0;
    this.trail.length = 0;
    this.alpha = 0;
    this.timer = 0;
    if (this.mode === "peek") {
      this.state = "peek";
      this.timer = rand(5.5, 9);
      this.peekOut = 0;
    } else {
      this.state = "emerge";
      this.timer = rand(0.9, 1.3);
      this.tx = this.bx + rand(-60, 60);
      this.ty = this.by - rand(30, 70);
    }
  }

  get visible(): boolean {
    return this.state !== "hidden" && this.alpha > 0.01;
  }

  private fleeToHide(map: CoverMap, px: number, py: number): void {
    this.state = "flee";
    this.timer = 0.85;
    const dx = px - this.x;
    const dy = py - this.y;
    const len = Math.max(1, Math.hypot(dx, dy));
    this.tx = this.x - (dx / len) * 90;
    this.ty = this.y - (dy / len) * 90 - 30;
    this.vx = -(dx / len) * 190;
    this.vy = -(dy / len) * 150 - 50;
    void map;
  }

  update(
    dt: number,
    time: number,
    map: CoverMap,
    wind: number,
    pointer: { x: number; y: number; active: boolean; justMoved: boolean },
    tapPulse: boolean,
  ): void {
    this.size =
      (map.mobile ? clamp(map.unitX * 0.105, 40, 56) : clamp(map.unitX * 0.034, 48, 66)) *
      (this.mode === "peek" ? 0.95 : 1);

    // Age trail dots regardless of state.
    for (let i = this.trail.length - 1; i >= 0; i--) {
      const d = this.trail[i];
      d.age += dt;
      if (d.age >= d.life) this.trail.splice(i, 1);
    }

    const pdx = pointer.x - this.x;
    const pdy = pointer.y - this.y;
    const pdist = Math.hypot(pdx, pdy);
    const windX = (wind - 0.38) * 16;

    if (this.state === "hidden") {
      this.hiddenFor += dt;
      this.alpha = Math.max(0, this.alpha - dt * 3);
      if (this.mode === "play" && this.hiddenFor > rand(2.4, 4.4)) {
        // It gets bored hiding and peeks out somewhere new.
        if (this.hiddenFor > 5) {
          const next = (this.spot + 1 + Math.floor(Math.random() * Math.max(1, this.spots.length - 1))) % this.spots.length;
          this.spot = next;
          this.trigger(map, false);
          this.hiddenFor = 0;
        }
      }
      return;
    }

    if (this.state === "peek") {
      // Slide out from the hiding spot, watch the visitor, retreat if approached.
      this.timer -= dt;
      const outDir = this.spot % 2 === 0 ? 1 : -1;
      this.peekOut = Math.min(1, this.peekOut + dt * 1.3);
      const out = Math.sin(Math.min(1, this.peekOut) * Math.PI * 0.5);
      this.x = this.bx + outDir * out * this.size * 0.9 + Math.sin(time * 0.9 + this.seed) * 3;
      this.y = this.by - out * this.size * 0.55 + Math.sin(time * 1.7 + this.seed) * 4;
      this.alpha = Math.min(1, this.alpha + dt * 1.6);
      this.hover = 0.55 + 0.25 * Math.sin(time * 2.2 + this.seed);
      this.flap += dt * (8.5 + Math.sin(time * 1.1 + this.seed) * 1.5 + wind * 2);
      if (
        (pointer.justMoved && pdist < (map.mobile ? 78 : 92)) ||
        tapPulse ||
        this.timer <= 0
      ) {
        // Slip straight back behind its hiding spot.
        this.state = "flee";
        this.timer = 0.65;
        this.vx = (this.bx - this.x) * 5;
        this.vy = (this.by - this.y) * 5;
      }
      return;
    }

    if (this.state === "flee") {
      this.timer -= dt;
      this.vx *= Math.max(0, 1 - dt * 2.2);
      this.vy *= Math.max(0, 1 - dt * 2.2);
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      this.alpha = Math.max(0, this.alpha - dt * 2.4);
      this.flap += dt * 22;
      this.hover = 0.5;
      if (this.timer <= 0 || this.alpha <= 0.01) {
        this.state = "hidden";
        this.alpha = 0;
        this.hiddenFor = 0;
      }
      return;
    }

    if (this.state === "emerge") {
      // Rise out of the hiding foliage.
      this.timer -= dt;
      this.alpha = Math.min(1, this.alpha + dt * 2.4);
      const k = Math.min(1, dt * 2.6);
      this.x += (this.tx - this.x) * k;
      this.y += (this.ty - this.y) * k;
      this.flap += dt * (8 + wind * 2);
      this.hover = 0.6 + 0.25 * Math.sin(time * 2.4 + this.seed);
      if (this.timer <= 0) {
        this.state = "wander";
        this.timer = rand(1.4, 3.2);
        this.pickWanderTarget(map);
      }
      this.depositTrail(dt);
      return;
    }

    // wandering / observing
    this.flap += dt * (7 + wind * 2.2);
    this.hover = this.state === "observe" ? 0.5 + 0.32 * Math.sin(time * 2.8 + this.seed) : 0.58 + 0.26 * Math.sin(time * 2.1 + this.seed);

    // Shy: dart away if the visitor comes too close or taps nearby.
    const shyRadius = this.state === "observe" ? (map.mobile ? 70 : 82) : map.mobile ? 56 : 68;
    if ((pointer.active && pdist < shyRadius) || (tapPulse && pdist < 150)) {
      this.fleeToHide(map, pointer.x, pointer.y);
      return;
    }

    this.timer -= dt;

    if (this.state === "wander") {
      const dx = this.tx - this.x;
      const dy = this.ty - this.y;
      const len = Math.hypot(dx, dy);
      if (len < 14 || this.timer <= 0) {
        // Occasionally drift toward a still visitor to observe from a distance.
        if (pointer.active && !pointer.justMoved && pdist > shyRadius + 70 && pdist < 420 && Math.random() < 0.6) {
          const keep = shyRadius + 70 + Math.random() * 40;
          this.tx = pointer.x + (pdx / Math.max(1, pdist)) * keep;
          this.ty = pointer.y + (pdy / Math.max(1, pdist)) * keep;
          this.state = "observe";
          this.timer = rand(2.2, 4.2);
        } else {
          this.pickWanderTarget(map);
          this.timer = rand(1.6, 3.4);
        }
      }
      const speed = this.state === "observe" ? 34 : 42;
      const nx = dx / Math.max(1, len);
      const ny = dy / Math.max(1, len);
      const wob = Math.sin(time * 0.9 + this.seed) * 16;
      const ax = nx * speed + -ny * wob + windX;
      const ay = ny * speed + nx * wob + Math.sin(time * 1.3 + this.seed) * 12;
      this.vx += (ax - this.vx) * Math.min(1, dt * 2);
      this.vy += (ay - this.vy) * Math.min(1, dt * 2);
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      this.bank = clamp(this.vx * 0.004, -0.25, 0.25);
    } else {
      // observe: hover at a shy distance, swaying gently, then return to wandering.
      this.vx *= Math.max(0, 1 - dt * 2.5);
      this.vy *= Math.max(0, 1 - dt * 2.5);
      this.x += (this.vx + Math.sin(time * 1.4 + this.seed) * 12 + windX * 0.4) * dt;
      this.y += (this.vy + Math.cos(time * 1.9 + this.seed) * 9) * dt;
      if (this.timer <= 0) {
        this.state = "wander";
        this.pickWanderTarget(map);
        this.timer = rand(1.8, 3.6);
      }
    }
    this.x = clamp(this.x, map.toX(0.04), map.toX(0.96));
    this.y = clamp(this.y, map.toY(0.12), map.toY(0.92));
    this.alpha = Math.min(1, this.alpha + dt * 1.8);
    this.depositTrail(dt);
  }

  private pickWanderTarget(map: CoverMap) {
    // Wander around the hide-spot constellation so it stays in its glade.
    const [u, v] = this.spots[Math.floor(Math.random() * this.spots.length)] ?? [0.4, 0.5];
    const a = rand(0, Math.PI * 2);
    const r = rand(20, map.mobile ? 90 : 130);
    this.tx = clamp(map.toX(u) + Math.cos(a) * r, map.toX(0.05), map.toX(0.95));
    this.ty = clamp(map.toY(v) + Math.sin(a) * r * 0.7, map.toY(0.16), map.toY(0.9));
  }

  private depositTrail(dt: number) {
    this.trailClock += dt;
    if (this.trailClock > 0.07) {
      this.trailClock = 0;
      this.trail.push({
        x: this.x + rand(-3, 3),
        y: this.y + rand(-2, 6),
        age: 0,
        life: rand(0.8, 1.6),
        size: rand(0.7, 1.7),
      });
      if (this.trail.length > 42) this.trail.shift();
    }
  }

  draw(ctx: CanvasRenderingContext2D, time: number): void {
    if (this.state === "hidden" && this.alpha < 0.01) return;
    const pal = PALETTE[this.palette];
    const s = this.size;
    const landed = this.state === "peek" ? this.peekOut > 0.85 : false;
    const open = landed ? 0.6 + 0.14 * Math.sin(time * 1.4 + this.seed) : 0.26 + 0.74 * Math.abs(Math.sin(this.flap));
    const bank = landed ? 0 : Math.sin(time * 0.8 + this.seed) * 0.16 + this.vx * 0.0018;
    const bob = Math.sin(time * 1.9 + this.seed) * (landed ? 1.2 : 3.4);

    // Trail particles (additive).
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (const d of this.trail) {
      const k = 1 - d.age / d.life;
      ctx.globalAlpha = k * k * 0.5 * this.alpha;
      ctx.fillStyle = pal.mid;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.size * (0.6 + 0.4 * k), 0, Math.PI * 2);
      ctx.fill();
    }

    // Soft halo around the glowing abdomen.
    const hx = this.x;
    const hy = this.y + bob + s * 0.1;
    const pulse = 0.72 + 0.2 * Math.sin(time * 2.2 + this.seed) + 0.08 * Math.sin(time * 6.7 + this.seed);
    const haloR = s * (1.5 + 0.25 * pulse);
    const halo = ctx.createRadialGradient(hx, hy, 0, hx, hy, haloR);
    halo.addColorStop(0, pal.core);
    halo.addColorStop(0.16, pal.mid);
    halo.addColorStop(0.45, "rgba(255, 210, 130, 0.14)");
    halo.addColorStop(1, "rgba(255, 200, 120, 0)");
    ctx.globalAlpha = 0.5 * pulse * this.alpha;
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(hx, hy, haloR, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(this.x, this.y + bob);
    ctx.rotate(bank);
    ctx.globalAlpha = this.alpha;

    // Four translucent wings with delicate veins and luminous edge beads.
    const wing = (side: 1 | -1) => {
      const w = open;
      // upper wing
      const ug = ctx.createLinearGradient(0, -s * 0.1, side * s * 1.35 * w, -s * 0.95);
      ug.addColorStop(0, "rgba(255, 246, 224, 0.82)");
      ug.addColorStop(0.45, pal.wing);
      ug.addColorStop(1, pal.wingEdge);
      ctx.fillStyle = ug;
      ctx.beginPath();
      ctx.moveTo(side * s * 0.06 * w, -s * 0.08);
      ctx.bezierCurveTo(side * s * 0.52 * w, -s * 0.42, side * s * 1.15 * w, -s * 1.02, side * s * 1.42 * w, -s * 0.82);
      ctx.bezierCurveTo(side * s * 1.3 * w, -s * 0.42, side * s * 0.72 * w, -s * 0.08, side * s * 0.14 * w, s * 0.02);
      ctx.closePath();
      ctx.fill();

      // lower wing
      const lg = ctx.createLinearGradient(0, s * 0.05, side * s * 0.98 * w, s * 0.95);
      lg.addColorStop(0, "rgba(255, 246, 224, 0.78)");
      lg.addColorStop(0.5, pal.wing);
      lg.addColorStop(1, pal.wingEdge);
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.moveTo(side * s * 0.05 * w, s * 0.06);
      ctx.bezierCurveTo(side * s * 0.6 * w, s * 0.1, side * s * 1.05 * w, s * 0.5, side * s * 0.92 * w, s * 0.86);
      ctx.bezierCurveTo(side * s * 0.68 * w, s * 1.08, side * s * 0.26 * w, s * 0.7, side * s * 0.08 * w, s * 0.24);
      ctx.closePath();
      ctx.fill();

      // veins
      ctx.strokeStyle = "rgba(255, 250, 236, 0.4)";
      ctx.lineWidth = Math.max(0.6, s * 0.02);
      ctx.beginPath();
      ctx.moveTo(side * s * 0.08 * w, -s * 0.02);
      ctx.quadraticCurveTo(side * s * 0.7 * w, -s * 0.5, side * s * 1.34 * w, -s * 0.8);
      ctx.moveTo(side * s * 0.1 * w, -s * 0.01);
      ctx.quadraticCurveTo(side * s * 0.52 * w, -s * 0.2, side * s * 0.94 * w, -s * 0.3);
      ctx.moveTo(side * s * 0.08 * w, s * 0.1);
      ctx.quadraticCurveTo(side * s * 0.5 * w, s * 0.42, side * s * 0.88 * w, s * 0.8);
      ctx.stroke();

      // luminous edge beads
      ctx.fillStyle = pal.core;
      for (let i = 0; i < 3; i++) {
        const k = 0.55 + i * 0.14;
        ctx.globalAlpha = this.alpha * (0.5 - i * 0.1);
        ctx.beginPath();
        ctx.arc(side * s * 1.28 * w * k, -s * (1.0 - k * 0.95) * (0.6 + i * 0.12), s * 0.035, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = this.alpha;
      }
    };
    wing(1);
    wing(-1);

    // Fuzzy thorax + head
    ctx.fillStyle = "rgba(246, 238, 220, 0.9)";
    ctx.beginPath();
    ctx.ellipse(0, -s * 0.06, s * 0.12, s * 0.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(34, 30, 24, 0.92)";
    ctx.beginPath();
    ctx.arc(0, -s * 0.27, s * 0.075, 0, Math.PI * 2);
    ctx.fill();
    // glowing abdomen
    const ag = ctx.createRadialGradient(0, s * 0.14, 0, 0, s * 0.14, s * 0.3);
    ag.addColorStop(0, pal.core);
    ag.addColorStop(0.35, pal.mid);
    ag.addColorStop(0.75, pal.edge);
    ag.addColorStop(1, "rgba(120, 70, 20, 0)");
    ctx.fillStyle = ag;
    ctx.beginPath();
    ctx.ellipse(0, s * 0.18, s * 0.14, s * 0.26, 0, 0, Math.PI * 2);
    ctx.fill();

    // Feathery antennae
    ctx.strokeStyle = "rgba(250, 244, 228, 0.72)";
    ctx.lineWidth = Math.max(0.7, s * 0.022);
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * s * 0.04, -s * 0.31);
      ctx.bezierCurveTo(side * s * 0.2, -s * 0.62, side * s * 0.44, -s * 0.78, side * s * 0.62, -s * 0.7);
      ctx.stroke();
      for (let i = 1; i <= 4; i++) {
        const k = i / 5;
        const bx = side * s * (0.04 + k * 0.42);
        const by = -s * (0.31 + k * 0.4);
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(bx + side * s * 0.05, by + s * (0.08 + 0.03 * i));
        ctx.stroke();
      }
    }
    ctx.restore();

  }
}
