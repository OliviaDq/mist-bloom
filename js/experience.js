/**
 * Mist Bloom — Online Experience Version (Free-Combination 2-Channel Gesture Engine)
 *
 * Mirrors the physical TouchDesigner installation's exact two-branch CHOP architecture:
 *   - Channel A (Growth / Closing):
 *       * At least 1 open palm  -> Grow forward smoothly (assets/video/hyacinth-open.mp4)
 *       * Only fist(s) (1 or 2) -> Retract / close smoothly (assets/video/hyacinth-close.mp4)
 *   - Channel B (Mist Dispersal / Reassembly):
 *       * 2 open palms          -> Disperse into swirling WebGL2 mist particles
 *       * Any other hand state  -> Reassemble particles onto the flower
 *
 * Every hand combination works freely in any order:
 *   - 1 open hand        -> Grow + Solid
 *   - 1 fist             -> Close + Reassemble
 *   - 2 open hands       -> Grow + Disperse simultaneously
 *   - 1 open + 1 fist    -> Grow + Reassemble
 *   - 2 fists            -> Close + Reassemble
 */

const HAND_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

const CARD_PRESETS = {
  grow: {
    growth: 'grow',
    disperse: false,
    badge: '1 OPEN · GROWING',
    status: '1 open hand — growing forward',
  },
  disperse: {
    growth: 'grow',
    disperse: true,
    badge: '2 OPEN · GROWING + DISPERSING',
    status: '2 open hands — growing & dispersing into mist',
  },
  reassemble: {
    growth: 'grow',
    disperse: false,
    badge: '1 FIST + 1 OPEN · GROWING + REASSEMBLING',
    status: '1 fist + 1 open — reassembling & growing',
  },
  close: {
    growth: 'close',
    disperse: false,
    badge: 'FIST · CLOSING + REASSEMBLING',
    status: 'Fist — reassembling & retracting to bud',
  },
};

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const smoothstep = (e0, e1, x) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};

