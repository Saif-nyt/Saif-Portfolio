import * as THREE from "three";
import type { Project } from "@/types";

export interface NeonFonts {
  display: string;
  sans: string;
  mono: string;
}

export function readNeonFonts(): NeonFonts {
  if (typeof window === "undefined") {
    return {
      display: "sans-serif",
      sans: "sans-serif",
      mono: "monospace",
    };
  }
  const styles = getComputedStyle(document.documentElement);
  const fallback = (value: string, alt: string) =>
    value.trim() ? `${value.trim()}, ${alt}` : alt;
  return {
    display: fallback(styles.getPropertyValue("--font-michroma"), "sans-serif"),
    sans: fallback(styles.getPropertyValue("--font-sora"), "sans-serif"),
    mono: fallback(styles.getPropertyValue("--font-mono"), "monospace"),
  };
}

export function createNeonRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(width: number, height: number): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
} {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("2D canvas context unavailable");
  return { canvas, ctx };
}

export function finalizeCanvasTexture(
  canvas: HTMLCanvasElement,
  options: {
    repeat?: boolean;
    anisotropy?: number;
    colorSpace?: THREE.ColorSpace;
  } = {},
): THREE.CanvasTexture {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = options.colorSpace ?? THREE.SRGBColorSpace;
  texture.wrapS = options.repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  texture.wrapT = options.repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  texture.anisotropy = options.anisotropy ?? 4;
  texture.needsUpdate = true;
  return texture;
}

