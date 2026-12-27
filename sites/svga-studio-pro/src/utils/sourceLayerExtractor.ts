import type { EditorLayer, Locale, SequenceLibraryItem } from '../types/svga';
import {
  renderDecodedSvgaFrame,
  type DecodedSvgaMovie,
} from './svgaDecoder';
import { isSvgaFile, loadSvgaMovie } from './svgaImporter';
import {
  createDefaultBasic,
  createDefaultDisplacement,
  createDefaultGlow,
  createDefaultSkeleton,
  createDefaultSweep,
  resizeLayersForCanvas,
} from './math';
import {
  decodeAnimatedRasterToFrames,
  rasterizeAnimatedSvgToFrames,
  rasterizeLottieJsonToFrames,
  sanitizeSvgMarkup,
} from './aiEffectsEngine';
import { renderComposition } from '../engine/canvasRenderer';

export type SourceFileKind = 'svga' | 'project' | 'frames';

export interface SourceLayerEntry {
  id: string;
  name: string;
  kind: 'svga-sprite' | 'project-layer' | 'frames';
  spriteIndex?: number;
  projectLayerId?: string;
  thumbnailUrl: string | null;
  isAnimated: boolean;
  visibleFramesCount: number;
  typeLabel: string;
  hasEffects?: boolean;
  frameWidth?: number;
  frameHeight?: number;
}

export interface ParsedSourceFile {
  fileName: string;
  baseName: string;
  kind: SourceFileKind;
  width: number;
  height: number;
  fps: number;
  totalFrames: number;
  durationSec: number;
  entries: SourceLayerEntry[];
  // SVGA source data
  svgaMovie?: DecodedSvgaMovie;
  svgaImageElements?: Map<string, HTMLImageElement>;
  svgaImageDataUrls?: Map<string, string>;
  // Saved project JSON data
  projectLayers?: EditorLayer[];
  projectSequenceLibrary?: SequenceLibraryItem[];
  projectImageCache?: Map<string, HTMLImageElement>;
  // Pre-decoded frame sequence (SVG SMIL/CSS, Lottie, GIF, WebP, PNG)
  decodedFrames?: string[];
  decodedFrameImages?: HTMLImageElement[];
}

export interface ExtractLayersResult {
  frontLayers: EditorLayer[];
  backLayers: EditorLayer[];
  newSequenceItems: SequenceLibraryItem[];
  mode: 'merged_single' | 'separate';
  count: number;
}

