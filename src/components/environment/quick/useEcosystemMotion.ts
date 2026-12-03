"use client";

import { useEffect, type RefObject } from "react";

/**
 * Pointer-only motion driver for the SVG ecosystem. The wind itself lives in
 * CSS, so no frame ever rebuilds SVG nodes. The rAF loop runs only while the
 * pointer is actually easing toward a new target and stops once settled: the
 * previous version wrote CSS variables 20 times a second even when nothing
 * moved, which invalidated style for the three full-screen art layers on every
 * tick. Scroll parallax is intentionally gone — the art is fixed and scroll
 * work belongs to the compositor, not to React.
 */
export function useEcosystemMotion(ref: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const root = ref.current;
    if (!root) return;

    const reducedQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const finePointer = window.matchMedia("(pointer: fine)");
    const coarsePointer = window.matchMedia("(pointer: coarse)");
    let frame = 0;
    let width = window.innerWidth;
    let height = window.innerHeight;
    let scrollTimer = 0;
    let pointerX = 0;
    let pointerY = 0;
    let targetX = 0;
    let targetY = 0;
    let reduced = reducedQuery.matches;

    const write = (name: string, value: number) => {
      root.style.setProperty(name, value.toFixed(3));
    };

    const tick = () => {
      frame = 0;
      if (reduced || document.hidden) return;
      const dx = targetX - pointerX;
      const dy = targetY - pointerY;
      if (Math.abs(dx) < 0.0015 && Math.abs(dy) < 0.0015) {
        pointerX = targetX;
        pointerY = targetY;
        write("--eco-px", pointerX);
        write("--eco-py", pointerY);
        return;
      }
      pointerX += dx * 0.14;
      pointerY += dy * 0.14;
      write("--eco-px", pointerX);
      write("--eco-py", pointerY);
      frame = requestAnimationFrame(tick);
    };

    const start = () => {
      if (!frame && !reduced && !document.hidden) frame = requestAnimationFrame(tick);
    };

    const stop = () => {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
    };

    const onPointerMove = (event: PointerEvent) => {
      if (event.pointerType === "touch") return;
      targetX = (event.clientX / width) * 2 - 1;
      targetY = (event.clientY / height) * 2 - 1;
      start();
    };

    const onPointerLeave = () => {
      targetX = 0;
      targetY = 0;
      start();
    };

    // Freeze the filtered vegetation sway while the page is moving so the
    // compositor can spend its budget on scroll. The sway is slow enough
    // that a brief pause is invisible, and the flag flips only when
    // scrolling starts and stops (not once per frame).
    const onScroll = () => {
      if (root.dataset.ecoScrolling !== "true") {
        root.dataset.ecoScrolling = "true";
      }
      window.clearTimeout(scrollTimer);
      scrollTimer = window.setTimeout(() => {
        scrollTimer = 0;
        delete root.dataset.ecoScrolling;
      }, 160);
    };

    const onResize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
    };

    const onVisibility = () => {
      if (document.hidden) stop();
      else start();
    };

    const onMotionPreference = () => {
      reduced = reducedQuery.matches;
      if (reduced) {
        stop();
        pointerX = 0;
        pointerY = 0;
        write("--eco-px", 0);
        write("--eco-py", 0);
      } else {
        start();
      }
    };

    if (finePointer.matches && !coarsePointer.matches) {
      window.addEventListener("pointermove", onPointerMove, { passive: true });
      document.documentElement.addEventListener("pointerleave", onPointerLeave);
    }
    window.addEventListener("resize", onResize, { passive: true });
    window.addEventListener("scroll", onScroll, { passive: true });
    document.addEventListener("visibilitychange", onVisibility);
    reducedQuery.addEventListener("change", onMotionPreference);
    write("--eco-px", 0);
    write("--eco-py", 0);

    return () => {
      stop();
      window.clearTimeout(scrollTimer);
      delete root.dataset.ecoScrolling;
      window.removeEventListener("pointermove", onPointerMove);
      document.documentElement.removeEventListener("pointerleave", onPointerLeave);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("visibilitychange", onVisibility);
      reducedQuery.removeEventListener("change", onMotionPreference);
    };
  }, [ref]);
}