function dist2(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** Classify 21 hand landmarks as 'open', 'fist', or 'neutral'. */
function classifyHand(lm) {
  const wrist = lm[0];
  let openFingers = 0;
  let curledFingers = 0;
  // Index, middle, ring, pinky: [mcp, pip, tip]
  const fingers = [
    [5, 6, 8],
    [9, 10, 12],
    [13, 14, 16],
    [17, 18, 20],
  ];
  for (const [mcpIdx, pipIdx, tipIdx] of fingers) {
    const tipDist = dist2(lm[tipIdx], wrist);
    const pipDist = dist2(lm[pipIdx], wrist);
    const mcpDist = dist2(lm[mcpIdx], wrist);
    if (tipDist > pipDist * 1.12) {
      openFingers += 1;
    } else if (tipDist < pipDist * 1.04 || tipDist < mcpDist * 1.18) {
      curledFingers += 1;
    }
  }
  if (openFingers >= 3) return 'open';
  if (curledFingers >= 3) return 'fist';
  return 'neutral';
}

/**
 * Evaluate both orthogonal channels from any 1- or 2-hand combination:
 *   - 2 open hands     -> growth: 'grow',  disperse: true,  card: 'disperse'
 *   - 1 open + 1 fist  -> growth: 'grow',  disperse: false, card: 'reassemble'
 *   - 1 open hand      -> growth: 'grow',  disperse: false, card: 'grow'
 *   - 2 fists          -> growth: 'close', disperse: false, card: 'close'
 *   - 1 fist           -> growth: 'close', disperse: false, card: 'close'
 */
function resolveGesture(hands, gestures = []) {
  if (!hands || !hands.length) return null;
  let openCount = 0;
  let fistCount = 0;
  for (let i = 0; i < hands.length; i += 1) {
    const category = gestures[i]?.[0]?.categoryName;
    let kind = 'neutral';
    if (category === 'Open_Palm') kind = 'open';
    else if (category === 'Closed_Fist') kind = 'fist';
    else if (!category || category === 'None') kind = classifyHand(hands[i]);
    if (kind === 'open') openCount += 1;
    else if (kind === 'fist') fistCount += 1;
  }
  if (openCount === 0 && fistCount === 0) return null;

  if (openCount >= 2) {
    return {
      key: '2open',
      card: 'disperse',
      growth: 'grow',
      disperse: true,
      badge: '2 OPEN · GROWING + DISPERSING',
      status: '2 open hands — growing & dispersing into mist',
    };
  }
  if (openCount >= 1 && fistCount >= 1) {
    return {
      key: '1open1fist',
      card: 'reassemble',
      growth: 'grow',
      disperse: false,
      badge: '1 FIST + 1 OPEN · GROWING + REASSEMBLING',
      status: '1 fist + 1 open — reassembling & growing',
    };
  }
  if (openCount === 1) {
    return {
      key: '1open',
      card: 'grow',
      growth: 'grow',
      disperse: false,
      badge: '1 OPEN · GROWING',
      status: '1 open hand — growing forward',
    };
  }
  if (fistCount >= 2) {
    return {
      key: '2fist',
      card: 'close',
      growth: 'close',
      disperse: false,
      badge: '2 FISTS · CLOSING + REASSEMBLING',
      status: '2 fists — reassembling & closing to bud',
    };
  }
  return {
    key: '1fist',
    card: 'close',
    growth: 'close',
    disperse: false,
    badge: '1 FIST · CLOSING',
    status: '1 fist — closing smoothly to bud',
  };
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

/* ==========================================================================
   Lightweight WebGL2 Stage Renderer (8,500 particles + black-keyed video quad)
   ========================================================================== */
const EXP_QUAD_VERT = `#version 300 es
precision highp float;
layout(location = 0) in vec2 aCorner;
uniform vec4 uRect;
uniform float uAspect;
out vec2 vUv;
out vec2 vWorldPos;
void main() {
  vUv = vec2(aCorner.x * 0.5 + 0.5, 0.5 - aCorner.y * 0.5);
  vec2 world = uRect.xy + aCorner * uRect.zw;
  vWorldPos = world;
  gl_Position = vec4(world.x / uAspect, world.y, 0.0, 1.0);
}
`;

const EXP_QUAD_FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
in vec2 vWorldPos;
uniform sampler2D uTex;
uniform float uDisperse;
uniform float uTime;
uniform vec2 uLight;
uniform float uLightRadius;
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

void main() {
  if (uDisperse > 0.72) discard;
  vec4 tex = texture(uTex, vUv);
  float maxC = max(tex.r, max(tex.g, tex.b));
  float alpha = smoothstep(0.035, 0.145, maxC);
  if (alpha < 0.01) discard;

  float radial = clamp(length(vec2((vUv.x - 0.5) * 2.0, (vUv.y - 0.48) * 1.8)), 0.0, 1.3);
  float n = valueNoise(vUv * 8.5 + vec2(0.0, -uTime * 0.15));
  float startD = 0.04 + clamp(1.18 - radial, 0.0, 1.18) * 0.22 + n * 0.14;
  float erode = smoothstep(startD, startD + 0.18, uDisperse);
  float keep = (1.0 - erode) * (1.0 - smoothstep(0.45, 0.70, uDisperse));
  if (keep < 0.01) discard;

  float dLight = length(vWorldPos - uLight);
  float cone = exp(-pow(dLight / max(uLightRadius, 0.2), 2.0) * 1.65);
  float hotspot = exp(-pow(dLight / max(uLightRadius * 0.45, 0.1), 2.0) * 2.0);
  float lit = mix(0.52, 1.36, clamp(cone * 0.8 + hotspot * 0.42, 0.0, 1.0));
  vec3 tint = mix(vec3(0.9, 0.88, 0.96), vec3(1.05, 0.99, 1.08), cone);

  vec3 col = tex.rgb * lit * tint;
  float edgeGlow = smoothstep(0.0, 0.45, erode) * (1.0 - smoothstep(0.45, 1.0, erode));
  col += vec3(0.84, 0.66, 1.0) * edgeGlow * 0.45;
  outColor = vec4(col, alpha * keep);
}
`;

const EXP_PART_VERT = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aOrigin;
layout(location = 1) in vec3 aColor;
layout(location = 2) in vec3 aSeed; // x: s1, y: s2, z: <0 ambient mist else radial

uniform float uDisperse;
uniform float uTime;
uniform float uAspect;
uniform float uDpr;
uniform vec2 uLight;
uniform float uLightRadius;

out vec3 vColor;
out float vAlpha;
out float vSoft;

const float PI = 3.14159265359;

vec3 mistCurl(vec3 p, float t) {
  float x = sin(p.y * 2.6 + t * 0.72) * cos(p.z * 2.0 - t * 0.45)
          + 0.42 * sin(p.y * 5.2 - t * 0.9 + p.x * 2.0);
  float y = cos(p.x * 2.4 - t * 0.6) * sin(p.z * 2.2 + t * 0.42)
          + 0.42 * cos(p.x * 4.6 + t * 0.82 - p.y * 1.8);
  float z = sin(p.x * 2.0 + p.y * 2.1 + t * 0.5);
  return vec3(x, y, z);
}

void main() {
  float camZ = 2.6;
  float s1 = aSeed.x;
  float s2 = aSeed.y;

  // Ambient rising laminar fog motes
  if (aSeed.z < 0.0) {
    float speed = 0.055 + (-aSeed.z) * 0.08;
    float yLoop = fract((aOrigin.y + 1.15) * 0.434 + uTime * speed) * 2.3 - 1.15;
    float driftX = sin(uTime * 0.45 + s1 * 12.0 + yLoop * 2.4) * 0.07;
    vec3 mp = vec3(aOrigin.x + driftX, yLoop, aOrigin.z);
    float dL = length(mp.xy - uLight);
    float inBeam = exp(-pow(dL / max(uLightRadius * 1.1, 0.2), 2.0) * 1.55);

    float persp = camZ / max(0.7, camZ - mp.z);
    gl_Position = vec4((mp.x * persp) / uAspect, mp.y * persp, 0.0, 1.0);
    gl_PointSize = (2.2 + s2 * 3.8 + inBeam * 1.6) * persp * uDpr;
    vColor = mix(aColor, vec3(0.86, 0.76, 1.0), inBeam * 0.55);
    vAlpha = (0.045 + s1 * 0.055 + inBeam * 0.14) * (1.0 - smoothstep(0.92, 1.15, abs(yLoop)));
    vSoft = 1.0;
    return;
  }

  float radial = aSeed.z;
  float startD = 0.04 + clamp(1.18 - radial, 0.0, 1.18) * 0.22 + s1 * 0.14;
  float dT = smoothstep(startD, startD + 0.34, uDisperse);
  float eased = dT * dT * (3.0 - 2.0 * dT);

  if (dT <= 0.002) {
    gl_Position = vec4(2.0, 2.0, 0.0, 1.0);
    gl_PointSize = 0.0;
    vColor = aColor;
    vAlpha = 0.0;
    vSoft = 0.0;
    return;
  }

  float theta = s1 * PI * 2.0 + uTime * 0.12;
  float spreadX = (0.28 + 0.56 * s2) * max(uAspect * 0.72, 0.7);
  float spreadY = 0.32 + 0.54 * s1;
  vec3 mistTarget = vec3(
    aOrigin.x + cos(theta) * spreadX,
    aOrigin.y + sin(theta) * spreadY + 0.16 * eased,
    (s2 - 0.5) * 0.85
  );
  mistTarget += mistCurl(aOrigin * 1.65 + vec3(s1 * 3.0, s2 * 2.0, 0.0), uTime) * 0.24 * eased;

  vec3 pos = mix(aOrigin, mistTarget, eased);
  float dL = length(pos.xy - uLight);
  float beam = exp(-pow(dL / max(uLightRadius, 0.2), 2.0) * 1.45);
  float persp = camZ / max(0.7, camZ - pos.z);

  gl_Position = vec4((pos.x * persp) / uAspect, pos.y * persp, 0.0, 1.0);
  float sz = mix(1.9, 3.6 + s2 * 2.2, eased) * (1.0 + beam * 0.22);
  gl_PointSize = clamp(sz * persp * uDpr, 1.4, 14.0);

  vec3 mistTint = mix(aColor, vec3(0.84, 0.70, 1.0), 0.36 * eased + beam * 0.2);
  vColor = mistTint * mix(0.82, 1.32, beam);
  float birth = smoothstep(0.0, 0.14, dT);
  vAlpha = birth * mix(0.88, 0.62 + 0.24 * beam, eased);
  vSoft = mix(0.15, 0.82, eased);
}
`;

const EXP_PART_FRAG = `#version 300 es
precision highp float;
in vec3 vColor;
in float vAlpha;
in float vSoft;
out vec4 outColor;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float r = length(c) * 2.0;
  if (r > 1.0) discard;
  float shape = mix(
    1.0 - smoothstep(0.55, 1.0, r),
    exp(-r * r * 3.0) * (1.0 - smoothstep(0.8, 1.0, r)),
    vSoft
  );
  float a = vAlpha * shape;
  if (a < 0.005) discard;
  outColor = vec4(vColor, a);
}
`;

function compileShader(gl, type, src) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    throw new Error(gl.getShaderInfoLog(sh) || 'Shader compile failed');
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
    throw new Error(gl.getProgramInfoLog(prog) || 'Program link failed');
  }
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  return prog;
}

