import { decodeSvgaBinary } from './svgaDecoder';

export type AutoKeyMode = 'auto' | 'luma-fire' | 'chroma' | 'none';
export type DetectedBgKind = 'transparent' | 'black-fire' | 'white' | 'green' | 'blue' | 'color';

export interface RawVfxFrame {
  width: number;
  height: number;
  rgba: Uint8ClampedArray;
}

export interface BackgroundAnalysis {
  kind: DetectedBgKind;
  recommendedMode: Exclude<AutoKeyMode, 'auto'>;
  bgColor: [number, number, number];
  bgHex: string;
  transparentRatio: number;
  suggestedTolerance: number;
  suggestedSoftness: number;
}

export interface KeyingOptions {
  mode: AutoKeyMode;
  tolerance: number; // 0..100
  softness: number; // 0..100
  despill: boolean;
  autoCrop: boolean;
  customBgColor?: [number, number, number];
}

export interface ProcessedVfxResult {
  name: string;
  sourceFormat: string;
  frameCount: number;
  width: number;
  height: number;
  frames: string[]; // transparent PNG data URLs
  analysis: BackgroundAnalysis;
}

function clampByte(v: number): number {
  return v <= 0 ? 0 : v >= 255 ? 255 : Math.round(v);
}

function rgbToHex(r: number, g: number, b: number): string {
  const hex = (n: number) => clampByte(n).toString(16).padStart(2, '0');
  return `#${hex(r)}${hex(g)}${hex(b)}`;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge1 <= edge0) return x >= edge1 ? 1 : 0;
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Automatically inspects border & corner pixels across sample frames to detect whether
 * the uploaded VFX clip is already transparent, fire/glow on black, green/blue screen,
 * white background, or any arbitrary solid color background.
 */
