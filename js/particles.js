/**
 * Mist Bloom — Flat Studio Hyacinth + Flashlight Beam + Scroll/Click Particle Dissolve
 *
 * 1. Flat 2D hyacinth cutout from the original time-lapse video (assets/img/flower.png),
 *    rendered straight-on with zero 3D tilt, lit interactively by a soft darkroom
 *    flashlight beam (follows pointer/touch, gentle breathing sweep when idle).
 * 2. Scroll or click to dissolve the flat bloom pixel-by-pixel into 28,000 luminous
 *    particles drifting in turbulent vapour, then reassemble into the MIST BLOOM wordmark.
 * 3. Click at the final MIST BLOOM state (or click "Click to Disperse · Enter") to
 *    shatter the wordmark into vanishing sparks and glide smoothly into the exhibition.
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
 * Compute exact flat-flower world rectangle in normalized viewport space
 * (x in [-aspect, aspect], y in [-1, 1]) shared by both the textured quad and particles.
 */
function computeFlowerRect(img, aspect) {
  const imgAspect = img.naturalWidth / Math.max(img.naturalHeight, 1);
  let h = aspect < 0.75 ? 1.24 : 1.44;
  let w = h * imgAspect;
  const maxW = aspect * 1.44;
  if (w > maxW) {
    w = maxW;
    h = w / imgAspect;
  }
  const cy = aspect < 0.75 ? 0.06 : 0.05;
  return { cx: 0, cy, halfW: w * 0.5, halfH: h * 0.5, w, h };
}

/**
 * Sample flat 2D hyacinth pixels aligned 1:1 with the flat flower quad.
 */
function sampleFlowerImage(img, count, rect, rand) {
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
    for (let x = 0; x < sampleW; x++) {
      const idx = (y * sampleW + x) * 4;
      const a = data[idx + 3] / 255;
      if (a < 0.14) continue;
      const r = data[idx] / 255;
      const g = data[idx + 1] / 255;
      const b = data[idx + 2] / 255;
      if (Math.max(r, g, b) < 0.04) continue;

      const u = (x + 0.5) / sampleW; // 0..1 left->right
      const v = (y + 0.5) / sampleH; // 0..1 top->bottom
      candidates.push({ u, v, r, g, b });
    }
  }

  const out = [];
  const len = candidates.length || 1;
  for (let i = 0; i < count; i++) {
    const baseIdx = Math.floor(((i + rand()) / count) * len) % len;
    const c = candidates[baseIdx];
    const ju = (rand() - 0.5) / sampleW;
    const jv = (rand() - 0.5) / sampleH;

    const u = clamp(c.u + ju, 0, 1);
    const v = clamp(c.v + jv, 0, 1);
    const px = rect.cx + (u - 0.5) * rect.w;
    const py = rect.cy + (0.5 - v) * rect.h;

    // Luminous studio hyacinth palette for particle flight
    const r = clamp(Math.pow(c.r, 0.84) * 1.22, 0, 1);
    const g = clamp(Math.pow(c.g, 0.88) * 1.14, 0, 1);
    const b = clamp(Math.pow(c.b, 0.82) * 1.26, 0, 1);

    // Match the quad dissolve shader's radial distance from bloom center
    const radial = clamp(Math.hypot((u - 0.5) * 2.0, (v - 0.45) * 1.85), 0, 1.3);
    out.push({ x: px, y: py, z: 0, r, g, b, radial });
  }

  out.sort((a, b) => (a.x + (rand() - 0.5) * 0.24) - (b.x + (rand() - 0.5) * 0.24));
  return out;
}

/**
 * Sample monumental MIST BLOOM wordmark in Archivo Black into matching points.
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

  for (let y = 0; y < ch; y += 2) {
    for (let x = 0; x < cw; x += 2) {
      if (data[(y * cw + x) * 4 + 3] > 100) {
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
  const targetW = isPortrait ? aspect * 1.66 : Math.min(aspect * 1.22, 1.98);
  const scale = targetW / boxW;
  const targetH = boxH * scale;
  const yCenter = isPortrait ? 0.14 : 0.10;

  const out = [];
  const len = pts.length || 1;
  for (let i = 0; i < count; i++) {
    const p = pts[Math.floor(rand() * len)];
    const u = (p.x - minX) / boxW - 0.5;
    const v = 0.5 - (p.y - minY) / boxH;

    const wx = u * targetW + (rand() - 0.5) * 0.0045;
    const wy = v * targetH + yCenter + (rand() - 0.5) * 0.0045;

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
 * Pack combined vertex buffer: ambient mist motes first, then bloom/wordmark particles.
 * Layout per particle (14 floats):
 *   aPosA (3), aPosB (2), aColorA (3), aColorB (3), aSeed (3)
 * aSeed.z < 0 => ambient rising mist mote; >= 0 => bloom radial distance.
 */
