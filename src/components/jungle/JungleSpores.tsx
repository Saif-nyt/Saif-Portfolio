"use client";

import { useEffect, useRef } from "react";
import { JOURNEY_SCENES, type JourneySceneId } from "./forestScenes";
import { forestWorld } from "./world";

/**
 * Living Forest ambience canvas: drifting fireflies / bioluminescent spores,
 * floating dust, wind-blown pollen and the occasional tumbling leaf.
 *
 * One low-resolution canvas (1× backing store — soft additive glows gain
 * nothing from retina) capped at ~30fps. Unlike the earlier spores layer it
 * keeps animating while the page is scrolling: scroll only drives the camera,
 * this layer is the environment's own clock. It pauses when the tab is hidden
 * and draws a single still frame under prefers-reduced-motion.
 *
 * The density, warm/cool mix and leaf palette follow the active landmark so
 * each chapter breathes a little differently.
 */
export function JungleSpores({ scene = "entrance" }: { scene?: JourneySceneId }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const atmo =
      JOURNEY_SCENES.find((item) => item.id === scene)?.atmosphere ?? JOURNEY_SCENES[0].atmosphere;
    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    let reduced = motionQuery.matches;
    const offWorld = forestWorld.on((evt) => {
      if (evt.type === "leaves" || evt.type === "gust") {
        leafBoost = Math.max(leafBoost, evt.type === "leaves" ? 1 : (evt.strength ?? 0.5) * 1.1);
        // shake a few fresh leaves loose from the canopy
        const fresh = evt.type === "leaves" ? 2 + Math.floor(Math.random() * 2) : 1;
        for (let i = 0; i < fresh && leaves.length > 0 && i < leaves.length; i++) {
          const leaf = leaves[Math.floor(Math.random() * leaves.length)];
          if (leaf.y > 40) {
            respawnLeaf(leaf);
            leaf.y = -20 - Math.random() * 40;
          }
        }
      }
    });
    let width = 0;
    let height = 0;
    let mobile = false;
    let frame = 0;
    let last = 0;
    let running = false;

    interface Mote {
      x: number;
      y: number;
      depth: number;
      size: number;
      rise: number;
      phase: number;
      alpha: number;
      warm: boolean;
      twinkle: number;
      drift: number;
    }
    interface Dust {
      x: number;
      y: number;
      size: number;
      alpha: number;
      phase: number;
      speed: number;
    }
    interface Leaf {
      x: number;
      y: number;
      vy: number;
      rot: number;
      spin: number;
      tumble: number;
      tumbleSpeed: number;
      size: number;
      kind: number;
      alpha: number;
      phase: number;
      sway: number;
    }

    let motes: Mote[] = [];
    let dust: Dust[] = [];
    let leaves: Leaf[] = [];
    let leafBoost = 0;

    const makeSprite = (size: number, stops: Array<[number, string]>) => {
      const sprite = document.createElement("canvas");
      sprite.width = size;
      sprite.height = size;
      const sctx = sprite.getContext("2d");
      if (!sctx) return sprite;
      const r = size / 2;
      const gradient = sctx.createRadialGradient(r, r, 0, r, r, r);
      for (const [offset, color] of stops) gradient.addColorStop(offset, color);
      sctx.fillStyle = gradient;
      sctx.fillRect(0, 0, size, size);
      return sprite;
    };

    // Cool spores: cyan → aqua halo.
    const coolSprite = makeSprite(64, [
      [0, "rgba(226, 255, 252, 0.95)"],
      [0.14, "rgba(138, 255, 247, 0.66)"],
      [0.4, "rgba(54, 201, 192, 0.22)"],
      [1, "rgba(20, 120, 142, 0)"],
    ]);
    // Warm fireflies / pollen: amber core → soft gold halo.
    const warmSprite = makeSprite(64, [
      [0, "rgba(255, 247, 224, 0.98)"],
      [0.15, "rgba(255, 218, 162, 0.76)"],
      [0.42, "rgba(213, 185, 138, 0.24)"],
      [1, "rgba(160, 110, 50, 0)"],
    ]);

    // Tumbling leaf sprites (one per palette colour).
    const makeLeafSprite = (color: string) => {
      const sprite = document.createElement("canvas");
      sprite.width = 64;
      sprite.height = 36;
      const sctx = sprite.getContext("2d");
      if (!sctx) return sprite;
      const g = sctx.createLinearGradient(6, 8, 58, 28);
      g.addColorStop(0, color);
      g.addColorStop(1, "rgba(20, 38, 24, 0.92)");
      sctx.fillStyle = g;
      sctx.beginPath();
      sctx.moveTo(3, 18);
      sctx.bezierCurveTo(16, 3, 44, 2, 61, 17);
      sctx.bezierCurveTo(44, 32, 16, 33, 3, 18);
      sctx.closePath();
      sctx.fill();
      sctx.strokeStyle = "rgba(12, 26, 16, 0.55)";
      sctx.lineWidth = 1.2;
      sctx.beginPath();
      sctx.moveTo(5, 18);
      sctx.quadraticCurveTo(30, 16, 59, 17);
      sctx.stroke();
      return sprite;
    };
    const leafSprites = atmo.leafColors.map(makeLeafSprite);

    const seed = (index: number) => {
      const value = Math.sin(index * 9187.231 + 17.13) * 43758.5453;
      return value - Math.floor(value);
    };

    const makeParticles = () => {
      mobile = width < 768;
      const moteCount = Math.round((mobile ? 12 : 26) * atmo.motes);
      const dustCount = mobile ? 10 : 24;
      const leafCount = Math.round((mobile ? 3 : 6) * atmo.leaves);

      motes = Array.from({ length: moteCount }, (_, index) => {
        const depth = 0.22 + seed(index + 9) * 0.78;
        const warm = seed(index + 21) > 0.7;
        return {
          x: seed(index + 1) * width,
          y: seed(index + 2) * height,
          depth,
          size: (warm ? 0.7 : 0.5) + depth * 1.35,
          rise: (warm ? 4 : 6) + depth * 11,
          phase: seed(index + 3) * Math.PI * 2,
          alpha: (warm ? 0.22 : 0.13) + depth * 0.3,
          warm,
          twinkle: (warm ? 1.6 : 1.0) + seed(index + 31) * 1.4,
          drift: (seed(index + 41) - 0.5) * 12,
        };
      });

      dust = Array.from({ length: dustCount }, (_, index) => ({
        x: seed(index + 61) * width,
        y: seed(index + 62) * height,
        size: 0.6 + seed(index + 63) * 1.1,
        alpha: 0.1 + seed(index + 64) * 0.22,
        phase: seed(index + 65) * Math.PI * 2,
        speed: 0.5 + seed(index + 66) * 0.9,
      }));

      leaves = Array.from({ length: leafCount }, (_, index) => ({
        x: seed(index + 101) * width * 0.95 - width * 0.05,
        y: seed(index + 102) * height,
        vy: (mobile ? 20 : 24) + seed(index + 103) * 22,
        rot: seed(index + 104) * Math.PI * 2,
        spin: (seed(index + 105) - 0.5) * 1.7,
        tumble: seed(index + 106) * Math.PI * 2,
        tumbleSpeed: 1.1 + seed(index + 107) * 1.8,
        size: (mobile ? 6 : 8) + seed(index + 108) * (mobile ? 6 : 9),
        kind: Math.floor(seed(index + 109) * Math.max(1, atmo.leafColors.length)),
        alpha: 0.5 + seed(index + 110) * 0.3,
        phase: seed(index + 111) * Math.PI * 2,
        sway: 10 + seed(index + 112) * 18,
      }));
    };

    const respawnLeaf = (leaf: Leaf) => {
      leaf.x = Math.random() * width * 0.92 - width * 0.04;
      leaf.y = -26 - Math.random() * 30;
      leaf.vy = (mobile ? 20 : 24) + Math.random() * 22;
      leaf.rot = Math.random() * Math.PI * 2;
      leaf.spin = (Math.random() - 0.5) * 1.7;
      leaf.tumble = Math.random() * Math.PI * 2;
      leaf.tumbleSpeed = 1.1 + Math.random() * 1.8;
      leaf.size = (mobile ? 6 : 8) + Math.random() * (mobile ? 6 : 9);
      leaf.kind = Math.floor(Math.random() * Math.max(1, atmo.leafColors.length));
      leaf.alpha = 0.5 + Math.random() * 0.3;
      leaf.phase = Math.random() * Math.PI * 2;
      leaf.sway = 10 + Math.random() * 18;
    };

    const update = (dt: number, t: number) => {
      // Wind comes from the shared world clock; gusts arrive as events.
      leafBoost = Math.max(0, leafBoost - dt * 0.35);
      const windNow = forestWorld.windAt(t, 0.4, 0.5);
      const windX = 2 + windNow * 17 + 3 * Math.sin(t * 0.13 + 0.8);
      const windY = 1.5 * Math.sin(t * 0.17 + 0.5) + (windNow - 0.4) * 2.2;

      for (const p of motes) {
        p.y -= p.rise * dt;
        p.x +=
          (p.drift + windX * 0.3 * p.depth + Math.sin(t * 0.5 + p.phase) * 7 * p.depth) * dt;
        if (p.y < -22) {
          p.y = height + 22;
          p.x = Math.random() * width;
        }
        if (p.x < -22) p.x = width + 22;
        else if (p.x > width + 22) p.x = -22;
      }

      for (const d of dust) {
        d.x += (windX * 1.35 + Math.sin(t * 0.3 + d.phase) * 5) * d.speed * dt;
        d.y += (windY + Math.cos(t * 0.24 + d.phase) * 4) * d.speed * dt;
        if (d.x > width + 8) d.x = -8;
        else if (d.x < -8) d.x = width + 8;
        if (d.y > height + 8) d.y = -8;
        else if (d.y < -8) d.y = height + 8;
      }

      for (const leaf of leaves) {
        leaf.y += leaf.vy * (1 + leafBoost * 0.7) * dt;
        leaf.x += (windX * 1.6 + Math.sin(t * 0.8 + leaf.phase) * leaf.sway) * (1 + leafBoost * 0.6) * dt;
        leaf.rot += leaf.spin * (1 + leafBoost) * dt;
        leaf.tumble += leaf.tumbleSpeed * (1 + leafBoost * 0.8) * dt;
        if (leaf.y > height + 34 || leaf.x > width + 40) respawnLeaf(leaf);
      }
    };

    const draw = (t: number, still: boolean) => {
      const windX = 2 + forestWorld.windAt(t, 0.4, 0.5) * 17 + 3 * Math.sin(t * 0.13 + 0.8);
      ctx.clearRect(0, 0, width, height);
      ctx.globalCompositeOperation = "source-over";

      // Falling leaves first (opaque, under the additive glows).
      if (!still) {
        for (const leaf of leaves) {
          const flip = 0.32 + 0.68 * Math.abs(Math.cos(leaf.tumble));
          const w = leaf.size * 2.1;
          const h = leaf.size * 1.25;
          const sprite = leafSprites[leaf.kind] ?? leafSprites[0];
          if (!sprite) continue;
          ctx.save();
          ctx.translate(leaf.x, leaf.y);
          ctx.rotate(leaf.rot);
          ctx.scale(flip, 1);
          ctx.globalAlpha = leaf.alpha;
          ctx.drawImage(sprite, -w / 2, -h / 2, w, h);
          ctx.restore();
        }
      }

      // Dust and spores use additive blending.
      ctx.globalCompositeOperation = "lighter";
      for (const d of dust) {
        const shimmer = 0.55 + 0.45 * Math.sin(t * 0.9 * d.speed + d.phase);
        ctx.globalAlpha = d.alpha * shimmer * (1 + Math.max(0, windX) * 0.012);
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.size, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(228, 242, 228, 0.9)";
        ctx.fill();
      }
      for (const p of motes) {
        const twinkle = 0.66 + Math.sin(t * p.twinkle + p.phase) * 0.3;
        const radius = p.size * (4.6 + p.depth * 4.4);
        ctx.globalAlpha = p.alpha * twinkle;
        ctx.drawImage(
          p.warm ? warmSprite : coolSprite,
          p.x - radius,
          p.y - radius,
          radius * 2,
          radius * 2,
        );
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";
    };

    const tick = (now: number) => {
      frame = 0;
      if (!running) return;
      frame = requestAnimationFrame(tick);
      if (now - last < 32) return;
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016;
      last = now;
      const t = now / 1000;
      update(dt, t);
      draw(t, false);
    };

    const start = () => {
      if (reduced || running || document.hidden) return;
      running = true;
      last = 0;
      frame = requestAnimationFrame(tick);
    };

    const stop = () => {
      running = false;
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
    };

    const resize = () => {
      const w = Math.max(1, canvas.clientWidth);
      const h = Math.max(1, canvas.clientHeight);
      if (w === width && h === height) return;
      width = w;
      height = h;
      canvas.width = Math.round(width);
      canvas.height = Math.round(height);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      makeParticles();
      if (reduced) draw(0, true);
    };

    const onVisibility = () => {
      if (document.hidden) stop();
      else start();
    };

    const onMotionChange = () => {
      reduced = motionQuery.matches;
      if (reduced) {
        stop();
        draw(0, true);
      } else {
        start();
      }
    };

    resize();
    makeParticles();
    window.addEventListener("resize", resize, { passive: true });
    document.addEventListener("visibilitychange", onVisibility);
    motionQuery.addEventListener("change", onMotionChange);
    if (reduced) draw(0, true);
    else start();

    return () => {
      stop();
      offWorld();
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", onVisibility);
      motionQuery.removeEventListener("change", onMotionChange);
    };
  }, [scene]);

  return <canvas ref={canvasRef} className="jj-spores" aria-hidden="true" />;
}