export function analyzeBackgroundFromFrames(frames: RawVfxFrame[]): BackgroundAnalysis {
  if (frames.length === 0) {
    return {
      kind: 'black-fire',
      recommendedMode: 'luma-fire',
      bgColor: [0, 0, 0],
      bgHex: '#000000',
      transparentRatio: 0,
      suggestedTolerance: 22,
      suggestedSoftness: 38,
    };
  }

  // Sample up to 4 frames evenly for fast, robust detection
  const sampleIndices = new Set<number>([
    0,
    Math.floor(frames.length * 0.33),
    Math.floor(frames.length * 0.66),
    frames.length - 1,
  ]);

  let totalBorder = 0;
  let transparentBorder = 0;
  // Quantized 16-level RGB histogram to find exact dominant border color (mode, not washed-out mean)
  const buckets = new Map<number, { count: number; rSum: number; gSum: number; bSum: number }>();

  for (const fi of sampleIndices) {
    const f = frames[fi];
    if (!f) continue;
    const { width: w, height: h, rgba } = f;
    const stepX = Math.max(1, Math.floor(w / 40));
    const stepY = Math.max(1, Math.floor(h / 40));

    const recordPixel = (x: number, y: number) => {
      const idx = (y * w + x) * 4;
      const a = rgba[idx + 3];
      totalBorder++;
      if (a < 24) {
        transparentBorder++;
        return;
      }
      const r = rgba[idx];
      const g = rgba[idx + 1];
      const b = rgba[idx + 2];
      const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
      const entry = buckets.get(key);
      if (entry) {
        entry.count++;
        entry.rSum += r;
        entry.gSum += g;
        entry.bSum += b;
      } else {
        buckets.set(key, { count: 1, rSum: r, gSum: g, bSum: b });
      }
    };

    const marginX = Math.min(3, Math.max(1, Math.floor(w * 0.02)));
    const marginY = Math.min(3, Math.max(1, Math.floor(h * 0.02)));

    // Top & bottom edges
    for (let x = 0; x < w; x += stepX) {
      recordPixel(x, 0);
      recordPixel(x, Math.min(h - 1, marginY));
      recordPixel(x, h - 1);
      recordPixel(x, Math.max(0, h - 1 - marginY));
    }
    // Left & right edges
    for (let y = 0; y < h; y += stepY) {
      recordPixel(0, y);
      recordPixel(Math.min(w - 1, marginX), y);
      recordPixel(w - 1, y);
      recordPixel(Math.max(0, w - 1 - marginX), y);
    }
  }

  const transparentRatio = totalBorder > 0 ? transparentBorder / totalBorder : 0;
  if (transparentRatio >= 0.18) {
    return {
      kind: 'transparent',
      recommendedMode: 'none',
      bgColor: [0, 0, 0],
      bgHex: '#000000',
      transparentRatio,
      suggestedTolerance: 18,
      suggestedSoftness: 30,
    };
  }

  let best = { count: 0, rSum: 0, gSum: 0, bSum: 0 };
  for (const entry of buckets.values()) {
    if (entry.count > best.count) {
      best = entry;
    }
  }

  const bgR = best.count > 0 ? Math.round(best.rSum / best.count) : 0;
  const bgG = best.count > 0 ? Math.round(best.gSum / best.count) : 0;
  const bgB = best.count > 0 ? Math.round(best.bSum / best.count) : 0;
  const bgColor: [number, number, number] = [bgR, bgG, bgB];
  const bgHex = rgbToHex(bgR, bgG, bgB);

  const luma = 0.299 * bgR + 0.587 * bgG + 0.114 * bgB;
  const maxC = Math.max(bgR, bgG, bgB);
  const minC = Math.min(bgR, bgG, bgB);
  const chromaSpread = maxC - minC;

  // 1. Dark / Black background -> Luminous Fire / Glow Screen Un-Multiply (best for fire, sparks, energy, lightning!)
  if (luma <= 44 && chromaSpread <= 42) {
    return {
      kind: 'black-fire',
      recommendedMode: 'luma-fire',
      bgColor,
      bgHex,
      transparentRatio,
      suggestedTolerance: 18,
      suggestedSoftness: 42,
    };
  }

  // 2. White / Near-white background
  if (luma >= 218 && chromaSpread <= 32) {
    return {
      kind: 'white',
      recommendedMode: 'chroma',
      bgColor,
      bgHex,
      transparentRatio,
      suggestedTolerance: 24,
      suggestedSoftness: 34,
    };
  }

  // 3. Green screen
  if (bgG > 110 && bgG - bgR > 50 && bgG - bgB > 50) {
    return {
      kind: 'green',
      recommendedMode: 'chroma',
      bgColor,
      bgHex,
      transparentRatio,
      suggestedTolerance: 34,
      suggestedSoftness: 36,
    };
  }

  // 4. Blue screen
  if (bgB > 110 && bgB - bgR > 60 && bgB - bgG > 45) {
    return {
      kind: 'blue',
      recommendedMode: 'chroma',
      bgColor,
      bgHex,
      transparentRatio,
      suggestedTolerance: 34,
      suggestedSoftness: 36,
    };
  }

  // 5. Any arbitrary solid colored background (magenta, red, purple, grey, cyan, etc.)
  return {
    kind: 'color',
    recommendedMode: 'chroma',
    bgColor,
    bgHex,
    transparentRatio,
    suggestedTolerance: 28,
    suggestedSoftness: 35,
  };
}

/**
 * Pure RGBA pixel keyer (no DOM dependency) supporting:
 * - 'luma-fire': Professional un-premultiplied luminance screen keying for fire/sparks/lightning on dark/black backgrounds
 * - 'chroma': Perceptual weighted-RGB + hue distance keying with spill suppression for ANY background color
 * - 'none': Preserves original alpha untouched
 */
