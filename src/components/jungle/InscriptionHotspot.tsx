"use client";

import { useEffect, useRef, useState } from "react";
import { JOURNEY_SCENES, sceneLife } from "./forestScenes";
import { forestWorld } from "./world";
import { makeCoverMap } from "./life/draw";

const SCENE = JOURNEY_SCENES.find((s) => s.id === "temple")!;

/**
 * The temple's carved inscription — an accessible, keyboard-focusable hotspot
 * rendered above the page content and pinned to a fixed point on the temple
 * stone (it tracks the land plate's cover mapping and scroll transforms every
 * frame). Hovering, focusing or tapping reveals a short line of lore and a
 * soft chime when sound is on; it never blocks navigation.
 */
export function InscriptionHotspot({ focused }: { focused: boolean }) {
  const btnRef = useRef<HTMLButtonElement>(null);
  const focusedRef = useRef(focused);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    focusedRef.current = focused;
  }, [focused]);

  useEffect(() => {
    const btn = btnRef.current;
    if (!btn) return;
    let raf = 0;
    let disposed = false;

    const loop = () => {
      raf = 0;
      if (disposed) return;
      raf = requestAnimationFrame(loop);
      if (!focusedRef.current) {
        if (btn.dataset.visible !== "false") btn.dataset.visible = "false";
        return;
      }
      const sceneEl = document.querySelector<HTMLElement>('[data-jj-scene="temple"]');
      const canvas = sceneEl?.querySelector<HTMLCanvasElement>(".jj-life-canvas");
      if (!sceneEl || !canvas || canvas.clientWidth < 2) return;
      const mobile = window.matchMedia("(max-width: 767px)").matches;
      const ins = sceneLife(SCENE, mobile).inscription;
      if (!ins) return;
      const map = makeCoverMap(canvas.clientWidth, canvas.clientHeight, mobile);
      const rect = canvas.getBoundingClientRect();
      const fx = map.toX(ins.u) / canvas.clientWidth;
      const fy = map.toY(ins.v) / canvas.clientHeight;
      const x = rect.left + fx * rect.width;
      const y = rect.top + fy * rect.height;
      btn.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%)`;
      const visible =
        sceneEl.dataset.jjLive === "true" && y > -30 && y < window.innerHeight + 30;
      const next = visible ? "true" : "false";
      if (btn.dataset.visible !== next) btn.dataset.visible = next;
    };
    raf = requestAnimationFrame(loop);
    return () => {
      disposed = true;
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <button
      ref={btnRef}
      type="button"
      className="jj-inscription"
      data-open={open && focused ? "true" : "false"}
      data-visible="false"
      aria-label="Read the inscription carved into the temple stone"
      aria-expanded={open && focused}
      onClick={() => {
        setOpen((v) => !v);
        forestWorld.emit("inscription", { strength: 0.6 });
      }}
    >
      <span className="jj-inscription-glyph" aria-hidden="true">
        <svg viewBox="0 0 32 32" width="100%" height="100%">
          <path
            d="M16 3c4 4 6 8 6 12s-2 7-6 11c-4-4-6-7-6-11s2-8 6-12Zm0 6v17M9 12c2 1 4 3 5 6M23 12c-2 1-4 3-5 6M11 8c2 1 3 2 4 4M21 8c-2 1-3 2-4 4"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </svg>
      </span>
      <span className="jj-inscription-note" role="status">
        <em>“Built slowly. Rooted deeply. Still standing.”</em>
      </span>
    </button>
  );
}
