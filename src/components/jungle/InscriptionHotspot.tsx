"use client";

import { useEffect, useRef, useState } from "react";
import { projectAnchor } from "./world3d/projection";
import { forestWorld } from "./world";

/**
 * The Ancient Archive's carved inscription — an accessible, keyboard-focusable
 * hotspot that follows the real 3D inscription anchor on the archive facade.
 * The WebGL world owns the projection (see `world3d/projection.ts`); this
 * overlay only polls the anchor every frame while the archive chapter is
 * active, hides itself when the facade point is off-screen or behind the
 * content panel, and never blocks navigation.
 */
export function InscriptionHotspot({ focused }: { focused: boolean }) {
  const btnRef = useRef<HTMLButtonElement>(null);
  const pinnedRef = useRef(false);
  const hoverRef = useRef(false);
  const [open, setOpen] = useState(false);
  const [pinned, setPinned] = useState(false);

  // Only poll/project while the archive chapter is active — zero per-frame
  // work on the other six chapters.
  useEffect(() => {
    const btn = btnRef.current;
    if (!btn) return;
    if (!focused) {
      pinnedRef.current = false;
      hoverRef.current = false;
      btn.dataset.visible = "false";
      return;
    }
    let raf = 0;
    let lastX = Number.NaN;
    let lastY = Number.NaN;

    const setAttr = (name: string, value: string) => {
      if (btn.dataset[name] !== value) btn.dataset[name] = value;
    };

    const loop = () => {
      raf = requestAnimationFrame(loop);
      const anchor = projectAnchor("inscription");
      if (!anchor || !anchor.visible) {
        setAttr("visible", "false");
        return;
      }

      // Hide when the active content panel would cover the anchor point.
      const panel = document.querySelector<HTMLElement>(
        ".jj-chapter.is-active .jj-panel",
      );
      let covered = false;
      if (panel) {
        const r = panel.getBoundingClientRect();
        covered =
          anchor.x > r.left - 36 &&
          anchor.x < r.right + 36 &&
          anchor.y > r.top - 36 &&
          anchor.y < r.bottom + 36;
      }

      if (
        !Number.isFinite(lastX) ||
        Math.abs(anchor.x - lastX) > 0.2 ||
        Math.abs(anchor.y - lastY) > 0.2
      ) {
        lastX = anchor.x;
        lastY = anchor.y;
        btn.style.transform = `translate3d(${anchor.x.toFixed(1)}px, ${anchor.y.toFixed(1)}px, 0) translate(-50%, -50%)`;
      }
      setAttr("visible", covered ? "false" : "true");
    };
    raf = requestAnimationFrame(loop);
    return () => {
      if (raf) cancelAnimationFrame(raf);
    };
  }, [focused]);

  const openNote = () => {
    if (!pinnedRef.current && !hoverRef.current) return;
    setOpen(true);
  };
  const closeNote = () => {
    if (!pinnedRef.current && !hoverRef.current) setOpen(false);
  };
  const toggle = () => {
    const nextPinned = !pinnedRef.current;
    pinnedRef.current = nextPinned;
    setPinned(nextPinned);
    setOpen(true);
    forestWorld.emit("inscription", { strength: 0.6 });
  };

  return (
    <button
      ref={btnRef}
      type="button"
      className="jj-inscription"
      data-open={open && focused ? "true" : "false"}
      data-pinned={pinned && focused ? "true" : "false"}
      data-visible="false"
      aria-label="Read the inscription carved into the archive stone"
      aria-expanded={open && focused}
      onPointerEnter={() => {
        hoverRef.current = true;
        openNote();
      }}
      onPointerLeave={() => {
        hoverRef.current = false;
        closeNote();
      }}
      onFocus={() => {
        hoverRef.current = true;
        openNote();
      }}
      onBlur={() => {
        hoverRef.current = false;
        closeNote();
      }}
      onClick={toggle}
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
