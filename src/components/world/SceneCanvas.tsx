"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import {
  Component,
  Suspense,
  useCallback,
  useEffect,
  useInsertionEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import * as THREE from "three";
import { AdaptiveDpr } from "@react-three/drei";
import { useWorldState } from "@/lib/world/store";
import { useIsMobile, usePrefersReducedMotion } from "@/lib/hooks";
import { GalaxySky } from "@/components/world/GalaxySky";
import { QualityGovernor } from "@/components/world/QualityGovernor";
import { registerWorldInvalidator, requestWorldFrame } from "@/lib/world/render-loop";
import { setStoredMode } from "@/lib/mode";
import { REF_ASPECT, resolveSceneFov } from "@/lib/world/viewport";

interface SceneCanvasProps {
  children: ReactNode;
  cameraPosition?: [number, number, number];
  cameraFov?: number;
  background?: string;
  fog?: { color: string; density: number };
  /** Continuous rendering only while something is animating; idle = paused. */
  animate?: boolean;
  /** Disable pointer interactions during a scene's entry transition. */
  interactive?: boolean;
}

interface CanvasErrorBoundaryProps {
  children: ReactNode;
  onError: () => void;
}

class CanvasErrorBoundary extends Component<
  CanvasErrorBoundaryProps,
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error: Error) {
    console.error("The 3D canvas failed to initialize.", error);
    this.props.onError();
  }

  render() {
    return this.state.hasError ? null : this.props.children;
  }
}

function FirstFrameReady({ onReady }: { onReady: () => void }) {
  const notified = useRef(false);
  const frameRef = useRef<number | null>(null);

  useFrame(() => {
    if (notified.current) return;
    notified.current = true;
    frameRef.current = window.requestAnimationFrame(onReady);
  });

  useEffect(
    () => () => {
      if (frameRef.current !== null) window.cancelAnimationFrame(frameRef.current);
    },
    [],
  );

  return null;
}

/** Publishes this canvas' demand-loop invalidator for DOM-driven input. */
function FrameBridge({ enabled }: { enabled: boolean }) {
  const invalidate = useThree((state) => state.invalidate);
  useEffect(() => {
    if (!enabled) return;
    return registerWorldInvalidator(invalidate);
  }, [enabled, invalidate]);
  return null;
}

/**
 * Keeps the vertical FOV matched to the live aspect ratio. Poses are authored
 * for a desktop window; without this a portrait phone shows barely half of
 * the authored horizontal framing and every composition reads cramped.
 * The write happens per frame (with a `requestWorldFrame` on resize) so the
 * camera object never has to be mutated from inside a hook effect.
 */
function ResponsiveFov({ baseFov }: { baseFov: number }) {
  const size = useThree((state) => state.size);
  const isMobile = useIsMobile();

  useFrame((state) => {
    const camera = state.camera;
    if (!(camera instanceof THREE.PerspectiveCamera)) return;
    const next = resolveSceneFov(baseFov, state.size.width / Math.max(1, state.size.height), isMobile);
    if (Math.abs(camera.fov - next) < 0.05) return;
    camera.fov = next;
    camera.updateProjectionMatrix();
  });

  // A resize, rotation or theme change must produce a frame even while the
  // demand loop is idle, or the framing would wait for the next interaction.
  useEffect(() => {
    requestWorldFrame();
  }, [size.width, size.height, baseFov, isMobile]);

  return null;
}

let cachedWebgl: boolean | null = null;
function hasWebGL(): boolean {
  if (cachedWebgl !== null) return cachedWebgl;
  if (typeof document === "undefined") return false;
  try {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2") ?? canvas.getContext("webgl");
    cachedWebgl = Boolean(gl);
    // Probe once, then release the context so it never counts against the
    // browser's live-WebGL-context budget.
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
  } catch {
    cachedWebgl = false;
  }
  return cachedWebgl;
}

/**
 * Shared browser-only3D canvas. Demand-based by default: the loop runs
 * continuously only while `animate` is true and nothing is covering the scene
 * (no open panel/map, tab visible, motion allowed). DPR adapts to the
 * render-quality tier from the world store.
 */
