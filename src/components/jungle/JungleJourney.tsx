"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import { usePrefersReducedMotion } from "@/lib/hooks";
import { useTheme } from "@/lib/theme";
import { JourneyHud } from "./JourneyHud";
import { AmbienceControls } from "./AmbienceControls";
import { InscriptionHotspot } from "./InscriptionHotspot";
import { forestWorld } from "./world";
import { JOURNEY_SCENES, type JourneySceneId } from "./forestScenes";
import type { JungleWorldHandle } from "./world3d/JungleWorld";

gsap.registerPlugin(useGSAP, ScrollTrigger);

function subscribeNoop() {
  return () => {};
}

/** False during SSR / hydration, true once portals can target document.body. */
function usePortalReady(): boolean {
  return useSyncExternalStore(
    subscribeNoop,
    () => true,
    () => false,
  );
}

/**
 * "The Forgotten Jungle" — quick-mode home journey.
 *
 * One fixed full-viewport WebGL canvas (the continuous forest) sits behind
 * seven normal-flow chapters. Each chapter is a camera station on the same
 * trail: ScrollTrigger moves the camera, while the forest's own clock keeps
 * the water, wind, wildlife, guardian and lanterns alive even when scrolling
 * stops.
 *
 * Everything textual lives in the server-rendered chapter panels above the
 * canvas, so SEO, no-JS, keyboard and screen-reader visitors get the whole
 * portfolio. Reduced motion renders one still frame per station; the light
 * theme skips WebGL entirely and restores the paper portfolio.
 */