function sniffImageMime(bytes: Uint8Array): string {
  if (bytes.length >= 4) {
    if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
      return 'image/png';
    }
    if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
      return 'image/jpeg';
    }
    if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) {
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
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return `data:${mime};base64,${btoa(binary)}`;
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function spriteHasMotion(frames: DecodedSvgaMovie['sprites'][number]['frames']): boolean {
  if (frames.length <= 1) return false;
  const base = frames.find((f) => f.alpha > 0.01) ?? frames[0];
  let visibleChanged = false;
  for (let i = 0; i < frames.length; i++) {
    const f = frames[i];
    if (Math.abs(f.alpha - base.alpha) > 0.03) {
      visibleChanged = true;
      break;
    }
    if (
      f.alpha > 0.01 &&
      (Math.abs(f.transform.tx - base.transform.tx) > 0.75 ||
        Math.abs(f.transform.ty - base.transform.ty) > 0.75 ||
        Math.abs(f.transform.a - base.transform.a) > 0.015 ||
        Math.abs(f.transform.d - base.transform.d) > 0.015 ||
        Math.abs(f.transform.b - base.transform.b) > 0.015 ||
        Math.abs(f.transform.c - base.transform.c) > 0.015)
    ) {
      return true;
    }
  }
  return visibleChanged;
}

function projectLayerHasMotion(layer: EditorLayer): boolean {
  if (layer.type === 'particle' || layer.type === 'light' || layer.type === 'lightning' || layer.type === 'sequence') {
    return true;
  }
  return Boolean(
    layer.basic?.scaleEnabled ||
      layer.basic?.rotateEnabled ||
      layer.basic?.swayEnabled ||
      layer.basic?.wingEnabled ||
      layer.basic?.floatEnabled ||
      layer.sweep?.enabled ||
      layer.glow?.enabled ||
      layer.displacement?.enabled ||
      layer.skeleton?.enabled ||
      layer.fxMotion?.enabled ||
      layer.other?.flame?.enabled ||
      layer.other?.glitch?.enabled ||
      layer.other?.flash?.enabled
  );
}

/**
 * Parses an uploaded source file (.svga, .svga-project.json, Lottie .json, animated .svg, .gif, .webp, .png)
 * into inspectable individual layers so the user can pick specific layers side-by-side.
 */
export async function parseSourceFileForPicking(
  file: File,
  locale: Locale,
  defaultDurationSec = 3
): Promise<ParsedSourceFile> {
  const lower = file.name.toLowerCase();
  const baseName = file.name.replace(/\.[^.]+$/, '').trim() || 'Source';

  // 1. SVGA 2.0 binary file -> expose every individual sprite!
  if (isSvgaFile(file)) {
    const movie = await loadSvgaMovie(file);
    const mw = Math.max(1, Math.round(movie.width));
    const mh = Math.max(1, Math.round(movie.height));
    const fps = Math.max(1, Math.min(60, movie.fps || 24));
    const totalFrames = Math.max(1, movie.frames || 1);
    const durationSec = Math.max(0.5, Math.min(15, Number((totalFrames / fps).toFixed(2))));

    const imageElements = new Map<string, HTMLImageElement>();
    const imageDataUrls = new Map<string, string>();
    await Promise.all(
      Array.from(movie.images.entries()).map(async ([key, raw]) => {
        const mime = sniffImageMime(raw);
        const url = bytesToDataUrl(raw, mime);
        imageDataUrls.set(key, url);
        const img = await loadImage(url);
        if (img) imageElements.set(key, img);
      })
    );

    const entries: SourceLayerEntry[] = [];
    // Order top/front first so it matches Photoshop / SVGA Studio Pro layer panel convention
    for (let i = movie.sprites.length - 1; i >= 0; i--) {
      const sp = movie.sprites[i];
      const visCount = sp.frames.reduce((acc, f) => acc + (f.alpha > 0.01 ? 1 : 0), 0);
      if (visCount === 0 && !imageDataUrls.has(sp.imageKey)) continue;
      const thumbUrl = imageDataUrls.get(sp.imageKey) ?? null;
      const imgEl = imageElements.get(sp.imageKey);
      const isAnim = spriteHasMotion(sp.frames);
      const cleanName = sp.imageKey || (locale === 'ar' ? `طبقة ${i + 1}` : `Layer ${i + 1}`);
      entries.push({
        id: `sp-${i}`,
        name: cleanName,
        kind: 'svga-sprite',
        spriteIndex: i,
        thumbnailUrl: thumbUrl,
        isAnimated: isAnim,
        visibleFramesCount: visCount,
        typeLabel: isAnim
          ? locale === 'ar' ? 'SVGA متحركة' : 'SVGA Anim'
          : locale === 'ar' ? 'SVGA ثابتة' : 'SVGA Static',
        frameWidth: imgEl?.naturalWidth,
        frameHeight: imgEl?.naturalHeight,
      });
    }

    return {
      fileName: file.name,
      baseName,
      kind: 'svga',
      width: mw,
      height: mh,
      fps,
      totalFrames,
      durationSec,
      entries,
      svgaMovie: movie,
      svgaImageElements: imageElements,
      svgaImageDataUrls: imageDataUrls,
    };
  }

  // 2. JSON file -> either SVGA Studio saved project OR Lottie animation!
  if (lower.endsWith('.json') || file.type === 'application/json') {
    const text = await file.text();
    const parsed = JSON.parse(text) as {
      format?: string;
      canvasWidth?: number;
      canvasHeight?: number;
      fps?: number;
      durationSec?: number;
      layers?: unknown[];
      sequenceLibrary?: SequenceLibraryItem[];
      v?: string;
      fr?: number;
      op?: number;
      w?: number;
      h?: number;
      nm?: string;
    };

    // 2a. Saved SVGA Studio Project (.svga-project.json)
    if (
      parsed &&
      Array.isArray(parsed.layers) &&
      (parsed.format === 'svga-studio-project' ||
        parsed.layers.some((l) => l && typeof l === 'object' && 'basic' in l))
    ) {
      const projLayers = parsed.layers as EditorLayer[];
      const seqLib = Array.isArray(parsed.sequenceLibrary) ? parsed.sequenceLibrary : [];
      const w = Math.max(64, Math.round(Number(parsed.canvasWidth) || 420));
      const h = Math.max(64, Math.round(Number(parsed.canvasHeight) || 420));
      const durationSec = Math.max(0.5, Math.min(15, Number(parsed.durationSec) || defaultDurationSec));
      const fps = Math.max(12, Math.min(30, Number(parsed.fps) || 24));
      const totalFrames = Math.max(12, Math.min(48, Math.round(durationSec * fps)));

      const urls = new Set<string>();
      projLayers.forEach((l) => {
        if (l.imageSrc) urls.add(l.imageSrc);
        if (l.particle?.customImageSrc) urls.add(l.particle.customImageSrc);
        l.sequence?.customFrames?.forEach((u) => urls.add(u));
      });
      seqLib.forEach((s) => s.previewFrames?.forEach((u) => urls.add(u)));

      const imgCache = new Map<string, HTMLImageElement>();
      await Promise.all(
        Array.from(urls).map(async (u) => {
          const im = await loadImage(u);
          if (im) imgCache.set(u, im);
        })
      );

      const entries: SourceLayerEntry[] = projLayers.map((l) => {
        let thumb: string | null = l.imageSrc ?? null;
        if (!thumb && l.sequence?.customFrames?.length) {
          thumb = l.sequence.customFrames[0];
        } else if (!thumb && l.sequence?.presetId) {
          const seq = seqLib.find((s) => s.id === l.sequence?.presetId);
          thumb = seq?.previewFrames?.[0] ?? null;
        }
        const anim = projectLayerHasMotion(l);
        return {
          id: `proj-${l.id}`,
          name: l.name || l.type,
          kind: 'project-layer',
          projectLayerId: l.id,
          thumbnailUrl: thumb,
          isAnimated: anim,
          visibleFramesCount: totalFrames,
          typeLabel:
            l.type === 'particle'
              ? locale === 'ar' ? 'جزيئات' : 'Particles'
              : l.type === 'lightning'
              ? locale === 'ar' ? 'برق' : 'Lightning'
              : l.type === 'light'
              ? locale === 'ar' ? 'أشعة ضوء' : 'Light'
              : l.type === 'sequence'
              ? locale === 'ar' ? 'إطارات متحركة' : 'Sequence'
              : locale === 'ar' ? 'صورة / طبقة' : 'Image Layer',
          hasEffects: anim,
          frameWidth: l.width,
          frameHeight: l.height,
        };
      });

      return {
        fileName: file.name,
        baseName,
        kind: 'project',
        width: w,
        height: h,
        fps,
        totalFrames,
        durationSec,
        entries,
        projectLayers: projLayers,
        projectSequenceLibrary: seqLib,
        projectImageCache: imgCache,
      };
    }

    // 2b. Lottie JSON animation
    const lottie = await rasterizeLottieJsonToFrames(text, { frameCount: 20, size: 320 });
    const imgs = (await Promise.all(lottie.frames.map(loadImage))).filter(
      (x): x is HTMLImageElement => x !== null
    );
    return {
      fileName: file.name,
      baseName: lottie.name || baseName,
      kind: 'frames',
      width: lottie.width,
      height: lottie.height,
      fps: Math.max(8, Math.min(30, Number(parsed.fr) || 24)),
      totalFrames: lottie.frames.length,
      durationSec: defaultDurationSec,
      entries: [
        {
          id: 'frames-0',
          name: lottie.name || baseName,
          kind: 'frames',
          thumbnailUrl: lottie.frames[0] ?? null,
          isAnimated: lottie.frames.length > 1,
          visibleFramesCount: lottie.frames.length,
          typeLabel: 'Lottie',
          frameWidth: lottie.width,
          frameHeight: lottie.height,
        },
      ],
      decodedFrames: lottie.frames,
      decodedFrameImages: imgs,
    };
  }

  // 3. Animated SVG (SMIL / CSS)
  if (lower.endsWith('.svg') || file.type === 'image/svg+xml') {
    const raw = await file.text();
    const clean = sanitizeSvgMarkup(raw);
    if (!clean) throw new Error('INVALID_SVG');
    const raster = await rasterizeAnimatedSvgToFrames(clean, {
      frameCount: 20,
      size: 320,
      durationSec: defaultDurationSec,
    });
    const imgs = (await Promise.all(raster.frames.map(loadImage))).filter(
      (x): x is HTMLImageElement => x !== null
    );
    return {
      fileName: file.name,
      baseName,
      kind: 'frames',
      width: raster.width,
      height: raster.height,
      fps: 20,
      totalFrames: raster.frames.length,
      durationSec: defaultDurationSec,
      entries: [
        {
          id: 'frames-0',
          name: baseName,
          kind: 'frames',
          thumbnailUrl: raster.frames[0] ?? null,
          isAnimated: raster.frames.length > 1,
          visibleFramesCount: raster.frames.length,
          typeLabel: raster.format === 'svg-smil' ? 'SVG SMIL' : 'SVG CSS',
          frameWidth: raster.width,
          frameHeight: raster.height,
        },
      ],
      decodedFrames: raster.frames,
      decodedFrameImages: imgs,
    };
  }

  // 4. GIF / WebP / PNG / JPEG
  const raster = await decodeAnimatedRasterToFrames(file, 28);
  const imgs = (await Promise.all(raster.frames.map(loadImage))).filter(
    (x): x is HTMLImageElement => x !== null
  );
  return {
    fileName: file.name,
    baseName,
    kind: 'frames',
    width: raster.width,
    height: raster.height,
    fps: 15,
    totalFrames: raster.frames.length,
    durationSec: defaultDurationSec,
    entries: [
      {
        id: 'frames-0',
        name: baseName,
        kind: 'frames',
        thumbnailUrl: raster.frames[0] ?? null,
        isAnimated: raster.isAnimated || raster.frames.length > 1,
        visibleFramesCount: raster.frames.length,
        typeLabel: raster.isAnimated ? 'GIF / WebP' : 'Image',
        frameWidth: raster.width,
        frameHeight: raster.height,
      },
    ],
    decodedFrames: raster.frames,
    decodedFrameImages: imgs,
  };
}

/**
 * Draws a live preview frame containing ONLY the selected/soloed layer IDs from the parsed source file.
 */
export function renderSourcePreviewFrame(
  ctx: CanvasRenderingContext2D,
  source: ParsedSourceFile,
  selectedIds: Set<string>,
  frameIdx: number,
  outW: number,
  outH: number
) {
  ctx.clearRect(0, 0, outW, outH);
  if (selectedIds.size === 0) return;

  const fit = Math.min(outW / Math.max(1, source.width), outH / Math.max(1, source.height));
  const dw = source.width * fit;
  const dh = source.height * fit;
  const ox = (outW - dw) / 2;
  const oy = (outH - dh) / 2;

  if (source.kind === 'svga' && source.svgaMovie && source.svgaImageElements) {
    const selectedSprites = source.svgaMovie.sprites.filter((_, idx) =>
      selectedIds.has(`sp-${idx}`)
    );
    if (selectedSprites.length === 0) return;

    const scratch = document.createElement('canvas');
    scratch.width = source.width;
    scratch.height = source.height;
    const sCtx = scratch.getContext('2d');
    if (!sCtx) return;

    renderDecodedSvgaFrame(
      sCtx,
      { ...source.svgaMovie, sprites: selectedSprites },
      frameIdx % Math.max(1, source.totalFrames),
      source.svgaImageElements
    );
    ctx.drawImage(scratch, ox, oy, dw, dh);
    return;
  }

  if (source.kind === 'project' && source.projectLayers && source.projectImageCache) {
    const chosen = source.projectLayers.filter((l) => selectedIds.has(`proj-${l.id}`));
    if (chosen.length === 0) return;

    const scratch = document.createElement('canvas');
    scratch.width = source.width;
    scratch.height = source.height;
    const sCtx = scratch.getContext('2d');
    if (!sCtx) return;

    const timeSec = ((frameIdx % Math.max(1, source.totalFrames)) / Math.max(1, source.fps));
    renderComposition(sCtx, {
      layers: chosen.map((l) => ({ ...l, visible: true })),
      canvasWidth: source.width,
      canvasHeight: source.height,
      timeSec,
      durationSec: source.durationSec,
      selectedLayerId: null,
      showOverlays: false,
      isDrawingPath: false,
      isPickingAnchor: false,
      isPickingLight: false,
      imageCache: source.projectImageCache,
      sequenceLibrary: source.projectSequenceLibrary ?? [],
    });
    ctx.drawImage(scratch, ox, oy, dw, dh);
    return;
  }

  if (source.kind === 'frames' && source.decodedFrameImages && source.decodedFrameImages.length > 0) {
    const img = source.decodedFrameImages[frameIdx % source.decodedFrameImages.length];
    if (img) ctx.drawImage(img, ox, oy, dw, dh);
  }
}

/**
 * Finds the tight alpha bounding box across an array of canvas frames so optional auto-trimming
 * wraps cleanly around only the selected element without giant empty margins.
 */
function findAlphaBoundsAcrossFrames(
  framesCanvases: HTMLCanvasElement[],
  srcW: number,
  srcH: number
): { sx: number; sy: number; sw: number; sh: number } | null {
  let minX = srcW;
  let minY = srcH;
  let maxX = -1;
  let maxY = -1;

  for (const c of framesCanvases) {
    const ctx = c.getContext('2d', { willReadFrequently: true });
    if (!ctx) continue;
    const data = ctx.getImageData(0, 0, srcW, srcH).data;
    for (let y = 0; y < srcH; y += 2) {
      for (let x = 0; x < srcW; x += 2) {
        const a = data[(y * srcW + x) * 4 + 3];
        if (a > 12) {
          if (x < minX) minX = x;
          if (y < minY) minY = y;
          if (x > maxX) maxX = x;
          if (y > maxY) maxY = y;
        }
      }
    }
  }

  if (maxX < minX || maxY < minY) return null;
  const pad = 6;
  const sx = Math.max(0, minX - pad);
  const sy = Math.max(0, minY - pad);
  const sw = Math.min(srcW - sx, maxX - minX + 1 + pad * 2);
  const sh = Math.min(srcH - sy, maxY - minY + 1 + pad * 2);
  if (sw < 4 || sh < 4) return null;
  return { sx, sy, sw, sh };
}

function buildSingleSequenceOrImageLayer(params: {
  frames: string[];
  width: number;
  height: number;
  x: number;
  y: number;
  name: string;
  placement: 'front' | 'back';
  fps: number;
}): { layer: EditorLayer; seqItem?: SequenceLibraryItem } {
  const uid = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const { frames, width, height, x, y, name, placement } = params;

  if (frames.length <= 1 && frames[0]) {
    return {
      layer: {
        id: `layer-ext-img-${uid}`,
        name,
        type: 'image',
        visible: true,
        imageSrc: frames[0],
        x: Math.round(x),
        y: Math.round(y),
        width: Math.max(12, Math.round(width)),
        height: Math.max(12, Math.round(height)),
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
      },
    };
  }

  const seqId = `ext-seq-${uid}`;
  const seqItem: SequenceLibraryItem = {
    id: seqId,
    name,
    nameAr: name,
    category: 'sparkle',
    frameCount: frames.length,
    previewFrames: frames,
    defaultSize: Math.max(width, height),
  };

  return {
    seqItem,
    layer: {
      id: `layer-ext-seq-${uid}`,
      name,
      type: 'sequence',
      visible: true,
      x: Math.round(x),
      y: Math.round(y),
      width: Math.max(12, Math.round(width)),
      height: Math.max(12, Math.round(height)),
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
        presetId: seqId,
        frameCount: frames.length,
        speed: 1,
        opacity: 100,
        hue: 0,
        brightness: 100,
        playMode: 'loop',
        placement,
        customFrames: frames,
      },
    },
  };
}

