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
  /** Optional spatial-chunk target (keyed by world Z) for culling. */
  chunkFor?: (z: number) => THREE.Object3D;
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
 * Turns one GLTF model into InstancedMeshes (one per mesh per variant, or per
 * variant × spatial chunk when `chunkFor` is provided) driven by placements.
 * Materials are shared across every variant/chunk of the model, and chunked
 * meshes keep frustum culling enabled with a real bounding sphere so invisible
 * parts of the forest never reach the GPU.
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
  const materialCache = new Map<THREE.Material, THREE.MeshStandardMaterial>();

  for (const [variant, variantList] of byVariant) {
    const root = roots[variant];
    _rootInv.copy(root.matrixWorld).invert();
    const meshes: THREE.Mesh[] = [];
    root.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh);
    });

    // Split this variant's placements into spatial chunks when requested.
    const groups = new Map<THREE.Object3D, Placement[]>();
    for (const p of variantList) {
      const target = opts.chunkFor ? opts.chunkFor(p.z) : parent;
      const list = groups.get(target);
      if (list) list.push(p);
      else groups.set(target, [p]);
    }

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

      _rel.copy(_rootInv).multiply(mesh.matrixWorld);
      for (const [target, list] of groups) {
        const im = new THREE.InstancedMesh(mesh.geometry, mat, list.length);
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
        im.frustumCulled = Boolean(opts.chunkFor);
        if (opts.chunkFor) im.computeBoundingSphere();
        im.name = `inst:${mesh.name || "mesh"}`;
        target.add(im);
        created.push(im);
      }
    }
  }
  return created;
}

export function findPiece(gltf: GLTF, suffix: string): THREE.Object3D | null {
  let found: THREE.Object3D | null = null;
  const needle = suffix.toLowerCase();
  gltf.scene.traverse((o) => {
    if (!found && o.name.toLowerCase().includes(needle)) found = o;
  });
  return found;
}
