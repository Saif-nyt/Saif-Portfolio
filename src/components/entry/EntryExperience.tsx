"use client";

import { useCallback, useEffect, useRef, useState, type AnimationEvent } from "react";
import { usePathname } from "next/navigation";
import { ArrowRight, ArrowUpRight, Compass } from "lucide-react";
import { setStoredMode, useGameMode, type GameMode } from "@/lib/mode";
import { variantFromPath } from "@/components/environment/quick/variant";
import { EcosystemScene } from "@/components/environment/quick/EcosystemScene";

/**
 * First-visit threshold between the two complete portfolio experiences.
 *
 * The server renders the gate; a tiny head script sets data-entry before
 * paint so returning visitors never see it flash. Choosing a mode writes
 * the existing mode key and lets the underlying shell mount the matching
 * experience while the gate performs its exit transition.
 */
export function EntryExperience() {
  const [mode] = useGameMode();
  const pathname = usePathname();
  const [selected, setSelected] = useState<GameMode | null>(null);
  const [gone, setGone] = useState(false);
  const gateRef = useRef<HTMLDivElement>(null);
  const timerRef = useRef<number | null>(null);
  const finishedRef = useRef(false);

  const visible = mode === null;
  const leaving = selected !== null;
  const render = !gone && (visible || leaving);

  const finish = useCallback(() => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    const root = document.documentElement;
    delete root.dataset.entryTransition;
    root.dataset.entry = "done";
    setGone(true);
    const landing = document.querySelector<HTMLElement>("#main-content");
    if (landing) {
      landing.tabIndex = -1;
      landing.focus({ preventScroll: true });
    }
  }, []);

  const choose = useCallback((next: GameMode) => {
    if (selected) return;
    const root = document.documentElement;
    // Keep the gate's own scene as the visible background while the wipe
    // runs. The destination scene is mounted underneath, but paused so the
    // two copies cannot shimmer against each other.
    root.dataset.entered = next;
    root.dataset.entryTransition = next;
    setSelected(next);
    setStoredMode(next);
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // The wipe must finish, not be cut off by a wall-clock timer: on a slow
    // device the animation timeline can lag behind. The animation-end event
    // finishes it; this longer timeout is only a safety net if it never fires.
    timerRef.current = window.setTimeout(finish, reduced ? 0 : 5000);
  }, [finish, selected]);

  const onGateAnimationEnd = useCallback(
    (event: AnimationEvent<HTMLDivElement>) => {
      if (event.target !== event.currentTarget) return;
      if (event.animationName !== "entry-gate-out") return;
      finish();
    },
    [finish],
  );

  useEffect(() => {
    if (!visible) return;
    const gate = gateRef.current;
    if (!gate) return;

    const body = document.body;
    const previousOverflow = body.style.overflow;
    const previousPadding = body.style.paddingRight;
    const scrollbar = Math.max(0, window.innerWidth - document.documentElement.clientWidth);
    body.style.overflow = "hidden";
    if (scrollbar > 0) body.style.paddingRight = `${scrollbar}px`;

    const shielded = Array.from(body.children).filter(
      (node): node is HTMLElement =>
        node instanceof HTMLElement && node !== gate && !node.dataset.entryKeep,
    );
    for (const node of shielded) {
      if (!node.hasAttribute("inert")) {
        node.setAttribute("inert", "");
        node.dataset.entryInert = "true";
      }
    }

    const focusTimer = window.setTimeout(() => gate.focus({ preventScroll: true }), 80);

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Tab" || !gate) return;
      const focusable = gate.querySelectorAll<HTMLElement>(
        'button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
      );
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      if (event.shiftKey && (active === first || !gate.contains(active))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener("keydown", onKeyDown);
      body.style.overflow = previousOverflow;
      body.style.paddingRight = previousPadding;
      for (const node of shielded) {
        if (node.dataset.entryInert === "true") {
          node.removeAttribute("inert");
          delete node.dataset.entryInert;
        }
      }
    };
  }, [visible]);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  if (!render) return null;

  const variant = variantFromPath(pathname);
  const isLeaving = leaving || !visible;

  return (
    <>
      <div
        ref={gateRef}
        className={`entry-gate${isLeaving ? " is-leaving" : ""}`}
      data-choice={selected ?? "none"}
      role="dialog"
      aria-modal="true"
      tabIndex={-1}
      aria-labelledby="entry-title"
      aria-describedby="entry-description"
      onAnimationEnd={onGateAnimationEnd}
    >
      <div className="entry-art">
        <EcosystemScene variant={variant} className="entry-ecosystem" />
      </div>
      <div className="entry-scrim" aria-hidden="true" />
      <div className="entry-light" aria-hidden="true" />

      <div className="entry-shell">
        <header className="entry-top">
          <div className="entry-identity">
            <span className="entry-seal" aria-hidden="true">SI</span>
            <span className="entry-identity-text">
              <strong>T. M. SAIFUL ISLAM</strong>
              <span>Full-stack developer · growth engineer</span>
            </span>
          </div>
          <span className="entry-coordinate">ARRIVAL / 001</span>
        </header>

        <main className="entry-main">
          <section className="entry-copy" aria-label="Choose an experience">
            <p className="entry-eyebrow">
              <span className="entry-pulse" aria-hidden="true" />
              NEBULA · A LIVING PORTFOLIO
            </p>
            <h2 id="entry-title" className="entry-title">
              Two ways to explore <em>my digital world.</em>
            </h2>
            <p id="entry-description" className="entry-description">
              Step into the interactive 3D world — or go straight to the work.
              Both lead to the same projects, experience and services.
            </p>

            <div className="entry-actions">
              <button
                type="button"
                className="entry-action entry-action-primary"
                onClick={() => choose("immersive")}
              >
                <span className="entry-action-icon" aria-hidden="true">
                  <Compass className="h-5 w-5" />
                </span>
                <span className="entry-action-copy">
                  <span className="entry-action-kicker">01 · IMMERSIVE</span>
                  <strong>Enter the World</strong>
                  <span className="entry-action-note">Explore the interactive 3D world</span>
                </span>
                <ArrowUpRight className="entry-action-arrow h-5 w-5" aria-hidden="true" />
              </button>

              <button
                type="button"
                className="entry-action entry-action-secondary"
                onClick={() => choose("quick")}
              >
                <span className="entry-action-copy">
                  <span className="entry-action-kicker">02 · DIRECT</span>
                  <strong>View my 2D portfolio</strong>
                  <span className="entry-action-note">
                    Prefer a simpler experience? Go straight to the projects, services and contact.
                  </span>
                </span>
                <ArrowRight className="entry-action-arrow h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <p className="entry-reassurance">
              No wrong turns — both are the full portfolio. You can switch at any time.
            </p>
          </section>

          <aside className="entry-aside" aria-hidden="true">
            <span className="entry-aside-line" />
            <p>
              THE FOREST IS LISTENING
              <span>Move your cursor. Watch the world answer.</span>
            </p>
          </aside>
        </main>

        <footer className="entry-foot">
          <span>EST. 2021 · DHAKA, BD</span>
          <span className="entry-foot-hint">Choose a path to continue</span>
          <span>NEBULA / 2.0</span>
        </footer>
      </div>

        <span className="entry-exit-wipe" aria-hidden="true" />
      </div>
      {isLeaving ? <span className="entry-wipe-seam is-active" aria-hidden="true" /> : null}
    </>
  );
}