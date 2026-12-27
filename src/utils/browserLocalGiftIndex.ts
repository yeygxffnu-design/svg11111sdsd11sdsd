import * as jszipNs from 'jszip';
import {
  IndexedGiftRecord,
  VisualFeatureFrame,
  compositeVapFrameOn96Canvas,
  computeVisualFeaturesFromRgba,
  decodeSvgaRawBytesToMovie,
  detectForegroundBoundingBox,
  detectUnboxedVapMetaFromSource,
  downsampleRgbaTo48,
  extractReferenceVisualFeatures,
  extractRenderedPagVisualFeatures,
  filterRequiredGiftMatches,
  findPeakVisibleFrameIndicesForMovie,
  getOriginalGiftPriorityRank,
  matchesGiftFormatFilter,
  rankLocalGiftSearchResults,
  scoreLocalGiftCandidate,
  scoreRgba48Pair,
  LocalGiftSearchResult,
  tokenizeSearchText,
} from './aiGiftFinderEngine';
import { readMeta, SvgaMovie } from './codecs';
import { decodePagBinaryToMovie } from './pagEngine';
import { decodeUniversalFileToSvgaMovie } from './svgaUniversalFormats';
import { clampMetaToVideoBounds, VapYyevaMeta } from './vapYyevaDetection';

const JSZipCtor: any = (jszipNs as any).default || jszipNs;

function yieldToMainThread(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

export function shouldYieldAfterWorkSlice(
  sliceStartMs: number,
  nowMs: number,
  budgetMs = 6
): boolean {
  return nowMs - sliceStartMs >= budgetMs;
}

function withPromiseTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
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

// FIFO lock serializing IndexedDB readwrite transactions so background chunk saves,
// visual-scan metadata updates, and blob caching never contend/hang STORE_ITEMS.
let _idbWriteTail: Promise<void> = Promise.resolve();
function enqueueIdbWrite<T>(task: () => Promise<T>): Promise<T> {
  const run = _idbWriteTail.then(task, task);
  _idbWriteTail = run.then(
    () => undefined,
    () => undefined
  );
  return run;
}

export interface BrowserAuthorizedFolder {
  id: string;
  name: string;
  fileCount: number;
  indexedAt: string;
  hasPersistentHandle: boolean;
  formatCounts?: Record<string, number>;
}

export const FEATURE_INDEX_VERSION = 5;

export interface BrowserLocalGiftEntry extends IndexedGiftRecord {
  folderId: string;
  relativePath: string;
  /** Native OS absolute path captured in Electron desktop app for instant 0-copy reopening across PC restarts */
  nativePath?: string;
  /** Runtime in-memory OS File pointer (zero-copy, 0 bytes of RAM for file contents) */
  liveFile?: File;
  /** True once visual hashes have been extracted for this file */
  visualReady?: boolean;
  /** Feature extraction schema version so stale v1/v2/v3 caches re-scan cleanly */
  featureVersion?: number;
}

export interface GiftFinderCacheStats {
  foldersCount: number;
  itemsCount: number;
  scannedItemsCount: number;
  blobsCount: number;
  blobsBytes: number;
  diskCacheFilesCount?: number;
  diskCacheBytes?: number;
  metadataBytes: number;
  totalBytes: number;
}

const DB_NAME = 'svga520_local_gift_finder_v2';
export const GIFT_FINDER_CACHE_DB_NAME = DB_NAME;
export const GIFT_FINDER_CACHE_CLEARED_EVENT = 'svga520:gift-finder-cache-cleared';
const DB_VERSION = 4;
const STORE_FOLDERS = 'folders';
const STORE_ITEMS = 'items';
const STORE_BLOBS = 'blobs';
const STORE_HANDLES = 'handles';

const INDEXABLE_EXTS = new Set([
  'svga',
  'pag',
  'vap',
  'yyeva',
  'mp4',
  'mov',
  'webm',
  'm4v',
  'mkv',
  'avi',
  'flv',
  'ts',
  'gif',
  'webp',
  'apng',
  'png',
  'jpg',
  'jpeg',
  'avif',
  'bmp',
  'svg',
  'lottie',
  'json',
  'tgs',
  'dotlottie',
]);

const OS_JUNK_NAMES = new Set(['.ds_store', 'desktop.ini', 'thumbs.db']);
const OS_JUNK_EXTS = new Set(['tmp', 'lnk', 'part', 'crdownload', 'ini', 'sys']);

export const IMPORT_FORMAT_GROUPS: ReadonlyArray<{
  key: string;
  labelAr: string;
  labelEn: string;
  exts: readonly string[];
}> = [
  { key: 'SVGA', labelAr: 'SVGA', labelEn: 'SVGA', exts: ['svga'] },
  { key: 'PAG', labelAr: 'PAG', labelEn: 'PAG', exts: ['pag'] },
  { key: 'VAP', labelAr: 'VAP', labelEn: 'VAP', exts: ['vap'] },
  { key: 'YYEVA', labelAr: 'YYEVA', labelEn: 'YYEVA', exts: ['yyeva'] },
  { key: 'MP4', labelAr: 'MP4', labelEn: 'MP4', exts: ['mp4', 'm4v'] },
  { key: 'MOV', labelAr: 'MOV', labelEn: 'MOV', exts: ['mov'] },
  { key: 'WEBM', labelAr: 'WebM', labelEn: 'WebM', exts: ['webm'] },
  { key: 'GIF', labelAr: 'GIF', labelEn: 'GIF', exts: ['gif'] },
  { key: 'WEBP', labelAr: 'WebP', labelEn: 'WebP', exts: ['webp'] },
  { key: 'PNG', labelAr: 'PNG', labelEn: 'PNG', exts: ['png', 'apng'] },
  { key: 'JPG', labelAr: 'JPG', labelEn: 'JPG', exts: ['jpg', 'jpeg'] },
  { key: 'LOTTIE', labelAr: 'Lottie', labelEn: 'Lottie', exts: ['lottie', 'json', 'tgs', 'dotlottie'] },
];

const IMPORT_FORMAT_MAP = new Map<string, readonly string[]>(
  IMPORT_FORMAT_GROUPS.map((g) => [g.key, g.exts])
);

export function expandImportFormatKeysToExts(formats: readonly string[]): Set<string> | null {
  if (!formats || formats.length === 0 || formats.includes('ALL')) {
    return null;
  }
  const exts = new Set<string>();
  for (let i = 0; i < formats.length; i++) {
    const key = String(formats[i] || '').toUpperCase().trim();
    if (!key || key === 'ALL') return null;
    if (key === 'GIFT_ONLY') {
      for (const gk of ['SVGA', 'PAG', 'VAP', 'YYEVA', 'MP4', 'MOV', 'WEBM', 'GIF', 'WEBP', 'LOTTIE']) {
        const list = IMPORT_FORMAT_MAP.get(gk);
        if (list) list.forEach((e) => exts.add(e));
      }
      continue;
    }
    const groupExts = IMPORT_FORMAT_MAP.get(key);
    if (groupExts) {
      groupExts.forEach((e) => exts.add(e));
    } else {
      exts.add(key.toLowerCase().replace(/^\./, ''));
    }
  }
  return exts.size > 0 ? exts : null;
}

export function buildAcceptAttributeForFormats(formats: readonly string[]): string | undefined {
  const exts = expandImportFormatKeysToExts(formats);
  if (!exts) return undefined;
  const acceptExts = new Set(exts);
  // Real Tencent VAP and YYEVA gifts are almost always saved inside .mp4/.mov containers on disk
  if (acceptExts.has('vap') || acceptExts.has('yyeva')) {
    acceptExts.add('mp4');
    acceptExts.add('mov');
  }
  return Array.from(acceptExts)
    .map((e) => `.${e}`)
    .join(',');
}

/**
 * Returns extensions to collect when browsing a folder or drop payload.
 * When VAP or YYEVA is selected without MP4, includes mp4/mov so embedded containers can be probed.
 */
export function expandCollectionExtsForFormats(formats: readonly string[]): Set<string> | null {
  const exts = expandImportFormatKeysToExts(formats);
  if (!exts) return null;
  if (exts.has('vap') || exts.has('yyeva')) {
    const out = new Set(exts);
    out.add('mp4');
    out.add('mov');
    return out;
  }
  return exts;
}

/**
 * Probes an MP4/MOV/VAP/YYEVA file header, trailer, and top-level/moov MP4 boxes cleanly
 * at any offset without loading large `mdat` video payloads into RAM.
 */
export async function probeVideoContainerKindFromFile(
  file: File
): Promise<{ kind: 'VAP' | 'YYEVA' | null; meta: VapYyevaMeta | null }> {
  try {
    const headLen = Math.min(file.size, 128 * 1024);
    const headBuf = await file.slice(0, headLen).arrayBuffer();
    let meta = readMeta(new Uint8Array(headBuf));
    if (meta) return { kind: meta.kind, meta };

    if (file.size > headLen) {
      const tailLen = Math.min(file.size, 1024 * 1024);
      const tailBuf = await file.slice(Math.max(0, file.size - tailLen), file.size).arrayBuffer();
      meta = readMeta(new Uint8Array(tailBuf));
      if (meta) return { kind: meta.kind, meta };
    }

    // Walk top-level MP4 box headers (16 bytes/box) to locate `vapc`/`yyev`/`udta`/`meta`/`moov` at any byte offset
    if (file.size > headLen) {
      const META_BOXES = new Set(['vapc', 'yyev', 'yyeva', 'udta', 'meta', 'free', 'skip', 'uuid']);
      const readBoxHdr = async (
        off: number,
        boundEnd: number
      ): Promise<{ type: string; size: number; hdrLen: number } | null> => {
        if (off + 8 > boundEnd) return null;
        const hdrLenRead = Math.min(16, boundEnd - off);
        const hBuf = new Uint8Array(await file.slice(off, off + hdrLenRead).arrayBuffer());
        if (hBuf.length < 8) return null;
        const dv = new DataView(hBuf.buffer, hBuf.byteOffset, hBuf.byteLength);
        let size = dv.getUint32(0);
        let hdrLen = 8;
        const c0 = hBuf[4];
        const c1 = hBuf[5];
        const c2 = hBuf[6];
        const c3 = hBuf[7];
        if (
          c0 < 0x20 || c0 > 0x7e ||
          c1 < 0x20 || c1 > 0x7e ||
          c2 < 0x20 || c2 > 0x7e ||
          c3 < 0x20 || c3 > 0x7e
        ) {
          return null;
        }
        const type = String.fromCharCode(c0, c1, c2, c3);
        if (size === 1) {
          if (hBuf.length < 16) return null;
          size = Number(dv.getBigUint64(8));
          hdrLen = 16;
        } else if (size === 0) {
          size = boundEnd - off;
        }
        if (!Number.isSafeInteger(size) || size < hdrLen) return null;
        return { type, size: Math.min(size, boundEnd - off), hdrLen };
      };

      const scanRangeForMeta = async (startOff: number, endOff: number, depth: number): Promise<VapYyevaMeta | null> => {
        let off = startOff;
        let count = 0;
        while (off + 8 <= endOff && count < 96) {
          count++;
          const box = await readBoxHdr(off, endOff);
          if (!box) break;
          if (META_BOXES.has(box.type) && box.size <= 4 * 1024 * 1024) {
            const boxBuf = await file.slice(off, off + box.size).arrayBuffer();
            const hit = readMeta(new Uint8Array(boxBuf));
            if (hit) return hit;
          } else if (box.type === 'moov') {
            if (box.size <= 2.5 * 1024 * 1024) {
              const boxBuf = await file.slice(off, off + box.size).arrayBuffer();
              const hit = readMeta(new Uint8Array(boxBuf));
              if (hit) return hit;
            } else if (depth < 2) {
              const hit = await scanRangeForMeta(off + box.hdrLen, off + box.size, depth + 1);
              if (hit) return hit;
            }
          }
          off += box.size;
        }
        return null;
      };

      meta = await scanRangeForMeta(0, file.size, 0);
      if (meta) return { kind: meta.kind, meta };
    }

    return { kind: null, meta: null };
  } catch {
    return { kind: null, meta: null };
  }
}

async function probeUnboxedVideoKindSingleFrame(
  file: File
): Promise<'VAP' | 'YYEVA' | null> {
  if (typeof document === 'undefined' || typeof URL === 'undefined') return null;
  return await withVideoDecodeSlot(async () => {
    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'metadata';
    video.src = url;
    try {
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('timeout')), 1400);
        video.onloadedmetadata = () => {
          clearTimeout(timer);
          resolve();
        };
        video.onerror = () => {
          clearTimeout(timer);
          reject(new Error('err'));
        };
      });
      const vw = video.videoWidth || 0;
      const vh = video.videoHeight || 0;
      if (vw < 32 || vh < 16) return null;
      const dur = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 1;
      await new Promise<void>((resolve) => {
        let done = false;
        const finish = () => {
          if (done) return;
          done = true;
          clearTimeout(t);
          video.removeEventListener('seeked', finish);
          resolve();
        };
        const t = setTimeout(finish, 220);
        video.addEventListener('seeked', finish);
        try {
          video.currentTime = Math.min(Math.max(0.05, dur * 0.42), Math.max(0.05, dur - 0.05));
        } catch {
          finish();
        }
      });
      const meta = detectUnboxedVapMetaFromSource(video, vw, vh, '');
      return meta?.kind || null;
    } catch {
      return null;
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

async function isLottieJsonFileHeader(file: File): Promise<boolean> {
  try {
    const head = await file.slice(0, Math.min(file.size, 8192)).text();
    return (
      head.includes('"layers"') &&
      (head.includes('"v"') || head.includes('"fr"') || head.includes('"op"') || head.includes('"ip"'))
    );
  } catch {
    return false;
  }
}

/**
 * Filters collected file entries according to selectedImportFormats.
 * - When VAP or YYEVA is selected (even combined with MP4/MOV), inspects .mp4/.mov/.m4v boxes
 *   to recognize and tag VAP/YYEVA containers accurately while still keeping requested MP4/MOV clips!
 * - When LOTTIE is selected, validates `.json` files so non-Lottie JSON configs are ignored cleanly.
 */
export async function filterEntriesForSelectedFormats<
  T extends { file: File; relativePath: string; fileHandle?: any; detectedFormat?: string },
>(
  entries: T[],
  selectedFormats: readonly string[],
  onProgress?: (done: number, total: number, matched: number) => void
): Promise<T[]> {
  if (!selectedFormats || selectedFormats.length === 0 || selectedFormats.includes('ALL')) {
    return entries;
  }
  const allowedExts = expandImportFormatKeysToExts(selectedFormats);
  if (!allowedExts) return entries;

  const upperSet = new Set(selectedFormats.map((f) => String(f || '').toUpperCase().trim()));
  const wantVap = upperSet.has('VAP') || upperSet.has('GIFT_ONLY');
  const wantYyeva = upperSet.has('YYEVA') || upperSet.has('GIFT_ONLY');
  const wantMp4 = allowedExts.has('mp4');
  const wantMov = allowedExts.has('mov');
  const wantLottie = upperSet.has('LOTTIE') || upperSet.has('GIFT_ONLY') || allowedExts.has('json');

  const kept: T[] = [];
  const mp4Candidates: Array<{ entry: T; ext: string }> = [];
  const jsonCandidates: T[] = [];

  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    const name = e.file.name;
    if (!name || name.startsWith('._') || OS_JUNK_NAMES.has(name.toLowerCase())) {
      continue;
    }
    const dot = name.lastIndexOf('.');
    const ext = dot >= 0 ? name.slice(dot + 1).toLowerCase() : '';
    if (!ext || OS_JUNK_EXTS.has(ext)) continue;

    if (ext === 'vap') {
      if (wantVap) kept.push({ ...e, detectedFormat: 'VAP' });
      continue;
    }
    if (ext === 'yyeva') {
      if (wantYyeva) kept.push({ ...e, detectedFormat: 'YYEVA' });
      continue;
    }
    if (ext === 'mp4' || ext === 'm4v' || ext === 'mov') {
      if (wantVap || wantYyeva) {
        // Always probe MP4/MOV/M4V containers when VAP or YYEVA is selected — even if MP4/MOV is also enabled!
        mp4Candidates.push({ entry: e, ext });
      } else if (((ext === 'mp4' || ext === 'm4v') && wantMp4) || (ext === 'mov' && wantMov)) {
        kept.push(ext === 'm4v' ? { ...e, detectedFormat: 'MP4' } : e);
      }
      continue;
    }
    if (ext === 'lottie' || ext === 'dotlottie' || ext === 'tgs') {
      if (wantLottie && allowedExts.has(ext)) {
        kept.push({ ...e, detectedFormat: 'LOTTIE' });
      }
      continue;
    }
    if (ext === 'json') {
      if (wantLottie && allowedExts.has('json')) {
        jsonCandidates.push(e);
      }
      continue;
    }
    if (isSupportedGiftExtension(name, allowedExts)) {
      if (ext === 'jpeg') {
        kept.push({ ...e, detectedFormat: 'JPG' });
      } else if (ext === 'apng') {
        kept.push({ ...e, detectedFormat: 'PNG' });
      } else {
        kept.push(e);
      }
    }
  }

  // Validate `.json` files as genuine Lottie animations (skip non-Lottie JSON configs)
  if (jsonCandidates.length > 0) {
    const jTotal = jsonCandidates.length;
    let jCursor = 0;
    let jSliceStart = typeof performance !== 'undefined' ? performance.now() : 0;
    const jsonWorker = async () => {
      while (jCursor < jTotal) {
        const cand = jsonCandidates[jCursor++];
        if (await isLottieJsonFileHeader(cand.file)) {
          kept.push({ ...cand, detectedFormat: 'LOTTIE' });
        }
        if (typeof performance !== 'undefined' && shouldYieldAfterWorkSlice(jSliceStart, performance.now(), 6)) {
          await yieldToMainThread();
          jSliceStart = performance.now();
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(12, jTotal) }, () => jsonWorker()));
  }

  if (mp4Candidates.length === 0) {
    return kept;
  }

  // Probe MP4/MOV header/trailer/top-level boxes in parallel batches of 12 with 6ms frame-budget yields
  const total = mp4Candidates.length;
  let cursor = 0;
  let done = 0;
  let boxedMatched = 0;
  let lastEmitMs = typeof performance !== 'undefined' ? performance.now() : 0;
  let probeSliceStart = lastEmitMs;

  const probeWorker = async () => {
    while (cursor < total) {
      const idx = cursor++;
      const { entry: cand, ext } = mp4Candidates[idx];
      const { kind } = await probeVideoContainerKindFromFile(cand.file);
      if (kind && ((kind === 'VAP' && wantVap) || (kind === 'YYEVA' && wantYyeva))) {
        kept.push({ ...cand, detectedFormat: kind });
        boxedMatched++;
      } else if (((ext === 'mp4' || ext === 'm4v') && wantMp4) || (ext === 'mov' && wantMov)) {
        kept.push(ext === 'm4v' ? { ...cand, detectedFormat: 'MP4' } : cand);
      }
      done++;
      const now = typeof performance !== 'undefined' ? performance.now() : 0;
      if (done === total || now - lastEmitMs >= 160) {
        lastEmitMs = now;
        onProgress?.(done, total, kept.length);
      }
      if (typeof performance !== 'undefined' && shouldYieldAfterWorkSlice(probeSliceStart, now, 6)) {
        await yieldToMainThread();
        probeSliceStart = performance.now();
      }
    }
  };

  await Promise.all(Array.from({ length: Math.min(12, total) }, () => probeWorker()));

  // Fallback for stripped/re-encoded MP4s that lost their `vapc`/`yyev` metadata boxes:
  // inspect up to 240 files visually when VAP/YYEVA was requested without plain MP4/MOV and zero boxed matches were found.
  if (boxedMatched === 0 && total > 0 && !wantMp4 && !wantMov) {
    const visualCap = Math.min(total, 240);
    let vCursor = 0;
    let visSliceStart = typeof performance !== 'undefined' ? performance.now() : 0;
    const visualWorker = async () => {
      while (vCursor < visualCap) {
        const idx = vCursor++;
        const { entry: cand } = mp4Candidates[idx];
        const kind = await probeUnboxedVideoKindSingleFrame(cand.file);
        if (kind && ((kind === 'VAP' && wantVap) || (kind === 'YYEVA' && wantYyeva))) {
          kept.push({ ...cand, detectedFormat: kind });
        }
        onProgress?.(vCursor, visualCap, kept.length);
        if (typeof performance !== 'undefined' && shouldYieldAfterWorkSlice(visSliceStart, performance.now(), 6)) {
          await yieldToMainThread();
          visSliceStart = performance.now();
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(4, visualCap) }, () => visualWorker()));
  }

  return kept;
}

