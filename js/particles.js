/**
 * Mist Bloom — Volumetric Scroll-Driven Hero Particle Theatre
 *
 * Samples the real hyacinth cutout (assets/img/flower.png) into luminous
 * 3D-depth particles, dissolves them into turbulent curl-noise vapour as
 * the visitor scrolls ("open your hands"), and reassembles them into the
 * MIST BLOOM wordmark. Supports pointer mist repulsion in every phase,
 * WebGL2 GPU execution with a Canvas2D fallback, offscreen RAF pausing,
 * and prefers-reduced-motion static presentation.
 */

const REDUCED_MOTION = window.matchMedia('(prefers-reduced-motion: reduce)');

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

/**
 * Sample the real hyacinth cutout into normalized viewport coordinates
 * (x in [-aspect, aspect], y in [-1, 1], z in [-0.25, 0.25]) plus real RGB.
 */
function sampleFlowerImage(img, count, aspect, rand) {
  const sampleW = 240;
  const sampleH = Math.round((img.naturalHeight / img.naturalWidth) * sampleW);
  const off = document.createElement('canvas');
  off.width = sampleW;
  off.height = sampleH;
  const ctx = off.getContext('2d', { willReadFrequently: true });
  ctx.clearRect(0, 0, sampleW, sampleH);
  ctx.drawImage(img, 0, 0, sampleW, sampleH);

  const data = ctx.getImageData(0, 0, sampleW, sampleH).data;
  const candidates = [];

  for (let y = 0; y < sampleH; y++) {
    // Softly feather the bottom 7% of the bulb so the crop edge melts into mist.
    const bottomRatio = y / sampleH;
    const bottomFade = bottomRatio > 0.93 ? clamp((1 - bottomRatio) / 0.07, 0, 1) : 1;
    if (bottomFade <= 0.02) continue;

    for (let x = 0; x < sampleW; x++) {
      const idx = (y * sampleW + x) * 4;
      const a = (data[idx + 3] / 255) * bottomFade;
      if (a < 0.16) continue;

      const r = data[idx] / 255;
      const g = data[idx + 1] / 255;
      const b = data[idx + 2] / 255;
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      if (lum < 0.04) continue;

      candidates.push({
        nx: x / sampleW - 0.5,
        ny: 0.5 - y / sampleH,
        r,
        g,
        b,
        lum,
        a,
      });
    }
  }

  // Fit flower comfortably inside both wide desktop and narrow mobile viewports.
  const flowerAspect = sampleW / sampleH;
  let flowerH = aspect < 0.75 ? 1.12 : 1.32;
  let flowerW = flowerH * flowerAspect;
  const maxW = aspect * 1.48;
  if (flowerW > maxW) {
    flowerW = maxW;
    flowerH = flowerW / flowerAspect;
  }
  const yCenter = aspect < 0.75 ? 0.06 : 0.05;

  const out = [];
  const len = candidates.length || 1;
  for (let i = 0; i < count; i++) {
    // Stratified selection across the flower pixel pool with micro sub-pixel jitter.
    const baseIdx = Math.floor(((i + rand()) / count) * len) % len;
    const c = candidates[baseIdx];
    const jx = (rand() - 0.5) * (flowerW / sampleW) * 1.35;
    const jy = (rand() - 0.5) * (flowerH / sampleH) * 1.35;

    const px = c.nx * flowerW + jx;
    const py = c.ny * flowerH + yCenter + jy;

    // Gentle sculptural depth so subtle mouse parallax gives the petals real 3D relief.
    const cyl = Math.cos(clamp(c.nx * 2.4, -1.4, 1.4)) * 0.12;
    const relief = (c.lum - 0.45) * 0.18 + (rand() - 0.5) * 0.05;
    const pz = cyl + relief;

    // Preserve authentic hyacinth hues with luminous pink-violet projection glow on void black.
    const r = clamp(Math.pow(c.r, 0.8) * 1.24, 0, 1);
    const g = clamp(Math.pow(c.g, 0.86) * 1.14, 0, 1);
    const b = clamp(Math.pow(c.b, 0.78) * 1.28, 0, 1);

    const radialDist = clamp(Math.hypot(c.nx * 2, c.ny * 1.8), 0, 1.3);
    out.push({ x: px, y: py, z: pz, r, g, b, radial: radialDist });
  }

  // Soft x-ordering with noise creates a coherent silk-like flow during reassembly.
  out.sort((u, v) => (u.x + (rand() - 0.5) * 0.24) - (v.x + (rand() - 0.5) * 0.24));
  return out;
}

/**
 * Sample the monumental MIST BLOOM wordmark in Archivo Black into matching points.
 */
