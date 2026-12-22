"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Compass } from "lucide-react";
import type { ForestScene, JourneySceneId } from "./forestScenes";

interface JourneyHudProps {
  scenes: ForestScene[];
  activeId: JourneySceneId;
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
