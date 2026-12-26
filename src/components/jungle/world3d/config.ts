import * as THREE from "three";
import type { JourneySceneId } from "../forestScenes";

/**
 * World layout constants for the 3D Living Forest.
 *
 * One continuous stretch of old-growth rainforest along the −Z axis. Every
 * scroll chapter is a camera station on the same trail, inside the same
 * canopy, graded by the same sun.
 */
export interface Station {
  id: JourneySceneId;
  /** Camera position on the trail. */
  cam: [number, number, number];
  /** Look target on desktop (landmarks sit opposite the content panel). */
  look: [number, number, number];
  /** Look target on portrait / narrow screens (landmarks centred above panels). */
  lookMobile: [number, number, number];
  /** Exponential fog colour + density. */
  fog: string;
  fogDensity: number;
  exposure: number;
  /** Point the sun-shadow frustum follows. */
  focus: [number, number, number];
  /** Sun / hemisphere multipliers relative to the global rig. */
  sun: number;
  hemi: number;
  /**
   * Optional XZ waypoints for the walk to the next station, in world units.
   * The camera follows a smooth Catmull-Rom curve through them so a leg can
   * round scenery (e.g. the waterfall cliff) instead of cutting through it.
   */
  walkVia?: Array<[number, number]>;
}

export const STATIONS: Station[] = [
  {
    id: "entrance",
    cam: [0.4, 1.85, 8],
    look: [-0.6, 2.6, -12],
    lookMobile: [-0.5, 2.4, -12],
    fog: "#10251e",
    fogDensity: 0.03,
    exposure: 1.02,
    focus: [0.6, 2, -4],
    sun: 1,
    hemi: 0.96,
  },
  {
    id: "clearing",
    cam: [1.0, 1.9, -10],
    look: [0.45, 1.9, -28],
    lookMobile: [-1.5, 1.9, -28],
    fog: "#16312a",
    fogDensity: 0.026,
    exposure: 1.08,
    focus: [-1.5, 1.5, -24],
    sun: 1.08,
    hemi: 1.06,
  },
  {
    id: "archive",
    cam: [-0.8, 1.9, -28],
    look: [0.2, 2.5, -47],
    lookMobile: [7.6, 2.8, -47],
    fog: "#14302b",
    fogDensity: 0.028,
    exposure: 1.04,
    focus: [2.2, 3, -44],
    sun: 1,
    hemi: 0.98,
  },
  {
    id: "workshop",
    cam: [0.2, 1.95, -45.4],
    look: [-1.2, 2.2, -65],
    lookMobile: [-2.4, 2.2, -65],
    fog: "#122a25",
    fogDensity: 0.03,
    exposure: 1.0,
    focus: [-3.0, 2, -62],
    sun: 0.86,
    hemi: 0.9,
  },
  {
    id: "waterfall",
    cam: [0.4, 2.05, -64.5],
    look: [-4.1, 4.0, -88.5],
    lookMobile: [4.4, 3.7, -88.5],
    fog: "#1a3833",
    fogDensity: 0.022,
    exposure: 1.08,
    focus: [4.6, 4, -86],
    sun: 1.12,
    hemi: 1.08,
    // Walk left around the pool-side boulders and the waterfall cliff's left
    // edge, then slip in behind the cliff face to the journal grove.
    walkVia: [
      [-0.8, -68.0],
      [-2.6, -72.0],
      [-4.1, -75.4],
      [-6.7, -79.4],
      [-7.2, -82.8],
      [-7.1, -86.2],
      [-6.2, -89.2],
      [-5.1, -91.5],
      [-4.9, -93.4],
      [-3.2, -93.6],
      [-1.8, -93.1],
    ],
  },
  {
    id: "journal",
    cam: [-0.6, 1.95, -92],
    look: [2.4, 2.6, -111],
    lookMobile: [-2.3, 2.5, -111],
    fog: "#112722",
    fogDensity: 0.032,
    exposure: 0.98,
    focus: [-1.5, 2, -105],
    sun: 0.84,
    hemi: 0.86,
  },
  {
    id: "sanctuary",
    cam: [0.2, 1.95, -114.5],
    look: [0.9, 3.0, -135],
    lookMobile: [1.2, 2.1, -135],
    fog: "#1b2a20",
    fogDensity: 0.026,
    exposure: 1.05,
    focus: [1.2, 4, -133],
    sun: 0.94,
    hemi: 0.96,
  },
];

/** Direction from the scene toward the sun (upper-left, back-light). */
export const SUN_DIR = new THREE.Vector3(-0.46, 0.7, 0.3).normalize();

/* ------------------------------------------------------------------ trail */

const TRAIL: Array<[number, number]> = [
  [22, 0.4],
  [8, 0.4],
  [-10, 1.0],
  [-28, -0.8],
  [-46, 0.8],
  [-64.5, 0.4],
  [-92, -0.6],
  [-114.5, 0.2],
  [-158, 1.4],
];

/** Stream that leaves the waterfall pool and winds through the journal grove. */
const STREAM: Array<[number, number]> = [
  [-91, 1.6],
  [-95, 0.5],
  [-99, -0.7],
  [-103, -1.1],
  [-107, -0.5],
  [-111, 0.5],
  [-118, 1.0],
  [-126, 0.4],
];

function sampleCurve(points: Array<[number, number]>, z: number): number {
  if (z >= points[0][0]) return points[0][1];
  for (let i = 0; i < points.length - 1; i++) {
    const [z0, x0] = points[i];
    const [z1, x1] = points[i + 1];
    if (z <= z0 && z >= z1) {
      const t = (z0 - z) / (z0 - z1);
      const k = t * t * (3 - 2 * t);
      return x0 + (x1 - x0) * k;
    }
  }
  return points[points.length - 1][1];
}

