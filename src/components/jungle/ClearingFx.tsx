"use client";

import { useEffect, useRef } from "react";
import { JOURNEY_SCENES, sceneLife, type GlowPlantSpec, type SceneLifeConfig } from "./forestScenes";
import { forestWorld } from "./world";
import {
  makeCoverMap,
  noise1,
  pointerOnCanvas,
  rand,
  type CoverMap,
} from "./life/draw";
import { useCanvasLoop, type CanvasLoopFrame } from "./life/useCanvasLoop";
import { ButterflySystem } from "./life/butterflies";
import { ForestSpirit } from "./life/spirits";

const SCENE = JOURNEY_SCENES.find((s) => s.id === "clearing")!;

const GLOW_RGB: Record<GlowPlantSpec["color"], [number, number, number]> = {
  teal: [92, 236, 208],
  lime: [178, 240, 148],
  amber: [255, 204, 128],
};

interface Firefly {
  x: number;
  y: number;
  vx: number;
  vy: number;
  phase: number;
  speed: number;
  size: number;
  warm: boolean;
}

interface ClearingRuntime {
  mobile: boolean;
  map: CoverMap | null;
  life: SceneLifeConfig;
  butterflies: ButterflySystem;
  spirits: ForestSpirit[];
  fireflies: Firefly[];
  bloom: number;
  nextBloomAt: number;
  worms: HTMLCanvasElement | null;
  warmSprite: HTMLCanvasElement | null;
  coolSprite: HTMLCanvasElement | null;
}

function makeGlowSprite(color: string): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = 48;
  c.height = 48;
  const x = c.getContext("2d");
  if (x) {
    const g = x.createRadialGradient(24, 24, 0, 24, 24, 24);
    g.addColorStop(0, color);
    g.addColorStop(0.22, color.replace("1)", "0.62)"));
    g.addColorStop(0.55, color.replace("1)", "0.18)"));
    g.addColorStop(1, color.replace("1)", "0)"));
    x.fillStyle = g;
    x.fillRect(0, 0, 48, 48);
  }
  return c;
}

function buildRuntime(mobile: boolean): ClearingRuntime {
  const life = sceneLife(SCENE, mobile);
  const spots = life.spiritSpots ?? [
    [0.2, 0.5],
    [0.7, 0.45],
    [0.5, 0.6],
  ];
  const n = Math.max(2, spots.length);
  const spotsA: Array<[number, number]> = [];
  const spotsB: Array<[number, number]> = [];
  spots.forEach((s, i) => (i % 2 === 0 ? spotsA : spotsB).push(s));
  if (spotsA.length === 0) spotsA.push(spots[0]);
  if (spotsB.length === 0) spotsB.push(spots[(1 % n)]);
  const count = life.fireflies ?? 28;
  const fireflies: Firefly[] = Array.from({ length: count }, (_, i) => ({
    x: (Math.sin(i * 91.7 + 2.1) * 0.5 + 0.5) * 0.96 + 0.02,
    y: (Math.cos(i * 37.3 + 1.2) * 0.5 + 0.5) * 0.55 + 0.38,
    vx: rand(-6, 6),
    vy: rand(-4, 4),
    phase: rand(0, 6.28),
    speed: rand(0.7, 1.7),
    size: rand(0.8, 1.6),
    warm: i % 3 === 0,
  }));
  return {
    mobile,
    map: null,
    life,
    butterflies: new ButterflySystem(life.butterflies ?? 0, life.butterflyAnchors ?? []),
    spirits: [
      new ForestSpirit("play", "gold", spotsA),
      new ForestSpirit("play", "dusk", spotsB),
    ],
    fireflies,
    bloom: 0,
    nextBloomAt: 0,
    worms: makeGlowSprite("rgba(196, 255, 170, 1)"),
    warmSprite: makeGlowSprite("rgba(255, 224, 156, 1)"),
    coolSprite: makeGlowSprite("rgba(160, 246, 226, 1)"),
  };
}