function fitFont(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  startSize: number,
  family: string,
  weight = 700,
): number {
  let size = startSize;
  for (; size > 12; size -= 2) {
    ctx.font = `${weight} ${size}px ${family}`;
    if (ctx.measureText(text).width <= maxWidth) return size;
  }
  ctx.font = `${weight} ${size}px ${family}`;
  return size;
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

/* ------------------------------------------------------------------ facades */

type FacadeStyle = "glass" | "office" | "grid" | "tech" | "far";

function drawFacade(style: FacadeStyle, seed: number): HTMLCanvasElement {
  const size = 512;
  const { canvas, ctx } = makeCanvas(size, size);
  const rng = createNeonRng(seed);

  const base = style === "far" ? "#04070f" : "#060a13";
  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, base);
  grad.addColorStop(0.5, style === "glass" ? "#081120" : "#070c16");
  grad.addColorStop(1, "#04070e");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  if (style === "tech") {
    const rows = 10;
    const cols = 5;
    const cellW = size / cols;
    const cellH = size / rows;
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const x = c * cellW;
        const y = r * cellH;
        // Dark metal server cabinet with recessed vent panel.
        ctx.fillStyle = "rgba(8,16,26,0.94)";
        ctx.fillRect(x + 6, y + 6, cellW - 12, cellH - 12);
        ctx.strokeStyle = "rgba(104,149,194,0.14)";
        ctx.lineWidth = 1.5;
        ctx.strokeRect(x + 6, y + 6, cellW - 12, cellH - 12);
        for (let line = 0; line < 4; line += 1) {
          ctx.fillStyle = "rgba(3,7,12,0.82)";
          ctx.fillRect(x + 14, y + 16 + line * 9, cellW - 28, 2);
        }
        if (rng() < 0.5) {
          const accent = rng() < 0.45 ? "rgba(0,229,255," : "rgba(70,130,255,";
          ctx.fillStyle = `${accent}${0.35 + rng() * 0.35})`;
          ctx.fillRect(x + 14, y + cellH - 20, 3, 3);
          if (rng() < 0.5) ctx.fillRect(x + 21, y + cellH - 20, 3, 3);
          ctx.fillRect(x + cellW - 22, y + 16, 8, 2);
        }
      }
    }
    ctx.fillStyle = "rgba(2,5,10,0.9)";
    for (let c = 0; c <= cols; c += 1) ctx.fillRect(c * cellW - 3, 0, 6, size);
    ctx.fillStyle = "rgba(0,229,255,0.08)";
    for (let c = 0; c <= cols; c += 1) ctx.fillRect(c * cellW + 3, 0, 1, size);
    return canvas;
  }

  const cols =
    style === "glass" ? 12 : style === "office" ? 12 : style === "grid" ? 15 : 26;
  const rows =
    style === "glass" ? 11 : style === "office" ? 11 : style === "grid" ? 12 : 26;
  const cellW = size / cols;
  const cellH = size / rows;
  const litChance =
    style === "glass" ? 0.075 : style === "office" ? 0.095 : style === "grid" ? 0.07 : 0.026;
  const padX = style === "glass" ? 4 : style === "office" ? 5 : style === "grid" ? 4 : 3;
  const padY = style === "glass" ? 5 : style === "office" ? 7 : style === "grid" ? 5 : 4;

  for (let r = 0; r < rows; r += 1) {
    // Spandrel / floor slab band.
    ctx.fillStyle = style === "far" ? "rgba(2,4,9,0.7)" : "rgba(2,5,10,0.78)";
    ctx.fillRect(0, r * cellH, size, Math.max(1.5, cellH * 0.2));
    for (let c = 0; c < cols; c += 1) {
      const x = c * cellW + padX;
      const y = r * cellH + padY;
      const w = cellW - padX * 2;
      const h = cellH - padY * 1.7;
      if (w <= 0 || h <= 0) continue;

      const roll = rng();
      if (roll < litChance) {
        // Real cities read as mostly cool office light with occasional warm
        // rooms; saturated neon is reserved for signage and rare accents.
        const tone = rng();
        const alpha = 0.14 + rng() * 0.26;
        let color: string;
        if (tone < 0.48) color = `rgba(206,230,246,${alpha})`;
        else if (tone < 0.74) color = `rgba(255,218,176,${alpha})`;
        else if (tone < 0.88) color = `rgba(126,186,232,${alpha * 0.9})`;
        else if (tone < 0.96) color = `rgba(104,142,220,${alpha * 0.8})`;
        else color = rng() < 0.5 ? `rgba(0,214,242,${alpha * 0.65})` : `rgba(255,64,176,${alpha * 0.55})`;
        ctx.fillStyle = color;
        ctx.fillRect(x, y, w, h);
        // Interior ceiling band / partition silhouette for depth.
        ctx.fillStyle = "rgba(3,7,13,0.34)";
        if (rng() < 0.5) ctx.fillRect(x, y, w, h * 0.22);
        if (rng() < 0.35) ctx.fillRect(x + w * 0.64, y + h * 0.22, w * 0.36, h * 0.78);
      } else {
        // Dark glass with a cool sky reflection + occasional dim room glow.
        const glassTone = rng();
        ctx.fillStyle =
          glassTone < 0.2
            ? "rgba(18,34,58,0.34)"
            : glassTone < 0.5
              ? "rgba(9,19,33,0.76)"
              : "rgba(4,9,18,0.9)";
        ctx.fillRect(x, y, w, h);
        if (glassTone < 0.55) {
          const sheen = ctx.createLinearGradient(x, y + h, x + w, y);
          sheen.addColorStop(0, "rgba(120,165,220,0)");
          sheen.addColorStop(0.46, "rgba(120,165,220,0.075)");
          sheen.addColorStop(0.56, "rgba(140,185,235,0.11)");
          sheen.addColorStop(1, "rgba(120,165,220,0)");
          ctx.fillStyle = sheen;
          ctx.fillRect(x, y, w, h);
        }
        if (rng() < 0.1) {
          ctx.fillStyle = `rgba(180,205,230,${0.07 + rng() * 0.08})`;
          ctx.fillRect(x + w * 0.15, y + h * 0.3, w * 0.35, h * 0.35);
        }
      }
      // Thin mullion frame around every window.
      ctx.strokeStyle = "rgba(2,4,9,0.9)";
      ctx.lineWidth = style === "far" ? 1 : 1.5;
      ctx.strokeRect(x, y, w, h);
    }
  }

  // Vertical piers / structural ribs.
  ctx.fillStyle = "rgba(2,5,10,0.72)";
  const pierStep = style === "far" ? 6 : 3;
  for (let c = 0; c <= cols; c += pierStep) ctx.fillRect(c * cellW - 1.5, 0, 3, size);

  // Weathering and maintenance stains, deliberately low contrast.
  for (let i = 0; i < 32; i += 1) {
    ctx.fillStyle = `rgba(${rng() < 0.55 ? "0,0,0" : "120,150,195"},${0.025 + rng() * 0.035})`;
    const w = 30 + rng() * 150;
    ctx.fillRect(rng() * size, rng() * size, w, 2 + rng() * 14);
  }
  return canvas;
}

