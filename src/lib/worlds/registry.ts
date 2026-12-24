export type WorldId =
  | "forest"
  | "three-d"
  | "neon"
  | "halloween"
  | "professional";

export type WorldStatus = "available" | "coming-soon";

export interface PortfolioWorld {
  id: WorldId;
  name: string;
  description: string;
  previewImage: string | null;
  route: string | null;
  status: WorldStatus;
  accent: string;
  theme: "forest" | "void" | "neon" | "halloween" | "professional";
}

export const WORLD_REGISTRY: readonly PortfolioWorld[] = [
  {
    id: "forest",
    name: "Forest World",
    description: "A cinematic, scroll-led portfolio rooted in an enchanted living landscape.",
    previewImage: "/assets/forest/heart-tree-desktop-land.webp",
    route: "/",
    status: "available",
    accent: "#63f5e7",
    theme: "forest",
  },
  {
    id: "three-d",
    name: "3D World",
    description: "An interactive spatial portfolio with procedural rooms and world navigation.",
    previewImage: "/assets/forest/canopy-settlement-desktop-land.webp",
    route: "/",
    status: "available",
    accent: "#82aaff",
    theme: "void",
  },
  {
    id: "neon",
    name: "Neon World",
    description: "A futuristic digital district built around motion, light and precision.",
    previewImage: null,
    route: "/neon",
    status: "available",
    accent: "#00f5ff",
    theme: "neon",
  },
  {
    id: "halloween",
    name: "Halloween World",
    description: "A seasonal portfolio experience shaped by mystery and midnight.",
    previewImage: null,
    route: null,
    status: "coming-soon",
    accent: "#ff8a28",
    theme: "halloween",
  },
  {
    id: "professional",
    name: "Professional World",
    description: "A clear, recruiter-focused portfolio for career and freelance opportunities.",
    previewImage: null,
    route: null,
    status: "coming-soon",
    accent: "#bfdcff",
    theme: "professional",
  },
] as const;