export function ClearingFx({
  warm,
  reduced,
}: {
  warm: boolean;
  reduced: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rtRef = useRef<ClearingRuntime | null>(null);
  const warmRef = useRef(warm);
  useEffect(() => {
    warmRef.current = warm;
  }, [warm]);

  useEffect(() => {
    return forestWorld.on((evt) => {
      if (!warmRef.current) return;
      const rt = rtRef.current;
      if (!rt || !rt.map) return;
      if (evt.type === "firefly-bloom") {
        rt.bloom = Math.max(rt.bloom, evt.strength ?? 0.9);
      } else if (evt.type === "spirit-play") {
        for (const sp of rt.spirits) {
          if (!sp.visible) sp.trigger(rt.map, true);
        }
      } else if (evt.type === "butterfly-flush") {
        rt.butterflies.scatter(rt.map);
      }
    });
  }, []);

  /* First appearance when the clearing wakes up. */
  useEffect(() => {
    if (!warm || reduced) return;
    const t1 = window.setTimeout(() => {
      const rt = rtRef.current;
      if (rt?.map && rt.spirits[0] && !rt.spirits[0].visible) rt.spirits[0].trigger(rt.map, true);
    }, 1700);
    const t2 = window.setTimeout(() => {
      const rt = rtRef.current;
      if (rt?.map && rt.spirits[1] && !rt.spirits[1].visible) rt.spirits[1].trigger(rt.map, true);
    }, 4200);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [warm, reduced]);

  useCanvasLoop(canvasRef, warm, reduced, {
    fps: 60,
    dprDesktop: 1.25,
    dprMobile: 1,
    onResize: (w, h, mobile) => {
      if (!rtRef.current || rtRef.current.mobile !== mobile) {
        rtRef.current = buildRuntime(mobile);
      }
      rtRef.current.map = makeCoverMap(w, h, mobile);
    },
    drawStill: (f) => drawClearing(f, true),
    draw: (f) => drawClearing(f, false),
  });

  function drawClearing(frame: CanvasLoopFrame, still: boolean) {
    const rt = rtRef.current;
    if (!rt || !rt.map) return;
    const { ctx, w, h, t, dt } = frame;
    const map = rt.map;
    const life = rt.life;
    const now = forestWorld.now();
    const pointer = forestWorld.pointer;
    const ptr = pointerOnCanvas(pointer, { width: w, height: h });
    const tapPulse = now - forestWorld.lastTapAt < 0.18;
    const justMoved = now - pointer.lastMove < 0.25;
    const wind = still ? 0.42 : forestWorld.windAt(t, 1.1, 0.5);
    const animT = still ? 4.6 : t;
    const simDt = still ? 0 : dt;

    rt.bloom = Math.max(0, rt.bloom - simDt * 0.22);

    /* -------------------------------------------- bioluminescent flora */
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < (life.glowPlants?.length ?? 0); i++) {
      const spec = life.glowPlants![i];
      const [r, g, b] = GLOW_RGB[spec.color];
      const bx = map.toX(spec.u);
      const by = map.toY(spec.v);
      const radius = Math.max(26, spec.size * map.unitX);
      const sway = Math.sin(animT * 0.55 + i * 1.7) * radius * 0.05 * (wind / 0.4);
      const pulse =
        0.56 +
        0.22 * Math.sin(animT * 0.85 + i * 1.9) +
        0.1 * Math.sin(animT * 2.3 + i * 0.7);
      const cx = bx + sway;
      const cy = by + Math.sin(animT * 0.7 + i) * radius * 0.025;

      const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius * 1.65);
      glow.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${0.24 * pulse})`);
      glow.addColorStop(0.34, `rgba(${r}, ${g}, ${b}, ${0.09 * pulse})`);
      glow.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, cy, radius * 1.65, 0, Math.PI * 2);
      ctx.fill();

      // Small glowing buds clustered on the moss / bank.
      const buds = 5;
      for (let k = 0; k < buds; k++) {
        const a = (k / buds) * Math.PI * 2 + i * 1.3;
        const d = radius * (0.22 + 0.34 * ((k * 37 + i * 11) % 10) / 10);
        const fx = cx + Math.cos(a) * d;
        const fy = cy + Math.sin(a) * d * 0.62;
        const bob = Math.sin(animT * 1.1 + k * 2.1 + i) * 2.2;
        const bp = pulse * (0.7 + 0.3 * Math.sin(animT * 2.0 + k + i * 2.2));
        const br = Math.max(2.2, radius * 0.085);
        const bg = ctx.createRadialGradient(fx, fy + bob, 0, fx, fy + bob, br * 3.4);
        bg.addColorStop(0, `rgba(238, 255, 240, ${0.75 * bp})`);
        bg.addColorStop(0.3, `rgba(${r}, ${g}, ${b}, ${0.45 * bp})`);
        bg.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.arc(fx, fy + bob, br * 3.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();

    /* ---------------------------------------------------------- fireflies */
    const sp = rt.warmSprite && rt.coolSprite;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < rt.fireflies.length; i++) {
      const f = rt.fireflies[i];
      if (!still) {
        const bloomWave = Math.max(0, rt.bloom - Math.abs(f.x - 0.5) * 0.8);
        const lift = bloomWave * 26;
        f.vx += ((noise1(animT * 0.4 + f.phase, i * 1.3) * 10 + wind * 6) - f.vx) * Math.min(1, simDt * 1.1);
        f.vy += ((-noise1(animT * 0.35 + f.phase * 2, i) * 7 - lift * 0.4 + Math.sin(animT * 0.8 + f.phase) * 4) - f.vy) * Math.min(1, simDt * 1.2);
        f.x += (f.vx / Math.max(1, map.unitX)) * simDt;
        f.y += (f.vy / Math.max(1, map.unitY)) * simDt;
        if (f.x < 0.04) {
          f.x = 0.04;
          f.vx = Math.abs(f.vx);
        } else if (f.x > 0.96) {
          f.x = 0.96;
          f.vx = -Math.abs(f.vx);
        }
        if (f.y < 0.3) {
          f.y = 0.3;
          f.vy = Math.abs(f.vy);
        } else if (f.y > 0.93) {
          f.y = 0.93;
          f.vy = -Math.abs(f.vy);
        }
      }
      const px = map.toX(f.x);
      const py = map.toY(f.y) + (still ? 0 : Math.sin(animT * 1.3 + f.phase) * 5);
      const tw = 0.36 + 0.42 * Math.abs(Math.sin(animT * f.speed + f.phase));
      const boost = 1 + rt.bloom * 0.75;
      const size = Math.max(9, f.size * (map.mobile ? 11 : 13)) * (1 + rt.bloom * 0.25);
      if (sp) {
        ctx.globalAlpha = Math.min(1, tw * 0.82 * boost);
        ctx.drawImage(f.warm ? rt.warmSprite! : rt.coolSprite!, px - size, py - size, size * 2, size * 2);
      }
    }
    ctx.restore();

    /* --------------------------------------------------------- butterflies */
    if (!still && !reduced) {
      if (rt.butterflies.count > 0) {
        rt.butterflies.update(simDt, animT, map, wind, {
          x: ptr.x,
          y: ptr.y,
          active: pointer.active,
          justMoved,
        });
        rt.butterflies.draw(ctx, animT);
      }
      for (const spirit of rt.spirits) {
        spirit.update(simDt, animT, map, wind, { x: ptr.x, y: ptr.y, active: pointer.active, justMoved }, tapPulse);
      }
    }
    for (const spirit of rt.spirits) {
      if (!still) spirit.draw(ctx, animT);
    }
  }

  return <canvas ref={canvasRef} className="jj-life-canvas" aria-hidden="true" />;
}
