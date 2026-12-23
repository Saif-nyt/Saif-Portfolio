"use client";

import { useEffect, useRef, useState } from "react";
import { JOURNEY_SCENES, sceneLife, type SceneLifeConfig } from "./forestScenes";
import { forestWorld } from "./world";
import {
  clamp,
  makeCoverMap,
  noise1,
  pointerOnCanvas,
  rand,
  smooth01,
  type CoverMap,
} from "./life/draw";
import { ButterflySystem } from "./life/butterflies";

const SCENE = JOURNEY_SCENES.find((s) => s.id === "guardian")!;

/*
 * The Forest Guardian — an original stag-like being built as a 2.5D skinned
 * character from a high-resolution photographic cut-out.
 *
 * Anatomy is rigged with eleven 2D bones (body, neck, head+antlers, four
 * two-segment legs). Every mesh vertex carries up to three smooth skin
 * weights; a WebGL2 vertex shader blends the bone matrices, so the neck can
 * lower to graze, the head can turn toward the visitor, legs swing in a
 * natural four-beat walk and the body breathes — all from one photograph
 * without seams. A Canvas 2D overlay adds the contact shadow, bioluminescent
 * antler nodes, drifting spores and butterflies.
 *
 * The guardian has its own behaviour state machine driven by the world clock
 * (wander → observe → notice → cautious approach → respond → graze/guide),
 * with pointer proximity, taps and the accessible acknowledgement cue as
 * optional inputs. It never chases the cursor.
 */

type M3 = number[]; // column-major 3x3: [a,b,0, c,d,0, e,f,1]

function mul3(A: M3, B: M3): M3 {
  const out = new Array<number>(9);
  for (let col = 0; col < 3; col++) {
    for (let row = 0; row < 3; row++) {
      let s = 0;
      for (let k = 0; k < 3; k++) s += A[k * 3 + row] * B[col * 3 + k];
      out[col * 3 + row] = s;
    }
  }
  return out;
}

function translate3(tx: number, ty: number): M3 {
  return [1, 0, 0, 0, 1, 0, tx, ty, 1];
}

/** Rotate by `ang` around pivot (ox, oy) in rest space. */
function pivot3(ox: number, oy: number, ang: number): M3 {
  const c = Math.cos(ang);
  const s = Math.sin(ang);
  const tx = ox - (c * ox - s * oy);
  const ty = oy - (s * ox + c * oy);
  return [c, s, 0, -s, c, 0, tx, ty, 1];
}

function apply3(m: M3, x: number, y: number): [number, number] {
  return [m[0] * x + m[3] * y + m[6], m[1] * x + m[4] * y + m[7]];
}

const BONE_COUNT = 11;
const BODY = 0;
const NECK = 1;
const HEAD = 2;

interface RigBO {
  ox: number;
  oy: number;
  parent: number;
}

/** Rest-pose joint positions in plate-UV of the cut-out (x right, y down). */
const BONES: RigBO[] = [
  { ox: 0.8, oy: 0.64, parent: -1 }, // 0 body
  { ox: 0.29, oy: 0.56, parent: 0 }, // 1 neck
  { ox: 0.185, oy: 0.345, parent: 1 }, // 2 head + antlers
  { ox: 0.397, oy: 0.695, parent: 0 }, // 3 front far upper
  { ox: 0.397, oy: 0.82, parent: 3 }, // 4 front far lower
  { ox: 0.457, oy: 0.69, parent: 0 }, // 5 front near upper
  { ox: 0.457, oy: 0.82, parent: 5 }, // 6 front near lower
  { ox: 0.855, oy: 0.665, parent: 0 }, // 7 hind far upper
  { ox: 0.885, oy: 0.815, parent: 7 }, // 8 hind far lower
  { ox: 0.93, oy: 0.66, parent: 0 }, // 9 hind near upper
  { ox: 0.955, oy: 0.81, parent: 9 }, // 10 hind near lower
];

interface MeshData {
  uv: Float32Array;
  bone: Float32Array;
  weight: Float32Array;
  index: Uint16Array;
  count: number;
}

