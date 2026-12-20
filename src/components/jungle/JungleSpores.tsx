"use client";

import { useEffect, useRef } from "react";

/**
 * Bioluminescent spores drifting through the journey.
 *
 * One low-resolution canvas (1x backing store — soft additive glows gain
 * nothing from retina) capped at ~30fps. It pauses while the page is scrolling
 * so GSAP's scrub gets the frame budget, and resumes once the page settles.
 * Under prefers-reduced-motion a single static frame is drawn.
 */
export function JungleSpores() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    let reduced = motionQuery.matches;
    let width = 0;
    let height = 0;
    let frame = 0;
    let last = 0;
    let idleTimer = 0;
    let particles: Array<{
      x: number;
      y: number;
      depth: number;
      size: number;
      speed: number;
      phase: number;
      alpha: number;
    }> = [];

    const sprite = document.createElement("canvas");
    sprite.width = 64;
    sprite.height = 64;
    const sctx = sprite.getContext("2d");
    if (!sctx) return;
    const gradient = sctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    gradient.addColorStop(0, "rgba(222, 255, 251, 0.95)");
    gradient.addColorStop(0.15, "rgba(132, 255, 246, 0.68)");
    gradient.addColorStop(0.4, "rgba(40, 215, 223, 0.22)");
    gradient.addColorStop(1, "rgba(14, 110, 142, 0)");
    sctx.fillStyle = gradient;
    sctx.fillRect(0, 0, 64, 64);

    const seed = (index: number) => {
      const value = Math.sin(index * 9187.231 + 17.13) * 43758.5453;
      return value - Math.floor(value);
    };

    const makeParticles = () => {
      const count = width < 768 ? 11 : 26;
      particles = Array.from({ length: count }, (_, index) => {
        const depth = 0.22 + seed(index + 9) * 0.78;
        return {
          x: seed(index + 1) * width,
          y: seed(index + 2) * height,
          depth,
          size: 0.5 + depth * 1.35,
          speed: 0.006 + depth * 0.012,
          phase: seed(index + 3) * Math.PI * 2,
          alpha: 0.12 + depth * 0.3,
        };
      });
    };

    const draw = (time: number) => {
      ctx.clearRect(0, 0, width, height);
      ctx.globalCompositeOperation = "lighter";
      for (const p of particles) {
        if (!reduced) {
          p.y -= p.speed * 16.6;
          p.x += Math.sin(time * 0.00017 + p.phase) * 0.12 * p.depth;
          if (p.y < -14) {
            p.y = height + 14;
            p.x = seed(Math.floor(time / 100) + 4) * width;
          }
          if (p.x < -14) p.x = width + 14;
          if (p.x > width + 14) p.x = -14;
        }
        const twinkle = 0.7 + Math.sin(time * 0.001 + p.phase) * 0.26;
        const radius = p.size * (5 + p.depth * 4.5);
        ctx.globalAlpha = p.alpha * twinkle;
        ctx.drawImage(sprite, p.x - radius, p.y - radius, radius * 2, radius * 2);
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";
    };

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      canvas.width = Math.round(width);
      canvas.height = Math.round(height);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      makeParticles();
      if (reduced) draw(0);
    };

    const tick = (time: number) => {
      if (document.hidden) {
        frame = 0;
        return;
      }
      if (time - last < 33) {
        frame = requestAnimationFrame(tick);
        return;
      }
      last = time;
      draw(time);
      frame = requestAnimationFrame(tick);
    };

    const start = () => {
      if (reduced || frame || document.hidden) return;
      frame = requestAnimationFrame(tick);
    };

    const stop = () => {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
    };

    const onVisibility = () => {
      if (document.hidden) {
        stop();
        window.clearTimeout(idleTimer);
        idleTimer = 0;
      } else {
        start();
      }
    };

    const onScroll = () => {
      stop();
      window.clearTimeout(idleTimer);
      idleTimer = window.setTimeout(() => {
        idleTimer = 0;
        if (!document.hidden) start();
      }, 200);
    };

    const onMotionChange = () => {
      reduced = motionQuery.matches;
      if (reduced) {
        stop();
        draw(0);
      } else {
        start();
      }
    };

    resize();
    window.addEventListener("resize", resize, { passive: true });
    window.addEventListener("scroll", onScroll, { passive: true });
    document.addEventListener("visibilitychange", onVisibility);
    motionQuery.addEventListener("change", onMotionChange);
    if (!reduced) start();

    return () => {
      stop();
      window.clearTimeout(idleTimer);
      window.removeEventListener("resize", resize);
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("visibilitychange", onVisibility);
      motionQuery.removeEventListener("change", onMotionChange);
    };
  }, []);

  return <canvas ref={canvasRef} className="jj-spores" aria-hidden="true" />;
}
