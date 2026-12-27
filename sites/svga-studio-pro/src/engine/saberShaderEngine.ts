import type {
  Point2D,
  SaberNoiseType,
  SaberPathConfig,
  SaberPresetId,
} from '../types/svga';

export interface SaberPresetMeta {
  id: SaberPresetId;
  labelAr: string;
  labelZh: string;
  labelEn: string;
  swatch: [string, string];
  config: SaberPathConfig;
}

export const SABER_NOISE_TYPES: Array<{
  id: SaberNoiseType;
  labelAr: string;
  labelZh: string;
  labelEn: string;
}> = [
  { id: 'fire', labelAr: 'نار حقيقية', labelZh: '烈焰', labelEn: 'Fire' },
  { id: 'electric', labelAr: 'برق وصواعق', labelZh: '雷电', labelEn: 'Electric' },
  { id: 'plasma', labelAr: 'بلازما', labelZh: '电浆', labelEn: 'Plasma' },
  { id: 'neon', labelAr: 'نيون ليزر', labelZh: '霓虹', labelEn: 'Neon' },
  { id: 'smoke', labelAr: 'دخان طيفي', labelZh: '烟雾', labelEn: 'Smoke' },
];

export const SABER_PRESETS: SaberPresetMeta[] = [
  {
    id: 'fire',
    labelAr: 'نار حقيقية',
    labelZh: '写实火焰',
    labelEn: 'Real Fire',
    swatch: ['#fff4b8', '#ff4d00'],
    config: {
      presetId: 'fire',
      noiseType: 'fire',
      glowColor: '#ff4200',
      coreColor: '#fff5bf',
      coreSize: 2.2,
      glowIntensity: 118,
      glowSpread: 0.42,
      glowBias: 0.56,
      distortion: 68,
      noiseScale: 3.4,
      flameReach: 64,
      flickerIntensity: 48,
      windSpeed: 58,
      windDirection: 0,
      startOffset: 0,
      endOffset: 100,
      evolutionEnabled: false,
      evolutionSpeed: 1.0,
      evolutionLength: 38,
      taperEnds: 55,
      exposure: 1.38,
    },
  },
  {
    id: 'vip_inferno',
    labelAr: 'VIP7 ملكي',
    labelZh: 'VIP7赤金',
    labelEn: 'VIP7 Inferno',
    swatch: ['#ffe97a', '#c80808'],
    config: {
      presetId: 'vip_inferno',
      noiseType: 'fire',
      glowColor: '#e01600',
      coreColor: '#fff2a6',
      coreSize: 2.8,
      glowIntensity: 132,
      glowSpread: 0.54,
      glowBias: 0.52,
      distortion: 72,
      noiseScale: 2.9,
      flameReach: 74,
      flickerIntensity: 44,
      windSpeed: 64,
      windDirection: 0,
      startOffset: 0,
      endOffset: 100,
      evolutionEnabled: true,
      evolutionSpeed: 1.0,
      evolutionLength: 42,
      taperEnds: 68,
      exposure: 1.48,
    },
  },
  {
    id: 'neon_fire',
    labelAr: 'نار نقية حادة',
    labelZh: '净透火舌',
    labelEn: 'Pure Flame',
    swatch: ['#ffffff', '#ff7b00'],
    config: {
      presetId: 'neon_fire',
      noiseType: 'fire',
      glowColor: '#ff5e00',
      coreColor: '#ffffff',
      coreSize: 1.8,
      glowIntensity: 112,
      glowSpread: 0.28,
      glowBias: 0.68,
      distortion: 82,
      noiseScale: 4.1,
      flameReach: 58,
      flickerIntensity: 56,
      windSpeed: 72,
      windDirection: 0,
      startOffset: 0,
      endOffset: 100,
      evolutionEnabled: false,
      evolutionSpeed: 1.0,
      evolutionLength: 36,
      taperEnds: 60,
      exposure: 1.55,
    },
  },
  {
    id: 'lightning',
    labelAr: 'برق وصواعق',
    labelZh: '雷电能量',
    labelEn: 'Arc Lightning',
    swatch: ['#e0faff', '#00a6ff'],
    config: {
      presetId: 'lightning',
      noiseType: 'electric',
      glowColor: '#0099ff',
      coreColor: '#f2fdff',
      coreSize: 1.7,
      glowIntensity: 124,
      glowSpread: 0.44,
      glowBias: 0.6,
      distortion: 78,
      noiseScale: 4.8,
      flameReach: 24,
      flickerIntensity: 76,
      windSpeed: 68,
      windDirection: 0,
      startOffset: 0,
      endOffset: 100,
      evolutionEnabled: true,
      evolutionSpeed: 2.0,
      evolutionLength: 45,
      taperEnds: 72,
      exposure: 1.45,
    },
  },
  {
    id: 'energy_gold',
    labelAr: 'طاقة ذهبية',
    labelZh: '流光金焰',
    labelEn: 'Golden Energy',
    swatch: ['#fff8cc', '#f5a100'],
    config: {
      presetId: 'energy_gold',
      noiseType: 'plasma',
      glowColor: '#ff9d00',
      coreColor: '#fffde8',
      coreSize: 2.4,
      glowIntensity: 122,
      glowSpread: 0.46,
      glowBias: 0.58,
      distortion: 42,
      noiseScale: 2.6,
      flameReach: 34,
      flickerIntensity: 26,
      windSpeed: 42,
      windDirection: 0,
      startOffset: 0,
      endOffset: 100,
      evolutionEnabled: true,
      evolutionSpeed: 1.0,
      evolutionLength: 34,
      taperEnds: 82,
      exposure: 1.42,
    },
  },
  {
    id: 'plasma',
    labelAr: 'بلازما زرقاء',
    labelZh: '幽蓝电浆',
    labelEn: 'Blue Plasma',
    swatch: ['#d8f6ff', '#5b3dff'],
    config: {
      presetId: 'plasma',
      noiseType: 'plasma',
      glowColor: '#5b3dff',
      coreColor: '#d9fbff',
      coreSize: 2.2,
      glowIntensity: 125,
      glowSpread: 0.5,
      glowBias: 0.52,
      distortion: 64,
      noiseScale: 3.6,
      flameReach: 38,
      flickerIntensity: 42,
      windSpeed: 54,
      windDirection: 0,
      startOffset: 0,
      endOffset: 100,
      evolutionEnabled: true,
      evolutionSpeed: 1.5,
      evolutionLength: 48,
      taperEnds: 65,
      exposure: 1.42,
    },
  },
  {
    id: 'solar',
    labelAr: 'توهج شمسي',
    labelZh: '烈阳日冕',
    labelEn: 'Solar Flare',
    swatch: ['#ffffff', '#ff8c1a'],
    config: {
      presetId: 'solar',
      noiseType: 'fire',
      glowColor: '#ff7a00',
      coreColor: '#fffde0',
      coreSize: 3.6,
      glowIntensity: 138,
      glowSpread: 0.68,
      glowBias: 0.44,
      distortion: 54,
      noiseScale: 2.4,
      flameReach: 52,
      flickerIntensity: 32,
      windSpeed: 40,
      windDirection: 0,
      startOffset: 0,
      endOffset: 100,
      evolutionEnabled: false,
      evolutionSpeed: 1.0,
      evolutionLength: 40,
      taperEnds: 45,
      exposure: 1.5,
    },
  },
  {
    id: 'smoke',
    labelAr: 'دخان طيفي',
    labelZh: '幽灵烟焰',
    labelEn: 'Ghost Smoke',
    swatch: ['#ccffe8', '#00b874'],
    config: {
      presetId: 'smoke',
      noiseType: 'smoke',
      glowColor: '#00c47a',
      coreColor: '#e6fff4',
      coreSize: 2.6,
      glowIntensity: 104,
      glowSpread: 0.62,
      glowBias: 0.46,
      distortion: 74,
      noiseScale: 2.6,
      flameReach: 72,
      flickerIntensity: 24,
      windSpeed: 46,
      windDirection: 0,
      startOffset: 0,
      endOffset: 100,
      evolutionEnabled: false,
      evolutionSpeed: 1.0,
      evolutionLength: 45,
      taperEnds: 70,
      exposure: 1.28,
    },
  },
  {
    id: 'neon_saber',
    labelAr: 'ليزر نيون',
    labelZh: '霓虹光剑',
    labelEn: 'Neon Saber',
    swatch: ['#ffffff', '#ff2bd6'],
    config: {
      presetId: 'neon_saber',
      noiseType: 'neon',
      glowColor: '#ff2bd6',
      coreColor: '#ffffff',
      coreSize: 2.5,
      glowIntensity: 120,
      glowSpread: 0.48,
      glowBias: 0.56,
      distortion: 12,
      noiseScale: 2.2,
      flameReach: 10,
      flickerIntensity: 14,
      windSpeed: 20,
      windDirection: 0,
      startOffset: 0,
      endOffset: 100,
      evolutionEnabled: true,
      evolutionSpeed: 1.0,
      evolutionLength: 32,
      taperEnds: 76,
      exposure: 1.4,
    },
  },
  {
    id: 'crimson_void',
    labelAr: 'جمر قرمزي',
    labelZh: '暗红脉动',
    labelEn: 'Crimson Pulse',
    swatch: ['#ff5c38', '#8f0000'],
    config: {
      presetId: 'crimson_void',
      noiseType: 'smoke',
      glowColor: '#b30000',
      coreColor: '#ff8a5b',
      coreSize: 2.0,
      glowIntensity: 118,
      glowSpread: 0.66,
      glowBias: 0.44,
      distortion: 68,
      noiseScale: 3.1,
      flameReach: 78,
      flickerIntensity: 52,
      windSpeed: 50,
      windDirection: 0,
      startOffset: 0,
      endOffset: 100,
      evolutionEnabled: false,
      evolutionSpeed: 1.0,
      evolutionLength: 40,
      taperEnds: 60,
      exposure: 1.32,
    },
  },
];

