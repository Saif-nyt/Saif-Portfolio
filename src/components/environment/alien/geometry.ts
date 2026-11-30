import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { hash01 } from "@/lib/world/anim";

/**
 * Procedural geometry for the ambient alien ecosystem. Every mesh is generated
 * once and then instanced, so the whole backdrop stays in a handful of draw
 * calls while still reading as irregular, organic terrain.
 */

function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function smoothstep(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

function paint(
  geometry: THREE.BufferGeometry,
  colorAt: (x: number, y: number, normalY: number) => THREE.Color,
) {
  const pos = geometry.attributes.position as THREE.BufferAttribute;
  const normal = geometry.attributes.normal as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i += 1) {
    const out = colorAt(pos.getX(i), pos.getY(i), normal ? normal.getY(i) : 1);
    c.copy(out);
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
}

/* ------------------------------------------------------------------ */
/* Ridges                                                              */
/* ------------------------------------------------------------------ */

/**
 * A layered mountain silhouette. The top edge is built from a few broad peaks
 * plus fractal detail, and a vertical vertex gradient fakes atmospheric light
 * before the scene fog takes over.
 */
export function ridgeGeometry(
  width: number,
  height: number,
  seed: number,
  segments = 90,
): THREE.ShapeGeometry {
  const rand = rng(seed);
  const peaks = Array.from({ length: 4 }, () => ({
    p: 0.1 + rand() * 0.8,
    w: 0.06 + rand() * 0.14,
    h: 0.35 + rand() * 0.65,
  }));

  const ridgeAt = (u: number) => {
    let v = 0;
    for (const peak of peaks) {
      const d = (u - peak.p) / peak.w;
      v += peak.h * Math.exp(-d * d);
    }
    const detail =
      Math.sin(u * 21 + seed) * 0.05 +
      Math.sin(u * 47 + seed * 2.3) * 0.028 +
      Math.sin(u * 91 + seed * 4.1) * 0.014;
    return Math.max(0.04, Math.min(1, v * 0.78 + detail + 0.12));
  };

  const shape = new THREE.Shape();
  shape.moveTo(-width / 2, 0);
  for (let i = 0; i <= segments; i += 1) {
    const u = i / segments;
    shape.lineTo(-width / 2 + u * width, ridgeAt(u) * height);
  }
  shape.lineTo(width / 2, 0);
  shape.closePath();

  const geometry = new THREE.ShapeGeometry(shape, 1);
  paint(geometry, (_x, y) => {
    const t = Math.min(1, Math.max(0, y / height));
    // Grayscale multiplier: material colour supplies the actual hue so the
    // same silhouette works for the night and dawn palettes.
    const shade = 0.5 + t * 0.5;
    return new THREE.Color(shade, shade, shade);
  });
  return geometry;
}

/* ------------------------------------------------------------------ */
/* Rock                                                                */
/* ------------------------------------------------------------------ */

/** A faceted, mossy boulder: displaced icosahedron with a moss-to-stone vertex blend. */
export function rockGeometry(seed: number, detail = 1): THREE.BufferGeometry {
  const rand = rng(seed);
  const geometry = new THREE.IcosahedronGeometry(1, detail);
  const pos = geometry.attributes.position as THREE.BufferAttribute;

  const offsets = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i += 1) offsets[i] = 0.62 + rand() * 0.7;

  for (let i = 0; i < pos.count; i += 1) {
    const v = new THREE.Vector3(pos.getX(i), pos.getY(i), pos.getZ(i));
    const dir = v.clone().normalize();
    const n =
      Math.sin(dir.x * 3.1 + seed) * 0.18 +
      Math.sin(dir.y * 4.7 + seed * 1.7) * 0.16 +
      Math.sin(dir.z * 3.9 + seed * 2.3) * 0.14;
    v.multiplyScalar(offsets[i] + n);
    pos.setXYZ(i, v.x, v.y * 0.86, v.z * 0.94);
  }
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();

  const stone = new THREE.Color(1, 1, 1);
  const deep = new THREE.Color(0.5, 0.55, 0.52);
  const moss = new THREE.Color(0.5, 0.86, 0.62);
  paint(geometry, (_x, y, ny) => {
    const up = smoothstep(0.05, 0.75, ny);
    const base = deep.clone().lerp(stone, smoothstep(-0.7, 0.4, y));
    return base.lerp(moss, up * 0.7);
  });
  return geometry;
}

/* ------------------------------------------------------------------ */
/* Trees and plants                                                    */
/* ------------------------------------------------------------------ */

/** A leaning, tapered alien trunk. Height is 10 units; instance scale sets the real size. */
export function trunkGeometry(seed: number): THREE.BufferGeometry {
  const geometry = new THREE.CylinderGeometry(0.16, 0.72, 10, 9, 18, false);
  geometry.translate(0, 5, 0);
  const pos = geometry.attributes.position as THREE.BufferAttribute;
  const bend = (hash01(seed) - 0.5) * 3.4;
  const twist = hash01(seed + 2.7) * Math.PI * 2;

  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const t = y / 10;
    const angle = Math.atan2(z, x);
    const radius = Math.hypot(x, z);
    const wobble = Math.sin(angle * 3 + twist + t * 4) * 0.06 * t;
    const nx = radius > 0 ? x + Math.cos(angle) * wobble : x;
    const nz = radius > 0 ? z + Math.sin(angle) * wobble : z;
    pos.setXYZ(i, nx + bend * t * t, y, nz + Math.sin(t * 3.2 + seed) * 0.42 * t);
  }
  geometry.computeVertexNormals();

  paint(geometry, (_x, y) => {
    const t = Math.min(1, Math.max(0, y / 10));
    const shade = 0.55 + t * 0.45;
    return new THREE.Color(shade, shade, shade);
  });
  return geometry;
}

