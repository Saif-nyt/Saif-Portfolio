"use client";

import { Component, useEffect, useInsertionEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { useGameMode } from "@/lib/mode";
import { useTheme } from "@/lib/theme";
import { useIsMobile, usePrefersReducedMotion } from "@/lib/hooks";
import { backdropPalette } from "./palette";
import { AlienWorld } from "./AlienWorld";

let cachedWebgl: boolean | null = null;
function hasWebGL(): boolean {
  if (cachedWebgl !== null) return cachedWebgl;
  if (typeof document === "undefined") return false;
  try {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2") ?? canvas.getContext("webgl");
    cachedWebgl = Boolean(gl);
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
  } catch {
    cachedWebgl = false;
  }
  return cachedWebgl;
}

function FrameInvalidator({ version }: { version: number }) {
  const invalidate = useThree((state) => state.invalidate);
  useEffect(() => {
    invalidate();
  }, [invalidate, version]);
  return null;
}

/**
 * One-shot quality guard: if the first second of frames is slow, drop the
 * device pixel ratio to 1 for the rest of the session. Cheaper than a full
 * adaptive loop and enough to keep low-powered desktops smooth.
 */
function QualityGuard({ active }: { active: boolean }) {
  const setDpr = useThree((state) => state.setDpr);
  const stats = useRef({ time: 0, frames: 0, settled: false });

  useFrame((_, delta) => {
    const s = stats.current;
    if (!active || s.settled) return;
    s.time += delta;
    s.frames += 1;
    if (s.frames >= 60) {
      s.settled = true;
      if (s.time / s.frames > 0.026) setDpr(1);
    }
  });

  return null;
}

class SceneBoundary extends Component<{ children: ReactNode; onFail: () => void }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onFail();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

/**
 * The 2D portfolio's living backdrop.
 *
 * A single fixed WebGL canvas renders a layered bioluminescent ecosystem —
 * ridgelines, a rolling basin, alien trees, floating geology, light shafts and
 * drifting spores — behind the normal DOM interface. It only mounts in quick
 * (2D) mode, after the first paint, and only when WebGL is available; otherwise
 * the static CSS scene remains as the fallback. It is decorative, non-
 * interactive and paused whenever the tab is hidden.
 */
export function AlienBackdrop() {
  const [mode] = useGameMode();
  const theme = useTheme();
  const isMobile = useIsMobile();
  const reduced = usePrefersReducedMotion();
  const isLight = theme === "light";
  const webglOk = useMemo(() => hasWebGL(), []);
  const [mounted, setMounted] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [failed, setFailed] = useState(false);
  const glRef = useRef<THREE.WebGLRenderer | null>(null);

  const enabled = mode === "quick" && webglOk && !failed;

  // Defer creating the GL context past the first paint so it never delays the
  // portfolio's own content. A zero-delay timer (not rAF, which is throttled in
  // background tabs) fires after paint.
  useEffect(() => {
    const id = window.setTimeout(() => setMounted(true), 0);
    return () => window.clearTimeout(id);
  }, []);

  useEffect(() => {
    const sync = () => setHidden(document.visibilityState === "hidden");
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => document.removeEventListener("visibilitychange", sync);
  }, []);

  // Release the context exactly once when the component is truly removed,
  // mirroring SceneCanvas so route caching can never exhaust the GL budget.
  useInsertionEffect(() => {
    return () => {
      const gl = glRef.current;
      glRef.current = null;
      try {
        gl?.forceContextLoss();
      } catch {
        // Already released.
      }
      delete document.documentElement.dataset.alienBackdrop;
    };
  }, []);

  useEffect(() => {
    if (!enabled) delete document.documentElement.dataset.alienBackdrop;
  }, [enabled]);

  if (!enabled || !mounted) return null;

  const palette = backdropPalette(isLight);
  const quality: "high" | "low" = isMobile ? "low" : "high";
  const frameloop: "always" | "demand" = reduced || hidden ? "demand" : "always";
  const dpr: [number, number] = isMobile ? [1, 1.2] : [1, 1.6];

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 overflow-hidden"
      style={{ zIndex: -1, background: palette.sky }}
    >
      <SceneBoundary onFail={() => setFailed(true)}>
        <Canvas
          dpr={dpr}
          frameloop={frameloop}
          performance={{ min: 0.5, max: 1, debounce: 500 }}
          gl={{
            antialias: !isMobile,
            alpha: false,
            stencil: false,
            depth: true,
            powerPreference: "high-performance",
          }}
          camera={{ fov: 48, near: 0.1, far: 1200, position: [0, 7.4, 24] }}
          onCreated={({ gl }) => {
            glRef.current = gl;
            gl.toneMapping = THREE.ACESFilmicToneMapping;
            gl.toneMappingExposure = isLight ? 1.02 : 1.06;
            document.documentElement.dataset.alienBackdrop = "on";
          }}
          style={{ position: "absolute", inset: 0 }}
        >
          <color attach="background" args={[palette.sky]} />
          <fogExp2 attach="fog" args={[palette.fog, palette.fogDensity]} />
          <FrameInvalidator version={isLight ? 2 : 1} />
          <QualityGuard active={!isMobile} />
          <AlienWorld isLight={isLight} quality={quality} reduced={reduced} />
        </Canvas>
      </SceneBoundary>

      {/* Readability scrim: keeps every text surface legible without hiding the
          environment. Its colours come from the same palette as the scene. */}
      <div className="absolute inset-0" style={{ background: palette.scrim }} />
      <div
        className="absolute inset-0"
        style={{
          background: `radial-gradient(115% 90% at 50% 8%, transparent 38%, ${palette.vignette} 100%)`,
        }}
      />
    </div>
  );
}