"use client";

import { useEffect, useRef } from "react";

export interface CanvasLoopFrame {
  ctx: CanvasRenderingContext2D;
  /** CSS pixel size of the layer box. */
  w: number;
  h: number;
  dpr: number;
  /** Seconds since the loop started (pauses do not jump the clock). */
  t: number;
  dt: number;
}


/**
 * Shared rAF loop for canvases sitting inside a scene layer.
 *
 *  - Sizes the backing store from the layer's CSS box (capped DPR) and redraws
 *    crisp after resize.
 *  - Runs only while `active` (chapter warm), the tab is visible and motion is
 *    allowed. Under prefers-reduced-motion it paints one still frame (t = 0)
 *    and leaves it.
 *  - Never triggers React state updates.
 */
export function useCanvasLoop(
  canvasRef: React.RefObject<HTMLCanvasElement | null>,
  active: boolean,
  reduced: boolean,
  opts: {
    fps?: number;
    dprDesktop?: number;
    dprMobile?: number;
    onResize?: (w: number, h: number, mobile: boolean) => void;
    draw: (frame: CanvasLoopFrame) => void;
    /** Optional still-frame render under reduced motion (defaults to draw(t=0)). */
    drawStill?: (frame: CanvasLoopFrame) => void;
    /** Changing this re-runs the loop setup (e.g. once cut-out images decode). */
    redrawKey?: string | number | boolean;
  },
): void {
  const drawRef = useRef(opts.draw);
  const stillRef = useRef(opts.drawStill);
  const resizeRef = useRef(opts.onResize);
  useEffect(() => {
    drawRef.current = opts.draw;
    stillRef.current = opts.drawStill;
    resizeRef.current = opts.onResize;
  });
  const fps = opts.fps ?? 60;
  const dprDesktop = opts.dprDesktop ?? 1.5;
  const dprMobile = opts.dprMobile ?? 1.1;
  const redrawKey = opts.redrawKey ?? 0;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let raf = 0;
    let running = false;
    let disposed = false;
    let w = 1;
    let h = 1;
    let dpr = 1;
    let last = 0;
    let acc = 0;
    const minFrame = fps >= 60 ? 0 : 1000 / fps;

    const sizeNow = () => {
      const cw = Math.max(1, canvas.clientWidth || 1);
      const ch = Math.max(1, canvas.clientHeight || 1);
      const mobile = window.matchMedia("(max-width: 767px)").matches;
      const d = Math.min(window.devicePixelRatio || 1, mobile ? dprMobile : dprDesktop);
      const nw = Math.max(2, Math.round(cw * d));
      const nh = Math.max(2, Math.round(ch * d));
      const changed = nw !== canvas.width || nh !== canvas.height || cw !== w || ch !== h;
      w = cw;
      h = ch;
      dpr = d;
      if (changed) {
        canvas.width = nw;
        canvas.height = nh;
      }
      ctx.setTransform(nw / cw, 0, 0, nh / ch, 0, 0);
      return changed;
    };

    const renderStill = () => {
      ctx.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const fn = stillRef.current ?? drawRef.current;
      fn({ ctx, w, h, dpr, t: 0, dt: 0 });
    };

    const tick = (now: number) => {
      raf = 0;
      if (!running || disposed) return;
      raf = requestAnimationFrame(tick);
      if (minFrame && now - last < minFrame - 0.5) return;
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016;
      last = now;
      acc += dt;
      ctx.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
      ctx.clearRect(0, 0, w, h);
      drawRef.current({ ctx, w, h, dpr, t: acc, dt });
    };

    const start = () => {
      if (running || reduced || disposed || document.hidden) return;
      running = true;
      last = 0;
      raf = requestAnimationFrame(tick);
    };
    const stop = () => {
      running = false;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
    };

    sizeNow();
    resizeRef.current?.(w, h, window.matchMedia("(max-width: 767px)").matches);
    if (reduced) renderStill();
    else if (active) start();

    const ro =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => {
            if (disposed) return;
            sizeNow();
            resizeRef.current?.(w, h, window.matchMedia("(max-width: 767px)").matches);
            if (reduced) renderStill();
          })
        : null;
    ro?.observe(canvas);

    const onVisibility = () => {
      if (document.hidden) stop();
      else if (active && !reduced) start();
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      disposed = true;
      stop();
      ro?.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [active, reduced, canvasRef, fps, dprDesktop, dprMobile, redrawKey]);
}
