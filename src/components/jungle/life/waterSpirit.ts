"use client";

import { clamp, rand, smooth01, type CoverMap } from "./draw";

interface Ripple {
  x: number;
  y: number;
  age: number;
  life: number;
  size: number;
}

interface Bubble {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  size: number;
  seed: number;
}

/**
 * The Water Spirit — a rare, translucent river-being that belongs to the
 * waterfall's mist. It is drawn as a sinuous ribbon body woven from soft
 * aqua light with fin veils, glowing spine nodes, trailing bubbles and
 * expanding surface ripples. It glides out of the mist at the foot of the
 * falls, arcs gracefully through the spray and dissolves back into it.
 * Triggered by the world event scheduler; never permanently visible.
 */
export class WaterSpirit {
  active = false;
  age = 0;
  dur = 12;
  dir = 1;
  alpha = 0;
  phase = 0;
  private ripples: Ripple[] = [];
  private bubbles: Bubble[] = [];
  private nextBubble = 0;
  private nextRipple = 0;

  trigger(mobile: boolean): void {
    if (this.active) return;
    this.active = true;
    this.age = 0;
    this.dur = rand(10.5, 13.5);
    this.dir = Math.random() < 0.5 ? 1 : -1;
    this.phase = rand(0, 6.28);
    this.alpha = 0;
    this.ripples.length = 0;
    this.bubbles.length = 0;
    void mobile;
  }

  /** Position of a point along the spirit's path (u/v plate space). */
  private pointAt(k: number, mobile: boolean): { u: number; v: number } {
    const kk = clamp(k, 0, 1);
    const ease = kk * kk * (3 - 2 * kk);
    let u: number;
    let baseV: number;
    if (mobile) {
      const uL = 0.2;
      const uR = 0.78;
      u = this.dir > 0 ? uL + (uR - uL) * ease : uR - (uR - uL) * ease;
      baseV = 0.893;
    } else {
      const uL = 0.3;
      const uR = 0.73;
      u = this.dir > 0 ? uL + (uR - uL) * ease : uR - (uR - uL) * ease;
      baseV = 0.9;
    }
    // Graceful rise out of the mist and dive back in.
    const lift =
      Math.pow(Math.sin(kk * Math.PI), 0.85) * (mobile ? 0.07 : 0.062) +
      Math.sin(kk * Math.PI * 3.2 + this.phase) * 0.008;
    return { u, v: baseV - lift };
  }

