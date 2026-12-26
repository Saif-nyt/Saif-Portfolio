import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {
  NEON_HEX,
  NEON_PALETTE,
  NEON_ROUTE,
  deckHeightAt,
} from "./config";
import {
  createNeonRng,
  createRadialGlowTexture,
  createSignTexture,
  type NeonFonts,
} from "./textures";
import type { NeonColliderKind, NeonColliderSpec } from "./navigation";

const WET_LIGHT_COUNT = 16;

export interface NeonStreetHandles {
  group: THREE.Group;
  colliders: NeonColliderSpec[];
  update: (
    time: number,
    cameraPosition: THREE.Vector3,
    fogColor: THREE.Color,
    fogDensity: number,
  ) => void;
}

const WET_VERTEX = /* glsl */ `
varying vec3 vWorld;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

const WET_FRAGMENT = /* glsl */ `
precision highp float;
uniform float uTime;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform float uReduced;
uniform vec4 uLightPos[${WET_LIGHT_COUNT}];   // x, height, z, strength
uniform vec3 uLightColor[${WET_LIGHT_COUNT}]; // linear RGB
varying vec3 vWorld;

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
float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 3; i++) {
    v += a * vnoise(p);
    p = p * 2.03 + vec2(11.7, 5.1);
    a *= 0.5;
  }
  return v;
}

