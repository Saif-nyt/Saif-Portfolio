import * as THREE from "three";
import { forestWorld } from "../world";
import type { JourneySceneId } from "../forestScenes";
import { STATIONS, SUN_DIR, INSCRIPTION, GUARDIAN, groundH } from "./config";
import { buildEnvironment, applyEnvironmentLighting, type EnvironmentHandles } from "./environment";
import { buildForest, type ForestHandles } from "./forest";
import { buildWater, type WaterHandles } from "./water";
import { buildLife, type LifeHandles } from "./life";
import { buildGuardian, type GuardianHandles } from "./guardian";
import { registerAnchorProjector, type ScreenAnchor } from "./projection";
import type { WindUniforms } from "./assets";

export interface JungleWorldOptions {
  canvas: HTMLCanvasElement;
  reducedMotion: boolean;
  /** First meaningful frame painted (boot veil may lift). */
  onPainted?: () => void;
  /** Every texture / GLTF has settled. */
  onLoaded?: () => void;
  /** WebGL could not be created. */
  onError?: (error: unknown) => void;
}

export interface JungleWorldHandle {
  dispose: () => void;
  setScene: (scene: JourneySceneId, instant?: boolean) => void;
  setProgress: (scene: JourneySceneId, progress: number) => void;
  setReducedMotion: (reduced: boolean) => void;
  notifyTap: (clientX: number, clientY: number) => void;
  acknowledgeGuardian: (strength?: number) => void;
}

const SCENE_ORDER: JourneySceneId[] = STATIONS.map((s) => s.id);

interface WalkLeg {
  /** Catmull-Rom control points in XZ: previous/current station + walkVia. */
  control: Array<[number, number]>;
}

/** Precomputed curved XZ walks for legs that must round scenery. */
const WALK_LEGS: Array<WalkLeg | null> = STATIONS.map((station, index) => {
  const next = STATIONS[index + 1];
  if (!next || !station.walkVia?.length) return null;
  return {
    control: [
      [station.cam[0], station.cam[2]],
      ...station.walkVia,
      [next.cam[0], next.cam[2]],
    ],
  };
});
const _walkPoint = { x: 0, z: 0 };