  update(dt: number, time: number, map: CoverMap, wind: number): void {
    // Ripples and bubbles keep living briefly even after the body has gone.
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const r = this.ripples[i];
      r.age += dt;
      if (r.age >= r.life) this.ripples.splice(i, 1);
    }
    for (let i = this.bubbles.length - 1; i >= 0; i--) {
      const b = this.bubbles[i];
      b.age += dt;
      b.vx += Math.sin(time * 1.3 + b.seed) * 6 * dt + (wind - 0.38) * 5 * dt;
      b.vy -= 4 * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.age >= b.life) this.bubbles.splice(i, 1);
    }
    if (!this.active) return;
    this.age += dt;
    const k = this.age / this.dur;
    this.alpha = smooth01(k / 0.14) * (1 - smooth01((k - 0.8) / 0.2));

    const W = map.unitX * map.fw; // == viewport-layer width
    void W;
    const head = this.pointAt(k, map.mobile);
    const hx = map.toX(head.u);
    const hy = map.toY(head.v);

    if (time > this.nextBubble && k < 0.9) {
      this.nextBubble = time + rand(0.05, 0.16);
      for (let i = 0; i < 2; i++) {
        this.bubbles.push({
          x: hx + rand(-14, 14),
          y: hy + rand(-8, 10),
          vx: rand(-5, 5),
          vy: -rand(8, 22),
          age: 0,
          life: rand(0.9, 2.0),
          size: rand(0.7, 2.2),
          seed: rand(0, 9),
        });
        if (this.bubbles.length > 46) this.bubbles.shift();
      }
    }
    if (time > this.nextRipple && k > 0.08 && k < 0.9) {
      this.nextRipple = time + rand(0.25, 0.55);
      const baseV = map.mobile ? 0.893 : 0.9;
      this.ripples.push({
        x: hx + rand(-18, 18),
        y: map.toY(baseV + 0.006),
        age: 0,
        life: rand(1.6, 2.6),
        size: rand(18, 42),
      });
      if (this.ripples.length > 10) this.ripples.shift();
    }
  }

  draw(ctx: CanvasRenderingContext2D, time: number, map: CoverMap): void {
    /* Ripple rings on the plunge pool surface. */
    if (this.ripples.length > 0) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      for (const r of this.ripples) {
        const k = r.age / r.life;
        const rx = r.size * (0.4 + k * 2.2) * (map.mobile ? 0.72 : 1);
        ctx.globalAlpha = (1 - k) * (1 - k) * 0.36;
        ctx.strokeStyle = "rgba(188, 240, 236, 1)";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.ellipse(r.x, r.y, rx, rx * 0.22, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    /* Trailing bubbles. */
    if (this.bubbles.length > 0) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      for (const b of this.bubbles) {
        const k = b.age / b.life;
        ctx.globalAlpha = Math.sin(Math.min(1, k) * Math.PI) * 0.6 * Math.max(0.25, this.alpha);
        const g = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.size * 3.2);
        g.addColorStop(0, "rgba(232, 252, 250, 0.95)");
        g.addColorStop(0.35, "rgba(150, 228, 228, 0.45)");
        g.addColorStop(1, "rgba(110, 190, 205, 0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.size * 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    if (!this.active || this.alpha <= 0.01) return;
    const k = this.age / this.dur;
    const N = 20;
    const L = (map.mobile ? 0.42 : 0.22) * (map.unitX / (map.fw || 1)) * (map.fw || 1);
    const len = Math.max(map.mobile ? 130 : 260, Math.min(map.mobile ? 230 : 430, L));
    void len;
    const pts: Array<[number, number]> = [];
    const step = 0.0125;
    for (let i = 0; i < N; i++) {
      const kk = Math.max(0, k - i * step);
      const p = this.pointAt(kk, map.mobile);
      const px = map.toX(p.u);
      const py = map.toY(p.v) + Math.sin(time * 1.8 + this.phase + i * 0.55) * (i * 0.35 + 1.2);
      pts.push([px, py]);
    }
    // Scale the body with viewport: desktop ~300px, phone ~150px.
    const baseLen = Math.hypot(pts[0][0] - pts[N - 1][0], pts[0][1] - pts[N - 1][1]);
    const scale = baseLen > 1 ? clamp((map.mobile ? 150 : 320) / baseLen, 0.4, 2.4) : 1;
    const mid = pts[Math.floor(N / 2)];
    for (let i = 0; i < N; i++) {
      pts[i][0] = mid[0] + (pts[i][0] - mid[0]) * scale;
      pts[i][1] = mid[1] + (pts[i][1] - mid[1]) * scale;
    }

    const left: Array<[number, number]> = [];
    const right: Array<[number, number]> = [];
    const halfW: number[] = [];
    for (let i = 0; i < N; i++) {
      const prev = pts[Math.max(0, i - 1)];
      const next = pts[Math.min(N - 1, i + 1)];
      let tx = next[0] - prev[0];
      let ty = next[1] - prev[1];
      const tl = Math.max(1, Math.hypot(tx, ty));
      tx /= tl;
      ty /= tl;
      const nx = -ty;
      const ny = tx;
      const s = i / (N - 1);
      // ribbon profile: pointed-rounded nose, broad shoulders, long tapering tail
      const cap = smooth01(s / 0.09);
      const shoulder = Math.exp(-Math.pow((s - 0.24) / 0.2, 2));
      const w =
        cap *
        ((map.mobile ? 5 : 8) * (0.32 + shoulder * 0.95) * Math.pow(1 - s, 0.58) +
          (map.mobile ? 0.6 : 1.0));
      halfW.push(Math.max(0.2, w));
      left.push([pts[i][0] + nx * w, pts[i][1] + ny * w]);
      right.push([pts[i][0] - nx * w, pts[i][1] - ny * w]);
    }

    ctx.save();
    ctx.globalAlpha = this.alpha;

    // Pectoral fin veils sweeping back from the shoulders.
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const finBase = pts[Math.min(3, N - 1)];
    const finMid = pts[Math.min(7, N - 1)];
    for (const side of [-1, 1]) {
      const grad = ctx.createLinearGradient(finBase[0], finBase[1], finMid[0], finMid[1]);
      grad.addColorStop(0, "rgba(196, 246, 244, 0.26)");
      grad.addColorStop(0.5, "rgba(132, 222, 226, 0.11)");
      grad.addColorStop(1, "rgba(110, 200, 215, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(finBase[0], finBase[1]);
      ctx.bezierCurveTo(
        finBase[0] + side * (map.mobile ? 16 : 28) * scale,
        finBase[1] - (map.mobile ? 5 : 12) * scale,
        finMid[0] + side * (map.mobile ? 24 : 44) * scale,
        finMid[1] + (map.mobile ? 8 : 18) * scale,
        finMid[0] + side * (map.mobile ? 14 : 26) * scale,
        finMid[1] + (map.mobile ? 14 : 28) * scale,
      );
      ctx.quadraticCurveTo(finBase[0] + side * 5, finBase[1] + 8, finBase[0], finBase[1]);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(finBase[0], finBase[1]);
      ctx.quadraticCurveTo(
        finBase[0] + side * (map.mobile ? 14 : 26) * scale,
        finBase[1] + (map.mobile ? 2 : 6) * scale,
        finMid[0] + side * (map.mobile ? 14 : 26) * scale,
        finMid[1] + (map.mobile ? 14 : 28) * scale,
      );
      ctx.strokeStyle = "rgba(214, 250, 248, 0.22)";
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    ctx.restore();

    // Translucent body.
    const bodyGrad = ctx.createLinearGradient(pts[0][0], pts[0][1], pts[N - 1][0], pts[N - 1][1]);
    bodyGrad.addColorStop(0, "rgba(206, 250, 248, 0.46)");
    bodyGrad.addColorStop(0.35, "rgba(140, 226, 228, 0.34)");
    bodyGrad.addColorStop(0.75, "rgba(92, 178, 200, 0.2)");
    bodyGrad.addColorStop(1, "rgba(80, 160, 190, 0.04)");
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.moveTo(left[0][0], left[0][1]);
    for (let i = 1; i < N; i++) ctx.lineTo(left[i][0], left[i][1]);
    for (let i = N - 1; i >= 0; i--) ctx.lineTo(right[i][0], right[i][1]);
    ctx.closePath();
    ctx.fill();

    // Luminous rim.
    ctx.strokeStyle = "rgba(214, 250, 248, 0.34)";
    ctx.lineWidth = Math.max(1, 1.1 * scale);
    ctx.beginPath();
    ctx.moveTo(left[0][0], left[0][1]);
    for (let i = 1; i < N; i++) ctx.lineTo(left[i][0], left[i][1]);
    ctx.stroke();

    // Glowing spine nodes.
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (let i = 1; i < N - 1; i += 2) {
      const pul = 0.55 + 0.35 * Math.sin(time * 2.2 + i * 0.7 + this.phase);
      const r = (map.mobile ? 2.6 : 4.2) * (1 - i / (N * 1.15)) * (0.7 + pul * 0.5);
      const g = ctx.createRadialGradient(pts[i][0], pts[i][1], 0, pts[i][0], pts[i][1], r * 4);
      g.addColorStop(0, `rgba(236, 255, 250, ${0.75 * pul})`);
      g.addColorStop(0.35, `rgba(130, 230, 226, ${0.4 * pul})`);
      g.addColorStop(1, "rgba(90, 190, 210, 0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(pts[i][0], pts[i][1], r * 4, 0, Math.PI * 2);
      ctx.fill();
    }
    // Two dew-bright eyes near the head.
    const headP = pts[0];
    const neckP = pts[2];
    const hdx = headP[0] - neckP[0];
    const hdy = headP[1] - neckP[1];
    const hl = Math.max(1, Math.hypot(hdx, hdy));
    const ux = hdx / hl;
    const uy = hdy / hl;
    const px = -uy;
    const py = ux;
    for (const side of [-1, 1]) {
      const ex = headP[0] - ux * (map.mobile ? 5 : 8) * scale + px * side * halfW[1] * 0.62;
      const ey = headP[1] - uy * (map.mobile ? 5 : 8) * scale + py * side * halfW[1] * 0.62;
      const g = ctx.createRadialGradient(ex, ey, 0, ex, ey, map.mobile ? 5 : 8);
      g.addColorStop(0, "rgba(255, 255, 246, 0.95)");
      g.addColorStop(0.4, "rgba(190, 250, 244, 0.5)");
      g.addColorStop(1, "rgba(140, 230, 230, 0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(ex, ey, map.mobile ? 5 : 8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    ctx.restore();
  }
}
