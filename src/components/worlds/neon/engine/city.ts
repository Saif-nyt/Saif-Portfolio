import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Project } from "@/types";
import {
  NEON_COMM_TOWER,
  NEON_HEX,
  NEON_PALETTE,
  NEON_ROUTE,
  districtForZ,
} from "./config";
import {
  createHeroBillboardTexture,
  createInfoScreenTexture,
  createNeonRng,
  createProjectScreenTexture,
  createRadialGlowTexture,
  createScanlineTexture,
  createSignTexture,
  drawProjectCanvas,
  type FacadeMaterials,
  type NeonFonts,
} from "./textures";
import type { NeonColliderKind, NeonColliderSpec } from "./navigation";

const WINDOW_TILE = 24; // metres represented by one facade texture repeat

interface StripPalette {
  cyan: THREE.MeshBasicMaterial;
  blue: THREE.MeshBasicMaterial;
  purple: THREE.MeshBasicMaterial;
  magenta: THREE.MeshBasicMaterial;
  white: THREE.MeshBasicMaterial;
}

interface ScreenEntry {
  project: Project;
  canvas: HTMLCanvasElement;
  texture: THREE.CanvasTexture;
  material: THREE.MeshBasicMaterial;
  accent: string;
}

export interface NeonCityHandles {
  group: THREE.Group;
  projectScreens: THREE.Mesh[];
  colliders: NeonColliderSpec[];
  update: (time: number, camera: THREE.Camera) => void;
  setActiveProject?: (slug: string | null) => void;
}

type AddCityCollider = (
  kind: NeonColliderKind,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  rotY?: number,
  label?: string,
) => void;

function tileBoxUV(geometry: THREE.BoxGeometry, offsetU: number, offsetV: number): void {
  const pos = geometry.attributes.position as THREE.BufferAttribute;
  const nor = geometry.attributes.normal as THREE.BufferAttribute;
  const uv = geometry.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i += 1) {
    const nx = Math.abs(nor.getX(i));
    const ny = Math.abs(nor.getY(i));
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    let u: number;
    let v: number;
    if (ny > 0.5) {
      u = x / WINDOW_TILE + offsetU;
      v = z / WINDOW_TILE + offsetV;
    } else if (nx > 0.5) {
      u = z / WINDOW_TILE + offsetU;
      v = y / WINDOW_TILE + offsetV;
    } else {
      u = x / WINDOW_TILE + offsetU;
      v = y / WINDOW_TILE + offsetV;
    }
    uv.setXY(i, u, v);
  }
  uv.needsUpdate = true;
}

function makeTiledBox(
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  offsetU: number,
  offsetV: number,
): THREE.BoxGeometry {
  const geo = new THREE.BoxGeometry(w, h, d);
  tileBoxUV(geo, offsetU, offsetV);
  geo.translate(x, y, z);
  return geo;
}

function makePlainBox(
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
): THREE.BoxGeometry {
  const geo = new THREE.BoxGeometry(w, h, d);
  geo.translate(x, y, z);
  return geo;
}

function mergeInto(
  target: Map<string, THREE.BufferGeometry[]>,
  key: string,
  geometry: THREE.BufferGeometry,
): void {
  const list = target.get(key);
  if (list) list.push(geometry);
  else target.set(key, [geometry]);
}

/** Street-side building setback for each district (metres from centre line). */
function frontageAt(z: number): number {
  const district = districtForZ(z);
  if (district === "communication") return 38;
  if (district === "technology") return 14.2;
  if (district === "digital") {
    if (z < -132 && z > -232) return 23.5;
    return 19;
  }
  if (district === "innovation") {
    if (z < -388 && z > -510) return 20;
    return 18.5;
  }
  if (district === "entrance") return 17;
  return 16;
}

function createStripMaterials(): StripPalette {
  const make = (hex: number) =>
    new THREE.MeshBasicMaterial({
      color: hex,
      toneMapped: false,
      fog: true,
    });
  return {
    cyan: make(NEON_HEX.cyan),
    blue: make(NEON_HEX.blue),
    purple: make(NEON_HEX.purple),
    magenta: make(NEON_HEX.magenta),
    white: make(0xd9f4ff),
  };
}

function pickStrip(
  rng: () => number,
  district: ReturnType<typeof districtForZ>,
): keyof StripPalette {
  const roll = rng();
  if (district === "innovation") {
    return roll < 0.42 ? "magenta" : roll < 0.7 ? "purple" : roll < 0.9 ? "cyan" : "blue";
  }
  if (district === "digital") {
    return roll < 0.44 ? "blue" : roll < 0.76 ? "cyan" : roll < 0.9 ? "purple" : "magenta";
  }
  if (district === "technology") {
    return roll < 0.55 ? "cyan" : roll < 0.82 ? "blue" : roll < 0.94 ? "purple" : "magenta";
  }
  if (district === "communication") {
    return roll < 0.5 ? "purple" : roll < 0.78 ? "cyan" : roll < 0.92 ? "magenta" : "blue";
  }
  return roll < 0.4 ? "cyan" : roll < 0.66 ? "blue" : roll < 0.84 ? "magenta" : "purple";
}

function createScreenMaterial(texture: THREE.Texture): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    map: texture,
    toneMapped: false,
    transparent: false,
    fog: true,
  });
}

function addGlowSprite(
  group: THREE.Group,
  texture: THREE.Texture,
  x: number,
  y: number,
  z: number,
  color: number,
  scaleX: number,
  scaleY: number,
  opacity: number,
): THREE.Sprite {
  const material = new THREE.SpriteMaterial({
    map: texture,
    color,
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
    fog: true,
  });
  const sprite = new THREE.Sprite(material);
  sprite.position.set(x, y, z);
  sprite.scale.set(scaleX, scaleY, 1);
  group.add(sprite);
  return sprite;
}