export function createDefaultSaberConfig(presetId: SaberPresetId = 'fire'): SaberPathConfig {
  const found = SABER_PRESETS.find((p) => p.id === presetId) ?? SABER_PRESETS[0];
  return { ...found.config };
}

function hexToVec3(hex: string): [number, number, number] {
  const clean = (hex || '#ff5500').trim().replace('#', '');
  if (clean.length === 3) {
    return [
      (parseInt(clean[0] + clean[0], 16) || 255) / 255,
      (parseInt(clean[1] + clean[1], 16) || 85) / 255,
      (parseInt(clean[2] + clean[2], 16) || 0) / 255,
    ];
  }
  return [
    (parseInt(clean.slice(0, 2), 16) || 255) / 255,
    (parseInt(clean.slice(2, 4), 16) || 85) / 255,
    (parseInt(clean.slice(4, 6), 16) || 0) / 255,
  ];
}

const MAX_POINTS = 64;

const VERT_SRC = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

// Real-time Saber / Path Energizer GLSL Fragment Shader
// Features:
//  - Exact arc-length parameterized polyline SDF (open & closed paths)
//  - Start/End Offset trimming & Mask Evolution chase animation
//  - Dual-phase Valve Flow-Map periodic FBM (100% seamless loop on ANY duration!)
//  - 5 energy physics modes: Fire, Electric Lightning, Plasma, Neon Saber, Smoke
//  - Multi-layer exponential photographic glow + HDR tone-mapping + clean transparent alpha
const FRAG_SRC = `
precision highp float;

varying vec2 vUv;

const int MAX_PTS = 64;
const float PI = 3.14159265;
const float TAU = 6.28318530;

uniform vec2 uRes;
uniform vec2 uPoints[MAX_PTS];
uniform float uArcT[MAX_PTS];
uniform int uPointCount;
uniform int uClosed;
uniform int uNoiseType; // 0=fire, 1=electric, 2=plasma, 3=neon, 4=smoke

uniform vec3 uGlowColor;
uniform vec3 uCoreColor;
uniform float uCoreSize;
uniform float uGlowIntensity;
uniform float uGlowSpread;
uniform float uGlowBias;
uniform float uDistortion;
uniform float uNoiseScale;
uniform float uFlameReach;
uniform float uFlicker;
uniform float uWindSpeed;
uniform vec2 uWindDir;
uniform float uStartOffset;
uniform float uEndOffset;
uniform int uEvoEnabled;
uniform float uEvoHead;
uniform float uEvoLen;
uniform float uTaper;
uniform float uExposure;
uniform float uLoopT;
uniform float uSeed;
uniform float uRefScale;

// Smooth hash & gradient-style value noise
float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

// 5-octave rotating FBM (breaks axis alignment for natural organic fire/smoke curls)
float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.52;
  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 5; i++) {
    v += a * vnoise(p);
    p = rot * p * 2.03 + vec2(13.7, 9.2);
    a *= 0.5;
  }
  return v;
}

// Ridged FBM for sharp electric lightning bolts & sizzling plasma veins
float ridgedFbm(vec2 p) {
  float v = 0.0;
  float a = 0.55;
  mat2 rot = mat2(0.76, -0.65, 0.65, 0.76);
  for (int i = 0; i < 4; i++) {
    float n = vnoise(p);
    float r = 1.0 - abs(n * 2.0 - 1.0);
    v += a * r * r;
    p = rot * p * 2.15 + vec2(7.3, 17.1);
    a *= 0.52;
  }
  return v;
}

// Seamless looping dual-phase Flow-Map FBM (zero snap or reverse on ANY duration!)
float flowFbm(vec2 p, vec2 drift, float loopT) {
  float t0 = fract(loopT);
  float t1 = fract(loopT + 0.5);
  float w = abs(t0 * 2.0 - 1.0); // smooth triangle blend 0->1->0
  float n0 = fbm(p - drift * t0 * 2.4);
  float n1 = fbm(p - drift * t1 * 2.4 + vec2(19.3, 31.7));
  return mix(n0, n1, w);
}

float flowRidged(vec2 p, vec2 drift, float loopT) {
  float t0 = fract(loopT);
  float t1 = fract(loopT + 0.5);
  float w = abs(t0 * 2.0 - 1.0);
  float n0 = ridgedFbm(p - drift * t0 * 2.8);
  float n1 = ridgedFbm(p - drift * t1 * 2.8 + vec2(23.1, 11.9));
  return mix(n0, n1, w);
}

// Distance to segment ab + projection factor h in [0..1]
vec2 segDist(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a;
  vec2 ba = b - a;
  float denom = max(dot(ba, ba), 0.0001);
  float h = clamp(dot(pa, ba) / denom, 0.0, 1.0);
  return vec2(length(pa - ba * h), h);
}

// Exact Saber polyline SDF with arc-length parameter s in [0..1]
vec2 evalPathSDF(vec2 p) {
  float bestD = 1e6;
  float bestS = 0.0;
  for (int i = 0; i < MAX_PTS - 1; i++) {
    if (i >= uPointCount - 1) break;
    vec2 res = segDist(p, uPoints[i], uPoints[i + 1]);
    if (res.x < bestD) {
      bestD = res.x;
      bestS = mix(uArcT[i], uArcT[i + 1], res.y);
    }
  }
  if (uClosed == 1 && uPointCount >= 3) {
    vec2 res = segDist(p, uPoints[uPointCount - 1], uPoints[0]);
    if (res.x < bestD) {
      bestD = res.x;
      bestS = mix(uArcT[uPointCount - 1], 1.0, res.y);
    }
  }
  return vec2(bestD, bestS);
}

// Smooth trimming mask for Start Offset / End Offset / Mask Evolution chase
float evalTrimMask(float s) {
  float m = 1.0;
  if (uStartOffset > 0.001 || uEndOffset < 0.999) {
    float span = max(0.001, uEndOffset - uStartOffset);
    float taperW = max(0.008, uTaper * 0.14 * span);
    float leftM = smoothstep(uStartOffset, uStartOffset + taperW, s);
    float rightM = 1.0 - smoothstep(uEndOffset - taperW, uEndOffset, s);
    m *= leftM * rightM;
  }

  if (uEvoEnabled == 1) {
    float len = max(0.06, uEvoLen);
    float behind = uEvoHead - s;
    if (uClosed == 1) {
      behind = mod(behind + 1.0, 1.0);
    } else if (behind < -0.04) {
      return 0.0;
    }
    if (behind > len) {
      return 0.0;
    }
    // Needle tail -> incandescent comet head
    float headFade = smoothstep(-0.04, 0.025, behind);
    float tail = clamp(1.0 - behind / len, 0.0, 1.0);
    float evoM = pow(tail, 0.65 + uTaper * 1.15) * (behind < 0.0 ? headFade : 1.0);
    m *= evoM;
  }
  return clamp(m, 0.0, 1.0);
}

void main() {
  vec2 p = vec2(vUv.x, 1.0 - vUv.y) * uRes;
  vec2 wind = normalize(uWindDir + vec2(0.0, -0.0001));
  vec2 perp = vec2(-wind.y, wind.x);

  float scalePx = max(12.0, uRefScale * 0.14) / max(0.5, uNoiseScale * 0.34);
  vec2 uvNoise = p / scalePx + vec2(uSeed * 0.37, uSeed * 0.71);
  vec2 drift = wind * (1.2 + uWindSpeed * 3.8);

  // Seamless cyclic flicker envelope
  float fWave = sin(uLoopT * TAU * 3.0 + uSeed) * 0.45
              + sin(uLoopT * TAU * 7.0 + uSeed * 2.1) * 0.30
              + cos(uLoopT * TAU * 11.0 - uSeed * 0.7) * 0.25;
  float flickerMul = 1.0 + fWave * uFlicker * 0.28;

  // Evaluate raw SDF & wind-pushed SDF (for rising fire plumes / billowing smoke)
  vec2 rawSdf = evalPathSDF(p);
  float rawD = rawSdf.x;
  float rawS = rawSdf.y;

  // Fast reject far outside maximum halo radius
  float maxReach = (uGlowSpread * uRefScale * 0.48) + uFlameReach * uRefScale * 0.42 + uCoreSize * 12.0 + 36.0;
  if (rawD > maxReach) {
    gl_FragColor = vec4(0.0);
    return;
  }

  float mask = evalTrimMask(rawS);
  float coreW = max(0.6, uCoreSize * (0.85 + 0.15 * flickerMul));
  float glowScale = max(4.0, (0.04 + uGlowSpread * 0.18) * uRefScale);
  float glowExp = mix(1.85, 0.72, uGlowBias);
  float intensity = uGlowIntensity * flickerMul;

  vec3 hdr = vec3(0.0);

  if (uNoiseType == 0) {
    // =====================================================
    // FIRE / HELLFIRE / VIP7 / PURE LIQUID SHADER
    // =====================================================
    float reachPx = max(14.0, uFlameReach * uRefScale * 0.38);

    // 1. Domain-warped organic fire advection along wind vector
    float nWarpA = flowFbm(uvNoise * 0.95, drift, uLoopT);
    float nWarpB = flowFbm(uvNoise * 1.9 + vec2(4.2, -7.1), drift * 1.35, uLoopT);
    vec2 distortVec = (vec2(nWarpA - 0.5, nWarpB - 0.5) * 2.0) * (uDistortion * scalePx * 0.58);

    // Sample closer to path below pixel so flames lick upward along wind!
    vec2 sampleP = p - wind * (reachPx * 0.42 * nWarpA) + distortVec;
    vec2 fireSdf = evalPathSDF(sampleP);
    float fireD = fireSdf.x;
    float fireMask = max(mask, evalTrimMask(fireSdf.y));

    // Detailed billowing rising flame body (true photographic curl turbulence)
    float flameTurb = flowFbm(
      uvNoise * 1.35 + vec2(nWarpB - 0.5, nWarpA - 0.5) * (0.9 + uDistortion * 1.4),
      drift * 1.5,
      uLoopT
    );
    float fineLick = flowFbm(uvNoise * 2.8 + vec2(nWarpA * 1.6), drift * 2.0, uLoopT);
    float tongues = clamp(flameTurb * 0.68 + fineLick * 0.44, 0.0, 1.0);

    // Organic rising height mask
    float flameEnv = exp(-fireD / max(8.0, reachPx * (0.34 + tongues * 0.68)));
    float lickBody = smoothstep(0.32 - uDistortion * 0.14, 0.86, tongues * (0.55 + flameEnv * 1.05)) * flameEnv;
    lickBody *= fireMask;

    // 2. Razor-hot Saber core hugging path with subtle heat distortion
    vec2 coreP = p + distortVec * 0.24;
    vec2 coreSdf = evalPathSDF(coreP);
    float coreD = coreSdf.x;
    float coreMask = evalTrimMask(coreSdf.y);

    float coreGlow = pow(coreW / max(coreD + 0.35, 0.35), 1.55) * coreMask;
    float tightGlow = exp(-coreD / (coreW * 2.6 + 2.5)) * coreMask;
    float wideHalo = pow(glowScale / max(fireD + glowScale * 0.26, 2.0), glowExp * 1.15) * fireMask * 0.52;

    // 3. Physical blackbody HDR color ramp: deep crimson -> blazing orange -> golden yellow -> pure white core
    vec3 deepCol = uGlowColor * vec3(0.68, 0.12, 0.08);
    vec3 midCol = mix(uGlowColor, uCoreColor, 0.42);
    vec3 hotCol = mix(uGlowColor, uCoreColor, 0.85);

    float energy = lickBody * 1.55 + tightGlow * 1.15 + wideHalo * 0.9;
    hdr += deepCol * (wideHalo * 0.95 + smoothstep(0.02, 0.32, energy) * 0.42);
    hdr += uGlowColor * (lickBody * 1.35 + tightGlow * 0.55);
    hdr += midCol * smoothstep(0.28, 0.78, energy) * 1.25;
    hdr += hotCol * (smoothstep(0.62, 1.0, energy) * 0.95 + coreGlow * 0.95);
    hdr += vec3(1.0, 0.99, 0.95) * clamp(coreGlow * 0.85, 0.0, 3.0);

    hdr *= intensity;
  } else if (uNoiseType == 1) {
    // =====================================================
    // ELECTRIC / ARC LIGHTNING SHADER (Path Energizer)
    // =====================================================
    float disp1 = (flowRidged(uvNoise * 1.4, drift * 0.7, uLoopT) - 0.5) * 2.0;
    float disp2 = (flowRidged(uvNoise * 2.7 + vec2(11.4, 5.8), drift * 1.2, uLoopT) - 0.5) * 2.0;

    float amp1 = (0.35 + uDistortion * 1.35) * max(5.0, uCoreSize * 4.5 + uFlameReach * 0.22);
    float dBolt1 = evalPathSDF(p + perp * disp1 * amp1 + wind * disp2 * amp1 * 0.45).x;
    float dBolt2 = evalPathSDF(p - perp * disp2 * amp1 * 0.85 + wind * disp1 * amp1 * 0.5).x;

    float core1 = pow(coreW / max(dBolt1 + 0.35, 0.35), 1.65) * mask;
    float core2 = pow((coreW * 0.72) / max(dBolt2 + 0.4, 0.4), 1.85) * mask * 0.78;
    float halo1 = pow(glowScale / max(dBolt1 + glowScale * 0.22, 2.0), glowExp * 1.25) * mask * 0.65;
    float halo2 = pow(glowScale * 0.75 / max(dBolt2 + glowScale * 0.25, 2.0), glowExp * 1.35) * mask * 0.35;

    hdr += uGlowColor * (halo1 + halo2) * 1.35;
    hdr += mix(uGlowColor, uCoreColor, 0.58) * (core1 + core2) * 0.82;
    hdr += uCoreColor * (core1 + core2 * 0.7) * 1.1;
    hdr *= intensity;
  } else if (uNoiseType == 2) {
    // =====================================================
    // PLASMA / GOLDEN ENERGY RIBBON SHADER
    // =====================================================
    float nA = flowFbm(uvNoise * 1.25, drift, uLoopT);
    float nB = flowRidged(uvNoise * 2.0 + vec2(nA * 1.4), drift * 1.2, uLoopT);
    vec2 shift = (vec2(nA - 0.5, nB - 0.5) * 2.0) * (uDistortion * scalePx * 0.36);
    vec2 pSdf = evalPathSDF(p + shift);
    float pMask = evalTrimMask(pSdf.y);

    float coreMain = pow(coreW / max(rawD + 0.3, 0.3), 1.5) * mask;
    float vein = pow((coreW * 0.9) / max(pSdf.x + 0.6, 0.6), 1.35) * pMask * (0.45 + 0.7 * nB);
    float halo = pow(glowScale / max(rawD + glowScale * 0.24, 2.0), glowExp * 1.1) * mask * 0.62;
    float pHalo = exp(-pSdf.x / (glowScale * 0.65)) * pMask * (0.28 + 0.48 * nA);

    hdr += uGlowColor * (halo + pHalo) * 1.28;
    hdr += mix(uGlowColor, uCoreColor, 0.52) * vein * 0.95;
    hdr += uCoreColor * (coreMain * 1.05 + vein * 0.35);
    hdr *= intensity;
  } else if (uNoiseType == 4) {
    // =====================================================
    // SMOKE / GHOST VAPOR SHADER
    // =====================================================
    float reachPx = max(18.0, uFlameReach * uRefScale * 0.44);
    float nW = flowFbm(uvNoise * 0.85, drift * 0.85, uLoopT);
    vec2 sP = p - wind * (reachPx * 0.52 * nW) + (vec2(nW - 0.5, flowFbm(uvNoise + 3.1, drift, uLoopT) - 0.5)) * (uDistortion * scalePx * 0.72);
    vec2 sSdf = evalPathSDF(sP);
    float sMask = max(mask, evalTrimMask(sSdf.y));

    float billow = flowFbm(uvNoise * 1.5 + vec2(nW * 1.5), drift * 1.15, uLoopT);
    float vaporEnv = exp(-sSdf.x / max(10.0, reachPx * (0.48 + billow * 0.72)));
    float plume = smoothstep(0.18, 0.88, billow * (0.45 + vaporEnv * 1.15)) * vaporEnv * sMask;

    float coreSoft = exp(-rawD / (coreW * 2.8 + 3.5)) * mask;
    float halo = pow(glowScale * 1.1 / max(sSdf.x + glowScale * 0.36, 3.0), glowExp) * sMask * 0.45;

    hdr += uGlowColor * (plume * 1.35 + halo * 0.85);
    hdr += mix(uGlowColor, uCoreColor, 0.65) * (coreSoft * 1.15 + smoothstep(0.55, 0.98, plume) * 0.65);
    hdr *= intensity;
  } else {
    // =====================================================
    // NEON / CLASSIC SABER LASER BEAM
    // =====================================================
    float wobble = (flowFbm(uvNoise * 1.6, drift * 0.4, uLoopT) - 0.5) * uDistortion * 10.0;
    float d = max(0.0, rawD + wobble * 0.35);

    float core = pow(coreW / max(d + 0.32, 0.32), 1.62) * mask;
    float h1 = exp(-d / (coreW * 3.0 + 3.0)) * mask * 0.78;
    float h2 = exp(-d / (glowScale * 0.55)) * mask * 0.46;
    float h3 = pow(glowScale / max(d + glowScale * 0.3, 3.0), glowExp) * mask * 0.34;

    // Subtle shimmer pulse racing along beam
    float shimmer = 0.92 + 0.08 * sin(rawS * TAU * 4.0 - uLoopT * TAU * 2.0 + uSeed);
    hdr += uGlowColor * (h1 + h2 + h3) * shimmer * 1.25;
    hdr += uCoreColor * core * 1.15;
    hdr *= intensity;
  }

  // Photographic HDR exponential tonemap -> blazing white cores with rich colored halos!
  vec3 col = vec3(1.0) - exp(-max(hdr, vec3(0.0)) * uExposure);
  float a = clamp(max(max(col.r, col.g), col.b), 0.0, 1.0);
  // Output premultiplied RGBA cleanly so transparent PNG / SVGA frames have zero dark fringes
  gl_FragColor = vec4(col, a);
}
`;

