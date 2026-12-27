import {
  detectBorderBackgroundPalette,
  detectAndRemoveBackgroundSmart,
} from './smartSetCutter';

export interface ChromaKeyConfig {
  enabled: boolean;
  keyColor: string;         // Hex color e.g. '#00ff00', '#0047bb', '#00ffff', '#ff00ff', '#ff0000', '#000000'
  similarity: number;       // 1 - 100 (default 42)
  smoothness: number;       // 0 - 50  (default 14)
  spillSuppression: number; // 0 - 100 (default 65)
  edgeChoke: number;        // 0 - 10  (default 1)
  decontaminate?: number;   // 0 - 100 (default 88) - Foreground color unmixing / anti-halo recovery
  applyToLayers: boolean;   // Apply directly to SVGA/Lottie image layers as well as stage
}

export const INITIAL_CHROMA_KEY: ChromaKeyConfig = {
  enabled: false,
  keyColor: '#00ff00',
  similarity: 42,
  smoothness: 14,
  spillSuppression: 65,
  edgeChoke: 1,
  decontaminate: 88,
  applyToLayers: true,
};

export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

// Precomputed 8-bit sRGB <-> Linear lookup for fast OKLab conversion inside tight pixel loops
const SRGB_TO_LINEAR = new Float32Array(256);
for (let i = 0; i < 256; i++) {
  const c = i / 255;
  SRGB_TO_LINEAR[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function linearToSrgb8(lin: number): number {
  const c = lin <= 0 ? 0 : lin >= 1 ? 1 : lin;
  const s = c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
  const v = Math.round(s * 255);
  return v < 0 ? 0 : v > 255 ? 255 : v;
}

/**
 * Parses a hex color string (#RRGGBB or #RGB) into RGB (0..255).
 * Defaults to pure green (#00ff00) if invalid.
 */
export function parseHexColor(hex: string): RgbColor {
  const clean = (hex || '').trim().replace(/^#/, '');
  if (/^[0-9a-f]{3}$/i.test(clean)) {
    return {
      r: parseInt(clean[0] + clean[0], 16),
      g: parseInt(clean[1] + clean[1], 16),
      b: parseInt(clean[2] + clean[2], 16),
    };
  }
  if (/^[0-9a-f]{6}$/i.test(clean)) {
    return {
      r: parseInt(clean.slice(0, 2), 16),
      g: parseInt(clean.slice(2, 4), 16),
      b: parseInt(clean.slice(4, 6), 16),
    };
  }
  return { r: 0, g: 255, b: 0 };
}

/**
 * Converts RGB (0..255) to hex (#rrggbb).
 */
export function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((x) => x.toString(16).padStart(2, '0'))
      .join('')
  );
}

/**
 * Converts RGB (0..255) to YCbCr components.
 */
export function rgbToYCbCr(r: number, g: number, b: number): { y: number; cb: number; cr: number } {
  const y = 0.299 * r + 0.587 * g + 0.114 * b;
  const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
  const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
  return { y, cb, cr };
}

/**
 * Converts sRGB (0..255) to perceptual OKLab (L in [0..1], a & b in approx [-0.4..0.4]).
 */
export function rgbToOklab(r: number, g: number, b: number): { L: number; a: number; b: number } {
  const lr = SRGB_TO_LINEAR[r < 0 ? 0 : r > 255 ? 255 : r | 0];
  const lg = SRGB_TO_LINEAR[g < 0 ? 0 : g > 255 ? 255 : g | 0];
  const lb = SRGB_TO_LINEAR[b < 0 ? 0 : b > 255 ? 255 : b | 0];

  const l = 0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb;
  const m = 0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb;
  const s = 0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb;

  const l_ = Math.cbrt(l);
  const m_ = Math.cbrt(m);
  const s_ = Math.cbrt(s);

  return {
    L: 0.2104542553 * l_ + 0.7936177850 * m_ - 0.0040720468 * s_,
    a: 1.9779984951 * l_ - 2.4285922050 * m_ + 0.4505937099 * s_,
    b: 0.0259040371 * l_ + 0.7827717662 * m_ - 0.8086757660 * s_,
  };
}

/**
 * Converts perceptual OKLab (L, a, b) back to clamped sRGB (0..255).
 */
export function oklabToRgb(L: number, a: number, b: number): RgbColor {
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.2914855480 * b;

  const l = l_ * l_ * l_;
  const m = m_ * m_ * m_;
  const s = s_ * s_ * s_;

  const lr = 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
  const lg = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
  const lb = -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s;

  return {
    r: linearToSrgb8(lr),
    g: linearToSrgb8(lg),
    b: linearToSrgb8(lb),
  };
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge1 <= edge0) return x >= edge1 ? 1 : 0;
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Automatically detects the dominant chroma or background key color
 * from an RGBA pixel buffer of dimensions (width, height).
 * Supports ALL backdrop colors: Green, Blue, Red, Cyan, Magenta, Purple, Black, White, Checkerboard.
 */
export function autoDetectChromaKeyColor(
  rgba: Uint8Array | Uint8ClampedArray,
  width: number,
  height: number
): string {
  if (!rgba || width <= 0 || height <= 0 || rgba.length < width * height * 4) {
    return '#00ff00';
  }

  // 1. Cluster border & corner opaque pixels by hue/color similarity (supports ANY backdrop color!)
  interface Cluster {
    r: number;
    g: number;
    b: number;
    count: number;
    satScore: number;
  }
  const clusters: Cluster[] = [];
  let borderOpaqueCount = 0;

  const pushSample = (x: number, y: number) => {
    const idx = (y * width + x) * 4;
    const a = rgba[idx + 3];
    if (a < 128) return;
    borderOpaqueCount++;
    const r = rgba[idx];
    const g = rgba[idx + 1];
    const b = rgba[idx + 2];
    const sat = Math.max(r, g, b) - Math.min(r, g, b);

    for (let i = 0; i < clusters.length; i++) {
      const c = clusters[i];
      const cr = c.r / c.count;
      const cg = c.g / c.count;
      const cb = c.b / c.count;
      const d = Math.hypot(r - cr, g - cg, b - cb);
      if (d <= 28) {
        c.r += r;
        c.g += g;
        c.b += b;
        c.count++;
        c.satScore += sat;
        return;
      }
    }
    clusters.push({ r, g, b, count: 1, satScore: sat });
  };

  const stepX = Math.max(1, Math.floor(width / 40));
  const stepY = Math.max(1, Math.floor(height / 40));
  for (let x = 0; x < width; x += stepX) {
    pushSample(x, 0);
    pushSample(x, height - 1);
  }
  for (let y = 0; y < height; y += stepY) {
    pushSample(0, y);
    pushSample(width - 1, y);
  }

  // Fallback to sparse interior grid if borders are completely transparent
  if (borderOpaqueCount < 4) {
    for (let y = 0; y < height; y += stepY * 2) {
      for (let x = 0; x < width; x += stepX * 2) {
        pushSample(x, y);
      }
    }
  }

  const borderPal = detectBorderBackgroundPalette(rgba, width, height);
  if (borderPal.isCheckerboard) {
    return '#ffffff';
  }

  if (clusters.length > 0) {
    // Score clusters by frequency, slightly boosting saturated chroma screens when tied
    clusters.sort((a, b) => {
      const scoreA = a.count * (1 + (a.satScore / Math.max(1, a.count)) / 650);
      const scoreB = b.count * (1 + (b.satScore / Math.max(1, b.count)) / 650);
      return scoreB - scoreA;
    });
    const best = clusters[0];
    return rgbToHex(best.r / best.count, best.g / best.count, best.b / best.count);
  }

  if (borderPal.primaryColors.length > 0) {
    const c0 = borderPal.primaryColors[0];
    return rgbToHex(c0.r, c0.g, c0.b);
  }

  return '#00ff00';
}

/**
 * Applies studio-grade perceptual OKLab Chroma Key removal, 3x3 matte refinement,
 * universal multi-hue Spill Suppression, and Foreground Color Decontamination (unmixing)
 * in-place to an RGBA buffer.
 * Supports ANY chroma color (Green, Blue, Red, Cyan, Magenta, Purple, Yellow, Black, White, Custom)
 * while protecting gold, fire glow, skin tones, and semi-transparent effects.
 */
export function applyChromaKeyToRgbaBuffer(
  rgba: Uint8Array | Uint8ClampedArray,
  width: number,
  height: number,
  config: ChromaKeyConfig
): number {
  if (!config || !config.enabled || !rgba || width <= 0 || height <= 0) {
    return 0;
  }

  const keyRgb = parseHexColor(config.keyColor);
  const keyOklab = rgbToOklab(keyRgb.r, keyRgb.g, keyRgb.b);
  const kL = keyOklab.L;
  const ka = keyOklab.a;
  const kb = keyOklab.b;
  const kC = Math.hypot(ka, kb);

  const isDarkKey = kC < 0.042 && kL < 0.28;
  const isLightNeutralKey = kC < 0.042 && kL >= 0.72;
  const isNeutralGrayKey = kC < 0.042 && !isDarkKey && !isLightNeutralKey;
  const isChromaticKey = !isDarkKey && !isLightNeutralKey && !isNeutralGrayKey;

  const similarity = Math.max(1, Math.min(100, Number(config.similarity) || 42));
  const smoothness = Math.max(0, Math.min(50, Number(config.smoothness) ?? 14));
  const spillRatio = Math.max(0, Math.min(100, Number(config.spillSuppression) ?? 65)) / 100;
  const choke = Math.max(0, Math.min(10, Number(config.edgeChoke) ?? 1));
  const decontamRatio = Math.max(0, Math.min(100, Number(config.decontaminate ?? 88))) / 100;

  const borderPal = detectBorderBackgroundPalette(rgba, width, height);
  if (borderPal.isCheckerboard) {
    const smartRes = detectAndRemoveBackgroundSmart(rgba, width, height, {
      similarity,
      smoothness,
    });
    if (smartRes.modifiedPixels > 0) {
      if (choke > 0 && width >= 3 && height >= 3) {
        refineEdgeMatteInPlace(rgba, width, height, choke);
      }
      if (decontamRatio > 0) {
        decontaminateEdgesInPlace(rgba, width, height, 240, 240, 240, decontamRatio, false);
      }
      return smartRes.modifiedPixels;
    }
  }

  const keyR = keyRgb.r;
  const keyG = keyRgb.g;
  const keyB = keyRgb.b;

  // Unit hue direction in OKLab (a, b) chroma plane for universal multi-color keying & spill neutralization
  const invKC = kC > 1e-6 ? 1 / kC : 0;
  const ua = ka * invKC;
  const ub = kb * invKC;

  // Calibrated perceptual cutoff scale (0..150)
  const baseThresh = (similarity / 100) * 112;
  const rampSpan = Math.max(1.5, (smoothness / 50) * 52);
  const cutoffInner = Math.max(2, baseThresh);
  const cutoffOuter = cutoffInner + rampSpan;
  const invRampSpan = 1 / (cutoffOuter - cutoffInner);
  const alphaFloor = Math.round(choke * 5.5);

  const pixelCount = width * height;
  const origAlphas = new Uint8Array(pixelCount);
  const nextAlphas = new Uint8Array(pixelCount);

  // Pass 1: Perceptual OKLab Matte Generation (supports ANY chroma or achromatic backdrop)
  for (let p = 0; p < pixelCount; p++) {
    const i = p * 4;
    const origA = rgba[i + 3];
    origAlphas[p] = origA;
    if (origA === 0) {
      nextAlphas[p] = 0;
      continue;
    }

    const r = rgba[i];
    const g = rgba[i + 1];
    const b = rgba[i + 2];

    const lr = SRGB_TO_LINEAR[r];
    const lg = SRGB_TO_LINEAR[g];
    const lb = SRGB_TO_LINEAR[b];
    const l_ = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
    const m_ = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
    const s_ = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);

    const pL = 0.2104542553 * l_ + 0.7936177850 * m_ - 0.0040720468 * s_;
    const pa = 1.9779984951 * l_ - 2.4285922050 * m_ + 0.4505937099 * s_;
    const pb = 0.0259040371 * l_ + 0.7827717662 * m_ - 0.8086757660 * s_;

    let effectiveDist = 999;

    if (isChromaticKey) {
      const pC = Math.hypot(pa, pb);
      const proj = pa * ua + pb * ub;
      const perp = Math.abs(-pa * ub + pb * ua);
      const cosTheta = pC > 1e-5 ? proj / pC : 0;

      // Orthogonal hue deviation is penalized strongly; same-hue shadow/highlight variation stays tight
      const hueError = perp * 680;
      const satFloor = kC * 0.50;
      const satDiff =
        (proj < satFloor ? (satFloor - proj) * 420 : 0) +
        Math.abs(proj - kC) * 85;
      const lumaDiff = Math.abs(pL - kL) * 20;
      const anglePenalty = cosTheta < 1 ? (1 - cosTheta) * 260 : 0;
      const neutralFloor = Math.min(0.08, kC * 0.42);
      const neutralGuard = pC < neutralFloor ? ((neutralFloor - pC) / Math.max(0.01, neutralFloor)) * 55 : 0;

      effectiveDist = hueError + satDiff + lumaDiff + anglePenalty + neutralGuard;
    } else if (isDarkKey) {
      const pC = Math.hypot(pa, pb);
      const dL = Math.max(0, pL - kL);
      // Black screen keying: pure dark neutral pixels key out cleanly while colorful dark glows survive
      effectiveDist = dL * 135 + pC * 195;
    } else if (isLightNeutralKey) {
      const pC = Math.hypot(pa, pb);
      const dL = Math.max(0, kL - pL);
      // White/light screen keying: bright low-saturation backdrop keys cleanly without eating colorful items
      effectiveDist = dL * 145 + pC * 235;
    } else {
      // Mid-tone neutral gray screen
      const pC = Math.hypot(pa, pb);
      const dL = Math.abs(pL - kL);
      effectiveDist = dL * 125 + pC * 215;
    }

    let alphaFactor = 1;
    if (effectiveDist <= cutoffInner) {
      alphaFactor = 0;
    } else if (effectiveDist < cutoffOuter) {
      const t = (effectiveDist - cutoffInner) * invRampSpan;
      alphaFactor = t * t * (3 - 2 * t);
    }

    let nextAlpha = Math.round(origA * alphaFactor);
    if (nextAlpha <= alphaFloor) {
      nextAlpha = 0;
    }
    nextAlphas[p] = nextAlpha;
  }

  // Pass 2: Spatial 3x3 Matte Refinement (cleans isolated fringe dots & smooths edge choke)
  if (width >= 3 && height >= 3) {
    refineMatteArrayInPlace(nextAlphas, width, height, choke);
  }

  let modifiedCount = 0;
  for (let p = 0; p < pixelCount; p++) {
    const i = p * 4;
    const origA = origAlphas[p];
    const nextA = nextAlphas[p];
    if (nextA !== origA) {
      rgba[i + 3] = nextA;
      modifiedCount++;
    }
  }

  // Pass 3A: Foreground Edge Color Decontamination (unmixes keyColor from semi-transparent / halo pixels)
  if (decontamRatio > 0) {
    modifiedCount += decontaminateEdgesInPlace(
      rgba,
      width,
      height,
      keyR,
      keyG,
      keyB,
      decontamRatio,
      isChromaticKey,
      ua,
      ub,
      isDarkKey
    );
  }

  // Pass 3B: Universal Multi-Hue Spill Suppression in perceptual OKLab
  if (spillRatio > 0 && isChromaticKey) {
    for (let p = 0; p < pixelCount; p++) {
      const i = p * 4;
      const aVal = rgba[i + 3];
      if (aVal === 0) continue;

      const r = rgba[i];
      const g = rgba[i + 1];
      const b = rgba[i + 2];

      const lr = SRGB_TO_LINEAR[r];
      const lg = SRGB_TO_LINEAR[g];
      const lb = SRGB_TO_LINEAR[b];
      const l_ = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
      const m_ = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
      const s_ = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);

      const pL = 0.2104542553 * l_ + 0.7936177850 * m_ - 0.0040720468 * s_;
      const pa = 1.9779984951 * l_ - 2.4285922050 * m_ + 0.4505937099 * s_;
      const pb = 0.0259040371 * l_ + 0.7827717662 * m_ - 0.8086757660 * s_;

      const pC = Math.hypot(pa, pb);
      const proj = pa * ua + pb * ub;
      const cosTheta = pC > 1e-5 ? proj / pC : 0;

      // Protect opposite & distant warm hues (e.g. Royal Gold cosTheta ~ 0.46 vs Green) when opaque
      const minCos = aVal < 235 ? 0.24 : 0.68;
      if (proj > 0.008 && cosTheta > minCos) {
        const coneWeight = smoothstep(minCos, 0.84, cosTheta);
        const removeFrac = Math.min(0.98, spillRatio * coneWeight);
        const removedProj = proj * removeFrac;

        const nextPa = pa - removedProj * ua;
        const nextPb = pb - removedProj * ub;
        // Compensate additive backdrop bounce luminance so neutral despilled edges stay crisp
        const nextPL = Math.max(0, pL - removedProj * 0.62);

        const out = oklabToRgb(nextPL, nextPa, nextPb);
        if (out.r !== r || out.g !== g || out.b !== b) {
          rgba[i] = out.r;
          rgba[i + 1] = out.g;
          rgba[i + 2] = out.b;
          if (aVal === origAlphas[p]) {
            modifiedCount++;
          }
        }
      }
    }
  }

  return modifiedCount;
}