function makeLayerPlacementOnTarget(
  cropW: number,
  cropH: number,
  srcW: number,
  srcH: number,
  cropX: number,
  cropY: number,
  targetCanvasW: number,
  targetCanvasH: number,
  autoTrimAndCenter: boolean
): { x: number; y: number; w: number; h: number } {
  if (autoTrimAndCenter) {
    const maxScale = Math.min(1, Math.min((targetCanvasW * 0.85) / cropW, (targetCanvasH * 0.85) / cropH));
    const w = Math.max(16, Math.round(cropW * maxScale));
    const h = Math.max(16, Math.round(cropH * maxScale));
    return {
      w,
      h,
      x: Math.round((targetCanvasW - w) / 2),
      y: Math.round((targetCanvasH - h) / 2),
    };
  }
  const fit = Math.min(targetCanvasW / Math.max(1, srcW), targetCanvasH / Math.max(1, srcH));
  const ox = (targetCanvasW - srcW * fit) / 2;
  const oy = (targetCanvasH - srcH * fit) / 2;
  return {
    w: Math.max(16, Math.round(cropW * fit)),
    h: Math.max(16, Math.round(cropH * fit)),
    x: Math.round(ox + cropX * fit),
    y: Math.round(oy + cropY * fit),
  };
}

async function bakeSvgaSpritesToLayer(params: {
  movie: DecodedSvgaMovie;
  imageElements: Map<string, HTMLImageElement>;
  sprites: DecodedSvgaMovie['sprites'];
  layerName: string;
  targetCanvasW: number;
  targetCanvasH: number;
  placement: 'front' | 'back';
  autoTrimAndCenter: boolean;
  maxFrames: number;
}): Promise<{ layer: EditorLayer; seqItem?: SequenceLibraryItem } | null> {
  const { movie, imageElements, sprites, layerName, targetCanvasW, targetCanvasH, placement, autoTrimAndCenter, maxFrames } = params;
  if (sprites.length === 0) return null;

  const mw = Math.max(1, Math.round(movie.width));
  const mh = Math.max(1, Math.round(movie.height));
  const isAnim = sprites.some((sp) => spriteHasMotion(sp.frames));
  const total = Math.max(1, movie.frames || 1);
  const sampleCount = isAnim ? Math.min(total, maxFrames) : 1;

  // Render full-resolution subset frames first for crisp auto-trim detection
  const rawCanvases: HTMLCanvasElement[] = [];
  const scaleForWork = Math.min(1, 560 / Math.max(mw, mh));
  const workW = Math.max(1, Math.round(mw * scaleForWork));
  const workH = Math.max(1, Math.round(mh * scaleForWork));

  const fullCanvas = document.createElement('canvas');
  fullCanvas.width = mw;
  fullCanvas.height = mh;
  const fCtx = fullCanvas.getContext('2d');
  if (!fCtx) return null;

  for (let i = 0; i < sampleCount; i++) {
    const fi = sampleCount === 1 ? 0 : Math.min(total - 1, Math.round((i / (sampleCount - 1)) * (total - 1)));
    // For static sprites, pick first visible frame instead of frame 0 if frame 0 is transparent
    const safeFi =
      sampleCount === 1
        ? (() => {
            for (let k = 0; k < total; k++) {
              if (sprites.some((s) => (s.frames[k]?.alpha ?? 0) > 0.01)) return k;
            }
            return 0;
          })()
        : fi;

    renderDecodedSvgaFrame(fCtx, { ...movie, sprites }, safeFi, imageElements);
    const wc = document.createElement('canvas');
    wc.width = workW;
    wc.height = workH;
    const wCtx = wc.getContext('2d');
    if (wCtx) wCtx.drawImage(fullCanvas, 0, 0, workW, workH);
    rawCanvases.push(wc);
  }

  const bounds = autoTrimAndCenter ? findAlphaBoundsAcrossFrames(rawCanvases, workW, workH) : null;
  const cropX = bounds ? bounds.sx : 0;
  const cropY = bounds ? bounds.sy : 0;
  const cropW = bounds ? bounds.sw : workW;
  const cropH = bounds ? bounds.sh : workH;

  const outCanvas = document.createElement('canvas');
  outCanvas.width = cropW;
  outCanvas.height = cropH;
  const oCtx = outCanvas.getContext('2d');
  if (!oCtx) return null;

  const frames: string[] = [];
  for (const wc of rawCanvases) {
    oCtx.clearRect(0, 0, cropW, cropH);
    oCtx.drawImage(wc, cropX, cropY, cropW, cropH, 0, 0, cropW, cropH);
    frames.push(outCanvas.toDataURL('image/png'));
  }

  const pos = makeLayerPlacementOnTarget(
    cropW,
    cropH,
    workW,
    workH,
    cropX,
    cropY,
    targetCanvasW,
    targetCanvasH,
    autoTrimAndCenter
  );

  return buildSingleSequenceOrImageLayer({
    frames,
    width: pos.w,
    height: pos.h,
    x: pos.x,
    y: pos.y,
    name: layerName,
    placement,
    fps: movie.fps || 24,
  });
}