export function removeBackgroundFromRgba(
  srcRgba: Uint8ClampedArray,
  analysis: BackgroundAnalysis,
  options: KeyingOptions
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(srcRgba.length);
  const resolvedMode = options.mode === 'auto' ? analysis.recommendedMode : options.mode;

  if (resolvedMode === 'none') {
    out.set(srcRgba);
    return out;
  }

  const [bgR, bgG, bgB] = options.customBgColor ?? analysis.bgColor;
  const tol = Math.max(0, Math.min(100, options.tolerance)) / 100;
  const soft = Math.max(1, Math.min(100, options.softness)) / 100;

  if (resolvedMode === 'luma-fire') {
    // Black/dark background luminous screen keyer:
    // Converts brightness above dark bg floor into clean alpha & un-premultiplies RGB so glowing flames have zero black halo!
    const noiseFloor = tol * 0.28; // 0..0.28 normalized
    const rampTop = Math.min(1.0, noiseFloor + 0.16 + soft * 0.64);

    for (let i = 0; i < srcRgba.length; i += 4) {
      const origA = srcRgba[i + 3] / 255;
      if (origA <= 0.004) continue;

      const dr = Math.max(0, srcRgba[i] - bgR);
      const dg = Math.max(0, srcRgba[i + 1] - bgG);
      const db = Math.max(0, srcRgba[i + 2] - bgB);

      const peak = Math.max(dr, dg, db) / 255;
      const luma = (0.299 * dr + 0.587 * dg + 0.114 * db) / 255;
      // Blend peak channel (preserves saturated red/orange/blue flames!) with luma
      const signal = peak * 0.78 + luma * 0.22;

      if (signal <= noiseFloor) {
        out[i] = 0;
        out[i + 1] = 0;
        out[i + 2] = 0;
        out[i + 3] = 0;
        continue;
      }

      const rawAlpha = smoothstep(noiseFloor, rampTop, signal);
      // Slight gamma lift so rich fire edges stay bright and vibrant over dark or light backdrops
      const alpha = Math.pow(rawAlpha, 0.85);
      const unmul = alpha > 0.04 ? Math.min(3.5, 1 / alpha) : 1;

      out[i] = clampByte(dr * unmul);
      out[i + 1] = clampByte(dg * unmul);
      out[i + 2] = clampByte(db * unmul);
      out[i + 3] = clampByte(alpha * origA * 255);
    }
    return out;
  }

  // Universal Any-Color Chroma Keyer (Green, Blue, White, Purple, Grey, ANY color!)
  // Weighted Euclidean distance in perceptual RGB space (max distance ~441 -> normalized 0..1)
  const hardDist = 0.04 + tol * 0.42;
  const softSpan = 0.04 + soft * 0.28;
  const bgLuma = 0.299 * bgR + 0.587 * bgG + 0.114 * bgB;
  const isGreenScreen = bgG > 100 && bgG - Math.max(bgR, bgB) > 30;
  const isBlueScreen = bgB > 100 && bgB - Math.max(bgR, bgG) > 30;

  for (let i = 0; i < srcRgba.length; i += 4) {
    const origA = srcRgba[i + 3] / 255;
    if (origA <= 0.004) continue;

    let r = srcRgba[i];
    let g = srcRgba[i + 1];
    let b = srcRgba[i + 2];

    const dr = r - bgR;
    const dg = g - bgG;
    const db = b - bgB;
    // Perceptual color distance normalized to [0..1]
    const dist = Math.sqrt(0.30 * dr * dr + 0.59 * dg * dg + 0.11 * db * db) / 255;

    if (dist <= hardDist) {
      out[i] = 0;
      out[i + 1] = 0;
      out[i + 2] = 0;
      out[i + 3] = 0;
      continue;
    }

    const alpha = smoothstep(hardDist, hardDist + softSpan, dist);

    // Edge despill & background color decontamination on semi-transparent boundary pixels
    if (options.despill && alpha < 0.98) {
      if (isGreenScreen) {
        const limit = (r + b) * 0.52;
        if (g > limit) g = limit + (g - limit) * alpha * 0.35;
      } else if (isBlueScreen) {
        const limit = (r + g) * 0.52;
        if (b > limit) b = limit + (b - limit) * alpha * 0.35;
      } else if (bgLuma > 205) {
        // Decontaminate white fringe from light-background cutouts
        const inv = 1 - alpha;
        r = Math.max(0, (r - bgR * inv) / Math.max(0.15, alpha));
        g = Math.max(0, (g - bgG * inv) / Math.max(0.15, alpha));
        b = Math.max(0, (b - bgB * inv) / Math.max(0.15, alpha));
      } else {
        // Generic color de-contamination on partial edge pixels
        const inv = (1 - alpha) * 0.7;
        r = Math.max(0, Math.min(255, (r - bgR * inv) / Math.max(0.25, 1 - inv)));
        g = Math.max(0, Math.min(255, (g - bgG * inv) / Math.max(0.25, 1 - inv)));
        b = Math.max(0, Math.min(255, (b - bgB * inv) / Math.max(0.25, 1 - inv)));
      }
    }

    out[i] = clampByte(r);
    out[i + 1] = clampByte(g);
    out[i + 2] = clampByte(b);
    out[i + 3] = clampByte(alpha * origA * 255);
  }

  return out;
}