interface GlResources {
  canvas: HTMLCanvasElement;
  gl: WebGLRenderingContext;
  program: WebGLProgram;
  uniforms: Record<string, WebGLUniformLocation | null>;
}

let glRes: GlResources | null = null;
let glFailed = false;

function compileShader(gl: WebGLRenderingContext, type: number, src: string): WebGLShader | null {
  const sh = gl.createShader(type);
  if (!sh) return null;
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    gl.deleteShader(sh);
    return null;
  }
  return sh;
}

function getGlResources(): GlResources | null {
  if (glFailed || typeof document === 'undefined') return null;
  if (glRes && !glRes.gl.isContextLost()) return glRes;

  try {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      glRes = null;
    });

    const gl =
      (canvas.getContext('webgl', {
        alpha: true,
        premultipliedAlpha: true,
        antialias: true,
        depth: false,
        stencil: false,
        powerPreference: 'high-performance',
      }) as WebGLRenderingContext | null) ??
      (canvas.getContext('experimental-webgl', {
        alpha: true,
        premultipliedAlpha: true,
      }) as WebGLRenderingContext | null);

    if (!gl) {
      glFailed = true;
      return null;
    }

    const vs = compileShader(gl, gl.VERTEX_SHADER, VERT_SRC);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
    if (!vs || !fs) {
      glFailed = true;
      return null;
    }

    const program = gl.createProgram();
    if (!program) {
      glFailed = true;
      return null;
    }
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      glFailed = true;
      return null;
    }
    gl.useProgram(program);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );
    const aPos = gl.getAttribLocation(program, 'aPos');
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    const uniformNames = [
      'uRes',
      'uPoints[0]',
      'uArcT[0]',
      'uPointCount',
      'uClosed',
      'uNoiseType',
      'uGlowColor',
      'uCoreColor',
      'uCoreSize',
      'uGlowIntensity',
      'uGlowSpread',
      'uGlowBias',
      'uDistortion',
      'uNoiseScale',
      'uFlameReach',
      'uFlicker',
      'uWindSpeed',
      'uWindDir',
      'uStartOffset',
      'uEndOffset',
      'uEvoEnabled',
      'uEvoHead',
      'uEvoLen',
      'uTaper',
      'uExposure',
      'uLoopT',
      'uSeed',
      'uRefScale',
    ];
    const uniforms: Record<string, WebGLUniformLocation | null> = {};
    for (const name of uniformNames) {
      uniforms[name] = gl.getUniformLocation(program, name);
    }

    glRes = { canvas, gl, program, uniforms };
    return glRes;
  } catch {
    glFailed = true;
    return null;
  }
}

