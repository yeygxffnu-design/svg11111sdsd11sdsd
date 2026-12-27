import { inflateSync } from 'fflate';
import type { EditorLayer, SvgaNativeFrame } from '../types/svga';
import {
  decodeMovieEntityProtobuf,
  decodeSvgaBinary,
  renderDecodedSvgaFrame,
  type DecodedSvgaFrame,
  type DecodedSvgaMovie,
  type DecodedSvgaSprite,
} from './svgaDecoder';
import { mulMat2D } from './svgaEncoder';
import {
  createDefaultBasic,
  createDefaultDisplacement,
  createDefaultGlow,
  createDefaultSkeleton,
  createDefaultSweep,
} from './math';

export function isSvgaFile(file: File): boolean {
  const lower = file.name.toLowerCase();
  return lower.endsWith('.svga') || file.type.toLowerCase().includes('svga');
}

function sniffImageMime(bytes: Uint8Array): string {
  if (bytes.length >= 4) {
    if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
      return 'image/png';
    }
    if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
      return 'image/jpeg';
    }
    if (
      bytes[0] === 0x47 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x38
    ) {
      return 'image/gif';
    }
    if (
      bytes.length >= 12 &&
      bytes[0] === 0x52 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x46 &&
      bytes[8] === 0x57 &&
      bytes[9] === 0x45 &&
      bytes[10] === 0x42 &&
      bytes[11] === 0x50
    ) {
      return 'image/webp';
    }
  }
  return 'image/png';
}

function bytesToDataUrl(bytes: Uint8Array, mime: string): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    const sub = bytes.subarray(i, i + chunk);
    binary += String.fromCharCode(...sub);
  }
  return `data:${mime};base64,${btoa(binary)}`;
}

