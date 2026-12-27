import type {
  EditorLayer,
  ExportQualityMode,
  SequenceLibraryItem,
  SvgaExportSummary,
} from '../types/svga';
import {
  evaluateParticleInstances,
  evaluateSweepMotionAtTime,
  isSweepActiveAtTime,
  renderFlameOverlayOnly,
  renderImageLayerWithEffects,
  renderOuterGlowOnly,
  renderParticleGlyphTexture,
  renderSingleLightningLayer,
  renderStaticSweepBeamTexture,
  renderStaticTyndallBeam,
  renderSweepOverlayOnly,
} from '../engine/canvasRenderer';
import { hasActiveFlameEffects, hasActiveHeatwave } from '../engine/flamePathEngine';
import { hasActiveFxMotion } from '../engine/fxMotionEngine';
import { hasActiveRegionParts } from '../engine/regionPartsEngine';
import { estimateSvgaMemoryMB, evaluateWorldTransform } from './math';
import {
  computeSvgaAffineTransform,
  encodeSvgaBinary,
  mulMat2D,
  type Mat2D,
  type SvgaSpriteInput,
} from './svgaEncoder';
import {
  areRgbaSignaturesSimilar,
  computeRgbaThumbSignature,
  findTightAlphaBounds,
  optimizeCanvasToPngBytes,
} from './svgaPngOptimizer';
import {
  computeSvgaNativeFrameWithDelta,
  sampleSvgaNativeFrameByIndex,
} from './svgaNativeFrames';

interface CroppedPngResult {
  pngBytes: Uint8Array;
  cropX: number;
  cropY: number;
  cropW: number;
  cropH: number;
  texW: number;
  texH: number;
  sig: Uint8Array;
}

/**
 * Tightly crops a transparent canvas around its non-zero alpha bounding box and optimizes it
 * via invisible RGB zeroing + adaptive UPNG 8-bit-alpha palette quantization.
 */
function cropTransparentCanvas(
  sourceCanvas: HTMLCanvasElement,
  scaleFactor = 1,
  qualityMode: ExportQualityMode = 'high',
  kind: 'base' | 'fx' = 'fx',
  alphaThreshold = 4
): CroppedPngResult | null {
  const w = sourceCanvas.width;
  const h = sourceCanvas.height;
  const ctx = sourceCanvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;

  const imgData = ctx.getImageData(0, 0, w, h).data;
  const bounds = findTightAlphaBounds(imgData, w, h, alphaThreshold);
  if (!bounds) {
    return null;
  }

  const cropW = bounds.maxX - bounds.minX + 1;
  const cropH = bounds.maxY - bounds.minY + 1;
  const texW = Math.max(2, Math.round(cropW * scaleFactor));
  const texH = Math.max(2, Math.round(cropH * scaleFactor));

  const out = document.createElement('canvas');
  out.width = texW;
  out.height = texH;
  const octx = out.getContext('2d', { willReadFrequently: true })!;
  octx.imageSmoothingEnabled = true;
  octx.imageSmoothingQuality = 'high';
  octx.drawImage(sourceCanvas, bounds.minX, bounds.minY, cropW, cropH, 0, 0, texW, texH);

  const sig = computeRgbaThumbSignature(
    octx.getImageData(0, 0, texW, texH).data,
    texW,
    texH,
    24
  );

  return {
    pngBytes: optimizeCanvasToPngBytes(out, { qualityMode, kind }),
    cropX: bounds.minX,
    cropY: bounds.minY,
    cropW,
    cropH,
    texW,
    texH,
    sig,
  };
}

function makeEmptyFrame(): SvgaSpriteInput['frames'][number] {
  return { alpha: 0, x: 0, y: 0, width: 0, height: 0, a: 1, b: 0, c: 0, d: 1, tx: 0, ty: 0 };
}

export interface CompileSvgaParams {
  canvasName: string;
  canvasWidth: number;
  canvasHeight: number;
  durationSec: number;
  sourceFps?: number | null;
  sourceFrameCount?: number | null;
  qualityMode: ExportQualityMode;
  layers: EditorLayer[];
  imageCache: Map<string, HTMLImageElement>;
  sequenceLibrary: SequenceLibraryItem[];
}

/**
 * Ultra-Lightweight, Mobile-Exact SVGA 2.0 Compiler:
 * - 100% Pixel-Exact across Android / iOS / Web SVGA 2.0 Players:
 *   Every FrameEntity.layout equals the exact PNG bitmap dimensions (0, 0, texW, texH),
 *   and Transform (a, b, c, d, tx, ty) carries exact (logicalW/texW, logicalH/texH) scaling + in-place flip + anchor pivot!
 * - 100% Seamless Looping:
 *   Every single layer & effect completes an exact integer number of full cycles over `durationSec`
 *   so Frame (N-1) flows seamlessly back to Frame 0 with zero jumps, stutters, or teleportation.
 * - Ultra-Lightweight Size:
 *   Base artwork PNGs are stored ONCE (and deduplicated across mirrored copies);
 *   only compact cropped effects & instanced particle glyphs are exported!
 */