void main() {
  vec2 p = vWorld.xz;
  float t = uTime * mix(1.0, 0.0, uReduced);
  float ax = abs(p.x);
  float roadMask = 1.0 - smoothstep(8.85, 9.35, ax);

  // Wet asphalt base with fine aggregate + tonal patchiness.
  float grain = vnoise(p * 5.5) * 0.55 + vnoise(p * 23.0) * 0.45;
  float patches = fbm(p * 0.12);
  vec3 asphalt = mix(vec3(0.004, 0.006, 0.012), vec3(0.012, 0.017, 0.03), grain);
  asphalt += vec3(0.008, 0.011, 0.02) * (patches - 0.5);

  // Sidewalk slabs outside the road.
  vec2 tile = fract(p * vec2(1.15, 1.15));
  float grout = smoothstep(0.94, 1.0, max(tile.x, tile.y));
  vec3 concrete = vec3(0.016, 0.021, 0.032) * (0.72 + 0.28 * grain) * (1.0 - grout * 0.45);
  concrete += vec3(0.012, 0.017, 0.03) * smoothstep(8.9, 9.4, ax);
  vec3 base = mix(concrete, asphalt, roadMask);

  // Road markings.
  float dash = smoothstep(0.42, 0.48, fract(p.y * 0.17));
  float laneLines =
    smoothstep(0.11, 0.03, abs(ax - 3.15)) * dash * 0.55 +
    smoothstep(0.09, 0.02, abs(ax - 8.15)) * 0.42;
  float center = smoothstep(0.08, 0.02, abs(p.x)) * 0.42;
  float crossBand = 0.0;
  float cz = mod(p.y + 1800.0, 128.0);
  if (abs(cz - 42.0) < 2.2) {
    float stripe = step(0.5, fract(p.x * 0.55));
    crossBand = smoothstep(2.2, 1.6, abs(cz - 42.0)) * stripe * step(ax, 8.0) * 0.55;
  }
  vec3 paint = vec3(0.55, 0.72, 0.82) * (laneLines + center + crossBand) * roadMask;
  paint *= (0.6 + 0.4 * grain) * 0.42;

  // Puddles collect in low-frequency depressions; stronger on asphalt.
  float puddleField = fbm(p * 0.16 + vec2(3.1, -1.7));
  float puddle = smoothstep(0.5, 0.69, puddleField + (0.08 * roadMask));
  puddle *= mix(0.7, 1.0, roadMask);
  float wetness = 0.42 + puddle * 0.58;

  vec3 viewVec = cameraPosition - vWorld;
  vec3 viewDir = normalize(viewVec);
  float grazing = pow(1.0 - clamp(viewDir.y, 0.0, 1.0), 2.4);
  float fresnel = mix(0.22, 1.0, grazing);

  // Planar wet-street reflections. Each light's mirror point on the ground
  // moves with the camera, and the reflected streak stretches toward the viewer
  // with the puddle mask — so signage glides across the asphalt as you walk.
  vec3 reflections = vec3(0.0);
  vec2 camXZ = cameraPosition.xz;
  for (int i = 0; i < ${WET_LIGHT_COUNT}; i++) {
    vec3 L = vec3(uLightPos[i].x, uLightPos[i].y, uLightPos[i].z);
    float strength = uLightPos[i].w;
    float tMirror = cameraPosition.y / max(0.001, cameraPosition.y + L.y);
    vec2 mirrorPoint = mix(camXZ, L.xz, tMirror);
    vec2 toCam = camXZ - L.xz;
    float camDist = max(0.001, length(toCam));
    vec2 axis = toCam / camDist;
    vec2 d = p - mirrorPoint;
    float along = dot(d, axis);
    float across = dot(d, vec2(-axis.y, axis.x));
    float width = mix(0.55, 1.05, puddle) + 0.08 * L.y * 0.12;
    float lengthScale = mix(3.2, 6.8, puddle) + L.y * 0.16;
    float streak = exp(-(across * across) / (width * width)) * exp(-(along * along) / (lengthScale * lengthScale));
    float shimmer = 0.78 + 0.22 * sin(along * 1.4 + t * 1.55 + L.x * 0.7);
    float ripple = 0.9 + 0.1 * sin((p.x + p.y) * 4.5 - t * 2.2);
    vec2 footDiff = p - L.xz;
    float footGlow = exp(-dot(footDiff, footDiff) / 190.0) * 0.28;
    float grazingLight = 0.4 + 0.6 * fresnel;
    reflections += uLightColor[i] * strength * (streak * 2.15 * shimmer * ripple + footGlow) * grazingLight;
  }
  // Subtle cool sky/ambient reflection on puddles.
  reflections += vec3(0.015, 0.038, 0.08) * puddle * (0.25 + grazing);
  reflections *= wetness * fresnel;
  reflections = min(reflections, vec3(1.8));

  // Tiny rain-impact sparkles in puddles.
  float spark = pow(vnoise(p * 8.0 + vec2(t * 0.7, -t * 0.45)), 12.0);
  vec3 rainGlint = vec3(0.45, 0.72, 0.86) * spark * puddle * 0.35;

  vec3 color = base + paint * (1.0 - puddle * 0.65);
  color += reflections;
  color += rainGlint;

  float dist = distance(vWorld, cameraPosition);
  float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
  color = mix(color, uFogColor, clamp(fogFactor, 0.0, 1.0));

  gl_FragColor = vec4(color, 1.0);
  #include <colorspace_fragment>
}
`;

interface WetLight {
  x: number;
  z: number;
  height: number;
  strength: number;
  color: number;
}

function makeGlowPoints(
  positions: Array<[number, number, number, number]>,
  glowTexture: THREE.Texture,
  size: number,
  opacity: number,
): THREE.Points {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(positions.length * 3);
  const cols = new Float32Array(positions.length * 3);
  const color = new THREE.Color();
  positions.forEach(([x, y, z, hex], index) => {
    pos[index * 3] = x;
    pos[index * 3 + 1] = y;
    pos[index * 3 + 2] = z;
    color.setHex(hex);
    cols[index * 3] = color.r;
    cols[index * 3 + 1] = color.g;
    cols[index * 3 + 2] = color.b;
  });
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(cols, 3));
  const material = new THREE.PointsMaterial({
    map: glowTexture,
    size,
    sizeAttenuation: true,
    transparent: true,
    opacity,
    vertexColors: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
    fog: true,
  });
  return new THREE.Points(geo, material);
}

function makeSlopedPlane(
  zStart: number,
  zEnd: number,
  width: number,
  segments: number,
  heightAt: (z: number) => number,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const indices: number[] = [];
  const half = width / 2;
  for (let i = 0; i <= segments; i += 1) {
    const z = zStart + ((zEnd - zStart) * i) / segments;
    const y = heightAt(z) + 0.012;
    positions.push(-half, y, z, half, y, z);
    if (i < segments) {
      const a = i * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function buildNeonStreet(options: {
  fonts: NeonFonts;
  quality: "high" | "low";
}): NeonStreetHandles {
  const { fonts, quality } = options;
  const group = new THREE.Group();
  group.name = "neon-street";
  const rng = createNeonRng(55102);
  const glowTexture = createRadialGlowTexture();
  const colliders: NeonColliderSpec[] = [];
  let colliderSeq = 0;
  const addCollider = (
    kind: NeonColliderKind,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    rotY = 0,
    label = "",
  ) => {
    colliderSeq += 1;
    colliders.push({
      id: `street-${kind}-${colliderSeq}`,
      kind,
      x,
      y,
      z,
      w,
      h,
      d,
      rotY,
      label,
    });
  };

  /* --------------------------------------------------------- wet ground */

  const lights: WetLight[] = [
    { x: 7.4, z: -29, height: 13.8, strength: 1.25, color: NEON_HEX.cyan },
    { x: -12.2, z: -22, height: 16.5, strength: 0.95, color: NEON_HEX.magenta },
    { x: 0, z: -76, height: 11, strength: 0.55, color: NEON_HEX.purple },
    { x: -11.2, z: -176, height: 10.2, strength: 1.05, color: NEON_HEX.blue },
    { x: 11.6, z: -214, height: 11.4, strength: 1.0, color: NEON_HEX.cyan },
    { x: 0, z: -158, height: 12.9, strength: 0.55, color: NEON_HEX.cyan },
    { x: 9.8, z: -276, height: 9, strength: 0.9, color: NEON_HEX.cyan },
    { x: -9.8, z: -304, height: 9, strength: 0.8, color: NEON_HEX.blue },
    { x: 0, z: -372, height: 6.8, strength: 0.9, color: NEON_HEX.cyan },
    { x: 10.4, z: -404, height: 10.3, strength: 1.05, color: NEON_HEX.cyan },
    { x: -10.4, z: -423, height: 11.4, strength: 1.05, color: NEON_HEX.magenta },
    { x: 10.4, z: -445, height: 12.1, strength: 0.95, color: NEON_HEX.blue },
    { x: -10.4, z: -467, height: 10.1, strength: 0.95, color: NEON_HEX.cyan },
    { x: 10.4, z: -488, height: 10.9, strength: 0.95, color: NEON_HEX.purple },
    { x: 8.4, z: -668, height: 48, strength: 1.15, color: NEON_HEX.purple },
    { x: -12, z: -604, height: 6.5, strength: 0.7, color: NEON_HEX.cyan },
  ];
  const lightPosUniform: THREE.Vector4[] = [];
  const lightColorUniform: THREE.Vector3[] = [];
  const tmpColor = new THREE.Color();
  for (let i = 0; i < WET_LIGHT_COUNT; i += 1) {
    const light = lights[i] ?? lights[lights.length - 1];
    lightPosUniform.push(
      new THREE.Vector4(light.x, light.height, light.z, light.strength),
    );
    tmpColor.setHex(light.color);
    lightColorUniform.push(new THREE.Vector3(tmpColor.r, tmpColor.g, tmpColor.b));
  }

  const wetMaterial = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uFogColor: { value: new THREE.Color("#071021") },
      uFogDensity: { value: 0.0032 },
      uReduced: { value: 0 },
      uLightPos: { value: lightPosUniform },
      uLightColor: { value: lightColorUniform },
    },
    vertexShader: WET_VERTEX,
    fragmentShader: WET_FRAGMENT,
    side: THREE.FrontSide,
  });

  // Main road + sidewalks from z=60 to the approach of the observation deck.
  const groundGeo = new THREE.PlaneGeometry(25.6, 784, 1, 1);
  groundGeo.rotateX(-Math.PI / 2);
  groundGeo.translate(0, 0, 60 - 784 / 2);
  const ground = new THREE.Mesh(groundGeo, wetMaterial);
  ground.name = "neon-wet-street";
  group.add(ground);

  // Raised observation deck + ramp for the Communication Station.
  const rampGeo = makeSlopedPlane(
    NEON_ROUTE.deckStartZ,
    NEON_ROUTE.deckFullZ,
    34,
    18,
    deckHeightAt,
  );
  const ramp = new THREE.Mesh(rampGeo, wetMaterial);
  ramp.name = "neon-deck-ramp";
  group.add(ramp);
  const deckGeo = makeSlopedPlane(
    NEON_ROUTE.deckFullZ,
    NEON_ROUTE.deckEndZ - 4,
    34,
    4,
    deckHeightAt,
  );
  const deck = new THREE.Mesh(deckGeo, wetMaterial);
  deck.name = "neon-observation-deck";
  group.add(deck);
  // Dark structural slab beneath the raised deck only: its top sits just
  // below the walking surface and it never overhangs the ground approach or
  // protrudes through the ramp/deck floor.
  const deckBodyMat = new THREE.MeshStandardMaterial({
    color: 0x060b14,
    roughness: 0.6,
    metalness: 0.5,
  });
  const deckSlabThickness = 0.72;
  const deckSlabLength = NEON_ROUTE.deckFullZ - NEON_ROUTE.deckEndZ;
  const deckBody = new THREE.Mesh(
    new THREE.BoxGeometry(34, deckSlabThickness, deckSlabLength),
    deckBodyMat,
  );
  deckBody.position.set(
    0,
    NEON_ROUTE.deckHeight - 0.045 - deckSlabThickness / 2,
    (NEON_ROUTE.deckFullZ + NEON_ROUTE.deckEndZ) / 2,
  );
  deckBody.name = "neon-deck-slab";
  group.add(deckBody);
  addCollider(
    "structure",
    0,
    deckBody.position.y,
    deckBody.position.z,
    34,
    deckSlabThickness,
    deckSlabLength,
    0,
    "raised deck structural slab",
  );
  /* --------------------------------------------------------- curbs/rails */

  const trimGeos: THREE.BufferGeometry[] = [];
  const stripCyan: THREE.BufferGeometry[] = [];
  const stripMagenta: THREE.BufferGeometry[] = [];
  const stripBlue: THREE.BufferGeometry[] = [];
  const addTrimBox = (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
  ) => {
    const geo = new THREE.BoxGeometry(w, h, d);
    geo.translate(x, y, z);
    trimGeos.push(geo);
  };
  const addStripBox = (
    list: THREE.BufferGeometry[],
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
  ) => {
    const geo = new THREE.BoxGeometry(w, h, d);
    geo.translate(x, y, z);
    list.push(geo);
  };

  // Curbs along the street up to the deck ramp.
  for (const side of [-1, 1] as const) {
    addTrimBox(side * 9.1, 0.08, -244, 0.32, 0.17, 600);
    addCollider("curb", side * 9.1, 0.08, -244, 0.32, 0.17, 600, 0, "street curb");
    // Curb accent seams.
    for (let z = 40; z > -545; z -= 34) {
      const accent = Math.round((z + 600) / 34) % 3;
      const list = accent === 0 ? stripCyan : accent === 1 ? stripBlue : stripMagenta;
      addStripBox(list, side * 8.9, 0.18, z, 0.1, 0.05, 4.2);
    }
  }
  // Observation deck railings (sides and rear).
  for (const side of [-1, 1] as const) {
    for (let z = NEON_ROUTE.deckStartZ; z >= NEON_ROUTE.deckEndZ - 2; z -= 5.2) {
      const baseY = deckHeightAt(z);
      addTrimBox(side * 16.2, baseY + 0.62, z, 0.18, 1.24, 0.18);
      addCollider("railing", side * 16.2, baseY + 0.62, z, 0.18, 1.24, 0.18, 0, "deck/ramp railing post");
    }
    // Ramp handrail follows the slope in short segments.
    for (let z = NEON_ROUTE.deckStartZ; z > NEON_ROUTE.deckFullZ; z -= 4) {
      const y = deckHeightAt(z);
      addTrimBox(side * 16.2, y + 1.05, z - 2, 0.14, 0.14, 4.1);
      addStripBox(stripCyan, side * 16.2, y + 0.88, z - 2, 0.1, 0.08, 3.8);
      addCollider("railing", side * 16.2, y + 1.0, z - 2, 0.18, 0.52, 4.15, 0, "ramp handrail");
    }
    addStripBox(stripCyan, side * 16.2, NEON_ROUTE.deckHeight + 1.08, -640, 0.12, 0.12, 96);
    addCollider("railing", side * 16.2, NEON_ROUTE.deckHeight + 0.98, -640, 0.18, 0.42, 96, 0, "observation deck side rail");
  }
  // Rear rail across the overlook.
  addTrimBox(0, NEON_ROUTE.deckHeight + 0.9, NEON_ROUTE.deckEndZ - 2, 32.4, 0.14, 0.14);
  addStripBox(stripCyan, 0, NEON_ROUTE.deckHeight + 0.75, NEON_ROUTE.deckEndZ - 2, 32, 0.08, 0.1);
  addCollider("railing", 0, NEON_ROUTE.deckHeight + 0.86, NEON_ROUTE.deckEndZ - 2, 32.4, 0.44, 0.18, 0, "overlook rear rail");
  for (let x = -16; x <= 16; x += 4) {
    addTrimBox(x, NEON_ROUTE.deckHeight + 0.45, NEON_ROUTE.deckEndZ - 2, 0.16, 1.2, 0.16);
    addCollider("railing", x, NEON_ROUTE.deckHeight + 0.45, NEON_ROUTE.deckEndZ - 2, 0.16, 1.2, 0.16, 0, "overlook rear rail post");
  }

  /* -------------------------------------------------------- streetlights */

  const lampPoints: Array<[number, number, number, number]> = [];
  const streetlightPositions: Array<{ x: number; z: number; accent: number }> = [
    { x: 9.6, z: 4, accent: NEON_HEX.cyan },
    { x: -9.6, z: -12, accent: NEON_HEX.blue },
    { x: 9.6, z: -30, accent: NEON_HEX.cyan },
    { x: -9.6, z: -48, accent: NEON_HEX.magenta },
    { x: 9.6, z: -66, accent: NEON_HEX.cyan },
    { x: -9.6, z: -84, accent: NEON_HEX.blue },
    { x: 9.6, z: -102, accent: NEON_HEX.cyan },
    { x: -11.2, z: -138, accent: NEON_HEX.blue },
    { x: 11.2, z: -154, accent: NEON_HEX.cyan },
    { x: -11.2, z: -180, accent: NEON_HEX.blue },
    { x: 11.2, z: -196, accent: NEON_HEX.cyan },
    { x: -11.2, z: -214, accent: NEON_HEX.cyan },
    { x: 11.2, z: -230, accent: NEON_HEX.blue },
    { x: 9.7, z: -262, accent: NEON_HEX.cyan },
    { x: -9.7, z: -288, accent: NEON_HEX.blue },
    { x: 9.7, z: -316, accent: NEON_HEX.cyan },
    { x: -9.7, z: -344, accent: NEON_HEX.cyan },
    { x: 9.7, z: -370, accent: NEON_HEX.blue },
    { x: -11.6, z: -398, accent: NEON_HEX.magenta },
    { x: 11.6, z: -416, accent: NEON_HEX.cyan },
    { x: -11.6, z: -436, accent: NEON_HEX.magenta },
    { x: 11.6, z: -456, accent: NEON_HEX.blue },
    { x: -11.6, z: -476, accent: NEON_HEX.cyan },
    { x: 11.6, z: -496, accent: NEON_HEX.purple },
    { x: -11.6, z: -522, accent: NEON_HEX.purple },
    { x: 11.6, z: -542, accent: NEON_HEX.cyan },
  ];
  streetlightPositions.forEach((lamp, index) => {
    const side = lamp.x < 0 ? -1 : 1;
    const height = 7.2;
    if (index > 2) {
      // Poles / arms are dark silhouettes, more visible in foreground.
      addTrimBox(lamp.x, height / 2, lamp.z, 0.18, height, 0.18);
      addTrimBox(lamp.x - side * 0.75, height - 0.18, lamp.z, 1.5, 0.12, 0.14);
      addCollider("street-furniture", lamp.x, height / 2, lamp.z, 0.2, height, 0.2, 0, "streetlight pole");
    }
    // Emissive lamp head.
    const list = lamp.accent === NEON_HEX.magenta ? stripMagenta : lamp.accent === NEON_HEX.blue ? stripBlue : stripCyan;
    addStripBox(list, lamp.x - side * 1.1, height - 0.3, lamp.z - 1.7, 1.25, 0.12, 0.3);
    lampPoints.push([lamp.x - side * 1.1, height - 0.25, lamp.z - 1.7, 0xbfefff]);
  });

  /* ----------------------------------------------------- kiosks / props */

  const kioskSpecs: Array<{
    x: number;
    z: number;
    text: string;
    sub: string;
    accent: string;
    hex: number;
  }> = [
    { x: -10.8, z: -16, text: "SYNTH", sub: "open 24h", accent: NEON_PALETTE.cyan, hex: NEON_HEX.cyan },
    { x: 10.8, z: -88, text: "DRINK", sub: "cold // zero", accent: NEON_PALETTE.magenta, hex: NEON_HEX.magenta },
    { x: -11.3, z: -194, text: "CITY OS", sub: "public access", accent: NEON_PALETTE.blue, hex: NEON_HEX.blue },
    { x: 10.2, z: -392, text: "FIELD NOTES", sub: "innovation", accent: NEON_PALETTE.magenta, hex: NEON_HEX.magenta },
    { x: -10.2, z: -516, text: "SIGNAL", sub: "uplink ready", accent: NEON_PALETTE.purple, hex: NEON_HEX.purple },
  ];
  kioskSpecs.forEach((kiosk) => {
    const z = kiosk.z;
    addTrimBox(kiosk.x, 1.25, z, 1.9, 2.5, 1.1);
    addTrimBox(kiosk.x, 2.55, z, 2.15, 0.16, 1.3);
    addCollider("street-furniture", kiosk.x, 1.3, z, 2.15, 2.6, 1.3, 0, "street kiosk");
    const signTex = createSignTexture(kiosk.text, kiosk.accent, {
      sub: kiosk.sub,
      width: 512,
      height: 256,
      fonts,
    });
    const face = new THREE.Mesh(
      new THREE.PlaneGeometry(1.55, 1.22),
      new THREE.MeshBasicMaterial({
        map: signTex,
        transparent: true,
        toneMapped: false,
        fog: true,
      }),
    );
    const side = kiosk.x < 0 ? 1 : -1;
    face.position.set(kiosk.x + side * 0.56, 1.36, z);
    face.rotation.y = side * Math.PI * 0.5;
    group.add(face);
    const glow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTexture,
        color: kiosk.hex,
        transparent: true,
        opacity: 0.24,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
        fog: true,
      }),
    );
    glow.position.set(kiosk.x + side * 0.62, 1.36, z);
    glow.scale.set(4.2, 4.2, 1);
    group.add(glow);
  });

  // Bollards along the sidewalks.
  for (let z = 20; z > -540; z -= 18) {
    for (const side of [-1, 1] as const) {
      const x = side * 9.55;
      addTrimBox(x, 0.48, z, 0.16, 0.96, 0.16);
      addStripBox(stripCyan, x, 0.98, z, 0.13, 0.08, 0.13);
      addCollider("street-furniture", x, 0.48, z, 0.16, 0.96, 0.16, 0, "sidewalk bollard");
    }
  }

  // Drainage grates / utility panels on the road edge.
  for (let z = 30; z > -540; z -= 36) {
    addTrimBox((rng() - 0.5) * 11, 0.012, z, 1.15, 0.02, 0.55);
  }

  /* --------------------------------------------------------- merge static */

  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x080d16,
    roughness: 0.5,
    metalness: 0.68,
    fog: true,
  });
  const mergedTrim = mergeGeometries(trimGeos, false);
  trimGeos.forEach((g) => g.dispose());
  if (mergedTrim) {
    const mesh = new THREE.Mesh(mergedTrim, trimMat);
    mesh.name = "neon-street-trim";
    group.add(mesh);
  }
  const stripGroups: Array<[THREE.BufferGeometry[], number]> = [
    [stripCyan, NEON_HEX.cyan],
    [stripBlue, NEON_HEX.blue],
    [stripMagenta, NEON_HEX.magenta],
  ];
  stripGroups.forEach(([list, color]) => {
    if (list.length === 0) return;
    const merged = mergeGeometries(list, false);
    list.forEach((g) => g.dispose());
    if (!merged) return;
    const mesh = new THREE.Mesh(
      merged,
      new THREE.MeshBasicMaterial({ color, toneMapped: false, fog: true }),
    );
    mesh.name = "neon-street-strips";
    group.add(mesh);
  });

  // Halo points at streetlight heads add glow without post-processing.
  if (lampPoints.length > 0) {
    const halos = makeGlowPoints(lampPoints, glowTexture, quality === "high" ? 4.4 : 3.4, 0.48);
    halos.name = "neon-streetlight-halos";
    group.add(halos);
  }

  return {
    group,
    colliders,
    update: (time, cameraPosition, fogColor, fogDensity) => {
      wetMaterial.uniforms.uTime.value = time;
      wetMaterial.uniforms.uFogColor.value.copy(fogColor);
      wetMaterial.uniforms.uFogDensity.value = fogDensity;
    },
  };
}
