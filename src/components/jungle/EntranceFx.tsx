"use client";

import { useEffect, useRef, useState } from "react";
import { JOURNEY_SCENES, sceneLife, type SceneLifeConfig } from "./forestScenes";
import { forestWorld } from "./world";
import { makeCoverMap, pointerOnCanvas, rand, type CoverMap } from "./life/draw";
import { useCanvasLoop, type CanvasLoopFrame } from "./life/useCanvasLoop";
import { ButterflySystem } from "./life/butterflies";

const SCENE = JOURNEY_SCENES.find((s) => s.id === "entrance")!;

interface EntranceRuntime {
  mobile: boolean;
  map: CoverMap | null;
  life: SceneLifeConfig;
  butterflies: ButterflySystem;
  silhouette: HTMLCanvasElement | null;
  sil: { active: boolean; alpha: number; timer: number; nextAt: number; seed: number };
  initialised: boolean;
}

function buildRuntime(mobile: boolean): EntranceRuntime {
  const life = sceneLife(SCENE, mobile);
  return {
    mobile,
    map: null,
    life,
    butterflies: new ButterflySystem(life.butterflies ?? 0, life.butterflyAnchors ?? []),
    silhouette: null,
    sil: { active: false, alpha: 0, timer: 0, nextAt: 4.2, seed: Math.random() * 10 },
    initialised: false,
  };
}

function tintSilhouette(img: HTMLImageElement): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = img.width;
  c.height = img.height;
  const x = c.getContext("2d");
  if (x) {
    x.drawImage(img, 0, 0);
    x.globalCompositeOperation = "source-in";
    const g = x.createLinearGradient(0, 0, 0, c.height);
    g.addColorStop(0, "#0a1a17");
    g.addColorStop(0.6, "#071310");
    g.addColorStop(1, "#0c1f19");
    x.fillStyle = g;
    x.fillRect(0, 0, c.width, c.height);
  }
  return c;
}

/** Entering the Forest — butterflies, and the distant watcher between the trees. */
export function EntranceFx({ warm, reduced }: { warm: boolean; reduced: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rtRef = useRef<EntranceRuntime | null>(null);
  const warmRef = useRef(warm);
  useEffect(() => {
    warmRef.current = warm;
  }, [warm]);
  const [assetsReady, setAssetsReady] = useState(false);

  useEffect(() => {
    let alive = true;
    const img = new Image();
    img.decoding = "async";
    img.onload = () => {
      if (!alive) return;
      const rt = rtRef.current;
      if (rt) rt.silhouette = tintSilhouette(img);
      setAssetsReady(true);
    };
    img.onerror = () => {
      if (alive) setAssetsReady(true);
    };
    img.src = "/environment/living-forest/creatures/guardian.webp";
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    return forestWorld.on((evt) => {
      if (!warmRef.current) return;
      const rt = rtRef.current;
      if (!rt || !rt.map) return;
      if (evt.type === "butterfly-flush") rt.butterflies.scatter(rt.map);
      else if (evt.type === "silhouette" && !rt.sil.active) {
        rt.sil.active = true;
        rt.sil.timer = rand(6, 9);
      }
    });
  }, []);

  useCanvasLoop(canvasRef, warm, reduced, {
    fps: 60,
    dprDesktop: 1.25,
    dprMobile: 1,
    redrawKey: assetsReady,
    onResize: (w, h, mobile) => {
      if (!rtRef.current || rtRef.current.mobile !== mobile) {
        const prevSil = rtRef.current?.silhouette ?? null;
        rtRef.current = buildRuntime(mobile);
        rtRef.current.silhouette = prevSil;
      }
      rtRef.current.map = makeCoverMap(w, h, mobile);
    },
    drawStill: (f) => drawEntrance(f, true),
    draw: (f) => drawEntrance(f, false),
  });

  function drawEntrance(frame: CanvasLoopFrame, still: boolean) {
    const rt = rtRef.current;
    if (!rt || !rt.map) return;
    const { ctx, w, h, t, dt } = frame;
    const map = rt.map;
    const now = forestWorld.now();
    const pointer = forestWorld.pointer;
    const ptr = pointerOnCanvas(pointer, { width: w, height: h });
    const wind = still ? 0.4 : forestWorld.windAt(t, 0.9, 0.4);
    const animT = still ? 1.2 : t;
    const simDt = still ? 0 : dt;

    if (!rt.initialised) {
      rt.initialised = true;
      rt.butterflies.update(0, 0, map, 0.4, { x: -999, y: -999, active: false, justMoved: false });
    }

    /* ---------------------------------------------------- distant watcher */
    const sil = rt.sil;
    if (!still && !reduced) {
      if (sil.active) {
        sil.timer -= simDt;
        const fadeIn = 1.4;
        if (sil.timer > 1.6) sil.alpha = Math.min(1, sil.alpha + simDt / fadeIn);
        else sil.alpha = Math.max(0, sil.alpha - simDt / 1.6);
        if (sil.timer <= 0) {
          sil.active = false;
          sil.alpha = 0;
          sil.nextAt = animT + rand(15, 27);
        }
      } else {
        sil.nextAt -= simDt;
        if (sil.nextAt <= 0) {
          sil.active = true;
          sil.timer = rand(6, 9);
        }
      }
    }
    if (rt.silhouette && sil.alpha > 0.01) {
      const su = rt.mobile ? 0.11 : 0.855;
      const sv = rt.mobile ? 0.63 : 0.72;
      const height = h * (rt.mobile ? 0.135 : 0.185);
      const aspect = rt.silhouette.width / rt.silhouette.height;
      const width = height * aspect;
      const sx = map.toX(su);
      const sy = map.toY(sv);
      // A soft shaft of canopy light behind the watcher makes the silhouette
      // legible against the foliage without turning it into a glowing sign.
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      const beam = ctx.createRadialGradient(
        sx,
        sy - height * 0.55,
        0,
        sx,
        sy - height * 0.55,
        height * 0.95,
      );
      const ba = sil.alpha * (0.16 + 0.03 * Math.sin(animT * 0.7 + sil.seed));
      beam.addColorStop(0, `rgba(186, 232, 212, ${ba})`);
      beam.addColorStop(0.5, `rgba(150, 208, 190, ${ba * 0.45})`);
      beam.addColorStop(1, "rgba(130, 190, 175, 0)");
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.ellipse(sx, sy - height * 0.55, height * 0.8, height * 0.95, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.globalAlpha = sil.alpha * 0.82;
      ctx.translate(sx, sy);
      ctx.scale(1 + Math.sin(animT * 0.5 + sil.seed) * 0.004, 1);
      ctx.drawImage(rt.silhouette, -width / 2, -height, width, height);
      ctx.restore();
    }

    /* --------------------------------------------------------- butterflies */
    if (!still && !reduced) {
      rt.butterflies.update(simDt, animT, map, wind, {
        x: ptr.x,
        y: ptr.y,
        active: pointer.active,
        justMoved: now - pointer.lastMove < 0.25,
      });
    }
    if (rt.butterflies.count > 0) rt.butterflies.draw(ctx, animT);
  }

  return <canvas ref={canvasRef} className="jj-life-canvas" aria-hidden="true" />;
}