function sampleWordmark(count, aspect, rand) {
  const isPortrait = aspect < 0.85;
  const cw = isPortrait ? 860 : 1440;
  const ch = isPortrait ? 620 : 420;

  const off = document.createElement('canvas');
  off.width = cw;
  off.height = ch;
  const ctx = off.getContext('2d', { willReadFrequently: true });
  ctx.clearRect(0, 0, cw, ch);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (isPortrait) {
    ctx.font = '400 178px "Archivo Black", Impact, "Arial Black", sans-serif';
    ctx.fillText('MIST', cw / 2, ch * 0.34);
    ctx.fillText('BLOOM', cw / 2, ch * 0.68);
  } else {
    ctx.font = '400 176px "Archivo Black", Impact, "Arial Black", sans-serif';
    ctx.fillText('MIST BLOOM', cw / 2, ch * 0.52);
  }

  const data = ctx.getImageData(0, 0, cw, ch).data;
  const pts = [];
  let minX = cw;
  let maxX = 0;
  let minY = ch;
  let maxY = 0;

  const step = isPortrait ? 2 : 2;
  for (let y = 0; y < ch; y += step) {
    for (let x = 0; x < cw; x += step) {
      const a = data[(y * cw + x) * 4 + 3];
      if (a > 100) {
        pts.push({ x, y });
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  const boxW = Math.max(maxX - minX, 1);
  const boxH = Math.max(maxY - minY, 1);
  // Keep desktop wordmark well clear of the right-edge chapter rail.
  const targetW = isPortrait ? aspect * 1.66 : Math.min(aspect * 1.22, 1.98);
  const scale = targetW / boxW;
  const targetH = boxH * scale;
  // Slightly above center so the exhibition subtitle sits cleanly underneath.
  const yCenter = isPortrait ? 0.14 : 0.10;

  const out = [];
  const len = pts.length || 1;
  for (let i = 0; i < count; i++) {
    const p = pts[Math.floor(rand() * len)];
    const u = (p.x - minX) / boxW - 0.5;
    const v = 0.5 - (p.y - minY) / boxH;

    const wx = u * targetW + (rand() - 0.5) * 0.0045;
    const wy = v * targetH + yCenter + (rand() - 0.5) * 0.0045;

    // Luminous ivory-to-hyacinth-lilac sheen across the letterforms.
    const sheen = clamp((u + 0.5) * 0.55 + (v + 0.5) * 0.45 + (rand() - 0.5) * 0.16, 0, 1);
    const r = 0.98 - sheen * 0.14;
    const g = 0.96 - sheen * 0.24;
    const b = 0.99;

    out.push({ x: wx, y: wy, r, g, b });
  }

  out.sort((a, b) => (a.x + (rand() - 0.5) * 0.24) - (b.x + (rand() - 0.5) * 0.24));
  return out;
}

/**
 * Pack combined vertex buffer: ambient rising mist first, then hyacinth/wordmark particles.
 * Layout per particle (14 floats):
 *   aPosA (3), aPosB (2), aColorA (3), aColorB (3), aSeed (3)
 * Note: aSeed.z encodes role/radial: negative => ambient mist mote, >= 0 => flower radial distance.
 */
function buildParticleData(flowerImg, flowerCount, mistCount, aspect) {
  const rand = mulberry32(20261125);
  const flower = sampleFlowerImage(flowerImg, flowerCount, aspect, rand);
  const word = sampleWordmark(flowerCount, aspect, rand);

  const total = mistCount + flowerCount;
  const stride = 14;
  const buf = new Float32Array(total * stride);

  // 1) Ambient laminar mist motes (drawn behind the flower)
  for (let i = 0; i < mistCount; i++) {
    const o = i * stride;
    const mx = (rand() * 2 - 1) * aspect * 1.15;
    const my = rand() * 2 - 1;
    const mz = (rand() * 2 - 1) * 0.7;

    // Concentrate gentle mist brightness near the central fog-screen column
    const centerGlow = Math.exp(-Math.pow(mx / (aspect * 0.65), 2));
    const r = 0.74 + centerGlow * 0.12;
    const g = 0.70 + centerGlow * 0.06;
    const b = 0.86 + centerGlow * 0.14;

    buf[o + 0] = mx;
    buf[o + 1] = my;
    buf[o + 2] = mz;
    buf[o + 3] = mx;
    buf[o + 4] = my;
    buf[o + 5] = r;
    buf[o + 6] = g;
    buf[o + 7] = b;
    buf[o + 8] = r;
    buf[o + 9] = g;
    buf[o + 10] = b;
    buf[o + 11] = rand();
    buf[o + 12] = rand();
    buf[o + 13] = -(0.2 + rand() * 0.8); // Negative marks ambient mist role
  }

  // 2) Main hyacinth -> mist -> MIST BLOOM particles
  for (let i = 0; i < flowerCount; i++) {
    const o = (mistCount + i) * stride;
    const f = flower[i];
    const w = word[i];

    buf[o + 0] = f.x;
    buf[o + 1] = f.y;
    buf[o + 2] = f.z;
    buf[o + 3] = w.x;
    buf[o + 4] = w.y;
    buf[o + 5] = f.r;
    buf[o + 6] = f.g;
    buf[o + 7] = f.b;
    buf[o + 8] = w.r;
    buf[o + 9] = w.g;
    buf[o + 10] = w.b;
    buf[o + 11] = rand();
    buf[o + 12] = rand();
    buf[o + 13] = f.radial; // >= 0 marks flower particle + distance from center
  }

  return { data: buf, total, stride };
}

/* ==========================================================================
   WebGL2 Renderer
   ========================================================================== */
const VERT_SRC = `#version 300 es
precision highp float;

layout(location = 0) in vec3 aPosA;
layout(location = 1) in vec2 aPosB;
layout(location = 2) in vec3 aColorA;
layout(location = 3) in vec3 aColorB;
layout(location = 4) in vec3 aSeed;

uniform float uProgress;
uniform float uTime;
uniform float uAspect;
uniform float uDpr;
uniform vec2 uPointer;
uniform vec2 uPointerVel;
uniform float uPointerStrength;
uniform vec2 uTilt;

out vec3 vColor;
out float vAlpha;
out float vSoftness;

const float PI = 3.14159265359;

float quintic(float t) {
  float c = clamp(t, 0.0, 1.0);
  return c * c * c * (c * (c * 6.0 - 15.0) + 10.0);
}

// Smooth divergence-free-ish 3D turbulent field for believable drifting vapour
vec3 mistCurl(vec3 p, float t) {
  float x = sin(p.y * 2.7 + t * 0.65) * cos(p.z * 2.1 - t * 0.45)
          + 0.45 * sin(p.y * 5.4 - t * 0.9 + p.x * 2.0);
  float y = cos(p.x * 2.4 - t * 0.55) * sin(p.z * 2.3 + t * 0.40)
          + 0.45 * cos(p.x * 4.8 + t * 0.85 - p.y * 1.7);
  float z = sin(p.x * 2.1 + p.y * 2.2 + t * 0.50)
          + 0.40 * cos(p.y * 4.2 - t * 0.7);
  return vec3(x, y, z);
}

void main() {
  float camZ = 2.65;
  float s1 = aSeed.x;
  float s2 = aSeed.y;

  // Ambient rising laminar fog motes (aSeed.z < 0)
  if (aSeed.z < 0.0) {
    float speed = 0.045 + (-aSeed.z) * 0.07;
    float yLoop = fract((aPosA.y + 1.15) * 0.434 + uTime * speed) * 2.3 - 1.15;
    float driftX = sin(uTime * 0.45 + s1 * 12.0 + yLoop * 2.5) * 0.085;
    vec3 mp = vec3(aPosA.x + driftX, yLoop, aPosA.z);

    // Subtle reaction to pointer slicing through the fog
    vec2 toP = mp.xy - uPointer;
    float dP = length(toP);
    float pRad = 0.42;
    if (dP < pRad && uPointerStrength > 0.001) {
      float f = pow(1.0 - dP / pRad, 2.0) * uPointerStrength;
      vec2 dir = dP > 0.0001 ? toP / dP : vec2(0.0, 1.0);
      mp.xy += dir * f * 0.18 + uPointerVel * f * 0.45;
    }

    float persp = camZ / max(camZ - mp.z, 0.7);
    gl_Position = vec4((mp.x / uAspect) * persp, mp.y * persp, 0.0, 1.0);

    float edgeFade = smoothstep(1.15, 0.35, abs(mp.y)) * smoothstep(uAspect * 1.15, uAspect * 0.2, abs(mp.x));
    float mistBoost = 1.0 + 0.55 * sin(clamp(uProgress, 0.0, 1.0) * PI);
    float wordQuiet = 1.0 - 0.55 * smoothstep(0.75, 0.95, uProgress);

    vColor = aColorA;
    vAlpha = (0.065 + 0.125 * s2) * edgeFade * mistBoost * wordQuiet;
    vSoftness = 1.25;
    gl_PointSize = clamp((6.5 + s1 * 13.0) * persp * uDpr, 2.5, 26.0);
    return;
  }

  // Main hyacinth -> mist dispersal -> MIST BLOOM wordmark particles
  float radial = aSeed.z;
  float angle = s1 * 6.2831853;
  float elev = (s2 - 0.5) * 2.0;

  // Phase 1: Staggered peel-off (outer petals lift into mist first, then core)
  float startDisperse = 0.09 + clamp(1.15 - radial, 0.0, 1.15) * 0.10 + s1 * 0.09;
  float disperseT = quintic((uProgress - startDisperse) / 0.27);

  // Phase 2: Staggered silk wave left-to-right convergence into MIST BLOOM
  float xNorm = clamp((aPosB.x / max(uAspect, 0.5) + 1.0) * 0.5, 0.0, 1.0);
  float startAssemble = 0.48 + xNorm * 0.14 + s2 * 0.09;
  float assembleT = quintic((uProgress - startAssemble) / 0.24);

  // Cloud intensity peaks in mid-scroll (0.30..0.58) and settles back to 0 at both ends
  float cloudMix = disperseT * (1.0 - assembleT);

  // 1) Living breathing flower pose (with gentle 3D tilt parallax)
  float breath = sin(uTime * 1.15 + radial * 2.8 + s1 * 4.0) * 0.008;
  vec3 bloomPos = aPosA + vec3(
    cos(uTime * 0.7 + s2 * 6.28) * 0.0055,
    breath + 0.004 * sin(uTime * 0.8 + aPosA.x * 3.0),
    0.0
  );

  // Subtle 3D rotation around Y & X driven by mouse parallax, attenuated cleanly into wordmark
  float tiltAmp = (1.0 - assembleT * 0.85);
  float ty = uTilt.x * 0.20 * tiltAmp;
  float tx = uTilt.y * 0.11 * tiltAmp;
  float cy = cos(ty), sy = sin(ty);
  float cx = cos(tx), sx = sin(tx);
  vec3 r1 = vec3(bloomPos.x * cy + bloomPos.z * sy, bloomPos.y, -bloomPos.x * sy + bloomPos.z * cy);
  bloomPos = vec3(r1.x, r1.y * cx - r1.z * sx, r1.y * sx + r1.z * cx);

  // 2) Full-screen billowing 3D mist cloud pose
  vec3 radialDir = normalize(vec3(
    cos(angle) * (0.65 + 0.65 * s2),
    sin(angle) * 0.75 + 0.22,
    elev * 0.85
  ));
  vec3 seedField = vec3(aPosA.x * 1.4 + s1 * 2.0, aPosA.y * 1.4 + s2 * 2.0, aPosA.z * 2.0);
  vec3 curl = mistCurl(seedField, uTime * 0.55);

  vec3 mistPos = aPosA * 1.15
    + radialDir * vec3(uAspect * (0.48 + 0.58 * s2), 0.55 + 0.42 * s1, 0.78)
    + curl * vec3(0.28 * uAspect, 0.26, 0.34)
    + vec3(0.0, 0.10 * sin(uTime * 0.5 + s1 * 6.28) + 0.06, 0.0);

  // 3) Target wordmark pose with tiny micro-shimmer
  vec3 wordPos = vec3(
    aPosB.x + cos(uTime * 1.2 + s1 * 12.0) * 0.0028,
    aPosB.y + sin(uTime * 1.3 + s2 * 12.0) * 0.0028,
    0.0
  );

  // Blend bloom -> mist -> wordmark with helical swirl arc during reassembly
  vec3 fromBloom = mix(bloomPos, mistPos, disperseT);
  float arc = sin(assembleT * PI);
  vec2 perp = vec2(-(wordPos.y - fromBloom.y), wordPos.x - fromBloom.x);
  vec3 swirlOffset = vec3(
    perp * (0.14 * (s1 - 0.5)) + curl.xy * 0.07,
    0.32 * (s2 - 0.5)
  ) * arc * disperseT;

  vec3 pos = mix(fromBloom, wordPos, assembleT) + swirlOffset;

  // Organic feathery mist pointer repulsion (per-particle radius + swirl warp, zero rigid ring)
  vec2 toPtr = pos.xy - uPointer;
  float distPtr = length(toPtr);
  float ptrAngle = atan(toPtr.y, toPtr.x);
  float organicWarp = 0.72 + 0.56 * s1 + 0.16 * sin(ptrAngle * 3.0 + uTime * 1.4 + s2 * 6.283);
  float ptrRadius = mix(0.30, 0.44, cloudMix) * organicWarp;
  float ptrFade = 1.0;
  if (distPtr < ptrRadius && uPointerStrength > 0.001) {
    float k = 1.0 - distPtr / ptrRadius;
    float push = k * k * uPointerStrength * (0.55 + 0.9 * s2);
    vec2 dir = distPtr > 0.0001 ? toPtr / distPtr : vec2(cos(angle), sin(angle));
    vec2 tangent = vec2(-dir.y, dir.x);
    float swirlSign = s1 > 0.5 ? 1.0 : -1.0;
    vec2 wisp = vec2(sin(uTime * 1.8 + s1 * 14.0), cos(uTime * 1.6 + s2 * 14.0)) * 0.055;
    pos.xy += dir * push * 0.19 + tangent * push * 0.14 * swirlSign + uPointerVel * push * 0.46 + wisp * push;
    pos.z += push * (0.28 * (s1 - 0.35));
    ptrFade = 1.0 - 0.35 * k * uPointerStrength;
  }

  // Perspective projection (exact 1:1 NDC at z = 0)
  float persp = camZ / max(camZ - pos.z, 0.65);
  gl_Position = vec4((pos.x / uAspect) * persp, pos.y * persp, 0.0, 1.0);

  // Color choreography: luminous hyacinth -> illuminated lavender mist -> ivory-lilac wordmark
  vec3 mistTone = mix(aColorA, vec3(0.86, 0.78, 1.0), 0.58);
  vec3 baseColor = mix(aColorA, mistTone, disperseT);
  vColor = mix(baseColor, aColorB, assembleT);

  // Subtle sparkle pulse in mist & wordmark
  float shimmer = 0.96 + 0.08 * sin(uTime * 2.2 + s1 * 18.0 + s2 * 11.0);
  vColor *= shimmer;

  // Point size & softness: lush luminous petal grains -> billowing vapour bokeh -> radiant typography
  float bloomSize = 4.0 + s1 * 2.1;
  float mistSize = 5.4 + s2 * 5.8;
  float wordSize = 3.8 + s1 * 1.5;
  float ptSize = mix(mix(bloomSize, mistSize, disperseT), wordSize, assembleT);
  gl_PointSize = clamp(ptSize * persp * uDpr, 1.8, 22.0);

  // Alpha balances rich non-blown-out petal fidelity with airy mist transparency
  float bloomAlpha = 0.88 + 0.12 * s2;
  float mistAlpha = 0.32 + 0.28 * s1;
  float wordAlpha = 0.92 + 0.08 * s2;
  float depthFade = smoothstep(-1.1, 0.25, pos.z) * 0.28 + 0.72;
  vAlpha = mix(mix(bloomAlpha, mistAlpha, disperseT), wordAlpha, assembleT) * depthFade * ptrFade;

  // Fragment Gaussian falloff tightness (wider glowing core for luminous density)
  vSoftness = mix(mix(1.95, 1.35, disperseT), 2.1, assembleT);
}
`;

const FRAG_SRC = `#version 300 es
precision mediump float;

in vec3 vColor;
in float vAlpha;
in float vSoftness;

out vec4 outColor;

void main() {
  vec2 d = gl_PointCoord - 0.5;
  float r2 = dot(d, d) * 4.0;
  if (r2 > 1.0) discard;

  float falloff = exp(-r2 * vSoftness) * (1.0 - r2);
  float alpha = clamp(falloff * vAlpha * 1.18, 0.0, 1.0);
  if (alpha < 0.008) discard;

  // Bright optical scattering core mimicking projector light on water droplets
  vec3 col = vColor * (1.06 + 0.22 * exp(-r2 * 4.2));
  outColor = vec4(col, alpha);
}
`;

function compileShader(gl, type, src) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(sh);
    gl.deleteShader(sh);
    throw new Error(`Shader compile error: ${log}`);
  }
  return sh;
}

class WebGLParticleEngine {
  constructor(canvas) {
    this.canvas = canvas;
    this.gl = canvas.getContext('webgl2', {
      alpha: true,
      antialias: false,
      depth: false,
      powerPreference: 'high-performance',
      premultipliedAlpha: false,
    });
    if (!this.gl) throw new Error('WebGL2 unavailable');

    const gl = this.gl;
    const vs = compileShader(gl, gl.VERTEX_SHADER, VERT_SRC);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
    this.program = gl.createProgram();
    gl.attachShader(this.program, vs);
    gl.attachShader(this.program, fs);
    gl.linkProgram(this.program);
    if (!gl.getProgramParameter(this.program, gl.LINK_STATUS)) {
      throw new Error(`Program link error: ${gl.getProgramInfoLog(this.program)}`);
    }
    gl.deleteShader(vs);
    gl.deleteShader(fs);

    this.vao = gl.createVertexArray();
    this.vbo = gl.createBuffer();
    this.count = 0;

    this.u = {
      progress: gl.getUniformLocation(this.program, 'uProgress'),
      time: gl.getUniformLocation(this.program, 'uTime'),
      aspect: gl.getUniformLocation(this.program, 'uAspect'),
      dpr: gl.getUniformLocation(this.program, 'uDpr'),
      pointer: gl.getUniformLocation(this.program, 'uPointer'),
      pointerVel: gl.getUniformLocation(this.program, 'uPointerVel'),
      pointerStrength: gl.getUniformLocation(this.program, 'uPointerStrength'),
      tilt: gl.getUniformLocation(this.program, 'uTilt'),
    };
  }

  upload(packed) {
    const gl = this.gl;
    this.count = packed.total;
    const strideBytes = packed.stride * 4;

    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, packed.data, gl.STATIC_DRAW);

    // aPosA (3), aPosB (2), aColorA (3), aColorB (3), aSeed (3)
    const attrs = [
      [0, 3, 0],
      [1, 2, 3],
      [2, 3, 5],
      [3, 3, 8],
      [4, 3, 11],
    ];
    for (const [loc, size, offset] of attrs) {
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, strideBytes, offset * 4);
    }
    gl.bindVertexArray(null);
  }

  resize(width, height, dpr) {
    this.canvas.width = Math.max(1, Math.floor(width * dpr));
    this.canvas.height = Math.max(1, Math.floor(height * dpr));
    this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
  }

  render(state) {
    const gl = this.gl;
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

    gl.useProgram(this.program);
    gl.uniform1f(this.u.progress, state.progress);
    gl.uniform1f(this.u.time, state.time);
    gl.uniform1f(this.u.aspect, state.aspect);
    gl.uniform1f(this.u.dpr, state.dpr);
    gl.uniform2f(this.u.pointer, state.pointerX, state.pointerY);
    gl.uniform2f(this.u.pointerVel, state.pointerVx, state.pointerVy);
    gl.uniform1f(this.u.pointerStrength, state.pointerStrength);
    gl.uniform2f(this.u.tilt, state.tiltX, state.tiltY);

    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.POINTS, 0, this.count);
    gl.bindVertexArray(null);
  }
}