function computeFlowerRect(aspect) {
  const imgAspect = 720 / 960;
  let h = 1.72;
  let w = h * imgAspect;
  const maxW = aspect * 1.56;
  if (w > maxW) {
    w = maxW;
    h = w / imgAspect;
  }
  return { cx: 0, cy: -0.02, halfW: w * 0.5, halfH: h * 0.5, w, h };
}

function sampleFlowerParticles(img, flowerCount, mistCount, aspect, rect) {
  const c = document.createElement('canvas');
  const sw = 180;
  const sh = 240;
  c.width = sw;
  c.height = sh;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, sw, sh);
  const px = ctx.getImageData(0, 0, sw, sh).data;

  const candidates = [];
  for (let y = 0; y < sh; y++) {
    for (let x = 0; x < sw; x++) {
      const idx = (y * sw + x) * 4;
      const r = px[idx];
      const g = px[idx + 1];
      const b = px[idx + 2];
      const maxC = Math.max(r, g, b);
      if (maxC < 26) continue;
      candidates.push([x / sw, y / sh, r / 255, g / 255, b / 255]);
    }
  }

  let seed = 13379;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  const stride = 9;
  const total = mistCount + flowerCount;
  const data = new Float32Array(total * stride);

  for (let i = 0; i < mistCount; i++) {
    const o = i * stride;
    data[o + 0] = (rand() * 2 - 1) * aspect * 1.15;
    data[o + 1] = rand() * 2.3 - 1.15;
    data[o + 2] = (rand() - 0.5) * 0.9;
    data[o + 3] = 0.72 + rand() * 0.14;
    data[o + 4] = 0.64 + rand() * 0.16;
    data[o + 5] = 0.88 + rand() * 0.12;
    data[o + 6] = rand();
    data[o + 7] = rand();
    data[o + 8] = -(0.2 + rand() * 0.8);
  }

  const nCand = candidates.length || 1;
  for (let i = 0; i < flowerCount; i++) {
    const o = (mistCount + i) * stride;
    const sample = candidates[Math.floor(rand() * nCand)] || [0.5, 0.5, 0.78, 0.65, 0.98];
    const u = sample[0] + (rand() - 0.5) / sw;
    const v = sample[1] + (rand() - 0.5) / sh;
    const wx = rect.cx + (u * 2 - 1) * rect.halfW;
    const wy = rect.cy + (1 - v * 2) * rect.halfH;
    const radial = clamp(Math.hypot((u - 0.5) * 2, (v - 0.48) * 1.8), 0, 1.3);

    data[o + 0] = wx;
    data[o + 1] = wy;
    data[o + 2] = (rand() - 0.5) * 0.08;
    data[o + 3] = sample[2];
    data[o + 4] = sample[3];
    data[o + 5] = sample[4];
    data[o + 6] = rand();
    data[o + 7] = rand();
    data[o + 8] = radial;
  }

  return { data, stride, mistCount, flowerCount, total };
}

class ExperienceWebGLRenderer {
  constructor(canvas, budImg) {
    this.canvas = canvas;
    this.gl = canvas.getContext('webgl2', {
      alpha: true,
      antialias: false,
      depth: false,
      powerPreference: 'high-performance',
      premultipliedAlpha: false,
      preserveDrawingBuffer: true,
    });
    if (!this.gl) throw new Error('WebGL2 unavailable');
    const gl = this.gl;

    this.quadProg = createProgram(gl, EXP_QUAD_VERT, EXP_QUAD_FRAG);
    this.quadVao = gl.createVertexArray();
    this.quadVbo = gl.createBuffer();
    gl.bindVertexArray(this.quadVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadVbo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);

    // Seed videoTex directly with budImg so first frame & any seek transition NEVER flashes
    this.videoTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.videoTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, budImg);
    this.lastUploadedEl = null;
    this.lastUploadedTime = -1;

