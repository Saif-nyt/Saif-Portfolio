import * as THREE from "three";
import { loadHDR, loadPBR, makeSoftTexture } from "./assets";
import {
  CLIFF,
  FALLS,
  POOL,
  STATIONS,
  SUN_DIR,
  groundH,
  inWater,
  streamX,
  trailX,
} from "./config";
import { createMotesMaterial, createShaftMaterial, createSkyMaterial } from "./shaders";

export interface EnvironmentHandles {
  sky: THREE.Mesh;
  skyMat: THREE.ShaderMaterial;
  sun: THREE.DirectionalLight;
  hemi: THREE.HemisphereLight;
  terrain: THREE.Mesh;
  terrainMat: THREE.MeshStandardMaterial;
  cliff: THREE.Mesh;
  cliffMat: THREE.MeshStandardMaterial;
  shafts: THREE.Mesh[];
  dustMat: THREE.ShaderMaterial;
  dust: THREE.Points;
  applyTextures: () => Promise<void>;
  setDustScale: (px: number) => void;
}

function rand(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function smoothstep(a: number, b: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/* ------------------------------------------------------------------ terrain */

function terrainColor(x: number, z: number, out: THREE.Color): void {
  const dTrail = Math.abs(x - trailX(z));
  const trail = 1 - smoothstep(0.8, 2.5, dTrail);
  const noise =
    0.8 +
    0.12 * Math.sin(x * 0.37 + z * 0.21) +
    0.08 * Math.sin(x * 1.13 - z * 0.41 + 1.7);

  // Moss & forest floor vs. the worn earth ribbon of the walking trail.
  let r = 0.25 + trail * 0.17;
  let g = 0.36 + trail * 0.02;
  let b = 0.21 + trail * 0.07;

  // Damp, darker ground around water.
  if (inWater(x, z, 1.35)) {
    r *= 0.56;
    g *= 0.64;
    b *= 0.64;
  }
  out.setRGB(r * noise, g * noise, b * noise);
}

function buildTerrainGeometry(mobile: boolean): THREE.BufferGeometry {
  const segX = mobile ? 56 : 88;
  const segZ = mobile ? 112 : 176;
  const width = 86;
  const depth = 204;
  const centerZ = -66;
  const geo = new THREE.PlaneGeometry(width, depth, segX, segZ);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i) + centerZ;
    pos.setZ(i, z);
    pos.setY(i, groundH(x, z));
    terrainColor(x, z, c);
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
    uv.setXY(i, uv.getX(i) * 15, uv.getY(i) * 36);
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

/* -------------------------------------------------------------------- cliff */

function cliffDisplace(x: number, y: number): number {
  return (
    Math.sin(x * 0.52 + y * 0.19) * 0.72 +
    Math.sin(x * 1.27 - y * 0.58 + 1.7) * 0.42 +
    Math.sin(x * 2.6 + y * 1.5 + 0.4) * 0.2 +
    Math.sin(y * 0.42 + 2.1) * 0.55
  );
}

function buildCliff(mobile: boolean): {
  mesh: THREE.Mesh;
  material: THREE.MeshStandardMaterial;
} {
  const geo = new THREE.PlaneGeometry(
    CLIFF.width,
    CLIFF.height,
    mobile ? 32 : 52,
    mobile ? 22 : 34,
  );
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const ho = y / CLIFF.height + 0.5; // 0 base .. 1 crest
    pos.setZ(i, cliffDisplace(x, y) + (1 - Math.abs(x) / (CLIFF.width * 0.5)) * 0.45);
    uv.setXY(i, uv.getX(i) * 3.2, uv.getY(i) * 2.1);
    const moss = smoothstep(0.58, 0.95, ho) * 0.55 + smoothstep(0.4, 0.75, Math.abs(x) / 9) * 0.25;
    const shade = 0.62 + ho * 0.38;
    colors[i * 3] = shade * (1 - moss * 0.3);
    colors[i * 3 + 1] = shade * (0.98 + moss * 0.18);
    colors[i * 3 + 2] = shade * (0.9 - moss * 0.12);
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const material = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.95,
    metalness: 0,
    side: THREE.FrontSide,
  });
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.set(CLIFF.x, CLIFF.baseY + CLIFF.height / 2, CLIFF.z);
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  mesh.name = "cliff";
  return { mesh, material };
}

