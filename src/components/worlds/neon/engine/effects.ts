import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { NEON_COMM_TOWER, NEON_HEX, NEON_ROUTE } from "./config";
import {
  createNeonRng,
  createRadialGlowTexture,
  createSteamSprite,
} from "./textures";
import type { NeonColliderSpec } from "./navigation";

export interface NeonEffectsHandles {
  group: THREE.Group;
  update: (
    time: number,
    dt: number,
    camera: THREE.Camera,
    reduced: boolean,
    pixelRatio?: number,
  ) => void;
  /** Solid moving bodies for the exact render time, in world space. */
  getDynamicColliders: (time: number) => NeonColliderSpec[];
}

const SKY_VERTEX = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const SKY_FRAGMENT = /* glsl */ `
precision highp float;
uniform float uTime;
varying vec3 vDir;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

void main() {
  vec3 d = normalize(vDir);
  float h = clamp(d.y * 0.5 + 0.5, 0.0, 1.0);
  float horizon = smoothstep(0.66, 0.47, h);

  vec3 zenith = vec3(0.008, 0.012, 0.032);
  vec3 middle = vec3(0.015, 0.028, 0.070);
  vec3 low = vec3(0.055, 0.050, 0.120);
  vec3 col = mix(middle, zenith, smoothstep(0.52, 0.93, h));
  col = mix(col, low, horizon * 0.85);

  // City light pollution hugging the horizon, biased ahead of the route.
  float billow = pow(clamp(1.0 - abs(d.y - 0.04) * 4.8, 0.0, 1.0), 2.6);
  float ahead = smoothstep(-0.2, 0.9, -d.z);
  col += vec3(0.11, 0.055, 0.16) * billow * (0.35 + ahead * 0.65);
  col += vec3(0.015, 0.095, 0.13) * pow(clamp(1.0 - abs(d.y + 0.01) * 6.0, 0.0, 1.0), 2.2) * 0.55;

  // Slow overcast cloud bands instead of a flat gradient.
  vec2 cloudUV = d.xz / max(0.16, d.y + 0.24);
  float n = vnoise(cloudUV * 1.1 + vec2(uTime * 0.006, 4.3));
  n += 0.55 * vnoise(cloudUV * 2.4 + vec2(-uTime * 0.004, 9.1));
  float clouds = smoothstep(0.48, 0.92, n) * smoothstep(0.02, 0.35, d.y);
  col += vec3(0.04, 0.055, 0.105) * clouds * 0.65;

  // Sparse stars through gaps in the haze.
  vec2 starGrid = floor(vec2(atan(d.z, d.x), asin(clamp(d.y, -1.0, 1.0))) * vec2(170.0, 95.0));
  float star = step(0.9965, hash21(starGrid)) * smoothstep(0.12, 0.5, d.y) * (1.0 - clouds * 0.8);
  col += vec3(0.7, 0.82, 1.0) * star * 0.75;

  // Dark ground haze below the horizon seam.
  col = mix(vec3(0.012, 0.015, 0.03), col, smoothstep(-0.28, 0.02, d.y));
  // Dither against banding in the dark gradients.
  col += (hash21(gl_FragCoord.xy) - 0.5) / 220.0;

  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}
`;

const RAIN_VERTEX = /* glsl */ `
attribute vec3 aBase;
attribute float aSize;
attribute float aSpeed;
uniform float uTime;
uniform vec3 uCam;
uniform float uPixelRatio;
uniform float uSpanX;
uniform float uSpanZ;
uniform float uSpanY;
varying float vFade;
void main() {
  float x = mod(aBase.x * uSpanX - uCam.x + uSpanX * 0.5, uSpanX) - uSpanX * 0.5 + uCam.x;
  float z = mod(aBase.z * uSpanZ - uCam.z + uSpanZ * 0.5, uSpanZ) - uSpanZ * 0.5 + uCam.z;
  float y = mod(aBase.y * uSpanY - uTime * aSpeed, uSpanY) + 0.1;
  vec3 world = vec3(x + sin(uTime * 0.4 + aBase.y * 20.0) * 0.25, y, z);
  vec4 mv = viewMatrix * vec4(world, 1.0);
  gl_Position = projectionMatrix * mv;
  float dist = max(1.0, -mv.z);
  gl_PointSize = clamp(aSize * uPixelRatio * (150.0 / dist), 1.5, 16.0);
  vFade = smoothstep(58.0, 6.0, dist);
}
`;