// Runtime map of live OS File pointers, FileSystemFileHandles, and item metadata keyed by record id
const runtimeLiveFiles = new Map<string, File>();
const runtimeFileHandles = new Map<string, any>();
const runtimeItemMetaMap = new Map<
  string,
  { folderId: string; relativePath: string; name: string; nativePath?: string }
>();

interface DesktopGiftFinderBridge {
  isElectron?: boolean;
  getPathForFile?: (file: File) => string;
  cacheGiftFinderFile?: (payload: {
    itemId: string;
    fileName: string;
    mimeType?: string;
    bytes: ArrayBuffer;
  }) => Promise<{ ok: boolean; bytes?: number }>;
  cacheGiftFinderFileFromPath?: (payload: {
    itemId: string;
    nativePath: string;
    fileName: string;
    mimeType?: string;
  }) => Promise<{ ok: boolean; bytes?: number; skipped?: boolean }>;
  readGiftFinderFile?: (payload: {
    itemId: string;
    nativePath?: string;
    fileName?: string;
  }) => Promise<{
    ok: boolean;
    fileName?: string;
    mimeType?: string;
    bytes?: ArrayBuffer;
    source?: string;
  }>;
  removeGiftFinderCacheItems?: (itemIds: string[]) => Promise<{ ok: boolean; deletedFiles?: number }>;
  getGiftFinderDiskCacheStats?: () => Promise<{
    ok: boolean;
    cacheDir?: string;
    fileCount?: number;
    bytes?: number;
  }>;
  clearGiftFinderDiskCache?: () => Promise<{
    ok: boolean;
    deletedFiles?: number;
    freedBytes?: number;
  }>;
}

function getDesktopGiftFinderBridge(): DesktopGiftFinderBridge | null {
  if (typeof window === 'undefined') return null;
  const bridge = (window as unknown as { __DESKTOP_APP__?: DesktopGiftFinderBridge }).__DESKTOP_APP__;
  return bridge && bridge.isElectron ? bridge : null;
}

export function getNativePathForLocalFile(file: File | null | undefined): string {
  if (!file) return '';
  const bridge = getDesktopGiftFinderBridge();
  if (bridge && typeof bridge.getPathForFile === 'function') {
    try {
      const p = bridge.getPathForFile(file);
      if (typeof p === 'string' && p.trim()) return p.trim();
    } catch {}
  }
  try {
    const legacyPath = (file as any)?.path;
    if (typeof legacyPath === 'string' && legacyPath.trim()) return legacyPath.trim();
  } catch {}
  return '';
}

export function isVisualIndexableExtension(extLower: string): boolean {
  return INDEXABLE_EXTS.has(extLower);
}

export function isSupportedGiftExtension(
  filename: string,
  allowedExts?: Set<string> | null
): boolean {
  if (!filename) return false;
  const lowerName = filename.toLowerCase();
  if (lowerName.startsWith('._') || OS_JUNK_NAMES.has(lowerName)) return false;
  const dotIdx = lowerName.lastIndexOf('.');
  if (dotIdx < 0) return false;
  const ext = lowerName.slice(dotIdx + 1);
  if (!ext || OS_JUNK_EXTS.has(ext)) return false;
  if (allowedExts && allowedExts.size > 0) {
    return allowedExts.has(ext);
  }
  return true;
}

function openLocalDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (ev) => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_FOLDERS)) {
        db.createObjectStore(STORE_FOLDERS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_ITEMS)) {
        const itemStore = db.createObjectStore(STORE_ITEMS, { keyPath: 'id' });
        itemStore.createIndex('folderId', 'folderId', { unique: false });
      } else if (ev.oldVersion > 0 && ev.oldVersion < 4) {
        // Clear stale v1-v3 caches so v4 structural + VAP/PAG/SVGA1.x visual index rebuilds cleanly
        try {
          req.transaction?.objectStore(STORE_ITEMS).clear();
          req.transaction?.objectStore(STORE_FOLDERS).clear();
        } catch {}
      }
      if (!db.objectStoreNames.contains(STORE_BLOBS)) {
        db.createObjectStore(STORE_BLOBS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_HANDLES)) {
        db.createObjectStore(STORE_HANDLES, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open local index DB'));
  });
}

export async function loadBrowserLocalIndexState(): Promise<{
  folders: BrowserAuthorizedFolder[];
  items: BrowserLocalGiftEntry[];
}> {
  try {
    const db = await openLocalDb();
    const tx = db.transaction([STORE_FOLDERS, STORE_ITEMS], 'readonly');
    const foldersReq = tx.objectStore(STORE_FOLDERS).getAll();
    const itemsReq = tx.objectStore(STORE_ITEMS).getAll();

    const [rawFolders, items] = await Promise.all([
      new Promise<BrowserAuthorizedFolder[]>((res, rej) => {
        foldersReq.onsuccess = () => res(foldersReq.result || []);
        foldersReq.onerror = () => rej(foldersReq.error);
      }),
      new Promise<BrowserLocalGiftEntry[]>((res, rej) => {
        itemsReq.onsuccess = () => res(itemsReq.result || []);
        itemsReq.onerror = () => rej(itemsReq.error);
      }),
    ]);

    // Reconcile folder counts with persisted items so top badge & folder count never desync
    const actualCountByFolder = new Map<string, number>();
    const formatCountsByFolder = new Map<string, Record<string, number>>();
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      runtimeItemMetaMap.set(it.id, {
        folderId: it.folderId,
        relativePath: it.relativePath || it.path || it.name,
        name: it.name,
        ...(it.nativePath ? { nativePath: it.nativePath } : {}),
      });
      const fid = it.folderId;
      actualCountByFolder.set(fid, (actualCountByFolder.get(fid) || 0) + 1);
      let fc = formatCountsByFolder.get(fid);
      if (!fc) {
        fc = {};
        formatCountsByFolder.set(fid, fc);
      }
      const fmt = it.format || 'FILE';
      fc[fmt] = (fc[fmt] || 0) + 1;
    }
    const folders = rawFolders
      .map((f) => {
        const actual = actualCountByFolder.get(f.id);
        return typeof actual === 'number'
          ? { ...f, fileCount: actual, formatCounts: f.formatCounts || formatCountsByFolder.get(f.id) }
          : { ...f, fileCount: 0 };
      })
      .filter((f) => f.fileCount > 0);

    return { folders, items };
  } catch {
    return { folders: [], items: [] };
  }
}

/**
 * Saves lightweight metadata & visual hashes in background batches without copying multi-GB raw files.
 */