export interface FacadeMaterials {
  styles: Record<FacadeStyle, THREE.MeshStandardMaterial>;
}

export function createFacadeMaterials(
  anisotropy: number,
  maxAnisotropy: number,
): FacadeMaterials {
  const seedByStyle: Record<FacadeStyle, number> = {
    glass: 101,
    office: 202,
    grid: 303,
    tech: 404,
    far: 505,
  };
  const roughness: Record<FacadeStyle, number> = {
    glass: 0.34,
    office: 0.55,
    grid: 0.58,
    tech: 0.46,
    far: 0.8,
  };
  const metalness: Record<FacadeStyle, number> = {
    glass: 0.42,
    office: 0.3,
    grid: 0.25,
    tech: 0.5,
    far: 0.1,
  };
  const emissiveIntensity: Record<FacadeStyle, number> = {
    glass: 0.86,
    office: 0.82,
    grid: 0.76,
    tech: 0.95,
    far: 0.52,
  };
  const styles = {} as Record<FacadeStyle, THREE.MeshStandardMaterial>;
  (Object.keys(seedByStyle) as FacadeStyle[]).forEach((style) => {
    const canvas = drawFacade(style, seedByStyle[style]);
    const texture = finalizeCanvasTexture(canvas, {
      repeat: true,
      anisotropy: Math.min(8, anisotropy || 4, maxAnisotropy || 4),
    });
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    styles[style] = new THREE.MeshStandardMaterial({
      map: texture,
      emissiveMap: texture,
      emissive: new THREE.Color("#ffffff"),
      emissiveIntensity: emissiveIntensity[style],
      color: style === "far" ? new THREE.Color("#5c6b88") : new THREE.Color("#dfe9fa"),
      roughness: roughness[style],
      metalness: metalness[style],
      fog: true,
    });
  });
  return { styles };
}

/* -------------------------------------------------------------------- signs */

export function createSignTexture(
  text: string,
  accent: string,
  options: {
    vertical?: boolean;
    sub?: string;
    width?: number;
    height?: number;
    fonts: NeonFonts;
  },
): THREE.CanvasTexture {
  const vertical = options.vertical ?? false;
  const width = options.width ?? (vertical ? 192 : 512);
  const height = options.height ?? (vertical ? 512 : 192);
  const { canvas, ctx } = makeCanvas(width, height);

  ctx.fillStyle = "rgba(3,7,15,0.86)";
  roundRect(ctx, 3, 3, width - 6, height - 6, 14);
  ctx.fill();
  ctx.strokeStyle = accent;
  ctx.globalAlpha = 0.72;
  ctx.lineWidth = 3;
  roundRect(ctx, 8, 8, width - 16, height - 16, 10);
  ctx.stroke();
  ctx.globalAlpha = 1;

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.shadowColor = accent;
  ctx.shadowBlur = 22;
  ctx.fillStyle = "#f4fdff";

  if (vertical) {
    const chars = Array.from(text.replace(/\s+/g, ""));
    const lineH = (height - 44) / Math.max(1, chars.length);
    const fontFamily = options.fonts.display;
    const size = Math.min(88, lineH * 0.78);
    ctx.font = `700 ${size}px ${fontFamily}`;
    chars.forEach((char, index) => {
      ctx.fillText(char, width / 2, 28 + lineH * (index + 0.5));
    });
  } else {
    const size = fitFont(
      ctx,
      text.toUpperCase(),
      width - 56,
      options.sub ? 58 : 76,
      options.fonts.display,
      700,
    );
    ctx.font = `700 ${size}px ${options.fonts.display}`;
    const y = options.sub ? height * 0.42 : height * 0.5;
    ctx.fillText(text.toUpperCase(), width / 2, y);
    if (options.sub) {
      ctx.shadowBlur = 8;
      ctx.fillStyle = accent;
      ctx.font = `500 ${Math.round(size * 0.3)}px ${options.fonts.mono}`;
      ctx.fillText(options.sub.toUpperCase(), width / 2, height * 0.75);
    }
  }
  ctx.shadowBlur = 0;
  return finalizeCanvasTexture(canvas, { anisotropy: 8 });
}

