// Local AI Gift Finder Engine & Windows 10/11 Local Desktop Agent Protocol
// All visual analysis, indexing, and similarity matching run strictly locally on the user's device.

import * as jszipNs from 'jszip';
import {
  pako,
  parseMovie,
  readMeta,
  readImageDimensionsFromBytes,
  normalizeSvgaMovieLayoutAndTransforms,
  SvgaMovie,
} from './codecs';
import { decodePagBinaryToMovie, renderPagSampleFrames } from './pagEngine';
import {
  clampMetaToVideoBounds,
  detectAlphaLayoutFromRgbaFrame,
  VapYyevaMeta,
} from './vapYyevaDetection';
import {
  decodeUniversalFileToSvgaMovie,
  parseSvga1ZipToMovie,
} from './svgaUniversalFormats';

const JSZipCtor: any = (jszipNs as any).default || jszipNs;

export const LOCAL_AGENT_PORT = 45200;
export const LOCAL_AGENT_BASE_URL = `http://127.0.0.1:${LOCAL_AGENT_PORT}`;
export const LOCAL_AGENT_VERSION = '1.0.0';
export const LOCAL_AGENT_STORAGE_TOKEN_KEY = 'svga520_local_agent_token_v1';

export type AgentConnectionState =
  | 'checking'
  | 'disconnected'
  | 'needs_pairing'
  | 'connected';

export interface VisualFeatureFrame {
  /** 16-char hex string representing 64-bit difference hash (dHash) */
  dHash: string;
  /** 16-char hex string representing 64-bit average hash (aHash) */
  aHash: string;
  /** 8x8 RGB spatial color vector (length 192, values 0..255) */
  colorGrid: number[];
  /** 24-bin normalized color histogram (8R + 8G + 8B, values 0..1000) */
  colorHist: number[];
  /** Aspect ratio width / height */
  aspectRatio: number;
  /** Non-transparent / foreground pixel ratio 0..1 */
  foregroundRatio: number;
  /** Compact 16x16 grayscale luminance vector (256 ints, 0..255) for high-precision shape correlation */
  lumaGrid16?: number[];
  /** 64-bit edge magnitude silhouette hash (16-char hex) capturing object contours */
  edgeHash?: string;
  /** Source frame timestamp (seconds) if sampled from video */
  timestampSec?: number;
  /** Optional in-memory 48x48 RGBA patch (length 9216, never persisted to IndexedDB) for live Stage-2 verification */
  rgba48?: Uint8ClampedArray;
}

export interface VideoSceneSample {
  timestampSec: number;
  previewDataUrl: string;
  frames: VisualFeatureFrame[];
}

export interface ReferenceQueryPayload {
  refId?: string;
  fileName: string;
  fileType: 'image' | 'video' | 'svga' | 'unknown';
  width: number;
  height: number;
  durationSec?: number;
  sampledFrameCount?: number;
  frames: VisualFeatureFrame[];
  videoScenes?: VideoSceneSample[];
  previewDataUrl: string;
  textQuery?: string;
}

export interface AgentStatusResponse {
  online: boolean;
  version: string;
  os: string;
  requiresPairing: boolean;
  paired: boolean;
  folderCount: number;
  indexedCount: number;
  isIndexing: boolean;
  lastIndexedAt?: string | null;
  lastScanDurationMs?: number;
}

export interface AuthorizedFolderEntry {
  path: string;
  fileCount: number;
  addedAt: string;
}

export interface IndexedGiftRecord {
  id: string;
  name: string;
  path: string;
  folder: string;
  format: string;
  sizeBytes: number;
  modifiedAt: string;
  width: number;
  height: number;
  frames: VisualFeatureFrame[];
  thumbnailDataUrl: string;
  tokens: string[];
}

export interface LocalGiftSearchMatchBreakdown {
  visualHashScore: number;
  spatialColorScore: number;
  histogramScore: number;
  aspectScore: number;
  textScore: number;
}

export interface LocalGiftSearchResult {
  id: string;
  name: string;
  path: string;
  folder: string;
  format: string;
  sizeBytes: number;
  modifiedAt: string;
  width: number;
  height: number;
  thumbnailDataUrl: string;
  score: number;
  isExactMatch?: boolean;
  matchedTimestampSec?: number;
  matchedLibraryTimestampSec?: number;
  matchedLibraryFrameDataUrl?: string;
  matchBreakdown: LocalGiftSearchMatchBreakdown;
}

export interface LocalSearchResponse {
  results: LocalGiftSearchResult[];
  searchedCount: number;
  durationMs: number;
}

export const SUPPORTED_GIFT_INDEX_EXTENSIONS = [
  '.svga',
  '.pag',
  '.vap',
  '.yyeva',
  '.mp4',
  '.mov',
  '.webm',
  '.gif',
  '.webp',
  '.apng',
  '.png',
  '.jpg',
  '.jpeg',
  '.lottie',
  '.json',
] as const;

// ---------------------------------------------------------------------------
// Security Helpers (Folder Scope Validation)
// ---------------------------------------------------------------------------

export function normalizePlatformPath(inputPath: string): string {
  if (!inputPath) return '';
  let p = String(inputPath).trim().replace(/\//g, '\\');
  // Strip trailing slashes except root drive like "C:\"
  while (p.length > 3 && p.endsWith('\\')) {
    p = p.slice(0, -1);
  }
  // Handle POSIX paths when running on Linux/macOS too
  if (inputPath.startsWith('/')) {
    p = inputPath.trim().replace(/\/+$/, '') || '/';
  }
  return p;
}

/**
 * Strictly checks that `targetPath` resolves inside one of the user-authorized folders.
 * Prevents path traversal (`..`), prefix spoofing (`C:\GiftsExtra` vs `C:\Gifts`), etc.
 */
export function isPathInsideAuthorizedFolders(
  targetPath: string,
  allowedFolders: string[]
): boolean {
  if (!targetPath || !Array.isArray(allowedFolders) || allowedFolders.length === 0) {
    return false;
  }

  const hasTraversal = /(^|[\\/])\.\.([\\/]|$)/.test(targetPath);
  if (hasTraversal) return false;

  const isWindowsStyle = /^[a-zA-Z]:/.test(targetPath) || targetPath.includes('\\');
  const normTarget = isWindowsStyle
    ? normalizePlatformPath(targetPath).toLowerCase()
    : targetPath.trim().replace(/\/+$/, '');

  return allowedFolders.some((rawFolder) => {
    if (!rawFolder) return false;
    const normFolder = isWindowsStyle
      ? normalizePlatformPath(rawFolder).toLowerCase()
      : rawFolder.trim().replace(/\/+$/, '');

    if (!normFolder) return false;
    if (normTarget === normFolder) return true;

    const sep = isWindowsStyle ? '\\' : '/';
    const folderPrefix = normFolder.endsWith(sep) ? normFolder : normFolder + sep;
    return normTarget.startsWith(folderPrefix);
  });
}

// ---------------------------------------------------------------------------
// Pure Visual Fingerprinting & Perceptual Hashing
// ---------------------------------------------------------------------------

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

/**
 * Resamples RGBA image data cleanly using box-averaging onto a WxH grid
 * with transparent pixels blended onto a neutral dark slate (#0f172a) so
 * transparent gift edges have consistent luminance and color representation.
 */
export function downsampleRgbaGrid(
  rgba: Uint8ClampedArray | number[],
  srcW: number,
  srcH: number,
  dstW: number,
  dstH: number
): { r: number[]; g: number[]; b: number[]; luma: number[]; foregroundRatio: number } {
  const total = dstW * dstH;
  const rOut = new Array<number>(total).fill(0);
  const gOut = new Array<number>(total).fill(0);
  const bOut = new Array<number>(total).fill(0);
  const lumaOut = new Array<number>(total).fill(0);

  if (srcW <= 0 || srcH <= 0 || rgba.length < srcW * srcH * 4) {
    return { r: rOut, g: gOut, b: bOut, luma: lumaOut, foregroundRatio: 0 };
  }

  let fgPixels = 0;
  let totalSampled = 0;

  const invTotal = 1 / Math.max(1, dstW * dstH);
  for (let dy = 0; dy < dstH; dy++) {
    const y0 = Math.floor((dy * srcH) / dstH);
    const y1 = Math.max(y0 + 1, Math.floor(((dy + 1) * srcH) / dstH));
    for (let dx = 0; dx < dstW; dx++) {
      const x0 = Math.floor((dx * srcW) / dstW);
      const x1 = Math.max(x0 + 1, Math.floor(((dx + 1) * srcW) / dstW));

      let sumR = 0;
      let sumG = 0;
      let sumB = 0;
      let count = 0;

      for (let sy = y0; sy < y1; sy++) {
        const rowBase = sy * srcW;
        for (let sx = x0; sx < x1; sx++) {
          const idx = (rowBase + sx) * 4;
          const rawA = rgba[idx + 3];
          const a = (rawA === undefined ? 255 : rawA) / 255;
          if (a > 0.1) fgPixels++;
          totalSampled++;
          // Composite over dark background (#0b0e1a -> 11, 14, 26)
          const invA = 1 - a;
          sumR += (rgba[idx] || 0) * a + 11 * invA;
          sumG += (rgba[idx + 1] || 0) * a + 14 * invA;
          sumB += (rgba[idx + 2] || 0) * a + 26 * invA;
          count++;
        }
      }

      const outIdx = dy * dstW + dx;
      const invCnt = count > 0 ? 1 / count : 1;
      const avgR = sumR * invCnt;
      const avgG = sumG * invCnt;
      const avgB = sumB * invCnt;
      rOut[outIdx] = clampByte(avgR);
      gOut[outIdx] = clampByte(avgG);
      bOut[outIdx] = clampByte(avgB);
      lumaOut[outIdx] = 0.299 * avgR + 0.587 * avgG + 0.114 * avgB;
    }
  }

  void invTotal;
  return {
    r: rOut,
    g: gOut,
    b: bOut,
    luma: lumaOut,
    foregroundRatio: totalSampled > 0 ? Math.min(1, fgPixels / totalSampled) : 0,
  };
}

function bitsToHex64(bits: number[]): string {
  let hex = '';
  for (let nibble = 0; nibble < 16; nibble++) {
    let val = 0;
    for (let b = 0; b < 4; b++) {
      if (bits[nibble * 4 + b]) {
        val |= 1 << (3 - b);
      }
    }
    hex += val.toString(16);
  }
  return hex;
}

/** Computes 64-bit difference hash (dHash) from 9x8 downsampled luminance. */
export function computeRgbaDHash(
  rgba: Uint8ClampedArray | number[],
  width: number,
  height: number
): string {
  const { luma } = downsampleRgbaGrid(rgba, width, height, 9, 8);
  const bits: number[] = [];
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const left = luma[y * 9 + x] ?? 0;
      const right = luma[y * 9 + x + 1] ?? 0;
      bits.push(left > right ? 1 : 0);
    }
  }
  return bitsToHex64(bits);
}

function computeAHashFromLuma8x8(luma: number[]): string {
  let sum = 0;
  for (let i = 0; i < 64; i++) sum += luma[i] || 0;
  const mean = sum / 64;
  const bits = new Array<number>(64);
  for (let i = 0; i < 64; i++) bits[i] = (luma[i] || 0) >= mean ? 1 : 0;
  return bitsToHex64(bits);
}

/** Computes 64-bit average hash (aHash) from 8x8 downsampled luminance. */
export function computeRgbaAHash(
  rgba: Uint8ClampedArray | number[],
  width: number,
  height: number
): string {
  const { luma } = downsampleRgbaGrid(rgba, width, height, 8, 8);
  return computeAHashFromLuma8x8(luma);
}

function computeEdgeHashFromLuma16(luma16: number[]): string {
  const blockMag = new Array<number>(64).fill(0);
  let totalMag = 0;
  for (let by = 0; by < 8; by++) {
    for (let bx = 0; bx < 8; bx++) {
      let sum = 0;
      for (let dy = 0; dy < 2; dy++) {
        const y = by * 2 + dy;
        const yUp = Math.max(0, y - 1);
        const yDn = Math.min(15, y + 1);
        for (let dx = 0; dx < 2; dx++) {
          const x = bx * 2 + dx;
          const xLt = Math.max(0, x - 1);
          const xRt = Math.min(15, x + 1);
          const gx = (luma16[y * 16 + xRt] || 0) - (luma16[y * 16 + xLt] || 0);
          const gy = (luma16[yDn * 16 + x] || 0) - (luma16[yUp * 16 + x] || 0);
          sum += Math.sqrt(gx * gx + gy * gy);
        }
      }
      const avg = sum / 4;
      blockMag[by * 8 + bx] = avg;
      totalMag += avg;
    }
  }
  const meanEdge = Math.max(2, totalMag / 64);
  const bits = new Array<number>(64);
  for (let i = 0; i < 64; i++) {
    bits[i] = blockMag[i] >= meanEdge ? 1 : 0;
  }
  return bitsToHex64(bits);
}

/** Computes 8x8 spatial RGB grid (192 ints), 24-bin color histogram, 16x16 luma grid, and 64-bit edge hash. */
export function computeVisualFeaturesFromRgba(
  rgba: Uint8ClampedArray | number[],
  width: number,
  height: number,
  timestampSec?: number
): VisualFeatureFrame {
  const dHash = computeRgbaDHash(rgba, width, height);
  const grid = downsampleRgbaGrid(rgba, width, height, 8, 8);
  const grid16 = downsampleRgbaGrid(rgba, width, height, 16, 16);
  const aHash = computeAHashFromLuma8x8(grid.luma);
  const lumaGrid16 = grid16.luma.map((v) => clampByte(v));
  const edgeHash = computeEdgeHashFromLuma16(lumaGrid16);

  const colorGrid = new Array<number>(192);
  const hist = new Array<number>(24).fill(0);
  let activeHistCount = 0;

  for (let i = 0; i < 64; i++) {
    const r = grid.r[i] || 0;
    const g = grid.g[i] || 0;
    const b = grid.b[i] || 0;
    const base = i * 3;
    colorGrid[base] = r;
    colorGrid[base + 1] = g;
    colorGrid[base + 2] = b;

    // Ignore near-background dark pixels when building color distribution so shape/subject dominates
    if (r + g + b > 48) {
      hist[Math.min(7, r >> 5)] += 1;
      hist[8 + Math.min(7, g >> 5)] += 1;
      hist[16 + Math.min(7, b >> 5)] += 1;
      activeHistCount++;
    }
  }

  const denom = Math.max(1, activeHistCount);
  const colorHist = new Array<number>(24);
  for (let i = 0; i < 24; i++) {
    colorHist[i] = Math.round((hist[i] / denom) * 1000);
  }

  return {
    dHash,
    aHash,
    colorGrid,
    colorHist,
    lumaGrid16,
    edgeHash,
    aspectRatio: height > 0 ? Number((width / height).toFixed(3)) : 1,
    foregroundRatio: Number(grid.foregroundRatio.toFixed(3)),
    ...(typeof timestampSec === 'number' ? { timestampSec } : {}),
  };
}

/**
 * Detects the tight bounding box of the non-background foreground subject in an RGBA buffer.
 * Useful both when indexing transparent SVGA/PAG/VAP gifts and when isolating subjects in screenshots.
 */
export function detectForegroundBoundingBox(
  rgba: Uint8ClampedArray | number[],
  width: number,
  height: number,
  options?: { alphaThreshold?: number; bgColorDistanceThreshold?: number; sampleCornerBg?: boolean }
): { minX: number; minY: number; maxX: number; maxY: number; width: number; height: number; activeRatio: number } | null {
  if (!rgba || width < 8 || height < 8 || rgba.length < width * height * 4) return null;
  const alphaThresh = options?.alphaThreshold ?? 22;
  const bgDistThresh = options?.bgColorDistanceThreshold ?? 42;
  const useCornerBg = options?.sampleCornerBg ?? true;

  const bgR = rgba[0] ?? 0;
  const bgG = rgba[1] ?? 0;
  const bgB = rgba[2] ?? 0;
  const bgA = rgba[3] ?? 255;

  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  let activeCount = 0;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      const a = rgba[idx + 3] ?? 255;
      if (a < alphaThresh) continue;
      if (useCornerBg && bgA > 200) {
        const diff =
          Math.abs((rgba[idx] ?? 0) - bgR) +
          Math.abs((rgba[idx + 1] ?? 0) - bgG) +
          Math.abs((rgba[idx + 2] ?? 0) - bgB);
        if (diff < bgDistThresh) continue;
      }
      activeCount++;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }

  if (maxX <= minX + 3 || maxY <= minY + 3) return null;
  return {
    minX,
    minY,
    maxX,
    maxY,
    width: maxX - minX + 1,
    height: maxY - minY + 1,
    activeRatio: activeCount / (width * height),
  };
}

/**
 * Isolates the moving animated gift region between two video frames (e.g. a phone screen recording
 * where live-room chat/borders are mostly stationary and the gift animates over them).
 */