function addBillboard(
  group: THREE.Group,
  texture: THREE.Texture,
  x: number,
  y: number,
  z: number,
  rotationY: number,
  width: number,
  height: number,
  accent: number,
  glowTexture: THREE.Texture,
  scanTexture?: THREE.Texture,
  addCollider?: AddCityCollider,
  colliderLabel?: string,
): { mesh: THREE.Mesh; overlay?: THREE.Mesh; glow: THREE.Sprite } {
  const housing = new THREE.Mesh(
    makePlainBox(0, 0, -0.3, width + 0.9, height + 0.9, 0.55),
    new THREE.MeshStandardMaterial({
      color: 0x081019,
      roughness: 0.48,
      metalness: 0.72,
    }),
  );
  housing.position.set(x, y, z);
  housing.rotation.y = rotationY;
  group.add(housing);
  // Housing is solid; the translucent scanline overlay is decorative.
  addCollider?.(
    "structure",
    x - 0.3 * Math.sin(rotationY),
    y,
    z - 0.3 * Math.cos(rotationY),
    width + 0.9,
    height + 0.9,
    0.55,
    rotationY,
    colliderLabel ?? "billboard housing",
  );

  const rim = new THREE.Mesh(
    new THREE.PlaneGeometry(width + 1.15, height + 1.15),
    new THREE.MeshBasicMaterial({
      color: accent,
      transparent: true,
      opacity: 0.24,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
      fog: true,
    }),
  );
  rim.position.set(x, y, z + 0.05);
  rim.rotation.y = rotationY;
  rim.renderOrder = 3;
  group.add(rim);

  const material = createScreenMaterial(texture);
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material);
  mesh.position.set(x, y, z + 0.08);
  mesh.rotation.y = rotationY;
  group.add(mesh);

  let overlay: THREE.Mesh | undefined;
  if (scanTexture) {
    overlay = new THREE.Mesh(
      new THREE.PlaneGeometry(width, height),
      new THREE.MeshBasicMaterial({
        map: scanTexture,
        transparent: true,
        opacity: 0.22,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
        fog: true,
      }),
    );
    overlay.position.set(x, y, z + 0.14);
    overlay.rotation.y = rotationY;
    overlay.renderOrder = 4;
    group.add(overlay);
  }

  const glow = addGlowSprite(
    group,
    glowTexture,
    x,
    y,
    z - 0.5,
    accent,
    width * 2.1,
    height * 2.5,
    0.3,
  );
  return { mesh, overlay, glow };
}

function addSign(
  group: THREE.Group,
  texture: THREE.Texture,
  x: number,
  y: number,
  z: number,
  rotationY: number,
  width: number,
  height: number,
): THREE.Mesh {
  const material = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    fog: true,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material);
  mesh.position.set(x, y, z);
  mesh.rotation.y = rotationY;
  mesh.renderOrder = 5;
  group.add(mesh);
  return mesh;
}

function addTower(
  target: Map<string, THREE.BufferGeometry[]>,
  rng: () => number,
  x: number,
  z: number,
  baseY: number,
  width: number,
  depth: number,
  height: number,
): void {
  // Tapered communications spire built from stacked faceted sections.
  const segments = 5;
  let y = baseY;
  let w = width;
  let d = depth;
  for (let i = 0; i < segments; i += 1) {
    const segH = height * (i === segments - 1 ? 0.26 : 0.74 / (segments - 1));
    const bw = w * (1 - i * 0.12);
    const bd = d * (1 - i * 0.12);
    const geo = new THREE.CylinderGeometry(
      Math.max(0.28, bw * 0.38),
      Math.max(0.4, bw * 0.52),
      segH,
      8,
      1,
       false,
    );
    geo.translate(x, y + segH / 2, z);
    mergeInto(target, "trim", geo);
    y += segH;
    w = bw;
    d = bd;
  }
  // Antenna needle.
  const needle = new THREE.CylinderGeometry(0.08, 0.22, height * 0.26, 6);
  needle.translate(x, y + height * 0.1, z);
  mergeInto(target, "trim", needle);
  // Counterweight ring / dishes.
  for (let r = 0; r < 2; r += 1) {
    const ring = new THREE.TorusGeometry(width * (0.62 - r * 0.12), 0.16, 6, 28);
    ring.rotateX(Math.PI / 2);
    ring.translate(x, baseY + height * (0.24 + r * 0.18), z);
    mergeInto(target, "trim", ring);
  }
  const dish = new THREE.CylinderGeometry(2.1, 1.2, 1.4, 16, 1, true);
  dish.rotateZ(Math.PI * 0.32);
  dish.translate(x + 1.6, baseY + height * 0.42, z + 0.6);
  mergeInto(target, "trim", dish);
  // Keep deterministic RNG in the signature for future variation.
  void rng;
}