export function trailX(z: number): number {
  return sampleCurve(TRAIL, z);
}

export function streamX(z: number): number {
  return sampleCurve(STREAM, z);
}

export function clamp(v: number, a: number, b: number): number {
  return Math.max(a, Math.min(b, v));
}

export function smoothstep(a: number, b: number, x: number): number {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/* -------------------------------------------------------------- landmarks */

export const POOL = { x: 5.0, z: -82.6, rx: 9.4, rz: 7.6, y: 0.1 };
export const FALLS = {
  z: -89.9,
  topY: 8.7,
  poolY: 0.1,
  xs: [3.1, 4.35, 6.0, 7.45],
  widths: [0.78, 0.92, 2.1, 1.05],
};
export const CLIFF = { x: 6.2, z: -92.2, baseY: -1.2, height: 12.2, width: 19.5 };

export const BUTTRESS_TREES: Array<{
  x: number;
  z: number;
  r: number;
  h: number;
  fins: number;
  finAmp: number;
  leanX: number;
  leanZ: number;
  phase: number;
}> = [
  { x: 5.2, z: -3.0, r: 0.98, h: 15, fins: 6, finAmp: 1.12, leanX: -0.12, leanZ: 0.1, phase: 0.4 },
  { x: -4.6, z: -108.6, r: 1.22, h: 17, fins: 7, finAmp: 1.28, leanX: 0.14, leanZ: 0.06, phase: 1.7 },
  { x: -8.8, z: -19.2, r: 0.82, h: 14.5, fins: 5, finAmp: 0.72, leanX: 0.1, leanZ: 0, phase: 2.6 },
  { x: 12.6, z: -58.5, r: 0.9, h: 15.5, fins: 5, finAmp: 0.68, leanX: -0.1, leanZ: 0.04, phase: 3.3 },
  { x: -9.6, z: -44.5, r: 0.78, h: 14, fins: 5, finAmp: 0.6, leanX: 0.08, leanZ: 0.05, phase: 4.1 },
  { x: 9.2, z: -118.5, r: 0.84, h: 15, fins: 5, finAmp: 0.62, leanX: -0.08, leanZ: 0, phase: 5.0 },
  { x: -7.2, z: -76.5, r: 0.8, h: 14, fins: 5, finAmp: 0.55, leanX: 0.1, leanZ: 0, phase: 5.7 },
  { x: 14.8, z: -130.5, r: 0.86, h: 15.4, fins: 5, finAmp: 0.58, leanX: -0.1, leanZ: 0.03, phase: 0.9 },
];

/** Hero tree used for visual scale in the entrance: the big right-hand buttress. */
export const ENTRANCE_TREE = BUTTRESS_TREES[0];
export const JOURNAL_TREE = BUTTRESS_TREES[1];

/** Carved archive inscription (registered anchor on the facade's front face). */
export const INSCRIPTION = { x: 9.23, z: -47.05, height: 2.6 };

/** Guardian encounter glade in front of the archive facade. */
export const GUARDIAN = { x: 5.8, z: -42.2, w: 3.05, h: 2.95 };

/** Sanctuary gateway atop its stepped plinth. */
export const GATE = { x: 1.2, z: -135.4, baseY: 2.3 };

/* --------------------------------------------------------------- terrain */

/** Analytic terrain height used by both the mesh and every placed prop. */
export function groundH(x: number, z: number): number {
  let h =
    0.34 * Math.sin(x * 0.17 + z * 0.055) +
    0.24 * Math.sin(x * 0.06 - z * 0.11 + 1.3) +
    0.11 * Math.sin(x * 0.42 + z * 0.29 + 0.4);

  // Valley walls rise away from the trail so the walk sits inside a bowl.
  const side = Math.max(0, Math.abs(x - trailX(z)) - 9);
  h += Math.min(5, side * side * 0.03);

  // The land climbs gently behind the sanctuary gate.
  h += Math.max(0, -z - 144) * 0.1;

  // Walking trail: a soft, slightly sunken earth ribbon.
  const td = Math.abs(x - trailX(z));
  const trail = 1 - smoothstep(1.3, 5.2, td);
  h = h * (1 - trail) + -0.04 * trail;

  // Pool basin.
  const pr = Math.sqrt(((x - POOL.x) / (POOL.rx * 1.05)) ** 2 + ((z - POOL.z) / (POOL.rz * 1.08)) ** 2);
  const basin = 1 - smoothstep(0.74, 1.1, pr);
  h = h * (1 - basin) + -0.62 * basin;

  // Stream channel through the journal grove.
  if (z < -90 && z > -128) {
    const sd = Math.abs(x - streamX(z));
    const carve = (1 - smoothstep(0.55, 2.1, sd)) * smoothstep(-90, -93, z) * smoothstep(-128, -122, z);
    h = h * (1 - carve) + -0.24 * carve;
  }

  // Sanctuary plinth clearing is flat in front of the gate.
  if (z < -130 && z > -139) {
    const flat = (1 - smoothstep(4.5, 8.0, Math.abs(x - GATE.x))) * smoothstep(-139, -135, z) * smoothstep(-130, -132.5, z);
    h = h * (1 - flat) + 0.04 * flat;
  }

  return h;
}

/** True when (x,z) falls inside the pool basin or the wet stream ribbon. */
export function inWater(x: number, z: number, margin = 1): boolean {
  const pr = Math.sqrt(((x - POOL.x) / (POOL.rx * margin)) ** 2 + ((z - POOL.z) / (POOL.rz * margin)) ** 2);
  if (pr < 1.05) return true;
  if (z < -90 && z > -126 && Math.abs(x - streamX(z)) < 1.35 * margin) return true;
  return false;
}