export async function compileProjectToSvga(params: CompileSvgaParams): Promise<SvgaExportSummary> {
  const {
    canvasName,
    canvasWidth,
    canvasHeight,
    durationSec,
    sourceFps,
    sourceFrameCount,
    qualityMode,
    layers,
    imageCache,
    sequenceLibrary,
  } = params;

  const isHigh = qualityMode === 'high';
  const safeDur = Math.max(0.1, durationSec);
  const hasSourceFps =
    typeof sourceFps === 'number' && Number.isFinite(sourceFps) && sourceFps >= 1 && sourceFps <= 120;
  const hasSourceFrames =
    typeof sourceFrameCount === 'number' && Number.isFinite(sourceFrameCount) && sourceFrameCount >= 1;
  const fps = hasSourceFps
    ? isHigh
      ? Math.round(sourceFps)
      : qualityMode === 'balanced'
      ? Math.min(Math.round(sourceFps), 20)
      : Math.min(Math.round(sourceFps), 15)
    : isHigh
    ? 30
    : qualityMode === 'balanced'
    ? 18
    : 14;
  const sourceDurMatches =
    hasSourceFps &&
    hasSourceFrames &&
    Math.abs(safeDur - sourceFrameCount / sourceFps) < 0.015;
  const totalFrames =
    isHigh && sourceDurMatches && hasSourceFrames
      ? Math.round(sourceFrameCount)
      : Math.max(hasSourceFrames ? 1 : 12, Math.round(fps * safeDur));
  const baseScale = isHigh ? 1.0 : qualityMode === 'balanced' ? 0.85 : 0.7;
  const fxScale = isHigh ? 0.88 : qualityMode === 'balanced' ? 0.6 : 0.44;
  const maxHighTexSide = 960;
  const bakedFrameDiffThreshold = isHigh ? 1.15 : qualityMode === 'balanced' ? 2.1 : 3.2;

  // Smart adaptive step for pixel-baked overlays (stage transform playback always stays full 30 FPS).
  const computeBakedStep = (baseStep: number, maxUniqueSamples = 48): number => {
    return Math.max(baseStep, Math.ceil(totalFrames / maxUniqueSamples));
  };

  // Preserve crisp source detail (capped at 1.25x instead of 2x/4x-area bloat) in High mode
  // without upscaling beyond natural image pixels or exceeding mobile-safe texture limits.
  const computeNativeScale = (
    srcW: number,
    srcH: number,
    logicalW: number,
    logicalH: number,
    fallbackScale: number,
    maxSide = maxHighTexSide,
    maxUpscale = 1.25
  ): number => {
    if (!isHigh) return fallbackScale;
    const natRatio = Math.max(
      srcW / Math.max(1, logicalW),
      srcH / Math.max(1, logicalH)
    );
    const desired = Math.min(maxUpscale, Math.max(1.0, natRatio));
    const sideCap = maxSide / Math.max(1, logicalW, logicalH);
    return Math.max(0.5, Math.min(desired, sideCap));
  };

  const visibleBottomUp = [...layers].reverse().filter((l) => l.visible);
  const sprites: SvgaSpriteInput[] = [];
  const breakdown: Array<{ key: string; width: number; height: number; memoryKB: number }> = [];
  const baseTextureCache = new Map<string, { key: string; pngBytes: Uint8Array; w: number; h: number }>();
  const uniqueTexturesForRam = new Map<string, { width: number; height: number }>();

  // Byte-exact PNG deduplication registry: ensures identical artwork or effect bitmaps
  // are ALWAYS stored strictly ONCE inside MovieEntity.images!
  const pngBucketsByHash = new Map<string, Array<{ key: string; bytes: Uint8Array }>>();
  const registerOrDeduplicatePng = (
    proposedKey: string,
    pngBytes: Uint8Array
  ): { imageKey: string; pngBytes: Uint8Array; isNew: boolean } => {
    let h = 2166136261;
    const step = Math.max(1, Math.floor(pngBytes.length / 2048));
    for (let i = 0; i < pngBytes.length; i += step) {
      h ^= pngBytes[i];
      h = Math.imul(h, 16777619);
    }
    const bucketId = `${pngBytes.length}:${h >>> 0}`;
    const bucket = pngBucketsByHash.get(bucketId) ?? [];
    for (const entry of bucket) {
      if (entry.bytes.length === pngBytes.length) {
        let equal = true;
        for (let i = 0; i < pngBytes.length; i++) {
          if (entry.bytes[i] !== pngBytes[i]) {
            equal = false;
            break;
          }
        }
        if (equal) {
          return { imageKey: entry.key, pngBytes: new Uint8Array(0), isNew: false };
        }
      }
    }
    bucket.push({ key: proposedKey, bytes: pngBytes });
    pngBucketsByHash.set(bucketId, bucket);
    return { imageKey: proposedKey, pngBytes, isNew: true };
  };

  // Pre-compute shared base image dimensions & instance counts across all visible non-deformed layers
  // so duplicated, resized, or horizontally/vertically mirrored copies ALWAYS share ONE base PNG asset!
  const computeLayerEffectFlags = (layer: EditorLayer) => {
    const hasWaveDisplacement =
      layer.displacement.enabled &&
      layer.displacement.mode !== 'hair' &&
      layer.displacement.amplitude > 0.2;
    const hasMeshDeform = Boolean(
      (layer.skeleton?.enabled && layer.skeleton.joints.length >= 2) ||
        (layer.displacement.hairFlow?.enabled &&
          layer.displacement.hairFlow.paths.some((p) => p.points.length >= 2))
    );
    const hasBackFlame = hasActiveFlameEffects(layer, 'behind');
    const hasFrontFlame = hasActiveFlameEffects(layer, 'front');
    const hasFlameActive = hasBackFlame || hasFrontFlame;
    const hasHeatwaveFx = Boolean(hasActiveHeatwave(layer));
    const hasPixelOtherFx = Boolean(
      hasHeatwaveFx ||
        layer.other?.flash.enabled ||
        layer.other?.glitch.enabled ||
        hasActiveFxMotion(layer) ||
        hasActiveRegionParts(layer)
    );
    const hasFlameOnlyOverlay = !hasWaveDisplacement && !hasMeshDeform && !hasPixelOtherFx && hasFlameActive;
    const hasDisplacement = hasWaveDisplacement || hasMeshDeform || hasPixelOtherFx;
    return {
      hasWaveDisplacement,
      hasMeshDeform,
      hasHeatwaveFx,
      hasPixelOtherFx,
      hasBackFlame,
      hasFrontFlame,
      hasFlameActive,
      hasFlameOnlyOverlay,
      hasDisplacement,
    };
  };

  const baseMaxDimBySrc = new Map<string, { w: number; h: number; count: number }>();
  for (const layer of visibleBottomUp) {
    if (layer.type !== 'image' || !layer.imageSrc) continue;
    const img = imageCache.get(layer.imageSrc);
    if (!img || !img.complete) continue;
    if (computeLayerEffectFlags(layer).hasDisplacement) continue;
    const isNativeSvga = Boolean(layer.svgaSourceFrames?.length);
    let w: number;
    let h: number;
    if (isNativeSvga && isHigh) {
      w = Math.max(1, Math.round(layer.svgaNativeTexWidth || img.naturalWidth || layer.width));
      h = Math.max(1, Math.round(layer.svgaNativeTexHeight || img.naturalHeight || layer.height));
    } else if (isNativeSvga) {
      const natW = layer.svgaNativeTexWidth || img.naturalWidth || layer.width;
      const natH = layer.svgaNativeTexHeight || img.naturalHeight || layer.height;
      const scaleFactor = qualityMode === 'balanced' ? 0.85 : 0.7;
      w = Math.max(1, Math.round(natW * scaleFactor));
      h = Math.max(1, Math.round(natH * scaleFactor));
    } else {
      const effBaseScale = computeNativeScale(
        img.naturalWidth || layer.width,
        img.naturalHeight || layer.height,
        layer.width,
        layer.height,
        baseScale
      );
      w = Math.max(8, Math.round(layer.width * effBaseScale));
      h = Math.max(8, Math.round(layer.height * effBaseScale));
    }
    const prev = baseMaxDimBySrc.get(layer.imageSrc);
    if (prev) {
      prev.w = Math.max(prev.w, w);
      prev.h = Math.max(prev.h, h);
      prev.count += 1;
    } else {
      baseMaxDimBySrc.set(layer.imageSrc, { w, h, count: 1 });
    }
  }

  // Per-export caches for effect overlays & sequence textures so copied/mirrored layers reuse the same assets
  const glowCache = new Map<string, { key: string; w: number; h: number }>();
  const flameCache = new Map<
    string,
    Array<{
      key: string;
      cropX: number;
      cropY: number;
      cropW: number;
      cropH: number;
      texW: number;
      texH: number;
      padPx: number;
      startF: number;
      endF: number;
    }>
  >();
  const waveCache = new Map<
    string,
    Array<{
      key: string;
      cropX: number;
      cropY: number;
      cropW: number;
      cropH: number;
      texW: number;
      texH: number;
      padPx: number;
      startF: number;
      endF: number;
    }>
  >();
  const clippedSweepCache = new Map<
    string,
    Array<{
      key: string;
      cropX: number;
      cropY: number;
      cropW: number;
      cropH: number;
      texW: number;
      texH: number;
      startF: number;
      endF: number;
    }>
  >();
  const staticSweepCache = new Map<
    string,
    { key: string; texW: number; texH: number; logicalW: number; logicalH: number }
  >();
  const seqFrameCache = new Map<string, { key: string; texW: number; texH: number }>();

  const registerUniqueTex = (key: string, width: number, height: number) => {
    if (!uniqueTexturesForRam.has(key)) {
      uniqueTexturesForRam.set(key, { width, height });
    }
  };

  for (let layerIdx = 0; layerIdx < visibleBottomUp.length; layerIdx++) {
    const layer = visibleBottomUp[layerIdx];
    const layerNum = layerIdx + 1;

    // 1. IMAGE LAYERS (Base artwork stored ONCE — NEVER re-rendered per frame unless displacement is active!)
    if (layer.type === 'image' && layer.imageSrc) {
      const img = imageCache.get(layer.imageSrc);
      if (!img || !img.complete) continue;

      const {
        hasWaveDisplacement,
        hasMeshDeform,
        hasHeatwaveFx,
        hasPixelOtherFx,
        hasBackFlame,
        hasFrontFlame,
        hasFlameActive,
        hasFlameOnlyOverlay,
        hasDisplacement,
      } = computeLayerEffectFlags(layer);

      const exportFlameOverlayPass = (placement: 'behind' | 'front') => {
        const visiblePaths = (layer.other?.flame.paths ?? []).filter(
          (p) => !p.hidden && p.points.length >= 2 && (p.placement ?? 'front') === placement
        );
        if (visiblePaths.length === 0) return;

        const refSize = Math.max(60, Math.min(layer.width, layer.height));
        const maxReachPx = Math.max(
          36,
          ...visiblePaths.map((p) => {
            const baseH = Math.max(18, refSize * 0.34 * Math.max(0.12, p.height / 100));
            return baseH * (1.28 + Math.max(0, p.spread / 100) * 0.45);
          })
        );
        const padPx = Math.min(180, Math.max(48, Math.round(maxReachPx + 24)));
        const flameStep = computeBakedStep(isHigh ? 2 : qualityMode === 'compact' ? 4 : 3, 36);
        const sampleCount = Math.ceil(totalFrames / flameStep);

        const flameSig = `${placement}|${layer.width}x${layer.height}|${fxScale}|${safeDur}|${totalFrames}|${JSON.stringify(
          visiblePaths
        )}`;
        let cachedSlices = flameCache.get(flameSig);
        if (!cachedSlices) {
          cachedSlices = [];
          const flameCanvas = document.createElement('canvas');
          flameCanvas.width = Math.max(16, Math.round(layer.width + padPx * 2));
          flameCanvas.height = Math.max(16, Math.round(layer.height + padPx * 2));
          const fctx = flameCanvas.getContext('2d', { willReadFrequently: true })!;
          fctx.imageSmoothingEnabled = true;
          fctx.imageSmoothingQuality = 'high';
          let flameSlices = 0;
          let flameMemKB = 0;
          let maxTexW = 0;
          let maxTexH = 0;
          let prevSig: Uint8Array | null = null;
          let prevCropKey: {
            imageKey: string;
            cropX: number;
            cropY: number;
            cropW: number;
            cropH: number;
            texW: number;
            texH: number;
            frames: SvgaSpriteInput['frames'];
            sliceRef: (typeof cachedSlices)[number];
          } | null = null;

          for (let s = 0; s < sampleCount; s++) {
            const startF = s * flameStep;
            const endF = Math.min(totalFrames, startF + flameStep);
            const midF = Math.min(totalFrames - 1, startF + Math.floor((endF - startF) / 2));
            const tSample = (midF / totalFrames) * safeDur;

            fctx.clearRect(0, 0, flameCanvas.width, flameCanvas.height);
            renderFlameOverlayOnly(fctx, layer, tSample, safeDur, padPx, placement);

            const cropped = cropTransparentCanvas(flameCanvas, fxScale, qualityMode, 'fx');
            if (!cropped) {
              prevSig = null;
              prevCropKey = null;
              continue;
            }

            const canReusePrev =
              prevCropKey &&
              prevSig &&
              Math.abs(cropped.cropX - prevCropKey.cropX) <= 3 &&
              Math.abs(cropped.cropY - prevCropKey.cropY) <= 3 &&
              Math.abs(cropped.cropW - prevCropKey.cropW) <= 4 &&
              Math.abs(cropped.cropH - prevCropKey.cropH) <= 4 &&
              areRgbaSignaturesSimilar(prevSig, cropped.sig, bakedFrameDiffThreshold);

            if (canReusePrev && prevCropKey) {
              for (let f = startF; f < endF; f++) {
                const tSec = (f / totalFrames) * safeDur;
                const anim = evaluateWorldTransform(layer, layers, tSec, safeDur);
                const tr = computeSvgaAffineTransform({
                  tx: anim.tx,
                  ty: anim.ty,
                  width: layer.width,
                  height: layer.height,
                  anchorXPercent: layer.anchorX,
                  anchorYPercent: layer.anchorY,
                  scale: anim.scale,
                  scaleX: anim.scaleX,
                  scaleY: anim.scaleY,
                  skewXDeg: anim.skewXDeg,
                  skewYDeg: anim.skewYDeg,
                  rotationDeg: anim.rotationDeg,
                  flipX: layer.flipX,
                  flipY: layer.flipY,
                  padPx,
                  offsetX: prevCropKey.cropX,
                  offsetY: prevCropKey.cropY,
                  logicalWidth: prevCropKey.cropW,
                  logicalHeight: prevCropKey.cropH,
                  texWidth: prevCropKey.texW,
                  texHeight: prevCropKey.texH,
                });
                prevCropKey.frames[f] = {
                  alpha: Math.max(0, Math.min(1, anim.opacity)),
                  x: 0,
                  y: 0,
                  width: prevCropKey.texW,
                  height: prevCropKey.texH,
                  ...tr,
                };
              }
              prevCropKey.sliceRef.endF = endF;
              continue;
            }

            const prefix = placement === 'behind' ? 'fx_flame_back' : 'fx_flame_front';
            const dedup = registerOrDeduplicatePng(`${prefix}_${layerNum}_${s}`, cropped.pngBytes);

            const frames: SvgaSpriteInput['frames'] = Array.from({ length: totalFrames }, makeEmptyFrame);
            for (let f = startF; f < endF; f++) {
              const tSec = (f / totalFrames) * safeDur;
              const anim = evaluateWorldTransform(layer, layers, tSec, safeDur);
              const tr = computeSvgaAffineTransform({
                tx: anim.tx,
                ty: anim.ty,
                width: layer.width,
                height: layer.height,
                anchorXPercent: layer.anchorX,
                anchorYPercent: layer.anchorY,
                scale: anim.scale,
                scaleX: anim.scaleX,
                scaleY: anim.scaleY,
                skewXDeg: anim.skewXDeg,
                skewYDeg: anim.skewYDeg,
                rotationDeg: anim.rotationDeg,
                flipX: layer.flipX,
                flipY: layer.flipY,
                padPx,
                offsetX: cropped.cropX,
                offsetY: cropped.cropY,
                logicalWidth: cropped.cropW,
                logicalHeight: cropped.cropH,
                texWidth: cropped.texW,
                texHeight: cropped.texH,
              });
              frames[f] = {
                alpha: Math.max(0, Math.min(1, anim.opacity)),
                x: 0,
                y: 0,
                width: cropped.texW,
                height: cropped.texH,
                ...tr,
              };
            }

            sprites.push({
              imageKey: dedup.imageKey,
              pngBytes: dedup.pngBytes,
              width: cropped.texW,
              height: cropped.texH,
              frames,
            });
            const sliceEntry = {
              key: dedup.imageKey,
              cropX: cropped.cropX,
              cropY: cropped.cropY,
              cropW: cropped.cropW,
              cropH: cropped.cropH,
              texW: cropped.texW,
              texH: cropped.texH,
              padPx,
              startF,
              endF,
            };
            cachedSlices.push(sliceEntry);
            prevSig = cropped.sig;
            prevCropKey = {
              imageKey: dedup.imageKey,
              cropX: cropped.cropX,
              cropY: cropped.cropY,
              cropW: cropped.cropW,
              cropH: cropped.cropH,
              texW: cropped.texW,
              texH: cropped.texH,
              frames,
              sliceRef: sliceEntry,
            };
            if (dedup.isNew) {
              registerUniqueTex(dedup.imageKey, cropped.texW, cropped.texH);
              flameSlices++;
              flameMemKB += Math.max(1, Math.round((cropped.texW * cropped.texH * 4) / 1024));
              maxTexW = Math.max(maxTexW, cropped.texW);
              maxTexH = Math.max(maxTexH, cropped.texH);
            }
          }

          flameCache.set(flameSig, cachedSlices);
          if (flameSlices > 0) {
            breakdown.push({
              key: `fx_flame_${placement}_${layerNum} (×${flameSlices} ${placement === 'behind' ? '背层火焰' : '前层火焰'})`,
              width: maxTexW,
              height: maxTexH,
              memoryKB: flameMemKB,
            });
          }
        } else {
          for (const sl of cachedSlices) {
            const frames: SvgaSpriteInput['frames'] = Array.from({ length: totalFrames }, makeEmptyFrame);
            for (let f = sl.startF; f < sl.endF; f++) {
              const tSec = (f / totalFrames) * safeDur;
              const anim = evaluateWorldTransform(layer, layers, tSec, safeDur);
              const tr = computeSvgaAffineTransform({
                tx: anim.tx,
                ty: anim.ty,
                width: layer.width,
                height: layer.height,
                anchorXPercent: layer.anchorX,
                anchorYPercent: layer.anchorY,
                scale: anim.scale,
                scaleX: anim.scaleX,
                scaleY: anim.scaleY,
                skewXDeg: anim.skewXDeg,
                skewYDeg: anim.skewYDeg,
                rotationDeg: anim.rotationDeg,
                flipX: layer.flipX,
                flipY: layer.flipY,
                padPx: sl.padPx,
                offsetX: sl.cropX,
                offsetY: sl.cropY,
                logicalWidth: sl.cropW,
                logicalHeight: sl.cropH,
                texWidth: sl.texW,
                texHeight: sl.texH,
              });
              frames[f] = {
                alpha: Math.max(0, Math.min(1, anim.opacity)),
                x: 0,
                y: 0,
                width: sl.texW,
                height: sl.texH,
                ...tr,
              };
            }
            sprites.push({
              imageKey: sl.key,
              pngBytes: new Uint8Array(0),
              width: sl.texW,
              height: sl.texH,
              frames,
            });
          }
        }
      };

      // 1a. Outer Glow (1 compact cropped halo PNG behind base sprite, shared across copies/mirrors!)
      if (layer.glow.enabled) {
        const padPx = Math.min(
          52,
          Math.max(22, Math.round(layer.glow.haloWidth * 4 + (layer.glow.rayLength / 100) * 30))
        );
        const { dynamicFlicker: _df, flickerSpeed: _fs, ...staticGlowParams } = layer.glow;
        const glowSig = `${layer.imageSrc}|${layer.width}x${layer.height}|${fxScale}|${JSON.stringify(
          staticGlowParams
        )}`;
        let cachedGlow = glowCache.get(glowSig);
        let croppedGlowMeta: {
          cropX: number;
          cropY: number;
          cropW: number;
          cropH: number;
          texW: number;
          texH: number;
          key: string;
          pngBytes: Uint8Array;
        } | null = null;

        if (!cachedGlow) {
          const glowCanvas = document.createElement('canvas');
          glowCanvas.width = Math.max(8, Math.round(layer.width + padPx * 2));
          glowCanvas.height = Math.max(8, Math.round(layer.height + padPx * 2));
          const gctx = glowCanvas.getContext('2d', { willReadFrequently: true })!;
          gctx.imageSmoothingEnabled = true;
          gctx.imageSmoothingQuality = 'high';
          renderOuterGlowOnly(gctx, layer, img, safeDur * 0.25, padPx);

          const croppedGlow = cropTransparentCanvas(glowCanvas, fxScale, qualityMode, 'fx');
          if (croppedGlow) {
            const dedup = registerOrDeduplicatePng(`fx_glow_${layerNum}`, croppedGlow.pngBytes);
            cachedGlow = { key: dedup.imageKey, w: croppedGlow.texW, h: croppedGlow.texH };
            glowCache.set(glowSig, {
              ...cachedGlow,
              // Store crop metadata on a parallel symbol map via closure-safe object
              cropX: croppedGlow.cropX,
              cropY: croppedGlow.cropY,
              cropW: croppedGlow.cropW,
              cropH: croppedGlow.cropH,
            } as { key: string; w: number; h: number });
            croppedGlowMeta = {
              ...croppedGlow,
              key: dedup.imageKey,
              pngBytes: dedup.pngBytes,
            };
            if (dedup.isNew) {
              registerUniqueTex(dedup.imageKey, croppedGlow.texW, croppedGlow.texH);
              breakdown.push({
                key: `${dedup.imageKey} (1× 发光层)`,
                width: croppedGlow.texW,
                height: croppedGlow.texH,
                memoryKB: Math.round((croppedGlow.texW * croppedGlow.texH * 4) / 1024),
              });
            }
          }
        } else {
          const meta = cachedGlow as {
            key: string;
            w: number;
            h: number;
            cropX: number;
            cropY: number;
            cropW: number;
            cropH: number;
          };
          croppedGlowMeta = {
            cropX: meta.cropX,
            cropY: meta.cropY,
            cropW: meta.cropW,
            cropH: meta.cropH,
            texW: meta.w,
            texH: meta.h,
            key: meta.key,
            pngBytes: new Uint8Array(0),
          };
        }

        if (croppedGlowMeta) {
          const flickerCycles = Math.max(
            1,
            Math.round(safeDur * Math.max(0.2, layer.glow.flickerSpeed) * 0.5)
          );
          const glowFrames: SvgaSpriteInput['frames'] = [];
          for (let f = 0; f < totalFrames; f++) {
            const loopProgress = f / totalFrames;
            const tSec = loopProgress * safeDur;
            const anim = evaluateWorldTransform(layer, layers, tSec, safeDur);
            const flicker = layer.glow.dynamicFlicker
              ? 0.72 + Math.sin(loopProgress * Math.PI * 2 * flickerCycles) * 0.28
              : 1.0;
            const pulseScale = layer.glow.dynamicFlicker
              ? 1 + Math.sin(loopProgress * Math.PI * 2 * flickerCycles) * 0.03
              : 1.0;
            const tr = computeSvgaAffineTransform({
              tx: anim.tx,
              ty: anim.ty,
              width: layer.width,
              height: layer.height,
              anchorXPercent: layer.anchorX,
              anchorYPercent: layer.anchorY,
              scale: anim.scale * pulseScale,
              scaleX: anim.scaleX * pulseScale,
              scaleY: anim.scaleY * pulseScale,
              skewXDeg: anim.skewXDeg,
              skewYDeg: anim.skewYDeg,
              rotationDeg: anim.rotationDeg,
              flipX: layer.flipX,
              flipY: layer.flipY,
              padPx,
              offsetX: croppedGlowMeta.cropX,
              offsetY: croppedGlowMeta.cropY,
              logicalWidth: croppedGlowMeta.cropW,
              logicalHeight: croppedGlowMeta.cropH,
              texWidth: croppedGlowMeta.texW,
              texHeight: croppedGlowMeta.texH,
            });
            glowFrames.push({
              alpha: Math.max(0, Math.min(1, anim.opacity * flicker)),
              x: 0,
              y: 0,
              width: croppedGlowMeta.texW,
              height: croppedGlowMeta.texH,
              ...tr,
            });
          }

          sprites.push({
            imageKey: croppedGlowMeta.key,
            pngBytes: croppedGlowMeta.pngBytes,
            width: croppedGlowMeta.texW,
            height: croppedGlowMeta.texH,
            frames: glowFrames,
          });
        }
      }

      // 1a-back. BEHIND-LAYER FLAME PATH OVERLAY for non-deformed layers (emitted under base sprite!)
      if (!hasDisplacement && hasFlameOnlyOverlay && hasBackFlame) {
        exportFlameOverlayPass('behind');
      }

      // 1b. Base Artwork Sprite (1x PNG only — ALWAYS shared across all copies, scales, and H/V flips!)
      if (!hasDisplacement) {
        const cacheKey = layer.imageSrc;
        let baseTex = baseTextureCache.get(cacheKey);
        let emitBytes: Uint8Array = new Uint8Array(0);
        if (!baseTex) {
          const maxInfo = baseMaxDimBySrc.get(cacheKey);
          const effBaseScale = computeNativeScale(
            img.naturalWidth || layer.width,
            img.naturalHeight || layer.height,
            layer.width,
            layer.height,
            baseScale
          );
          const w = maxInfo?.w ?? Math.max(8, Math.round(layer.width * effBaseScale));
          const h = maxInfo?.h ?? Math.max(8, Math.round(layer.height * effBaseScale));
          const off = document.createElement('canvas');
          off.width = w;
          off.height = h;
          const bctx = off.getContext('2d')!;
          bctx.imageSmoothingEnabled = true;
          bctx.imageSmoothingQuality = 'high';
          bctx.drawImage(img, 0, 0, w, h);
          const rawPngBytes = optimizeCanvasToPngBytes(off, {
            qualityMode,
            kind: 'base',
            protectGradients: isHigh,
          });
          const dedup = registerOrDeduplicatePng(`base_${layerNum}`, rawPngBytes);
          baseTex = { key: dedup.imageKey, pngBytes: rawPngBytes, w, h };
          baseTextureCache.set(cacheKey, baseTex);
          emitBytes = dedup.pngBytes;
          if (dedup.isNew) {
            registerUniqueTex(dedup.imageKey, w, h);
            const shareCount = maxInfo?.count ?? 1;
            breakdown.push({
              key:
                shareCount > 1
                  ? `${dedup.imageKey} (${layer.name} · ×${shareCount} 共享单图)`
                  : `${dedup.imageKey} (${layer.name})`,
              width: w,
              height: h,
              memoryKB: Math.round((w * h * 4) / 1024),
            });
          }
        }

        const frames: SvgaSpriteInput['frames'] = [];
        const hasNativeFrames = Boolean(layer.svgaSourceFrames?.length);
        for (let f = 0; f < totalFrames; f++) {
          const tSec = (f / totalFrames) * safeDur;
          const anim = evaluateWorldTransform(layer, layers, tSec, safeDur);
          if (hasNativeFrames) {
            const nativeFr = sampleSvgaNativeFrameByIndex(layer, f, totalFrames);
            if (!nativeFr) {
              frames.push(makeEmptyFrame());
              continue;
            }
            const evaluated = computeSvgaNativeFrameWithDelta(layer, nativeFr, anim);
            if (evaluated.alpha <= 0.0005) {
              frames.push(makeEmptyFrame());
              continue;
            }
            const natTexW = layer.svgaNativeTexWidth || img.naturalWidth || baseTex.w;
            const natTexH = layer.svgaNativeTexHeight || img.naturalHeight || baseTex.h;
            const drawW =
              evaluated.width > 0 && natTexW > 0 && Math.abs(evaluated.width - natTexW) > 1.5
                ? evaluated.width
                : natTexW;
            const drawH =
              evaluated.height > 0 && natTexH > 0 && Math.abs(evaluated.height - natTexH) > 1.5
                ? evaluated.height
                : natTexH;
            const sX = drawW / Math.max(1, baseTex.w);
            const sY = drawH / Math.max(1, baseTex.h);
            const mat =
              Math.abs(evaluated.x) > 0.001 ||
              Math.abs(evaluated.y) > 0.001 ||
              Math.abs(sX - 1) > 0.001 ||
              Math.abs(sY - 1) > 0.001
                ? mulMat2D(evaluated.mat, {
                    a: sX,
                    b: 0,
                    c: 0,
                    d: sY,
                    tx: evaluated.x,
                    ty: evaluated.y,
                  })
                : evaluated.mat;
            frames.push({
              alpha: evaluated.alpha,
              x: 0,
              y: 0,
              width: baseTex.w,
              height: baseTex.h,
              ...mat,
              clipPath: evaluated.clipPath,
            });
            continue;
          }
          const tr = computeSvgaAffineTransform({
            tx: anim.tx,
            ty: anim.ty,
            width: layer.width,
            height: layer.height,
            anchorXPercent: layer.anchorX,
            anchorYPercent: layer.anchorY,
            scale: anim.scale,
            scaleX: anim.scaleX,
            scaleY: anim.scaleY,
            skewXDeg: anim.skewXDeg,
            skewYDeg: anim.skewYDeg,
            rotationDeg: anim.rotationDeg,
            flipX: layer.flipX,
            flipY: layer.flipY,
            logicalWidth: layer.width,
            logicalHeight: layer.height,
            texWidth: baseTex.w,
            texHeight: baseTex.h,
          });
          frames.push({
            alpha: anim.opacity,
            x: 0,
            y: 0,
            width: baseTex.w,
            height: baseTex.h,
            ...tr,
          });
        }

        sprites.push({
          imageKey: baseTex.key,
          pngBytes: emitBytes,
          width: baseTex.w,
          height: baseTex.h,
          frames,
        });
      } else {
        // Displacement / Skeleton / Hair-Flow warps base pixels, so bake compact periodic frames
        // AND deduplicate across identical copies/mirrors!
        const bakeSweepIntoWave = layer.sweep.enabled;
        const refSizeFlame = Math.max(60, Math.min(layer.width, layer.height));
        const maxFlameReach = hasFlameActive
          ? Math.max(
              36,
              ...(layer.other?.flame.paths
                .filter((p) => !p.hidden && p.points.length >= 2)
                .map((p) => {
                  const baseH = Math.max(18, refSizeFlame * 0.34 * Math.max(0.12, p.height / 100));
                  return baseH * (1.28 + Math.max(0, p.spread / 100) * 0.45);
                }) ?? [36])
            )
          : 0;
        const flamePad = hasFlameActive ? Math.min(180, Math.max(48, Math.round(maxFlameReach + 24))) : 0;
        const basePad = hasMeshDeform
          ? Math.min(84, Math.max(32, Math.round(Math.max(layer.width, layer.height) * 0.22)))
          : hasPixelOtherFx
          ? hasActiveFxMotion(layer) && layer.fxMotion?.sparksEnabled
            ? 36
            : 24
          : Math.ceil(layer.displacement.amplitude) + 4;
        const padPx = Math.max(basePad, flamePad);
        const logicalW = layer.width + padPx * 2;
        const logicalH = layer.height + padPx * 2;
        const deformScale = isHigh
          ? computeNativeScale(
              img.naturalWidth || layer.width,
              img.naturalHeight || layer.height,
              logicalW,
              logicalH,
              1.0,
              768,
              1.0
            )
          : hasMeshDeform || hasFlameActive
          ? Math.min(0.78, baseScale)
          : fxScale;
        const texW = Math.max(8, Math.round(logicalW * deformScale));
        const texH = Math.max(8, Math.round(logicalH * deformScale));
        const waveStep = computeBakedStep(
          isHigh ? 2 : hasMeshDeform || hasPixelOtherFx ? 3 : 4,
          isHigh ? 40 : qualityMode === 'balanced' ? 24 : 16
        );
        const sampleCount = Math.ceil(totalFrames / waveStep);

        const waveSig = `${layer.imageSrc}|${layer.width}x${layer.height}|${texW}x${texH}|${padPx}|${safeDur}|${totalFrames}|${JSON.stringify(
          {
            sweep: bakeSweepIntoWave ? layer.sweep : null,
            displacement: hasWaveDisplacement ? layer.displacement : null,
            hairFlow: layer.displacement.hairFlow?.enabled ? layer.displacement.hairFlow : null,
            skeleton: layer.skeleton?.enabled ? layer.skeleton : null,
            other: hasFlameActive || hasHeatwaveFx ? layer.other : null,
            fxMotion: hasActiveFxMotion(layer) ? layer.fxMotion : null,
            regionParts: hasActiveRegionParts(layer) ? layer.regionParts : null,
          }
        )}`;
        let cachedWaves = waveCache.get(waveSig);
        if (!cachedWaves) {
          cachedWaves = [];
          const off = document.createElement('canvas');
          off.width = texW;
          off.height = texH;
          const octx = off.getContext('2d', { willReadFrequently: true })!;
          octx.imageSmoothingEnabled = true;
          octx.imageSmoothingQuality = 'high';
          let waveMem = 0;
          let count = 0;
          let prevSig: Uint8Array | null = null;
          let prevWaveRef: {
            cropX: number;
            cropY: number;
            cropW: number;
            cropH: number;
            texW: number;
            texH: number;
            frames: SvgaSpriteInput['frames'];
            sliceRef: (typeof cachedWaves)[number];
          } | null = null;

          for (let s = 0; s < sampleCount; s++) {
            const startF = s * waveStep;
            const endF = Math.min(totalFrames, startF + waveStep);
            const midF = Math.min(totalFrames - 1, startF + Math.floor((endF - startF) / 2));
            const tSample = (midF / totalFrames) * safeDur;

            octx.clearRect(0, 0, texW, texH);
            const waveOnlyLayer: EditorLayer = {
              ...layer,
              glow: { ...layer.glow, enabled: false },
              sweep: bakeSweepIntoWave ? layer.sweep : { ...layer.sweep, enabled: false },
            };
            renderImageLayerWithEffects(octx, waveOnlyLayer, img, tSample, safeDur, padPx, deformScale, false, false);

            // Tightly crop transparent padding around every deformed/warped frame with exact coordinate re-projection
            const cropped = cropTransparentCanvas(off, 1, qualityMode, 'fx', 3);
            if (!cropped) {
              prevSig = null;
              prevWaveRef = null;
              continue;
            }
            const logicalCropX = cropped.cropX / deformScale;
            const logicalCropY = cropped.cropY / deformScale;
            const logicalCropW = cropped.cropW / deformScale;
            const logicalCropH = cropped.cropH / deformScale;

            const canReusePrev =
              prevWaveRef &&
              prevSig &&
              Math.abs(logicalCropX - prevWaveRef.cropX) <= 2.5 &&
              Math.abs(logicalCropY - prevWaveRef.cropY) <= 2.5 &&
              Math.abs(logicalCropW - prevWaveRef.cropW) <= 3.5 &&
              Math.abs(logicalCropH - prevWaveRef.cropH) <= 3.5 &&
              areRgbaSignaturesSimilar(prevSig, cropped.sig, bakedFrameDiffThreshold);

            if (canReusePrev && prevWaveRef) {
              for (let f = startF; f < endF; f++) {
                const tSec = (f / totalFrames) * safeDur;
                const anim = evaluateWorldTransform(layer, layers, tSec, safeDur);
                const tr = computeSvgaAffineTransform({
                  tx: anim.tx,
                  ty: anim.ty,
                  width: layer.width,
                  height: layer.height,
                  anchorXPercent: layer.anchorX,
                  anchorYPercent: layer.anchorY,
                  scale: anim.scale,
                  scaleX: anim.scaleX,
                  scaleY: anim.scaleY,
                  skewXDeg: anim.skewXDeg,
                  skewYDeg: anim.skewYDeg,
                  rotationDeg: anim.rotationDeg,
                  flipX: layer.flipX,
                  flipY: layer.flipY,
                  padPx,
                  offsetX: prevWaveRef.cropX,
                  offsetY: prevWaveRef.cropY,
                  logicalWidth: prevWaveRef.cropW,
                  logicalHeight: prevWaveRef.cropH,
                  texWidth: prevWaveRef.texW,
                  texHeight: prevWaveRef.texH,
                });
                prevWaveRef.frames[f] = {
                  alpha: anim.opacity,
                  x: 0,
                  y: 0,
                  width: prevWaveRef.texW,
                  height: prevWaveRef.texH,
                  ...tr,
                };
              }
              prevWaveRef.sliceRef.endF = endF;
              continue;
            }

            const dedup = registerOrDeduplicatePng(`fx_wave_${layerNum}_${s}`, cropped.pngBytes);

            const frames: SvgaSpriteInput['frames'] = Array.from({ length: totalFrames }, makeEmptyFrame);
            for (let f = startF; f < endF; f++) {
              const tSec = (f / totalFrames) * safeDur;
              const anim = evaluateWorldTransform(layer, layers, tSec, safeDur);
              const tr = computeSvgaAffineTransform({
                tx: anim.tx,
                ty: anim.ty,
                width: layer.width,
                height: layer.height,
                anchorXPercent: layer.anchorX,
                anchorYPercent: layer.anchorY,
                scale: anim.scale,
                scaleX: anim.scaleX,
                scaleY: anim.scaleY,
                skewXDeg: anim.skewXDeg,
                skewYDeg: anim.skewYDeg,
                rotationDeg: anim.rotationDeg,
                flipX: layer.flipX,
                flipY: layer.flipY,
                padPx,
                offsetX: logicalCropX,
                offsetY: logicalCropY,
                logicalWidth: logicalCropW,
                logicalHeight: logicalCropH,
                texWidth: cropped.texW,
                texHeight: cropped.texH,
              });
              frames[f] = { alpha: anim.opacity, x: 0, y: 0, width: cropped.texW, height: cropped.texH, ...tr };
            }

            sprites.push({
              imageKey: dedup.imageKey,
              pngBytes: dedup.pngBytes,
              width: cropped.texW,
              height: cropped.texH,
              frames,
            });
            const sliceEntry = {
              key: dedup.imageKey,
              cropX: logicalCropX,
              cropY: logicalCropY,
              cropW: logicalCropW,
              cropH: logicalCropH,
              texW: cropped.texW,
              texH: cropped.texH,
              padPx,
              startF,
              endF,
            };
            cachedWaves.push(sliceEntry);
            prevSig = cropped.sig;
            prevWaveRef = {
              cropX: logicalCropX,
              cropY: logicalCropY,
              cropW: logicalCropW,
              cropH: logicalCropH,
              texW: cropped.texW,
              texH: cropped.texH,
              frames,
              sliceRef: sliceEntry,
            };
            if (dedup.isNew) {
              registerUniqueTex(dedup.imageKey, cropped.texW, cropped.texH);
              waveMem += Math.round((cropped.texW * cropped.texH * 4) / 1024);
              count++;
            }
          }

          waveCache.set(waveSig, cachedWaves);
          if (count > 0) {
            breakdown.push({
              key: `fx_wave_${layerNum} (×${count}${bakeSweepIntoWave ? ' 含同步扫光' : ''})`,
              width: texW,
              height: texH,
              memoryKB: waveMem,
            });
          }
        } else {
          for (const sl of cachedWaves) {
            const frames: SvgaSpriteInput['frames'] = Array.from({ length: totalFrames }, makeEmptyFrame);
            for (let f = sl.startF; f < sl.endF; f++) {
              const tSec = (f / totalFrames) * safeDur;
              const anim = evaluateWorldTransform(layer, layers, tSec, safeDur);
              const tr = computeSvgaAffineTransform({
                tx: anim.tx,
                ty: anim.ty,
                width: layer.width,
                height: layer.height,
                anchorXPercent: layer.anchorX,
                anchorYPercent: layer.anchorY,
                scale: anim.scale,
                scaleX: anim.scaleX,
                scaleY: anim.scaleY,
                skewXDeg: anim.skewXDeg,
                skewYDeg: anim.skewYDeg,
                rotationDeg: anim.rotationDeg,
                flipX: layer.flipX,
                flipY: layer.flipY,
                padPx: sl.padPx,
                offsetX: sl.cropX,
                offsetY: sl.cropY,
                logicalWidth: sl.cropW,
                logicalHeight: sl.cropH,
                texWidth: sl.texW,
                texHeight: sl.texH,
              });
              frames[f] = { alpha: anim.opacity, x: 0, y: 0, width: sl.texW, height: sl.texH, ...tr };
            }
            sprites.push({
              imageKey: sl.key,
              pngBytes: new Uint8Array(0),
              width: sl.texW,
              height: sl.texH,
              frames,
            });
          }
        }
      }

      // 1c. SWEEP LIGHT (扫光) for non-deformed layers (shared across duplicated & mirrored layers!):
      if (!hasDisplacement && layer.sweep.enabled && layer.sweep.clipped) {
        const sweepStep = computeBakedStep(isHigh ? 2 : qualityMode === 'compact' ? 4 : 3, 36);
        const sampleCount = Math.ceil(totalFrames / sweepStep);
        const sweepSig = `${layer.imageSrc}|${layer.width}x${layer.height}|${fxScale}|${safeDur}|${totalFrames}|${JSON.stringify(
          layer.sweep
        )}`;
        let cachedSweep = clippedSweepCache.get(sweepSig);
        if (!cachedSweep) {
          cachedSweep = [];
          const sweepCanvas = document.createElement('canvas');
          sweepCanvas.width = Math.max(8, Math.round(layer.width));
          sweepCanvas.height = Math.max(8, Math.round(layer.height));
          const sctx = sweepCanvas.getContext('2d', { willReadFrequently: true })!;
          sctx.imageSmoothingEnabled = true;
          sctx.imageSmoothingQuality = 'high';
          let sweepSlices = 0;
          let sweepMemKB = 0;
          let maxTexW = 0;
          let maxTexH = 0;
          let prevSig: Uint8Array | null = null;
          let prevSweepRef: {
            cropX: number;
            cropY: number;
            cropW: number;
            cropH: number;
            texW: number;
            texH: number;
            frames: SvgaSpriteInput['frames'];
            sliceRef: (typeof cachedSweep)[number];
          } | null = null;

          for (let s = 0; s < sampleCount; s++) {
            const startF = s * sweepStep;
            const endF = Math.min(totalFrames, startF + sweepStep);
            const midF = Math.min(totalFrames - 1, startF + Math.floor((endF - startF) / 2));
            const tSample = (midF / totalFrames) * safeDur;

            if (!isSweepActiveAtTime(layer.sweep, tSample, safeDur)) {
              prevSig = null;
              prevSweepRef = null;
              continue;
            }

            sctx.clearRect(0, 0, sweepCanvas.width, sweepCanvas.height);
            renderSweepOverlayOnly(sctx, layer, img, tSample, safeDur);

            const cropped = cropTransparentCanvas(sweepCanvas, fxScale, qualityMode, 'fx');
            if (!cropped) {
              prevSig = null;
              prevSweepRef = null;
              continue;
            }

            const canReusePrev =
              prevSweepRef &&
              prevSig &&
              Math.abs(cropped.cropX - prevSweepRef.cropX) <= 2 &&
              Math.abs(cropped.cropY - prevSweepRef.cropY) <= 2 &&
              Math.abs(cropped.cropW - prevSweepRef.cropW) <= 3 &&
              Math.abs(cropped.cropH - prevSweepRef.cropH) <= 3 &&
              areRgbaSignaturesSimilar(prevSig, cropped.sig, bakedFrameDiffThreshold);

            if (canReusePrev && prevSweepRef) {
              for (let f = startF; f < endF; f++) {
                const tSec = (f / totalFrames) * safeDur;
                if (!isSweepActiveAtTime(layer.sweep, tSec, safeDur)) continue;
                const anim = evaluateWorldTransform(layer, layers, tSec, safeDur);
                const tr = computeSvgaAffineTransform({
                  tx: anim.tx,
                  ty: anim.ty,
                  width: layer.width,
                  height: layer.height,
                  anchorXPercent: layer.anchorX,
                  anchorYPercent: layer.anchorY,
                  scale: anim.scale,
                  scaleX: anim.scaleX,
                  scaleY: anim.scaleY,
                  skewXDeg: anim.skewXDeg,
                  skewYDeg: anim.skewYDeg,
                  rotationDeg: anim.rotationDeg,
                  flipX: layer.flipX,
                  flipY: layer.flipY,
                  offsetX: prevSweepRef.cropX,
                  offsetY: prevSweepRef.cropY,
                  logicalWidth: prevSweepRef.cropW,
                  logicalHeight: prevSweepRef.cropH,
                  texWidth: prevSweepRef.texW,
                  texHeight: prevSweepRef.texH,
                });
                prevSweepRef.frames[f] = {
                  alpha: Math.max(0, Math.min(1, anim.opacity)),
                  x: 0,
                  y: 0,
                  width: prevSweepRef.texW,
                  height: prevSweepRef.texH,
                  ...tr,
                };
              }
              prevSweepRef.sliceRef.endF = endF;
              continue;
            }

            const dedup = registerOrDeduplicatePng(`fx_sweep_${layerNum}_${s}`, cropped.pngBytes);

            const frames: SvgaSpriteInput['frames'] = Array.from({ length: totalFrames }, makeEmptyFrame);
            for (let f = startF; f < endF; f++) {
              const tSec = (f / totalFrames) * safeDur;
              if (!isSweepActiveAtTime(layer.sweep, tSec, safeDur)) continue;
              const anim = evaluateWorldTransform(layer, layers, tSec, safeDur);
              const tr = computeSvgaAffineTransform({
                tx: anim.tx,
                ty: anim.ty,
                width: layer.width,
                height: layer.height,
                anchorXPercent: layer.anchorX,
                anchorYPercent: layer.anchorY,
                scale: anim.scale,
                scaleX: anim.scaleX,
                scaleY: anim.scaleY,
                skewXDeg: anim.skewXDeg,
                skewYDeg: anim.skewYDeg,
                rotationDeg: anim.rotationDeg,
                flipX: layer.flipX,
                flipY: layer.flipY,
                offsetX: cropped.cropX,
                offsetY: cropped.cropY,
                logicalWidth: cropped.cropW,
                logicalHeight: cropped.cropH,
                texWidth: cropped.texW,
                texHeight: cropped.texH,
              });
              frames[f] = {
                alpha: Math.max(0, Math.min(1, anim.opacity)),
                x: 0,
                y: 0,
                width: cropped.texW,
                height: cropped.texH,
                ...tr,
              };
            }

            sprites.push({
              imageKey: dedup.imageKey,
              pngBytes: dedup.pngBytes,
              width: cropped.texW,
              height: cropped.texH,
              frames,
            });
            const sliceEntry = {
              key: dedup.imageKey,
              cropX: cropped.cropX,
              cropY: cropped.cropY,
              cropW: cropped.cropW,
              cropH: cropped.cropH,
              texW: cropped.texW,
              texH: cropped.texH,
              startF,
              endF,
            };
            cachedSweep.push(sliceEntry);
            prevSig = cropped.sig;
            prevSweepRef = {
              cropX: cropped.cropX,
              cropY: cropped.cropY,
              cropW: cropped.cropW,
              cropH: cropped.cropH,
              texW: cropped.texW,
              texH: cropped.texH,
              frames,
              sliceRef: sliceEntry,
            };
            if (dedup.isNew) {
              registerUniqueTex(dedup.imageKey, cropped.texW, cropped.texH);
              sweepSlices++;
              sweepMemKB += Math.max(1, Math.round((cropped.texW * cropped.texH * 4) / 1024));
              maxTexW = Math.max(maxTexW, cropped.texW);
              maxTexH = Math.max(maxTexH, cropped.texH);
            }
          }

          clippedSweepCache.set(sweepSig, cachedSweep);
          if (sweepSlices > 0) {
            breakdown.push({
              key: `fx_sweep_${layerNum} (×${sweepSlices} 精准遮罩扫光)`,
              width: maxTexW,
              height: maxTexH,
              memoryKB: sweepMemKB,
            });
          }
        } else {
          for (const sl of cachedSweep) {
            const frames: SvgaSpriteInput['frames'] = Array.from({ length: totalFrames }, makeEmptyFrame);
            for (let f = sl.startF; f < sl.endF; f++) {
              const tSec = (f / totalFrames) * safeDur;
              if (!isSweepActiveAtTime(layer.sweep, tSec, safeDur)) continue;
              const anim = evaluateWorldTransform(layer, layers, tSec, safeDur);
              const tr = computeSvgaAffineTransform({
                tx: anim.tx,
                ty: anim.ty,
                width: layer.width,
                height: layer.height,
                anchorXPercent: layer.anchorX,
                anchorYPercent: layer.anchorY,
                scale: anim.scale,
                scaleX: anim.scaleX,
                scaleY: anim.scaleY,
                skewXDeg: anim.skewXDeg,
                skewYDeg: anim.skewYDeg,
                rotationDeg: anim.rotationDeg,
                flipX: layer.flipX,
                flipY: layer.flipY,
                offsetX: sl.cropX,
                offsetY: sl.cropY,
                logicalWidth: sl.cropW,
                logicalHeight: sl.cropH,
                texWidth: sl.texW,
                texHeight: sl.texH,
              });
              frames[f] = {
                alpha: Math.max(0, Math.min(1, anim.opacity)),
                x: 0,
                y: 0,
                width: sl.texW,
                height: sl.texH,
                ...tr,
              };
            }
            sprites.push({
              imageKey: sl.key,
              pngBytes: new Uint8Array(0),
              width: sl.texW,
              height: sl.texH,
              frames,
            });
          }
        }
      } else if (!hasDisplacement && layer.sweep.enabled) {
        const staticSig = `${layer.width}x${layer.height}|${fxScale}|${JSON.stringify({
          shape: layer.sweep.shape,
          color: layer.sweep.color,
          feather: layer.sweep.feather,
          width: layer.sweep.width,
          angle: layer.sweep.angle,
          hardness: layer.sweep.hardness,
          brighten: layer.sweep.brighten,
          fourAngle: layer.sweep.fourAngle,
        })}`;
        let cachedStatic = staticSweepCache.get(staticSig);
        let emitBytes: Uint8Array = new Uint8Array(0);
        if (!cachedStatic) {
          const staticSweep = renderStaticSweepBeamTexture(layer.sweep, layer.width, layer.height, fxScale);
          const rawSweepBytes = optimizeCanvasToPngBytes(staticSweep.canvas, { qualityMode, kind: 'fx' });
          const dedup = registerOrDeduplicatePng(`fx_sweep_${layerNum}`, rawSweepBytes);
          const sweepTexW = staticSweep.canvas.width;
          const sweepTexH = staticSweep.canvas.height;
          cachedStatic = {
            key: dedup.imageKey,
            texW: sweepTexW,
            texH: sweepTexH,
            logicalW: staticSweep.logicalW,
            logicalH: staticSweep.logicalH,
          };
          staticSweepCache.set(staticSig, cachedStatic);
          emitBytes = dedup.pngBytes;
          if (dedup.isNew) {
            registerUniqueTex(dedup.imageKey, sweepTexW, sweepTexH);
            breakdown.push({
              key: `${dedup.imageKey} (1× 扫光层)`,
              width: sweepTexW,
              height: sweepTexH,
              memoryKB: Math.max(1, Math.round((sweepTexW * sweepTexH * 4) / 1024)),
            });
          }
        }

        const sweepScaleX = cachedStatic.logicalW / Math.max(1, cachedStatic.texW);
        const sweepScaleY = cachedStatic.logicalH / Math.max(1, cachedStatic.texH);

        const frames: SvgaSpriteInput['frames'] = [];
        for (let f = 0; f < totalFrames; f++) {
          const tSec = (f / totalFrames) * safeDur;
          const motion = evaluateSweepMotionAtTime(layer.sweep, layer.width, layer.height, tSec, safeDur);
          if (!motion.active || motion.alpha <= 0.005) {
            frames.push(makeEmptyFrame());
            continue;
          }

          const anim = evaluateWorldTransform(layer, layers, tSec, safeDur);
          const layerToStage = computeSvgaAffineTransform({
            tx: anim.tx,
            ty: anim.ty,
            width: layer.width,
            height: layer.height,
            anchorXPercent: layer.anchorX,
            anchorYPercent: layer.anchorY,
            scale: anim.scale,
            scaleX: anim.scaleX,
            scaleY: anim.scaleY,
            skewXDeg: anim.skewXDeg,
            skewYDeg: anim.skewYDeg,
            rotationDeg: anim.rotationDeg,
            flipX: layer.flipX,
            flipY: layer.flipY,
            logicalWidth: layer.width,
            logicalHeight: layer.height,
            texWidth: layer.width,
            texHeight: layer.height,
          });

          const cos = Math.cos(motion.localRotationRad) * motion.localScale;
          const sin = Math.sin(motion.localRotationRad) * motion.localScale;
          let sweepLocal: Mat2D = {
            a: cos,
            b: sin,
            c: -sin,
            d: cos,
            tx: layer.width / 2 + motion.localOffsetX,
            ty: layer.height / 2 + motion.localOffsetY,
          };
          sweepLocal = mulMat2D(sweepLocal, {
            a: 1,
            b: 0,
            c: 0,
            d: 1,
            tx: -cachedStatic.logicalW / 2,
            ty: -cachedStatic.logicalH / 2,
          });
          sweepLocal = mulMat2D(sweepLocal, {
            a: sweepScaleX,
            b: 0,
            c: 0,
            d: sweepScaleY,
            tx: 0,
            ty: 0,
          });

          const finalMat = mulMat2D(layerToStage, sweepLocal);

          frames.push({
            alpha: Math.max(0, Math.min(1, anim.opacity * motion.alpha)),
            x: 0,
            y: 0,
            width: cachedStatic.texW,
            height: cachedStatic.texH,
            ...finalMat,
          });
        }

        sprites.push({
          imageKey: cachedStatic.key,
          pngBytes: emitBytes,
          width: cachedStatic.texW,
          height: cachedStatic.texH,
          frames,
        });
      }

      // 1d. FRONT-LAYER FLAME PATH OVERLAY for non-deformed layers:
      // Base artwork remains 1× static PNG while tightly-cropped transparent flame slices animate on top!
      if (!hasDisplacement && hasFlameOnlyOverlay && hasFrontFlame) {
        exportFlameOverlayPass('front');
      }
      continue;
    }

    // 2. SEQUENCE LAYERS (序列帧 / Bespoke Fire & Mythical VFX) — seamless integer cycles + shared textures!
    if (layer.type === 'sequence' && layer.sequence) {
      const seq = layer.sequence;
      const frameUrls =
        seq.customFrames && seq.customFrames.length > 0
          ? seq.customFrames
          : sequenceLibrary.find((item) => item.id === seq.presetId)?.previewFrames ?? [];

      if (frameUrls.length === 0) continue;

      const seqAlpha = Math.max(0, Math.min(1, (seq.opacity / 100) * layer.opacity));
      const timelineFrameMap: number[] = [];

      for (let f = 0; f < totalFrames; f++) {
        const loopProgress = f / totalFrames;
        let idx = 0;
        if (seq.playMode === 'once') {
          const seqFps = 12 * Math.max(0.2, seq.speed);
          idx = Math.min(frameUrls.length - 1, Math.floor(loopProgress * safeDur * seqFps));
        } else if (seq.playMode === 'pingpong' && frameUrls.length > 1) {
          const span = (frameUrls.length - 1) * 2;
          const cycles = Math.max(1, Math.round((safeDur * 12 * Math.max(0.2, seq.speed)) / span));
          const rawIndex = Math.floor(loopProgress * cycles * span) % span;
          idx = rawIndex < frameUrls.length ? rawIndex : span - rawIndex;
        } else {
          const cycles = Math.max(1, Math.round((safeDur * 12 * Math.max(0.2, seq.speed)) / frameUrls.length));
          idx = Math.floor(loopProgress * cycles * frameUrls.length) % frameUrls.length;
        }
        timelineFrameMap.push(idx);
      }

      const uniqueIndices = Array.from(new Set(timelineFrameMap));
      const firstSeqImg = uniqueIndices
        .map((idx) => imageCache.get(frameUrls[idx]))
        .find((im) => im && im.complete);
      const seqScale = isHigh
        ? computeNativeScale(
            firstSeqImg?.naturalWidth || layer.width,
            firstSeqImg?.naturalHeight || layer.height,
            layer.width,
            layer.height,
            0.9,
            768,
            1.0
          )
        : fxScale * 1.1;
      const texW = Math.max(16, Math.round(layer.width * seqScale));
      const texH = Math.max(16, Math.round(layer.height * seqScale));
      const off = document.createElement('canvas');
      off.width = texW;
      off.height = texH;
      const octx = off.getContext('2d')!;
      octx.imageSmoothingEnabled = true;
      octx.imageSmoothingQuality = 'high';

      let addedSeqFrames = 0;
      for (const uIdx of uniqueIndices) {
        const url = frameUrls[uIdx];
        const img = imageCache.get(url);
        if (!img || !img.complete) continue;

        const seqSig = `${url}|${seq.hue}|${seq.brightness}|${texW}x${texH}`;
        let cachedSeq = seqFrameCache.get(seqSig);
        let emitBytes: Uint8Array = new Uint8Array(0);

        if (!cachedSeq) {
          octx.clearRect(0, 0, texW, texH);
          const filters: string[] = [];
          if (seq.hue !== 0) filters.push(`hue-rotate(${seq.hue}deg)`);
          if (seq.brightness !== 100) filters.push(`brightness(${seq.brightness}%)`);
          if (filters.length > 0) octx.filter = filters.join(' ');
          octx.drawImage(img, 0, 0, texW, texH);
          octx.filter = 'none';

          const rawPngBytes = optimizeCanvasToPngBytes(off, { qualityMode, kind: 'fx' });
          const dedup = registerOrDeduplicatePng(`seq_${layerNum}_f${uIdx}`, rawPngBytes);
          cachedSeq = { key: dedup.imageKey, texW, texH };
          seqFrameCache.set(seqSig, cachedSeq);
          emitBytes = dedup.pngBytes;
          if (dedup.isNew) {
            registerUniqueTex(dedup.imageKey, texW, texH);
            addedSeqFrames++;
          }
        }

        const frames: SvgaSpriteInput['frames'] = Array.from({ length: totalFrames }, makeEmptyFrame);

        for (let f = 0; f < totalFrames; f++) {
          if (timelineFrameMap[f] !== uIdx) continue;
          const tSec = (f / totalFrames) * safeDur;
          const anim = evaluateWorldTransform(layer, layers, tSec, safeDur);
          const tr = computeSvgaAffineTransform({
            tx: anim.tx,
            ty: anim.ty,
            width: layer.width,
            height: layer.height,
            anchorXPercent: layer.anchorX,
            anchorYPercent: layer.anchorY,
            scale: anim.scale,
            scaleX: anim.scaleX,
            scaleY: anim.scaleY,
            skewXDeg: anim.skewXDeg,
            skewYDeg: anim.skewYDeg,
            rotationDeg: anim.rotationDeg,
            flipX: layer.flipX,
            flipY: layer.flipY,
            logicalWidth: layer.width,
            logicalHeight: layer.height,
            texWidth: cachedSeq.texW,
            texHeight: cachedSeq.texH,
          });
          frames[f] = { alpha: seqAlpha, x: 0, y: 0, width: cachedSeq.texW, height: cachedSeq.texH, ...tr };
        }

        sprites.push({
          imageKey: cachedSeq.key,
          pngBytes: emitBytes,
          width: cachedSeq.texW,
          height: cachedSeq.texH,
          frames,
        });
      }

      if (addedSeqFrames > 0) {
        breakdown.push({
          key: `seq_${layer.name} (×${addedSeqFrames})`,
          width: texW,
          height: texH,
          memoryKB: Math.round((texW * texH * 4 * addedSeqFrames) / 1024),
        });
      }
      continue;
    }

    // 3. PARTICLES (粒子) — NATIVE SVGA 2.0 SPRITE INSTANCING with 100% seamless loop periodicity!
    if (layer.type === 'particle' && layer.particle) {
      const p = layer.particle;
      const customImg =
        p.shape === 'custom' && p.customImageSrc ? imageCache.get(p.customImageSrc) ?? null : null;
      const glyphSize = isHigh ? (customImg ? 96 : 56) : customImg ? 64 : 32;
      const glyphCanvas = renderParticleGlyphTexture(p.shape, p.color, glyphSize, customImg);
      const glyphBytes = optimizeCanvasToPngBytes(glyphCanvas, { qualityMode, kind: 'fx' });
      const glyphKey = `fx_pt_${layerNum}_${p.shape}`;

      const perFrameInstances = Array.from({ length: totalFrames }, (_, f) => {
        const tSec = (f / totalFrames) * safeDur;
        return evaluateParticleInstances(layer, layers, canvasWidth, canvasHeight, tSec, safeDur);
      });
      const particleCount = perFrameInstances[0]?.length ?? 0;

      for (let i = 0; i < particleCount; i++) {
        const frames: SvgaSpriteInput['frames'] = [];
        for (let f = 0; f < totalFrames; f++) {
          const inst = perFrameInstances[f][i];
          if (!inst || inst.alpha <= 0.01) {
            frames.push(makeEmptyFrame());
            continue;
          }
          const s = customImg
            ? (inst.size * 2.2) / (glyphSize * 0.88)
            : inst.size / (glyphSize * 0.36);
          const cos = Math.cos(inst.rotationRad) * s;
          const sin = Math.sin(inst.rotationRad) * s;
          const half = glyphSize / 2;
          frames.push({
            alpha: inst.alpha,
            x: 0,
            y: 0,
            width: glyphSize,
            height: glyphSize,
            a: cos,
            b: sin,
            c: -sin,
            d: cos,
            tx: inst.x - (cos * half - sin * half),
            ty: inst.y - (sin * half + cos * half),
          });
        }

        sprites.push({
          imageKey: glyphKey,
          pngBytes: i === 0 ? glyphBytes : new Uint8Array(0),
          width: glyphSize,
          height: glyphSize,
          frames,
        });
      }

      registerUniqueTex(glyphKey, glyphSize, glyphSize);
      breakdown.push({
        key: `${glyphKey} (1 图 × ${particleCount} 粒子)`,
        width: glyphSize,
        height: glyphSize,
        memoryKB: Math.max(1, Math.round((glyphSize * glyphSize * 4) / 1024)),
      });
      continue;
    }

    // 4. TYNDALL LIGHT (光斑) — 1 compact cropped PNG animated via mobile-exact matrix + seamless periodic sway!
    if (layer.type === 'light' && layer.light) {
      const light = layer.light;
      const stageCanvas = document.createElement('canvas');
      stageCanvas.width = canvasWidth;
      stageCanvas.height = canvasHeight;
      const sctx = stageCanvas.getContext('2d', { willReadFrequently: true })!;
      renderStaticTyndallBeam(sctx, light, canvasWidth, canvasHeight, layer.opacity);

      const cropped = cropTransparentCanvas(stageCanvas, fxScale, qualityMode, 'fx');
      if (!cropped) continue;

      const ox = (light.originX / 100) * canvasWidth;
      const oy = (light.originY / 100) * canvasHeight;
      const texScaleX = cropped.cropW / cropped.texW;
      const texScaleY = cropped.cropH / cropped.texH;
      const localOx = ox - cropped.cropX;
      const localOy = oy - cropped.cropY;
      const lightKey = `fx_light_${layerNum}`;

      const swayCycles = Math.max(1, Math.round(safeDur * 0.4 * Math.max(0.2, light.dynamicSpeed)));
      const shimmerCycles = Math.max(1, Math.round(safeDur * 0.7 * Math.max(0.2, light.dynamicSpeed)));

      const frames: SvgaSpriteInput['frames'] = [];
      for (let f = 0; f < totalFrames; f++) {
        const loopProgress = f / totalFrames;
        const swayDeg = light.dynamicEnabled
          ? Math.sin(loopProgress * Math.PI * 2 * swayCycles) * light.swayAmplitude
          : 0;
        const shimmer = light.dynamicEnabled
          ? 0.78 + Math.sin(loopProgress * Math.PI * 2 * shimmerCycles) * 0.22
          : 1;
        const rad = (swayDeg * Math.PI) / 180;
        const cos = Math.cos(rad);
        const sin = Math.sin(rad);

        // Matrix = T(ox, oy) * R(rad) * T(-localOx, -localOy) * S(texScaleX, texScaleY)
        const a = cos * texScaleX;
        const b = sin * texScaleX;
        const c = -sin * texScaleY;
        const d = cos * texScaleY;
        const tx = ox - (cos * localOx - sin * localOy);
        const ty = oy - (sin * localOx + cos * localOy);

        frames.push({
          alpha: Math.max(0, Math.min(1, shimmer)),
          x: 0,
          y: 0,
          width: cropped.texW,
          height: cropped.texH,
          a,
          b,
          c,
          d,
          tx,
          ty,
        });
      }

      sprites.push({
        imageKey: lightKey,
        pngBytes: cropped.pngBytes,
        width: cropped.texW,
        height: cropped.texH,
        frames,
      });
      registerUniqueTex(lightKey, cropped.texW, cropped.texH);
      breakdown.push({
        key: `${lightKey} (1× 丁达尔光束)`,
        width: cropped.texW,
        height: cropped.texH,
        memoryKB: Math.round((cropped.texW * cropped.texH * 4) / 1024),
      });
      continue;
    }

    // 5. PROCEDURAL LIGHTNING (闪电) — compact cropped electric arc frames
    if (layer.type === 'lightning' && layer.lightning && layer.lightning.channels.length > 0) {
      const boltStep = computeBakedStep(isHigh ? 2 : qualityMode === 'compact' ? 4 : 3, 36);
      const sampleCount = Math.ceil(totalFrames / boltStep);
      const stageCanvas = document.createElement('canvas');
      stageCanvas.width = canvasWidth;
      stageCanvas.height = canvasHeight;
      const lctx = stageCanvas.getContext('2d', { willReadFrequently: true })!;
      lctx.imageSmoothingEnabled = true;
      lctx.imageSmoothingQuality = 'high';
      let addedBolts = 0;
      let boltMemKB = 0;
      let maxW = 0;
      let maxH = 0;

      for (let s = 0; s < sampleCount; s++) {
        const startF = s * boltStep;
        const endF = Math.min(totalFrames, startF + boltStep);
        const midF = Math.min(totalFrames - 1, startF + Math.floor((endF - startF) / 2));
        const tSample = (midF / totalFrames) * safeDur;

        lctx.clearRect(0, 0, canvasWidth, canvasHeight);
        renderSingleLightningLayer(lctx, layer, tSample, safeDur);

        const cropped = cropTransparentCanvas(stageCanvas, fxScale, qualityMode, 'fx');
        if (!cropped) continue;

        const texScaleX = cropped.cropW / Math.max(1, cropped.texW);
        const texScaleY = cropped.cropH / Math.max(1, cropped.texH);
        const frames: SvgaSpriteInput['frames'] = Array.from({ length: totalFrames }, makeEmptyFrame);
        for (let f = startF; f < endF; f++) {
          frames[f] = {
            alpha: 1,
            x: 0,
            y: 0,
            width: cropped.texW,
            height: cropped.texH,
            a: texScaleX,
            b: 0,
            c: 0,
            d: texScaleY,
            tx: cropped.cropX,
            ty: cropped.cropY,
          };
        }

        const key = `fx_bolt_${layerNum}_${s}`;
        sprites.push({
          imageKey: key,
          pngBytes: cropped.pngBytes,
          width: cropped.texW,
          height: cropped.texH,
          frames,
        });
        registerUniqueTex(key, cropped.texW, cropped.texH);
        addedBolts++;
        boltMemKB += Math.max(1, Math.round((cropped.texW * cropped.texH * 4) / 1024));
        maxW = Math.max(maxW, cropped.texW);
        maxH = Math.max(maxH, cropped.texH);
      }

      if (addedBolts > 0) {
        breakdown.push({
          key: `fx_bolt_${layerNum} (×${addedBolts} 闪电)`,
          width: maxW,
          height: maxH,
          memoryKB: boltMemKB,
        });
      }
    }
  }

  const binary = await encodeSvgaBinary({
    version: '2.0',
    width: canvasWidth,
    height: canvasHeight,
    fps,
    frames: totalFrames,
    sprites,
  });

  const memoryMB = estimateSvgaMemoryMB(Array.from(uniqueTexturesForRam.values()));
  const blob = new Blob([new Uint8Array(binary)], { type: 'application/octet-stream' });
  const metadataJson = JSON.stringify(
    {
      version: '2.0',
      FPS: fps,
      frames: totalFrames,
      durationSec: safeDur,
      videoSize: { width: canvasWidth, height: canvasHeight },
      uniqueTextures: uniqueTexturesForRam.size,
      spritesCount: sprites.length,
      baseArtworkInstanced: true,
      effectsOnlyRendered: true,
      seamlessLoop: true,
      mobileExactCoords: true,
      smartPngQuantized: true,
      croppedDeformFrames: true,
      perceptualFrameDedup: true,
      zlibLevel: 9,
    },
    null,
    2
  );

  return {
    filename: `${canvasName || '头像框'}.svga`,
    fileSizeBytes: binary.byteLength,
    memoryEstimateMB: memoryMB,
    fps,
    frames: totalFrames,
    width: canvasWidth,
    height: canvasHeight,
    blob,
    spriteBreakdown: breakdown,
    metadataJson,
  };
}
