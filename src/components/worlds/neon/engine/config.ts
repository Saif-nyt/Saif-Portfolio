/**
 * Neon World — configuration constants shared by the city engine and UI.
 *
 * All geometry, textures and lighting for Neon World are procedural; the
 * world is isolated under `src/components/worlds/neon/` and `neon-world.css`.
 */

export const NEON_PALETTE = {
  bg: "#050711",
  deep: "#0A1020",
  secondary: "#10182A",
  cyan: "#00E5FF",
  blue: "#246BFD",
  purple: "#9B5CFF",
  magenta: "#FF36B7",
  text: "#EAF6FF",
  dim: "#A8B5C9",
} as const;

export type NeonDistrictId =
  | "entrance"
  | "digital"
  | "technology"
  | "innovation"
  | "communication";

export interface NeonDistrictConfig {
  id: NeonDistrictId;
  index: string;
  number: string;
  name: string;
  shortName: string;
  label: string;
  tagline: string;
  accent: "cyan" | "blue" | "purple" | "magenta";
  anchor: string;
}

export const NEON_DISTRICTS: readonly NeonDistrictConfig[] = [
  {
    id: "entrance",
    index: "01",
    number: "01",
    name: "Neon City Entrance",
    shortName: "Entrance",
    label: "Neon City Entrance",
    tagline: "A living megacity after dark.",
    accent: "cyan",
    anchor: "neon-entrance",
  },
  {
    id: "digital",
    index: "02",
    number: "02",
    name: "Digital District",
    shortName: "Digital",
    label: "Digital District",
    tagline: "Glass plazas and public data terminals.",
    accent: "blue",
    anchor: "neon-digital",
  },
  {
    id: "technology",
    index: "03",
    number: "03",
    name: "Technology Core",
    shortName: "Tech Core",
    label: "Technology Core",
    tagline: "The infrastructure behind the interface.",
    accent: "cyan",
    anchor: "neon-technology",
  },
  {
    id: "innovation",
    index: "04",
    number: "04",
    name: "Innovation District",
    shortName: "Innovation",
    label: "Innovation District",
    tagline: "Project displays along the commercial spine.",
    accent: "magenta",
    anchor: "neon-innovation",
  },
  {
    id: "communication",
    index: "05",
    number: "05",
    name: "Communication Station",
    shortName: "Comm Station",
    label: "Communication Station",
    tagline: "A signal tower above the city.",
    accent: "purple",
    anchor: "neon-communication",
  },
] as const;

export const DISTRICT_COUNT = NEON_DISTRICTS.length;

export const NEON_ROUTE = {
  startZ: 10,
  endZ: -638,
  eyeHeight: 1.72,
  deckStartZ: -548,
  deckFullZ: -592,
  deckHeight: 3.2,
  deckEndZ: -684,
  streetHalfWidth: 9,
  sidewalkWidth: 3.4,
} as const;

/** Equal scroll slices per district along the single continuous route. */
export const DISTRICT_PROGRESS = 1 / DISTRICT_COUNT;

export function routeZFromProgress(progress: number): number {
  const p = Math.max(0, Math.min(1, progress));
  return NEON_ROUTE.startZ + (NEON_ROUTE.endZ - NEON_ROUTE.startZ) * p;
}

export function progressFromRouteZ(z: number): number {
  return (
    (z - NEON_ROUTE.startZ) / (NEON_ROUTE.endZ - NEON_ROUTE.startZ)
  );
}

export function districtIndexFromProgress(progress: number): number {
  const p = Math.max(0, Math.min(0.999999, progress));
  return Math.min(DISTRICT_COUNT - 1, Math.floor(p * DISTRICT_COUNT));
}

export function districtFromProgress(progress: number): NeonDistrictId {
  return NEON_DISTRICTS[districtIndexFromProgress(progress)].id;
}

export function smoothstep(a: number, b: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/** Raised observation deck height at a given world Z (0 before the ramp). */
export function deckHeightAt(z: number): number {
  if (z >= NEON_ROUTE.deckStartZ) return 0;
  if (z <= NEON_ROUTE.deckFullZ) return NEON_ROUTE.deckHeight;
  return (
    NEON_ROUTE.deckHeight *
    smoothstep(NEON_ROUTE.deckFullZ, NEON_ROUTE.deckStartZ, z)
  );
}

export function districtForZ(z: number): NeonDistrictId {
  const p = progressFromRouteZ(z);
  return districtFromProgress(Math.max(0, Math.min(1, p)));
}

/** Palette lookup used by Three.js color values. */
export const NEON_HEX = {
  cyan: 0x00e5ff,
  blue: 0x246bfd,
  purple: 0x9b5cff,
  magenta: 0xff36b7,
  text: 0xeaf6ff,
  dim: 0xa8b5c9,
  bg: 0x050711,
  deep: 0x0a1020,
  secondary: 0x10182a,
} as const;

export const NEON_COMM_TOWER = {
  x: 8.4,
  z: -668,
  height: 64,
} as const;

export const NEON_DISTRICT_ACCENT: Record<NeonDistrictId, number> = {
  entrance: NEON_HEX.cyan,
  digital: NEON_HEX.blue,
  technology: NEON_HEX.cyan,
  innovation: NEON_HEX.magenta,
  communication: NEON_HEX.purple,
};
