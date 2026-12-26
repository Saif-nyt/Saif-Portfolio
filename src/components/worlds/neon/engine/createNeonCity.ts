import * as THREE from "three";
import type { Project } from "@/types";
import {
  NEON_ROUTE,
  deckHeightAt,
  routeZFromProgress,
} from "./config";
import { buildNeonCity } from "./city";
import { buildNeonEffects } from "./effects";
import { buildNeonStreet } from "./street";
import {
  createFacadeMaterials,
  readNeonFonts,
} from "./textures";

export interface NeonCityOptions {
  canvas: HTMLCanvasElement;
  projects: Project[];
  reducedMotion: boolean;
  onProgress?: (label: string) => void;
  onReady?: () => void;
  onError?: (error: unknown) => void;
  onProjectActivate?: (slug: string) => void;
}

export interface NeonCityHandle {
  dispose: () => void;
  setProgress: (progress: number, immediate?: boolean) => void;
  setReducedMotion: (reduced: boolean) => void;
}

const FOG_COLOR = new THREE.Color("#071021");
const FOG_DENSITY = 0.0038;
const CAMERA_SMOOTH_TIME = 0.26;

function dampScalar(
  current: number,
  velocity: number,
  target: number,
  smoothTime: number,
  dt: number,
  maxSpeed = 0.85,
): { value: number; velocity: number } {
  const omega = 2 / smoothTime;
  // Critically-damped spring integrated semi-implicitly; bounded speed keeps
  // a long jump (e.g. landmark navigation) from teleporting the camera.
  const accel = omega * omega * (target - current) - 2 * omega * velocity;
  let nextVelocity = velocity + accel * dt;
  if (Math.abs(nextVelocity) > maxSpeed) {
    nextVelocity = Math.sign(nextVelocity) * maxSpeed;
  }
  const nextValue = current + nextVelocity * dt;
  return { value: nextValue, velocity: nextVelocity };
}

function routeX(z: number): number {
  return Math.sin(z * 0.017) * 0.34 + Math.sin(z * 0.041 + 0.8) * 0.12;
}