export function createHeroBillboardTexture(fonts: NeonFonts): THREE.CanvasTexture {
  const width = 1024;
  const height = 512;
  const { canvas, ctx } = makeCanvas(width, height);

  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, "#030812");
  bg.addColorStop(0.55, "#071428");
  bg.addColorStop(1, "#100a22");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Architectural grid + scan bands.
  ctx.strokeStyle = "rgba(0,229,255,0.12)";
  ctx.lineWidth = 1;
  for (let x = 0; x <= width; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }
  for (let y = 0; y <= height; y += 48) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }
  ctx.fillStyle = "rgba(255,54,183,0.12)";
  ctx.fillRect(0, height - 118, width, 2);
  ctx.fillStyle = "rgba(0,229,255,0.16)";
  ctx.fillRect(0, height - 130, width * 0.62, 2);

  // Neon corner brackets and border.
  ctx.strokeStyle = "rgba(0,229,255,0.6)";
  ctx.lineWidth = 4;
  const corner = 46;
  [
    [26, 26, 1, 1],
    [width - 26, 26, -1, 1],
    [26, height - 26, 1, -1],
    [width - 26, height - 26, -1, -1],
  ].forEach(([x, y, sx, sy]) => {
    ctx.beginPath();
    ctx.moveTo(x + corner * sx, y);
    ctx.lineTo(x, y);
    ctx.lineTo(x, y + corner * sy);
    ctx.stroke();
  });

  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "#00E5FF";
  ctx.font = `500 26px ${fonts.mono}`;
  ctx.fillText("NEON CITY // 01 // LIVE", 64, 104);

  ctx.shadowColor = "rgba(0,229,255,0.8)";
  ctx.shadowBlur = 28;
  ctx.fillStyle = "#F4FDFF";
  const titleY = 264;
  const size = fitFont(ctx, "SAIFUL ISLAM", width - 128, 136, fonts.display, 700);
  ctx.font = `700 ${size}px ${fonts.display}`;
  ctx.fillText("SAIFUL ISLAM", 62, titleY);
  ctx.shadowBlur = 0;

  const line = ctx.createLinearGradient(64, 0, width - 64, 0);
  line.addColorStop(0, "#00E5FF");
  line.addColorStop(0.55, "#246BFD");
  line.addColorStop(1, "#FF36B7");
  ctx.fillStyle = line;
  ctx.fillRect(64, titleY + 26, width - 128, 4);

  ctx.fillStyle = "#EAF6FF";
  ctx.font = `500 30px ${fonts.sans}`;
  ctx.fillText("FULL-STACK DEVELOPER  ·  DIGITAL PRODUCT BUILDER", 64, titleY + 82);

  ctx.fillStyle = "#A8B5C9";
  ctx.font = `400 22px ${fonts.sans}`;
  ctx.fillText("Web applications / commerce / measurement systems", 64, titleY + 126);

  // Side data ticks.
  ctx.fillStyle = "rgba(0,229,255,0.75)";
  for (let i = 0; i < 14; i += 1) {
    const h = 10 + ((i * 37) % 54);
    ctx.fillRect(width - 68, 140 + i * 17, h, 4);
  }
  ctx.fillStyle = "rgba(255,54,183,0.7)";
  ctx.fillRect(width - 72, 140, 6, 238);

  return finalizeCanvasTexture(canvas, { anisotropy: 8 });
}

export function createInfoScreenTexture(
  title: string,
  subtitle: string,
  lines: string[],
  accent: string,
  fonts: NeonFonts,
): THREE.CanvasTexture {
  const width = 768;
  const height = 512;
  const { canvas, ctx } = makeCanvas(width, height);
  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, "#040914");
  bg.addColorStop(1, "#081226");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = "rgba(126,170,220,0.16)";
  ctx.lineWidth = 1;
  for (let x = 0; x < width; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, width, 8);
  ctx.fillRect(0, 0, 8, height);

  ctx.textAlign = "left";
  ctx.fillStyle = accent;
  ctx.font = `500 18px ${fonts.mono}`;
  ctx.fillText(subtitle.toUpperCase(), 44, 64);

  ctx.fillStyle = "#F2FBFF";
  ctx.shadowColor = accent;
  ctx.shadowBlur = 14;
  const titleSize = fitFont(ctx, title.toUpperCase(), width - 88, 62, fonts.display, 700);
  ctx.font = `700 ${titleSize}px ${fonts.display}`;
  ctx.fillText(title.toUpperCase(), 40, 132);
  ctx.shadowBlur = 0;

  ctx.strokeStyle = "rgba(234,246,255,0.16)";
  ctx.beginPath();
  ctx.moveTo(44, 164);
  ctx.lineTo(width - 44, 164);
  ctx.stroke();

  ctx.font = `400 24px ${fonts.sans}`;
  ctx.fillStyle = "#C5D5E6";
  lines.forEach((line, index) => {
    const y = 218 + index * 46;
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(52, y - 8, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#C5D5E6";
    ctx.fillText(line, 74, y);
  });

  // Bottom data strip.
  ctx.fillStyle = "rgba(0,229,255,0.55)";
  for (let i = 0; i < 32; i += 1) {
    ctx.fillRect(44 + i * 21, height - 44, 11, 4 + ((i * 13) % 14));
  }
  return finalizeCanvasTexture(canvas, { anisotropy: 8 });
}