export function buildNeonCity(options: {
  facade: FacadeMaterials;
  fonts: NeonFonts;
  projects: Project[];
  quality: "high" | "low";
}): NeonCityHandles {
  const { facade, fonts, projects, quality } = options;
  const group = new THREE.Group();
  group.name = "neon-city";
  const rng = createNeonRng(88021);
  const colliders: NeonColliderSpec[] = [];
  let colliderSeq = 0;
  const addCollider: AddCityCollider = (
    kind, x, y, z, w, h, d, rotY = 0, label = "",
  ) => {
    colliderSeq += 1;
    colliders.push({
      id: `city-${kind}-${colliderSeq}`,
      kind,
      x,
      y,
      z,
      w,
      h,
      d,
      rotY,
      label,
    });
  };
  const strips = createStripMaterials();
  const glowTexture = createRadialGlowTexture();
  const scanTexture = createScanlineTexture();
  const darkTrim = new THREE.MeshStandardMaterial({
    color: 0x0a101a,
    roughness: 0.52,
    metalness: 0.72,
    fog: true,
  });
  const deepGlass = new THREE.MeshStandardMaterial({
    color: 0x071120,
    roughness: 0.2,
    metalness: 0.65,
    emissive: new THREE.Color(0x0a1a34),
    emissiveIntensity: 0.32,
    fog: true,
  });

  const facadeGeos = new Map<string, THREE.BufferGeometry[]>();
  const trimGeos = new Map<string, THREE.BufferGeometry[]>();
  const stripGeos = new Map<string, THREE.BufferGeometry[]>();
  const emissiveGeos: THREE.BufferGeometry[] = [];

  /* ------------------------------------------------------- street frontage */

  const addFrontageRow = (side: -1 | 1) => {
    let z = 36;
    while (z > -542) {
      const district = districtForZ(z - 6);
      const frontage = frontageAt(z - 6);
      const depth = 11 + rng() * 12;
      const centerZ = z - depth / 2;
      const width = 10 + rng() * 13;

      const styleRoll = rng();
      let style: keyof FacadeMaterials["styles"];
      if (district === "technology") {
        style = styleRoll < 0.42 ? "tech" : styleRoll < 0.72 ? "grid" : "glass";
      } else if (district === "digital") {
        style = styleRoll < 0.58 ? "glass" : styleRoll < 0.82 ? "office" : "grid";
      } else if (district === "innovation") {
        style = styleRoll < 0.5 ? "glass" : styleRoll < 0.78 ? "office" : "grid";
      } else {
        style = styleRoll < 0.34 ? "glass" : styleRoll < 0.62 ? "office" : styleRoll < 0.85 ? "grid" : "tech";
      }

      let height: number;
      if (district === "entrance") height = 38 + rng() * 78;
      else if (district === "digital") height = 48 + rng() * 96;
      else if (district === "technology") height = 32 + rng() * 64;
      else if (district === "innovation") height = 42 + rng() * 92;
      else height = 34 + rng() * 50;

      const offsetU = rng() * 10;
      const offsetV = rng() * 10;
      const centerX = side * (frontage + width / 2);
      mergeInto(
        facadeGeos,
        style,
        makeTiledBox(centerX, height / 2, centerZ, width, height, depth, offsetU, offsetV),
      );
      addCollider("building", centerX, height / 2, centerZ, width, height, depth, 0, "street frontage tower");

      // Podium / storefront base that meets the pavement.
      const podiumH = 4.2 + rng() * 3.2;
      const podiumDepth = depth + 0.5;
      mergeInto(
        facadeGeos,
        rng() < 0.5 ? "grid" : "office",
        makeTiledBox(
          side * (frontage + 1.1),
          podiumH / 2,
          centerZ,
          2.4,
          podiumH,
          podiumDepth,
          rng() * 10,
          rng() * 10,
        ),
      );
      addCollider(
        "building",
        side * (frontage + 1.1),
        podiumH / 2,
        centerZ,
        2.4,
        podiumH,
        podiumDepth,
        0,
        "street podium",
      );
      mergeInto(
        trimGeos,
        "trim",
        makePlainBox(side * (frontage - 0.05), podiumH + 0.16, centerZ, 0.5, 0.3, podiumDepth),
      );

      // Setbacks / crown silhouettes.
      let topY = height;
      if (rng() < 0.72) {
        const tierH = height * (0.14 + rng() * 0.16);
        const tierW = width * (0.62 + rng() * 0.16);
        const tierD = depth * (0.66 + rng() * 0.16);
        mergeInto(
          facadeGeos,
          style,
          makeTiledBox(
            side * (frontage + width - tierW / 2 - 0.5),
            height + tierH / 2,
            centerZ,
            tierW,
            tierH,
            tierD,
            offsetU + 3.1,
            offsetV + 1.7,
          ),
        );
        topY = height + tierH;
        mergeInto(
          trimGeos,
          "trim",
          makePlainBox(
            side * (frontage + width - tierW / 2 - 0.5),
            topY + 0.18,
            centerZ,
            tierW + 0.5,
            0.36,
            tierD + 0.5,
          ),
        );
        if (rng() < 0.55) {
          const crownH = 2.2 + rng() * 5;
          mergeInto(
            trimGeos,
            "trim",
            makePlainBox(
              side * (frontage + width - tierW / 2 - 0.5),
              topY + crownH / 2,
              centerZ,
              tierW * 0.42,
              crownH,
              tierD * 0.42,
            ),
          );
        }
      }
      if (rng() < 0.5) {
        const mastH = 6 + rng() * 18;
        mergeInto(
          trimGeos,
          "trim",
          makePlainBox(
            side * (frontage + width * 0.55),
            topY + mastH / 2,
            centerZ + (rng() - 0.5) * depth * 0.4,
            0.22,
            mastH,
            0.22,
          ),
        );
      }

      // Emissive architectural strips on the street-facing face.
      const accent = pickStrip(rng, district);
      if (rng() < 0.82) {
        const stripH = height * (0.42 + rng() * 0.4);
        const count = quality === "high" ? (rng() < 0.5 ? 2 : 1) : 1;
        for (let s = 0; s < count; s += 1) {
          const stripZ = centerZ + (rng() - 0.5) * depth * 0.78;
          const key = s === 0 ? accent : pickStrip(rng, district);
          mergeInto(
            stripGeos,
            key,
            makePlainBox(
              side * (frontage - 0.12),
              podiumH + 1.6 + stripH / 2,
              stripZ,
              0.18,
              stripH,
              0.22,
            ),
          );
        }
        mergeInto(
          stripGeos,
          accent,
          makePlainBox(
            side * (frontage - 0.14),
            podiumH - 0.42,
            centerZ,
            0.18,
            0.2,
            depth * 0.8,
          ),
        );
      }
      // Roofline accent.
      if (rng() < 0.4) {
        mergeInto(
          stripGeos,
          pickStrip(rng, district),
          makePlainBox(
            side * (frontage + 0.12),
            topY - 0.9,
            centerZ,
            0.16,
            0.22,
            depth * 0.62,
          ),
        );
      }

      z -= depth + 1.4 + rng() * 2.6;
    }
  };
  addFrontageRow(-1);
  addFrontageRow(1);

  /* --------------------------------------------------- mid / far skyline */

  // Second row towers behind the street frontage.
  for (const side of [-1, 1] as const) {
    for (let z = 50; z > -620; z -= 16 + rng() * 12) {
      const district = districtForZ(z);
      if (district === "communication" && z < -540) continue;
      const x = side * (30 + rng() * 46);
      const w = 13 + rng() * 18;
      const d = 12 + rng() * 18;
      const h = 58 + rng() * (district === "technology" ? 80 : 150);
      mergeInto(
        facadeGeos,
        rng() < 0.58 ? "glass" : rng() < 0.8 ? "office" : "grid",
        makeTiledBox(x, h / 2, z - d / 2, w, h, d, rng() * 12, rng() * 12),
      );
      addCollider("building", x, h / 2, z - d / 2, w, h, d, 0, "second-row tower");
      if (rng() < 0.38) {
        mergeInto(
          trimGeos,
          "trim",
          makePlainBox(x, h + 6 + rng() * 10, z - d / 2, 0.26, 12 + rng() * 18, 0.26),
        );
      }
      if (rng() < 0.34) {
        mergeInto(
          stripGeos,
          pickStrip(rng, district),
          makePlainBox(x - side * (w / 2 + 0.05), h * 0.5, z - d / 2, 0.2, h * 0.65, 0.22),
        );
      }
    }
  }

  // Distant megacity skyline ahead of the observation deck. Kept deeper and
  // layered so the city reads as receding towers wrapped in haze, not a wall.
  const skyline = quality === "high" ? 76 : 42;
  for (let i = 0; i < skyline; i += 1) {
    const x = (rng() - 0.5) * 460;
    const z = -770 - Math.pow(rng(), 0.85) * 560;
    // Leave an avenue gap through the nearer skyline so depth and horizon glow
    // stay visible from the observation deck.
    if (z > -1010 && Math.abs(x) < 23) continue;
    const w = 13 + rng() * 24;
    const d = 13 + rng() * 24;
    const h = 48 + Math.pow(rng(), 1.8) * 300;
    mergeInto(
      facadeGeos,
      "far",
      makeTiledBox(x, h / 2, z, w, h, d, rng() * 12, rng() * 12),
    );
    addCollider("building", x, h / 2, z, w, h, d, 0, "distant skyline tower");
    if (rng() < 0.24) {
      mergeInto(
        trimGeos,
        "trim",
        makePlainBox(x, h + 18, z, 0.26, 36 + rng() * 40, 0.26),
      );
    }
  }
  // Two distant supertall silhouettes anchor the deep horizon.
  for (const [sx, sz, sw, sh] of [
    [-58, -1010, 26, 360],
    [74, -1085, 28, 318],
    [-7, -1180, 22, 290],
  ] as const) {
    mergeInto(
      facadeGeos,
      "far",
      makeTiledBox(sx, sh / 2, sz, sw, sh, sw, 2.3, 1.1),
    );
    addCollider("building", sx, sh / 2, sz, sw, sh, sw, 0, "supertall anchor");
    mergeInto(trimGeos, "trim", makePlainBox(sx, sh + 26, sz, 0.5, 52, 0.5));
  }
  // Side horizons beyond the immediate blocks.
  for (const side of [-1, 1] as const) {
    for (let i = 0; i < (quality === "high" ? 28 : 16); i += 1) {
      const x = side * (120 + rng() * 260);
      const z = -80 - rng() * 780;
      const w = 18 + rng() * 26;
      const d = 18 + rng() * 24;
      const h = 80 + rng() * 240;
      mergeInto(
        facadeGeos,
        "far",
        makeTiledBox(x, h / 2, z, w, h, d, rng() * 12, rng() * 12),
      );
      addCollider("building", x, h / 2, z, w, h, d, 0, "side horizon tower");
    }
  }

  const addEmissiveBox = (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
  ) => {
    const geo = makePlainBox(x, y, z, w, h, d);
    emissiveGeos.push(geo);
  };

  /* ----------------------------------------- entrance hero billboard */

  const heroTexture = createHeroBillboardTexture(fonts);
  const hero = addBillboard(
    group,
    heroTexture,
    7.4,
    13.8,
    -29,
    -0.2,
    14.6,
    7.3,
    NEON_HEX.cyan,
    glowTexture,
    scanTexture,
    addCollider,
    "SAIFUL ISLAM hero billboard",
  );
  hero.mesh.name = "neon-hero-billboard";
  // Steel supports tying the billboard into the right-hand tower.
  for (const supportY of [11.0, 16.6]) {
    const support = new THREE.Mesh(
      new THREE.BoxGeometry(7.2, 0.26, 0.4),
      darkTrim,
    );
    support.position.set(12.6, supportY, -29.6);
    support.rotation.y = -0.2;
    group.add(support);
    addCollider("structure", 12.6, supportY, -29.6, 7.2, 0.26, 0.4, -0.2, "hero billboard support");
  }
  // Entrance vertical blade signs + street-level signs. These translucent
  // projected signs are intentionally decorative (non-solid).
  const signSpecs: Array<{
    text: string;
    vertical?: boolean;
    sub?: string;
    x: number;
    y: number;
    z: number;
    rotY: number;
    w: number;
    h: number;
    accent: string;
  }> = [
    {
      text: "NEON",
      vertical: true,
      x: -11.8,
      y: 16.5,
      z: -22,
      rotY: 0.5,
      w: 2.6,
      h: 11.5,
      accent: NEON_PALETTE.magenta,
    },
    {
      text: "OPEN 24H",
      sub: "night district",
      x: -11.6,
      y: 7.6,
      z: -62,
      rotY: 0.48,
      w: 8.4,
      h: 3.1,
      accent: NEON_PALETTE.cyan,
    },
    {
      text: "CITY",
      vertical: true,
      x: 11.8,
      y: 14.8,
      z: -78,
      rotY: -0.48,
      w: 2.5,
      h: 9.4,
      accent: NEON_PALETTE.purple,
    },
    {
      text: "DIGITAL DISTRICT",
      sub: "public network",
      x: -11.9,
      y: 12.2,
      z: -136,
      rotY: 0.42,
      w: 9.5,
      h: 3.3,
      accent: NEON_PALETTE.blue,
    },
    {
      text: "SYNTH//LAB",
      sub: "open systems",
      x: 11.8,
      y: 10.6,
      z: -238,
      rotY: -0.42,
      w: 8.6,
      h: 3,
      accent: NEON_PALETTE.cyan,
    },
    {
      text: "TECH CORE",
      sub: "sector 03",
      x: -10.6,
      y: 11.8,
      z: -270,
      rotY: 0.4,
      w: 8.8,
      h: 3,
      accent: NEON_PALETTE.cyan,
    },
    {
      text: "CORE",
      vertical: true,
      x: 10.7,
      y: 12.5,
      z: -330,
      rotY: -0.4,
      w: 2.3,
      h: 8.8,
      accent: NEON_PALETTE.blue,
    },
    {
      text: "INNOVATION",
      sub: "build / ship / measure",
      x: -11.4,
      y: 11.4,
      z: -390,
      rotY: 0.42,
      w: 9.4,
      h: 3.1,
      accent: NEON_PALETTE.magenta,
    },
    {
      text: "NEXUS",
      vertical: true,
      x: 11.2,
      y: 14.2,
      z: -512,
      rotY: -0.42,
      w: 2.5,
      h: 9.8,
      accent: NEON_PALETTE.purple,
    },
    {
      text: "SIGNAL 05",
      sub: "communication",
      x: -11.2,
      y: 11.2,
      z: -548,
      rotY: 0.42,
      w: 8.6,
      h: 3,
      accent: NEON_PALETTE.purple,
    },
  ];
  signSpecs.forEach((spec) => {
    const tex = createSignTexture(spec.text, spec.accent, {
      vertical: spec.vertical,
      sub: spec.sub,
      fonts,
    });
    addSign(group, tex, spec.x, spec.y, spec.z, spec.rotY, spec.w, spec.h);
  });

  /* --------------------------------------------- Digital District plaza */

  // Glass public-data totems along the plaza edges.
  const totemPositions: Array<[number, number, number, string]> = [
    [-10.8, 2.8, -166, NEON_PALETTE.blue],
    [10.8, 2.8, -198, NEON_PALETTE.cyan],
    [-10.8, 2.8, -222, NEON_PALETTE.purple],
  ];
  totemPositions.forEach(([x, y, z, color]) => {
    mergeInto(trimGeos, "trim", makePlainBox(x, y, z, 1.5, 5.4, 0.6));
    addCollider("pillar", x, y, z, 1.5, 5.4, 0.6, 0, "public data totem");
    addEmissiveBox(x, y + 0.3, z + 0.32, 1.05, 3.8, 0.06);
    void color;
  });
  const infoTexture = createInfoScreenTexture(
    "Digital District",
    "City OS / public terminal",
    [
      "Open data grid · 24/7 access",
      "Interfaces, commerce and measurement",
      "Digital experiences built to last",
    ],
    NEON_PALETTE.cyan,
    fonts,
  );
  addBillboard(
    group,
    infoTexture,
    -11.2,
    8.6,
    -178,
    0.44,
    11.5,
    7.65,
    NEON_HEX.blue,
    glowTexture,
    scanTexture,
    addCollider,
    "Digital District info display",
  );
  const infoTexture2 = createInfoScreenTexture(
    "Open Network",
    "Public information display",
    [
      "Connected districts / 05 nodes",
      "Live data feeds · low latency",
      "Human-centred systems at city scale",
    ],
    NEON_PALETTE.blue,
    fonts,
  );
  addBillboard(
    group,
    infoTexture2,
    11.6,
    9.4,
    -214,
    -0.44,
    10.8,
    7.2,
    NEON_HEX.cyan,
    glowTexture,
    scanTexture,
    addCollider,
    "Open Network info display",
  );

  // Elevated pedestrian skybridge across the plaza.
  const bridgeZ = -158;
  const bridgeMat = deepGlass;
  const bridge = new THREE.Mesh(makePlainBox(0, 12.9, bridgeZ, 48, 2.2, 4.4), bridgeMat);
  group.add(bridge);
  addCollider("structure", 0, 12.9, bridgeZ, 48, 2.2, 4.4, 0, "Digital skybridge");
  const bridgeDeck = new THREE.Mesh(makePlainBox(0, 11.7, bridgeZ, 48, 0.35, 4.8), darkTrim);
  group.add(bridgeDeck);
  addCollider("structure", 0, 11.7, bridgeZ, 48, 0.35, 4.8, 0, "Digital skybridge deck");
  for (const side of [-1, 1] as const) {
    addEmissiveBox(side * 10.6, 12.9, bridgeZ, 0.55, 1.5, 4.2);
    addEmissiveBox(0, 12.95, bridgeZ - 2.23, 46, 0.16, 0.08);
  }
  for (const px of [-11.8, 11.8]) {
    const pillar = new THREE.Mesh(makePlainBox(px, 5.85, bridgeZ, 1.1, 11.7, 1.1), darkTrim);
    group.add(pillar);
    addCollider("pillar", px, 5.85, bridgeZ, 1.1, 11.7, 1.1, 0, "skybridge pillar");
  }
  const bridgeGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(46, 2.4),
    new THREE.MeshBasicMaterial({
      color: NEON_HEX.cyan,
      transparent: true,
      opacity: 0.08,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
      fog: true,
    }),
  );
  bridgeGlow.position.set(0, 12.9, bridgeZ + 2.26);
  group.add(bridgeGlow);
  const bridgeSign = createSignTexture("DIGITAL DISTRICT", NEON_PALETTE.cyan, {
    sub: "public network / skyway",
    fonts,
    width: 768,
    height: 224,
  });
  addSign(group, bridgeSign, 0, 12.85, bridgeZ + 2.32, 0, 14.8, 3.8);

  /* ----------------------------------------------- Technology Core */

  // Server-rack walls and overhead conduits lining the tech corridor.
  for (const side of [-1, 1] as const) {
    for (let z = -262; z > -374; z -= 4.6) {
      mergeInto(
        facadeGeos,
        "tech",
        makeTiledBox(
          side * 11.2,
          4.7,
          z,
          2.1,
          9.4,
          3.7,
          rng() * 10,
          rng() * 10,
        ),
      );
      addCollider("structure", side * 11.1, 4.7, z, 2.3, 9.4, 3.7, 0, "server rack wall");
      mergeInto(
        trimGeos,
        "trim",
        makePlainBox(side * 10.08, 4.8, z, 0.22, 8.8, 0.34),
      );
      if (Math.round((z + 262) / 4.6) % 2 === 0) {
        addEmissiveBox(side * 10.02, 4.6, z + 1.1, 0.08, 8.4, 0.22);
      }
    }
    // Long coolant conduits along the upper corridor.
    for (const pipeY of [8.6, 10.2, 11.6]) {
      const pipe = new THREE.CylinderGeometry(0.23, 0.23, 118, 8);
      pipe.rotateX(Math.PI / 2);
      pipe.translate(side * (9.4 + (pipeY - 8.6) * 0.4), pipeY, -318);
      mergeInto(trimGeos, "trim", pipe);
      addCollider(
        "structure",
        side * (9.4 + (pipeY - 8.6) * 0.4),
        pipeY,
        -318,
        0.46,
        0.46,
        118,
        0,
        "coolant conduit",
      );
    }
    // Overhead crossbeams every 16 metres.
    for (let z = -270; z > -370; z -= 16) {
      mergeInto(trimGeos, "trim", makePlainBox(0, 12.2, z, 22, 0.55, 0.7));
      addEmissiveBox(0, 11.86, z, 18, 0.12, 0.18);
      if (side === -1) {
        addCollider("structure", 0, 12.2, z, 22, 0.55, 0.7, 0, "tech corridor crossbeam");
      }
    }
  }
  // Core gateway arch at the end of the technology corridor.
  const archZ = -374;
  for (const side of [-1, 1] as const) {
    const pylon = new THREE.Mesh(
      makePlainBox(side * 7.6, 9.2, archZ, 2.2, 18.4, 2.4),
      deepGlass,
    );
    group.add(pylon);
    addCollider("pillar", side * 7.6, 9.2, archZ, 2.2, 18.4, 2.4, 0, "Core gateway pylon");
    addEmissiveBox(side * 7.6, 9.3, archZ + 1.22, 0.32, 15.6, 0.1);
  }
  const archBeam = new THREE.Mesh(makePlainBox(0, 18.4, archZ, 17.4, 1.8, 2.6), deepGlass);
  group.add(archBeam);
  addCollider("structure", 0, 18.4, archZ, 17.4, 1.8, 2.6, 0, "Core gateway lintel");
  // The core rings are animated light projections (decorative, non-solid).
  addEmissiveBox(0, 17.48, archZ + 1.32, 14.5, 0.18, 0.12);
  const coreRing = new THREE.Mesh(
    new THREE.TorusGeometry(5.4, 0.14, 8, 64),
    new THREE.MeshBasicMaterial({
      color: NEON_HEX.cyan,
      toneMapped: false,
      fog: true,
    }),
  );
  coreRing.position.set(0, 6.8, archZ);
  group.add(coreRing);
  const coreRing2 = coreRing.clone();
  coreRing2.scale.setScalar(0.82);
  coreRing2.material = new THREE.MeshBasicMaterial({
    color: NEON_HEX.blue,
    toneMapped: false,
    fog: true,
  });
  coreRing2.position.z = archZ + 0.45;
  group.add(coreRing2);
  addGlowSprite(group, glowTexture, 0, 6.8, archZ + 0.2, NEON_HEX.cyan, 15, 15, 0.28);

  // Core sign above the gateway.
  const coreSignTex = createSignTexture("CORE", NEON_PALETTE.cyan, {
    sub: "technology core",
    fonts,
    width: 512,
    height: 256,
  });
  addSign(group, coreSignTex, 0, 21.4, archZ + 1.5, 0, 9.8, 4.9);

  /* ------------------------------------------ Innovation District */

  // Elevated commercial walkway across the innovation plaza.
  const innBridgeZ = -454;
  const innBridge = new THREE.Mesh(makePlainBox(0, 14.8, innBridgeZ, 38, 1.8, 4), deepGlass);
  group.add(innBridge);
  addCollider("structure", 0, 14.8, innBridgeZ, 38, 1.8, 4, 0, "Innovation skybridge");
  const innBridgeDeck = new THREE.Mesh(makePlainBox(0, 13.8, innBridgeZ, 38, 0.32, 4.3), darkTrim);
  group.add(innBridgeDeck);
  addCollider("structure", 0, 13.8, innBridgeZ, 38, 0.32, 4.3, 0, "Innovation skybridge deck");
  for (const side of [-1, 1] as const) {
    addEmissiveBox(side * 10.2, 14.8, innBridgeZ, 0.45, 1.15, 3.8);
    addEmissiveBox(0, 14.86, innBridgeZ - 2.03, 36, 0.14, 0.08);
  }
  for (const px of [-11.4, 11.4]) {
    const pillar = new THREE.Mesh(makePlainBox(px, 6.9, innBridgeZ, 1, 13.8, 1), darkTrim);
    group.add(pillar);
    addCollider("pillar", px, 6.9, innBridgeZ, 1, 13.8, 1, 0, "Innovation skybridge pillar");
  }

  // Project screens — each displays real project data and screenshot.
  const projectScreens: THREE.Mesh[] = [];
  const screenEntries: ScreenEntry[] = [];
  const screenPlacements: Array<{
    side: -1 | 1;
    x: number;
    y: number;
    z: number;
    rotY: number;
    w: number;
    h: number;
    accent: string;
    hex: number;
  }> = [
    { side: 1, x: 10.6, y: 10.3, z: -402, rotY: -0.38, w: 12.4, h: 6.975, accent: NEON_PALETTE.cyan, hex: NEON_HEX.cyan },
    { side: -1, x: -10.6, y: 11.4, z: -423, rotY: 0.38, w: 12.4, h: 6.975, accent: NEON_PALETTE.magenta, hex: NEON_HEX.magenta },
    { side: 1, x: 10.6, y: 12.1, z: -445, rotY: -0.4, w: 12.4, h: 6.975, accent: NEON_PALETTE.blue, hex: NEON_HEX.blue },
    { side: -1, x: -10.6, y: 10.1, z: -467, rotY: 0.38, w: 12.4, h: 6.975, accent: NEON_PALETTE.cyan, hex: NEON_HEX.cyan },
    { side: 1, x: 10.6, y: 10.9, z: -488, rotY: -0.38, w: 12.4, h: 6.975, accent: NEON_PALETTE.purple, hex: NEON_HEX.purple },
    { side: -1, x: -10.6, y: 11.7, z: -505, rotY: 0.4, w: 12.4, h: 6.975, accent: NEON_PALETTE.magenta, hex: NEON_HEX.magenta },
  ];
  screenPlacements.forEach((slide, index) => {
    const project = projects[index % Math.max(1, projects.length)];
    if (!project) return;
    const { canvas, texture } = createProjectScreenTexture(project, slide.accent, fonts);
    const billboard = addBillboard(
      group,
      texture,
      slide.x,
      slide.y,
      slide.z,
      slide.rotY,
      slide.w,
      slide.h,
      slide.hex,
      glowTexture,
      scanTexture,
      addCollider,
      `project display ${project.slug}`,
    );
    billboard.mesh.name = `neon-project-screen-${project.slug}`;
    billboard.mesh.userData.projectSlug = project.slug;
    projectScreens.push(billboard.mesh);
    screenEntries.push({
      project,
      canvas,
      texture,
      material: billboard.mesh.material as THREE.MeshBasicMaterial,
      accent: slide.accent,
    });
    // Support arm to the building line.
    const armStart = slide.side * 12;
    const armEnd = slide.side * 19;
    const arm = new THREE.Mesh(
      makePlainBox((armStart + armEnd) / 2, slide.y, slide.z - 0.3, Math.abs(armEnd - armStart), 0.36, 0.5),
      darkTrim,
    );
    group.add(arm);
    addCollider("structure", (armStart + armEnd) / 2, slide.y, slide.z - 0.3, Math.abs(armEnd - armStart), 0.36, 0.5, 0, "project display arm");
    const lowerArm = arm.clone();
    lowerArm.position.y = slide.y - slide.h * 0.33;
    group.add(lowerArm);
    addCollider(
      "structure",
      (armStart + armEnd) / 2,
      slide.y - slide.h * 0.33,
      slide.z - 0.3,
      Math.abs(armEnd - armStart),
      0.36,
      0.5,
      0,
      "project display lower arm",
    );
  });

  // Load real project screenshots asynchronously and redraw the displays.
  const loadProjectImages = async () => {
    await Promise.all(
      screenEntries.map(async (entry) => {
        if (!entry.project.image) return;
        try {
          const image = new Image();
          image.decoding = "async";
          image.src = entry.project.image;
          await image.decode();
          drawProjectCanvas(entry.canvas, entry.project, image, entry.accent, fonts);
          entry.texture.needsUpdate = true;
          entry.material.needsUpdate = true;
        } catch {
          /* keep the text-only placeholder display */
        }
      }),
    );
  };
  void loadProjectImages();

  /* ------------------------------------------- Communication Station */

  const deckY = NEON_ROUTE.deckHeight;
  const towerX = NEON_COMM_TOWER.x;
  const towerZ = NEON_COMM_TOWER.z;
  const towerH = NEON_COMM_TOWER.height;
  // Communications spire tower and satellite dish.
  addTower(trimGeos, rng, towerX, towerZ, deckY, 3.3, 3.3, towerH);
  addCollider("structure", towerX, deckY + towerH / 2, towerZ, 3.4, towerH, 3.4, 0, "communications spire");
  const towerBase = new THREE.Mesh(
    makePlainBox(towerX, deckY + 1.5, towerZ, 9.5, 3, 9.5),
    deepGlass,
  );
  group.add(towerBase);
  addCollider("structure", towerX, deckY + 1.5, towerZ, 9.5, 3, 9.5, 0, "communications tower base");
  addEmissiveBox(towerX, deckY + 3.2, towerZ + 4.76, 6.8, 0.26, 0.2);
  for (const ringY of [14, 25, 37, 49]) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(3.2 - ringY * 0.034, 0.09, 6, 36),
      new THREE.MeshBasicMaterial({
        color: ringY % 2 === 0 ? NEON_HEX.cyan : NEON_HEX.purple,
        toneMapped: false,
        fog: true,
      }),
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.set(towerX, deckY + ringY, towerZ);
    group.add(ring);
  }
  addGlowSprite(group, glowTexture, towerX, deckY + towerH + 4, towerZ, NEON_HEX.purple, 16, 16, 0.34);
  addGlowSprite(group, glowTexture, towerX, deckY + 39, towerZ, NEON_HEX.cyan, 13, 13, 0.2);
  // Light ribs up the spire so it reads against the bright horizon.
  for (const [offsetX, offsetZ, key] of [
    [-1.15, 0.9, "cyan"],
    [1.15, 0.8, "purple"],
    [0, -1.2, "cyan"],
  ] as const) {
    const rib = makePlainBox(
      towerX + offsetX,
      deckY + 1.3 + towerH * 0.3,
      towerZ + offsetZ,
      0.16,
      towerH * 0.52,
      0.16,
    );
    mergeInto(stripGeos, key, rib);
  }
  const towerLobbySign = createSignTexture("COMMS", NEON_PALETTE.purple, {
    sub: "signal 05",
    fonts,
    width: 512,
    height: 224,
  });
  addSign(group, towerLobbySign, towerX, deckY + 8.4, towerZ + 2.2, 0, 6.6, 2.9);

  // Suspended service bridge / cable stays framing the station.
  for (const side of [-1, 1] as const) {
    for (const z of [-604, -624]) {
      mergeInto(trimGeos, "trim", makePlainBox(side * 15.2, deckY + 3.6, z, 0.36, 7.2, 0.36));
      addCollider("pillar", side * 15.2, deckY + 3.6, z, 0.36, 7.2, 0.36, 0, "station cable stay mast");
    }
  }
  addEmissiveBox(0, deckY + 7.25, -604, 30.2, 0.2, 0.2);
  addEmissiveBox(0, deckY + 7.25, -624, 30.2, 0.2, 0.2);
  addCollider("structure", 0, deckY + 7.25, -604, 30.2, 0.2, 0.2, 0, "station overhead tie");
  addCollider("structure", 0, deckY + 7.25, -624, 30.2, 0.2, 0.2, 0, "station overhead tie");

  /* ------------------------------------------------ merged static meshes */

  facadeGeos.forEach((geos, style) => {
    const merged = mergeGeometries(geos, false);
    geos.forEach((g) => g.dispose());
    if (!merged) return;
    const mesh = new THREE.Mesh(
      merged,
      facade.styles[style as keyof FacadeMaterials["styles"]],
    );
    mesh.name = `neon-buildings-${style}`;
    mesh.matrixAutoUpdate = false;
    group.add(mesh);
  });

  trimGeos.forEach((geos) => {
    const merged = mergeGeometries(geos, false);
    geos.forEach((g) => g.dispose());
    if (!merged) return;
    const mesh = new THREE.Mesh(merged, darkTrim);
    mesh.name = "neon-trim";
    mesh.matrixAutoUpdate = false;
    group.add(mesh);
  });

  (Object.keys(strips) as Array<keyof StripPalette>).forEach((key) => {
    const geos = stripGeos.get(key);
    if (!geos || geos.length === 0) return;
    const merged = mergeGeometries(geos, false);
    geos.forEach((g) => g.dispose());
    if (!merged) return;
    const mesh = new THREE.Mesh(merged, strips[key]);
    mesh.name = `neon-strips-${key}`;
    mesh.matrixAutoUpdate = false;
    group.add(mesh);
  });

  if (emissiveGeos.length > 0) {
    const merged = mergeGeometries(emissiveGeos, false);
    emissiveGeos.forEach((g) => g.dispose());
    if (merged) {
      const mesh = new THREE.Mesh(
        merged,
        new THREE.MeshBasicMaterial({ color: NEON_HEX.cyan, toneMapped: false, fog: true }),
      );
      mesh.name = "neon-emissive-details";
      group.add(mesh);
    }
  }

  return {
    group,
    projectScreens,
    colliders,
    update: (time: number) => {
      if (scanTexture) {
        scanTexture.offset.y = (time * 0.08) % 1;
      }
      hero.glow.material.opacity = 0.27 + Math.sin(time * 0.7) * 0.025;
      const pulse = 0.9 + Math.sin(time * 1.6) * 0.08;
      coreRing.scale.setScalar(pulse);
      // Very gentle district-wide window-light breathing (restrained, never
      // strobing): keeps the skyline alive while the visitor stays still.
      facade.styles.glass.emissiveIntensity = 0.86 + Math.sin(time * 0.31) * 0.035;
      facade.styles.office.emissiveIntensity = 0.82 + Math.sin(time * 0.43 + 1.2) * 0.03;
      facade.styles.grid.emissiveIntensity = 0.76 + Math.sin(time * 0.27 + 2.4) * 0.028;
      facade.styles.tech.emissiveIntensity = 0.95 + Math.sin(time * 0.85) * 0.05;
    },
  };
}
