"use client";

/* eslint-disable @next/next/no-img-element -- decorative fixed-size plates,
   already shipped as compressed AVIF/WebP art rather than content images. */

import { useEffect, useRef, type CSSProperties } from "react";
import { type EcosystemVariant } from "./variant";
import { useEcosystemMotion } from "./useEcosystemMotion";

const ACCENTS: Record<EcosystemVariant, string> = {
  arrival: "#6ff7ef",
  temple: "#8af5dd",
  observatory: "#8fdcff",
  forge: "#5ff2d0",
  vault: "#74ffe2",
  sanctuary: "#a9f7e3",
  nexus: "#7decf7",
};

function SporeField() {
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
    gradient.addColorStop(0, "rgba(214, 255, 252, 0.95)");
    gradient.addColorStop(0.16, "rgba(130, 255, 247, 0.72)");
    gradient.addColorStop(0.42, "rgba(42, 216, 224, 0.24)");
    gradient.addColorStop(1, "rgba(16, 120, 150, 0)");
    sctx.fillStyle = gradient;
    sctx.fillRect(0, 0, 64, 64);

    const seed = (index: number) => {
      const value = Math.sin(index * 9187.231 + 17.13) * 43758.5453;
      return value - Math.floor(value);
    };

    const makeParticles = () => {
      const count = width < 768 ? 14 : 24;
      particles = Array.from({ length: count }, (_, index) => {
        const depth = 0.24 + seed(index + 9) * 0.76;
        return {
          x: seed(index + 1) * width,
          y: seed(index + 2) * height,
          depth,
          size: 0.5 + depth * 1.35,
          speed: 0.007 + depth * 0.013,
          phase: seed(index + 3) * Math.PI * 2,
          alpha: 0.16 + depth * 0.32,
        };
      });
    };

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      // Soft additive glows gain nothing from a retina backing store; keeping
      // the canvas at 1x cuts the per-frame texture upload (and blend pass)
      // by up to 3x on high-DPI displays.
      const dpr = 1;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      makeParticles();
      if (reduced) draw(0);
    };

    const draw = (time: number) => {
      ctx.clearRect(0, 0, width, height);
      ctx.globalCompositeOperation = "lighter";
      for (const p of particles) {
        if (!reduced) {
          p.y -= p.speed * 16.6;
          p.x += Math.sin(time * 0.00018 + p.phase) * 0.11 * p.depth;
          if (p.y < -12) {
            p.y = height + 12;
            p.x = seed(Math.floor(time / 100) + 4) * width;
          }
          if (p.x < -12) p.x = width + 12;
          if (p.x > width + 12) p.x = -12;
        }
        const twinkle = 0.72 + Math.sin(time * 0.0011 + p.phase) * 0.24;
        const radius = p.size * (5.5 + p.depth * 4);
        ctx.globalAlpha = p.alpha * twinkle;
        ctx.drawImage(sprite, p.x - radius, p.y - radius, radius * 2, radius * 2);
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";
    };

    const tick = (time: number) => {
      if (document.hidden) {
        frame = 0;
        return;
      }
      if (time - last < 41) {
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
      } else start();
    };

    // Scrolling gets the whole frame budget: freeze the spore layer while the
    // page moves, then resume once it has been still for a moment. The canvas
    // is fixed and paused frames stay on screen, so this reads as a natural
    // slow-down rather than a stop.
    const onScroll = () => {
      stop();
      window.clearTimeout(idleTimer);
      idleTimer = window.setTimeout(() => {
        idleTimer = 0;
        if (!document.hidden) start();
      }, 180);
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

  return <canvas ref={canvasRef} className="qe-spores" aria-hidden="true" />;
}

function Flyer({ className }: { className: string }) {
  return (
    <svg className={"qe-flyer " + className} viewBox="0 0 48 22" aria-hidden="true">
      <path
        d="M24 10C18 3 8 1 1 5c5 6 15 9 23 7Zm0 0c6-7 16-9 23-5-5 6-15 9-23 7Zm-1 1.4c-1.4 3.2-1.4 6.2 0 8.8 1.4-2.6 1.4-5.6 0-8.8Z"
        fill="currentColor"
      />
    </svg>
  );
}

export function EcosystemScene({
  variant,
  className = "",
}: {
  variant: EcosystemVariant;
  className?: string;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  useEcosystemMotion(rootRef);

  const markPainted = () => {
    const root = rootRef.current;
    if (!root || root.dataset.quickPainted === "true") return;
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        if (rootRef.current) rootRef.current.dataset.quickPainted = "true";
      });
    });
  };

  const style = { "--eco-variant": ACCENTS[variant] } as CSSProperties;

  return (
    <div
      ref={rootRef}
      className={"quick-ecosystem " + className}
      style={style}
      data-eco-variant={variant}
      aria-hidden="true"
    >
      <div className="qe-stage">
        <picture className="qe-photo">
          <source media="(max-width: 767px)" type="image/avif" srcSet="/environment/quick/rainforest-mobile.avif" />
          <source media="(max-width: 767px)" type="image/webp" srcSet="/environment/quick/rainforest-mobile.webp" />
          <source type="image/avif" srcSet="/environment/quick/rainforest-desktop.avif" />
          <source type="image/webp" srcSet="/environment/quick/rainforest-desktop.webp" />
          <img
            src="/environment/quick/rainforest-desktop.webp"
            alt=""
            width={2880}
            height={1620}
            fetchPriority="high"
            decoding="async"
            onLoad={markPainted}
            onError={markPainted}
          />
        </picture>

        <div className="qe-grade" />
        <div className="qe-haze qe-haze-a" />
        <div className="qe-haze qe-haze-b" />
        <div className="qe-ray qe-ray-a" />
        <div className="qe-ray qe-ray-b" />
        <div className="qe-scrim" />

        <div className="qe-vine qe-vine-a">
          <img src="/environment/quick/vine-near.webp" alt="" width={504} height={1700} loading="lazy" decoding="async" fetchPriority="low" />
        </div>
        <div className="qe-vine qe-vine-b">
          <img src="/environment/quick/vine-near.webp" alt="" width={504} height={1700} loading="lazy" decoding="async" fetchPriority="low" />
        </div>

        <div className="qe-branch qe-branch-left">
          <img src="/environment/quick/branch-near.webp" alt="" width={748} height={1709} loading="lazy" decoding="async" fetchPriority="low" />
        </div>
        <div className="qe-branch qe-branch-right">
          <img src="/environment/quick/branch-lit.webp" alt="" width={748} height={1709} loading="lazy" decoding="async" fetchPriority="low" />
        </div>

        <div className="qe-fern qe-fern-left">
          <img src="/environment/quick/fern-near.webp" alt="" width={950} height={1424} loading="lazy" decoding="async" fetchPriority="low" />
        </div>
        <div className="qe-fern qe-fern-right">
          <img src="/environment/quick/fern-near.webp" alt="" width={950} height={1424} loading="lazy" decoding="async" fetchPriority="low" />
        </div>

        <div className="qe-fungus qe-fungus-trunk">
          <span className="qe-fungus-glow" />
          <img src="/environment/quick/fungus-b.webp" alt="" width={480} height={480} loading="lazy" decoding="async" fetchPriority="low" />
        </div>

        <div className="qe-front-fog" />
        <SporeField />

        <div className="qe-flyers">
          <Flyer className="qe-flyer-a" />
          <Flyer className="qe-flyer-b" />
        </div>
      </div>

      <div className="qe-vignette" />
      <div className="qe-grain" />
    </div>
  );
}