export function detectMotionBoundingBoxFromPair(
  prevRgba: Uint8ClampedArray | number[],
  currRgba: Uint8ClampedArray | number[],
  width: number,
  height: number,
  diffThreshold = 46
): { minX: number; minY: number; maxX: number; maxY: number; width: number; height: number; motionRatio: number } | null {
  if (
    !prevRgba ||
    !currRgba ||
    width < 8 ||
    height < 8 ||
    prevRgba.length < width * height * 4 ||
    currRgba.length < width * height * 4
  ) {
    return null;
  }

  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  let moved = 0;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      const diff =
        Math.abs((currRgba[idx] ?? 0) - (prevRgba[idx] ?? 0)) +
        Math.abs((currRgba[idx + 1] ?? 0) - (prevRgba[idx + 1] ?? 0)) +
        Math.abs((currRgba[idx + 2] ?? 0) - (prevRgba[idx + 2] ?? 0));
      if (diff >= diffThreshold) {
        moved++;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  const ratio = moved / (width * height);
  if (ratio < 0.025 || maxX <= minX + width * 0.14 || maxY <= minY + height * 0.14) {
    return null;
  }
  return {
    minX,
    minY,
    maxX,
    maxY,
    width: maxX - minX + 1,
    height: maxY - minY + 1,
    motionRatio: ratio,
  };
}

const POPCOUNT4 = [0, 1, 1, 2, 1, 2, 2, 3, 1, 2, 2, 3, 2, 3, 3, 4];

function hexCharVal(c: number): number {
  if (c >= 48 && c <= 57) return c - 48;
  if (c >= 97 && c <= 102) return c - 87;
  if (c >= 65 && c <= 70) return c - 55;
  return -1;
}

export function hammingDistanceHex(hexA: string, hexB: string): number {
  const len = hexA ? hexA.length : 0;
  if (!len || !hexB || len !== hexB.length) return 64;
  let dist = 0;
  for (let i = 0; i < len; i++) {
    const a = hexCharVal(hexA.charCodeAt(i));
    const b = hexCharVal(hexB.charCodeAt(i));
    if (a < 0 || b < 0) continue;
    dist += POPCOUNT4[a ^ b];
  }
  return dist;
}

export function cosineSimilarityVectors(vecA: number[], vecB: number[]): number {
  if (!vecA.length || vecA.length !== vecB.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < vecA.length; i++) {
    const a = vecA[i] || 0;
    const b = vecB[i] || 0;
    dot += a * b;
    normA += a * a;
    normB += b * b;
  }
  if (normA === 0 || normB === 0) return 0;
  return Math.max(0, Math.min(1, dot / (Math.sqrt(normA) * Math.sqrt(normB))));
}

export function histogramIntersectionScore(histA: number[], histB: number[]): number {
  if (histA.length !== 24 || histB.length !== 24) return 0;
  let minSum = 0;
  let maxSum = 0;
  for (let i = 0; i < 24; i++) {
    const a = histA[i] || 0;
    const b = histB[i] || 0;
    minSum += Math.min(a, b);
    maxSum += Math.max(a, b);
  }
  if (maxSum <= 0) return 0;
  return Math.max(0, Math.min(1, minSum / maxSum));
}

export function tokenizeSearchText(input: string): string[] {
  if (!input) return [];
  const s = String(input).toLowerCase();
  const dotIdx = s.lastIndexOf('.');
  const limit =
    dotIdx > 0 && s.indexOf(' ', dotIdx) < 0 && s.indexOf('/', dotIdx) < 0 ? dotIdx : s.length;
  const out: string[] = [];
  let start = -1;
  for (let i = 0; i < limit; i++) {
    const c = s.charCodeAt(i);
    const isWord =
      (c >= 97 && c <= 122) || // a-z
      (c >= 48 && c <= 57) || // 0-9
      (c >= 0x0600 && c <= 0x06ff); // Arabic
    if (isWord) {
      if (start < 0) start = i;
    } else if (start >= 0) {
      if (i - start >= 2) out.push(s.slice(start, i));
      start = -1;
    }
  }
  if (start >= 0 && limit - start >= 2) {
    out.push(s.slice(start, limit));
  }
  return out;
}

function computeSpatialGridSimilarity(vecA: number[], vecB: number[]): {
  spatialColorScore: number;
  znccSim: number;
  chromaSim: number;
  l1Sim: number;
} {
  const len = Math.min(vecA.length, vecB.length);
  if (len < 3 || vecA.length !== vecB.length) {
    return { spatialColorScore: 0, znccSim: 0, chromaSim: 0, l1Sim: 0 };
  }

  let absDiffSum = 0;
  let meanA = 0;
  let meanB = 0;
  for (let i = 0; i < len; i++) {
    const a = vecA[i] || 0;
    const b = vecB[i] || 0;
    absDiffSum += Math.abs(a - b);
    meanA += a;
    meanB += b;
  }
  meanA /= len;
  meanB /= len;

  // L1 per-channel RGB distance scaled cleanly so true visual matches sit ~0.92-1.0 while different scenes drop <0.65
  const l1Norm = absDiffSum / (len * 255);
  const l1Sim = Math.max(0, 1 - l1Norm * 1.45);

  // Zero-Mean Normalized Cross-Correlation (ZNCC): invariant to global brightness shifts, destroys false matches on dark borders
  let dotC = 0;
  let normCA = 0;
  let normCB = 0;
  for (let i = 0; i < len; i++) {
    const da = (vecA[i] || 0) - meanA;
    const db = (vecB[i] || 0) - meanB;
    dotC += da * db;
    normCA += da * da;
    normCB += db * db;
  }
  const znccSim =
    normCA > 0 && normCB > 0
      ? Math.max(0, Math.min(1, dotC / (Math.sqrt(normCA) * Math.sqrt(normCB))))
      : 0;

  // Per-cell Opponent Chroma (R-G, G-B, B-R) similarity so fire-orange NEVER matches purple/cyan!
  let chromaDiffSum = 0;
  const cells = Math.floor(len / 3);
  for (let c = 0; c < cells; c++) {
    const idx = c * 3;
    const ar = vecA[idx] || 0;
    const ag = vecA[idx + 1] || 0;
    const ab = vecA[idx + 2] || 0;
    const br = vecB[idx] || 0;
    const bg = vecB[idx + 1] || 0;
    const bb = vecB[idx + 2] || 0;

    chromaDiffSum +=
      Math.abs(ar - ag - (br - bg)) +
      Math.abs(ag - ab - (bg - bb)) +
      Math.abs(ab - ar - (bb - br));
  }
  const chromaSim = Math.max(0, 1 - (chromaDiffSum / Math.max(1, cells * 3 * 255)) * 1.65);

  const spatialColorScore = Math.max(
    0,
    Math.min(1, l1Sim * 0.4 + znccSim * 0.35 + chromaSim * 0.25)
  );
  return { spatialColorScore, znccSim, chromaSim, l1Sim };
}

function computeStructure16Similarity(
  q: VisualFeatureFrame,
  c: VisualFeatureFrame
): { hasStruct: boolean; structScore: number; zncc16: number; edgeSim: number } {
  const qL = q.lumaGrid16;
  const cL = c.lumaGrid16;
  if (!qL || !cL || qL.length < 64 || qL.length !== cL.length) {
    return { hasStruct: false, structScore: 0, zncc16: 0, edgeSim: 0 };
  }
  const len = qL.length;
  let sumA = 0;
  let sumB = 0;
  let absSum = 0;
  for (let i = 0; i < len; i++) {
    const a = qL[i] || 0;
    const b = cL[i] || 0;
    sumA += a;
    sumB += b;
    absSum += Math.abs(a - b);
  }
  const meanA = sumA / len;
  const meanB = sumB / len;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < len; i++) {
    const da = (qL[i] || 0) - meanA;
    const db = (cL[i] || 0) - meanB;
    dot += da * db;
    normA += da * da;
    normB += db * db;
  }
  const zncc16 =
    normA > 0 && normB > 0
      ? Math.max(0, Math.min(1, dot / (Math.sqrt(normA) * Math.sqrt(normB))))
      : 0;
  const l1Sim16 = Math.max(0, 1 - (absSum / (len * 255)) * 1.55);

  const hasEdge = Boolean(q.edgeHash && c.edgeHash && q.edgeHash.length === c.edgeHash.length);
  const edgeSim = hasEdge
    ? Math.max(0, 1 - hammingDistanceHex(q.edgeHash!, c.edgeHash!) / 64)
    : 0;

  const structScore = hasEdge
    ? zncc16 * 0.52 + l1Sim16 * 0.26 + edgeSim * 0.22
    : zncc16 * 0.62 + l1Sim16 * 0.38;

  return { hasStruct: true, structScore, zncc16, edgeSim };
}

export function scoreFramePair(
  q: VisualFeatureFrame,
  c: VisualFeatureFrame
): {
  combined: number;
  structScore?: number;
  zncc16?: number;
  chromaSim: number;
  breakdown: Omit<LocalGiftSearchMatchBreakdown, 'textScore'>;
} {
  const dDist = hammingDistanceHex(q.dHash, c.dHash);
  const aDist = hammingDistanceHex(q.aHash, c.aHash);
  const dSim = Math.max(0, 1 - dDist / 64);
  const aSim = Math.max(0, 1 - aDist / 64);
  const visualHashScore = dSim * 0.62 + aSim * 0.38;

  const { spatialColorScore, znccSim, chromaSim } = computeSpatialGridSimilarity(
    q.colorGrid,
    c.colorGrid
  );
  const histogramScore = histogramIntersectionScore(q.colorHist, c.colorHist);

  const ratioMax = Math.max(q.aspectRatio || 1, c.aspectRatio || 1);
  const ratioMin = Math.min(q.aspectRatio || 1, c.aspectRatio || 1);
  const aspectScore = ratioMax > 0 ? ratioMin / ratioMax : 1;

  const struct = computeStructure16Similarity(q, c);

  let combined = struct.hasStruct
    ? visualHashScore * 0.27 +
      spatialColorScore * 0.27 +
      struct.structScore * 0.27 +
      histogramScore * 0.12 +
      aspectScore * 0.07
    : visualHashScore * 0.42 +
      spatialColorScore * 0.36 +
      histogramScore * 0.14 +
      aspectScore * 0.08;

  // Hard structural, spatial chroma & correlation gates so unrelated shapes/colors NEVER reach high match %
  if (visualHashScore < 0.7 || spatialColorScore < 0.7 || znccSim < 0.52 || chromaSim < 0.62) {
    const minGate = Math.min(
      visualHashScore / 0.72,
      spatialColorScore / 0.72,
      Math.max(0.24, znccSim / 0.56),
      Math.max(0.28, chromaSim / 0.65)
    );
    combined *= Math.max(0.25, Math.min(1, minGate));
  }
  if (struct.hasStruct && (struct.zncc16 < 0.55 || struct.structScore < 0.62)) {
    const structGate = Math.min(
      Math.max(0.22, struct.zncc16 / 0.60),
      Math.max(0.25, struct.structScore / 0.65)
    );
    combined *= Math.max(0.25, Math.min(1, structGate));
  }
  // Penalize decoys that share coarse dark/gold brightness but have completely different edge contours
  if (struct.hasStruct && struct.edgeSim < 0.58 && struct.zncc16 < 0.74) {
    combined *= Math.max(0.55, Math.min(1, struct.edgeSim / 0.62));
  }
  if (aspectScore < 0.55) {
    combined *= 0.72 + 0.28 * aspectScore;
  }

  return {
    combined: Math.max(0, Math.min(1, combined)),
    ...(struct.hasStruct ? { structScore: struct.structScore, zncc16: struct.zncc16 } : {}),
    chromaSim,
    breakdown: {
      visualHashScore,
      spatialColorScore,
      histogramScore,
      aspectScore,
    },
  };
}

/**
 * Downsamples an RGBA buffer cleanly to 48x48 preserving raw alpha for Stage-2 foreground-masked verification.
 */
export function downsampleRgbaTo48(
  rgba: Uint8ClampedArray | number[],
  srcW: number,
  srcH: number
): Uint8ClampedArray {
  const dst = 48;
  const out = new Uint8ClampedArray(dst * dst * 4);
  if (srcW <= 0 || srcH <= 0 || rgba.length < srcW * srcH * 4) return out;
  if (srcW === dst && srcH === dst) {
    out.set(rgba instanceof Uint8ClampedArray ? rgba.subarray(0, dst * dst * 4) : rgba.slice(0, dst * dst * 4));
    return out;
  }
  for (let dy = 0; dy < dst; dy++) {
    const y0 = Math.floor((dy * srcH) / dst);
    const y1 = Math.max(y0 + 1, Math.floor(((dy + 1) * srcH) / dst));
    for (let dx = 0; dx < dst; dx++) {
      const x0 = Math.floor((dx * srcW) / dst);
      const x1 = Math.max(x0 + 1, Math.floor(((dx + 1) * srcW) / dst));
      let sR = 0;
      let sG = 0;
      let sB = 0;
      let sA = 0;
      let cnt = 0;
      for (let sy = y0; sy < y1; sy++) {
        const row = sy * srcW;
        for (let sx = x0; sx < x1; sx++) {
          const i = (row + sx) * 4;
          sR += rgba[i] || 0;
          sG += rgba[i + 1] || 0;
          sB += rgba[i + 2] || 0;
          sA += rgba[i + 3] ?? 255;
          cnt++;
        }
      }
      const inv = cnt > 0 ? 1 / cnt : 1;
      const oi = (dy * dst + dx) * 4;
      out[oi] = clampByte(sR * inv);
      out[oi + 1] = clampByte(sG * inv);
      out[oi + 2] = clampByte(sB * inv);
      out[oi + 3] = clampByte(sA * inv);
    }
  }
  return out;
}

const PATCH48_SHIFTS: ReadonlyArray<readonly [number, number]> = [
  [0, 0],
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
  [-2, 0],
  [2, 0],
  [0, -2],
  [0, 2],
];

/**
 * High-resolution 48x48 Stage-2 verifier:
 * Compares oriented Sobel gradients, zero-mean luminance correlation (ZNCC), and opponent chroma
 * strictly inside the library gift's foreground/alpha silhouette so live-room backgrounds around a gift
 * in recorded videos are ignored while unrelated shapes are strictly rejected.
 */
export function scoreRgba48Pair(
  refRgba48: Uint8ClampedArray,
  libRgba48: Uint8ClampedArray
): {
  verifiedScore: number;
  lumaZncc: number;
  gradSim: number;
  chromaSim: number;
  isExactVerified: boolean;
} {
  const N = 48;
  const total = N * N;
  if (refRgba48.length < total * 4 || libRgba48.length < total * 4) {
    return { verifiedScore: 0, lumaZncc: 0, gradSim: 0, chromaSim: 0, isExactVerified: false };
  }

  let libAlphaActive = 0;
  let refAlphaActive = 0;
  let libDarkBgCount = 0;
  for (let p = 0; p < total; p++) {
    const i = p * 4;
    if ((libRgba48[i + 3] ?? 255) >= 24) libAlphaActive++;
    if ((refRgba48[i + 3] ?? 255) >= 24) refAlphaActive++;
    if ((libRgba48[i] || 0) + (libRgba48[i + 1] || 0) + (libRgba48[i + 2] || 0) < 38) {
      libDarkBgCount++;
    }
  }

  const hasLibAlphaMask = libAlphaActive >= 42 && libAlphaActive < total * 0.94;
  const hasRefAlphaMask = refAlphaActive >= 42 && refAlphaActive < total * 0.94;
  const hasLibDarkMask = !hasLibAlphaMask && libDarkBgCount >= total * 0.24 && libDarkBgCount <= total * 0.95;

  const coreMask = new Uint8Array(total);
  if (hasLibAlphaMask) {
    for (let p = 0; p < total; p++) {
      if ((libRgba48[p * 4 + 3] ?? 255) >= 24) coreMask[p] = 1;
    }
  } else if (hasLibDarkMask) {
    for (let p = 0; p < total; p++) {
      const i = p * 4;
      if ((libRgba48[i] || 0) + (libRgba48[i + 1] || 0) + (libRgba48[i + 2] || 0) >= 34) {
        coreMask[p] = 1;
      }
    }
  } else {
    coreMask.fill(1);
  }

  // Dilate core mask by 1px so boundary edge gradients around the gift silhouette participate
  const edgeMask = new Uint8Array(total);
  if (hasLibAlphaMask || hasLibDarkMask) {
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const p = y * N + x;
        if (coreMask[p]) {
          edgeMask[p] = 1;
          if (x > 0) edgeMask[p - 1] = 1;
          if (x + 1 < N) edgeMask[p + 1] = 1;
          if (y > 0) edgeMask[p - N] = 1;
          if (y + 1 < N) edgeMask[p + N] = 1;
        }
      }
    }
  } else {
    edgeMask.fill(1);
  }

  const refLuma = new Float32Array(total);
  const libLuma = new Float32Array(total);
  for (let p = 0; p < total; p++) {
    const i = p * 4;
    const ra = (refRgba48[i + 3] ?? 255) / 255;
    const la = (libRgba48[i + 3] ?? 255) / 255;
    const rR = (refRgba48[i] || 0) * ra + 11 * (1 - ra);
    const rG = (refRgba48[i + 1] || 0) * ra + 14 * (1 - ra);
    const rB = (refRgba48[i + 2] || 0) * ra + 26 * (1 - ra);
    const lR = (libRgba48[i] || 0) * la + 11 * (1 - la);
    const lG = (libRgba48[i + 1] || 0) * la + 14 * (1 - la);
    const lB = (libRgba48[i + 2] || 0) * la + 26 * (1 - la);
    refLuma[p] = 0.299 * rR + 0.587 * rG + 0.114 * rB;
    libLuma[p] = 0.299 * lR + 0.587 * lG + 0.114 * lB;
  }

  // Precompute gradients (gx, gy) for both ref and lib
  const refGx = new Float32Array(total);
  const refGy = new Float32Array(total);
  const libGx = new Float32Array(total);
  const libGy = new Float32Array(total);
  for (let y = 1; y < N - 1; y++) {
    for (let x = 1; x < N - 1; x++) {
      const p = y * N + x;
      refGx[p] = refLuma[p + 1] - refLuma[p - 1];
      refGy[p] = refLuma[p + N] - refLuma[p - N];
      libGx[p] = libLuma[p + 1] - libLuma[p - 1];
      libGy[p] = libLuma[p + N] - libLuma[p - N];
    }
  }

  let bestCombined = 0;
  let bestLumaZncc = 0;
  let bestGradSim = 0;
  let bestChromaSim = 0;

  for (let s = 0; s < PATCH48_SHIFTS.length; s++) {
    const [dx, dy] = PATCH48_SHIFTS[s];

    let maskCount = 0;
    let coreCount = 0;
    let sumRefL = 0;
    let sumLibL = 0;
    let alphaInter = 0;
    let alphaUnion = 0;

    for (let y = 1; y < N - 1; y++) {
      const ry = y + dy;
      if (ry < 1 || ry >= N - 1) continue;
      for (let x = 1; x < N - 1; x++) {
        const rx = x + dx;
        if (rx < 1 || rx >= N - 1) continue;
        const lp = y * N + x;
        const rp = ry * N + rx;

        if (hasLibAlphaMask && hasRefAlphaMask) {
          const lOn = (libRgba48[lp * 4 + 3] ?? 255) >= 24;
          const rOn = (refRgba48[rp * 4 + 3] ?? 255) >= 24;
          if (lOn || rOn) {
            alphaUnion++;
            if (lOn && rOn) alphaInter++;
          }
        }

        if (!edgeMask[lp]) continue;
        maskCount++;
        sumRefL += refLuma[rp];
        sumLibL += libLuma[lp];
        if (coreMask[lp]) coreCount++;
      }
    }

    if (maskCount < 32 || coreCount < 20) continue;
    if (hasLibAlphaMask && hasRefAlphaMask && alphaUnion > 0) {
      const iou = alphaInter / alphaUnion;
      if (iou < 0.24) continue;
    }

    const meanRefL = sumRefL / maskCount;
    const meanLibL = sumLibL / maskCount;

    let dotL = 0;
    let normRefL = 0;
    let normLibL = 0;
    let dotG = 0;
    let normRefG = 0;
    let normLibG = 0;
    let chromaDiffSum = 0;

    for (let y = 1; y < N - 1; y++) {
      const ry = y + dy;
      if (ry < 1 || ry >= N - 1) continue;
      for (let x = 1; x < N - 1; x++) {
        const rx = x + dx;
        if (rx < 1 || rx >= N - 1) continue;
        const lp = y * N + x;
        if (!edgeMask[lp]) continue;
        const rp = ry * N + rx;

        const dRef = refLuma[rp] - meanRefL;
        const dLib = libLuma[lp] - meanLibL;
        dotL += dRef * dLib;
        normRefL += dRef * dRef;
        normLibL += dLib * dLib;

        const rgx = refGx[rp];
        const rgy = refGy[rp];
        const lgx = libGx[lp];
        const lgy = libGy[lp];
        dotG += rgx * lgx + rgy * lgy;
        normRefG += rgx * rgx + rgy * rgy;
        normLibG += lgx * lgx + lgy * lgy;

        if (coreMask[lp]) {
          const ri = rp * 4;
          const li = lp * 4;
          const rr = refRgba48[ri] || 0;
          const rg = refRgba48[ri + 1] || 0;
          const rb = refRgba48[ri + 2] || 0;
          const lr = libRgba48[li] || 0;
          const lg = libRgba48[li + 1] || 0;
          const lb = libRgba48[li + 2] || 0;
          chromaDiffSum +=
            Math.abs(rr - rg - (lr - lg)) +
            Math.abs(rg - rb - (lg - lb)) +
            Math.abs(rb - rr - (lb - lr));
        }
      }
    }

    const lumaZncc =
      normRefL > 1e-3 && normLibL > 1e-3
        ? Math.max(0, Math.min(1, dotL / (Math.sqrt(normRefL) * Math.sqrt(normLibL))))
        : 0;
    const gradSim =
      normRefG > 1e-3 && normLibG > 1e-3
        ? Math.max(0, Math.min(1, dotG / (Math.sqrt(normRefG) * Math.sqrt(normLibG))))
        : 0;
    const chromaSim = Math.max(0, 1 - (chromaDiffSum / Math.max(1, coreCount * 3 * 255)) * 1.75);

    let shiftScore = lumaZncc * 0.36 + gradSim * 0.40 + chromaSim * 0.24;
    if (gradSim < 0.38 || lumaZncc < 0.48 || chromaSim < 0.56) {
      const gate = Math.min(
        Math.max(0.22, gradSim / 0.44),
        Math.max(0.25, lumaZncc / 0.54),
        Math.max(0.28, chromaSim / 0.62)
      );
      shiftScore *= Math.max(0.22, Math.min(1, gate));
    }

    if (shiftScore > bestCombined) {
      bestCombined = shiftScore;
      bestLumaZncc = lumaZncc;
      bestGradSim = gradSim;
      bestChromaSim = chromaSim;
    }
  }

  const isExactVerified =
    (bestLumaZncc >= 0.78 && bestGradSim >= 0.66 && bestChromaSim >= 0.76) ||
    (bestLumaZncc >= 0.72 && bestGradSim >= 0.74 && bestChromaSim >= 0.72);
  let verifiedScore = Math.max(0, Math.min(100, Math.round(bestCombined * 100)));
  if (bestLumaZncc >= 0.84 && bestGradSim >= 0.74 && bestChromaSim >= 0.80) {
    verifiedScore = 100;
  } else if (isExactVerified) {
    verifiedScore = Math.max(verifiedScore, 96);
  } else if (bestLumaZncc >= 0.66 && bestGradSim >= 0.56 && bestChromaSim >= 0.70) {
    verifiedScore = Math.max(verifiedScore, 88);
  }

  return {
    verifiedScore,
    lumaZncc: bestLumaZncc,
    gradSim: bestGradSim,
    chromaSim: bestChromaSim,
    isExactVerified,
  };
}

