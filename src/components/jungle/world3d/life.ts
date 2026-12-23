import * as THREE from "three";
import { fixSolidMaterial, loadModel, loadTexture, makeRng, makeSoftTexture } from "./assets";
import { groundH, trailX } from "./config";
import { createMotesMaterial } from "./shaders";
import type { JourneySceneId } from "../forestScenes";

export interface LifeHandles {
  group: THREE.Group;
  /** GLTF models (rat) + bird cut-outs settled. */
  loaded: Promise<void>;
  update: (t: number) => void;
  setAtmosphere: (fog: THREE.Color, density: number) => void;
  react: (type: string, scene: JourneySceneId, strength?: number) => void;
  setPxScale: (px: number) => void;
  dispose: () => void;
}

const SCENE_INDEX: Record<JourneySceneId, number> = {
  entrance: 0,
  clearing: 1,
  archive: 2,
  workshop: 3,
  waterfall: 4,
  journal: 5,
  sanctuary: 6,
};

/* ------------------------------------------------------------ wing textures */

function makeWingTexture(): THREE.CanvasTexture {
  return makeSoftTexture(64, (ctx, s) => {
    ctx.clearRect(0, 0, s, s);
    ctx.save();
    ctx.translate(2, s / 2);
    // Wing silhouette (hinge at left, spanning to the right).
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(10, -26, 46, -28, 58, -12);
    ctx.bezierCurveTo(62, 0, 54, 22, 36, 26);
    ctx.bezierCurveTo(22, 29, 8, 18, 0, 6);
    ctx.closePath();
    const fill = ctx.createLinearGradient(0, -24, 58, 24);
    fill.addColorStop(0, "rgba(255,255,255,0.98)");
    fill.addColorStop(0.62, "rgba(214,220,214,0.96)");
    fill.addColorStop(1, "rgba(118,126,120,0.9)");
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = 3.4;
    ctx.strokeStyle = "rgba(22,20,16,0.94)";
    ctx.stroke();
    // Dark veins + marginal spots.
    ctx.strokeStyle = "rgba(28,24,18,0.5)";
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(2, 1);
    ctx.lineTo(52, -13);
    ctx.moveTo(4, 3);
    ctx.lineTo(42, 20);
    ctx.moveTo(20, -6);
    ctx.lineTo(28, 16);
    ctx.stroke();
    ctx.fillStyle = "rgba(26,22,16,0.72)";
    const spots: Array<[number, number, number]> = [
      [52, 2, 2.2],
      [45, 14, 2],
      [36, -17, 1.9],
    ];
    for (const [x, y, r] of spots) {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  });
}

function makeLeafTexture(): THREE.CanvasTexture {
  return makeSoftTexture(64, (ctx, s) => {
    ctx.clearRect(0, 0, s, s);
    const g = ctx.createLinearGradient(10, 8, 54, 56);
    g.addColorStop(0, "rgba(236,240,224,1)");
    g.addColorStop(0.55, "rgba(196,206,176,1)");
    g.addColorStop(1, "rgba(150,160,128,1)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(8, 52);
    ctx.bezierCurveTo(12, 22, 32, 8, 56, 8);
    ctx.bezierCurveTo(54, 34, 38, 52, 8, 52);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "rgba(64,72,48,0.75)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(9, 51);
    ctx.quadraticCurveTo(30, 34, 53, 11);
    ctx.moveTo(22, 40);
    ctx.lineTo(20, 28);
    ctx.moveTo(31, 32);
    ctx.lineTo(43, 31);
    ctx.stroke();
  });
}

/* ----------------------------------------------------------------- helpers */

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _pos = new THREE.Vector3();
const _scl = new THREE.Vector3();
const _euler = new THREE.Euler();
const _qFlap = new THREE.Quaternion();
const _qMirror = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
const _axisZ = new THREE.Vector3(0, 0, 1);

/* =================================================================== build */

interface ButterflyDef {
  x: number;
  z: number;
  lift: number;
  radius: number;
  speed: number;
  phase: number;
  scale: number;
  color: string;
  flutter: number;
}

const BUTTERFLIES: ButterflyDef[] = [
  // 01 entrance
  { x: 3.6, z: 0.2, lift: 1.25, radius: 1.35, speed: 0.55, phase: 0.3, scale: 1.05, color: "#e0a04c", flutter: 34 },
  { x: -1.9, z: -2.6, lift: 1.4, radius: 1.1, speed: 0.48, phase: 2.1, scale: 0.92, color: "#58b9c9", flutter: 38 },
  // 02 clearing
  { x: -3.2, z: -23.4, lift: 1.15, radius: 1.45, speed: 0.42, phase: 1.2, scale: 0.95, color: "#ead9a6", flutter: 32 },
  { x: -1.4, z: -22.6, lift: 0.95, radius: 1.05, speed: 0.62, phase: 4.4, scale: 0.86, color: "#e0a04c", flutter: 36 },
  { x: -4.4, z: -26.0, lift: 1.45, radius: 1.25, speed: 0.5, phase: 3.1, scale: 1.0, color: "#58b9c9", flutter: 35 },
  // 03 archive
  { x: 4.0, z: -41.0, lift: 1.25, radius: 1.25, speed: 0.52, phase: 0.9, scale: 0.98, color: "#58b9c9", flutter: 34 },
  { x: 6.8, z: -43.4, lift: 1.5, radius: 1.15, speed: 0.46, phase: 5.0, scale: 0.9, color: "#e0a04c", flutter: 37 },
  // 04 workshop
  { x: -3.9, z: -61.4, lift: 1.35, radius: 1.2, speed: 0.5, phase: 2.6, scale: 0.95, color: "#e0a04c", flutter: 33 },
  { x: -2.5, z: -60.3, lift: 1.1, radius: 1.0, speed: 0.58, phase: 1.7, scale: 0.84, color: "#ead9a6", flutter: 37 },
  // 05 waterfall
  { x: 8.4, z: -79.6, lift: 1.3, radius: 1.5, speed: 0.45, phase: 3.4, scale: 1.05, color: "#58b9c9", flutter: 31 },
  { x: 10.4, z: -82.4, lift: 1.45, radius: 1.35, speed: 0.4, phase: 0.2, scale: 0.95, color: "#e0a04c", flutter: 33 },
  { x: 2.0, z: -77.6, lift: 1.2, radius: 1.25, speed: 0.54, phase: 2.2, scale: 0.9, color: "#ead9a6", flutter: 36 },
  // 06 journal
  { x: -3.6, z: -106.2, lift: 1.15, radius: 1.3, speed: 0.5, phase: 4.0, scale: 0.96, color: "#e0a04c", flutter: 34 },
  { x: 0.9, z: -109.8, lift: 1.3, radius: 1.15, speed: 0.44, phase: 1.4, scale: 0.92, color: "#58b9c9", flutter: 36 },
  // 07 sanctuary
  { x: 4.6, z: -130.8, lift: 1.3, radius: 1.35, speed: 0.48, phase: 5.6, scale: 0.98, color: "#ead9a6", flutter: 33 },
  { x: 0.0, z: -131.4, lift: 1.55, radius: 1.2, speed: 0.52, phase: 0.7, scale: 0.92, color: "#e0a04c", flutter: 35 },
];

export function buildLife(
  scene: THREE.Scene,
  mobile: boolean,
  pxScale: number,
): LifeHandles {
  const group = new THREE.Group();
  group.name = "life";
  scene.add(group);

  const rng = makeRng(424242);
  let fogDensity = 0.028;

  /* ------------------------------------------------------------- butterflies */

  const defs = mobile
    ? BUTTERFLIES.filter((_, i) => [0, 2, 5, 7, 9, 12, 14].includes(i))
    : BUTTERFLIES;
  const wingTex = makeWingTexture();
  const wingGeo = new THREE.PlaneGeometry(0.17, 0.16, 1, 1);
  wingGeo.rotateX(-Math.PI / 2);
  wingGeo.translate(0.085, 0, 0);
  const wingMat = new THREE.MeshStandardMaterial({
    map: wingTex,
    alphaTest: 0.35,
    side: THREE.DoubleSide,
    roughness: 0.72,
    metalness: 0,
    emissive: new THREE.Color("#1a2b28"),
    emissiveIntensity: 0.22,
  });
  const wingMesh = new THREE.InstancedMesh(wingGeo, wingMat, defs.length * 2);
  wingMesh.frustumCulled = false;
  wingMesh.name = "butterflies";
  const tmpColor = new THREE.Color();
  defs.forEach((d, i) => {
    tmpColor.set(d.color);
    wingMesh.setColorAt(i * 2, tmpColor);
    wingMesh.setColorAt(i * 2 + 1, tmpColor);
  });
  if (wingMesh.instanceColor) wingMesh.instanceColor.needsUpdate = true;
  group.add(wingMesh);
  let flushAt = -100;

  const butterflyPos = (d: ButterflyDef, t: number, boost: number, out: THREE.Vector3) => {
    const a = d.phase + t * d.speed * (1 + boost * 1.5);
    const rr = d.radius * (1 + 0.24 * Math.sin(t * 0.33 + d.phase * 2.1) + boost * 0.55);
    const x = d.x + Math.cos(a) * rr + Math.sin(t * 0.71 + d.phase) * 0.55;
    const z = d.z + Math.sin(a) * rr * 0.85 + Math.cos(t * 0.53 + d.phase * 1.7) * 0.5;
    const gy = groundH(d.x, d.z);
    const y =
      gy +
      d.lift +
      Math.sin(t * 1.15 + d.phase * 3.0) * 0.3 +
      Math.sin(t * 7.4 + d.phase) * 0.16 * boost;
    out.set(x, y, z);
  };

  /* ------------------------------------------------------------------- birds */

  interface FlockDef {
    period: number;
    crossFrac: number;
    startX: number;
    baseY: number;
    baseZ: number;
    dir: number;
    span: number;
    startAt: number;
  }
  const flocks: FlockDef[] = [
    { period: 31, crossFrac: 0.36, startX: -36, baseY: 12.4, baseZ: -25, dir: 1, span: 72, startAt: -14 },
    { period: 34, crossFrac: 0.35, startX: 34, baseY: 13.2, baseZ: -37, dir: -1, span: 70, startAt: -26 },
    { period: 36, crossFrac: 0.35, startX: -34, baseY: 14.2, baseZ: -55, dir: 1, span: 72, startAt: -9 },
    { period: 38, crossFrac: 0.34, startX: 34, baseY: 14.6, baseZ: -71, dir: -1, span: 72, startAt: -31 },
    { period: 33, crossFrac: 0.36, startX: -38, baseY: 15.4, baseZ: -103, dir: 1, span: 78, startAt: -18 },
    { period: 37, crossFrac: 0.35, startX: 34, baseY: 13.8, baseZ: -123, dir: -1, span: 74, startAt: -33 },
    { period: 35, crossFrac: 0.36, startX: -34, baseY: 14.8, baseZ: -137, dir: 1, span: 72, startAt: -22 },
  ];
  const birdsPerFlock = mobile ? 3 : 5;
  const wingR = new THREE.BufferGeometry();
  wingR.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(
      [
        0.12, 0, 0.02,
        -0.12, 0, 0.64,
        -0.1, 0, 0.1,
        -0.1, 0, 0.1,
        -0.12, 0, 0.64,
        -0.34, 0, 0.34,
      ],
      3,
    ),
  );
  wingR.computeVertexNormals();
  const wingL = new THREE.BufferGeometry();
  wingL.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(
      [
        0.12, 0, -0.02,
        -0.1, 0, -0.1,
        -0.12, 0, -0.64,
        -0.1, 0, -0.1,
        -0.34, 0, -0.34,
        -0.12, 0, -0.64,
      ],
      3,
    ),
  );
  wingL.computeVertexNormals();
  const birdMat = new THREE.MeshBasicMaterial({
    color: 0x1b2721,
    side: THREE.DoubleSide,
    fog: true,
  });
  const birdsR = new THREE.InstancedMesh(wingR, birdMat, flocks.length * birdsPerFlock);
  const birdsL = new THREE.InstancedMesh(wingL, birdMat, flocks.length * birdsPerFlock);
  birdsR.frustumCulled = false;
  birdsL.frustumCulled = false;
  birdsR.name = "bird-wings-r";
  birdsL.name = "bird-wings-l";
  group.add(birdsR, birdsL);

  /* --------------------------------------------------------------- fireflies */

  const flyCount = mobile ? 36 : 70;
  const flyBase = new Float32Array(flyCount * 3);
  const flySeed = new Float32Array(flyCount * 4);
  const clusters: Array<{ x0: number; x1: number; z0: number; z1: number; weight: number }> = [
    { x0: -3.2, x1: 3.4, z0: -121, z1: -103.5, weight: 0.4 }, // journal roots
    { x0: 0.4, x1: 4.8, z0: -136.4, z1: -131, weight: 0.3 }, // sanctuary gate
    { x0: 2.2, x1: 8.2, z0: -47.2, z1: -40.6, weight: 0.18 }, // archive glade
    { x0: -5.2, x1: -0.8, z0: -27.2, z1: -22.4, weight: 0.12 }, // clearing
  ];
  for (let i = 0; i < flyCount; i++) {
    let r = rng();
    let cluster = clusters[0];
    for (const c of clusters) {
      r -= c.weight;
      if (r <= 0) {
        cluster = c;
        break;
      }
    }
    const x = cluster.x0 + rng() * (cluster.x1 - cluster.x0);
    const z = cluster.z0 + rng() * (cluster.z1 - cluster.z0);
    flyBase[i * 3] = x;
    flyBase[i * 3 + 1] = groundH(x, z) + 0.35 + rng() * 2.25;
    flyBase[i * 3 + 2] = z;
    flySeed[i * 4] = rng();
    flySeed[i * 4 + 1] = 0.22 + rng() * 0.42;
    flySeed[i * 4 + 2] = 0.55 + rng() * 1.25;
    flySeed[i * 4 + 3] = 2.7 + rng() * 3.1;
  }
  const flyGeo = new THREE.BufferGeometry();
  flyGeo.setAttribute("position", new THREE.BufferAttribute(flyBase.slice(), 3));
  flyGeo.setAttribute("aBase", new THREE.BufferAttribute(flyBase, 3));
  flyGeo.setAttribute("aSeed", new THREE.BufferAttribute(flySeed, 4));
  const flyMat = createMotesMaterial({
    color: new THREE.Color("#d9f29a"),
    pxScale,
    drift: 0.85,
    blink: 0.96,
    baseAlpha: 0.55,
    energy: 1.15,
  });
  const fireflies = new THREE.Points(flyGeo, flyMat);
  fireflies.frustumCulled = false;
  fireflies.renderOrder = 4;
  fireflies.name = "fireflies";
  group.add(fireflies);
  let bloomAt = -100;

  /* ----------------------------------------------------------- drifting leaves */

  const leafCount = mobile ? 18 : 36;
  const leafTex = makeLeafTexture();
  const leafGeo = new THREE.PlaneGeometry(0.12, 0.075, 1, 1);
  const leafMat = new THREE.MeshStandardMaterial({
    map: leafTex,
    alphaTest: 0.32,
    side: THREE.DoubleSide,
    roughness: 0.82,
    metalness: 0,
  });
  const leafMesh = new THREE.InstancedMesh(leafGeo, leafMat, leafCount);
  leafMesh.frustumCulled = false;
  leafMesh.name = "drifting-leaves";
  const leaves = Array.from({ length: leafCount }, (_, i) => {
    const z = 6 - rng() * 146;
    const x = trailX(z) + (rng() - 0.5) * 11;
    const ground = groundH(x, z);
    const canopy = ground + 6.4 + rng() * 4.2;
    const palette = ["#7c9a62", "#9caf6e", "#b39a5a", "#c2a45c", "#68875a", "#8a9d55"];
    tmpColor.set(palette[i % palette.length]);
    leafMesh.setColorAt(i, tmpColor);
    return {
      x,
      z,
      ground,
      canopy,
      phase: rng() * 20,
      duration: 9 + rng() * 8,
      fallSpeed: 0.36 + rng() * 0.32,
      swirlR: 0.3 + rng() * 0.75,
      swirlSpeed: 0.45 + rng() * 0.55,
      spinX: 0.7 + rng() * 1.3,
      spinZ: 0.5 + rng() * 1.1,
      size: 0.75 + rng() * 0.7,
      swayPhase: rng() * Math.PI * 2,
    };
  });
  if (leafMesh.instanceColor) leafMesh.instanceColor.needsUpdate = true;
  group.add(leafMesh);
  let leafGustAt = -100;

  /* -------------------------------------------------------------- kingfishers */

  const kingGroup = new THREE.Group();
  group.add(kingGroup);
  const branchMat = new THREE.MeshStandardMaterial({
    color: 0x3b3126,
    roughness: 0.92,
    metalness: 0,
  });

  interface KingBird {
    root: THREE.Group;
    perch: THREE.Mesh;
    flight: THREE.Mesh;
    perchPos: THREE.Vector3;
    dir: THREE.Vector3;
    nextGlide: number;
    glideStart: number;
    glideDur: number;
    phase: number;
  }
  const kings: KingBird[] = [];

  const addBranch = (from: THREE.Vector3, to: THREE.Vector3, radius: number) => {
    const len = from.distanceTo(to);
    const geo = new THREE.CylinderGeometry(radius * 0.68, radius, len, 7, 1);
    const mesh = new THREE.Mesh(geo, branchMat);
    mesh.position.copy(from).add(to).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      to.clone().sub(from).normalize(),
    );
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    kingGroup.add(mesh);
  };

  /* -------------------------------------------------------------------- rats */

  const ratGroup = new THREE.Group();
  group.add(ratGroup);
  interface RatDef {
    ax: number;
    az: number;
    bx: number;
    bz: number;
    period: number;
    offset: number;
    scale: number;
    yaw: number;
  }
  const ratDefs: RatDef[] = [
    { ax: 1.6, az: -108.2, bx: 3.1, bz: -110.4, period: 8.6, offset: 1.2, scale: 3.1, yaw: 0.5 },
    { ax: 2.4, az: -132.2, bx: 4.4, bz: -131.5, period: 9.8, offset: 3.4, scale: 3.0, yaw: -0.2 },
  ];
  const rats: Array<{ holder: THREE.Group; def: RatDef }> = [];

  /* ------------------------------------------------------------------ loader */

  let kingTextures: { perch: THREE.Texture; flight: THREE.Texture } | null = null;

  const buildKingfishers = () => {
    if (!kingTextures) return;
    const makeBird = (
      perchPos: THREE.Vector3,
      yaw: number,
      glide: THREE.Vector3,
      period: number,
      firstDelay: number,
    ) => {
      const perchH = 0.8;
      const perchW = perchH * (808 / 1200);
      const perchGeo = new THREE.PlaneGeometry(perchW, perchH);
      perchGeo.translate(0, perchH / 2, 0);
      const perchMat = new THREE.MeshBasicMaterial({
        map: kingTextures!.perch,
        alphaTest: 0.36,
        side: THREE.DoubleSide,
        color: 0xd2dcd4,
        fog: true,
        transparent: false,
      });
      const perched = new THREE.Mesh(perchGeo, perchMat);
      perched.castShadow = false;

      const flightW = 0.74;
      const flightH = flightW * (189 / 900);
      const flightGeo = new THREE.PlaneGeometry(flightW, flightH);
      const flightMat = new THREE.MeshBasicMaterial({
        map: kingTextures!.flight,
        alphaTest: 0.36,
        side: THREE.DoubleSide,
        color: 0xd2dcd4,
        fog: true,
        transparent: false,
      });
      const flight = new THREE.Mesh(flightGeo, flightMat);
      flight.visible = false;

      const root = new THREE.Group();
      root.position.copy(perchPos);
      root.rotation.y = yaw;
      root.add(perched, flight);
      kingGroup.add(root);
      kings.push({
        root,
        perch: perched,
        flight,
        perchPos: perchPos.clone(),
        dir: glide,
        nextGlide: firstDelay,
        glideStart: -100,
        glideDur: 1.4,
        phase: firstDelay * 0.7,
      });
      return { perched, flight };
    };

    // Perch A — floating root over the waterfall pool's east rim.
    const perchA = new THREE.Vector3(7.6, 0.56, -77.9);
    addBranch(
      new THREE.Vector3(11.4, groundH(11.4, -76.6) + 0.06, -76.4),
      new THREE.Vector3(perchA.x - 0.18, perchA.y - 0.05, perchA.z - 0.12),
      0.055,
    );
    makeBird(perchA, -0.38, new THREE.Vector3(-2.1, 0.95, -1.3), 15.5, 6.5);

    // Perch B — stream-bank root in the journal grove.
    const perchB = new THREE.Vector3(0.42, 0.44, -101.8);
    addBranch(
      new THREE.Vector3(2.05, groundH(2.05, -101.1) + 0.05, -101.2),
      new THREE.Vector3(perchB.x + 0.2, perchB.y - 0.05, perchB.z + 0.12),
      0.045,
    );
    makeBird(perchB, 0.55, new THREE.Vector3(2.3, 0.85, 1.6), 18.0, 11.5);
  };

  const buildRats = async () => {
    const gltf = await loadModel("street_rat");
    gltf.scene.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(gltf.scene);
    const center = box.getCenter(new THREE.Vector3());
    const model = gltf.scene;
    model.position.set(-center.x, -box.min.y, -center.z);
    model.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.material = fixSolidMaterial(m.material as THREE.Material, mobile ? 4 : 8);
      const mat = m.material as THREE.MeshStandardMaterial;
      mat.color.multiply(new THREE.Color("#8a877b"));
      mat.roughness = Math.min(1, Math.max(0.7, mat.roughness));
      mat.envMapIntensity = 0.4;
      m.castShadow = false;
      m.receiveShadow = false;
    });
    for (const def of ratDefs) {
      const holder = new THREE.Group();
      const inner = model.clone(true);
      holder.add(inner);
      holder.scale.setScalar(def.scale);
      ratGroup.add(holder);
      rats.push({ holder, def });
    }
    if (mobile) {
      // One rat is plenty on phones.
      if (rats[1]) rats[1].holder.visible = false;
    }
  };

  const loaded = (async () => {
    const perf = await loadTexture(
      "/environment/living-forest/creatures/kingfisher.webp",
      true,
      4,
    ).catch(() => null);
    const flight = await loadTexture(
      "/environment/living-forest/creatures/kingfisher-flight.webp",
      true,
      4,
    ).catch(() => null);
    if (perf && flight) {
      perf.wrapS = perf.wrapT = THREE.ClampToEdgeWrapping;
      flight.wrapS = flight.wrapT = THREE.ClampToEdgeWrapping;
      kingTextures = { perch: perf, flight };
      buildKingfishers();
    }
    await buildRats().catch(() => undefined);
  })();

  /* ------------------------------------------------------------------ update */

  let lastT = 0;
  const bp = new THREE.Vector3();
  const bp2 = new THREE.Vector3();
  const update = (t: number) => {
    lastT = t;
    /* butterflies */
    const flush = Math.exp(-Math.max(0, t - flushAt) * 1.15);
    for (let i = 0; i < defs.length; i++) {
      const d = defs[i];
      butterflyPos(d, t, flush, bp);
      butterflyPos(d, t + 0.06, flush, bp2);
      let dx = bp2.x - bp.x;
      let dz = bp2.z - bp.z;
      const len = Math.hypot(dx, dz) || 1;
      dx /= len;
      dz /= len;
      const yaw = Math.atan2(dx, dz);
      const glide = Math.max(0, Math.sin(t * 0.31 + d.phase * 2.2));
      const flapW = 0.16 + 0.5 * glide + 0.14 * flush;
      const flap = flapW * Math.sin(t * (d.flutter + flush * 14) + d.phase * 5.0);
      _euler.set(0, yaw, 0, "YXZ");
      _q.setFromEuler(_euler);
      const tilt = Math.sin(t * 2.3 + d.phase) * 0.18;
      const s = d.scale;
      _pos.set(bp.x, bp.y, bp.z);
      _scl.set(s, s, s);
      // right wing: heading * Rz(flap + tilt)
      _euler.set(0, 0, flap + tilt, "XYZ");
      _q2.setFromEuler(_euler);
      _q2.premultiply(_q);
      _m.compose(_pos, _q2, _scl);
      wingMesh.setMatrixAt(i * 2, _m);
      // left wing: heading * mirror(Y) * Rz(flap - tilt)
      _q2.copy(_qMirror);
      _q2.premultiply(_q);
      _qFlap.setFromAxisAngle(_axisZ, flap - tilt);
      _q2.multiply(_qFlap);
      _m.compose(_pos, _q2, _scl);
      wingMesh.setMatrixAt(i * 2 + 1, _m);
    }
    wingMesh.instanceMatrix.needsUpdate = true;

    /* birds */
    let idx = 0;
    for (const f of flocks) {
      const phase = (((t - f.startAt) / f.period) % 1 + 1) % 1;
      const active = phase < f.crossFrac;
      const u = active ? phase / f.crossFrac : 0;
      for (let b = 0; b < birdsPerFlock; b++) {
        const lag = b * 1.15;
        const uu = u - lag / f.span;
        const alive = active && uu > 0 && uu < 1;
        if (!alive) {
          _m.makeScale(0, 0, 0);
          birdsR.setMatrixAt(idx, _m);
          birdsL.setMatrixAt(idx, _m);
          idx++;
          continue;
        }
        const row = b === 0 ? 0 : (b % 2 === 0 ? 1 : -1) * Math.ceil(b / 2);
        const x = f.startX + f.dir * f.span * uu - f.dir * lag * 0.35;
        const y =
          f.baseY +
          Math.sin(uu * Math.PI * 2 + b * 0.7) * 0.65 +
          row * 0.62 +
          Math.sin(t * 0.8 + b) * 0.18;
        const z = f.baseZ + Math.sin(uu * Math.PI) * 2.6 + row * 1.25;
        const flap = Math.sin(t * 8.6 + b * 1.3 + idx * 0.4) * 0.72;
        const scale = 0.86 + (b % 2) * 0.16;
        const yaw = f.dir > 0 ? 0 : Math.PI;
        _pos.set(x, y, z);
        _scl.set(scale, scale, scale);
        // right wing
        _euler.set(0, yaw, 0, "YXZ");
        _q.setFromEuler(_euler);
        _euler.set(-flap, 0, 0, "XYZ");
        _q2.setFromEuler(_euler);
        _q2.premultiply(_q);
        _m.compose(_pos, _q2, _scl);
        birdsR.setMatrixAt(idx, _m);
        // left wing
        _euler.set(flap, 0, 0, "XYZ");
        _q2.setFromEuler(_euler);
        _q2.premultiply(_q);
        _m.compose(_pos, _q2, _scl);
        birdsL.setMatrixAt(idx, _m);
        idx++;
      }
    }
    birdsR.instanceMatrix.needsUpdate = true;
    birdsL.instanceMatrix.needsUpdate = true;

    /* fireflies */
    flyMat.uniforms.uTime.value = t;
    const bloom = Math.exp(-Math.max(0, t - bloomAt) * 0.9);
    flyMat.uniforms.uEnergy.value = 1.1 + bloom * 0.95;
    flyMat.uniforms.uBaseAlpha.value = 0.5 + bloom * 0.35;
    flyMat.uniforms.uFogDensity.value = fogDensity;

    /* leaves */
    const gust = Math.exp(-Math.max(0, t - leafGustAt) * 0.55);
    for (let i = 0; i < leaves.length; i++) {
      const l = leaves[i];
      const cyc = (t + l.phase * 1.7) / l.duration;
      const p = ((cyc % 1) + 1) % 1;
      const fall = l.canopy - l.ground - 0.04;
      const y = l.canopy - p * fall * (1 + gust * 0.15);
      const a = t * l.swirlSpeed + l.swayPhase + gust * 1.4;
      const drift = Math.sin(t * 0.23 + l.swayPhase) * 1.2 + Math.sin(a) * l.swirlR;
      const x = l.x + drift + l.swirlR * Math.sin(a + 1.3);
      const z = l.z + Math.cos(a * 0.8) * l.swirlR;
      const edge = Math.min(1, p * 26, (1 - p) * 26);
      const s = l.size * edge * (1 + gust * 0.1);
      _euler.set(
        t * l.spinX + l.phase,
        t * l.swirlSpeed + l.phase * 1.3,
        t * l.spinZ + l.swayPhase,
        "YXZ",
      );
      _q.setFromEuler(_euler);
      _pos.set(x, y, z);
      _scl.set(s, s, s);
      _m.compose(_pos, _q, _scl);
      leafMesh.setMatrixAt(i, _m);
    }
    leafMesh.instanceMatrix.needsUpdate = true;

    /* kingfishers */
    for (let i = 0; i < kings.length; i++) {
      const k = kings[i];
      const elapsed = t - k.glideStart;
      const inGlide = k.glideStart > -50 && elapsed >= 0 && elapsed < k.glideDur;
      if (!inGlide) {
        k.perch.visible = true;
        k.flight.visible = false;
        const bob = Math.sin(t * 1.6 + k.phase) * 0.012;
        k.perch.position.y = bob;
        k.perch.rotation.z = Math.sin(t * 0.9 + k.phase) * 0.035;
        k.perch.rotation.y = Math.sin(t * 0.42 + k.phase * 1.4) * 0.16;
        if (t >= k.nextGlide) {
          k.glideStart = t;
          k.nextGlide = t + 12.5 + rng() * 6.5;
        }
      } else {
        const u = elapsed / k.glideDur;
        // Dart out and back along a soft arc.
        const e = Math.sin(u * Math.PI);
        k.perch.visible = false;
        k.flight.visible = true;
        k.flight.position.set(
          k.dir.x * e,
          Math.sin(u * Math.PI * 2) * 0.1 + e * k.dir.y,
          k.dir.z * e,
        );
        k.flight.rotation.z = Math.cos(u * Math.PI) * 0.22;
        k.flight.rotation.x = Math.sin(t * 22) * 0.06;
      }
    }

    /* rats */
    for (const r of rats) {
      if (!r.holder.visible) continue;
      const d = r.def;
      const cyc = ((t + d.offset) / d.period) % 1;
      let u = 0;
      let moving = false;
      let dirSign = 1;
      if (cyc < 0.3) {
        u = cyc / 0.3;
        moving = true;
        dirSign = 1;
      } else if (cyc < 0.5) {
        u = 1;
      } else if (cyc < 0.8) {
        u = 1 - (cyc - 0.5) / 0.3;
        moving = true;
        dirSign = -1;
      } else {
        u = 0;
      }
      const e = u * u * (3 - 2 * u);
      const x = d.ax + (d.bx - d.ax) * e;
      const z = d.az + (d.bz - d.az) * e;
      const g = groundH(x, z);
      const hop = moving ? Math.abs(Math.sin(cyc * d.period * 26)) * 0.035 : 0;
      r.holder.position.set(x, g + 0.015 + hop, z);
      const yaw = Math.atan2((d.bx - d.ax) * dirSign, (d.bz - d.az) * dirSign) + d.yaw * 0.15;
      r.holder.rotation.y =
        yaw + (moving ? Math.sin(cyc * d.period * 16) * 0.06 : Math.sin(t * 6.4 + d.offset) * 0.07);
    }
  };

  const setAtmosphere = (_fog: THREE.Color, density: number) => {
    fogDensity = density;
    flyMat.uniforms.uFogDensity.value = density;
  };

  const react = (type: string, scene: JourneySceneId, strength = 0.7) => {
    const now = lastT;
    const gain = Math.max(0.35, Math.min(1, strength));
    if (type === "butterfly-flush") {
      flushAt = now - (1 - gain) * 0.2;
    } else if (type === "leaves") {
      leafGustAt = now;
    } else if (type === "firefly-bloom" || type === "fireflies") {
      bloomAt = now;
    } else if (type === "bird-flock" || type === "bird-takeoff") {
      const si = SCENE_INDEX[scene] ?? 0;
      const f = flocks[si];
      // Restart that flock's crossing from the start.
      f.startAt = now;
      if (type === "bird-takeoff" && kings.length > 0) {
        const k = kings[si % kings.length];
        if (now >= k.glideStart + k.glideDur) {
          k.glideStart = now;
        }
      }
    }
  };

  const dispose = () => {
    wingTex.dispose();
    wingGeo.dispose();
    wingMat.dispose();
    wingMesh.dispose();
    wingR.dispose();
    wingL.dispose();
    birdMat.dispose();
    birdsR.dispose();
    birdsL.dispose();
    flyGeo.dispose();
    flyMat.dispose();
    leafTex.dispose();
    leafGeo.dispose();
    leafMat.dispose();
    leafMesh.dispose();
    branchMat.dispose();
  };

  return {
    group,
    loaded,
    update,
    setAtmosphere,
    react,
    setPxScale: (px: number) => {
      flyMat.uniforms.uPx.value = px;
    },
    dispose,
  };
}