function computeWeights(u: number, v: number): { idx: number[]; w: number[] } {
  const w = new Array<number>(BONE_COUNT).fill(0);

  // Head + antlers.
  let head = smooth01((0.372 - v) / 0.055) * smooth01((0.24 - u) / 0.05);
  head = Math.max(head, smooth01((0.335 - v) / 0.045) * smooth01((0.56 - u) / 0.09));
  head = Math.max(head, smooth01((0.165 - u) / 0.04) * smooth01((0.555 - v) / 0.05));
  w[HEAD] = head;

  // Neck.
  let neck =
    smooth01((0.345 - u) / 0.15) *
    smooth01((v - 0.28) / 0.08) *
    smooth01((0.68 - v) / 0.1);
  neck *= 1 - head;
  w[NECK] = Math.max(0, neck);

  // Front legs.
  const front =
    smooth01((v - 0.64) / 0.07) *
    smooth01((u - 0.33) / 0.035) *
    (1 - smooth01((u - 0.49) / 0.035)) *
    (1 - w[NECK] * 0.6);
  const fNear = smooth01((u - 0.416) / 0.024);
  const fLow = smooth01((v - 0.79) / 0.055);
  w[3] += front * (1 - fNear) * (1 - fLow);
  w[4] += front * (1 - fNear) * fLow;
  w[5] += front * fNear * (1 - fLow);
  w[6] += front * fNear * fLow;

  // Hind legs.
  const hind = smooth01((v - 0.62) / 0.085) * smooth01((u - 0.8) / 0.04);
  const hNear = smooth01((u - 0.885) / 0.03);
  const hLow = smooth01((v - 0.775) / 0.06);
  w[7] += hind * (1 - hNear) * (1 - hLow);
  w[8] += hind * (1 - hNear) * hLow;
  w[9] += hind * hNear * (1 - hLow);
  w[10] += hind * hNear * hLow;

  // Body baseline.
  w[BODY] = Math.max(0.0001, 1 - Math.max(w[NECK], w[HEAD]) - front - hind);

  const order = w
    .map((value, index) => ({ value, index }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 3);
  let total = 0;
  for (const o of order) total += Math.max(0, o.value);
  total = Math.max(total, 1e-6);
  return {
    idx: [order[0].index, order[1].index, order[2].index],
    w: [order[0].value / total, order[1].value / total, order[2].value / total],
  };
}

function buildMesh(): MeshData {
  const nx = 66;
  const ny = 58;
  const cols = nx + 1;
  const rows = ny + 1;
  const count = cols * rows;
  const uv = new Float32Array(count * 2);
  const bone = new Float32Array(count * 3);
  const weight = new Float32Array(count * 3);
  let p = 0;
  for (let j = 0; j < rows; j++) {
    const v = j / ny;
    for (let i = 0; i < cols; i++) {
      const u = i / nx;
      const { idx, w } = computeWeights(u, v);
      uv[p * 2] = u;
      uv[p * 2 + 1] = v;
      for (let k = 0; k < 3; k++) {
        bone[p * 3 + k] = idx[k];
        weight[p * 3 + k] = w[k];
      }
      p++;
    }
  }
  const index = new Uint16Array(nx * ny * 6);
  let q = 0;
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const a = j * cols + i;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;
      index[q++] = a;
      index[q++] = c;
      index[q++] = b;
      index[q++] = b;
      index[q++] = c;
      index[q++] = d;
    }
  }
  return { uv, bone, weight, index, count };
}

const VERT_SRC = `#version 300 es
precision highp float;
in vec2 aUv;
in vec3 aBone;
in vec3 aWeight;
uniform mat3 uBones[11];
uniform vec2 uCanvas;
uniform vec3 uPlace; // centerX px, groundY px, height px
uniform float uFlip; // +1 faces left (native cut-out), -1 faces right
uniform float uAspect;
out vec2 vUv;
void main() {
  vec3 p = vec3(aUv, 1.0);
  int b0 = int(aBone.x + 0.5);
  int b1 = int(aBone.y + 0.5);
  int b2 = int(aBone.z + 0.5);
  vec3 q = (uBones[b0] * p) * aWeight.x
         + (uBones[b1] * p) * aWeight.y
         + (uBones[b2] * p) * aWeight.z;
  vUv = aUv;
  float wpx = uPlace.z * uAspect * uFlip;
  float xpx = uPlace.x + (q.x - 0.5) * wpx;
  float ypx = uPlace.y - (1.0 - q.y) * uPlace.z;
  gl_Position = vec4(xpx / uCanvas.x * 2.0 - 1.0, 1.0 - ypx / uCanvas.y * 2.0, 0.0, 1.0);
}`;

const FRAG_SRC = `#version 300 es
precision highp float;
uniform sampler2D uTex;
uniform float uOpacity;
in vec2 vUv;
out vec4 outColor;
void main() {
  vec4 c = texture(uTex, vUv);
  float a = c.a * uOpacity;
  if (a < 0.02) discard;
  float lum = dot(c.rgb, vec3(0.299, 0.587, 0.114));
  vec3 rgb = c.rgb * mix(vec3(0.9, 0.98, 1.02), vec3(1.04, 1.0, 0.95), smoothstep(0.2, 0.8, lum));
  outColor = vec4(rgb, a);
}`;

interface Engine {
  gl: WebGL2RenderingContext | null;
  program: WebGLProgram | null;
  vao: WebGLVertexArrayObject | null;
  vboUv: WebGLBuffer | null;
  vboBone: WebGLBuffer | null;
  vboWeight: WebGLBuffer | null;
  ibo: WebGLBuffer | null;
  tex: WebGLTexture | null;
  uni: Record<string, WebGLUniformLocation | null>;
  indexCount: number;
  ok: boolean;
  mesh: MeshData | null;
}

type GState =
  | "enter"
  | "wander"
  | "observe"
  | "notice"
  | "approach"
  | "respond"
  | "graze"
  | "guide"
  | "away";