function loadImageElement(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

async function decompressDeflateRaw(compressed: Uint8Array): Promise<Uint8Array> {
  try {
    return inflateSync(compressed);
  } catch {
    if (typeof DecompressionStream !== 'undefined') {
      const ds = new DecompressionStream('deflate-raw');
      const writer = ds.writable.getWriter();
      const copy = new Uint8Array(compressed.length);
      copy.set(compressed);
      writer.write(copy);
      writer.close();
      const response = new Response(ds.readable);
      return new Uint8Array(await response.arrayBuffer());
    }
    throw new Error('Deflate-raw decompression failed.');
  }
}

/**
 * Decodes legacy SVGA 1.x ZIP containers (movie.spec JSON + PNG/JPEG entries).
 */
async function loadSvgaV1Zip(bytes: Uint8Array): Promise<DecodedSvgaMovie> {
  const jszipMod = await import('jszip');
  const JSZip = jszipMod.default ?? jszipMod;
  const zip = await JSZip.loadAsync(bytes);
  const specEntry = zip.file('movie.spec');
  if (!specEntry) {
    throw new Error('SVGA_V1');
  }
  const specRaw = await specEntry.async('text');
  const spec = JSON.parse(specRaw) as {
    viewBox?: { width?: number; height?: number };
    movie?: { viewBox?: { width?: number; height?: number }; fps?: number; frames?: number };
    FPS?: number;
    fps?: number;
    frames?: number;
    sprites?: Array<{
      imageKey?: string;
      frames?: Array<{
        alpha?: number;
        layout?: { x?: number; y?: number; width?: number; height?: number };
        transform?: { a?: number; b?: number; c?: number; d?: number; tx?: number; ty?: number };
        clipPath?: string;
      }>;
    }>;
  };

  const viewBox = spec.viewBox ?? spec.movie?.viewBox ?? {};
  const width = Math.max(1, Number(viewBox.width) || 500);
  const height = Math.max(1, Number(viewBox.height) || 500);
  const fps = Math.max(1, Math.round(Number(spec.FPS ?? spec.fps ?? spec.movie?.fps) || 20));
  const rawMaxFrames = (spec.sprites ?? []).reduce((m, s) => Math.max(m, s.frames?.length ?? 0), 0);
  const frames = Math.max(1, Number(spec.frames ?? spec.movie?.frames) || rawMaxFrames || 1);

  const images = new Map<string, Uint8Array>();
  const zipEntries = Object.keys(zip.files);
  await Promise.all(
    zipEntries.map(async (name) => {
      const f = zip.files[name];
      if (!f || f.dir) return;
      if (name === 'movie.spec' || name.endsWith('.spec') || name.endsWith('.json')) return;
      const lower = name.toLowerCase();
      if (
        !lower.endsWith('.png') &&
        !lower.endsWith('.jpg') &&
        !lower.endsWith('.jpeg') &&
        !lower.endsWith('.webp') &&
        !lower.endsWith('.gif')
      ) {
        return;
      }
      const raw = await f.async('uint8array');
      const base = name.split('/').pop() ?? name;
      const keyNoExt = base.replace(/\.(png|jpe?g|webp|gif)$/i, '');
      images.set(base, raw);
      if (!images.has(keyNoExt)) images.set(keyNoExt, raw);
    })
  );

  const sprites: DecodedSvgaSprite[] = (spec.sprites ?? []).map((sp) => ({
    imageKey: sp.imageKey ?? '',
    frames: (sp.frames ?? []).map((fr) => ({
      alpha: typeof fr.alpha === 'number' ? fr.alpha : 0,
      layout: {
        x: Number(fr.layout?.x) || 0,
        y: Number(fr.layout?.y) || 0,
        width: Number(fr.layout?.width) || 0,
        height: Number(fr.layout?.height) || 0,
      },
      transform: {
        a: typeof fr.transform?.a === 'number' ? fr.transform.a : 1,
        b: Number(fr.transform?.b) || 0,
        c: Number(fr.transform?.c) || 0,
        d: typeof fr.transform?.d === 'number' ? fr.transform.d : 1,
        tx: Number(fr.transform?.tx) || 0,
        ty: Number(fr.transform?.ty) || 0,
      },
      clipPath: fr.clipPath,
    })),
  }));

  if (images.size === 0 && sprites.length === 0) {
    throw new Error('SVGA_V1');
  }

  return {
    version: '1.0',
    width,
    height,
    fps,
    frames,
    images,
    sprites,
  };
}

export async function loadSvgaMovie(file: File): Promise<DecodedSvgaMovie> {
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  if (bytes.length < 4) {
    throw new Error('INVALID_SVGA');
  }

  // SVGA 1.x uses a ZIP container starting with "PK\x03\x04"
  if (bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04) {
    return loadSvgaV1Zip(bytes);
  }

  // 1) Standard SVGA 2.0 (zlib-deflated protobuf)
  try {
    const movie = await decodeSvgaBinary(bytes);
    if (movie.width > 0 && movie.height > 0 && (movie.images.size > 0 || movie.sprites.length > 0)) {
      return movie;
    }
  } catch {
    // Fall through to alternate formats
  }

  // 2) Raw deflate fallback
  try {
    const rawProto = await decompressDeflateRaw(bytes);
    const movie = decodeMovieEntityProtobuf(rawProto);
    if (movie.width > 0 && movie.height > 0 && (movie.images.size > 0 || movie.sprites.length > 0)) {
      return movie;
    }
  } catch {
    // Fall through
  }

  // 3) Uncompressed protobuf fallback
  try {
    const movie = decodeMovieEntityProtobuf(bytes);
    if (movie.width > 0 && movie.height > 0 && (movie.images.size > 0 || movie.sprites.length > 0)) {
      return movie;
    }
  } catch {
    // Invalid
  }

  throw new Error('INVALID_SVGA');
}

async function decodeEmbeddedImages(movie: DecodedSvgaMovie): Promise<{
  elements: Map<string, HTMLImageElement>;
  dataUrls: Map<string, string>;
}> {
  const elements = new Map<string, HTMLImageElement>();
  const dataUrls = new Map<string, string>();
  const entries = Array.from(movie.images.entries());
  await Promise.all(
    entries.map(async ([key, raw]) => {
      const mime = sniffImageMime(raw);
      const url = bytesToDataUrl(raw, mime);
      dataUrls.set(key, url);
      const img = await loadImageElement(url);
      if (img) elements.set(key, img);
    })
  );
  return { elements, dataUrls };
}

function detectMovieHasMotion(movie: DecodedSvgaMovie): boolean {
  if (movie.frames <= 1) return false;
  for (const sp of movie.sprites) {
    if (sp.frames.length <= 1) continue;
    const base = sp.frames[0];
    for (let i = 1; i < sp.frames.length; i++) {
      const f = sp.frames[i];
      if (
        Math.abs(f.alpha - base.alpha) > 0.02 ||
        Math.abs(f.transform.tx - base.transform.tx) > 0.8 ||
        Math.abs(f.transform.ty - base.transform.ty) > 0.8 ||
        Math.abs(f.transform.a - base.transform.a) > 0.01 ||
        Math.abs(f.transform.d - base.transform.d) > 0.01 ||
        Math.abs(f.transform.b - base.transform.b) > 0.01 ||
        Math.abs(f.transform.c - base.transform.c) > 0.01
      ) {
        return true;
      }
    }
  }
  return false;
}

function decomposeFrameAffine(
  f: DecodedSvgaFrame,
  img: HTMLImageElement,
  fallbackW: number,
  fallbackH: number
) {
  const rawW = img.naturalWidth > 0 ? img.naturalWidth : f.layout.width > 0 ? f.layout.width : fallbackW;
  const rawH = img.naturalHeight > 0 ? img.naturalHeight : f.layout.height > 0 ? f.layout.height : fallbackH;
  const { a, b, c, d, tx, ty } = f.transform;
  const det = a * d - b * c;
  let flipX = false;
  let flipY = false;
  let rotRad = Math.atan2(b, a);
  if (det < 0) {
    // Distinguish pure/near-upright vertical reflection (d < 0, a >= 0) from horizontal reflection
    if (d < 0 && a >= 0 && Math.abs(Math.atan2(b, a)) <= Math.PI * 0.5) {
      flipY = true;
      rotRad = Math.atan2(b, a);
    } else {
      flipX = true;
      rotRad = Math.atan2(-b, -a);
    }
  }
  const scaleX = Math.max(0.01, Math.hypot(a, b) || 1);
  const scaleY = Math.max(0.01, Math.hypot(c, d) || 1);
  const rotDeg = (rotRad * 180) / Math.PI;
  const lcx = f.layout.x + rawW * 0.5;
  const lcy = f.layout.y + rawH * 0.5;
  const scx = a * lcx + c * lcy + tx;
  const scy = b * lcx + d * lcy + ty;
  return { rawW, rawH, scaleX, scaleY, rotDeg, flipX, flipY, scx, scy };
}

function buildNormalizedSvgaSourceFrames(
  sp: DecodedSvgaSprite,
  img: HTMLImageElement,
  totalFrames: number,
  fitRatio: number,
  offsetX: number,
  offsetY: number
): SvgaNativeFrame[] {
  const natW = img.naturalWidth > 0 ? img.naturalWidth : 0;
  const natH = img.naturalHeight > 0 ? img.naturalHeight : 0;
  const fitMat = { a: fitRatio, b: 0, c: 0, d: fitRatio, tx: offsetX, ty: offsetY };
  const needsFit = fitRatio !== 1 || offsetX !== 0 || offsetY !== 0;

  return Array.from({ length: totalFrames }, (_, idx) => {
    const f = sp.frames[idx];
    if (!f || f.alpha <= 0.0005) {
      return { alpha: 0, x: 0, y: 0, width: 0, height: 0, a: 1, b: 0, c: 0, d: 1, tx: 0, ty: 0 };
    }
    const lw = f.layout.width > 0 ? f.layout.width : natW;
    const lh = f.layout.height > 0 ? f.layout.height : natH;
    const mat = needsFit ? mulMat2D(fitMat, f.transform) : f.transform;
    return {
      alpha: Math.max(0, Math.min(1, f.alpha)),
      x: f.layout.x,
      y: f.layout.y,
      width: lw,
      height: lh,
      a: mat.a,
      b: mat.b,
      c: mat.c,
      d: mat.d,
      tx: mat.tx,
      ty: mat.ty,
      ...(f.clipPath ? { clipPath: f.clipPath } : {}),
    };
  });
}

function getSpriteVisibleIndices(sp: DecodedSvgaSprite): number[] {
  const out: number[] = [];
  for (let i = 0; i < sp.frames.length; i++) {
    if ((sp.frames[i]?.alpha ?? 0) > 0.02) out.push(i);
  }
  return out;
}

function stripTrailingFrameNumber(key: string): { prefix: string; num: number } | null {
  const clean = key.replace(/\.(png|jpe?g|webp|gif)$/i, '');
  const m = clean.match(/^(.*?[_\-.]?)(\d{1,5})$/);
  if (!m) return null;
  const prefix = m[1].replace(/[_\-.]+$/, '').trim();
  if (!prefix) return null;
  return { prefix, num: Number(m[2]) };
}

function sampleImageHasOpaqueBlackBg(img: HTMLImageElement): boolean {
  try {
    const c = document.createElement('canvas');
    c.width = 32;
    c.height = 32;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    if (!ctx) return false;
    ctx.drawImage(img, 0, 0, 32, 32);
    const d = ctx.getImageData(0, 0, 32, 32).data;
    let cornersOpaqueBlack = 0;
    const coords = [
      [1, 1],
      [30, 1],
      [1, 30],
      [30, 30],
    ];
    for (const [x, y] of coords) {
      const idx = (y * 32 + x) * 4;
      const lum = (d[idx] + d[idx + 1] + d[idx + 2]) / 3;
      if (d[idx + 3] > 210 && lum < 22) cornersOpaqueBlack++;
    }
    return cornersOpaqueBlack >= 3;
  } catch {
    return false;
  }
}

export async function extractSvgaFirstFrameDataUrl(
  file: File,
  maxDim = 640
): Promise<{ dataUrl: string; width: number; height: number }> {
  const movie = await loadSvgaMovie(file);
  const { elements } = await decodeEmbeddedImages(movie);
  const mw = Math.max(1, Math.round(movie.width));
  const mh = Math.max(1, Math.round(movie.height));

  // Pick the first frame with visible content
  let bestIdx = 0;
  for (let fi = 0; fi < Math.max(1, movie.frames); fi++) {
    if (movie.sprites.some((s) => (s.frames[fi]?.alpha ?? 0) > 0.05)) {
      bestIdx = fi;
      break;
    }
  }

  const full = document.createElement('canvas');
  full.width = mw;
  full.height = mh;
  const fCtx = full.getContext('2d');
  if (!fCtx) throw new Error('NO_CANVAS');
  renderDecodedSvgaFrame(fCtx, movie, bestIdx, elements);

  const ratio = Math.min(1, maxDim / Math.max(mw, mh));
  const outW = Math.max(1, Math.round(mw * ratio));
  const outH = Math.max(1, Math.round(mh * ratio));
  if (outW === mw && outH === mh) {
    return { dataUrl: full.toDataURL('image/png'), width: mw, height: mh };
  }
  const scaled = document.createElement('canvas');
  scaled.width = outW;
  scaled.height = outH;
  const sCtx = scaled.getContext('2d');
  if (!sCtx) return { dataUrl: full.toDataURL('image/png'), width: mw, height: mh };
  sCtx.drawImage(full, 0, 0, outW, outH);
  return { dataUrl: scaled.toDataURL('image/png'), width: outW, height: outH };
}

export interface ImportedSvgaResult {
  canvasName: string;
  canvasWidth: number;
  canvasHeight: number;
  durationSec: number;
  fps: number;
  frameCount: number;
  layers: EditorLayer[];
  isAnimated: boolean;
  spriteCount: number;
  pieceCount: number;
  sequenceGroupCount: number;
}

/**
 * Decodes ANY SVGA 2.0 or SVGA 1.x binary file directly into individual editable studio layers:
 * - Every simultaneous/persistent piece (frame, wings, badge, avatar, sparks, etc.) becomes its own
 *   editable `image` layer at its exact center-anchored position, size, rotation, flip, and opacity —
 *   plus auto-detected basic motion (float/sway/scale/rotate) — so the user can select any piece
 *   and immediately move, hide, delete, replace, or apply ANY effect (Glow, Sweep, Skeleton,
 *   Displacement, Flame, Flash, Glitch, FX Auto-Animate, Region Parts).
 * - True mutually-exclusive frame-by-frame burst sequences (e.g. fx_0..fx_40 playing 1 frame each)
 *   are smartly grouped into clean animated `sequence` layers preserving exact alpha (or 'screen'
 *   only when opaque black background is detected).
 */
export async function importSvgaFileAsLayers(
  file: File,
  targetCanvasW: number,
  targetCanvasH: number,
  options: { mode: 'project' | 'layer'; exactSize?: boolean; maxFrames?: number }
): Promise<ImportedSvgaResult> {
  const movie = await loadSvgaMovie(file);
  const { elements, dataUrls } = await decodeEmbeddedImages(movie);
  const mw = Math.max(1, Math.round(movie.width));
  const mh = Math.max(1, Math.round(movie.height));
  const spriteMaxFrames = movie.sprites.reduce((m, s) => Math.max(m, s.frames.length), 0);
  const fps = Math.max(1, Math.min(120, Math.round(Number(movie.fps) || 20)));
  const totalFrames = Math.max(1, movie.frames || spriteMaxFrames || 1);
  const durationSec = Math.max(0.1, Number((totalFrames / fps).toFixed(4)));
  const baseName = file.name.replace(/\.svga$/i, '').trim() || 'SVGA';
  const hasMotion = detectMovieHasMotion(movie);

  const stageW = options.mode === 'project' || options.exactSize ? mw : targetCanvasW;
  const stageH = options.mode === 'project' || options.exactSize ? mh : targetCanvasH;
  const fitRatio =
    options.mode === 'project' || options.exactSize
      ? 1
      : Math.min(1, Math.min((stageW * 0.92) / mw, (stageH * 0.92) / mh));
  const offsetX = options.mode === 'project' || options.exactSize ? 0 : (stageW - mw * fitRatio) / 2;
  const offsetY = options.mode === 'project' || options.exactSize ? 0 : (stageH - mh * fitRatio) / 2;

  const stamp = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;

  // 1. Collect all renderable sprites in authentic bottom-to-top render order
  interface ValidSprite {
    spriteIndex: number;
    sprite: DecodedSvgaSprite;
    url: string;
    img: HTMLImageElement;
    visibleIndices: number[];
    firstVis: number;
    lastVis: number;
  }

  const validSprites: ValidSprite[] = [];
  for (let i = 0; i < movie.sprites.length; i++) {
    const sp = movie.sprites[i];
    const url = dataUrls.get(sp.imageKey);
    const img = elements.get(sp.imageKey);
    if (!url || !img) continue;
    const vis = getSpriteVisibleIndices(sp);
    if (vis.length === 0) continue;
    validSprites.push({
      spriteIndex: i,
      sprite: sp,
      url,
      img,
      visibleIndices: vis,
      firstVis: vis[0],
      lastVis: vis[vis.length - 1],
    });
  }

  // 2. Smartly group TRUE mutually-exclusive sequential burst animations (e.g. fire_00..fire_30)
  //    so they don't flood the sidebar with 100 single-frame PNGs, while keeping every real piece separate!
  const burstCandidateMap = new Map<string, Array<{ vs: ValidSprite; num: number }>>();
  for (const vs of validSprites) {
    // Persistent sprites (visible >= 25% of timeline or >= 6 frames on short timelines) stay individual pieces!
    const visRatio = vs.visibleIndices.length / Math.max(1, totalFrames);
    if (totalFrames > 6 && (visRatio >= 0.25 || vs.visibleIndices.length >= 6)) continue;
    const parsed = stripTrailingFrameNumber(vs.sprite.imageKey);
    if (!parsed) continue;
    const list = burstCandidateMap.get(parsed.prefix) ?? [];
    list.push({ vs, num: parsed.num });
    burstCandidateMap.set(parsed.prefix, list);
  }

  const groupedSpriteIndices = new Set<number>();
  interface LayerSlot {
    orderIdx: number;
    layer: EditorLayer;
    isSequenceGroup: boolean;
  }
  const layerSlots: LayerSlot[] = [];

  for (const [prefix, items] of burstCandidateMap.entries()) {
    if (items.length < 4) continue;
    // Verify frames are genuinely sequential / mostly non-overlapping in time
    const frameOccupancy = new Map<number, number>();
    let overlapHits = 0;
    let totalHits = 0;
    for (const it of items) {
      for (const fi of it.vs.visibleIndices) {
        totalHits++;
        const prev = frameOccupancy.get(fi) ?? 0;
        if (prev >= 1) overlapHits++;
        frameOccupancy.set(fi, prev + 1);
      }
    }
    const overlapRatio = totalHits > 0 ? overlapHits / totalHits : 1;
    if (overlapRatio > 0.25) continue;

    // Sort frames chronologically (by first visible frame, then trailing frame number)
    const sorted = [...items].sort(
      (a, b) => a.vs.firstVis - b.vs.firstVis || a.num - b.num
    );
    const maxOrderIdx = Math.max(...sorted.map((x) => x.vs.spriteIndex));

    // Preserve true burst frames accurately without truncating short/medium sequences
    const maxFrames = Math.min(sorted.length, options.maxFrames ?? 120);
    const sampled = sorted.filter((_, idx) => {
      if (sorted.length <= maxFrames) return true;
      return idx % Math.ceil(sorted.length / maxFrames) === 0;
    });

    // Compute union bounding box across the sampled burst frames
    let minX = mw;
    let minY = mh;
    let maxX = 0;
    let maxY = 0;
    let anyOpaqueBlack = false;
    for (const it of sampled) {
      const f = it.vs.sprite.frames[it.vs.firstVis];
      if (!f) continue;
      if (!anyOpaqueBlack && sampleImageHasOpaqueBlackBg(it.vs.img)) {
        anyOpaqueBlack = true;
      }
      const d = decomposeFrameAffine(f, it.vs.img, mw, mh);
      const dw = d.rawW * d.scaleX;
      const dh = d.rawH * d.scaleY;
      const rad = Math.max(dw, dh) * 0.6;
      minX = Math.min(minX, d.scx - rad);
      minY = Math.min(minY, d.scy - rad);
      maxX = Math.max(maxX, d.scx + rad);
      maxY = Math.max(maxY, d.scy + rad);
    }

    const bx = Math.max(0, Math.floor(minX));
    const by = Math.max(0, Math.floor(minY));
    const bw = Math.max(16, Math.min(mw - bx, Math.ceil(maxX - bx)));
    const bh = Math.max(16, Math.min(mh - by, Math.ceil(maxY - by)));

    const renderScale = Math.min(1, 520 / Math.max(bw, bh));
    const outW = Math.max(16, Math.round(bw * renderScale));
    const outH = Math.max(16, Math.round(bh * renderScale));

    const scratch = document.createElement('canvas');
    scratch.width = mw;
    scratch.height = mh;
    const sCtx = scratch.getContext('2d');
    const outC = document.createElement('canvas');
    outC.width = outW;
    outC.height = outH;
    const oCtx = outC.getContext('2d');

    if (!sCtx || !oCtx) continue;
    const burstSprites = sorted.map((x) => x.vs.sprite);
    const burstFrames: string[] = [];
    const distinctFrameTimes = Array.from(
      new Set(sampled.map((x) => x.vs.firstVis))
    ).sort((a, b) => a - b);

    for (const fi of distinctFrameTimes) {
      renderDecodedSvgaFrame(sCtx, { ...movie, sprites: burstSprites }, fi, elements);
      oCtx.clearRect(0, 0, outW, outH);
      oCtx.drawImage(scratch, bx, by, bw, bh, 0, 0, outW, outH);
      burstFrames.push(outC.toDataURL('image/png'));
    }

    if (burstFrames.length === 0) continue;

    sorted.forEach((x) => groupedSpriteIndices.add(x.vs.spriteIndex));

    const lw = Math.max(16, Math.round(bw * fitRatio));
    const lh = Math.max(16, Math.round(bh * fitRatio));
    const lx = Math.round(offsetX + bx * fitRatio);
    const ly = Math.round(offsetY + by * fitRatio);

    layerSlots.push({
      orderIdx: maxOrderIdx,
      isSequenceGroup: true,
      layer: {
        id: `layer-svga-seq-${stamp}-${maxOrderIdx}`,
        name: prefix,
        type: 'sequence',
        visible: true,
        x: lx,
        y: ly,
        width: lw,
        height: lh,
        scale: 1,
        rotation: 0,
        flipX: false,
        flipY: false,
        opacity: 1,
        anchorX: 50,
        anchorY: 50,
        basic: createDefaultBasic(),
        sweep: createDefaultSweep(),
        glow: createDefaultGlow(),
        displacement: createDefaultDisplacement(),
        sequence: {
          presetId: `svga-burst-${stamp}-${maxOrderIdx}`,
          frameCount: burstFrames.length,
          speed: 1.0,
          opacity: 100,
          hue: 0,
          brightness: 100,
          playMode: 'loop',
          placement: 'front',
          blendMode: anyOpaqueBlack ? 'screen' : 'normal',
          customFrames: burstFrames,
        },
      },
    });
  }

  // 3. Convert every remaining sprite piece into an INDEPENDENT editable `image` layer!
  const nameCounts = new Map<string, number>();
  for (const vs of validSprites) {
    if (groupedSpriteIndices.has(vs.spriteIndex)) continue;

    // Pick peak-alpha visible frame so fading-in pieces don't import at 5% opacity
    let bestFrame = vs.sprite.frames[vs.firstVis];
    for (const fi of vs.visibleIndices) {
      const candidate = vs.sprite.frames[fi];
      if (candidate && candidate.alpha > (bestFrame?.alpha ?? 0)) {
        bestFrame = candidate;
      }
    }
    if (!bestFrame) continue;

    const dec = decomposeFrameAffine(bestFrame, vs.img, mw, mh);
    const w = Math.max(8, Math.round(dec.rawW * dec.scaleX * fitRatio));
    const h = Math.max(8, Math.round(dec.rawH * dec.scaleY * fitRatio));
    const cx = offsetX + dec.scx * fitRatio;
    const cy = offsetY + dec.scy * fitRatio;
    const x = Math.round(cx - w * 0.5);
    const y = Math.round(cy - h * 0.5);

    const rawName = (vs.sprite.imageKey || `${baseName} ${vs.spriteIndex + 1}`).replace(
      /\.(png|jpe?g|webp|gif)$/i,
      ''
    );
    const seen = (nameCounts.get(rawName) ?? 0) + 1;
    nameCounts.set(rawName, seen);
    const finalName = seen > 1 ? `${rawName} ${seen}` : rawName;

    const exactRotation = Number(dec.rotDeg.toFixed(3));
    const exactOpacity = Number(Math.max(0.01, Math.min(1, bestFrame.alpha || 1)).toFixed(4));
    const sourceFrames = buildNormalizedSvgaSourceFrames(
      vs.sprite,
      vs.img,
      totalFrames,
      fitRatio,
      offsetX,
      offsetY
    );

    layerSlots.push({
      orderIdx: vs.spriteIndex,
      isSequenceGroup: false,
      layer: {
        id: `layer-svga-sp-${stamp}-${vs.spriteIndex}`,
        name: finalName,
        type: 'image',
        visible: true,
        imageSrc: vs.url,
        svgaSourceFrames: sourceFrames,
        svgaNativeFps: fps,
        svgaNativeFrameCount: totalFrames,
        svgaNativeTexWidth: vs.img.naturalWidth > 0 ? vs.img.naturalWidth : dec.rawW,
        svgaNativeTexHeight: vs.img.naturalHeight > 0 ? vs.img.naturalHeight : dec.rawH,
        svgaNativeImageKey: vs.sprite.imageKey || finalName,
        svgaBasePose: {
          x,
          y,
          width: w,
          height: h,
          rotation: exactRotation,
          flipX: dec.flipX,
          flipY: dec.flipY,
          opacity: exactOpacity,
        },
        x,
        y,
        width: w,
        height: h,
        scale: 1,
        rotation: exactRotation,
        flipX: dec.flipX,
        flipY: dec.flipY,
        opacity: exactOpacity,
        anchorX: 50,
        anchorY: 50,
        basic: createDefaultBasic(),
        sweep: createDefaultSweep(),
        glow: createDefaultGlow(),
        displacement: createDefaultDisplacement(),
        skeleton: createDefaultSkeleton(),
      },
    });
  }

  // Sort top-to-bottom (highest original SVGA sprite index first = frontmost in LayerSidebar!)
  layerSlots.sort((a, b) => b.orderIdx - a.orderIdx);
  const layers = layerSlots.map((s) => s.layer);
  const sequenceGroupCount = layerSlots.filter((s) => s.isSequenceGroup).length;
  const pieceCount = layers.length - sequenceGroupCount;

  // Fallback only if zero individual sprites could be extracted
  if (layers.length === 0) {
    const first = await extractSvgaFirstFrameDataUrl(file, Math.max(mw, mh));
    const w = Math.max(20, Math.round(first.width * fitRatio));
    const h = Math.max(20, Math.round(first.height * fitRatio));
    layers.push({
      id: `layer-svga-${stamp}-fallback`,
      name: baseName,
      type: 'image',
      visible: true,
      imageSrc: first.dataUrl,
      x: Math.round((stageW - w) / 2),
      y: Math.round((stageH - h) / 2),
      width: w,
      height: h,
      scale: 1,
      rotation: 0,
      flipX: false,
      flipY: false,
      opacity: 1,
      anchorX: 50,
      anchorY: 50,
      basic: createDefaultBasic(),
      sweep: createDefaultSweep(),
      glow: createDefaultGlow(),
      displacement: createDefaultDisplacement(),
      skeleton: createDefaultSkeleton(),
    });
  }

  return {
    canvasName: baseName,
    canvasWidth: mw,
    canvasHeight: mh,
    durationSec,
    fps,
    frameCount: totalFrames,
    layers,
    isAnimated: hasMotion,
    spriteCount: validSprites.length,
    pieceCount,
    sequenceGroupCount,
  };
}
