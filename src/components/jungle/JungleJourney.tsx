"use client";

import { memo, useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import { usePrefersReducedMotion } from "@/lib/hooks";
import { JourneyHud } from "./JourneyHud";
import { JungleSpores } from "./JungleSpores";
import { WaterfallFx } from "./WaterfallFx";
import {
  JOURNEY_SCENES,
  LAYER_NAMES,
  type ForestScene,
  type JourneySceneId,
} from "./forestScenes";

gsap.registerPlugin(useGSAP, ScrollTrigger);

type PlateLayer = "sky" | "land" | "frame" | "fg";
type Pose = { scale: number; x: number; y: number; rot: number };
type Poses = Record<"arrival" | "settled" | "depart", Record<PlateLayer, Pose>>;

/**
 * Three camera stations per chapter. Depth ordering drives everything:
 * the sky barely drifts, the landmark pushes forward slowly, the canopy
 * frame swings past the lens and the foreground rushes by fastest — laterally
 * and in scale — so the scrub reads as walking through real space.
 */
function posesFor(bend: 1 | -1): Poses {
  return {
    settled: {
      sky: { scale: 1.045, x: 0, y: 0, rot: 0 },
      land: { scale: 1.035, x: 0, y: 0, rot: 0 },
      frame: { scale: 1.05, x: 0, y: 0, rot: 0 },
      fg: { scale: 1.07, x: 0, y: 0, rot: 0 },
    },
    // Camera emerges from foliage: foreground leaves are close and off to the
    // side, then settle back as the clearing opens up.
    arrival: {
      sky: { scale: 1.085, x: -bend * 0.25, y: 0.9, rot: 0 },
      land: { scale: 1.14, x: -bend * 0.9, y: 2.2, rot: bend * 0.15 },
      frame: { scale: 1.32, x: bend * 3.8, y: 5.2, rot: bend * 0.9 },
      fg: { scale: 1.58, x: bend * 8, y: 9.5, rot: bend * 1.7 },
    },
    // Passing through toward the next landmark.
    depart: {
      sky: { scale: 1.07, x: bend * 0.45, y: -0.9, rot: 0 },
      land: { scale: 1.11, x: bend * 1.3, y: -2.1, rot: -bend * 0.12 },
      frame: { scale: 1.24, x: bend * 3.4, y: -3.2, rot: -bend * 0.55 },
      fg: { scale: 1.42, x: bend * 6.8, y: -4.4, rot: -bend * 1.3 },
    },
  };
}

const LAYER_ORIGINS: Record<PlateLayer, string> = {
  sky: "50% 52%",
  land: "50% 52%",
  frame: "50% 36%",
  fg: "50% 72%",
};

/** DOM ids of the content zones that sit in the server-rendered fallback. */
function zoneElements(sceneEls: HTMLElement[]): HTMLElement[] {
  const root = document.querySelector<HTMLElement>("[data-journey-root]");
  if (!root) return [];
  const known = new Set(sceneEls.map((el) => el.dataset.jjScene));
  return Array.from(root.querySelectorAll<HTMLElement>("[data-journey-zone]")).filter((zone) => {
    const id = zone.dataset.journeyZone;
    return Boolean(id && known.has(id));
  });
}

/**
 * Photographic plate. Every layer is loaded eagerly and decoded before its
 * scene is allowed to paint: the browser handles the desktop / mobile
 * <picture> swap natively, so nothing about a plate's sources is rewritten
 * mid-scroll (which used to blank frames on resize / fast scrolling).
 */
function PlatePicture({
  landmark,
  layer,
  priority = "auto",
}: {
  landmark: string;
  layer: PlateLayer;
  priority?: "high" | "low" | "auto";
}) {
  const base = `/assets/forest/${landmark}`;
  const mobile = (ext: string) => `${base}-mobile-${layer}.${ext}`;
  const desktop = (ext: string) => `${base}-desktop-${layer}.${ext}`;

  return (
    <picture className="jj-picture">
      <source media="(max-width: 767px)" type="image/avif" srcSet={mobile("avif")} />
      <source media="(max-width: 767px)" type="image/webp" srcSet={mobile("webp")} />
      <source type="image/avif" srcSet={desktop("avif")} />
      <source type="image/webp" srcSet={desktop("webp")} />
      <img
        src={desktop("webp")}
        alt=""
        width={3072}
        height={1728}
        loading="eager"
        decoding="async"
        draggable={false}
        fetchPriority={priority}
      />
    </picture>
  );
}

/** Distant flock crossing the open sky of a chapter, a few birds at a time. */
function DistantBirds({ period, index }: { period: number; index: number }) {
  return (
    <div className="jj-fauna">
      {[0, 1, 2].map((n) => (
        <span
          key={n}
          className={`jj-bird jj-bird--${n + 1}`}
          style={
            {
              "--bird-cycle": `${period}s`,
              "--bird-delay": `${n * 0.85 + index * 2.9}s`,
              "--bird-y": `${(n === 0 ? 23 : n === 1 ? 19.5 : 27) + index * 1.2}%`,
              "--bird-scale": `${1 - n * 0.14}`,
            } as CSSProperties
          }
        >
          <span className="jj-bird-track">
            <svg className="jj-bird-svg" viewBox="-26 -10 52 20" aria-hidden="true">
              <path
                className="jj-bird-wing"
                d="M0 0 C -5 -6 -14 -8 -23 -4 C -15 1 -7 3 0 1 Z"
              />
              <path
                className="jj-bird-wing jj-bird-wing--r"
                d="M0 0 C 5 -6 14 -8 23 -4 C 15 1 7 3 0 1 Z"
              />
            </svg>
          </span>
        </span>
      ))}
    </div>
  );
}

const JourneySceneLayer = memo(function JourneySceneLayer({
  scene,
  index,
  warm,
  waterfallAwake,
  reduced,
}: {
  scene: ForestScene;
  index: number;
  warm: boolean;
  waterfallAwake: boolean;
  reduced: boolean;
}) {
  const isFirst = index === 0;
  const isWaterfall = scene.landmark === "waterfall";
  const atmo = scene.atmosphere;
  const style = {
    "--jj-tint": atmo.tint,
    "--jj-haze-rgb": atmo.hazeTint,
    "--jj-rays": atmo.rays,
    "--jj-haze": atmo.haze,
    "--jj-light-x": `${atmo.lightX}%`,
    "--jj-light-y": `${atmo.lightY}%`,
    "--jj-sway-frame": `${21 + index * 2.4}s`,
    "--jj-sway-fg": `${15 + index * 1.9}s`,
    "--jj-sway-delay": `${-index * 3.1}s`,
  } as CSSProperties;

  return (
    <div
      className="jj-scene"
      data-jj-scene={scene.id}
      data-jj-landmark={scene.landmark}
      data-jj-index={index}
      data-jj-warm={warm ? "true" : "false"}
      style={style}
      aria-hidden="true"
    >
      <div className="jj-layer jj-layer--sky" data-jj-layer="sky">
        <PlatePicture
          landmark={scene.landmark}
          layer="sky"
          priority={isFirst ? "high" : "low"}
        />
      </div>

      <div className="jj-layer jj-layer--land" data-jj-layer="land">
        <div className="jj-visual">
          <PlatePicture
            landmark={scene.landmark}
            layer="land"
            priority={isFirst ? "high" : "low"}
          />
          {isWaterfall ? <WaterfallFx awake={waterfallAwake} reduced={reduced} /> : null}
        </div>
      </div>

      <div className="jj-grade" />

      {/* Living atmosphere: key light breathing, drifting haze, distant
          birds, volumetric rays. All independent of scroll. */}
      <div className="jj-light">
        <span className="jj-light-glow" />
      </div>
      <div className="jj-haze">
        <span className="jj-haze-blob jj-haze-blob--a" />
        <span className="jj-haze-blob jj-haze-blob--b" />
      </div>
      {atmo.birds > 0 ? <DistantBirds period={atmo.birds} index={index} /> : null}
      <div className="jj-rays">
        <span className="jj-ray jj-ray--a" />
        <span className="jj-ray jj-ray--b" />
        <span className="jj-ray jj-ray--c" />
      </div>

      <div className="jj-layer jj-layer--frame" data-jj-layer="frame">
        <div className="jj-sway jj-sway--frame">
          <PlatePicture landmark={scene.landmark} layer="frame" priority={isFirst ? "auto" : "low"} />
        </div>
      </div>

      <div className="jj-layer jj-layer--fg" data-jj-layer="fg">
        <div className="jj-sway jj-sway--fg">
          <PlatePicture landmark={scene.landmark} layer="fg" priority={isFirst ? "auto" : "low"} />
        </div>
      </div>

      {/* Scrub-only mist veil that softens the hand-off between chapters. */}
      <div className="jj-mistveil" />
    </div>
  );
});

export function JungleJourney() {
  const worldRef = useRef<HTMLDivElement>(null);
  const [activeId, setActiveId] = useState<JourneySceneId>("entrance");
  const reducedMotion = usePrefersReducedMotion();

  const markPainted = useCallback(() => {
    const world = worldRef.current;
    if (!world || world.dataset.quickPainted === "true") return;
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        if (worldRef.current) worldRef.current.dataset.quickPainted = "true";
      });
    });
  }, []);

  /* ----------------------------------------------------------------
     Paint gate: every scene waits until its four photographic plates
     have decoded, then becomes eligible for GSAP's opacity/visibility.
     The entrance also lifts the boot veil at that point.
  ---------------------------------------------------------------- */
  useEffect(() => {
    const world = worldRef.current;
    if (!world) return;
    let cancelled = false;

    const decoded = (img: HTMLImageElement) =>
      new Promise<void>((resolve) => {
        const finish = () => {
          if (img.naturalWidth > 0 && typeof img.decode === "function") {
            img.decode().then(
              () => resolve(),
              () => resolve(),
            );
          } else {
            resolve();
          }
        };
        if (img.complete) {
          finish();
        } else {
          img.addEventListener("load", finish, { once: true });
          img.addEventListener("error", () => resolve(), { once: true });
        }
      });

    const sceneEls = Array.from(world.querySelectorAll<HTMLElement>("[data-jj-scene]"));
    for (const sceneEl of sceneEls) {
      const imgs = Array.from(sceneEl.querySelectorAll<HTMLImageElement>("img"));
      Promise.all(imgs.map(decoded)).then(() => {
        if (cancelled) return;
        sceneEl.dataset.jjReady = "true";
        if (sceneEl.dataset.jjScene === JOURNEY_SCENES[0].id) markPainted();
      });
    }

    return () => {
      cancelled = true;
    };
  }, [markPainted]);

  /* ----------------------------------------------------------------
     GSAP + ScrollTrigger — one scrubbed timeline per chapter, one
     shared playhead per chapter, layers moving at four depths plus
     scrub-revealed FX (rays, key light, mist veil). All triggers live
     inside useGSAP's context and revert on cleanup.
  ---------------------------------------------------------------- */
  useGSAP(
    () => {
      const world = worldRef.current;
      if (!world || reducedMotion) return;

      const sceneEls = Array.from(world.querySelectorAll<HTMLElement>("[data-jj-scene]"));
      const zoneEls = zoneElements(sceneEls);
      if (zoneEls.length === 0) return;

      const sceneById = new Map<string, HTMLElement>();
      for (const el of sceneEls) {
        const id = el.dataset.jjScene;
        if (id) sceneById.set(id, el);
      }
      const footer = document.querySelector<HTMLElement>("body > footer");

      // Mobile browser chrome collapsing/expanding fires viewport resizes that
      // would otherwise trigger refreshes and scrub jumps mid-scroll.
      ScrollTrigger.config({ ignoreMobileResize: true });

      const getLayer = (sceneEl: HTMLElement, layer: PlateLayer) =>
        sceneEl.querySelector<HTMLElement>(`[data-jj-layer="${layer}"]`);
      const getFx = (sceneEl: HTMLElement) => ({
        rays: sceneEl.querySelector<HTMLElement>(".jj-rays"),
        light: sceneEl.querySelector<HTMLElement>(".jj-light"),
        veil: sceneEl.querySelector<HTMLElement>(".jj-mistveil"),
      });

      // A chapter stops painting only once the chapter stacked directly above
      // it is opaque (>= 0.999) and resumes the instant that chapter begins
      // fading (< 0.997). Both thresholds sit inside 0.3% opacity, so the
      // discrete visibility flip is below perception while the hysteresis band
      // keeps it from chattering around the boundary. The outgoing chapter
      // never fades out underneath the incoming one, so the crossfade can
      // never dip to the page background (the classic dark "flash").
      type CoverEntry = { sceneEl: HTMLElement; nextSceneEl: HTMLElement; covered: boolean };
      const coverEntries: CoverEntry[] = [];
      const COVER_ON = 0.999;
      const COVER_OFF = 0.997;
      const syncCovered = () => {
        for (const entry of coverEntries) {
          const nextOpacity = Number.parseFloat(entry.nextSceneEl.style.opacity || "0");
          const shouldCover = entry.covered ? nextOpacity >= COVER_OFF : nextOpacity >= COVER_ON;
          if (shouldCover === entry.covered) continue;
          entry.covered = shouldCover;
          if (entry.covered) entry.sceneEl.dataset.jjCovered = "true";
          else delete entry.sceneEl.dataset.jjCovered;
        }
        // Mark which scenes are actually on screen (>1% opaque and not yet
        // covered) so heavy canvas layers (the waterfall) can pause when idle.
        for (const sceneEl of sceneEls) {
          const opacity = Number.parseFloat(sceneEl.style.opacity || "1");
          const isCovered = sceneEl.dataset.jjCovered === "true";
          if (!isCovered && opacity > 0.01) sceneEl.dataset.jjLive = "true";
          else delete sceneEl.dataset.jjLive;
        }
      };

      const viewportHeight = Math.max(1, window.innerHeight);
      const maxScroll = Math.max(0, document.documentElement.scrollHeight - viewportHeight);
      const scrollY = window.scrollY || 0;

      // Initial poses. The first scene starts settled in; every following
      // scene starts "further away" (arrival pose) and fades in as it settles.
      sceneEls.forEach((el) => {
        const scene = JOURNEY_SCENES.find((item) => item.id === el.dataset.jjScene);
        if (!scene) return;
        const isFirst = scene.id === JOURNEY_SCENES[0].id;
        const poses = posesFor(scene.bend);
        delete el.dataset.jjCovered;
        delete el.dataset.jjLive;
        gsap.set(el, { autoAlpha: isFirst ? 1 : 0 });
        for (const layer of LAYER_NAMES) {
          const layerEl = getLayer(el, layer);
          if (!layerEl) continue;
          const pose = poses[isFirst ? "settled" : "arrival"][layer];
          gsap.set(layerEl, {
            scale: pose.scale,
            xPercent: pose.x,
            yPercent: pose.y,
            rotation: pose.rot,
            transformOrigin: LAYER_ORIGINS[layer],
            force3D: true,
          });
        }
        const fx = getFx(el);
        gsap.set(fx.veil, { opacity: 0 });
        gsap.set(fx.rays, { opacity: isFirst ? 1 : 0, yPercent: 0 });
        gsap.set(fx.light, { opacity: isFirst ? 1 : 0, scale: 1 });
      });

      zoneEls.forEach((zone, index) => {
        const id = zone.dataset.journeyZone as JourneySceneId | undefined;
        const scene = JOURNEY_SCENES.find((item) => item.id === id);
        const sceneEl = id ? sceneById.get(id) : undefined;
        if (!scene || !sceneEl || !id) return;

        const isFirst = index === 0;
        const nextZone = zoneEls[index + 1];
        const nextSceneEl = nextZone
          ? sceneById.get(nextZone.dataset.journeyZone ?? "")
          : undefined;
        const poses = posesFor(scene.bend);
        const fx = getFx(sceneEl);

        const zoneTop = zone.getBoundingClientRect().top + scrollY;
        const nextTop = nextZone
          ? nextZone.getBoundingClientRect().top + scrollY
          : maxScroll + viewportHeight;
        const startY = isFirst ? 0 : zoneTop - 0.92 * viewportHeight;
        const endY = nextZone ? nextTop - 0.42 * viewportHeight : maxScroll;
        const totalPx = Math.max(1, endY - startY);
        // Incoming chapters fade and settle over the first 64vh of their span;
        // the rest of the chapter is forward travel.
        const fadePx = isFirst ? 0 : Math.max(1, Math.min(totalPx, 0.64 * viewportHeight));
        const travelPx = Math.max(1, totalPx - fadePx);

        const tl = gsap.timeline({
          defaults: { ease: "none" },
          scrollTrigger: {
            trigger: zone,
            start: isFirst ? "top top" : "top 92%",
            endTrigger: nextZone ?? footer ?? zone,
            end: nextZone ? "top 42%" : "bottom bottom",
            scrub: 0.85,
            invalidateOnRefresh: true,
          },
        });

        // 1. Arrival: crossfade while the camera settles out of a closer,
        //    laterally offset pose. Light rays and key light swell in, and a
        //    soft mist veil peaks mid-hand-off so chapters dissolve into each
        //    other instead of cutting.
        if (!isFirst) {
          tl.to(sceneEl, { autoAlpha: 1, duration: fadePx, ease: "power1.inOut" }, 0);
          for (const layer of LAYER_NAMES) {
            const layerEl = getLayer(sceneEl, layer);
            if (!layerEl) continue;
            const settled = poses.settled[layer];
            tl.to(
              layerEl,
              {
                scale: settled.scale,
                xPercent: settled.x,
                yPercent: settled.y,
                rotation: settled.rot,
                duration: fadePx,
                ease: "power2.out",
              },
              0,
            );
          }
          if (fx.rays) {
            tl.to(fx.rays, { opacity: 1, duration: fadePx * 1.08, ease: "power1.out" }, 0);
          }
          if (fx.light) {
            tl.to(fx.light, { opacity: 1, duration: fadePx * 1.15, ease: "power1.out" }, 0);
          }
          if (fx.veil) {
            tl.to(fx.veil, { opacity: 1, duration: fadePx * 0.42, ease: "power1.in" }, 0);
            tl.to(fx.veil, { opacity: 0, duration: fadePx * 0.58, ease: "power1.out" }, fadePx * 0.42);
          }
        }

        // 2. Forward travel: every plate pushes toward the viewer at its own
        //    depth. The foreground passes fastest, the sky almost drifts.
        for (const layer of LAYER_NAMES) {
          const layerEl = getLayer(sceneEl, layer);
          if (!layerEl) continue;
          const depart = poses.depart[layer];
          tl.to(
            layerEl,
            {
              scale: depart.scale,
              xPercent: depart.x,
              yPercent: depart.y,
              rotation: depart.rot,
              duration: travelPx,
              ease: "none",
            },
            fadePx,
          );
        }
        // Parallax on the light layer: beams trail the camera slightly.
        if (fx.rays) {
          tl.to(fx.rays, { yPercent: -3.2, duration: travelPx, ease: "none" }, fadePx);
        }
        if (fx.light) {
          tl.to(fx.light, { scale: 1.055, duration: travelPx, ease: "none" }, fadePx);
        }

        // 3. Stop painting the outgoing chapter once the next chapter is
        //    fully opaque above it (and un-cover on reverse scroll).
        if (nextSceneEl) {
          coverEntries.push({ sceneEl, nextSceneEl, covered: false });
        }
        tl.eventCallback("onUpdate", syncCovered);
      });

      // ScrollTrigger may jump straight to a non-zero progress on its first
      // refresh (e.g. reloading mid-page); run the cover pass once now and
      // again after every refresh.
      syncCovered();

      // Chapter HUD triggers — partition the page around the middle (55%) of
      // the viewport so exactly one landmark is current at any scroll position.
      zoneEls.forEach((zone, index) => {
        const id = zone.dataset.journeyZone as JourneySceneId | undefined;
        if (!id) return;
        const nextZone = zoneEls[index + 1];
        ScrollTrigger.create({
          trigger: zone,
          start: index === 0 ? "top top" : "top 55%",
          endTrigger: nextZone ?? footer ?? zone,
          end: nextZone ? "top 55%" : "bottom bottom",
          onToggle: (self) => {
            if (self.isActive) setActiveId(id);
          },
          onRefresh: (self) => {
            if (self.isActive) setActiveId(id);
          },
        });
      });

      // Initial landmark for reloads that land mid-page.
      {
        const probe = window.scrollY + viewportHeight * 0.55;
        let currentId: JourneySceneId = JOURNEY_SCENES[0].id;
        zoneEls.forEach((zone, index) => {
          const id = zone.dataset.journeyZone as JourneySceneId | undefined;
          if (!id || index > JOURNEY_SCENES.length - 1) return;
          const top = zone.getBoundingClientRect().top + window.scrollY;
          if (top <= probe) currentId = id;
        });
        setActiveId(currentId);
      }

      // Layout settles after fonts decode/load; coalesce refreshes to one per
      // frame so triggers are never refreshed in a tight burst.
      let disposed = false;
      let refreshFrame = 0;
      const refresh = () => {
        if (disposed || refreshFrame) return;
        refreshFrame = requestAnimationFrame(() => {
          refreshFrame = 0;
          if (disposed) return;
          ScrollTrigger.refresh();
          syncCovered();
        });
      };
      refresh();
      document.fonts?.ready.then(refresh).catch(() => {});
      window.addEventListener("load", refresh);

      return () => {
        disposed = true;
        window.removeEventListener("load", refresh);
        if (refreshFrame) cancelAnimationFrame(refreshFrame);
        for (const el of sceneEls) {
          el.classList.remove("is-current");
          delete el.dataset.jjCovered;
          delete el.dataset.jjLive;
        }
      };
    },
    { scope: worldRef, dependencies: [reducedMotion], revertOnUpdate: true },
  );

  /* ----------------------------------------------------------------
     Reduced motion: no GSAP, no scrubbing. IntersectionObserver swaps
     one static landmark at a time.
  ---------------------------------------------------------------- */
  useEffect(() => {
    const world = worldRef.current;
    if (!world || !reducedMotion) return;
    const sceneEls = Array.from(world.querySelectorAll<HTMLElement>("[data-jj-scene]"));
    const zoneEls = zoneElements(sceneEls);
    world.dataset.jjReduced = "true";

    const setCurrent = (id: JourneySceneId) => {
      for (const el of sceneEls) el.classList.toggle("is-current", el.dataset.jjScene === id);
      setActiveId(id);
    };
    setCurrent("entrance");

    let observer: IntersectionObserver | null = null;
    if ("IntersectionObserver" in window && zoneEls.length > 0) {
      observer = new IntersectionObserver(
        (entries) => {
          let currentId: JourneySceneId | null = null;
          for (const entry of entries) {
            if (!entry.isIntersecting) continue;
            const id = (entry.target as HTMLElement).dataset.journeyZone as
              | JourneySceneId
              | undefined;
            if (id) currentId = id;
          }
          if (currentId) setCurrent(currentId);
        },
        { rootMargin: "-45% 0px -45% 0px", threshold: 0 },
      );
      zoneEls.forEach((zone) => observer?.observe(zone));
    }

    return () => {
      observer?.disconnect();
      delete world.dataset.jjReduced;
      for (const el of sceneEls) el.classList.remove("is-current");
    };
  }, [reducedMotion]);

  /* ----------------------------------------------------------------
     Pointer interaction — a gentle camera sway plus depth-aware layer
     parallax driven through two CSS custom properties. A small lerp loop
     runs only until the values settle, so there is no idle cost.
  ---------------------------------------------------------------- */
  useEffect(() => {
    const world = worldRef.current;
    if (!world || reducedMotion) return;
    if (!window.matchMedia("(pointer: fine)").matches) return;

    const cameraEl = world.querySelector<HTMLElement>(".jj-camera");
    const camX = cameraEl
      ? gsap.quickTo(cameraEl, "x", { duration: 1.5, ease: "power2.out" })
      : null;
    const camY = cameraEl
      ? gsap.quickTo(cameraEl, "y", { duration: 1.5, ease: "power2.out" })
      : null;

    let raf = 0;
    let tx = 0;
    let ty = 0;
    let cx = 0;
    let cy = 0;

    const tick = () => {
      raf = 0;
      cx += (tx - cx) * 0.075;
      cy += (ty - cy) * 0.075;
      if (Math.abs(tx - cx) < 0.0008 && Math.abs(ty - cy) < 0.0008) {
        cx = tx;
        cy = ty;
        world.style.setProperty("--jj-px", cx.toFixed(4));
        world.style.setProperty("--jj-py", cy.toFixed(4));
        return;
      }
      world.style.setProperty("--jj-px", cx.toFixed(4));
      world.style.setProperty("--jj-py", cy.toFixed(4));
      raf = requestAnimationFrame(tick);
    };
    const kick = () => {
      if (!raf) raf = requestAnimationFrame(tick);
    };

    const onPointerMove = (event: PointerEvent) => {
      if (event.pointerType === "touch") return;
      const nx = Math.max(-1, Math.min(1, (event.clientX / window.innerWidth - 0.5) * 2));
      const ny = Math.max(-1, Math.min(1, (event.clientY / window.innerHeight - 0.5) * 2));
      tx = nx;
      ty = ny;
      camX?.(-nx * 18);
      camY?.(-ny * 10);
      kick();
    };
    const onPointerLeave = () => {
      tx = 0;
      ty = 0;
      camX?.(0);
      camY?.(0);
      kick();
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    document.documentElement.addEventListener("pointerleave", onPointerLeave);
    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      document.documentElement.removeEventListener("pointerleave", onPointerLeave);
      if (raf) cancelAnimationFrame(raf);
      world.style.removeProperty("--jj-px");
      world.style.removeProperty("--jj-py");
      if (cameraEl) {
        gsap.killTweensOf(cameraEl);
        gsap.set(cameraEl, { clearProps: "transform" });
      }
    };
  }, [reducedMotion]);

  const activeIndex = Math.max(
    0,
    JOURNEY_SCENES.findIndex((scene) => scene.id === activeId),
  );
  // The waterfall canvas only needs to be armed once its chapter can be on
  // screen; the component itself pauses until the scene is actually live.
  const waterfallAwake = activeId === "skills" || activeId === "forest" || activeId === "final";

  return (
    <>
      <div
        ref={worldRef}
        className="jj-world quick-ecosystem-portfolio"
        data-jj-chapter={activeId}
      >
        <div className="jj-camera" aria-hidden="true">
          {JOURNEY_SCENES.map((scene, index) => (
            <JourneySceneLayer
              key={scene.id}
              scene={scene}
              index={index}
              warm={Math.abs(index - activeIndex) <= 1}
              waterfallAwake={waterfallAwake}
              reduced={reducedMotion}
            />
          ))}

          <div className="jj-scrim" aria-hidden="true" />
          <div className="jj-atmosphere" aria-hidden="true">
            <JungleSpores scene={activeId} />
          </div>
          <div className="jj-vignette" aria-hidden="true" />
          <div className="jj-grain" aria-hidden="true" />
        </div>
      </div>

      {typeof document !== "undefined"
        ? createPortal(<JourneyHud scenes={JOURNEY_SCENES} activeId={activeId} />, document.body)
        : null}
    </>
  );
}
