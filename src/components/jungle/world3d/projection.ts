/**
 * Tiny shared registry for DOM elements that sit above the WebGL world and
 * need to follow a 3D anchor (e.g. the temple inscription marker). The world
 * registers a projector on mount and clears it on dispose; overlays poll the
 * projector inside their own rAF loop without touching Three.js directly.
 */
export interface ScreenAnchor {
  x: number;
  y: number;
  visible: boolean;
}

type Projector = (name: string) => ScreenAnchor | null;

let projector: Projector | null = null;

export function registerAnchorProjector(fn: Projector): () => void {
  projector = fn;
  return () => {
    if (projector === fn) projector = null;
  };
}

export function projectAnchor(name: string): ScreenAnchor | null {
  return projector ? projector(name) : null;
}