    this.qu = {
      rect: gl.getUniformLocation(this.quadProg, 'uRect'),
      aspect: gl.getUniformLocation(this.quadProg, 'uAspect'),
      tex: gl.getUniformLocation(this.quadProg, 'uTex'),
      disperse: gl.getUniformLocation(this.quadProg, 'uDisperse'),
      time: gl.getUniformLocation(this.quadProg, 'uTime'),
      light: gl.getUniformLocation(this.quadProg, 'uLight'),
      lightRadius: gl.getUniformLocation(this.quadProg, 'uLightRadius'),
    };

    this.partProg = createProgram(gl, EXP_PART_VERT, EXP_PART_FRAG);
    this.partVao = gl.createVertexArray();
    this.partVbo = gl.createBuffer();
    this.mistCount = 0;
    this.flowerCount = 0;
    this.rect = { cx: 0, cy: 0, halfW: 0.5, halfH: 0.8 };
    this.pu = {
      disperse: gl.getUniformLocation(this.partProg, 'uDisperse'),
      time: gl.getUniformLocation(this.partProg, 'uTime'),
      aspect: gl.getUniformLocation(this.partProg, 'uAspect'),
      dpr: gl.getUniformLocation(this.partProg, 'uDpr'),
      light: gl.getUniformLocation(this.partProg, 'uLight'),
      lightRadius: gl.getUniformLocation(this.partProg, 'uLightRadius'),
    };
  }

  resize(w, h, dpr) {
    this.canvas.width = Math.max(1, Math.floor(w * dpr));
    this.canvas.height = Math.max(1, Math.floor(h * dpr));
    this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
  }

  uploadParticles(packed, rect) {
    const gl = this.gl;
    this.mistCount = packed.mistCount;
    this.flowerCount = packed.flowerCount;
    this.rect = rect;
    const strideBytes = packed.stride * 4;
    gl.bindVertexArray(this.partVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.partVbo);
    gl.bufferData(gl.ARRAY_BUFFER, packed.data, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, strideBytes, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, strideBytes, 12);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 3, gl.FLOAT, false, strideBytes, 24);
    gl.bindVertexArray(null);
  }

  render(state, videoEl) {
    const gl = this.gl;
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

    gl.useProgram(this.partProg);
    gl.uniform1f(this.pu.disperse, state.disperse);
    gl.uniform1f(this.pu.time, state.time);
    gl.uniform1f(this.pu.aspect, state.aspect);
    gl.uniform1f(this.pu.dpr, state.dpr);
    gl.uniform2f(this.pu.light, state.lightX, state.lightY);
    gl.uniform1f(this.pu.lightRadius, state.lightRadius);

    gl.bindVertexArray(this.partVao);
    if (this.mistCount > 0) gl.drawArrays(gl.POINTS, 0, this.mistCount);
    gl.bindVertexArray(null);

    if (state.disperse < 0.72) {
      gl.useProgram(this.quadProg);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.videoTex);
      // Only upload settled, non-seeking frames; while seeking keep rendering the exact last valid frame (zero flicker!)
      const canUpload = Boolean(
        videoEl && !videoEl.seeking && videoEl.readyState >= 2 && videoEl.videoWidth > 0
      );
      if (canUpload) {
        if (this.lastUploadedEl !== videoEl || Math.abs(this.lastUploadedTime - videoEl.currentTime) > 0.001) {
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, videoEl);
          this.lastUploadedEl = videoEl;
          this.lastUploadedTime = videoEl.currentTime;
        }
      }
      gl.uniform1i(this.qu.tex, 0);
      gl.uniform4f(this.qu.rect, this.rect.cx, this.rect.cy, this.rect.halfW, this.rect.halfH);
      gl.uniform1f(this.qu.aspect, state.aspect);
      gl.uniform1f(this.qu.disperse, state.disperse);
      gl.uniform1f(this.qu.time, state.time);
      gl.uniform2f(this.qu.light, state.lightX, state.lightY);
      gl.uniform1f(this.qu.lightRadius, state.lightRadius);

      gl.bindVertexArray(this.quadVao);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.bindVertexArray(null);
    }

    if (state.disperse > 0.004) {
      gl.useProgram(this.partProg);
      gl.bindVertexArray(this.partVao);
      gl.drawArrays(gl.POINTS, this.mistCount, this.flowerCount);
      gl.bindVertexArray(null);
    }
  }
}

class ExperienceCanvas2DRenderer {
  constructor(canvas, posterImg) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.posterImg = posterImg;
    this.w = 1;
    this.h = 1;
    this.rect = { cx: 0, cy: 0, halfW: 0.5, halfH: 0.8, w: 1, h: 1.6 };
  }

  resize(w, h, dpr) {
    this.w = w;
    this.h = h;
    this.canvas.width = Math.max(1, Math.floor(w * dpr));
    this.canvas.height = Math.max(1, Math.floor(h * dpr));
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  uploadParticles(_packed, rect) {
    this.rect = rect;
  }

  render(state, videoEl) {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.w, this.h);
    const halfW = this.w * 0.5;
    const halfH = this.h * 0.5;
    const fx = halfW + ((this.rect.cx - this.rect.halfW) / state.aspect) * halfW;
    const fy = halfH - (this.rect.cy + this.rect.halfH) * halfH;
    const fw = (this.rect.w / state.aspect) * halfW;
    const fh = this.rect.h * halfH;
    const src = videoEl && videoEl.readyState >= 2 ? videoEl : this.posterImg;
    ctx.save();
    ctx.globalAlpha = 1 - smoothstep(0.05, 0.75, state.disperse);
    ctx.drawImage(src, fx, fy, fw, fh);
    ctx.restore();
  }
}

