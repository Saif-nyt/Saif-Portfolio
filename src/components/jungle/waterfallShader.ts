/**
 * GLSL for the Living Forest waterfall layer.
 *
 * The plate photograph stays the source of truth: the shader samples it,
 * isolates the white-water pixels by colour (bright, desaturated, not green),
 * and then animates only those pixels plus the plunge pool below them.
 *
 * Three independently moving streak layers (slow body, fast streams, fine
 * spray) are mixed through a low-frequency turbulence field so the flow never
 * reads as repeating stripes, and broader "ribbons" give the eye a coherent
 * downward feature. On top of that, the photo's own cascade texture is
 * advected with a bounded, noise-driven warp so the real strands of water
 * appear to slide and break against the rocks. Solid white foam is modulated
 * less than thin translucent strands so the cascades keep their bite.
 *
 * The pool gets rippled refraction, travelling glints, a breathing foam fringe
 * at the shoreline and shimmering reflection streaks under the cascade
 * columns.
 *
 * `uMobile` widens the pattern frequencies because the phone crop is roughly
 * twice as close to the falls as the desktop frame.
 *
 * Everything is time-driven and non-periodic: the motion never loops.
 */

export const WATERFALL_VERTEX_SHADER = /* glsl */ `
attribute vec2 aPos;
void main() {
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

export const WATERFALL_FRAGMENT_SHADER = /* glsl */ `
precision highp float;

uniform sampler2D uTex;
uniform vec2 uRes;
uniform vec2 uTexSize;
uniform vec2 uPos;
uniform vec2 uPointer;
uniform float uTime;
uniform float uPoolY;
uniform float uSampleUp;
uniform float uMobile;
uniform float uReveal;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float fbm3(vec2 p) {
  float s = 0.0;
  float a = 0.5;
  for (int i = 0; i < 3; i++) {
    s += a * vnoise(p);
    p = p * 2.03 + vec2(13.7, 7.1);
    a *= 0.5;
  }
  return s / 0.875;
}

// White water in these plates is bright, desaturated and never green-dominant.
float waterMask(vec3 c) {
  float mx = max(c.r, max(c.g, c.b));
  float mn = min(c.r, min(c.g, c.b));
  float sat = (mx - mn) / max(mx, 1e-4);
  float lum = dot(c, vec3(0.299, 0.587, 0.114));
  float green = c.g - max(c.r, c.b);
  return smoothstep(0.5, 0.78, lum)
    * (1.0 - smoothstep(0.07, 0.22, sat))
    * (1.0 - smoothstep(0.0, 0.06, green));
}