/** Uniform Catmull-Rom evaluation through the leg's control points. */
function sampleWalkLeg(leg: WalkLeg, g: number): { x: number; z: number } {
  const n = leg.control.length;
  const t = Math.max(0, Math.min(1, g)) * (n - 1);
  const seg = Math.min(n - 2, Math.floor(t));
  const u = t - seg;
  const p0 = leg.control[Math.max(0, seg - 1)];
  const p1 = leg.control[seg];
  const p2 = leg.control[seg + 1];
  const p3 = leg.control[Math.min(n - 1, seg + 2)];
  const u2 = u * u;
  const u3 = u2 * u;
  _walkPoint.x =
    0.5 *
    (2 * p1[0] +
      (-p0[0] + p2[0]) * u +
      (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * u2 +
      (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * u3);
  _walkPoint.z =
    0.5 *
    (2 * p1[1] +
      (-p0[1] + p2[1]) * u +
      (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * u2 +
      (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * u3);
  return _walkPoint;
}
// Hold the station through the chapter's reading zone (40 %), then walk the
// remaining 60 % of the chapter's scroll range — a longer, steadier stride
// than a late dash.
const HOLD_END = 0.4;
const GLIDE_END = 1;
// Critically-damped camera follow: carries velocity through scroll changes so
// the walk accelerates and settles without abrupt speed jumps. Acceleration
// and speed are bounded so normal scrolling stays fluid and long scrollbar /
// landmark jumps ramp in and out like a walk instead of snapping.
const CAM_SMOOTH_TIME = 0.3;
const LOOK_SMOOTH_TIME = 0.36;
const CAM_MAX_SPEED = 46;
const CAM_MAX_ACCEL = 80;
const ENV_TAU = 0.42;
const FOG_COLORS = STATIONS.map((s) => new THREE.Color(s.fog));
const _targetCam = new THREE.Vector3();
const _targetLook = new THREE.Vector3();
const _tmpA = new THREE.Vector3();
const _tmpB = new THREE.Vector3();
const _fogCur = new THREE.Color();
const _fogTarget = new THREE.Color();
const _dir = new THREE.Vector3();
const _proj = new THREE.Vector3();
const _inv = new THREE.Vector3();

function smooth(t: number): number {
  const k = Math.max(0, Math.min(1, t));
  return k * k * (3 - 2 * k);
}

/**
 * Critically-damped spring step for a vector, integrated semi-implicitly with
 * bounded acceleration and speed. Unlike a first-order lerp, velocity is
 * continuous through target changes; the limits keep a long jump from
 * snapping the camera even when the scroll position teleports.
 */
function dampVec3(
  current: THREE.Vector3,
  velocity: THREE.Vector3,
  target: THREE.Vector3,
  smoothTime: number,
  dt: number,
  maxSpeed: number,
  maxAccel: number,
): void {
  const omega = 2 / smoothTime;
  const omegaSq = omega * omega;
  let ax = omegaSq * (target.x - current.x) - 2 * omega * velocity.x;
  let ay = omegaSq * (target.y - current.y) - 2 * omega * velocity.y;
  let az = omegaSq * (target.z - current.z) - 2 * omega * velocity.z;
  const accelSq = ax * ax + ay * ay + az * az;
  if (accelSq > maxAccel * maxAccel) {
    const k = maxAccel / Math.sqrt(accelSq);
    ax *= k;
    ay *= k;
    az *= k;
  }
  velocity.x += ax * dt;
  velocity.y += ay * dt;
  velocity.z += az * dt;
  const speedSq = velocity.lengthSq();
  if (speedSq > maxSpeed * maxSpeed) {
    velocity.multiplyScalar(maxSpeed / Math.sqrt(speedSq));
  }
  current.x += velocity.x * dt;
  current.y += velocity.y * dt;
  current.z += velocity.z * dt;
}

export function createJungleWorld(options: JungleWorldOptions): JungleWorldHandle {
  const { canvas } = options;
  let reduced = options.reducedMotion;
  let disposed = false;

  /* -------------------------------------------------------------- renderer */

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: window.devicePixelRatio < 1.6,
      powerPreference: "high-performance",
      alpha: false,
      stencil: false,
      depth: true,
    });
  } catch (error) {
    options.onError?.(error);
    return {
      dispose: () => undefined,
      setScene: () => undefined,
      setProgress: () => undefined,
      setReducedMotion: () => undefined,
      notifyTap: () => undefined,
      acknowledgeGuardian: () => undefined,
    };
  }

  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  // Shadow pass is throttled below; only refresh every 2nd/3rd frame unless
  // the sun focus is moving during a camera glide.
  renderer.shadowMap.autoUpdate = false;

  const initialW = Math.max(1, window.innerWidth);
  const initialH = Math.max(1, window.innerHeight);
  const isSmall = initialW < 768;
  const dprCap = isSmall ? 1.25 : 1.5;
  let quality = 1;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(52, initialW / initialH, 0.1, 260);
  camera.position.set(...STATIONS[0].cam);

  /* -------------------------------------------------------- pixel scaling */

  const currentFov = () => camera.fov * (Math.PI / 180);
  const devicePx = () =>
    Math.max(
      240,
      (window.innerHeight * renderer.getPixelRatio()) / (2 * Math.tan(currentFov() / 2)),
    );

  const px0 = devicePx();

  /* ----------------------------------------------------------------- world */

  const wind: WindUniforms = { time: { value: 0 }, wind: { value: 0.4 } };
  const env: EnvironmentHandles = buildEnvironment(scene, isSmall, px0 * 0.014);
  const water: WaterHandles = buildWater(scene, isSmall);
  const forest: ForestHandles = buildForest(scene, wind, isSmall);
  const life: LifeHandles = buildLife(scene, isSmall, px0 * 0.02);
  const guardian: GuardianHandles = buildGuardian(scene);

  water.setPxScale(px0);

  const updatePixelScale = () => {
    const px = devicePx();
    env.setDustScale(px * 0.014);
    life.setPxScale(px * 0.02);
    water.setPxScale(px);
  };

  /* ------------------------------------------------------- async asset work */

  let painted = false;
  let loadedSignalled = false;
  let readyFlag = false;
  let warmPending = false;
  let warmed = false;
  let lastViewAhead = 72;

  const texturesPromise = env.applyTextures().catch(() => undefined);
  const lightingPromise = applyEnvironmentLighting(scene, renderer).catch(() => undefined);

  const readyDeadline = new Promise<void>((resolve) => {
    window.setTimeout(resolve, 2800);
  });

  // Reveal only once the ground/cliff textures and first-paint foliage have
  // decoded (or the deadline passes), so the hero never flashes untextured.
  Promise.race([
    Promise.all([forest.ready.catch(() => undefined), texturesPromise]).then(() => undefined),
    readyDeadline,
  ]).then(() => {
    readyFlag = true;
    if (reduced && !disposed) renderStill();
  });

  Promise.allSettled([
    forest.loaded,
    life.loaded,
    guardian.loaded,
    texturesPromise,
    lightingPromise,
  ]).then(() => {
    if (disposed) return;
    if (!loadedSignalled) {
      loadedSignalled = true;
      options.onLoaded?.();
      warmPending = true;
    }
    if (reduced) {
      renderStill();
      warmUp();
    }
  });

  /* ------------------------------------------------------------ scene state */

  let sceneIndex = 0;
  let progress = 0;
  let wantInstant = true;

  const camPos = new THREE.Vector3(...STATIONS[0].cam);
  const camVel = new THREE.Vector3();
  const lookCur = new THREE.Vector3(...STATIONS[0].look);
  const lookVel = new THREE.Vector3();
  let fogDensityCur = STATIONS[0].fogDensity;
  let exposureCur = STATIONS[0].exposure;
  let sunCur = STATIONS[0].sun;
  let hemiCur = STATIONS[0].hemi;
  const focusCur = new THREE.Vector3(...STATIONS[0].focus);
  _fogCur.copy(FOG_COLORS[0]);

  const pointerSmoothed = new THREE.Vector2(0, 0);
  let isPortrait = initialH > initialW * 1.05 || initialW < 640;

  /* ------------------------------------------------------------- projection */

  const inscriptionWorld = new THREE.Vector3(
    INSCRIPTION.x,
    groundH(INSCRIPTION.x, INSCRIPTION.z) + INSCRIPTION.height,
    INSCRIPTION.z,
  );
  const guardianWorld = new THREE.Vector3(
    GUARDIAN.x,
    groundH(GUARDIAN.x, GUARDIAN.z) + GUARDIAN.h * 0.62,
    GUARDIAN.z,
  );

  const projectToScreen = (world: THREE.Vector3, activeScene?: JourneySceneId): ScreenAnchor => {
    if (activeScene && STATIONS[sceneIndex]?.id !== activeScene) {
      return { x: -999, y: -999, visible: false };
    }
    _inv.copy(world).applyMatrix4(camera.matrixWorldInverse);
    const inFront = _inv.z < -0.4;
    _proj.copy(world).project(camera);
    const w = window.innerWidth;
    const h = window.innerHeight;
    const x = (_proj.x * 0.5 + 0.5) * w;
    const y = (-_proj.y * 0.5 + 0.5) * h;
    const onScreen = inFront && _proj.z < 1 && x > -24 && x < w + 24 && y > -24 && y < h + 24;
    return { x, y, visible: onScreen };
  };

  const unregisterProjector = registerAnchorProjector((name) => {
    if (name === "inscription") return projectToScreen(inscriptionWorld, "archive");
    if (name === "guardian") return projectToScreen(guardianWorld, "archive");
    return null;
  });

  /* ---------------------------------------------------------------- update */

  const applyWeather = (t: number, dtTau: number | null) => {
    const i = sceneIndex;
    const j = Math.min(STATIONS.length - 1, i + 1);
    const holdP = smooth(Math.min(1, progress / HOLD_END));
    const g = smooth((progress - HOLD_END) / (GLIDE_END - HOLD_END));
    const a = STATIONS[i];
    const b = STATIONS[j];

    // Camera target: a slow push-in while the visitor reads, then an eased
    // walk to the next station across the back 60 % of the chapter. Any leg
    // with `walkVia` follows a curved XZ path instead of a straight line.
    // The critically-damped follow below smooths start, stop and scroll.
    const lookA = isPortrait ? a.lookMobile : a.look;
    const lookB = isPortrait ? b.lookMobile : b.look;

    _dir.set(lookA[0] - a.cam[0], 0, lookA[2] - a.cam[2]);
    const flatLen = Math.hypot(_dir.x, _dir.z) || 1;
    _dir.x /= flatLen;
    _dir.z /= flatLen;

    const pushM = 0.7 * holdP * (1 - g);
    const walkLeg = WALK_LEGS[i];
    if (walkLeg && j !== i) {
      const p = sampleWalkLeg(walkLeg, g);
      _targetCam.set(
        p.x + _dir.x * pushM,
        a.cam[1] + (b.cam[1] - a.cam[1]) * g,
        p.z + _dir.z * pushM,
      );
    } else {
      _targetCam.set(
        a.cam[0] + (b.cam[0] - a.cam[0]) * g + _dir.x * pushM,
        a.cam[1] + (b.cam[1] - a.cam[1]) * g,
        a.cam[2] + (b.cam[2] - a.cam[2]) * g + _dir.z * pushM,
      );
    }
    _targetLook.set(
      lookA[0] + (lookB[0] - lookA[0]) * g,
      lookA[1] + (lookB[1] - lookA[1]) * g,
      lookA[2] + (lookB[2] - lookA[2]) * g,
    );

    // Atmosphere targets interpolate along the same station axis.
    _fogTarget.copy(FOG_COLORS[i]);
    if (g > 0 && j !== i) _fogTarget.lerp(FOG_COLORS[j], g);
    const fogTarget = a.fogDensity + (b.fogDensity - a.fogDensity) * g;
    const expTarget = a.exposure + (b.exposure - a.exposure) * g;
    const sunTarget = a.sun + (b.sun - a.sun) * g;
    const hemiTarget = a.hemi + (b.hemi - a.hemi) * g;
    _tmpA.set(
      a.focus[0] + (b.focus[0] - a.focus[0]) * g,
      a.focus[1] + (b.focus[1] - a.focus[1]) * g,
      a.focus[2] + (b.focus[2] - a.focus[2]) * g,
    );

    const first = wantInstant || dtTau === null;
    if (first) {
      camPos.copy(_targetCam);
      camVel.set(0, 0, 0);
      lookCur.copy(_targetLook);
      lookVel.set(0, 0, 0);
      _fogCur.copy(_fogTarget);
      fogDensityCur = fogTarget;
      exposureCur = expTarget;
      sunCur = sunTarget;
      hemiCur = hemiTarget;
      focusCur.copy(_tmpA);
      wantInstant = false;
    } else {
      dampVec3(
        camPos,
        camVel,
        _targetCam,
        CAM_SMOOTH_TIME,
        dtTau,
        CAM_MAX_SPEED,
        CAM_MAX_ACCEL,
      );
      dampVec3(
        lookCur,
        lookVel,
        _targetLook,
        LOOK_SMOOTH_TIME,
        dtTau,
        CAM_MAX_SPEED,
        CAM_MAX_ACCEL,
      );

      const ke = 1 - Math.exp(-dtTau / ENV_TAU);
      _fogCur.lerp(_fogTarget, ke);
      fogDensityCur += (fogTarget - fogDensityCur) * ke;
      exposureCur += (expTarget - exposureCur) * ke;
      sunCur += (sunTarget - sunCur) * ke;
      hemiCur += (hemiTarget - hemiCur) * ke;
      focusCur.lerp(_tmpA, ke);
    }

    // Pointer parallax (kept subtle so it reads as breathing, not steering).
    const p = forestWorld.pointer;
    const pTargetX = p.active ? Math.max(-1, Math.min(1, p.nx)) : 0;
    const pTargetY = p.active ? Math.max(-1, Math.min(1, p.ny)) : 0;
    const pk = dtTau === null ? 1 : 1 - Math.exp(-dtTau / 0.32);
    pointerSmoothed.x += (pTargetX - pointerSmoothed.x) * pk;
    pointerSmoothed.y += (pTargetY - pointerSmoothed.y) * pk;

    camera.position.copy(camPos);
    camera.position.x += pointerSmoothed.x * 0.13;
    camera.position.y += -pointerSmoothed.y * 0.075;
    _tmpB.copy(lookCur);
    _tmpB.x += pointerSmoothed.x * 0.32;
    _tmpB.y += -pointerSmoothed.y * 0.18;
    camera.lookAt(_tmpB);
    camera.updateMatrixWorld();

    // Apply lighting / fog.
    const fog = scene.fog as THREE.FogExp2;
    fog.color.copy(_fogCur);
    fog.density = fogDensityCur;
    if (scene.background instanceof THREE.Color) scene.background.copy(_fogCur);
    env.skyMat.uniforms.uFogColor.value.copy(_fogCur);
    renderer.toneMappingExposure = exposureCur;
    env.sun.intensity = 2.5 * sunCur;
    env.hemi.intensity = 0.62 * hemiCur;
    env.sun.position.copy(focusCur).addScaledVector(SUN_DIR, 42);
    env.sun.target.position.copy(focusCur);
    env.sun.target.updateMatrixWorld();

    water.setAtmosphere(_fogCur, fogDensityCur);
    life.setAtmosphere(_fogCur, fogDensityCur);
    guardian.setAtmosphere(_fogCur, fogDensityCur, sunCur);
  };

  const stepModules = (t: number, dt: number) => {
    wind.time.value = t;
    wind.wind.value = Math.max(0.12, forestWorld.wind);
    env.dustMat.uniforms.uTime.value = t;
    env.dustMat.uniforms.uFogDensity.value = fogDensityCur;
    for (const shaft of env.shafts) {
      const m = shaft.material as THREE.ShaderMaterial;
      if (m.uniforms?.uTime) m.uniforms.uTime.value = t;
    }
    forest.update(t);
    // Distance culling tracks the current fog density: stop drawing a chunk
    // once fog has already swallowed it (~95%+ opacity) instead of at a fixed
    // distance. Dense entrance/journal fog culls sooner; misty waterfall later.
    const viewAhead = Math.min(isSmall ? 78 : 86, Math.max(42, (isSmall ? 1.5 : 1.65) / Math.max(0.018, fogDensityCur)));
    lastViewAhead = viewAhead;
    forest.setViewZ(camPos.z, viewAhead);
    water.update(t);
    life.update(t);
    guardian.update(t, dt, camera, {
      nx: pointerSmoothed.x,
      ny: pointerSmoothed.y,
      active: forestWorld.pointer.active && !!forestWorld.pointer.lastMove,
    });
  };

  /* ------------------------------------------------------ GPU pre-warm */
  // Chunked meshes outside the opening view would otherwise upload their
  // geometries/textures and compile shaders lazily the first time a scroll
  // reveals them (a 200–450 ms hitch on mobile). One hidden pre-warm frame
  // with frustum culling disabled uploads the whole world while the visitor
  // is still reading the hero; the rendered image is identical.
  let warmScheduled = 0;
  let warmRendering = false;
  const warmUp = () => {
    if (warmed || disposed) return;
    warmed = true;
    const renderAll = () => {
      if (disposed || warmRendering) return;
      warmRendering = true;
      forest.showAllChunks(true);
      const saved: Array<[THREE.Object3D, boolean]> = [];
      scene.traverse((o) => {
        const r = o as THREE.Mesh;
        if (r.isMesh || (o as THREE.Points).isPoints || (o as THREE.Sprite).isSprite) {
          saved.push([o, o.frustumCulled]);
          o.frustumCulled = false;
        }
      });
      renderer.shadowMap.needsUpdate = true;
      renderer.render(scene, camera);
      for (const [o, fc] of saved) o.frustumCulled = fc;
      forest.setViewZ(camPos.z, lastViewAhead);
      warmRendering = false;
    };
    // Prefer parallel shader compilation (KHR_parallel_shader_compile) so the
    // 59 materials compile without one long blocking task; fall back to a
    // synchronous compile inside compileAsync when the extension is absent.
    try {
      void renderer.compileAsync(scene, camera).then(renderAll, renderAll);
    } catch {
      renderAll();
    }
  };

  /* ------------------------------------------------------------- main loop */

  let raf = 0;
  let lastMs = performance.now();
  let frameCount = 0;
  let accumMs = 0;
  let qualitySteps = 0;
  let shadowFrame = 0;
  let lastShadowX = Number.NaN;
  let lastShadowY = Number.NaN;
  let lastShadowZ = Number.NaN;
  let lastShadowSun = Number.NaN;
  const shadowEvery = isSmall ? 3 : 2;

  const renderFrame = (nowMs: number) => {
    const dt = Math.min(0.05, Math.max(0.001, (nowMs - lastMs) / 1000));
    lastMs = nowMs;
    const t = nowMs / 1000;
    applyWeather(t, dt);
    stepModules(t, dt);
    if (warmPending && painted && !warmed) {
      // Defer one idle beat so the first painted hero frames stay instant.
      if (!warmScheduled) {
        warmScheduled = window.setTimeout(() => {
          warmScheduled = 0;
          if (disposed || warmed) return;
          warmUp();
        }, 650);
      }
    } else if (warmPending && painted && warmed) {
      warmPending = false;
    }
    // Refresh the sun shadow map every frame while the sun focus moves,
    // otherwise at 1/2 (desktop) or 1/3 (mobile) rate for subtle wind shadows.
    const focusMoved =
      !Number.isFinite(lastShadowZ) ||
      Math.abs(focusCur.x - lastShadowX) +
        Math.abs(focusCur.y - lastShadowY) +
        Math.abs(focusCur.z - lastShadowZ) >
        0.04 ||
      Math.abs(sunCur - lastShadowSun) > 0.008;
    shadowFrame++;
    renderer.shadowMap.needsUpdate = focusMoved || shadowFrame % shadowEvery === 0;
    if (focusMoved) {
      lastShadowX = focusCur.x;
      lastShadowY = focusCur.y;
      lastShadowZ = focusCur.z;
      lastShadowSun = sunCur;
    }
    renderer.render(scene, camera);

    if (!painted) {
      frameCount++;
      if (frameCount >= 2 && (readyFlag || frameCount > 90)) {
        painted = true;
        frameCount = 0;
        accumMs = 0;
        lastMs = nowMs;
        options.onPainted?.();
      }
    } else if (qualitySteps < 3 && t > 4 && !reduced) {
      // Adaptive resolution: only a clear, sustained slowdown triggers a step.
      accumMs += dt * 1000;
      frameCount++;
      if (frameCount >= 100) {
        const avg = accumMs / frameCount;
        frameCount = 0;
        accumMs = 0;
        if (avg > 30 && renderer.getPixelRatio() > 0.72) {
          quality *= 0.82;
          qualitySteps++;
          resize(true);
        }
      }
    }
  };

  const loop = (nowMs: number) => {
    if (disposed) return;
    raf = requestAnimationFrame(loop);
    renderFrame(nowMs);
  };

  /* ------------------------------------------------------------ reduced mode */

  const stillT = () => 9.4 + sceneIndex * 1.37;

  const renderStill = () => {
    if (disposed) return;
    lastMs = performance.now();
    const t = stillT();
    wantInstant = true;
    pointerSmoothed.set(0, 0);
    applyWeather(t, null);
    stepModules(t, 0.016);
    renderer.shadowMap.needsUpdate = true;
    renderer.render(scene, camera);
    if (!painted) {
      painted = true;
      options.onPainted?.();
    }
  };

  /* -------------------------------------------------------------- resize */

  let resizeRaf = 0;
  function resize(fromQuality = false) {
    if (disposed) return;
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    const wasPortrait = isPortrait;
    isPortrait = h > w * 1.05 || w < 640;
    const fov = isPortrait ? 70 : w < 900 ? 58 : 52;
    camera.fov = fov;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    const pr = Math.min(window.devicePixelRatio || 1, dprCap) * quality;
    renderer.setPixelRatio(Math.max(0.6, pr));
    renderer.setSize(w, h, false);
    updatePixelScale();
    if (reduced) renderStill();
    else if (wasPortrait !== isPortrait && !fromQuality) {
      // Re-seed camera look smoothly; the damped follow covers the change.
    }
  }

  const onResize = () => {
    if (resizeRaf) return;
    resizeRaf = requestAnimationFrame(() => {
      resizeRaf = 0;
      resize();
    });
  };

  resize();

  /* ------------------------------------------------------- world event wiring */

  const unsubscribeWorld = forestWorld.on((event) => {
    if (disposed) return;
    const strength = event.strength ?? 0.8;
    const sceneId = event.scene ?? forestWorld.scene;
    switch (event.type) {
      case "guardian-ack":
        guardian.acknowledge(strength);
        break;
      case "mist-surge":
      case "water-spirit":
        water.surge(strength);
        break;
      case "butterfly-flush":
      case "leaves":
      case "bird-flock":
      case "bird-takeoff":
      case "firefly-bloom":
      case "fireflies":
        life.react(event.type, sceneId, strength);
        break;
      case "scene":
        if (reduced) renderStill();
        break;
      default:
        break;
    }
  });

  /* ------------------------------------------------------------ public API */

  const setScene = (id: JourneySceneId, instant = false) => {
    const idx = SCENE_ORDER.indexOf(id);
    if (idx < 0 || idx === sceneIndex) {
      if (instant) {
        wantInstant = true;
        if (reduced) renderStill();
      }
      return;
    }
    sceneIndex = idx;
    progress = forestWorld.progressOf(id);
    if (instant || reduced) {
      wantInstant = true;
      if (reduced) renderStill();
    }
  };

  const setProgress = (id: JourneySceneId, p: number) => {
    if (SCENE_ORDER[sceneIndex] !== id) return;
    progress = Math.max(0, Math.min(1, p));
  };

  const tapRaycaster = new THREE.Raycaster();
  const tapVec = new THREE.Vector2();

  const notifyTap = (clientX: number, clientY: number) => {
    if (disposed || reduced) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2) return;
    const nx = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ny = -(((clientY - rect.top) / rect.height) * 2 - 1);
    const raycaster = tapRaycaster;
    raycaster.setFromCamera(tapVec.set(nx, ny), camera);
    if (guardian.hitTest(raycaster)) {
      guardian.acknowledge(1);
      forestWorld.emit("guardian-ack", { strength: 1 });
    }
  };

  const acknowledgeGuardian = (strength = 0.9) => {
    guardian.acknowledge(strength);
    if (reduced) renderStill();
  };

  const setReducedMotion = (next: boolean) => {
    if (reduced === next) return;
    reduced = next;
    if (reduced) {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      renderStill();
    } else {
      lastMs = performance.now();
      raf = requestAnimationFrame(loop);
    }
  };

  /* ------------------------------------------------------------- start up */

  window.addEventListener("resize", onResize, { passive: true });
  window.addEventListener("orientationchange", onResize, { passive: true });

  if (reduced) {
    renderStill();
  } else {
    lastMs = performance.now();
    raf = requestAnimationFrame(loop);
  }

  /* --------------------------------------------------------------- dispose */

  const dispose = () => {
    if (disposed) return;
    disposed = true;
    if (raf) cancelAnimationFrame(raf);
    if (resizeRaf) cancelAnimationFrame(resizeRaf);
    window.removeEventListener("resize", onResize);
    window.removeEventListener("orientationchange", onResize);
    unsubscribeWorld();
    unregisterProjector();

    try {
      forest.dispose();
      water.dispose();
      life.dispose();
      guardian.dispose();
    } catch {
      /* teardown must continue to the renderer */
    }

    scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
      const mat = (mesh as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(mat)) mat.forEach((m) => disposeMaterial(m));
      else if (mat) disposeMaterial(mat);
    });
    scene.clear();
    renderer.dispose();
  };

  return {
    dispose,
    setScene,
    setProgress,
    setReducedMotion,
    notifyTap,
    acknowledgeGuardian,
  };
}

function disposeMaterial(mat: THREE.Material): void {
  const anyMat = mat as THREE.Material & {
    map?: THREE.Texture | null;
    uniforms?: Record<string, { value: unknown }>;
  };
  if (anyMat.map) anyMat.map.dispose();
  if (anyMat.uniforms) {
    // Leave shared textures (cached PBR sets) alone; dispose only GPU program.
    mat.dispose();
    return;
  }
  mat.dispose();
}