function refineMatteArrayInPlace(
  alphas: Uint8Array,
  width: number,
  height: number,
  choke: number
): void {
  const snapshot = alphas.slice();
  const chokeStrength = Math.min(1, choke / 6.5);

  for (let y = 1; y < height - 1; y++) {
    const row = y * width;
    for (let x = 1; x < width - 1; x++) {
      const p = row + x;
      const a = snapshot[p];
      if (a === 0) continue;

      let zeroCount = 0;
      let minN = 255;
      let sumN = 0;

      for (let dy = -1; dy <= 1; dy++) {
        const nRow = (y + dy) * width;
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          const na = snapshot[nRow + x + dx];
          if (na === 0) zeroCount++;
          if (na < minN) minN = na;
          sumN += na;
        }
      }

      // Remove isolated 1-pixel key specks surrounded almost entirely by background
      if (zeroCount >= 7 && a < 185) {
        alphas[p] = 0;
        continue;
      }

      if (choke > 0 && minN < 210) {
        const avgN = sumN / 8;
        const target = Math.min(a, Math.round(minN * 0.55 + avgN * 0.45));
        const eroded = Math.round(a * (1 - chokeStrength * 0.68) + target * (chokeStrength * 0.68));
        alphas[p] = eroded <= 8 ? 0 : eroded;
      }
    }
  }
}