/* ==========================================================================
   Canvas2D Graceful Fallback (when WebGL2 is unavailable)
   ========================================================================== */
class Canvas2DParticleEngine {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.data = null;
    this.total = 0;
    this.stride = 14;
    this.width = 1;
    this.height = 1;
    this.dpr = 1;
  }

  upload(packed) {
    this.data = packed.data;
    this.total = packed.total;
    this.stride = packed.stride;
  }

  resize(width, height, dpr) {
    this.width = width;
    this.height = height;
    this.dpr = dpr;
    this.canvas.width = Math.max(1, Math.floor(width * dpr));
    this.canvas.height = Math.max(1, Math.floor(height * dpr));
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  render(state) {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    const halfW = w * 0.5;
    const halfH = h * 0.5;
    const aspect = state.aspect;
    const p = state.progress;
    const t = state.time;

    ctx.clearRect(0, 0, w, h);
    if (!this.data) return;

    const d = this.data;
    const stride = this.stride;

    for (let i = 0; i < this.total; i++) {
      const o = i * stride;
      const role = d[o + 13];
      if (role < 0) continue; // Keep Canvas2D fallback crisp and fast

      const s1 = d[o + 11];
      const s2 = d[o + 12];
      const startD = 0.09 + clamp(1.15 - role, 0, 1.15) * 0.1 + s1 * 0.09;
      const dT = smoothstep(startD, startD + 0.27, p);
      const startA = 0.48 + clamp((d[o + 3] / Math.max(aspect, 0.5) + 1) * 0.5, 0, 1) * 0.14 + s2 * 0.09;
      const aT = smoothstep(startA, startA + 0.24, p);

      const angle = s1 * Math.PI * 2;
      const mx = d[o + 0] + Math.cos(angle) * aspect * (0.45 + 0.45 * s2) + Math.sin(t * 0.6 + s1 * 10) * 0.12;
      const my = d[o + 1] + Math.sin(angle) * (0.45 + 0.4 * s1) + Math.cos(t * 0.5 + s2 * 10) * 0.12;

      let x = d[o + 0] * (1 - dT) + mx * dT;
      let y = d[o + 1] * (1 - dT) + my * dT;
      x = x * (1 - aT) + d[o + 3] * aT;
      y = y * (1 - aT) + d[o + 4] * aT;

      const dx = x - state.pointerX;
      const dy = y - state.pointerY;
      const dist = Math.hypot(dx, dy);
      if (dist < 0.34 && state.pointerStrength > 0.01) {
        const push = Math.pow(1 - dist / 0.34, 2) * state.pointerStrength * 0.22;
        x += (dx / (dist || 1)) * push;
        y += (dy / (dist || 1)) * push;
      }

      const sx = halfW + (x / aspect) * halfW;
      const sy = halfH - y * halfH;

      const r = Math.round(((d[o + 5] * (1 - aT) + d[o + 8] * aT) * 255));
      const g = Math.round(((d[o + 6] * (1 - aT) + d[o + 9] * aT) * 255));
      const b = Math.round(((d[o + 7] * (1 - aT) + d[o + 10] * aT) * 255));
      const alpha = (0.85 * (1 - dT * (1 - aT) * 0.55)).toFixed(2);
      const sz = 1.6 + dT * (1 - aT) * 1.4;

      ctx.fillStyle = `rgba(${r},${g},${b},${alpha})`;
      ctx.fillRect(sx - sz * 0.5, sy - sz * 0.5, sz, sz);
    }
  }
}

