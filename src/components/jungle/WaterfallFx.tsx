"use client";

import { useEffect, useRef } from "react";
import { WATERFALL_FRAGMENT_SHADER, WATERFALL_VERTEX_SHADER } from "./waterfallShader";
import { forestWorld } from "./world";
import { makeCoverMap, type CoverMap } from "./life/draw";
import { WaterSpirit } from "./life/waterSpirit";

/**
 * Living waterfall layer — mounted inside the Waterfall Crossing chapter's
 * land plate.
 *
 * Two stacked canvases share one animation loop:
 *
 *  - `jj-water-gl` (WebGL): draws the land photograph through the flow shader,
 *    animating only the water pixels (three flow layers, bounded photo
 *    advection, plunge-pool ripples, glints, foam fringe and reflection
 *    streaks). If WebGL is unavailable the canvas hides itself and the plain
 *    photograph underneath stays visible.
 *  - `jj-water-mist` (Canvas 2D): rising mist puffs and ballistic spray
 *    droplets from the impact zones, layered additively at 1× backing store.
 *
 * The loop is time-based, never scroll-based, so the water keeps flowing when
 * scrolling stops. It pauses when the chapter is covered by the next one,
 * when the tab is hidden, or when the chapter is far away. A light quality
 * governor lowers the WebGL render scale if frames start to run long.
 */

interface WaterfallFxProps {
  /** Chapter is near or on screen (waterfall / neighbouring chapters). */
  awake: boolean;
  /** prefers-reduced-motion: skip the canvases entirely; the plate shows. */
  reduced: boolean;
}

interface EmitterConfig {
  /** Horizontal position in plate-UV space. */
  u: number;
  /** Vertical position in plate-UV space (shoreline / foam line). */
  v: number;
  /** Horizontal spread in plate-UV space. */
  spread: number;
  /** Relative output 0..1. */
  strength: number;
}

interface ModeConfig {
  /** Plate-UV y of the plunge-pool shoreline. */
  poolY: number;
  /** How far up the plate to sample cascade columns for pool reflections. */
  sampleUp: number;
  /** CSS object-position y used by the land plate. */
  posY: number;
  emitters: EmitterConfig[];
  mistCount: number;
  dropCount: number;
}

// Impact zones measured from the graded land plates (desktop 16:9 / mobile 9:19.5).
const DESKTOP_CFG: ModeConfig = {
  poolY: 0.893,
  sampleUp: 0.115,
  posY: 0.52,
  emitters: [
    { u: 0.07, v: 0.89, spread: 0.03, strength: 0.5 },
    { u: 0.28, v: 0.892, spread: 0.065, strength: 0.85 },
    { u: 0.545, v: 0.892, spread: 0.085, strength: 1.0 },
    { u: 0.66, v: 0.894, spread: 0.045, strength: 0.75 },
    { u: 0.885, v: 0.895, spread: 0.05, strength: 0.85 },
  ],
  mistCount: 46,
  dropCount: 26,
};

const MOBILE_CFG: ModeConfig = {
  poolY: 0.835,
  sampleUp: 0.155,
  posY: 0.5,
  emitters: [
    { u: 0.29, v: 0.837, spread: 0.14, strength: 1.0 },
    { u: 0.47, v: 0.836, spread: 0.08, strength: 0.85 },
    { u: 0.72, v: 0.838, spread: 0.035, strength: 0.55 },
  ],
  mistCount: 28,
  dropCount: 16,
};

interface MistParticle {
  e: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  size: number;
  alpha: number;
  seed: number;
  sway: number;
}

interface DropParticle {
  e: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  size: number;
}

interface EmitterPx {
  x: number;
  y: number;
  rx: number;
  strength: number;
}