/* ---------------------------------------------------------- project screens */

export function drawProjectCanvas(
  canvas: HTMLCanvasElement,
  project: Project,
  image: HTMLImageElement | null,
  accent: string,
  fonts: NeonFonts,
): void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const width = canvas.width;
  const height = canvas.height;
  ctx.clearRect(0, 0, width, height);

  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, "#030812");
  bg.addColorStop(0.55, "#07101f");
  bg.addColorStop(1, "#0c0920");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = "rgba(126,170,220,0.14)";
  ctx.lineWidth = 1;
  for (let x = 0; x < width; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }
  for (let y = 0; y < height; y += 48) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }

  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, width, 7);
  ctx.fillRect(0, 0, 7, height);
  ctx.strokeStyle = "rgba(234,246,255,0.22)";
  ctx.lineWidth = 2;
  ctx.strokeRect(12, 14, width - 24, height - 28);

  // Left information column.
  ctx.textAlign = "left";
  ctx.fillStyle = accent;
  ctx.font = `500 19px ${fonts.mono}`;
  ctx.fillText(`PROJECT DISPLAY / ${project.index}`, 42, 64);

  ctx.fillStyle = "#F4FDFF";
  ctx.shadowColor = accent;
  ctx.shadowBlur = 16;
  const titleSize = fitFont(
    ctx,
    project.title.toUpperCase(),
    320,
    62,
    fonts.display,
    700,
  );
  ctx.font = `700 ${titleSize}px ${fonts.display}`;
  ctx.fillText(project.title.toUpperCase(), 40, 142);
  ctx.shadowBlur = 0;

  ctx.fillStyle = accent;
  ctx.fillRect(42, 168, 124, 3);

  ctx.fillStyle = "#C7D6E8";
  ctx.font = `500 20px ${fonts.sans}`;
  const summary = project.summary;
  const words = summary.split(" ");
  let line = "";
  let y = 210;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > 312) {
      ctx.fillText(line, 42, y);
      y += 29;
      line = word;
      if (y > 330) break;
    } else {
      line = test;
    }
  }
  if (line && y <= 330) ctx.fillText(line, 42, y);

  // Stack chips.
  ctx.font = `500 17px ${fonts.mono}`;
  let chipX = 42;
  let chipY = height - 118;
  project.stack.slice(0, 4).forEach((tech) => {
    const w = ctx.measureText(tech).width + 26;
    if (chipX + w > 352) {
      chipX = 42;
      chipY += 38;
    }
    ctx.strokeStyle = "rgba(0,229,255,0.35)";
    ctx.lineWidth = 1.5;
    roundRect(ctx, chipX, chipY - 20, w, 30, 6);
    ctx.stroke();
    ctx.fillStyle = "#9CCEDF";
    ctx.fillText(tech, chipX + 13, chipY);
    chipX += w + 8;
  });

  // Real screenshot panel.
  const imageX = 388;
  const imageY = 72;
  const imageW = width - imageX - 48;
  const imageH = height - 144;
  ctx.fillStyle = "#02050b";
  roundRect(ctx, imageX - 8, imageY - 8, imageW + 16, imageH + 16, 10);
  ctx.fill();
  ctx.strokeStyle = accent;
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 2;
  roundRect(ctx, imageX - 8, imageY - 8, imageW + 16, imageH + 16, 10);
  ctx.stroke();
  ctx.globalAlpha = 1;

  if (image && image.naturalWidth > 0) {
    const scale = Math.max(imageW / image.naturalWidth, imageH / image.naturalHeight);
    const dw = image.naturalWidth * scale;
    const dh = image.naturalHeight * scale;
    ctx.save();
    roundRect(ctx, imageX, imageY, imageW, imageH, 4);
    ctx.clip();
    ctx.drawImage(
      image,
      imageX + (imageW - dw) / 2,
      imageY + (imageH - dh) / 2,
      dw,
      dh,
    );
    ctx.restore();
  } else {
    ctx.fillStyle = "rgba(13,28,48,0.9)";
    roundRect(ctx, imageX, imageY, imageW, imageH, 4);
    ctx.fill();
    ctx.fillStyle = "rgba(0,229,255,0.6)";
    ctx.font = `500 20px ${fonts.mono}`;
    ctx.textAlign = "center";
    ctx.fillText("LOADING VISUAL FEED", imageX + imageW / 2, imageY + imageH / 2);
    ctx.textAlign = "left";
  }

  // Footer strip.
  ctx.fillStyle = "rgba(3,7,15,0.8)";
  ctx.fillRect(0, height - 46, width, 46);
  ctx.fillStyle = accent;
  ctx.fillRect(0, height - 48, width, 2);
  ctx.fillStyle = "#9FB3C8";
  ctx.font = `500 17px ${fonts.mono}`;
  ctx.fillText(project.categoryLabel.toUpperCase(), 42, height - 17);
  ctx.fillStyle = project.liveUrl ? "#00E5FF" : "#A8B5C9";
  ctx.textAlign = "right";
  ctx.fillText(
    project.liveUrl ? "LIVE DEMO // SELECT DISPLAY" : "CASE STUDY // SELECT DISPLAY",
    width - 42,
    height - 17,
  );
  ctx.textAlign = "left";
}

