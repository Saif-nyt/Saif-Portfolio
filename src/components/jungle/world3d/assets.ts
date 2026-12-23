import * as THREE from "three";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { HDRLoader } from "three/examples/jsm/loaders/HDRLoader.js";

export const ASSET_BASE = "/environment/forest3d";

export interface WindUniforms {
  time: { value: number };
  wind: { value: number };
}

const texLoader = new THREE.TextureLoader();
const gltfLoader = new GLTFLoader();

export function loadTexture(url: string, srgb = false, anisotropy = 8): Promise<THREE.Texture> {
  return texLoader.loadAsync(url).then((tex) => {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = anisotropy;
    if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  });
}

export interface PBRSet {
  map: THREE.Texture;
  nor: THREE.Texture;
  arm: THREE.Texture | null;
}

/** Loads the diff / normal / arm maps for a Poly Haven texture set. */
const pbrCache = new Map<string, Promise<PBRSet>>();

export function loadPBR(name: string, anisotropy = 8): Promise<PBRSet> {
  let p = pbrCache.get(name);
  if (!p) {
    const base = `${ASSET_BASE}/textures/${name}`;
    p = Promise.all([
      loadTexture(`${base}_diff.webp`, true, anisotropy),
      loadTexture(`${base}_nor.webp`, false, anisotropy),
      loadTexture(`${base}_arm.webp`, false, anisotropy).catch(() => null),
    ]).then(([map, nor, arm]) => ({ map, nor, arm }));
    p.catch(() => pbrCache.delete(name));
    pbrCache.set(name, p);
  }
  return p;
}

const modelPromises = new Map<string, Promise<GLTF>>();

export function loadModel(id: string): Promise<GLTF> {
  let p = modelPromises.get(id);
  if (!p) {
    p = gltfLoader.loadAsync(`${ASSET_BASE}/models/${id}/${id}.gltf`);
    p.catch(() => modelPromises.delete(id));
    modelPromises.set(id, p);
  }
  return p;
}

export async function loadHDR(url: string): Promise<THREE.DataTexture> {
  const loader = new HDRLoader();
  const tex = await loader.loadAsync(url);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  return tex;
}

export function prepTexture(tex: THREE.Texture, anisotropy: number, srgb = false): THREE.Texture {
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = anisotropy;
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Adds height-weighted wind sway to a standard material's vertex stage.
 * Instanced plants and cards use the instance origin as their phase so the
 * whole forest moves in travelling gusts rather than in lock-step.
 */
export function applyWind<T extends THREE.MeshStandardMaterial>(
  mat: T,
  uniforms: WindUniforms,
  opts: {
    key: string;
    amp: number;
    height: number;
    bias?: number;
    flutter?: number;
    invert?: boolean;
  },
): T {
  const amp = opts.amp;
  const height = Math.max(0.001, opts.height);
  const bias = opts.bias ?? 0;
  const flutter = opts.flutter ?? 0.16;
  const yExpr = opts.invert ? "-transformed.y" : "transformed.y";
  // Wind parameters are uniforms rather than baked GLSL constants, so every
  // wind material sharing a texture configuration compiles ONE shader
  // program instead of one per species/card (big startup-compile saving).
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.jjTime = uniforms.time;
    shader.uniforms.jjWind = uniforms.wind;
    shader.uniforms.jjAmp = { value: amp };
    shader.uniforms.jjHeight = { value: height };
    shader.uniforms.jjBias = { value: bias };
    shader.uniforms.jjFlutter = { value: flutter };
    shader.vertexShader =
      "uniform float jjTime;\nuniform float jjWind;\nuniform float jjAmp;\nuniform float jjHeight;\nuniform float jjBias;\nuniform float jjFlutter;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
{
  vec3 jjOrigin = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  #ifdef USE_INSTANCING
    jjOrigin = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  #endif
  float jjH = clamp(${yExpr} / jjHeight + jjBias, 0.0, 1.5);
  jjH *= jjH;
  float jjPh = jjOrigin.x * 0.55 + jjOrigin.z * 0.43;
  float jjSway = sin(jjTime * 1.45 + jjPh) * 0.62 + sin(jjTime * 2.9 + jjPh * 1.7 + 0.6) * 0.38;
  float jjFlut = sin(jjTime * 5.4 + jjPh * 2.3 + transformed.y * 9.0);
  transformed.x += (jjSway * jjWind + jjFlut * jjFlutter) * jjH * jjAmp;
  transformed.z += cos(jjTime * 1.15 + jjPh * 1.3) * jjWind * jjH * jjAmp * 0.7;
}`,
      );
  };
  mat.customProgramCacheKey = () => `jjwind${opts.invert ? ":inv" : ""}`;
  mat.needsUpdate = true;
  return mat;
}

/** Normalises an imported Poly Haven foliage material for alpha-tested cards. */
export function fixFoliageMaterial(
  mat: THREE.Material,
  anisotropy: number,
  alphaTest = 0.38,
): THREE.MeshStandardMaterial {
  const m = (mat as THREE.MeshStandardMaterial).clone();
  m.transparent = false;
  m.depthWrite = true;
  m.alphaTest = Math.max(alphaTest, m.alphaTest || 0);
  m.side = THREE.DoubleSide;
  m.shadowSide = THREE.DoubleSide;
  if (m.map) {
    m.map.anisotropy = anisotropy;
    m.map.wrapS = THREE.RepeatWrapping;
    m.map.wrapT = THREE.RepeatWrapping;
  }
  if (m.normalMap) m.normalMap.anisotropy = anisotropy;
  m.envMapIntensity = 0.55;
  return m;
}

export function fixSolidMaterial(mat: THREE.Material, anisotropy: number): THREE.MeshStandardMaterial {
  const m = (mat as THREE.MeshStandardMaterial).clone();
  m.envMapIntensity = 0.6;
  if (m.map) {
    m.map.anisotropy = anisotropy;
    if (m.map.colorSpace === THREE.NoColorSpace) m.map.colorSpace = THREE.SRGBColorSpace;
  }
  if (m.normalMap) m.normalMap.anisotropy = anisotropy;
  return m;
}

/** Deterministic 0..1 RNG so the forest layout is identical on every visit. */
export function makeRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Soft radial sprite used for mist, glow and contact shadows. */
export function makeSoftTexture(
  size: number,
  draw: (ctx: CanvasRenderingContext2D, s: number) => void,
): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) draw(ctx, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
