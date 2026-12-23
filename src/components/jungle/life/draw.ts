"use client";

/**
 * Cover-mapping + drawing helpers shared by every canvas effect mounted inside
 * a chapter's land plate. The mapping mirrors CSS `object-fit: cover` and
 * `object-position` used by the <picture> underneath, so a point authored in
 * plate-UV space lands on the same pixel of the photograph at every viewport
 * size.
 */

export const PLATE_ASPECT: Record<"desktop" | "mobile", number> = {
  desktop: 3072 / 1728,
  mobile: 1290 / 2795,
};

export interface CoverMap {
  fw: number;
  fh: number;
  /** CSS px per plate-UV unit horizontally. */
  unitX: number;
  /** CSS px per plate-UV unit vertically. */
  unitY: number;
  toX: (u: number) => number;
  toY: (v: number) => number;
  fromX: (x: number) => number;
  fromY: (y: number) => number;
  mobile: boolean;
}

export function makeCoverMap(W: number, H: number, mobile: boolean): CoverMap {
  const Av = W / Math.max(H, 1);
  const Ai = mobile ? PLATE_ASPECT.mobile : PLATE_ASPECT.desktop;
  const fw = Av > Ai ? 1 : Av / Ai;
  const fh = Av > Ai ? Ai / Av : 1;
  const ox = 0.5;
  const oy = mobile ? 0.5 : 0.52;
  return {
    fw,
    fh,
    unitX: W / fw,
    unitY: H / fh,
    toX: (u: number) => ((u - (1 - fw) * ox) / fw) * W,
    toY: (v: number) => ((v - (1 - fh) * oy) / fh) * H,
    fromX: (x: number) => (x / Math.max(W, 1)) * fw + (1 - fw) * ox,
    fromY: (y: number) => (y / Math.max(H, 1)) * fh + (1 - fh) * oy,
    mobile,
  };
}

export function lerp(a: number, b: number, k: number): number {
  return a + (b - a) * k;
}

export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export function smooth01(v: number): number {
  const k = clamp(v, 0, 1);
  return k * k * (3 - 2 * k);
}

/** Cheap 1D value noise (smooth, deterministic, good for organic wobble). */
export function noise1(x: number, seed = 0): number {
  const i = Math.floor(x);
  const f = x - i;
  const u = f * f * (3 - 2 * f);
  const h = (n: number) => {
    const s = Math.sin((n + seed * 37.17) * 127.1 + 311.7) * 43758.5453;
    return s - Math.floor(s);
  };
  return (h(i) * (1 - u) + h(i + 1) * u) * 2 - 1;
}

export function rand(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

/** Convert the world controller pointer into this canvas' CSS px space. */
export function pointerOnCanvas(
  pointer: { x: number; y: number },
  rect: { width: number; height: number },
): { x: number; y: number } {
  const vw = typeof window === "undefined" ? rect.width : window.innerWidth;
  const vh = typeof window === "undefined" ? rect.height : window.innerHeight;
  return {
    x: (pointer.x / Math.max(vw, 1)) * rect.width,
    y: (pointer.y / Math.max(vh, 1)) * rect.height,
  };
}