export function createProjectScreenTexture(
  project: Project,
  accent: string,
  fonts: NeonFonts,
): { canvas: HTMLCanvasElement; texture: THREE.CanvasTexture } {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 576;
  drawProjectCanvas(canvas, project, null, accent, fonts);
  const texture = finalizeCanvasTexture(canvas, { anisotropy: 8 });
  return { canvas, texture };
}

/* -------------------------------------------------------------- fx textures */

export function createRadialGlowTexture(): THREE.CanvasTexture {
  const size = 128;
  const { canvas, ctx } = makeCanvas(size, size);
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.22, "rgba(255,255,255,0.62)");
  grad.addColorStop(0.5, "rgba(255,255,255,0.18)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const texture = finalizeCanvasTexture(canvas, { anisotropy: 1 });
  return texture;
}

export function createSteamTexture(): THREE.CanvasTexture {
  const size = 128;
  const { canvas, ctx } = makeCanvas(size, size);
  const grad = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
  grad.addColorStop(0, "rgba(180,220,255,0.42)");
  grad.addColorStop(0.45, "rgba(140,185,230,0.16)");
  grad.addColorStop(1, "rgba(120,160,220,0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return finalizeCanvasTexture(canvas, { anisotropy: 1 });
}

export function createScanlineTexture(): THREE.CanvasTexture {
  const { canvas, ctx } = makeCanvas(32, 128);
  ctx.clearRect(0, 0, 32, 128);
  for (let y = 0; y < 128; y += 6) {
    ctx.fillStyle = y % 12 === 0 ? "rgba(255,255,255,0.2)" : "rgba(255,255,255,0.06)";
    ctx.fillRect(0, y, 32, 2);
  }
  const texture = finalizeCanvasTexture(canvas, { repeat: true, anisotropy: 1 });
  texture.repeat.set(1, 6);
  return texture;
}

export function createSteamSprite(count: number): THREE.CanvasTexture {
  const size = 256;
  const { canvas, ctx } = makeCanvas(size, size);
  const rng = createNeonRng(712);
  for (let i = 0; i < count; i += 1) {
    const x = size * (0.25 + rng() * 0.5);
    const y = size * (0.25 + rng() * 0.5);
    const r = 22 + rng() * 42;
    const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, "rgba(190,225,255,0.2)");
    grad.addColorStop(1, "rgba(150,190,240,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  return finalizeCanvasTexture(canvas, { anisotropy: 1 });
}