/* ==========================================================================
   Hero Controller
   ========================================================================== */
async function initHero() {
  const hero = document.getElementById('hero');
  const stage = document.getElementById('hero-stage');
  const canvas = document.getElementById('hero-canvas');
  if (!hero || !stage || !canvas) return;

  if (REDUCED_MOTION.matches) return;

  const phaseBtns = Array.from(document.querySelectorAll('.phase-btn'));

  // Choose particle budget gracefully by viewport & CPU cores
  function getCounts(width, isFallback) {
    const cores = navigator.hardwareConcurrency || 4;
    if (isFallback) return { flower: width < 640 ? 2400 : 4000, mist: 0 };
    if (width < 560) return { flower: 11000, mist: 1000 };
    if (width < 1024 || cores <= 4) return { flower: 18000, mist: 1800 };
    return { flower: 28000, mist: 2800 };
  }

  let engine;
  let isFallback = false;
  try {
    engine = new WebGLParticleEngine(canvas);
  } catch {
    isFallback = true;
    engine = new Canvas2DParticleEngine(canvas);
  }

  // Wait for both the real hyacinth image and Archivo Black font before sampling
  const [flowerImg] = await Promise.all([
    loadImage('assets/img/flower.png'),
    document.fonts ? document.fonts.load('400 120px "Archivo Black"').catch(() => {}) : Promise.resolve(),
  ]);
  if (document.fonts && document.fonts.ready) {
    await document.fonts.ready.catch(() => {});
  }

  let width = stage.clientWidth || window.innerWidth;
  let height = stage.clientHeight || window.innerHeight;
  let aspect = width / Math.max(height, 1);
  let dpr = Math.min(window.devicePixelRatio || 1, 2);

  function rebuildGeometry() {
    width = stage.clientWidth || window.innerWidth;
    height = stage.clientHeight || window.innerHeight;
    aspect = width / Math.max(height, 1);
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    engine.resize(width, height, dpr);

    const { flower, mist } = getCounts(width, isFallback);
    const packed = buildParticleData(flowerImg, flower, mist, aspect);
    engine.upload(packed);
  }

  rebuildGeometry();

  // Scroll & pointer state
  const state = {
    progress: 0,
    targetProgress: 0,
    time: 0,
    aspect,
    dpr,
    pointerX: 10,
    pointerY: 10,
    targetPointerX: 10,
    targetPointerY: 10,
    pointerVx: 0,
    pointerVy: 0,
    pointerStrength: 0,
    pointerInside: false,
    tiltX: 0,
    tiltY: 0,
    targetTiltX: 0,
    targetTiltY: 0,
  };

  function readScrollTarget() {
    const rect = hero.getBoundingClientRect();
    const scrollable = Math.max(hero.offsetHeight - window.innerHeight, 1);
    state.targetProgress = clamp(-rect.top / scrollable, 0, 1);
  }
  readScrollTarget();
  state.progress = state.targetProgress;

  // Jump cleanly to any chapter when clicking the right-edge phase rail
  phaseBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const targetFrac = parseFloat(btn.dataset.phase || '0');
      const scrollable = Math.max(hero.offsetHeight - window.innerHeight, 1);
      const top = hero.offsetTop + targetFrac * scrollable;
      window.scrollTo({ top, behavior: 'smooth' });
    });
  });

  // Pointer & touch mist interaction
  function handlePointer(clientX, clientY) {
    const rect = stage.getBoundingClientRect();
    if (clientY < rect.top || clientY > rect.bottom) {
      state.pointerInside = false;
      return;
    }
    const nx = ((clientX - rect.left) / Math.max(rect.width, 1)) * 2 - 1;
    const ny = 1 - ((clientY - rect.top) / Math.max(rect.height, 1)) * 2;
    state.targetPointerX = nx * aspect;
    state.targetPointerY = ny;
    state.targetTiltX = clamp(nx, -1, 1);
    state.targetTiltY = clamp(ny, -1, 1);
    state.pointerInside = true;
  }

  window.addEventListener(
    'pointermove',
    (e) => handlePointer(e.clientX, e.clientY),
    { passive: true }
  );
  window.addEventListener(
    'pointerdown',
    (e) => handlePointer(e.clientX, e.clientY),
    { passive: true }
  );
  window.addEventListener('pointerleave', () => {
    state.pointerInside = false;
    state.targetTiltX = 0;
    state.targetTiltY = 0;
  });

  window.addEventListener('scroll', readScrollTarget, { passive: true });

  // Debounced resize re-sampling when dimensions change meaningfully
  let resizeTimer = 0;
  let lastW = width;
  let lastH = height;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => {
      const nw = stage.clientWidth || window.innerWidth;
      const nh = stage.clientHeight || window.innerHeight;
      if (Math.abs(nw - lastW) > 24 || Math.abs(nh - lastH) > 80) {
        lastW = nw;
        lastH = nh;
        rebuildGeometry();
        state.aspect = aspect;
        state.dpr = dpr;
        readScrollTarget();
      }
    }, 180);
  });

  // Sync HTML overlays (parting open hands, scroll prompt, whisper, outro, phase buttons)
  let lastActivePhase = -1;
  function syncOverlays(p) {
    // Open hands slide apart & fade during p = 0.02 -> 0.28
    const handT = smoothstep(0.02, 0.28, p);
    const shiftPx = (handT * Math.min(width * 0.22, 260)).toFixed(1);
    const handRot = (handT * 10).toFixed(2);
    const handOp = ((1 - handT) * 0.72).toFixed(3);

    // Opening prompt fades quickly as visitor starts scrolling
    const promptFade = 1 - smoothstep(0.02, 0.15, p);
    const promptY = (smoothstep(0.02, 0.15, p) * 14).toFixed(1);

    // Mid-dispersal whisper gently breathes in around p = 0.36
    const whisperIn = smoothstep(0.24, 0.36, p);
    const whisperOut = 1 - smoothstep(0.45, 0.58, p);
    const whisperOp = (whisperIn * whisperOut).toFixed(3);

    // Outro below MIST BLOOM fades in at p = 0.80 -> 0.93
    const outroT = smoothstep(0.8, 0.93, p);
    const outroY = ((1 - outroT) * 18).toFixed(1);

    // Ambient radial mist veil reacts subtly to dispersal cloud
    const veilScale = (1 + 0.32 * Math.sin(p * Math.PI)).toFixed(3);
    const veilAlpha = (0.085 + 0.045 * Math.sin(p * Math.PI)).toFixed(3);

    stage.style.setProperty('--hand-shift', `${shiftPx}px`);
    stage.style.setProperty('--hand-rot', `${handRot}deg`);
    stage.style.setProperty('--hands-opacity', handOp);
    stage.style.setProperty('--prompt-opacity', promptFade.toFixed(3));
    stage.style.setProperty('--prompt-y', `${promptY}px`);
    stage.style.setProperty('--whisper-opacity', whisperOp);
    stage.style.setProperty('--outro-opacity', outroT.toFixed(3));
    stage.style.setProperty('--outro-y', `${outroY}px`);
    stage.style.setProperty('--outro-pe', outroT > 0.5 ? 'auto' : 'none');
    stage.style.setProperty('--veil-scale', veilScale);
    stage.style.setProperty('--veil-alpha', veilAlpha);

    const activeIdx = p < 0.22 ? 0 : p < 0.72 ? 1 : 2;
    if (activeIdx !== lastActivePhase) {
      lastActivePhase = activeIdx;
      phaseBtns.forEach((btn, idx) => {
        btn.classList.toggle('is-active', idx === activeIdx);
      });
    }
  }

  // Pause animation whenever hero is offscreen or tab is hidden
  let inView = true;
  let rafId = 0;
  let lastTs = 0;

  function tick(ts) {
    if (!inView || document.hidden) {
      rafId = 0;
      return;
    }
    const dt = lastTs ? Math.min((ts - lastTs) / 1000, 0.05) : 0.016;
    lastTs = ts;
    state.time += dt;

    // Smooth scroll interpolation for fluid silk-like motion
    const pDiff = state.targetProgress - state.progress;
    state.progress += Math.abs(pDiff) < 0.0004 ? pDiff : pDiff * Math.min(dt * 6.8, 0.22);

    // Smooth pointer tracking + velocity wake
    const prevPx = state.pointerX;
    const prevPy = state.pointerY;
    const pLerp = Math.min(dt * 12, 0.35);
    state.pointerX += (state.targetPointerX - state.pointerX) * pLerp;
    state.pointerY += (state.targetPointerY - state.pointerY) * pLerp;

    const vx = clamp((state.pointerX - prevPx) * 4.5, -0.4, 0.4);
    const vy = clamp((state.pointerY - prevPy) * 4.5, -0.4, 0.4);
    state.pointerVx += (vx - state.pointerVx) * 0.25;
    state.pointerVy += (vy - state.pointerVy) * 0.25;

    const targetStrength = state.pointerInside ? 1 : 0;
    state.pointerStrength += (targetStrength - state.pointerStrength) * Math.min(dt * 6, 0.2);

    state.tiltX += (state.targetTiltX - state.tiltX) * Math.min(dt * 4.5, 0.14);
    state.tiltY += (state.targetTiltY - state.tiltY) * Math.min(dt * 4.5, 0.14);

    syncOverlays(state.progress);
    engine.render(state);

    rafId = requestAnimationFrame(tick);
  }

  function startLoop() {
    if (!rafId && inView && !document.hidden) {
      lastTs = 0;
      rafId = requestAnimationFrame(tick);
    }
  }

  const heroObserver = new IntersectionObserver(
    (entries) => {
      inView = entries[0]?.isIntersecting ?? true;
      if (inView) startLoop();
    },
    { threshold: 0 }
  );
  heroObserver.observe(hero);

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && inView) startLoop();
  });

  REDUCED_MOTION.addEventListener('change', (e) => {
    if (e.matches && rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  });

  syncOverlays(state.progress);
  startLoop();
}

initHero().catch(() => {
  // If anything unexpected happens (e.g. image decode failure), reveal static fallback
  const staticEl = document.getElementById('hero-static');
  const canvas = document.getElementById('hero-canvas');
  if (staticEl) staticEl.style.display = 'flex';
  if (canvas) canvas.style.display = 'none';
});