interface GuardianState {
  u: number;
  targetU: number;
  facingRight: boolean;
  state: GState;
  stateT: number;
  timer: number;
  walkPhase: number;
  walkAmp: number;
  speed: number;
  alpha: number;
  neck: number;
  head: number;
  graze: number;
  bow: number;
  glow: number;
  glowB: number;
  presence: number;
  pendingAck: boolean;
  hasGuided: boolean;
  seed: number;
  lookUp: number;
  headU: number;
}

const GLOW_NODES: Array<[number, number, number]> = [
  // [u, v, bone] — antler tines + a few along the brow / spine / flank
  [0.182, 0.27, HEAD],
  [0.11, 0.21, HEAD],
  [0.07, 0.14, HEAD],
  [0.2, 0.12, HEAD],
  [0.16, 0.04, HEAD],
  [0.37, 0.19, HEAD],
  [0.42, 0.07, HEAD],
  [0.47, 0.04, HEAD],
  [0.33, 0.1, HEAD],
  [0.215, 0.355, HEAD],
  [0.17, 0.6, NECK],
  [0.52, 0.46, BODY],
  [0.78, 0.43, BODY],
];

interface Spore {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  size: number;
}

interface FxRuntime {
  butterflies: ButterflySystem;
  life: SceneLifeConfig;
  spores: Spore[];
  nextSporeAt: number;
  smoke?: undefined;
}

function buildFxRuntime(mobile: boolean): FxRuntime {
  const life = sceneLife(SCENE, mobile);
  return {
    butterflies: new ButterflySystem(life.butterflies ?? 0, life.butterflyAnchors ?? []),
    life,
    spores: [],
    nextSporeAt: 0,
  };
}

