/**
 * Neon World — walkable route and collision system.
 *
 * Kept dependency-free (no imports) so the exact same route and collision
 * solver can be exercised by Node checks, the Three.js engine and QA tooling.
 *
 * Coordinates: the route runs from `startZ` (entrance, +Z) toward `endZ`
 * (observation deck, -Z). Z decreases as scroll progress increases.
 */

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

export function smoothstep(a: number, b: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

export function routeZFromProgress(progress: number): number {
  const p = Math.max(0, Math.min(1, progress));
  return NEON_ROUTE.startZ + (NEON_ROUTE.endZ - NEON_ROUTE.startZ) * p;
}

export function progressFromRouteZ(z: number): number {
  return (
    (z - NEON_ROUTE.startZ) / (NEON_ROUTE.endZ - NEON_ROUTE.startZ)
  );
}

/** Raised observation deck height at a given world Z (0 before the ramp). */
export function deckHeightAt(z: number): number {
  if (z >= NEON_ROUTE.deckStartZ) return 0;
  if (z <= NEON_ROUTE.deckFullZ) return NEON_ROUTE.deckHeight;
  return (
    NEON_ROUTE.deckHeight *
    smoothstep(NEON_ROUTE.deckStartZ, NEON_ROUTE.deckFullZ, z)
  );
}

/** Centreline of the designated walkway. */
export function routeX(z: number): number {
  return Math.sin(z * 0.017) * 0.34 + Math.sin(z * 0.041 + 0.8) * 0.12;
}

/* ------------------------------------------------------------ walk route */

export type NeonWalkSurface =
  | "roadway"
  | "plaza"
  | "corridor"
  | "pathway"
  | "ramp"
  | "deck";

export type NeonWalkDistrictId =
  | "entrance"
  | "digital"
  | "technology"
  | "innovation"
  | "communication";

export interface NeonWalkSegment {
  id: string;
  district: NeonWalkDistrictId;
  surface: NeonWalkSurface;
  label: string;
  /** Higher Z boundary (entry side). */
  startZ: number;
  /** Lower Z boundary (exit side). */
  endZ: number;
  /** Half-width of the validated walkable corridor in metres. */
  halfWidth: number;
}

/**
 * One continuous corridor over real surfaces:
 * street → open plaza → technology corridor → innovation promenade →
 * station approach → access ramp → elevated observation deck.
 * Boundaries meet exactly, so no gap exists between surfaces.
 */
export const NEON_WALK_SEGMENTS: readonly NeonWalkSegment[] = [
  {
    id: "entrance-roadway",
    district: "entrance",
    surface: "roadway",
    label: "Neon City Entrance · central pedestrian lane",
    startZ: 10,
    endZ: -119.6,
    halfWidth: 2.85,
  },
  {
    id: "digital-plaza",
    district: "digital",
    surface: "plaza",
    label: "Digital District · open plaza promenade",
    startZ: -119.6,
    endZ: -249.2,
    halfWidth: 3.2,
  },
  {
    id: "technology-corridor",
    district: "technology",
    surface: "corridor",
    label: "Technology Core · server corridor",
    startZ: -249.2,
    endZ: -378.8,
    halfWidth: 3.2,
  },
  {
    id: "innovation-pathway",
    district: "innovation",
    surface: "pathway",
    label: "Innovation District · commercial walkway",
    startZ: -378.8,
    endZ: -508.4,
    halfWidth: 3.2,
  },
  {
    id: "communication-approach",
    district: "communication",
    surface: "pathway",
    label: "Communication Station · station approach",
    startZ: -508.4,
    endZ: -548,
    halfWidth: 3.2,
  },
  {
    id: "communication-ramp",
    district: "communication",
    surface: "ramp",
    label: "Communication Station · access ramp",
    startZ: -548,
    endZ: -592,
    halfWidth: 2.8,
  },
  {
    id: "communication-deck",
    district: "communication",
    surface: "deck",
    label: "Communication Station · observation deck",
    startZ: -592,
    endZ: -638,
    halfWidth: 3.2,
  },
] as const;

/** Camera/visitor footprint radius used for every collision query. */
export const NEON_PLAYER_RADIUS = 0.38;
/** Vertical slice of the visitor body checked against solid geometry. */
export const NEON_BODY_MIN_HEIGHT = 0.06;
export const NEON_BODY_MAX_HEIGHT = 1.84;
/** Maximum distance between swept collision samples (metres). */
export const NEON_SWEEP_STEP = 0.3;

export interface NeonWalkSample {
  progress: number;
  centerX: number;
  z: number;
  floorY: number;
  halfWidth: number;
  allowedHalf: number;
  segmentId: string;
  district: NeonWalkDistrictId;
  surface: NeonWalkSurface;
  label: string;
}

export function segmentAtZ(z: number): NeonWalkSegment {
  const clampedZ = Math.max(NEON_ROUTE.endZ, Math.min(NEON_ROUTE.startZ, z));
  for (const segment of NEON_WALK_SEGMENTS) {
    if (clampedZ <= segment.startZ && clampedZ >= segment.endZ) return segment;
  }
  return clampedZ > NEON_WALK_SEGMENTS[0].startZ
    ? NEON_WALK_SEGMENTS[0]
    : NEON_WALK_SEGMENTS[NEON_WALK_SEGMENTS.length - 1];
}

export function sampleNeonRoute(
  progress: number,
  radius = NEON_PLAYER_RADIUS,
): NeonWalkSample {
  const p = Math.max(0, Math.min(1, progress));
  const z = routeZFromProgress(p);
  const segment = segmentAtZ(z);
  return {
    progress: p,
    centerX: routeX(z),
    z,
    floorY: deckHeightAt(z),
    halfWidth: segment.halfWidth,
    allowedHalf: Math.max(0, segment.halfWidth - radius),
    segmentId: segment.id,
    district: segment.district,
    surface: segment.surface,
    label: segment.label,
  };
}

/* --------------------------------------------------------- solid objects */

export type NeonColliderKind =
  | "building"
  | "structure"
  | "pillar"
  | "barrier"
  | "railing"
  | "curb"
  | "street-furniture"
  | "vehicle"
  | "robot";

/**
 * Oriented box collider. `rotY` follows Three.js' Y rotation convention.
 * Purely decorative effects (rain, motes, steam, glow sprites, translucent
 * holographic signs and the core light ring) intentionally have no collider.
 */
export interface NeonColliderSpec {
  id: string;
  kind: NeonColliderKind;
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  rotY?: number;
  label?: string;
}

const GRID_CELL = 8;

function gridKey(cx: number, cz: number): number {
  return cx * 100003 + cz;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function colliderVerticalOverlap(
  collider: NeonColliderSpec,
  yMin: number,
  yMax: number,
): boolean {
  const top = collider.y + collider.h / 2;
  const bottom = collider.y - collider.h / 2;
  return top > yMin && bottom < yMax;
}

/** Circle vs oriented box in the XZ plane. */
export function circleIntersectsCollider(
  collider: NeonColliderSpec,
  x: number,
  z: number,
  radius: number,
): boolean {
  const rot = collider.rotY ?? 0;
  const cos = Math.cos(rot);
  const sin = Math.sin(rot);
  const dx = x - collider.x;
  const dz = z - collider.z;
  const lx = cos * dx - sin * dz;
  const lz = sin * dx + cos * dz;
  const hw = collider.w / 2;
  const hd = collider.d / 2;
  const qx = clamp(lx, -hw, hw);
  const qz = clamp(lz, -hd, hd);
  const ox = lx - qx;
  const oz = lz - qz;
  return ox * ox + oz * oz < radius * radius;
}

/** Push a circle out of an oriented box along the shortest separation. */
export function pushCircleOutOfCollider(
  collider: NeonColliderSpec,
  x: number,
  z: number,
  radius: number,
): { x: number; z: number } {
  const rot = collider.rotY ?? 0;
  const cos = Math.cos(rot);
  const sin = Math.sin(rot);
  const dx = x - collider.x;
  const dz = z - collider.z;
  let lx = cos * dx - sin * dz;
  let lz = sin * dx + cos * dz;
  const hw = collider.w / 2;
  const hd = collider.d / 2;
  const eps = 0.002;

  if (Math.abs(lx) <= hw && Math.abs(lz) <= hd) {
    // Centre is inside the box: leave through the nearest face.
    const toLeft = lx + hw;
    const toRight = hw - lx;
    const toBack = lz + hd;
    const toFront = hd - lz;
    const nearest = Math.min(toLeft, toRight, toBack, toFront);
    if (nearest === toLeft) lx = -hw - radius - eps;
    else if (nearest === toRight) lx = hw + radius + eps;
    else if (nearest === toBack) lz = -hd - radius - eps;
    else lz = hd + radius + eps;
  } else {
    const qx = clamp(lx, -hw, hw);
    const qz = clamp(lz, -hd, hd);
    const ox = lx - qx;
    const oz = lz - qz;
    const distSq = ox * ox + oz * oz;
    if (distSq >= radius * radius) return { x, z };
    const dist = Math.sqrt(distSq);
    if (dist < 1e-6) {
      lx = qx + (qx >= 0 ? radius + eps : -radius - eps);
      lz = qz;
    } else {
      const push = radius - dist + eps;
      lx += (ox / dist) * push;
      lz += (oz / dist) * push;
    }
  }

  return {
    x: collider.x + cos * lx + sin * lz,
    z: collider.z - sin * lx + cos * lz,
  };
}

export class NeonCollisionWorld {
  private readonly grid = new Map<number, NeonColliderSpec[]>();
  private readonly staticIds = new WeakMap<NeonColliderSpec, number>();
  private readonly staticColliders: readonly NeonColliderSpec[];
  private dynamicColliders: NeonColliderSpec[] = [];
  readonly countsByKind: Record<string, number> = {};

  constructor(staticColliders: readonly NeonColliderSpec[]) {
    this.staticColliders = staticColliders;
    for (let index = 0; index < staticColliders.length; index += 1) {
      const collider = staticColliders[index];
      this.staticIds.set(collider, index);
      this.countsByKind[collider.kind] =
        (this.countsByKind[collider.kind] ?? 0) + 1;
      const rot = collider.rotY ?? 0;
      const cos = Math.abs(Math.cos(rot));
      const sin = Math.abs(Math.sin(rot));
      const halfX = cos * (collider.w / 2) + sin * (collider.d / 2);
      const halfZ = sin * (collider.w / 2) + cos * (collider.d / 2);
      const minX = Math.floor((collider.x - halfX) / GRID_CELL);
      const maxX = Math.floor((collider.x + halfX) / GRID_CELL);
      const minZ = Math.floor((collider.z - halfZ) / GRID_CELL);
      const maxZ = Math.floor((collider.z + halfZ) / GRID_CELL);
      for (let cx = minX; cx <= maxX; cx += 1) {
        for (let cz = minZ; cz <= maxZ; cz += 1) {
          const key = gridKey(cx, cz);
          const bucket = this.grid.get(key);
          if (bucket) bucket.push(collider);
          else this.grid.set(key, [collider]);
        }
      }
    }
  }

  get staticCount(): number {
    return this.staticColliders.length;
  }

  get dynamicCount(): number {
    return this.dynamicColliders.length;
  }

  setDynamic(colliders: NeonColliderSpec[]): void {
    this.dynamicColliders = colliders;
  }

  private forEachNear(
    x: number,
    z: number,
    radius: number,
    yMin: number,
    yMax: number,
    visit: (collider: NeonColliderSpec) => boolean,
  ): boolean {
    const minX = Math.floor((x - radius) / GRID_CELL);
    const maxX = Math.floor((x + radius) / GRID_CELL);
    const minZ = Math.floor((z - radius) / GRID_CELL);
    const maxZ = Math.floor((z + radius) / GRID_CELL);
    const seen = new Set<number>();
    for (let cx = minX; cx <= maxX; cx += 1) {
      for (let cz = minZ; cz <= maxZ; cz += 1) {
        const bucket = this.grid.get(gridKey(cx, cz));
        if (!bucket) continue;
        for (const collider of bucket) {
          // Index identity in the static list avoids duplicate tests across cells.
          const marker = this.staticIds.get(collider);
          if (marker === undefined || seen.has(marker)) continue;
          seen.add(marker);
          if (!colliderVerticalOverlap(collider, yMin, yMax)) continue;
          if (visit(collider)) return true;
        }
      }
    }
    for (const collider of this.dynamicColliders) {
      if (!colliderVerticalOverlap(collider, yMin, yMax)) continue;
      if (visit(collider)) return true;
    }
    return false;
  }

  /** Solid collider at the visitor's location, or null when clear. */
  collidesAt(
    x: number,
    z: number,
    floorY: number,
    radius = NEON_PLAYER_RADIUS,
  ): NeonColliderSpec | null {
    const yMin = floorY + NEON_BODY_MIN_HEIGHT;
    const yMax = floorY + NEON_BODY_MAX_HEIGHT;
    let hit: NeonColliderSpec | null = null;
    this.forEachNear(x, z, radius, yMin, yMax, (collider) => {
      if (!circleIntersectsCollider(collider, x, z, radius)) return false;
      hit = collider;
      return true;
    });
    return hit;
  }

  /** True when the point is inside any solid, ignoring the body height slice. */
  solidAtPoint(x: number, y: number, z: number, radius = 0.02): NeonColliderSpec | null {
    let hit: NeonColliderSpec | null = null;
    this.forEachNear(x, z, radius, y, y + 0.001, (collider) => {
      if (!circleIntersectsCollider(collider, x, z, radius)) return false;
      hit = collider;
      return true;
    });
    return hit;
  }

  pushOut(
    collider: NeonColliderSpec,
    x: number,
    z: number,
    radius = NEON_PLAYER_RADIUS,
  ): { x: number; z: number } {
    return pushCircleOutOfCollider(collider, x, z, radius);
  }
}

/* ----------------------------------------------------- deterministic pose */

export interface NeonWalkPose {
  progress: number;
  x: number;
  z: number;
  floorY: number;
  centerX: number;
  lateralOffset: number;
  halfWidth: number;
  allowedHalf: number;
  segmentId: string;
  district: NeonWalkDistrictId;
  surface: NeonWalkSurface;
  label: string;
  /** False only when no collision-free position exists at this Z. */
  safe: boolean;
  /** A solid (or corridor boundary) was detected before applying this pose. */
  collision: boolean;
  /** The proposed position needed a collision/boundary correction. */
  corrected: boolean;
  boundaryClamped: boolean;
  blockedBy: string | null;
}

/**
 * Resolve a deterministic, trace-validated pose for a route progress value.
 * Movement stays on the route; lateral offsets are clamped to the walkable
 * corridor and any solid overlap is pushed out smoothly.
 */
export function resolveNeonWalkPose(
  world: NeonCollisionWorld,
  progress: number,
  lateralOffset = 0,
  radius = NEON_PLAYER_RADIUS,
): NeonWalkPose {
  const sample = sampleNeonRoute(progress, radius);
  const requested = Number.isFinite(lateralOffset) ? lateralOffset : 0;
  const clampedOffset = clamp(requested, -sample.allowedHalf, sample.allowedHalf);
  const boundaryClamped = Math.abs(clampedOffset - requested) > 1e-6;
  let x = sample.centerX + clampedOffset;
  let hit = world.collidesAt(x, sample.z, sample.floorY, radius);
  const collided = hit !== null;
  let corrected = boundaryClamped;
  let blockedBy: string | null = null;

  for (let i = 0; i < 6 && hit; i += 1) {
    const pushed = world.pushOut(hit, x, sample.z, radius);
    x = clamp(pushed.x, sample.centerX - sample.allowedHalf, sample.centerX + sample.allowedHalf);
    corrected = true;
    hit = world.collidesAt(x, sample.z, sample.floorY, radius);
  }

  if (hit) {
    // The full lateral corridor is blocked: only the centreline can recover.
    const centerHit = world.collidesAt(sample.centerX, sample.z, sample.floorY, radius);
    if (!centerHit) {
      x = sample.centerX;
      hit = null;
      corrected = true;
    } else {
      blockedBy = centerHit.id;
    }
  }

  const safe = hit === null;
  return {
    progress: sample.progress,
    x: safe ? x : sample.centerX,
    z: sample.z,
    floorY: sample.floorY,
    centerX: sample.centerX,
    lateralOffset: x - sample.centerX,
    halfWidth: sample.halfWidth,
    allowedHalf: sample.allowedHalf,
    segmentId: sample.segmentId,
    district: sample.district,
    surface: sample.surface,
    label: sample.label,
    safe,
    collision: collided,
    corrected,
    boundaryClamped,
    blockedBy,
  };
}

/* ------------------------------------------------------------- validation */

export interface NeonRouteViolation {
  progress: number;
  z: number;
  x: number;
  floorY: number;
  kind: "collider" | "floor-jump" | "segment-gap" | "corridor-edge";
  detail: string;
}

export interface NeonRouteValidation {
  valid: boolean;
  samples: number;
  violations: NeonRouteViolation[];
  segments: string[];
}

/** Preflight the entire route corridor against static colliders. */
export function validateNeonWalkRoute(
  world: NeonCollisionWorld,
  stepMeters = 0.25,
  radius = NEON_PLAYER_RADIUS + 0.04,
): NeonRouteValidation {
  const span = Math.abs(NEON_ROUTE.endZ - NEON_ROUTE.startZ);
  const steps = Math.max(1, Math.ceil(span / stepMeters));
  const violations: NeonRouteViolation[] = [];
  const seenSegments = new Set<string>();
  let previousFloor: number | null = null;
  let previousProgress = 0;

  for (let i = 0; i <= steps; i += 1) {
    const progress = i / steps;
    const sample = sampleNeonRoute(progress, radius);
    seenSegments.add(sample.segmentId);

    if (previousFloor !== null) {
      const expectedMax = Math.abs(progress - previousProgress) * span * 0.12;
      const delta = Math.abs(sample.floorY - previousFloor);
      if (delta > Math.max(0.03, expectedMax)) {
        violations.push({
          progress,
          z: sample.z,
          x: sample.centerX,
          floorY: sample.floorY,
          kind: "floor-jump",
          detail: `Surface discontinuity ${delta.toFixed(3)}m at z=${sample.z.toFixed(2)}`,
        });
      }
    }

    // Check centre, both corridor edges and intermediate lanes.
    const lateralSamples = [-1, -0.5, 0, 0.5, 1];
    for (const fraction of lateralSamples) {
      const x = sample.centerX + sample.allowedHalf * fraction;
      const hit = world.collidesAt(x, sample.z, sample.floorY, radius);
      if (hit) {
        violations.push({
          progress,
          z: sample.z,
          x,
          floorY: sample.floorY,
          kind: "collider",
          detail: `${hit.kind}:${hit.id}${hit.label ? ` (${hit.label})` : ""}`,
        });
        if (violations.length > 24) {
          return {
            valid: false,
            samples: i + 1,
            violations,
            segments: Array.from(seenSegments),
          };
        }
      }
    }
    previousFloor = sample.floorY;
    previousProgress = progress;
  }

  for (const segment of NEON_WALK_SEGMENTS) {
    if (!seenSegments.has(segment.id)) {
      violations.push({
        progress: 0,
        z: segment.startZ,
        x: routeX(segment.startZ),
        floorY: deckHeightAt(segment.startZ),
        kind: "segment-gap",
        detail: `No route sample covered ${segment.id}`,
      });
    }
  }

  return {
    valid: violations.length === 0,
    samples: steps + 1,
    violations,
    segments: Array.from(seenSegments),
  };
}

/**
 * Check one dynamic solid (vehicle / robot) against the full walkable corridor.
 * Used to prove moving traffic never crosses the visitor's allowed space.
 */
export function dynamicColliderViolatesWalkRoute(
  collider: NeonColliderSpec,
  radius = NEON_PLAYER_RADIUS + 0.04,
): boolean {
  const rot = collider.rotY ?? 0;
  const cos = Math.abs(Math.cos(rot));
  const sin = Math.abs(Math.sin(rot));
  const halfX = cos * (collider.w / 2) + sin * (collider.d / 2);
  const halfZ = sin * (collider.w / 2) + cos * (collider.d / 2);
  const top = collider.z + halfZ;
  const bottom = collider.z - halfZ;
  if (bottom > NEON_ROUTE.startZ || top < NEON_ROUTE.endZ) return false;
  // Higher than the tallest possible visitor body on the raised deck.
  if (collider.y - collider.h / 2 > NEON_ROUTE.deckHeight + NEON_BODY_MAX_HEIGHT) {
    return false;
  }
  if (collider.y + collider.h / 2 < NEON_BODY_MIN_HEIGHT) return false;
  const maxViewX = 4.2;
  if (collider.x - halfX > maxViewX || collider.x + halfX < -maxViewX) return false;

  const zHigh = Math.min(NEON_ROUTE.startZ, top);
  const zLow = Math.max(NEON_ROUTE.endZ, bottom);
  const steps = Math.max(1, Math.ceil(Math.abs(zHigh - zLow) / 0.25));
  for (let i = 0; i <= steps; i += 1) {
    const z = zHigh + ((zLow - zHigh) * i) / steps;
    const sample = sampleNeonRoute(progressFromRouteZ(z), radius);
    const yMin = sample.floorY + NEON_BODY_MIN_HEIGHT;
    const yMax = sample.floorY + NEON_BODY_MAX_HEIGHT;
    if (!colliderVerticalOverlap(collider, yMin, yMax)) continue;
    const lateralSteps = Math.max(2, Math.ceil((sample.allowedHalf * 2) / 0.35));
    for (let j = 0; j <= lateralSteps; j += 1) {
      const x = sample.centerX - sample.allowedHalf +
        (sample.allowedHalf * 2 * j) / lateralSteps;
      if (circleIntersectsCollider(collider, x, z, radius)) return true;
    }
  }
  return false;
}