export async function createNeonCity(
  options: NeonCityOptions,
): Promise<NeonCityHandle> {
  const { canvas, projects } = options;
  let renderer: THREE.WebGLRenderer;
  try {
    // Probe before constructing the renderer so unsupported devices fall back
    // quietly instead of letting Three.js log a context-creation error.
    const probe = document.createElement("canvas");
    const probeGl = probe.getContext("webgl2") ?? probe.getContext("webgl");
    if (!probeGl) throw new Error("WebGL unavailable");
    probeGl.getExtension("WEBGL_lose_context")?.loseContext();
    const initialW = Math.max(1, window.innerWidth);
    const isMobile = initialW < 768;
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: !isMobile,
      alpha: false,
      stencil: false,
      depth: true,
      powerPreference: "high-performance",
    });
  } catch (error) {
    options.onError?.(error);
    return {
      dispose: () => undefined,
      setProgress: () => undefined,
      setReducedMotion: () => undefined,
    };
  }

  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.setClearColor(0x050711, 1);

  const isSmall = window.innerWidth < 768;
  const qualityTier: "high" | "low" =
    isSmall || (navigator.hardwareConcurrency ?? 8) <= 4 ? "low" : "high";
  const dprCap = isSmall ? 1.15 : 1.5;
  let dprQuality = 1;

  options.onProgress?.("Raising the skyline");
  await Promise.race([
    document.fonts?.ready ?? Promise.resolve(),
    new Promise<void>((resolve) => window.setTimeout(resolve, 700)),
  ]);

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(FOG_COLOR, FOG_DENSITY);

  const camera = new THREE.PerspectiveCamera(
    58,
    Math.max(1, window.innerWidth) / Math.max(1, window.innerHeight),
    0.1,
    1600,
  );

  scene.add(new THREE.HemisphereLight(0x395ea8, 0x05070f, 1.05));
  const moonFill = new THREE.DirectionalLight(0x7ea2ff, 0.55);
  moonFill.position.set(-28, 90, 44);
  scene.add(moonFill);

  const fonts = readNeonFonts();
  const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
  options.onProgress?.("Glazing the towers");
  const facade = createFacadeMaterials(isSmall ? 4 : 8, maxAnisotropy);
  options.onProgress?.("Building the megacity");
  const city = buildNeonCity({ facade, fonts, projects, quality: qualityTier });
  scene.add(city.group);
  options.onProgress?.("Wetting the streets");
  const street = buildNeonStreet({ fonts, quality: qualityTier });
  scene.add(street.group);
  options.onProgress?.("Igniting the atmosphere");
  const effects = buildNeonEffects({
    quality: qualityTier,
    fogColor: FOG_COLOR,
    fogDensity: FOG_DENSITY,
  });
  scene.add(effects.group);

  /* ------------------------------------------------------------- state */

  let progressTarget = 0;
  let progress = 0;
  let progressVelocity = 0;
  let reduced = options.reducedMotion;
  let time = 0;
  let lastMs = performance.now();
  let bobPhase = 0;
  let disposedFlag = false;
  let raf = 0;
  let visible = typeof document !== "undefined" ? document.visibilityState !== "hidden" : true;

  const pointer = new THREE.Vector2(0, 0);
  const pointerNdc = new THREE.Vector2(0, 0);
  const lookTarget = new THREE.Vector3();
  const parallax = { x: 0, y: 0 };
  let activeProjectSlug: string | null = null;

  const applyCamera = (dt: number) => {
    const z = routeZFromProgress(progress);
    const deck = deckHeightAt(z);
    const baseY = NEON_ROUTE.eyeHeight + deck;
    const speedFactor = Math.min(1, Math.abs(progressVelocity) * 10);
    if (!reduced) {
      bobPhase += dt * (0.95 + speedFactor * 2.4);
      parallax.x += (pointer.x - parallax.x) * Math.min(1, dt * 4.5);
      parallax.y += (pointer.y - parallax.y) * Math.min(1, dt * 4.5);
    } else {
      parallax.x = 0;
      parallax.y = 0;
    }
    const bob =
      reduced
        ? 0
        : Math.sin(bobPhase) * 0.014 * (0.55 + speedFactor) +
          Math.sin(bobPhase * 0.5) * 0.008;
    const sway = reduced ? 0 : Math.sin(bobPhase * 0.5) * 0.014 * speedFactor;
    const x = routeX(z) + sway;
    const y = baseY + bob;
    camera.position.set(x, y, z);

    const ahead = z - 22;
    const ending = Math.max(0, Math.min(1, (progress - 0.8) / 0.2));
    const lookLift = 4.0 - ending * 1.5;
    const portrait = window.innerHeight > window.innerWidth * 1.05;
    lookTarget.set(
      routeX(ahead) + parallax.x * (portrait ? 1.2 : 2.3),
      y + lookLift - parallax.y * (portrait ? 0.6 : 1.1),
      ahead,
    );
    camera.lookAt(lookTarget);
    camera.updateMatrixWorld();
  };

  const resize = () => {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    const portrait = h > w * 1.05 || w < 640;
    const fov = portrait ? 72 : w < 960 ? 64 : 58;
    camera.fov = fov;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    const pr = Math.max(0.68, Math.min(window.devicePixelRatio || 1, dprCap) * dprQuality);
    renderer.setPixelRatio(pr);
    renderer.setSize(w, h, false);
    invalidate();
  };

  /* -------------------------------------------------------- raycast hover */

  const raycaster = new THREE.Raycaster();
  const projectSlugForPointer = (): string | null => {
    if (city.projectScreens.length === 0) return null;
    raycaster.setFromCamera(pointerNdc, camera);
    const hits = raycaster.intersectObjects(city.projectScreens, false);
    if (hits.length === 0) return null;
    const slug = hits[0].object.userData.projectSlug;
    return typeof slug === "string" ? slug : null;
  };

  let lastHoverCheck = 0;
  const onPointerMove = (event: PointerEvent) => {
    pointerNdc.set(
      (event.clientX / Math.max(1, window.innerWidth)) * 2 - 1,
      -((event.clientY / Math.max(1, window.innerHeight)) * 2 - 1),
    );
    pointer.set(pointerNdc.x, pointerNdc.y);
    if (event.pointerType === "touch") return;
    const now = performance.now();
    if (now - lastHoverCheck < 70) return;
    lastHoverCheck = now;
    const slug = projectSlugForPointer();
    if (slug !== activeProjectSlug) {
      activeProjectSlug = slug;
      canvas.style.cursor = slug ? "pointer" : "";
    }
  };
  const onPointerLeave = () => {
    pointer.set(0, 0);
    if (activeProjectSlug) {
      activeProjectSlug = null;
      canvas.style.cursor = "";
    }
  };
  const onCanvasClick = (event: MouseEvent) => {
    pointerNdc.set(
      (event.clientX / Math.max(1, window.innerWidth)) * 2 - 1,
      -((event.clientY / Math.max(1, window.innerHeight)) * 2 - 1),
    );
    const slug = projectSlugForPointer();
    if (slug) options.onProjectActivate?.(slug);
  };
  window.addEventListener("pointermove", onPointerMove, { passive: true });
  document.documentElement.addEventListener("pointerleave", onPointerLeave);
  canvas.addEventListener("click", onCanvasClick);

  /* ---------------------------------------------------------- render loop */

  let frameMs = 0;
  let frameCount = 0;
  let qualityDrops = 0;
  let warmup = 0;
  let readySignalled = false;
  let paintedFrames = 0;

  const renderFrame = (nowMs: number) => {
    if (disposedFlag) return;
    const rawDt = (nowMs - lastMs) / 1000;
    const dt = Math.min(0.05, Math.max(0.001, Number.isFinite(rawDt) ? rawDt : 0.016));
    lastMs = nowMs;
    if (!reduced) {
      time += dt;
      const stepped = dampScalar(
        progress,
        progressVelocity,
        progressTarget,
        CAMERA_SMOOTH_TIME,
        dt,
      );
      progress = Math.max(0, Math.min(1, stepped.value));
      progressVelocity = stepped.velocity;
    } else {
      progress = progressTarget;
      progressVelocity = 0;
    }
    applyCamera(dt);
    city.update(time, camera);
    street.update(time, camera.position, FOG_COLOR, FOG_DENSITY);
    effects.update(time, dt, camera, reduced, renderer.getPixelRatio());
    renderer.render(scene, camera);

    paintedFrames += 1;
    if (!readySignalled && paintedFrames >= (reduced ? 1 : 2)) {
      readySignalled = true;
      options.onReady?.();
    }

    // Adaptive pixel ratio if the scene runs slowly for sustained windows.
    if (!reduced && qualityDrops < 2) {
      if (warmup < 3) {
        warmup += dt;
      } else {
        frameMs += dt * 1000;
        frameCount += 1;
        if (frameCount >= 100) {
          const avg = frameMs / frameCount;
          frameMs = 0;
          frameCount = 0;
          if (avg > 30 && dprQuality > 0.72) {
            dprQuality *= 0.8;
            qualityDrops += 1;
            resize();
          }
        }
      }
    }
  };

  const loop = (nowMs: number) => {
    raf = 0;
    if (disposedFlag || !visible) return;
    renderFrame(nowMs);
    if (!reduced && !disposedFlag && visible) {
      raf = requestAnimationFrame(loop);
    }
  };

  const startLoop = () => {
    if (raf || disposedFlag || !visible || reduced) return;
    lastMs = performance.now();
    raf = requestAnimationFrame(loop);
  };

  function invalidate() {
    if (raf || disposedFlag || !visible) return;
    if (reduced) {
      lastMs = performance.now();
      raf = requestAnimationFrame((now) => {
        raf = 0;
        if (disposedFlag || !visible) return;
        renderFrame(now);
      });
    } else {
      startLoop();
    }
  }

  const onResize = () => {
    resize();
  };
  const onVisibility = () => {
    visible = document.visibilityState !== "hidden";
    if (!visible) {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
    } else {
      lastMs = performance.now();
      if (reduced) invalidate();
      else startLoop();
    }
  };
  window.addEventListener("resize", onResize, { passive: true });
  window.addEventListener("orientationchange", onResize, { passive: true });
  document.addEventListener("visibilitychange", onVisibility);

  const onContextLost = (event: Event) => {
    event.preventDefault();
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    options.onError?.(new Error("WebGL context lost"));
  };
  canvas.addEventListener("webglcontextlost", onContextLost);

  resize();
  applyCamera(0);
  startLoop();

  // Compile shaders in the background after first paint so first scroll is smooth.
  window.setTimeout(() => {
    if (disposedFlag) return;
    try {
      const maybe = renderer.compileAsync(scene, camera);
      if (maybe && typeof maybe.catch === "function") {
        void maybe.catch(() => undefined);
      }
    } catch {
      /* compileAsync is a progressive enhancement */
    }
  }, 700);

  /* --------------------------------------------------------------- API */

  const setProgress = (next: number, immediate = false) => {
    progressTarget = Math.max(0, Math.min(1, next));
    if (immediate || reduced) {
      progress = progressTarget;
      progressVelocity = 0;
      applyCamera(0);
      if (reduced) invalidate();
      else if (!raf) invalidate();
    }
  };

  const setReducedMotion = (next: boolean) => {
    if (reduced === next) return;
    reduced = next;
    if (reduced) {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      progress = progressTarget;
      progressVelocity = 0;
      applyCamera(0);
      invalidate();
    } else {
      lastMs = performance.now();
      startLoop();
    }
  };

  const dispose = () => {
    if (disposedFlag) return;
    disposedFlag = true;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    window.removeEventListener("resize", onResize);
    window.removeEventListener("orientationchange", onResize);
    document.removeEventListener("visibilitychange", onVisibility);
    window.removeEventListener("pointermove", onPointerMove);
    document.documentElement.removeEventListener("pointerleave", onPointerLeave);
    canvas.removeEventListener("click", onCanvasClick);
    canvas.removeEventListener("webglcontextlost", onContextLost);
    canvas.style.cursor = "";
    scene.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (mesh.geometry && typeof mesh.geometry.dispose === "function") {
        mesh.geometry.dispose();
      }
      const material = mesh.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(material)) material.forEach(disposeMaterial);
      else if (material) disposeMaterial(material);
    });
    scene.clear();
    renderer.dispose();
  };

  return {
    dispose,
    setProgress,
    setReducedMotion,
  };
}

function disposeMaterial(material: THREE.Material): void {
  const anyMaterial = material as THREE.Material & {
    map?: THREE.Texture | null;
    emissiveMap?: THREE.Texture | null;
    uniforms?: Record<string, { value: unknown }>;
  };
  anyMaterial.map?.dispose();
  if (anyMaterial.emissiveMap && anyMaterial.emissiveMap !== anyMaterial.map) {
    anyMaterial.emissiveMap.dispose();
  }
  if (anyMaterial.uniforms) {
    for (const uniform of Object.values(anyMaterial.uniforms)) {
      const value = uniform.value;
      if (value instanceof THREE.Texture) value.dispose();
    }
  }
  material.dispose();
}
