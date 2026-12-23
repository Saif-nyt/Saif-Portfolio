import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {
  applyWind,
  ASSET_BASE,
  fixSolidMaterial,
  loadModel,
  loadPBR,
  makeRng,
  makeSoftTexture,
  type PBRSet,
  type WindUniforms,
} from "./assets";
import {
  BUTTRESS_TREES,
  GATE,
  groundH,
  inWater,
  streamX,
  trailX,
} from "./config";
import { findPiece, instanceGltf, type Placement } from "./instancing";
import { createContactShadowMaterial } from "./shaders";

/* ------------------------------------------------------------------ types */

export interface ForestHandles {
  group: THREE.Group;
  /** First-paint visuals (trunk bark + foliage cards) are on screen. */
  ready: Promise<void>;
  /** Everything (GLTF plants, rocks, ruins, lanterns) has settled. */
  loaded: Promise<void>;
  update: (t: number) => void;
  /** Toggle spatial chunks around the camera Z (distance culling into fog). */
  setViewZ: (camZ: number, viewAhead?: number) => void;
  /** Temporarily reveal every chunk (used once to pre-upload GPU resources). */
  showAllChunks: (on: boolean) => void;
  /** Set once after the async world settles, for disposal. */
  dispose: () => void;
}

interface TrunkSpec {
  r: number;
  h: number;
  fins: number;
  finAmp: number;
  leanX: number;
  leanZ: number;
  bend: number;
  seed: number;
  branches: number;
}

/* ------------------------------------------------------------ trunk geometry */

function makeTrunkGeometry(spec: TrunkSpec): THREE.BufferGeometry {
  const { r, h } = spec;
  const rng = makeRng(spec.seed);
  const bendAt = (t: number) => Math.sin(t * Math.PI) * spec.bend * h * 0.5;
  const bendZAt = (t: number) => Math.sin(t * Math.PI + 0.6) * spec.bend * h * 0.25;

  const trunk = new THREE.CylinderGeometry(r * 0.48, r, h, 10, 12, true);
  trunk.translate(0, h / 2, 0);
  const pos = trunk.attributes.position as THREE.BufferAttribute;
  const uv = trunk.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const t = y / h;
    const flare = 1 + 0.55 * Math.pow(1 - Math.min(1, t / 0.13), 2);
    let x = pos.getX(i) * flare;
    let z = pos.getZ(i) * flare;
    x += Math.sin(t * 6.3 + spec.seed) * r * 0.055 + spec.leanX * y + bendAt(t);
    z += Math.cos(t * 5.1 + spec.seed * 1.7) * r * 0.05 + spec.leanZ * y + bendZAt(t);
    pos.setXYZ(i, x, y, z);
    uv.setXY(i, uv.getX(i) * 2.0, uv.getY(i) * (h / 2.6));
  }
  const parts: THREE.BufferGeometry[] = [trunk];

  // Buttress fins hugging the base.
  for (let f = 0; f < spec.fins; f++) {
    const ang = (f / spec.fins) * Math.PI * 2 + rng() * 0.6;
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);
    const amp = spec.finAmp * (0.72 + rng() * 0.45) * r;
    const finH = h * (0.18 + rng() * 0.11);
    const cols = 3;
    const rows = 5;
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    for (let j = 0; j < rows; j++) {
      const t = j / (rows - 1);
      const y = finH * t;
      const ty = y / h;
      const flare = 1 + 0.55 * Math.pow(1 - Math.min(1, ty / 0.13), 2);
      const baseR = r * flare * (1 - 0.18 * t);
      const outerR = baseR + amp * Math.pow(1 - t, 1.15);
      const halfW = r * 0.4 * Math.pow(1 - t, 0.9) + 0.02;
      const pts: Array<[number, number]> = [
        [baseR * 0.5, -halfW],
        [outerR, 0],
        [baseR * 0.5, halfW],
      ];
      for (let c = 0; c < cols; c++) {
        const [rr, ww] = pts[c];
        const lx = rr * ca - ww * sa;
        const lz = rr * sa + ww * ca;
        positions.push(
          lx + spec.leanX * y + bendAt(ty),
          y,
          lz + spec.leanZ * y + bendZAt(ty),
        );
        uvs.push((c / (cols - 1)) * 0.55 + f * 0.17, y / 2.6);
      }
    }
    for (let j = 0; j < rows - 1; j++) {
      for (let c = 0; c < cols - 1; c++) {
        const a = j * cols + c;
        const b = a + 1;
        const d = a + cols;
        const e = d + 1;
        indices.push(a, d, b, b, d, e);
      }
    }
    const fin = new THREE.BufferGeometry();
    fin.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    fin.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    fin.setIndex(indices);
    fin.computeVertexNormals();
    parts.push(fin);
  }

  // A few high limbs for silhouette.
  for (let b = 0; b < spec.branches; b++) {
    const t = 0.58 + rng() * 0.26;
    const y = h * t;
    const len = h * (0.15 + rng() * 0.12);
    const br = r * (0.13 + rng() * 0.06);
    const bg = new THREE.CylinderGeometry(br * 0.35, br, len, 6, 2, true);
    bg.translate(0, len / 2, 0);
    const buv = bg.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < buv.count; i++) buv.setXY(i, buv.getX(i), buv.getY(i) * (len / 2.6));
    const axisAng = rng() * Math.PI * 2;
    const tilt = 0.8 + rng() * 0.4;
    const q1 = new THREE.Quaternion().setFromAxisAngle(
      new THREE.Vector3(0, 0, 1),
      tilt * Math.cos(axisAng),
    );
    const q2 = new THREE.Quaternion().setFromAxisAngle(
      new THREE.Vector3(1, 0, 0),
      tilt * Math.sin(axisAng),
    );
    const q = q2.multiply(q1);
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(bendAt(t) + spec.leanX * y, y, bendZAt(t) + spec.leanZ * y),
      q,
      new THREE.Vector3(1, 1, 1),
    );
    bg.applyMatrix4(m);
    parts.push(bg);
  }

  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  if (!merged) return new THREE.BufferGeometry();
  merged.computeVertexNormals();
  merged.computeBoundingSphere();
  return merged;
}

/* -------------------------------------------------------------------- cards */

type CardName =
  | "canopy-a"
  | "canopy-b"
  | "canopy-c"
  | "palm-a"
  | "palm-b"
  | "fern-card"
  | "fern-card-b"
  | "bush-dark";

interface CardPlacement {
  x: number;
  y: number;
  z: number;
  sx: number;
  sy: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  shade: number;
}

function ensureTextureLoader() {
  return new THREE.TextureLoader();
}

/* ------------------------------------------------------------------ helpers */

function pbrMaterial(
  pbr: PBRSet | null,
  color: THREE.ColorRepresentation,
  roughness: number,
  side: THREE.Side = THREE.FrontSide,
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness: 0,
    side,
  });
  if (pbr) {
    mat.map = pbr.map;
    mat.normalMap = pbr.nor;
    if (pbr.arm) mat.roughnessMap = pbr.arm;
    mat.normalScale.set(1.15, 1.15);
  }
  return mat;
}

/* ================================================================== builder */