const RAIN_FRAGMENT = /* glsl */ `
precision highp float;
uniform float uOpacity;
varying float vFade;
void main() {
  vec2 uv = gl_PointCoord;
  float nx = abs(uv.x - 0.5) * 2.0;
  float streak = smoothstep(0.52, 0.06, nx) * smoothstep(0.0, 0.12, uv.y) * smoothstep(1.0, 0.86, uv.y);
  float alpha = streak * vFade * uOpacity;
  if (alpha < 0.01) discard;
  gl_FragColor = vec4(vec3(0.62, 0.8, 0.96), alpha);
}
`;

const MOTE_VERTEX = /* glsl */ `
attribute vec3 aBase;
attribute float aSize;
uniform float uTime;
uniform vec3 uCam;
uniform float uPixelRatio;
uniform float uSpan;
varying float vFade;
void main() {
  float x = mod(aBase.x * uSpan - uCam.x + uSpan * 0.5, uSpan) - uSpan * 0.5 + uCam.x;
  float z = mod(aBase.z * uSpan - uCam.z + uSpan * 0.5, uSpan) - uSpan * 0.5 + uCam.z;
  float y = mod(aBase.y * 14.0 + uTime * 0.12 * (0.4 + aBase.x), 14.0) + 0.4;
  vec3 world = vec3(x + sin(uTime * 0.15 + aBase.z * 14.0) * 0.8, y, z);
  vec4 mv = viewMatrix * vec4(world, 1.0);
  gl_Position = projectionMatrix * mv;
  float dist = max(1.0, -mv.z);
  gl_PointSize = clamp(aSize * uPixelRatio * (55.0 / dist), 1.0, 7.0);
  vFade = smoothstep(44.0, 5.0, dist);
}
`;

const MOTE_FRAGMENT = /* glsl */ `
precision highp float;
uniform float uOpacity;
varying float vFade;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float alpha = smoothstep(1.0, 0.1, d) * vFade * uOpacity;
  if (alpha < 0.01) discard;
  gl_FragColor = vec4(vec3(0.35, 0.78, 1.0), alpha);
}
`;

interface VehicleSpec {
  kind: "flying" | "ground";
  x: number;
  y: number;
  z0: number;
  speed: number;
  dir: 1 | -1;
  scale: number;
  seed: number;
  color: number;
}