/* ==========================================================================
   Main Online Experience Modal Controller (2 Independent Channels)
   ========================================================================== */
function initOnlineExperience() {
  const modal = document.getElementById('exp-modal');
  const stageBox = document.getElementById('exp-stage');
  const canvas = document.getElementById('exp-canvas');
  const badgeEl = document.getElementById('exp-badge');
  const closeBtn = document.getElementById('exp-modal-close');
  const backdrop = modal?.querySelector('[data-exp-close]');
  const camToggleBtn = document.getElementById('exp-cam-toggle');
  const camVideo = document.getElementById('exp-cam');
  const skelCanvas = document.getElementById('exp-skeleton');
  const camNotice = document.getElementById('exp-cam-notice');
  const camStatus = document.getElementById('exp-status');
  const openTriggers = Array.from(document.querySelectorAll('[data-exp-open]'));
  const gestureBtns = Array.from(document.querySelectorAll('[data-exp-gesture]'));

  if (!modal || !stageBox || !canvas) return;

  // Lazy-initialized videos & WebGL2 renderer (zero GPU/network load until modal opens!)
  let initialized = false;
  let initPromise = null;
  let openVideo = null;
  let closeVideo = null;
  let activeVideo = null;
  let renderer = null;
  let posterImg = null;
  let isFallback = false;

  let isOpen = false;
  let modalOpening = 0;
  let returnFocusEl = null;
  let bloomProgress = 0; // 0 = bud, 1 = full bloom
  let growthChannel = 'idle'; // 'idle' | 'grow' | 'close'
  let activeCard = '';
  let appliedWebcamKey = '';
  let manualHold = false;

  const state = {
    disperse: 0,
    disperseTarget: 0,
    time: 0,
    aspect: 16 / 9,
    dpr: 1,
    lightX: 0,
    lightY: 0.08,
    targetLightX: 0,
    targetLightY: 0.08,
    lightRadius: 0.82,
    handLightActive: false,
  };

  function setStatus(badgeText, statusText) {
    if (badgeEl && badgeText) badgeEl.textContent = badgeText;
    if (camStatus && statusText) camStatus.textContent = statusText;
  }

  function highlightCard(cardKey) {
    activeCard = cardKey;
    gestureBtns.forEach((btn) => {
      const active = btn.dataset.expGesture === cardKey;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
  }

  function setNotice(text) {
    if (!camNotice) return;
    if (text) {
      camNotice.textContent = text;
      camNotice.hidden = false;
    } else {
      camNotice.hidden = true;
    }
  }

  function syncProgressFromVideo() {
    if (!openVideo || !closeVideo) return;
    if (activeVideo === openVideo && openVideo.duration && isFinite(openVideo.duration)) {
      bloomProgress = clamp(openVideo.currentTime / openVideo.duration, 0, 1);
    } else if (activeVideo === closeVideo && closeVideo.duration && isFinite(closeVideo.duration)) {
      bloomProgress = clamp(1 - closeVideo.currentTime / closeVideo.duration, 0, 1);
    }
  }

  function rebuildStage() {
    if (!renderer || !isOpen) return;
    const w = stageBox.clientWidth || 800;
    const h = stageBox.clientHeight || 520;
    state.aspect = w / Math.max(h, 1);
    state.dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    renderer.resize(w, h, state.dpr);
    const rect = computeFlowerRect(state.aspect);
    if (!isFallback && posterImg) {
      const fCount = w < 560 ? 5500 : 8500;
      const mCount = w < 560 ? 600 : 950;
      const packed = sampleFlowerParticles(posterImg, fCount, mCount, state.aspect, rect);
      renderer.uploadParticles(packed, rect);
    } else {
      renderer.uploadParticles(null, rect);
    }
  }

  async function ensureStageReady() {
    if (initialized) return;
    if (initPromise) return initPromise;

    initPromise = (async () => {
      openVideo = document.createElement('video');
      openVideo.src = 'assets/video/hyacinth-open.mp4';
      openVideo.muted = true;
      openVideo.playsInline = true;
      openVideo.preload = 'auto';

      closeVideo = document.createElement('video');
      closeVideo.src = 'assets/video/hyacinth-close.mp4';
      closeVideo.muted = true;
      closeVideo.playsInline = true;
      closeVideo.preload = 'auto';

      activeVideo = openVideo;
      openVideo.addEventListener(
        'loadedmetadata',
        () => {
          if (growthChannel === 'idle') openVideo.currentTime = 0.04;
        },
        { once: true }
      );
      openVideo.addEventListener('ended', () => {
        bloomProgress = 1;
        if (growthChannel === 'grow') {
          if (state.disperseTarget > 0.5) {
            setStatus('FULL BLOOM · DISPERSED', 'Full bloom dispersed — clench one fist to reassemble');
          } else {
            setStatus('FULL BLOOM', 'Full bloom — open both hands to disperse or clench a fist to close');
          }
        }
      });
      closeVideo.addEventListener('ended', () => {
        bloomProgress = 0;
        if (growthChannel === 'close') {
          setStatus('BUD · CLOSED', 'Returned to bud — open one hand to grow');
        }
      });

      openVideo.load();
      closeVideo.load();

      const [bloomLoaded, budLoaded] = await Promise.all([
        loadImage('assets/img/experience-bloom.jpg'),
        loadImage('assets/img/experience-bud.jpg'),
      ]);
      posterImg = bloomLoaded;
      try {
        renderer = new ExperienceWebGLRenderer(canvas, budLoaded);
      } catch {
        isFallback = true;
        renderer = new ExperienceCanvas2DRenderer(canvas, budLoaded);
      }
      initialized = true;
    })();
    return initPromise;
  }

  let resizeTimer = 0;
  window.addEventListener('resize', () => {
    if (!isOpen) return;
    clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(rebuildStage, 150);
  });

  function applyChannels({ growth, disperse, card, badge, status, fromClick = false }) {
    if (!openVideo || !closeVideo) return;
    syncProgressFromVideo();
    highlightCard(card);
    setStatus(badge, status);

    state.disperseTarget = disperse ? 1 : 0;

    if (growth === 'grow') {
      const wasGrowing = growthChannel === 'grow';
      growthChannel = 'grow';
      closeVideo.pause();
      activeVideo = openVideo;

      const startGrow = () => {
        if (growthChannel !== 'grow') return;
        const dur = openVideo.duration || 2.9;
        if (fromClick && card === 'grow' && bloomProgress >= 0.96) {
          bloomProgress = 0;
          openVideo.currentTime = 0.03;
          openVideo.playbackRate = 0.85;
          openVideo.play().catch(() => {});
          return;
        }
        if (bloomProgress >= 0.96) {
          openVideo.pause();
          if (openVideo.currentTime < dur - 0.12) {
            openVideo.currentTime = Math.max(0, dur - 0.04);
          }
          return;
        }
        if (!wasGrowing || openVideo.paused) {
          const targetT = clamp(bloomProgress * dur, 0.03, Math.max(0.03, dur - 0.05));
          if (Math.abs(openVideo.currentTime - targetT) > 0.08) {
            openVideo.currentTime = targetT;
          }
          openVideo.playbackRate = 0.85;
          openVideo.play().catch(() => {});
        }
      };
      if (openVideo.readyState >= 1) startGrow();
      else openVideo.addEventListener('loadedmetadata', startGrow, { once: true });
    } else if (growth === 'close') {
      const wasClosing = growthChannel === 'close';
      growthChannel = 'close';
      openVideo.pause();
      activeVideo = closeVideo;

      const startClose = () => {
        if (growthChannel !== 'close') return;
        const dur = closeVideo.duration || 2.9;
        if (fromClick && bloomProgress <= 0.04) {
          bloomProgress = 1;
          closeVideo.currentTime = 0.02;
          closeVideo.playbackRate = 0.85;
          closeVideo.play().catch(() => {});
          return;
        }
        if (bloomProgress <= 0.04) {
          closeVideo.pause();
          if (closeVideo.currentTime < dur - 0.12) {
            closeVideo.currentTime = Math.max(0, dur - 0.04);
          }
          setStatus('BUD · CLOSED', 'Returned to bud — open one hand to grow');
          return;
        }
        if (!wasClosing || closeVideo.paused) {
          const targetT = clamp((1 - bloomProgress) * dur, 0.02, Math.max(0.02, dur - 0.05));
          if (Math.abs(closeVideo.currentTime - targetT) > 0.08) {
            closeVideo.currentTime = targetT;
          }
          closeVideo.playbackRate = 0.85;
          closeVideo.play().catch(() => {});
        }
      };
      if (closeVideo.readyState >= 1) startClose();
      else closeVideo.addEventListener('loadedmetadata', startClose, { once: true });
    }
  }

  // Click any combination button inside the modal dock
  gestureBtns.forEach((btn) => {
    btn.addEventListener('click', async () => {
      const key = btn.dataset.expGesture;
      const preset = CARD_PRESETS[key];
      if (!preset) return;
      await ensureStageReady();
      manualHold = true;
      appliedWebcamKey = '';
      applyChannels({ ...preset, card: key, fromClick: true });
    });
  });

  // Webcam + Self-Hosted MediaPipe (~14 Hz throttled, CPU XNNPACK to prevent WebGL GPU contention/flicker)
  let camActive = false;
  let camStarting = false;
  let cameraRequest = 0;
  let stream = null;
  let gestureRecognizer = null;
  let gestureRecognizerPromise = null;
  let lastDetectMs = 0;
  let lastCamVideoTime = -1;
  let candidateKey = null;
  let candidateFrames = 0;
  let emptyFrames = 0;
  const DETECT_INTERVAL_MS = 72;

  // Match the SDK's same-origin fetches so it consumes the in-flight responses.
  function preloadHandAsset(url) {
    const link = document.createElement('link');
    link.rel = 'preload';
    link.as = 'fetch';
    link.crossOrigin = 'anonymous';
    link.href = url;
    document.head.appendChild(link);
    return link;
  }

  function ensureGestureRecognizer() {
    if (gestureRecognizer) return Promise.resolve(gestureRecognizer);
    if (gestureRecognizerPromise) return gestureRecognizerPromise;

    gestureRecognizerPromise = (async () => {
      const modelUrl = 'assets/vendor/mediapipe/gesture_recognizer.task';
      const hints = [preloadHandAsset(modelUrl)];
      try {
        const mp = await import('../assets/vendor/mediapipe/vision_bundle.mjs');
        const vision = await mp.FilesetResolver.forVisionTasks('assets/vendor/mediapipe/wasm');
        hints.push(preloadHandAsset(vision.wasmBinaryPath));
        gestureRecognizer = await mp.GestureRecognizer.createFromOptions(vision, {
          baseOptions: { modelAssetPath: modelUrl, delegate: 'CPU' },
          runningMode: 'VIDEO',
          numHands: 2,
          minHandDetectionConfidence: 0.55,
          minHandPresenceConfidence: 0.55,
          minTrackingConfidence: 0.55,
        });
        return gestureRecognizer;
      } finally {
        hints.forEach(link => link.remove());
      }
    })().catch((err) => {
      gestureRecognizerPromise = null;
      throw err;
    });
    return gestureRecognizerPromise;
  }

  function warmHandTracking() {
    const connection = navigator.connection;
    if (connection?.saveData || ['slow-2g', '2g'].includes(connection?.effectiveType)) return;
    ensureGestureRecognizer().catch(() => {}); // An explicit camera start can retry.
  }

  const expSection = document.getElementById('experience');
  if (expSection && 'IntersectionObserver' in window) {
    const warmObs = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          warmHandTracking();
          warmObs.disconnect();
        }
      },
      { rootMargin: '1200px 0px', threshold: 0 }
    );
    warmObs.observe(expSection);
  }
  document.querySelectorAll('a[href="#experience"], [data-exp-open="camera"]').forEach((el) => {
    for (const event of ['pointerenter', 'focus', 'pointerdown']) {
      el.addEventListener(event, warmHandTracking, { once: true, passive: true });
    }
  });

  function drawSkeleton(hands) {
    if (!skelCanvas) return;
    const ctx = skelCanvas.getContext('2d');
    const w = skelCanvas.width;
    const h = skelCanvas.height;
    ctx.clearRect(0, 0, w, h);
    if (!hands || !hands.length) return;

    ctx.strokeStyle = 'rgba(201, 167, 255, 0.88)';
    ctx.lineWidth = 1.5;
    ctx.fillStyle = '#ece9e4';
    for (const lm of hands) {
      for (const [a, b] of HAND_CONNECTIONS) {
        ctx.beginPath();
        ctx.moveTo((1 - lm[a].x) * w, lm[a].y * h);
        ctx.lineTo((1 - lm[b].x) * w, lm[b].y * h);
        ctx.stroke();
      }
      for (const pt of lm) {
        ctx.beginPath();
        ctx.arc((1 - pt.x) * w, pt.y * h, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function updateCamButton() {
    if (!camToggleBtn) return;
    camToggleBtn.classList.toggle('is-active', camActive);
    camToggleBtn.setAttribute('aria-pressed', String(camActive));
    camToggleBtn.textContent = camStarting ? 'Loading...' : camActive ? 'Stop' : 'Start Camera';
  }

  async function startCamera() {
    if (camActive || camStarting || !isOpen) return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setNotice('Camera unavailable — click combinations below');
      setStatus('SIMULATION READY', 'Click any gesture combination below');
      return;
    }

    camStarting = true;
    const request = ++cameraRequest;
    updateCamButton();
    setNotice('Opening webcam...');
    setStatus('STARTING CAMERA', 'Requesting webcam access...');

    // Kick off model load in parallel (or reuse in-flight background warmup) without blocking webcam display!
    const modelReady = ensureGestureRecognizer().catch(() => null);

    try {
      const mediaStream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 640 },
          height: { ideal: 480 },
          frameRate: { ideal: 24, max: 30 },
        },
        audio: false,
      });

      if (request !== cameraRequest) {
        mediaStream.getTracks().forEach((t) => t.stop());
        return;
      }

      stream = mediaStream;
      camActive = true;
      camStarting = false;
      manualHold = false;
      appliedWebcamKey = '';
      lastCamVideoTime = -1;
      candidateKey = null;
      candidateFrames = 0;

      if (camVideo) {
        camVideo.srcObject = stream;
        await camVideo.play().catch(() => {});
      }
      if (request !== cameraRequest) return;
      setNotice('');
      updateCamButton();

      if (!gestureRecognizer) {
        setStatus('LOADING HAND MODEL...', 'Camera live — loading hand model (first visit ~10 MB)...');
      }
      const tracker = await modelReady;
      if (request !== cameraRequest) return;
      if (tracker) setStatus('CAMERA LIVE · SHOW HANDS', 'Show your hands in any combination');
      else setStatus('MODEL FAILED · USE BUTTONS', 'Hand model failed to load — click combinations below');
    } catch {
      if (request !== cameraRequest) return;
      camStarting = false;
      camActive = false;
      updateCamButton();
      setNotice('Camera declined — click combinations below');
      setStatus('SIMULATION READY', 'Click any gesture combination below');
    }
  }

  function stopCamera() {
    ++cameraRequest;
    camStarting = false;
    camActive = false;
    state.handLightActive = false;
    if (stream) {
      stream.getTracks().forEach((t) => t.stop());
      stream = null;
    }
    if (camVideo) {
      camVideo.pause();
      camVideo.srcObject = null;
    }
    drawSkeleton([]);
    setNotice('Camera off — start camera or click below');
    updateCamButton();
  }

  if (camToggleBtn) {
    camToggleBtn.addEventListener('click', () => {
      if (camActive || camStarting) stopCamera();
      else startCamera();
    });
  }

  // Subtle hover spotlight inside the darkroom theatre
  let pointerHovering = false;
  stageBox.addEventListener(
    'pointermove',
    (e) => {
      if (state.handLightActive || e.target.closest('.exp-cam-pip')) {
        pointerHovering = false;
        return;
      }
      pointerHovering = true;
      const r = stageBox.getBoundingClientRect();
      const nx = ((e.clientX - r.left) / Math.max(r.width, 1)) * 2 - 1;
      const ny = 1 - ((e.clientY - r.top) / Math.max(r.height, 1)) * 2;
      state.targetLightX = nx * state.aspect;
      state.targetLightY = ny;
    },
    { passive: true }
  );
  stageBox.addEventListener('pointerleave', () => {
    pointerHovering = false;
  });

  // Animation loop — runs ONLY while modal is open & tab visible
  let rafId = 0;
  let lastTs = 0;

  function tick(ts) {
    if (!isOpen || document.hidden) {
      rafId = 0;
      return;
    }
    const dt = lastTs ? Math.min((ts - lastTs) / 1000, 0.05) : 0.016;
    lastTs = ts;
    state.time += dt;

    if (
      camActive &&
      gestureRecognizer &&
      camVideo &&
      camVideo.readyState >= 2 &&
      ts - lastDetectMs >= DETECT_INTERVAL_MS &&
      camVideo.currentTime !== lastCamVideoTime
    ) {
      lastDetectMs = ts;
      lastCamVideoTime = camVideo.currentTime;
      try {
        const res = gestureRecognizer.recognizeForVideo(camVideo, ts);
        const hands = res?.landmarks || [];
        drawSkeleton(hands);

        if (hands.length > 0) {
          let cx = 0;
          let cy = 0;
          for (const lm of hands) {
            cx += 1 - lm[9].x;
            cy += lm[9].y;
          }
          cx /= hands.length;
          cy /= hands.length;
          state.handLightActive = true;
          state.targetLightX = clamp(cx * 2 - 1, -1, 1) * state.aspect;
          state.targetLightY = clamp(1 - cy * 2, -1, 1);
        }

        const detected = resolveGesture(hands, res?.gestures);
        if (detected) {
          emptyFrames = 0;
          manualHold = false;
          if (detected.key === candidateKey) {
            candidateFrames += 1;
            // Apply once per gesture change to avoid repeated video seeking.
            if (candidateFrames >= 3 && appliedWebcamKey !== detected.key) {
              appliedWebcamKey = detected.key;
              applyChannels({ ...detected, fromClick: false });
            }
          } else {
            candidateKey = detected.key;
            candidateFrames = 1;
          }
        } else {
          candidateKey = null;
          candidateFrames = 0;
          emptyFrames += 1;
          // 5-frame (~360ms) grace period prevents brief tracking drops from strobing UI or playback
          if (emptyFrames >= 5) {
            appliedWebcamKey = '';
            if (!hands.length) state.handLightActive = false;
            if (!manualHold && openVideo && closeVideo) {
              if (!openVideo.paused) {
                openVideo.pause();
                syncProgressFromVideo();
              }
              if (!closeVideo.paused) {
                closeVideo.pause();
                syncProgressFromVideo();
              }
              if (growthChannel !== 'idle') {
                growthChannel = 'idle';
                setStatus('PAUSED · SHOW HANDS', 'Show your hands in any combination');
                if (activeCard) highlightCard('');
              }
            }
          }
        }
      } catch {
        // Ignore transient MediaPipe frame timestamp collisions
      }
    }

    if (openVideo && closeVideo && (!openVideo.paused || !closeVideo.paused)) {
      syncProgressFromVideo();
    }

    if (!state.handLightActive && !pointerHovering) {
      state.targetLightX = Math.sin(state.time * 0.45) * 0.22;
      state.targetLightY = 0.08 + Math.cos(state.time * 0.6) * 0.12;
    }
    const lerp = state.handLightActive || pointerHovering ? Math.min(dt * 9.5, 0.3) : Math.min(dt * 3.0, 0.1);
    state.lightX += (state.targetLightX - state.lightX) * lerp;
    state.lightY += (state.targetLightY - state.lightY) * lerp;

    const diff = state.disperseTarget - state.disperse;
    state.disperse += Math.abs(diff) < 0.002 ? diff : diff * Math.min(dt * 4.2, 0.18);

    const lxPct = clamp(((state.lightX / Math.max(state.aspect, 0.5)) * 0.5 + 0.5) * 100, 15, 85).toFixed(1);
    const lyPct = clamp((0.5 - state.lightY * 0.5) * 100, 15, 85).toFixed(1);
    stageBox.style.setProperty('--exp-lx', `${lxPct}%`);
    stageBox.style.setProperty('--exp-ly', `${lyPct}%`);

    if (renderer) renderer.render(state, activeVideo);
    rafId = requestAnimationFrame(tick);
  }

  function startLoop() {
    if (!rafId && isOpen && !document.hidden) {
      lastTs = 0;
      rafId = requestAnimationFrame(tick);
    }
  }

  // Modal Open / Close lifecycle
  async function openModal(mode, triggerEl) {
    const opening = ++modalOpening;
    returnFocusEl = triggerEl || document.activeElement;
    isOpen = true;
    modal.hidden = false;
    document.body.style.overflow = 'hidden';

    setStatus('READY · ANY COMBINATION', 'Show your hands or click any combination below');
    updateCamButton();

    if (mode === 'camera') startCamera();
    await ensureStageReady();
    if (!isOpen || opening !== modalOpening) return;
    rebuildStage();
    startLoop();

    if (CARD_PRESETS[mode]) {
      manualHold = true;
      applyChannels({ ...CARD_PRESETS[mode], card: mode, fromClick: true });
    }
    closeBtn?.focus();
  }

  function closeModal() {
    if (!isOpen) return;
    isOpen = false;
    cancelAnimationFrame(rafId);
    rafId = 0;
    stopCamera();
    if (openVideo) openVideo.pause();
    if (closeVideo) closeVideo.pause();
    growthChannel = 'idle';
    appliedWebcamKey = '';
    modal.hidden = true;
    document.body.style.overflow = '';
    if (returnFocusEl && typeof returnFocusEl.focus === 'function') {
      returnFocusEl.focus();
    }
  }

  openTriggers.forEach((btn) => {
    btn.addEventListener('click', () => {
      openModal(btn.dataset.expOpen || 'camera', btn);
    });
  });

  closeBtn?.addEventListener('click', closeModal);
  backdrop?.addEventListener('click', closeModal);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && isOpen) closeModal();
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && isOpen) startLoop();
  });
  window.addEventListener('pagehide', closeModal);
}

initOnlineExperience();