export async function saveMetadataBatchToDb(
  folder: BrowserAuthorizedFolder,
  itemsBatch: BrowserLocalGiftEntry[],
  options?: { persistSmallBlobs?: boolean }
): Promise<void> {
  return enqueueIdbWrite(async () => {
    try {
      const db = await openLocalDb();
      const storeNames = options?.persistSmallBlobs
        ? [STORE_FOLDERS, STORE_ITEMS, STORE_BLOBS]
        : [STORE_FOLDERS, STORE_ITEMS];
      const tx = db.transaction(storeNames, 'readwrite');
      const folderStore = tx.objectStore(STORE_FOLDERS);
      const itemStore = tx.objectStore(STORE_ITEMS);
      const blobStore = options?.persistSmallBlobs ? tx.objectStore(STORE_BLOBS) : null;

      folderStore.put(folder);

      for (let i = 0; i < itemsBatch.length; i++) {
        const item = itemsBatch[i];
        const { liveFile, ...serializable } = item;
        itemStore.put(serializable);
        if (blobStore && liveFile && liveFile.size <= 25 * 1024 * 1024) {
          try {
            blobStore.put({
              id: item.id,
              name: item.name,
              type: liveFile.type || 'application/octet-stream',
              blob: liveFile,
            });
          } catch {}
        }
      }

      await new Promise<void>((resolve) => {
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    } catch {
      // Non-fatal if browser quota restricted
    }
  });
}

/**
 * Persists all linked item metadata in non-blocking IndexedDB chunks immediately after instant linking
 * so total linked files and folder saved counts stay synchronized even for 100,000+ libraries.
 */
export async function saveInitialLinkedItemsInChunks(
  folder: BrowserAuthorizedFolder,
  items: BrowserLocalGiftEntry[],
  options?: {
    chunkSize?: number;
    shouldAbort?: () => boolean;
    replaceExistingFolderItems?: boolean;
  }
): Promise<void> {
  if (!items || items.length === 0) return;
  const chunkSize = Math.max(150, Math.min(800, options?.chunkSize || 400));
  try {
    // Let instant registration UI settle completely before writing IndexedDB chunks
    await new Promise<void>((r) => setTimeout(r, 250));
    if (options?.shouldAbort?.()) return;
    const db = await openLocalDb();
    for (let offset = 0; offset < items.length; offset += chunkSize) {
      if (options?.shouldAbort?.()) break;
      const end = Math.min(items.length, offset + chunkSize);
      await enqueueIdbWrite(async () => {
        if (options?.shouldAbort?.()) return;
        const tx = db.transaction(
          offset === 0 ? [STORE_FOLDERS, STORE_ITEMS] : [STORE_ITEMS],
          'readwrite'
        );
        const itemStore = tx.objectStore(STORE_ITEMS);
        if (offset === 0) {
          tx.objectStore(STORE_FOLDERS).put(folder);
          if (options?.replaceExistingFolderItems) {
            const idx = itemStore.index('folderId');
            await new Promise<void>((resolve) => {
              const cursorReq = idx.openCursor(IDBKeyRange.only(folder.id));
              cursorReq.onsuccess = () => {
                const cursor = cursorReq.result;
                if (cursor) {
                  cursor.delete();
                  cursor.continue();
                } else {
                  resolve();
                }
              };
              cursorReq.onerror = () => resolve();
            });
          }
        }
        for (let i = offset; i < end; i++) {
          const { liveFile: _ignored, ...serializable } = items[i];
          itemStore.put(serializable);
        }
        await new Promise<void>((resolve) => {
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        });
      });
      if (end < items.length) {
        await new Promise<void>((r) => setTimeout(r, 40));
      }
    }
  } catch {
    // Non-fatal if IndexedDB quota reached
  }
}

/**
 * Saves a single matched/opened file persistently (Electron isolated disk cache OR IndexedDB STORE_BLOBS)
 * so files survive app closes and Windows reboots until the user explicitly clears Gift Finder cache.
 */
export async function persistSingleFileBlobToDb(itemId: string, file: File): Promise<void> {
  if (!itemId || !file || file.size <= 0) return;

  const bridge = getDesktopGiftFinderBridge();
  const nativePath = getNativePathForLocalFile(file) || runtimeItemMetaMap.get(itemId)?.nativePath || '';
  if (bridge) {
    try {
      if (nativePath && bridge.cacheGiftFinderFileFromPath && file.size <= 250 * 1024 * 1024) {
        const res = await bridge.cacheGiftFinderFileFromPath({
          itemId,
          nativePath,
          fileName: file.name,
          mimeType: file.type || 'application/octet-stream',
        });
        if (res?.ok) return;
      }
      if (bridge.cacheGiftFinderFile && file.size <= 160 * 1024 * 1024) {
        const ab = await file.arrayBuffer();
        const res = await bridge.cacheGiftFinderFile({
          itemId,
          fileName: file.name,
          mimeType: file.type || 'application/octet-stream',
          bytes: ab,
        });
        if (res?.ok) return;
      }
    } catch {}
  }

  if (file.size > 90 * 1024 * 1024) return;
  return enqueueIdbWrite(async () => {
    try {
      const db = await openLocalDb();
      const tx = db.transaction([STORE_BLOBS], 'readwrite');
      tx.objectStore(STORE_BLOBS).put({
        id: itemId,
        name: file.name,
        type: file.type || 'application/octet-stream',
        blob: file,
      });
      await new Promise<void>((resolve) => {
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    } catch {}
  });
}

export async function removeBrowserFolderFromDb(folderId: string): Promise<void> {
  const deletedIds: string[] = [];
  await enqueueIdbWrite(async () => {
    try {
      const db = await openLocalDb();
      const tx = db.transaction(
        [STORE_FOLDERS, STORE_ITEMS, STORE_BLOBS, STORE_HANDLES],
        'readwrite'
      );
      tx.objectStore(STORE_FOLDERS).delete(folderId);
      tx.objectStore(STORE_HANDLES).delete(folderId);
      const itemStore = tx.objectStore(STORE_ITEMS);
      const blobStore = tx.objectStore(STORE_BLOBS);
      const idx = itemStore.index('folderId');
      await new Promise<void>((resolve) => {
        const cursorReq = idx.openCursor(IDBKeyRange.only(folderId));
        cursorReq.onsuccess = () => {
          const cursor = cursorReq.result;
          if (cursor) {
            const pk = String(cursor.primaryKey);
            deletedIds.push(pk);
            runtimeLiveFiles.delete(pk);
            runtimeFileHandles.delete(pk);
            runtimeItemMetaMap.delete(pk);
            blobStore.delete(pk);
            cursor.delete();
            cursor.continue();
          } else {
            resolve();
          }
        };
        cursorReq.onerror = () => resolve();
      });
      await new Promise<void>((resolve) => {
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    } catch {}
  });

  if (deletedIds.length > 0) {
    const bridge = getDesktopGiftFinderBridge();
    if (bridge?.removeGiftFinderCacheItems) {
      try {
        await bridge.removeGiftFinderCacheItems(deletedIds);
      } catch {}
    }
  }
}

export async function clearAllBrowserLocalIndex(): Promise<void> {
  runtimeLiveFiles.clear();
  runtimeFileHandles.clear();
  runtimeItemMetaMap.clear();
  await enqueueIdbWrite(async () => {
    try {
      const db = await openLocalDb();
      const tx = db.transaction(
        [STORE_FOLDERS, STORE_ITEMS, STORE_BLOBS, STORE_HANDLES],
        'readwrite'
      );
      tx.objectStore(STORE_FOLDERS).clear();
      tx.objectStore(STORE_ITEMS).clear();
      tx.objectStore(STORE_BLOBS).clear();
      tx.objectStore(STORE_HANDLES).clear();
      await new Promise<void>((resolve) => {
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    } catch {}
  });
  const bridge = getDesktopGiftFinderBridge();
  if (bridge?.clearGiftFinderDiskCache) {
    try {
      await bridge.clearGiftFinderDiskCache();
    } catch {}
  }
}

/**
 * Measures ONLY the AI Gift Finder's isolated IndexedDB (`svga520_local_gift_finder_v2`)
 * plus its isolated Electron disk cache (`gift_finder_cache/`).
 * Completely separate from the rest of the site's `mt_persistent_cache_v1` / CacheStorage / Chromium disk cache.
 */
export async function getGiftFinderCacheStats(): Promise<GiftFinderCacheStats> {
  const empty: GiftFinderCacheStats = {
    foldersCount: 0,
    itemsCount: 0,
    scannedItemsCount: 0,
    blobsCount: 0,
    blobsBytes: 0,
    diskCacheFilesCount: 0,
    diskCacheBytes: 0,
    metadataBytes: 0,
    totalBytes: 0,
  };
  const bridge = getDesktopGiftFinderBridge();
  const diskStatsPromise = bridge?.getGiftFinderDiskCacheStats
    ? bridge.getGiftFinderDiskCacheStats().catch(() => null)
    : Promise.resolve(null);

  if (typeof indexedDB === 'undefined') {
    const disk = await diskStatsPromise;
    const diskBytes = Number(disk?.bytes || 0);
    const diskCount = Number(disk?.fileCount || 0);
    return {
      ...empty,
      blobsCount: diskCount,
      blobsBytes: diskBytes,
      diskCacheFilesCount: diskCount,
      diskCacheBytes: diskBytes,
      totalBytes: diskBytes,
    };
  }
  try {
    const [db, disk] = await Promise.all([openLocalDb(), diskStatsPromise]);
    const tx = db.transaction([STORE_FOLDERS, STORE_ITEMS, STORE_BLOBS], 'readonly');
    const foldersReq = tx.objectStore(STORE_FOLDERS).count();
    const foldersCount = await new Promise<number>((res) => {
      foldersReq.onsuccess = () => res(Number(foldersReq.result || 0));
      foldersReq.onerror = () => res(0);
    });

    let itemsCount = 0;
    let scannedItemsCount = 0;
    let metadataBytes = 0;
    await new Promise<void>((resolve) => {
      const req = tx.objectStore(STORE_ITEMS).openCursor();
      req.onsuccess = () => {
        const cursor = req.result;
        if (!cursor) {
          resolve();
          return;
        }
        itemsCount++;
        const v = cursor.value as BrowserLocalGiftEntry | undefined;
        if (v) {
          const frameCount = Array.isArray(v.frames) ? v.frames.length : 0;
          if (frameCount > 0 || v.visualReady) scannedItemsCount++;
          const thumbLen = typeof v.thumbnailDataUrl === 'string' ? v.thumbnailDataUrl.length : 0;
          metadataBytes += 220 + thumbLen + frameCount * 420;
        }
        cursor.continue();
      };
      req.onerror = () => resolve();
    });

    let idbBlobsCount = 0;
    let idbBlobsBytes = 0;
    await new Promise<void>((resolve) => {
      const req = tx.objectStore(STORE_BLOBS).openCursor();
      req.onsuccess = () => {
        const cursor = req.result;
        if (!cursor) {
          resolve();
          return;
        }
        idbBlobsCount++;
        const val = cursor.value as { blob?: { size?: number } } | undefined;
        if (val?.blob && typeof val.blob.size === 'number') {
          idbBlobsBytes += val.blob.size;
        }
        cursor.continue();
      };
      req.onerror = () => resolve();
    });

    const diskCacheFilesCount = Number(disk?.fileCount || 0);
    const diskCacheBytes = Number(disk?.bytes || 0);
    const blobsCount = idbBlobsCount + diskCacheFilesCount;
    const blobsBytes = idbBlobsBytes + diskCacheBytes;

    return {
      foldersCount,
      itemsCount,
      scannedItemsCount,
      blobsCount,
      blobsBytes,
      diskCacheFilesCount,
      diskCacheBytes,
      metadataBytes,
      totalBytes: blobsBytes + metadataBytes,
    };
  } catch {
    return empty;
  }
}

export function onGiftFinderCacheCleared(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = () => listener();
  window.addEventListener(GIFT_FINDER_CACHE_CLEARED_EVENT, handler);
  return () => window.removeEventListener(GIFT_FINDER_CACHE_CLEARED_EVENT, handler);
}

/**
 * Clears ONLY the AI Gift Finder cache (`svga520_local_gift_finder_v2` + Electron `gift_finder_cache` + runtime pointers),
 * leaving all other app/gallery/video-links/Electron caches untouched.
 */
export async function clearGiftFinderCacheOnly(): Promise<{
  ok: boolean;
  freedBytes: number;
  deletedItems: number;
}> {
  const before = await getGiftFinderCacheStats();
  await clearAllBrowserLocalIndex();
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(GIFT_FINDER_CACHE_CLEARED_EVENT));
  }
  return {
    ok: true,
    freedBytes: before.totalBytes,
    deletedItems: before.itemsCount + before.blobsCount + before.foldersCount,
  };
}

/**
 * Gently persists uploaded gift files into Gift Finder's isolated persistent cache
 * (Electron `%APPDATA%/MotionTools/gift_finder_cache/` on Windows desktop, or IndexedDB `STORE_BLOBS` on web)
 * in non-blocking background waves so files remain 100% playable, downloadable & processable even after restarting Windows!
 */
export async function persistSmallLibraryBlobsInBackground(
  items: BrowserLocalGiftEntry[],
  options?: {
    maxFileBytes?: number;
    maxTotalStoreBytes?: number;
    shouldAbort?: () => boolean;
    onComplete?: () => void;
  }
): Promise<number> {
  if (!items || items.length === 0) return 0;
  const bridge = getDesktopGiftFinderBridge();
  const isElectron = Boolean(bridge);
  const maxFileBytes = options?.maxFileBytes ?? (isElectron ? 120 * 1024 * 1024 : 60 * 1024 * 1024);
  const maxTotalStoreBytes =
    options?.maxTotalStoreBytes ?? (isElectron ? 1536 * 1024 * 1024 : 512 * 1024 * 1024);

  try {
    await new Promise<void>((r) => setTimeout(r, 180));
    if (options?.shouldAbort?.()) return 0;

    const currentStats = await getGiftFinderCacheStats();
    let usedBytes = currentStats.blobsBytes;

    // On Electron Desktop:
    // 1. Any file WITHOUT a nativePath (e.g. unpacked from .zip or virtual file) MUST be cached on disk.
    // 2. Files WITH a nativePath are ALREADY permanently accessible via nativePath across Windows restarts,
    //    and we also mirror them into gift_finder_cache via zero-RAM disk copy up to maxTotalStoreBytes
    //    so even moving/deleting the original file won't break quick access!
    if (isElectron && bridge) {
      let saved = 0;
      const priorityNoPath: Array<{ item: BrowserLocalGiftEntry; file: File }> = [];
      const withNativePath: Array<{ item: BrowserLocalGiftEntry; file: File; nativePath: string }> = [];

      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        const f = it.liveFile || runtimeLiveFiles.get(it.id);
        if (!f || f.size <= 0 || f.size > maxFileBytes) continue;
        const np = it.nativePath || getNativePathForLocalFile(f);
        if (!np) {
          priorityNoPath.push({ item: it, file: f });
        } else {
          withNativePath.push({ item: it, file: f, nativePath: np });
        }
      }

      for (let i = 0; i < priorityNoPath.length; i++) {
        if (options?.shouldAbort?.()) break;
        const { item, file } = priorityNoPath[i];
        if (usedBytes + file.size > maxTotalStoreBytes) break;
        if (bridge.cacheGiftFinderFile) {
          try {
            const ab = await file.arrayBuffer();
            const res = await bridge.cacheGiftFinderFile({
              itemId: item.id,
              fileName: item.name,
              mimeType: file.type || 'application/octet-stream',
              bytes: ab,
            });
            if (res?.ok) {
              usedBytes += file.size;
              saved++;
            }
          } catch {}
        }
        if ((i & 3) === 3) {
          await new Promise<void>((r) => setTimeout(r, 15));
        }
      }

      if (bridge.cacheGiftFinderFileFromPath && usedBytes < maxTotalStoreBytes) {
        for (let i = 0; i < withNativePath.length; i++) {
          if (options?.shouldAbort?.()) break;
          const { item, file, nativePath } = withNativePath[i];
          if (usedBytes + file.size > maxTotalStoreBytes) break;
          try {
            const res = await bridge.cacheGiftFinderFileFromPath({
              itemId: item.id,
              nativePath,
              fileName: item.name,
              mimeType: file.type || 'application/octet-stream',
            });
            if (res?.ok && !res.skipped) {
              usedBytes += file.size;
              saved++;
            }
          } catch {}
          if ((i & 5) === 5) {
            await new Promise<void>((r) => setTimeout(r, 20));
          }
        }
      }

      options?.onComplete?.();
      return saved;
    }

    if (typeof indexedDB === 'undefined') {
      options?.onComplete?.();
      return 0;
    }
    if (usedBytes >= maxTotalStoreBytes) {
      options?.onComplete?.();
      return 0;
    }

    const db = await openLocalDb();
    // Read existing blob keys first so we don't rewrite already-cached files
    const existingBlobKeys = new Set<string>();
    try {
      const rtx = db.transaction([STORE_BLOBS], 'readonly');
      const keysReq = rtx.objectStore(STORE_BLOBS).getAllKeys();
      const keys = await new Promise<IDBValidKey[]>((resolve) => {
        keysReq.onsuccess = () => resolve(keysReq.result || []);
        keysReq.onerror = () => resolve([]);
      });
      for (let i = 0; i < keys.length; i++) {
        existingBlobKeys.add(String(keys[i]));
      }
    } catch {}

    const candidates: Array<{ item: BrowserLocalGiftEntry; file: File }> = [];
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (existingBlobKeys.has(it.id)) continue;
      const f = it.liveFile || runtimeLiveFiles.get(it.id);
      if (!f || f.size <= 0 || f.size > maxFileBytes) continue;
      if (usedBytes + f.size > maxTotalStoreBytes) break;
      usedBytes += f.size;
      candidates.push({ item: it, file: f });
    }

    if (candidates.length === 0) {
      options?.onComplete?.();
      return 0;
    }

    let saved = 0;
    const batchSize = 4;
    for (let i = 0; i < candidates.length; i += batchSize) {
      if (options?.shouldAbort?.()) break;
      const chunk = candidates.slice(i, i + batchSize);
      await enqueueIdbWrite(async () => {
        if (options?.shouldAbort?.()) return;
        const tx = db.transaction([STORE_BLOBS], 'readwrite');
        const store = tx.objectStore(STORE_BLOBS);
        for (const { item, file } of chunk) {
          try {
            store.put({
              id: item.id,
              name: item.name,
              type: file.type || 'application/octet-stream',
              blob: file,
            });
            saved++;
          } catch {}
        }
        await new Promise<void>((resolve) => {
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        });
      });
      if (i + batchSize < candidates.length) {
        await new Promise<void>((r) => setTimeout(r, 25));
      }
    }
    options?.onComplete?.();
    return saved;
  } catch {
    options?.onComplete?.();
    return 0;
  }
}

export async function saveStoredDirectoryHandle(folderId: string, handle: any): Promise<void> {
  if (!folderId || !handle || typeof indexedDB === 'undefined') return;
  return enqueueIdbWrite(async () => {
    try {
      const db = await openLocalDb();
      const tx = db.transaction([STORE_HANDLES], 'readwrite');
      tx.objectStore(STORE_HANDLES).put({
        id: folderId,
        handle,
        savedAt: Date.now(),
      });
      await new Promise<void>((resolve) => {
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    } catch {}
  });
}

export async function getStoredDirectoryHandle(folderId: string): Promise<any | null> {
  try {
    const db = await openLocalDb();
    const tx = db.transaction([STORE_HANDLES], 'readonly');
    const req = tx.objectStore(STORE_HANDLES).get(folderId);
    return await new Promise<any>((resolve) => {
      req.onsuccess = () => resolve(req.result?.handle || null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

const EMPTY_TOKENS: string[] = [];
const EMPTY_FRAMES: VisualFeatureFrame[] = [];

function createInstantEntryLoop(
  totalCount: number,
  getEntryAt: (i: number) => { file: File; relativePath: string; fileHandle?: any; detectedFormat?: string },
  folderName: string,
  options?: {
    folderId?: string;
    existingItems?: BrowserLocalGiftEntry[];
    allowedExts?: Set<string> | null;
    replaceFolderContents?: boolean;
  }
): {
  folder: BrowserAuthorizedFolder;
  allFolderItems: BrowserLocalGiftEntry[];
  needsVisualScan: BrowserLocalGiftEntry[];
  reusedCachedCount: number;
  skippedByFilterCount: number;
  formatCounts: Record<string, number>;
} {
  const folderId =
    options?.folderId ||
    `folder_${folderName.toLowerCase().replace(/[^a-z0-9\u0600-\u06ff]+/g, '_')}`;

  const allowedExts = options?.allowedExts && options.allowedExts.size > 0 ? options.allowedExts : null;

  const existingById = new Map<string, BrowserLocalGiftEntry>();
  const hasExisting = Boolean(options?.existingItems && options.existingItems.length > 0);
  if (hasExisting && options?.existingItems) {
    const prevList = options.existingItems;
    for (let i = 0; i < prevList.length; i++) {
      const prev = prevList[i];
      if (prev.folderId === folderId) {
        existingById.set(prev.id, prev);
      }
    }
  }

  const allFolderItems: BrowserLocalGiftEntry[] = [];
  const needsVisualScan: BrowserLocalGiftEntry[] = [];
  const formatCounts: Record<string, number> = {};
  let reusedCachedCount = 0;
  let skippedByFilterCount = 0;
  const nowIso = new Date().toISOString();
  const seenIds = hasExisting ? new Set<string>() : null;
  const deferTokens = totalCount > 2000;
  const extInfoCache = new Map<string, { extUpper: string; isVisual: boolean } | null>();
  let lastRawSub = '';
  let lastCachedSub = folderName;

  for (let i = 0; i < totalCount; i++) {
    const { file, relativePath, fileHandle, detectedFormat } = getEntryAt(i);
    const fname = file.name;
    if (
      !fname ||
      fname.startsWith('._') ||
      OS_JUNK_NAMES.has(fname.toLowerCase())
    ) {
      continue;
    }
    const dotIdx = fname.lastIndexOf('.');
    if (dotIdx < 0) continue;
    const rawExt = fname.slice(dotIdx + 1);

    let extInfo = extInfoCache.get(rawExt);
    if (extInfo === undefined) {
      const low = rawExt.toLowerCase();
      if (!low || OS_JUNK_EXTS.has(low)) {
        extInfo = null;
      } else {
        extInfo = {
          extUpper: low.toUpperCase(),
          isVisual: INDEXABLE_EXTS.has(low),
        };
      }
      extInfoCache.set(rawExt, extInfo);
    }

    if (extInfo === null) {
      if (allowedExts) skippedByFilterCount++;
      continue;
    }
    const lowExt = extInfo.extUpper.toLowerCase();
    const formatAllowed =
      !allowedExts ||
      allowedExts.has(lowExt) ||
      Boolean(detectedFormat && allowedExts.has(detectedFormat.toLowerCase()));
    if (!formatAllowed) {
      skippedByFilterCount++;
      continue;
    }
    const finalFormat = detectedFormat ? detectedFormat.toUpperCase() : extInfo.extUpper;

    const rel = relativePath || `${folderName}/${fname}`;
    const uniqueKey = rel && rel !== fname ? rel : fname;
    const id = `${folderId}::${uniqueKey}::${file.size}`;
    const nativePath = getNativePathForLocalFile(file);
    runtimeLiveFiles.set(id, file);
    if (fileHandle) {
      runtimeFileHandles.set(id, fileHandle);
    }
    runtimeItemMetaMap.set(id, {
      folderId,
      relativePath: rel,
      name: fname,
      ...(nativePath ? { nativePath } : {}),
    });

    const cached = existingById.get(id);
    if (cached) {
      if (
        cached.featureVersion === FEATURE_INDEX_VERSION &&
        cached.frames &&
        cached.frames.length > 0
      ) {
        cached.liveFile = file;
        cached.visualReady = true;
        if (nativePath && !cached.nativePath) {
          cached.nativePath = nativePath;
        }
        if (detectedFormat && cached.format !== finalFormat) {
          cached.format = finalFormat;
        }
        if (!seenIds || !seenIds.has(id)) {
          seenIds?.add(id);
          allFolderItems.push(cached);
          formatCounts[cached.format] = (formatCounts[cached.format] || 0) + 1;
          reusedCachedCount++;
        }
        continue;
      }
      // Duplicate path+size within same upload batch
      if (!hasExisting) continue;
    }

    const slashIdx = rel.lastIndexOf('/');
    let subFolder: string;
    if (slashIdx > 0) {
      if (lastRawSub.length === slashIdx && rel.startsWith(lastRawSub)) {
        subFolder = lastCachedSub;
      } else {
        subFolder = rel.slice(0, slashIdx);
        lastRawSub = subFolder;
        lastCachedSub = subFolder;
      }
    } else {
      subFolder = folderName;
    }

    const entry: BrowserLocalGiftEntry = {
      id,
      folderId,
      name: fname,
      path: rel,
      relativePath: rel,
      folder: subFolder,
      format: finalFormat,
      sizeBytes: file.size,
      modifiedAt: nowIso,
      width: 0,
      height: 0,
      frames: EMPTY_FRAMES,
      thumbnailDataUrl: '',
      tokens: deferTokens ? EMPTY_TOKENS : tokenizeSearchText(`${fname} ${subFolder}`),
      ...(nativePath ? { nativePath } : {}),
      liveFile: file,
      visualReady: !extInfo.isVisual,
      featureVersion: FEATURE_INDEX_VERSION,
    };

    existingById.set(id, entry);
    seenIds?.add(id);
    allFolderItems.push(entry);
    formatCounts[finalFormat] = (formatCounts[finalFormat] || 0) + 1;
    if (extInfo.isVisual) {
      needsVisualScan.push(entry);
    }
  }

  if (hasExisting && options?.existingItems && !options?.replaceFolderContents) {
    const prevList = options.existingItems;
    for (let i = 0; i < prevList.length; i++) {
      const prev = prevList[i];
      if (prev.folderId === folderId && seenIds && !seenIds.has(prev.id)) {
        if (allowedExts) {
          const prevFmtLow = (prev.format || '').toLowerCase();
          const prevOk =
            allowedExts.has(prevFmtLow) || isSupportedGiftExtension(prev.name, allowedExts);
          if (!prevOk) continue;
        }
        seenIds.add(prev.id);
        allFolderItems.push(prev);
        formatCounts[prev.format] = (formatCounts[prev.format] || 0) + 1;
      }
    }
  }

  const folder: BrowserAuthorizedFolder = {
    id: folderId,
    name: folderName,
    fileCount: allFolderItems.length,
    indexedAt: nowIso,
    hasPersistentHandle: false,
    formatCounts,
  };

  return {
    folder,
    allFolderItems,
    needsVisualScan,
    reusedCachedCount,
    skippedByFilterCount,
    formatCounts,
  };
}

/**
 * PHASE 1: INSTANT ZERO-COPY REGISTRATION (< 1s even for 100,000 files!)
 * Registers OS File pointers in memory immediately without reading or copying file contents from disk,
 * and reuses any previously cached visual hashes by matching (folderId + relativePath + file.size).
 */
export function registerFilesInstantly(
  folderName: string,
  entries: Array<{ file: File; relativePath: string; fileHandle?: any; detectedFormat?: string }>,
  options?: {
    folderId?: string;
    existingItems?: BrowserLocalGiftEntry[];
    allowedExts?: Set<string> | null;
    replaceFolderContents?: boolean;
  }
): {
  folder: BrowserAuthorizedFolder;
  allFolderItems: BrowserLocalGiftEntry[];
  needsVisualScan: BrowserLocalGiftEntry[];
  reusedCachedCount: number;
  skippedByFilterCount: number;
  formatCounts: Record<string, number>;
} {
  return createInstantEntryLoop(
    entries.length,
    (i) => entries[i],
    folderName,
    options
  );
}

/**
 * Direct zero-allocation FileList registration for 100,000+ file selections (<input multiple / webkitdirectory>).
 */
export function registerFileListInstantly(
  folderName: string,
  fileList: FileList,
  options?: {
    folderId?: string;
    existingItems?: BrowserLocalGiftEntry[];
    isDirectMultiFiles?: boolean;
    allowedExts?: Set<string> | null;
    replaceFolderContents?: boolean;
  }
): {
  folder: BrowserAuthorizedFolder;
  allFolderItems: BrowserLocalGiftEntry[];
  needsVisualScan: BrowserLocalGiftEntry[];
  reusedCachedCount: number;
  skippedByFilterCount: number;
  formatCounts: Record<string, number>;
} {
  const isDirect = Boolean(options?.isDirectMultiFiles);
  const reusableObj = { file: fileList[0], relativePath: '' };
  return createInstantEntryLoop(
    fileList.length,
    (i) => {
      const f = fileList[i];
      reusableObj.file = f;
      reusableObj.relativePath = isDirect
        ? `SelectedGifts/${f.name}`
        : (f as any).webkitRelativePath || `${folderName}/${f.name}`;
      return reusableObj;
    },
    folderName,
    options
  );
}

// Limit concurrent HTMLVideoElement decoders to 3 with explicit media pipeline disposal
// so VAP / YYEVA / MP4 files decode smoothly without GPU/main-thread stalling!
let _activeVideoDecodes = 0;
const _videoDecodeWaiters: Array<() => void> = [];
async function withVideoDecodeSlot<T>(fn: () => Promise<T>): Promise<T> {
  if (_activeVideoDecodes >= 3) {
    await new Promise<void>((res) => _videoDecodeWaiters.push(res));
  }
  _activeVideoDecodes++;
  try {
    return await fn();
  } finally {
    _activeVideoDecodes = Math.max(0, _activeVideoDecodes - 1);
    const next = _videoDecodeWaiters.shift();
    if (next) next();
  }
}

/**
 * Ultra-fast hardware-accelerated visual feature extractor using createImageBitmap,
 * SVGA 1.x/2.0 & compiled PAG & Lottie rendering, animated ImageDecoder, and alpha-composited VAP/YYEVA.
 */
export interface LiveRgba48Patch {
  rgba48: Uint8ClampedArray;
  aspectRatio: number;
  timestampSec?: number;
  previewDataUrl?: string;
}

async function extractTurboVisualFeaturesForEntry(
  file: File,
  sharedCanvas: HTMLCanvasElement,
  sharedCtx: CanvasRenderingContext2D,
  reusableCompCanvas?: HTMLCanvasElement | null,
  reusableAlphaCanvas?: HTMLCanvasElement | null,
  collectRgba48?: LiveRgba48Patch[]
): Promise<{
  width: number;
  height: number;
  frames: VisualFeatureFrame[];
  thumbnailDataUrl: string;
  detectedFormat?: 'VAP' | 'YYEVA';
}> {
  const denseVerifyMode = Boolean(collectRgba48);
  const nameLower = file.name.toLowerCase();
  const dotIdx = nameLower.lastIndexOf('.');
  const ext = dotIdx >= 0 ? nameLower.slice(dotIdx + 1) : '';

  const hasFrameContrast = (feat: VisualFeatureFrame): boolean => {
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
    return maxLum - minLum >= 12 && sum / Math.max(1, g.length / 3) >= 4;
  };

  const renderFittedThumb = (
    source: CanvasImageSource,
    srcW: number,
    srcH: number,
    quality = 0.78
  ): string => {
    sharedCtx.fillStyle = '#0b0e1a';
    sharedCtx.fillRect(0, 0, 96, 96);
    const scale = Math.min(96 / Math.max(1, srcW), 96 / Math.max(1, srcH));
    const dw = Math.max(1, Math.round(srcW * scale));
    const dh = Math.max(1, Math.round(srcH * scale));
    const dx = Math.round((96 - dw) / 2);
    const dy = Math.round((96 - dh) / 2);
    sharedCtx.drawImage(source, dx, dy, dw, dh);
    return sharedCanvas.toDataURL('image/jpeg', quality);
  };

  const drawSourceToShared = (
    source: CanvasImageSource,
    srcW: number,
    srcH: number,
    timestampSec?: number,
    patchPreviewUrl?: string
  ): { feat: VisualFeatureFrame; rgba: Uint8ClampedArray; energy: number } => {
    // Stretch directly onto 96x96 so 100% of grid cells represent artwork (zero #0b0e1a letterbox bias!)
    sharedCtx.clearRect(0, 0, 96, 96);
    sharedCtx.drawImage(source, 0, 0, 96, 96);
    const imgData = sharedCtx.getImageData(0, 0, 96, 96);
    const feat = computeVisualFeaturesFromRgba(imgData.data, 96, 96);
    feat.aspectRatio = srcH > 0 ? Number((srcW / srcH).toFixed(3)) : 1;
    if (typeof timestampSec === 'number') {
      feat.timestampSec = timestampSec;
    }
    if (collectRgba48) {
      collectRgba48.push({
        rgba48: downsampleRgbaTo48(imgData.data, 96, 96),
        aspectRatio: feat.aspectRatio,
        ...(typeof timestampSec === 'number' ? { timestampSec } : {}),
        ...(patchPreviewUrl ? { previewDataUrl: patchPreviewUrl } : {}),
      });
    }
    let energy = 0;
    for (let i = 0; i < feat.colorGrid.length; i++) energy += feat.colorGrid[i];
    return { feat, rgba: imgData.data, energy };
  };

  const extractTightCropFeat = (
    source: CanvasImageSource,
    srcW: number,
    srcH: number,
    probeRgba: Uint8ClampedArray,
    sampleCornerBg = true,
    timestampSec?: number,
    patchPreviewUrl?: string
  ): VisualFeatureFrame | null => {
    const box = detectForegroundBoundingBox(probeRgba, 96, 96, {
      alphaThreshold: 20,
      bgColorDistanceThreshold: 36,
      sampleCornerBg,
    });
    if (!box || (box.width >= 82 && box.height >= 82) || box.width < 14 || box.height < 14) {
      return null;
    }
    const sx = Math.max(0, Math.floor((box.minX / 96) * srcW));
    const sy = Math.max(0, Math.floor((box.minY / 96) * srcH));
    const sw = Math.min(srcW - sx, Math.max(12, Math.ceil((box.width / 96) * srcW)));
    const sh = Math.min(srcH - sy, Math.max(12, Math.ceil((box.height / 96) * srcH)));
    sharedCtx.clearRect(0, 0, 96, 96);
    sharedCtx.drawImage(source, sx, sy, sw, sh, 0, 0, 96, 96);
    const cropImgData = sharedCtx.getImageData(0, 0, 96, 96);
    const cropFeat = computeVisualFeaturesFromRgba(cropImgData.data, 96, 96);
    cropFeat.aspectRatio = sh > 0 ? Number((sw / sh).toFixed(3)) : 1;
    if (typeof timestampSec === 'number') {
      cropFeat.timestampSec = timestampSec;
    }
    if (collectRgba48) {
      collectRgba48.push({
        rgba48: downsampleRgbaTo48(cropImgData.data, 96, 96),
        aspectRatio: cropFeat.aspectRatio,
        ...(typeof timestampSec === 'number' ? { timestampSec } : {}),
        ...(patchPreviewUrl ? { previewDataUrl: patchPreviewUrl } : {}),
      });
    }
    return cropFeat;
  };

  const renderSvgaMovieToTurboFeatures = async (
    movie: SvgaMovie,
    peakCount = 4
  ): Promise<{
    width: number;
    height: number;
    frames: VisualFeatureFrame[];
    thumbnailDataUrl: string;
  } | null> => {
    const W = Math.max(1, Math.round(movie.w || 300));
    const H = Math.max(1, Math.round(movie.h || 300));
    const matteSourceKeys = new Set<string>();
    for (const sp of movie.sp || []) {
      if (sp?.mk) matteSourceKeys.add(sp.mk);
    }
    const peakIndices = findPeakVisibleFrameIndicesForMovie(movie, peakCount);
    const activeKeys = new Set<string>();
    for (const s of movie.sp || []) {
      if (!s?.fr || (s.key && matteSourceKeys.has(s.key))) continue;
      for (let p = 0; p < peakIndices.length; p++) {
        const fe = s.fr[peakIndices[p]];
        if (fe && fe.a > 0.02) {
          activeKeys.add(s.key);
          break;
        }
      }
    }

    const imEntries = Object.entries(movie.im || {}).filter(
      ([k, b]) => b && b.byteLength > 64 && !matteSourceKeys.has(k) && (activeKeys.size === 0 || activeKeys.has(k))
    );

    if (imEntries.length === 0 || typeof createImageBitmap !== 'function') {
      return null;
    }

    imEntries.sort((a, b) => b[1].byteLength - a[1].byteLength);
    const topEntries = imEntries.slice(0, 32);
    const bmpMap: Record<string, ImageBitmap> = {};

    for (let bi = 0; bi < topEntries.length; bi += 6) {
      const wave = topEntries.slice(bi, bi + 6);
      await Promise.all(
        wave.map(async ([k, raw]) => {
          try {
            const bmp = await withPromiseTimeout(
              createImageBitmap(new Blob([raw as unknown as BlobPart])),
              1800,
              'svga sprite decode'
            );
            bmpMap[k] = bmp;
          } catch {}
        })
      );
      if (bi + 6 < topEntries.length) {
        await yieldToMainThread();
      }
    }

    const frames: VisualFeatureFrame[] = [];
    let thumb = '';
    let bestThumbEnergy = -1;

    const cScale = Math.min(1, 192 / Math.max(W, H));
    const cw = Math.max(1, Math.round(W * cScale));
    const ch = Math.max(1, Math.round(H * cScale));
    const compCanvas = reusableCompCanvas || document.createElement('canvas');
    compCanvas.width = cw;
    compCanvas.height = ch;
    const compCtx = compCanvas.getContext('2d');

    if (compCtx && (movie.sp?.length || 0) > 0) {
      let svgaSliceStart = performance.now();
      for (let pIdx = 0; pIdx < peakIndices.length; pIdx++) {
        const fIdx = peakIndices[pIdx];
        compCtx.setTransform(1, 0, 0, 1, 0, 0);
        compCtx.clearRect(0, 0, cw, ch);
        compCtx.setTransform(cScale, 0, 0, cScale, 0, 0);
        let drawn = 0;
        for (const s of movie.sp || []) {
          if (s.key && matteSourceKeys.has(s.key)) continue;
          const fe = s.fr?.[fIdx];
          const bmp = bmpMap[s.key];
          if (!fe || !(fe.a > 0.02) || !bmp) continue;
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
            bmp,
            fe.x || 0,
            fe.y || 0,
            fe.w || bmp.width || W,
            fe.h || bmp.height || H
          );
          compCtx.restore();
          drawn++;
        }
        if (drawn > 0) {
          const frameSec = Number((fIdx / Math.max(1, movie.fps || 20)).toFixed(2));
          const { feat, rgba, energy } = drawSourceToShared(compCanvas, W, H, frameSec);
          if (hasFrameContrast(feat) || frames.length === 0) {
            frames.push(feat);
            if (energy > bestThumbEnergy || !thumb) {
              bestThumbEnergy = energy;
              thumb = renderFittedThumb(compCanvas, W, H, 0.72);
            }
            if (pIdx === 0 || denseVerifyMode) {
              const tight = extractTightCropFeat(compCanvas, cw, ch, rgba, true, frameSec);
              if (tight) {
                tight.aspectRatio = H > 0 ? Number((W / H).toFixed(3)) : tight.aspectRatio;
                frames.push(tight);
              }
            }
          }
        }
        if (shouldYieldAfterWorkSlice(svgaSliceStart, performance.now(), 6)) {
          await yieldToMainThread();
          svgaSliceStart = performance.now();
        }
      }
    }

    const bmpList = Object.values(bmpMap);
    if (frames.length === 0) {
      for (const bmp of bmpList.slice(0, 2)) {
        const { feat } = drawSourceToShared(bmp, bmp.width || 96, bmp.height || 96);
        frames.push(feat);
        if (!thumb) thumb = renderFittedThumb(bmp, bmp.width || 96, bmp.height || 96, 0.72);
      }
    }

    for (const bmp of bmpList) {
      bmp.close?.();
    }

    return frames.length > 0 ? { width: W, height: H, frames, thumbnailDataUrl: thumb } : null;
  };

  // Skip non-Lottie JSON files (configs/manifests) immediately so they never clutter results
  if (ext === 'json') {
    try {
      const head = await file.slice(0, Math.min(file.size, 8192)).text();
      if (!head.includes('"layers"') || (!head.includes('"v"') && !head.includes('"fr"'))) {
        return { width: 0, height: 0, frames: [], thumbnailDataUrl: '' };
      }
    } catch {
      return { width: 0, height: 0, frames: [], thumbnailDataUrl: '' };
    }
  }

  // 0. Lottie / DotLottie (.lottie, .dotlottie, .tgs, Lottie .json)
  if (ext === 'lottie' || ext === 'dotlottie' || ext === 'tgs' || ext === 'json') {
    try {
      const buf = await file.arrayBuffer();
      const dec = await decodeUniversalFileToSvgaMovie(buf, file.name);
      await yieldToMainThread();
      const res = await renderSvgaMovieToTurboFeatures(dec.movie, 3);
      if (res) return res;
    } catch {}
  }

  // 1. Image Formats (PNG, JPG, WebP, GIF, APNG, AVIF, BMP, SVG) with ImageDecoder multi-frame support for animated images
  if (
    ext === 'png' ||
    ext === 'jpg' ||
    ext === 'jpeg' ||
    ext === 'webp' ||
    ext === 'gif' ||
    ext === 'apng' ||
    ext === 'avif' ||
    ext === 'bmp' ||
    ext === 'svg'
  ) {
    const ImageDecoderCtor =
      typeof window !== 'undefined' ? (window as any).ImageDecoder : undefined;
    if (ImageDecoderCtor && (ext === 'gif' || ext === 'webp' || ext === 'apng' || ext === 'png')) {
      let checkAnim = ext === 'gif' || ext === 'webp' || ext === 'apng';
      if (ext === 'png') {
        try {
          const head = new Uint8Array(await file.slice(0, Math.min(file.size, 512)).arrayBuffer());
          for (let i = 0; i < head.length - 4; i++) {
            if (head[i] === 0x61 && head[i + 1] === 0x63 && head[i + 2] === 0x54 && head[i + 3] === 0x4c) {
              checkAnim = true;
              break;
            }
          }
        } catch {}
      }
      if (checkAnim) {
        let decoder: any = null;
        try {
          const mime = ext === 'gif' ? 'image/gif' : ext === 'webp' ? 'image/webp' : 'image/png';
          const buf = await file.arrayBuffer();
          decoder = new ImageDecoderCtor({ data: buf, type: mime });
          if (decoder.tracks?.ready) {
            await withPromiseTimeout(Promise.resolve(decoder.tracks.ready), 2200, 'image tracks.ready');
          }
          const frameCount = decoder.tracks?.selectedTrack?.frameCount || 1;
          if (frameCount > 1) {
            const sampleIdx = Array.from(
              new Set([
                Math.min(frameCount - 1, Math.floor(frameCount * 0.28)),
                Math.min(frameCount - 1, Math.floor(frameCount * 0.52)),
                Math.min(frameCount - 1, Math.floor(frameCount * 0.74)),
              ])
            );
            const frames: VisualFeatureFrame[] = [];
            let w = 96;
            let h = 96;
            let thumb = '';
            let bestE = -1;
            for (let si = 0; si < sampleIdx.length; si++) {
              const decRes: any = await withPromiseTimeout(
                Promise.resolve(decoder.decode({ frameIndex: sampleIdx[si] })),
                1800,
                'image frame decode'
              );
              const vf = decRes?.image;
              if (!vf) continue;
              w = vf.displayWidth || vf.codedWidth || w;
              h = vf.displayHeight || vf.codedHeight || h;
              const { feat, rgba, energy } = drawSourceToShared(vf, w, h);
              if (hasFrameContrast(feat) || frames.length === 0) {
                frames.push(feat);
                if (energy > bestE || !thumb) {
                  bestE = energy;
                  thumb = renderFittedThumb(vf, w, h, 0.74);
                }
                if (si === 0) {
                  const tight = extractTightCropFeat(vf, w, h, rgba, true);
                  if (tight) frames.push(tight);
                }
              }
              vf.close?.();
              await yieldToMainThread();
            }
            if (frames.length > 0 && w >= 24 && h >= 24) {
              return { width: w, height: h, frames, thumbnailDataUrl: thumb };
            }
          }
        } catch {
        } finally {
          try {
            decoder?.close?.();
          } catch {}
        }
      }
    }

    if (typeof createImageBitmap === 'function') {
      try {
        const bmp = await withPromiseTimeout(createImageBitmap(file), 3200, 'bitmap decode');
        const w = bmp.width || 96;
        const h = bmp.height || 96;
        // Ignore tiny 1-23px placeholder icons
        if (w < 24 || h < 24) {
          bmp.close?.();
          return { width: w, height: h, frames: [], thumbnailDataUrl: '' };
        }
        // Downscale huge images ONCE before computing features & thumbnails
        let workSource: CanvasImageSource = bmp;
        let workW = w;
        let workH = h;
        const maxSide = Math.max(w, h);
        if (maxSide > 384 && reusableCompCanvas) {
          const s = 384 / maxSide;
          workW = Math.max(24, Math.round(w * s));
          workH = Math.max(24, Math.round(h * s));
          reusableCompCanvas.width = workW;
          reusableCompCanvas.height = workH;
          const rCtx = reusableCompCanvas.getContext('2d');
          if (rCtx) {
            rCtx.clearRect(0, 0, workW, workH);
            rCtx.drawImage(bmp, 0, 0, workW, workH);
            bmp.close?.();
            workSource = reusableCompCanvas;
          }
        }
        const { feat, rgba } = drawSourceToShared(workSource, w, h);
        const frames: VisualFeatureFrame[] = [feat];
        const tight = extractTightCropFeat(workSource, workW, workH, rgba);
        if (tight) {
          tight.aspectRatio = h > 0 ? Number((w / h).toFixed(3)) : tight.aspectRatio;
          frames.push(tight);
        }
        const thumb = renderFittedThumb(workSource, workW, workH, 0.76);
        if (workSource === bmp) {
          bmp.close?.();
        }
        return { width: w, height: h, frames, thumbnailDataUrl: thumb };
      } catch {}
    }
  }

  // 2. Fast path for SVGA (1.x ZIP + 2.0 zlib) and PAG (decomposed OR compiled libpag WASM render!)
  if (ext === 'svga' || ext === 'pag') {
    try {
      const buf = await file.arrayBuffer();
      const rawBytes = new Uint8Array(buf);
      if (ext === 'pag') {
        const pagDecoded = await decodePagBinaryToMovie(rawBytes);
        await yieldToMainThread();
        if (
          pagDecoded.isCustomDecomposedManifest &&
          (pagDecoded.svgaMovie.sp?.length || 0) > 0 &&
          Object.keys(pagDecoded.svgaMovie.im || {}).length > 0
        ) {
          const res = await renderSvgaMovieToTurboFeatures(
            pagDecoded.svgaMovie,
            denseVerifyMode ? 6 : 4
          );
          if (res) return res;
        }
        const pagRendered = await extractRenderedPagVisualFeatures(
          rawBytes,
          denseVerifyMode ? [0.16, 0.34, 0.52, 0.7, 0.86] : [0.28, 0.5, 0.72],
          denseVerifyMode
        );
        if (pagRendered && pagRendered.frames.length > 0) {
          if (collectRgba48) {
            for (const pf of pagRendered.frames) {
              if (pf.rgba48 && pf.rgba48.length >= 48 * 48 * 4) {
                collectRgba48.push({
                  rgba48: pf.rgba48,
                  aspectRatio: pf.aspectRatio ?? 1,
                });
              }
            }
          }
          return {
            width: pagRendered.width,
            height: pagRendered.height,
            frames: pagRendered.frames,
            thumbnailDataUrl: pagRendered.previewDataUrl,
          };
        }
      } else {
        const movie = await decodeSvgaRawBytesToMovie(rawBytes);
        await yieldToMainThread();
        const res = await renderSvgaMovieToTurboFeatures(movie, denseVerifyMode ? 6 : 4);
        if (res) return res;
      }
    } catch {}
  }

  // 3. Hardware Decoder for Video / VAP / YYEVA (with container probing + RGB*Alpha masking)
  if (
    ext === 'vap' ||
    ext === 'yyeva' ||
    ext === 'mp4' ||
    ext === 'webm' ||
    ext === 'mov' ||
    ext === 'm4v' ||
    ext === 'mkv'
  ) {
    let vapMeta: VapYyevaMeta | null = null;
    if (ext === 'vap' || ext === 'yyeva' || ext === 'mp4' || ext === 'mov') {
      const probed = await probeVideoContainerKindFromFile(file);
      vapMeta = probed.meta;
    }

    return await withVideoDecodeSlot(async () => {
      const mediaBlob =
        ext === 'vap' || ext === 'yyeva' ? file.slice(0, file.size, 'video/mp4') : file;
      const url = URL.createObjectURL(mediaBlob);
      const video = document.createElement('video');
      video.muted = true;
      video.playsInline = true;
      video.preload = 'metadata';
      video.src = url;
      const alphaCanvas = reusableAlphaCanvas || document.createElement('canvas');
      alphaCanvas.width = 96;
      alphaCanvas.height = 96;
      const alphaCtx = alphaCanvas.getContext('2d', { willReadFrequently: true });
      try {
        await new Promise<void>((resolve, reject) => {
          const timer = setTimeout(() => reject(new Error('timeout')), 1800);
          video.onloadedmetadata = () => {
            clearTimeout(timer);
            resolve();
          };
          video.onerror = () => {
            clearTimeout(timer);
            reject(new Error('err'));
          };
        });

        const vw = video.videoWidth || 300;
        const vh = video.videoHeight || 300;
        const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 1;
        if (vapMeta) {
          vapMeta = clampMetaToVideoBounds(vapMeta, vw, vh);
        }
        const frames: VisualFeatureFrame[] = [];

        const drawCropRegion = (
          sx: number,
          sy: number,
          sw: number,
          sh: number,
          timestampSec?: number,
          patchPreviewUrl?: string
        ): { feat: VisualFeatureFrame; rgba: Uint8ClampedArray; energy: number } => {
          sharedCtx.clearRect(0, 0, 96, 96);
          sharedCtx.drawImage(video, sx, sy, sw, sh, 0, 0, 96, 96);
          const imgData = sharedCtx.getImageData(0, 0, 96, 96);
          const feat = computeVisualFeaturesFromRgba(imgData.data, 96, 96);
          feat.aspectRatio = sh > 0 ? Number((sw / sh).toFixed(3)) : 1;
          if (typeof timestampSec === 'number') {
            feat.timestampSec = timestampSec;
          }
          if (collectRgba48) {
            collectRgba48.push({
              rgba48: downsampleRgbaTo48(imgData.data, 96, 96),
              aspectRatio: feat.aspectRatio,
              ...(typeof timestampSec === 'number' ? { timestampSec } : {}),
              ...(patchPreviewUrl ? { previewDataUrl: patchPreviewUrl } : {}),
            });
          }
          let energy = 0;
          for (let i = 0; i < feat.colorGrid.length; i++) energy += feat.colorGrid[i];
          return { feat, rgba: imgData.data, energy };
        };

        const renderCropThumbOnce = (sx: number, sy: number, sw: number, sh: number): string => {
          sharedCtx.fillStyle = '#0b0e1a';
          sharedCtx.fillRect(0, 0, 96, 96);
          const scale = Math.min(96 / Math.max(1, sw), 96 / Math.max(1, sh));
          const dw = Math.max(1, Math.round(sw * scale));
          const dh = Math.max(1, Math.round(sh * scale));
          const dx = Math.round((96 - dw) / 2);
          const dy = Math.round((96 - dh) / 2);
          sharedCtx.drawImage(video, sx, sy, sw, sh, dx, dy, dw, dh);
          return sharedCanvas.toDataURL('image/jpeg', 0.62);
        };

        let thumbBounds: [number, number, number, number] = [0, 0, vw, vh];
        let maskedThumbUrl = '';
        let bestMaskEnergy = -1;

        const seekOnce = async (ratio: number): Promise<number> => {
          const targetSec = Math.min(Math.max(0.02, duration * ratio), Math.max(0.02, duration - 0.04));
          await new Promise<void>((resolve) => {
            let done = false;
            let timer: ReturnType<typeof setTimeout>;
            const finish = () => {
              if (done) return;
              done = true;
              clearTimeout(timer);
              video.removeEventListener('seeked', finish);
              resolve();
            };
            timer = setTimeout(finish, 650);
            video.addEventListener('seeked', finish);
            try {
              video.currentTime = targetSec;
            } catch {
              finish();
            }
          });
          return Number(targetSec.toFixed(2));
        };

        // Full-timeline scan: 9 points across 8%-88% during Stage-2 live file verification, 6 points during Stage-1 index
        const tryRatios = denseVerifyMode
          ? [0.08, 0.18, 0.28, 0.38, 0.48, 0.58, 0.68, 0.78, 0.88]
          : [0.14, 0.28, 0.44, 0.6, 0.76, 0.9];
        let contrastingFramesCaptured = 0;
        let tightDone = false;
        let unboxedAttempts = 0;
        let videoSliceStart = performance.now();

        for (let rIdx = 0; rIdx < tryRatios.length; rIdx++) {
          const seekSec = await seekOnce(tryRatios[rIdx]);
          if (video.readyState < 2) continue;

          if (!vapMeta && unboxedAttempts < 3 && (ext === 'vap' || ext === 'yyeva' || vw >= vh * 1.15)) {
            unboxedAttempts++;
            const detected = detectUnboxedVapMetaFromSource(video, vw, vh, ext);
            if (detected) {
              vapMeta = detected;
            }
          }

          let foundContrastHere = false;

          if (vapMeta?.c && vapMeta.c.length >= 4 && alphaCtx) {
            const [rx, ry, rw, rh] = vapMeta.c;
            if (rw > 0 && rh > 0) {
              const comp = compositeVapFrameOn96Canvas(
                video,
                vw,
                vh,
                vapMeta,
                sharedCanvas,
                sharedCtx,
                alphaCanvas,
                alphaCtx,
                denseVerifyMode
              );
              comp.feat.timestampSec = seekSec;
              const isContrast = hasFrameContrast(comp.feat);
              if (isContrast || (rIdx === tryRatios.length - 1 && frames.length === 0)) {
                frames.push(comp.feat);
                thumbBounds = [rx, ry, rw, rh];
                if (comp.energy > bestMaskEnergy || !maskedThumbUrl) {
                  bestMaskEnergy = comp.energy;
                  maskedThumbUrl = sharedCanvas.toDataURL('image/jpeg', 0.68);
                }
                if (denseVerifyMode && comp.feat.rgba48 && collectRgba48) {
                  collectRgba48.push({
                    rgba48: comp.feat.rgba48,
                    aspectRatio: comp.feat.aspectRatio ?? 1,
                    timestampSec: seekSec,
                  });
                }
                if ((!tightDone || denseVerifyMode) && isContrast) {
                  tightDone = true;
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
                      sharedCanvas,
                      sharedCtx,
                      alphaCanvas,
                      alphaCtx,
                      denseVerifyMode
                    );
                    tightComp.feat.timestampSec = seekSec;
                    frames.push(tightComp.feat);
                    if (denseVerifyMode && tightComp.feat.rgba48 && collectRgba48) {
                      collectRgba48.push({
                        rgba48: tightComp.feat.rgba48,
                        aspectRatio: tightComp.feat.aspectRatio ?? 1,
                        timestampSec: seekSec,
                      });
                    }
                  }
                }
                if (isContrast) {
                  foundContrastHere = true;
                  contrastingFramesCaptured++;
                }
              }
            }
          } else {
            if (ext === 'vap' || ext === 'yyeva' || vw >= vh * 1.45) {
              const splitRatio = vw <= vh * 1.75 ? 2 / 3 : 0.5;
              const halfW = Math.max(1, Math.floor(vw * splitRatio));
              const { feat } = drawCropRegion(0, 0, halfW, vh, seekSec);
              if (hasFrameContrast(feat)) {
                frames.push(feat);
                thumbBounds = [0, 0, halfW, vh];
                foundContrastHere = true;
              }
            }

            const fullSample = drawCropRegion(0, 0, vw, vh, seekSec);
            const isContrast = hasFrameContrast(fullSample.feat);
            if (isContrast || frames.length === 0) {
              frames.push(fullSample.feat);
              if (!foundContrastHere) {
                thumbBounds = [0, 0, vw, vh];
              }
              if ((!tightDone || denseVerifyMode) && isContrast) {
                tightDone = true;
                const tight = extractTightCropFeat(video, vw, vh, fullSample.rgba, true, seekSec);
                if (tight) frames.push(tight);
                // Centered 70% square subject crop helps match gifts centered inside mobile portrait recordings
                const sqSide = Math.round(Math.min(vw, vh) * 0.7);
                if (sqSide >= 48) {
                  const cx = Math.max(0, Math.round((vw - sqSide) / 2));
                  const cy = Math.max(0, Math.round((vh - sqSide) / 2));
                  const cCrop = drawCropRegion(cx, cy, sqSide, sqSide, seekSec);
                  frames.push(cCrop.feat);
                }
              }
              if (isContrast) {
                foundContrastHere = true;
                contrastingFramesCaptured++;
              }
            }
          }
          if (shouldYieldAfterWorkSlice(videoSliceStart, performance.now(), 6)) {
            await yieldToMainThread();
            videoSliceStart = performance.now();
          }
        }

        const thumb =
          maskedThumbUrl ||
          renderCropThumbOnce(thumbBounds[0], thumbBounds[1], thumbBounds[2], thumbBounds[3]);

        return {
          width: vapMeta?.c?.[2] || vw,
          height: vapMeta?.c?.[3] || vh,
          frames,
          thumbnailDataUrl: thumb,
          detectedFormat: vapMeta?.kind,
        };
      } catch {
        return { width: 0, height: 0, frames: [], thumbnailDataUrl: '' };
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

  // Fallback
  try {
    const extracted = await extractReferenceVisualFeatures(file);
    if (collectRgba48) {
      for (const rf of extracted.frames) {
        if (rf.rgba48 && rf.rgba48.length >= 48 * 48 * 4) {
          collectRgba48.push({ rgba48: rf.rgba48, aspectRatio: rf.aspectRatio ?? 1 });
        }
      }
    }
    return {
      width: extracted.width,
      height: extracted.height,
      frames: extracted.frames,
      thumbnailDataUrl: extracted.previewDataUrl,
    };
  } catch {
    return { width: 0, height: 0, frames: [], thumbnailDataUrl: '' };
  }
}

/**
 * PHASE 2: PARALLEL TIME-SLICED VISUAL SCANNER (12x concurrent workers + frame-budget yields + serialized IDB updates)
 */
export async function scanVisualFeaturesInParallel(
  folder: BrowserAuthorizedFolder,
  itemsToScan: BrowserLocalGiftEntry[],
  options?: {
    concurrency?: number;
    shouldStop?: () => boolean;
    onProgress?: (done: number, total: number, currentFileName: string) => void;
    onBatchCompleted?: (updatedBatch: BrowserLocalGiftEntry[]) => void;
  }
): Promise<void> {
  if (itemsToScan.length === 0) {
    await saveMetadataBatchToDb(folder, [], { persistSmallBlobs: false });
    return;
  }

  const concurrency = Math.max(1, Math.min(6, options?.concurrency || 3));
  const total = itemsToScan.length;
  const dbBatchThreshold = total >= 1500 ? 300 : total >= 500 ? 150 : 48;
  const progressThrottleMs = total >= 1500 ? 280 : total >= 500 ? 220 : 180;
  let cursor = 0;
  let completed = 0;
  let lastProgressEmitMs = 0;
  let sharedSliceStartMs = typeof performance !== 'undefined' ? performance.now() : 0;
  let pendingDbBatch: BrowserLocalGiftEntry[] = [];

  const workerLoop = async () => {
    const workerCanvas = document.createElement('canvas');
    workerCanvas.width = 96;
    workerCanvas.height = 96;
    const workerCtx = workerCanvas.getContext('2d', { willReadFrequently: true });
    if (!workerCtx) return;
    const workerCompCanvas = document.createElement('canvas');
    const workerAlphaCanvas = document.createElement('canvas');

    while (cursor < total) {
      if (options?.shouldStop?.()) break;
      const idx = cursor++;
      const entry = itemsToScan[idx];
      const file = entry.liveFile || runtimeLiveFiles.get(entry.id);
      if (!file) continue;

      const { width, height, frames, thumbnailDataUrl, detectedFormat } =
        await extractTurboVisualFeaturesForEntry(
          file,
          workerCanvas,
          workerCtx,
          workerCompCanvas,
          workerAlphaCanvas
        );

      entry.width = width;
      entry.height = height;
      entry.frames = frames;
      entry.thumbnailDataUrl = thumbnailDataUrl;
      entry.visualReady = true;
      entry.featureVersion = FEATURE_INDEX_VERSION;
      if (detectedFormat && detectedFormat !== entry.format) {
        if (folder.formatCounts) {
          if (folder.formatCounts[entry.format] > 0) {
            folder.formatCounts[entry.format] -= 1;
            if (folder.formatCounts[entry.format] === 0) {
              delete folder.formatCounts[entry.format];
            }
          }
          folder.formatCounts[detectedFormat] = (folder.formatCounts[detectedFormat] || 0) + 1;
        }
        entry.format = detectedFormat;
      }

      completed++;
      pendingDbBatch.push(entry);

      const now = performance.now();
      if (completed === total || now - lastProgressEmitMs >= progressThrottleMs) {
        lastProgressEmitMs = now;
        options?.onProgress?.(completed, total, file.name);
      }

      if (pendingDbBatch.length >= dbBatchThreshold || completed === total) {
        const batchToSave = pendingDbBatch;
        pendingDbBatch = [];
        options?.onBatchCompleted?.(batchToSave);
        // Non-blocking background metadata save (serialized via enqueueIdbWrite)
        saveMetadataBatchToDb(folder, batchToSave, { persistSmallBlobs: false });
      }

      if (typeof performance !== 'undefined' && shouldYieldAfterWorkSlice(sharedSliceStartMs, performance.now(), 6)) {
        await yieldToMainThread();
        sharedSliceStartMs = performance.now();
      }
    }
  };

  const workers = Array.from({ length: Math.min(concurrency, total) }, () => workerLoop());
  await Promise.all(workers);

  if (pendingDbBatch.length > 0) {
    options?.onBatchCompleted?.(pendingDbBatch);
    await saveMetadataBatchToDb(folder, pendingDbBatch, { persistSmallBlobs: false });
  }
}

export async function indexFilesIntoBrowserFolder(
  folderName: string,
  entries: Array<{ file: File; relativePath: string; fileHandle?: any }>,
  options?: {
    folderId?: string;
    dirHandle?: any;
    mergeWithItems?: BrowserLocalGiftEntry[];
    onProgress?: (done: number, total: number, currentFileName: string) => void;
  }
): Promise<{ folder: BrowserAuthorizedFolder; items: BrowserLocalGiftEntry[] }> {
  const { folder, allFolderItems, needsVisualScan } = registerFilesInstantly(
    folderName,
    entries,
    {
      folderId: options?.folderId,
      existingItems: options?.mergeWithItems,
    }
  );

  await scanVisualFeaturesInParallel(folder, needsVisualScan, {
    concurrency: 3,
    onProgress: options?.onProgress,
  });

  return { folder, items: allFolderItems };
}

function inferMimeForInnerZipFile(name: string): string {
  const low = name.toLowerCase();
  if (low.endsWith('.mp4') || low.endsWith('.m4v') || low.endsWith('.vap') || low.endsWith('.yyeva')) {
    return 'video/mp4';
  }
  if (low.endsWith('.mov')) return 'video/quicktime';
  if (low.endsWith('.webm')) return 'video/webm';
  if (low.endsWith('.png') || low.endsWith('.apng')) return 'image/png';
  if (low.endsWith('.jpg') || low.endsWith('.jpeg')) return 'image/jpeg';
  if (low.endsWith('.webp')) return 'image/webp';
  if (low.endsWith('.gif')) return 'image/gif';
  if (low.endsWith('.json')) return 'application/json';
  return 'application/octet-stream';
}

/**
 * Transparently unpacks `.zip` compressed/closed folders into real in-memory File entries
 * matching `allowedExts` (preserving regular `.svga` and `.lottie`/`.dotlottie` untouched).
 */
export async function expandZipArchivesIntoEntries<
  T extends { file: File; relativePath: string; fileHandle?: any; detectedFormat?: string },
>(
  entries: T[],
  allowedExts?: Set<string> | null,
  onProgress?: (doneZips: number, totalZips: number, extractedCount: number) => void
): Promise<Array<{ file: File; relativePath: string; fileHandle?: any; detectedFormat?: string }>> {
  let hasAnyZip = false;
  for (let i = 0; i < entries.length; i++) {
    if (entries[i].file.name.toLowerCase().endsWith('.zip')) {
      hasAnyZip = true;
      break;
    }
  }
  if (!hasAnyZip) return entries;

  const out: Array<{ file: File; relativePath: string; fileHandle?: any; detectedFormat?: string }> = [];
  const zipEntries: T[] = [];
  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    if (e.file.name.toLowerCase().endsWith('.zip')) {
      zipEntries.push(e);
    } else {
      out.push(e);
    }
  }

  let doneZips = 0;
  let extractedCount = 0;

  const processZipFile = async (zipFile: File, zipRelPath: string, depth: number) => {
    try {
      const zip = await JSZipCtor.loadAsync(zipFile);
      const innerEntries = Object.values(zip.files) as any[];
      for (let i = 0; i < innerEntries.length; i++) {
        const ze = innerEntries[i];
        if (!ze || ze.dir) continue;
        const innerPath = String(ze.name || '').replace(/\\/g, '/').replace(/^\/+/, '');
        if (!innerPath || innerPath.includes('__MACOSX/')) continue;
        const innerName = innerPath.split('/').pop() || innerPath;
        if (innerName.toLowerCase().endsWith('.zip')) {
          if (depth < 1) {
            try {
              const nestedBytes: Uint8Array = await ze.async('uint8array');
              const nestedFile = new File([nestedBytes as unknown as BlobPart], innerName, {
                type: 'application/zip',
              });
              await processZipFile(nestedFile, `${zipRelPath}/${innerPath}`, depth + 1);
            } catch {}
          }
          continue;
        }
        if (!isSupportedGiftExtension(innerName, allowedExts)) continue;
        try {
          const data: Uint8Array = await ze.async('uint8array');
          const unpackedFile = new File([data as unknown as BlobPart], innerName, {
            type: inferMimeForInnerZipFile(innerName),
          });
          out.push({
            file: unpackedFile,
            relativePath: `${zipRelPath}/${innerPath}`,
          });
          extractedCount++;
        } catch {}
        if ((i & 31) === 31) {
          await yieldToMainThread();
        }
      }
    } catch {
      // If a ZIP is corrupted/password-locked, skip gracefully without breaking remaining files
    }
  };

  for (let z = 0; z < zipEntries.length; z++) {
    const ze = zipEntries[z];
    await processZipFile(ze.file, ze.relativePath || ze.file.name, 0);
    doneZips++;
    onProgress?.(doneZips, zipEntries.length, extractedCount);
  }

  return out;
}

const SKIP_SYSTEM_DIRS = new Set([
  '$recycle.bin',
  'system volume information',
  '.git',
  'node_modules',
]);

export async function collectEntriesFromDirectoryHandle(
  dirHandle: any,
  prefix = '',
  options?: {
    allowedExts?: Set<string> | null;
    onProgress?: (scannedEntries: number, matchedFiles: number) => void;
  }
): Promise<Array<{ file: File; relativePath: string; fileHandle: any }>> {
  const collected: Array<{ file: File; relativePath: string; fileHandle: any }> = [];
  const fileTasks: Array<{ rel: string; handle: any }> = [];
  const dirQueue: Array<{ handle: any; relPath: string }> = [
    { handle: dirHandle, relPath: prefix || dirHandle.name },
  ];
  const allowedExts = options?.allowedExts && options.allowedExts.size > 0 ? options.allowedExts : null;
  let scannedEntries = 0;
  let lastProgressMs = typeof performance !== 'undefined' ? performance.now() : 0;

  let sliceStart = typeof performance !== 'undefined' ? performance.now() : 0;

  while (dirQueue.length > 0) {
    const batch = dirQueue.splice(0, 32);
    await Promise.all(
      batch.map(async ({ handle: currentDir, relPath }) => {
        try {
          for await (const [name, handle] of currentDir.entries()) {
            scannedEntries++;
            const rel = `${relPath}/${name}`;
            if (handle.kind === 'file') {
              if (isSupportedGiftExtension(name, allowedExts) || name.toLowerCase().endsWith('.zip')) {
                fileTasks.push({ rel, handle });
              }
            } else if (handle.kind === 'directory') {
              if (!SKIP_SYSTEM_DIRS.has(name.toLowerCase())) {
                dirQueue.push({ handle, relPath: rel });
              }
            }
            if ((scannedEntries & 511) === 511) {
              const now = performance.now();
              if (now - lastProgressMs >= 100) {
                lastProgressMs = now;
                options?.onProgress?.(scannedEntries, fileTasks.length);
              }
            }
          }
        } catch {
          // Skip protected/locked subfolders without aborting the rest of the directory tree
        }
      })
    );
    const now = typeof performance !== 'undefined' ? performance.now() : 0;
    if (now - sliceStart >= 14) {
      await yieldToMainThread();
      sliceStart = performance.now();
    }
  }

  options?.onProgress?.(scannedEntries, fileTasks.length);

  for (let i = 0; i < fileTasks.length; i += 512) {
    const chunk = fileTasks.slice(i, i + 512);
    await Promise.all(
      chunk.map(async ({ rel, handle }) => {
        try {
          const file = await handle.getFile();
          collected.push({ file, relativePath: rel, fileHandle: handle });
        } catch {}
      })
    );
    const now = typeof performance !== 'undefined' ? performance.now() : 0;
    if (now - lastProgressMs >= 100) {
      lastProgressMs = now;
      options?.onProgress?.(scannedEntries, collected.length);
    }
    if (now - sliceStart >= 14) {
      await yieldToMainThread();
      sliceStart = performance.now();
    }
  }
  return collected;
}

/**
 * Recursively collects files concurrently from drag-and-drop DataTransfer (supports dropping 100k+ files/folders & ZIP archives fast).
 */
export async function collectFilesFromDataTransfer(
  dt: DataTransfer,
  options?: {
    allowedExts?: Set<string> | null;
    onProgress?: (scannedEntries: number, matchedFiles: number) => void;
  }
): Promise<Array<{ file: File; relativePath: string }>> {
  const out: Array<{ file: File; relativePath: string }> = [];
  const pendingFileEntries: Array<{ entry: any; rel: string }> = [];
  const dirQueue: Array<{ entry: any; parentPath: string }> = [];
  const allowedExts = options?.allowedExts && options.allowedExts.size > 0 ? options.allowedExts : null;
  let scannedEntries = 0;
  let lastProgressMs = typeof performance !== 'undefined' ? performance.now() : 0;
  let sliceStart = lastProgressMs;

  const isAcceptableName = (name: string): boolean =>
    isSupportedGiftExtension(name, allowedExts) || name.toLowerCase().endsWith('.zip');

  if (dt.items && dt.items.length > 0) {
    for (let i = 0; i < dt.items.length; i++) {
      const entry = (dt.items[i] as any).webkitGetAsEntry?.();
      if (!entry) continue;
      scannedEntries++;
      if (entry.isFile) {
        if (isAcceptableName(entry.name || '')) {
          pendingFileEntries.push({ entry, rel: entry.name });
        }
      } else if (entry.isDirectory) {
        dirQueue.push({ entry, parentPath: '' });
      }
    }

    const drainDir = async (entry: any, parentPath: string) => {
      try {
        const reader = entry.createReader();
        const nextParent = parentPath ? `${parentPath}/${entry.name}` : entry.name;
        while (true) {
          const batch: any[] = await new Promise((resolve) => {
            reader.readEntries(
              (entries: any[]) => resolve(entries || []),
              () => resolve([])
            );
          });
          if (batch.length === 0) break;
          for (let i = 0; i < batch.length; i++) {
            const child = batch[i];
            scannedEntries++;
            if (child.isFile) {
              if (isAcceptableName(child.name || '')) {
                pendingFileEntries.push({ entry: child, rel: `${nextParent}/${child.name}` });
              }
            } else if (child.isDirectory && !SKIP_SYSTEM_DIRS.has((child.name || '').toLowerCase())) {
              dirQueue.push({ entry: child, parentPath: nextParent });
            }
          }
          const now = typeof performance !== 'undefined' ? performance.now() : 0;
          if (now - lastProgressMs >= 100) {
            lastProgressMs = now;
            options?.onProgress?.(scannedEntries, pendingFileEntries.length);
          }
        }
      } catch {}
    };

    while (dirQueue.length > 0) {
      const wave = dirQueue.splice(0, 32);
      await Promise.all(wave.map((d) => drainDir(d.entry, d.parentPath)));
      const now = typeof performance !== 'undefined' ? performance.now() : 0;
      if (now - sliceStart >= 14) {
        await yieldToMainThread();
        sliceStart = performance.now();
      }
    }

    options?.onProgress?.(scannedEntries, pendingFileEntries.length);

    for (let i = 0; i < pendingFileEntries.length; i += 512) {
      const chunk = pendingFileEntries.slice(i, i + 512);
      await Promise.all(
        chunk.map(
          ({ entry, rel }) =>
            new Promise<void>((resolve) => {
              entry.file(
                (file: File) => {
                  out.push({ file, relativePath: rel });
                  resolve();
                },
                () => resolve()
              );
            })
        )
      );
      const now = typeof performance !== 'undefined' ? performance.now() : 0;
      if (now - lastProgressMs >= 100) {
        lastProgressMs = now;
        options?.onProgress?.(scannedEntries, out.length);
      }
      if (now - sliceStart >= 14) {
        await yieldToMainThread();
        sliceStart = performance.now();
      }
    }

    if (out.length > 0) return out;
  }

  for (let i = 0; i < (dt.files?.length || 0); i++) {
    const f = dt.files[i];
    if (!isAcceptableName(f.name)) continue;
    out.push({
      file: f,
      relativePath: (f as any).webkitRelativePath || f.name,
    });
  }
  return out;
}

async function lookupItemMetaForResolve(
  itemId: string
): Promise<{ folderId: string; relativePath: string; name: string; nativePath?: string } | null> {
  const inMem = runtimeItemMetaMap.get(itemId);
  if (inMem) return inMem;
  if (typeof indexedDB === 'undefined') return null;
  try {
    const db = await openLocalDb();
    const tx = db.transaction([STORE_ITEMS], 'readonly');
    const req = tx.objectStore(STORE_ITEMS).get(itemId);
    const rec = await new Promise<BrowserLocalGiftEntry | null>((resolve) => {
      req.onsuccess = () => resolve((req.result as BrowserLocalGiftEntry) || null);
      req.onerror = () => resolve(null);
    });
    if (!rec) return null;
    const meta = {
      folderId: rec.folderId,
      relativePath: rec.relativePath || rec.path || rec.name,
      name: rec.name,
      ...(rec.nativePath ? { nativePath: rec.nativePath } : {}),
    };
    runtimeItemMetaMap.set(itemId, meta);
    return meta;
  } catch {
    return null;
  }
}

async function resolveFileFromStoredDirectoryHandle(
  folderId: string,
  relativePath: string,
  fallbackName: string
): Promise<File | null> {
  if (!folderId || !relativePath) return null;
  try {
    const dirHandle = await getStoredDirectoryHandle(folderId);
    if (!dirHandle || typeof dirHandle.getFileHandle !== 'function') return null;

    if (typeof dirHandle.queryPermission === 'function') {
      let perm = await dirHandle.queryPermission({ mode: 'read' }).catch(() => 'denied');
      if (perm !== 'granted' && typeof dirHandle.requestPermission === 'function') {
        perm = await dirHandle.requestPermission({ mode: 'read' }).catch(() => 'denied');
      }
      if (perm !== 'granted') return null;
    }

    const parts = relativePath
      .replace(/\\/g, '/')
      .split('/')
      .filter((p) => Boolean(p) && p !== '.');
    if (parts.length === 0) return null;

    // Strip leading root folder name if it matches dirHandle.name
    const startIdx =
      parts.length > 1 && dirHandle.name && parts[0].toLowerCase() === String(dirHandle.name).toLowerCase()
        ? 1
        : 0;

    let currentDir = dirHandle;
    for (let i = startIdx; i < parts.length - 1; i++) {
      currentDir = await currentDir.getDirectoryHandle(parts[i]);
    }
    const targetName = parts[parts.length - 1] || fallbackName;
    const fh = await currentDir.getFileHandle(targetName);
    const file = await fh.getFile();
    return file || null;
  } catch {
    return null;
  }
}

export async function resolveBrowserLocalFile(itemId: string): Promise<File | null> {
  const live = runtimeLiveFiles.get(itemId);
  if (live) return live;

  const fh = runtimeFileHandles.get(itemId);
  if (fh && typeof fh.getFile === 'function') {
    try {
      const f = await fh.getFile();
      runtimeLiveFiles.set(itemId, f);
      return f;
    } catch {}
  }

  const meta = await lookupItemMetaForResolve(itemId);

  // Tier 3 (Electron Desktop): Read from isolated persistent disk cache OR native Windows disk path (survives PC reboots!)
  const bridge = getDesktopGiftFinderBridge();
  if (bridge && typeof bridge.readGiftFinderFile === 'function') {
    try {
      const res = await bridge.readGiftFinderFile({
        itemId,
        nativePath: meta?.nativePath || '',
        fileName: meta?.name || '',
      });
      if (res?.ok && res.bytes && res.bytes.byteLength > 0) {
        const restored = new File([res.bytes], res.fileName || meta?.name || 'gift.bin', {
          type: res.mimeType || 'application/octet-stream',
        });
        runtimeLiveFiles.set(itemId, restored);
        return restored;
      }
    } catch {}
  }

  // Tier 4 (Browser / Desktop fallback): Persistent IndexedDB STORE_BLOBS
  try {
    const db = await openLocalDb();
    const tx = db.transaction([STORE_BLOBS], 'readonly');
    const req = tx.objectStore(STORE_BLOBS).get(itemId);
    const saved = await new Promise<any>((resolve) => {
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    });
    if (saved?.blob) {
      const restored =
        saved.blob instanceof File
          ? saved.blob
          : new File([saved.blob], saved.name || meta?.name || 'gift.svga', {
              type: saved.type || 'application/octet-stream',
            });
      runtimeLiveFiles.set(itemId, restored);
      return restored;
    }
  } catch {}

  // Tier 5 (Web File System Access API): Persisted FileSystemDirectoryHandle in STORE_HANDLES
  if (meta?.folderId) {
    const fromDirHandle = await resolveFileFromStoredDirectoryHandle(
      meta.folderId,
      meta.relativePath,
      meta.name
    );
    if (fromDirHandle) {
      runtimeLiveFiles.set(itemId, fromDirHandle);
      return fromDirHandle;
    }
  }

  return null;
}

export function searchBrowserLocalItems(
  queryFrames: VisualFeatureFrame[],
  items: BrowserLocalGiftEntry[],
  options?: {
    textQuery?: string;
    formatFilter?: string;
    limit?: number;
    minScore?: number;
    preferOriginalGiftFormats?: boolean;
  }
): { results: LocalGiftSearchResult[]; searchedCount: number; durationMs: number } {
  const start = performance.now();
  const results = rankLocalGiftSearchResults(queryFrames, items, {
    textQuery: options?.textQuery,
    formatFilter: options?.formatFilter,
    limit: options?.limit ?? 48,
    minScore: options?.minScore ?? 0,
    preferOriginalGiftFormats: options?.preferOriginalGiftFormats ?? true,
  });
  return {
    results,
    searchedCount: items.length,
    durationMs: Math.max(1, Math.round(performance.now() - start)),
  };
}

/**
 * Non-blocking time-sliced variant of searchBrowserLocalItems for huge 10k-100k+ file libraries:
 * yields to the browser every ~12ms so scrolling, hover, and clicks never hang.
 */
export async function searchBrowserLocalItemsAsync(
  queryFrames: VisualFeatureFrame[],
  items: BrowserLocalGiftEntry[],
  options?: {
    textQuery?: string;
    formatFilter?: string;
    limit?: number;
    minScore?: number;
    preferOriginalGiftFormats?: boolean;
  }
): Promise<{ results: LocalGiftSearchResult[]; searchedCount: number; durationMs: number }> {
  if (items.length <= 600) {
    return searchBrowserLocalItems(queryFrames, items, options);
  }
  const start = performance.now();
  const fmtFilter = (options?.formatFilter || 'ALL').toUpperCase();
  const limit = options?.limit ?? 48;
  const minScore = options?.minScore ?? 0;
  const preferOriginal = options?.preferOriginalGiftFormats ?? true;
  const precomputedQueryTokens = tokenizeSearchText(options?.textQuery || '');
  const hasText = precomputedQueryTokens.length > 0;
  const skipZeroFrames = queryFrames.length > 0 && !hasText && minScore > 0;

  const scored: LocalGiftSearchResult[] = [];
  let sliceStart = performance.now();

  for (let i = 0; i < items.length; i++) {
    const c = items[i];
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

    if ((i & 15) === 15 && shouldYieldAfterWorkSlice(sliceStart, performance.now(), 6)) {
      await yieldToMainThread();
      sliceStart = performance.now();
    }
  }

  const results = scored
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

  return {
    results,
    searchedCount: items.length,
    durationMs: Math.max(1, Math.round(performance.now() - start)),
  };
}

export interface MultiRefSearchQuerySpec {
  queryId: string;
  refKey: string;
  refName: string;
  previewDataUrl: string;
  frames: VisualFeatureFrame[];
  textQuery?: string;
  timestampSec?: number;
}

export interface MultiRefMatchedHit extends LocalGiftSearchResult {
  matchedRefKey: string;
  matchedRefName: string;
  matchedRefPreview: string;
  liveVerified?: boolean;
}

/**
 * Single-pass time-sliced multi-reference & multi-scene search engine:
 * scans each library item ONCE against ANY number of uploaded reference images/videos/scenes
 * instead of re-iterating 100k items per reference.
 */
export async function searchBrowserLocalItemsMultiRefAsync(
  queries: MultiRefSearchQuerySpec[],
  items: BrowserLocalGiftEntry[],
  options?: {
    formatFilter?: string;
    limit?: number;
    minScore?: number;
    preferOriginalGiftFormats?: boolean;
    topPerQueryLimit?: number;
    onProgress?: (done: number, total: number) => void;
  }
): Promise<{
  hitsByQueryId: Map<string, MultiRefMatchedHit>;
  topCandidatesByQueryId: Map<string, MultiRefMatchedHit[]>;
  results: MultiRefMatchedHit[];
  searchedCount: number;
  durationMs: number;
}> {
  const start = performance.now();
  const fmtFilter = (options?.formatFilter || 'ALL').toUpperCase();
  const limit = options?.limit ?? 120;
  const minScore = options?.minScore ?? 0;
  const preferOriginal = options?.preferOriginalGiftFormats ?? true;
  const topPerQueryLimit = Math.max(1, options?.topPerQueryLimit ?? 6);

  const preparedQueries = queries.map((q) => ({
    ...q,
    tokens: tokenizeSearchText(q.textQuery || ''),
  }));

  const hitsByQueryId = new Map<string, MultiRefMatchedHit>();
  const topCandidatesByQueryId = new Map<string, MultiRefMatchedHit[]>();
  const bestByItemId = new Map<string, MultiRefMatchedHit>();

  let sliceStart = performance.now();
  let lastProgressMs = sliceStart;
  const total = items.length;

  for (let i = 0; i < total; i++) {
    const c = items[i];
    const fmt = c.format.toUpperCase();
    if (matchesGiftFormatFilter(fmt, fmtFilter)) {
      const hasItemFrames = Boolean(c.frames && c.frames.length > 0);
      for (let qIdx = 0; qIdx < preparedQueries.length; qIdx++) {
        const q = preparedQueries[qIdx];
        if (q.frames.length > 0 && q.tokens.length === 0 && minScore > 0 && !hasItemFrames) {
          continue;
        }
        const r = scoreLocalGiftCandidate(q.frames, c, q.textQuery, q.tokens, minScore);
        if (r.score < minScore) continue;

        const hit: MultiRefMatchedHit = {
          ...r,
          matchedTimestampSec: q.timestampSec ?? r.matchedTimestampSec,
          matchedRefKey: q.refKey,
          matchedRefName: q.refName,
          matchedRefPreview: q.previewDataUrl,
        };

        const prevForQuery = hitsByQueryId.get(q.queryId);
        if (
          !prevForQuery ||
          hit.score > prevForQuery.score + 4 ||
          (preferOriginal &&
            fmtFilter === 'ALL' &&
            Math.abs(hit.score - prevForQuery.score) <= 4 &&
            getOriginalGiftPriorityRank(hit.format) > getOriginalGiftPriorityRank(prevForQuery.format))
        ) {
          hitsByQueryId.set(q.queryId, hit);
        }

        let topArr = topCandidatesByQueryId.get(q.queryId);
        if (!topArr) {
          topArr = [hit];
          topCandidatesByQueryId.set(q.queryId, topArr);
        } else {
          const existingIdx = topArr.findIndex((x) => x.id === hit.id);
          if (existingIdx >= 0) {
            if (hit.score > topArr[existingIdx].score) topArr[existingIdx] = hit;
          } else if (topArr.length < topPerQueryLimit) {
            topArr.push(hit);
          } else {
            let worstIdx = 0;
            for (let k = 1; k < topArr.length; k++) {
              if (topArr[k].score < topArr[worstIdx].score) worstIdx = k;
            }
            if (hit.score > topArr[worstIdx].score) {
              topArr[worstIdx] = hit;
            }
          }
        }

        const prevForItem = bestByItemId.get(c.id);
        if (!prevForItem || hit.score > prevForItem.score) {
          bestByItemId.set(c.id, hit);
        }
      }
    }

    const checkMask = preparedQueries.length > 4 ? 7 : 15;
    if ((i & checkMask) === checkMask) {
      const now = performance.now();
      if (now - lastProgressMs >= 160) {
        lastProgressMs = now;
        options?.onProgress?.(i + 1, total);
      }
      if (shouldYieldAfterWorkSlice(sliceStart, now, 6)) {
        await yieldToMainThread();
        sliceStart = performance.now();
      }
    }
  }

  for (const [qid, list] of topCandidatesByQueryId.entries()) {
    list.sort((a, b) => b.score - a.score);
    topCandidatesByQueryId.set(qid, list);
  }

  const results = Array.from(bestByItemId.values())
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

  return {
    hitsByQueryId,
    topCandidatesByQueryId,
    results,
    searchedCount: total,
    durationMs: Math.max(1, Math.round(performance.now() - start)),
  };
}

/**
 * STAGE-2 LIVE TWO-WAY FILE VERIFICATION:
 * Opens the actual candidate library files (VAP/YYEVA/SVGA/PAG/MP4/Image/Lottie) on demand,
 * renders high-resolution 48x48 alpha-masked & gradient patches, and verifies them directly
 * against the user's reference frames — eliminating false random matches while lifting true 100% gifts!
 */
export async function verifyCandidatesWithLiveFileOpen(
  queries: MultiRefSearchQuerySpec[],
  stage1: {
    hitsByQueryId: Map<string, MultiRefMatchedHit>;
    topCandidatesByQueryId?: Map<string, MultiRefMatchedHit[]>;
    results: MultiRefMatchedHit[];
  },
  options?: {
    strictOnly?: boolean;
    preferOriginalGiftFormats?: boolean;
    formatFilter?: string;
    maxFilesToOpen?: number;
    resultLimit?: number;
    onProgress?: (done: number, total: number) => void;
  }
): Promise<{
  hitsByQueryId: Map<string, MultiRefMatchedHit>;
  results: MultiRefMatchedHit[];
  verifiedFileCount: number;
}> {
  const strictOnly = options?.strictOnly ?? true;
  const preferOriginal = options?.preferOriginalGiftFormats ?? true;
  const fmtFilter = (options?.formatFilter || 'ALL').toUpperCase();
  const maxFilesToOpen = Math.max(1, options?.maxFilesToOpen ?? 32);
  const resultLimit = Math.max(120, options?.resultLimit ?? queries.length * 4);

  // Collect reference 48x48 patches per queryId
  const queryRefPatches = new Map<string, Uint8ClampedArray[]>();
  for (let i = 0; i < queries.length; i++) {
    const q = queries[i];
    const patches: Uint8ClampedArray[] = [];
    for (let f = 0; f < (q.frames?.length || 0); f++) {
      const p = q.frames[f].rgba48;
      if (p && p.length >= 48 * 48 * 4) patches.push(p);
    }
    if (patches.length > 0) {
      queryRefPatches.set(q.queryId, patches);
    }
  }

  // Headless / no-DOM / no-rgba48 fallback: strictly filter Stage 1 results
  if (typeof document === 'undefined' || queryRefPatches.size === 0) {
    const strictThreshold = strictOnly ? 85 : 0;
    const filteredHits = new Map<string, MultiRefMatchedHit>();
    for (const [qid, hit] of stage1.hitsByQueryId.entries()) {
      const hasVis = (queryRefPatches.get(qid)?.length || 0) > 0 || Boolean(queries.find((q) => q.queryId === qid)?.frames?.length);
      if (!strictOnly || !hasVis || hit.score >= strictThreshold || (hit.matchBreakdown?.textScore ?? 0) >= 80) {
        filteredHits.set(qid, hit);
      }
    }
    const filteredRes = filterRequiredGiftMatches(stage1.results, {
      strictOnly,
      hasVisualQuery: queries.some((q) => (q.frames?.length || 0) > 0),
      preferOriginalGiftFormats: preferOriginal,
      minScore: strictThreshold,
      limit: resultLimit,
    });
    return { hitsByQueryId: filteredHits, results: filteredRes, verifiedFileCount: 0 };
  }

  // Round-robin pick candidate IDs across all queries so NO query is starved by noisy scenes
  const orderedIds: string[] = [];
  const seenIds = new Set<string>();
  const topMap = stage1.topCandidatesByQueryId;
  if (topMap && topMap.size > 0) {
    const lists = Array.from(topMap.values());
    let round = 0;
    while (orderedIds.length < maxFilesToOpen) {
      let addedAny = false;
      for (let li = 0; li < lists.length; li++) {
        const cand = lists[li][round];
        if (cand) {
          addedAny = true;
          if (!seenIds.has(cand.id)) {
            seenIds.add(cand.id);
            orderedIds.push(cand.id);
            if (orderedIds.length >= maxFilesToOpen) break;
          }
        }
      }
      if (!addedAny) break;
      round++;
    }
  }
  for (let i = 0; i < stage1.results.length && orderedIds.length < maxFilesToOpen; i++) {
    const id = stage1.results[i].id;
    if (!seenIds.has(id)) {
      seenIds.add(id);
      orderedIds.push(id);
    }
  }

  // Open candidate live files and extract 48x48 high-res patches in parallel workers (max 4 + frame-budget yields)
  const decodedPatchesById = new Map<string, { patches: LiveRgba48Patch[]; thumb: string }>();
  let cursor = 0;
  let openedCount = 0;
  let lastVerifyProgressMs = 0;
  const totalToOpen = orderedIds.length;

  const openWorker = async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 96;
    canvas.height = 96;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    const compCanvas = document.createElement('canvas');
    const alphaCanvas = document.createElement('canvas');
    let workerSliceMs = performance.now();

    while (cursor < totalToOpen) {
      const idx = cursor++;
      const itemId = orderedIds[idx];
      const liveFile = await resolveBrowserLocalFile(itemId);
      if (liveFile) {
        try {
          const patches: LiveRgba48Patch[] = [];
          const res = await extractTurboVisualFeaturesForEntry(
            liveFile,
            canvas,
            ctx,
            compCanvas,
            alphaCanvas,
            patches
          );
          if (patches.length > 0) {
            decodedPatchesById.set(itemId, {
              patches,
              thumb: res.thumbnailDataUrl || '',
            });
          }
        } catch {}
      }
      openedCount++;
      const now = performance.now();
      if (now - lastVerifyProgressMs >= 160 || openedCount === totalToOpen) {
        lastVerifyProgressMs = now;
        options?.onProgress?.(openedCount, totalToOpen);
      }
      if (shouldYieldAfterWorkSlice(workerSliceMs, now, 6)) {
        await yieldToMainThread();
        workerSliceMs = performance.now();
      }
    }
  };

  if (totalToOpen > 0) {
    await Promise.all(
      Array.from({ length: Math.min(2, totalToOpen) }, () => openWorker())
    );
  }

  // Lazily encode 48x48 patch to JPEG Data URL ONLY for final winning matches (saves thousands of main-thread JPEG encodes!)
  let patchPreviewCanvas: HTMLCanvasElement | null = null;
  let patchPreviewCtx: CanvasRenderingContext2D | null = null;
  const rgba48ToPreviewDataUrl = (rgba48?: Uint8ClampedArray): string => {
    if (!rgba48 || rgba48.length < 48 * 48 * 4 || typeof document === 'undefined') return '';
    try {
      if (!patchPreviewCanvas) {
        patchPreviewCanvas = document.createElement('canvas');
        patchPreviewCanvas.width = 48;
        patchPreviewCanvas.height = 48;
        patchPreviewCtx = patchPreviewCanvas.getContext('2d');
      }
      if (!patchPreviewCtx || !patchPreviewCanvas) return '';
      patchPreviewCtx.putImageData(
        new ImageData(new Uint8ClampedArray(rgba48), 48, 48),
        0,
        0
      );
      return patchPreviewCanvas.toDataURL('image/jpeg', 0.82);
    } catch {
      return '';
    }
  };

  // Re-score every candidate per query using live 48x48 foreground-masked gradients + ZNCC
  const scoreLiveMatch = (
    qid: string,
    cand: MultiRefMatchedHit
  ): (MultiRefMatchedHit & { _bestPatchRgba48?: Uint8ClampedArray }) | null => {
    const refPatches = queryRefPatches.get(qid);
    if (!refPatches || refPatches.length === 0) {
      return cand;
    }
    const libDecoded = decodedPatchesById.get(cand.id);
    if (!libDecoded) {
      // Unopened/fallback item keeps strict Stage 1 gate
      if (strictOnly && (cand.matchBreakdown?.textScore ?? 0) < 80 && cand.score < 86) {
        return null;
      }
      return cand;
    }

    let bestVerifiedScore = 0;
    let bestGrad = 0;
    let bestLuma = 0;
    let bestChroma = 0;
    let anyExact = false;
    let bestLibTimestampSec: number | undefined;
    let bestLibFrameUrl: string | undefined;
    let bestLibRgba48: Uint8ClampedArray | undefined;

    for (let rp = 0; rp < refPatches.length; rp++) {
      const r48 = refPatches[rp];
      for (let lp = 0; lp < libDecoded.patches.length; lp++) {
        const lPatch = libDecoded.patches[lp];
        const v = scoreRgba48Pair(r48, lPatch.rgba48);
        if (v.verifiedScore > bestVerifiedScore) {
          bestVerifiedScore = v.verifiedScore;
          bestGrad = v.gradSim;
          bestLuma = v.lumaZncc;
          bestChroma = v.chromaSim;
          anyExact = v.isExactVerified;
          bestLibTimestampSec = lPatch.timestampSec;
          bestLibFrameUrl = lPatch.previewDataUrl;
          bestLibRgba48 = lPatch.rgba48;
        }
        if (bestVerifiedScore >= 100 && anyExact) break;
      }
      if (bestVerifiedScore >= 100 && anyExact) break;
    }

    // Also keep genuine text matches if text query explicitly matched
    const textScorePct = cand.matchBreakdown?.textScore ?? 0;
    if (strictOnly && textScorePct < 80) {
      if (bestVerifiedScore < 84 || (!anyExact && bestGrad < 0.48 && bestLuma < 0.62)) {
        return null;
      }
    }

    const finalScore =
      textScorePct >= 80
        ? Math.max(bestVerifiedScore, cand.score)
        : bestVerifiedScore;

    return {
      ...cand,
      score: finalScore,
      isExactMatch: anyExact || finalScore >= 95,
      liveVerified: true,
      thumbnailDataUrl: libDecoded.thumb || cand.thumbnailDataUrl,
      ...(typeof bestLibTimestampSec === 'number'
        ? { matchedLibraryTimestampSec: bestLibTimestampSec }
        : typeof cand.matchedLibraryTimestampSec === 'number'
          ? { matchedLibraryTimestampSec: cand.matchedLibraryTimestampSec }
          : {}),
      ...(bestLibFrameUrl || libDecoded.thumb || cand.matchedLibraryFrameDataUrl
        ? {
            matchedLibraryFrameDataUrl:
              bestLibFrameUrl || libDecoded.thumb || cand.matchedLibraryFrameDataUrl,
          }
        : {}),
      ...(bestLibRgba48 ? { _bestPatchRgba48: bestLibRgba48 } : {}),
      matchBreakdown: {
        ...cand.matchBreakdown,
        visualHashScore: Math.round(Math.max(cand.matchBreakdown?.visualHashScore || 0, bestGrad * 100)),
        spatialColorScore: Math.round(Math.max(cand.matchBreakdown?.spatialColorScore || 0, bestLuma * 100)),
        histogramScore: Math.round(Math.max(cand.matchBreakdown?.histogramScore || 0, bestChroma * 100)),
      },
    };
  };

  const verifiedHitsByQueryId = new Map<string, MultiRefMatchedHit>();
  const verifiedBestByItemId = new Map<string, MultiRefMatchedHit>();

  const queryIdsToCheck = new Set<string>([
    ...stage1.hitsByQueryId.keys(),
    ...(topMap ? topMap.keys() : []),
  ]);

  let scoreSliceStart = performance.now();
  for (const qid of queryIdsToCheck) {
    const poolForQuery = topMap?.get(qid) || (stage1.hitsByQueryId.get(qid) ? [stage1.hitsByQueryId.get(qid)!] : []);
    let winner: (MultiRefMatchedHit & { _bestPatchRgba48?: Uint8ClampedArray }) | null = null;
    for (let i = 0; i < poolForQuery.length; i++) {
      const scored = scoreLiveMatch(qid, poolForQuery[i]);
      if (!scored) continue;
      if (
        !winner ||
        scored.score > winner.score + 4 ||
        (preferOriginal &&
          fmtFilter === 'ALL' &&
          Math.abs(scored.score - winner.score) <= 4 &&
          getOriginalGiftPriorityRank(scored.format) > getOriginalGiftPriorityRank(winner.format))
      ) {
        winner = scored;
      }
      const prevGlobal = verifiedBestByItemId.get(scored.id);
      if (!prevGlobal || scored.score > prevGlobal.score) {
        const cleanScored: MultiRefMatchedHit = { ...scored };
        delete (cleanScored as any)._bestPatchRgba48;
        if (!cleanScored.matchedLibraryFrameDataUrl || scored._bestPatchRgba48) {
          const snap = rgba48ToPreviewDataUrl(scored._bestPatchRgba48);
          if (snap) cleanScored.matchedLibraryFrameDataUrl = snap;
        }
        verifiedBestByItemId.set(scored.id, cleanScored);
      }
    }
    if (winner) {
      const cleanWinner: MultiRefMatchedHit = { ...winner };
      delete (cleanWinner as any)._bestPatchRgba48;
      if (winner._bestPatchRgba48) {
        const snap = rgba48ToPreviewDataUrl(winner._bestPatchRgba48);
        if (snap) cleanWinner.matchedLibraryFrameDataUrl = snap;
      }
      verifiedHitsByQueryId.set(qid, cleanWinner);
    }
    if (shouldYieldAfterWorkSlice(scoreSliceStart, performance.now(), 6)) {
      await yieldToMainThread();
      scoreSliceStart = performance.now();
    }
  }

  // Also ensure any remaining results from stage1.results that weren't in topMap are verified/filtered
  for (let i = 0; i < stage1.results.length; i++) {
    const r = stage1.results[i];
    if (verifiedBestByItemId.has(r.id)) continue;
    const matchQ = queries.find((q) => q.refKey === r.matchedRefKey);
    const scored = matchQ ? scoreLiveMatch(matchQ.queryId, r) : r;
    if (scored && (!strictOnly || scored.score >= 85 || scored.liveVerified)) {
      const cleanScored: MultiRefMatchedHit = { ...scored };
      delete (cleanScored as any)._bestPatchRgba48;
      verifiedBestByItemId.set(scored.id, cleanScored);
    }
  }

  const verifiedResults = filterRequiredGiftMatches(Array.from(verifiedBestByItemId.values()), {
    strictOnly,
    hasVisualQuery: queries.some((q) => (q.frames?.length || 0) > 0),
    preferOriginalGiftFormats: preferOriginal,
    minScore: strictOnly ? 84 : 0,
    limit: resultLimit,
  });

  return {
    hitsByQueryId: verifiedHitsByQueryId,
    results: verifiedResults,
    verifiedFileCount: decodedPatchesById.size,
  };
}


