/**
 * Living Forest — configuration for the six-chapter quick-mode journey.
 *
 * Every chapter is one photographic landmark with four depth plates (sky,
 * land, frame, fg). `atmosphere` drives the procedural weather / light layer;
 * `life` drives the wildlife and interactive set pieces mounted inside that
 * chapter's land plate (butterflies, birds, the temple lamp, the guardian,
 * bioluminescent flora, the water spirit, inscription hotspots).
 *
 * Scroll owns the camera. The environment owns its own clock (see world.ts).
 */

export type JourneySceneId =
  | "entrance"
  | "temple"
  | "guardian"
  | "waterfall"
  | "clearing"
  | "sanctuary";

export type LandmarkId =
  | "heart-tree"
  | "sanctuary"
  | "guardian-glade"
  | "waterfall"
  | "enchanted-clearing"
  | "sanctuary-gate";

export interface SceneAtmosphere {
  /** Key-light position as a percentage of the frame. */
  lightX: number;
  lightY: number;
  /** 0..1 — strength of the volumetric light shafts. */
  rays: number;
  /** 0..1 — drifting atmospheric haze. */
  haze: number;
  /** 0..1.4 — firefly / spore density multiplier. */
  motes: number;
  /** 0..1 — occasional falling leaves. */
  leaves: number;
  /** Seconds per distant bird flock fly-by (0 disables). */
  birds: number;
  /** "r, g, b" used by light rays and key-light bloom. */
  tint: string;
  /** "r, g, b" used by drifting haze. */
  hazeTint: string;
  /** Falling-leaf palette (green / amber / earthy). */
  leafColors: string[];
}

export interface FrondSpec {
  asset: "frond-a" | "frond-b" | "frond-c";
  corner: "tl" | "tr" | "bl" | "br";
  /** Width as a % of the viewport (clamped in CSS). */
  size: number;
  flip?: boolean;
  /** 0..1 opacity multiplier. */
  opacity?: number;
  /** Extra blur in px (near-camera foliage). */
  blur?: number;
}

export interface GlowPlantSpec {
  u: number;
  v: number;
  color: "teal" | "amber" | "lime";
  size: number;
}

export interface SceneLifeConfig {
  /** Butterflies patrolling around `butterflyAnchors` (land-plate UV). */
  butterflies?: number;
  butterflyAnchors?: Array<[number, number]>;
  /** Little forest spirit behaviour: hidden, peeks from temple foliage, or plays. */
  spirit?: "none" | "peek" | "play";
  /** Hiding / reappearing spots for the little spirit(s), in plate UV. */
  spiritSpots?: Array<[number, number]>;
  /** The Forest Guardian lives in this chapter's clearing. */
  guardian?: boolean;
  /** Distant guardian silhouette watching from the trees (scene 01). */
  guardianSilhouette?: boolean;
  /** Traditional oil lamp near the temple entrance (position + width in plate UV). */
  lamp?: { u: number; v: number; width: number };
  /** Kingfisher perches (feet position in plate UV + facing). */
  perches?: Array<{ u: number; v: number; flip?: boolean }>;
  /** Glowing inscription hotspot on the temple stone. */
  inscription?: { u: number; v: number };
  /** Rare water spirit in the waterfall mist. */
  waterSpirit?: boolean;
  /** Extra large firefly swarm count (enchanted clearing / sanctuary). */
  fireflies?: number;
  /** Restrained bioluminescent flora anchors (land-plate UV). */
  glowPlants?: GlowPlantSpec[];
  /** 0..1 twilight wash scrubbed in with chapter progress. */
  dusk?: number;
  /** Near-camera real foliage fronds moved by the wind system. */
  fronds?: FrondSpec[];
}

export interface ForestScene {
  id: JourneySceneId;
  landmark: LandmarkId;
  number: string;
  /** Full landmark name shown in the HUD and waypoints. */
  label: string;
  /** Short label for compact rails. */
  short: string;
  /** Chapter role in the portfolio narrative. */
  note: string;
  href: string;
  /** Lateral bias of the walking path (+1 bends right, -1 bends left). */
  bend: 1 | -1;
  accent: string;
  atmosphere: SceneAtmosphere;
  life: SceneLifeConfig;
  /** Art-directed overrides for the phone crops (different plate framing). */
  lifeMobile?: Partial<SceneLifeConfig>;
}

