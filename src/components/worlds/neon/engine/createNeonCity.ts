import * as THREE from "three";
import type { Project } from "@/types";
import { NEON_ROUTE } from "./config";
import { buildNeonCity } from "./city";
import { buildNeonEffects } from "./effects";
import { buildNeonStreet } from "./street";
import {
  NEON_PLAYER_RADIUS,
  NEON_SWEEP_STEP,
  NeonCollisionWorld,
  dynamicColliderViolatesWalkRoute,
  resolveNeonWalkPose,
  routeX,
  routeZFromProgress,
  validateNeonWalkRoute,
  type NeonRouteValidation,
  type NeonWalkPose,
} from "./navigation";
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

export interface NeonCityDebugState {
  progress: number;
  targetProgress: number;
  appliedProgress: number;
  camera: { x: number; y: number; z: number };
  eyeAboveFloor: number;
  route: {
    segmentId: string;
    district: string;
    surface: string;
    label: string;
    floorY: number;
    halfWidth: number;
    allowedHalf: number;
    centerX: number;
    lateralOffset: number;
  };
  safe: boolean;
  solidOverlap: string | null;
  collision: {
    events: number;
    correctedFrames: number;
    blockedFrames: number;
    lastBlockedBy: string | null;
  };
  validation: NeonRouteValidation;
  dynamicValidation: {
    valid: boolean;
    samples: number;
    violations: number;
  };
  colliders: {
    static: number;
    dynamic: number;
    byKind: Record<string, number>;
  };
  reduced: boolean;
}

export interface NeonCityHandle {
  dispose: () => void;
  setProgress: (progress: number, immediate?: boolean) => void;
  setReducedMotion: (reduced: boolean) => void;
  getDebugState: () => NeonCityDebugState;
}