void main() {
  vec2 p = gl_FragCoord.xy / uRes;
  p.y = 1.0 - p.y;

  // Reproduce CSS object-fit: cover + object-position on the plate.
  float Av = uRes.x / max(uRes.y, 1.0);
  float Ai = uTexSize.x / max(uTexSize.y, 1.0);
  vec2 f = Av > Ai ? vec2(1.0, Ai / Av) : vec2(Av / Ai, 1.0);
  vec2 uv = p * f + (1.0 - f) * uPos;

  vec3 base = texture2D(uTex, uv).rgb;
  vec2 sp = vec2(p.x * Av, p.y); // screen-height units, y down
  float lum = dot(base, vec3(0.299, 0.587, 0.114));
  float t = uTime;

  // Water regime: cascades above the shoreline.
  float m = waterMask(base) * (1.0 - smoothstep(uPoolY - 0.012, uPoolY + 0.002, uv.y));
  vec3 col = base;

  if (m > 0.004) {
    // Phone plates are a much closer crop: finer features, brisker flow.
    vec2 sp2 = sp * mix(1.0, 1.9, uMobile);
    float vspeed = mix(1.0, 1.32, uMobile);

    float colN = fbm3(vec2(sp2.x * 4.2 + 1.7, sp2.y * 1.5 + 0.4));
    float speed = mix(0.65, 1.12, colN);
    float meander = (fbm3(vec2(sp2.x * 3.2 + 5.1, sp2.y * 2.1 + 2.2)) - 0.5) * 0.055;
    float px = sp2.x + meander + uPointer.x * 0.012;

    // Layer 1 — slow body of the fall.
    vec2 q1 = vec2(px * 19.0, (sp2.y - t * 0.44 * speed * vspeed) * 2.15 + colN * 3.0);
    float b1 = vnoise(q1) * 0.62 + vnoise(q1 * vec2(1.71, 1.37) + 11.3) * 0.38;

    // Layer 2 — fast streams breaking over the rock face.
    vec2 q2 = vec2(px * 44.0 + 4.0, (sp2.y - t * 0.96 * speed * vspeed) * 4.9 + colN * 1.5);
    float b2 = vnoise(q2) * 0.6 + vnoise(q2 * vec2(1.56, 1.31) + 5.9) * 0.4;

    // Layer 3 — fine spray glints.
    vec2 q3 = vec2(px * 88.0 - 2.0, (sp2.y - t * 1.5 * speed * vspeed) * 9.0);
    float b3 = vnoise(q3);

    // Turbulent mixing keeps the layers from lining up into stripes.
    float blend = smoothstep(
      0.34,
      0.72,
      fbm3(vec2(sp2.x * 11.0 + 2.0, sp2.y * 4.6 - t * 0.42 * vspeed))
    );
    float flow = mix(b1, b2, blend) * 0.8 + b3 * 0.2;

    // Slower, broader ribbons of white water give the eye a coherent
    // downward feature between the finer streaks.
    float ribbon = smoothstep(
      0.5,
      0.74,
      vnoise(vec2(px * 8.5 + 3.0, (sp2.y - t * 0.62 * speed * vspeed) * 3.1 + colN * 4.0))
    );

    // Bounded advection of the photograph's own water texture.
    float wob = fbm3(vec2(sp2.x * 7.0 + 3.0, sp2.y * 3.0 - t * 0.6 * vspeed)) - 0.5;
    vec2 duv = vec2(
      (wob * 0.007 + uPointer.x * 0.002) * f.x / Av,
      (sin(sp2.y * 13.0 + t * 2.4 * vspeed + colN * 6.0) * 0.0065 + (b2 - 0.5) * 0.014) * f.y
    );
    vec3 photo2 = texture2D(uTex, clamp(uv + duv, vec2(0.002), vec2(0.998))).rgb;
    float m2 = waterMask(photo2);
    vec3 wcol = mix(base, photo2 * 1.07, 0.6 * m2);

    float mod1 = smoothstep(0.28, 0.78, flow + (0.5 - m) * 0.05);
    float hi = smoothstep(0.6, 0.9, b2 * 0.58 + b3 * 0.42);

    // Solid white foam keeps its bite; thin translucent strands breathe more.
    float modAmount = mix(0.5, 1.0, 1.0 - lum);
    wcol *= mix(1.0, mix(0.8, 1.2, mod1), modAmount);
    wcol += vec3(0.9, 0.97, 1.0) * (hi * 0.2 + hi * hi * 0.17) * (0.55 + 0.45 * lum);
    wcol += vec3(0.84, 0.92, 0.94) * ribbon * (0.16 + 0.12 * lum);
    wcol = mix(wcol, vec3(0.87, 0.93, 0.94), hi * 0.06);

    col = mix(base, wcol, m);
  }

  // Pool regime: plunge pool below the shoreline.
  if (uv.y > uPoolY - 0.02) {
    vec2 spl = sp * mix(1.0, 1.45, uMobile);
    float pspeed = mix(1.0, 1.2, uMobile);

    vec3 upA = texture2D(uTex, clamp(uv - vec2(0.0, uSampleUp * f.y), vec2(0.002), vec2(0.998))).rgb;
    vec3 upB = texture2D(uTex, clamp(uv - vec2(0.012, (uSampleUp - 0.035) * f.y), vec2(0.002), vec2(0.998))).rgb;
    vec3 upC = texture2D(uTex, clamp(uv - vec2(-0.012, (uSampleUp - 0.055) * f.y), vec2(0.002), vec2(0.998))).rgb;
    float cols = clamp(waterMask(upA) + 0.7 * waterMask(upB) + 0.7 * waterMask(upC), 0.0, 1.0);

    float pd = clamp((uv.y - uPoolY) / max(1.0 - uPoolY, 1e-3), 0.0, 1.0);

    // Rippled refraction of the pool photograph.
    float ripX = fbm3(vec2(spl.x * 8.0 + 1.0, spl.y * 30.0 - t * 0.4 * pspeed));
    float ripY = fbm3(vec2(spl.x * 6.0 + 5.2, spl.y * 26.0 + t * 0.3 * pspeed));
    vec2 duv = vec2((ripX - 0.5) * 0.014 * f.x / Av, (ripY - 0.5) * 0.004 * f.y);
    vec3 pc = texture2D(uTex, clamp(uv + duv, vec2(0.002), vec2(0.998))).rgb;

    // Travelling highlights on the surface.
    float g1 = vnoise(vec2(spl.x * 15.0 + t * 0.06, spl.y * 48.0 - t * 0.5 * pspeed));
    float g2 = vnoise(vec2(spl.x * 33.0 - t * 0.1, spl.y * 28.0 + t * 0.35 * pspeed));
    float glint = smoothstep(0.58, 0.86, g1 * 0.55 + g2 * 0.45);
    glint *= glint;
    pc += vec3(0.6, 0.82, 0.8) * glint * 0.3;

    // Breathing foam fringe at the shoreline, strongest under real cascades.
    float shoreK = mix(90.0, 62.0, uMobile);
    float shoreD = (uv.y - uPoolY) * shoreK;
    float shore = exp(-shoreD * shoreD);
    float foamN = fbm3(vec2(spl.x * 26.0 + t * 0.08, spl.y * 80.0 - t * 0.35 * pspeed));
    float foam = shore * smoothstep(0.42, 0.74, foamN) * (0.28 + 0.72 * cols);
    pc = mix(pc, vec3(0.84, 0.9, 0.9), clamp(foam * 0.62, 0.0, 0.72));

    // Shimmering reflection streaks reaching into the pool.
    float reflBand = smoothstep(0.0, 0.04, pd) * (1.0 - smoothstep(0.07, 0.34, pd));
    float reflN = vnoise(vec2(
      spl.x * 60.0 + sin(spl.y * 36.0 + t * 0.9) * 0.7,
      spl.y * 20.0 + t * 0.4 * pspeed
    ));
    float refl = smoothstep(0.56, 0.84, reflN) * reflBand * cols;
    pc += vec3(0.7, 0.86, 0.84) * refl * 0.38;

    float pm = smoothstep(uPoolY - 0.012, uPoolY + 0.014, uv.y);
    col = mix(col, pc, pm);
  }

  // The chapter wakes gently out of a hair of darkness as mist builds.
  col *= mix(0.965, 1.0, uReveal);

  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;