function buildParticleData(flowerImg, flowerCount, mistCount, aspect, rect) {
  const rand = mulberry32(20261201);
  const flower = sampleFlowerImage(flowerImg, flowerCount, rect, rand);
  const word = sampleWordmark(flowerCount, aspect, rand);

  const total = mistCount + flowerCount;
  const stride = 14;
  const buf = new Float32Array(total * stride);

  // 1) Ambient laminar mist motes (illuminated dynamically by the flashlight cone)
  for (let i = 0; i < mistCount; i++) {
    const o = i * stride;
    const mx = (rand() * 2 - 1) * aspect * 1.15;
    const my = rand() * 2 - 1;
    const mz = (rand() * 2 - 1) * 0.55;

    const centerGlow = Math.exp(-Math.pow(mx / (aspect * 0.7), 2));
    const r = 0.80 + centerGlow * 0.12;
    const g = 0.76 + centerGlow * 0.08;
    const b = 0.92 + centerGlow * 0.08;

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
    buf[o + 13] = -(0.2 + rand() * 0.8);
  }

  // 2) Main flat hyacinth -> mist -> MIST BLOOM particles
  for (let i = 0; i < flowerCount; i++) {
    const o = (mistCount + i) * stride;
    const f = flower[i];
    const w = word[i];

    buf[o + 0] = f.x;
    buf[o + 1] = f.y;
    buf[o + 2] = 0.0; // Strictly flat 2D plane at bloom origin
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
    buf[o + 13] = f.radial;
  }

  return { data: buf, total, stride, mistCount, flowerCount };
}

/* ==========================================================================
   WebGL2 Shaders — Pass A: Flat Studio Hyacinth Quad with Flashlight & Dissolve
   ========================================================================== */
const QUAD_VERT_SRC = `#version 300 es
precision highp float;

layout(location = 0) in vec2 aCorner; // (-1..1, -1..1)

uniform vec4 uRect; // (cx, cy, halfW, halfH) in world space
uniform float uAspect;

out vec2 vUv;
out vec2 vWorldPos;

void main() {
  vec2 world = vec2(uRect.x + aCorner.x * uRect.z, uRect.y + aCorner.y * uRect.w);
  vWorldPos = world;
  vUv = vec2(aCorner.x * 0.5 + 0.5, 0.5 - aCorner.y * 0.5);
  gl_Position = vec4(world.x / uAspect, world.y, 0.0, 1.0);
}
`;

const QUAD_FRAG_SRC = `#version 300 es
precision highp float;

in vec2 vUv;
in vec2 vWorldPos;

uniform sampler2D uTex;
uniform float uProgress;
uniform float uTime;
uniform vec2 uLight;
uniform float uLightRadius;
uniform float uLightActive;
uniform float uKeyBlack;

out vec4 outColor;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float valueNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.55;
  for (int i = 0; i < 3; i++) {
    v += a * valueNoise(p);
    p *= 2.07;
    a *= 0.5;
  }
  return v;
}

void main() {
  if (uProgress > 0.34) discard;

  vec4 tex = texture(uTex, vUv);
  if (uKeyBlack > 0.5) {
    float maxC = max(tex.r, max(tex.g, tex.b));
    tex.a = smoothstep(0.035, 0.14, maxC);
  }
  if (tex.a < 0.01) discard;

  // Radial + organic noise dissolve synced with particle peel-off threshold
  float radial = clamp(length(vec2((vUv.x - 0.5) * 2.0, (vUv.y - 0.45) * 1.85)), 0.0, 1.3);
  float n = fbm(vUv * 9.5 + vec2(0.0, -uTime * 0.12));
  float grain = hash21(floor(vUv * 180.0));
  float startD = 0.04 + clamp(1.18 - radial, 0.0, 1.18) * 0.10 + n * 0.08 + grain * 0.025;
  float erode = smoothstep(startD, startD + 0.09, uProgress);
  float keep = 1.0 - erode;
  if (keep < 0.01) discard;

  // Darkroom flashlight beam (soft warm-lilac spotlight illuminating the flat flower)
  float dLight = length(vWorldPos - uLight);
  float cone = exp(-pow(dLight / max(uLightRadius, 0.15), 2.0) * 1.75);
  float hotspot = exp(-pow(dLight / max(uLightRadius * 0.42, 0.08), 2.0) * 2.1);

  // Subtle darkroom ambient (~0.34) + dramatic theatrical flashlight lift (~1.42)
  float lit = mix(0.34, 1.38, clamp(cone * 0.85 + hotspot * 0.48, 0.0, 1.0));
  // Slight rim lift when flashlight is parked outside so silhouette reads cleanly
  lit = mix(0.46, lit, clamp(uLightActive, 0.35, 1.0));

  vec3 beamTint = mix(vec3(0.86, 0.84, 0.94), vec3(1.06, 0.99, 1.08), cone);
  vec3 col = tex.rgb * lit * beamTint;

  // Subtle luminous lilac edge right along the eroding petal frontier
  float edgeGlow = smoothstep(0.0, 0.45, erode) * (1.0 - smoothstep(0.45, 1.0, erode));
  col += vec3(0.84, 0.66, 1.0) * edgeGlow * 0.45;

  // Crisp flat presentation with gentle global fade finish
  float masterFade = 1.0 - smoothstep(0.22, 0.32, uProgress);
  outColor = vec4(col, tex.a * keep * masterFade);
}
`;

/* ==========================================================================
   WebGL2 Shaders — Pass B: Mist Motes + Dissolving Particles + Click Burst
   ========================================================================== */
