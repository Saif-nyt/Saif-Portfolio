import * as THREE from "three";

/* Shared GLSL snippets -------------------------------------------------- */

const FOG_FN = /* glsl */ `
  float jjFog(float z, float density) {
    return 1.0 - exp(-density * density * z * z);
  }
`;

const TONEMAP = /* glsl */ `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
`;

/* Sky dome -------------------------------------------------------------- */

export function createSkyMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTop: { value: new THREE.Color("#071512") },
      uHorizon: { value: new THREE.Color("#36534b") },
      uSunDir: { value: new THREE.Vector3(-0.42, 0.68, -0.6).normalize() },
      uSunColor: { value: new THREE.Color("#ffe2b8") },
      uFogColor: { value: new THREE.Color("#10251e") },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uTop;
      uniform vec3 uHorizon;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uFogColor;
      varying vec3 vDir;
      void main() {
        vec3 dir = normalize(vDir);
        float h = clamp(dir.y, 0.0, 1.0);
        vec3 col = mix(uHorizon, uTop, smoothstep(0.0, 0.62, h));
        // Blend the eye-level horizon into the live fog colour so distance
        // culling at the fog limit is invisible: a hidden far chunk leaves
        // exactly the same misty tone as a fully fogged one.
        float haze = 1.0 - smoothstep(0.015, 0.13, dir.y);
        col = mix(col, uFogColor, haze);
        float s = max(dot(dir, normalize(uSunDir)), 0.0);
        col += uSunColor * (pow(s, 24.0) * 0.55 + pow(s, 220.0) * 1.6);
        gl_FragColor = vec4(col, 1.0);
        ${TONEMAP}
      }
    `,
  });
}

/* Waterfall streams ----------------------------------------------------- */

export function createWaterfallMaterial(opts: {
  seed: number;
  speed: number;
  tint: THREE.Color;
  highlight: THREE.Color;
  opacity: number;
}): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uSeed: { value: opts.seed },
      uSpeed: { value: opts.speed },
      uTint: { value: opts.tint.clone() },
      uHighlight: { value: opts.highlight.clone() },
      uOpacity: { value: opts.opacity },
      uFogColor: { value: new THREE.Color("#1a3833") },
      uFogDensity: { value: 0.022 },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uSeed;
      varying vec2 vUv;
      varying float vFogZ;
      void main() {
        vUv = uv;
        vec3 p = position;
        float fall = uv.y;
        p.x += sin(fall * 11.0 + uTime * 2.3 + uSeed * 4.0) * 0.035 * fall;
        p.z += sin(fall * 7.0 - uTime * 1.7 + uSeed) * 0.05 * fall;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        vFogZ = -mv.z;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uSeed;
      uniform float uSpeed;
      uniform vec3 uTint;
      uniform vec3 uHighlight;
      uniform float uOpacity;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      varying vec2 vUv;
      varying float vFogZ;
      ${FOG_FN}
      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash(i);
        float b = hash(i + vec2(1.0, 0.0));
        float c = hash(i + vec2(0.0, 1.0));
        float d = hash(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }
      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.55;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p = p * 2.03 + vec2(17.3, 9.1);
          a *= 0.5;
        }
        return v;
      }
      void main() {
        vec2 uv = vUv;
        float t = uTime * uSpeed;
        // Streaks scroll downward (v grows toward the pool).
        float s1 = fbm(vec2(uv.x * 13.0 + uSeed * 7.0, uv.y * 2.1 - t * 0.72));
        float s2 = fbm(vec2(uv.x * 29.0 - uSeed * 3.0, uv.y * 4.4 - t * 1.15));
        float s3 = fbm(vec2(uv.x * 6.0 + uSeed * 2.0, uv.y * 1.1 - t * 0.42));
        float body = s1 * 0.5 + s2 * 0.28 + s3 * 0.22;

        // Irregular wet edges.
        float wobble = (fbm(vec2(uv.y * 5.0 - t * 0.6, uSeed * 3.0 + uv.x)) - 0.5) * 0.32;
        float ex = abs(uv.x * 2.0 - 1.0) + wobble * 0.35;
        float edge = 1.0 - smoothstep(0.7, 1.0, ex);

        // Aerated foam: strongest at the base and in fast streaks.
        float foam = smoothstep(0.46, 0.8, body + uv.y * 0.2);
        vec3 col = mix(uTint * (0.55 + 0.62 * body), vec3(0.9, 0.95, 0.93), foam);
        float glint = smoothstep(0.66, 0.92, s2) * smoothstep(0.3, 0.7, s1);
        col += uHighlight * glint * 0.65;

        // Top lip feathers in; bottom dissolves into the impact mist.
        float lip = smoothstep(0.0, 0.055, uv.y);
        float baseFade = 1.0 - smoothstep(0.955, 1.0, uv.y) * 0.55;
        float alpha = edge * mix(0.5, 0.96, smoothstep(0.16, 0.62, body)) * lip * baseFade;
        alpha *= uOpacity;

        col = mix(col, uFogColor, jjFog(vFogZ, uFogDensity));
        gl_FragColor = vec4(col, alpha);
        ${TONEMAP}
      }
    `,
  });
}

