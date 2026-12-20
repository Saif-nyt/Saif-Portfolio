"use client";

/* eslint-disable @next/next/no-img-element -- environment plates are pre-sized
   AVIF/WebP art loaded through <picture>/lazy hydration, not content images. */

import { useCallback, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { JungleSpores } from "./JungleSpores";

type SceneId = "entrance" | "explorer" | "skills" | "forest" | "final";

interface JourneyPlate {
  src: string;
  width: number;
  height: number;
  slot: "a" | "b" | "c" | "d";
  depth: number;
  dir: 1 | -1;
  /** Kept on phones (the mobile composition uses fewer, hand-placed plates). */
  mobile: boolean;
  fungus?: boolean;
}

interface JourneyScene {
  id: SceneId;
  number: string;
  label: string;
  href: string;
  plates: JourneyPlate[];
}

/**
 * Five chapters, five photographic environments.
 *
 * Every background is a pre-graded 16:9 (desktop) / 9:16 (phone) plate and
 * every foreground element is a locally hosted, alpha-cut foliage plate.
 * Layers are driven exclusively by transform/opacity in GSAP.
 */
const SCENES: JourneyScene[] = [
  {
    id: "entrance",
    number: "01",
    label: "The Entrance",
    href: "#journey-entrance",
    plates: [
      { src: "/assets/jungle/monstera-leaf.webp", width: 1471, height: 1500, slot: "a", depth: 1.15, dir: 1, mobile: true },
      { src: "/environment/quick/fern-near.webp", width: 950, height: 1424, slot: "b", depth: 0.85, dir: -1, mobile: false },
      { src: "/environment/quick/branch-lit.webp", width: 596, height: 1360, slot: "c", depth: 0.62, dir: 1, mobile: false },
      { src: "/assets/jungle/frond-fine.webp", width: 667, height: 1000, slot: "d", depth: 0.55, dir: -1, mobile: false },
    ],
  },
  {
    id: "explorer",
    number: "02",
    label: "The Explorer",
    href: "#journey-explorer",
    plates: [
      { src: "/assets/jungle/fern-fan.webp", width: 733, height: 1100, slot: "a", depth: 1.0, dir: -1, mobile: true },
      { src: "/assets/jungle/frond-fine.webp", width: 667, height: 1000, slot: "b", depth: 0.78, dir: 1, mobile: false },
      { src: "/assets/jungle/monstera-leaf.webp", width: 1471, height: 1500, slot: "c", depth: 1.12, dir: -1, mobile: false },
      { src: "/environment/quick/branch-near.webp", width: 748, height: 1709, slot: "d", depth: 0.6, dir: 1, mobile: false },
    ],
  },
  {
    id: "skills",
    number: "03",
    label: "The Skills Clearing",
    href: "#journey-skills",
    plates: [
      { src: "/assets/jungle/monstera-leaf.webp", width: 1471, height: 1500, slot: "a", depth: 1.05, dir: -1, mobile: true },
      { src: "/environment/quick/fern-near.webp", width: 950, height: 1424, slot: "b", depth: 0.86, dir: 1, mobile: false },
      { src: "/environment/quick/fungus-b.webp", width: 480, height: 480, slot: "c", depth: 0.5, dir: -1, mobile: true, fungus: true },
      { src: "/assets/jungle/frond-fine.webp", width: 667, height: 1000, slot: "d", depth: 0.6, dir: 1, mobile: false },
    ],
  },
  {
    id: "forest",
    number: "04",
    label: "The Project Forest",
    href: "#journey-forest",
    plates: [
      { src: "/assets/jungle/monstera-leaf.webp", width: 1471, height: 1500, slot: "a", depth: 1.15, dir: 1, mobile: true },
      { src: "/environment/quick/fern-near.webp", width: 950, height: 1424, slot: "b", depth: 0.88, dir: -1, mobile: false },
      { src: "/environment/quick/branch-near.webp", width: 748, height: 1709, slot: "c", depth: 0.62, dir: -1, mobile: false },
      { src: "/environment/quick/vine-near.webp", width: 504, height: 1900, slot: "d", depth: 0.54, dir: 1, mobile: false },
    ],
  },
  {
    id: "final",
    number: "05",
    label: "The Final Destination",
    href: "#journey-final",
    plates: [
      { src: "/assets/jungle/monstera-leaf.webp", width: 1471, height: 1500, slot: "a", depth: 1.05, dir: -1, mobile: true },
      { src: "/assets/jungle/fern-fan.webp", width: 733, height: 1100, slot: "b", depth: 0.94, dir: 1, mobile: true },
      { src: "/environment/quick/fungus-b.webp", width: 480, height: 480, slot: "c", depth: 0.5, dir: -1, mobile: false, fungus: true },
      { src: "/environment/quick/vine-near.webp", width: 504, height: 1900, slot: "d", depth: 0.56, dir: 1, mobile: false },
    ],
  },
];

const EAGER_PLATE = SCENES[0].plates[0];

function SceneLayer({
  scene,
  index,
  onEntranceLoad,
}: {
  scene: JourneyScene;
  index: number;
  onEntranceLoad: () => void;
}) {
  const eager = index === 0;
  const base = `/assets/jungle/${scene.id}`;

  return (
    <div
      className="jj-scene"
      data-jj-scene={scene.id}
      data-jj-index={index}
      aria-hidden="true"
    >
      <div className="jj-bg" data-jj-bg>
        <picture className="jj-picture">
          {eager ? (
            <>
              <source media="(max-width: 767px)" type="image/avif" srcSet={`${base}-mobile.avif`} />
              <source media="(max-width: 767px)" type="image/webp" srcSet={`${base}-mobile.webp`} />
              <source type="image/avif" srcSet={`${base}-desktop.avif`} />
              <source type="image/webp" srcSet={`${base}-desktop.webp`} />
              <img
                src={`${base}-desktop.webp`}
                alt=""
                width={1920}
                height={1080}
                fetchPriority="high"
                decoding="async"
                draggable={false}
                onLoad={onEntranceLoad}
                onError={onEntranceLoad}
              />
            </>
          ) : (
            <>
              <source media="(max-width: 767px)" type="image/avif" data-jj-srcset={`${base}-mobile.avif`} />
              <source media="(max-width: 767px)" type="image/webp" data-jj-srcset={`${base}-mobile.webp`} />
              <source type="image/avif" data-jj-srcset={`${base}-desktop.avif`} />
              <source type="image/webp" data-jj-srcset={`${base}-desktop.webp`} />
              <img
                data-jj-src={`${base}-desktop.webp`}
                alt=""
                width={1920}
                height={1080}
                decoding="async"
                draggable={false}
              />
            </>
          )}
        </picture>
      </div>

      <div className="jj-scene-tint" />
      <div className="jj-glow" />

      {scene.plates.map((plate) => {
        const isEagerPlate = eager && plate.slot === EAGER_PLATE.slot;
        return (
          <div
            key={plate.slot}
            className={[
              "jj-plate",
              `jj-plate--${plate.slot}`,
              plate.mobile ? "jj-plate--mobile" : "",
              plate.fungus ? "jj-plate--fungus" : "",
            ]
              .filter(Boolean)
              .join(" ")}
          >
            <div
              className="jj-plate-move"
              data-jj-depth={plate.depth}
              data-jj-dir={plate.dir}
            >
              {isEagerPlate ? (
                <img
                  src={plate.src}
                  width={plate.width}
                  height={plate.height}
                  alt=""
                  draggable={false}
                  decoding="async"
                  fetchPriority="high"
                />
              ) : (
                <img
                  data-jj-src={plate.src}
                  width={plate.width}
                  height={plate.height}
                  alt=""
                  draggable={false}
                  decoding="async"
                />
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function JungleJourney() {
  const worldRef = useRef<HTMLDivElement>(null);

  const markPainted = useCallback(() => {
    const world = worldRef.current;
    if (!world || world.dataset.quickPainted === "true") return;
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        if (worldRef.current) worldRef.current.dataset.quickPainted = "true";
      });
    });
  }, []);

  useEffect(() => {
    const world = worldRef.current;
    if (!world) return;

    const sceneEls = Array.from(world.querySelectorAll<HTMLElement>("[data-jj-scene]"));
    const sceneById = new Map<string, HTMLElement>();
    for (const el of sceneEls) {
      const id = el.dataset.jjScene;
      if (id) sceneById.set(id, el);
    }

    const rootEl = document.querySelector<HTMLElement>("[data-journey-root]");
    const zoneEls = rootEl
      ? Array.from(rootEl.querySelectorAll<HTMLElement>("[data-journey-zone]")).filter((zone) => {
          const id = zone.dataset.journeyZone;
          return Boolean(id && sceneById.has(id));
        })
      : [];

    const footer = document.querySelector<HTMLElement>("body > footer");
    const hudLinks = Array.from(world.ownerDocument.querySelectorAll<HTMLElement>("[data-jj-hud]"));
    const currentNum = document.querySelector<HTMLElement>("[data-jj-current-num]");
    const currentLabel = document.querySelector<HTMLElement>("[data-jj-current-label]");
    const cameraEl = world.querySelector<HTMLElement>(".jj-camera");

    // ---------------------------------------------------------------
    // Lazy assets: only the active/approaching chapter loads its plates.
    // Desktop-only foreground plates are skipped on phones, and hydrated
    // if the viewport later grows past the mobile breakpoint.
    // ---------------------------------------------------------------
    const hydratePlates = (sceneEl: HTMLElement) => {
      sceneEl.querySelectorAll<HTMLImageElement>("img[data-jj-src]").forEach((img) => {
        const plate = img.closest<HTMLElement>(".jj-plate");
        if (plate && plate.getClientRects().length === 0) return;
        const value = img.dataset.jjSrc;
        if (!value) return;
        img.src = value;
        img.removeAttribute("data-jj-src");
      });
    };

    const deferredHydration = new Set<number>();

    const hydrateLater = (sceneEl: HTMLElement) => {
      // The entrance's primary leaf and background are already eager; load
      // its secondary framing plates just after first paint so they never
      // compete with the hero for the critical path.
      const timer = window.setTimeout(() => {
        deferredHydration.delete(timer);
        hydratePlates(sceneEl);
      }, 280);
      deferredHydration.add(timer);
    };

    const upgradeSources = (sceneEl: HTMLElement) => {
      if (sceneEl.dataset.jjLoaded === "true") return;
      sceneEl.dataset.jjLoaded = "true";
      sceneEl.querySelectorAll<HTMLSourceElement>("source[data-jj-srcset]").forEach((source) => {
        const value = source.dataset.jjSrcset;
        if (!value) return;
        source.srcset = value;
        source.removeAttribute("data-jj-srcset");
      });
    };

    const activateScene = (sceneEl: HTMLElement | undefined) => {
      if (!sceneEl) return;
      upgradeSources(sceneEl);
      hydratePlates(sceneEl);
    };

    const activateForZone = (zone: HTMLElement) => {
      const id = zone.dataset.journeyZone;
      if (id) activateScene(sceneById.get(id));
    };

    if (zoneEls.length > 0) {
      const firstId = zoneEls[0].dataset.journeyZone;
      const firstSceneEl = firstId ? sceneById.get(firstId) : undefined;
      if (firstSceneEl) {
        upgradeSources(firstSceneEl);
        // Always schedule (not only on first upgrade): under React Strict
        // Mode the effect re-runs against the same DOM, where the scene is
        // already marked loaded but its deferred plates still need hydrating.
        hydrateLater(firstSceneEl);
      }
    }

    let zoneObserver: IntersectionObserver | null = null;
    if ("IntersectionObserver" in window && zoneEls.length > 0) {
      zoneObserver = new IntersectionObserver(
        (entries, observer) => {
          for (const entry of entries) {
            if (!entry.isIntersecting) continue;
            activateForZone(entry.target as HTMLElement);
            observer.unobserve(entry.target);
          }
        },
        // No rootMargin: the next chapter starts loading as soon as it enters
        // the viewport, not at page load. threshold 0.01 keeps the adjacent
        // below-the-fold zone from intersecting at scroll 0.
        { rootMargin: "0px", threshold: 0.01 },
      );
      zoneEls.forEach((zone) => zoneObserver?.observe(zone));
    } else {
      sceneEls.forEach((el) => activateScene(el));
    }

    let resizeTimer = 0;
    const onResize = () => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => {
        sceneEls.forEach((el) => {
          if (el.dataset.jjLoaded === "true") hydratePlates(el);
        });
      }, 200);
    };
    window.addEventListener("resize", onResize, { passive: true });

    // Boot veil hand-off: cached images may already be complete.
    const entranceImg = world.querySelector<HTMLImageElement>(
      '[data-jj-scene="entrance"] .jj-bg img',
    );
    if (entranceImg?.complete) markPainted();

    // ---------------------------------------------------------------
    // Scroll motion (GSAP + ScrollTrigger), reduced-motion fallback.
    // ---------------------------------------------------------------
    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    let disposed = false;
    let runId = 0;
    let ctx: { revert: () => void } | null = null;
    const createdTriggers: Array<{ kill: (revert?: boolean) => void }> = [];
    const runCleanups: Array<() => void> = [];
    let scrollTimer = 0;

    const markScrolling = () => {
      if (world.dataset.jjScrolling !== "true") {
        world.dataset.jjScrolling = "true";
      }
      window.clearTimeout(scrollTimer);
      scrollTimer = window.setTimeout(() => {
        delete world.dataset.jjScrolling;
      }, 180);
    };

    const setActiveChapter = (sceneId: string) => {
      const scene = SCENES.find((item) => item.id === sceneId);
      if (!scene) return;
      for (const link of hudLinks) {
        const on = link.dataset.jjHud === sceneId;
        link.classList.toggle("is-active", on);
        if (on) link.setAttribute("aria-current", "location");
        else link.removeAttribute("aria-current");
      }
      if (currentNum) currentNum.textContent = scene.number;
      if (currentLabel) currentLabel.textContent = scene.label;
    };

    const cleanupRun = () => {
      for (const cleanup of runCleanups.splice(0)) cleanup();
      for (const trigger of createdTriggers.splice(0)) trigger.kill();
      ctx?.revert();
      ctx = null;
      window.clearTimeout(scrollTimer);
      delete world.dataset.jjScrolling;
      delete world.dataset.jjReduced;
      for (const el of sceneEls) {
        el.classList.remove("is-active", "is-current");
        delete el.dataset.jjCovered;
      }
    };

    const setupReduced = () => {
      world.dataset.jjReduced = "true";
      const setCurrent = (sceneId: string) => {
        for (const el of sceneEls) {
          el.classList.toggle("is-current", el.dataset.jjScene === sceneId);
        }
        setActiveChapter(sceneId);
      };
      setCurrent(SCENES[0].id);

      if (!("IntersectionObserver" in window) || zoneEls.length === 0) {
        sceneEls.forEach((el) => activateScene(el));
        return;
      }

      const observer = new IntersectionObserver(
        (entries) => {
          let currentId: string | null = null;
          for (const entry of entries) {
            if (!entry.isIntersecting) continue;
            const id = (entry.target as HTMLElement).dataset.journeyZone;
            if (id) currentId = id;
          }
          if (currentId) setCurrent(currentId);
        },
        { rootMargin: "-45% 0px -45% 0px", threshold: 0 },
      );
      zoneEls.forEach((zone) => observer.observe(zone));
      runCleanups.push(() => observer.disconnect());
    };

    const setupMotion = async (run: number) => {
      const [{ gsap }, { ScrollTrigger }] = await Promise.all([
        import("gsap"),
        import("gsap/ScrollTrigger"),
      ]);
      if (disposed || run !== runId) return;

      gsap.registerPlugin(ScrollTrigger);
      // Mobile browser chrome collapsing/expanding fires viewport resizes that
      // would otherwise trigger refreshes and scrub jumps mid-scroll.
      ScrollTrigger.config({ ignoreMobileResize: true });

      type CoverEntry = {
        sceneEl: HTMLElement;
        nextSceneEl: HTMLElement;
        covered: boolean;
      };
      const coverEntries: CoverEntry[] = [];
      const activeSyncs: Array<() => void> = [];
      // A chapter is hidden only once the chapter stacked directly above it
      // reports opacity 1 (fully opaque), and is revealed the moment that
      // chapter starts fading again. Reading the next chapter's tweened
      // opacity (instead of this chapter's own progress) keeps the two scrub
      // smoothing tweens from racing each other at the boundary.
      const syncCovered = () => {
        for (const entry of coverEntries) {
          const nextOpacity = Number.parseFloat(entry.nextSceneEl.style.opacity || "0");
          const shouldCover = nextOpacity >= 0.999;
          if (shouldCover === entry.covered) continue;
          entry.covered = shouldCover;
          if (entry.covered) entry.sceneEl.dataset.jjCovered = "true";
          else delete entry.sceneEl.dataset.jjCovered;
        }
      };

      ctx = gsap.context(() => {
        const firstScene = sceneById.get(SCENES[0].id);
        const viewportHeight = Math.max(1, window.innerHeight);
        const maxScroll = Math.max(
          0,
          document.documentElement.scrollHeight - viewportHeight,
        );

        // Initial poses for every chapter.
        for (const el of sceneEls) {
          const isFirst = el === firstScene;
          delete el.dataset.jjCovered;
          gsap.set(el, { autoAlpha: isFirst ? 1 : 0 });
          const bg = el.querySelector<HTMLElement>("[data-jj-bg]");
          if (bg) {
            gsap.set(bg, {
              scale: isFirst ? 1.07 : 1.16,
              yPercent: isFirst ? 0 : -4,
              xPercent: 0,
              transformOrigin: "50% 56%",
            });
          }
          const moves = Array.from(el.querySelectorAll<HTMLElement>("[data-jj-depth]"));
          moves.forEach((move, moveIndex) => {
            const depth = Number(move.dataset.jjDepth ?? "1");
            const dir = Number(move.dataset.jjDir ?? (moveIndex % 2 === 0 ? 1 : -1));
            gsap.set(move, {
              xPercent: dir * (isFirst ? 7 : 9) * depth,
              yPercent: (isFirst ? 5 : 10) * depth,
              transformOrigin: "50% 80%",
            });
          });
        }
        firstScene?.classList.add("is-active");

        type PositionedTrigger = {
          start: number;
          end: number;
          scroll: () => number;
        };

        zoneEls.forEach((zone, index) => {
          const id = zone.dataset.journeyZone;
          const sceneEl = id ? sceneById.get(id) : undefined;
          if (!sceneEl || !id) return;

          const isFirst = index === 0;
          const nextZone = zoneEls[index + 1];
          const bg = sceneEl.querySelector<HTMLElement>("[data-jj-bg]");
          const moves = Array.from(sceneEl.querySelectorAll<HTMLElement>("[data-jj-depth]"));

          // One scroll-scrubbed timeline per chapter. Timeline time is measured
          // in scroll pixels: the crossfade/camera settle occupies the first
          // 50vh, and forward travel occupies the remaining chapter distance.
          // Both phases share a single playhead, so no two scrub tweens ever
          // write to the same element/transform.
          const scrollY = window.scrollY || 0;
          const zoneTop = zone.getBoundingClientRect().top + scrollY;
          const nextTop = nextZone
            ? nextZone.getBoundingClientRect().top + scrollY
            : maxScroll + viewportHeight;
          const startY = isFirst ? 0 : zoneTop - 0.92 * viewportHeight;
          const endY = nextZone ? nextTop - 0.42 * viewportHeight : maxScroll;
          const totalPx = Math.max(1, endY - startY);
          const fadePx = isFirst
            ? 0
            : Math.max(1, Math.min(totalPx, 0.5 * viewportHeight));
          const travelPx = Math.max(1, totalPx - fadePx);

          let activeState: boolean | null = null;
          const syncActive = (self: PositionedTrigger) => {
            const y = self.scroll();
            // The final chapter has no successor: keep it live even while
            // mobile rubber-band scrolling reports values past max scroll.
            const active = y >= self.start - 2 && (!nextZone || y <= self.end + 2);
            if (active === activeState) return;
            activeState = active;
            sceneEl.classList.toggle("is-active", active);
          };

          const tl = gsap.timeline({
            defaults: { ease: "none" },
            scrollTrigger: {
              trigger: zone,
              start: isFirst ? "top top" : "top 92%",
              endTrigger: nextZone ?? footer ?? zone,
              end: nextZone ? "top 42%" : "bottom bottom",
              scrub: 0.9,
              invalidateOnRefresh: true,
              onUpdate: (self: PositionedTrigger) => {
                markScrolling();
                syncActive(self);
              },
              onToggle: syncActive,
              onRefresh: syncActive,
            },
          });

          // ScrollTrigger can run callbacks before start/end settle (notably
          // on a mid-page reload); re-evaluate against the final values after
          // every refresh so the current chapter's ambience is never paused.
          activeSyncs.push(() => {
            const trigger = tl.scrollTrigger as PositionedTrigger | undefined;
            if (trigger) syncActive(trigger);
          });

          // 1. Incoming chapter: crossfade + camera settle from a slightly
          //    closer position so the new environment walks into place.
          if (!isFirst) {
            tl.to(sceneEl, { autoAlpha: 1, duration: fadePx, ease: "power1.inOut" }, 0);
            if (bg) {
              tl.fromTo(
                bg,
                { scale: 1.16, yPercent: -4, xPercent: 0 },
                {
                  scale: 1.07,
                  yPercent: 0,
                  xPercent: 0,
                  duration: fadePx,
                  ease: "power2.out",
                },
                0,
              );
            }
            moves.forEach((move, moveIndex) => {
              const depth = Number(move.dataset.jjDepth ?? "1");
              const dir = Number(move.dataset.jjDir ?? (moveIndex % 2 === 0 ? 1 : -1));
              tl.fromTo(
                move,
                { xPercent: dir * 9 * depth, yPercent: 10 * depth },
                {
                  xPercent: dir * 2 * depth,
                  yPercent: 2 * depth,
                  duration: fadePx,
                  ease: "power2.out",
                },
                0,
              );
            });
          }

          // 2. Forward travel through the chapter: slow camera dolly and
          //    layered foreground parallax until the next chapter arrives (or
          //    the page bottom for the final chapter).
          if (bg) {
            if (isFirst) {
              tl.to(
                bg,
                { scale: 1.14, yPercent: -2.5, xPercent: -1.2, duration: travelPx, ease: "none" },
                0,
              );
            } else {
              tl.to(
                bg,
                { scale: 1.15, yPercent: -3.5, xPercent: -1, duration: travelPx, ease: "none" },
                fadePx,
              );
            }
          }
          moves.forEach((move, moveIndex) => {
            const depth = Number(move.dataset.jjDepth ?? "1");
            const dir = Number(move.dataset.jjDir ?? (moveIndex % 2 === 0 ? 1 : -1));
            if (isFirst) {
              tl.to(
                move,
                {
                  xPercent: -dir * 5 * depth,
                  yPercent: -6 * depth,
                  duration: travelPx,
                  ease: "none",
                },
                0,
              );
            } else {
              tl.to(
                move,
                {
                  xPercent: -dir * 4 * depth,
                  yPercent: -9 * depth,
                  duration: travelPx,
                  ease: "none",
                },
                fadePx,
              );
            }
          });

          // 3. Stop painting/pausing this chapter once the next chapter is
          //    fully opaque above it. Every playhead update re-checks the
          //    cover state, so the change lands on the same frame as the
          //    crossfade that justifies it (including during reverse scroll).
          const nextSceneEl = nextZone
            ? sceneById.get(nextZone.dataset.journeyZone ?? "")
            : undefined;
          if (nextSceneEl) {
            coverEntries.push({ sceneEl, nextSceneEl, covered: false });
          }
          tl.eventCallback("onUpdate", syncCovered);
        });

        // ScrollTrigger may jump straight to a non-zero progress on its first
        // refresh (e.g. reloading mid-page); run the cover pass once now and
        // again after each refresh so already-passed chapters are not left
        // painted underneath.
        syncCovered();

        // Chapter HUD: one ScrollTrigger per zone, partitioned around the
        // middle of the viewport, so exactly one chapter is current.
        zoneEls.forEach((zone, index) => {
          const id = zone.dataset.journeyZone;
          if (!id) return;
          const nextZone = zoneEls[index + 1];
          const trigger = ScrollTrigger.create({
            trigger: zone,
            start: index === 0 ? "top top" : "top 55%",
            endTrigger: nextZone ?? footer ?? zone,
            end: nextZone ? "top 55%" : "bottom bottom",
            onToggle: (self: { isActive: boolean }) => {
              if (self.isActive) setActiveChapter(id);
            },
            onRefresh: (self: { isActive: boolean }) => {
              if (self.isActive) setActiveChapter(id);
            },
          });
          createdTriggers.push(trigger);
        });

        setActiveChapter(SCENES[0].id);

        // Pointer perspective shift — very small, fine pointers only.
        if (cameraEl && window.matchMedia("(pointer: fine)").matches) {
          const xTo = gsap.quickTo(cameraEl, "x", { duration: 1.5, ease: "power2.out" });
          const yTo = gsap.quickTo(cameraEl, "y", { duration: 1.5, ease: "power2.out" });
          const onPointerMove = (event: PointerEvent) => {
            if (event.pointerType === "touch") return;
            const nx = event.clientX / window.innerWidth - 0.5;
            const ny = event.clientY / window.innerHeight - 0.5;
            xTo(-nx * 20);
            yTo(-ny * 11);
          };
          const onPointerLeave = () => {
            xTo(0);
            yTo(0);
          };
          window.addEventListener("pointermove", onPointerMove, { passive: true });
          document.documentElement.addEventListener("pointerleave", onPointerLeave);
          runCleanups.push(() => {
            window.removeEventListener("pointermove", onPointerMove);
            document.documentElement.removeEventListener("pointerleave", onPointerLeave);
            gsap.set(cameraEl, { clearProps: "transform" });
          });
        }
      });

      // Layout settles after fonts decode / load; coalesce any refresh
      // requests into one per frame so triggers are never refreshed in a
      // tight burst.
      let refreshFrame = 0;
      const refresh = () => {
        if (disposed || run !== runId || refreshFrame) return;
        refreshFrame = requestAnimationFrame(() => {
          refreshFrame = 0;
          if (disposed || run !== runId) return;
          ScrollTrigger.refresh();
          for (const check of activeSyncs) check();
          syncCovered();
        });
      };
      refresh();
      document.fonts?.ready.then(refresh).catch(() => {});
      window.addEventListener("load", refresh, { once: true });
      runCleanups.push(() => {
        window.removeEventListener("load", refresh);
        if (refreshFrame) cancelAnimationFrame(refreshFrame);
      });
    };

    const boot = () => {
      if (disposed) return;
      const run = ++runId;
      cleanupRun();
      if (motionQuery.matches) {
        setupReduced();
        return;
      }
      setupMotion(run).catch((error: unknown) => {
        console.error("Jungle journey motion failed to initialise.", error);
        if (!disposed && run === runId) setupReduced();
      });
    };

    const onMotionPreferenceChange = () => boot();

    motionQuery.addEventListener("change", onMotionPreferenceChange);
    if (zoneEls.length === 0) {
      // Content zones are not mounted (e.g. a non-home quick route): keep
      // the first environment visible and skip ScrollTrigger entirely.
      sceneEls.forEach((el) => el.classList.toggle("is-active", el.dataset.jjScene === "entrance"));
      setActiveChapter(SCENES[0].id);
    } else {
      boot();
    }

    return () => {
      disposed = true;
      runId += 1;
      motionQuery.removeEventListener("change", onMotionPreferenceChange);
      cleanupRun();
      zoneObserver?.disconnect();
      for (const timer of deferredHydration) window.clearTimeout(timer);
      deferredHydration.clear();
      for (const el of sceneEls) delete el.dataset.jjLoaded;
      window.clearTimeout(resizeTimer);
      window.removeEventListener("resize", onResize);
    };
  }, [markPainted]);

  return (
    <>
      <div ref={worldRef} className="jj-world quick-ecosystem-portfolio">
        <div className="jj-camera" aria-hidden="true">
          {SCENES.map((scene, index) => (
            <SceneLayer
              key={scene.id}
              scene={scene}
              index={index}
              onEntranceLoad={markPainted}
            />
          ))}

          <div className="jj-rays">
            <span className="jj-ray jj-ray--a" />
            <span className="jj-ray jj-ray--b" />
            <span className="jj-ray jj-ray--c" />
          </div>

          <div className="jj-scrim" />
          <div className="jj-atmosphere">
            <JungleSpores />
          </div>
          <div className="jj-vignette" />
          <div className="jj-grain" />
        </div>
      </div>

      {typeof document !== "undefined"
        ? createPortal(
            <nav className="jj-hud" aria-label="Jungle journey chapters">
              <p className="jj-hud-current">
                <span className="jj-hud-current-num" data-jj-current-num>
                  01
                </span>
                <span className="jj-hud-current-label" data-jj-current-label>
                  The Entrance
                </span>
              </p>
              <ol className="jj-hud-rail">
                {SCENES.map((scene) => (
                  <li key={scene.id}>
                    <a
                      href={scene.href}
                      className={`jj-hud-link${scene.id === "entrance" ? " is-active" : ""}`}
                      data-jj-hud={scene.id}
                      aria-label={`Chapter ${scene.number}: ${scene.label}`}
                    >
                      <span className="jj-hud-label">{scene.label}</span>
                      <span className="jj-hud-num">{scene.number}</span>
                      <span className="jj-hud-dot" />
                    </a>
                  </li>
                ))}
              </ol>
            </nav>,
            document.body,
          )
        : null}
    </>
  );
}