function emptyDebugState(reduced: boolean): NeonCityDebugState {
  const validation: NeonRouteValidation = {
    valid: false,
    samples: 0,
    violations: [],
    segments: [],
  };
  return {
    progress: 0,
    targetProgress: 0,
    appliedProgress: 0,
    camera: { x: 0, y: 0, z: 0 },
    eyeAboveFloor: 0,
    route: {
      segmentId: "unavailable",
      district: "entrance",
      surface: "roadway",
      label: "3D city unavailable",
      floorY: 0,
      halfWidth: 0,
      allowedHalf: 0,
      centerX: 0,
      lateralOffset: 0,
    },
    safe: false,
    solidOverlap: null,
    collision: { events: 0, correctedFrames: 0, blockedFrames: 0, lastBlockedBy: null },
    validation,
    dynamicValidation: { valid: false, samples: 0, violations: 0 },
    colliders: { static: 0, dynamic: 0, byKind: {} },
    reduced,
  };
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
      getDebugState: () => emptyDebugState(options.reducedMotion),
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

  /* ------------------------------------------------ route & collisions */

  const collisionWorld = new NeonCollisionWorld([
    ...city.colliders,
    ...street.colliders,
  ]);
  const routeValidation = validateNeonWalkRoute(collisionWorld);

  // Sample moving traffic across full wrap cycles and verify no vehicle or
  // robot ever enters the walkable corridor.
  let dynamicRouteValid = true;
  let dynamicRouteViolations = 0;
  let dynamicRouteSamples = 0;
  let firstDynamicViolation = "";
  const scanTimes = [0];
  for (let t = 0.2; t <= 480; t += 0.2) scanTimes.push(t);
  for (const t of scanTimes) {
    dynamicRouteSamples += 1;
    for (const mover of effects.getDynamicColliders(t)) {
      if (dynamicColliderViolatesWalkRoute(mover)) {
        dynamicRouteValid = false;
        dynamicRouteViolations += 1;
        if (!firstDynamicViolation) firstDynamicViolation = `${mover.id}@${t.toFixed(1)}s`;
      }
    }
  }
  collisionWorld.setDynamic(effects.getDynamicColliders(0));

  const disposeBuiltScene = () => {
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

  if (!routeValidation.valid || !dynamicRouteValid) {
    // Never render a city whose walk route is blocked. The page falls back to
    // the accessible static portfolio while keeping every link/form usable.
    options.onError?.(
      new Error(
        `Neon walk route preflight failed (${routeValidation.violations[0]?.detail ?? firstDynamicViolation})`,
      ),
    );
    disposeBuiltScene();
    return {
      dispose: () => undefined,
      setProgress: () => undefined,
      setReducedMotion: () => undefined,
      getDebugState: () => ({
        ...emptyDebugState(options.reducedMotion),
        validation: routeValidation,
        dynamicValidation: {
          valid: dynamicRouteValid,
          samples: dynamicRouteSamples,
          violations: dynamicRouteViolations,
        },
        colliders: {
          static: collisionWorld.staticCount,
          dynamic: collisionWorld.dynamicCount,
          byKind: collisionWorld.countsByKind,
        },
      }),
    };
  }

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
  let appliedProgress = 0;
  let safePose: NeonWalkPose = resolveNeonWalkPose(
    collisionWorld,
    0,
    0,
    NEON_PLAYER_RADIUS,
  );
  let collisionEvents = 0;
  let collisionCorrectedFrames = 0;
  let collisionBlockedFrames = 0;
  let lastBlockedBy: string | null = null;

  const advanceWalk = (targetProgress: number, sway: number) => {
    const target = Math.max(0, Math.min(1, targetProgress));
    const from = appliedProgress;
    const zFrom = routeZFromProgress(from);
    const zTo = routeZFromProgress(target);
    const steps = Math.max(1, Math.ceil(Math.abs(zTo - zFrom) / NEON_SWEEP_STEP));
    let allowed = from;
    let pose = safePose;
    let collision = false;
    let corrected = false;
    let blocked = false;
    let blockedBy: string | null = null;

    // Sweep the full travelled segment before applying it: a single fast
    // scroll frame can cross many metres, so endpoint-only tests could tunnel.
    for (let i = 1; i <= steps; i += 1) {
      const p = from + ((target - from) * i) / steps;
      const candidate = resolveNeonWalkPose(
        collisionWorld,
        p,
        sway,
        NEON_PLAYER_RADIUS,
      );
      if (!candidate.safe) {
        blocked = true;
        blockedBy = candidate.blockedBy;
        break;
      }
      allowed = p;
      pose = candidate;
      collision = collision || candidate.collision;
      corrected = corrected || candidate.corrected;
    }

    appliedProgress = allowed;
    safePose = pose;
    return { pose, allowed, collision, corrected, blocked, blockedBy };
  };

  const applyCamera = (dt: number) => {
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
    const motion = advanceWalk(progress, sway);
    if (motion.blocked) {
      // A solid blocks the corridor ahead: stop at the last validated pose.
      progress = motion.allowed;
      progressVelocity = 0;
    }
    if (motion.collision || motion.corrected || motion.blocked) {
      collisionEvents += 1;
      if (motion.corrected) collisionCorrectedFrames += 1;
      if (motion.blocked) {
        collisionBlockedFrames += 1;
        lastBlockedBy = motion.blockedBy;
      }
    }
    const pose = motion.pose;
    const z = pose.z;
    const x = pose.x;
    const y = pose.floorY + NEON_ROUTE.eyeHeight + bob;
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
    }
    // Movers are sampled at the same simulation time as the rendered frame,
    // so dynamic colliders match what the visitor actually sees.
    collisionWorld.setDynamic(effects.getDynamicColliders(reduced ? 0 : time));
    if (!reduced) {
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
    disposeBuiltScene();
  };

  const getDebugState = (): NeonCityDebugState => {
    const pose = safePose;
    const overlap = collisionWorld.collidesAt(
      camera.position.x,
      camera.position.z,
      pose.floorY,
      NEON_PLAYER_RADIUS,
    );
    return {
      progress,
      targetProgress: progressTarget,
      appliedProgress,
      camera: {
        x: camera.position.x,
        y: camera.position.y,
        z: camera.position.z,
      },
      eyeAboveFloor: camera.position.y - pose.floorY,
      route: {
        segmentId: pose.segmentId,
        district: pose.district,
        surface: pose.surface,
        label: pose.label,
        floorY: pose.floorY,
        halfWidth: pose.halfWidth,
        allowedHalf: pose.allowedHalf,
        centerX: pose.centerX,
        lateralOffset: pose.lateralOffset,
      },
      safe: pose.safe && overlap === null,
      solidOverlap: overlap ? `${overlap.kind}:${overlap.id}` : null,
      collision: {
        events: collisionEvents,
        correctedFrames: collisionCorrectedFrames,
        blockedFrames: collisionBlockedFrames,
        lastBlockedBy,
      },
      validation: routeValidation,
      dynamicValidation: {
        valid: dynamicRouteValid,
        samples: dynamicRouteSamples,
        violations: dynamicRouteViolations,
      },
      colliders: {
        static: collisionWorld.staticCount,
        dynamic: collisionWorld.dynamicCount,
        byKind: collisionWorld.countsByKind,
      },
      reduced,
    };
  };

  return {
    dispose,
    setProgress,
    setReducedMotion,
    getDebugState,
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