function makeVehicleBody(): THREE.BufferGeometry {
  // Sleek low-profile wedge body built from five cross-sections.
  const sections = [
    { z: -2.96, w: 0.26, bot: 0.26, top: 0.42 },
    { z: -2.05, w: 0.78, bot: 0.18, top: 0.52 },
    { z: -0.65, w: 0.96, bot: 0.16, top: 0.58 },
    { z: 1.45, w: 0.9, bot: 0.16, top: 0.56 },
    { z: 2.68, w: 0.52, bot: 0.24, top: 0.46 },
  ];
  const positions: number[] = [];
  const indices: number[] = [];
  sections.forEach((sec) => {
    positions.push(
      -sec.w, sec.bot, sec.z,
      sec.w, sec.bot, sec.z,
      sec.w, sec.top, sec.z,
      -sec.w, sec.top, sec.z,
    );
  });
  for (let i = 0; i < sections.length - 1; i += 1) {
    const a = i * 4;
    const b = (i + 1) * 4;
    // bottom, right, top, left panels
    indices.push(a, b, b + 1, a, b + 1, a + 1);
    indices.push(a + 1, b + 1, b + 2, a + 1, b + 2, a + 2);
    indices.push(a + 2, b + 2, b + 3, a + 2, b + 3, a + 3);
    indices.push(a + 3, b + 3, b, a + 3, b, a);
  }
  // End caps.
  indices.push(0, 1, 2, 0, 2, 3);
  const last = (sections.length - 1) * 4;
  indices.push(last, last + 2, last + 1, last, last + 3, last + 2);
  const wedge = new THREE.BufferGeometry();
  wedge.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  wedge.setIndex(indices);
  wedge.computeVertexNormals();

  const cabin = new THREE.BoxGeometry(1.18, 0.28, 1.65);
  cabin.translate(0, 0.68, 0.25);
  cabin.deleteAttribute("uv");
  const merged = mergeGeometries([wedge, cabin], false);
  wedge.dispose();
  cabin.dispose();
  return merged ?? new THREE.BoxGeometry(1.6, 0.4, 3.2);
}

function wrap(value: number, min: number, max: number): number {
  const span = max - min;
  return ((((value - min) % span) + span) % span) + min;
}

