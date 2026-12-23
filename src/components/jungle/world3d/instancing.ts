import * as THREE from "three";
import type { GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import {
  applyWind,
  fixFoliageMaterial,
  fixSolidMaterial,
  type WindUniforms,
} from "./assets";

export interface Placement {
  x: number;
  z: number;
  /** Absolute Y override; otherwise terrain height + yOffset is used. */
  y?: number;
  scale?: number;
  rotY?: number;
  rotX?: number;
  rotZ?: number;
  variant?: number;
}

export interface InstanceOpts {
  anisotropy: number;
  ground?: (x: number, z: number) => number;
  yOffset?: number;
  foliage?: boolean;
  alphaTest?: number;
  castShadow?: boolean;
  receiveShadow?: boolean;
  wind?: {
    uniforms: WindUniforms;
    height: number;
    amp: number;
    bias?: number;
    flutter?: number;
    key: string;
  };
  tint?: THREE.ColorRepresentation;
  /** Material tweak applied before the first render. */
  patch?: (mat: THREE.MeshStandardMaterial) => void;
}

function variantRoots(gltf: GLTF): THREE.Object3D[] {
  const roots: THREE.Object3D[] = [];
  gltf.scene.traverse((o) => {
    if (o === gltf.scene) return;
    if (o.parent !== gltf.scene) return;
    let hasMesh = false;
    o.traverse((c) => {
      if ((c as THREE.Mesh).isMesh) hasMesh = true;
    });
    if (hasMesh) roots.push(o);
  });
  if (roots.length === 0) return [gltf.scene];
  return roots;
}

const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scl = new THREE.Vector3();
const _euler = new THREE.Euler();
const _mat = new THREE.Matrix4();
const _world = new THREE.Matrix4();
const _rootInv = new THREE.Matrix4();
const _rel = new THREE.Matrix4();

/**
 * Turns one GLTF model into a handful of InstancedMeshes (one per mesh per
 * variant node) driven by world placements.
 */
export function instanceGltf(
  gltf: GLTF,
  placements: Placement[],
  parent: THREE.Object3D,
  opts: InstanceOpts,
): THREE.InstancedMesh[] {
  if (placements.length === 0) return [];
  gltf.scene.updateMatrixWorld(true);
  const roots = variantRoots(gltf);
  const byVariant = new Map<number, Placement[]>();
  for (const p of placements) {
    const v = Math.abs(Math.round(p.variant ?? 0)) % roots.length;
    const list = byVariant.get(v);
    if (list) list.push(p);
    else byVariant.set(v, [p]);
  }

  const ground = opts.ground ?? (() => 0);
  const created: THREE.InstancedMesh[] = [];
  const tintColor = opts.tint !== undefined ? new THREE.Color(opts.tint) : null;

  for (const [variant, list] of byVariant) {
    const root = roots[variant];
    _rootInv.copy(root.matrixWorld).invert();
    const materialCache = new Map<THREE.Material, THREE.MeshStandardMaterial>();
    const meshes: THREE.Mesh[] = [];
    root.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh);
    });

    for (const mesh of meshes) {
      const source = mesh.material as THREE.MeshStandardMaterial;
      let mat = materialCache.get(source);
      if (!mat) {
        if (opts.foliage) {
          mat = fixFoliageMaterial(source, opts.anisotropy, opts.alphaTest ?? 0.38);
        } else {
          mat = fixSolidMaterial(source, opts.anisotropy);
        }
        if (tintColor) mat.color.multiply(tintColor);
        if (opts.wind) {
          applyWind(mat, opts.wind.uniforms, {
            key: opts.wind.key,
            amp: opts.wind.amp,
            height: opts.wind.height,
            bias: opts.wind.bias,
            flutter: opts.wind.flutter,
          });
        }
        opts.patch?.(mat);
        mat.needsUpdate = true;
        materialCache.set(source, mat);
      }

      const im = new THREE.InstancedMesh(mesh.geometry, mat, list.length);
      _rel.copy(_rootInv).multiply(mesh.matrixWorld);
      for (let i = 0; i < list.length; i++) {
        const p = list[i];
        const s = p.scale ?? 1;
        const y = p.y !== undefined ? p.y : ground(p.x, p.z) + (opts.yOffset ?? 0);
        _pos.set(p.x, y, p.z);
        _euler.set(p.rotX ?? 0, p.rotY ?? 0, p.rotZ ?? 0, "YXZ");
        _quat.setFromEuler(_euler);
        _scl.set(s, s, s);
        _mat.compose(_pos, _quat, _scl);
        _world.copy(_mat).multiply(_rel);
        im.setMatrixAt(i, _world);
      }
      im.instanceMatrix.needsUpdate = true;
      im.castShadow = opts.castShadow ?? false;
      im.receiveShadow = opts.receiveShadow ?? false;
      im.frustumCulled = false;
      im.name = `inst:${mesh.name || "mesh"}`;
      parent.add(im);
      created.push(im);
    }
  }
  return created;
}

/**
 * Finds a named piece inside a GLTF (e.g. fort modules). Multi-primitive nodes
 * arrive from GLTFLoader as a named Group of unnamed child meshes, so match
 * any object (Group or Mesh) rather than only Meshes.
 */
export function findPiece(gltf: GLTF, suffix: string): THREE.Object3D | null {
  let found: THREE.Object3D | null = null;
  const needle = suffix.toLowerCase();
  gltf.scene.traverse((o) => {
    if (!found && o.name.toLowerCase().includes(needle)) found = o;
  });
  return found;
}