function refineEdgeMatteInPlace(
  rgba: Uint8Array | Uint8ClampedArray,
  width: number,
  height: number,
  choke: number
): void {
  const total = width * height;
  const alphas = new Uint8Array(total);
  for (let p = 0; p < total; p++) alphas[p] = rgba[p * 4 + 3];
  refineMatteArrayInPlace(alphas, width, height, choke);
  for (let p = 0; p < total; p++) rgba[p * 4 + 3] = alphas[p];
}

function decontaminateEdgesInPlace(
  rgba: Uint8Array | Uint8ClampedArray,
  width: number,
  height: number,
  keyR: number,
  keyG: number,
  keyB: number,
  strength: number,
  isChromaticKey: boolean,
  ua = 0,
  ub = 0,
  isDarkKey = false
): number {
  const total = width * height;
  let count = 0;

  // Snapshot alpha so edge adjacency checks stay clean
  const alphas = new Uint8Array(total);
  for (let p = 0; p < total; p++) alphas[p] = rgba[p * 4 + 3];

  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) {
      const p = row + x;
      const a = alphas[p];
      if (a === 0 || a >= 252) continue;

      const i = p * 4;
      const r = rgba[i];
      const g = rgba[i + 1];
      const b = rgba[i + 2];

      const aNorm = a / 255;
      const bgMix = Math.min(0.86, 1 - aNorm);
      if (bgMix <= 0.02) continue;

      if (isDarkKey) {
        // Recover true brightness of glowing embers/fireworks blended over black
        const boost = 1 / Math.max(0.28, aNorm);
        const factor = 1 + (boost - 1) * strength * 0.72;
        const nr = Math.min(255, Math.round(r * factor));
        const ng = Math.min(255, Math.round(g * factor));
        const nb = Math.min(255, Math.round(b * factor));
        if (nr !== r || ng !== g || nb !== b) {
          rgba[i] = nr;
          rgba[i + 1] = ng;
          rgba[i + 2] = nb;
          count++;
        }
        continue;
      }

      if (isChromaticKey) {
        // Only unmix key color when pixel exhibits positive residue toward key hue
        const ok = rgbToOklab(r, g, b);
        const proj = ok.a * ua + ok.b * ub;
        if (proj <= 0.005) continue;
      }

      const fgDenom = Math.max(0.2, 1 - bgMix);
      const unmixR = Math.max(0, Math.min(255, (r - keyR * bgMix) / fgDenom));
      const unmixG = Math.max(0, Math.min(255, (g - keyG * bgMix) / fgDenom));
      const unmixB = Math.max(0, Math.min(255, (b - keyB * bgMix) / fgDenom));

      const blend = strength * Math.min(1, bgMix * 1.45);
      const nr = Math.round(r + (unmixR - r) * blend);
      const ng = Math.round(g + (unmixG - g) * blend);
      const nb = Math.round(b + (unmixB - b) * blend);

      if (nr !== r || ng !== g || nb !== b) {
        rgba[i] = nr;
        rgba[i + 1] = ng;
        rgba[i + 2] = nb;
        count++;
      }
    }
  }

  return count;
}

/**
 * Applies Chroma Key removal in-place to a 2D canvas context of dimensions (W, H).
 */
export function applyChromaKeyToContext(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  config: ChromaKeyConfig
): void {
  if (!ctx || !config || !config.enabled || W <= 0 || H <= 0) return;
  const w = Math.max(1, Math.round(W));
  const h = Math.max(1, Math.round(H));
  try {
    const imgData = ctx.getImageData(0, 0, w, h);
    const changed = applyChromaKeyToRgbaBuffer(imgData.data, w, h, config);
    if (changed > 0) {
      ctx.putImageData(imgData, 0, 0);
    }
  } catch (_) {}
}
