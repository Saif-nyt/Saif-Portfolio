/**
 * The Forgotten Jungle — configuration for the seven-chapter quick-mode
 * journey.
 *
 * Each chapter is one camera station on the same continuous 3D trail (see
 * `world3d/config.ts` for coordinates). Scroll moves the camera between
 * stations; the environment and its wildlife run on their own clock
 * (see `world.ts`).
 */

export type JourneySceneId =
  | "entrance"
  | "clearing"
  | "archive"
  | "workshop"
  | "waterfall"
  | "journal"
  | "sanctuary";

export interface ForestScene {
  id: JourneySceneId;
  number: string;
  /** Landmark name shown in the HUD and chapter markers. */
  label: string;
  /** Short label for compact rails. */
  short: string;
  /** Chapter role in the portfolio narrative. */
  note: string;
  /** Anchor id of the chapter element in the page. */
  href: string;
  accent: string;
}

export const JOURNEY_SCENES: ForestScene[] = [
  {
    id: "entrance",
    number: "01",
    label: "The Forgotten Entrance",
    short: "Entrance",
    note: "A living portfolio",
    href: "#journey-entrance",
    accent: "#55C9BC",
  },
  {
    id: "clearing",
    number: "02",
    label: "The Explorer's Clearing",
    short: "Clearing",
    note: "Story & approach",
    href: "#journey-clearing",
    accent: "#9DB37F",
  },
  {
    id: "archive",
    number: "03",
    label: "The Ancient Archive",
    short: "Archive",
    note: "Capabilities & guardian",
    href: "#journey-archive",
    accent: "#E3B77B",
  },
  {
    id: "workshop",
    number: "04",
    label: "The Hidden Workshop",
    short: "Workshop",
    note: "Services & craft",
    href: "#journey-workshop",
    accent: "#D9A56C",
  },
  {
    id: "waterfall",
    number: "05",
    label: "The Waterfall Crossing",
    short: "Waterfall",
    note: "Selected work",
    href: "#journey-waterfall",
    accent: "#6FB9C9",
  },
  {
    id: "journal",
    number: "06",
    label: "The Explorer's Journal",
    short: "Journal",
    note: "Process & field notes",
    href: "#journey-journal",
    accent: "#9CC7A6",
  },
  {
    id: "sanctuary",
    number: "07",
    label: "The Portfolio Sanctuary",
    short: "Sanctuary",
    note: "Let's build together",
    href: "#journey-sanctuary",
    accent: "#E3B77B",
  },
];

export const SCENE_IDS = JOURNEY_SCENES.map((scene) => scene.id);