export function SceneCanvas({
  children,
  cameraPosition = [0, 2.2, 9],
  cameraFov = 42,
  background = "#050d0c",
  fog,
  animate = true,
  interactive = true,
}: SceneCanvasProps) {
  const { quality, activeObject, mapOpen, codex, collectionOpen, worldEntry, walkMode } =
    useWorldState();
  const isMobile = useIsMobile();
  const reduced = usePrefersReducedMotion();
  const webglOk = useMemo(() => hasWebGL(), []);
  const [tabHidden, setTabHidden] = useState(false);
  const [offscreen, setOffscreen] = useState(false);
  const [canvasAttempt, setCanvasAttempt] = useState(0);
  const [renderStatus, setRenderStatus] = useState<"loading" | "ready" | "error">("loading");
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const glRef = useRef<THREE.WebGLRenderer | null>(null);
  const contextLostRef = useRef<((event: Event) => void) | null>(null);

  // Next.js keeps visited routes mounted and hides them with `display:none`
  // (React <Activity>), and @react-three/fiber deliberately keeps its root alive
  // across those hide/show cycles. A route evicted from the cache therefore
  // unmounts without releasing its WebGL context, so rapid navigation exhausts
  // the browser's context budget ("Too many active WebGL contexts. Oldest
  // context will be lost.") and blanks whatever scene is on screen. Insertion
  // effects survive Activity hiding — only a real removal runs their cleanup —
  // so this forces the context down exactly once, when the route is truly gone,
  // leaving the up-to-three retained routes untouched.
  useInsertionEffect(() => {
    return () => {
      const gl = glRef.current;
      glRef.current = null;
      if (gl && contextLostRef.current) {
        gl.domElement.removeEventListener("webglcontextlost", contextLostRef.current);
      }
      contextLostRef.current = null;
      try {
        gl?.forceContextLoss();
      } catch {
        // Context was already released.
      }
    };
  }, []);

  // R3F keeps rendering when the tab is in the background — pause the loop.
  useEffect(() => {
    const sync = () => setTabHidden(document.visibilityState === "hidden");
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => document.removeEventListener("visibilitychange", sync);
  }, []);

  // Next's route cache keeps visited routes mounted. R3F does not stop its
  // loop just because the route is hidden, so without this every cached route
  // keeps rendering — two or three full scenes on the GPU at once. Observe the
  // wrapper itself; `display:none` (and scrolling the scene away) reports as
  // not intersecting and drops the canvas to demand rendering.
  useEffect(() => {
    const node = wrapRef.current;
    if (!node || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      ([entry]) => setOffscreen(!entry.isIntersecting || entry.intersectionRatio <= 0),
      { threshold: 0 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  // A theme or quality change can arrive while the demand loop is asleep —
  // draw once so the new palette/DPR is actually visible.
  useEffect(() => {
    requestWorldFrame();
  }, [background, fog?.color, fog?.density, quality]);

  // Idle loops (flora, rings, particles) run only when motion is welcome and
  // nothing is covering the scene; a hidden tab, an offscreen cached route,
  // reduced-motion preference, open panel/map/codex/collection all drop to
  // on-demand frames.
  const covered = Boolean(activeObject) || mapOpen || codex !== null || collectionOpen;
  // A gate entry must always get frames, even under reduced motion, so the
  // clearance event and the (snapped) handoff can complete instead of
  // stranding the visitor outside a half-open door.
  const entering = worldEntry === "entering";
  const walking = worldEntry === "inside" && walkMode;
  const frameloop =
    (entering || walking || (animate && !reduced)) && !tabHidden && !offscreen && !covered
      ? "always"
      : "demand";

  // The canvas only mounts client-side (see `webglOk`), so the first frame
  // already opens at the correct aspect framing; `ResponsiveFov` keeps it
  // matched through rotation and window resizes.
  const initialFov = resolveSceneFov(
    cameraFov,
    typeof window === "undefined" ? REF_ASPECT : window.innerWidth / Math.max(1, window.innerHeight),
    isMobile,
  );
  const deviceDpr = typeof window === "undefined" ? 1 : window.devicePixelRatio || 1;
  const dprCap = quality === "high"
    ? isMobile ? 1.5 : 2
    : isMobile ? 1.25 : 1.65;
  const dpr: [number, number] = [1, Math.min(dprCap, deviceDpr)];
  const handleCanvasError = useCallback(() => setRenderStatus("error"), []);
  const markFirstFrame = useCallback(() => setRenderStatus("ready"), []);
  const retryCanvas = useCallback(() => {
    setRenderStatus("loading");
    setCanvasAttempt((attempt) => attempt + 1);
  }, []);

  if (!webglOk) return null;

  return (
    <>
      {/* Keep navigation and recovery UI outside the canvas' aria-hidden layer. */}
      <div
        ref={wrapRef}
        aria-hidden="true"
        className="absolute inset-0"
        style={{
          touchAction: "none",
          pointerEvents: interactive ? "auto" : "none",
          backgroundColor: background,
        }}
      >
        <CanvasErrorBoundary key={canvasAttempt} onError={handleCanvasError}>
          <Canvas
            dpr={dpr}
            performance={{
              min: quality === "high" ? 0.7 : 0.75,
              max: 1,
              debounce: 400,
            }}
            frameloop={frameloop}
            gl={{
              antialias: true,
              powerPreference: "high-performance",
              alpha: false,
              stencil: false,
              depth: true,
            }}
            camera={{
              fov: initialFov,
              near: 0.15,
              far: 700,
              position: cameraPosition,
            }}
            onCreated={({ gl }) => {
              glRef.current = gl;
              gl.outputColorSpace = THREE.SRGBColorSpace;
              gl.toneMapping = THREE.ACESFilmicToneMapping;
              gl.toneMappingExposure = 1.05;
              const onContextLost = (event: Event) => {
                event.preventDefault();
                setRenderStatus("error");
              };
              contextLostRef.current = onContextLost;
              gl.domElement.addEventListener("webglcontextlost", onContextLost);
            }}
            style={{ position: "absolute", inset: 0 }}
          >
            <color attach="background" args={[background]} />
            {fog ? <fogExp2 attach="fog" args={[fog.color, fog.density]} /> : null}
            <Suspense fallback={null}>
              <FrameBridge enabled={!tabHidden && !offscreen} />
              <ResponsiveFov baseFov={cameraFov} />
              <FirstFrameReady onReady={markFirstFrame} />
              <AdaptiveDpr />
              <QualityGovernor />
              <GalaxySky quality={quality} reduced={reduced} />
              {children}
            </Suspense>
          </Canvas>
        </CanvasErrorBoundary>
      </div>

      {renderStatus === "loading" ? (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none absolute inset-x-0 top-1/2 z-30 flex -translate-y-1/2 justify-center"
        >
          <span className="rounded-full border border-line bg-bgdeep/90 px-4 py-2 font-mono text-[0.58rem] tracking-[0.18em] text-dim uppercase backdrop-blur-md">
            Preparing the 3D world…
          </span>
        </div>
      ) : null}

      {renderStatus === "error" ? (
        <div className="absolute inset-0 z-40 grid place-items-center bg-bgdeep/90 p-6 backdrop-blur-sm">
          <section
            role="alert"
            className="panel flex max-w-md flex-col items-center gap-4 rounded-3xl p-6 text-center"
          >
            <p className="font-display text-xl text-ink">The 3D world could not start.</p>
            <p className="text-sm leading-relaxed text-dim">
              Your portfolio is still available. Retry the scene or switch to the quick view.
            </p>
            <div className="flex flex-wrap justify-center gap-3">
              <button type="button" className="btn-primary" onClick={retryCanvas}>
                Retry 3D world
              </button>
              <button
                type="button"
                className="rounded-full border border-line px-4 py-2 text-sm text-dim transition hover:border-linestrong hover:text-ink"
                onClick={() => setStoredMode("quick")}
              >
                Quick portfolio
              </button>
            </div>
          </section>
        </div>
      ) : null}
    </>
  );
}