const PARTICLE_VERT_SRC = `#version 300 es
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
uniform vec2 uLight;
uniform float uLightRadius;
uniform vec2 uLightVel;
uniform float uBurst;       // 0..1 click-to-disperse shockwave at final wordmark
uniform vec2 uBurstOrigin;  // click world position

out vec3 vColor;
out float vAlpha;
out float vSoftness;

const float PI = 3.14159265359;

float quintic(float t) {
  float c = clamp(t, 0.0, 1.0);
  return c * c * c * (c * (c * 6.0 - 15.0) + 10.0);
}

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

  // Ambient rising laminar fog motes (aSeed.z < 0) — catch the flashlight beam!
  if (aSeed.z < 0.0) {
    float speed = 0.045 + (-aSeed.z) * 0.075;
    float yLoop = fract((aPosA.y + 1.15) * 0.434 + uTime * speed) * 2.3 - 1.15;
    float driftX = sin(uTime * 0.42 + s1 * 12.0 + yLoop * 2.4) * 0.08;
    vec3 mp = vec3(aPosA.x + driftX, yLoop, aPosA.z);

    float dL = length(mp.xy - uLight);
    float inBeam = exp(-pow(dL / max(uLightRadius * 1.08, 0.18), 2.0) * 1.65);

    // Subtle breeze slipstream when flashlight sweeps swiftly
    mp.xy += uLightVel * inBeam * 0.14;

    float persp = camZ / max(camZ - mp.z, 0.75);
    gl_Position = vec4((mp.x / uAspect) * persp, mp.y * persp, 0.0, 1.0);

    float edgeFade = smoothstep(1.15, 0.3, abs(mp.y)) * smoothstep(uAspect * 1.15, uAspect * 0.18, abs(mp.x));
    float mistBoost = 1.0 + 0.5 * sin(clamp(uProgress, 0.0, 1.0) * PI);
    float beamGlow = 0.25 + inBeam * 2.6;

    vColor = mix(aColorA, vec3(0.95, 0.86, 1.0), inBeam * 0.7);
    vAlpha = clamp((0.032 + 0.075 * s2) * edgeFade * mistBoost * beamGlow, 0.0, 0.62);
    vAlpha *= (1.0 - smoothstep(0.65, 1.0, uBurst));
    vSoftness = 1.25;
    gl_PointSize = clamp((5.5 + s1 * 11.5 + inBeam * 3.5) * persp * uDpr, 2.0, 26.0);
    return;
  }

  // Main flat-flower -> mist dispersal -> MIST BLOOM wordmark particles
  float radial = aSeed.z;
  float angle = s1 * 6.2831853;
  float elev = (s2 - 0.5) * 2.0;

  // Phase 1: Synced peel-off right as flat flower erodes (p = 0.04 -> 0.42)
  float startDisperse = 0.04 + clamp(1.18 - radial, 0.0, 1.18) * 0.10 + s1 * 0.09;
  float disperseT = quintic((uProgress - startDisperse) / 0.28);

  // Stay invisible while intact on the flat flower so the flat photo stays razor-crisp!
  float detachedAlpha = smoothstep(0.0, 0.11, disperseT);
  if (detachedAlpha < 0.004 && uProgress < 0.04) {
    gl_Position = vec4(2.0, 2.0, 0.0, 1.0);
    gl_PointSize = 0.0;
    vColor = vec3(0.0);
    vAlpha = 0.0;
    vSoftness = 2.0;
    return;
  }

  // Phase 2: Staggered silk wave left-to-right convergence into MIST BLOOM
  float xNorm = clamp((aPosB.x / max(uAspect, 0.5) + 1.0) * 0.5, 0.0, 1.0);
  float startAssemble = 0.48 + xNorm * 0.14 + s2 * 0.09;
  float assembleT = quintic((uProgress - startAssemble) / 0.24);

  // 1) Flat 2D origin (exact match to flat flower quad, z = 0)
  vec3 bloomPos = vec3(aPosA.xy, 0.0);

  // 2) Full-screen billowing 3D mist cloud
  vec3 radialDir = normalize(vec3(
    cos(angle) * (0.65 + 0.65 * s2),
    sin(angle) * 0.75 + 0.24,
    elev * 0.85
  ));
  vec3 seedField = vec3(aPosA.x * 1.4 + s1 * 2.0, aPosA.y * 1.4 + s2 * 2.0, s2 * 2.0);
  vec3 curl = mistCurl(seedField, uTime * 0.55);

  vec3 mistPos = bloomPos * 1.12
    + radialDir * vec3(uAspect * (0.48 + 0.58 * s2), 0.55 + 0.42 * s1, 0.75)
    + curl * vec3(0.28 * uAspect, 0.26, 0.34)
    + vec3(0.0, 0.10 * sin(uTime * 0.5 + s1 * 6.28) + 0.06, 0.0);

  // 3) Target MIST BLOOM wordmark
  vec3 wordPos = vec3(
    aPosB.x + cos(uTime * 1.2 + s1 * 12.0) * 0.0025,
    aPosB.y + sin(uTime * 1.3 + s2 * 12.0) * 0.0025,
    0.0
  );

  // Blend flat flower -> mist -> wordmark with helical swirl arc
  vec3 fromBloom = mix(bloomPos, mistPos, disperseT);
  float arc = sin(assembleT * PI);
  vec2 perp = vec2(-(wordPos.y - fromBloom.y), wordPos.x - fromBloom.x);
  vec3 swirlOffset = vec3(
    perp * (0.14 * (s1 - 0.5)) + curl.xy * 0.07,
    0.32 * (s2 - 0.5)
  ) * arc * disperseT;

  vec3 pos = mix(fromBloom, wordPos, assembleT) + swirlOffset;

  // Final click-to-disperse shockwave ("最后按一下消散")
  float burstAlpha = 1.0;
  float burstSize = 0.0;
  if (uBurst > 0.001) {
    vec2 fromClick = pos.xy - uBurstOrigin;
    float dClick = length(fromClick);
    float bDelay = clamp(dClick * 0.28 + s1 * 0.16, 0.0, 0.42);
    float bt = quintic((uBurst - bDelay) / 0.58);
    vec2 outDir = dClick > 0.001 ? fromClick / dClick : vec2(cos(angle), sin(angle));
    vec2 swirlDir = vec2(-outDir.y, outDir.x) * (s1 > 0.5 ? 1.0 : -1.0);
    pos.xy += outDir * bt * (0.48 + 0.65 * s2) * uAspect * 0.72
            + swirlDir * bt * 0.26
            + curl.xy * bt * 0.28
            + vec2(0.0, bt * (0.28 + 0.35 * s1));
    pos.z += bt * (0.55 * (s2 - 0.35));
    burstAlpha = 1.0 - smoothstep(0.18, 0.96, bt);
    burstSize = bt * 3.8;
  }

  // Flashlight illumination across the mist cloud and MIST BLOOM wordmark
  float dLight = length(pos.xy - uLight);
  float beam = exp(-pow(dLight / max(uLightRadius * 1.12, 0.2), 2.0) * 1.55);
  float lightBoost = mix(0.62, 1.38, beam);
  // Keep mist dispersal rich across the whole screen, focus flashlight drama strongly on bloom & wordmark
  float mistPhase = disperseT * (1.0 - assembleT);
  float finalLit = mix(lightBoost, mix(0.82, 1.32, beam), mistPhase);

  // Subtle mist wake when sweeping the flashlight fast across the mist or wordmark
  pos.xy += uLightVel * beam * (0.14 * mistPhase + 0.04 * assembleT);

  // Perspective projection (exact 1:1 NDC at z = 0)
  float persp = camZ / max(camZ - pos.z, 0.65);
  gl_Position = vec4((pos.x / uAspect) * persp, pos.y * persp, 0.0, 1.0);

  // Color choreography: studio hyacinth -> lavender mist -> ivory-lilac wordmark
  vec3 mistTone = mix(aColorA, vec3(0.86, 0.78, 1.0), 0.56);
  vec3 baseColor = mix(aColorA, mistTone, disperseT);
  vColor = mix(baseColor, aColorB, assembleT) * finalLit;

  float shimmer = 0.96 + 0.07 * sin(uTime * 2.2 + s1 * 18.0 + s2 * 11.0);
  vColor *= shimmer;

  float bloomSize = 3.8 + s1 * 2.0;
  float mistSize = 5.2 + s2 * 5.6;
  float wordSize = 3.7 + s1 * 1.45;
  float ptSize = mix(mix(bloomSize, mistSize, disperseT), wordSize, assembleT) + beam * 0.9 + burstSize;
  gl_PointSize = clamp(ptSize * persp * uDpr, 1.6, 22.0);

  float bloomAlpha = (0.86 + 0.14 * s2) * detachedAlpha;
  float mistAlpha = 0.34 + 0.28 * s1;
  float wordAlpha = (0.76 + 0.24 * beam);
  float depthFade = smoothstep(-1.1, 0.25, pos.z) * 0.28 + 0.72;
  vAlpha = mix(mix(bloomAlpha, mistAlpha, disperseT), wordAlpha, assembleT) * depthFade * burstAlpha;

  vSoftness = mix(mix(1.9, 1.35, disperseT), 2.05, assembleT);
}
`;

