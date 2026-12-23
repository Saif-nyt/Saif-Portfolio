"use client";

import { useEffect, useRef } from "react";
import type { FrondSpec } from "./forestScenes";
import { forestWorld } from "./world";
import { noise1 } from "./life/draw";

const BASE_ROT: Record<FrondSpec["corner"], number> = {
  tl: -3.5,
  tr: 3.5,
  bl: 2.5,
  br: -2.5,
};

const CORNER_X: Record<FrondSpec["corner"], number> = {
  tl: 0.05,
  tr: 0.95,
  bl: 0.08,
  br: 0.92,
};

/**
 * Near-camera real foliage fronds (photographic cut-outs) that swing on the
 * shared wind clock. The wind gust wave travels across the frame, so left and
 * right corners bend at slightly different moments instead of moving in
 * unison. During strong gusts the fronds lean and skew further.
 */
export function WindFronds({
  fronds,
  warm,
  reduced,
}: {
  fronds: FrondSpec[];
  warm: boolean;
  reduced: boolean;
}) {
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (reduced || !warm) return;
    const root = rootRef.current;
    if (!root) return;
    const els = Array.from(root.querySelectorAll<HTMLElement>(".jj-frond"));
    if (els.length === 0) return;

    const metas = els.map((el, i) => ({
      el,
      phase: 1.3 + i * 2.37,
      x: CORNER_X[(el.dataset.corner as FrondSpec["corner"]) ?? "tl"],
      base: Number.parseFloat(el.dataset.rot ?? "0"),
      amp: Number.parseFloat(el.dataset.amp ?? "1"),
    }));

    let raf = 0;
    let running = true;
    let disposed = false;

    const tick = (now: number) => {
      raf = 0;
      if (!running || disposed) return;
      raf = requestAnimationFrame(tick);
      const t = now / 1000;
      for (const m of metas) {
        const wind = forestWorld.windAt(t, m.phase, m.x);
        const slow =
          Math.sin(t * 0.5 + m.phase * 2.3) * 0.6 + noise1(t * 0.31 + m.phase * 3.1, m.phase) * 0.4;
        const flutter = Math.sin(t * 1.85 + m.phase * 1.7) * 0.14;
        const angle = m.base + slow * (0.5 + wind * 2.9) * m.amp + flutter * wind;
        const swayX = Math.sin(t * 0.72 + m.phase) * 7 * wind * m.amp;
        const swayY = Math.sin(t * 0.58 + m.phase * 0.6) * 3 * wind * m.amp;
        const skew = -slow * 1.6 * wind * m.amp;
        m.el.style.transform = `translate3d(${swayX.toFixed(1)}px, ${swayY.toFixed(1)}px, 0) rotate(${angle.toFixed(2)}deg) skewX(${skew.toFixed(2)}deg)`;
      }
    };

    const start = () => {
      if (running || document.hidden || disposed) return;
      running = true;
      raf = requestAnimationFrame(tick);
    };
    const stop = () => {
      running = false;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
    };
    const onVisibility = () => {
      if (document.hidden) stop();
      else start();
    };

    running = false;
    start();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      disposed = true;
      stop();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [fronds, warm, reduced]);

  return (
    <div ref={rootRef} className="jj-fronds" aria-hidden="true">
      {fronds.map((f, i) => (
        <span
          key={`${f.asset}-${f.corner}-${i}`}
          className={`jj-frond jj-frond--${f.corner}`}
          data-corner={f.corner}
          data-rot={BASE_ROT[f.corner]}
          data-amp={f.size / 20}
          data-flip={f.flip ? "true" : "false"}
          style={
            {
              "--frond-w": `${f.size}vw`,
              "--frond-op": f.opacity ?? 0.85,
              "--frond-blur": `${f.blur ?? 1}px`,
              transform: `rotate(${BASE_ROT[f.corner]}deg)`,
            } as React.CSSProperties
          }
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- fixed-size decorative foliage cut-outs */}
          <img
            src={`/environment/living-forest/fx/${f.asset}.webp`}
            alt=""
            width={900}
            height={600}
            loading="lazy"
            decoding="async"
            draggable={false}
            style={f.flip ? { transform: "scaleX(-1)" } : undefined}
          />
        </span>
      ))}
    </div>
  );
}