function makeSprite(size: number, stops: Array<[number, string]>): HTMLCanvasElement {
  const sprite = document.createElement("canvas");
  sprite.width = size;
  sprite.height = size;
  const ctx = sprite.getContext("2d");
  if (!ctx) return sprite;
  const r = size / 2;
  const gradient = ctx.createRadialGradient(r, r, 0, r, r, r);
  for (const [offset, color] of stops) gradient.addColorStop(offset, color);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  return sprite;
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

export function WaterfallFx({ awake, reduced }: WaterfallFxProps) {
  const glCanvasRef = useRef<HTMLCanvasElement>(null);
  const mistCanvasRef = useRef<HTMLCanvasElement>(null);
  const awakeRef = useRef(awake);
  const controllerRef = useRef<{ setAwake: (value: boolean) => void } | null>(null);

  useEffect(() => {
    awakeRef.current = awake;
    controllerRef.current?.setAwake(awake);
  }, [awake]);

  useEffect(() => {
    if (reduced) return;

    const glCanvas = glCanvasRef.current;
    const mistCanvas = mistCanvasRef.current;
    if (!glCanvas || !mistCanvas) return;
    const sceneEl = glCanvas.closest<HTMLElement>("[data-jj-scene]");
    const landImg = sceneEl?.querySelector<HTMLImageElement>('[data-jj-layer="land"] img') ?? null;
    if (!sceneEl || !landImg) return;

    const mistCtx = mistCanvas.getContext("2d");
    if (!mistCtx) return;

    /* ------------------------------------------------------------ state */
    const mobileQuery = window.matchMedia("(max-width: 767px)");
    let mobile = mobileQuery.matches;
    let cfg = mobile ? MOBILE_CFG : DESKTOP_CFG;

    let cssW = 1;
    let cssH = 1;
    let texW = 0;
    let texH = 0;

    // WebGL handles (all optional — the mist layer still runs without them).
    let gl: WebGLRenderingContext | null = null;
    let program: WebGLProgram | null = null;
    let texture: WebGLTexture | null = null;
    let quad: WebGLBuffer | null = null;
    let aPosLoc = -1;
    const uni: Record<string, WebGLUniformLocation | null> = {};
    let glReady = false;
    let texReady = false;

    let raf = 0;
    let running = false;
    let disposed = false;
    let covered = sceneEl.dataset.jjCovered === "true";
    let live = sceneEl.dataset.jjLive === "true";
    let awakeNow = false;
    let hasStarted = false;
    let lastRaf = 0;
    let lastDraw = 0;
    let elapsed = 12; // start off zero so patterns never sit in an obvious seed frame
    let revealing = 0;
    let quality = mobile ? 0.85 : 1;
    let avgInterval = 16.7;
    let slowFrames = 0;

    const ptr = { x: 0, y: 0 };
    const ptrTarget = { x: 0, y: 0 };

    let mistBackingW = 0;
    let mistBackingH = 0;
    const mists: MistParticle[] = [];
    const drops: DropParticle[] = [];
    let emittersPx: EmitterPx[] = [];
    const spirit = new WaterSpirit();
    let mistSurge = 0;
    let spiritSeen = false;
    let mistMap: CoverMap = makeCoverMap(1, 1, mobile);

    const mistSprite = makeSprite(128, [
      [0, "rgba(232, 246, 246, 1)"],
      [0.32, "rgba(212, 236, 236, 0.62)"],
      [0.66, "rgba(186, 222, 224, 0.2)"],
      [1, "rgba(168, 208, 214, 0)"],
    ]);
    const dropSprite = makeSprite(16, [
      [0, "rgba(244, 252, 252, 0.95)"],
      [0.42, "rgba(214, 238, 240, 0.55)"],
      [1, "rgba(190, 224, 228, 0)"],
    ]);

    /* ---------------------------------------------------------- WebGL init */
    const compile = (g: WebGLRenderingContext, type: number, src: string) => {
      const shader = g.createShader(type);
      if (!shader) return null;
      g.shaderSource(shader, src);
      g.compileShader(shader);
      if (!g.getShaderParameter(shader, g.COMPILE_STATUS)) {
        g.deleteShader(shader);
        return null;
      }
      return shader;
    };

    const failGL = () => {
      glReady = false;
      texReady = false;
      // The graded plate underneath is the fallback; mist keeps animating.
      glCanvas.style.display = "none";
    };

    const onContextLost = (event: Event) => {
      event.preventDefault();
      failGL();
    };

    const onContextRestored = () => {
      glCanvas.style.display = "";
      initGL();
    };

    const initGL = () => {
      try {
        const context =
          glCanvas.getContext("webgl", {
            alpha: false,
            antialias: false,
            depth: false,
            stencil: false,
            premultipliedAlpha: false,
            preserveDrawingBuffer: false,
            powerPreference: "low-power",
          }) ?? null;
        if (!context || context.isContextLost?.()) {
          failGL();
          return;
        }
        const vs = compile(context, context.VERTEX_SHADER, WATERFALL_VERTEX_SHADER);
        const fs = compile(context, context.FRAGMENT_SHADER, WATERFALL_FRAGMENT_SHADER);
        if (!vs || !fs) {
          failGL();
          return;
        }
        const prog = context.createProgram();
        if (!prog) {
          failGL();
          return;
        }
        context.attachShader(prog, vs);
        context.attachShader(prog, fs);
        context.bindAttribLocation(prog, 0, "aPos");
        context.linkProgram(prog);
        context.deleteShader(vs);
        context.deleteShader(fs);
        if (!context.getProgramParameter(prog, context.LINK_STATUS)) {
          context.deleteProgram(prog);
          failGL();
          return;
        }
        const buffer = context.createBuffer();
        if (!buffer) {
          context.deleteProgram(prog);
          failGL();
          return;
        }
        context.bindBuffer(context.ARRAY_BUFFER, buffer);
        context.bufferData(
          context.ARRAY_BUFFER,
          new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
          context.STATIC_DRAW,
        );
        for (const name of [
          "uTex",
          "uRes",
          "uTexSize",
          "uPos",
          "uPointer",
          "uTime",
          "uPoolY",
          "uSampleUp",
          "uMobile",
          "uReveal",
        ]) {
          uni[name] = context.getUniformLocation(prog, name);
        }
        gl = context;
        program = prog;
        quad = buffer;
        aPosLoc = 0;
        glReady = true;
        uploadTexture();
      } catch {
        failGL();
      }
    };

    const uploadTexture = () => {
      if (!glReady || !gl || !landImg.complete || landImg.naturalWidth === 0) return;
      try {
        const tex = gl.createTexture();
        if (!tex) {
          failGL();
          return;
        }
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 0);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, landImg);
        texture = tex;
        texW = landImg.naturalWidth;
        texH = landImg.naturalHeight;
        texReady = true;
        resize();
      } catch {
        failGL();
      }
    };

    /* --------------------------------------------------------- layout/math */
    const computeEmittersPx = () => {
      const Av = cssW / Math.max(cssH, 1);
      const Ai = texW > 0 && texH > 0 ? texW / texH : mobile ? 1290 / 2795 : 16 / 9;
      const fw = Av > Ai ? 1 : Av / Ai;
      const fh = Av > Ai ? Ai / Av : 1;
      emittersPx = cfg.emitters.map((e) => ({
        x: ((e.u - (1 - fw) * 0.5) / fw) * cssW,
        y: ((e.v - (1 - fh) * cfg.posY) / fh) * cssH,
        rx: (e.spread / fw) * cssW,
        strength: e.strength,
      }));
    };

    const pickEmitter = (): { e: number; em: EmitterPx } => {
      if (emittersPx.length === 0) {
        return { e: 0, em: { x: cssW * 0.55, y: cssH * 0.86, rx: cssW * 0.1, strength: 1 } };
      }
      // Weighted pick so the main cascade produces most of the mist.
      let total = 0;
      for (const em of emittersPx) total += Math.max(0.1, em.strength);
      let roll = Math.random() * total;
      for (let i = 0; i < emittersPx.length; i++) {
        roll -= Math.max(0.1, emittersPx[i].strength);
        if (roll <= 0) return { e: i, em: emittersPx[i] };
      }
      const last = emittersPx.length - 1;
      return { e: last, em: emittersPx[last] };
    };

    const seedMist = (p: MistParticle, initial: boolean) => {
      const { e, em } = pickEmitter();
      p.e = e;
      p.x = em.x + (Math.random() * 2 - 1) * em.rx;
      p.y = em.y + (Math.random() * 2 - 1) * em.rx * 0.16 - 2;
      p.vx = (Math.random() * 2 - 1) * 11 * (0.75 + em.strength * 0.4);
      p.vy = -(6 + Math.random() * 15) * (0.8 + em.strength * 0.35);
      p.life = 2.4 + Math.random() * 2.9;
      p.size = (mobile ? 20 : 26) + Math.random() * (mobile ? 26 : 44);
      p.alpha = (0.08 + Math.random() * 0.11) * (0.55 + 0.45 * em.strength);
      p.seed = Math.random() * Math.PI * 2;
      p.sway = 4 + Math.random() * 10;
      p.age = 0;
      if (initial) {
        p.age = Math.random() * p.life;
        p.x += p.vx * p.age;
        p.y += p.vy * p.age * 0.8;
      }
    };

    const seedDrop = (d: DropParticle, initial: boolean) => {
      const { e, em } = pickEmitter();
      d.e = e;
      d.x = em.x + (Math.random() * 2 - 1) * em.rx * 0.75;
      d.y = em.y - 2;
      d.vx = (Math.random() * 2 - 1) * (mobile ? 30 : 42);
      d.vy = -(mobile ? 22 : 28) - Math.random() * (mobile ? 42 : 58);
      d.life = 0.55 + Math.random() * 0.75;
      d.size = 0.9 + Math.random() * (mobile ? 0.9 : 1.3);
      d.age = 0;
      if (initial) {
        d.age = Math.random() * d.life;
        d.x += d.vx * d.age;
        d.y += d.vy * d.age + 75 * d.age * d.age;
      }
    };

    const buildParticles = () => {
      mists.length = 0;
      drops.length = 0;
      for (let i = 0; i < cfg.mistCount; i++) {
        const p: MistParticle = {
          e: 0,
          x: 0,
          y: 0,
          vx: 0,
          vy: 0,
          age: 0,
          life: 1,
          size: 30,
          alpha: 0.06,
          seed: 0,
          sway: 6,
        };
        seedMist(p, true);
        mists.push(p);
      }
      for (let i = 0; i < cfg.dropCount; i++) {
        const d: DropParticle = { e: 0, x: 0, y: 0, vx: 0, vy: 0, age: 0, life: 1, size: 1.4 };
        seedDrop(d, true);
        drops.push(d);
      }
    };

    const resizeGL = () => {
      if (!gl || !glReady) return;
      const dpr = Math.min(window.devicePixelRatio || 1, mobile ? 1.25 : 1.5);
      const maxW = mobile ? 1080 : 1920;
      let scale = dpr * quality;
      if (cssW * scale > maxW) scale = maxW / cssW;
      const w = Math.max(2, Math.round(cssW * scale));
      const h = Math.max(2, Math.round(cssH * scale));
      if (glCanvas.width !== w || glCanvas.height !== h) {
        glCanvas.width = w;
        glCanvas.height = h;
      }
      gl.viewport(0, 0, w, h);
    };

    const resize = () => {
      cssW = Math.max(1, glCanvas.clientWidth || sceneEl.clientWidth || 1);
      cssH = Math.max(1, glCanvas.clientHeight || sceneEl.clientHeight || 1);

      const nextMobile = mobileQuery.matches;
      if (nextMobile !== mobile) {
        mobile = nextMobile;
        cfg = mobile ? MOBILE_CFG : DESKTOP_CFG;
        quality = mobile ? 0.85 : 1;
        computeEmittersPx();
        buildParticles();
      } else if (emittersPx.length === 0) {
        computeEmittersPx();
      } else {
        computeEmittersPx();
        // Keep existing particle life, clamp positions that fell outside.
        for (const p of mists) {
          p.x = clamp(p.x, -40, cssW + 40);
          p.y = clamp(p.y, -40, cssH + 40);
        }
      }

      if (glReady) resizeGL();
      mistMap = makeCoverMap(cssW, cssH, mobile);

      // Mist canvas: 1x backing store (soft additive glows gain nothing from retina).
      const mw = Math.max(2, Math.round(cssW));
      const mh = Math.max(2, Math.round(cssH));
      if (mistBackingW !== mw || mistBackingH !== mh) {
        mistBackingW = mw;
        mistBackingH = mh;
        mistCanvas.width = mw;
        mistCanvas.height = mh;
      }
    };

    /* ------------------------------------------------------------- drawing */
    const drawGL = () => {
      if (!gl || !program || !quad || !texture || !glReady || !texReady) return;
      gl.useProgram(program);
      gl.bindBuffer(gl.ARRAY_BUFFER, quad);
      gl.enableVertexAttribArray(aPosLoc);
      gl.vertexAttribPointer(aPosLoc, 2, gl.FLOAT, false, 0, 0);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.uniform1i(uni.uTex, 0);
      gl.uniform2f(uni.uRes, glCanvas.width, glCanvas.height);
      gl.uniform2f(uni.uTexSize, texW, texH);
      gl.uniform2f(uni.uPos, 0.5, cfg.posY);
      gl.uniform2f(uni.uPointer, ptr.x, ptr.y);
      gl.uniform1f(uni.uTime, elapsed);
      gl.uniform1f(uni.uPoolY, cfg.poolY);
      gl.uniform1f(uni.uSampleUp, cfg.sampleUp);
      gl.uniform1f(uni.uMobile, mobile ? 1 : 0);
      gl.uniform1f(uni.uReveal, revealing);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };

    const drawMist = (dt: number) => {
      const ctx = mistCtx;
      const W = mistBackingW;
      const H = mistBackingH;
      if (W < 2 || H < 2) return;
      ctx.clearRect(0, 0, W, H);
      const worldWind = forestWorld.windAt(elapsed, 1.4, 0.55);
      const wind = -ptr.x * 12 * (mobile ? 0.7 : 1) + (worldWind - 0.4) * 26;
      const surge = mistSurge;

      // Rare water spirit first, so the mist puffs drift across its body.
      spirit.update(dt, elapsed, mistMap, worldWind);
      spirit.draw(ctx, elapsed, mistMap);

      ctx.globalCompositeOperation = "lighter";

      // Ballistic spray droplets (a little livelier during mist surges).
      for (const d of drops) {
        d.age += dt * (1 + surge * 0.6);
        if (d.age >= d.life) seedDrop(d, false);
        d.vy += 150 * dt;
        d.vx += wind * 0.35 * dt;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        const k = d.age / d.life;
        const env = Math.min(1, k * 6) * (1 - k);
        const s = d.size * (0.7 + 0.5 * (1 - k));
        ctx.globalAlpha = Math.min(0.95, env * revealing * (0.95 + surge * 0.35));
        ctx.drawImage(dropSprite, d.x - s, d.y - s, s * 2, s * 2);
      }

      // Rising, spreading mist puffs.
      for (const p of mists) {
        p.age += dt * (1 + surge * 0.45);
        if (p.age >= p.life) {
          seedMist(p, false);
          continue;
        }
        const k = p.age / p.life;
        p.x +=
          (p.vx + wind * (0.35 + k * 0.85) + Math.sin(p.age * 0.9 + p.seed) * p.sway) * dt;
        p.y += p.vy * (1 - k * 0.35) * (1 + surge * 0.55) * dt;
        const env = Math.min(1, k * 5) * (1 - k) * (1 - k * 0.25);
        const r = p.size * (0.55 + k * 1.05);
        ctx.globalAlpha = Math.min(0.55, p.alpha * env * revealing * (1 + surge * 0.55));
        ctx.drawImage(mistSprite, p.x - r, p.y - r * 0.68, r * 2, r * 1.36);
      }

      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";
    };

    /* --------------------------------------------------------------- loop */
    const frame = (now: number) => {
      raf = 0;
      if (!running || disposed) return;
      raf = requestAnimationFrame(frame);

      const dtRaw = lastRaf ? (now - lastRaf) / 1000 : 0.016;
      lastRaf = now;

      // Phones render the waterfall at ~30fps; desktop uses the display cadence.
      if (mobile && lastDraw && now - lastDraw < 30) return;

      const dt = clamp(dtRaw, 0.001, 0.05);
      lastDraw = now;
      elapsed += dt;
      revealing = Math.min(1, revealing + dt / 1.7);

      ptr.x += (ptrTarget.x - ptr.x) * Math.min(1, dt * 3.2);
      ptr.y += (ptrTarget.y - ptr.y) * Math.min(1, dt * 3.2);

      if (dtRaw > 0.004 && dtRaw < 0.25) {
        avgInterval += (dtRaw * 1000 - avgInterval) * 0.05;
        slowFrames += 1;
        if (slowFrames > 45) {
          slowFrames = 0;
          const limit = mobile ? 44 : 25;
          if (avgInterval > limit && quality > 0.5) {
            quality = Math.max(0.5, quality * 0.82);
            resizeGL();
          }
        }
      }

      mistSurge = Math.max(0, mistSurge - dt * 0.3);
      if (!spiritSeen && elapsed > 6.5 && revealing > 0.7) {
        spiritSeen = true;
        spirit.trigger(mobile);
      }
      if (glReady) drawGL();
      drawMist(dt);
    };

    const syncRunning = () => {
      const should = awakeNow && live && !covered && !document.hidden && !disposed;
      if (should && !running) {
        running = true;
        if (hasStarted) {
          revealing = Math.min(revealing, 0.35);
        } else {
          revealing = 0;
          hasStarted = true;
        }
        lastRaf = 0;
        lastDraw = 0;
        raf = requestAnimationFrame(frame);
      } else if (!should && running) {
        running = false;
        if (raf) cancelAnimationFrame(raf);
        raf = 0;
        lastRaf = 0;
        lastDraw = 0;
      }
    };

    /* ---------------------------------------------------------- listeners */
    const onPointerMove = (event: PointerEvent) => {
      if (event.pointerType === "touch") return;
      ptrTarget.x = clamp((event.clientX / window.innerWidth - 0.5) * 2, -1, 1);
      ptrTarget.y = clamp((event.clientY / window.innerHeight - 0.5) * 2, -1, 1);
    };
    const onPointerLeave = () => {
      ptrTarget.x = 0;
      ptrTarget.y = 0;
    };
    const onVisibility = () => syncRunning();
    const onModeChange = () => resize();
    const onLandLoad = () => {
      if (disposed) return;
      glCanvas.style.display = "";
      initGL();
    };
    const imageReady = landImg.complete && landImg.naturalWidth > 0;
    if (!imageReady) {
      glCanvas.style.display = "none";
      landImg.addEventListener("load", onLandLoad, { once: true });
    }

    const offWorld = forestWorld.on((evt) => {
      if (evt.type === "water-spirit") spirit.trigger(mobile);
      else if (evt.type === "mist-surge") mistSurge = Math.min(1, 0.7 + (evt.strength ?? 0.3) * 0.4);
    });

    const finePointer = window.matchMedia("(pointer: fine)").matches;
    if (finePointer) {
      window.addEventListener("pointermove", onPointerMove, { passive: true });
      document.documentElement.addEventListener("pointerleave", onPointerLeave);
    }
    document.addEventListener("visibilitychange", onVisibility);
    mobileQuery.addEventListener("change", onModeChange);
    glCanvas.addEventListener("webglcontextlost", onContextLost);
    glCanvas.addEventListener("webglcontextrestored", onContextRestored);

    const resizeObserver =
      typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => resize()) : null;
    resizeObserver?.observe(glCanvas);

    const coverObserver = new MutationObserver(() => {
      covered = sceneEl.dataset.jjCovered === "true";
      const nextLive = sceneEl.dataset.jjLive === "true";
      if (!awakeNow && nextLive) revealing = Math.min(revealing, 0.3);
      live = nextLive;
      syncRunning();
    });
    coverObserver.observe(sceneEl, {
      attributes: true,
      attributeFilter: ["data-jj-covered", "data-jj-live"],
    });

    // Build immediately even if the land image is still decoding. WebGL is
    // initialised only after every helper above exists, so a cached image
    // (already complete at mount) cannot hit an uninitialised helper.
    resize();
    computeEmittersPx();
    buildParticles();
    if (imageReady) initGL();

    controllerRef.current = {
      setAwake: (value: boolean) => {
        awakeNow = value;
        syncRunning();
      },
    };
    awakeNow = awakeRef.current;
    syncRunning();

    return () => {
      disposed = true;
      running = false;
      controllerRef.current = null;
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", onPointerMove);
      document.documentElement.removeEventListener("pointerleave", onPointerLeave);
      document.removeEventListener("visibilitychange", onVisibility);
      offWorld();
      mobileQuery.removeEventListener("change", onModeChange);
      landImg.removeEventListener("load", onLandLoad);
      glCanvas.removeEventListener("webglcontextlost", onContextLost);
      glCanvas.removeEventListener("webglcontextrestored", onContextRestored);
      resizeObserver?.disconnect();
      coverObserver.disconnect();
      if (gl) {
        if (texture) gl.deleteTexture(texture);
        if (quad) gl.deleteBuffer(quad);
        if (program) gl.deleteProgram(program);
        // Do not call WEBGL_lose_context synchronously here: releasing the
        // context while the next route's context is being created can hand
        // that new canvas an already-lost context in some Chromium builds.
        // The canvas leaves the DOM with this component, so the context is
        // reclaimed with it.
      }
      gl = null;
      program = null;
      texture = null;
      quad = null;
    };
    // `awake` is intentionally synced through awakeRef/controllerRef so toggling
    // it never tears down and recreates the GL context.
  }, [reduced]);

  return (
    <div className="jj-water-layer" data-jj-waterfall>
      <canvas ref={glCanvasRef} className="jj-water-gl" aria-hidden="true" />
      <canvas ref={mistCanvasRef} className="jj-water-mist" aria-hidden="true" />
    </div>
  );
}