export function scoreLocalGiftCandidate(
  queryFrames: VisualFeatureFrame[],
  candidate: IndexedGiftRecord,
  textQuery?: string,
  precomputedQueryTokens?: string[],
  minScoreHint = 0
): LocalGiftSearchResult {
  let bestVisualCombined = 0;
  let bestBreakdown: Omit<LocalGiftSearchMatchBreakdown, 'textScore'> = {
    visualHashScore: 0,
    spatialColorScore: 0,
    histogramScore: 0,
    aspectScore: 0,
  };
  let bestMatchedTimestampSec: number | undefined;
  let bestDDist = 64;
  let bestADist = 64;
  let bestStructScore = -1;
  let strongTemporalHits = 0;

  const queryTokens =
    precomputedQueryTokens !== undefined ? precomputedQueryTokens : tokenizeSearchText(textQuery || '');
  const canFastPruneHash = minScoreHint >= 45 && queryTokens.length === 0;
  const minFastHash = minScoreHint >= 75 ? 0.59 : 0.38;
  const candidateFrames = candidate.frames || [];
  if (queryFrames.length > 0 && candidateFrames.length > 0) {
    for (let qi = 0; qi < queryFrames.length; qi++) {
      const qf = queryFrames[qi];
      let frameBest = 0;
      for (let ci = 0; ci < candidateFrames.length; ci++) {
        const cf = candidateFrames[ci];
        const dDist = hammingDistanceHex(qf.dHash, cf.dHash);
        const aDist = hammingDistanceHex(qf.aHash, cf.aHash);
        const visualHashScore =
          Math.max(0, 1 - dDist / 64) * 0.62 + Math.max(0, 1 - aDist / 64) * 0.38;
        if (canFastPruneHash && visualHashScore < minFastHash) {
          // Gate scales combined below ~73% when visualHashScore < 0.59 (and ~39% below 0.38); cannot pass minScoreHint
          continue;
        }
        const res = scoreFramePair(qf, cf);
        if (res.combined > frameBest) {
          frameBest = res.combined;
        }
        if (res.combined > bestVisualCombined) {
          bestVisualCombined = res.combined;
          bestBreakdown = res.breakdown;
          bestMatchedTimestampSec = qf.timestampSec;
          bestDDist = dDist;
          bestADist = aDist;
          bestStructScore = typeof res.structScore === 'number' ? res.structScore : -1;
        }
      }
      if (frameBest >= 0.87) {
        strongTemporalHits++;
      }
    }
  }

  // Modest temporal consensus boost only when multiple distinct video frames already strongly agree
  if (queryFrames.length > 1 && strongTemporalHits >= 2 && bestVisualCombined >= 0.89) {
    const consensusBonus = Math.min(0.025, strongTemporalHits * 0.008);
    bestVisualCombined = Math.min(1, bestVisualCombined + consensusBonus);
  }

  // Calibrate true near-exact structural + spatial chroma matches (compressed video/screenshot vs original asset) to 100%
  const structPassesNearExact = bestStructScore < 0 || bestStructScore >= 0.87;
  const isNearExactMatch =
    structPassesNearExact &&
    ((bestDDist <= 5 &&
      bestADist <= 5 &&
      bestBreakdown.spatialColorScore >= 0.90 &&
      bestBreakdown.histogramScore >= 0.82) ||
      (bestBreakdown.visualHashScore >= 0.91 &&
        bestBreakdown.spatialColorScore >= 0.91 &&
        bestBreakdown.histogramScore >= 0.84 &&
        bestBreakdown.aspectScore >= 0.76) ||
      (bestStructScore >= 0.91 &&
        bestBreakdown.spatialColorScore >= 0.89 &&
        bestBreakdown.visualHashScore >= 0.87 &&
        bestBreakdown.aspectScore >= 0.74));

  if (isNearExactMatch) {
    bestVisualCombined = 1;
  }

  let textScore = 0;
  if (queryTokens.length > 0) {
    const targetText = `${candidate.name} ${candidate.folder} ${candidate.format}`.toLowerCase();
    const candidateTokens =
      candidate.tokens && candidate.tokens.length > 0 ? new Set(candidate.tokens) : null;
    let hits = 0;
    for (const qt of queryTokens) {
      if ((candidateTokens && candidateTokens.has(qt)) || targetText.includes(qt)) {
        hits += 1;
      }
    }
    textScore = hits / queryTokens.length;
  }

  let finalScoreRatio = bestVisualCombined;
  if (queryFrames.length === 0 && queryTokens.length > 0) {
    finalScoreRatio = textScore;
  } else if (queryTokens.length > 0) {
    // Do not penalize exact 100% visual matches if optional text wasn't part of filename
    finalScoreRatio = isNearExactMatch
      ? Math.max(bestVisualCombined, bestVisualCombined * 0.8 + textScore * 0.2)
      : bestVisualCombined * 0.8 + textScore * 0.2;
  }

  const scorePct = Math.max(0, Math.min(100, Math.round(finalScoreRatio * 100)));
  const isExactMatch = isNearExactMatch || scorePct >= 95;

  return {
    id: candidate.id,
    name: candidate.name,
    path: candidate.path,
    folder: candidate.folder,
    format: candidate.format,
    sizeBytes: candidate.sizeBytes,
    modifiedAt: candidate.modifiedAt,
    width: candidate.width,
    height: candidate.height,
    thumbnailDataUrl: candidate.thumbnailDataUrl,
    score: scorePct,
    isExactMatch,
    ...(typeof bestMatchedTimestampSec === 'number'
      ? { matchedTimestampSec: bestMatchedTimestampSec }
      : {}),
    matchBreakdown: {
      visualHashScore: Math.round(bestBreakdown.visualHashScore * 100),
      spatialColorScore: Math.round(bestBreakdown.spatialColorScore * 100),
      histogramScore: Math.round(bestBreakdown.histogramScore * 100),
      aspectScore: Math.round(bestBreakdown.aspectScore * 100),
      textScore: Math.round(textScore * 100),
    },
  };
}

const ANIMATED_GIFT_FORMAT_SET = new Set([
  'SVGA',
  'PAG',
  'VAP',
  'YYEVA',
  'MP4',
  'MOV',
  'WEBM',
  'M4V',
  'MKV',
  'AVI',
  'GIF',
  'WEBP',
  'APNG',
  'LOTTIE',
  'TGS',
  'DOTLOTTIE',
  'JSON',
]);

const ORIGINAL_VECTOR_GIFT_FORMAT_SET = new Set([
  'SVGA',
  'PAG',
  'VAP',
  'YYEVA',
  'LOTTIE',
  'TGS',
  'DOTLOTTIE',
  'JSON',
]);

export function getOriginalGiftPriorityRank(format: string): number {
  const fmt = String(format || '').trim().toUpperCase();
  if (ORIGINAL_VECTOR_GIFT_FORMAT_SET.has(fmt)) return 3;
  if (ANIMATED_GIFT_FORMAT_SET.has(fmt)) return 2;
  return 1;
}

export function isAnimatedGiftFormat(format: string): boolean {
  return ANIMATED_GIFT_FORMAT_SET.has(String(format || '').trim().toUpperCase());
}

export function matchesGiftFormatFilter(itemFormat: string, filterFormat: string): boolean {
  const filter = String(filterFormat || 'ALL').trim().toUpperCase();
  if (!filter || filter === 'ALL') return true;
  const fmt = String(itemFormat || '').trim().toUpperCase();
  if (filter === 'GIFT_ONLY') return isAnimatedGiftFormat(fmt);
  if (filter === 'SVGA') return fmt === 'SVGA' || fmt === 'SVGA1' || fmt === 'SVGA2';
  if (filter === 'JPG') return fmt === 'JPG' || fmt === 'JPEG';
  if (filter === 'PNG') return fmt === 'PNG' || fmt === 'APNG';
  if (filter === 'MP4') return fmt === 'MP4' || fmt === 'M4V';
  if (filter === 'LOTTIE') {
    return fmt === 'LOTTIE' || fmt === 'DOTLOTTIE' || fmt === 'JSON' || fmt === 'TGS';
  }
  return fmt === filter;
}

export function rankLocalGiftSearchResults(
  queryFrames: VisualFeatureFrame[],
  candidates: IndexedGiftRecord[],
  options?: {
    textQuery?: string;
    formatFilter?: string;
    limit?: number;
    minScore?: number;
    preferOriginalGiftFormats?: boolean;
  }
): LocalGiftSearchResult[] {
  const fmtFilter = (options?.formatFilter || 'ALL').toUpperCase();
  const limit = options?.limit ?? 40;
  const minScore = options?.minScore ?? 0;
  const preferOriginal = options?.preferOriginalGiftFormats ?? true;
  const precomputedQueryTokens = tokenizeSearchText(options?.textQuery || '');
  const hasText = precomputedQueryTokens.length > 0;
  const skipZeroFrames = queryFrames.length > 0 && !hasText && minScore > 0;

  const scored: LocalGiftSearchResult[] = [];
  for (let i = 0; i < candidates.length; i++) {
    const c = candidates[i];
    const fmt = c.format.toUpperCase();
    if (!matchesGiftFormatFilter(fmt, fmtFilter)) {
      continue;
    }
    if (skipZeroFrames && (!c.frames || c.frames.length === 0)) {
      continue;
    }
    const r = scoreLocalGiftCandidate(
      queryFrames,
      c,
      options?.textQuery,
      precomputedQueryTokens,
      minScore
    );
    if (r.score >= minScore) {
      scored.push(r);
    }
  }

  return scored
    .sort((a, b) => {
      if (preferOriginal && fmtFilter === 'ALL') {
        const aRank = getOriginalGiftPriorityRank(a.format);
        const bRank = getOriginalGiftPriorityRank(b.format);
        if (aRank !== bRank) {
          const closeScores = Math.abs(a.score - b.score) <= 8;
          const bothStrong = a.score >= 88 && b.score >= 88;
          if ((closeScores && Math.max(a.score, b.score) >= 65) || bothStrong) {
            return bRank - aRank;
          }
        }
      }
      return b.score - a.score;
    })
    .slice(0, limit);
}

/**
 * Filters search results strictly to genuine requested gifts (eliminating low-score clutter)
 * and deduplicates across multi-scene video queries while keeping original animated gifts first.
 */
export function filterRequiredGiftMatches<T extends LocalGiftSearchResult>(
  results: T[],
  options?: {
    minScore?: number;
    strictOnly?: boolean;
    hasVisualQuery?: boolean;
    preferOriginalGiftFormats?: boolean;
    limit?: number;
  }
): T[] {
  const strictOnly = options?.strictOnly ?? true;
  const hasVisualQuery = options?.hasVisualQuery ?? true;
  const defaultMin = strictOnly ? (hasVisualQuery ? 85 : 45) : 0;
  const threshold = options?.minScore ?? defaultMin;
  const preferOriginal = options?.preferOriginalGiftFormats ?? true;
  const limit = options?.limit ?? 48;

  const normPct = (v: number | undefined): number => {
    const n = Number(v || 0);
    return n > 0 && n <= 1 ? n * 100 : n;
  };

  const deduped = new Map<string, T>();
  for (const r of results) {
    if (r.score < threshold) continue;
    if (strictOnly && hasVisualQuery && r.matchBreakdown) {
      const textPct = normPct(r.matchBreakdown.textScore);
      const vHashPct = normPct(r.matchBreakdown.visualHashScore);
      const sColorPct = normPct(r.matchBreakdown.spatialColorScore);
      if (textPct < 80 && !r.isExactMatch && (vHashPct < 74 || sColorPct < 76)) {
        continue;
      }
    }
    const key = r.id || `${r.name}::${r.sizeBytes}`;
    const prev = deduped.get(key);
    if (!prev || r.score > prev.score) {
      deduped.set(key, r);
    }
  }

  return Array.from(deduped.values())
    .sort((a, b) => {
      if (preferOriginal) {
        const aRank = getOriginalGiftPriorityRank(a.format);
        const bRank = getOriginalGiftPriorityRank(b.format);
        if (aRank !== bRank) {
          const closeScores = Math.abs(a.score - b.score) <= 8;
          const bothStrong = a.score >= 88 && b.score >= 88;
          if ((closeScores && Math.max(a.score, b.score) >= 75) || bothStrong) {
            return bRank - aRank;
          }
        }
      }
      return b.score - a.score;
    })
    .slice(0, limit);
}

/**
 * Isolates the dense gift subject bounding box inside a screenshot/frame by sampling median outer
 * border color across all 4 corners/edges and ignoring sparse edge UI icons (< 3% row/col density).
 */
export function computeDenseSubjectBoundingBox(
  rgba: Uint8ClampedArray | number[],
  width: number,
  height: number,
  bgColorDistanceThreshold = 38
): { minX: number; minY: number; maxX: number; maxY: number; width: number; height: number } | null {
  if (!rgba || width < 12 || height < 12 || rgba.length < width * height * 4) return null;

  const samplePts: Array<[number, number]> = [
    [0, 0],
    [width - 1, 0],
    [0, height - 1],
    [width - 1, height - 1],
    [Math.floor(width / 2), 0],
    [Math.floor(width / 2), height - 1],
    [0, Math.floor(height / 2)],
    [width - 1, Math.floor(height / 2)],
  ];
  const rSamples: number[] = [];
  const gSamples: number[] = [];
  const bSamples: number[] = [];
  let opaqueCornerCount = 0;

  for (let i = 0; i < samplePts.length; i++) {
    const [sx, sy] = samplePts[i];
    const idx = (sy * width + sx) * 4;
    const a = rgba[idx + 3] ?? 255;
    if (a >= 200) {
      opaqueCornerCount++;
      rSamples.push(rgba[idx] ?? 0);
      gSamples.push(rgba[idx + 1] ?? 0);
      bSamples.push(rgba[idx + 2] ?? 0);
    }
  }
  rSamples.sort((a, b) => a - b);
  gSamples.sort((a, b) => a - b);
  bSamples.sort((a, b) => a - b);
  const useMedianBg = opaqueCornerCount >= 4 && rSamples.length > 0;
  const mid = Math.floor(rSamples.length / 2);
  const bgR = useMedianBg ? rSamples[mid] : 0;
  const bgG = useMedianBg ? gSamples[mid] : 0;
  const bgB = useMedianBg ? bSamples[mid] : 0;

  const rowCounts = new Int32Array(height);
  const colCounts = new Int32Array(width);

  for (let y = 0; y < height; y++) {
    const rowBase = y * width;
    for (let x = 0; x < width; x++) {
      const idx = (rowBase + x) * 4;
      const a = rgba[idx + 3] ?? 255;
      if (a < 24) continue;
      if (useMedianBg) {
        const diff =
          Math.abs((rgba[idx] ?? 0) - bgR) +
          Math.abs((rgba[idx + 1] ?? 0) - bgG) +
          Math.abs((rgba[idx + 2] ?? 0) - bgB);
        if (diff < bgColorDistanceThreshold) continue;
      }
      rowCounts[y]++;
      colCounts[x]++;
    }
  }

  const minRowDensity = Math.max(2, Math.floor(width * 0.04));
  const minColDensity = Math.max(2, Math.floor(height * 0.04));

  let minY = 0;
  while (minY < height && rowCounts[minY] < minRowDensity) minY++;
  let maxY = height - 1;
  while (maxY > minY && rowCounts[maxY] < minRowDensity) maxY--;

  let minX = 0;
  while (minX < width && colCounts[minX] < minColDensity) minX++;
  let maxX = width - 1;
  while (maxX > minX && colCounts[maxX] < minColDensity) maxX--;

  const bw = maxX - minX + 1;
  const bh = maxY - minY + 1;
  if (bw < Math.max(8, width * 0.14) || bh < Math.max(8, height * 0.14)) {
    return null;
  }
  return { minX, minY, maxX, maxY, width: bw, height: bh };
}

/**
 * Generates aspect-normalized subject crop rectangles for uploaded screenshots/images so gifts
 * inside tall mobile portraits (9:16), wide screenshots (e.g. 1600x738), or live-room frames
 * align accurately with 1:1 SVGA/PAG/VAP library files as well as portrait/landscape assets.
 */
export function computeImageRegionCropRects(
  w: number,
  h: number
): Array<{ sx: number; sy: number; sw: number; sh: number; tag: string }> {
  if (w < 64 || h < 64) return [];
  const rects: Array<{ sx: number; sy: number; sw: number; sh: number; tag: string }> = [];
  const seen = new Set<string>();
  const addRect = (sx: number, sy: number, sw: number, sh: number, tag: string) => {
    const rx = Math.max(0, Math.min(w - 1, Math.round(sx)));
    const ry = Math.max(0, Math.min(h - 1, Math.round(sy)));
    const rw = Math.max(16, Math.min(w - rx, Math.round(sw)));
    const rh = Math.max(16, Math.min(h - ry, Math.round(sh)));
    if (rw >= w * 0.94 && rh >= h * 0.94) return;
    const key = `${Math.round(rx / 4)}:${Math.round(ry / 4)}:${Math.round(rw / 4)}:${Math.round(rh / 4)}`;
    if (!seen.has(key)) {
      seen.add(key);
      rects.push({ sx: rx, sy: ry, sw: rw, sh: rh, tag });
    }
  };

  const minDim = Math.min(w, h);
  // 1. Centered 92% square stage (captures 1:1 gifts inside portrait or landscape frames)
  const sq92 = Math.round(minDim * 0.92);
  addRect((w - sq92) / 2, (h - sq92) / 2, sq92, sq92, 'center_sq92');

  // 2. Centered 72% square stage (removes outer room/chat overlays around centered gifts)
  if (w >= 120 && h >= 120) {
    const sq72 = Math.round(minDim * 0.72);
    addRect((w - sq72) / 2, (h - sq72) / 2, sq72, sq72, 'center_sq72');
  }

  // 3. Tall portrait phone screenshot crops (e.g., 738x1600)
  if (h > w * 1.2) {
    addRect((w - sq92) / 2, h * 0.14, sq92, sq92, 'portrait_upper_sq92');
    addRect(w * 0.04, h * 0.10, w * 0.92, h * 0.66, 'portrait_stage_trim');
  }

  // 4. Wide landscape screenshot crops (e.g., 1600x738)
  if (w > h * 1.2) {
    const portraitCoreW = Math.max(64, Math.round(minDim * 0.56));
    const portraitCoreH = Math.round(h * 0.92);
    addRect((w - portraitCoreW) / 2, (h - portraitCoreH) / 2, portraitCoreW, portraitCoreH, 'landscape_portrait_core');
    addRect(w * 0.18, h * 0.04, w * 0.64, h * 0.92, 'landscape_stage_trim');
  }

  return rects;
}

/**
 * Computes final batch inspection counts across all uploaded reference files and matched library files.
 */
export function summarizeBatchMatchResults<
  TRef extends { fileName: string; refId?: string; frames: VisualFeatureFrame[] },
  TMatch extends LocalGiftSearchResult,
>(
  pairs: Array<{ refPayload: TRef; match: TMatch | null }>,
  fallbackResults: TMatch[]
): {
  totalUploadedRefs: number;
  matchedRefsCount: number;
  exactRefsCount: number;
  unmatchedRefsCount: number;
  uniqueMatchedFiles: TMatch[];
} {
  const totalUploadedRefs = pairs.length;
  let matchedRefsCount = 0;
  let exactRefsCount = 0;
  const uniqueById = new Map<string, TMatch>();

  for (let i = 0; i < pairs.length; i++) {
    const m = pairs[i]?.match;
    if (!m) continue;
    matchedRefsCount++;
    if (m.isExactMatch || m.score >= 95) {
      exactRefsCount++;
    }
    const key = m.id || `${m.name}::${m.sizeBytes}`;
    const prev = uniqueById.get(key);
    if (!prev || m.score > prev.score) {
      uniqueById.set(key, m);
    }
  }

  if (pairs.length === 0 && fallbackResults.length > 0) {
    for (let i = 0; i < fallbackResults.length; i++) {
      const m = fallbackResults[i];
      const key = m.id || `${m.name}::${m.sizeBytes}`;
      if (!uniqueById.has(key)) {
        uniqueById.set(key, m);
      }
    }
  }

  return {
    totalUploadedRefs,
    matchedRefsCount,
    exactRefsCount,
    unmatchedRefsCount: Math.max(0, totalUploadedRefs - matchedRefsCount),
    uniqueMatchedFiles: Array.from(uniqueById.values()),
  };
}