/* Pool + stream water --------------------------------------------------- */

export function createWaterSurfaceMaterial(opts: {
  shape: "pool" | "stream";
  fallsX?: number[];
  fallsW?: number[];
}): THREE.ShaderMaterial {
  const fx = opts.fallsX ?? [0, 0, 0, 0];
  const fw = opts.fallsW ?? [0, 0, 0, 0];
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uShape: { value: opts.shape === "pool" ? 1 : 0 },
      uFogColor: { value: new THREE.Color("#1a3833") },
      uFogDensity: { value: 0.022 },
      uDeep: { value: new THREE.Color("#041a19") },
      uShallow: { value: new THREE.Color("#0e3c38") },
      uSky: { value: new THREE.Color("#6f9c8c") },
      uHorizon: { value: new THREE.Color("#9bb9a6") },
      uFoam: { value: new THREE.Color("#e3efe8") },
      uFallsX: { value: new THREE.Vector4(fx[0], fx[1], fx[2], fx[3]) },
      uFallsW: { value: new THREE.Vector4(fw[0], fw[1], fw[2], fw[3]) },
      uFoamStrength: { value: 1 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorld;
      varying float vFogZ;
      void main() {
        vUv = uv;
        vec4 world = modelMatrix * vec4(position, 1.0);
        vWorld = world.xyz;
        vec4 mv = viewMatrix * world;
        vFogZ = -mv.z;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uShape;
      uniform float uFogDensity;
      uniform float uFoamStrength;
      uniform vec3 uFogColor;
      uniform vec3 uDeep;
      uniform vec3 uShallow;
      uniform vec3 uSky;
      uniform vec3 uHorizon;
      uniform vec3 uFoam;
      uniform vec4 uFallsX;
      uniform vec4 uFallsW;
      varying vec2 vUv;
      varying vec3 vWorld;
      varying float vFogZ;
      ${FOG_FN}
      void main() {
        vec2 p = vWorld.xz;
        float t = uTime;

        float w1 = sin(p.x * 1.9 + p.y * 1.3 + t * 0.9) * 0.5 + 0.5;
        float w2 = sin(p.x * -3.1 + p.y * 2.4 + t * 1.35 + 1.7) * 0.5 + 0.5;
        float w3 = sin(p.x * 0.7 - p.y * 4.1 + t * 0.55 + 0.4) * 0.5 + 0.5;
        float ripple = (w1 * 0.45 + w2 * 0.35 + w3 * 0.2) - 0.5;

        float column = 0.0;
        float foam = 0.0;
        float ring = 0.0;
        for (int i = 0; i < 4; i++) {
          float w = uFallsW[i];
          float gate = step(0.01, w);
          float dx = p.x - uFallsX[i];
          float dz = p.y + 88.35;
          // Reflected white plume directly in front of each falling stream.
          float colMask = exp(-pow(dx / (w * 0.62 + 0.22), 2.0));
          float colFade = smoothstep(-88.65, -88.0, p.y) * (1.0 - smoothstep(-86.4, -79.2, p.y));
          float shimmer = 0.55 + 0.45 * sin(p.y * 2.1 - t * 3.2 + float(i) * 1.9 + w1 * 2.4);
          column += colMask * colFade * shimmer * gate;
          // Churn + foam at the impact line.
          vec2 fd = vec2(dx / (w * 0.95 + 0.3), dz / 0.9);
          float f = exp(-length(fd) * 2.1);
          foam += f * (0.62 + 0.38 * sin(t * 4.6 + dx * 6.5 + float(i) * 2.2)) * gate;
          // Expanding ripple rings.
          float rr = length(vec2(dx, (p.y + 88.0) * 1.25));
          ring += sin(rr * 5.2 - t * 3.4 + float(i) * 1.4) * exp(-rr * 0.5) * smoothstep(0.0, 0.7, rr) * gate;
        }
        ripple += ring * 0.16;
        column = clamp(column, 0.0, 1.0);
        foam = clamp(foam, 0.0, 1.0) * uFoamStrength;

        vec3 viewDir = normalize(cameraPosition - vWorld);
        float fres = pow(1.0 - clamp(viewDir.y, 0.0, 1.0), 2.3);

        vec3 base = mix(uDeep, uShallow, clamp(0.35 + ripple * 0.8 + column * 0.18, 0.0, 1.0));
        vec3 skyRef = mix(uHorizon, uSky, clamp(0.35 + ripple * 0.55, 0.0, 1.0));
        skyRef *= 0.7 + 0.16 * column;
        vec3 col = mix(base, skyRef, clamp(0.14 + fres * 0.5 + column * 0.16, 0.0, 0.8));
        col = mix(col, uFoam, clamp(foam * 0.8 + column * 0.24, 0.0, 0.9));
        col += uFoam * ring * 0.05;

        float alpha = 0.95;
        if (uShape > 0.5) {
          float r = length((vUv - 0.5) * 2.0);
          alpha *= smoothstep(1.0, 0.82, r);
        } else {
          alpha *= smoothstep(0.0, 0.14, vUv.x) * smoothstep(1.0, 0.86, vUv.x);
        }

        col = mix(col, uFogColor, jjFog(vFogZ, uFogDensity));
        gl_FragColor = vec4(col, alpha);
        ${TONEMAP}
      }
    `,
  });
}

/* Guardian billboard ---------------------------------------------------- */

export function createGuardianMaterial(map: THREE.Texture): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: true,
    uniforms: {
      uMap: { value: map },
      uTime: { value: 0 },
      uLook: { value: new THREE.Vector2(0, 0) },
      uBow: { value: 0 },
      uAck: { value: 0 },
      uTint: { value: new THREE.Color("#d6d9c8") },
      uRim: { value: new THREE.Color("#ffd9a0") },
      uFogColor: { value: new THREE.Color("#14302b") },
      uFogDensity: { value: 0.028 },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform vec2 uLook;
      uniform float uBow;
      varying vec2 vUv;
      varying float vFogZ;
      void main() {
        vUv = uv;
        vec3 p = position;
        float headW = smoothstep(0.5, 0.98, uv.y);
        float breath = sin(uTime * 0.9);
        p.x *= 1.0 + 0.004 * breath;
        p.y *= 1.0 + 0.007 * breath;
        // Gentle listening sway + head tracking toward the pointer.
        float look = clamp(uLook.x, -1.0, 1.0);
        p.x += headW * 0.085 * look * (1.0 - uBow * 0.6);
        p.y += headW * 0.022 * clamp(uLook.y, -1.0, 1.0) * (1.0 - uBow);
        p.x += headW * 0.018 * sin(uTime * 0.37);
        // A slow, dignified bow: head dips forward toward the visitor.
        float bow = uBow * uBow * (3.0 - 2.0 * uBow);
        p.y -= headW * 0.44 * bow;
        p.z += headW * 0.5 * bow;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        vFogZ = -mv.z;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform vec3 uTint;
      uniform vec3 uRim;
      uniform float uAck;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      varying vec2 vUv;
      varying float vFogZ;
      ${FOG_FN}
      void main() {
        vec4 tex = texture2D(uMap, vUv);
        if (tex.a < 0.32) discard;
        float aL = texture2D(uMap, vUv - vec2(0.013, 0.0)).a;
        float aR = texture2D(uMap, vUv + vec2(0.013, 0.0)).a;
        float aU = texture2D(uMap, vUv + vec2(0.0, 0.016)).a;
        float edge = clamp((1.0 - min(min(aL, aR), aU)) * 1.7, 0.0, 1.0);
        vec3 col = tex.rgb * uTint;
        col += uRim * edge * (0.035 + 1.0 * uAck + 0.05 * clamp(vUv.y, 0.0, 1.0));
        col *= mix(0.8, 1.05, clamp(vUv.y * 0.72 + (1.0 - vUv.x) * 0.4, 0.0, 1.0));
        col = mix(col, uFogColor, jjFog(vFogZ, uFogDensity));
        gl_FragColor = vec4(col, smoothstep(0.32, 0.72, tex.a));
        ${TONEMAP}
      }
    `,
  });
}

