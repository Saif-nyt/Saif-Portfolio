/**
 * Palette for the 2D portfolio's ambient alien environment.
 *
 * Dark is the signature bioluminescent night; light is the same ecosystem at a
 * misty dawn so the cream interface keeps its identity and contrast. Values are
 * consumed by both the WebGL scene and the CSS scrim so the two never drift.
 */

export interface BackdropPalette {
  isLight: boolean;
  /** Renderer clear colour, visible above the horizon. */
  sky: string;
  fog: string;
  fogDensity: number;
  /** Three ridge bands, near to far. */
  ridgeNear: string;
  ridgeMid: string;
  ridgeFar: string;
  rock: string;
  rockDark: string;
  moss: string;
  bark: string;
  leaf: string;
  leafDeep: string;
  glow: string;
  glowWarm: string;
  ambient: string;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  key: string;
  keyIntensity: number;
  /** Multiplier for every emissive / additive element. */
  glowIntensity: number;
  /** Vertical CSS scrim that keeps text legible over the scene. */
  scrim: string;
  /** Tint for the fixed vignette that frames the viewport. */
  vignette: string;
}

export const DARK_BACKDROP: BackdropPalette = {
  isLight: false,
  sky: "#040b0b",
  // Fog sits a touch lighter than the sky so distance reads as haze rather than
  // as the far ridges simply disappearing into black.
  fog: "#0a1b17",
  fogDensity: 0.0072,
  ridgeNear: "#071815",
  ridgeMid: "#0a201c",
  ridgeFar: "#0e2a25",
  rock: "#22352f",
  rockDark: "#0f1e1a",
  moss: "#265a45",
  bark: "#1d2d26",
  leaf: "#245d49",
  leafDeep: "#12332b",
  glow: "#63f5e7",
  glowWarm: "#ffb36b",
  ambient: "#a9e0da",
  hemiSky: "#164a43",
  hemiGround: "#03100d",
  hemiIntensity: 0.68,
  key: "#d3efe8",
  keyIntensity: 1.0,
  glowIntensity: 1,
  scrim:
    "radial-gradient(130% 100% at 50% 6%, rgba(4,11,11,0.04) 0%, rgba(4,11,11,0.28) 46%, rgba(4,11,11,0.6) 100%), linear-gradient(180deg, rgba(4,11,11,0.34) 0%, rgba(4,11,11,0.14) 35%, rgba(4,11,11,0.5) 100%)",
  vignette: "rgba(3,9,8,0.55)",
};

export const LIGHT_BACKDROP: BackdropPalette = {
  isLight: true,
  sky: "#e3ebe0",
  fog: "#e8eee3",
  fogDensity: 0.0052,
  ridgeNear: "#7e9787",
  ridgeMid: "#9aae9d",
  ridgeFar: "#bccbbd",
  rock: "#a8b5aa",
  rockDark: "#8b9a8d",
  moss: "#8aa392",
  bark: "#77857a",
  leaf: "#5f8069",
  leafDeep: "#46614f",
  glow: "#1c8f80",
  glowWarm: "#c98b4a",
  ambient: "#fff6e6",
  hemiSky: "#f2f7ec",
  hemiGround: "#aeb9a9",
  hemiIntensity: 0.85,
  key: "#fff3d8",
  keyIntensity: 1.25,
  glowIntensity: 0.42,
  scrim:
    "radial-gradient(130% 100% at 50% 6%, rgba(236,241,231,0.1) 0%, rgba(236,241,231,0.26) 48%, rgba(236,241,231,0.5) 100%), linear-gradient(180deg, rgba(238,243,233,0.3) 0%, rgba(238,243,233,0.12) 40%, rgba(238,243,233,0.4) 100%)",
  vignette: "rgba(224,231,220,0.42)",
};

export function backdropPalette(isLight: boolean): BackdropPalette {
  return isLight ? LIGHT_BACKDROP : DARK_BACKDROP;
}