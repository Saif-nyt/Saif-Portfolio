"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import { NeonDistricts } from "./NeonDistricts";
import { NeonNavigation } from "./NeonNavigation";
import { NeonLoadingOverlay } from "./NeonLoadingOverlay";
import type { NeonCityHandle } from "./engine/createNeonCity";
import { NEON_DISTRICTS, type NeonDistrictId } from "./engine/config";
import { usePrefersReducedMotion } from "@/lib/hooks";
import { setSelectedWorld } from "@/lib/world-selection";
import type { Project, SkillGroup } from "@/types";

gsap.registerPlugin(useGSAP, ScrollTrigger);

function subscribeNoop() {
  return () => {};
}

function useHydrated(): boolean {
  return useSyncExternalStore(
    subscribeNoop,
    () => true,
    () => false,
  );
}

interface NeonWorldProps {
  projects: Project[];
  skillGroups: SkillGroup[];
  aboutCapabilities: string[];
  avatar: string | null;
}

type EngineStatus = "loading" | "ready" | "fallback";

export function NeonWorld({
  projects,
  skillGroups,
  aboutCapabilities,
  avatar,
}: NeonWorldProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const progressBarRef = useRef<HTMLSpanElement>(null);
  const engineRef = useRef<NeonCityHandle | null>(null);
  const progressRef = useRef(0);
  const reducedRef = useRef(false);
  const hydrated = useHydrated();
  const reducedMotion = usePrefersReducedMotion();
  const router = useRouter();

  const activateProject = useCallback(
    (slug: string) => {
      const project = projects.find((item) => item.slug === slug);
      if (!project) return;
      if (project.liveUrl) {
        window.open(project.liveUrl, "_blank", "noopener,noreferrer");
      } else {
        router.push(`/work/${project.slug}`);
      }
    },
    [projects, router],
  );

  const [activeId, setActiveId] = useState<NeonDistrictId>(NEON_DISTRICTS[0].id);
  const [status, setStatus] = useState<EngineStatus>("loading");
  const [loadLabel, setLoadLabel] = useState("Initializing city grid");

  /* World identity: scoped CSS hides shared chrome only while /neon is mounted. */
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.world = "neon";
    setSelectedWorld("neon");
    return () => {
      delete root.dataset.world;
      delete root.dataset.neonReady;
    };
  }, []);

  useEffect(() => {
    reducedRef.current = reducedMotion;
    engineRef.current?.setReducedMotion(reducedMotion);
  }, [reducedMotion]);

  /* ScrollTrigger drives one continuous route progress + active district. */
  useGSAP(
    () => {
      const root = rootRef.current;
      const route = root?.querySelector<HTMLElement>("[data-neon-route]");
      if (!root || !route) return;

      ScrollTrigger.config({ ignoreMobileResize: true });
      const triggers: ScrollTrigger[] = [];

      const applyProgress = (value: number) => {
        const p = Math.max(0, Math.min(1, value));
        progressRef.current = p;
        if (progressBarRef.current) {
          progressBarRef.current.style.transform = `scaleX(${p.toFixed(4)})`;
        }
        engineRef.current?.setProgress(p);
      };

      triggers.push(
        ScrollTrigger.create({
          trigger: route,
          start: "top top",
          end: "bottom bottom",
          invalidateOnRefresh: true,
          onUpdate: (self) => applyProgress(self.progress),
          onRefresh: (self) => applyProgress(self.progress),
        }),
      );

      const sections = route.querySelectorAll<HTMLElement>("[data-neon-district]");
      sections.forEach((section) => {
        const id = section.dataset.neonDistrict as NeonDistrictId | undefined;
        if (!id) return;
        triggers.push(
          ScrollTrigger.create({
            trigger: section,
            start: "top 55%",
            end: "bottom 55%",
            invalidateOnRefresh: true,
            onToggle: (self) => {
              if (self.isActive) setActiveId(id);
            },
            onRefresh: (self) => {
              if (self.isActive) setActiveId(id);
            },
          }),
        );
      });

      const refresh = () => {
        if (root.isConnected) ScrollTrigger.refresh();
      };
      document.fonts?.ready.then(refresh).catch(() => undefined);
      window.addEventListener("load", refresh);
      ScrollTrigger.refresh();

      return () => {
        window.removeEventListener("load", refresh);
        triggers.forEach((trigger) => trigger.kill());
      };
    },
    { scope: rootRef, dependencies: [] },
  );

  /* Client-only procedural city engine. */
  useEffect(() => {
    let cancelled = false;
    let handle: NeonCityHandle | null = null;
    const canvas = canvasRef.current;
    if (!canvas) return;

    import("./engine/createNeonCity")
      .then(({ createNeonCity }) =>
        createNeonCity({
          canvas,
          projects,
          reducedMotion: reducedRef.current,
          onProgress: (label) => {
            if (!cancelled) setLoadLabel(label);
          },
          onReady: () => {
            if (cancelled) return;
            setStatus("ready");
            document.documentElement.dataset.neonReady = "true";
          },
          onError: () => {
            if (!cancelled) setStatus("fallback");
          },
          onProjectActivate: activateProject,
        }),
      )
      .then((created) => {
        if (cancelled) {
          created.dispose();
          return;
        }
        handle = created;
        engineRef.current = created;
        // Read-only QA hook for inspecting the validated walk pose/colliders.
        (canvas as HTMLCanvasElement & { __neonDebug?: () => unknown }).__neonDebug =
          () => created.getDebugState();
        created.setProgress(progressRef.current, true);
        created.setReducedMotion(reducedRef.current);
      })
      .catch(() => {
        if (!cancelled) setStatus("fallback");
      });

    return () => {
      cancelled = true;
      handle?.dispose();
      engineRef.current = null;
      delete (canvas as HTMLCanvasElement & { __neonDebug?: () => unknown }).__neonDebug;
      delete document.documentElement.dataset.neonReady;
    };
  }, [projects, activateProject]);

  return (
    <div
      ref={rootRef}
      className="neon-world"
      data-neon-active={activeId}
      data-neon-status={status}
      data-neon-reduced={reducedMotion ? "true" : "false"}
    >
      <div className="neon-stage" aria-hidden="true">
        <canvas ref={canvasRef} className="neon-canvas" />
        <div className="neon-stage-vignette" />
        <div className="neon-stage-scan" />
      </div>

      <div className="neon-progress" aria-hidden="true">
        <span ref={progressBarRef} className="neon-progress-bar" />
      </div>

      <NeonNavigation activeId={activeId} />

      <div className="neon-route-shell">
        <NeonDistricts
          projects={projects}
          skillGroups={skillGroups}
          aboutCapabilities={aboutCapabilities}
          avatar={avatar}
        />
      </div>

      {status === "fallback" ? (
        <div className="neon-fallback-note" role="status">
          Enhanced 3D city unavailable on this device — accessible city mode active.
        </div>
      ) : null}

      {hydrated && status === "loading" ? (
        <NeonLoadingOverlay label={loadLabel} status={status} />
      ) : null}
    </div>
  );
}