const PARTICLE_FRAG_SRC = `#version 300 es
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

  vec3 col = vColor * (1.05 + 0.22 * exp(-r2 * 4.2));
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

function createProgram(gl, vsSrc, fsSrc) {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
  const prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    throw new Error(`Program link error: ${gl.getProgramInfoLog(prog)}`);
  }
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  return prog;
}

class WebGLHeroEngine {
  constructor(canvas, flowerImg) {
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

    // 1) Flat flower quad program + texture
    this.quadProg = createProgram(gl, QUAD_VERT_SRC, QUAD_FRAG_SRC);
    this.quadVao = gl.createVertexArray();
    this.quadVbo = gl.createBuffer();
    gl.bindVertexArray(this.quadVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadVbo);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
      gl.STATIC_DRAW
    );
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);

    this.flowerTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.flowerTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, flowerImg);
    gl.generateMipmap(gl.TEXTURE_2D);

    // Live growth video texture used in Webcam Hand Gesture Mode
    this.videoTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.videoTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    this.videoEl = null;

    this.qu = {
      rect: gl.getUniformLocation(this.quadProg, 'uRect'),
      aspect: gl.getUniformLocation(this.quadProg, 'uAspect'),
      tex: gl.getUniformLocation(this.quadProg, 'uTex'),
      progress: gl.getUniformLocation(this.quadProg, 'uProgress'),
      time: gl.getUniformLocation(this.quadProg, 'uTime'),
      light: gl.getUniformLocation(this.quadProg, 'uLight'),
      lightRadius: gl.getUniformLocation(this.quadProg, 'uLightRadius'),
      lightActive: gl.getUniformLocation(this.quadProg, 'uLightActive'),
      keyBlack: gl.getUniformLocation(this.quadProg, 'uKeyBlack'),
    };

    // 2) Particle program
    this.partProg = createProgram(gl, PARTICLE_VERT_SRC, PARTICLE_FRAG_SRC);
    this.partVao = gl.createVertexArray();
    this.partVbo = gl.createBuffer();
    this.mistCount = 0;
    this.flowerCount = 0;
    this.rect = { cx: 0, cy: 0, halfW: 0.4, halfH: 0.6 };

    this.pu = {
      progress: gl.getUniformLocation(this.partProg, 'uProgress'),
      time: gl.getUniformLocation(this.partProg, 'uTime'),
      aspect: gl.getUniformLocation(this.partProg, 'uAspect'),
      dpr: gl.getUniformLocation(this.partProg, 'uDpr'),
      light: gl.getUniformLocation(this.partProg, 'uLight'),
      lightRadius: gl.getUniformLocation(this.partProg, 'uLightRadius'),
      lightVel: gl.getUniformLocation(this.partProg, 'uLightVel'),
      burst: gl.getUniformLocation(this.partProg, 'uBurst'),
      burstOrigin: gl.getUniformLocation(this.partProg, 'uBurstOrigin'),
    };
  }

  upload(packed, rect) {
    const gl = this.gl;
    this.mistCount = packed.mistCount;
    this.flowerCount = packed.flowerCount;
    this.rect = rect;
    const strideBytes = packed.stride * 4;

    gl.bindVertexArray(this.partVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.partVbo);
    gl.bufferData(gl.ARRAY_BUFFER, packed.data, gl.STATIC_DRAW);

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

  setVideoSource(videoEl) {
    this.videoEl = videoEl || null;
  }

  render(state) {
    const gl = this.gl;
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

    // Bind particle program for pass 1 (ambient rising mist behind the flower)
    gl.useProgram(this.partProg);
    gl.uniform1f(this.pu.progress, state.progress);
    gl.uniform1f(this.pu.time, state.time);
    gl.uniform1f(this.pu.aspect, state.aspect);
    gl.uniform1f(this.pu.dpr, state.dpr);
    gl.uniform2f(this.pu.light, state.lightX, state.lightY);
    gl.uniform1f(this.pu.lightRadius, state.lightRadius);
    gl.uniform2f(this.pu.lightVel, state.lightVx, state.lightVy);
    gl.uniform1f(this.pu.burst, state.burst);
    gl.uniform2f(this.pu.burstOrigin, state.burstOriginX, state.burstOriginY);

    gl.bindVertexArray(this.partVao);
    if (this.mistCount > 0) {
      gl.drawArrays(gl.POINTS, 0, this.mistCount);
    }
    gl.bindVertexArray(null);

    // Pass 2: Crisp flat studio hyacinth (or live growth video in Gesture Mode)
    if (state.progress < 0.34) {
      gl.useProgram(this.quadProg);
      gl.activeTexture(gl.TEXTURE0);
      const useVideo = Boolean(state.gestureMode && this.videoEl && this.videoEl.readyState >= 2);
      if (useVideo) {
        gl.bindTexture(gl.TEXTURE_2D, this.videoTex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.videoEl);
      } else {
        gl.bindTexture(gl.TEXTURE_2D, this.flowerTex);
      }
      gl.uniform1i(this.qu.tex, 0);
      gl.uniform4f(this.qu.rect, this.rect.cx, this.rect.cy, this.rect.halfW, this.rect.halfH);
      gl.uniform1f(this.qu.aspect, state.aspect);
      gl.uniform1f(this.qu.progress, state.progress);
      gl.uniform1f(this.qu.time, state.time);
      gl.uniform2f(this.qu.light, state.lightX, state.lightY);
      gl.uniform1f(this.qu.lightRadius, state.lightRadius);
      gl.uniform1f(this.qu.lightActive, state.lightActive);
      gl.uniform1f(this.qu.keyBlack, useVideo ? 1.0 : 0.0);

      gl.bindVertexArray(this.quadVao);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.bindVertexArray(null);
    }

    // Pass 3: Dissolving particles -> mist -> MIST BLOOM wordmark (+ final click burst)
    gl.useProgram(this.partProg);
    gl.bindVertexArray(this.partVao);
    gl.drawArrays(gl.POINTS, this.mistCount, this.flowerCount);
    gl.bindVertexArray(null);
  }
}

/* ==========================================================================
   Canvas2D Graceful Fallback (when WebGL2 is unavailable)
   ========================================================================== */
class Canvas2DHeroEngine {
  constructor(canvas, flowerImg) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.flowerImg = flowerImg;
    this.videoEl = null;
    this.data = null;
    this.total = 0;
    this.stride = 14;
    this.rect = { cx: 0, cy: 0, halfW: 0.4, halfH: 0.6, w: 0.8, h: 1.2 };
    this.width = 1;
    this.height = 1;
  }

  setVideoSource(videoEl) {
    this.videoEl = videoEl || null;
  }

  upload(packed, rect) {
    this.data = packed.data;
    this.total = packed.total;
    this.stride = packed.stride;
    this.rect = rect;
  }

  resize(width, height, dpr) {
    this.width = width;
    this.height = height;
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

    // Draw flat flower image (or live growth video in Gesture Mode) fading smoothly into particles
    if (p < 0.28) {
      const fx = halfW + ((this.rect.cx - this.rect.halfW) / aspect) * halfW;
      const fy = halfH - (this.rect.cy + this.rect.halfH) * halfH;
      const fw = (this.rect.w / aspect) * halfW;
      const fh = this.rect.h * halfH;
      ctx.save();
      ctx.globalAlpha = 1 - smoothstep(0.05, 0.25, p);
      const src = state.gestureMode && this.videoEl && this.videoEl.readyState >= 2 ? this.videoEl : this.flowerImg;
      ctx.drawImage(src, fx, fy, fw, fh);
      ctx.restore();
    }

    if (!this.data || p < 0.03) return;
    const d = this.data;
    const stride = this.stride;

    for (let i = 0; i < this.total; i++) {
      const o = i * stride;
      const role = d[o + 13];
      if (role < 0) continue;

      const s1 = d[o + 11];
      const s2 = d[o + 12];
      const startD = 0.04 + clamp(1.18 - role, 0, 1.18) * 0.1 + s1 * 0.09;
      const dT = smoothstep(startD, startD + 0.28, p);
      if (dT < 0.01) continue;

      const startA = 0.48 + clamp((d[o + 3] / Math.max(aspect, 0.5) + 1) * 0.5, 0, 1) * 0.14 + s2 * 0.09;
      const aT = smoothstep(startA, startA + 0.24, p);

      const angle = s1 * Math.PI * 2;
      const mx = d[o + 0] + Math.cos(angle) * aspect * (0.45 + 0.45 * s2) + Math.sin(t * 0.6 + s1 * 10) * 0.12;
      const my = d[o + 1] + Math.sin(angle) * (0.45 + 0.4 * s1) + Math.cos(t * 0.5 + s2 * 10) * 0.12;

      let x = d[o + 0] * (1 - dT) + mx * dT;
      let y = d[o + 1] * (1 - dT) + my * dT;
      x = x * (1 - aT) + d[o + 3] * aT;
      y = y * (1 - aT) + d[o + 4] * aT;

      if (state.burst > 0.001) {
        x += Math.cos(angle) * state.burst * 0.8;
        y += (Math.sin(angle) + 0.5) * state.burst * 0.7;
      }

      const sx = halfW + (x / aspect) * halfW;
      const sy = halfH - y * halfH;
      const r = Math.round((d[o + 5] * (1 - aT) + d[o + 8] * aT) * 255);
      const g = Math.round((d[o + 6] * (1 - aT) + d[o + 9] * aT) * 255);
      const b = Math.round((d[o + 7] * (1 - aT) + d[o + 10] * aT) * 255);
      const alpha = (0.85 * (1 - state.burst) * (1 - dT * (1 - aT) * 0.5)).toFixed(2);
      const sz = 1.8 + dT * (1 - aT) * 1.4;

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
  const exploreLink = document.getElementById('hero-explore');
  if (!hero || !stage || !canvas) return;

  if (REDUCED_MOTION.matches) return;

  const phaseBtns = Array.from(document.querySelectorAll('.phase-btn'));

  function getCounts(width, isFallback) {
    const cores = navigator.hardwareConcurrency || 4;
    if (isFallback) return { flower: width < 640 ? 2400 : 4000, mist: 0 };
    if (width < 560) return { flower: 11000, mist: 1000 };
    if (width < 1024 || cores <= 4) return { flower: 18000, mist: 1800 };
    return { flower: 28000, mist: 2800 };
  }

  // Wait for both the crisp RedNote hyacinth image and Archivo Black font
  const [flowerImg] = await Promise.all([
    loadImage('assets/img/flower.png'),
    document.fonts ? document.fonts.load('400 120px "Archivo Black"').catch(() => {}) : Promise.resolve(),
  ]);
  if (document.fonts && document.fonts.ready) {
    await document.fonts.ready.catch(() => {});
  }

  let engine;
  let isFallback = false;
  try {
    engine = new WebGLHeroEngine(canvas, flowerImg);
  } catch {
    isFallback = true;
    engine = new Canvas2DHeroEngine(canvas, flowerImg);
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

    const rect = computeFlowerRect(flowerImg, aspect);
    const { flower, mist } = getCounts(width, isFallback);
    const packed = buildParticleData(flowerImg, flower, mist, aspect, rect);
    engine.upload(packed, rect);
  }

  rebuildGeometry();

  // State: scroll progress, theatrical flashlight beam, and click-to-disperse burst
  const state = {
    progress: 0,
    targetProgress: 0,
    time: 0,
    aspect,
    dpr,
    lightX: 0,
    lightY: 0.14,
    targetLightX: 0,
    targetLightY: 0.14,
    lightVx: 0,
    lightVy: 0,
    lightRadius: aspect < 0.75 ? 0.56 : 0.64,
    lightActive: 0.9,
    pointerInside: false,
    burst: 0,
    bursting: false,
    burstOriginX: 0,
    burstOriginY: 0.1,
    burstStartTime: 0,
    gestureMode: false,
    gestureHandActive: false,
  };

  function readScrollTarget() {
    if (state.gestureMode) return;
    const rect = hero.getBoundingClientRect();
    const scrollable = Math.max(hero.offsetHeight - window.innerHeight, 1);
    state.targetProgress = clamp(-rect.top / scrollable, 0, 1);
    // Reset final click-burst cleanly when visitor scrolls back up into the hero
    if (state.targetProgress < 0.72 && !state.bursting && state.burst > 0) {
      state.burst = 0;
    }
  }
  readScrollTarget();
  state.progress = state.targetProgress;

  // Trigger smooth scroll to any phase when clicking the right-edge rail
  phaseBtns.forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      state.bursting = false;
      state.burst = 0;
      const targetFrac = parseFloat(btn.dataset.phase || '0');
      const scrollable = Math.max(hero.offsetHeight - window.innerHeight, 1);
      window.scrollTo({ top: hero.offsetTop + targetFrac * scrollable, behavior: 'smooth' });
    });
  });

  // Trigger final "click once to disperse" ("最后按一下消散") -> shatter MIST BLOOM & enter #artwork
  function triggerFinalDisperse(originX, originY) {
    if (state.bursting) return;
    state.bursting = true;
    state.burstOriginX = originX;
    state.burstOriginY = originY;
    state.burstStartTime = state.time;

    window.setTimeout(() => {
      const artwork = document.getElementById('artwork');
      if (artwork) {
        artwork.scrollIntoView({ behavior: 'smooth' });
      }
      window.setTimeout(() => {
        state.bursting = false;
      }, 600);
    }, 680);
  }

  // Click anywhere on the canvas stage:
  // - At Bloom (p < 0.28): smoothly disperse the flower into MIST BLOOM
  // - At Reassembled MIST BLOOM (p > 0.72): fire the click-to-disperse shockwave & enter exhibition
  stage.addEventListener('click', (e) => {
    if (state.gestureMode || e.target.closest('button, a, .gesture-hud')) return;
    const rect = stage.getBoundingClientRect();
    const wx = (((e.clientX - rect.left) / Math.max(rect.width, 1)) * 2 - 1) * aspect;
    const wy = 1 - ((e.clientY - rect.top) / Math.max(rect.height, 1)) * 2;

    if (state.progress > 0.72) {
      triggerFinalDisperse(wx, wy);
    } else if (state.progress < 0.28) {
      const scrollable = Math.max(hero.offsetHeight - window.innerHeight, 1);
      window.scrollTo({ top: hero.offsetTop + 0.96 * scrollable, behavior: 'smooth' });
    }
  });

  // Clicking "Click to Disperse · Enter" also fires the final dissipation burst before gliding down
  if (exploreLink) {
    exploreLink.addEventListener('click', (e) => {
      e.preventDefault();
      triggerFinalDisperse(0, 0.1);
    });
  }

  // Flashlight pointer tracking (ignore HUD controls so clicks never pull spotlight off the bloom)
  function handlePointer(e) {
    if (e.target && e.target.closest && e.target.closest('.gesture-hud, .gesture-launch-btn')) {
      state.pointerInside = false;
      return;
    }
    const rect = stage.getBoundingClientRect();
    if (e.clientY < rect.top || e.clientY > rect.bottom) {
      state.pointerInside = false;
      return;
    }
    const nx = ((e.clientX - rect.left) / Math.max(rect.width, 1)) * 2 - 1;
    const ny = 1 - ((e.clientY - rect.top) / Math.max(rect.height, 1)) * 2;
    state.targetLightX = nx * aspect;
    state.targetLightY = ny;
    state.pointerInside = true;
  }

  window.addEventListener('pointermove', handlePointer, { passive: true });
  window.addEventListener('pointerdown', handlePointer, { passive: true });
  window.addEventListener('pointerleave', () => {
    state.pointerInside = false;
  });

  window.addEventListener('scroll', readScrollTarget, { passive: true });

  // Debounced resize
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
        state.lightRadius = aspect < 0.75 ? 0.56 : 0.64;
        readScrollTarget();
      }
    }, 180);
  });

  // Sync HTML overlays & subtle flashlight veil
  let lastActivePhase = -1;
  function syncOverlays(p) {
    const promptFade = 1 - smoothstep(0.02, 0.14, p);
    const promptY = (smoothstep(0.02, 0.14, p) * 14).toFixed(1);

    const whisperIn = smoothstep(0.24, 0.36, p);
    const whisperOut = 1 - smoothstep(0.45, 0.58, p);
    const whisperOp = (whisperIn * whisperOut).toFixed(3);

    const outroT = smoothstep(0.8, 0.93, p) * (1 - smoothstep(0.0, 0.45, state.burst));
    const outroY = ((1 - outroT) * 18).toFixed(1);

    // Position the subtle ambient mist flashlight halo behind the beam
    const lxPct = clamp((state.lightX / Math.max(aspect, 0.4) * 0.5 + 0.5) * 100, 12, 88).toFixed(1);
    const lyPct = clamp((0.5 - state.lightY * 0.5) * 100, 12, 88).toFixed(1);
    const veilAlpha = ((0.11 + 0.04 * Math.sin(p * Math.PI)) * (1 - state.burst * 0.8)).toFixed(3);

    stage.style.setProperty('--prompt-opacity', promptFade.toFixed(3));
    stage.style.setProperty('--prompt-y', `${promptY}px`);
    stage.style.setProperty('--whisper-opacity', whisperOp);
    stage.style.setProperty('--outro-opacity', outroT.toFixed(3));
    stage.style.setProperty('--outro-y', `${outroY}px`);
    stage.style.setProperty('--outro-pe', outroT > 0.5 ? 'auto' : 'none');
    stage.style.setProperty('--light-x', `${lxPct}%`);
    stage.style.setProperty('--light-y', `${lyPct}%`);
    stage.style.setProperty('--veil-alpha', veilAlpha);

    const activeIdx = p < 0.22 ? 0 : p < 0.72 ? 1 : 2;
    if (activeIdx !== lastActivePhase) {
      lastActivePhase = activeIdx;
      phaseBtns.forEach((btn, idx) => {
        btn.classList.toggle('is-active', idx === activeIdx);
      });
    }
  }

  let inView = true;
  let rafId = 0;
  let lastTs = 0;

  function tick(ts) {
    if ((!inView && !state.gestureMode) || document.hidden) {
      rafId = 0;
      return;
    }
    const dt = lastTs ? Math.min((ts - lastTs) / 1000, 0.05) : 0.016;
    lastTs = ts;
    state.time += dt;

    // Smooth scroll interpolation
    const pDiff = state.targetProgress - state.progress;
    state.progress += Math.abs(pDiff) < 0.0004 ? pDiff : pDiff * Math.min(dt * 6.8, 0.22);

    // Flashlight target: locks to hand/pointer when active, else gently sweeps across bloom/wordmark
    if (!state.pointerInside && !state.gestureHandActive) {
      const sweepX = Math.sin(state.time * 0.42) * (state.progress > 0.65 ? aspect * 0.36 : 0.16);
      const sweepY = 0.16 + Math.cos(state.time * 0.58) * 0.14;
      state.targetLightX = sweepX;
      state.targetLightY = sweepY;
    }

    const prevLx = state.lightX;
    const prevLy = state.lightY;
    const lerpSpeed = state.pointerInside || state.gestureHandActive ? Math.min(dt * 10.5, 0.32) : Math.min(dt * 3.0, 0.1);
    state.lightX += (state.targetLightX - state.lightX) * lerpSpeed;
    state.lightY += (state.targetLightY - state.lightY) * lerpSpeed;

    const vx = clamp((state.lightX - prevLx) * 4.5, -0.35, 0.35);
    const vy = clamp((state.lightY - prevLy) * 4.5, -0.35, 0.35);
    state.lightVx += (vx - state.lightVx) * 0.25;
    state.lightVy += (vy - state.lightVy) * 0.25;

    // Advance click-to-disperse shockwave when triggered
    if (state.bursting) {
      state.burst = clamp((state.time - state.burstStartTime) / 1.05, 0, 1);
    }

    syncOverlays(state.progress);
    engine.render(state);

    rafId = requestAnimationFrame(tick);
  }

  function startLoop() {
    if (!rafId && (inView || state.gestureMode) && !document.hidden) {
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

  // Expose clean bridge for Live Webcam Hand-Gesture Mode (js/gesture.js)
  window.__mistHero = {
    enterGestureMode(videoEl) {
      state.gestureMode = true;
      state.pointerInside = false;
      state.bursting = false;
      state.burst = 0;
      state.targetProgress = 0;
      state.progress = 0;
      state.targetLightX = 0;
      state.targetLightY = 0.08;
      engine.setVideoSource(videoEl);
      stage.classList.add('is-gesture-mode');
      inView = true;
      startLoop();
    },
    exitGestureMode() {
      state.gestureMode = false;
      state.gestureHandActive = false;
      engine.setVideoSource(null);
      stage.classList.remove('is-gesture-mode');
      readScrollTarget();
    },
    /** level in [0..1]: 0 = crisp growing/bloomed flower, 1 = full billowing mist particles */
    setGestureDisperse(level) {
      if (!state.gestureMode) return;
      state.targetProgress = clamp(level, 0, 1) * 0.42;
    },
    /** nx, ny in [-1..1] normalized viewport coordinates, or null when no hand visible */
    setGestureLight(nx, ny) {
      if (!state.gestureMode) return;
      if (nx == null || ny == null) {
        state.gestureHandActive = false;
        return;
      }
      state.gestureHandActive = true;
      state.targetLightX = clamp(nx, -1, 1) * state.aspect;
      state.targetLightY = clamp(ny, -1, 1);
    },
  };

  syncOverlays(state.progress);
  startLoop();
}

initHero().catch(() => {
  const staticEl = document.getElementById('hero-static');
  const canvas = document.getElementById('hero-canvas');
  if (staticEl) staticEl.style.display = 'flex';
  if (canvas) canvas.style.display = 'none';
});