/**
 * Exports the user's chosen layer(s) from the side-by-side source file directly into EditorLayer objects
 * ready to insert into the active main project (either merged into ONE single layer, or as separate layers).
 */
export async function exportSelectedSourceLayers(params: {
  source: ParsedSourceFile;
  selectedIds: string[];
  mode: 'merged_single' | 'separate';
  placement: 'front' | 'back';
  autoTrimAndCenter: boolean;
  targetCanvasW: number;
  targetCanvasH: number;
  locale: Locale;
  customLayerName?: string;
}): Promise<ExtractLayersResult> {
  const {
    source,
    selectedIds,
    mode,
    placement,
    autoTrimAndCenter,
    targetCanvasW,
    targetCanvasH,
    locale,
    customLayerName,
  } = params;

  const idSet = new Set(selectedIds);
  const outLayers: EditorLayer[] = [];
  const newSeqItems: SequenceLibraryItem[] = [];

  // 1. SVGA source file
  if (source.kind === 'svga' && source.svgaMovie && source.svgaImageElements) {
    const chosenIndices = source.entries
      .filter((e) => idSet.has(e.id) && typeof e.spriteIndex === 'number')
      .map((e) => e.spriteIndex!)
      .sort((a, b) => a - b); // Keep authentic bottom-to-top render order!

    if (chosenIndices.length === 0) {
      return { frontLayers: [], backLayers: [], newSequenceItems: [], mode, count: 0 };
    }

    if (mode === 'merged_single') {
      const sprites = chosenIndices.map((idx) => source.svgaMovie!.sprites[idx]).filter(Boolean);
      const name =
        customLayerName?.trim() ||
        (chosenIndices.length === 1
          ? source.entries.find((e) => e.spriteIndex === chosenIndices[0])?.name || source.baseName
          : `${source.baseName} (${chosenIndices.length} ${locale === 'ar' ? 'طبقات مدمجة' : 'merged'})`);
      const res = await bakeSvgaSpritesToLayer({
        movie: source.svgaMovie,
        imageElements: source.svgaImageElements,
        sprites,
        layerName: name,
        targetCanvasW,
        targetCanvasH,
        placement,
        autoTrimAndCenter,
        maxFrames: 36,
      });
      if (res) {
        outLayers.push(res.layer);
        if (res.seqItem) newSeqItems.push(res.seqItem);
      }
    } else {
      // Separate layers: reverse back to front-first for studio layers array
      for (const idx of [...chosenIndices].reverse()) {
        const sp = source.svgaMovie.sprites[idx];
        const entry = source.entries.find((e) => e.spriteIndex === idx);
        if (!sp) continue;
        const res = await bakeSvgaSpritesToLayer({
          movie: source.svgaMovie,
          imageElements: source.svgaImageElements,
          sprites: [sp],
          layerName: entry?.name || `${source.baseName} ${idx + 1}`,
          targetCanvasW,
          targetCanvasH,
          placement,
          autoTrimAndCenter,
          maxFrames: 28,
        });
        if (res) {
          outLayers.push(res.layer);
          if (res.seqItem) newSeqItems.push(res.seqItem);
        }
      }
    }
  }

  // 2. Saved Project JSON source file
  else if (source.kind === 'project' && source.projectLayers && source.projectImageCache) {
    const chosen = source.projectLayers.filter((l) => idSet.has(`proj-${l.id}`));
    if (chosen.length === 0) {
      return { frontLayers: [], backLayers: [], newSequenceItems: [], mode, count: 0 };
    }

    if (mode === 'merged_single' && chosen.length > 1) {
      const sampleCount = chosen.some(projectLayerHasMotion) ? 24 : 1;
      const scaleForWork = Math.min(1, 520 / Math.max(source.width, source.height));
      const workW = Math.max(1, Math.round(source.width * scaleForWork));
      const workH = Math.max(1, Math.round(source.height * scaleForWork));

      const rawCanvases: HTMLCanvasElement[] = [];
      const fullCanvas = document.createElement('canvas');
      fullCanvas.width = source.width;
      fullCanvas.height = source.height;
      const fCtx = fullCanvas.getContext('2d');
      if (fCtx) {
        for (let i = 0; i < sampleCount; i++) {
          const t = sampleCount === 1 ? 0 : (i / sampleCount) * source.durationSec;
          renderComposition(fCtx, {
            layers: chosen.map((l) => ({ ...l, visible: true })),
            canvasWidth: source.width,
            canvasHeight: source.height,
            timeSec: t,
            durationSec: source.durationSec,
            selectedLayerId: null,
            showOverlays: false,
            isDrawingPath: false,
            isPickingAnchor: false,
            isPickingLight: false,
            imageCache: source.projectImageCache,
            sequenceLibrary: source.projectSequenceLibrary ?? [],
          });
          const wc = document.createElement('canvas');
          wc.width = workW;
          wc.height = workH;
          wc.getContext('2d')?.drawImage(fullCanvas, 0, 0, workW, workH);
          rawCanvases.push(wc);
        }

        const bounds = autoTrimAndCenter ? findAlphaBoundsAcrossFrames(rawCanvases, workW, workH) : null;
        const cx = bounds ? bounds.sx : 0;
        const cy = bounds ? bounds.sy : 0;
        const cw = bounds ? bounds.sw : workW;
        const ch = bounds ? bounds.sh : workH;
        const outC = document.createElement('canvas');
        outC.width = cw;
        outC.height = ch;
        const oCtx = outC.getContext('2d');
        const frames = rawCanvases.map((wc) => {
          oCtx?.clearRect(0, 0, cw, ch);
          oCtx?.drawImage(wc, cx, cy, cw, ch, 0, 0, cw, ch);
          return outC.toDataURL('image/png');
        });
        const pos = makeLayerPlacementOnTarget(cw, ch, workW, workH, cx, cy, targetCanvasW, targetCanvasH, autoTrimAndCenter);
        const name = customLayerName?.trim() || `${source.baseName} (${chosen.length} ${locale === 'ar' ? 'مدمجة' : 'merged'})`;
        const built = buildSingleSequenceOrImageLayer({
          frames,
          width: pos.w,
          height: pos.h,
          x: pos.x,
          y: pos.y,
          name,
          placement,
          fps: source.fps,
        });
        outLayers.push(built.layer);
        if (built.seqItem) newSeqItems.push(built.seqItem);
      }
    } else {
      // Single layer OR separate mode: preserve FULL native EditorLayer effects, skeleton, particles, etc.!
      const scaled = resizeLayersForCanvas(
        chosen.map((l) => structuredClone(l)),
        source.width,
        source.height,
        targetCanvasW,
        targetCanvasH,
        true
      );
      const idMap = new Map<string, string>();
      const stamp = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
      scaled.forEach((l, i) => {
        idMap.set(l.id, `layer-imp-${stamp}-${i}`);
      });

      const cloned = scaled.map((l) => ({
        ...l,
        id: idMap.get(l.id)!,
        parentId: l.parentId && idMap.has(l.parentId) ? idMap.get(l.parentId)! : null,
        visible: true,
        name: chosen.length === 1 && customLayerName?.trim() ? customLayerName.trim() : l.name,
      }));
      outLayers.push(...cloned);

      // Carry over referenced sequence presets
      const neededPresets = new Set(
        cloned.map((l) => l.sequence?.presetId).filter((id): id is string => Boolean(id))
      );
      (source.projectSequenceLibrary ?? []).forEach((s) => {
        if (neededPresets.has(s.id)) newSeqItems.push(s);
      });
    }
  }

  // 3. Frame sequence (SVG SMIL/CSS, Lottie, GIF/WebP, PNG)
  else if (source.kind === 'frames' && source.decodedFrames && source.decodedFrames.length > 0) {
    const pos = makeLayerPlacementOnTarget(
      source.width,
      source.height,
      source.width,
      source.height,
      0,
      0,
      targetCanvasW,
      targetCanvasH,
      autoTrimAndCenter
    );
    const built = buildSingleSequenceOrImageLayer({
      frames: source.decodedFrames,
      width: pos.w,
      height: pos.h,
      x: pos.x,
      y: pos.y,
      name: customLayerName?.trim() || source.baseName,
      placement,
      fps: source.fps,
    });
    outLayers.push(built.layer);
    if (built.seqItem) newSeqItems.push(built.seqItem);
  }

  return {
    frontLayers: placement === 'front' ? outLayers : [],
    backLayers: placement === 'back' ? outLayers : [],
    newSequenceItems: newSeqItems,
    mode,
    count: outLayers.length,
  };
}