const NOISE_TYPE_INDEX: Record<SaberNoiseType, number> = {
  fire: 0,
  electric: 1,
  plasma: 2,
  neon: 3,
  smoke: 4,
};

export interface SaberRenderParams {
  ctx: CanvasRenderingContext2D;
  samples: Array<{ point: Point2D; normal: Point2D; distance: number; t: number }>;
  totalLength: number;
  closed: boolean;
  pathOffset: number;
  speed: number;
  additiveGlow: boolean;
  seed: number;
  refSize: number;
  saber: SaberPathConfig;
  loopProgress: number;
  durationSec: number;
}

/**
 * Renders a single path using the real-time WebGL GLSL Saber / Path Energizer shader engine.
 * Returns true if WebGL rendered cleanly, false if caller should fall back to Canvas2D.
 */
export function renderSaberPathWebGL(params: SaberRenderParams): boolean {
  const res = getGlResources();
  if (!res) return false;

  const {
    ctx,
    samples,
    closed,
    pathOffset,
    speed,
    additiveGlow,
    seed,
    refSize,
    saber,
    loopProgress,
    durationSec,
  } = params;
  if (samples.length < 2) return false;

  // Evenly resample curve into <= 64 crisp polyline nodes with exact arc-length t
  const targetCount = Math.min(MAX_POINTS, Math.max(2, Math.min(samples.length, 48)));
  const ptsBuf = new Float32Array(MAX_POINTS * 2);
  const arcBuf = new Float32Array(MAX_POINTS);
  const rawPts: Array<{ x: number; y: number; t: number }> = [];

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (let i = 0; i < targetCount; i++) {
    const idx =
      targetCount === samples.length
        ? i
        : Math.min(samples.length - 1, Math.round((i / (targetCount - (closed ? 0 : 1))) * (samples.length - 1)));
    const sm = samples[idx];
    const x = sm.point.x + sm.normal.x * pathOffset;
    const y = sm.point.y + sm.normal.y * pathOffset;
    const t = closed ? i / targetCount : sm.t;
    rawPts.push({ x, y, t });
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }

  // Generous shader bounding padding so wide glows & rising flame tongues never clip
  const reachPad = (saber.flameReach / 100) * refSize * 0.48;
  const glowPad = saber.glowSpread * refSize * 0.42;
  const pad = Math.max(38, Math.ceil(reachPad + glowPad + saber.coreSize * 8));
  const bbMinX = minX - pad;
  const bbMinY = minY - pad;
  const bbW = Math.max(16, maxX - minX + pad * 2);
  const bbH = Math.max(16, maxY - minY + pad * 2);

  // Render at crisp native resolution (capped smoothly at 640px max side for fast 60fps & SVGA export)
  const renderScale = Math.min(1.0, 640 / Math.max(bbW, bbH));
  const glW = Math.max(32, Math.ceil(bbW * renderScale));
  const glH = Math.max(32, Math.ceil(bbH * renderScale));

  const { canvas, gl, program, uniforms } = res;
  if (canvas.width !== glW || canvas.height !== glH) {
    canvas.width = glW;
    canvas.height = glH;
  }

  for (let i = 0; i < rawPts.length; i++) {
    ptsBuf[i * 2] = (rawPts[i].x - bbMinX) * renderScale;
    ptsBuf[i * 2 + 1] = (rawPts[i].y - bbMinY) * renderScale;
    arcBuf[i] = rawPts[i].t;
  }

  const windRad = ((saber.windDirection - 90) * Math.PI) / 180;
  const cycles = Math.max(1, Math.round(durationSec * Math.max(0.25, speed)));
  const loopT = loopProgress * cycles;
  const evoCycles = Math.max(1, Math.round(durationSec * Math.max(0.25, saber.evolutionSpeed)));
  const evoHead = (loopProgress * evoCycles + ((seed * 0.17) % 1)) % 1;

  const glowRgb = hexToVec3(saber.glowColor);
  const coreRgb = hexToVec3(saber.coreColor);

  gl.viewport(0, 0, glW, glH);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.useProgram(program);

  gl.uniform2f(uniforms['uRes'], glW, glH);
  gl.uniform2fv(uniforms['uPoints[0]'], ptsBuf);
  gl.uniform1fv(uniforms['uArcT[0]'], arcBuf);
  gl.uniform1i(uniforms['uPointCount'], rawPts.length);
  gl.uniform1i(uniforms['uClosed'], closed ? 1 : 0);
  gl.uniform1i(uniforms['uNoiseType'], NOISE_TYPE_INDEX[saber.noiseType] ?? 0);

  gl.uniform3f(uniforms['uGlowColor'], glowRgb[0], glowRgb[1], glowRgb[2]);
  gl.uniform3f(uniforms['uCoreColor'], coreRgb[0], coreRgb[1], coreRgb[2]);
  gl.uniform1f(uniforms['uCoreSize'], Math.max(0.5, saber.coreSize * renderScale));
  gl.uniform1f(uniforms['uGlowIntensity'], Math.max(0.05, saber.glowIntensity / 100));
  gl.uniform1f(uniforms['uGlowSpread'], Math.max(0.05, saber.glowSpread));
  gl.uniform1f(uniforms['uGlowBias'], Math.max(0.05, saber.glowBias));
  gl.uniform1f(uniforms['uDistortion'], Math.max(0, saber.distortion / 100));
  gl.uniform1f(uniforms['uNoiseScale'], Math.max(0.6, saber.noiseScale));
  gl.uniform1f(uniforms['uFlameReach'], Math.max(0, saber.flameReach / 100));
  gl.uniform1f(uniforms['uFlicker'], Math.max(0, saber.flickerIntensity / 100));
  gl.uniform1f(uniforms['uWindSpeed'], Math.max(0, saber.windSpeed / 100));
  gl.uniform2f(uniforms['uWindDir'], Math.cos(windRad), Math.sin(windRad));
  gl.uniform1f(uniforms['uStartOffset'], Math.max(0, Math.min(1, saber.startOffset / 100)));
  gl.uniform1f(uniforms['uEndOffset'], Math.max(0, Math.min(1, saber.endOffset / 100)));
  gl.uniform1i(uniforms['uEvoEnabled'], saber.evolutionEnabled ? 1 : 0);
  gl.uniform1f(uniforms['uEvoHead'], evoHead);
  gl.uniform1f(uniforms['uEvoLen'], Math.max(0.06, saber.evolutionLength / 100));
  gl.uniform1f(uniforms['uTaper'], Math.max(0, Math.min(1, saber.taperEnds / 100)));
  gl.uniform1f(uniforms['uExposure'], Math.max(0.4, saber.exposure));
  gl.uniform1f(uniforms['uLoopT'], loopT);
  gl.uniform1f(uniforms['uSeed'], seed);
  gl.uniform1f(uniforms['uRefScale'], refSize * renderScale);

  gl.drawArrays(gl.TRIANGLES, 0, 6);

  ctx.save();
  ctx.globalCompositeOperation = additiveGlow ? 'screen' : 'source-over';
  const prevSmooth = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(canvas, 0, 0, glW, glH, bbMinX, bbMinY, bbW, bbH);
  ctx.imageSmoothingEnabled = prevSmooth;
  ctx.restore();

  return true;
}