export interface AlphaBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Computes the union non-transparent bounding box across all frames so animations never jitter when cropped.
 */
export function computeUnionAlphaBounds(
  frames: Array<{ width: number; height: number; rgba: Uint8ClampedArray }>,
  padPx = 4
): AlphaBounds | null {
  if (frames.length === 0) return null;
  const w = frames[0].width;
  const h = frames[0].height;
  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;

  for (const frame of frames) {
    const { rgba } = frame;
    for (let y = 0; y < h; y++) {
      const row = y * w * 4;
      for (let x = 0; x < w; x++) {
        if (rgba[row + x * 4 + 3] > 10) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
  }

  if (maxX < minX || maxY < minY) return null;
  const x = Math.max(0, minX - padPx);
  const y = Math.max(0, minY - padPx);
  const x2 = Math.min(w - 1, maxX + padPx);
  const y2 = Math.min(h - 1, maxY + padPx);

  return {
    x,
    y,
    width: Math.max(8, x2 - x + 1),
    height: Math.max(8, y2 - y + 1),
  };
}

function fitDimensions(srcW: number, srcH: number, maxDim = 320): { w: number; h: number } {
  const safeW = Math.max(1, srcW);
  const safeH = Math.max(1, srcH);
  const scale = Math.min(1, maxDim / Math.max(safeW, safeH));
  return {
    w: Math.max(16, Math.round(safeW * scale)),
    h: Math.max(16, Math.round(safeH * scale)),
  };
}

function readImageFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(`Unable to decode image "${file.name}".`));
    };
    img.src = url;
  });
}