// ---------------------------------------------------------------------------
// Browser-Side Reference File Feature Extractor (Image / Video / SVGA)
// Never uploads the original file — only produces compact visual descriptors.
// ---------------------------------------------------------------------------

function hasVisualContrastInFrame(feat: VisualFeatureFrame): boolean {
  let minLum = 255;
  let maxLum = 0;
  let sum = 0;
  const g = feat.colorGrid;
  for (let i = 0; i < g.length; i += 3) {
    const lum = 0.299 * (g[i] || 0) + 0.587 * (g[i + 1] || 0) + 0.114 * (g[i + 2] || 0);
    if (lum < minLum) minLum = lum;
    if (lum > maxLum) maxLum = lum;
    sum += lum;
  }
  const meanLum = sum / Math.max(1, g.length / 3);
  return maxLum - minLum >= 22 && meanLum >= 12;
}

function extractRgbaFromCanvas(
  drawFn: (ctx: CanvasRenderingContext2D, dx: number, dy: number, dw: number, dh: number) => void,
  srcW: number,
  srcH: number,
  skipPreview = false
): { frame: VisualFeatureFrame; previewDataUrl: string } {
  const thumbSize = 96;
  const canvas = document.createElement('canvas');
  canvas.width = thumbSize;
  canvas.height = thumbSize;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable');
  }

  // 1. Fill full 96x96 canvas (no #0b0e1a letterbox padding bias in hashes/grid)
  ctx.clearRect(0, 0, thumbSize, thumbSize);
  drawFn(ctx, 0, 0, thumbSize, thumbSize);
  const imgData = ctx.getImageData(0, 0, thumbSize, thumbSize);
  const frame = computeVisualFeaturesFromRgba(imgData.data, thumbSize, thumbSize);
  frame.aspectRatio = srcH > 0 ? Number((srcW / srcH).toFixed(3)) : 1;
  frame.rgba48 = downsampleRgbaTo48(imgData.data, thumbSize, thumbSize);

  if (skipPreview) {
    return { frame, previewDataUrl: '' };
  }

  // 2. Render clean aspect-fitted JPEG thumbnail for UI display
  ctx.fillStyle = '#0b0e1a';
  ctx.fillRect(0, 0, thumbSize, thumbSize);
  const scale = Math.min(thumbSize / Math.max(1, srcW), thumbSize / Math.max(1, srcH));
  const dw = Math.max(1, Math.round(srcW * scale));
  const dh = Math.max(1, Math.round(srcH * scale));
  const dx = Math.round((thumbSize - dw) / 2);
  const dy = Math.round((thumbSize - dh) / 2);
  drawFn(ctx, dx, dy, dw, dh);

  return {
    frame,
    previewDataUrl: canvas.toDataURL('image/jpeg', 0.84),
  };
}

function drawFittedImageOnCanvas(
  ctx: CanvasRenderingContext2D,
  source: CanvasImageSource,
  srcW: number,
  srcH: number,
  targetSize = 96
): VisualFeatureFrame {
  // Stretch directly onto targetSize x targetSize so 100% of grid pixels belong to actual subject (no blank margins),
  // while keeping true aspect ratio on feat.aspectRatio.
  ctx.clearRect(0, 0, targetSize, targetSize);
  ctx.drawImage(source, 0, 0, targetSize, targetSize);
  const imgData = ctx.getImageData(0, 0, targetSize, targetSize);
  const feat = computeVisualFeaturesFromRgba(imgData.data, targetSize, targetSize);
  feat.aspectRatio = srcH > 0 ? Number((srcW / srcH).toFixed(3)) : 1;
  feat.rgba48 = downsampleRgbaTo48(imgData.data, targetSize, targetSize);
  return feat;
}

function drawFittedRegionOnCanvas(
  ctx: CanvasRenderingContext2D,
  source: CanvasImageSource,
  sx: number,
  sy: number,
  sw: number,
  sh: number,
  targetSize = 96
): VisualFeatureFrame {
  ctx.clearRect(0, 0, targetSize, targetSize);
  ctx.drawImage(source, sx, sy, sw, sh, 0, 0, targetSize, targetSize);
  const imgData = ctx.getImageData(0, 0, targetSize, targetSize);
  const feat = computeVisualFeaturesFromRgba(imgData.data, targetSize, targetSize);
  feat.aspectRatio = sh > 0 ? Number((sw / sh).toFixed(3)) : 1;
  feat.rgba48 = downsampleRgbaTo48(imgData.data, targetSize, targetSize);
  return feat;
}

/** Extracts largest embedded PNG/JPG sprites inside a raw SVGA binary without remote calls. */
async function extractEmbeddedImagesFromSvgaBuffer(buf: ArrayBuffer): Promise<Blob[]> {
  let bytes = new Uint8Array(buf);
  // Attempt zlib inflate using DecompressionStream if SVGA 2.0 compressed
  if (bytes.length > 2 && bytes[0] === 0x78 && typeof DecompressionStream !== 'undefined') {
    try {
      const ds = new DecompressionStream('deflate');
      const writer = ds.writable.getWriter();
      writer.write(bytes);
      writer.close();
      const outBuf = await new Response(ds.readable).arrayBuffer();
      bytes = new Uint8Array(outBuf);
    } catch {
      // keep raw bytes if inflate fails
    }
  }

  const blobs: Blob[] = [];
  // Scan for PNG signatures (89 50 4E 47 0D 0A 1A 0A ... 49 45 4E 44 AE 42 60 82)
  for (let i = 0; i < bytes.length - 16; i++) {
    if (
      bytes[i] === 0x89 &&
      bytes[i + 1] === 0x50 &&
      bytes[i + 2] === 0x4e &&
      bytes[i + 3] === 0x47 &&
      bytes[i + 4] === 0x0d &&
      bytes[i + 5] === 0x0a &&
      bytes[i + 6] === 0x1a &&
      bytes[i + 7] === 0x0a
    ) {
      let end = -1;
      for (let j = i + 8; j < bytes.length - 7; j++) {
        if (
          bytes[j] === 0x49 &&
          bytes[j + 1] === 0x45 &&
          bytes[j + 2] === 0x4e &&
          bytes[j + 3] === 0x44 &&
          bytes[j + 4] === 0xae &&
          bytes[j + 5] === 0x42 &&
          bytes[j + 6] === 0x60 &&
          bytes[j + 7] === 0x82
        ) {
          end = j + 8;
          break;
        }
      }
      if (end > i + 24) {
        blobs.push(new Blob([bytes.slice(i, end)], { type: 'image/png' }));
        i = end - 1;
        if (blobs.length >= 6) break;
      }
    }
  }
  return blobs;
}

/**
 * Decodes ANY SVGA buffer safely: SVGA 1.x ZIP (`movie.spec` / `movie.binary`),
 * SVGA 2.0 zlib (`0x78`), raw uncompressed protobuf, or raw deflate.
 */
export async function decodeSvgaRawBytesToMovie(rawBytes: Uint8Array): Promise<SvgaMovie> {
  if (!rawBytes || rawBytes.byteLength === 0) {
    throw new Error('Empty SVGA buffer');
  }
  // SVGA 1.x ZIP container (PK..)
  if (rawBytes[0] === 0x50 && rawBytes[1] === 0x4b) {
    const zip = await JSZipCtor.loadAsync(rawBytes);
    const binEntry = zip.file('movie.binary') || zip.file(/movie\.binary$/i)[0];
    if (binEntry) {
      const binBytes = await binEntry.async('uint8array');
      const movie = parseMovie(binBytes);
      for (const entry of Object.values(zip.files) as any[]) {
        if (!entry.dir && /\.(png|jpe?g|webp|gif)$/i.test(entry.name)) {
          const base = (entry.name.split('/').pop() || entry.name).replace(/\.(png|jpe?g|webp|gif)$/i, '');
          const data = await entry.async('uint8array');
          if (!movie.im[base]) movie.im[base] = data;
        }
      }
      return normalizeSvgaMovieLayoutAndTransforms(movie);
    }
    return normalizeSvgaMovieLayoutAndTransforms(await parseSvga1ZipToMovie(rawBytes));
  }

  // SVGA 2.0 zlib header (0x78 ...)
  if (rawBytes[0] === 0x78) {
    try {
      return parseMovie(pako.inflate(rawBytes));
    } catch {
      try {
        return parseMovie(pako.inflateRaw(rawBytes));
      } catch {}
    }
  }

  // Fallback: uncompressed protobuf or inflate
  try {
    const direct = parseMovie(rawBytes);
    if ((direct.sp && direct.sp.length > 0) || Object.keys(direct.im || {}).length > 0) {
      return direct;
    }
  } catch {}

  try {
    return parseMovie(pako.inflate(rawBytes));
  } catch {
    return parseMovie(pako.inflateRaw(rawBytes));
  }
}

/**
 * Finds the most visually populated frame indices across an SvgaMovie timeline
 * so fade-in/fade-out blank frames are skipped and the gift's main visual climax is captured first.
 */
export function findPeakVisibleFrameIndicesForMovie(
  movie: SvgaMovie,
  maxSamples = 4
): number[] {
  const totalFrames = Math.max(1, Math.round(movie?.n || 1));
  const scores = new Float64Array(totalFrames);
  const matteSourceKeys = new Set<string>();
  for (const sp of movie?.sp || []) {
    if (sp?.mk) matteSourceKeys.add(sp.mk);
  }

  for (const s of movie?.sp || []) {
    if (!s?.fr) continue;
    if (s.key && matteSourceKeys.has(s.key)) continue;
    const raw = movie?.im?.[s.key];
    const dim = readImageDimensionsFromBytes(raw);
    const defaultArea = dim ? dim.w * dim.h : 10000;
    const len = Math.min(totalFrames, s.fr.length);
    for (let f = 0; f < len; f++) {
      const fe = s.fr[f];
      if (!fe || !(fe.a > 0.03)) continue;
      const area = Math.max(100, (fe.w || dim?.w || 100) * (fe.h || dim?.h || 100), defaultArea * 0.5);
      scores[f] += fe.a * area;
    }
  }

  let globalBestIdx = Math.floor(totalFrames * 0.5);
  let globalBestScore = -1;
  for (let f = 0; f < totalFrames; f++) {
    if (scores[f] > globalBestScore) {
      globalBestScore = scores[f];
      globalBestIdx = f;
    }
  }

  const chosen: number[] = [globalBestIdx];
  const bands = [
    [0.12, 0.36],
    [0.36, 0.65],
    [0.65, 0.92],
  ];

  for (const [startRatio, endRatio] of bands) {
    if (chosen.length >= maxSamples) break;
    const fStart = Math.max(0, Math.floor(totalFrames * startRatio));
    const fEnd = Math.min(totalFrames - 1, Math.ceil(totalFrames * endRatio));
    let bestInBand = fStart;
    let bestBandScore = -1;
    for (let f = fStart; f <= fEnd; f++) {
      if (scores[f] > bestBandScore) {
        bestBandScore = scores[f];
        bestInBand = f;
      }
    }
    if (!chosen.includes(bestInBand)) {
      chosen.push(bestInBand);
    }
  }

  return chosen.slice(0, maxSamples);
}

/**
 * Renders peak composite frames + largest individual sprites from an SvgaMovie (SVGA or PAG)
 * so both full gift animations and single-layer screenshots match accurately.
 */