/* God-ray shafts -------------------------------------------------------- */

export function createShaftMaterial(color: THREE.Color, seed: number, opacity: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uSeed: { value: seed },
      uColor: { value: color.clone() },
      uOpacity: { value: opacity },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uSeed;
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec2 vUv;
      void main() {
        float edge = pow(sin(clamp(vUv.x, 0.0, 1.0) * 3.14159), 2.2);
        float along = smoothstep(0.0, 0.12, 1.0 - vUv.y) * pow(vUv.y, 1.15);
        float sway = sin(vUv.y * 3.4 + uTime * 0.16 + uSeed) * 0.5 + 0.5;
        float streak = 0.55 + 0.45 * sin(vUv.x * 12.0 + sway * 3.2 + uSeed * 4.7);
        float breathe = 0.8 + 0.2 * sin(uTime * 0.42 + uSeed * 2.1);
        float a = edge * along * streak * uOpacity * breathe;
        gl_FragColor = vec4(uColor, a);
        ${TONEMAP}
      }
    `,
  });
}

/* Point sprites: fireflies & dust motes --------------------------------- */

export function createMotesMaterial(opts: {
  color: THREE.Color;
  pxScale: number;
  drift: number;
  blink: number;
  baseAlpha: number;
  energy: number;
}): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uPx: { value: opts.pxScale },
      uColor: { value: opts.color.clone() },
      uDrift: { value: opts.drift },
      uBlink: { value: opts.blink },
      uBaseAlpha: { value: opts.baseAlpha },
      uEnergy: { value: opts.energy },
      uFogDensity: { value: 0.026 },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aBase;
      attribute vec4 aSeed;
      uniform float uTime;
      uniform float uPx;
      uniform float uDrift;
      uniform float uBlink;
      uniform float uBaseAlpha;
      uniform float uEnergy;
      varying float vAlpha;
      varying float vFogZ;
      void main() {
        float ph = aSeed.x;
        float sp = aSeed.y;
        float amp = aSeed.z;
        vec3 p = aBase;
        p.x += (sin(uTime * sp + ph * 6.283) * 0.55 + sin(uTime * sp * 0.37 + ph * 3.1) * 0.5) * amp * uDrift;
        p.y += (sin(uTime * sp * 0.7 + ph * 4.2) * 0.3 + sin(uTime * 0.21 + ph * 7.0) * 0.22) * amp * uDrift;
        p.z += cos(uTime * sp * 0.8 + ph * 5.1) * 0.5 * amp * uDrift;
        float blink = mix(1.0, pow(max(0.0, sin(uTime * (0.42 + sp * 0.35) + ph * 9.0)), 3.0), uBlink);
        vAlpha = uBaseAlpha * (0.22 + 0.78 * blink) * (0.72 + 0.28 * sin(uTime * 1.7 + ph * 20.0));
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        vFogZ = -mv.z;
        gl_PointSize = clamp(aSeed.w * uPx / max(-mv.z, 0.5), 1.0, 48.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uEnergy;
      uniform float uFogDensity;
      varying float vAlpha;
      varying float vFogZ;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.04, d);
        a *= a;
        float fog = exp(-uFogDensity * uFogDensity * vFogZ * vFogZ * 0.65);
        float alpha = a * vAlpha * fog;
        gl_FragColor = vec4(uColor * uEnergy * alpha, alpha);
        ${TONEMAP}
      }
    `,
  });
}

