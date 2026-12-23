"use client";

import { useEffect, useRef, useState } from "react";
import { JOURNEY_SCENES, sceneLife, type SceneLifeConfig } from "./forestScenes";
import { forestWorld } from "./world";
import {
  clamp,
  makeCoverMap,
  noise1,
  pointerOnCanvas,
  rand,
  type CoverMap,
} from "./life/draw";
import { useCanvasLoop, type CanvasLoopFrame } from "./life/useCanvasLoop";
import { ButterflySystem } from "./life/butterflies";
import { ForestSpirit } from "./life/spirits";

const SCENE = JOURNEY_SCENES.find((s) => s.id === "temple")!;

interface Smoke {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  size: number;
  seed: number;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  size: number;
}

interface BirdRuntime {
  perch: number;
  mode: "perch" | "fly";
  from: number;
  to: number;
  t: number;
  dur: number;
  cooldown: number;
  look: number;
  lookT: number;
  lookTarget: number;
  startle: number;
  seed: number;
}

interface TempleRuntime {
  mobile: boolean;
  map: CoverMap | null;
  life: SceneLifeConfig;
  butterflies: ButterflySystem;
  spirit: ForestSpirit;
  bird: BirdRuntime;
  smoke: Smoke[];
  sparks: Spark[];
  nextSmokeAt: number;
  nextSparkAt: number;
  smokeSprite: HTMLCanvasElement | null;
}

function buildRuntime(mobile: boolean): TempleRuntime {
  const life = sceneLife(SCENE, mobile);
  return {
    mobile,
    map: null,
    life,
    butterflies: new ButterflySystem(life.butterflies ?? 0, life.butterflyAnchors ?? []),
    spirit: new ForestSpirit("peek", "jade", life.spiritSpots ?? []),
    bird: {
      perch: 0,
      mode: "perch",
      from: 0,
      to: 0,
      t: 0,
      dur: 2,
      cooldown: 3,
      look: 0,
      lookT: 1.5,
      lookTarget: 0,
      startle: 0,
      seed: Math.random() * 10,
    },
    smoke: [],
    sparks: [],
    nextSmokeAt: 0,
    nextSparkAt: 1.5,
    smokeSprite: null,
  };
}

function makeSmokeSprite(): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 64;
  const x = c.getContext("2d");
  if (x) {
    const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, "rgba(212, 218, 214, 0.55)");
    g.addColorStop(0.45, "rgba(190, 200, 196, 0.26)");
    g.addColorStop(1, "rgba(170, 182, 180, 0)");
    x.fillStyle = g;
    x.fillRect(0, 0, 64, 64);
  }
  return c;
}

interface Assets {
  diya?: HTMLImageElement;
  bird?: HTMLImageElement;
  flight?: HTMLImageElement;
}

function dist(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(ax - bx, ay - by);
}

