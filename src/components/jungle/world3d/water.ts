import * as THREE from "three";
import { makeRng } from "./assets";
import { FALLS, POOL, streamX } from "./config";
import { makePuffTexture } from "./environment";
import {
  createSprayMaterial,
  createWaterfallMaterial,
  createWaterSurfaceMaterial,
} from "./shaders";

export interface WaterHandles {
  group: THREE.Group;
  update: (t: number) => void;
  setAtmosphere: (fog: THREE.Color, density: number) => void;
  /** Temporary mist/foam swell (mist-surge / water-spirit events). 0..1. */
  surge: (strength: number) => void;
  setFoam: (strength: number) => void;
  setPxScale: (px: number) => void;
  dispose: () => void;
}

interface FallSpec {
  width: number;
  speed: number;
  seed: number;
  opacity: number;
  tint: string;
  highlight: string;
  bulge: number;
}

/* Curved ribbon: uv.y = 0 at the lip, 1 at the pool. */
function makeFallRibbon(spec: FallSpec, height: number): THREE.BufferGeometry {
  const segW = 6;
  const segH = 20;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  for (let j = 0; j <= segH; j++) {
    const t = j / segH;
    const y = -t * height;
    const w =
      spec.width *
      (1 + 0.14 * t + 0.055 * Math.sin(t * 5.4 + spec.seed * 2.1));
    for (let i = 0; i <= segW; i++) {
      const u = i / segW;
      const x = (u - 0.5) * w;
      const z =
        spec.bulge * (0.14 * t + 0.86 * t * t) +
        0.09 * Math.sin(t * 3.4 + spec.seed) * (1 - t * 0.35);
      positions.push(x, y, z);
      uvs.push(u, t);
    }
  }
  for (let j = 0; j < segH; j++) {
    for (let i = 0; i < segW; i++) {
      const a = j * (segW + 1) + i;
      const b = a + 1;
      const c = a + segW + 1;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeBoundingSphere();
  return geo;
}

/* Stream ribbon winding down the journal grove. */
function makeStreamRibbon(): THREE.BufferGeometry {
  const zStart = -90.4;
  const zEnd = -126.5;
  const segs = 52;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  for (let j = 0; j <= segs; j++) {
    const t = j / segs;
    const z = zStart + (zEnd - zStart) * t;
    const cx = streamX(z);
    const half =
      1.28 -
      0.24 * Math.sin(t * Math.PI) -
      0.18 * t +
      0.1 * Math.sin(t * 7.3 + 0.4);
    const y = -0.03 + 0.012 * Math.sin(t * 9 + 1.2);
    positions.push(cx - half, y, z, cx + half, y, z);
    uvs.push(0, t, 1, t);
  }
  for (let j = 0; j < segs; j++) {
    const a = j * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    indices.push(a, c, b, b, c, d);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeBoundingSphere();
  return geo;
}

interface MistSeed {
  base: THREE.Vector3;
  drift: THREE.Vector3;
  phase: number;
  baseScale: number;
  baseOpacity: number;
  speed: number;
}

/* =================================================================== build */

export function buildWater(scene: THREE.Scene, mobile: boolean): WaterHandles {
  const group = new THREE.Group();
  group.name = "water";
  scene.add(group);

  const rng = makeRng(7331);

  /* ------------------------------------------------------- waterfall streams */

  const fallSpecs: FallSpec[] = [
    {
      width: FALLS.widths[0],
      speed: 0.92,
      seed: 1.37,
      opacity: 0.9,
      tint: "#9fc4bf",
      highlight: "#fff0cf",
      bulge: 1.5,
    },
    {
      width: FALLS.widths[1],
      speed: 1.12,
      seed: 2.83,
      opacity: 0.87,
      tint: "#a9cbc6",
      highlight: "#fff3d4",
      bulge: 1.35,
    },
    {
      width: FALLS.widths[2],
      speed: 1.28,
      seed: 4.19,
      opacity: 0.96,
      tint: "#b6d4cf",
      highlight: "#fff6dc",
      bulge: 1.15,
    },
    {
      width: FALLS.widths[3],
      speed: 0.84,
      seed: 5.61,
      opacity: 0.86,
      tint: "#9abdb9",
      highlight: "#ffefcc",
      bulge: 1.45,
    },
  ];
  const fallHeight = FALLS.topY - FALLS.poolY + 0.32;
  const fallMats: THREE.ShaderMaterial[] = [];
  const fallGeos: THREE.BufferGeometry[] = [];
  fallSpecs.forEach((spec, i) => {
    const geo = makeFallRibbon(spec, fallHeight);
    const mat = createWaterfallMaterial({
      seed: spec.seed,
      speed: spec.speed,
      tint: new THREE.Color(spec.tint),
      highlight: new THREE.Color(spec.highlight),
      opacity: spec.opacity,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(FALLS.xs[i], FALLS.topY, FALLS.z + (i === 2 ? 0.18 : 0));
    mesh.renderOrder = 2;
    mesh.frustumCulled = false;
    group.add(mesh);
    fallMats.push(mat);
    fallGeos.push(geo);
  });

  // Thin spray sheet at the lip to soften the hard top edge.
  const lipMat = createWaterfallMaterial({
    seed: 8.2,
    speed: 1.6,
    tint: new THREE.Color("#cfe3de"),
    highlight: new THREE.Color("#fff6e2"),
    opacity: 0.26,
  });
  const lipGeo = new THREE.PlaneGeometry(FALLS.widths[2] * 1.9, 1.1, 8, 1);
  const lipMesh = new THREE.Mesh(lipGeo, lipMat);
  lipMesh.position.set(
    (FALLS.xs[1] + FALLS.xs[2]) / 2,
    FALLS.topY - 0.2,
    FALLS.z + 0.34,
  );
  lipMesh.renderOrder = 2;
  group.add(lipMesh);

  /* ------------------------------------------------------------- pool surface */

  const poolGeo = new THREE.CircleGeometry(1, 64);
  poolGeo.rotateX(-Math.PI / 2);
  const poolMat = createWaterSurfaceMaterial({
    shape: "pool",
    fallsX: FALLS.xs,
    fallsW: FALLS.widths,
  });
  const pool = new THREE.Mesh(poolGeo, poolMat);
  pool.position.set(POOL.x, POOL.y, POOL.z);
  pool.scale.set(POOL.rx * 1.04, 1, POOL.rz * 1.04);
  pool.renderOrder = 1;
  pool.name = "pool";
  group.add(pool);

  /* ------------------------------------------------------------ stream surface */

  const streamGeo = makeStreamRibbon();
  const streamMat = createWaterSurfaceMaterial({ shape: "stream" });
  const stream = new THREE.Mesh(streamGeo, streamMat);
  stream.renderOrder = 1;
  stream.name = "stream";
  group.add(stream);

  /* --------------------------------------------------------------------- mist */

  const puffTex = makePuffTexture();
  const mistCount = mobile ? 8 : 13;
  const mists: Array<{ sprite: THREE.Sprite; seed: MistSeed; material: THREE.SpriteMaterial }> =
    [];
  for (let i = 0; i < mistCount; i++) {
    const nearImpact = i < Math.ceil(mistCount * 0.62);
    const streamIndex = i % 4;
    const x = nearImpact
      ? FALLS.xs[streamIndex] + (rng() - 0.5) * (FALLS.widths[streamIndex] + 1.2)
      : 1.8 + rng() * 7.4;
    const z = nearImpact ? -87.9 + rng() * 1.7 : -85.2 + rng() * 4.2;
    const y = (nearImpact ? 0.55 : 0.38) + rng() * (nearImpact ? 1.55 : 0.75);
    const material = new THREE.SpriteMaterial({
      map: puffTex,
      color: 0xe8f2ec,
      transparent: true,
      opacity: 0.09,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });
    const sprite = new THREE.Sprite(material);
    const baseScale = nearImpact ? 3.2 + rng() * 2.2 : 4.2 + rng() * 2.4;
    sprite.position.set(x, y, z);
    sprite.scale.setScalar(baseScale);
    sprite.renderOrder = 4;
    group.add(sprite);
    const seed: MistSeed = {
      base: new THREE.Vector3(x, y, z),
      drift: new THREE.Vector3(0.5 + rng() * 0.9, 0.22 + rng() * 0.32, 0.3 + rng() * 0.6),
      phase: rng() * Math.PI * 2,
      baseScale,
      baseOpacity: nearImpact ? 0.12 + rng() * 0.062 : 0.072 + rng() * 0.04,
      speed: 0.55 + rng() * 0.55,
    };
    mists.push({ sprite, seed, material });
  }

  /* -------------------------------------------------------------- spray points */

  const sprayCount = mobile ? 140 : 260;
  const sprayBase = new Float32Array(sprayCount * 3);
  const sprayVel = new Float32Array(sprayCount * 3);
  const spraySeed = new Float32Array(sprayCount * 2);
  for (let i = 0; i < sprayCount; i++) {
    const r = rng();
    const stream = r < 0.12 ? 0 : r < 0.24 ? 1 : r < 0.82 ? 2 : 3;
    const w = FALLS.widths[stream];
    sprayBase[i * 3] = FALLS.xs[stream] + (rng() - 0.5) * w * 0.95;
    sprayBase[i * 3 + 1] = POOL.y + 0.08 + rng() * 0.34;
    sprayBase[i * 3 + 2] = -88.22 + (rng() - 0.5) * 0.85;
    sprayVel[i * 3] = (rng() - 0.5) * 1.5;
    sprayVel[i * 3 + 1] = 1.0 + rng() * 2.3;
    sprayVel[i * 3 + 2] = 0.35 + rng() * 1.7;
    spraySeed[i * 2] = rng();
    spraySeed[i * 2 + 1] = rng();
  }
  const sprayGeo = new THREE.BufferGeometry();
  sprayGeo.setAttribute("position", new THREE.BufferAttribute(sprayBase.slice(), 3));
  sprayGeo.setAttribute("aBase", new THREE.BufferAttribute(sprayBase, 3));
  sprayGeo.setAttribute("aVel", new THREE.BufferAttribute(sprayVel, 3));
  sprayGeo.setAttribute("aSeed", new THREE.BufferAttribute(spraySeed, 2));
  const sprayMat = createSprayMaterial(1200);
  const spray = new THREE.Points(sprayGeo, sprayMat);
  spray.frustumCulled = false;
  spray.renderOrder = 5;
  group.add(spray);

  /* ------------------------------------------------------------- state + API */

  const fogColor = new THREE.Color("#1a3833");
  let fogDensity = 0.022;
  let surgeLevel = 0;
  let surgeTarget = 0;
  let foamBase = 1;

  const applyAtmosphere = () => {
    for (const mat of [...fallMats, lipMat]) {
      mat.uniforms.uFogColor.value.copy(fogColor);
      mat.uniforms.uFogDensity.value = fogDensity;
    }
    for (const mat of [poolMat, streamMat]) {
      mat.uniforms.uFogColor.value.copy(fogColor);
      mat.uniforms.uFogDensity.value = fogDensity;
    }
    const foam = foamBase * (1 + surgeLevel * 1.25);
    poolMat.uniforms.uFoamStrength.value = foam;
    sprayMat.uniforms.uEnergy.value = 0.72 + surgeLevel * 0.5;
  };

  const update = (t: number) => {
    // Surges decay smoothly back to the resting falls.
    surgeLevel += (surgeTarget - surgeLevel) * 0.04;
    surgeTarget *= 0.9975;

    for (const mat of fallMats) mat.uniforms.uTime.value = t;
    lipMat.uniforms.uTime.value = t;
    poolMat.uniforms.uTime.value = t;
    streamMat.uniforms.uTime.value = t;
    sprayMat.uniforms.uTime.value = t;

    // Lip sheet breathes with the plume.
    lipMat.uniforms.uOpacity.value = 0.22 + 0.06 * Math.sin(t * 1.7) + surgeLevel * 0.16;

    const swell = 1 + surgeLevel * 1.35;
    for (const m of mists) {
      const s = m.seed;
      const ph = s.phase;
      m.sprite.position.set(
        s.base.x + Math.sin(t * 0.14 + ph) * s.drift.x,
        s.base.y + Math.sin(t * 0.23 * s.speed + ph * 1.9) * s.drift.y,
        s.base.z + Math.cos(t * 0.11 + ph * 0.7) * s.drift.z,
      );
      const scale = s.baseScale * (0.92 + 0.14 * Math.sin(t * 0.21 + ph * 2.3)) * swell;
      m.sprite.scale.setScalar(scale);
      m.material.opacity =
        s.baseOpacity *
        (0.72 + 0.28 * Math.sin(t * 0.33 * s.speed + ph)) *
        (1 + surgeLevel * 1.8) *
        (1 / swell);
      m.material.rotation = ph * 0.3 + t * 0.02 * s.speed;
    }
  };

  applyAtmosphere();

  const setAtmosphere = (fog: THREE.Color, density: number) => {
    fogColor.copy(fog);
    fogDensity = density;
    applyAtmosphere();
  };

  const dispose = () => {
    for (const geo of fallGeos) geo.dispose();
    for (const mat of fallMats) mat.dispose();
    lipGeo.dispose();
    lipMat.dispose();
    poolGeo.dispose();
    poolMat.dispose();
    streamGeo.dispose();
    streamMat.dispose();
    puffTex.dispose();
    for (const m of mists) m.material.dispose();
    sprayGeo.dispose();
    sprayMat.dispose();
  };

  return {
    group,
    update,
    setAtmosphere,
    surge: (strength: number) => {
      surgeTarget = Math.max(surgeTarget, THREE.MathUtils.clamp(strength, 0.2, 1));
    },
    setFoam: (strength: number) => {
      foamBase = THREE.MathUtils.clamp(strength, 0, 2);
      applyAtmosphere();
    },
    setPxScale: (px: number) => {
      sprayMat.uniforms.uPx.value = px * 2.4;
    },
    dispose,
  };
}