/* Waterfall spray (GPU ballistic loop) ---------------------------------- */

export function createSprayMaterial(pxScale: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uPx: { value: pxScale },
      uColor: { value: new THREE.Color("#e8f4ef") },
      uEnergy: { value: 0.75 },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aBase;
      attribute vec3 aVel;
      attribute vec2 aSeed;
      uniform float uTime;
      uniform float uPx;
      varying float vAlpha;
      void main() {
        float period = mix(0.75, 1.6, aSeed.y);
        float t = fract(uTime / period + aSeed.x) * period;
        vec3 p = aBase + aVel * t;
        p.y -= 3.4 * t * t;
        float life = fract(uTime / period + aSeed.x);
        float alive = smoothstep(0.0, 0.08, life) * (1.0 - smoothstep(0.72, 1.0, life));
        alive *= step(0.12, p.y);
        vAlpha = alive * (1.0 - life * 0.55);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = clamp((0.05 + 0.09 * life) * uPx / max(-mv.z, 0.5), 1.0, 22.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uEnergy;
      varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.08, d);
        a *= a;
        float alpha = a * vAlpha * uEnergy;
        gl_FragColor = vec4(uColor * alpha, alpha);
        ${TONEMAP}
      }
    `,
  });
}

/* Soft ground shadow blob (guardian / creatures) ------------------------ */

export function createContactShadowMaterial(map: THREE.Texture): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    map,
    transparent: true,
    depthWrite: false,
    opacity: 0.55,
    color: 0x000000,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
}