/* --------------------------------------------------------------- lightshafts */

function buildShafts(mobile: boolean): { meshes: THREE.Mesh[]; materials: THREE.ShaderMaterial[] } {
  const meshes: THREE.Mesh[] = [];
  const materials: THREE.ShaderMaterial[] = [];
  const geo = new THREE.PlaneGeometry(1, 1);
  const warm = new THREE.Color("#ffe6c2");
  const perStation = mobile ? 1 : 2;
  STATIONS.forEach((station, si) => {
    const fx = station.focus[0];
    const fz = station.focus[2];
    for (let k = 0; k < perStation; k++) {
      const r = rand(9100 + si * 31 + k * 7);
      const dx = (k === 0 ? -5.4 : 4.2) + (r() - 0.5) * 2.4;
      const dz = 6.2 - k * 9.5 + (r() - 0.5) * 2;
      const w = (k === 0 ? 5.4 : 4.2) + r() * 1.6;
      const h = 13 + r() * 4.5;
      const x = fx + dx;
      const z = fz + dz;
      const mat = createShaftMaterial(warm, 1.3 + r() * 4, si === 4 ? 0.095 : 0.075);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.scale.set(w, h, 1);
      mesh.position.set(x, groundH(x, z) + h * 0.46, z);
      mesh.rotation.z = 0.3 + (r() - 0.5) * 0.08;
      mesh.renderOrder = 3;
      mesh.frustumCulled = true;
      materials.push(mat);
      meshes.push(mesh);
    }
  });
  return { meshes, materials };
}

/* --------------------------------------------------------------- dust motes */

function buildDust(mobile: boolean, pxScale: number): {
  points: THREE.Points;
  material: THREE.ShaderMaterial;
} {
  const count = mobile ? 72 : 170;
  const r = rand(5521);
  const base = new Float32Array(count * 3);
  const seed = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    const z = 10 - r() * 152;
    const cx = trailX(z);
    const x = cx + (r() - 0.5) * 15;
    const y = groundH(x, z) + 0.4 + r() * 6.4;
    base[i * 3] = x;
    base[i * 3 + 1] = y;
    base[i * 3 + 2] = z;
    seed[i * 4] = r();
    seed[i * 4 + 1] = 0.14 + r() * 0.26;
    seed[i * 4 + 2] = 0.5 + r() * 1.5;
    seed[i * 4 + 3] = 1.4 + r() * 2.4;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(base.slice(), 3));
  geo.setAttribute("aBase", new THREE.BufferAttribute(base, 3));
  geo.setAttribute("aSeed", new THREE.BufferAttribute(seed, 4));
  const material = createMotesMaterial({
    color: new THREE.Color("#ffe9c8"),
    pxScale,
    drift: 0.38,
    blink: 0.55,
    baseAlpha: 0.55,
    energy: 0.42,
  });
  const points = new THREE.Points(geo, material);
  points.frustumCulled = false;
  points.renderOrder = 4;
  return { points, material };
}

/* ---------------------------------------------------------------- assemble */

