import * as THREE from "three";

/**
 * Procedural material maps for the ambient alien ecosystem.
 *
 * Everything is drawn into small canvases at runtime, so the 2D experience
 * still ships zero binary assets. Textures are cached per module and reused by
 * every tree, rock and leaf instance.
 */

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("2D canvas unavailable");
  return [canvas, ctx];
}

function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function finish(canvas: HTMLCanvasElement, repeatX = 1, repeatY = 1): THREE.CanvasTexture {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeatX, repeatY);
  texture.anisotropy = 4;
  return texture;
}

let bark: THREE.CanvasTexture | null = null;
/** Vertical bark fibres with deep fissures and damp moss gathering low down. */
export function getBarkTexture(): THREE.CanvasTexture {
  if (bark) return bark;
  const [canvas, ctx] = makeCanvas(256, 512);
  const rand = rng(7);
  // Near-neutral light base so the material colour (per theme) survives the
  // multiply and the texture only contributes relief.
  ctx.fillStyle = "#c6c6c6";
  ctx.fillRect(0, 0, 256, 512);

  for (let i = 0; i < 340; i += 1) {
    const x = rand() * 256;
    const w = 0.6 + rand() * 3.2;
    const y = rand() * 512;
    const len = 30 + rand() * 220;
    const shade = 70 + rand() * 150;
    ctx.strokeStyle = `rgba(${shade},${shade},${shade},${0.16 + rand() * 0.34})`;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.bezierCurveTo(x + (rand() - 0.5) * 12, y + len * 0.4, x + (rand() - 0.5) * 12, y + len * 0.7, x + (rand() - 0.5) * 20, y + len);
    ctx.stroke();
  }

  // Horizontal fissures.
  for (let i = 0; i < 26; i += 1) {
    const y = rand() * 512;
    ctx.strokeStyle = `rgba(24,32,28,${0.22 + rand() * 0.3})`;
    ctx.lineWidth = 1 + rand() * 2;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(80, y + (rand() - 0.5) * 18, 170, y + (rand() - 0.5) * 18, 256, y + (rand() - 0.5) * 10);
    ctx.stroke();
  }

  // Moss creeping up from the base (light green so it tints the bark colour).
  for (let i = 0; i < 90; i += 1) {
    const y = 512 - Math.pow(rand(), 1.7) * 300;
    const x = rand() * 256;
    const r = 3 + rand() * 16;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(150,205,165,${0.12 + rand() * 0.2})`);
    g.addColorStop(1, "rgba(150,205,165,0)");
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  bark = finish(canvas, 1, 3);
  return bark;
}

let rock: THREE.CanvasTexture | null = null;
/** Weathered stone with cracks, pitting and a faint green mineral bloom. */
export function getRockTexture(): THREE.CanvasTexture {
  if (rock) return rock;
  const [canvas, ctx] = makeCanvas(256, 256);
  const rand = rng(23);
  ctx.fillStyle = "#c2c2c2";
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 900; i += 1) {
    const x = rand() * 256;
    const y = rand() * 256;
    const r = 0.6 + rand() * 6;
    const shade = 90 + rand() * 120;
    ctx.fillStyle = `rgba(${shade},${shade},${shade},${0.05 + rand() * 0.16})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Cracks.
  for (let i = 0; i < 22; i += 1) {
    let x = rand() * 256;
    let y = rand() * 256;
    ctx.strokeStyle = `rgba(28,36,32,${0.25 + rand() * 0.35})`;
    ctx.lineWidth = 0.7 + rand() * 1.6;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let s = 0; s < 7; s += 1) {
      x += (rand() - 0.5) * 40;
      y += (rand() - 0.5) * 40;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  // Green mineral bloom.
  for (let i = 0; i < 48; i += 1) {
    const x = rand() * 256;
    const y = rand() * 256;
    const r = 4 + rand() * 22;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(150,200,165,${0.08 + rand() * 0.14})`);
    g.addColorStop(1, "rgba(150,200,165,0)");
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  rock = finish(canvas, 2, 2);
  return rock;
}

let leaf: THREE.CanvasTexture | null = null;
/**
 * A single alien leaf: pointed lens silhouette, a raised midrib and radiating
 * veins. Transparent outside the blade so `alphaTest` cuts a natural edge.
 */
export function getLeafTexture(): THREE.CanvasTexture {
  if (leaf) return leaf;
  const [canvas, ctx] = makeCanvas(128, 256);
  const rand = rng(41);
  ctx.clearRect(0, 0, 128, 256);

  const blade = (ctx2: CanvasRenderingContext2D) => {
    ctx2.beginPath();
    ctx2.moveTo(64, 6);
    ctx2.bezierCurveTo(112, 60, 116, 160, 64, 250);
    ctx2.bezierCurveTo(12, 160, 16, 60, 64, 6);
    ctx2.closePath();
  };

  // Near-neutral so the per-theme material colour decides the value; the
  // texture only contributes the blade's internal shading and veins.
  const grad = ctx.createLinearGradient(0, 0, 128, 256);
  grad.addColorStop(0, "#dfe6dd");
  grad.addColorStop(0.55, "#c6d2c7");
  grad.addColorStop(1, "#aab9ac");
  blade(ctx);
  ctx.fillStyle = grad;
  ctx.fill();

  // Midrib and veins.
  ctx.strokeStyle = "rgba(255,255,255,0.5)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(64, 12);
  ctx.lineTo(64, 246);
  ctx.stroke();
  ctx.lineWidth = 1;
  for (let i = 0; i < 16; i += 1) {
    const y = 26 + i * 13;
    const spread = 30 * Math.sin((i / 16) * Math.PI);
    ctx.strokeStyle = `rgba(190,210,196,${0.12 + rand() * 0.12})`;
    ctx.beginPath();
    ctx.moveTo(64, y);
    ctx.quadraticCurveTo(64 + spread * 0.6, y + 6, 64 + spread, y + 16);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(64, y);
    ctx.quadraticCurveTo(64 - spread * 0.6, y + 6, 64 - spread, y + 16);
    ctx.stroke();
  }

  // A faint bioluminescent rim along one edge.
  ctx.strokeStyle = "rgba(160,255,236,0.35)";
  ctx.lineWidth = 2;
  blade(ctx);
  ctx.stroke();

  leaf = finish(canvas, 1, 1);
  leaf.wrapS = THREE.ClampToEdgeWrapping;
  leaf.wrapT = THREE.ClampToEdgeWrapping;
  return leaf;
}

let glow: THREE.CanvasTexture | null = null;
/** Soft radial halo used by spores, pods and light shafts. */
export function getGlowTexture(): THREE.CanvasTexture {
  if (glow) return glow;
  const [canvas, ctx] = makeCanvas(128, 128);
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 62);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.25, "rgba(255,255,255,0.55)");
  g.addColorStop(0.6, "rgba(255,255,255,0.14)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  glow = finish(canvas);
  glow.wrapS = THREE.ClampToEdgeWrapping;
  glow.wrapT = THREE.ClampToEdgeWrapping;
  return glow;
}

let mist: THREE.CanvasTexture | null = null;
/**
 * A soft horizontal band used for ground mist and horizon haze. Transparent at
 * both edges and at the sides so overlapping bands never show a seam.
 */
export function getMistTexture(): THREE.CanvasTexture {
  if (mist) return mist;
  const [canvas, ctx] = makeCanvas(256, 128);
  const vertical = ctx.createLinearGradient(0, 0, 0, 128);
  vertical.addColorStop(0, "rgba(255,255,255,0)");
  vertical.addColorStop(0.34, "rgba(255,255,255,0.5)");
  vertical.addColorStop(0.55, "rgba(255,255,255,0.78)");
  vertical.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = vertical;
  ctx.fillRect(0, 0, 256, 128);
  const horizontal = ctx.createLinearGradient(0, 0, 256, 0);
  horizontal.addColorStop(0, "rgba(0,0,0,1)");
  horizontal.addColorStop(0.18, "rgba(0,0,0,0.15)");
  horizontal.addColorStop(0.82, "rgba(0,0,0,0.15)");
  horizontal.addColorStop(1, "rgba(0,0,0,1)");
  ctx.globalCompositeOperation = "destination-out";
  ctx.fillStyle = horizontal;
  ctx.fillRect(0, 0, 256, 128);
  ctx.globalCompositeOperation = "source-over";
  mist = new THREE.CanvasTexture(canvas);
  mist.colorSpace = THREE.SRGBColorSpace;
  mist.wrapS = THREE.ClampToEdgeWrapping;
  mist.wrapT = THREE.ClampToEdgeWrapping;
  return mist;
}

let shaft: THREE.CanvasTexture | null = null;
/** Vertical beam: bright core fading to nothing at both ends and the sides. */
export function getShaftTexture(): THREE.CanvasTexture {
  if (shaft) return shaft;
  const [canvas, ctx] = makeCanvas(128, 512);
  const horizontal = ctx.createLinearGradient(0, 0, 128, 0);
  horizontal.addColorStop(0, "rgba(255,255,255,0)");
  horizontal.addColorStop(0.5, "rgba(255,255,255,0.55)");
  horizontal.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = horizontal;
  ctx.fillRect(0, 0, 128, 512);
  const vertical = ctx.createLinearGradient(0, 0, 0, 512);
  vertical.addColorStop(0, "rgba(0,0,0,1)");
  vertical.addColorStop(0.16, "rgba(0,0,0,0.2)");
  vertical.addColorStop(0.62, "rgba(0,0,0,0.25)");
  vertical.addColorStop(1, "rgba(0,0,0,1)");
  ctx.globalCompositeOperation = "destination-out";
  ctx.fillStyle = vertical;
  ctx.fillRect(0, 0, 128, 512);
  shaft = finish(canvas);
  shaft.wrapS = THREE.ClampToEdgeWrapping;
  shaft.wrapT = THREE.ClampToEdgeWrapping;
  return shaft;
}