export const JOURNEY_SCENES: ForestScene[] = [
  {
    id: "entrance",
    landmark: "heart-tree",
    number: "01",
    label: "Entering the Forest",
    short: "Forest",
    note: "A living path",
    href: "#journey-entrance",
    bend: 1,
    accent: "#36C9C0",
    atmosphere: {
      lightX: 36,
      lightY: 6,
      rays: 0.88,
      haze: 0.5,
      motes: 1.05,
      leaves: 0.6,
      birds: 0,
      tint: "255, 231, 186",
      hazeTint: "186, 224, 210",
      leafColors: ["#6e9b45", "#b8913f", "#4a7c53"],
    },
    life: {
      butterflies: 4,
      butterflyAnchors: [
        [0.22, 0.78],
        [0.78, 0.66],
        [0.58, 0.84],
        [0.44, 0.62],
      ],
      guardianSilhouette: true,
      fronds: [
        { asset: "frond-c", corner: "tl", size: 22, opacity: 0.9, blur: 0.6 },
        { asset: "frond-a", corner: "br", size: 22, flip: true, opacity: 0.85, blur: 1.4 },
      ],
    },
    lifeMobile: {
      butterflyAnchors: [
        [0.2, 0.8],
        [0.7, 0.75],
        [0.5, 0.9],
      ],
    },
  },
  {
    id: "temple",
    landmark: "sanctuary",
    number: "02",
    label: "The Forgotten Temple",
    short: "Temple",
    note: "Roots & Story",
    href: "#journey-temple",
    bend: -1,
    accent: "#D5B98A",
    atmosphere: {
      lightX: 54,
      lightY: 12,
      rays: 0.8,
      haze: 0.55,
      motes: 0.85,
      leaves: 0.4,
      birds: 34,
      tint: "255, 216, 164",
      hazeTint: "196, 218, 212",
      leafColors: ["#79a446", "#c49a48", "#517f53"],
    },
    life: {
      butterflies: 3,
      butterflyAnchors: [
        [0.24, 0.55],
        [0.34, 0.42],
        [0.86, 0.62],
      ],
      spirit: "peek",
      spiritSpots: [
        [0.3, 0.42],
        [0.452, 0.255],
        [0.86, 0.25],
        [0.12, 0.62],
      ],
      lamp: { u: 0.578, v: 0.648, width: 0.05 },
      perches: [
        { u: 0.742, v: 0.614, flip: false },
        { u: 0.782, v: 0.503, flip: true },
      ],
      inscription: { u: 0.664, v: 0.318 },
      fronds: [
        { asset: "frond-a", corner: "tr", size: 24, opacity: 0.9, blur: 0.8 },
        { asset: "frond-b", corner: "bl", size: 20, opacity: 0.86, blur: 1.8 },
      ],
    },
    lifeMobile: {
      butterflyAnchors: [
        [0.2, 0.42],
        [0.3, 0.3],
        [0.86, 0.3],
      ],
      lamp: { u: 0.66, v: 0.665, width: 0.05 },
      perches: [
        { u: 0.705, v: 0.372, flip: false },
        { u: 0.445, v: 0.345, flip: true },
      ],
      inscription: { u: 0.71, v: 0.335 },
      spiritSpots: [
        [0.22, 0.42],
        [0.36, 0.33],
        [0.9, 0.2],
        [0.08, 0.6],
      ],
    },
  },
  {
    id: "guardian",
    landmark: "guardian-glade",
    number: "03",
    label: "The Guardian's Territory",
    short: "Guardian",
    note: "Capabilities & Services",
    href: "#journey-guardian",
    bend: 1,
    accent: "#D5B98A",
    atmosphere: {
      lightX: 42,
      lightY: 9,
      rays: 0.92,
      haze: 0.62,
      motes: 0.8,
      leaves: 0.5,
      birds: 32,
      tint: "255, 224, 168",
      hazeTint: "190, 218, 198",
      leafColors: ["#79a446", "#c49a48", "#517f53"],
    },
    life: {
      butterflies: 3,
      butterflyAnchors: [
        [0.86, 0.82],
        [0.9, 0.66],
        [0.2, 0.9],
      ],
      guardian: true,
      fronds: [
        { asset: "frond-b", corner: "br", size: 20, opacity: 0.86, blur: 1.6 },
        { asset: "frond-a", corner: "tl", size: 20, opacity: 0.88, blur: 0.8 },
      ],
    },
    lifeMobile: {
      butterflyAnchors: [
        [0.14, 0.86],
        [0.8, 0.82],
        [0.86, 0.6],
      ],
    },
  },
  {
    id: "waterfall",
    landmark: "waterfall",
    number: "04",
    label: "The Waterfall Discovery",
    short: "Waterfall",
    note: "Selected Work",
    href: "#journey-waterfall",
    bend: -1,
    accent: "#6FE3D2",
    atmosphere: {
      lightX: 52,
      lightY: 2,
      rays: 0.86,
      haze: 0.92,
      motes: 0.55,
      leaves: 0.28,
      birds: 31,
      tint: "222, 240, 240",
      hazeTint: "194, 228, 226",
      leafColors: ["#58885c", "#9a8446"],
    },
    life: {
      waterSpirit: true,
      fronds: [
        { asset: "frond-b", corner: "tl", size: 20, opacity: 0.84, blur: 1.2 },
        { asset: "frond-c", corner: "br", size: 17, flip: true, opacity: 0.8, blur: 1.8 },
      ],
    },
  },
  {
    id: "clearing",
    landmark: "enchanted-clearing",
    number: "05",
    label: "The Enchanted Clearing",
    short: "Clearing",
    note: "Process & Field Notes",
    href: "#journey-clearing",
    bend: 1,
    accent: "#8FDCFF",
    atmosphere: {
      lightX: 26,
      lightY: 7,
      rays: 0.62,
      haze: 0.95,
      motes: 1.1,
      leaves: 0.32,
      birds: 0,
      tint: "196, 224, 255",
      hazeTint: "148, 186, 226",
      leafColors: ["#4f7f7a", "#8f7c5a", "#466a7a"],
    },
    life: {
      butterflies: 3,
      butterflyAnchors: [
        [0.16, 0.5],
        [0.52, 0.46],
        [0.86, 0.42],
      ],
      spirit: "play",
      spiritSpots: [
        [0.1, 0.44],
        [0.46, 0.5],
        [0.82, 0.42],
        [0.3, 0.58],
      ],
      fireflies: 40,
      dusk: 0.42,
      glowPlants: [
        { u: 0.09, v: 0.5, color: "teal", size: 0.05 },
        { u: 0.24, v: 0.47, color: "lime", size: 0.04 },
        { u: 0.41, v: 0.455, color: "teal", size: 0.045 },
        { u: 0.6, v: 0.47, color: "amber", size: 0.035 },
        { u: 0.76, v: 0.57, color: "teal", size: 0.05 },
        { u: 0.92, v: 0.63, color: "lime", size: 0.04 },
        { u: 0.14, v: 0.74, color: "teal", size: 0.04 },
        { u: 0.47, v: 0.7, color: "teal", size: 0.035 },
        { u: 0.72, v: 0.33, color: "amber", size: 0.03 },
        { u: 0.34, v: 0.36, color: "lime", size: 0.03 },
      ],
      fronds: [
        { asset: "frond-a", corner: "tr", size: 22, opacity: 0.86, blur: 1.0 },
        { asset: "frond-b", corner: "bl", size: 20, opacity: 0.82, blur: 2.0 },
      ],
    },
    lifeMobile: {
      butterflyAnchors: [
        [0.18, 0.48],
        [0.5, 0.45],
        [0.82, 0.48],
      ],
      spiritSpots: [
        [0.12, 0.46],
        [0.62, 0.42],
        [0.86, 0.6],
        [0.3, 0.6],
      ],
      glowPlants: [
        { u: 0.12, v: 0.47, color: "teal", size: 0.12 },
        { u: 0.3, v: 0.44, color: "lime", size: 0.1 },
        { u: 0.52, v: 0.44, color: "teal", size: 0.11 },
        { u: 0.72, v: 0.47, color: "amber", size: 0.09 },
        { u: 0.9, v: 0.52, color: "teal", size: 0.11 },
        { u: 0.2, v: 0.6, color: "lime", size: 0.1 },
        { u: 0.75, v: 0.63, color: "teal", size: 0.11 },
        { u: 0.36, v: 0.7, color: "teal", size: 0.1 },
        { u: 0.12, v: 0.82, color: "teal", size: 0.1 },
        { u: 0.6, v: 0.8, color: "amber", size: 0.08 },
      ],
    },
  },
  {
    id: "sanctuary",
    landmark: "sanctuary-gate",
    number: "06",
    label: "The Portfolio Sanctuary",
    short: "Sanctuary",
    note: "Let's Build Together",
    href: "#journey-sanctuary",
    bend: 1,
    accent: "#F0C987",
    atmosphere: {
      lightX: 50,
      lightY: 6,
      rays: 0.92,
      haze: 0.78,
      motes: 0.95,
      leaves: 0.35,
      birds: 30,
      tint: "255, 222, 170",
      hazeTint: "214, 208, 186",
      leafColors: ["#6e9b5a", "#c0913f", "#4a7c5d"],
    },
    life: {
      butterflies: 3,
      butterflyAnchors: [
        [0.34, 0.78],
        [0.66, 0.72],
        [0.2, 0.62],
      ],
      fireflies: 26,
      glowPlants: [
        { u: 0.46, v: 0.72, color: "amber", size: 0.06 },
        { u: 0.53, v: 0.72, color: "amber", size: 0.05 },
        { u: 0.3, v: 0.84, color: "teal", size: 0.035 },
        { u: 0.7, v: 0.84, color: "teal", size: 0.035 },
      ],
      fronds: [
        { asset: "frond-b", corner: "tl", size: 22, opacity: 0.86, blur: 1.0 },
        { asset: "frond-c", corner: "br", size: 19, flip: true, opacity: 0.8, blur: 1.6 },
      ],
    },
    lifeMobile: {
      butterflyAnchors: [
        [0.3, 0.78],
        [0.68, 0.74],
        [0.2, 0.62],
      ],
      fireflies: 22,
      glowPlants: [
        { u: 0.46, v: 0.7, color: "amber", size: 0.1 },
        { u: 0.53, v: 0.7, color: "amber", size: 0.09 },
        { u: 0.2, v: 0.8, color: "teal", size: 0.07 },
        { u: 0.8, v: 0.82, color: "teal", size: 0.07 },
      ],
    },
  },
];

export const LAYER_NAMES = ["sky", "land", "frame", "fg"] as const;
export type LayerName = (typeof LAYER_NAMES)[number];

export const BUTTERFLY_SPECIES = [
  { name: "emerald", base: "#1f8f7a", edge: "#0a2c2a", accent: "#9ff0d8", span: 1.0 },
  { name: "amber", base: "#b9782a", edge: "#2a1608", accent: "#ffe0a0", span: 0.9 },
  { name: "glass", base: "#9fc9e8", edge: "#263c4e", accent: "#eef8ff", span: 0.85 },
  { name: "morpho", base: "#2f6fb5", edge: "#0a1830", accent: "#a8d6ff", span: 1.08 },
] as const;

export type ButterflySpecies = (typeof BUTTERFLY_SPECIES)[number];


/** Merge desktop + phone art direction for a chapter's life layer. */
export function sceneLife(scene: ForestScene, mobile: boolean): SceneLifeConfig {
  if (!mobile || !scene.lifeMobile) return scene.life;
  return { ...scene.life, ...scene.lifeMobile };
}