export function buildForest(
  scene: THREE.Scene,
  wind: WindUniforms,
  mobile: boolean,
): ForestHandles {
  const group = new THREE.Group();
  group.name = "forest";
  scene.add(group);

  const anisot = mobile ? 4 : 8;
  const lowDetail = mobile;
  const rng = makeRng(90210);

  /* -------------------------------------------------- spatial chunk culling */
  // The trail runs along -Z. Instanced vegetation/trunks are grouped into
  // ~30 m Z chunks that are hidden when further than ~78 m ahead or ~18 m
  // behind the camera (at that distance FogExp2 has already swallowed them),
  // and each instanced mesh keeps frustum culling + a real bounding sphere.
  const CHUNK_SIZE = 24;
  const VIEW_AHEAD = mobile ? 66 : 72;
  const VIEW_BEHIND = mobile ? 8 : 10;
  const chunkMap = new Map<number, { group: THREE.Group; zMin: number; zMax: number }>();
  const chunkFor = (z: number): THREE.Group => {
    const key = Math.floor(z / CHUNK_SIZE);
    let entry = chunkMap.get(key);
    if (!entry) {
      const chunkGroup = new THREE.Group();
      chunkGroup.name = `chunk:${key}`;
      chunkGroup.matrixAutoUpdate = false;
      chunkGroup.updateMatrix();
      const zMin = key * CHUNK_SIZE;
      chunkMap.set(key, { group: chunkGroup, zMin: zMin - 6, zMax: zMin + CHUNK_SIZE + 6 });
      group.add(chunkGroup);
      entry = chunkMap.get(key)!;
    }
    return entry.group;
  };

  /* ---------------------------------------------------- procedural trunks */

  const trunkSpecs: Record<string, TrunkSpec> = {
    giant: { r: 1, h: 15, fins: 6, finAmp: 1.05, leanX: 0, leanZ: 0, bend: 0.05, seed: 3.1, branches: 3 },
    tall: { r: 0.86, h: 16, fins: 5, finAmp: 0.82, leanX: 0.008, leanZ: 0.01, bend: 0.1, seed: 7.7, branches: 2 },
    slim: { r: 0.55, h: 14, fins: 4, finAmp: 0.45, leanX: 0.012, leanZ: -0.008, bend: 0.16, seed: 11.4, branches: 1 },
    bent: { r: 0.62, h: 13, fins: 3, finAmp: 0.36, leanX: -0.012, leanZ: 0.008, bend: 0.34, seed: 17.9, branches: 1 },
  };
  const trunkGeos: Record<string, THREE.BufferGeometry> = {};
  for (const key of Object.keys(trunkSpecs)) {
    trunkGeos[key] = makeTrunkGeometry(trunkSpecs[key]);
  }

  const barkMat = pbrMaterial(null, "#8d9c7e", 0.93);
  barkMat.envMapIntensity = 0.42;
  barkMat.normalScale.set(1.35, 1.35);

  interface TreeInst {
    x: number;
    z: number;
    r: number;
    h: number;
    kind: "giant" | "tall" | "slim" | "bent";
    rot: number;
    y?: number;
  }
  const treeBuckets: Record<string, TreeInst[]> = { giant: [], tall: [], slim: [], bent: [] };

  // Fixed hero / landmark trees.
  const heroKinds: Array<TreeInst["kind"]> = ["giant", "giant", "giant", "giant", "tall", "giant", "tall", "giant"];
  BUTTRESS_TREES.forEach((tree, i) => {
    treeBuckets[heroKinds[i] ?? "giant"].push({
      x: tree.x,
      z: tree.z,
      r: tree.r,
      h: tree.h,
      kind: heroKinds[i] ?? "giant",
      rot: tree.phase,
    });
  });
  // Left-hand leaning entrance companion and a few authored silhouettes.
  treeBuckets.tall.push({ x: -4.3, z: -3.2, r: 0.74, h: 14.5, kind: "tall", rot: 2.1 });
  treeBuckets.bent.push({ x: -8.2, z: -24.5, r: 0.6, h: 12.5, kind: "bent", rot: 0.8 });
  treeBuckets.giant.push({ x: 10.4, z: -100.2, r: 0.78, h: 15.2, kind: "giant", rot: 4.2 });
  treeBuckets.tall.push({ x: 6.8, z: -120.4, r: 0.7, h: 14.8, kind: "tall", rot: 1.3 });
  treeBuckets.giant.push({ x: -3.6, z: -131.5, r: 0.72, h: 14.6, kind: "giant", rot: 5.4 });
  // Trees beyond the sanctuary gate so its opening frames misty depth.
  treeBuckets.tall.push({ x: 1.0, z: -148.5, r: 0.58, h: 14.6, kind: "tall", rot: 2.2 });
  treeBuckets.tall.push({ x: -2.4, z: -144.2, r: 0.6, h: 14.0, kind: "tall", rot: 4.4 });
  treeBuckets.slim.push({ x: 4.2, z: -146.8, r: 0.5, h: 13.2, kind: "slim", rot: 0.9 });
  const blockedByWater = (x: number, z: number) => inWater(x, z, 1.5);
  const blockedByRuins = (x: number, z: number) => {
    if (x > 2.4 && x < 16.2 && z > -52.2 && z < -43.6) return true; // archive
    if (x > -11.6 && x < -6.0 && z > -67.4 && z < -59.2) return true; // workshop grotto
    if (Math.abs(x - GATE.x) < 5.4 && z > -140 && z < -128.5) return true; // sanctuary
    if (x > -1.2 && x < 11.6 && z > -93.5 && z < -75) return true; // waterfall basin
    return false;
  };

  // Background ranks along both sides of the trail.
  const step = lowDetail ? 6.6 : 4.4;
  for (let z = 8; z > -150; z -= step) {
    for (const side of [-1, 1] as const) {
      if (rng() < 0.1) continue;
      const d = 6.2 + rng() * 10.5;
      const x = trailX(z) + side * d;
      if (blockedByWater(x, z) || blockedByRuins(x, z)) continue;
      if (Math.abs(x - trailX(z)) < 5.4) continue;
      const pick = rng();
      const kind: TreeInst["kind"] = pick < 0.42 ? "slim" : pick < 0.68 ? "bent" : pick < 0.88 ? "tall" : "giant";
      const sc = 0.78 + rng() * 0.42;
      treeBuckets[kind].push({
        x,
        z,
        r: trunkSpecs[kind].r * sc,
        h: trunkSpecs[kind].h * (0.8 + rng() * 0.35),
        kind,
        rot: rng() * Math.PI * 2,
      });
      // Second, deeper row for forest density.
      if (!lowDetail && rng() < 0.65) {
        const d2 = d + 7 + rng() * 8;
        const x2 = trailX(z) + side * d2;
        if (!blockedByWater(x2, z) && !blockedByRuins(x2, z)) {
          const k2: TreeInst["kind"] = rng() < 0.6 ? "slim" : "bent";
          const s2 = 0.85 + rng() * 0.4;
          treeBuckets[k2].push({
            x: x2,
            z: z + (rng() - 0.5) * 3,
            r: trunkSpecs[k2].r * s2,
            h: trunkSpecs[k2].h * (0.85 + rng() * 0.3),
            kind: k2,
            rot: rng() * Math.PI * 2,
          });
        }
      }
    }
  }

  const dummy = new THREE.Object3D();
  for (const kind of Object.keys(treeBuckets)) {
    const list = treeBuckets[kind];
    if (list.length === 0) continue;
    const spec = trunkSpecs[kind];
    const byChunk = new Map<THREE.Group, TreeInst[]>();
    for (const tree of list) {
      const chunk = chunkFor(tree.z);
      const bucket = byChunk.get(chunk);
      if (bucket) bucket.push(tree);
      else byChunk.set(chunk, [tree]);
    }
    for (const [chunk, trees] of byChunk) {
      const im = new THREE.InstancedMesh(trunkGeos[kind], barkMat, trees.length);
      trees.forEach((tree, i) => {
        const y = tree.y ?? groundH(tree.x, tree.z) - 0.25;
        dummy.position.set(tree.x, y, tree.z);
        dummy.rotation.set(0, tree.rot, 0);
        dummy.scale.set(tree.r / spec.r, tree.h / spec.h, tree.r / spec.r);
        dummy.updateMatrix();
        im.setMatrixAt(i, dummy.matrix);
      });
      im.instanceMatrix.needsUpdate = true;
      im.castShadow = true;
      im.receiveShadow = true;
      im.frustumCulled = true;
      im.computeBoundingSphere();
      im.name = `trunks:${kind}`;
      chunk.add(im);
    }
  }

  /* ---------------------------------------------------------- foliage cards */

  const cardBuckets: Record<CardName, CardPlacement[]> = {
    "canopy-a": [],
    "canopy-b": [],
    "canopy-c": [],
    "palm-a": [],
    "palm-b": [],
    "fern-card": [],
    "fern-card-b": [],
    "bush-dark": [],
  };

  const pushCard = (
    name: CardName,
    x: number,
    y: number,
    z: number,
    height: number,
    rotY: number,
    tilt = 0.12,
  ) => {
    // The fan-palm cut-outs read as floating discs at this density; the
    // understory is built from fern/bush cards and rooted GLTF plants instead.
    if (name.startsWith("palm")) return;
    const palm = false;
    const upright = name.startsWith("fern") || name === "bush-dark" || palm;
    // Ferns, bushes and palm fans stand rooted on the forest floor; canopy
    // roofs stay mostly horizontal overhead.
    const rotX = upright
      ? (palm ? (rng() - 0.5) * 0.34 : (rng() - 0.5) * 0.26)
      : -Math.PI / 2 + (rng() - 0.5) * 0.46;
    cardBuckets[name].push({
      x,
      y,
      z,
      sx: height * (0.92 + rng() * 0.2),
      sy: height,
      rotX,
      rotY,
      rotZ: (rng() - 0.5) * tilt,
      shade: 0.82 + rng() * 0.26,
    });
  };

  // Ceiling canopy — a layered roof of overlapping leaves over the whole trail.
  const canopyStep = lowDetail ? 6.2 : 3.85;
  for (let z = 8; z > -150; z -= canopyStep) {
    const n = lowDetail ? 3 : 5;
    for (let k = 0; k < n; k++) {
      if (rng() < 0.08) continue;
      const side = k === 0 ? -1 : k === 1 ? 1 : rng() < 0.5 ? -1 : 1;
      const x = trailX(z) + side * (1.6 + rng() * (k >= 3 ? 15 : 10.5));
      if (blockedByRuins(x, z) && z > -70) continue;
      const y = groundH(x, z) + 7.9 + rng() * 5.4;
      const h = 5.8 + rng() * 3.9;
      const name: CardName = k % 3 === 0 ? "canopy-a" : k % 3 === 1 ? "canopy-b" : "canopy-c";
      pushCard(name, x, y, z, h, rng() * Math.PI * 2, 0.34);
    }
  }
  // Mid-storey leaf masses along the flanks break up the open horizon.
  for (let z = 4; z > -148; z -= lowDetail ? 9.5 : 6.2) {
    for (const side of [-1, 1] as const) {
      if (rng() < 0.18) continue;
      const d = 5.4 + rng() * 9.5;
      const x = trailX(z) + side * d;
      if (inWater(x, z, 1.1) || (blockedByRuins(x, z) && z > -70)) continue;
      const y = groundH(x, z) + 4.4 + rng() * 3.0;
      const h = 4.0 + rng() * 2.4;
      pushCard(rng() < 0.5 ? "canopy-a" : "canopy-c", x, y, z, h, rng() * Math.PI * 2, 0.4);
    }
  }
  // Canopy crowns around hero trees.
  BUTTRESS_TREES.forEach((tree) => {
    const crown = lowDetail ? 3 : 4;
    for (let k = 0; k < crown; k++) {
      const a = (k / crown) * Math.PI * 2 + tree.phase;
      const rr = 1.4 + rng() * 3.0;
      const x = tree.x + Math.cos(a) * rr;
      const z = tree.z + Math.sin(a) * rr;
      const name: CardName = k % 2 === 0 ? "canopy-a" : "canopy-c";
      pushCard(name, x, tree.h * (0.58 + rng() * 0.2), z, 5.6 + rng() * 3.0, rng() * Math.PI * 2, 0.3);
    }
  });

  // Hanging palms: entrance framing, ruin ledges, grotto overhang, gate.
  const palms: Array<[number, number, number, number]> = [
    [2.2, 4.8, 2.4, 4.2],
    [-2.9, 4.5, 0.9, 3.8],
    [4.6, 5.4, -4.6, 4.6],
    [-1.4, 5.2, -14.5, 4.2],
    [-4.6, 4.2, -22.8, 3.6],
    [1.2, 4.4, -31.2, 3.8],
    [6.6, 5.1, -42.6, 4.2],
    [1.2, 5.4, -46.2, 3.8],
    [-3.2, 4.6, -58.4, 4.4],
    [-6.1, 3.9, -63.2, 3.8],
    [-4.4, 4.2, -67.4, 4.0],
    [-2.6, 4.0, -81.8, 4.2],
    [10.6, 4.6, -87.8, 4.6],
    [1.2, 8.3, -92.4, 3.4],
    [6.4, 8.6, -92.6, 3.8],
    [-4.3, 4.4, -104.8, 4.4],
    [-6.2, 5.2, -110.2, 4.2],
    [-1.0, 4.2, -124.5, 3.8],
    [-1.6, 4.4, -132.8, 4.8],
    [4.4, 4.8, -133.4, 4.6],
  ];
  palms.forEach(([x, , z, h], i) => {
    if (lowDetail && i % 2 === 1) return;
    if (inWater(x, z, 0.9) || (blockedByRuins(x, z) && z > -70)) return;
    const hh = Math.min(3.1, 1.7 + h * 0.3);
    pushCard(i % 2 === 0 ? "palm-a" : "palm-b", x, groundH(x, z) - 0.05, z, hh, rng() * Math.PI * 2, 0.2);
  });
  // Random fan palms along the understory.
  const palmStep = lowDetail ? 13 : 7.5;
  for (let z = 2; z > -142; z -= palmStep) {
    const side = rng() < 0.5 ? -1 : 1;
    const x = trailX(z) + side * (3.0 + rng() * 4.2);
    if (inWater(x, z, 0.9) || blockedByRuins(x, z)) continue;
    pushCard(rng() < 0.5 ? "palm-a" : "palm-b", x, groundH(x, z) - 0.05, z, 1.5 + rng() * 1.35, rng() * Math.PI * 2, 0.16);
  }

  // Understory fern / bush walls along both trail edges.
  const fernStep = lowDetail ? 2.6 : 1.25;
  for (let z = 4.5; z > -145; z -= fernStep) {
    for (const side of [-1, 1] as const) {
      if (rng() < (lowDetail ? 0.4 : 0.2)) continue;
      const d = 1.85 + rng() * 4.2 + (rng() < 0.28 ? 3.6 : 0);
      const x = trailX(z) + side * d;
      if (inWater(x, z, 0.82) || blockedByRuins(x, z)) continue;
      const roll = rng();
      const name: CardName = roll < 0.44 ? "fern-card" : roll < 0.74 ? "fern-card-b" : "bush-dark";
      const h = name === "bush-dark" ? 1.35 + rng() * 1.5 : 1.0 + rng() * 1.35;
      pushCard(name, x, groundH(x, z) - 0.05, z, h, rng() * Math.PI * 2, 0.18);
    }
  }
  // Wide flank scatter of smaller ferns and bushes so the slopes never read
  // as bare terrain against the sky.
  for (let z = 3; z > -146; z -= lowDetail ? 4.4 : 2.1) {
    for (const side of [-1, 1] as const) {
      if (rng() < 0.22) continue;
      const k = rng() < 0.4 ? 2 : 1;
      const d = 6.2 + rng() * 10.5;
      const x = trailX(z) + side * d;
      if (inWater(x, z, 0.9) || blockedByRuins(x, z)) continue;
      const name: CardName = rng() < 0.5 ? "bush-dark" : "fern-card";
      const h = (name === "bush-dark" ? 1.4 + rng() * 1.4 : 1.1 + rng() * 1.2) * (k === 2 ? 1 : 0.85);
      pushCard(name, x, groundH(x, z) - 0.05, z + (rng() - 0.5) * 1.2, h, rng() * Math.PI * 2, 0.2);
    }
  }

  // Low groundcover hugging the trail edges — keeps the path from reading as
  // a wide bare dirt road while leaving a clear walking line.
  for (let z = 6; z > -146; z -= lowDetail ? 2.1 : 1.12) {
    for (const side of [-1, 1] as const) {
      if (rng() < (lowDetail ? 0.42 : 0.18)) continue;
      const d = 1.35 + rng() * 3.3;
      const x = trailX(z) + side * d;
      if (inWater(x, z, 0.82) || blockedByRuins(x, z)) continue;
      const roll = rng();
      const name: CardName = roll < 0.5 ? "fern-card" : roll < 0.82 ? "fern-card-b" : "bush-dark";
      const h = 0.55 + rng() * 0.9;
      pushCard(name, x, groundH(x, z) - 0.04, z, h, rng() * Math.PI * 2, 0.16);
    }
  }

  // Authored landmark clumps + foreground framing.
  const clumps: Array<[number, number, number, CardName]> = [
    [3.4, 4.6, 2.2, "fern-card"],
    [-3.7, 4.2, 2.8, "fern-card-b"],
    [6.4, 0.9, -1.2, "fern-card"],
    [4.1, 0.6, -2.6, "bush-dark"],
    [-4.6, 1.1, -24.2, "fern-card"],
    [-2.8, 0.9, -24.6, "fern-card-b"],
    [-2.0, 1.0, -26.6, "bush-dark"],
    [-5.8, 1.4, -26.2, "fern-card"],
    [0.9, 1.0, -45.8, "fern-card"],
    [4.4, 1.1, -45.6, "bush-dark"],
    [6.8, 1.2, -44.6, "fern-card"],
    [3.6, 1.0, -41.2, "fern-card-b"],
    [5.4, 1.0, -40.6, "fern-card"],
    [6.4, 1.1, -40.2, "bush-dark"],
    [3.8, 1.0, -40.2, "fern-card"],
    [-3.5, 1.2, -60.2, "fern-card"],
    [-4.8, 1.2, -61.3, "fern-card-b"],
    [-2.6, 1.1, -59.6, "bush-dark"],
    [-5.8, 1.3, -64.4, "fern-card"],
    [-1.6, 0.9, -62.6, "fern-card"],
    [-3.6, 0.8, -80.2, "fern-card"],
    [-2.2, 0.8, -84.2, "fern-card-b"],
    [12.6, 0.9, -80.5, "fern-card"],
    [11.4, 0.9, -84.6, "fern-card-b"],
    [4.6, 0.8, -75.8, "bush-dark"],
    [7.6, 0.9, -75.2, "fern-card"],
    [1.4, 8.8, -91.4, "fern-card"],
    [4.2, 9.0, -91.8, "bush-dark"],
    [8.4, 8.8, -91.4, "fern-card-b"],
    [2.6, 9.2, -91.2, "fern-card"],
    [-4.4, 1.0, -105.2, "fern-card"],
    [-5.4, 1.2, -110.8, "fern-card-b"],
    [-2.8, 0.9, -110.4, "bush-dark"],
    [1.8, 0.9, -109.4, "fern-card"],
    [3.4, 0.9, -110.6, "fern-card"],
    [0.2, 0.9, -121.2, "fern-card-b"],
    [-3.4, 1.1, -132.6, "fern-card"],
    [5.8, 1.1, -132.8, "fern-card-b"],
    [-0.6, 1.0, -134.4, "bush-dark"],
    [3.0, 1.0, -134.4, "bush-dark"],
  ];
  clumps.forEach(([x, z, h, name], i) => {
    if (lowDetail && i % 2 === 1) return;
    pushCard(name, x, groundH(x, z) - 0.04, z, h, rng() * Math.PI * 2, 0.18);
  });

  // Foliage textures + wind materials, then instanced quads.
  const cardGeometry = new THREE.PlaneGeometry(1, 1, 1, 2);
  cardGeometry.translate(0, 0.5, 0);
  const cardGeometryCentered = new THREE.PlaneGeometry(1, 1, 1, 2);
  const cardTexLoader = ensureTextureLoader();
  const cardNames = Object.keys(cardBuckets) as CardName[];
  const cardAmp: Record<CardName, number> = {
    "canopy-a": 0.035,
    "canopy-b": 0.035,
    "canopy-c": 0.04,
    "palm-a": 0.05,
    "palm-b": 0.05,
    "fern-card": 0.05,
    "fern-card-b": 0.055,
    "bush-dark": 0.04,
  };
  const cardTint: Record<CardName, number> = {
    "canopy-a": 0x86a67f,
    "canopy-b": 0x7d9c77,
    "canopy-c": 0x8dad85,
    "palm-a": 0x8aa881,
    "palm-b": 0x819f78,
    "fern-card": 0x9ab987,
    "fern-card-b": 0x90b080,
    "bush-dark": 0x84a47c,
  };

  const buildCards = async () => {
    const activeCardNames = cardNames.filter((name) => cardBuckets[name].length > 0);
    const textures = await Promise.all(
      activeCardNames.map((name) =>
        cardTexLoader.loadAsync(`${ASSET_BASE}/foliage/${name}.webp`).catch(() => null),
      ),
    );
    textures.forEach((tex, i) => {
      if (!tex) return;
      const name = activeCardNames[i];
      const palm = name.startsWith("palm");
      const upright = name.startsWith("fern") || name === "bush-dark" || palm;
      const source = cardBuckets[name];
      if (source.length === 0) return;
      // Upright clumps are crossed twin cards so they hold volume from any
      // approach angle instead of thinning to a line when seen edge-on.
      const placements = upright
        ? source.flatMap((p) => [
            p,
            {
              ...p,
              x: p.x + 0.1,
              z: p.z - 0.08,
              rotY: p.rotY + Math.PI * 0.48,
              sx: p.sx * 0.9,
              sy: p.sy * 0.92,
            },
          ])
        : source;
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = anisot;
      tex.needsUpdate = true;
      const mat = new THREE.MeshStandardMaterial({
        map: tex,
        alphaTest: 0.42,
        side: THREE.DoubleSide,
        roughness: 0.88,
        metalness: 0,
        color: cardTint[name],
        // Faint self-lit leaf colour mimics light passing through foliage so
        // undersides read as translucent leaves, never black cut-outs.
        emissive: 0xffffff,
        emissiveMap: tex,
        emissiveIntensity: upright ? (palm ? 0.2 : 0.14) : 0.2,
      });
      mat.envMapIntensity = 0.36;
      mat.shadowSide = THREE.DoubleSide;
      applyWind(mat, wind, {
        key: `card-${name}`,
        amp: cardAmp[name],
        height: 1,
        bias: upright ? 0 : 0.62,
        flutter: cardAmp[name] * 0.35,
      });
      const geometry = upright ? cardGeometry : cardGeometryCentered;
      const casts = !lowDetail && name.startsWith("canopy");
      const byChunk = new Map<THREE.Group, typeof placements>();
      for (const p of placements) {
        const chunk = chunkFor(p.z);
        const bucket = byChunk.get(chunk);
        if (bucket) bucket.push(p);
        else byChunk.set(chunk, [p]);
      }
      const col = new THREE.Color();
      for (const [chunk, chunkPlacements] of byChunk) {
        const im = new THREE.InstancedMesh(geometry, mat, chunkPlacements.length);
        chunkPlacements.forEach((p, idx) => {
          dummy.position.set(p.x, p.y, p.z);
          dummy.rotation.set(p.rotX, p.rotY, p.rotZ, "YXZ");
          dummy.scale.set(p.sx, p.sy, 1);
          dummy.updateMatrix();
          im.setMatrixAt(idx, dummy.matrix);
          col.setRGB(p.shade, p.shade * (0.97 + (idx % 5) * 0.012), p.shade * 0.94);
          im.setColorAt(idx, col);
        });
        im.instanceMatrix.needsUpdate = true;
        if (im.instanceColor) im.instanceColor.needsUpdate = true;
        im.castShadow = casts;
        im.receiveShadow = false;
        im.frustumCulled = true;
        im.computeBoundingSphere();
        im.name = `cards:${name}`;
        chunk.add(im);
      }
    });
  };

  /* ---------------------------------------------------------- plant gltfs */

  interface SpeciesSpec {
    id: string;
    count: number;
    variants: number;
    scale: [number, number];
    foliage: boolean;
    height: number;
    castShadow: boolean;
    spread: number;
    offset?: [number, number];
    minTrail: number;
    hero: Array<[number, number, number?, number?]>;
    yOffset?: number;
  }

  const species: SpeciesSpec[] = [
    {
      id: "fern_02",
      count: lowDetail ? 34 : 88,
      variants: 2,
      scale: [1.0, 1.95],
      foliage: true,
      height: 0.43,
      castShadow: false,
      spread: 4.6,
      minTrail: 2.3,
      hero: [
        [3.8, -2.0, 1.7],
        [6.2, -4.0, 1.9],
        [-4.9, -24.2, 1.8],
        [1.0, -45.4, 1.6],
        [6.9, -44.2, 1.7],
        [4.2, -40.8, 1.5],
        [-3.9, -60.6, 1.7],
        [-5.3, -64.6, 1.8],
        [-2.8, -79.6, 1.8],
        [12.2, -80.2, 1.8],
        [5.0, -75.6, 1.9, 0.9],
        [-4.0, -105.0, 1.8],
        [-5.6, -110.4, 1.7],
        [3.6, -132.4, 1.8],
        [-2.8, -133.2, 1.7],
      ],
    },
    {
      id: "calathea_orbifolia_01",
      count: lowDetail ? 16 : 36,
      variants: 2,
      scale: [1.5, 2.7],
      foliage: true,
      height: 0.42,
      castShadow: false,
      spread: 4.2,
      minTrail: 2.6,
      hero: [
        [-2.9, -24.6, 2.2],
        [-3.4, -23.6, 1.9],
        [-1.9, -24.2, 1.8],
        [0.6, -44.4, 2.0],
        [6.4, -43.4, 2.1],
        [4.0, -40.4, 1.9],
        [-4.6, -60.8, 2.0],
        [-3.0, -79.9, 2.1],
        [11.2, -83.6, 2.0],
        [-3.2, -106.4, 2.1],
        [-5.0, -110.6, 2.2],
        [-2.4, -132.2, 2.0],
        [4.8, -132.4, 2.1],
        [3.2, 3.2, 2.2],
      ],
    },
    {
      id: "anthurium_botany_01",
      count: lowDetail ? 10 : 22,
      variants: 3,
      scale: [1.35, 2.1],
      foliage: true,
      height: 0.5,
      castShadow: false,
      spread: 3.8,
      minTrail: 2.8,
      hero: [
        [-2.4, -25.6, 1.8],
        [-4.2, -24.8, 1.7],
        [2.0, -43.8, 1.7],
        [6.9, -41.2, 1.8],
        [-4.4, -62.0, 1.8],
        [11.8, -85.2, 1.8],
        [-4.4, -108.2, 1.9],
        [3.2, -133.2, 1.8],
        [-1.6, -132.6, 1.7],
      ],
    },
    {
      id: "periwinkle_plant",
      count: lowDetail ? 18 : 44,
      variants: 2,
      scale: [2.2, 3.8],
      foliage: true,
      height: 0.41,
      castShadow: false,
      spread: 3.4,
      minTrail: 2.1,
      hero: [
        [-3.8, -23.2, 2.8],
        [-1.2, -22.8, 2.6],
        [-5.2, -25.4, 2.8],
        [2.6, -46.2, 2.8],
        [5.8, -44.0, 2.8],
        [4.6, -41.4, 2.6],
        [-2.4, -61.4, 2.8],
        [-2.0, -80.6, 2.8],
        [12.0, -82.0, 2.8],
        [-1.8, -107.4, 2.9],
        [-4.6, -110.2, 2.8],
        [0.8, -132.2, 2.8],
        [4.2, -133.6, 2.9],
      ],
    },
    {
      id: "grass_medium_01",
      count: lowDetail ? 44 : 108,
      variants: 3,
      scale: [2.2, 4.0],
      foliage: true,
      height: 0.32,
      castShadow: false,
      spread: 4.4,
      minTrail: 1.35,
      hero: [
        [2.6, 2.4, 2.8],
        [-3.4, 1.8, 2.6],
        [-3.2, -22.6, 3.0],
        [0.6, -44.2, 3.0],
        [4.4, -40.6, 2.8],
        [-2.2, -60.8, 3.0],
        [-1.2, -79.4, 2.8],
        [10.8, -84.4, 3.0],
        [-2.6, -108.0, 3.0],
        [0.2, -131.4, 3.0],
        [3.8, -132.6, 3.0],
      ],
    },
    {
      id: "nettle_plant",
      count: lowDetail ? 12 : 28,
      variants: 2,
      scale: [2.6, 4.4],
      foliage: true,
      height: 0.21,
      castShadow: false,
      spread: 3.4,
      minTrail: 2.4,
      hero: [
        [-4.6, -61.4, 3.6],
        [-5.4, -62.8, 3.8],
        [-3.0, -59.8, 3.2],
        [-4.8, -107.0, 3.6],
        [2.4, -134.0, 3.8],
        [6.4, -43.0, 3.4],
      ],
    },
    {
      id: "shrub_02",
      count: lowDetail ? 9 : 22,
      variants: 2,
      scale: [0.72, 1.2],
      foliage: true,
      height: 1.68,
      castShadow: !lowDetail,
      spread: 5.6,
      minTrail: 3.4,
      yOffset: -0.1,
      hero: [
        [-6.0, -22.2, 0.9],
        [-1.2, -20.6, 0.8],
        [-6.4, -29.4, 0.95],
        [8.2, -43.4, 0.9],
        [-5.6, -57.2, 0.95],
        [-0.2, -67.4, 0.85],
        [-3.2, -74.6, 0.95],
        [13.2, -86.2, 0.95],
        [-7.0, -103.2, 1.0],
        [-7.4, -113.4, 0.95],
        [-4.2, -135.2, 0.95],
        [6.6, -134.6, 0.95],
      ],
    },
    {
      id: "shrub_03",
      count: lowDetail ? 16 : 42,
      variants: 2,
      scale: [2.6, 4.4],
      foliage: true,
      height: 0.4,
      castShadow: false,
      spread: 3.8,
      minTrail: 2.4,
      hero: [
        [-4.8, -21.6, 3.2],
        [-0.6, -24.2, 3.0],
        [-4.2, -44.6, 3.4],
        [8.2, -45.4, 3.2],
        [-5.6, -65.4, 3.4],
        [5.4, -74.8, 3.2],
        [-5.4, -113.2, 3.4],
        [5.8, -130.6, 3.4],
      ],
    },
    {
      id: "weed_plant_02",
      count: lowDetail ? 20 : 58,
      variants: 2,
      scale: [3.4, 5.4],
      foliage: true,
      height: 0.08,
      castShadow: false,
      spread: 4.2,
      minTrail: 1.4,
      hero: [],
    },
  ];

  const scatter = (spec: SpeciesSpec): Placement[] => {
    const out: Placement[] = [];
    spec.hero.forEach((h, i) => {
      if (lowDetail && i % 2 === 1) return;
      const [x, z, sc] = h;
      out.push({
        x,
        z,
        y: h[3],
        scale: sc ?? spec.scale[0],
        rotY: rng() * Math.PI * 2,
        variant: i % spec.variants,
      });
    });
    let guard = 0;
    while (out.length < spec.count && guard < spec.count * 12) {
      guard++;
      const z = 3 - rng() * 146;
      const side = rng() < 0.5 ? -1 : 1;
      const d = spec.minTrail + rng() * spec.spread;
      const x = trailX(z) + side * d;
      if (inWater(x, z, 0.95)) continue;
      if (blockedByRuins(x, z)) continue;
      const s = spec.scale[0] + rng() * (spec.scale[1] - spec.scale[0]);
      out.push({
        x,
        z,
        scale: s,
        rotY: rng() * Math.PI * 2,
        variant: Math.floor(rng() * spec.variants),
      });
    }
    return out;
  };

  /* ------------------------------------------------------------ rock / root */

  const rockPlacements: Record<string, Placement[]> = { rock_moss_set_01: [], rock_moss_set_02: [] };
  const addRock = (
    set: "rock_moss_set_01" | "rock_moss_set_02",
    x: number,
    z: number,
    scale: number,
    variant: number,
    rotY = rng() * Math.PI * 2,
    y?: number,
  ) => {
    rockPlacements[set].push({ x, z, y, scale, variant, rotY });
  };
  const rocks01: Array<[number, number, number]> = [
    [-3.6, -25.0, 1.55],
    [-0.5, -22.4, 1.0],
    [-5.5, -23.2, 1.25],
    [-1.4, -27.4, 0.8],
    [1.4, -45.2, 0.95],
    [10.8, -42.0, 1.1],
    [8.4, -40.6, 0.85],
    [-5.0, -62.6, 1.05],
    [-4.2, -64.4, 0.85],
    [-1.9, -60.8, 0.78],
    [-9.8, -63.6, 1.2],
    [-7.0, -60.2, 0.9],
    [-4.3, -80.6, 1.35],
    [14.0, -81.8, 1.45],
    [5.8, -74.8, 1.05],
    [0.4, -88.2, 1.55],
    [10.2, -88.4, 1.5],
    [2.4, -90.6, 1.1],
    [8.6, -90.4, 1.15],
    [-6.2, -111.6, 1.35],
    [-1.2, -105.6, 0.9],
    [0.2, -118.4, 0.95],
    [-2.4, -134.4, 1.15],
    [4.7, -134.4, 1.25],
    [-3.6, -132.2, 0.85],
    [5.6, -132.0, 1.0],
  ];
  const rocks02: Array<[number, number, number]> = [
    [9.4, -41.6, 1.0],
    [-2.9, -21.4, 0.95],
    [-1.0, -25.6, 0.72],
    [7.6, -41.0, 0.9],
    [-6.0, -63.8, 1.15],
    [-3.4, -66.2, 1.0],
    [2.9, -44.9, 0.6],
    [-3.6, -82.8, 1.0],
    [12.8, -83.8, 1.15],
    [7.4, -75.2, 0.9],
    [3.4, -87.6, 1.35],
    [7.0, -88.0, 1.25],
    [11.4, -89.0, 1.2],
    [-2.0, -88.6, 1.25],
    [4.2, -108.6, 0.9],
    [-3.2, -114.4, 0.95],
    [1.8, -121.4, 0.85],
    [-4.8, -131.2, 0.9],
    [6.4, -133.4, 0.95],
  ];
  rocks01.forEach(([x, z, s], i) => {
    if (lowDetail && i % 2 === 1) return;
    addRock("rock_moss_set_01", x, z, s, i % 5);
  });
  rocks02.forEach(([x, z, s], i) => {
    if (lowDetail && i % 2 === 1) return;
    addRock("rock_moss_set_02", x, z, s, i % 5);
  });
  // Cliff-top / pool-rim stones at absolute heights.
  addRock("rock_moss_set_01", 2.2, -90.8, 1.3, 2, 0.4, 8.0);
  addRock("rock_moss_set_02", 8.2, -90.9, 1.35, 3, 1.4, 8.1);
  addRock("rock_moss_set_01", 5.2, -90.4, 1.25, 4, 2.2, 8.3);
  // Stream-bank stones along the journal brook.
  for (let z = -94; z > -124; z -= 5.4) {
    addRock("rock_moss_set_02", streamX(z) + 2.2 + rng() * 0.8, z + rng() * 1.6, 0.65 + rng() * 0.55, Math.floor(rng() * 5));
  }

  const rootPlacements: Placement[] = [
    { x: 5.2, z: -3.0, scale: 2.3, rotY: 0.4, variant: 0 },
    { x: 4.0, z: -2.0, scale: 1.7, rotY: 2.1, variant: 1 },
    { x: 6.3, z: -1.6, scale: 1.5, rotY: 4.2, variant: 2 },
    { x: -4.6, z: -108.6, scale: 2.6, rotY: 0.9, variant: 1 },
    { x: -3.3, z: -109.8, scale: 2.0, rotY: 2.6, variant: 0 },
    { x: -5.9, z: -107.4, scale: 1.8, rotY: 4.9, variant: 2 },
    { x: 3.6, z: -43.3, scale: 1.8, rotY: 0.3, variant: 0 },
    { x: 9.4, z: -42.0, scale: 2.0, rotY: 3.3, variant: 2 },
    { x: -5.0, z: -27.4, scale: 1.6, rotY: 1.2, variant: 1 },
    { x: -4.8, z: -62.7, scale: 1.5, rotY: 2.4, variant: 0 },
    { x: 0.2, z: -133.2, scale: 1.8, rotY: 0.7, variant: 1 },
    { x: 3.9, z: -133.0, scale: 1.6, rotY: 3.8, variant: 2 },
    { x: -3.4, z: -110.6, scale: 1.4, rotY: 5.2, variant: 1 },
    { x: 2.0, z: -2.6, scale: 1.3, rotY: 1.8, variant: 2 },
  ];
  const logPlacements: Placement[] = [
    { x: -1.5, z: -59.8, y: groundH(-1.5, -59.8) + 0.16, scale: 2.4, rotY: 0.55, rotZ: 0.1 },
    { x: -0.7, z: -100.8, y: 0.42, scale: 3.1, rotY: 1.15, rotZ: 0.06 },
    { x: 5.4, z: -77.4, y: 0.28, scale: 2.8, rotY: -0.5, rotZ: 0.04 },
    { x: 8.8, z: -80.2, y: 0.22, scale: 2.2, rotY: 1.9, rotZ: 0.02 },
    { x: 12.2, z: -42.2, y: groundH(12.2, -42.2) + 0.12, scale: 2.2, rotY: 2.7 },
  ];

  /* --------------------------------------------------------------- loader */

  const addGltfPlants = async (spec: SpeciesSpec) => {
    const placements = scatter(spec);
    if (placements.length === 0) return;
    const gltf = await loadModel(spec.id);
    instanceGltf(gltf, placements, group, {
      anisotropy: anisot,
      ground: groundH,
      yOffset: spec.yOffset ?? -0.02,
      chunkFor,
      foliage: spec.foliage,
      alphaTest: 0.4,
      castShadow: spec.castShadow,
      receiveShadow: false,
      tint: 0xf2f5ea,
      wind: {
        uniforms: wind,
        height: spec.height,
        amp: spec.height * 0.12,
        flutter: spec.height * 0.03,
        key: `plant-${spec.id}`,
      },
    });
  };

  const addRocks = async (id: "rock_moss_set_01" | "rock_moss_set_02") => {
    const placements = rockPlacements[id];
    if (placements.length === 0) return;
    const gltf = await loadModel(id);
    instanceGltf(gltf, placements, group, {
      anisotropy: anisot,
      ground: groundH,
      yOffset: -0.16,
      chunkFor,
      foliage: false,
      castShadow: !lowDetail,
      receiveShadow: true,
      tint: 0xd8e0cc,
    });
  };

  const addRoots = async () => {
    const gltf = await loadModel("root_cluster_02");
    const list = rootPlacements.filter((_, i) => !lowDetail || i % 2 === 0);
    // Keep to the lighter variant meshes by limiting variants to the three used.
    instanceGltf(gltf, list, group, {
      anisotropy: anisot,
      ground: groundH,
      yOffset: -0.03,
      chunkFor,
      foliage: false,
      castShadow: !lowDetail,
      receiveShadow: true,
      tint: 0xc9d1b6,
    });
  };

  const addLogs = async () => {
    const gltf = await loadModel("dead_tree_trunk");
    const list = lowDetail ? logPlacements.slice(0, 3) : logPlacements;
    instanceGltf(gltf, list, group, {
      anisotropy: anisot,
      ground: groundH,
      chunkFor,
      foliage: false,
      castShadow: true,
      receiveShadow: true,
      tint: 0xa9b79a,
    });
  };

  /* ---------------------------------------------------------- ruins + cliff */

  const ruinMatCache = new Map<THREE.Material, THREE.MeshStandardMaterial>();

  const fixRuinMat = (srcMat: THREE.Material, anisotVal: number): THREE.MeshStandardMaterial => {
    let mat = ruinMatCache.get(srcMat);
    if (!mat) {
      const fixed = fixSolidMaterial(srcMat, anisotVal);
      fixed.color.multiply(new THREE.Color("#c4cab2"));
      fixed.roughness = Math.min(1, Math.max(0.82, fixed.roughness));
      fixed.envMapIntensity = 0.6;
      fixed.side = THREE.FrontSide;
      mat = fixed;
      ruinMatCache.set(srcMat, mat);
    }
    return mat;
  };

  /** Clones a fort module (a Group of PBR meshes) into a Group pivoted at its
   *  base centre, preserving every material/primitive of the piece. */
  const makeRuinPiece = (src: THREE.Object3D, anisotVal: number): THREE.Group => {
    src.updateWorldMatrix(true, true);
    const inv = new THREE.Matrix4().copy(src.matrixWorld).invert();
    const wrap = new THREE.Group();
    const box = new THREE.Box3();
    const parts: Array<{ geo: THREE.BufferGeometry; mat: THREE.Material }> = [];
    src.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const geo = mesh.geometry.clone();
      const local = new THREE.Matrix4().multiplyMatrices(inv, mesh.matrixWorld);
      geo.applyMatrix4(local);
      geo.computeBoundingBox();
      if (geo.boundingBox) box.union(geo.boundingBox);
      const srcMat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
      parts.push({ geo, mat: fixRuinMat(srcMat, anisotVal) });
    });
    const cx = (box.min.x + box.max.x) / 2;
    const cz = (box.min.z + box.max.z) / 2;
    for (const part of parts) {
      part.geo.translate(-cx, -box.min.y, -cz);
      part.geo.computeBoundingSphere();
      const mesh = new THREE.Mesh(part.geo, part.mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      wrap.add(mesh);
    }
    return wrap;
  };

  const buildRuins = async () => {
    const gltf = await loadModel("modular_fort_01");
    gltf.scene.updateMatrixWorld(true);
    const pick = (suffix: string): THREE.Object3D | null => findPiece(gltf, suffix);

    const place = (
      suffix: string,
      x: number,
      y: number,
      z: number,
      opts: {
        ry?: number;
        rx?: number;
        rz?: number;
        sx?: number;
        sy?: number;
        sz?: number;
      } = {},
    ): THREE.Group | null => {
      const src = pick(suffix);
      if (!src) return null;
      const g = new THREE.Group();
      const m = makeRuinPiece(src, anisot);
      g.add(m);
      g.position.set(x, y, z);
      g.rotation.set(opts.rx ?? 0, opts.ry ?? 0, opts.rz ?? 0, "YXZ");
      g.scale.set(opts.sx ?? 1, opts.sy ?? 1, opts.sz ?? 1);
      group.add(g);
      return g;
    };

    // ---- Archive facade set back on the right of the glade (trail stays
    // clear for the camera walk), angled toward the clearing.
    const arch = new THREE.Group();
    arch.position.set(9.6, groundH(9.6, -48.4) - 0.06, -48.4);
    arch.rotation.y = -0.3;
    group.add(arch);
    const addToArch = (suffix: string, x: number, y: number, z: number, opts: Parameters<typeof place>[4] = {}) => {
      const src = pick(suffix);
      if (!src) return;
      const g = new THREE.Group();
      g.add(makeRuinPiece(src, anisot));
      g.position.set(x, y, z);
      g.rotation.set(opts.rx ?? 0, opts.ry ?? 0, opts.rz ?? 0, "YXZ");
      g.scale.set(opts.sx ?? 1, opts.sy ?? 1, opts.sz ?? 1);
      arch.add(g);
    };
    // Main wall slab (wall runs along Z in the source -> rotate 90°).
    addToArch("wall_thin_straight_02", 0, 0, 0, { ry: Math.PI / 2, sx: 0.78, sy: 0.78, sz: 0.78 });
    // Right-hand tower block.
    addToArch("wall_thin_corner_02", 4.8, 0, 0.7, { sx: 0.76, sy: 0.84, sz: 0.76 });
    // Left broken wing wall, stepped forward.
    addToArch("wall_thin_straight_04", -5.9, 0, 0.4, { ry: Math.PI / 2 - 0.14, sx: 0.62, sy: 0.46, sz: 0.62 });
    // Low collapsed course in front of the wall base.
    addToArch("wall_thick_end_01", -3.0, 0, 2.35, { ry: 0.22, sx: 0.58, sy: 0.34, sz: 0.7 });
    addToArch("wall_thick_end_02", 3.55, 0, 2.05, { ry: -0.12, sx: 0.48, sy: 0.28, sz: 0.78 });
    // Doorway pilasters framing the inscription.
    addToArch("wall_thin_gate_01", 0.05, 0, 0.55, { sx: 0.84, sy: 0.68, sz: 0.22 });

    // Small sandstone plinth for the archive lantern, in the open glade.
    if (pbrStone) {
      const stoneMat = pbrMaterial(pbrStone, "#b6bfa5", 0.95);
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.96, 0.82), stoneMat);
      plinth.position.set(6.4, groundH(6.4, -44.2) + 0.48, -44.2);
      plinth.castShadow = true;
      plinth.receiveShadow = true;
      group.add(plinth);
    }

    // ---- Hidden Workshop overhang slab at (-4.6, 1.05, -62.5).
    const slabW = new THREE.Group();
    const slabSrc = pick("wall_thin_straight_04");
    if (slabSrc) {
      const slabPiece = makeRuinPiece(slabSrc, anisot);
      // Pivot is at the base centre; rotating the tall wall to lie along X
      // needs a half-length shift so it stays centred over the grotto.
      slabPiece.rotation.z = Math.PI / 2;
      slabPiece.position.x = 4.305;
      slabW.add(slabPiece);
      slabW.position.set(-8.5, 1.32, -62.8);
      slabW.rotation.set(-0.08, 0.2, 0.08, "YXZ");
      slabW.scale.set(0.62, 0.22, 0.46);
      group.add(slabW);
    }
    place("wall_thick_end_01", -9.7, 0.1, -64.3, { ry: 0.5, sx: 0.68, sy: 0.52, sz: 0.62 });
    place("wall_thick_end_02", -7.5, 0.08, -64.8, { ry: -0.4, sx: 0.55, sy: 0.34, sz: 0.62 });
    // Small sandstone plinth for the workshop lantern.
    if (pbrStone) {
      const stoneMat = pbrMaterial(pbrStone, "#b6bfa5", 0.95);
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.78, 1.0, 0.78), stoneMat);
      plinth.position.set(-8.1, groundH(-8.1, -61.7) + 0.5, -61.7);
      plinth.castShadow = true;
      plinth.receiveShadow = true;
      group.add(plinth);
    }

    // ---- Sanctuary gateway at GATE.
    const gate = new THREE.Group();
    gate.position.set(GATE.x, groundH(GATE.x, GATE.z) - 0.05, GATE.z);
    group.add(gate);
    const addToGate = (suffix: string, x: number, y: number, z: number, opts: Parameters<typeof place>[4] = {}) => {
      const src = pick(suffix);
      if (!src) return;
      const g = new THREE.Group();
      g.add(makeRuinPiece(src, anisot));
      g.position.set(x, y, z);
      g.rotation.set(opts.rx ?? 0, opts.ry ?? 0, opts.rz ?? 0, "YXZ");
      g.scale.set(opts.sx ?? 1, opts.sy ?? 1, opts.sz ?? 1);
      gate.add(g);
    };
    // Pillars (wall thin straight 03: 2.55 × 7.79 × 7.41).
    addToGate("wall_thin_straight_03", -2.45, 0, 0, { sx: 0.78, sy: 0.7, sz: 0.4 });
    addToGate("wall_thin_straight_03", 2.45, 0, 0, { sx: 0.78, sy: 0.7, sz: 0.4 });
    // Lintel across the top (8.61 long after Z rotation).
    const lintel = new THREE.Group();
    const lintelSrc = pick("wall_thin_straight_04");
    if (lintelSrc) {
      const m = makeRuinPiece(lintelSrc, anisot);
      m.rotation.z = Math.PI / 2;
      m.position.x = 4.305;
      lintel.add(m);
      lintel.position.set(0, 5.46, 0);
      lintel.scale.set(0.98, 0.26, 0.34);
      gate.add(lintel);
    }
    // Threshold steps.
    if (pbrStone) {
      const stoneMat = pbrMaterial(pbrStone, "#b1b99e", 0.95);
      const step1 = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.2, 1.15), stoneMat);
      step1.position.set(0, 0.12, 2.15);
      step1.castShadow = true;
      step1.receiveShadow = true;
      gate.add(step1);
      const step2 = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.18, 0.9), stoneMat);
      step2.position.set(0, 0.02, 2.92);
      step2.receiveShadow = true;
      gate.add(step2);
      // Lantern corbels on the pillar fronts.
      for (const sx of [-1, 1]) {
        const corbel = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.18, 0.56), stoneMat);
        corbel.position.set(sx * 2.45, 3.02, 1.55);
        corbel.castShadow = true;
        gate.add(corbel);
      }
    }
  };

  let pbrStone: PBRSet | null = null;

  // Workshop roots / hanging lantern anchor.
  /* ---------------------------------------------------------------- lanterns */

  const glowTex = makeSoftTexture(128, (ctx, s) => {
    const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    g.addColorStop(0, "rgba(255,213,150,0.95)");
    g.addColorStop(0.28, "rgba(255,170,86,0.45)");
    g.addColorStop(0.65, "rgba(255,140,60,0.1)");
    g.addColorStop(1, "rgba(255,140,60,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
  });

  interface Lantern {
    light: THREE.PointLight;
    glow: THREE.Sprite;
    flame: THREE.Mesh[];
    base: number;
    phase: number;
  }
  const lanterns: Lantern[] = [];

  const addLanterns = async () => {
    const gltf = await loadModel("brass_diya_lantern");
    gltf.scene.updateMatrixWorld(true);
    const gateBase = groundH(GATE.x, GATE.z) - 0.05;
    const spots: Array<{ x: number; y: number; z: number; scale: number; light: number }> = [
      { x: 6.4, y: groundH(6.4, -44.2) + 0.97, z: -44.2, scale: 2.3, light: 26 },
      { x: -8.1, y: groundH(-8.1, -61.7) + 1.0, z: -61.7, scale: 2.1, light: 24 },
      { x: GATE.x - 2.45, y: gateBase + 3.1, z: GATE.z + 1.55, scale: 2.6, light: 34 },
      { x: GATE.x + 2.45, y: gateBase + 3.1, z: GATE.z + 1.55, scale: 2.6, light: 34 },
    ];
    // Soft warm fill so the archive doorway and pilasters read at distance.
    const archFill = new THREE.PointLight(0xffb86a, 18, 14, 2);
    archFill.position.set(8.7, 2.2, -46.2);
    group.add(archFill);

    // Base offset: lantern visual base sits ~0.22 below local origin.
    for (let i = 0; i < spots.length; i++) {
      const spot = spots[i];
      const holder = new THREE.Group();
      const model = gltf.scene.clone(true);
      const flames: THREE.Mesh[] = [];
      const glassMats: THREE.Material[] = [];
      model.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        const name = (mesh.material as THREE.Material)?.name ?? "";
        if (name.includes("flame")) {
          mesh.material = new THREE.MeshBasicMaterial({
            color: 0xffd08a,
            transparent: true,
            opacity: 0.95,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            toneMapped: false,
          });
          flames.push(mesh);
        } else if (name.includes("glass")) {
          const gm = new THREE.MeshStandardMaterial({
            color: 0xffd9a6,
            roughness: 0.18,
            metalness: 0,
            transparent: true,
            opacity: 0.34,
            emissive: new THREE.Color("#ff9b45"),
            emissiveIntensity: 0.85,
            depthWrite: false,
          });
          glassMats.push(gm);
          mesh.material = gm;
        } else {
          const fixed = fixSolidMaterial(mesh.material as THREE.Material, anisot);
          fixed.color.multiply(new THREE.Color("#f0d9a8"));
          fixed.metalness = 0.55;
          fixed.roughness = 0.42;
          mesh.material = fixed;
        }
        mesh.castShadow = false;
        mesh.receiveShadow = false;
        mesh.frustumCulled = false;
      });
      holder.add(model);
      holder.position.set(spot.x, spot.y + 0.22 * spot.scale, spot.z);
      holder.scale.setScalar(spot.scale);
      group.add(holder);

      const light = new THREE.PointLight(0xffb463, spot.light, 11, 2);
      light.position.set(spot.x, spot.y + 0.55, spot.z + 0.12);
      group.add(light);

      const glow = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: glowTex,
          color: 0xffc27a,
          transparent: true,
          opacity: 0.5,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      glow.position.set(spot.x, spot.y + 0.6, spot.z + 0.12);
      glow.scale.setScalar(1.85);
      glow.renderOrder = 5;
      group.add(glow);

      lanterns.push({
        light,
        glow,
        flame: flames,
        base: spot.light,
        phase: i * 1.7 + 0.4,
      });
      void glassMats;
    }
  };

  /* ------------------------------------------------------------ run loads */

  const assignBark = (bark: PBRSet) => {
    barkMat.map = bark.map;
    barkMat.normalMap = bark.nor;
    if (bark.arm) barkMat.roughnessMap = bark.arm;
    barkMat.needsUpdate = true;
  };

  const ready = (async () => {
    const [bark] = await Promise.all([
      loadPBR("bark_brown_02", anisot).catch(() => null),
      buildCards().catch(() => undefined),
    ]);
    if (bark) assignBark(bark);
  })();

  // Auxiliary texture sets (rock/moss PBR for plinths & overhang cliff).
  const auxPromise = (async () => {
    const [, stone] = await Promise.all([
      loadPBR("cliff_side", anisot).catch(() => null),
      loadPBR("mossy_sandstone", anisot).catch(() => null),
    ]);
    pbrStone = stone;
  })();

  const loaded = (async () => {
    await auxPromise;
    const tasks: Array<Promise<unknown>> = [
      Promise.all(species.map((s) => addGltfPlants(s))),
      addRocks("rock_moss_set_01").then(() => addRocks("rock_moss_set_02")),
      addRoots().then(() => addLogs()),
      buildRuins(),
      addLanterns(),
    ];
    await Promise.allSettled(tasks.map((t) => Promise.resolve(t).catch(() => undefined)));
  })();

  const setViewZ = (camZ: number, viewAhead = VIEW_AHEAD) => {
    const ahead = Math.min(96, Math.max(40, viewAhead));
    for (const entry of chunkMap.values()) {
      const visible = entry.zMax >= camZ - ahead && entry.zMin <= camZ + VIEW_BEHIND;
      if (entry.group.visible !== visible) entry.group.visible = visible;
    }
  };

  const showAllChunks = (on: boolean) => {
    if (on) {
      for (const entry of chunkMap.values()) entry.group.visible = true;
    }
  };

  const update = (t: number) => {
    for (const l of lanterns) {
      const a = 0.86 + 0.09 * Math.sin(t * 7.3 + l.phase) + 0.05 * Math.sin(t * 13.1 + l.phase * 2.1);
      l.light.intensity = l.base * a;
      const gs = 1.85 * (0.94 + 0.08 * a);
      l.glow.scale.setScalar(gs);
      l.glow.material.opacity = 0.46 * a;
    }
  };

  const dispose = () => {
    for (const g of Object.values(trunkGeos)) g.dispose();
    cardGeometry.dispose();
    cardGeometryCentered.dispose();
    glowTex.dispose();
    // Instanced meshes / materials dispose via renderer-level traversal in world.
    void rng;
    void createContactShadowMaterial;
  };

  return { group, ready, loaded, update, setViewZ, showAllChunks, dispose };
}