export async function extractSvgaMovieVisualFeatures(
  movie: SvgaMovie
): Promise<{
  width: number;
  height: number;
  frames: VisualFeatureFrame[];
  previewDataUrl: string;
}> {
  const W = Math.max(1, Math.round(movie.w || 300));
  const H = Math.max(1, Math.round(movie.h || 300));
  const imgElements: Record<string, HTMLImageElement> = {};
  const entries = Object.entries(movie.im || {});

  await Promise.all(
    entries.map(
      ([k, raw]) =>
        new Promise<void>((resolve) => {
          if (!raw || raw.byteLength === 0) {
            resolve();
            return;
          }
          const mime =
            raw[0] === 0x52 && raw[1] === 0x49 && raw[8] === 0x57
              ? 'image/webp'
              : raw[0] === 0xff && raw[1] === 0xd8
                ? 'image/jpeg'
                : 'image/png';
          const url = URL.createObjectURL(new Blob([raw as unknown as BlobPart], { type: mime }));
          const img = new Image();
          img.onload = () => {
            imgElements[k] = img;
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

  const frames: VisualFeatureFrame[] = [];
  let previewDataUrl = '';

  const compCanvas = document.createElement('canvas');
  compCanvas.width = W;
  compCanvas.height = H;
  const compCtx = compCanvas.getContext('2d');

  const thumbCanvas = document.createElement('canvas');
  thumbCanvas.width = 96;
  thumbCanvas.height = 96;
  const thumbCtx = thumbCanvas.getContext('2d');

  if (compCtx && thumbCtx && (movie.sp?.length || 0) > 0) {
    const matteSourceKeys = new Set<string>();
    for (const sp of movie.sp || []) {
      if (sp?.mk) matteSourceKeys.add(sp.mk);
    }
    const peakIndices = findPeakVisibleFrameIndicesForMovie(movie, 4);
    for (let idx = 0; idx < peakIndices.length; idx++) {
      const f = peakIndices[idx];
      compCtx.setTransform(1, 0, 0, 1, 0, 0);
      compCtx.clearRect(0, 0, W, H);
      let drawnCount = 0;

      for (const s of movie.sp || []) {
        if (s.key && matteSourceKeys.has(s.key)) continue;
        const fe = s.fr?.[f];
        const img = imgElements[s.key];
        if (!fe || !(fe.a > 0.01) || !img) continue;
        compCtx.save();
        compCtx.globalAlpha = Math.max(0, Math.min(1, fe.a));
        const t = fe.t || [1, 0, 0, 1, 0, 0];
        compCtx.transform(t[0] ?? 1, t[1] ?? 0, t[2] ?? 0, t[3] ?? 1, t[4] ?? 0, t[5] ?? 0);
        if (fe.clipPath && typeof Path2D !== 'undefined') {
          try {
            compCtx.clip(new Path2D(fe.clipPath));
          } catch {}
        }
        compCtx.drawImage(
          img,
          fe.x || 0,
          fe.y || 0,
          fe.w || img.naturalWidth || W,
          fe.h || img.naturalHeight || H
        );
        compCtx.restore();
        drawnCount++;
      }

      if (drawnCount > 0) {
        const feat = drawFittedImageOnCanvas(thumbCtx, compCanvas, W, H, 96);
        frames.push(feat);
        if (idx === 0) {
          try {
            const probeData = thumbCtx.getImageData(0, 0, 96, 96).data;
            const fgBox = detectForegroundBoundingBox(probeData, 96, 96, {
              alphaThreshold: 20,
              bgColorDistanceThreshold: 36,
              sampleCornerBg: true,
            });
            if (fgBox && (fgBox.width < 82 || fgBox.height < 82) && fgBox.width >= 14 && fgBox.height >= 14) {
              const sx = Math.max(0, Math.floor((fgBox.minX / 96) * W));
              const sy = Math.max(0, Math.floor((fgBox.minY / 96) * H));
              const sw = Math.min(W - sx, Math.max(12, Math.ceil((fgBox.width / 96) * W)));
              const sh = Math.min(H - sy, Math.max(12, Math.ceil((fgBox.height / 96) * H)));
              thumbCtx.clearRect(0, 0, 96, 96);
              thumbCtx.drawImage(compCanvas, sx, sy, sw, sh, 0, 0, 96, 96);
              const tightData = thumbCtx.getImageData(0, 0, 96, 96).data;
              const tightFeat = computeVisualFeaturesFromRgba(tightData, 96, 96);
              tightFeat.aspectRatio = sh > 0 ? Number((sw / sh).toFixed(3)) : 1;
              frames.push(tightFeat);
            }
          } catch {}
        }
        if (!previewDataUrl) {
          thumbCtx.fillStyle = '#0b0e1a';
          thumbCtx.fillRect(0, 0, 96, 96);
          const sc = Math.min(96 / Math.max(1, W), 96 / Math.max(1, H));
          const dw = Math.max(1, Math.round(W * sc));
          const dh = Math.max(1, Math.round(H * sc));
          thumbCtx.drawImage(compCanvas, Math.round((96 - dw) / 2), Math.round((96 - dh) / 2), dw, dh);
          previewDataUrl = thumbCanvas.toDataURL('image/jpeg', 0.85);
        }
      }
    }
  }

  // Only fall back to individual raw sprite textures if composite rendering yielded 0 frames
  // (avoids unrelated gifts matching on shared glow/sparkle assets).
  if (frames.length === 0 && thumbCtx) {
    const sortedSprites = Object.values(imgElements).sort(
      (a, b) =>
        (b.naturalWidth || 1) * (b.naturalHeight || 1) -
        (a.naturalWidth || 1) * (a.naturalHeight || 1)
    );
    for (const spImg of sortedSprites.slice(0, 2)) {
      const sw = spImg.naturalWidth || 96;
      const sh = spImg.naturalHeight || 96;
      const feat = drawFittedImageOnCanvas(thumbCtx, spImg, sw, sh, 96);
      frames.push(feat);
      if (!previewDataUrl) {
        previewDataUrl = thumbCanvas.toDataURL('image/jpeg', 0.85);
      }
    }
  }

  return { width: W, height: H, frames, previewDataUrl };
}

/**
 * Composites RGB + Alpha regions of a VAP / YYEVA frame onto a 96x96 canvas
 * with alpha transparency masking (removing color bleed outside the gift silhouette).
 */
export function compositeVapFrameOn96Canvas(
  source: CanvasImageSource,
  srcW: number,
  srcH: number,
  vapMeta: VapYyevaMeta,
  outCanvas: HTMLCanvasElement,
  outCtx: CanvasRenderingContext2D,
  alphaCanvas: HTMLCanvasElement,
  alphaCtx: CanvasRenderingContext2D,
  includeRgba48 = false
): {
  feat: VisualFeatureFrame;
  rgba: Uint8ClampedArray;
  aspectW: number;
  aspectH: number;
  energy: number;
} {
  const rx = Math.max(0, Math.min(srcW - 1, Math.round(vapMeta.c?.[0] ?? 0)));
  const ry = Math.max(0, Math.min(srcH - 1, Math.round(vapMeta.c?.[1] ?? 0)));
  const rw = Math.max(1, Math.min(srcW - rx, Math.round(vapMeta.c?.[2] ?? srcW)));
  const rh = Math.max(1, Math.min(srcH - ry, Math.round(vapMeta.c?.[3] ?? srcH)));

  outCanvas.width = 96;
  outCanvas.height = 96;
  outCtx.clearRect(0, 0, 96, 96);
  outCtx.drawImage(source, rx, ry, rw, rh, 0, 0, 96, 96);
  const rgbImg = outCtx.getImageData(0, 0, 96, 96);
  const rData = rgbImg.data;

  if (vapMeta.a && vapMeta.a.length >= 4 && vapMeta.a[2] > 0 && vapMeta.a[3] > 0) {
    const ax = Math.max(0, Math.min(srcW - 1, Math.round(vapMeta.a[0])));
    const ay = Math.max(0, Math.min(srcH - 1, Math.round(vapMeta.a[1])));
    const aw = Math.max(1, Math.min(srcW - ax, Math.round(vapMeta.a[2])));
    const ah = Math.max(1, Math.min(srcH - ay, Math.round(vapMeta.a[3])));
    alphaCanvas.width = 96;
    alphaCanvas.height = 96;
    alphaCtx.clearRect(0, 0, 96, 96);
    alphaCtx.drawImage(source, ax, ay, aw, ah, 0, 0, 96, 96);
    const aData = alphaCtx.getImageData(0, 0, 96, 96).data;
    for (let i = 0; i < rData.length; i += 4) {
      const aLum = Math.round(0.299 * aData[i] + 0.587 * aData[i + 1] + 0.114 * aData[i + 2]);
      if (aLum < 10) {
        rData[i] = 0;
        rData[i + 1] = 0;
        rData[i + 2] = 0;
        rData[i + 3] = 0;
      } else {
        rData[i + 3] = aLum;
      }
    }
    outCtx.putImageData(rgbImg, 0, 0);
  }

  const feat = computeVisualFeaturesFromRgba(rData, 96, 96);
  feat.aspectRatio = rh > 0 ? Number((rw / rh).toFixed(3)) : 1;
  if (includeRgba48) {
    feat.rgba48 = downsampleRgbaTo48(rData, 96, 96);
  }
  let energy = 0;
  for (let i = 0; i < feat.colorGrid.length; i++) energy += feat.colorGrid[i];
  return { feat, rgba: rData, aspectW: rw, aspectH: rh, energy };
}

/**
 * Probes a proportional low-res frame from a decoded video/image to auto-detect unboxed
 * VAP (1.5x asymmetric) or YYEVA / Dual-Channel (2x side-by-side) RGB+Alpha layouts.
 */
export function detectUnboxedVapMetaFromSource(
  source: CanvasImageSource,
  vw: number,
  vh: number,
  fileExt = ''
): VapYyevaMeta | null {
  if (vw < 32 || vh < 32) return null;
  const extLow = fileExt.toLowerCase().replace(/^\./, '');
  if (extLow !== 'vap' && extLow !== 'yyeva' && vw < vh * 1.1 && vh < vw * 1.1) {
    return null;
  }
  const scale = Math.min(1, 144 / Math.max(vw, vh));
  const pw = Math.max(12, Math.round(vw * scale) & ~1);
  const ph = Math.max(12, Math.round(vh * scale) & ~1);
  const probeCanvas = document.createElement('canvas');
  probeCanvas.width = pw;
  probeCanvas.height = ph;
  const probeCtx = probeCanvas.getContext('2d', { willReadFrequently: true });
  if (!probeCtx) return null;
  probeCtx.drawImage(source, 0, 0, pw, ph);
  const rgba = probeCtx.getImageData(0, 0, pw, ph).data;
  const res = detectAlphaLayoutFromRgbaFrame(rgba, pw, ph, extLow);
  if (!res.meta) return null;

  const sx = vw / pw;
  const sy = vh / ph;
  const scaled: VapYyevaMeta = {
    ...res.meta,
    c: [
      Math.round(res.meta.c[0] * sx),
      Math.round(res.meta.c[1] * sy),
      Math.round(res.meta.c[2] * sx),
      Math.round(res.meta.c[3] * sy),
    ],
    a: [
      Math.round(res.meta.a[0] * sx),
      Math.round(res.meta.a[1] * sy),
      Math.round(res.meta.a[2] * sx),
      Math.round(res.meta.a[3] * sy),
    ],
    videoW: vw,
    videoH: vh,
  };
  return clampMetaToVideoBounds(scaled, vw, vh);
}

/**
 * Renders compiled Tencent PAG frames via libpag WASM and extracts full + tight-foreground visual features.
 */
export async function extractRenderedPagVisualFeatures(
  rawBytes: Uint8Array,
  sampleRatios: number[] = [0.28, 0.5, 0.72],
  denseVerifyMode = false
): Promise<{
  width: number;
  height: number;
  frames: VisualFeatureFrame[];
  previewDataUrl: string;
} | null> {
  const rendered = await renderPagSampleFrames(rawBytes, sampleRatios, 192);
  if (!rendered || rendered.frames.length === 0) return null;

  const outFrames: VisualFeatureFrame[] = [];
  let previewDataUrl = '';
  let bestEnergy = -1;
  const tmpCanvas = document.createElement('canvas');
  const tmpCtx = tmpCanvas.getContext('2d', { willReadFrequently: true });

  for (let idx = 0; idx < rendered.frames.length; idx++) {
    const rf = rendered.frames[idx];
    const { frame, previewDataUrl: pUrl } = extractRgbaFromCanvas(
      (ctx, dx, dy, dw, dh) => {
        if (tmpCtx) {
          tmpCanvas.width = rf.width;
          tmpCanvas.height = rf.height;
          tmpCtx.putImageData(
            new ImageData(new Uint8ClampedArray(rf.rgba), rf.width, rf.height),
            0,
            0
          );
          ctx.drawImage(tmpCanvas, dx, dy, dw, dh);
        }
      },
      rf.width,
      rf.height
    );
    frame.aspectRatio =
      rendered.height > 0 ? Number((rendered.width / rendered.height).toFixed(3)) : 1;
    outFrames.push(frame);

    const energy = frame.colorGrid.reduce((acc, v) => acc + v, 0);
    if (energy > bestEnergy || !previewDataUrl) {
      bestEnergy = energy;
      previewDataUrl = pUrl;
    }

    if ((idx === 0 || denseVerifyMode) && tmpCtx) {
      const fgBox = detectForegroundBoundingBox(rf.rgba, rf.width, rf.height, {
        alphaThreshold: 20,
        bgColorDistanceThreshold: 36,
        sampleCornerBg: false,
      });
      if (
        fgBox &&
        (fgBox.width < rf.width * 0.85 || fgBox.height < rf.height * 0.85) &&
        fgBox.width >= 16 &&
        fgBox.height >= 16
      ) {
        const { frame: tightFrame } = extractRgbaFromCanvas(
          (ctx, dx, dy, dw, dh) => {
            ctx.drawImage(
              tmpCanvas,
              fgBox.minX,
              fgBox.minY,
              fgBox.width,
              fgBox.height,
              dx,
              dy,
              dw,
              dh
            );
          },
          fgBox.width,
          fgBox.height
        );
        outFrames.push(tightFrame);
      }
    }
  }

  return outFrames.length > 0
    ? { width: rendered.width, height: rendered.height, frames: outFrames, previewDataUrl }
    : null;
}

function yieldToMainThreadRef(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

function withRefTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label} timed out`)), timeoutMs);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

let _activeRefVideoDecodes = 0;
const _refVideoDecodeWaiters: Array<() => void> = [];
async function withReferenceVideoSlot<T>(fn: () => Promise<T>): Promise<T> {
  if (_activeRefVideoDecodes >= 2) {
    await new Promise<void>((res) => _refVideoDecodeWaiters.push(res));
  }
  _activeRefVideoDecodes++;
  try {
    return await fn();
  } finally {
    _activeRefVideoDecodes = Math.max(0, _activeRefVideoDecodes - 1);
    const next = _refVideoDecodeWaiters.shift();
    if (next) next();
  }
}

export async function extractReferenceVisualFeatures(
  file: File
): Promise<ReferenceQueryPayload> {
  const lower = file.name.toLowerCase();
  const ext = lower.split('.').pop() || '';
  const isSvga = ext === 'svga';
  const isPag = ext === 'pag';
  const isLottie =
    ext === 'lottie' || ext === 'dotlottie' || ext === 'tgs' || ext === 'json';
  const isVapOrYyeva = ext === 'vap' || ext === 'yyeva';
  const isVideo =
    isVapOrYyeva ||
    file.type.startsWith('video/') ||
    /\.(mp4|webm|mov|m4v|mkv)$/i.test(lower);

  if (isSvga || isPag || isLottie) {
    const buf = await file.arrayBuffer();
    const rawBytes = new Uint8Array(buf);

    if (isLottie) {
      if (ext === 'json') {
        try {
          const headText = new TextDecoder().decode(rawBytes.subarray(0, Math.min(rawBytes.length, 8192)));
          if (!headText.includes('"layers"') && !headText.includes('"fr"')) {
            return {
              fileName: file.name,
              fileType: 'unknown',
              width: 0,
              height: 0,
              frames: [],
              previewDataUrl: '',
              textQuery: file.name.replace(/\.[^.]+$/, ''),
            };
          }
        } catch {}
      }
      try {
        const dec = await decodeUniversalFileToSvgaMovie(buf, file.name);
        const extracted = await extractSvgaMovieVisualFeatures(dec.movie);
        if (extracted.frames.length > 0) {
          return {
            fileName: file.name,
            fileType: 'svga',
            width: extracted.width,
            height: extracted.height,
            frames: extracted.frames,
            previewDataUrl: extracted.previewDataUrl,
          };
        }
      } catch {}
    }

    try {
      if (isPag) {
        const pagDecoded = await decodePagBinaryToMovie(rawBytes);
        const movie = pagDecoded.svgaMovie;
        if (
          pagDecoded.isCustomDecomposedManifest &&
          (movie.sp?.length || 0) > 0 &&
          Object.keys(movie.im || {}).length > 0
        ) {
          const extracted = await extractSvgaMovieVisualFeatures(movie);
          if (extracted.frames.length > 0) {
            return {
              fileName: file.name,
              fileType: 'svga',
              width: extracted.width,
              height: extracted.height,
              frames: extracted.frames,
              previewDataUrl: extracted.previewDataUrl,
            };
          }
        }
        // Standard compiled Tencent PAG -> render real animation frames via libpag WASM
        const pagRendered = await extractRenderedPagVisualFeatures(rawBytes);
        if (pagRendered && pagRendered.frames.length > 0) {
          return {
            fileName: file.name,
            fileType: 'svga',
            width: pagRendered.width,
            height: pagRendered.height,
            frames: pagRendered.frames,
            previewDataUrl: pagRendered.previewDataUrl,
          };
        }
      } else if (isSvga) {
        const movie = await decodeSvgaRawBytesToMovie(rawBytes);
        const extracted = await extractSvgaMovieVisualFeatures(movie);
        if (extracted.frames.length > 0) {
          return {
            fileName: file.name,
            fileType: 'svga',
            width: extracted.width,
            height: extracted.height,
            frames: extracted.frames,
            previewDataUrl: extracted.previewDataUrl,
          };
        }
      }
    } catch {
      // Fallback to raw embedded PNG scan below
    }

    const spriteBlobs = await extractEmbeddedImagesFromSvgaBuffer(buf);
    if (spriteBlobs.length > 0) {
      spriteBlobs.sort((a, b) => b.size - a.size);
      const topBlob = spriteBlobs[0];
      const url = URL.createObjectURL(topBlob);
      try {
        const img = await new Promise<HTMLImageElement>((resolve, reject) => {
          const el = new Image();
          const timer = setTimeout(() => reject(new Error('SVGA sprite decode timeout')), 3500);
          el.onload = () => {
            clearTimeout(timer);
            resolve(el);
          };
          el.onerror = () => {
            clearTimeout(timer);
            reject(new Error('Failed to decode SVGA sprite'));
          };
          el.src = url;
        });
        const canvas = document.createElement('canvas');
        canvas.width = 96;
        canvas.height = 96;
        const ctx = canvas.getContext('2d')!;
        const frame = drawFittedImageOnCanvas(
          ctx,
          img,
          img.naturalWidth || 96,
          img.naturalHeight || 96,
          96
        );
        return {
          fileName: file.name,
          fileType: 'svga',
          width: img.naturalWidth || 96,
          height: img.naturalHeight || 96,
          frames: [frame],
          previewDataUrl: canvas.toDataURL('image/jpeg', 0.85),
        };
      } finally {
        URL.revokeObjectURL(url);
      }
    }
    return {
      fileName: file.name,
      fileType: 'svga',
      width: 0,
      height: 0,
      frames: [],
      previewDataUrl: '',
      textQuery: file.name.replace(/\.[^.]+$/, ''),
    };
  }

  if (isVideo) {
    let vapMeta: VapYyevaMeta | null = null;
    try {
      const headSlice = await file.slice(0, Math.min(file.size, 128 * 1024)).arrayBuffer();
      vapMeta = readMeta(new Uint8Array(headSlice));
      if (!vapMeta && file.size > 128 * 1024) {
        const tailLen = Math.min(file.size, 1024 * 1024);
        const tailSlice = await file
          .slice(Math.max(0, file.size - tailLen), file.size)
          .arrayBuffer();
        vapMeta = readMeta(new Uint8Array(tailSlice));
      }
    } catch {}

    const mediaBlob = isVapOrYyeva ? file.slice(0, file.size, 'video/mp4') : file;
    return await withReferenceVideoSlot(async () => {
    const url = URL.createObjectURL(mediaBlob);
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'metadata';
    video.src = url;
    try {
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('Video load timeout')), 5000);
        video.onloadedmetadata = () => {
          clearTimeout(timer);
          resolve();
        };
        video.onerror = () => {
          clearTimeout(timer);
          reject(new Error('Cannot decode reference video'));
        };
      });

      const vw = video.videoWidth || 300;
      const vh = video.videoHeight || 300;
      const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 1;
      if (vapMeta) {
        vapMeta = clampMetaToVideoBounds(vapMeta, vw, vh);
      }

      // Single VAP/YYEVA gifts sample 8-12 keyframes;
      // multi-gift MP4/MOV/WebM screen recordings scan densely across up to 32 timeline points.
      const timelineSteps = isVapOrYyeva || vapMeta
        ? Math.max(8, Math.min(12, Math.ceil(duration * 1.8)))
        : Math.max(10, Math.min(32, Math.ceil(duration * 1.8)));
      const sampleRatios: number[] = [];
      for (let sIdx = 0; sIdx < timelineSteps; sIdx++) {
        const ratio = isVapOrYyeva || vapMeta
          ? 0.14 + (sIdx / Math.max(1, timelineSteps - 1)) * 0.74
          : 0.02 + (sIdx / Math.max(1, timelineSteps - 1)) * 0.96;
        sampleRatios.push(ratio);
      }

      const frames: VisualFeatureFrame[] = [];
      const rawScenes: VideoSceneSample[] = [];
      let previewDataUrl = '';
      let bestPreviewEnergy = -1;

      const canvas = document.createElement('canvas');
      canvas.width = 96;
      canvas.height = 96;
      const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
      const alphaCanvas = document.createElement('canvas');
      alphaCanvas.width = 96;
      alphaCanvas.height = 96;
      const alphaCtx = alphaCanvas.getContext('2d', { willReadFrequently: true })!;

      const motionW = 96;
      const motionH = 96;
      const motionCanvas = !vapMeta && vw >= 120 && vh >= 120 ? document.createElement('canvas') : null;
      if (motionCanvas) {
        motionCanvas.width = motionW;
        motionCanvas.height = motionH;
      }
      const motionCtx = motionCanvas ? motionCanvas.getContext('2d', { willReadFrequently: true }) : null;
      let prevMotionRgba: Uint8ClampedArray | null = null;
      const avgMotionSum = motionCanvas ? new Float32Array(motionW * motionH * 4) : null;
      let avgMotionCount = 0;
      let sliceStartMs = typeof performance !== 'undefined' ? performance.now() : 0;
      let unboxedDetectAttempts = 0;

      for (let i = 0; i < sampleRatios.length; i++) {
        const targetSec = Math.min(Math.max(0, duration - 0.03), duration * sampleRatios[i]);
        await new Promise<void>((resolve) => {
          let done = false;
          const finish = () => {
            if (done) return;
            done = true;
            clearTimeout(timer);
            video.removeEventListener('seeked', finish);
            resolve();
          };
          const timer = setTimeout(finish, 700);
          video.addEventListener('seeked', finish);
          try {
            video.currentTime = targetSec;
          } catch {
            finish();
          }
        });
        if (video.readyState < 2) continue;

        const secRounded = Number(targetSec.toFixed(2));
        const sceneFrames: VisualFeatureFrame[] = [];
        let scenePreviewBounds: [number, number, number, number] | null = null;
        let sceneThumbUrl = '';

        // Auto-detect unboxed dual-channel/asymmetric VAP/YYEVA layout across early visible frames
        if (!vapMeta && (isVapOrYyeva || vw >= vh * 1.15) && unboxedDetectAttempts < 3) {
          unboxedDetectAttempts++;
          const detected = detectUnboxedVapMetaFromSource(video, vw, vh, ext);
          if (detected) {
            vapMeta = detected;
          }
        }

        // 1. If VAP/YYEVA RGB region (vapMeta.c) is known, composite RGB masked by Alpha
        if (vapMeta?.c && vapMeta.c.length >= 4) {
          const [rx, ry, rw, rh] = vapMeta.c;
          if (rw > 0 && rh > 0) {
            const comp = compositeVapFrameOn96Canvas(
              video,
              vw,
              vh,
              vapMeta,
              canvas,
              ctx,
              alphaCanvas,
              alphaCtx,
              true
            );
            comp.feat.timestampSec = secRounded;
            if (hasVisualContrastInFrame(comp.feat)) {
              frames.push(comp.feat);
              sceneFrames.push(comp.feat);
              scenePreviewBounds = [rx, ry, rw, rh];
              if (comp.energy > bestPreviewEnergy || !previewDataUrl) {
                bestPreviewEnergy = comp.energy;
                sceneThumbUrl = canvas.toDataURL('image/jpeg', 0.78);
                previewDataUrl = sceneThumbUrl;
              }
              const fgBox = detectForegroundBoundingBox(comp.rgba, 96, 96, {
                alphaThreshold: 20,
                bgColorDistanceThreshold: 36,
                sampleCornerBg: false,
              });
              if (
                fgBox &&
                (fgBox.width < 82 || fgBox.height < 82) &&
                fgBox.width >= 14 &&
                fgBox.height >= 14
              ) {
                const subW = Math.min(rw - Math.floor((fgBox.minX / 96) * rw), Math.max(12, Math.ceil((fgBox.width / 96) * rw)));
                const subH = Math.min(rh - Math.floor((fgBox.minY / 96) * rh), Math.max(12, Math.ceil((fgBox.height / 96) * rh)));
                const subX = rx + Math.max(0, Math.floor((fgBox.minX / 96) * rw));
                const subY = ry + Math.max(0, Math.floor((fgBox.minY / 96) * rh));
                const subMeta: VapYyevaMeta = {
                  ...vapMeta,
                  c: [subX, subY, subW, subH],
                  a:
                    vapMeta.a && vapMeta.a.length >= 4 && vapMeta.a[2] > 0 && vapMeta.a[3] > 0
                      ? [
                          vapMeta.a[0] + Math.max(0, Math.floor((fgBox.minX / 96) * vapMeta.a[2])),
                          vapMeta.a[1] + Math.max(0, Math.floor((fgBox.minY / 96) * vapMeta.a[3])),
                          Math.max(8, Math.ceil((fgBox.width / 96) * vapMeta.a[2])),
                          Math.max(8, Math.ceil((fgBox.height / 96) * vapMeta.a[3])),
                        ]
                      : [],
                };
                const tightComp = compositeVapFrameOn96Canvas(
                  video,
                  vw,
                  vh,
                  subMeta,
                  canvas,
                  ctx,
                  alphaCanvas,
                  alphaCtx,
                  true
                );
                tightComp.feat.timestampSec = secRounded;
                frames.push(tightComp.feat);
                sceneFrames.push(tightComp.feat);
              }
            }
          }
        } else if (isVapOrYyeva || vw >= vh * 1.35) {
          const splitRatio = vw <= vh * 1.75 ? 2 / 3 : 0.5;
          const halfW = Math.max(1, Math.floor(vw * splitRatio));
          const leftFeat = drawFittedRegionOnCanvas(ctx, video, 0, 0, halfW, vh, 96);
          leftFeat.timestampSec = secRounded;
          if (hasVisualContrastInFrame(leftFeat)) {
            frames.push(leftFeat);
            sceneFrames.push(leftFeat);
            scenePreviewBounds = [0, 0, halfW, vh];
            const energy = leftFeat.colorGrid.reduce((acc, v) => acc + v, 0);
            if (energy > bestPreviewEnergy || !previewDataUrl) {
              bestPreviewEnergy = energy;
              sceneThumbUrl = canvas.toDataURL('image/jpeg', 0.72);
              previewDataUrl = sceneThumbUrl;
            }
          }
        }

        // 2. Full video frame (skip for boxed VAP/YYEVA so split alpha mask never pollutes features!)
        let feat: VisualFeatureFrame | null = null;
        let fullHasContrast = false;
        let fullEnergy = 0;
        if (!vapMeta?.c) {
          feat = drawFittedImageOnCanvas(ctx, video, vw, vh, 96);
          feat.timestampSec = secRounded;
          fullHasContrast = hasVisualContrastInFrame(feat);
          fullEnergy = feat.colorGrid.reduce((acc, v) => acc + v, 0);
          if (fullHasContrast) {
            frames.push(feat);
            sceneFrames.push(feat);
            if (!scenePreviewBounds) {
              scenePreviewBounds = [0, 0, vw, vh];
            }
            if (!sceneThumbUrl && fullEnergy > 2400) {
              sceneThumbUrl = canvas.toDataURL('image/jpeg', 0.72);
            }
            if (fullEnergy > bestPreviewEnergy || !previewDataUrl) {
              bestPreviewEnergy = fullEnergy;
              if (!sceneThumbUrl) {
                sceneThumbUrl = canvas.toDataURL('image/jpeg', 0.72);
              }
              previewDataUrl = sceneThumbUrl;
            }
            // Tight foreground crop for single dark-background gift videos
            try {
              const probeRgba = ctx.getImageData(0, 0, 96, 96).data;
              const fgBox = detectForegroundBoundingBox(probeRgba, 96, 96, {
                alphaThreshold: 20,
                bgColorDistanceThreshold: 36,
                sampleCornerBg: true,
              });
              if (
                fgBox &&
                (fgBox.width < 82 || fgBox.height < 82) &&
                fgBox.width >= 16 &&
                fgBox.height >= 16
              ) {
                const fx = Math.max(0, Math.floor((fgBox.minX / 96) * vw));
                const fy = Math.max(0, Math.floor((fgBox.minY / 96) * vh));
                const fw = Math.min(vw - fx, Math.max(16, Math.ceil((fgBox.width / 96) * vw)));
                const fh = Math.min(vh - fy, Math.max(16, Math.ceil((fgBox.height / 96) * vh)));
                const tightFeat = drawFittedRegionOnCanvas(ctx, video, fx, fy, fw, fh, 96);
                tightFeat.timestampSec = secRounded;
                if (hasVisualContrastInFrame(tightFeat)) {
                  frames.push(tightFeat);
                  sceneFrames.push(tightFeat);
                }
              }
            } catch {}
          }
        }

        // 3. Screen-recording motion-isolated gift crop + temporal background-delta + multi-zone subject crops
        if (!vapMeta && !isVapOrYyeva && fullHasContrast && motionCtx && vw >= 120 && vh >= 120) {
          motionCtx.drawImage(video, 0, 0, motionW, motionH);
          const curMotionRgba = motionCtx.getImageData(0, 0, motionW, motionH).data;
          if (avgMotionSum) {
            for (let p = 0; p < curMotionRgba.length; p++) {
              avgMotionSum[p] += curMotionRgba[p];
            }
            avgMotionCount++;
          }
          if (prevMotionRgba) {
            const mBox = detectMotionBoundingBoxFromPair(prevMotionRgba, curMotionRgba, motionW, motionH, 46);
            if (mBox && (mBox.width < motionW * 0.9 || mBox.height < motionH * 0.9)) {
              const mx = Math.max(0, Math.floor((mBox.minX / motionW) * vw));
              const my = Math.max(0, Math.floor((mBox.minY / motionH) * vh));
              const mw = Math.min(vw - mx, Math.max(64, Math.ceil((mBox.width / motionW) * vw)));
              const mh = Math.min(vh - my, Math.max(64, Math.ceil((mBox.height / motionH) * vh)));
              const motionFeat = drawFittedRegionOnCanvas(ctx, video, mx, my, mw, mh, 96);
              motionFeat.timestampSec = secRounded;
              if (hasVisualContrastInFrame(motionFeat)) {
                frames.push(motionFeat);
                sceneFrames.push(motionFeat);
              }
            } else if (avgMotionSum && avgMotionCount >= 3) {
              // Persistent-UI / temporal-average background subtraction isolates animated gift away from static tray/headers
              const avgRgba = new Uint8ClampedArray(curMotionRgba.length);
              const invAvg = 1 / avgMotionCount;
              for (let p = 0; p < avgRgba.length; p++) {
                avgRgba[p] = clampByte(avgMotionSum[p] * invAvg);
              }
              const tBox = detectMotionBoundingBoxFromPair(avgRgba, curMotionRgba, motionW, motionH, 54);
              if (tBox && (tBox.width < motionW * 0.88 || tBox.height < motionH * 0.88)) {
                const tx = Math.max(0, Math.floor((tBox.minX / motionW) * vw));
                const ty = Math.max(0, Math.floor((tBox.minY / motionH) * vh));
                const tw = Math.min(vw - tx, Math.max(64, Math.ceil((tBox.width / motionW) * vw)));
                const th = Math.min(vh - ty, Math.max(64, Math.ceil((tBox.height / motionH) * vh)));
                const tFeat = drawFittedRegionOnCanvas(ctx, video, tx, ty, tw, th, 96);
                tFeat.timestampSec = secRounded;
                if (hasVisualContrastInFrame(tFeat)) {
                  frames.push(tFeat);
                  sceneFrames.push(tFeat);
                }
              }
            }
          }
          prevMotionRgba = new Uint8ClampedArray(curMotionRgba);

          // Square center crop (92%) removes top bar / bottom chat bar in 9:16 mobile screen recordings
          const minDim = Math.min(vw, vh);
          const sqSize = Math.max(64, Math.round(minDim * 0.92));
          const sx = Math.floor((vw - sqSize) / 2);
          const syCenter = Math.floor((vh - sqSize) / 2);
          const centerSqFeat = drawFittedRegionOnCanvas(ctx, video, sx, syCenter, sqSize, sqSize, 96);
          centerSqFeat.timestampSec = secRounded;
          if (hasVisualContrastInFrame(centerSqFeat)) {
            frames.push(centerSqFeat);
            sceneFrames.push(centerSqFeat);
          }

          // Tighter center stage crop (68%) isolates centered gifts inside phone/tablet frames with side/bottom trays
          const sq68 = Math.max(48, Math.round(minDim * 0.68));
          const sx68 = Math.floor((vw - sq68) / 2);
          const sy68 = Math.floor((vh - sq68) / 2);
          const center68Feat = drawFittedRegionOnCanvas(ctx, video, sx68, sy68, sq68, sq68, 96);
          center68Feat.timestampSec = secRounded;
          if (hasVisualContrastInFrame(center68Feat)) {
            frames.push(center68Feat);
            sceneFrames.push(center68Feat);
          }

          if (vh > vw * 1.25 && i % 2 === 0) {
            // Upper-center zone where live-room entrance/stage gifts appear
            const syUpper = Math.max(0, Math.floor(vh * 0.14));
            const upperH = Math.min(sqSize, vh - syUpper);
            if (upperH >= 64) {
              const upperFeat = drawFittedRegionOnCanvas(ctx, video, sx, syUpper, sqSize, upperH, 96);
              upperFeat.timestampSec = secRounded;
              if (hasVisualContrastInFrame(upperFeat)) {
                frames.push(upperFeat);
                sceneFrames.push(upperFeat);
              }
            }
          }
        }

        if (sceneFrames.length > 0 && (fullEnergy > 2400 || Boolean(vapMeta?.c))) {
          if (!sceneThumbUrl && scenePreviewBounds) {
            ctx.clearRect(0, 0, 96, 96);
            ctx.drawImage(
              video,
              scenePreviewBounds[0],
              scenePreviewBounds[1],
              scenePreviewBounds[2],
              scenePreviewBounds[3],
              0,
              0,
              96,
              96
            );
            sceneThumbUrl = canvas.toDataURL('image/jpeg', 0.72);
          }
          rawScenes.push({
            timestampSec: secRounded,
            previewDataUrl: sceneThumbUrl || previewDataUrl,
            frames: sceneFrames,
          });
        }

        if (typeof performance !== 'undefined' && performance.now() - sliceStartMs >= 6) {
          await yieldToMainThreadRef();
          sliceStartMs = performance.now();
        }
      }

      // Deduplicate near-identical consecutive scenes so multi-gift videos cleanly list each distinct gift moment
      const distinctScenes: VideoSceneSample[] = [];
      for (const sc of rawScenes) {
        const last = distinctScenes[distinctScenes.length - 1];
        if (!last) {
          distinctScenes.push(sc);
          continue;
        }
        const repNew = sc.frames[0];
        const repLast = last.frames[0];
        if (repNew && repLast) {
          const sim = scoreFramePair(repNew, repLast).combined;
          if (sim >= 0.91 && sc.timestampSec - last.timestampSec < 1.8) {
            continue;
          }
        }
        distinctScenes.push(sc);
      }

      return {
        fileName: file.name,
        fileType: 'video',
        width: vapMeta?.c?.[2] || vapMeta?.videoW || vw,
        height: vapMeta?.c?.[3] || vapMeta?.videoH || vh,
        durationSec: Number(duration.toFixed(2)),
        sampledFrameCount: sampleRatios.length,
        frames,
        videoScenes: distinctScenes.slice(0, 40),
        previewDataUrl,
      };
    } finally {
      try {
        video.pause();
        video.onloadedmetadata = null;
        video.onerror = null;
        video.removeAttribute('src');
        video.load();
      } catch {}
      URL.revokeObjectURL(url);
    }
    });
  }

  // Standard image reference (PNG, JPG, WebP, GIF, BMP, SVG)
  // Downscales huge reference images ONCE onto a <=384px scratch canvas, then extracts
  // 1) full frame, 2) dense border-trimmed foreground bounding box, and 3) multi-region stage crops
  // with cooperative yields so large PNGs/screenshots never freeze the main thread.
  const extractMultiCropImageFeatures = async (
    rawSource: CanvasImageSource,
    origW: number,
    origH: number
  ): Promise<{ frames: VisualFeatureFrame[]; previewDataUrl: string }> => {
    let source: CanvasImageSource = rawSource;
    let w = origW;
    let h = origH;
    const maxDim = Math.max(origW, origH);
    if (maxDim > 384) {
      const scale = 384 / maxDim;
      w = Math.max(24, Math.round(origW * scale));
      h = Math.max(24, Math.round(origH * scale));
      const downCanvas = document.createElement('canvas');
      downCanvas.width = w;
      downCanvas.height = h;
      const dCtx = downCanvas.getContext('2d');
      if (dCtx) {
        dCtx.drawImage(rawSource, 0, 0, w, h);
        source = downCanvas;
      } else {
        w = origW;
        h = origH;
      }
    }

    const outFrames: VisualFeatureFrame[] = [];
    let sliceStartMs = typeof performance !== 'undefined' ? performance.now() : 0;
    const { frame: fullFrame, previewDataUrl } = extractRgbaFromCanvas(
      (ctx, dx, dy, dw, dh) => {
        ctx.drawImage(source, dx, dy, dw, dh);
      },
      w,
      h,
      false
    );
    fullFrame.aspectRatio = origH > 0 ? Number((origW / origH).toFixed(3)) : fullFrame.aspectRatio;
    outFrames.push(fullFrame);

    if (typeof performance !== 'undefined' && performance.now() - sliceStartMs >= 6) {
      await yieldToMainThreadRef();
      sliceStartMs = performance.now();
    }

    const cropCanvas = document.createElement('canvas');
    cropCanvas.width = 96;
    cropCanvas.height = 96;
    const cropCtx = cropCanvas.getContext('2d', { willReadFrequently: true });

    const addCroppedRegionFrame = (sx: number, sy: number, sw: number, sh: number) => {
      if (!cropCtx || sw < 16 || sh < 16) return;
      const feat = drawFittedRegionOnCanvas(cropCtx, source, sx, sy, sw, sh, 96);
      if (hasVisualContrastInFrame(feat)) {
        outFrames.push(feat);
      }
    };

    // 2. Dense border-trimmed subject bounding box (samples all 4 edges/corners, strips sparse chrome)
    try {
      const scanMax = 96;
      const scanScale = Math.min(1, scanMax / Math.max(1, w, h));
      const sw = Math.max(12, Math.round(w * scanScale));
      const sh = Math.max(12, Math.round(h * scanScale));
      const scanCanvas = document.createElement('canvas');
      scanCanvas.width = sw;
      scanCanvas.height = sh;
      const sctx = scanCanvas.getContext('2d', { willReadFrequently: true });
      if (sctx) {
        sctx.drawImage(source, 0, 0, sw, sh);
        const px = sctx.getImageData(0, 0, sw, sh).data;
        const box = computeDenseSubjectBoundingBox(px, sw, sh, 38);
        if (box && (box.width < sw * 0.88 || box.height < sh * 0.88)) {
          const sx = Math.max(0, Math.floor((box.minX / sw) * w));
          const sy = Math.max(0, Math.floor((box.minY / sh) * h));
          const cropW = Math.min(w - sx, Math.max(16, Math.ceil((box.width / sw) * w)));
          const cropH = Math.min(h - sy, Math.max(16, Math.ceil((box.height / sh) * h)));
          addCroppedRegionFrame(sx, sy, cropW, cropH);
        }
      }
    } catch {}

    // 3. Aspect-normalized multi-region stage crops (square 92%, square 72%, portrait/landscape trims)
    const regionRects = computeImageRegionCropRects(w, h);
    for (let i = 0; i < regionRects.length; i++) {
      const r = regionRects[i];
      addCroppedRegionFrame(r.sx, r.sy, r.sw, r.sh);
      if (typeof performance !== 'undefined' && performance.now() - sliceStartMs >= 6) {
        await yieldToMainThreadRef();
        sliceStartMs = performance.now();
      }
    }

    return { frames: outFrames, previewDataUrl };
  };

  const tryExtractAnimatedFrames = async (): Promise<{
    width: number;
    height: number;
    frames: VisualFeatureFrame[];
    previewDataUrl: string;
  } | null> => {
    const ImageDecoderCtor =
      typeof window !== 'undefined' ? (window as any).ImageDecoder : undefined;
    if (!ImageDecoderCtor) return null;
    let isAnimated = ext === 'gif' || ext === 'webp' || ext === 'apng';
    if (ext === 'png') {
      try {
        const head = new Uint8Array(await file.slice(0, Math.min(file.size, 512)).arrayBuffer());
        for (let i = 0; i < head.length - 4; i++) {
          if (
            head[i] === 0x61 &&
            head[i + 1] === 0x63 &&
            head[i + 2] === 0x54 &&
            head[i + 3] === 0x4c
          ) {
            isAnimated = true;
            break;
          }
        }
      } catch {}
    }
    if (!isAnimated) return null;

    const mime =
      ext === 'gif'
        ? 'image/gif'
        : ext === 'webp'
          ? 'image/webp'
          : 'image/png';
    let decoder: any = null;
    try {
      const buf = await file.arrayBuffer();
      decoder = new ImageDecoderCtor({ data: buf, type: mime });
      if (decoder.tracks?.ready) {
        await withRefTimeout(Promise.resolve(decoder.tracks.ready), 2500, 'ref image tracks.ready');
      }
      const frameCount = decoder.tracks?.selectedTrack?.frameCount || 1;
      if (frameCount <= 1) return null;
      const indices = Array.from(
        new Set([
          Math.min(frameCount - 1, Math.floor(frameCount * 0.25)),
          Math.min(frameCount - 1, Math.floor(frameCount * 0.48)),
          Math.min(frameCount - 1, Math.floor(frameCount * 0.72)),
        ])
      );
      const outFrames: VisualFeatureFrame[] = [];
      let w = 96;
      let h = 96;
      let previewDataUrl = '';
      let bestEnergy = -1;
      for (const fi of indices) {
        const res: any = await withRefTimeout(
          Promise.resolve(decoder.decode({ frameIndex: fi })),
          2000,
          'ref animated frame decode'
        );
        const img = res?.image;
        if (!img) continue;
        w = img.displayWidth || img.codedWidth || w;
        h = img.displayHeight || img.codedHeight || h;
        const { frames: fList, previewDataUrl: pUrl } = await extractMultiCropImageFeatures(img, w, h);
        for (const f of fList) {
          outFrames.push(f);
          const e = f.colorGrid.reduce((acc, v) => acc + v, 0);
          if (e > bestEnergy || !previewDataUrl) {
            bestEnergy = e;
            previewDataUrl = pUrl;
          }
        }
        img.close?.();
        await yieldToMainThreadRef();
      }
      if (outFrames.length > 0) {
        return { width: w, height: h, frames: outFrames, previewDataUrl };
      }
    } catch {
      return null;
    } finally {
      try {
        decoder?.close?.();
      } catch {}
    }
    return null;
  };

  const animDecoded = await tryExtractAnimatedFrames();
  if (animDecoded) {
    return {
      fileName: file.name,
      fileType: 'image',
      width: animDecoded.width,
      height: animDecoded.height,
      frames: animDecoded.frames,
      previewDataUrl: animDecoded.previewDataUrl,
    };
  }

  if (typeof createImageBitmap === 'function') {
    try {
      const bmp = await withRefTimeout(createImageBitmap(file), 3500, 'ref createImageBitmap');
      const w = bmp.width || 96;
      const h = bmp.height || 96;
      const { frames, previewDataUrl } = await extractMultiCropImageFeatures(bmp, w, h);
      bmp.close?.();
      return {
        fileName: file.name,
        fileType: 'image',
        width: w,
        height: h,
        frames,
        previewDataUrl,
      };
    } catch {
      // Fallback to HTMLImageElement below (e.g. SVG)
    }
  }

  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      const timer = setTimeout(() => reject(new Error('Reference image decode timeout')), 4000);
      el.onload = () => {
        clearTimeout(timer);
        resolve(el);
      };
      el.onerror = () => {
        clearTimeout(timer);
        reject(new Error('Unsupported or corrupted reference image'));
      };
      el.src = url;
    });
    const w = img.naturalWidth || 96;
    const h = img.naturalHeight || 96;
    const { frames, previewDataUrl } = await extractMultiCropImageFeatures(img, w, h);
    return {
      fileName: file.name,
      fileType: 'image',
      width: w,
      height: h,
      frames,
      previewDataUrl,
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}

// ---------------------------------------------------------------------------
// Local Desktop Agent HTTP Client (127.0.0.1:45200)
// ---------------------------------------------------------------------------

export function getSavedAgentToken(): string {
  try {
    return localStorage.getItem(LOCAL_AGENT_STORAGE_TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export function saveAgentToken(token: string): void {
  try {
    if (token) {
      localStorage.setItem(LOCAL_AGENT_STORAGE_TOKEN_KEY, token);
    } else {
      localStorage.removeItem(LOCAL_AGENT_STORAGE_TOKEN_KEY);
    }
  } catch {}
}

async function agentFetch<T>(
  path: string,
  options: {
    method?: string;
    token?: string;
    body?: unknown;
    timeoutMs?: number;
  } = {}
): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), options.timeoutMs ?? 6000);
  try {
    const headers: Record<string, string> = {};
    if (options.token) {
      headers['X-SVGA520-Token'] = options.token;
    }
    if (options.body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }
    const res = await fetch(`${LOCAL_AGENT_BASE_URL}${path}`, {
      method: options.method || 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: controller.signal,
    });
    const text = await res.text();
    let json: any = {};
    try {
      json = text ? JSON.parse(text) : {};
    } catch {
      json = { error: text || 'Invalid agent response' };
    }
    if (!res.ok) {
      throw new Error(json?.error || `Agent HTTP ${res.status}`);
    }
    return json as T;
  } finally {
    clearTimeout(timeout);
  }
}

export const LocalDesktopAgentClient = {
  async checkStatus(token?: string): Promise<AgentStatusResponse | null> {
    try {
      const status = await agentFetch<AgentStatusResponse>('/status', {
        method: 'GET',
        token: token ?? getSavedAgentToken(),
        timeoutMs: 2500,
      });
      if (!status || status.online !== true) return null;
      return status;
    } catch {
      return null;
    }
  },

  async pair(pairingCode: string): Promise<{ token: string }> {
    const res = await agentFetch<{ success: boolean; token: string }>('/pair', {
      method: 'POST',
      body: { pairingCode: pairingCode.trim() },
      timeoutMs: 5000,
    });
    if (!res.token) throw new Error('Agent did not return a pairing token');
    saveAgentToken(res.token);
    return { token: res.token };
  },

  async getFolders(token: string): Promise<AuthorizedFolderEntry[]> {
    const res = await agentFetch<{ folders: AuthorizedFolderEntry[] }>('/folders', {
      method: 'GET',
      token,
      timeoutMs: 5000,
    });
    return res.folders || [];
  },

  async pickFolderNative(token: string): Promise<{ added?: string; canceled?: boolean; folders: AuthorizedFolderEntry[] }> {
    return agentFetch('/folders/pick', {
      method: 'POST',
      token,
      body: {},
      timeoutMs: 120000, // User is choosing a folder in Windows Explorer dialog
    });
  },

  async addFolderPath(token: string, folderPath: string): Promise<{ added: string; folders: AuthorizedFolderEntry[] }> {
    return agentFetch('/folders/add', {
      method: 'POST',
      token,
      body: { path: folderPath },
      timeoutMs: 30000,
    });
  },

  async removeFolder(token: string, folderPath: string): Promise<{ folders: AuthorizedFolderEntry[] }> {
    return agentFetch('/folders/remove', {
      method: 'POST',
      token,
      body: { path: folderPath },
      timeoutMs: 10000,
    });
  },

  async rebuildIndex(token: string): Promise<{ indexedCount: number; durationMs: number }> {
    return agentFetch('/index/rebuild', {
      method: 'POST',
      token,
      body: {},
      timeoutMs: 120000,
    });
  },

  async search(
    token: string,
    payload: {
      queryFrames: VisualFeatureFrame[];
      textQuery?: string;
      formatFilter?: string;
      limit?: number;
    }
  ): Promise<LocalSearchResponse> {
    return agentFetch('/search', {
      method: 'POST',
      token,
      body: payload,
      timeoutMs: 30000,
    });
  },

  async openLocationInExplorer(token: string, filePath: string): Promise<{ success: boolean }> {
    return agentFetch('/open-location', {
      method: 'POST',
      token,
      body: { path: filePath },
      timeoutMs: 5000,
    });
  },

  async openFileInDefaultApp(token: string, filePath: string): Promise<{ success: boolean }> {
    return agentFetch('/open-file', {
      method: 'POST',
      token,
      body: { path: filePath },
      timeoutMs: 5000,
    });
  },

  async fetchLocalFile(token: string, filePath: string, fileName: string): Promise<File> {
    const res = await fetch(
      `${LOCAL_AGENT_BASE_URL}/file-stream?path=${encodeURIComponent(filePath)}`,
      {
        method: 'GET',
        headers: {
          'X-SVGA520-Token': token,
        },
      }
    );
    if (!res.ok) {
      throw new Error(`Failed to read local file (HTTP ${res.status})`);
    }
    const blob = await res.blob();
    return new File([blob], fileName, { type: blob.type || 'application/octet-stream' });
  },
};

// ---------------------------------------------------------------------------
// Windows 10 & Windows 11 Native Local Desktop Agent Script Generators
// Runs strictly on 127.0.0.1:45200 with zero external dependencies (PowerShell + C# .NET)
// ---------------------------------------------------------------------------

/**
 * Generates the Windows 10/11 PowerShell + C# script (`SVGA520Agent.ps1`)
 * that implements the full local HTTP server, cryptographic pairing token,
 * Windows native FolderBrowserDialog, explorer.exe /select, zlib SVGA sprite
 * extraction, Windows Shell video thumbnail extraction, and local JSON index.
 */
export function generateWindowsPowerShellAgentScript(): string {
  return String.raw`# SVGA520 Local Desktop Agent for Windows 10 & Windows 11
# Runs strictly on http://127.0.0.1:45200 — No cloud uploads, zero external dependencies.
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

Add-Type -AssemblyName System.Drawing
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Web.Extensions
Add-Type -AssemblyName System.IO.Compression

$AgentDir = Join-Path $env:LOCALAPPDATA 'SVGA520LocalAgent'
if (-not (Test-Path $AgentDir)) {
  New-Item -ItemType Directory -Path $AgentDir -Force | Out-Null
}
$ConfigPath = Join-Path $AgentDir 'config.json'
$IndexPath  = Join-Path $AgentDir 'index.json'

$csharpSource = @'
using System;
using System.Collections;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.IO;
using System.IO.Compression;
using System.Net;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Forms;

namespace Svga520LocalAgent
{
    public static class NativeThumbnails
    {
        [Flags]
        public enum SIIGBF : uint
        {
            SIIGBF_RESIZETOFIT = 0x00000000,
            SIIGBF_BIGGERSIZEOK = 0x00000001,
            SIIGBF_THUMBNAILONLY = 0x00000008
        }

        [StructLayout(LayoutKind.Sequential)]
        public struct SIZE
        {
            public int cx;
            public int cy;
        }

        [ComImport]
        [InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
        [Guid("bcc18b79-ba16-442f-80c4-8a59c30c463b")]
        public interface IShellItemImageFactory
        {
            [PreserveSig]
            int GetImage(SIZE size, SIIGBF flags, out IntPtr phbm);
        }

        [DllImport("shell32.dll", CharSet = CharSet.Unicode, PreserveSig = false)]
        private static extern void SHCreateItemFromParsingName(
            [MarshalAs(UnmanagedType.LPWStr)] string pszPath,
            IntPtr pbc,
            [MarshalAs(UnmanagedType.LPStruct)] Guid riid,
            out IShellItemImageFactory ppv);

        [DllImport("gdi32.dll")]
        private static extern bool DeleteObject(IntPtr hObject);

        public static Bitmap TryGetWindowsShellThumbnail(string filePath, int size)
        {
            IntPtr hBitmap = IntPtr.Zero;
            try
            {
                Guid factoryGuid = new Guid("bcc18b79-ba16-442f-80c4-8a59c30c463b");
                IShellItemImageFactory factory;
                SHCreateItemFromParsingName(filePath, IntPtr.Zero, factoryGuid, out factory);
                if (factory == null) return null;
                SIZE sz = new SIZE { cx = size, cy = size };
                int hr = factory.GetImage(sz, SIIGBF.SIIGBF_RESIZETOFIT | SIIGBF.SIIGBF_THUMBNAILONLY, out hBitmap);
                if (hr != 0 || hBitmap == IntPtr.Zero) return null;
                return Image.FromHbitmap(hBitmap);
            }
            catch
            {
                return null;
            }
            finally
            {
                if (hBitmap != IntPtr.Zero) DeleteObject(hBitmap);
            }
        }
    }

    public class VisualFeatureFrame
    {
        public string dHash { get; set; }
        public string aHash { get; set; }
        public List<int> colorGrid { get; set; }
        public List<int> colorHist { get; set; }
        public double aspectRatio { get; set; }
        public double foregroundRatio { get; set; }
    }

    public class IndexedGiftRecord
    {
        public string id { get; set; }
        public string name { get; set; }
        public string path { get; set; }
        public string folder { get; set; }
        public string format { get; set; }
        public long sizeBytes { get; set; }
        public string modifiedAt { get; set; }
        public int width { get; set; }
        public int height { get; set; }
        public List<VisualFeatureFrame> frames { get; set; }
        public string thumbnailDataUrl { get; set; }
        public List<string> tokens { get; set; }
    }

    public class FolderEntry
    {
        public string path { get; set; }
        public int fileCount { get; set; }
        public string addedAt { get; set; }
    }

    public class AgentConfig
    {
        public string token { get; set; }
        public string pairingCode { get; set; }
        public List<string> allowedFolders { get; set; }
    }

    public class AgentIndexStore
    {
        public string lastIndexedAt { get; set; }
        public long lastScanDurationMs { get; set; }
        public List<IndexedGiftRecord> items { get; set; }
    }

    public class ServerEngine
    {
        private readonly string _configPath;
        private readonly string _indexPath;
        private readonly JavaScriptSerializer _json = new JavaScriptSerializer { MaxJsonLength = int.MaxValue };
        private readonly object _sync = new object();
        private AgentConfig _config;
        private AgentIndexStore _index;
        private bool _isIndexing = false;

        private static readonly HashSet<string> SupportedExts = new HashSet<string>(StringComparer.OrdinalIgnoreCase)
        {
            ".svga", ".pag", ".vap", ".yyeva", ".mp4", ".mov", ".webm",
            ".gif", ".webp", ".apng", ".png", ".jpg", ".jpeg", ".lottie", ".json"
        };

        public ServerEngine(string configPath, string indexPath)
        {
            _configPath = configPath;
            _indexPath = indexPath;
            LoadOrInitState();
        }

        private static string GenerateHexToken(int byteLen)
        {
            byte[] buf = new byte[byteLen];
            using (var rng = RandomNumberGenerator.Create()) rng.GetBytes(buf);
            var sb = new StringBuilder(byteLen * 2);
            foreach (byte b in buf) sb.Append(b.ToString("x2"));
            return sb.ToString();
        }

        private static string GeneratePairingPin()
        {
            byte[] buf = new byte[4];
            using (var rng = RandomNumberGenerator.Create()) rng.GetBytes(buf);
            uint val = BitConverter.ToUInt32(buf, 0) % 900000 + 100000;
            return val.ToString();
        }

        private void LoadOrInitState()
        {
            if (File.Exists(_configPath))
            {
                try
                {
                    _config = _json.Deserialize<AgentConfig>(File.ReadAllText(_configPath, Encoding.UTF8));
                }
                catch { _config = null; }
            }
            if (_config == null) _config = new AgentConfig();
            if (string.IsNullOrEmpty(_config.token)) _config.token = GenerateHexToken(24);
            if (string.IsNullOrEmpty(_config.pairingCode)) _config.pairingCode = GeneratePairingPin();
            if (_config.allowedFolders == null) _config.allowedFolders = new List<string>();
            SaveConfig();

            if (File.Exists(_indexPath))
            {
                try
                {
                    _index = _json.Deserialize<AgentIndexStore>(File.ReadAllText(_indexPath, Encoding.UTF8));
                }
                catch { _index = null; }
            }
            if (_index == null) _index = new AgentIndexStore { items = new List<IndexedGiftRecord>() };
            if (_index.items == null) _index.items = new List<IndexedGiftRecord>();
        }

        private void SaveConfig()
        {
            File.WriteAllText(_configPath, _json.Serialize(_config), Encoding.UTF8);
        }

        private void SaveIndex()
        {
            File.WriteAllText(_indexPath, _json.Serialize(_index), Encoding.UTF8);
        }

        public string GetPairingPin() { return _config.pairingCode; }
        public string GetToken() { return _config.token; }

        private bool IsPathAuthorized(string targetPath)
        {
            if (string.IsNullOrWhiteSpace(targetPath)) return false;
            try
            {
                string fullTarget = Path.GetFullPath(targetPath).TrimEnd('\\');
                lock (_sync)
                {
                    foreach (string rawFolder in _config.allowedFolders)
                    {
                        if (string.IsNullOrWhiteSpace(rawFolder)) continue;
                        string fullFolder = Path.GetFullPath(rawFolder).TrimEnd('\\');
                        if (string.Equals(fullTarget, fullFolder, StringComparison.OrdinalIgnoreCase)) return true;
                        if (fullTarget.StartsWith(fullFolder + "\\", StringComparison.OrdinalIgnoreCase)) return true;
                    }
                }
            }
            catch { return false; }
            return false;
        }

        private static string PickFolderWithWindowsDialog()
        {
            string selected = null;
            var t = new Thread(() =>
            {
                using (var dlg = new FolderBrowserDialog())
                {
                    dlg.Description = "Choose a local Gifts folder to authorize SVGA520 AI Gift Finder";
                    dlg.ShowNewFolderButton = false;
                    using (var form = new Form { TopMost = true, Width = 1, Height = 1, StartPosition = FormStartPosition.Manual, Location = new Point(-2000, -2000) })
                    {
                        form.Show();
                        form.Activate();
                        if (dlg.ShowDialog(form) == DialogResult.OK)
                        {
                            selected = dlg.SelectedPath;
                        }
                    }
                }
            });
            t.SetApartmentState(ApartmentState.STA);
            t.Start();
            t.Join();
            return selected;
        }

        private static Bitmap TryExtractSvgaEmbeddedBitmap(string svgaPath)
        {
            try
            {
                byte[] raw = File.ReadAllBytes(svgaPath);
                byte[] data = raw;
                if (raw.Length > 2 && raw[0] == 0x78)
                {
                    using (var msIn = new MemoryStream(raw, 2, raw.Length - 2))
                    using (var df = new DeflateStream(msIn, CompressionMode.Decompress))
                    using (var msOut = new MemoryStream())
                    {
                        df.CopyTo(msOut);
                        data = msOut.ToArray();
                    }
                }
                Bitmap best = null;
                int bestArea = 0;
                int found = 0;
                for (int i = 0; i < data.Length - 24; i++)
                {
                    if (data[i] == 0x89 && data[i + 1] == 0x50 && data[i + 2] == 0x4E && data[i + 3] == 0x47 &&
                        data[i + 4] == 0x0D && data[i + 5] == 0x0A && data[i + 6] == 0x1A && data[i + 7] == 0x0A)
                    {
                        int end = -1;
                        for (int j = i + 8; j < data.Length - 7; j++)
                        {
                            if (data[j] == 0x49 && data[j + 1] == 0x45 && data[j + 2] == 0x4E && data[j + 3] == 0x44 &&
                                data[j + 4] == 0xAE && data[j + 5] == 0x42 && data[j + 6] == 0x60 && data[j + 7] == 0x82)
                            {
                                end = j + 8;
                                break;
                            }
                        }
                        if (end > i + 24)
                        {
                            try
                            {
                                using (var pngMs = new MemoryStream(data, i, end - i))
                                using (var bmp = new Bitmap(pngMs))
                                {
                                    int area = bmp.Width * bmp.Height;
                                    if (area > bestArea)
                                    {
                                        if (best != null) best.Dispose();
                                        best = new Bitmap(bmp);
                                        bestArea = area;
                                    }
                                }
                            }
                            catch { }
                            found++;
                            i = end - 1;
                            if (found >= 6) break;
                        }
                    }
                }
                return best;
            }
            catch { return null; }
        }

        private static string BitsToHex64(int[] bits)
        {
            var sb = new StringBuilder(16);
            for (int n = 0; n < 16; n++)
            {
                int val = 0;
                for (int b = 0; b < 4; b++)
                {
                    if (bits[n * 4 + b] != 0) val |= (1 << (3 - b));
                }
                sb.Append(val.ToString("x"));
            }
            return sb.ToString();
        }

        private static VisualFeatureFrame ComputeFeaturesFromBitmap(Bitmap src, int origW, int origH, out string thumbDataUrl)
        {
            const int thumbSize = 96;
            using (var thumb = new Bitmap(thumbSize, thumbSize, PixelFormat.Format32bppArgb))
            using (var g = Graphics.FromImage(thumb))
            {
                g.Clear(Color.FromArgb(255, 11, 14, 26));
                g.InterpolationMode = InterpolationMode.HighQualityBicubic;
                double scale = Math.Min((double)thumbSize / Math.Max(1, src.Width), (double)thumbSize / Math.Max(1, src.Height));
                int dw = Math.Max(1, (int)Math.Round(src.Width * scale));
                int dh = Math.Max(1, (int)Math.Round(src.Height * scale));
                int dx = (thumbSize - dw) / 2;
                int dy = (thumbSize - dh) / 2;
                g.DrawImage(src, dx, dy, dw, dh);

                using (var ms = new MemoryStream())
                {
                    thumb.Save(ms, ImageFormat.Jpeg);
                    thumbDataUrl = "data:image/jpeg;base64," + Convert.ToBase64String(ms.ToArray());
                }

                // 9x8 dHash
                double[] luma9x8 = new double[72];
                for (int y = 0; y < 8; y++)
                {
                    for (int x = 0; x < 9; x++)
                    {
                        Color c = thumb.GetPixel(Math.Min(thumbSize - 1, x * 11 + 4), Math.Min(thumbSize - 1, y * 12 + 5));
                        luma9x8[y * 9 + x] = 0.299 * c.R + 0.587 * c.G + 0.114 * c.B;
                    }
                }
                int[] dBits = new int[64];
                for (int y = 0; y < 8; y++)
                {
                    for (int x = 0; x < 8; x++)
                    {
                        dBits[y * 8 + x] = luma9x8[y * 9 + x] > luma9x8[y * 9 + x + 1] ? 1 : 0;
                    }
                }

                // 8x8 color grid + aHash + 24-bin hist
                var colorGrid = new List<int>(192);
                int[] hist = new int[24];
                double[] luma8x8 = new double[64];
                double lumaSum = 0;
                int activeCount = 0;
                for (int y = 0; y < 8; y++)
                {
                    for (int x = 0; x < 8; x++)
                    {
                        Color c = thumb.GetPixel(x * 12 + 5, y * 12 + 5);
                        colorGrid.Add(c.R);
                        colorGrid.Add(c.G);
                        colorGrid.Add(c.B);
                        double lm = 0.299 * c.R + 0.587 * c.G + 0.114 * c.B;
                        luma8x8[y * 8 + x] = lm;
                        lumaSum += lm;
                        if (c.R + c.G + c.B > 48)
                        {
                            hist[Math.Min(7, c.R >> 5)]++;
                            hist[8 + Math.Min(7, c.G >> 5)]++;
                            hist[16 + Math.Min(7, c.B >> 5)]++;
                            activeCount++;
                        }
                    }
                }
                double mean = lumaSum / 64.0;
                int[] aBits = new int[64];
                for (int i = 0; i < 64; i++) aBits[i] = luma8x8[i] >= mean ? 1 : 0;
                int denom = Math.Max(1, activeCount);
                var histList = new List<int>(24);
                for (int i = 0; i < 24; i++) histList.Add((int)Math.Round((hist[i] * 1000.0) / denom));

                return new VisualFeatureFrame
                {
                    dHash = BitsToHex64(dBits),
                    aHash = BitsToHex64(aBits),
                    colorGrid = colorGrid,
                    colorHist = histList,
                    aspectRatio = origH > 0 ? Math.Round((double)origW / origH, 3) : 1.0,
                    foregroundRatio = Math.Round((double)activeCount / 64.0, 3)
                };
            }
        }

        private static List<string> TokenizeName(string name)
        {
            var list = new List<string>();
            string baseName = Path.GetFileNameWithoutExtension(name ?? "");
            var sb = new StringBuilder();
            foreach (char ch in baseName.ToLowerInvariant())
            {
                if (char.IsLetterOrDigit(ch)) sb.Append(ch);
                else
                {
                    if (sb.Length >= 2) list.Add(sb.ToString());
                    sb.Clear();
                }
            }
            if (sb.Length >= 2) list.Add(sb.ToString());
            return list;
        }

        private int RebuildIndexInternal()
        {
            lock (_sync)
            {
                if (_isIndexing) return _index.items.Count;
                _isIndexing = true;
            }
            var sw = Stopwatch.StartNew();
            var nextItems = new List<IndexedGiftRecord>();
            List<string> foldersCopy;
            lock (_sync) { foldersCopy = new List<string>(_config.allowedFolders); }

            try
            {
                foreach (string folder in foldersCopy)
                {
                    if (!Directory.Exists(folder)) continue;
                    IEnumerable<string> files;
                    try
                    {
                        files = Directory.EnumerateFiles(folder, "*.*", SearchOption.AllDirectories);
                    }
                    catch { continue; }

                    foreach (string filePath in files)
                    {
                        string ext = Path.GetExtension(filePath);
                        if (!SupportedExts.Contains(ext)) continue;

                        try
                        {
                            var fi = new FileInfo(filePath);
                            Bitmap bmp = null;
                            if (ext.Equals(".png", StringComparison.OrdinalIgnoreCase) ||
                                ext.Equals(".jpg", StringComparison.OrdinalIgnoreCase) ||
                                ext.Equals(".jpeg", StringComparison.OrdinalIgnoreCase) ||
                                ext.Equals(".gif", StringComparison.OrdinalIgnoreCase) ||
                                ext.Equals(".bmp", StringComparison.OrdinalIgnoreCase))
                            {
                                try { bmp = new Bitmap(filePath); } catch { bmp = null; }
                            }
                            else if (ext.Equals(".svga", StringComparison.OrdinalIgnoreCase))
                            {
                                bmp = TryExtractSvgaEmbeddedBitmap(filePath);
                            }

                            if (bmp == null)
                            {
                                bmp = NativeThumbnails.TryGetWindowsShellThumbnail(filePath, 160);
                            }

                            int w = 0, h = 0;
                            string thumbUrl = "";
                            var frames = new List<VisualFeatureFrame>();
                            if (bmp != null)
                            {
                                w = bmp.Width;
                                h = bmp.Height;
                                frames.Add(ComputeFeaturesFromBitmap(bmp, w, h, out thumbUrl));
                                bmp.Dispose();
                            }

                            nextItems.Add(new IndexedGiftRecord
                            {
                                id = Convert.ToBase64String(Encoding.UTF8.GetBytes(filePath)),
                                name = fi.Name,
                                path = fi.FullName,
                                folder = folder,
                                format = ext.TrimStart('.').ToUpperInvariant(),
                                sizeBytes = fi.Length,
                                modifiedAt = fi.LastWriteTimeUtc.ToString("o"),
                                width = w,
                                height = h,
                                frames = frames,
                                thumbnailDataUrl = thumbUrl,
                                tokens = TokenizeName(fi.Name)
                            });
                        }
                        catch { }
                    }
                }

                sw.Stop();
                lock (_sync)
                {
                    _index.items = nextItems;
                    _index.lastIndexedAt = DateTime.UtcNow.ToString("o");
                    _index.lastScanDurationMs = sw.ElapsedMilliseconds;
                    SaveIndex();
                }
                return nextItems.Count;
            }
            finally
            {
                lock (_sync) { _isIndexing = false; }
            }
        }

        private static int HammingHex(string a, string b)
        {
            if (string.IsNullOrEmpty(a) || string.IsNullOrEmpty(b) || a.Length != b.Length) return 64;
            int dist = 0;
            for (int i = 0; i < a.Length; i++)
            {
                int va = Convert.ToInt32(a.Substring(i, 1), 16);
                int vb = Convert.ToInt32(b.Substring(i, 1), 16);
                int x = va ^ vb;
                while (x > 0) { dist += x & 1; x >>= 1; }
            }
            return dist;
        }

        private static double CosineSim(List<int> a, List<int> b)
        {
            if (a == null || b == null || a.Count == 0 || a.Count != b.Count) return 0;
            double dot = 0, na = 0, nb = 0;
            for (int i = 0; i < a.Count; i++)
            {
                dot += a[i] * (double)b[i];
                na += a[i] * (double)a[i];
                nb += b[i] * (double)b[i];
            }
            if (na == 0 || nb == 0) return 0;
            return Math.Max(0, Math.Min(1, dot / (Math.Sqrt(na) * Math.Sqrt(nb))));
        }

        private static double HistIntersection(List<int> a, List<int> b)
        {
            if (a == null || b == null || a.Count != 24 || b.Count != 24) return 0;
            double mn = 0, mx = 0;
            for (int i = 0; i < 24; i++)
            {
                mn += Math.Min(a[i], b[i]);
                mx += Math.Max(a[i], b[i]);
            }
            return mx > 0 ? Math.Max(0, Math.Min(1, mn / mx)) : 0;
        }

        private List<FolderEntry> BuildFolderList()
        {
            var result = new List<FolderEntry>();
            lock (_sync)
            {
                foreach (string f in _config.allowedFolders)
                {
                    int cnt = 0;
                    foreach (var it in _index.items)
                    {
                        if (string.Equals(it.folder, f, StringComparison.OrdinalIgnoreCase)) cnt++;
                    }
                    result.Add(new FolderEntry { path = f, fileCount = cnt, addedAt = DateTime.UtcNow.ToString("o") });
                }
            }
            return result;
        }

        private void WriteJson(HttpListenerResponse res, int status, object data)
        {
            res.StatusCode = status;
            res.ContentType = "application/json; charset=utf-8";
            byte[] bytes = Encoding.UTF8.GetBytes(_json.Serialize(data));
            res.ContentLength64 = bytes.Length;
            res.OutputStream.Write(bytes, 0, bytes.Length);
        }

        public void Run(int port)
        {
            var listener = new HttpListener();
            string p1 = "http://127.0.0.1:" + port + "/";
            string p2 = "http://localhost:" + port + "/";
            try
            {
                listener.Prefixes.Add(p1);
                listener.Prefixes.Add(p2);
                listener.Start();
            }
            catch
            {
                listener = new HttpListener();
                try
                {
                    listener.Prefixes.Add(p1);
                    listener.Start();
                }
                catch
                {
                    listener = new HttpListener();
                    listener.Prefixes.Add(p2);
                    listener.Start();
                }
            }

            while (true)
            {
                HttpListenerContext ctx = listener.GetContext();
                ThreadPool.QueueUserWorkItem(_ => HandleContext(ctx));
            }
        }

        private void HandleContext(HttpListenerContext ctx)
        {
            var req = ctx.Request;
            var res = ctx.Response;
            try
            {
                string origin = req.Headers["Origin"];
                if (!string.IsNullOrEmpty(origin))
                {
                    res.Headers["Access-Control-Allow-Origin"] = origin;
                    res.Headers["Vary"] = "Origin";
                }
                else
                {
                    res.Headers["Access-Control-Allow-Origin"] = "*";
                }
                res.Headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS";
                res.Headers["Access-Control-Allow-Headers"] = "Content-Type, X-SVGA520-Token";
                res.Headers["Access-Control-Allow-Private-Network"] = "true";

                if (req.HttpMethod == "OPTIONS")
                {
                    res.StatusCode = 204;
                    res.Close();
                    return;
                }

                string path = req.Url.AbsolutePath.TrimEnd('/');
                if (string.IsNullOrEmpty(path)) path = "/";

                string clientToken = req.Headers["X-SVGA520-Token"] ?? "";
                bool isAuth = string.Equals(clientToken, _config.token, StringComparison.Ordinal);

                if (path == "/status" && req.HttpMethod == "GET")
                {
                    lock (_sync)
                    {
                        WriteJson(res, 200, new
                        {
                            online = true,
                            version = "1.0.0",
                            os = "Windows 10/11",
                            requiresPairing = true,
                            paired = isAuth,
                            folderCount = _config.allowedFolders.Count,
                            indexedCount = _index.items.Count,
                            isIndexing = _isIndexing,
                            lastIndexedAt = _index.lastIndexedAt,
                            lastScanDurationMs = _index.lastScanDurationMs
                        });
                    }
                    res.Close();
                    return;
                }

                string bodyStr = "";
                if (req.HttpMethod == "POST")
                {
                    using (var sr = new StreamReader(req.InputStream, Encoding.UTF8)) bodyStr = sr.ReadToEnd();
                }

                if (path == "/pair" && req.HttpMethod == "POST")
                {
                    var payload = _json.Deserialize<Dictionary<string, object>>(bodyStr) ?? new Dictionary<string, object>();
                    string pin = payload.ContainsKey("pairingCode") ? Convert.ToString(payload["pairingCode"]).Trim() : "";
                    if (string.Equals(pin, _config.pairingCode, StringComparison.OrdinalIgnoreCase) ||
                        string.Equals(pin, _config.token, StringComparison.Ordinal))
                    {
                        WriteJson(res, 200, new { success = true, token = _config.token });
                    }
                    else
                    {
                        WriteJson(res, 403, new { error = "Invalid Pairing Code. Check the PIN displayed in the Windows Local Agent window." });
                    }
                    res.Close();
                    return;
                }

                if (!isAuth)
                {
                    WriteJson(res, 401, new { error = "Unauthorized: valid pairing token required." });
                    res.Close();
                    return;
                }

                if (path == "/folders" && req.HttpMethod == "GET")
                {
                    WriteJson(res, 200, new { folders = BuildFolderList() });
                }
                else if (path == "/folders/pick" && req.HttpMethod == "POST")
                {
                    string picked = PickFolderWithWindowsDialog();
                    if (string.IsNullOrEmpty(picked))
                    {
                        WriteJson(res, 200, new { canceled = true, folders = BuildFolderList() });
                    }
                    else
                    {
                        string full = Path.GetFullPath(picked).TrimEnd('\\');
                        lock (_sync)
                        {
                            if (!_config.allowedFolders.Exists(f => string.Equals(f, full, StringComparison.OrdinalIgnoreCase)))
                            {
                                _config.allowedFolders.Add(full);
                                SaveConfig();
                            }
                        }
                        RebuildIndexInternal();
                        WriteJson(res, 200, new { added = full, folders = BuildFolderList() });
                    }
                }
                else if (path == "/folders/add" && req.HttpMethod == "POST")
                {
                    var payload = _json.Deserialize<Dictionary<string, object>>(bodyStr) ?? new Dictionary<string, object>();
                    string rawPath = payload.ContainsKey("path") ? Convert.ToString(payload["path"]).Trim() : "";
                    if (string.IsNullOrEmpty(rawPath) || !Directory.Exists(rawPath))
                    {
                        WriteJson(res, 400, new { error = "Folder path does not exist on this PC." });
                    }
                    else
                    {
                        string full = Path.GetFullPath(rawPath).TrimEnd('\\');
                        lock (_sync)
                        {
                            if (!_config.allowedFolders.Exists(f => string.Equals(f, full, StringComparison.OrdinalIgnoreCase)))
                            {
                                _config.allowedFolders.Add(full);
                                SaveConfig();
                            }
                        }
                        RebuildIndexInternal();
                        WriteJson(res, 200, new { added = full, folders = BuildFolderList() });
                    }
                }
                else if (path == "/folders/remove" && req.HttpMethod == "POST")
                {
                    var payload = _json.Deserialize<Dictionary<string, object>>(bodyStr) ?? new Dictionary<string, object>();
                    string rawPath = payload.ContainsKey("path") ? Convert.ToString(payload["path"]).Trim() : "";
                    string full = string.IsNullOrEmpty(rawPath) ? "" : Path.GetFullPath(rawPath).TrimEnd('\\');
                    lock (_sync)
                    {
                        _config.allowedFolders.RemoveAll(f => string.Equals(f, full, StringComparison.OrdinalIgnoreCase));
                        _index.items.RemoveAll(it => string.Equals(it.folder, full, StringComparison.OrdinalIgnoreCase));
                        SaveConfig();
                        SaveIndex();
                    }
                    WriteJson(res, 200, new { folders = BuildFolderList() });
                }
                else if (path == "/index/rebuild" && req.HttpMethod == "POST")
                {
                    int cnt = RebuildIndexInternal();
                    WriteJson(res, 200, new { indexedCount = cnt, durationMs = _index.lastScanDurationMs });
                }
                else if (path == "/search" && req.HttpMethod == "POST")
                {
                    var sw = Stopwatch.StartNew();
                    var qPayload = _json.Deserialize<Dictionary<string, object>>(bodyStr) ?? new Dictionary<string, object>();
                    var qFrames = new List<VisualFeatureFrame>();
                    if (qPayload.ContainsKey("queryFrames") && qPayload["queryFrames"] is ArrayList arr)
                    {
                        foreach (var obj in arr)
                        {
                            var map = obj as Dictionary<string, object>;
                            if (map == null) continue;
                            var vf = new VisualFeatureFrame
                            {
                                dHash = map.ContainsKey("dHash") ? Convert.ToString(map["dHash"]) : "",
                                aHash = map.ContainsKey("aHash") ? Convert.ToString(map["aHash"]) : "",
                                aspectRatio = map.ContainsKey("aspectRatio") ? Convert.ToDouble(map["aspectRatio"]) : 1.0,
                                colorGrid = new List<int>(),
                                colorHist = new List<int>()
                            };
                            if (map.ContainsKey("colorGrid") && map["colorGrid"] is ArrayList cg)
                                foreach (var x in cg) vf.colorGrid.Add(Convert.ToInt32(x));
                            if (map.ContainsKey("colorHist") && map["colorHist"] is ArrayList ch)
                                foreach (var x in ch) vf.colorHist.Add(Convert.ToInt32(x));
                            qFrames.Add(vf);
                        }
                    }
                    string textQuery = qPayload.ContainsKey("textQuery") ? Convert.ToString(qPayload["textQuery"]) : "";
                    string fmtFilter = qPayload.ContainsKey("formatFilter") ? Convert.ToString(qPayload["formatFilter"]).ToUpperInvariant() : "ALL";
                    int limit = qPayload.ContainsKey("limit") ? Math.Max(1, Math.Min(100, Convert.ToInt32(qPayload["limit"]))) : 36;
                    List<string> qTokens = TokenizeName(textQuery);

                    List<IndexedGiftRecord> snapshot;
                    lock (_sync) { snapshot = new List<IndexedGiftRecord>(_index.items); }

                    var scored = new List<Dictionary<string, object>>();
                    foreach (var cand in snapshot)
                    {
                        if (fmtFilter != "ALL" && !string.Equals(cand.format, fmtFilter, StringComparison.OrdinalIgnoreCase)) continue;
                        double bestVis = 0, bestVh = 0, bestSc = 0, bestHi = 0, bestAs = 0;
                        if (qFrames.Count > 0 && cand.frames != null)
                        {
                            foreach (var qf in qFrames)
                            {
                                foreach (var cf in cand.frames)
                                {
                                    double vh = (1.0 - HammingHex(qf.dHash, cf.dHash) / 64.0) * 0.62 + (1.0 - HammingHex(qf.aHash, cf.aHash) / 64.0) * 0.38;
                                    double sc = CosineSim(qf.colorGrid, cf.colorGrid);
                                    double hi = HistIntersection(qf.colorHist, cf.colorHist);
                                    double mx = Math.Max(qf.aspectRatio > 0 ? qf.aspectRatio : 1, cf.aspectRatio > 0 ? cf.aspectRatio : 1);
                                    double mn = Math.Min(qf.aspectRatio > 0 ? qf.aspectRatio : 1, cf.aspectRatio > 0 ? cf.aspectRatio : 1);
                                    double ar = mx > 0 ? mn / mx : 1;
                                    double comb = vh * 0.44 + sc * 0.31 + hi * 0.17 + ar * 0.08;
                                    if (comb > bestVis) { bestVis = comb; bestVh = vh; bestSc = sc; bestHi = hi; bestAs = ar; }
                                }
                            }
                        }

                        double txtScore = 0;
                        if (qTokens.Count > 0)
                        {
                            string hay = (cand.name + " " + cand.folder + " " + cand.format).ToLowerInvariant();
                            int hits = 0;
                            foreach (var tk in qTokens) if (hay.Contains(tk)) hits++;
                            txtScore = (double)hits / qTokens.Count;
                        }
                        double finalRatio = qFrames.Count == 0 && qTokens.Count > 0 ? txtScore : (qTokens.Count > 0 ? bestVis * 0.8 + txtScore * 0.2 : bestVis);
                        int pct = Math.Max(0, Math.Min(100, (int)Math.Round(finalRatio * 100)));
                        scored.Add(new Dictionary<string, object>
                        {
                            { "id", cand.id },
                            { "name", cand.name },
                            { "path", cand.path },
                            { "folder", cand.folder },
                            { "format", cand.format },
                            { "sizeBytes", cand.sizeBytes },
                            { "modifiedAt", cand.modifiedAt },
                            { "width", cand.width },
                            { "height", cand.height },
                            { "thumbnailDataUrl", cand.thumbnailDataUrl },
                            { "score", pct },
                            { "matchBreakdown", new Dictionary<string, int> {
                                { "visualHashScore", (int)Math.Round(bestVh * 100) },
                                { "spatialColorScore", (int)Math.Round(bestSc * 100) },
                                { "histogramScore", (int)Math.Round(bestHi * 100) },
                                { "aspectScore", (int)Math.Round(bestAs * 100) },
                                { "textScore", (int)Math.Round(txtScore * 100) }
                            }}
                        });
                    }
                    scored.Sort((a, b) => Convert.ToInt32(b["score"]).CompareTo(Convert.ToInt32(a["score"])));
                    if (scored.Count > limit) scored.RemoveRange(limit, scored.Count - limit);
                    sw.Stop();
                    WriteJson(res, 200, new { results = scored, searchedCount = snapshot.Count, durationMs = sw.ElapsedMilliseconds });
                }
                else if (path == "/open-location" && req.HttpMethod == "POST")
                {
                    var payload = _json.Deserialize<Dictionary<string, object>>(bodyStr) ?? new Dictionary<string, object>();
                    string target = payload.ContainsKey("path") ? Convert.ToString(payload["path"]) : "";
                    if (!IsPathAuthorized(target) || !File.Exists(target))
                    {
                        WriteJson(res, 403, new { error = "Access denied: path outside authorized folders." });
                    }
                    else
                    {
                        Process.Start("explorer.exe", "/select,\"" + target + "\"");
                        WriteJson(res, 200, new { success = true });
                    }
                }
                else if (path == "/open-file" && req.HttpMethod == "POST")
                {
                    var payload = _json.Deserialize<Dictionary<string, object>>(bodyStr) ?? new Dictionary<string, object>();
                    string target = payload.ContainsKey("path") ? Convert.ToString(payload["path"]) : "";
                    if (!IsPathAuthorized(target) || !File.Exists(target))
                    {
                        WriteJson(res, 403, new { error = "Access denied: path outside authorized folders." });
                    }
                    else
                    {
                        Process.Start(new ProcessStartInfo(target) { UseShellExecute = true });
                        WriteJson(res, 200, new { success = true });
                    }
                }
                else if (path == "/file-stream" && req.HttpMethod == "GET")
                {
                    string target = req.QueryString["path"] ?? "";
                    if (!IsPathAuthorized(target) || !File.Exists(target))
                    {
                        WriteJson(res, 403, new { error = "Access denied: path outside authorized folders." });
                    }
                    else
                    {
                        byte[] bytes = File.ReadAllBytes(target);
                        res.StatusCode = 200;
                        res.ContentType = "application/octet-stream";
                        res.ContentLength64 = bytes.Length;
                        res.OutputStream.Write(bytes, 0, bytes.Length);
                    }
                }
                else
                {
                    WriteJson(res, 404, new { error = "Unknown endpoint" });
                }
            }
            catch (Exception ex)
            {
                try { WriteJson(res, 500, new { error = ex.Message }); } catch { }
            }
            finally
            {
                try { res.Close(); } catch { }
            }
        }
    }
}
'@

Add-Type -TypeDefinition $csharpSource -ReferencedAssemblies @(
    'System.Drawing.dll',
    'System.Windows.Forms.dll',
    'System.Web.Extensions.dll',
    'System.IO.Compression.dll'
)

$engine = New-Object Svga520LocalAgent.ServerEngine($ConfigPath, $IndexPath)
$pin = $engine.GetPairingPin()

Clear-Host
Write-Host "=================================================================" -ForegroundColor Cyan
Write-Host "  SVGA520 Local Desktop Agent (Windows 10 / Windows 11)" -ForegroundColor White
Write-Host "  Running strictly on http://127.0.0.1:${LOCAL_AGENT_PORT}" -ForegroundColor Green
Write-Host "=================================================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "  PAIRING CODE (PIN):  $pin" -ForegroundColor Yellow
Write-Host ""
Write-Host "  - All file indexing & visual AI comparisons stay on this PC." -ForegroundColor Gray
Write-Host "  - Keep this window open while using AI Gift Finder on SVGA520." -ForegroundColor Gray
Write-Host "=================================================================" -ForegroundColor Cyan

$engine.Run(${LOCAL_AGENT_PORT})
`;
}

/**
 * Generates a one-click Windows 10/11 `.bat` installer & launcher script.
 * Embeds the UTF-8 PowerShell agent script as clean Base64 so there are zero
 * batch escaping issues and creates a Desktop shortcut on first run.
 */
export function generateWindowsBatchInstaller(): string {
  const ps1Content = generateWindowsPowerShellAgentScript();
  const utf8Bytes = new TextEncoder().encode(ps1Content);
  let binary = '';
  for (let i = 0; i < utf8Bytes.length; i++) {
    binary += String.fromCharCode(utf8Bytes[i]);
  }
  const b64 = btoa(binary);
  const b64Lines = b64.match(/.{1,120}/g) || [b64];

  return [
    '@echo off',
    'title SVGA520 Local Desktop Agent Installer & Launcher',
    'color 0B',
    'echo ============================================================',
    'echo   SVGA520 AI Gift Finder - Windows 10 / 11 Local Agent',
    'echo ============================================================',
    'echo.',
    'set "AGENT_DIR=%LOCALAPPDATA%\\SVGA520LocalAgent"',
    'if not exist "%AGENT_DIR%" mkdir "%AGENT_DIR%"',
    'set "PS1_FILE=%AGENT_DIR%\\SVGA520Agent.ps1"',
    'echo Installing local agent to %AGENT_DIR% ...',
    `powershell -NoProfile -ExecutionPolicy Bypass -Command "$raw = Get-Content -LiteralPath '%~f0' -Raw; $parts = $raw -split '::___PAYLOAD_BEGIN___', 2; $b = ($parts[1] -replace '\\s',''); [System.IO.File]::WriteAllBytes('%PS1_FILE%', [System.Convert]::FromBase64String($b))"`,
    'if errorlevel 1 (',
    '  echo Failed to extract local agent script.',
    '  pause',
    '  exit /b 1',
    ')',
    'powershell -NoProfile -ExecutionPolicy Bypass -Command "$ws = New-Object -ComObject WScript.Shell; $sc = $ws.CreateShortcut([Environment]::GetFolderPath(\'Desktop\') + \'\\SVGA520 Local Agent.lnk\'); $sc.TargetPath = \'powershell.exe\'; $sc.Arguments = \'-NoProfile -ExecutionPolicy Bypass -File \"\' + $env:LOCALAPPDATA + \'\\SVGA520LocalAgent\\SVGA520Agent.ps1\"\'; $sc.WorkingDirectory = $env:LOCALAPPDATA + \'\\SVGA520LocalAgent\'; $sc.Save()"',
    'echo Starting SVGA520 Local Agent on http://127.0.0.1:45200 ...',
    'powershell -NoProfile -ExecutionPolicy Bypass -File "%PS1_FILE%"',
    'pause',
    'exit /b 0',
    '::___PAYLOAD_BEGIN___',
    ...b64Lines,
  ].join('\r\n');
}