export function GuardianFx({
  warm,
  reduced,
}: {
  warm: boolean;
  reduced: boolean;
}) {
  const glRef = useRef<HTMLCanvasElement>(null);
  const fxRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<Engine | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const fxRefState = useRef<FxRuntime | null>(null);
  const stateRef = useRef<GuardianState | null>(null);
  const [ready, setReady] = useState(false);

  /* ---------------------------------------------- assets + GL bootstrap */
  useEffect(() => {
    const glCanvas = glRef.current;
    if (!glCanvas) return;
    let disposed = false;

    const engine: Engine = {
      gl: null,
      program: null,
      vao: null,
      vboUv: null,
      vboBone: null,
      vboWeight: null,
      ibo: null,
      tex: null,
      uni: {},
      indexCount: 0,
      ok: false,
      mesh: buildMesh(),
    };
    engineRef.current = engine;

    const disposeGL = () => {
      const gl = engine.gl;
      if (!gl) return;
      try {
        if (engine.tex) gl.deleteTexture(engine.tex);
        if (engine.vboUv) gl.deleteBuffer(engine.vboUv);
        if (engine.vboBone) gl.deleteBuffer(engine.vboBone);
        if (engine.vboWeight) gl.deleteBuffer(engine.vboWeight);
        if (engine.ibo) gl.deleteBuffer(engine.ibo);
        if (engine.vao) gl.deleteVertexArray(engine.vao);
        if (engine.program) gl.deleteProgram(engine.program);
      } catch {
        /* context already gone */
      }
      engine.gl = null;
      engine.program = null;
      engine.vao = null;
      engine.tex = null;
      engine.ok = false;
    };

    const compile = (gl: WebGL2RenderingContext, type: number, src: string) => {
      const sh = gl.createShader(type);
      if (!sh) return null;
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        gl.deleteShader(sh);
        return null;
      }
      return sh;
    };

    const initGL = () => {
      const img = imgRef.current;
      const mesh = engine.mesh;
      if (!img || !mesh) return;
      try {
        const gl = engine.gl ?? glCanvas.getContext("webgl2", {
          alpha: true,
          antialias: true,
          depth: false,
          stencil: false,
          premultipliedAlpha: false,
          powerPreference: "low-power",
        });
        if (!gl || gl.isContextLost()) {
          engine.ok = false;
          return;
        }
        engine.gl = gl;
        if (!engine.program) {
          const vs = compile(gl, gl.VERTEX_SHADER, VERT_SRC);
          const fs = compile(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
          if (!vs || !fs) {
            engine.ok = false;
            return;
          }
          const prog = gl.createProgram();
          if (!prog) return;
          gl.attachShader(prog, vs);
          gl.attachShader(prog, fs);
          gl.linkProgram(prog);
          gl.deleteShader(vs);
          gl.deleteShader(fs);
          if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
            gl.deleteProgram(prog);
            engine.ok = false;
            return;
          }
          engine.program = prog;
        }
        gl.useProgram(engine.program);
        engine.vao = gl.createVertexArray();
        gl.bindVertexArray(engine.vao);

        const attrib = (name: string) => gl.getAttribLocation(engine.program!, name);
        const bind = (data: Float32Array, loc: number, size: number) => {
          const buf = gl.createBuffer();
          gl.bindBuffer(gl.ARRAY_BUFFER, buf);
          gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
          if (loc >= 0) {
            gl.enableVertexAttribArray(loc);
            gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
          }
          return buf;
        };
        engine.vboUv = bind(mesh.uv, attrib("aUv"), 2);
        engine.vboBone = bind(mesh.bone, attrib("aBone"), 3);
        engine.vboWeight = bind(mesh.weight, attrib("aWeight"), 3);
        engine.ibo = gl.createBuffer();
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, engine.ibo);
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.index, gl.STATIC_DRAW);
        engine.indexCount = mesh.index.length;

        const tex = gl.createTexture();
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 0);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
        engine.tex = tex;

        for (const name of ["uTex", "uOpacity", "uBones[0]", "uCanvas", "uPlace", "uFlip", "uAspect"]) {
          engine.uni[name] = gl.getUniformLocation(engine.program!, name);
        }
        gl.disable(gl.DEPTH_TEST);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        gl.clearColor(0, 0, 0, 0);
        engine.ok = true;
      } catch {
        engine.ok = false;
      }
    };

    const onLost = (e: Event) => {
      e.preventDefault();
      engine.ok = false;
    };
    const onRestored = () => {
      engine.gl = null;
      engine.program = null;
      initGL();
    };
    glCanvas.addEventListener("webglcontextlost", onLost);
    glCanvas.addEventListener("webglcontextrestored", onRestored);

    const img = new Image();
    img.decoding = "async";
    img.onload = () => {
      if (disposed) return;
      imgRef.current = img;
      initGL();
      setReady(true);
    };
    img.onerror = () => {
      if (!disposed) setReady(true);
    };
    img.src = "/environment/living-forest/creatures/guardian.webp";

    return () => {
      disposed = true;
      glCanvas.removeEventListener("webglcontextlost", onLost);
      glCanvas.removeEventListener("webglcontextrestored", onRestored);
      disposeGL();
    };
  }, []);

  /* ---------------------------------------------------------- main clock */
  useEffect(() => {
    if (reduced) {
      // Static frame for reduced-motion visitors; the fallback is drawn once.
    } else if (!warm) {
      return;
    }
    const glCanvas = glRef.current;
    const fxCanvas = fxRef.current;
    if (!glCanvas || !fxCanvas) return;
    const ctx = fxCanvas.getContext("2d");
    if (!ctx) return;

    let disposed = false;
    let raf = 0;
    let running = false;
    let last = 0;
    let elapsed = 0;
    let meta = { w: 1, h: 1, mobile: false, map: null as CoverMap | null };

    const ensureState = (mobile: boolean): GuardianState => {
      if (!stateRef.current) {
        const home = mobile ? 0.33 : 0.56;
        stateRef.current = {
          u: home,
          targetU: home,
          facingRight: false,
          state: "enter",
          stateT: 0,
          timer: 2.2,
          walkPhase: 0,
          walkAmp: 0,
          speed: 0,
          alpha: 0,
          neck: 0,
          head: 0,
          graze: 0,
          bow: 0,
          glow: 0,
          glowB: 0,
          presence: 0,
          pendingAck: false,
          hasGuided: false,
          seed: Math.random() * 10,
          lookUp: 0,
          headU: home,
        };
      }
      return stateRef.current;
    };

    const sizeNow = () => {
      const w = Math.max(1, glCanvas.clientWidth || 1);
      const h = Math.max(1, glCanvas.clientHeight || 1);
      const mobile = window.matchMedia("(max-width: 767px)").matches;
      const dpr = window.devicePixelRatio || 1;
      const glDpr = Math.min(dpr, mobile ? 1.25 : 1.5);
      const gw = Math.min(1900, Math.max(2, Math.round(w * glDpr)));
      const gh = Math.max(2, Math.round(gw * (h / w)));
      if (glCanvas.width !== gw || glCanvas.height !== gh) {
        glCanvas.width = gw;
        glCanvas.height = gh;
      }
      const fxDpr = Math.min(dpr, mobile ? 1 : 1.25);
      const fw = Math.max(2, Math.round(w * fxDpr));
      const fh = Math.max(2, Math.round(fw * (h / w)));
      if (fxCanvas.width !== fw || fxCanvas.height !== fh) {
        fxCanvas.width = fw;
        fxCanvas.height = fh;
      }
      const changed = meta.w !== w || meta.h !== h || meta.mobile !== mobile;
      meta = { w, h, mobile, map: makeCoverMap(w, h, mobile) };
      if (changed || !fxRefState.current) {
        fxRefState.current = buildFxRuntime(mobile);
      }
      return meta;
    };

    const bounds = (mobile: boolean) => {
      if (mobile) {
        return { uMin: 0.12, uMax: 0.6, groundV: 0.945, heightFrac: 0.32, home: 0.33 };
      }
      return { uMin: 0.4, uMax: 0.7, groundV: 0.932, heightFrac: 0.425, home: 0.56 };
    };

    const startWander = (s: GuardianState, bnd: ReturnType<typeof bounds>) => {
      const span = bnd.uMax - bnd.uMin;
      let next = s.u + rand(-0.55, 0.55) * span;
      if (Math.abs(next - s.u) < span * 0.22) {
        next = s.u + (s.u > bnd.home ? -1 : 1) * span * rand(0.35, 0.65);
      }
      s.targetU = clamp(next, bnd.uMin, bnd.uMax);
      s.state = "wander";
      s.stateT = 0;
    };

    const setState = (s: GuardianState, next: GState) => {
      if (s.state === next && next !== "respond") return;
      s.state = next;
      s.stateT = 0;
    };

    const acknowledge = () => {
      const s = stateRef.current;
      if (!s) return;
      s.pendingAck = true;
    };

    const onWorldEvent = (evt: { type: string }) => {
      if (evt.type === "guardian-ack") acknowledge();
    };
    const offWorld = forestWorld.on(onWorldEvent);

    const onPointerDown = (e: PointerEvent) => {
      const s = stateRef.current;
      const m = meta;
      if (!s || !m.map || document.hidden) return;
      const bnd = bounds(m.mobile);
      const ptr = pointerOnCanvas(forestWorld.pointer, { width: m.w, height: m.h });
      const cx = m.map.toX(s.u);
      const groundY = m.map.toY(bnd.groundV);
      const heightPx = bnd.heightFrac * m.h;
      const inside =
        Math.abs(ptr.x - cx) < heightPx * 0.55 &&
        ptr.y > groundY - heightPx * 1.05 &&
        ptr.y < groundY + heightPx * 0.12;
      if (inside) {
        s.pendingAck = true;
        forestWorld.noteTap(e.clientX, e.clientY);
      }
    };
    window.addEventListener("pointerdown", onPointerDown, { passive: true });

    let ro: ResizeObserver | null = null;
    if (!reduced) {
      ro =
        typeof ResizeObserver !== "undefined"
          ? new ResizeObserver(() => sizeNow())
          : null;
      ro?.observe(glCanvas);
    }

    const drawFrame = (dt: number, still: boolean) => {
      const m = sizeNow();
      const map = m.map!;
      const W = m.w;
      const H = m.h;
      const bnd = bounds(m.mobile);
      const s = ensureState(m.mobile);
      const fx = fxRefState.current!;
      const img = imgRef.current;
      const engine = engineRef.current;
      const t = still ? 2.4 : elapsed;

      if (still || reduced) {
        s.u = bnd.home;
        s.targetU = bnd.home;
        s.alpha = 1;
        s.facingRight = false;
        s.graze = 0;
        s.bow = 0;
        s.walkAmp = 0;
        s.neck = 0;
        s.head = 0;
        s.glowB = 0;
        s.graze = 0;
      }

      const heightPx = bnd.heightFrac * H * (1 + s.presence * 0.05);
      const cx = map.toX(s.u);
      const groundY = map.toY(bnd.groundV);
      const ptr = pointerOnCanvas(forestWorld.pointer, { width: W, height: H });
      const pointerState = forestWorld.pointer;
      const now = forestWorld.now();
      const justMoved = now - pointerState.lastMove < 0.25;
      const headX = cx + (s.facingRight ? 1 : -1) * heightPx * 0.28;
      const headY = groundY - heightPx * 0.82;
      const ptrDist = pointerState.active
        ? Math.hypot(ptr.x - headX, ptr.y - headY)
        : 1e9;
      const ptrU = clamp(map.fromX(ptr.x), 0, 1);
      const wind = still ? 0.4 : forestWorld.windAt(t, 0.8, 0.6);

      /* -------------------------------------------------- behaviour update */
      if (!still && !reduced) {
        s.stateT += dt;
        s.timer -= dt;
        s.glowB = Math.max(0, s.glowB - dt * 0.42);
        s.presence += ((s.state === "approach" || s.state === "notice" ? 1 : 0) - s.presence) * Math.min(1, dt * 1.4);

        if (s.pendingAck) {
          s.pendingAck = false;
          if (s.state !== "guide" && s.state !== "away") {
            setState(s, "respond");
            s.glowB = 1;
            // burst of luminous spores
            for (let i = 0; i < 16; i++) {
              const gx = cx + rand(-0.24, 0.24) * heightPx;
              const gy = groundY - heightPx * rand(0.55, 0.95);
              fx.spores.push({
                x: gx,
                y: gy,
                vx: rand(-16, 16),
                vy: -rand(8, 34),
                age: 0,
                life: rand(1.8, 3.6),
                size: rand(1.0, 2.4),
              });
            }
          }
        }

        let moveTarget: number | null = null;
        let moveSpeed = (bnd.uMax - bnd.uMin) * 0.065;
        let lookNeck = 0;
        let lookHead = 0;
        let grazeT = 0;
        let bowT = 0;

        switch (s.state) {
          case "enter": {
            s.alpha = Math.min(1, s.alpha + dt * 0.9);
            if (s.timer <= 0) {
              if (Math.random() < 0.6) {
                s.state = "observe";
                s.stateT = 0;
                s.timer = rand(2.5, 4.5);
              } else startWander(s, bnd);
            }
            break;
          }
          case "wander": {
            moveTarget = s.targetU;
            if (Math.abs(s.targetU - s.u) < 0.004) {
              setState(s, "observe");
              s.timer = rand(2.6, 5.6);
            }
            break;
          }
          case "observe": {
            // A calm, alert stance: slow looks, breathing, ear-flick feel.
            lookNeck = 0.03 * noise1(t * 0.6 + s.seed, 1.1);
            lookHead = 0.05 * noise1(t * 0.45 + s.seed, 2.3);
            if (pointerState.active && ptrDist < heightPx * 0.72) {
              setState(s, "notice");
            } else if (s.timer <= 0) {
              const progress = forestWorld.progress;
              if (progress > 0.5 && !s.hasGuided && Math.random() < 0.5) {
                s.hasGuided = true;
                s.facingRight = true;
                s.targetU = bnd.uMax + 0.14;
                setState(s, "guide");
              } else if (Math.random() < 0.42) {
                setState(s, "graze");
                s.timer = rand(4, 6.5);
              } else startWander(s, bnd);
            }
            break;
          }
          case "notice": {
            // Turn body toward the visitor if they are on the other side.
            if (Math.abs(ptrU - s.u) > 0.035) {
              const wantRight = ptrU > s.u;
              if (s.stateT > 0.7 && wantRight !== s.facingRight) s.facingRight = wantRight;
            }
            const dy = clamp((ptr.y - headY) / (heightPx * 0.95), -0.5, 0.5);
            lookNeck = dy * 0.34 + 0.04;
            lookHead = dy * 0.22;
            if (s.stateT > 3.4) {
              if (pointerState.active && ptrDist < heightPx * 0.62 && Math.abs(ptrU - s.u) > 0.03) {
                setState(s, "approach");
              } else {
                setState(s, "observe");
                s.timer = rand(2.2, 4);
              }
            }
            break;
          }
          case "approach": {
            moveSpeed *= 0.8;
            const target = clamp(ptrU, bnd.uMin, bnd.uMax);
            const veryClose = pointerState.active && ptrDist < heightPx * 0.36;
            if (!veryClose && Math.abs(target - s.u) > 0.012) {
              moveTarget = target;
              const wantRight = target > s.u;
              if (wantRight !== s.facingRight && s.stateT > 0.5) s.facingRight = wantRight;
            }
            const dy = clamp((ptr.y - headY) / (heightPx * 0.95), -0.5, 0.5);
            lookNeck = dy * 0.26 + 0.08;
            lookHead = dy * 0.18;
            if (s.stateT > 5 || (veryClose && s.stateT > 1.6)) {
              setState(s, "observe");
              s.timer = rand(2.6, 4.4);
            }
            break;
          }
          case "respond": {
            bowT = Math.sin(clamp(s.stateT / 2.6, 0, 1) * Math.PI);
            lookNeck = 0.05;
            lookHead = 0.08;
            if (s.stateT > 2.8) {
              setState(s, "observe");
              s.timer = rand(3, 5);
            }
            break;
          }
          case "graze": {
            grazeT = 1;
            if (s.stateT > 0.9 && pointerState.active && justMoved && ptrDist < heightPx * 0.8) {
              setState(s, "notice");
            } else if (s.timer <= 0) {
              setState(s, "observe");
              s.timer = rand(2, 3.6);
            }
            break;
          }
          case "guide": {
            moveSpeed *= 0.85;
            moveTarget = s.targetU;
            s.facingRight = true;
            if (s.u > bnd.uMax + 0.06) {
              setState(s, "away");
              s.timer = rand(8, 14);
            }
            break;
          }
          case "away": {
            s.alpha = Math.max(0, s.alpha - dt * 0.9);
            if (s.timer <= 0) {
              s.u = bnd.uMin - 0.08;
              s.targetU = bnd.home;
              s.facingRight = true;
              s.alpha = 0;
              setState(s, "enter");
              s.timer = 2.4;
            }
            break;
          }
        }

        // Locomotion
        if (moveTarget !== null && s.alpha > 0.2) {
          const diff = moveTarget - s.u;
          const moving = Math.abs(diff) > 0.003;
          if (moving) {
            const step = Math.min(Math.abs(diff), moveSpeed * dt);
            s.u += Math.sign(diff) * step;
            s.speed = moveSpeed;
            if (s.state === "wander" && Math.abs(diff) > 0.03) {
              s.facingRight = diff > 0;
            }
          } else {
            s.speed = 0;
          }
        } else {
          s.speed = 0;
        }
        const targetAmp = s.speed > 0 ? 1 : 0;
        s.walkAmp += (targetAmp - s.walkAmp) * Math.min(1, dt * 3.2);
        if (s.walkAmp > 0.02) {
          const speedPx = s.speed * map.unitX;
          s.walkPhase += dt * clamp((speedPx / Math.max(1, heightPx)) * 15, 0.4, 6) * s.walkAmp;
        }

        // Smooth head / neck targets
        const alert = s.state === "notice" || s.state === "approach" ? 0.07 : 0;
        const neckTarget =
          alert +
          lookNeck +
          (s.state === "graze" && s.stateT < 0.9 ? 0 : -0.98 * (s.state === "graze" ? 1 : 0)) -
          0.36 * bowT +
          0.012 * Math.sin(t * 1.15 + s.seed) +
          Math.sin(s.walkPhase * 2 + 0.5) * 0.018 * s.walkAmp;
        const headTarget =
          lookHead -
          0.34 * (s.state === "graze" ? 1 : 0) -
          0.2 * bowT +
          0.02 * Math.sin(t * 0.9 + s.seed) +
          Math.sin(s.walkPhase + 0.8) * 0.03 * s.walkAmp;
        void grazeT;
        s.neck += (neckTarget - s.neck) * Math.min(1, dt * (s.state === "graze" ? 2.0 : 4.5));
        s.head += (headTarget - s.head) * Math.min(1, dt * (s.state === "graze" ? 2.0 : 5.0));

        if (s.state === "enter") s.alpha = Math.min(1, s.alpha + dt * 0.9);
      }

      /* ------------------------------------------------------- skeleton */
      const amp = still ? 0 : s.walkAmp;
      const wp = still ? 0 : s.walkPhase;
      const bob = Math.sin(t * 1.2 + s.seed) * 0.0022 * (1 - amp) + Math.sin(wp * 2) * 0.0055 * amp;
      const bodyAng = Math.sin(wp) * 0.01 * amp;
      const angles = new Array<number>(BONE_COUNT).fill(0);
      angles[BODY] = bodyAng;
      angles[NECK] = s.neck;
      angles[HEAD] = s.head;
      // four-beat walk: diagonal pairs offset by ~half a stride
      const sinW = Math.sin(wp);
      const upperSwing = 0.3 * amp;
      const lowerBend = (phase: number) => (0.08 + Math.max(0, Math.sin(phase + 1.05)) * 0.62) * amp;
      angles[3] = sinW * upperSwing; // front far
      angles[4] = lowerBend(wp);
      angles[5] = Math.sin(wp + Math.PI) * upperSwing; // front near
      angles[6] = lowerBend(wp + Math.PI);
      angles[7] = Math.sin(wp + Math.PI * 0.58) * 0.26 * amp; // hind far
      angles[8] = (0.06 + Math.max(0, Math.sin(wp + Math.PI * 0.58 + 1.1)) * 0.52) * amp;
      angles[9] = Math.sin(wp + Math.PI * 1.58) * 0.26 * amp; // hind near
      angles[10] = (0.06 + Math.max(0, Math.sin(wp + Math.PI * 1.58 + 1.1)) * 0.52) * amp;

      const world: M3[] = new Array(BONE_COUNT);
      world[BODY] = mul3(translate3(0, bob), pivot3(BONES[0].ox, BONES[0].oy, angles[BODY]));
      for (let i = 1; i < BONE_COUNT; i++) {
        const b = BONES[i];
        world[i] = mul3(world[b.parent], pivot3(b.ox, b.oy, angles[i]));
      }

      const aspect = img ? img.width / img.height : 1.022;
      const flip = s.facingRight ? -1 : 1;

      /* ---------------------------------------------------------- GL draw */
      if (!still && !reduced && engine && engine.ok && engine.gl && engine.program) {
        const gl = engine.gl;
        const cw = glCanvas.width;
        const ch = glCanvas.height;
        gl.viewport(0, 0, cw, ch);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.useProgram(engine.program);
        gl.bindVertexArray(engine.vao);
        const flat = new Float32Array(BONE_COUNT * 9);
        for (let i = 0; i < BONE_COUNT; i++) flat.set(world[i], i * 9);
        gl.uniformMatrix3fv(engine.uni["uBones[0]"], false, flat);
        gl.uniform2f(engine.uni.uCanvas, cw, ch);
        gl.uniform3f(engine.uni.uPlace, cx * (cw / W), groundY * (ch / H), heightPx * (ch / H));
        gl.uniform1f(engine.uni.uFlip, flip);
        gl.uniform1f(engine.uni.uAspect, aspect);
        gl.uniform1f(engine.uni.uOpacity, s.alpha);
        gl.uniform1i(engine.uni.uTex, 0);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, engine.tex);
        gl.drawElements(gl.TRIANGLES, engine.indexCount, gl.UNSIGNED_SHORT, 0);
        gl.bindVertexArray(null);
      }

      /* ---------------------------------------------- canvas 2D overlay */
      ctx.setTransform(fxCanvas.width / W, 0, 0, fxCanvas.height / H, 0, 0);
      ctx.clearRect(0, 0, W, H);
      const glDrew = !still && !reduced && !!engine && engine.ok;

      // Contact shadow on the clearing floor.
      const shadow = ctx.createRadialGradient(
        cx,
        groundY + heightPx * 0.012,
        0,
        cx,
        groundY + heightPx * 0.012,
        heightPx * 0.36,
      );
      shadow.addColorStop(0, `rgba(2, 8, 6, ${0.5 * s.alpha})`);
      shadow.addColorStop(0.55, `rgba(2, 8, 6, ${0.24 * s.alpha})`);
      shadow.addColorStop(1, "rgba(2, 8, 6, 0)");
      ctx.save();
      ctx.translate(0, 0);
      ctx.scale(1, 0.26);
      ctx.fillStyle = shadow;
      ctx.beginPath();
      ctx.arc(cx, (groundY + heightPx * 0.012) / 0.26, heightPx * 0.38, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // 2D fallback sprite (reduced motion, missing WebGL2, or context lost).
      if (!glDrew && img && s.alpha > 0.01) {
        const wpx = heightPx * aspect;
        ctx.save();
        ctx.globalAlpha = s.alpha;
        ctx.translate(cx, groundY - heightPx * 0.5 + bob * heightPx);
        ctx.scale(flip, 1);
        ctx.drawImage(img, -wpx / 2, -heightPx / 2, wpx, heightPx);
        ctx.restore();
      }

      // Bioluminescent antler nodes + back markings, following the bones.
      const glow = 0.4 + 0.14 * Math.sin(t * 1.5 + s.seed) + 0.08 * Math.sin(t * 3.3) + s.glowB * 1.1;
      if (s.alpha > 0.02) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        for (let i = 0; i < GLOW_NODES.length; i++) {
          const [gu, gv, bone] = GLOW_NODES[i];
          const [ru, rv] = apply3(world[bone], gu, gv);
          const px = cx + (ru - 0.5) * heightPx * aspect * flip;
          const py = groundY - (1 - rv) * heightPx;
          const pul = glow * (0.72 + 0.28 * Math.sin(t * 1.9 + i * 1.7));
          const r = heightPx * (i < 9 ? 0.032 : 0.026) * (0.85 + 0.25 * pul);
          const g = ctx.createRadialGradient(px, py, 0, px, py, r * 2.4);
          g.addColorStop(0, `rgba(196, 255, 226, ${0.55 * pul * s.alpha})`);
          g.addColorStop(0.32, `rgba(96, 224, 176, ${0.26 * pul * s.alpha})`);
          g.addColorStop(1, "rgba(60, 160, 140, 0)");
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(px, py, r * 2.4, 0, Math.PI * 2);
          ctx.fill();
          if (i < 9) {
            ctx.fillStyle = `rgba(232, 255, 242, ${0.5 * pul * s.alpha})`;
            ctx.beginPath();
            ctx.arc(px, py, Math.max(1, r * 0.22), 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.restore();

        // Spores drifting off the antlers / coat.
        if (!still && !reduced) {
          if (t > fx.nextSporeAt && fx.spores.length < 26) {
            fx.nextSporeAt = t + rand(0.32, 0.7);
            const [gu, gv, bone] = GLOW_NODES[Math.floor(Math.random() * 9)];
            const [ru, rv] = apply3(world[bone], gu, gv);
            fx.spores.push({
              x: cx + (ru - 0.5) * heightPx * aspect * flip + rand(-8, 8),
              y: groundY - (1 - rv) * heightPx + rand(-6, 6),
              vx: rand(-5, 5),
              vy: -rand(5, 16),
              age: 0,
              life: rand(1.8, 3.4),
              size: rand(0.8, 1.9),
            });
          }
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          for (let i = fx.spores.length - 1; i >= 0; i--) {
            const p = fx.spores[i];
            p.age += dt;
            if (p.age >= p.life) {
              fx.spores.splice(i, 1);
              continue;
            }
            p.vx += ((wind - 0.38) * 18 + Math.sin(p.age * 1.4 + i) * 6 - p.vx) * Math.min(1, dt * 1.2);
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            const k = p.age / p.life;
            ctx.globalAlpha = Math.sin(k * Math.PI) * 0.62 * s.alpha;
            ctx.fillStyle = i % 3 === 0 ? "#ffe3ac" : "#a8f5d8";
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size * (0.7 + 0.5 * k), 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }
      }

      // Butterflies in the glade.
      if (!still && !reduced) {
        if (fx.butterflies.count > 0) {
          fx.butterflies.update(dt, t, map, wind, {
            x: ptr.x,
            y: ptr.y,
            active: pointerState.active,
            justMoved,
          });
          fx.butterflies.draw(ctx, t);
        }
      }
    };

    const frame = (now: number) => {
      raf = 0;
      if (!running || disposed) return;
      raf = requestAnimationFrame(frame);
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016;
      last = now;
      elapsed += dt;
      drawFrame(dt, false);
    };

    if (reduced) {
      drawFrame(0, true);
      return () => {
        disposed = true;
        offWorld();
        window.removeEventListener("pointerdown", onPointerDown);
      };
    }

    sizeNow();
    const onVisibility = () => {
      if (document.hidden) {
        running = false;
        if (raf) cancelAnimationFrame(raf);
        raf = 0;
      } else if (!running) {
        running = true;
        last = 0;
        raf = requestAnimationFrame(frame);
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    running = !document.hidden;
    if (running) raf = requestAnimationFrame(frame);

    return () => {
      disposed = true;
      running = false;
      if (raf) cancelAnimationFrame(raf);
      ro?.disconnect();
      offWorld();
      window.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [warm, reduced, ready]);

  return (
    <>
      <canvas ref={glRef} className="jj-guardian-gl" aria-hidden="true" />
      <canvas ref={fxRef} className="jj-guardian-fx" aria-hidden="true" />
    </>
  );
}

