/**
 * Living Forest journey configuration.
 *
 * Each scroll chapter of the 2D home page is one landmark. Art ships as four
 * independent photographic plates per landmark (sky, land, frame, fg) at two
 * art-directed crops (desktop / mobile); GSAP moves each plate at its own
 * depth so scrolling reads as walking forward through one continuous
 * environment.
 *
 * `atmosphere` describes the living layer around each plate: where the key
 * light sits, how strong the volumetric rays / drifting haze / motes /
 * falling leaves are, and whether distant birds cross the sky. Ambient motion
 * runs on its own clock (CSS + canvas + the waterfall shader) and never
 * depends on scroll position — scroll only drives the camera journey.
 */

export type JourneySceneId = "entrance" | "explorer" | "skills" | "forest" | "final";
export type LandmarkId = "heart-tree" | "canopy-settlement" | "sanctuary" | "waterfall" | "observatory";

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
  /** Seconds per distant bird flock fly-by (0 disables birds). */
  birds: number;
  /** "r, g, b" used by light rays and key-light bloom. */
  tint: string;
  /** "r, g, b" used by drifting haze. */
  hazeTint: string;
  /** Falling-leaf palette (green / amber / earthy). */
  leafColors: string[];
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
}

export const JOURNEY_SCENES: ForestScene[] = [
  {
    id: "entrance",
    landmark: "heart-tree",
    number: "01",
    label: "The Ancient Heart Tree",
    short: "Heart Tree",
    note: "Arrival",
    href: "#journey-entrance",
    bend: 1,
    accent: "#36C9C0",
    atmosphere: {
      lightX: 36,
      lightY: 6,
      rays: 0.85,
      haze: 0.5,
      motes: 1.05,
      leaves: 0.55,
      birds: 0,
      tint: "255, 231, 186",
      hazeTint: "186, 224, 210",
      leafColors: ["#6e9b45", "#b8913f", "#4a7c53"],
    },
  },
  {
    id: "explorer",
    landmark: "canopy-settlement",
    number: "02",
    label: "The Canopy Settlement",
    short: "Canopy",
    note: "Roots & Story",
    href: "#journey-explorer",
    bend: -1,
    accent: "#D5B98A",
    atmosphere: {
      lightX: 56,
      lightY: 8,
      rays: 0.9,
      haze: 0.45,
      motes: 0.8,
      leaves: 0.85,
      birds: 34,
      tint: "255, 226, 176",
      hazeTint: "196, 226, 210",
      leafColors: ["#79a446", "#c49a48", "#517f53"],
    },
  },
  {
    id: "skills",
    landmark: "sanctuary",
    number: "03",
    label: "The Forgotten Sanctuary",
    short: "Sanctuary",
    note: "Capabilities & Services",
    href: "#journey-skills",
    bend: 1,
    accent: "#8B75C9",
    atmosphere: {
      lightX: 24,
      lightY: 14,
      rays: 0.72,
      haze: 0.72,
      motes: 1.0,
      leaves: 0.4,
      birds: 0,
      tint: "214, 226, 255",
      hazeTint: "184, 204, 232",
      leafColors: ["#568357", "#93804a", "#44695a"],
    },
  },
  {
    id: "forest",
    landmark: "waterfall",
    number: "04",
    label: "The Waterfall Crossing",
    short: "Waterfall",
    note: "Work, Process & Field Notes",
    href: "#journey-forest",
    bend: -1,
    accent: "#6FE3D2",
    atmosphere: {
      lightX: 52,
      lightY: 2,
      rays: 0.8,
      haze: 0.85,
      motes: 0.55,
      leaves: 0.3,
      birds: 31,
      tint: "222, 240, 240",
      hazeTint: "194, 228, 226",
      leafColors: ["#58885c", "#9a8446"],
    },
  },
  {
    id: "final",
    landmark: "observatory",
    number: "05",
    label: "The Forest Observatory",
    short: "Observatory",
    note: "Let's Build Together",
    href: "#journey-final",
    bend: 1,
    accent: "#D5B98A",
    atmosphere: {
      lightX: 18,
      lightY: 20,
      rays: 0.88,
      haze: 0.9,
      motes: 0.95,
      leaves: 0.12,
      birds: 29,
      tint: "255, 214, 170",
      hazeTint: "174, 196, 222",
      leafColors: ["#497560", "#8c7a4c"],
    },
  },
];

export const LAYER_NAMES = ["sky", "land", "frame", "fg"] as const;
export type LayerName = (typeof LAYER_NAMES)[number];