async function extractFramesFromVideoFile(file: File, maxFrames = 20, maxDim = 320): Promise<RawVfxFrame[]> {
  const url = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  video.src = url;

  try {
    await new Promise<void>((resolve, reject) => {
      const onLoaded = () => {
        cleanup();
        resolve();
      };
      const onErr = () => {
        cleanup();
        reject(new Error(`Unsupported video codec or corrupted file: ${file.name}`));
      };
      const cleanup = () => {
        video.removeEventListener('loadeddata', onLoaded);
        video.removeEventListener('error', onErr);
      };
      video.addEventListener('loadeddata', onLoaded);
      video.addEventListener('error', onErr);
      video.load();
    });

    const dur = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 2.0;
    const { w, h } = fitDimensions(video.videoWidth || 320, video.videoHeight || 320, maxDim);
    const frameCount = Math.max(6, Math.min(maxFrames, Math.round(dur * 10)));

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    const frames: RawVfxFrame[] = [];

    for (let i = 0; i < frameCount; i++) {
      const targetTime = Math.min(Math.max(0, dur - 0.03), (i / frameCount) * dur);
      await new Promise<void>((resolve) => {
        const done = () => {
          video.removeEventListener('seeked', done);
          resolve();
        };
        video.addEventListener('seeked', done, { once: true });
        try {
          video.currentTime = targetTime;
        } catch {
          resolve();
        }
        window.setTimeout(done, 400);
      });
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(video, 0, 0, w, h);
      const data = ctx.getImageData(0, 0, w, h).data;
      frames.push({ width: w, height: h, rgba: new Uint8ClampedArray(data) });
    }

    return frames;
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function extractFramesViaImageDecoder(
  file: File,
  maxFrames = 24,
  maxDim = 320
): Promise<RawVfxFrame[] | null> {
  const win = window as unknown as {
    ImageDecoder?: new (init: { data: ArrayBuffer; type: string }) => {
      tracks: { ready: Promise<void>; selectedTrack?: { frameCount: number } };
      decode: (opts: { frameIndex: number }) => Promise<{ image: CanvasImageSource & { displayWidth?: number; displayHeight?: number; codedWidth?: number; codedHeight?: number; close?: () => void } }>;
      close: () => void;
    };
  };
  if (typeof win.ImageDecoder !== 'function') return null;

  const mime =
    file.type ||
    (file.name.toLowerCase().endsWith('.gif')
      ? 'image/gif'
      : file.name.toLowerCase().endsWith('.webp')
      ? 'image/webp'
      : 'image/png');

  try {
    const buf = await file.arrayBuffer();
    const decoder = new win.ImageDecoder({ data: buf, type: mime });
    await decoder.tracks.ready;
    const total = decoder.tracks.selectedTrack?.frameCount ?? 1;
    if (total <= 1) {
      decoder.close();
      return null;
    }

    const step = Math.max(1, total / maxFrames);
    const frames: RawVfxFrame[] = [];
    let canvas: HTMLCanvasElement | null = null;
    let ctx: CanvasRenderingContext2D | null = null;
    let outW = 0;
    let outH = 0;

    for (let idx = 0; idx < total && frames.length < maxFrames; idx += step) {
      const { image } = await decoder.decode({ frameIndex: Math.floor(idx) });
      if (!canvas) {
        const srcW = image.displayWidth || image.codedWidth || 256;
        const srcH = image.displayHeight || image.codedHeight || 256;
        const fitted = fitDimensions(srcW, srcH, maxDim);
        outW = fitted.w;
        outH = fitted.h;
        canvas = document.createElement('canvas');
        canvas.width = outW;
        canvas.height = outH;
        ctx = canvas.getContext('2d', { willReadFrequently: true })!;
      }
      ctx!.clearRect(0, 0, outW, outH);
      ctx!.drawImage(image, 0, 0, outW, outH);
      const data = ctx!.getImageData(0, 0, outW, outH).data;
      frames.push({ width: outW, height: outH, rgba: new Uint8ClampedArray(data) });
      image.close?.();
    }

    decoder.close();
    return frames.length > 0 ? frames : null;
  } catch {
    return null;
  }
}

async function extractFramesFromSvgaFile(file: File, maxFrames = 20, maxDim = 320): Promise<RawVfxFrame[]> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const movie = await decodeSvgaBinary(bytes);

  // Decode embedded PNGs
  const bitmaps = new Map<string, HTMLImageElement>();
  await Promise.all(
    Array.from(movie.images.entries()).map(
      ([key, pngBytes]) =>
        new Promise<void>((resolve) => {
          const blob = new Blob([new Uint8Array(pngBytes)], { type: 'image/png' });
          const url = URL.createObjectURL(blob);
          const img = new Image();
          img.onload = () => {
            bitmaps.set(key, img);
            URL.revokeObjectURL(url);
            resolve();
          };
          img.onerror = () => {
            URL.revokeObjectURL(url);
            resolve();
          };
          img.src = url;
        })
    )
  );

  const { w, h } = fitDimensions(movie.width || 320, movie.height || 320, maxDim);
  const scaleX = w / Math.max(1, movie.width);
  const scaleY = h / Math.max(1, movie.height);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;

  const total = Math.max(1, movie.frames);
  const step = Math.max(1, total / maxFrames);
  const frames: RawVfxFrame[] = [];

  for (let fi = 0; fi < total && frames.length < maxFrames; fi += step) {
    const fIdx = Math.min(total - 1, Math.floor(fi));
    ctx.clearRect(0, 0, w, h);
    ctx.save();
    ctx.scale(scaleX, scaleY);
    for (const sprite of movie.sprites) {
      const fr = sprite.frames[fIdx];
      if (!fr || fr.alpha <= 0.004) continue;
      const img = bitmaps.get(sprite.imageKey);
      if (!img) continue;
      ctx.save();
      ctx.globalAlpha = fr.alpha;
      const tr = fr.transform;
      const ly = fr.layout;
      ctx.transform(tr.a, tr.b, tr.c, tr.d, tr.tx, tr.ty);
      ctx.drawImage(img, ly.x, ly.y, ly.width || img.naturalWidth, ly.height || img.naturalHeight);
      ctx.restore();
    }
    ctx.restore();
    const data = ctx.getImageData(0, 0, w, h).data;
    frames.push({ width: w, height: h, rgba: new Uint8ClampedArray(data) });
  }

  return frames;
}

/**
 * Decodes ANY uploaded VFX file(s) — Video (.mp4/.webm/.mov), Animated GIF/WebP/APNG,
 * SVGA 2.0 (.svga), or single/multi-frame Images (.png/.jpg/.jpeg/.bmp/.svg) — into RawVfxFrame[].
 */
export async function extractFramesFromVfxFiles(
  fileList: FileList | File[]
): Promise<{ rawFrames: RawVfxFrame[]; baseName: string; sourceFormat: string }> {
  const files = Array.from(fileList).sort((a, b) =>
    a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' })
  );
  if (files.length === 0) {
    throw new Error('No files selected.');
  }

  const first = files[0];
  const lowerName = first.name.toLowerCase();
  const baseName = first.name.replace(/\.[^.]+$/, '') || 'Fire VFX';

  // 1. Video file (.mp4, .webm, .mov, .m4v, .ogv)
  if (
    files.length === 1 &&
    (first.type.startsWith('video/') || /\.(mp4|webm|mov|m4v|ogv)$/i.test(lowerName))
  ) {
    const ext = lowerName.split('.').pop()?.toUpperCase() || 'VIDEO';
    const rawFrames = await extractFramesFromVideoFile(first, 20, 320);
    return { rawFrames, baseName, sourceFormat: ext };
  }

  // 2. SVGA 2.0 binary file (.svga)
  if (files.length === 1 && lowerName.endsWith('.svga')) {
    const rawFrames = await extractFramesFromSvgaFile(first, 20, 320);
    return { rawFrames, baseName, sourceFormat: 'SVGA' };
  }

  // 3. Animated GIF / WebP / APNG via native ImageDecoder (if multi-frame)
  if (
    files.length === 1 &&
    (first.type === 'image/gif' ||
      first.type === 'image/webp' ||
      first.type === 'image/png' ||
      /\.(gif|webp|apng)$/i.test(lowerName))
  ) {
    const animated = await extractFramesViaImageDecoder(first, 24, 320);
    if (animated && animated.length > 1) {
      const ext = lowerName.split('.').pop()?.toUpperCase() || 'ANIM';
      return { rawFrames: animated, baseName, sourceFormat: ext };
    }
  }

  // 4. Single or multi-frame image sequence (PNG / JPG / WebP / SVG / BMP / static GIF)
  const imgs = await Promise.all(files.slice(0, 36).map(readImageFile));
  const { w, h } = fitDimensions(imgs[0].naturalWidth || 256, imgs[0].naturalHeight || 256, 320);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;

  const rawFrames: RawVfxFrame[] = imgs.map((img) => {
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    return {
      width: w,
      height: h,
      rgba: new Uint8ClampedArray(ctx.getImageData(0, 0, w, h).data),
    };
  });

  const sourceFormat =
    files.length > 1
      ? `${files.length} IMG`
      : lowerName.split('.').pop()?.toUpperCase() || 'IMG';

  return { rawFrames, baseName, sourceFormat };
}

/**
 * Applies automatic any-color background removal + tight union auto-crop to RawVfxFrame[]
 * and returns clean transparent PNG data URLs ready for canvas playback and standalone SVGA export.
 */
export function processVfxFramesToTransparentPngs(
  rawFrames: RawVfxFrame[],
  analysis: BackgroundAnalysis,
  options: KeyingOptions,
  name: string,
  sourceFormat: string
): ProcessedVfxResult {
  const keyed = rawFrames.map((f) => ({
    width: f.width,
    height: f.height,
    rgba: removeBackgroundFromRgba(f.rgba, analysis, options),
  }));

  const fullW = keyed[0]?.width ?? 160;
  const fullH = keyed[0]?.height ?? 160;
  const bounds = options.autoCrop ? computeUnionAlphaBounds(keyed, 4) : null;
  const cropX = bounds?.x ?? 0;
  const cropY = bounds?.y ?? 0;
  const outW = bounds?.width ?? fullW;
  const outH = bounds?.height ?? fullH;

  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = fullW;
  srcCanvas.height = fullH;
  const srcCtx = srcCanvas.getContext('2d')!;

  const outCanvas = document.createElement('canvas');
  outCanvas.width = outW;
  outCanvas.height = outH;
  const outCtx = outCanvas.getContext('2d')!;

  const frames: string[] = keyed.map((f) => {
    const imgData = new ImageData(new Uint8ClampedArray(f.rgba), fullW, fullH);
    srcCtx.putImageData(imgData, 0, 0);
    outCtx.clearRect(0, 0, outW, outH);
    outCtx.drawImage(srcCanvas, cropX, cropY, outW, outH, 0, 0, outW, outH);
    return outCanvas.toDataURL('image/png');
  });

  return {
    name,
    sourceFormat,
    frameCount: frames.length,
    width: outW,
    height: outH,
    frames,
    analysis,
  };
}
