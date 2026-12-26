"use client";

import { useCallback, useEffect, useRef, type MouseEvent } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Compass } from "lucide-react";
import type { ForestScene, JourneySceneId } from "./forestScenes";

interface JourneyHudProps {
  scenes: ForestScene[];
  activeId: JourneySceneId;
}

interface ActiveScrollWalk {
  raf: number;
  abort: AbortController;
}

/**
 * Living Forest waypoint rail + current landmark caption.
 * Built with Motion for React: the active halo glides between landmarks with a
 * shared layout animation, captions cross-fade on chapter change, and links
 * respond to hover/focus with restrained motion.
 */
export function JourneyHud({ scenes, activeId }: JourneyHudProps) {
  const reduce = useReducedMotion();
  const active = scenes.find((scene) => scene.id === activeId) ?? scenes[0];
  const activeIndex = scenes.findIndex((scene) => scene.id === active.id);
  const scrollWalkRef = useRef<ActiveScrollWalk | null>(null);

  const cancelScrollWalk = useCallback(() => {
    const walk = scrollWalkRef.current;
    if (!walk) return;
    scrollWalkRef.current = null;
    cancelAnimationFrame(walk.raf);
    walk.abort.abort();
  }, []);

  useEffect(() => {
    return () => cancelScrollWalk();
  }, [cancelScrollWalk]);

  /* Walk the page to a landmark instead of teleporting: the scroll and the
     trail camera both glide, and any wheel/touch/key input hands control back
     immediately. Reduced motion keeps the native instant anchor jump. */
  const onLandmarkClick = (event: MouseEvent<HTMLAnchorElement>, href: string) => {
    if (
      reduce ||
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return;
    }
    const target = document.querySelector<HTMLElement>(href);
    if (!target) return;
    event.preventDefault();
    cancelScrollWalk();

    const navOffset = 72; // matches the 4.5rem scroll-margin-top on chapters
    const startY = window.scrollY;
    const maxY = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    const destY = Math.min(
      maxY,
      Math.max(0, target.getBoundingClientRect().top + startY - navOffset),
    );
    const delta = destY - startY;
    const commitHash = () => {
      try {
        window.history.replaceState(null, "", href);
      } catch {
        /* hash update is optional */
      }
    };
    if (Math.abs(delta) < 2) {
      commitHash();
      return;
    }

    const duration = Math.min(2600, Math.max(650, 560 + Math.abs(delta) * 0.76));
    const abort = new AbortController();
    const stopOnInput = () => cancelScrollWalk();
    for (const type of ["wheel", "touchstart", "pointerdown", "keydown"] as const) {
      window.addEventListener(type, stopOnInput, { passive: true, signal: abort.signal });
    }
    // Sine ease has a gentle peak velocity (1.57× average vs 3× for cubic),
    // so a long walk through several chapters never lunges.
    const easeInOutSine = (t: number) => 0.5 - 0.5 * Math.cos(Math.PI * t);
    const walk: ActiveScrollWalk = { raf: 0, abort };
    scrollWalkRef.current = walk;
    let start = -1;

    const step = (now: number) => {
      if (scrollWalkRef.current !== walk) return;
      if (start < 0) start = now;
      const t = Math.min(1, Math.max(0, (now - start) / duration));
      // "instant" bypasses the global CSS scroll-behavior: smooth, so this
      // rAF timeline is the only easing driving the walk.
      window.scrollTo({ top: startY + delta * easeInOutSine(t), left: 0, behavior: "instant" });
      if (t < 1) {
        walk.raf = requestAnimationFrame(step);
      } else {
        commitHash();
        cancelScrollWalk();
      }
    };
    walk.raf = requestAnimationFrame(step);
  };

  return (
    <nav className="jj-hud" aria-label="Living forest landmarks" data-jj-active={active.id}>
      <div className="jj-hud-current">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={active.id}
            className="jj-hud-current-inner"
            initial={reduce ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, y: -8 }}
            transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
          >
            <span className="jj-hud-current-kicker">
              <Compass className="h-3 w-3" aria-hidden="true" />
              Landmark {active.number} / {String(scenes.length).padStart(2, "0")}
            </span>
            <span className="jj-hud-current-label" data-jj-current-label>
              {active.label}
            </span>
            <span className="jj-hud-current-note">{active.note}</span>
          </motion.div>
        </AnimatePresence>
      </div>

      <ol className="jj-hud-rail">
        {scenes.map((scene, index) => {
          const isActive = scene.id === active.id;
          const passed = index < activeIndex;
          return (
            <li key={scene.id}>
              <motion.a
                href={scene.href}
                className={`jj-hud-link${isActive ? " is-active" : ""}${passed ? " is-passed" : ""}`}
                data-jj-hud={scene.id}
                aria-label={`Landmark ${scene.number}: ${scene.label}`}
                aria-current={isActive ? "location" : undefined}
                onClick={(event) => onLandmarkClick(event, scene.href)}
                whileHover={reduce ? undefined : { x: -4 }}
                whileTap={reduce ? undefined : { scale: 0.96 }}
                transition={{ type: "spring", stiffness: 420, damping: 30 }}
              >
                <span className="jj-hud-label">
                  <span className="jj-hud-label-num">{scene.number}</span>
                  {scene.label}
                </span>
                <span className="jj-hud-num">{scene.number}</span>
                <span className="jj-hud-dot" aria-hidden="true">
                  {isActive ? (
                    <motion.span
                      layoutId="jj-hud-halo"
                      className="jj-hud-halo"
                      transition={
                        reduce
                          ? { duration: 0 }
                          : { type: "spring", stiffness: 360, damping: 32, mass: 0.7 }
                      }
                    />
                  ) : null}
                </span>
              </motion.a>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