export function TempleFx({
  warm,
  reduced,
}: {
  warm: boolean;
  reduced: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rtRef = useRef<TempleRuntime | null>(null);
  const assetsRef = useRef<Assets>({});
  const warmRef = useRef(warm);
  useEffect(() => {
    warmRef.current = warm;
  }, [warm]);
  const [assetsReady, setAssetsReady] = useState(false);

  /* Load the three cut-out images once. */
  useEffect(() => {
    let alive = true;
    const urls: Array<[keyof Assets, string]> = [
      ["diya", "/environment/living-forest/creatures/diya.webp"],
      ["bird", "/environment/living-forest/creatures/kingfisher.webp"],
      ["flight", "/environment/living-forest/creatures/kingfisher-flight.webp"],
    ];
    let pending = urls.length;
    const done = () => {
      pending -= 1;
      if (pending <= 0 && alive) setAssetsReady(true);
    };
    for (const [key, url] of urls) {
      const img = new Image();
      img.decoding = "async";
      img.onload = () => {
        assetsRef.current[key] = img;
        done();
      };
      img.onerror = done;
      img.src = url;
    }
    return () => {
      alive = false;
    };
  }, []);

  /* World events → local set pieces. */
  useEffect(() => {
    return forestWorld.on((evt) => {
      if (!warmRef.current) return;
      const rt = rtRef.current;
      if (!rt || !rt.map) return;
      if (evt.type === "spirit-peek") {
        if (!rt.spirit.visible) rt.spirit.trigger(rt.map, true);
      } else if (evt.type === "bird-takeoff") {
        if (rt.bird.mode === "perch" && rt.bird.cooldown <= 0) {
          rt.bird.mode = "fly";
          rt.bird.from = rt.bird.perch;
          rt.bird.to = (rt.bird.perch + 1) % Math.max(1, rt.life.perches?.length ?? 1);
          rt.bird.t = 0;
          rt.bird.dur = rand(1.7, 2.3);
        }
      } else if (evt.type === "butterfly-flush") {
        rt.butterflies.scatter(rt.map);
      } else if (evt.type === "gust") {
        rt.butterflies.scatter(rt.map);
      }
    });
  }, []);

  /* Entering the temple chapter: let the spirit peek out after a beat. */
  useEffect(() => {
    if (!warm || reduced) return;
    const timer = window.setTimeout(() => {
      const rt = rtRef.current;
      if (rt?.map && !rt.spirit.visible) rt.spirit.trigger(rt.map, true);
    }, 2800);
    return () => window.clearTimeout(timer);
  }, [warm, reduced]);

  useCanvasLoop(
    canvasRef,
    warm,
    reduced,
    {
      fps: 60,
      dprDesktop: 1.35,
      dprMobile: 1,
      redrawKey: assetsReady,
      onResize: (w, h, mobile) => {
        if (!rtRef.current || rtRef.current.mobile !== mobile) {
          rtRef.current = buildRuntime(mobile);
        }
        const rt = rtRef.current;
        const map = makeCoverMap(w, h, mobile);
        rt.map = map;
        if (!rt.smokeSprite) rt.smokeSprite = makeSmokeSprite();
      },
      drawStill: (f) => drawTemple(f, true),
      draw: (f) => drawTemple(f, false),
    },
  );

  function startFlight(rt: TempleRuntime) {
    const b = rt.bird;
    if (b.mode !== "perch" || b.cooldown > 0) return;
    const count = rt.life.perches?.length ?? 1;
    b.mode = "fly";
    b.from = b.perch;
    b.to = (b.perch + 1) % count;
    b.t = 0;
    b.dur = rand(1.7, 2.3);
    b.cooldown = rand(9, 15);
  }

  function drawTemple(frame: CanvasLoopFrame, still: boolean) {
    const rt = rtRef.current;
    if (!rt || !rt.map) return;
    const { ctx, w, h, t, dt } = frame;
    const map = rt.map;
    const life = rt.life;
    const assets = assetsRef.current;
    const now = forestWorld.now();
    const pointer = forestWorld.pointer;
    const ptr = pointerOnCanvas(pointer, { width: w, height: h });
    const tapPulse = now - forestWorld.lastTapAt < 0.18;
    const wind = still ? 0.42 : forestWorld.windAt(t, 1.3, 0.55);
    const animT = still ? 3.2 : t;
    const simDt = still ? 0 : dt;

    /* ---------------------------------------------------- light pool (back) */
    const lamp = life.lamp;
    let lampX = 0;
    let lampY = 0;
    let lampW = 0;
    let lampH = 0;
    let flameX = 0;
    let flameY = 0;
    if (lamp) {
      lampX = map.toX(lamp.u);
      lampY = map.toY(lamp.v);
      lampW = clamp(h * 0.12, 80, 138);
      lampH = lampW * (300 / 760);
      flameX = lampX - lampW * 0.255;
      flameY = lampY - lampH * 0.9;
      const flicker =
        0.86 + 0.1 * noise1(animT * 6.3, 2.1) + 0.06 * noise1(animT * 15.7, 5.4);
      const poolR = h * 0.62;
      const g = ctx.createRadialGradient(
        flameX,
        flameY - lampH * 0.4,
        0,
        flameX,
        flameY - lampH * 0.4,
        poolR,
      );
      g.addColorStop(0, `rgba(255, 176, 92, ${0.2 * flicker})`);
      g.addColorStop(0.28, `rgba(255, 142, 62, ${0.085 * flicker})`);
      g.addColorStop(0.62, `rgba(255, 120, 48, ${0.025 * flicker})`);
      g.addColorStop(1, "rgba(255, 110, 40, 0)");
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.fillStyle = g;
      ctx.fillRect(flameX - poolR, flameY - lampH * 0.4 - poolR, poolR * 2, poolR * 2);
      // Warm bounce on the terrace step in front of the lamp.
      const g2 = ctx.createRadialGradient(
        lampX,
        lampY + lampH * 0.2,
        0,
        lampX,
        lampY + lampH * 0.2,
        lampW * 1.25,
      );
      g2.addColorStop(0, `rgba(255, 168, 88, ${0.2 * flicker})`);
      g2.addColorStop(1, "rgba(255, 140, 60, 0)");
      ctx.fillStyle = g2;
      ctx.beginPath();
      ctx.ellipse(lampX, lampY + lampH * 0.22, lampW * 1.3, lampH * 0.55, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    /* ---------------------------------------------------------- butterflies */
    if (!still && !reduced) {
      rt.butterflies.update(
        simDt,
        animT,
        map,
        wind,
        { x: ptr.x, y: ptr.y, active: pointer.active, justMoved: now - pointer.lastMove < 0.25 },
      );
    }
    if (!still && rt.butterflies.count > 0) rt.butterflies.draw(ctx, animT);

    /* ---------------------------------------------------------------- spirit */
    if (!still && !reduced) {
      rt.spirit.update(
        simDt,
        animT,
        map,
        wind,
        { x: ptr.x, y: ptr.y, active: pointer.active, justMoved: now - pointer.lastMove < 0.25 },
        tapPulse,
      );
    }
    if (!still) rt.spirit.draw(ctx, animT);

    /* ------------------------------------------------------------------ bird */
    const perches = life.perches ?? [];
    if (perches.length > 0 && assets.bird) {
      const b = rt.bird;
      b.cooldown = Math.max(0, b.cooldown - simDt);
      const birdH = clamp(h * 0.112, 80, 118);
      if (b.mode === "perch") {
        const p = perches[b.perch % perches.length];
        const px = map.toX(p.u);
        const py = map.toY(p.v);
        if (!still) {
          const near = pointer.active && dist(ptr.x, ptr.y, px, py - birdH * 0.4) < birdH * 0.95;
          b.startle = near ? b.startle + simDt : Math.max(0, b.startle - simDt * 2);
          if (b.startle > 0.35 && b.cooldown <= 0) startFlight(rt);
          else if (tapPulse && dist(ptr.x, ptr.y, px, py - birdH * 0.4) < birdH * 1.25 && b.cooldown <= 0) startFlight(rt);
          b.lookT -= simDt;
          if (b.lookT <= 0) {
            b.lookT = rand(1.4, 3.8);
            b.lookTarget = Math.round(rand(-2, 2));
          }
          b.look += (b.lookTarget - b.look) * Math.min(1, simDt * 2.2);
        }
        if (b.mode === "perch") {
          const img = assets.bird;
          const bw = birdH * (img.width / img.height);
          const tilt = still ? 0 : b.look * 0.045 + Math.sin(animT * 1.15 + b.seed) * 0.02;
          const breath = still ? 1 : 1 + 0.012 * Math.sin(animT * 2.2 + b.seed);
          ctx.save();
          ctx.translate(px, py + birdH * 0.015);
          ctx.rotate(tilt);
          ctx.scale(p.flip ? -1 : 1, breath);
          ctx.drawImage(img, -bw / 2, -birdH * 0.965, bw, birdH);
          ctx.restore();
        }
      }
      if (b.mode === "fly" && assets.flight) {
        b.t += simDt;
        const k = clamp(b.t / b.dur, 0, 1);
        const p0 = perches[b.from % perches.length];
        const p1 = perches[b.to % perches.length];
        const x0 = map.toX(p0.u);
        const y0 = map.toY(p0.v) - birdH * 0.45;
        const x1 = map.toX(p1.u);
        const y1 = map.toY(p1.v) - birdH * 0.45;
        const cx = (x0 + x1) / 2;
        const cy = Math.min(y0, y1) - h * 0.16;
        const e = k;
        const ie = 1 - e;
        const px = ie * ie * x0 + 2 * ie * e * cx + e * e * x1;
        const py = ie * ie * y0 + 2 * ie * e * cy + e * e * y1;
        const dx = 2 * ie * (cx - x0) + 2 * e * (x1 - cx);
        const dy = 2 * ie * (cy - y0) + 2 * e * (y1 - cy);
        const heading = Math.atan2(dy, dx);
        const flyingLeft = dx < 0;
        const img = assets.flight;
        const fw = clamp(h * 0.32, 200, 360);
        const fh = fw * (img.height / img.width);
        const edgeFade = Math.min(1, k * 6, (1 - k) * 7);
        const flap = 0.78 + 0.26 * Math.sin(animT * 30 + b.seed);
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(flyingLeft ? heading - Math.PI : heading);
        ctx.scale(1, flap);
        ctx.globalAlpha = edgeFade * 0.96;
        ctx.drawImage(img, -fw / 2, -fh / 2, fw, fh);
        ctx.restore();
        if (k >= 1) {
          b.perch = b.to;
          b.mode = "perch";
          b.cooldown = rand(8, 15);
          b.startle = 0;
        }
      }
    }

    /* ------------------------------------------------------- lamp body + fire */
    if (lamp && assets.diya) {
      const img = assets.diya;
      ctx.save();
      ctx.shadowColor = "rgba(10, 6, 4, 0.55)";
      ctx.shadowBlur = 14;
      ctx.drawImage(img, lampX - lampW / 2, lampY - lampH, lampW, lampH);
      // firelit rim lift so the terracotta reads against the dark terrace
      ctx.globalCompositeOperation = "lighter";
      const rim = ctx.createRadialGradient(
        lampX - lampW * 0.16,
        lampY - lampH * 0.52,
        0,
        lampX - lampW * 0.16,
        lampY - lampH * 0.52,
        lampW * 0.42,
      );
      rim.addColorStop(0, "rgba(255, 170, 96, 0.2)");
      rim.addColorStop(1, "rgba(255, 140, 70, 0)");
      ctx.fillStyle = rim;
      ctx.fillRect(lampX - lampW * 0.62, lampY - lampH * 1.02, lampW * 0.92, lampH * 1.1);
      ctx.globalCompositeOperation = "source-over";
      ctx.restore();

      // Flame colour / shape modulated by wind + slow turbulence.
      const gust = forestWorld.gustLevel(animT);
      const windTilt = clamp((wind - 0.4) * 1.05 + gust * 0.35, -0.5, 1.15);
      const fh = clamp(lampW * 0.46, 34, 64) * (0.9 + 0.12 * noise1(animT * 5.1, 1.2));
      const fw = clamp(lampW * 0.2, 14, 27);
      const flick =
        0.84 +
        0.13 * noise1(animT * 8.3, 4.2) +
        0.07 * noise1(animT * 19.0, 8.8);

      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.translate(flameX, flameY);

      // halo right around the flame
      const halo = ctx.createRadialGradient(0, -fh * 0.4, 0, 0, -fh * 0.4, fw * 4.4);
      halo.addColorStop(0, `rgba(255, 224, 160, ${0.5 * flick})`);
      halo.addColorStop(0.3, `rgba(255, 168, 82, ${0.24 * flick})`);
      halo.addColorStop(1, "rgba(255, 140, 60, 0)");
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(0, -fh * 0.4, fw * 4.4, 0, Math.PI * 2);
      ctx.fill();

      const drawFlame = (scale: number, colTop: string, colMid: string, alpha: number) => {
        const sway = (s: number) => {
          const lean = windTilt * s + noise1(animT * 2.2 + s * 3.0, 6.4) * 0.2 * s;
          const tipX = lean * fh * 0.6 + Math.sin(animT * 9.5 + s * 7) * fw * 0.18;
          const midX = lean * fh * 0.25 + noise1(animT * 3.6 + s, 2.7) * fw * 0.25;
          return { tipX, midX };
        };
        const { tipX, midX } = sway(scale);
        const H0 = fh * scale;
        const W0 = fw * scale;
        const g = ctx.createLinearGradient(0, 0, 0, -H0 * 1.45);
        g.addColorStop(0, alpha < 0.5 ? "rgba(255, 170, 80, 0.2)" : colMid);
        g.addColorStop(0.45, colMid);
        g.addColorStop(1, colTop);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(-W0 * 0.55, 0);
        ctx.bezierCurveTo(-W0 * 0.9, -H0 * 0.35, midX - W0 * 0.55, -H0 * 0.85, tipX, -H0 * 1.42);
        ctx.bezierCurveTo(midX + W0 * 0.5, -H0 * 0.82, W0 * 0.88, -H0 * 0.32, W0 * 0.55, 0);
        ctx.quadraticCurveTo(0, H0 * 0.22, -W0 * 0.55, 0);
        ctx.closePath();
        ctx.fill();
      };

      // outer amber body, inner gold body, white-hot core, blue base
      drawFlame(1.12, "rgba(255, 138, 40, 0.35)", "rgba(255, 128, 36, 0.62)", 0.75 * flick);
      drawFlame(0.78, "rgba(255, 224, 140, 0.9)", "rgba(255, 178, 64, 0.85)", 0.86 * flick);
      ctx.globalAlpha = 1;

      const core = ctx.createLinearGradient(0, 0, 0, -fh * 0.6);
      core.addColorStop(0, "rgba(255, 248, 214, 0.25)");
      core.addColorStop(0.5, "rgba(255, 246, 214, 0.95)");
      core.addColorStop(1, "rgba(255, 236, 170, 0)");
      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.ellipse(windTilt * fh * 0.08, -fh * 0.3, fw * 0.26, fh * 0.34, windTilt * 0.2, 0, Math.PI * 2);
      ctx.fill();

      const blue = ctx.createRadialGradient(0, 0, 0, 0, 0, fw * 0.62);
      blue.addColorStop(0, "rgba(96, 144, 255, 0.55)");
      blue.addColorStop(1, "rgba(70, 110, 240, 0)");
      ctx.fillStyle = blue;
      ctx.beginPath();
      ctx.ellipse(0, 0, fw * 0.62, fw * 0.25, 0, 0, Math.PI * 2);
      ctx.fill();

      // charred wick
      ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = "rgba(14, 9, 6, 0.95)";
      ctx.beginPath();
      ctx.ellipse(0, 1, fw * 0.3, fw * 0.13, windTilt * 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      /* smoke + sparks */
      if (!still) {
        if (animT > rt.nextSmokeAt) {
          rt.nextSmokeAt = animT + rand(0.14, 0.3);
          rt.smoke.push({
            x: flameX + rand(-2, 2) + windTilt * 6,
            y: flameY - fh * 1.15,
            vx: rand(-4, 4),
            vy: -rand(14, 24),
            age: 0,
            life: rand(2.6, 4.4),
            size: rand(12, 22),
            seed: rand(0, 10),
          });
          if (rt.smoke.length > 22) rt.smoke.shift();
        }
        rt.sparks.forEach((s) => {
          s.age += simDt;
          s.vy += 18 * simDt;
          s.vx += windTilt * 26 * simDt;
          s.x += s.vx * simDt;
          s.y += s.vy * simDt;
        });
        rt.sparks = rt.sparks.filter((s) => s.age < s.life);
        if (animT > rt.nextSparkAt) {
          rt.nextSparkAt = animT + rand(0.7, 2.2);
          const n = Math.random() < 0.3 ? 2 + Math.floor(Math.random() * 2) : 1;
          for (let i = 0; i < n; i++) {
            rt.sparks.push({
              x: flameX + rand(-fw * 0.4, fw * 0.4),
              y: flameY - rand(fh * 0.3, fh * 1.0),
              vx: rand(-12, 12),
              vy: -rand(24, 62),
              age: 0,
              life: rand(0.6, 1.4),
              size: rand(0.9, 1.9),
            });
          }
        }
      }
      // smoke wisps drift with the wind
      const sprite = rt.smokeSprite;
      if (sprite) {
        ctx.save();
        for (const s of rt.smoke) {
          // eslint-disable-next-line react-hooks/immutability -- runtime particle fields, not React state
          s.age += simDt;
          s.vx += ((wind - 0.38) * 26 + Math.sin(s.age * 1.3 + s.seed) * 8 - s.vx) * Math.min(1, simDt * 1.2);
          s.vy *= Math.max(0, 1 - simDt * 0.12);
          s.x += s.vx * simDt;
          s.y += s.vy * simDt;
          const k = s.age / s.life;
          const size = s.size * (1 + k * 2.6);
          ctx.globalAlpha = Math.sin(Math.min(1, k) * Math.PI) * 0.26 * (1 - k * 0.35);
          ctx.drawImage(sprite, s.x - size, s.y - size, size * 2, size * 2);
        }
        ctx.restore();
      }
      // embers
      if (rt.sparks.length > 0) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        for (const s of rt.sparks) {
          const k = s.age / s.life;
          ctx.globalAlpha = (1 - k) * (0.65 + 0.35 * Math.sin(animT * 20 + s.x));
          ctx.fillStyle = k < 0.4 ? "#ffe2a0" : "#ff9a44";
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.size * (1 - k * 0.4), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }
  }


  return <canvas ref={canvasRef} className="jj-life-canvas" aria-hidden="true" />;
}