export function buildEnvironment(
  scene: THREE.Scene,
  mobile: boolean,
  pxScale: number,
): EnvironmentHandles {
  scene.background = new THREE.Color("#10251e");
  scene.fog = new THREE.FogExp2("#10251e", 0.03);

  // Sky dome.
  const skyMat = createSkyMaterial();
  const sky = new THREE.Mesh(new THREE.SphereGeometry(150, 24, 16), skyMat);
  sky.frustumCulled = false;
  sky.renderOrder = -10;
  scene.add(sky);

  // Lights.
  const hemi = new THREE.HemisphereLight(0xa4c8b2, 0x1a2814, 0.62);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xffe0b4, 2.3);
  sun.castShadow = true;
  const size = mobile ? 1024 : 2048;
  sun.shadow.mapSize.set(size, size);
  sun.shadow.camera.left = -26;
  sun.shadow.camera.right = 26;
  sun.shadow.camera.top = 26;
  sun.shadow.camera.bottom = -26;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 110;
  sun.shadow.bias = -0.0009;
  sun.shadow.normalBias = 0.05;
  sun.shadow.radius = 2.4;
  scene.add(sun);
  scene.add(sun.target);
  const focus = new THREE.Vector3(...STATIONS[0].focus);
  sun.position.copy(focus).addScaledVector(SUN_DIR, 42);
  sun.target.position.copy(focus);

  // Terrain.
  const terrainMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.96,
    metalness: 0,
  });
  const terrain = new THREE.Mesh(buildTerrainGeometry(mobile), terrainMat);
  terrain.receiveShadow = true;
  terrain.name = "terrain";
  scene.add(terrain);

  // Cliff face behind the waterfall.
  const cliffBuild = buildCliff(mobile);
  cliffBuild.mesh.receiveShadow = true;
  cliffBuild.mesh.castShadow = true;
  scene.add(cliffBuild.mesh);

  // Light shafts.
  const shaftsBuild = buildShafts(mobile);
  for (const mesh of shaftsBuild.meshes) scene.add(mesh);

  // Dust motes.
  const dustBuild = buildDust(mobile, pxScale);
  scene.add(dustBuild.points);

  const applyTextures = async () => {
    const [ground, cliffTex] = await Promise.all([
      loadPBR("forest_ground_04"),
      loadPBR("cliff_side"),
    ]);
    terrainMat.map = ground.map;
    terrainMat.normalMap = ground.nor;
    if (ground.arm) terrainMat.roughnessMap = ground.arm;
    terrainMat.roughness = 1;
    terrainMat.normalScale.set(1.05, 1.05);
    terrainMat.needsUpdate = true;

    cliffBuild.material.map = cliffTex.map;
    cliffBuild.material.normalMap = cliffTex.nor;
    if (cliffTex.arm) cliffBuild.material.roughnessMap = cliffTex.arm;
    cliffBuild.material.roughness = 1;
    cliffBuild.material.normalScale.set(1.25, 1.25);
    cliffBuild.material.needsUpdate = true;
  };

  return {
    sky,
    skyMat,
    sun,
    hemi,
    terrain,
    terrainMat,
    cliff: cliffBuild.mesh,
    cliffMat: cliffBuild.material,
    shafts: shaftsBuild.meshes,
    dustMat: dustBuild.material,
    dust: dustBuild.points,
    applyTextures,
    setDustScale: (px: number) => {
      dustBuild.material.uniforms.uPx.value = px;
    },
  };
}

/** Loads the HDRI and bakes it into a PMREM environment map (best-effort). */
export async function applyEnvironmentLighting(
  scene: THREE.Scene,
  renderer: THREE.WebGLRenderer,
): Promise<void> {
  const hdr = await loadHDR("/environment/forest3d/hdri/forest_slope_1k.hdr");
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envRT = pmrem.fromEquirectangular(hdr);
  scene.environment = envRT.texture;
  scene.environmentIntensity = 0.5;
  hdr.dispose();
  pmrem.dispose();
}

/** Soft radial puff used by mist sprites (exported for the water module). */
export function makePuffTexture(): THREE.CanvasTexture {
  return makeSoftTexture(128, (ctx, s) => {
    const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    g.addColorStop(0, "rgba(255,255,255,0.55)");
    g.addColorStop(0.4, "rgba(255,255,255,0.24)");
    g.addColorStop(0.75, "rgba(255,255,255,0.07)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
  });
}

/** Soft dark blob used for contact shadows (guardian etc.). */
export function makeShadowBlobTexture(): THREE.CanvasTexture {
  return makeSoftTexture(128, (ctx, s) => {
    const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    g.addColorStop(0, "rgba(0,0,0,0.85)");
    g.addColorStop(0.5, "rgba(0,0,0,0.42)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
  });
}

export const WORLD_LANDMARKS = {
  FALLS,
  POOL,
  STREAM_X: streamX,
} as const;