function bladeGeometry(width: number, length: number, droop: number, segments = 7): THREE.BufferGeometry {
  const geometry = new THREE.PlaneGeometry(width, length, 1, segments);
  const pos = geometry.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i += 1) {
    const y = pos.getY(i) + length / 2;
    const t = y / length;
    pos.setY(i, y);
    pos.setX(i, pos.getX(i) * (1 - t * 0.92));
    pos.setZ(i, Math.pow(t, 2) * droop);
  }
  geometry.computeVertexNormals();
  return geometry;
}

/** A palm-like crown of drooping alien fronds. */
export function frondClusterGeometry(seed: number): THREE.BufferGeometry {
  const rand = rng(seed);
  const blades: THREE.BufferGeometry[] = [];
  const count = 9;
  for (let i = 0; i < count; i += 1) {
    const blade = bladeGeometry(1.7, 5.6 + rand() * 1.4, 1.8 + rand() * 1.4);
    blade.rotateX(-0.55 - rand() * 0.35);
    blade.rotateY((i / count) * Math.PI * 2 + rand() * 0.3);
    blade.translate((rand() - 0.5) * 0.3, 0.1 + rand() * 0.4, (rand() - 0.5) * 0.3);
    blades.push(blade);
  }
  const merged = mergeGeometries(blades)!;
  merged.computeVertexNormals();
  return merged;
}

/** A low fern for the understory. */
export function fernGeometry(seed: number): THREE.BufferGeometry {
  const rand = rng(seed);
  const blades: THREE.BufferGeometry[] = [];
  const count = 8;
  for (let i = 0; i < count; i += 1) {
    const blade = bladeGeometry(0.5, 2.2 + rand() * 1.2, 1.1 + rand() * 0.7);
    blade.rotateX(-0.85 - rand() * 0.4);
    blade.rotateY((i / count) * Math.PI * 2 + rand() * 0.4);
    blades.push(blade);
  }
  const merged = mergeGeometries(blades)!;
  merged.computeVertexNormals();
  return merged;
}

/** A hanging vine, pre-bent so it can be dropped from canopy edges. */
export function vineGeometry(seed: number): THREE.BufferGeometry {
  const rand = rng(seed);
  const points: THREE.Vector3[] = [];
  const length = 6 + rand() * 6;
  for (let i = 0; i <= 8; i += 1) {
    const t = i / 8;
    points.push(
      new THREE.Vector3(
        Math.sin(t * 3.4 + seed) * 0.5 + (rand() - 0.5) * 0.3,
        -t * length,
        Math.cos(t * 2.6 + seed) * 0.4 + (rand() - 0.5) * 0.3,
      ),
    );
  }
  const curve = new THREE.CatmullRomCurve3(points);
  return new THREE.TubeGeometry(curve, 18, 0.055, 5, false);
}

/* ------------------------------------------------------------------ */
/* Terrain                                                             */
/* ------------------------------------------------------------------ */

function hash2(ix: number, iz: number, seed: number): number {
  return hash01(ix * 127.1 + iz * 311.7 + seed * 74.7);
}

function noise2(x: number, z: number, seed: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz, seed);
  const b = hash2(ix + 1, iz, seed);
  const c = hash2(ix, iz + 1, seed);
  const d = hash2(ix + 1, iz + 1, seed);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

function fbm2(x: number, z: number, seed: number, octaves = 4): number {
  let amp = 0.5;
  let freq = 1;
  let sum = 0;
  let norm = 0;
  for (let o = 0; o < octaves; o += 1) {
    sum += noise2(x * freq, z * freq, seed + o * 17.3) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.07;
  }
  return sum / norm;
}

/**
 * A rolling basin floor. It sinks toward the centre so the midground trees read
 * as standing in a valley, and rises at the edges into the ridge line.
 */
/**
 * Height of the basin floor at a world position. The mesh, trees and rocks all
 * sample this so props sit on the ground instead of floating above it.
 */
export function terrainHeight(x: number, z: number, seed: number): number {
  const d = Math.hypot(x, z);
  const basin = smoothstep(6, 90, d);
  const broad = Math.sin(x * 0.045 + Math.sin(z * 0.03) * 1.4) * 2.1;
  const rolling = Math.sin(z * 0.06 - x * 0.02) * 1.5;
  const detail = (fbm2(x * 0.06, z * 0.06, seed, 4) - 0.5) * 3.4;
  const rim = smoothstep(60, 120, d) * 4 - smoothstep(118, 172, d) * 30;
  return (broad + rolling + detail) * basin + rim - 4.5;
}

export function terrainGeometry(size: number, segments: number, seed: number): THREE.BufferGeometry {
  const geometry = new THREE.PlaneGeometry(size, size, segments, segments);
  geometry.rotateX(-Math.PI / 2);
  const pos = geometry.attributes.position as THREE.BufferAttribute;

  for (let i = 0; i < pos.count; i += 1) {
    pos.setY(i, terrainHeight(pos.getX(i), pos.getZ(i), seed));
  }
  geometry.computeVertexNormals();

  const stone = new THREE.Color(1, 1, 1);
  const moss = new THREE.Color(0.5, 0.82, 0.6);
  const deep = new THREE.Color(0.42, 0.5, 0.46);
  paint(geometry, (_x, y, ny) => {
    const slope = 1 - smoothstep(0.55, 0.92, ny);
    const shade = smoothstep(-6, 6, y);
    return deep
      .clone()
      .lerp(stone, shade * 0.7)
      .lerp(moss, (1 - slope) * 0.6);
  });
  return geometry;
}