export function JungleJourney() {
  const worldRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const handleRef = useRef<JungleWorldHandle | null>(null);
  const reducedRef = useRef(false);
  const [activeId, setActiveId] = useState<JourneySceneId>("entrance");
  const portalReady = usePortalReady();
  const reducedMotion = usePrefersReducedMotion();
  const light = useTheme() === "light";

  useEffect(() => {
    reducedRef.current = reducedMotion;
    const root = worldRef.current;
    if (root) root.dataset.jjReduced = reducedMotion ? "true" : "false";
    handleRef.current?.setReducedMotion(reducedMotion);
  }, [reducedMotion]);

  /* Lift the boot veil as soon as the canvas has painted its first frame. */
  const markPainted = useCallback(() => {
    const stamp = () => {
      requestAnimationFrame(() => {
        const root = worldRef.current;
        if (root) root.dataset.quickPainted = "true";
      });
    };
    stamp();
  }, []);

  /* Light theme: no WebGL. Reveal the paper chapter layout immediately. */
  useEffect(() => {
    const root = worldRef.current;
    if (!root || !light) return;
    root.dataset.jjFallback = "light";
    markPainted();
  }, [light, markPainted]);

  /* ------------------------------------------------ WebGL world lifecycle */

  useEffect(() => {
    if (light) return;
    const canvas = canvasRef.current;
    const root = worldRef.current;
    if (!canvas || !root) return;
    let cancelled = false;
    let handle: JungleWorldHandle | null = null;
    delete root.dataset.jjFallback;

    import("./world3d/JungleWorld")
      .then(({ createJungleWorld }) => {
        if (cancelled) return;
        const created = createJungleWorld({
          canvas,
          reducedMotion: reducedRef.current,
          onPainted: () => {
            markPainted();
          },
          onLoaded: () => {
            if (worldRef.current) worldRef.current.dataset.jjLoaded = "true";
          },
          onError: () => {
            if (worldRef.current) worldRef.current.dataset.jjFallback = "true";
            markPainted();
          },
        });
        if (cancelled) {
          created.dispose();
          return;
        }
        handle = created;
        handleRef.current = created;
        created.setScene(forestWorld.scene, true);
        created.setProgress(forestWorld.scene, forestWorld.progressOf(forestWorld.scene));
      })
      .catch(() => {
        if (cancelled) return;
        root.dataset.jjFallback = "true";
        markPainted();
      });

    return () => {
      cancelled = true;
      handle?.dispose();
      handleRef.current = null;
      delete root.dataset.jjLoaded;
    };
  }, [light, markPainted]);

  /* --------------------------------------------------- world clock + input */

  useEffect(() => {
    forestWorld.start();
    const onMove = (event: PointerEvent) => {
      forestWorld.notePointer(event.clientX, event.clientY);
    };
    const onDown = (event: PointerEvent) => {
      forestWorld.noteTap(event.clientX, event.clientY);
      handleRef.current?.notifyTap(event.clientX, event.clientY);
    };
    const onLeave = () => {
      forestWorld.notePointerLeave();
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerdown", onDown, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onDown);
      document.documentElement.removeEventListener("pointerleave", onLeave);
      forestWorld.stop();
    };
  }, []);

  /* --------------------------------------------- active chapter broadcast */

  useEffect(() => {
    forestWorld.setScene(activeId);
    const root = worldRef.current;
    if (root) root.dataset.jjChapter = activeId;
    document.querySelectorAll<HTMLElement>(".jj-chapter").forEach((chapter) => {
      const on = chapter.dataset.jjChapter === activeId;
      chapter.classList.toggle("is-active", on);
    });
    handleRef.current?.setScene(activeId, reducedMotion);
  }, [activeId, reducedMotion]);

  /* --------------------------------------- ScrollTrigger — camera chapters */

  useGSAP(() => {
    const chapters = Array.from(document.querySelectorAll<HTMLElement>(".jj-chapter"));
    if (chapters.length === 0) return;

    ScrollTrigger.config({ ignoreMobileResize: true });
    const triggers: ScrollTrigger[] = [];

    chapters.forEach((chapter) => {
      const id = chapter.dataset.jjChapter as JourneySceneId | undefined;
      if (!id) return;
      triggers.push(
        ScrollTrigger.create({
          trigger: chapter,
          start: "top 55%",
          end: "bottom 55%",
          invalidateOnRefresh: true,
          onToggle: (self) => {
            if (self.isActive) setActiveId(id);
          },
          onUpdate: (self) => {
            forestWorld.setProgress(id, self.progress);
            handleRef.current?.setProgress(id, self.progress);
          },
          onRefresh: (self) => {
            forestWorld.setProgress(id, self.progress);
            handleRef.current?.setProgress(id, self.progress);
            if (self.isActive) setActiveId(id);
          },
        }),
      );
    });

    // Initial landmark for reloads that land mid-page.
    const probe = window.scrollY + window.innerHeight * 0.55;
    let initial: JourneySceneId = JOURNEY_SCENES[0].id;
    for (const chapter of chapters) {
      const id = chapter.dataset.jjChapter as JourneySceneId | undefined;
      if (!id) continue;
      const top = chapter.getBoundingClientRect().top + window.scrollY;
      if (top <= probe) initial = id;
    }
    setActiveId(initial);
    forestWorld.setScene(initial);

    let disposed = false;
    let refreshFrame = 0;
    const refresh = () => {
      if (disposed || refreshFrame) return;
      refreshFrame = requestAnimationFrame(() => {
        refreshFrame = 0;
        if (disposed) return;
        ScrollTrigger.refresh();
      });
    };
    document.fonts?.ready.then(refresh).catch(() => {});
    window.addEventListener("load", refresh);

    return () => {
      disposed = true;
      window.removeEventListener("load", refresh);
      if (refreshFrame) cancelAnimationFrame(refreshFrame);
      for (const trigger of triggers) trigger.kill();
    };
  }, []);

  return (
    <>
      <div
        ref={worldRef}
        className="jj-world quick-ecosystem-portfolio"
        data-jj-chapter={activeId}
        aria-hidden="true"
      >
        {light ? null : <canvas ref={canvasRef} className="jj-world-canvas" />}
        <div className="jj-world-vignette" />
      </div>

      {portalReady
        ? createPortal(
            <>
              <JourneyHud scenes={JOURNEY_SCENES} activeId={activeId} />
              <AmbienceControls />
              <InscriptionHotspot focused={activeId === "archive"} />
            </>,
            document.body,
          )
        : null}
    </>
  );
}