export function buildNeonEffects(options: {
  quality: "high" | "low";
  fogColor: THREE.Color;
  fogDensity: number;
}): NeonEffectsHandles {
  const { quality } = options;
  const group = new THREE.Group();
  group.name = "neon-effects";
  const rng = createNeonRng(33107);

  /* ----------------------------------------------------------------- sky */

  const skyUniforms = { uTime: { value: 0 } };
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(1250, quality === "high" ? 32 : 20, quality === "high" ? 20 : 14),
    new THREE.ShaderMaterial({
      uniforms: skyUniforms,
      vertexShader: SKY_VERTEX,
      fragmentShader: SKY_FRAGMENT,
      side: THREE.BackSide,
      depthWrite: false,
      depthTest: false,
      fog: false,
    }),
  );
  sky.position.set(0, 0, -310);
  sky.renderOrder = -1000;
  sky.frustumCulled = false;
  sky.name = "neon-sky";
  group.add(sky);

  /* ---------------------------------------------------------------- rain */

  const rainCount = quality === "high" ? 1500 : 650;
  const rainBase = new Float32Array(rainCount * 3);
  const rainSize = new Float32Array(rainCount);
  const rainSpeed = new Float32Array(rainCount);
  for (let i = 0; i < rainCount; i += 1) {
    rainBase[i * 3] = rng();
    rainBase[i * 3 + 1] = rng();
    rainBase[i * 3 + 2] = rng();
    rainSize[i] = 1.1 + rng() * 2.4;
    rainSpeed[i] = 15 + rng() * 12;
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(rainCount * 3), 3));
  rainGeo.setAttribute("aBase", new THREE.BufferAttribute(rainBase, 3));
  rainGeo.setAttribute("aSize", new THREE.BufferAttribute(rainSize, 1));
  rainGeo.setAttribute("aSpeed", new THREE.BufferAttribute(rainSpeed, 1));
  rainGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 1000);
  const rainUniforms = {
    uTime: { value: 0 },
    uCam: { value: new THREE.Vector3() },
    uPixelRatio: { value: 1 },
    uSpanX: { value: quality === "high" ? 52 : 34 },
    uSpanZ: { value: quality === "high" ? 68 : 46 },
    uSpanY: { value: quality === "high" ? 26 : 20 },
    uOpacity: { value: quality === "high" ? 0.5 : 0.38 },
  };
  const rain = new THREE.Points(
    rainGeo,
    new THREE.ShaderMaterial({
      uniforms: rainUniforms,
      vertexShader: RAIN_VERTEX,
      fragmentShader: RAIN_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    }),
  );
  rain.frustumCulled = false;
  rain.renderOrder = 20;
  rain.name = "neon-rain";
  group.add(rain);

  /* --------------------------------------------------------------- motes */

  const moteCount = quality === "high" ? 260 : 110;
  const moteBase = new Float32Array(moteCount * 3);
  const moteSize = new Float32Array(moteCount);
  for (let i = 0; i < moteCount; i += 1) {
    moteBase[i * 3] = rng();
    moteBase[i * 3 + 1] = rng();
    moteBase[i * 3 + 2] = rng();
    moteSize[i] = 0.7 + rng() * 1.8;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(moteCount * 3), 3));
  moteGeo.setAttribute("aBase", new THREE.BufferAttribute(moteBase, 3));
  moteGeo.setAttribute("aSize", new THREE.BufferAttribute(moteSize, 1));
  moteGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 1000);
  const moteUniforms = {
    uTime: { value: 0 },
    uCam: { value: new THREE.Vector3() },
    uPixelRatio: { value: 1 },
    uSpan: { value: 42 },
    uOpacity: { value: 0.45 },
  };
  const motes = new THREE.Points(
    moteGeo,
    new THREE.ShaderMaterial({
      uniforms: moteUniforms,
      vertexShader: MOTE_VERTEX,
      fragmentShader: MOTE_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    }),
  );
  motes.frustumCulled = false;
  motes.renderOrder = 18;
  motes.name = "neon-motes";
  group.add(motes);

  /* ------------------------------------------------------------ vehicles */

  const vehicles: VehicleSpec[] = [];
  const flyingCount = quality === "high" ? 13 : 7;
  for (let i = 0; i < flyingCount; i += 1) {
    const dir: 1 | -1 = i % 3 === 0 ? 1 : -1;
    const lane = [-6.2, -2.8, 2.2, 5.8][i % 4] ?? 0;
    vehicles.push({
      kind: "flying",
      x: lane + (rng() - 0.5) * 1.4,
      y: 17 + rng() * 30 + (i % 3) * 5,
      z0: 60 - rng() * 900,
      speed: 9 + rng() * 13,
      dir,
      scale: 0.72 + rng() * 0.5,
      seed: rng() * 10,
      color: dir > 0 ? NEON_HEX.cyan : NEON_HEX.magenta,
    });
  }
  const groundCount = quality === "high" ? 6 : 3;
  for (let i = 0; i < groundCount; i += 1) {
    const dir: 1 | -1 = i % 2 === 0 ? -1 : 1;
    vehicles.push({
      kind: "ground",
      x: dir < 0 ? 6.1 : -6.1,
      y: 0.06,
      z0: 20 - (i / groundCount) * 500,
      speed: 8 + rng() * 6,
      dir,
      scale: 0.54 + rng() * 0.06,
      seed: rng() * 10,
      color: dir < 0 ? NEON_HEX.magenta : NEON_HEX.cyan,
    });
  }

  const vehicleCount = vehicles.length;
  const bodyGeo = makeVehicleBody();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x2a3e58,
    emissive: new THREE.Color(0x10263f),
    emissiveIntensity: 0.95,
    roughness: 0.3,
    metalness: 0.8,
    side: THREE.DoubleSide,
    fog: true,
  });
  const bodies = new THREE.InstancedMesh(bodyGeo, bodyMat, vehicleCount);
  bodies.name = "neon-vehicles";
  bodies.frustumCulled = false;
  bodies.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

  const frontGeo = new THREE.BoxGeometry(0.86, 0.09, 0.06);
  frontGeo.translate(0, 0.36, -2.99);
  const rearGeo = new THREE.BoxGeometry(1.08, 0.1, 0.06);
  rearGeo.translate(0, 0.37, 2.71);
  const frontLights = new THREE.InstancedMesh(
    frontGeo,
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      toneMapped: false,
      fog: true,
    }),
    vehicleCount,
  );
  const rearLights = new THREE.InstancedMesh(
    rearGeo,
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      toneMapped: false,
      fog: true,
    }),
    vehicleCount,
  );
  frontLights.frustumCulled = false;
  rearLights.frustumCulled = false;
  frontLights.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  rearLights.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const lightColor = new THREE.Color();
  vehicles.forEach((v, index) => {
    lightColor.setHex(v.kind === "flying" ? 0xc9f4ff : 0xe8f6ff);
    frontLights.setColorAt(index, lightColor);
    lightColor.setHex(0xff2e6f);
    rearLights.setColorAt(index, lightColor);
  });
  if (frontLights.instanceColor) frontLights.instanceColor.needsUpdate = true;
  if (rearLights.instanceColor) rearLights.instanceColor.needsUpdate = true;
  group.add(bodies);
  group.add(frontLights);
  group.add(rearLights);

  const dummy = new THREE.Object3D();
  const updateVehicles = (time: number) => {
    for (let i = 0; i < vehicleCount; i += 1) {
      const v = vehicles[i];
      const min = v.kind === "flying" ? -1060 : -534;
      const max = v.kind === "flying" ? 96 : 38;
      const z = wrap(v.z0 + v.dir * v.speed * time, min, max);
      const bob =
        v.kind === "flying"
          ? Math.sin(time * 0.55 + v.seed * 2.1) * 0.35
          : Math.sin(time * 5.0 + v.seed) * 0.012;
      const sway =
        v.kind === "flying"
          ? Math.sin(time * 0.23 + v.seed * 1.7) * 0.6
          : 0;
      dummy.position.set(v.x + sway, v.y + bob, z);
      dummy.rotation.set(0, v.dir > 0 ? Math.PI : 0, 0);
      dummy.scale.setScalar(v.scale);
      dummy.updateMatrix();
      bodies.setMatrixAt(i, dummy.matrix);
      frontLights.setMatrixAt(i, dummy.matrix);
      rearLights.setMatrixAt(i, dummy.matrix);
    }
    bodies.instanceMatrix.needsUpdate = true;
    frontLights.instanceMatrix.needsUpdate = true;
    rearLights.instanceMatrix.needsUpdate = true;
  };
  updateVehicles(0);

  /* ----------------------------------------------------- service robots */

  const robotBodyMat = new THREE.MeshStandardMaterial({
    color: 0x111c2b,
    roughness: 0.42,
    metalness: 0.7,
    fog: true,
  });
  const robotLightMat = new THREE.MeshBasicMaterial({
    color: NEON_HEX.cyan,
    toneMapped: false,
    fog: true,
  });
  const robotSpecs = [
    { x: 10.7, z0: -30, speed: 1.5, dir: -1 as const, accent: NEON_HEX.cyan },
    { x: -10.9, z0: -250, speed: 1.25, dir: 1 as const, accent: NEON_HEX.blue },
    { x: 10.9, z0: -430, speed: 1.4, dir: -1 as const, accent: NEON_HEX.magenta },
  ];
  const robots = robotSpecs.map((spec) => {
    const robot = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.62, 0.8), robotBodyMat);
    body.position.y = 0.45;
    robot.add(body);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.26, 0.46), robotBodyMat);
    head.position.set(0, 0.9, -0.1);
    robot.add(head);
    const eye = new THREE.Mesh(
      new THREE.BoxGeometry(0.3, 0.07, 0.05),
      new THREE.MeshBasicMaterial({
        color: spec.accent,
        toneMapped: false,
        fog: true,
      }),
    );
    eye.position.set(0, 0.93, -0.34);
    robot.add(eye);
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.05, 0.06), robotLightMat);
    strip.position.set(0, 0.54, -0.41);
    robot.add(strip);
    group.add(robot);
    return { robot, spec };
  });

  /* ------------------------------------------------------- solid movers */
  // Only vehicles and robots are solid movers. Rain, motes, steam, beacons
  // and sky effects stay decorative and never enter collision queries.
  const dynamicColliders: NeonColliderSpec[] = [
    ...vehicles.map((v, index): NeonColliderSpec => ({
      id: `dynamic-vehicle-${index}`,
      kind: "vehicle",
      x: v.x,
      y: v.y,
      z: 0,
      w: 1.96 * v.scale,
      h: 0.7 * v.scale,
      d: 5.72 * v.scale,
      rotY: v.dir > 0 ? Math.PI : 0,
      label: v.kind === "flying" ? "flying vehicle" : "ground vehicle",
    })),
    ...robots.map((_, index): NeonColliderSpec => ({
      id: `dynamic-robot-${index}`,
      kind: "robot",
      x: 0,
      y: 0,
      z: 0,
      w: 0.64,
      h: 1.06,
      d: 0.9,
      rotY: 0,
      label: "service robot",
    })),
  ];

  const getDynamicColliders = (time: number): NeonColliderSpec[] => {
    let cursor = 0;
    for (let i = 0; i < vehicles.length; i += 1) {
      const v = vehicles[i];
      const min = v.kind === "flying" ? -1060 : -534;
      const max = v.kind === "flying" ? 96 : 38;
      const z = wrap(v.z0 + v.dir * v.speed * time, min, max);
      const bob =
        v.kind === "flying"
          ? Math.sin(time * 0.55 + v.seed * 2.1) * 0.35
          : Math.sin(time * 5.0 + v.seed) * 0.012;
      const sway =
        v.kind === "flying"
          ? Math.sin(time * 0.23 + v.seed * 1.7) * 0.6
          : 0;
      const collider = dynamicColliders[cursor];
      collider.x = v.x + sway;
      collider.y = v.y + bob + 0.49 * v.scale;
      collider.z = z + (v.dir > 0 ? 0.14 : -0.14) * v.scale;
      collider.rotY = v.dir > 0 ? Math.PI : 0;
      cursor += 1;
    }
    for (let i = 0; i < robots.length; i += 1) {
      const { spec } = robots[i];
      const z = wrap(spec.z0 + spec.dir * spec.speed * time, -530, -10);
      const collider = dynamicColliders[cursor];
      collider.x = spec.x;
      collider.y = 0.02 + Math.sin(time * 2.2 + i) * 0.015 + 0.53;
      collider.z = z + (spec.dir > 0 ? 0.0175 : -0.0175);
      collider.rotY = spec.dir > 0 ? Math.PI : 0;
      cursor += 1;
    }
    return dynamicColliders;
  };

  /* --------------------------------------------------------------- steam */

  const steamTexture = createSteamSprite(11);
  const steamSpecs = [
    { x: 7.8, y: 0.3, z: -300, scale: 5.5, speed: 1.1 },
    { x: -7.6, y: 0.2, z: -338, scale: 6.2, speed: 0.9 },
    { x: 8.4, y: 0.2, z: -92, scale: 4.2, speed: 1.0 },
    { x: -8.2, y: 0.2, z: -204, scale: 4.8, speed: 0.8 },
    { x: 8.6, y: 0.2, z: -474, scale: 4.4, speed: 0.95 },
    { x: -8.4, y: 0.2, z: -590, scale: 5.2, speed: 0.8 },
  ];
  const steamSprites = steamSpecs.slice(0, quality === "high" ? 6 : 3).map((spec) => {
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: steamTexture,
        color: 0x9fc9e8,
        transparent: true,
        opacity: 0.25,
        depthWrite: false,
        fog: true,
      }),
    );
    sprite.position.set(spec.x, spec.y, spec.z);
    group.add(sprite);
    return { sprite, spec };
  });
  /* ---------------------------------------------------------- street halos */

  const haloTexture = createRadialGlowTexture();
  const beaconPoints: Array<[number, number, number, number]> = [
    [10.7, 16.2, -40, NEON_HEX.cyan],
    [NEON_COMM_TOWER.x, NEON_ROUTE.deckHeight + NEON_COMM_TOWER.height + 4, NEON_COMM_TOWER.z, NEON_HEX.purple],
    [0, 6.8, -373.5, NEON_HEX.cyan],
    [-11.2, 10.2, -175, NEON_HEX.blue],
    [11.6, 11.4, -213.5, NEON_HEX.cyan],
    [0, 4.2, -700, NEON_HEX.blue],
  ];
  const beaconGeo = new THREE.BufferGeometry();
  const bPos = new Float32Array(beaconPoints.length * 3);
  const bCol = new Float32Array(beaconPoints.length * 3);
  const c = new THREE.Color();
  beaconPoints.forEach(([x, y, z, hex], index) => {
    bPos[index * 3] = x;
    bPos[index * 3 + 1] = y;
    bPos[index * 3 + 2] = z;
    c.setHex(hex);
    bCol[index * 3] = c.r;
    bCol[index * 3 + 1] = c.g;
    bCol[index * 3 + 2] = c.b;
  });
  beaconGeo.setAttribute("position", new THREE.BufferAttribute(bPos, 3));
  beaconGeo.setAttribute("color", new THREE.BufferAttribute(bCol, 3));
  const beacons = new THREE.Points(
    beaconGeo,
    new THREE.PointsMaterial({
      map: haloTexture,
      color: 0xffffff,
      vertexColors: true,
      size: 6,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.3,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
      fog: true,
    }),
  );
  beacons.frustumCulled = false;
  group.add(beacons);

  /* --------------------------------------------------------------- update */

  const cameraPosition = new THREE.Vector3();

  return {
    group,
    getDynamicColliders,
    update: (time, dt, camera, reduced, pixelRatio) => {
      skyUniforms.uTime.value = time;
      camera.getWorldPosition(cameraPosition);
      const simTime = reduced ? 0 : time;
      rainUniforms.uTime.value = simTime;
      rainUniforms.uCam.value.copy(cameraPosition);
      rainUniforms.uOpacity.value = reduced ? 0 : quality === "high" ? 0.5 : 0.38;
      rain.visible = !reduced;
      moteUniforms.uTime.value = simTime;
      moteUniforms.uCam.value.copy(cameraPosition);
      motes.visible = !reduced;
      skyUniforms.uTime.value = simTime;

      // Pixel ratio affects point sprite size.
      const dpr = pixelRatio ?? Math.min(window.devicePixelRatio || 1, 1.5);
      rainUniforms.uPixelRatio.value = dpr;
      moteUniforms.uPixelRatio.value = dpr;

      updateVehicles(simTime);

      robots.forEach(({ robot, spec }, index) => {
        const z = wrap(spec.z0 + spec.dir * spec.speed * simTime, -530, -10);
        robot.position.set(spec.x, 0.02 + Math.sin(simTime * 2.2 + index) * 0.015, z);
        robot.rotation.y = spec.dir > 0 ? Math.PI : 0;
      });

      steamSprites.forEach(({ sprite, spec }) => {
        const cycle = (simTime * spec.speed * 0.16 + spec.z * 0.01) % 1;
        const p = cycle < 0 ? cycle + 1 : cycle;
        sprite.position.set(
          spec.x + Math.sin(p * 6.0 + spec.z) * 0.45,
          spec.y + p * 5.4,
          spec.z + Math.cos(p * 4.0) * 0.35,
        );
        const scale = spec.scale * (0.55 + p * 1.3);
        sprite.scale.set(scale, scale, 1);
        const material = sprite.material as THREE.SpriteMaterial;
        material.opacity = Math.sin(Math.min(1, p * 1.2) * Math.PI) * 0.22;
      });

      const beaconMaterial = beacons.material as THREE.PointsMaterial;
      beaconMaterial.opacity = reduced ? 0.3 : 0.28 + Math.sin(simTime * 0.9) * 0.05;
      void dt;
    },
  };
}
