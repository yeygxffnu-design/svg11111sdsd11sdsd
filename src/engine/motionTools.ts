// @ts-nocheck
import {
  computeFrozenSnapshotBackdropStyle,
  isStageExportFrozen,
  resolvePreviewLoopStep,
} from '../utils/exportFreezeGuard';
import { cacheUploadedMotionFile } from '../utils/desktopCacheManager';
import {
  CT,
  crc32,
  kb,
  formatOriginalFileSize,
  formatPlaybackSeconds,
  even,
  base64,
  unbase64,
  lzw,
  PB,
  pm,
  parseMovie,
  bidx,
  boxes,
  metaFrom,
  readMeta as baseReadMeta,
  lotJson,
  pako,
  UPNG,
  encodeLosslessWebPFrame,
  muxAnimatedWebPFrames,
  parseAnimatedWebPInfo,
  demuxAnimatedWebPToSingleFrames,
  encodeAnimatedApng,
  encodeAnimatedApngAsync,
  parseApngInfo,
  decodeApngFramesRgba,
  isSpriteSheetAtlasClipFrame,
  readImageDimensionsFromBytes,
  transformSvgPath2D,
  decodeGifFramesRgba,
} from '../utils/codecs';
import { parseSvga1ZipToMovie } from '../utils/svgaUniversalFormats';
import {
  clampMetaToVideoBounds,
  detectAlphaLayoutFromRgbaFrame,
  detectVapYyevaSequentialSync,
  inferAlphaSideFromRects,
  metaFromAnyObject,
  parseJsonSlice,
  resolveDynamicFramePlacements,
  applyLuminanceMaskToRgba,
  extractMaskPreviewRgba,
  computeSlotFitDrawRect,
  isValidExternalMFrame,
} from '../utils/vapYyevaDetection';
import {
  CustomEditableVapSlot,
  MaskDepthBand,
  VapMaskShapePreset,
  planVapMaskAtlasLayout,
  planVapExportSequence,
  resolveSourceFrameAtExportIndex,
  buildVapDynamicMetadataJson,
  rgbaToWhiteOnBlackMaskBuffer,
  buildPresetWhiteMaskRgba,
  buildNextSlotId,
  makeCustomVapSlot,
  evenCeil,
  sortSlotsByZ,
  resolveMaskDepthBand,
  setSlotDepthBand,
  reorderMaskSlotsZ,
  reorderMaskSlotsWithBands,
  hitTestMaskSlotsOnStage,
  computeDraggedOrResizedMaskFrame,
  composerLayerBoxToMaskFrame,
  parseHexColorRgb,
  attenuateMaskRgbaByForegroundAlpha,
  buildSvgClipPathForMaskPreset,
  SessionMaskVaultState,
  SessionEditedSlotSnapshot,
  createEmptySessionMaskVault,
  reconcileSessionMasksOntoSource,
} from '../utils/vapDynamicMaskPacking';
import {
  detectVapEmbeddedFramesFromRgba,
  extractEmbeddedFrameRgbaCrop,
  applyEmbeddedFrameOverridesToRgba,
  resolveEmbeddedFrameTargetBox,
  detectDummyMasksFromRgba,
  eraseDummyMaskPixelsFromRgba,
  VapDetectedEmbeddedFrame,
  VapEmbeddedFrameOverride,
  VapDetectedDummyMask,
  VapDummyErasureRegion,
} from '../utils/vapFrameLayerDetection';
import { removeImageBackgroundData } from '../utils/batchImageOps';
import {
  computeAffineMatrix2D,
  generateStealthWatermarkSpriteKey,
  AppliedWatermarkLayer,
} from '../utils/watermark';
import {
  selectOptimalH264CodecCandidates,
  buildMp4VideoEncoderConfigs,
  computeVapYyevaVideoBitrate,
  computeVapSmartCompressionPlan,
  cleanVapCanvasAlphaAndDeadRgbInPlace,
  ensureVapChunkColorSpaceMeta,
  type VapSmartCompressMode,
  buildDeterministicVideoChunkTiming,
  normalizeMonotonicAudioChunkTimings,
  buildAudioEncoderCandidates,
  resampleChannelFloat32,
  getOptimalAudioFrameSize,
  computeAudioChunkSampleOffset,
  interleaveTimestampedMediaChunks,
  buildVideoHeroAndStartSampleTimes,
  selectVideoCoverAndActiveWindow,
  computeHeroCoverFrameCount,
  computeGiftVideoExportFramePlan,
} from '../utils/giftStudioUtils';
import {
  analyzePngBinary,
  computeSvgaSpriteCompressionTarget,
  resampleRgbaPremultiplied,
  quantizeAndEncodePng8Dithered,
  compressPngBufferLikeReference,
  rescaleSvgaSpriteEntityProtobuf,
  compressSvga2Binary,
  compressSvga2BinaryAsync,
  SvgaCompressionMode,
  SpriteScaleEntry,
} from '../utils/svgaImageCompressor';
import {
  extractAudioFromVideoFile,
  mixTwoAudioBuffers,
  clampAudioTrimRange,
  sliceAudioBuffer,
  formatAudioSeconds,
} from '../utils/mp4AudioExtractor';
import {
  ChromaKeyConfig,
  INITIAL_CHROMA_KEY,
  applyChromaKeyToContext,
  applyChromaKeyToRgbaBuffer,
} from '../utils/chromaKey';
import { SessionStickyTracker, StickySettingKey } from '../utils/stickySettings';
import { exportSvgaToAfterEffectsDirect } from '../services/svgaAeExport';
import {
  issueGiftCertificate,
  issueAndAutoAttachGiftCertificate,
  injectCertificateIntoJsZipInstance,
  loadCertificateAutoSettings,
} from '../utils/giftCertificateEngine';
import {
  encodePagFileBinary,
  decodePagBinaryToMovie,
  decodePagWithLibpagFallback,
  renderSvgaMovieToWebpFrames,
  isPagBinary,
} from '../utils/pagEngine';
import {
  ProjectComposerState,
  ProjectLayerTransform,
  SecondaryOverlayLayer,
  INITIAL_PROJECT_COMPOSER_STATE,
  DEFAULT_LAYER_TRANSFORM,
  hasActiveComposerModifications,
  hasAnimatedMotion,
  isDefaultLayerTransform,
  nudgeLayerTransform,
  computeLayerDrawGeometry,
  interpolateTransformAtFrame,
  resolveLinkedTransformAtFrame,
  buildPrimaryPreviewCssTransform,
  computePrimaryStagePreviewLayout,
  buildPrimaryProjectAffineMatrix,
  clampTransformValues,
  composeDecomposedSvgaMovie,
  computeComposedMovieTotalFrames,
  applyLayerShineToCanvasCtx,
  buildTrimmedSilhouetteMaskCanvas,
  paintShineBeamGradient,
  UnifiedShineSpec,
  renderUnifiedShineBeamCanvas,
  CroppedShineFrameItem,
  CroppedShineCanvasScratch,
  renderCroppedShinePngFrameFromCanvas,
  LayerShineConfig,
  DEFAULT_LAYER_SHINE_CONFIG,
  extractStandaloneShineOnlySvgaMovie,
  StandaloneShineTargetKind,
  convertPngBytesToLightweightWhiteAlphaMatte,
  computeUnifiedShineBeamFrameTransform,
  computeMatchedReplacementTransform,
  rescaleComposerStateForPrimarySwap,
} from '../utils/projectComposer';
import { serializeDecomposedSvga } from '../utils/svgaEditorLogic';
import {
  EdgeFeatherConfig,
  INITIAL_EDGE_FEATHER,
  applyEdgeFeatherToContext,
  applyEdgeFeatherToStageView,
  bakeEdgeFeatherIntoSvgaMovie,
  applyFeatherToRgbaPixels,
} from '../utils/edgeFeather';
import {
  packMotionToolsArchive,
  unpackMotionToolsArchive,
  ArchiveOverlayInput,
} from '../utils/projectArchive';
import {
  preserveMaskPlacementOnContentReplace,
  resolveMaskPlacementWithOverrides,
  resolveActiveMaskSlotDrawFrame,
} from '../utils/maskReplacementPositioning';
import { resolveEffectiveTargetFormat } from '../utils/formatConversionRouter';
import { detectFormatFromHeaderBytes } from '../utils/fileFormatDetector';
import {
  encodeFrameSequenceToOfficialSvga2,
  encodeOfficialSvga2MoviePayload,
  OfficialSvgaSpriteScale,
} from '../utils/svgaOfficialCodec';
import { extractMp4MetadataBoxesFromFile, parseMp4BasicMetaFast } from '../utils/batchConvertEngine';
import {
  resolveTimelineTimingPlan,
  mapTimelineFrameToSource,
  resampleSvgaMovieForTimeline,
} from '../utils/projectTimeline';

let initialized = false;

export function initMotionToolsFixed() {
  if (initialized) return;
  initialized = true;

  // Bind bundled npm libraries (pako & upng-js) directly on window so APNG/WebP/PNG/SVGA tools never fail offline or wait on CDN
  if (typeof window !== 'undefined') {
    (window as any).pako = pako;
    (window as any).UPNG = UPNG;
    (window as any).__analyzePngBinary = analyzePngBinary;
    (window as any).__compressPngBufferLikeReference = compressPngBufferLikeReference;
    (window as any).__compressSvga2Binary = compressSvga2Binary;
    (window as any).compressSvga2Binary = async (
      svgaBytes: Uint8Array,
      qualityPercent: number = 100
    ): Promise<Blob> => {
      const { mode } = getSvgaCompressionConfig();
      const res = compressSvga2Binary(svgaBytes, qualityPercent, mode);
      return new Blob([res.bytes], { type: 'application/octet-stream' });
    };
  }

  const getSvgaCompressionConfig = (): { qualityPercent: number; mode: SvgaCompressionMode } => {
    const qInputEl = document.getElementById('qual') as HTMLInputElement | null;
    const rawQ = Number(qInputEl?.value ?? 100);
    const qualityPercent = Number.isFinite(rawQ) ? Math.max(1, Math.min(100, rawQ)) : 100;
    const mode: SvgaCompressionMode = (window as any).__svgaCmpMode || 'auto_quality';
    return { qualityPercent, mode };
  };
  (window as any).__getSvgaCompressionConfig = getSvgaCompressionConfig;

  const LIBS = {
    st: {},
    defs: {
      SVGA: [
        './svga.min.js',
        'https://cdn.jsdelivr.net/npm/svgaplayerweb@2.3.1/build/svga.min.js',
      ],
      libpag: [
        './lib/libpag.min.js',
        '/lib/libpag.min.js',
        'https://cdn.jsdelivr.net/npm/libpag@4.3.45/lib/libpag.min.js',
      ],
      lottie: [
        './lottie.min.js',
        'https://cdn.jsdelivr.net/npm/lottie-web@5.13.0/build/player/lottie.min.js',
        'https://cdnjs.cloudflare.com/ajax/libs/lottie-web/5.13.0/lottie.min.js',
      ],
      JSZip: [
        './jszip.min.js',
        'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js',
        'https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js',
      ],
      pako: [
        './pako.min.js',
        'https://cdnjs.cloudflare.com/ajax/libs/pako/2.1.0/pako.min.js',
        'https://cdn.jsdelivr.net/npm/pako@2.1.0/dist/pako.min.js',
      ],
      UPNG: [
        './UPNG.min.js',
        'https://cdn.jsdelivr.net/npm/upng-js@2.1.0/UPNG.js',
        'https://cdnjs.cloudflare.com/ajax/libs/upng-js/2.1.0/UPNG.min.js',
      ],
    },
  };
  const tagJs = (u) =>
    new Promise((r) => {
      const s = document.createElement('script');
      s.src = u;
      s.onload = () => r(1);
      s.onerror = () => r(0);
      setTimeout(() => r(0), 2500);
      document.head.appendChild(s);
    });
  async function getLib(n) {
    LIBS.src = LIBS.src || {};
    for (const u of LIBS.defs[n]) {
      if (window[n]) break;
      if ((await tagJs(u)) && window[n]) {
        LIBS.src[n] = u;
        break;
      }
    }
    LIBS.st[n] = !!window[n];
  }
  LIBS.all = (async () => {
    await getLib('lottie');
    const bad = Object.keys(LIBS.st).filter((k) => !LIBS.st[k]);
    if (bad.length)
      setTimeout(() => toast('Could not load: ' + bad.join(', ') + ' (check your connection)'), 300);
  })();

  const isEmbedConvertMode =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('embed') === 'convert';

  const $ = (s) => document.querySelector(s),
    $$ = (s) => [...document.querySelectorAll(s)];
  let tt;
  function toast(m) {
    const t = $('#toast');
    if (!t) return;
    t.textContent = m;
    t.classList.add('on');
    clearTimeout(tt);
    tt = setTimeout(() => t.classList.remove('on'), 2200);
  }
  (window as any).toast = toast;
  function show(v) {
    if ((window as any).__silentBatchMode) return;
    const effectiveV = isEmbedConvertMode ? 'convert' : v;
    const primaryHidden = !isEmbedConvertMode && Boolean((window as any).__convertPrimaryHidden);
    $$('.view').forEach((e) => {
      const shouldOn = e.id === effectiveV && !(e.id === 'convert' && primaryHidden);
      e.classList.toggle('on', shouldOn);
    });
    $$('nav a[data-v]').forEach((a) => a.classList.toggle('on', a.dataset.v === effectiveV));
    if (!isEmbedConvertMode) {
      try {
        history.replaceState(null, '', (location.search || '') + '#' + effectiveV);
      } catch (e) {}
    }
    try {
      window.dispatchEvent(new CustomEvent('motionviewchange', { detail: effectiveV }));
    } catch (e) {}
  }
  (window as any).__showNavView = show;
  const syncViewFromHash = () => {
    if (isEmbedConvertMode) {
      show('convert');
      return;
    }
    const rawHash = (location.hash || '').replace(/^#/, '').trim();
    const qs = new URLSearchParams(location.search || '');
    const isOsFileLaunch =
      qs.has('openFileToken') || qs.get('file_launch') === '1' || qs.get('shared') === '1';
    if (isOsFileLaunch) {
      show('convert');
    } else if (
      rawHash &&
      ['home', 'convert', 'batch-convert', 'editor', 'editor-ae2', 'gifts', 'genius', 'svga-studio-pro', 'smart-asset-cutter', 'image-size-matcher', 'video-links', 'video-downloader', 'gift-image', 'gold-designer', 'gift-finder'].includes(rawHash)
    ) {
      show(rawHash);
    } else {
      show(cur ? 'convert' : 'home');
    }
  };
  if (!isEmbedConvertMode) {
    window.addEventListener('hashchange', syncViewFromHash);
  }
  setTimeout(syncViewFromHash, 0);

  document.addEventListener('click', (e) => {
    const a = (e.target as HTMLElement | null)?.closest?.('[data-v]') as HTMLElement | null;
    if (a) {
      const v = a.dataset.v;
      if (v && typeof (window as any).__checkNavViewAccess === 'function') {
        const allowed = (window as any).__checkNavViewAccess(v);
        if (!allowed) {
          e.preventDefault();
          e.stopPropagation();
          return;
        }
      }
      if (v) show(v);
    }
    const t = (e.target as HTMLElement | null)?.closest?.('[data-t]') as HTMLElement | null;
    if (t) toast(t.dataset.t);
  });

  /* particles */
  const cv = $('#bg'),
    cx = cv?.getContext?.('2d');
  let ps = [];
  function rs() {
    if (!cv || !cx) return;
    cv.width = cv.offsetWidth;
    cv.height = cv.offsetHeight;
    ps = Array.from({ length: 70 }, () => ({
      x: Math.random() * cv.width,
      y: Math.random() * cv.height,
      r: Math.random() * 1.5 + 0.4,
      v: Math.random() * 0.25 + 0.05,
      c: ['#ff4fa0', '#4fb6ff', '#9a7cff'][(Math.random() * 3) | 0],
    }));
  }
  rs();
  addEventListener('resize', rs);
  let heroParticlesRaf = 0;
  function tickHeroParticles() {
    heroParticlesRaf = 0;
    if (
      !cv ||
      !cx ||
      document.hidden ||
      matchMedia('(prefers-reduced-motion:reduce)').matches ||
      !document.getElementById('home')?.classList.contains('on')
    ) {
      return;
    }
    cx.clearRect(0, 0, cv.width, cv.height);
    ps.forEach((p) => {
      p.y -= p.v;
      if (p.y < 0) p.y = cv.height;
      cx.globalAlpha = 0.55;
      cx.fillStyle = p.c;
      cx.beginPath();
      cx.arc(p.x, p.y, p.r, 0, 7);
      cx.fill();
    });
    heroParticlesRaf = requestAnimationFrame(tickHeroParticles);
  }
  const syncHeroParticlesLoop = () => {
    if (
      cv &&
      cx &&
      !heroParticlesRaf &&
      !document.hidden &&
      !matchMedia('(prefers-reduced-motion:reduce)').matches &&
      document.getElementById('home')?.classList.contains('on')
    ) {
      heroParticlesRaf = requestAnimationFrame(tickHeroParticles);
    }
  };
  window.addEventListener('motionviewchange', syncHeroParticlesLoop);
  document.addEventListener('visibilitychange', syncHeroParticlesLoop);
  syncHeroParticlesLoop();

  /* upload */
  const fi = $('#file'),
    dr = $('#drop');
  let cur = null,
    player = null,
    S = null,
    anim = null;
  if (dr && fi) dr.onclick = () => fi.click();
  if (fi) {
    fi.onchange = () => {
      const f = fi.files?.[0];
      if (f) {
        fi.value = '';
        load(f);
      }
    };
  }
  ['dragover', 'dragenter'].forEach((n) =>
    document.addEventListener(n, (e: any) => {
      // Do not hijack drag/drop when on the Gifts Studio, Gift Image Creator, 3D Gold Designer, AI Gift Finder, or Editor tab
      if (
        document.getElementById('gifts')?.classList.contains('on') ||
        document.getElementById('gift-image')?.classList.contains('on') ||
        document.getElementById('gold-designer')?.classList.contains('on') ||
        document.getElementById('gift-finder')?.classList.contains('on') ||
        document.getElementById('editor')?.classList.contains('on') ||
        document.getElementById('editor-ae2')?.classList.contains('on') ||
        location.hash === '#gifts' ||
        location.hash === '#gift-image' ||
        location.hash === '#gold-designer' ||
        location.hash === '#gift-finder' ||
        location.hash === '#editor' ||
        location.hash === '#editor-ae2' ||
        e.target?.closest?.('#gifts') ||
        e.target?.closest?.('#gift-image') ||
        e.target?.closest?.('#gold-designer') ||
        e.target?.closest?.('#gift-finder') ||
        e.target?.closest?.('#editor') ||
        e.target?.closest?.('#editor-ae2') ||
        e.defaultPrevented
      ) {
        return;
      }
      e.preventDefault();
      dr?.classList.add('over');
    })
  );
  ['dragleave', 'drop'].forEach((n) =>
    document.addEventListener(n, (e: any) => {
      // Do not hijack drag/drop when on the Gifts Studio, Gift Image Creator, 3D Gold Designer, AI Gift Finder, or Editor tab
      if (
        document.getElementById('gifts')?.classList.contains('on') ||
        document.getElementById('gift-image')?.classList.contains('on') ||
        document.getElementById('gold-designer')?.classList.contains('on') ||
        document.getElementById('gift-finder')?.classList.contains('on') ||
        document.getElementById('editor')?.classList.contains('on') ||
        document.getElementById('editor-ae2')?.classList.contains('on') ||
        location.hash === '#gifts' ||
        location.hash === '#gift-image' ||
        location.hash === '#gold-designer' ||
        location.hash === '#gift-finder' ||
        location.hash === '#editor' ||
        location.hash === '#editor-ae2' ||
        e.target?.closest?.('#gifts') ||
        e.target?.closest?.('#gift-image') ||
        e.target?.closest?.('#gold-designer') ||
        e.target?.closest?.('#gift-finder') ||
        e.target?.closest?.('#editor') ||
        e.target?.closest?.('#editor-ae2') ||
        e.defaultPrevented
      ) {
        return;
      }
      e.preventDefault();
      dr?.classList.remove('over');
      if (n === 'drop' && e.dataTransfer?.files?.[0]) load(e.dataTransfer.files[0]);
    })
  );
  let lastInfoObj: Record<string, string | number> = {};
  function info(o) {
    lastInfoObj = { ...o };
    $('#info').innerHTML = Object.entries(o)
      .map(([k, v]) => `<span>${k}: ${v}</span>`)
      .join('');
  }
  function updateInfoTimelineMetrics(frames: number, fpsVal: number, durationSec: number) {
    if (!lastInfoObj || Object.keys(lastInfoObj).length === 0) return;
    const nextInfo: Record<string, string | number> = { ...lastInfoObj };
    if ('Frames' in nextInfo || frames > 0) {
      nextInfo.Frames = Math.max(1, Math.round(frames));
    }
    nextInfo['Frame Rate'] = `${Math.max(1, Math.round(fpsVal))} FPS`;
    nextInfo.Duration = `${Math.max(0, durationSec).toFixed(2)} S`;
    info(nextInfo);
  }
  let captureSourceTimelineBaseline: (source: any) => void = () => {};
  let rebindTimelineHandlersOnSource: (source: any) => void = () => {};
  let applyLiveProjectTimeline: (
    sourceCtrl?: 'duration' | 'trim' | 'fps' | 'init',
    autoPlayIfExtended?: boolean
  ) => void = () => {};
  let load = function (f) {
    cur = f;
    (f as any).__originalSize = f.size;
    (window as any).__currentMotionFile = f;
    userAdjustedZoom = false;
    previewZoom = 1;
    if (!(window as any).__silentBatchMode) show('convert');
    const ext = f.name.split('.').pop().toLowerCase(),
      v = $('#view');
    v.innerHTML = '';
    v.style.border = '0';
    player = null;
    $('#assets').innerHTML = '';
    const sizeText = formatOriginalFileSize((f as any).__originalSize ?? f.size);
    info({ Format: ext.toUpperCase(), 'File Size': sizeText, 'File Name': f.name });
    const seekResetEl = document.getElementById('seek') as HTMLInputElement | null;
    if (seekResetEl) seekResetEl.value = '0';
    const seekTimeResetEl = document.getElementById('seekTime');
    if (seekTimeResetEl) seekTimeResetEl.textContent = '0.00s / 0.00s';
    if (!(window as any).__silentBatchMode && typeof (window as any).__recordUploadActivity === 'function') {
      (window as any).__recordUploadActivity(f.name, sizeText, ext.toUpperCase());
    }
  };

  const defaultGiftBg = 'repeating-conic-gradient(#999 0 25%,#ccc 0 50%) 0 0/14px 14px';
  let curGiftBg: { type: 'color' | 'chk' | 'image'; val: string } = { type: 'chk', val: defaultGiftBg };
  let previewZoom = 1;
  let userAdjustedZoom = false;
  const sessionSticky = new SessionStickyTracker();

  (['w', 'h', 'fit', 'scale', 'fps', 'projectDurationSec', 'trim', 'trimStart', 'trimEnd', 'mirror', 'lay', 'fmt', 'qual'] as StickySettingKey[]).forEach((key) => {
    const el = document.getElementById(key);
    if (!el) return;
    const onUserChange = (ev: Event) => {
      sessionSticky.markUserEdited(key);
      if (S && (key === 'fit' || key === 'scale' || key === 'mirror')) {
        syncPreviewSize();
      }
      if (S && (key === 'fps' || key === 'projectDurationSec' || key === 'trim' || key === 'trimStart' || key === 'trimEnd')) {
        const isCommit = ev.type === 'change';
        const rawVal = (el as HTMLInputElement).value;
        if (!isCommit && (key === 'projectDurationSec' || key === 'trimEnd' || key === 'fps')) {
          const parsed = Number(rawVal);
          if (!rawVal.trim() || !Number.isFinite(parsed) || parsed <= 0) return;
        }
        const ctrl =
          key === 'fps'
            ? 'fps'
            : key === 'projectDurationSec'
              ? 'duration'
              : 'trim';
        applyLiveProjectTimeline(ctrl, true);
      }
    };
    el.addEventListener('input', onUserChange);
    el.addEventListener('change', onUserChange);
  });

  function getAutoDefaultZoom(w?: number, h?: number): number {
    const maxDim = Math.max(Number(w) || 0, Number(h) || 0);
    return maxDim >= 600 ? 1.6 : 1;
  }

  function getHiResCanvasDims(w?: number, h?: number): [number, number] {
    const W = Math.max(1, Number(w) || 500);
    const H = Math.max(1, Number(h) || 500);
    const dpr = Math.min(2, Math.max(1, Number(window.devicePixelRatio) || 1));
    const baseScale = Math.min(2, 400 / Math.max(W, H));
    const targetW = Math.max(W, Math.round(W * baseScale * Math.max(2.2, previewZoom) * dpr));
    const targetH = Math.max(H, Math.round(H * baseScale * Math.max(2.2, previewZoom) * dpr));
    const capScale = Math.min(1, 1920 / Math.max(targetW, targetH));
    return [Math.max(1, Math.round(targetW * capScale)), Math.max(1, Math.round(targetH * capScale))];
  }

  function getTargetOutputDims(): [number, number] {
    const wEl = document.getElementById('w') as HTMLInputElement | null;
    const hEl = document.getElementById('h') as HTMLInputElement | null;
    const w = Math.max(0, Number(wEl?.value || (S && S.w) || 0));
    const h = Math.max(0, Number(hEl?.value || (S && S.h) || 0));
    return [w, h];
  }

  function getPreviewChromaDims(w?: number, h?: number): [number, number] {
    const W = Math.max(1, Number(w) || 360);
    const H = Math.max(1, Number(h) || 360);
    const s = Math.min(1, 560 / Math.max(W, H));
    return [Math.max(2, Math.round(W * s)), Math.max(2, Math.round(H * s))];
  }

  function applyGiftBg(val: string, isImage = false) {
    curGiftBg = isImage
      ? { type: 'image', val }
      : val === 'chk'
      ? { type: 'chk', val: defaultGiftBg }
      : { type: 'color', val };

    const v = document.getElementById('view') as HTMLElement | null;
    if (v) {
      if (isImage) {
        v.style.backgroundColor = '#0c0d14';
        v.style.backgroundImage = `url("${val}")`;
        v.style.backgroundSize = '100% 100%';
        v.style.backgroundPosition = 'center';
        v.style.backgroundRepeat = 'no-repeat';
      } else {
        v.style.backgroundImage = 'none';
        v.style.background = curGiftBg.val;
      }
      v.querySelectorAll('canvas').forEach((c) => {
        (c as HTMLElement).style.background = 'transparent';
      });
    }
    const stage = document.getElementById('stage') as HTMLElement | null;
    if (stage) stage.style.background = '';

    // Sync #dots UI indicators
    const clearBtnEl = document.getElementById('clearBgImgBtn');
    const bgBtnEl = document.getElementById('bgImgBtn');
    if (isImage) {
      $$('#dots b').forEach((el) => el.classList.remove('active'));
      if (bgBtnEl) bgBtnEl.classList.add('active');
      if (clearBtnEl) clearBtnEl.style.display = 'inline-flex';
    } else {
      if (bgBtnEl) bgBtnEl.classList.remove('active');
      if (clearBtnEl) clearBtnEl.style.display = 'none';
      const targetKey = val === 'chk' ? 'chk' : val.toLowerCase();
      $$('#dots b').forEach((el) => {
        const dBg = ((el as HTMLElement).dataset.bg || '').toLowerCase();
        el.classList.toggle('active', dBg === targetKey);
      });
    }

    try {
      window.dispatchEvent(new CustomEvent('giftbgchange', { detail: curGiftBg }));
    } catch (_) {}
  }

  function updateZoomLabel() {
    const zBtn = document.getElementById('zoomResetBtn');
    if (zBtn) zBtn.textContent = `${Math.round(previewZoom * 100)}%`;
  }

  function syncPreviewSize(customW?: number, customH?: number) {
    if ((window as any).__exportUiFrozen) return;
    updateZoomLabel();
    const v = document.getElementById('view') as HTMLElement | null;
    if (!v) return;
    const [targetW, targetH] = getTargetOutputDims();
    const W = Number(customW || targetW || (S && S.w) || 0);
    const H = Number(customH || targetH || (S && S.h) || 0);
    if (W > 0 && H > 0) {
      const baseScale = Math.min(2, 400 / Math.max(W, H));
      const displayW = Math.max(24, Math.round(W * baseScale * previewZoom));
      const displayH = Math.max(24, Math.round(H * baseScale * previewZoom));
      v.classList.add('loaded');
      v.style.width = `${displayW}px`;
      v.style.height = `${displayH}px`;
      v.style.aspectRatio = 'unset';
      v.style.position = 'relative';
      v.style.overflow = 'hidden';

      if (anim && typeof anim.resize === 'function') {
        try {
          anim.resize();
        } catch (_) {}
      }

      const baseW = Math.max(1, (S && S.w) || W);
      const baseH = Math.max(1, (S && S.h) || H);
      const fitMode = ((($('#fit') as HTMLSelectElement | null)?.value || 'stretch') as
        | 'stretch'
        | 'contain'
        | 'cover');
      const globalScalePct = Number(($('#scale') as HTMLInputElement | null)?.value) || 100;
      const globalMirror = ((($('#mirror') as HTMLSelectElement | null)?.value || 'none') as
        | 'none'
        | 'horizontal'
        | 'vertical');
      const compSt = (window as any).__projectComposerState as ProjectComposerState | undefined;
      const pTrans = compSt?.primaryTransform || DEFAULT_LAYER_TRANSFORM;
      const layout = computePrimaryStagePreviewLayout({
        baseW,
        baseH,
        targetW: W,
        targetH: H,
        displayW,
        displayH,
        fitMode,
        transform: pTrans,
        globalScalePercent: globalScalePct,
        globalMirror,
      });

      Array.from(v.children).forEach((child) => {
        const el = child as HTMLElement;
        if (el.id === 'exportFrozenStageSnapshot' || el.style.display === 'none') return;
        if (
          el.id === 'stageWatermarkOverlay' ||
          el.id === 'projectComposerPrimaryShineCanvas' ||
          el.id === 'projectComposerUnderlayCanvas' ||
          el.id === 'projectComposerOverlayCanvas' ||
          el.id === 'vapDynamicMaskBelowAll' ||
          el.id === 'vapDynamicMaskUnderlay' ||
          el.id === 'vapDynamicMaskOverlay' ||
          el.id === 'vapDynamicMaskAboveAll' ||
          el.id === 'vapDynamicMaskGuides'
        ) {
          if (el.id === 'projectComposerPrimaryShineCanvas') {
            el.style.position = 'absolute';
            el.style.left = '50%';
            el.style.top = '50%';
            el.style.width = `${layout.elemDisplayW.toFixed(2)}px`;
            el.style.height = `${layout.elemDisplayH.toFixed(2)}px`;
            el.style.maxWidth = 'none';
            el.style.maxHeight = 'none';
            el.style.transformOrigin = 'center center';
            el.style.transform = layout.transform;
            el.style.opacity = layout.opacity;
            el.style.visibility = layout.visibility;
            el.style.pointerEvents = 'none';
            el.style.zIndex = '4';
            return;
          }
          el.style.position = 'absolute';
          el.style.inset = '0';
          el.style.left = '0px';
          el.style.top = '0px';
          el.style.width = '100%';
          el.style.height = '100%';
          el.style.transform = 'none';
          el.style.pointerEvents = 'none';
          if (el.id === 'vapDynamicMaskBelowAll') el.style.zIndex = '1';
          if (el.id === 'projectComposerUnderlayCanvas') el.style.zIndex = '2';
          if (el.id === 'vapDynamicMaskUnderlay') el.style.zIndex = '3';
          if (el.id === 'vapDynamicMaskOverlay') el.style.zIndex = '5';
          if (el.id === 'projectComposerOverlayCanvas') el.style.zIndex = '6';
          if (el.id === 'vapDynamicMaskAboveAll') el.style.zIndex = '7';
          if (el.id === 'stageWatermarkOverlay') el.style.zIndex = '8';
          if (el.id === 'vapDynamicMaskGuides') el.style.zIndex = '9';
          return;
        }
        // Skip hidden source video feeding alpha preview / chroma canvas
        if (
          (el as HTMLElement).dataset?.vapSourceVideo === '1' ||
          (el.tagName === 'VIDEO' &&
            (el.style.width === '2px' || el.style.opacity === '0.001' || el.style.opacity === '0.01'))
        ) {
          return;
        }

        el.style.position = 'absolute';
        el.style.left = '50%';
        el.style.top = '50%';
        el.style.width = `${layout.elemDisplayW.toFixed(2)}px`;
        el.style.height = `${layout.elemDisplayH.toFixed(2)}px`;
        el.style.maxWidth = 'none';
        el.style.maxHeight = 'none';
        el.style.transformOrigin = 'center center';
        el.style.transform = layout.transform;
        el.style.opacity = layout.opacity;
        el.style.visibility = layout.visibility;
        el.style.zIndex = '4';
        if (el.tagName === 'VIDEO' || el.tagName === 'IMG' || el.tagName === 'CANVAS') {
          el.style.display = 'block';
          el.style.objectFit = 'fill';
        }
        const innerCanvas = el.tagName === 'CANVAS' ? null : (el.querySelector?.('canvas') as HTMLCanvasElement | null);
        if (innerCanvas) {
          innerCanvas.style.width = '100%';
          innerCanvas.style.height = '100%';
          innerCanvas.style.maxWidth = 'none';
          innerCanvas.style.maxHeight = 'none';
          innerCanvas.style.display = 'block';
        }
        const innerSvg = el.querySelector?.('svg');
        if (innerSvg) {
          innerSvg.setAttribute('width', String(Math.max(1, Math.round(layout.elemDisplayW))));
          innerSvg.setAttribute('height', String(Math.max(1, Math.round(layout.elemDisplayH))));
          (innerSvg as HTMLElement).style.width = '100%';
          (innerSvg as HTMLElement).style.height = '100%';
          (innerSvg as HTMLElement).style.display = 'block';
        }
      });
    } else if (!v.classList.contains('loaded')) {
      const boxPx = Math.max(120, Math.round(420 * previewZoom));
      v.style.width = `${boxPx}px`;
      v.style.height = `${boxPx}px`;
    }
    if (typeof (window as any).__syncComposerStagePreview === 'function') {
      (window as any).__syncComposerStagePreview();
    }
    if (typeof (window as any).__reapplyStageEdgeFeather === 'function') {
      (window as any).__reapplyStageEdgeFeather();
    }
    (window as any).__composerStageForceDirty = true;
  }

  (window as any).__applyGiftBg = applyGiftBg;
  (window as any).__getGiftBg = () => curGiftBg;
  (window as any).__syncPreviewSize = syncPreviewSize;
  window.addEventListener('motionviewchange', (ev: Event) => {
    const viewKey = (ev as CustomEvent).detail;
    if (!S) return;
    if (viewKey !== 'convert') {
      if (window.__busy || isStageExportFrozen(window as any)) return;
      try {
        if (!S.paused && !S._pausedByViewSwitch) {
          S._pausedByViewSwitch = true;
        }
        if (S._timelineTimerId) {
          clearInterval(S._timelineTimerId);
          S._timelineTimerId = null;
        }
        if (S._isRasterSource && typeof S._syncRasterStepLoop === 'function') {
          S._syncRasterStepLoop(false);
        }
        if (S.vid && !S.vid.paused) {
          try {
            S.vid.pause();
          } catch {}
        }
        try {
          window.SVP?.pauseAnimation?.();
        } catch {}
        try {
          S._rawStop?.();
        } catch {}
        try {
          S.stop?.();
        } catch {}
        try {
          window.PA?.stop?.();
        } catch {}
      } catch {}
      return;
    }
    setTimeout(() => {
      try {
        if (S?.w && S?.h) syncPreviewSize();
        const shouldResume = Boolean(S?._pausedByViewSwitch && !S?.paused);
        if (S?._pausedByViewSwitch) {
          S._pausedByViewSwitch = false;
        }
        if (shouldResume) {
          if (typeof S._syncTimelinePlaybackLoop === 'function') {
            S._syncTimelinePlaybackLoop();
          } else {
            if (S.vid && S.vid.paused) {
              S.vid.play().catch(() => {});
            }
            try {
              S.go?.();
            } catch {}
          }
          try {
            window.PA?.restart?.();
          } catch {}
        } else if (S?.vid && !S.paused && S.vid.paused && !S._timelineModified) {
          S.vid.play().catch(() => {});
        }
        if (S?.meta && typeof (window as any).__repaintVapStageNow === 'function') {
          (window as any).__repaintVapStageNow(S);
        }
        if (typeof (window as any).__wakeComposerStageLoop === 'function') {
          (window as any).__wakeComposerStageLoop();
        }
      } catch {}
    }, 0);
  });
  (window as any).__getMotionAnimationState = () => {
    if (!S) {
      const vid = document.querySelector('#view video') as HTMLVideoElement | null;
      if (vid && vid.duration > 0) {
        return {
          w: vid.videoWidth || 360,
          h: vid.videoHeight || 360,
          fps: 30,
          n: Math.round(vid.duration * 30),
          vid,
          duration: vid.duration,
          player: null,
        };
      }
      return null;
    }
    const dur = S.vid && S.vid.duration > 0 ? S.vid.duration : S.n / Math.max(1, S.fps || 15);
    const natFps = Number(S._naturalFps) > 0 ? Number(S._naturalFps) : Number(S.fps) || 15;
    const natN = Number(S._naturalN) > 0 ? Number(S._naturalN) : Number(S.n) || 1;
    const natDur =
      Number(S._naturalDurationSec) > 0
        ? Number(S._naturalDurationSec)
        : S.vid && S.vid.duration > 0
          ? S.vid.duration
          : natN / Math.max(1, natFps);
    return {
      w: S.w,
      h: S.h,
      fps: S.fps || 15,
      n: S.n || 1,
      vid: S.vid || null,
      duration: dur,
      naturalDuration: natDur,
      naturalFrames: natN,
      naturalFps: natFps,
      set: S.set,
      draw: S.draw,
      player: player || (window as any).SVP || null,
    };
  };

  (window as any).__seekMotionFrameOrTime = async (timeSec: number) => {
    if (S && S.vid) {
      try {
        const dur = Number.isFinite(S.vid.duration) && S.vid.duration > 0 ? S.vid.duration : Math.max(0, timeSec);
        S.vid.currentTime = Math.min(dur, Math.max(0, timeSec));
      } catch (_) {}
    } else if (S && typeof S.set === 'function') {
      const activeFps = Math.max(1, Number(S._naturalFps) || Number(S.fps) || 15);
      const maxFrames = Math.max(1, Number(S._naturalN) || Number(S.n) || 1);
      const frame = Math.round(timeSec * activeFps);
      try {
        if (typeof S._rawSet === 'function') {
          await S._rawSet(Math.min(maxFrames - 1, Math.max(0, frame)));
        } else {
          await S.set(Math.min((S.n || 1) - 1, Math.max(0, frame)));
        }
      } catch (_) {}
    }
  };

  (window as any).__applyStageTrimBounds = (cfg: EdgeFeatherConfig) => {
    const trimCheck = document.getElementById('trim') as HTMLInputElement | null;
    const trimStart = document.getElementById('trimStart') as HTMLInputElement | null;
    const trimEnd = document.getElementById('trimEnd') as HTMLInputElement | null;
    const trimRange = document.getElementById('trimRange') as HTMLElement | null;

    const enabled = Boolean(cfg && cfg.trimEnabled && Number(cfg.trimEndTime) > Number(cfg.trimStartTime));
    const safeStart = Math.max(0, Number(cfg?.trimStartTime) || 0);
    const safeEnd = Math.max(safeStart + 0.05, Number(cfg?.trimEndTime) || safeStart + 0.05);

    sessionSticky.runProgrammatic(() => {
      if (enabled) {
        if (trimCheck) trimCheck.checked = true;
        if (trimRange) trimRange.hidden = false;
        if (trimStart) trimStart.value = safeStart.toFixed(2);
        if (trimEnd) trimEnd.value = safeEnd.toFixed(2);
      } else {
        if (trimCheck) trimCheck.checked = false;
        if (trimRange) trimRange.hidden = true;
        if (S) {
          const fullDur = Number(S._naturalDurationSec) || (S.vid?.duration > 0 ? S.vid.duration : S.n / Math.max(1, S.fps || 15));
          if (trimStart) trimStart.value = '0';
          if (trimEnd && fullDur > 0) trimEnd.value = fullDur.toFixed(2);
        }
      }
    });

    if (enabled) {
      sessionSticky.markUserEdited('trim');
      sessionSticky.markUserEdited('trimStart');
      sessionSticky.markUserEdited('trimEnd');
    }

    if (S) {
      try {
        applyLiveProjectTimeline('trim', false);
      } catch (_) {}
      if (enabled) {
        if (S.vid && Number.isFinite(S.vid.duration) && S.vid.duration > 0) {
          try {
            S.vid.currentTime = Math.max(0, Math.min(S.vid.duration - 0.01, safeStart));
          } catch (_) {}
        } else if (typeof S.set === 'function') {
          try {
            S._timelinePlaybackTimeSec = 0;
            Promise.resolve(S.set(0)).catch(() => {});
          } catch (_) {}
        }
      }
    }
  };

  // Active main-stage playback trim loop monitor for video and animation in #view
  (function initMainStageTrimMonitor() {
    setInterval(() => {
      if (window.__busy || (window as any).__exportUiFrozen || document.hidden || !S || !document.getElementById('convert')?.classList.contains('on')) return;
      const previewRange = (window as any).__previewTrimRange;
      const cfg = (window as any).__edgeFeather;
      const trimCheck = document.getElementById('trim') as HTMLInputElement | null;

      let isTrimActive = false;
      let startSec = 0;
      let endSec = 0;

      if (previewRange && previewRange.active && previewRange.end > previewRange.start) {
        isTrimActive = true;
        startSec = Number(previewRange.start || 0);
        endSec = Number(previewRange.end || 0);
      } else if (cfg && cfg.trimEnabled && cfg.trimEndTime > cfg.trimStartTime) {
        isTrimActive = true;
        startSec = Number(cfg.trimStartTime || 0);
        endSec = Number(cfg.trimEndTime || 0);
      } else if (trimCheck && trimCheck.checked) {
        isTrimActive = true;
        startSec = parseFloat((document.getElementById('trimStart') as HTMLInputElement | null)?.value || '0');
        endSec = parseFloat((document.getElementById('trimEnd') as HTMLInputElement | null)?.value || '0');
      }

      if (!isTrimActive || endSec <= startSec) return;

      // Monitor HTML5 Video in #view
      const viewVid = S.vid as HTMLVideoElement | null;
      if (viewVid && viewVid.duration > 0 && !viewVid.paused) {
        if (viewVid.currentTime >= endSec - 0.04 || viewVid.currentTime < startSec - 0.05) {
          try {
            viewVid.currentTime = startSec;
          } catch (_) {}
        }
      }
    }, 150);
  })();

  // Initialize default background to gray/white checkerboard automatically
  applyGiftBg('chk');

  const zoomInBtn = document.getElementById('zoomInBtn');
  const zoomOutBtn = document.getElementById('zoomOutBtn');
  const zoomResetBtn = document.getElementById('zoomResetBtn');

  if (zoomInBtn) {
    zoomInBtn.onclick = () => {
      userAdjustedZoom = true;
      sessionSticky.markUserEdited('zoom');
      previewZoom = Math.min(3, Math.round((previewZoom + 0.2) * 100) / 100);
      syncPreviewSize();
    };
  }
  if (zoomOutBtn) {
    zoomOutBtn.onclick = () => {
      userAdjustedZoom = true;
      sessionSticky.markUserEdited('zoom');
      previewZoom = Math.max(0.2, Math.round((previewZoom - 0.2) * 100) / 100);
      syncPreviewSize();
    };
  }
  if (zoomResetBtn) {
    zoomResetBtn.onclick = () => {
      userAdjustedZoom = true;
      sessionSticky.markUserEdited('zoom');
      const defaultZ = getAutoDefaultZoom(S?.w, S?.h);
      previewZoom = Math.abs(previewZoom - defaultZ) < 0.05 ? 1 : defaultZ;
      syncPreviewSize();
    };
  }

  $$('#dots b').forEach((b) => {
    b.onclick = () => {
      const bg = (b as HTMLElement).dataset.bg || (b as HTMLElement).style.background;
      applyGiftBg(bg, false);
    };
  });

  const bgCustomColor = document.getElementById('bgCustomColorInput') as HTMLInputElement | null;
  if (bgCustomColor) {
    bgCustomColor.oninput = (e: any) => {
      if (e.target?.value) {
        applyGiftBg(e.target.value, false);
      }
    };
  }

  const bgBtn = document.getElementById('bgImgBtn');
  const bgInput = document.getElementById('bgImgInput') as HTMLInputElement | null;
  const clearBtn = document.getElementById('clearBgImgBtn');

  if (bgBtn && bgInput) {
    bgBtn.onclick = () => bgInput.click();
    bgInput.onchange = (e: any) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (ev) => {
        if (ev.target?.result) {
          applyGiftBg(ev.target.result as string, true);
        }
      };
      reader.readAsDataURL(file);
      bgInput.value = '';
    };
  }

  if (clearBtn) {
    clearBtn.onclick = (e) => {
      e.stopPropagation();
      applyGiftBg('chk', false);
    };
  }
  const againEl = $('#again');
  if (againEl && fi) againEl.onclick = () => fi.click();
  $('#q').oninput = (e) =>
    $$('#assets div').forEach((d) => (d.style.display = d.title.includes(e.target.value) ? '' : 'none'));

  const wInputEl = document.getElementById('w') as HTMLInputElement | null;
  const hInputEl = document.getElementById('h') as HTMLInputElement | null;
  const onDimInputChange = () => {
    const nw = Number(wInputEl?.value || (S && S.w) || 0);
    const nh = Number(hInputEl?.value || (S && S.h) || 0);
    if (nw > 0 && nh > 0) {
      if (!userAdjustedZoom) {
        previewZoom = getAutoDefaultZoom(nw, nh);
      }
      syncPreviewSize(nw, nh);
      if (S && !S.meta) {
        (window as any).__syncNonVapMaskStageOverlay?.(S);
      }
      (window as any).__composerStageForceDirty = true;
    }
  };
  if (wInputEl) wInputEl.addEventListener('input', onDimInputChange);
  if (hInputEl) hInputEl.addEventListener('input', onDimInputChange);

  if (!isEmbedConvertMode) {
    const h = location.hash.slice(1);
    if (['home', 'convert', 'editor', 'gifts'].includes(h)) show(h);
  } else {
    show('convert');
  }

  /* Block 3: Core conversion & playback */
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms)),
    LY = () => $('#lay').value;
  const mk = (w, h) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  };
  const bl = (c, m, q) => new Promise((r) => c.toBlob(r, m, q));
  let dlBar = function (msg, b, n) {
    let el = document.getElementById('dlbar');
    if (!el) {
      el = document.createElement('div');
      el.id = 'dlbar';
      el.style.cssText =
        'position:fixed;left:50%;transform:translateX(-50%);bottom:64px;z-index:99;background:#14141c;border:1px solid var(--ac);color:var(--tx);padding:10px 14px;border-radius:10px;display:flex;gap:10px;align-items:center;max-width:92vw;font-size:12px';
      document.body.appendChild(el);
    }
    el.textContent = '';
    const s = document.createElement('span');
    s.textContent = msg;
    el.appendChild(s);
    if (b) {
      const k = document.createElement('button');
      k.className = 'pill';
      k.textContent = 'Save file';
      k.onclick = () => dl0(b, n);
      el.appendChild(k);
    }
    const x = document.createElement('button');
    x.className = 'pill';
    x.textContent = '✕';
    x.onclick = () => el.remove();
    el.appendChild(x);
  };
  window.dlBar = dlBar;
  let dl0 = async function (b, n) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(b);
    a.download = n;
    document.body.appendChild(a);
    a.click();
    if (isEmbedConvertMode && window.parent && window.parent !== window) {
      try {
        window.parent.dispatchEvent(
          new CustomEvent('motiontools:file-downloaded', {
            detail: {
              fileName: n,
              receivedBytes: b?.size || 0,
              totalBytes: b?.size || 0,
              state: 'completed',
              timestamp: Date.now(),
            },
          })
        );
      } catch (_) {}
    }
    setTimeout(() => {
      a.remove();
      URL.revokeObjectURL(a.href);
    }, 4000);
    toast('Saved ' + n + ' · ' + kb(b.size));
  };
  let dl = async function (b, n) {
    dlBar('File ready: ' + n + ' · ' + kb(b.size), b, n);
    const res = await dl0(b, n);
    if (!(b as any)?.__certAlreadyEmbedded) {
      void issueAndAutoAttachGiftCertificate({
        giftFileName: n,
        fileSizeBytes: b.size,
        sourceStudio: 'منصة المصمم أحمد للهدايا',
      });
    }
    return res;
  };
  let _drawVidHalfCanvas: HTMLCanvasElement | null = null;
  let _drawVidHalfCtx: CanvasRenderingContext2D | null = null;
  let drawVid = function (c, W, H, m) {
    const L = LY(),
      vw = m.videoWidth,
      vh = m.videoHeight;
    if (L === 'n') return c.drawImage(m, 0, 0, W, H);
    const isVert = L === 't' || L === 'b';
    const cw = isVert ? vw : Math.max(1, Math.floor(vw / 2));
    const ch = isVert ? Math.max(1, Math.floor(vh / 2)) : vh;
    const cx = L === 'l' ? cw : 0;
    const cy = L === 't' ? ch : 0;
    const ax = L === 'r' ? cw : 0;
    const ay = L === 'b' ? ch : 0;
    if (!_drawVidHalfCanvas || _drawVidHalfCanvas.width !== cw || _drawVidHalfCanvas.height !== ch) {
      _drawVidHalfCanvas = mk(cw, ch);
      _drawVidHalfCtx = _drawVidHalfCanvas.getContext('2d', { willReadFrequently: true });
    }
    const t = _drawVidHalfCanvas;
    const x = _drawVidHalfCtx!;
    x.clearRect(0, 0, cw, ch);
    x.drawImage(m, cx, cy, cw, ch, 0, 0, cw, ch);
    const C = x.getImageData(0, 0, cw, ch);
    x.clearRect(0, 0, cw, ch);
    x.drawImage(m, ax, ay, cw, ch, 0, 0, cw, ch);
    const A = x.getImageData(0, 0, cw, ch);
    const cd = C.data;
    const ad = A.data;
    for (let i = 0; i < cd.length; i += 4) cd[i + 3] = ad[i];
    x.putImageData(C, 0, 0);
    c.drawImage(t, 0, 0, W, H);
  };
  load = async function (f) {
    cur = f;
    (window as any).__currentMotionFile = f;
    if (window.SVP) {
      try {
        window.SVP.pauseAnimation?.();
        window.SVP.clear?.();
      } catch (_) {}
      window.SVP = null;
    }
    if (player) {
      try {
        player.pauseAnimation?.();
        player.clear?.();
      } catch (_) {}
      player = null;
    }
    S = null;
    anim = null;
    (window as any).__svgaCurrentFrame = undefined;
    (window as any).__currentAnimationStepIdx = undefined;
    (window as any).__composerStaticPausedFrame = 0;
    (window as any).__composerAnimStartMs = performance.now();
    (window as any).__lastLoadError = '';
    if (!(window as any).__silentBatchMode) show('convert');
    $('#view').textContent = 'Loading…';
    const ext = String(f.name || '')
        .trim()
        .replace(/(?:\s*\(\d+\)|\s*\[\d+\]|\s+-\s*copy(?:\s*\(\d+\))?|\s+copy(?:\s*\d+)?|\s*-\s*نسخة(?:\s*\(\d+\))?)+$/gi, '')
        .split('.')
        .pop()
        .toLowerCase(),
      u = URL.createObjectURL(f),
      v = $('#view');
    v.innerHTML = '';
    v.style.border = '0';
    v.classList.add('loaded');
    const curB = (window as any).__getGiftBg?.();
    if (curB) (window as any).__applyGiftBg?.(curB.val, curB.type === 'image');
    $('#assets').innerHTML = '';
    $('#pp').textContent = 'Pause';
    try {
      if (ext === 'svga') {
        if (typeof SVGA === 'undefined') throw Error('SVGA player failed to load');
        const d = document.createElement('div');
        v.appendChild(d);
        const vi = await new Promise((ok, no) => new SVGA.Parser().load(f, ok, no)).catch(
            () => new Promise((ok, no) => new SVGA.Parser().load(u, ok, no))
          ),
          w = vi.videoSize.width,
          h = vi.videoSize.height,
          [hiW, hiH] = getHiResCanvasDims(w, h);
        d.style.cssText = `width:${hiW}px;height:${hiH}px`;
        player = new SVGA.Player(d);
        player.setVideoItem(vi);
        try {
          player._resize = () => {};
        } catch (_) {}
        player.startAnimation();
        S = {
          w,
          h,
          fps: vi.FPS,
          n: vi.frames,
          set: async (i) => {
            (window as any).__svgaCurrentFrame = i;
            player.stepToFrame(i, false);
            try {
              player._renderer?.drawFrame?.(i);
            } catch (_) {}
            await sleep(8);
          },
          draw: (c, W, H) => c.drawImage(d.querySelector('canvas'), 0, 0, W, H),
          stop: () => player.pauseAnimation(),
          go: () => player.startAnimation(),
        };
        info({
          Format: 'SVGA',
          Resolution: w + ' × ' + h,
          'Frame Rate': vi.FPS + ' FPS',
          Duration: (vi.frames / vi.FPS).toFixed(2) + ' S',
          'File Size': formatOriginalFileSize((f as any).__originalSize ?? f.size),
          'Image Count': Object.keys(vi.images || {}).length,
          'File Name': f.name,
        });
        $('#assets').innerHTML = Object.entries(vi.images || {})
          .map(
            ([k, x]) =>
              `<div title="${k}"><img src="${/^data:|^http/.test(x) ? x : 'data:image/png;base64,' + x}" alt="${k}"></div>`
          )
          .join('');
      } else if (ext === 'json') {
        await LIBS.all;
        if (typeof lottie === 'undefined') throw Error('Lottie player failed to load');
        const data = JSON.parse(await f.text());
        if (!data || !Array.isArray(data.layers)) throw Error('Not a valid Lottie animation JSON');
        const lw = Math.max(1, Math.round(Number(data.w) || 512)),
          lh = Math.max(1, Math.round(Number(data.h) || 512)),
          lfr = Math.max(1, Number(data.fr) || 30),
          lip = Number(data.ip) || 0,
          lop = Number.isFinite(Number(data.op)) ? Number(data.op) : lip + 30,
          s = Math.min(2, 400 / Math.max(lw, lh)),
          d = document.createElement('div');
        (window as any).__lottieData = data;
        d.style.cssText = `width:${lw * s}px;height:${lh * s}px`;
        v.appendChild(d);
        anim = lottie.loadAnimation({
          container: d,
          renderer: 'canvas',
          loop: true,
          autoplay: true,
          animationData: data,
        });
        await new Promise<void>((resolve) => {
          let settled = false;
          const finish = () => {
            if (settled) return;
            settled = true;
            clearTimeout(tm);
            resolve();
          };
          const tm = setTimeout(finish, 1800);
          const hasExternalAssets = Array.isArray(data.assets) && data.assets.some((a: any) => a && a.p);
          const onDom = () => {
            if (!hasExternalAssets) return finish();
            try {
              anim.addEventListener?.('loaded_images', finish);
            } catch {}
            setTimeout(finish, 600);
          };
          if (anim.isLoaded) onDom();
          else {
            try {
              anim.addEventListener?.('DOMLoaded', onDom);
            } catch {
              finish();
            }
          }
        });
        S = {
          w: lw,
          h: lh,
          fps: lfr,
          n: Math.max(1, Math.round(lop - lip)),
          set: async (i) => {
            (window as any).__currentAnimationStepIdx = i;
            anim.goToAndStop(Math.max(0, i), true);
            await sleep(0);
          },
          draw: (c, W, H) => {
            const lc = d.querySelector('canvas');
            if (lc) c.drawImage(lc, 0, 0, W, H);
          },
          stop: () => anim.pause(),
          go: () => anim.play(),
        };
        info({
          Format: 'Lottie',
          Resolution: lw + ' × ' + lh,
          'Frame Rate': lfr + ' FPS',
          Duration: (S.n / lfr).toFixed(2) + ' S',
          Layers: (data.layers || []).length,
          'File Size': formatOriginalFileSize((f as any).__originalSize ?? f.size),
          'File Name': f.name,
        });
      } else if (/^(mp4|mov|webm|vap|yyeva)$/.test(ext)) {
        const headSliceLen = Math.min(f.size || 0, 65536);
        const headBuf = f.__rawBytes
          ? f.__rawBytes.subarray(0, headSliceLen)
          : new Uint8Array(await f.slice(0, headSliceLen).arrayBuffer());
        let videoSourceBlob: Blob = f;
        if (headBuf.length >= 2 && headBuf[0] === 0x50 && headBuf[1] === 0x4b && window.JSZip) {
          const z = await window.JSZip.loadAsync(f);
          const allNames = Object.keys(z.files).filter((n) => !/__MACOSX/.test(n));
          const vidEntry = allNames.find((n) => /\.(mp4|mov|webm|vap|yyeva)$/i.test(n));
          const jsonEntries = allNames.filter((n) => /\.json$/i.test(n));
          for (const jn of jsonEntries) {
            try {
              const jTxt = await z.file(jn).async('string');
              const parsed = JSON.parse(jTxt);
              const zm = metaFromAnyObject(parsed, ext === 'vap' ? 'VAP' : 'YYEVA');
              if (zm) {
                f.__zipMeta = zm;
                break;
              }
            } catch (_) {}
          }
          if (vidEntry) {
            const vb = await z.file(vidEntry).async('blob');
            const extractedBytes = new Uint8Array(await vb.arrayBuffer());
            const ftypPosZ = bidx(extractedBytes, 'ftyp');
            const trimmedBytes =
              ftypPosZ > 4 && ftypPosZ < 65536 ? extractedBytes.subarray(ftypPosZ - 4) : extractedBytes;
            f.__rawBytes = trimmedBytes;
            f.__metaBytes = trimmedBytes;
            videoSourceBlob = new Blob([trimmedBytes], {
              type: ext === 'webm' ? 'video/webm' : ext === 'mov' ? 'video/quicktime' : 'video/mp4',
            });
          }
        } else {
          if (!f.__metaBytes) {
            f.__metaBytes = f.__rawBytes || (await extractMp4MetadataBoxesFromFile(f));
          }
          const ftypPos = bidx(headBuf, 'ftyp');
          if (ftypPos > 4 && ftypPos < 65536) {
            videoSourceBlob = f.slice(ftypPos - 4);
          } else if (f.__rawBytes) {
            videoSourceBlob = new Blob([f.__rawBytes], {
              type: ext === 'webm' ? 'video/webm' : ext === 'mov' ? 'video/quicktime' : 'video/mp4',
            });
          }
        }
        const metaProbeBytes = f.__rawBytes || f.__metaBytes || headBuf;
        const isLikelyVapYyeva = Boolean(
          f.__zipMeta ||
            baseReadMeta(metaProbeBytes) ||
            /^(vap|yyeva)$/i.test(ext) ||
            /_(vap|yyeva)\.(mp4|mov|webm)$/i.test(f.name)
        );
        const videoUrl = URL.createObjectURL(videoSourceBlob);
        const m = document.createElement('video');
        m.src = videoUrl;
        m.loop = m.autoplay = m.playsInline = true;
        m.muted = true;
        m.preload = 'auto';
        if (isLikelyVapYyeva) {
          m.dataset.vapSourceVideo = '1';
          m.style.cssText =
            'position:absolute;inset:0;width:100%;height:100%;opacity:0.01;pointer-events:none;z-index:1;object-fit:fill;visibility:hidden';
        }
        v.appendChild(m);
        const playPromise = m.play();
        await new Promise((ok, no) => {
          let settled = false;
          const finish = () => {
            if (settled) return;
            settled = true;
            clearTimeout(tm);
            ok(undefined);
          };
          const tm = setTimeout(() => {
            if (m.readyState >= 1) finish();
            else no(Error('Timed out loading .' + ext));
          }, 12000);
          m.onloadeddata = finish;
          m.onloadedmetadata = () => {
            if (m.readyState >= 1) finish();
          };
          m.onerror = () => {
            clearTimeout(tm);
            no(Error('This browser cannot decode .' + ext));
          };
        });
        if (!Number.isFinite(m.duration) || m.duration <= 0) {
          await new Promise<void>((res) => {
            let done = false;
            const finProbe = () => {
              if (done) return;
              done = true;
              clearTimeout(tm);
              m.removeEventListener('timeupdate', chk);
              m.removeEventListener('seeked', chk);
              res();
            };
            const chk = () => {
              if (Number.isFinite(m.duration) && m.duration > 0) finProbe();
            };
            const tm = setTimeout(finProbe, 1200);
            m.addEventListener('timeupdate', chk);
            m.addEventListener('seeked', chk);
            try {
              m.currentTime = 1e7;
            } catch {
              finProbe();
            }
          });
          try {
            m.currentTime = 0;
          } catch {}
          await sleep(40);
        }
        const safeDur =
          Number.isFinite(m.duration) && m.duration > 0
            ? m.duration
            : f.__zipMeta?.frames && f.__zipMeta?.fps
              ? Math.max(0.1, f.__zipMeta.frames / f.__zipMeta.fps)
              : 3;
        const fps = 30;
        const onVidRepaint = () => {
          if (isStageExportFrozen(window as any)) return;
          if (S && S.vid === m && S.meta) {
            (window as any).__repaintVapStageNow?.(S);
          }
        };
        m.addEventListener('seeked', onVidRepaint);
        m.addEventListener('loadeddata', onVidRepaint);
        S = {
          w: m.videoWidth || 500,
          h: m.videoHeight || 500,
          fps,
          n: Math.max(1, Math.floor(safeDur * fps)),
          _durationSec: safeDur,
          _finDone: false,
          vid: m,
          _cleanup: () => {
            m.removeEventListener('seeked', onVidRepaint);
            m.removeEventListener('loadeddata', onVidRepaint);
            try {
              URL.revokeObjectURL(videoUrl);
            } catch (_) {}
          },
          set: async (i) => {
            const d = Number.isFinite(m.duration) && m.duration > 0 ? m.duration : safeDur;
            const t = Math.max(0, Math.min((i + 0.5) / fps, Math.max(0.001, d - 0.001)));
            if (!m.seeking && Math.abs(m.currentTime - t) < 0.001 && m.readyState >= 2) return;
            await Promise.race([
              new Promise((r) => {
                const done = () => {
                  if (!m.seeking && m.readyState >= 2) {
                    m.removeEventListener('seeked', done);
                    m.removeEventListener('canplay', done);
                    r(undefined);
                  }
                };
                m.addEventListener('seeked', done);
                m.addEventListener('canplay', done);
                try {
                  m.currentTime = t;
                  if (!m.seeking && m.readyState >= 2) done();
                } catch {
                  r(undefined);
                }
              }),
              sleep(1200),
            ]);
          },
          draw: (c, W, H) => drawVid(c, W, H, m),
          stop: () => m.pause(),
          go: () => m.play(),
        };
        if (playPromise && typeof playPromise.catch === 'function') {
          playPromise.catch(() => {
            if (S && S.vid === m && m.paused) {
              S.paused = true;
              const ppBtn = document.getElementById('pp');
              if (ppBtn) ppBtn.textContent = 'Play';
            }
          });
        }
        info({
          Format: ext.toUpperCase(),
          Resolution: S.w + ' × ' + S.h,
          Duration: safeDur.toFixed(2) + ' S',
          'File Size': formatOriginalFileSize((f as any).__originalSize ?? f.size),
          'File Name': f.name,
        });
      } else if (/^(gif|webp|png|apng|jpg|jpeg)$/.test(ext)) {
        // Fast-path for static JPG/JPEG and header-sniffed static PNG/WebP: zero full-buffer allocation
        const sniffLen = Math.min(f.size || 0, 8192);
        const sniffBuf =
          ext === 'jpg' || ext === 'jpeg'
            ? new Uint8Array(0)
            : new Uint8Array(await f.slice(0, sniffLen).arrayBuffer());
        const isPngSig =
          sniffBuf.length > 8 &&
          sniffBuf[0] === 0x89 &&
          sniffBuf[1] === 0x50 &&
          sniffBuf[2] === 0x4e &&
          sniffBuf[3] === 0x47;
        const isWebpSig =
          sniffBuf.length > 12 &&
          TD.decode(sniffBuf.subarray(0, 4)) === 'RIFF' &&
          TD.decode(sniffBuf.subarray(8, 12)) === 'WEBP';
        const isGifSig =
          sniffBuf.length > 6 &&
          sniffBuf[0] === 0x47 &&
          sniffBuf[1] === 0x49 &&
          sniffBuf[2] === 0x46;
        const maybeAnimatedPng = isPngSig && (ext === 'apng' || bidx(sniffBuf, 'acTL') >= 0);
        const maybeAnimatedWebp = isWebpSig && bidx(sniffBuf, 'ANIM') >= 0;
        const needsFullBuffer = maybeAnimatedPng || maybeAnimatedWebp || isGifSig || ext === 'gif';
        const rawBuf = needsFullBuffer ? new Uint8Array(await f.arrayBuffer()) : new Uint8Array(0);

        let w = 0,
          h = 0,
          n = 1,
          fps = 15;
        let frameBitmaps: ImageBitmap[] = [];
        let frameDurationsMs: number[] = [];
        let framesReadyPromise: Promise<void> | null = null;
        let bgDecodeCancelled = false;

        // 1. Check if PNG/APNG via header & UPNG decoder
        if (maybeAnimatedPng && rawBuf.length > 8) {
          try {
            const apngInfo = parseApngInfo(rawBuf);
            if (apngInfo && apngInfo.isApng && apngInfo.numFrames > 1) {
              const decoded = decodeApngFramesRgba(rawBuf);
              w = decoded.width;
              h = decoded.height;
              frameDurationsMs = decoded.delaysMs;
              const avgMs =
                frameDurationsMs.reduce((a, b) => a + b, 0) / Math.max(1, frameDurationsMs.length);
              fps = Math.max(1, Math.min(60, Math.round(1000 / Math.max(10, avgMs))));
              n = decoded.frames.length;
              frameBitmaps = new Array(n);
              const firstImgData = new ImageData(
                new Uint8ClampedArray(
                  decoded.frames[0].buffer,
                  decoded.frames[0].byteOffset,
                  decoded.frames[0].byteLength
                ),
                w,
                h
              );
              frameBitmaps[0] = await createImageBitmap(firstImgData);
              if (n > 1) {
                framesReadyPromise = (async () => {
                  for (let fi = 1; fi < n; fi++) {
                    if (bgDecodeCancelled) break;
                    const rgba = decoded.frames[fi];
                    const id = new ImageData(
                      new Uint8ClampedArray(rgba.buffer, rgba.byteOffset, rgba.byteLength),
                      w,
                      h
                    );
                    frameBitmaps[fi] = await createImageBitmap(id);
                    if (fi % 6 === 0) await sleep(0);
                  }
                })();
              }
            }
          } catch (_) {}
        }

        // 2. Try browser ImageDecoder for animated WebP / GIF / APNG (progressive frame 0 first!)
        if (frameBitmaps.length === 0 && needsFullBuffer && window.ImageDecoder) {
          try {
            const mimeType = isPngSig
              ? 'image/png'
              : isWebpSig
              ? 'image/webp'
              : ext === 'gif' || isGifSig
              ? 'image/gif'
              : f.type || 'image/' + (ext === 'apng' ? 'png' : ext);
            const dec = new ImageDecoder({ data: rawBuf.slice().buffer, type: mimeType });
            await dec.tracks.ready;
            const total = dec.tracks.selectedTrack?.frameCount || 1;
            if (total > 1) {
              const r0 = await dec.decode({ frameIndex: 0 });
              w = r0.image.displayWidth || r0.image.codedWidth;
              h = r0.image.displayHeight || r0.image.codedHeight;
              const dur0 = r0.image.duration ? Math.max(10, r0.image.duration / 1000) : 67;
              frameBitmaps = new Array(total);
              frameDurationsMs = new Array(total).fill(dur0);
              frameBitmaps[0] = await createImageBitmap(r0.image);
              r0.image.close();
              n = total;
              fps = Math.max(1, Math.min(60, Math.round(1000 / Math.max(10, dur0))));
              framesReadyPromise = (async () => {
                try {
                  let sumMs = dur0;
                  for (let fi = 1; fi < total; fi++) {
                    if (bgDecodeCancelled) break;
                    const r = await dec.decode({ frameIndex: fi });
                    const dMs = r.image.duration ? Math.max(10, r.image.duration / 1000) : dur0;
                    frameDurationsMs[fi] = dMs;
                    sumMs += dMs;
                    frameBitmaps[fi] = await createImageBitmap(r.image);
                    r.image.close();
                    if (fi % 4 === 0) await sleep(0);
                  }
                  const avgMs = sumMs / Math.max(1, total);
                  fps = Math.max(1, Math.min(60, Math.round(1000 / Math.max(10, avgMs))));
                } catch (_) {} finally {
                  dec.close?.();
                }
              })();
            } else {
              dec.close?.();
            }
          } catch (_) {}
        }

        // 3. Fallback for Animated WebP if ImageDecoder was unavailable/failed: demux ANMF chunks into single-frame WebPs
        if (frameBitmaps.length === 0 && maybeAnimatedWebp && rawBuf.length > 12) {
          try {
            const wInfo = parseAnimatedWebPInfo(rawBuf);
            if (wInfo && wInfo.isAnimated && wInfo.frameCount > 1) {
              const demuxed = demuxAnimatedWebPToSingleFrames(rawBuf);
              w = demuxed.width;
              h = demuxed.height;
              frameDurationsMs = demuxed.durationsMs;
              n = demuxed.frames.length;
              frameBitmaps = new Array(n);
              frameBitmaps[0] = await createImageBitmap(new Blob([demuxed.frames[0]], { type: 'image/webp' }));
              const avgMs =
                frameDurationsMs.reduce((a, b) => a + b, 0) / Math.max(1, frameDurationsMs.length);
              fps = Math.max(1, Math.min(60, Math.round(1000 / Math.max(10, avgMs))));
              if (n > 1) {
                framesReadyPromise = (async () => {
                  for (let fi = 1; fi < n; fi++) {
                    if (bgDecodeCancelled) break;
                    frameBitmaps[fi] = await createImageBitmap(
                      new Blob([demuxed.frames[fi]], { type: 'image/webp' })
                    );
                    if (fi % 6 === 0) await sleep(0);
                  }
                })();
              }
            }
          } catch (_) {}
        }

        // 3b. Pure-TS fallback for Animated GIF if ImageDecoder was unavailable/failed
        if (frameBitmaps.length === 0 && isGifSig && rawBuf.length > 6) {
          try {
            const gifDec = decodeGifFramesRgba(rawBuf);
            if (gifDec && gifDec.frames.length > 0) {
              w = gifDec.width;
              h = gifDec.height;
              frameDurationsMs = gifDec.delaysMs;
              n = gifDec.frames.length;
              frameBitmaps = new Array(n);
              const firstRgba = gifDec.frames[0];
              frameBitmaps[0] = await createImageBitmap(
                new ImageData(
                  new Uint8ClampedArray(firstRgba.buffer, firstRgba.byteOffset, firstRgba.byteLength),
                  w,
                  h
                )
              );
              const avgMs =
                frameDurationsMs.reduce((a, b) => a + b, 0) / Math.max(1, frameDurationsMs.length);
              fps = Math.max(1, Math.min(60, Math.round(1000 / Math.max(10, avgMs))));
              if (n > 1) {
                framesReadyPromise = (async () => {
                  for (let fi = 1; fi < n; fi++) {
                    if (bgDecodeCancelled) break;
                    const rgba = gifDec.frames[fi];
                    frameBitmaps[fi] = await createImageBitmap(
                      new ImageData(
                        new Uint8ClampedArray(rgba.buffer, rgba.byteOffset, rgba.byteLength),
                        w,
                        h
                      )
                    );
                    if (fi % 6 === 0) await sleep(0);
                  }
                })();
              }
            }
          } catch (_) {}
        }

        // 4. Static or single-frame fallback via <img>
        if (frameBitmaps.length === 0) {
          const img = new Image();
          img.src = u;
          await img.decode();
          w = img.naturalWidth || 400;
          h = img.naturalHeight || 400;
          frameBitmaps = [await createImageBitmap(img)];
          frameDurationsMs = [67];
          n = 1;
        }

        // Render interactive canvas player in #view at full high resolution so play/pause/seek and alpha checkerboard stay razor-sharp
        const [hiW, hiH] = getHiResCanvasDims(w, h);
        const cv = mk(hiW, hiH);
        const cx = cv.getContext('2d');
        if (cx) {
          cx.imageSmoothingEnabled = true;
          cx.imageSmoothingQuality = 'high';
        }
        cv.style.background = 'transparent';
        v.appendChild(cv);

        let curIdx = 0;
        let curSrcIdx = 0;
        let playing = n > 1;
        let timerId: any = null;

        const paintFrame = (timelineIdx: number, srcIdx?: number) => {
          const resolvedSrc =
            typeof srcIdx === 'number'
              ? Math.max(0, Math.min(n - 1, srcIdx))
              : Math.max(0, Math.min(n - 1, timelineIdx));
          curSrcIdx = resolvedSrc;
          (window as any).__currentAnimationStepIdx = timelineIdx;
          if (isStageExportFrozen(window as any)) return;
          const bm = frameBitmaps[resolvedSrc] || frameBitmaps[0];
          if (!bm) return;
          cx.clearRect(0, 0, cv.width, cv.height);
          cx.drawImage(bm, 0, 0, cv.width, cv.height);
          if ((window as any).__chromaKey?.enabled) {
            applyChromaKeyToContext(cx, cv.width, cv.height, (window as any).__chromaKey);
          }
        };
        paintFrame(0, 0);

        const totalImageDurSec =
          n > 1
            ? frameDurationsMs.reduce((acc, ms) => acc + Math.max(10, Number(ms) || Math.round(1000 / Math.max(1, fps))), 0) / 1000
            : 0;
        const imageFrameOffsetsSec: number[] = [];
        let accMs = 0;
        for (let fi = 0; fi < n; fi++) {
          imageFrameOffsetsSec.push(accMs / 1000);
          accMs += Math.max(10, Number(frameDurationsMs[fi]) || Math.round(1000 / Math.max(1, fps)));
        }
        const naturalImgDurSec = n > 1 ? totalImageDurSec : 1 / Math.max(1, fps);

        let loopWallStartMs = performance.now();
        const stepLoop = () => {
          if (!document.body.contains(cv) || !playing) {
            timerId = null;
            return;
          }
          const activeTotalN = Math.max(1, (S && S.n) || n || 1);
          const activeFps = Math.max(1, (S && S.fps) || fps || 15);
          if (activeTotalN <= 1) {
            timerId = null;
            return;
          }
          const frozenOrHidden =
            isStageExportFrozen(window as any) ||
            document.hidden ||
            !document.getElementById('convert')?.classList.contains('on');
          if (frozenOrHidden) {
            loopWallStartMs = performance.now() - (curIdx / activeFps) * 1000;
            timerId = setTimeout(stepLoop, 350);
            return;
          }
          const useLinearTiming = Boolean(S && S._timelineModified && !S._timelineFpsOnlyChanged);
          let nextIdx: number;
          let syncTimeSec: number;
          if (useLinearTiming) {
            const activeDurSec = Math.max(0.01, (S && S._durationSec > 0 ? S._durationSec : activeTotalN / activeFps));
            const elapsedSec = (((performance.now() - loopWallStartMs) / 1000) % activeDurSec + activeDurSec) % activeDurSec;
            nextIdx = Math.min(activeTotalN - 1, Math.floor(elapsedSec * activeFps));
            syncTimeSec = elapsedSec;
          } else {
            nextIdx = (curIdx + 1) % Math.max(1, n);
            syncTimeSec = (imageFrameOffsetsSec[nextIdx] !== undefined ? imageFrameOffsetsSec[nextIdx] : nextIdx / Math.max(1, fps));
          }
          curIdx = nextIdx;
          const mapped = useLinearTiming
            ? mapTimelineFrameToSource(
                curIdx,
                activeFps,
                (S && S._timelineStartSec) || 0,
                n,
                fps,
                naturalImgDurSec,
                imageFrameOffsetsSec
              )
            : { sourceFrameIdx: Math.min(n - 1, curIdx), sourceTimeSec: syncTimeSec };
          paintFrame(curIdx, mapped.sourceFrameIdx);
          if (window.PA) window.PA.sync(syncTimeSec);
          const seekEl = $('#seek') as HTMLInputElement | null;
          if (seekEl) {
            const seekDenom = useLinearTiming ? activeTotalN : Math.max(1, n);
            if (seekDenom > 1) {
              const seekMax = Math.max(1, Number(seekEl.max) || 100);
              seekEl.value = String(Math.round((curIdx / (seekDenom - 1)) * seekMax));
            }
          }
          const delay = useLinearTiming
            ? Math.round(1000 / activeFps)
            : frameDurationsMs[curSrcIdx] || Math.round(1000 / Math.max(1, fps));
          timerId = setTimeout(stepLoop, Math.max(16, delay));
        };
        if (n > 1) {
          timerId = setTimeout(stepLoop, frameDurationsMs[0] || Math.round(1000 / fps));
        }

        const detectedFmt =
          isPngSig && (ext === 'apng' || n > 1)
            ? 'APNG'
            : isWebpSig && n > 1
            ? 'Animated WebP'
            : ext.toUpperCase();

        S = {
          w,
          h,
          fps,
          n,
          _isRasterSource: true,
          _isStaticSource: n <= 1,
          _naturalN: n,
          _naturalFps: fps,
          _naturalDurationSec: naturalImgDurSec,
          _durationSec: totalImageDurSec,
          _frameOffsetsSec: imageFrameOffsetsSec,
          _framesReadyPromise: framesReadyPromise,
          _syncRasterStepLoop: (shouldPlay: boolean) => {
            if (timerId) {
              clearTimeout(timerId);
              timerId = null;
            }
            const activeTotalN = Math.max(1, (S && S.n) || n || 1);
            const activeFps = Math.max(1, (S && S.fps) || fps || 15);
            const useLinear = Boolean(S && S._timelineModified && !S._timelineFpsOnlyChanged);
            playing = Boolean(shouldPlay) && (useLinear ? activeTotalN > 1 : n > 1);
            if ((useLinear ? activeTotalN : n) <= 1) {
              curIdx = 0;
              paintFrame(0, 0);
              return;
            }
            if (curIdx >= (useLinear ? activeTotalN : n)) curIdx = 0;
            if (playing) {
              loopWallStartMs = performance.now() - (useLinear ? (curIdx / activeFps) * 1000 : 0);
              const firstDelay = useLinear
                ? Math.round(1000 / activeFps)
                : frameDurationsMs[curSrcIdx] || Math.round(1000 / Math.max(1, fps));
              timerId = setTimeout(stepLoop, Math.max(16, firstDelay));
            }
          },
          _cleanup: () => {
            bgDecodeCancelled = true;
            if (timerId) clearTimeout(timerId);
            for (const bm of frameBitmaps) {
              try {
                bm?.close?.();
              } catch {}
            }
            frameBitmaps = [];
          },
          _repaintCurrent: () => paintFrame(curIdx, curSrcIdx),
          set: async (i) => {
            const activeTotalN = Math.max(1, (S && S.n) || n || 1);
            const activeFps = Math.max(1, (S && S.fps) || fps || 15);
            curIdx = Math.max(0, Math.min(activeTotalN - 1, Math.round(i)));
            const mapped = mapTimelineFrameToSource(
              curIdx,
              activeFps,
              (S && S._timelineStartSec) || 0,
              n,
              fps,
              naturalImgDurSec,
              imageFrameOffsetsSec
            );
            const srcIdx = Math.max(0, Math.min(n - 1, mapped.sourceFrameIdx));
            if (!frameBitmaps[srcIdx] && framesReadyPromise) {
              await framesReadyPromise;
            }
            paintFrame(curIdx, srcIdx);
          },
          draw: (c, W, H) => {
            const bm = frameBitmaps[curSrcIdx] || frameBitmaps[0];
            if (bm) c.drawImage(bm, 0, 0, W, H);
          },
          stop: () => {
            playing = false;
            if (timerId) {
              clearTimeout(timerId);
              timerId = null;
            }
          },
          go: () => {
            const activeTotalN = Math.max(1, (S && S.n) || n || 1);
            playing = activeTotalN > 1;
            if (playing && !timerId) {
              const activeFps = Math.max(1, (S && S.fps) || fps || 15);
              timerId = setTimeout(stepLoop, Math.max(16, Math.round(1000 / activeFps)));
            }
          },
        };
        info({
          Format: detectedFmt,
          Resolution: S.w + ' × ' + S.h,
          Frames: n,
          'Frame Rate': fps + ' FPS',
          Duration: (n > 1 ? totalImageDurSec : n / Math.max(1, fps)).toFixed(2) + ' S',
          'File Size': formatOriginalFileSize((f as any).__originalSize ?? f.size),
          'File Name': f.name,
        });
      } else {
        const msg =
          '.' + ext + ' is not supported in this converter.';
        (window as any).__lastLoadError = msg;
        v.textContent = msg;
        return;
      }
      sessionSticky.runProgrammatic(() => {
        if (sessionSticky.shouldAutoPopulate('w', f)) $('#w').value = S.w;
        if (sessionSticky.shouldAutoPopulate('h', f)) $('#h').value = S.h;
        if (sessionSticky.shouldAutoPopulate('fps', f)) $('#fps').value = Math.round(S.fps) || 15;
      });
      if (sessionSticky.shouldAutoPopulate('zoom', f) && !userAdjustedZoom && S && S.w > 0 && S.h > 0) {
        previewZoom = getAutoDefaultZoom(S.w, S.h);
      }
      syncPreviewSize();
    } catch (e) {
      const msg = e.message || 'Could not open this file.';
      (window as any).__lastLoadError = msg;
      v.textContent = msg;
    }
  };
  $('#lay').onchange = () => {
    if (S && S.vid) {
      const L = LY();
      const isVert = L === 't' || L === 'b';
      const isHoriz = L === 'r' || L === 'l';
      S.w = isHoriz ? Math.floor(S.vid.videoWidth / 2) : S.vid.videoWidth;
      S.h = isVert ? Math.floor(S.vid.videoHeight / 2) : S.vid.videoHeight;
      $('#w').value = S.w;
      $('#h').value = S.h;
      syncPreviewSize(S.w, S.h);
    }
  };
  $('#pp').onclick = function () {
    if (!S) return;
    if (S.paused) {
      S.go();
      S.paused = false;
      this.textContent = 'Pause';
    } else {
      S.stop();
      S.paused = true;
      this.textContent = 'Play';
    }
    (window as any).__syncSeekTimeUi?.();
  };
  async function render(W, H, fps, cb) {
    const c = mk(W, H),
      x = c.getContext('2d', { willReadFrequently: true }),
      safeOutFps = Math.max(1, Number(fps) || 15),
      activeDurSec =
        S && typeof S._durationSec === 'number' && S._durationSec > 0
          ? S._durationSec
          : S && S._naturalDurationSec > 0 && (!S._timelineModified || S._timelineFpsOnlyChanged)
            ? S._naturalDurationSec
            : S.n / Math.max(1, S.fps || safeOutFps),
      startOffsetSec = Number(S?._timelineStartSec) || 0,
      isStaticSingle = Boolean(S && !S.vid && (S._isStaticSource || S.n <= 1) && (!S._timelineModified || S._timelineFpsOnlyChanged)),
      nk = isStaticSingle ? 1 : Math.max(1, Math.round(activeDurSec * safeOutFps));
    const prevExp = (window as any).__vapExportingFrames;
    (window as any).__vapExportingFrames = true;
    try {
      let lastToastMs = 0;
      let lastStatusPct = -1;
      let sliceStart = performance.now();
      for (let k = 0; k < nk; k++) {
        const t = performance.now();
        (window as any).__activeRenderFrame = k;
        (window as any).__activeRenderTotalFrames = nk;
        const sampleT = Math.min(Math.max(0, activeDurSec - 0.0001), (k + 0.5) / safeOutFps);
        if (S.vid && typeof seekVideoRef === 'function') {
          const natVidDur =
            Number.isFinite(S.vid.duration) && S.vid.duration > 0
              ? S.vid.duration
              : Math.max(0.01, S._naturalDurationSec || activeDurSec);
          const absRaw = startOffsetSec + sampleT;
          const wrappedSec = natVidDur > 0.0005 ? ((absRaw % natVidDur) + natVidDur) % natVidDur : 0;
          await seekVideoRef(S.vid, Math.min(Math.max(0, natVidDur - 0.001), wrappedSec));
        } else {
          const targetIdx = Math.min(
            Math.max(0, (S.n || 1) - 1),
            Math.max(0, Math.floor(sampleT * Math.max(1, S.fps || safeOutFps)))
          );
          await S.set(targetIdx);
        }
        if (typeof (window as any).__seekComposerOverlays === 'function') {
          await (window as any).__seekComposerOverlays(startOffsetSec + sampleT);
        }
        x.clearRect(0, 0, W, H);
        S.draw(x, W, H);
        await cb(c, x, k, t);
        const pct = Math.round((100 * (k + 1)) / nk);
        const now = performance.now();
        if (k + 1 === nk || now - lastToastMs >= 160) {
          lastToastMs = now;
          toast('Rendering ' + pct + '%');
        }
        if (k + 1 === nk || pct !== lastStatusPct) {
          lastStatusPct = pct;
          const stEl = document.getElementById('exportStatus');
          if (stEl) stEl.textContent = `Rendering frames… ${pct}% (${k + 1}/${nk})`;
        }
        if (performance.now() - sliceStart >= 10) {
          await new Promise<void>((r) => setTimeout(r, 0));
          sliceStart = performance.now();
        }
      }
    } finally {
      delete (window as any).__activeRenderFrame;
      delete (window as any).__activeRenderTotalFrames;
      (window as any).__vapExportingFrames = prevExp;
    }
  }
  let gifEnc = async function (fr, W, H, fps) {
    const smp = [],
      st = Math.max(1, Math.floor((fr.length * W * H) / 90000));
    let n = 0;
    for (const d of fr)
      for (let i = 0; i < d.length; i += 4)
        if (n++ % st === 0 && d[i + 3] >= 128) smp.push((d[i] << 16) | (d[i + 1] << 8) | d[i + 2]);
    const boxes = [smp.length ? smp : [0]];
    while (boxes.length < 255) {
      let bi = -1,
        bs = 0,
        bc = 0;
      boxes.forEach((b, i) => {
        if (b.length < 2) return;
        const mn = [255, 255, 255],
          mx = [0, 0, 0];
        for (const p of b) {
          const c = [p >> 16, (p >> 8) & 255, p & 255];
          for (let k = 0; k < 3; k++) {
            if (c[k] < mn[k]) mn[k] = c[k];
            if (c[k] > mx[k]) mx[k] = c[k];
          }
        }
        let k0 = 0,
          r = 0;
        for (let k = 0; k < 3; k++)
          if (mx[k] - mn[k] > r) {
            r = mx[k] - mn[k];
            k0 = k;
          }
        const sc = r * Math.sqrt(b.length);
        if (r > 0 && sc > bs) {
          bs = sc;
          bi = i;
          bc = k0;
        }
      });
      if (bi < 0) break;
      const b = boxes[bi],
        sh = 16 - 8 * bc;
      b.sort((p, q) => ((p >> sh) & 255) - ((q >> sh) & 255));
      boxes.splice(bi, 1, b.slice(0, b.length >> 1), b.slice(b.length >> 1));
    }
    const pal = boxes.map((b) => {
        let r = 0,
          g = 0,
          l = 0;
        for (const p of b) {
          r += p >> 16;
          g += (p >> 8) & 255;
          l += p & 255;
        }
        return [Math.round(r / b.length), Math.round(g / b.length), Math.round(l / b.length)];
      }),
      cache = new Int16Array(32768).fill(-1),
      idx = (r, g, b) => {
        const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
        let v = cache[key];
        if (v >= 0) return v;
        let best = 0,
          bd = 1e9;
        const rr = (r & 248) | 4,
          gg = (g & 248) | 4,
          bb = (b & 248) | 4;
        for (let i = 0; i < pal.length; i++) {
          const p = pal[i],
            d = (p[0] - rr) ** 2 + (p[1] - gg) ** 2 + (p[2] - bb) ** 2;
          if (d < bd) {
            bd = d;
            best = i;
          }
        }
        return (cache[key] = best);
      };
    const o = [],
      w2 = (v) => o.push(v & 255, (v >> 8) & 255);
    o.push(71, 73, 70, 56, 57, 97);
    w2(W);
    w2(H);
    o.push(247, 0, 0);
    for (let i = 0; i < 256; i++) o.push(...(pal[i] || [0, 0, 0]));
    o.push(33, 255, 11, ...[...'NETSCAPE2.0'].map((c) => c.charCodeAt(0)), 3, 1, 0, 0, 0);
    let gifSlice = performance.now();
    let gifElapsedCs = 0;
    for (let fi = 0; fi < fr.length; fi++) {
      const d = fr[fi];
      const px = new Uint8Array(W * H);
      for (let i = 0, j = 0; j < px.length; i += 4, j++)
        px[j] = d[i + 3] < 128 ? 255 : idx(d[i], d[i + 1], d[i + 2]);
      const targetCs = Math.round(((fi + 1) * 100) / Math.max(1, fps));
      const delayCs = Math.max(2, targetCs - gifElapsedCs);
      gifElapsedCs += delayCs;
      o.push(33, 249, 4, 9);
      w2(delayCs);
      o.push(255, 0, 44);
      w2(0);
      w2(0);
      w2(W);
      w2(H);
      o.push(0, 8);
      const b = lzw(px);
      for (let i = 0; i < b.length; i += 255) {
        const s = b.slice(i, i + 255);
        o.push(s.length, ...s);
      }
      o.push(0);
      if (performance.now() - gifSlice >= 10) {
        await new Promise<void>((r) => setTimeout(r, 0));
        gifSlice = performance.now();
      }
    }
    o.push(59);
    return new Blob([new Uint8Array(o)], { type: 'image/gif' });
  };
  let record = async function (W, H, fps, q, kind, draw) {
    if (window.AU && window.AU.detectPromise) {
      try {
        await window.AU.detectPromise;
      } catch (_) {}
    }
    window.__hasAu = !!(window.finalAudio && window.finalAudio());
    const list =
      kind === 'mp4'
        ? [
            ...(window.__hasAu ? ['video/mp4;codecs=avc1,mp4a.40.2'] : []),
            'video/mp4;codecs=avc1',
            'video/mp4',
          ]
        : [
            ...(window.__hasAu ? ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus'] : []),
            'video/webm;codecs=vp9',
            'video/webm;codecs=vp8',
            'video/webm',
          ];
    const mime = list.find((m) => MediaRecorder.isTypeSupported(m));
    if (!mime)
      throw Error(kind.toUpperCase() + ' recording is not supported by this browser. Try WebM in Chrome.');
    const o = mk(W, H),
      ox = o.getContext('2d'),
      stream = await window.withAudio(o.captureStream(fps)),
      vTrack = stream.getVideoTracks?.()[0],
      chunks = [],
      bps = Math.max(150000, Math.min(25000000, Math.round(W * H * fps * 0.4 * Math.max(q, 0.1)))),
      mr = new MediaRecorder(stream, {
        mimeType: mime,
        videoBitsPerSecond: bps,
      });
    let recErr = null;
    mr.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    mr.onerror = (e) => {
      recErr = (e as any)?.error || Error('MediaRecorder error');
    };
    const done = new Promise((r) => (mr.onstop = r));
    mr.start(100);
    window.__aStart && window.__aStart();
    try {
      let frameCount = 0;
      await render(...draw.size, fps, async (c, x, k, t) => {
        draw.paint(ox, c, x);
        frameCount++;
        try {
          (vTrack as any)?.requestFrame?.();
        } catch {}
        await sleep(Math.max(0, 1000 / fps - (performance.now() - t)));
      });
      if (frameCount <= 1) {
        await sleep(320);
        try {
          (vTrack as any)?.requestFrame?.();
        } catch {}
      }
      await sleep(160);
      if (mr.state !== 'inactive') mr.stop();
      await done;
    } finally {
      try {
        if (mr.state !== 'inactive') mr.stop();
      } catch {}
      try {
        window.__aStop && window.__aStop();
      } catch {}
      try {
        stream.getTracks().forEach((tr) => tr.stop());
      } catch {}
    }
    if (recErr) throw recErr;
    const blob = new Blob(chunks, { type: mime });
    if (!blob.size) throw Error(kind.toUpperCase() + ' recorder produced an empty file');
    return { blob, ext: mime.includes('mp4') ? 'mp4' : 'webm' };
  };
  $('#start').onclick = async () => {
    if (!cur || !S) {
      toast('Upload a supported file first');
      if ((window as any).__silentBatchMode) throw Error('Upload a supported file first');
      return;
    }
    const F = (window as any).__overrideExportFmt || $('#fmt').value,
      W = +$('#w').value || S.w,
      H = +$('#h').value || S.h,
      fps = Math.max(1, +$('#fps').value || 15),
      q = (+$('#qual').value || 100) / 100,
      base = cur.name.replace(/\.\w+$/, '');
    if (F === 'orig') return dl(cur, cur.name);
    const btn = $('#start');
    btn.disabled = true;
    S.paused = true;
    const ppBtnInner = document.getElementById('pp');
    if (ppBtnInner) ppBtnInner.textContent = 'Play';
    S.stop();
    const prevExportFlag = (window as any).__vapExportingFrames;
    (window as any).__vapExportingFrames = true;
    try {
      if (/^(png|webp|jpg)$/.test(F)) {
        const c = mk(W, H),
          x = c.getContext('2d');
        await S.set(0);
        if (F === 'jpg') {
          x.fillStyle = '#fff';
          x.fillRect(0, 0, W, H);
        }
        S.draw(x, W, H);
        const outBlob =
          F === 'png' && q < 1 && typeof window.pngQ === 'function'
            ? await window.pngQ(c, true, false)
            : await bl(c, { png: 'image/png', webp: 'image/webp', jpg: 'image/jpeg' }[F], q);
        await dl(outBlob, base + '.' + F);
      } else if (F === 'zip') {
        if (typeof JSZip === 'undefined') throw Error('JSZip failed to load');
        const z = new JSZip();
        await render(W, H, fps, async (c, x, k) => {
          z.file(base + '_' + String(k).padStart(4, '0') + '.png', await window.pngQ(c, window.__cmp));
        });
        const autoCertCfg = loadCertificateAutoSettings();
        if (autoCertCfg.enabled && autoCertCfg.embedInZipArchives) {
          const certRec = issueGiftCertificate({
            giftName: base,
            fileFormat: 'ZIP',
            sourceStudio: 'منصة المصمم أحمد للهدايا',
          });
          await injectCertificateIntoJsZipInstance(z, certRec);
        }
        const zipOutBlob: any = await z.generateAsync({ type: 'blob' });
        zipOutBlob.__certAlreadyEmbedded = true;
        await dl(zipOutBlob, base + '_frames.zip');
      } else if (F === 'gif') {
        const fr = [];
        await render(W, H, fps, async (c, x) => {
          const d = x.getImageData(0, 0, W, H).data;
          if (q < 1) {
            const st = 1 + Math.round((1 - q) * 60);
            for (let i = 0; i < d.length; i += 4) {
              d[i] = Math.round(d[i] / st) * st;
              d[i + 1] = Math.round(d[i + 1] / st) * st;
              d[i + 2] = Math.round(d[i + 2] / st) * st;
            }
          }
          fr.push(d);
        });
        await dl(await gifEnc(fr, W, H, fps), base + '.gif');
      } else if (F === 'apng') {
        const fr: Uint8Array[] = [];
        await render(W, H, fps, async (c, x) => {
          const imgData = x.getImageData(0, 0, W, H);
          fr.push(new Uint8Array(imgData.data.buffer.slice(0)));
        });
        const stEl = document.getElementById('exportStatus');
        if (stEl) stEl.textContent = 'Encoding Animated PNG (APNG)…';
        const apngBytes = await encodeAnimatedApngAsync(fr, W, H, fps, q, 0);
        await dl(new Blob([apngBytes.slice()], { type: 'image/apng' }), base + '.apng');
      } else if (F === 'webm' || F === 'mp4') {
        const r = await record(W, H, fps, q, F, {
          size: [W, H],
          paint: (o, c) => {
            o.clearRect(0, 0, W, H);
            o.drawImage(c, 0, 0);
          },
        });
        await dl(r.blob, base + '.' + r.ext);
      } else if (F === 'dual') {
        const r = await record(W * 2, H, fps, q, 'mp4', {
          size: [W, H],
          paint: (o, c, x) => {
            o.fillStyle = '#000';
            o.fillRect(0, 0, W * 2, H);
            o.drawImage(c, 0, 0);
            const d = x.getImageData(0, 0, W, H);
            for (let i = 0; i < d.data.length; i += 4) {
              d.data[i] = d.data[i + 1] = d.data[i + 2] = d.data[i + 3];
              d.data[i + 3] = 255;
            }
            o.putImageData(d, W, 0);
          },
        });
        await dl(r.blob, base + '_dual.' + r.ext);
      }
    } catch (e) {
      toast(e.message || 'Conversion failed');
      if ((window as any).__silentBatchMode) throw e;
    } finally {
      (window as any).__vapExportingFrames = prevExportFlag;
      btn.disabled = false;
      if (!S.paused) S.go();
    }
  };

  /* Block 4: Image Edit Modal & Extra Formats */
  LIBS.defs.libpag = [
    'https://cdn.jsdelivr.net/npm/libpag@4.2.84/lib/libpag.min.js',
    'https://cdn.jsdelivr.net/npm/libpag@4.1.8/lib/libpag.min.js',
  ];
  document.head.insertAdjacentHTML(
    'beforeend',
    `<style>
.th{position:relative;cursor:default}.th img{max-width:100%;max-height:100%}.th .ac{position:absolute;top:3px;left:3px;right:3px;display:none;justify-content:space-between}.th:hover .ac,.th:focus-within .ac{display:flex}
.th .ac button{width:22px;height:22px;border-radius:5px;border:1px solid #fff6;background:#000a;color:#fff;cursor:pointer;padding:0;line-height:1}
.mo{position:fixed;inset:0;background:#000b;z-index:20;display:flex;align-items:center;justify-content:center;padding:12px}.mo[hidden]{display:none}
.md{background:#0e0e12;border:1px solid var(--line);border-radius:12px;width:min(1000px,100%);max-height:94%;display:flex;flex-direction:column;overflow:hidden}
.md header{display:flex;justify-content:space-between;padding:14px 18px;border-bottom:1px solid var(--line)}.md header small,.md small{color:var(--mu);display:block;font-size:11px}.md header button{background:0;border:0;color:var(--tx);cursor:pointer;font-size:16px}
.mb{display:grid;grid-template-columns:1fr 340px;min-height:0;overflow:auto}.ml{padding:14px;border-right:1px solid var(--line)}.mr{padding:14px;display:flex;flex-direction:column;gap:12px;overflow:auto}
.mh{display:flex;align-items:center;gap:10px;margin-bottom:10px}.mh>img{width:36px;height:36px;border-radius:6px;background:#222;object-fit:contain}.bgs{margin-left:auto;display:flex;align-items:center;gap:6px;font-size:11px;color:var(--mu)}
.bgs i{width:20px;height:20px;border-radius:5px;border:1px solid #fff4;cursor:pointer;display:inline-block}.bgs i.on{outline:2px solid var(--ac2)}
.mst{display:grid;place-items:center;min-height:300px;border:1px solid var(--line);border-radius:8px;background:#111;padding:16px}.mst.chk,.bgs i[data-c=chk]{background:repeating-conic-gradient(#999 0 25%,#ddd 0 50%) 0 0/14px 14px}
#mc{outline:1px dashed #4a8cff;cursor:move;touch-action:none}
.card{border:1px solid var(--line);border-radius:10px;padding:12px;display:flex;flex-direction:column;gap:10px;background:#101015}
.md .g,.md .rd{padding:12px;border-radius:8px;cursor:pointer;font-weight:600;border:1px solid}.md .g{background:#16302a;border-color:#2a7a5a;color:#5de0ad}.md .rd{background:#2a1a1c;border-color:#6a2c33;color:#ff8a94}
.tg{display:flex;justify-content:space-between;align-items:center}.pos{display:flex;gap:6px}.pos button,.md footer button{flex:1;padding:8px;border-radius:8px;border:1px solid var(--line);background:#14141c;cursor:pointer}
.md footer{display:flex;justify-content:space-between;align-items:center;padding:12px 18px;border-top:1px solid var(--line)}.md footer span{display:flex;gap:8px}.md footer #msave{background:#13805a;border-color:#13805a}.md footer #msave:disabled{opacity:.45;cursor:not-allowed}
@media(max-width:820px){.mb{grid-template-columns:1fr}}</style>`
  );
  if (!document.getElementById('mo')) {
    document.body.insertAdjacentHTML(
      'beforeend',
      `<div class='mo' id='mo' hidden><div class='md' role='dialog' aria-label='Image Edit Tool'>
<header><div><b>Image Edit Tool</b><small>Replace, hide, or delete the image, and adjust text in the actual asset area</small></div><button id='mx' aria-label='Close'>✕</button></header>
<div class='mb'><section class='ml'><div class='mh'><img id='mth' alt=''><div><b id='mname'></b><small id='msz'></small></div><div class='bgs' id='mbgs'>Preview Background <i data-c='chk' class='on'></i><i data-c='#000' style='background:#000'></i><i data-c='#fff' style='background:#fff'></i><i data-c='#888' style='background:#888'></i></div></div>
<div class='mst chk' id='mstg'><canvas id='mc'></canvas></div><small id='mft' style='margin-top:8px'></small></section>
<aside class='mr'><div class='card' id='mrncard'><label for='mrename' style='display:flex;justify-content:space-between;align-items:center;gap:6px'><b>اسم القطعة (داخل SVGA)</b><small style='color:var(--ac2);font-weight:700'>Rename</small></label><input type='text' id='mrename' dir='ltr' spellcheck='false' autocomplete='off' placeholder='e.g. star_icon' style='font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px'><small id='mrnmsg' style='color:var(--mu)'>غيّر الاسم وسيتم حفظه داخل ملف SVGA عند التصدير</small></div>
<div class='card'><b>Image Actions</b><button class='g' id='mrep'>Replace Image</button><label class='tg'><span><b>Show Image</b><small>Off saves a same-size transparent image</small></span><input type='checkbox' id='mshow' checked></label><button class='rd' id='mdel'>Delete Image</button></div>
<div class='card'><label class='tg'><b>Text</b><input type='checkbox' id='mton'></label><div id='mtb' hidden style='display:flex;flex-direction:column;gap:8px'>
<small>Text</small><input type='text' id='mtxt' value='Sample text'>
<small>Font</small><select id='mfont'><option value='0'>Arial / Helvetica</option><option value='1'>Georgia</option><option value='2'>Courier New</option><option value='3'>Impact</option><option value='4'>Trebuchet MS</option></select>
<small>Color</small><div style='display:flex;gap:6px'><input type='color' id='mcol' value='#ffe0a4' style='width:46px;padding:0'><input type='text' id='mhex' value='#ffe0a4'></div>
<div class='tg'><small>Text Scale</small><b id='mszv'>24px</b></div><input type='range' id='msize' min='8' max='200' value='24' style='accent-color:var(--ac)'>
<small>Drag the text inside the asset area on the left.</small><div class='pos'><button data-p='.88'>Bottom</button><button data-p='.5'>Center</button><button data-p='.12'>Top</button></div></div></div></aside></div>
<footer><small id='mst2'></small><span><button id='mcan'>Cancel</button><button id='msave' disabled>Save Changes</button></span></footer></div></div>`
    );
  }
  const FX = [
      'Arial, Helvetica, sans-serif',
      'Georgia, serif',
      '"Courier New", monospace',
      'Impact, sans-serif',
      '"Trebuchet MS", sans-serif',
    ],
    A = {};
  let M = null;
  const imgOf = (u) =>
    new Promise((r) => {
      const i = new Image();
      i.onload = () => r(i);
      i.onerror = () => r(null);
      i.src = u;
    });
  const escAssetAttr = (s: string) =>
    String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  function validateRenameKey(oldKey: string, rawNewKey: string): { ok: boolean; trimmed: string; changed: boolean; error?: string } {
    const trimmed = String(rawNewKey || '').trim();
    if (!trimmed) {
      return { ok: false, trimmed, changed: false, error: 'الاسم لا يمكن أن يكون فارغاً' };
    }
    if (/[\r\n\t\0]/.test(trimmed)) {
      return { ok: false, trimmed, changed: false, error: 'الاسم يحتوي على أحرف غير صالحة' };
    }
    if (trimmed === oldKey) {
      return { ok: true, trimmed, changed: false };
    }
    const existsInA = Object.prototype.hasOwnProperty.call(A, trimmed);
    const existsInSv = Boolean(window.SV?.m?.im && Object.prototype.hasOwnProperty.call(window.SV.m.im, trimmed));
    const existsInVi = Boolean(window.VI?.images && Object.prototype.hasOwnProperty.call(window.VI.images, trimmed));
    if (existsInA || existsInSv || existsInVi) {
      return { ok: false, trimmed, changed: true, error: `الاسم "${trimmed}" مستخدم بالفعل لقطعة أخرى` };
    }
    return { ok: true, trimmed, changed: true };
  }
  function replaceRecordKeyInPlace<T = any>(
    obj: Record<string, T> | null | undefined,
    oldKey: string,
    newKey: string,
    overrideVal?: T
  ): void {
    if (!obj || typeof obj !== 'object') return;
    if (!Object.prototype.hasOwnProperty.call(obj, oldKey) && overrideVal === undefined) return;
    const entries = Object.entries(obj);
    for (const k of Object.keys(obj)) {
      delete obj[k];
    }
    let inserted = false;
    for (const [k, v] of entries) {
      if (k === oldKey) {
        if (!inserted) {
          obj[newKey] = overrideVal !== undefined ? overrideVal : v;
          inserted = true;
        }
      } else if (k !== newKey) {
        obj[k] = v;
      }
    }
    if (!inserted && overrideVal !== undefined) {
      obj[newKey] = overrideVal;
    }
  }
  function renameAssetKeyInPlace(oldKey: string, rawNewKey: string): { ok: boolean; newKey: string; error?: string } {
    const check = validateRenameKey(oldKey, rawNewKey);
    if (!check.ok) return { ok: false, newKey: oldKey, error: check.error };
    if (!check.changed) return { ok: true, newKey: oldKey };
    const newKey = check.trimmed;

    const currentAssetUrl = A[oldKey];
    replaceRecordKeyInPlace(A, oldKey, newKey, currentAssetUrl);

    if (window.EDIT && Object.prototype.hasOwnProperty.call(window.EDIT, oldKey)) {
      replaceRecordKeyInPlace(window.EDIT, oldKey, newKey);
    }

    const svMovieIm = window.SV?.m?.im || null;
    if (svMovieIm && Object.prototype.hasOwnProperty.call(svMovieIm, oldKey)) {
      replaceRecordKeyInPlace(svMovieIm, oldKey, newKey);
    }
    const rawImagesMap = (window as any).__svgaRawImages;
    if (
      rawImagesMap &&
      rawImagesMap !== svMovieIm &&
      Object.prototype.hasOwnProperty.call(rawImagesMap, oldKey)
    ) {
      replaceRecordKeyInPlace(rawImagesMap, oldKey, newKey);
    }

    if (window.SV) {
      if (window.SV.bm && Object.prototype.hasOwnProperty.call(window.SV.bm, oldKey)) {
        replaceRecordKeyInPlace(window.SV.bm, oldKey, newKey);
      }
      if (window.SV.m && Array.isArray(window.SV.m.sp)) {
        window.SV.m.sp.forEach((sp: any) => {
          if (!sp) return;
          if (sp.key === oldKey) sp.key = newKey;
          if (sp.mk === oldKey) sp.mk = newKey;
        });
      }
    }

    if (window.VI) {
      if (window.VI.images && Object.prototype.hasOwnProperty.call(window.VI.images, oldKey)) {
        replaceRecordKeyInPlace(window.VI.images, oldKey, newKey);
      }
      if (Array.isArray(window.VI.sprites)) {
        window.VI.sprites.forEach((sp: any) => {
          if (!sp) return;
          if (sp.imageKey === oldKey) sp.imageKey = newKey;
          if (sp.matteKey === oldKey) sp.matteKey = newKey;
        });
      }
    }

    if (window.SVP && window.SVP._videoItem) {
      const vi = window.SVP._videoItem;
      if (vi !== window.VI) {
        if (vi.images && Object.prototype.hasOwnProperty.call(vi.images, oldKey)) {
          replaceRecordKeyInPlace(vi.images, oldKey, newKey);
        }
        if (Array.isArray(vi.sprites)) {
          vi.sprites.forEach((sp: any) => {
            if (!sp) return;
            if (sp.imageKey === oldKey) sp.imageKey = newKey;
            if (sp.matteKey === oldKey) sp.matteKey = newKey;
          });
        }
      }
      if (currentAssetUrl) {
        try {
          window.SVP.setImage(currentAssetUrl, newKey);
        } catch (_) {}
      }
    }

    if (S) {
      if (S._assetShines && Object.prototype.hasOwnProperty.call(S._assetShines, oldKey)) {
        replaceRecordKeyInPlace(S._assetShines, oldKey, newKey);
      }
      if (Array.isArray(S._customVapSlots)) {
        S._customVapSlots.forEach((sl: any) => {
          if (sl && sl.assetKey === oldKey) sl.assetKey = newKey;
        });
      }
      if (Array.isArray(S.meta?.dynamicSlots)) {
        S.meta.dynamicSlots.forEach((sl: any) => {
          if (sl && sl.assetKey === oldKey) sl.assetKey = newKey;
        });
      }
      S._renamedAssetKeys = true;
    }

    if (Array.isArray((window as any).__WATERMARK_LAYERS)) {
      (window as any).__WATERMARK_LAYERS.forEach((wm: any) => {
        if (wm && wm.imageKey === oldKey) wm.imageKey = newKey;
      });
    }

    if ((window as any).__lottieData) {
      const ld = (window as any).__lottieData;
      if (Array.isArray(ld.assets)) {
        ld.assets.forEach((asset: any, idx: number) => {
          const ak = String(asset?.id || `img_${idx}`);
          if (ak === oldKey) asset.id = newKey;
        });
      }
      if (Array.isArray(ld.layers)) {
        ld.layers.forEach((ly: any) => {
          if (ly && ly.refId === oldKey) ly.refId = newKey;
        });
      }
    }

    (window as any).__svgaAssetKeyRenamed = true;
    return { ok: true, newKey };
  }
  function mdraw() {
    const c = $('#mc'),
      x = c.getContext('2d'),
      { W, H } = M;
    c.width = W;
    c.height = H;
    x.clearRect(0, 0, W, H);
    if (M.show && !M.del && M.cur && (!M.isVapMask || M.hasCustomImg)) {
      x.drawImage(M.cur, 0, 0, W, H);
    }
    if (M.on) {
      x.font = 'bold ' + M.size + 'px ' + FX[M.font];
      x.fillStyle = M.col;
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      x.fillText(M.txt, M.x * W, M.y * H);
    }
    const s = Math.min(1, 380 / Math.max(W, H));
    c.style.width = W * s + 'px';
    c.style.height = H * s + 'px';
    const rnCheck = validateRenameKey(M.k, M.newName ?? M.k);
    const rnMsg = $('#mrnmsg');
    if (rnMsg) {
      if (!rnCheck.ok) {
        rnMsg.textContent = rnCheck.error || 'اسم غير صالح';
        rnMsg.style.color = '#ff8a94';
      } else if (rnCheck.changed) {
        rnMsg.textContent = `سيتم الحفظ بالاسم الجديد: ${rnCheck.trimmed}`;
        rnMsg.style.color = '#5de0ad';
      } else {
        rnMsg.textContent = 'غيّر الاسم وسيتم حفظه داخل ملف SVGA عند التصدير';
        rnMsg.style.color = 'var(--mu)';
      }
    }
    const hasPending = Boolean(M.imgDirty || rnCheck.changed);
    const canSave = hasPending && rnCheck.ok;
    $('#mft').textContent = 'The dashed box is the actual output asset area · ' + W + ' × ' + H;
    $('#mst2').textContent = !rnCheck.ok
      ? rnCheck.error || 'اسم غير صالح'
      : hasPending
        ? rnCheck.changed && !M.imgDirty
          ? `سيتم تغيير الاسم إلى: ${rnCheck.trimmed} · اضغط Save Changes`
          : 'Pending changes. Press Save Changes'
        : 'Please select operations to execute';
    $('#msave').disabled = !canSave;
  }
  async function openEdit(k) {
    const allSlots = (window as any).__getEffectiveVapSlots?.(S) || S?.meta?.dynamicSlots || [];
    const vapSlot = allSlots.find((sl: any) => sl.assetKey === k);
    const fallbackUrl =
      A[k] ||
      (vapSlot && S?._vapSlotReplacements?.[vapSlot.srcId]?.dataUrl) ||
      (vapSlot && (window as any).__getVapSlotPreviewUrl?.(S, vapSlot));
    const im = fallbackUrl ? await imgOf(fallbackUrl) : null;
    if (!im) return toast('Cannot open this image');
    const vapRep = vapSlot && S?._vapSlotReplacements?.[vapSlot.srcId];
    const hasCustomImg = vapSlot ? Boolean(vapRep && vapRep.active && vapRep.customImg) : true;
    const isTxtSlot = Boolean(vapSlot && vapSlot.isTextSlot);
    M = {
      k,
      newName: k,
      cur: im,
      W: vapSlot ? vapSlot.w : im.naturalWidth,
      H: vapSlot ? vapSlot.h : im.naturalHeight,
      show: 1,
      del: 0,
      on: isTxtSlot ? 1 : 0,
      txt: vapRep?.text || (isTxtSlot ? vapSlot.srcTag || 'User Name' : 'Sample text'),
      font: 0,
      col: vapRep?.textColor || vapSlot?.color || '#ffe0a4',
      size: isTxtSlot ? Math.max(14, Math.round((vapSlot?.h || 48) * 0.48)) : 24,
      x: 0.5,
      y: 0.5,
      dirty: isTxtSlot ? 1 : 0,
      imgDirty: isTxtSlot ? 1 : 0,
      isVapMask: Boolean(vapSlot),
      hasCustomImg,
      vapSlot,
    };
    $('#mo').hidden = false;
    $('#mth').src = A[k] || fallbackUrl || '';
    $('#mname').textContent = vapSlot
      ? `قناع ديناميكي: ${vapSlot.srcTag} (${vapSlot.srcType === 'txt' ? 'نص / اسم' : 'صورة / طبقة'})`
      : 'Current Image: ' + k;
    const renameInp = $('#mrename') as HTMLInputElement | null;
    if (renameInp) renameInp.value = k;
    $('#msz').textContent = M.W + ' × ' + M.H;
    $('#mshow').checked = true;
    $('#mton').checked = Boolean(M.on);
    $('#mtb').hidden = !M.on;
    $('#mtb').style.display = M.on ? 'flex' : 'none';
    if ($('#mtxt')) $('#mtxt').value = M.txt;
    if ($('#mcol')) $('#mcol').value = M.col;
    if ($('#mhex')) $('#mhex').value = M.col;
    if ($('#msize')) $('#msize').value = String(M.size);
    if ($('#mszv')) $('#mszv').textContent = M.size + 'px';
    mdraw();
  }
  const mclose = () => {
      $('#mo').hidden = true;
      M = null;
    },
    ch = (f) => () => {
      if (!M) return;
      f();
      M.dirty = 1;
      M.imgDirty = 1;
      mdraw();
    };
  $('#mx').onclick = $('#mcan').onclick = mclose;
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && M) mclose();
  });
  const renameInputEl = $('#mrename') as HTMLInputElement | null;
  if (renameInputEl) {
    renameInputEl.oninput = () => {
      if (!M) return;
      M.newName = renameInputEl.value;
      if (!M.isVapMask) {
        const displayName = M.newName.trim() || M.k;
        $('#mname').textContent = 'Current Image: ' + displayName;
      }
      mdraw();
    };
    renameInputEl.onkeydown = (e) => {
      if (e.key === 'Enter' && M && !$('#msave')?.disabled) {
        e.preventDefault();
        $('#msave').click();
      }
    };
  }
  $('#mrep').onclick = () => {
    const i = document.createElement('input');
    i.type = 'file';
    i.accept = 'image/*';
    i.onchange = async () => {
      const im = i.files[0] && (await imgOf(URL.createObjectURL(i.files[0])));
      if (!im) return toast('Cannot read this image');
      M.cur = im;
      M.hasCustomImg = true;
      M.del = 0;
      M.show = 1;
      $('#mshow').checked = true;
      M.dirty = 1;
      M.imgDirty = 1;
      mdraw();
    };
    i.click();
  };
  $('#mshow').onchange = ch(() => {
    M.show = $('#mshow').checked ? 1 : 0;
  });
  $('#mdel').onclick = ch(() => {
    M.del = 1;
    toast('Image will be deleted (saved as transparent)');
  });
  $('#mton').onchange = ch(() => {
    M.on = $('#mton').checked ? 1 : 0;
    const b = $('#mtb');
    b.hidden = !M.on;
    b.style.display = M.on ? 'flex' : 'none';
  });
  $('#mtxt').oninput = ch(() => {
    M.txt = $('#mtxt').value;
  });
  $('#mfont').onchange = ch(() => {
    M.font = +$('#mfont').value;
  });
  $('#mcol').oninput = ch(() => {
    M.col = $('#mcol').value;
    $('#mhex').value = M.col;
  });
  $('#mhex').oninput = ch(() => {
    if (/^#[0-9a-f]{6}$/i.test($('#mhex').value)) {
      M.col = $('#mhex').value;
      $('#mcol').value = M.col;
    }
  });
  $('#msize').oninput = ch(() => {
    M.size = +$('#msize').value;
    $('#mszv').textContent = M.size + 'px';
  });
  $$('.pos button').forEach(
    (b) =>
      (b.onclick = ch(() => {
        M.y = +b.dataset.p;
        M.x = 0.5;
        if (!M.on) {
          M.on = 1;
          $('#mton').checked = true;
          $('#mtb').hidden = false;
          $('#mtb').style.display = 'flex';
        }
      }))
  );
  $$('#mbgs i').forEach(
    (i) =>
      (i.onclick = () => {
        $$('#mbgs i').forEach((o) => o.classList.remove('on'));
        i.classList.add('on');
        const s = $('#mstg');
        s.classList.toggle('chk', i.dataset.c === 'chk');
        s.style.background = i.dataset.c === 'chk' ? '' : i.dataset.c;
      })
  );
  let drag = 0;
  const mc = $('#mc');
  const mv = (e) => {
    if (!drag || !M || !M.on) return;
    const r = mc.getBoundingClientRect();
    M.x = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
    M.y = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));
    M.dirty = 1;
    M.imgDirty = 1;
    mdraw();
  };
  mc.onpointerdown = (e) => {
    drag = 1;
    mc.setPointerCapture(e.pointerId);
    mv(e);
  };
  mc.onpointermove = mv;
  mc.onpointerup = () => (drag = 0);
  let applyEdit = async function (url, k) {
    if (!window.SV) return;
    const im = await imgOf(url);
    if (im) window.SV.bm[k] = await createImageBitmap(im);
  };
  $('#msave').onclick = () => {
    if (!M) return;
    const oldKey = M.k;
    const renameCheck = validateRenameKey(oldKey, M.newName ?? oldKey);
    if (!renameCheck.ok) {
      toast(renameCheck.error || 'اسم غير صالح');
      mdraw();
      return;
    }
    const wantRename = renameCheck.changed;
    const wantImgEdit = Boolean(M.imgDirty);
    if (!wantRename && !wantImgEdit) {
      mclose();
      return;
    }

    if (M.isVapMask && M.vapSlot && (M.del || !M.show)) {
      const slot = M.vapSlot;
      S._vapSlotReplacements = S._vapSlotReplacements || {};
      if (M.del) {
        delete S._vapSlotReplacements[slot.srcId];
        if (window.EDIT) delete window.EDIT[oldKey];
        const origUrl = S._vapOrigSilhouettes?.[slot.srcId] || '';
        if (origUrl) {
          A[oldKey] = origUrl;
          const thImg = document.querySelector('.th[data-k="' + CSS.escape(oldKey) + '"] img') as HTMLImageElement | null;
          if (thImg) thImg.src = origUrl;
        }
        toast('تمت إزالة الصورة المرفوعة واستعادة القناع الأصلي');
      } else {
        S._vapSlotReplacements[slot.srcId] = {
          ...(S._vapSlotReplacements[slot.srcId] || {}),
          hidden: true,
        };
        toast('تم إخفاء محتوى القناع مؤقتاً');
      }
      S._hasMaskEdits = true;
      if (S.vid && S._alphaCanvas && S.meta) {
        const ax = S._alphaCanvas.getContext('2d');
        if (ax) {
          ax.clearRect(0, 0, S._alphaCanvas.width, S._alphaCanvas.height);
          vapDraw(ax, S._alphaCanvas.width, S._alphaCanvas.height, S.vid, S.meta);
        }
      } else {
        (window as any).__syncNonVapMaskStageOverlay?.(S);
      }
      if (wantRename) {
        renameAssetKeyInPlace(oldKey, renameCheck.trimmed);
        renderAssetCards(($('#q') as HTMLInputElement)?.value || '');
      }
      (window as any).__refreshVapDynamicMasksPanel?.(S);
      mclose();
      return;
    }

    let finalKey = oldKey;
    if (wantImgEdit) {
      const url = $('#mc').toDataURL('image/png');
      A[oldKey] = url;
      applyEdit(url, oldKey);
    }
    if (wantRename) {
      const renamed = renameAssetKeyInPlace(oldKey, renameCheck.trimmed);
      if (!renamed.ok) {
        toast(renamed.error || 'تعذر تغيير اسم القطعة');
        return;
      }
      finalKey = renamed.newKey;
      renderAssetCards(($('#q') as HTMLInputElement)?.value || '');
    } else if (wantImgEdit) {
      const t = document.querySelector('.th[data-k="' + CSS.escape(finalKey) + '"] img') as HTMLImageElement | null;
      if (t) t.src = A[finalKey];
    }

    mclose();
    if (wantRename && wantImgEdit) {
      toast(`تم تحديث الصورة وتغيير الاسم إلى "${finalKey}" — احفظ/صدّر ملف SVGA للاحتفاظ بالاسم`);
    } else if (wantRename) {
      toast(`تم تغيير اسم القطعة إلى "${finalKey}" — اضغط تصدير لحفظه داخل ملف SVGA`);
    } else {
      toast('Image updated');
    }
  };
  async function copyImg(k) {
    const im = await imgOf(A[k]),
      c = mk(im.naturalWidth, im.naturalHeight);
    c.getContext('2d').drawImage(im, 0, 0);
    const b = await bl(c, 'image/png');
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': b })]);
      toast('Image copied');
    } catch (e) {
      dl(b, k + '.png');
    }
  }
  function openAssetPreviewModal(k: string) {
    const url = A[k];
    if (!url) return;

    let modal = document.getElementById('assetPreviewModal');
    if (modal) modal.remove();

    modal = document.createElement('div');
    modal.id = 'assetPreviewModal';
    modal.style.cssText = `
      position: fixed;
      inset: 0;
      z-index: 99999;
      background: rgba(4, 4, 10, 0.88);
      backdrop-filter: blur(12px);
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      padding: 24px;
      color: #fff;
    `;

    const img = new Image();
    img.src = url;
    img.onload = () => {
      const dimStr = `${img.naturalWidth} × ${img.naturalHeight} px`;
      let cmpBadgeHtml = '';
      try {
        const rawBytes = (window as any).__svgaRawImages?.[k];
        if (rawBytes && rawBytes instanceof Uint8Array) {
          const analysis = analyzePngBinary(rawBytes);
          cmpBadgeHtml = `<div style="font-size: 11px; color: #34d399; margin-top: 3px; font-weight: 600;">⚡ ${analysis.summaryAr}</div>`;
        }
      } catch (_) {}
      modal.innerHTML = `
        <div style="
          background: #12121a;
          border: 1px solid rgba(124, 92, 255, 0.4);
          box-shadow: 0 12px 48px rgba(0,0,0,0.7);
          border-radius: 14px;
          max-width: 90vw;
          max-height: 85vh;
          width: 580px;
          display: flex;
          flex-direction: column;
          overflow: hidden;
        ">
          <div style="
            padding: 12px 18px;
            border-bottom: 1px solid #1e1e2c;
            display: flex;
            align-items: center;
            justify-content: space-between;
            background: #171722;
          ">
            <div>
              <div style="font-weight: 700; font-size: 14px; color: #f0f0f8;">🖼️ ${k}</div>
              <div style="font-size: 11px; color: #a0a0b5; margin-top: 2px;">الأبعاد الحقيقية: ${dimStr}</div>
              ${cmpBadgeHtml}
            </div>
            <button id="closePvModalBtn" style="
              background: #242436;
              border: 0;
              color: #fff;
              width: 28px;
              height: 28px;
              border-radius: 50%;
              cursor: pointer;
              font-size: 16px;
              font-weight: 700;
            ">✕</button>
          </div>
          <div style="
            flex: 1;
            min-height: 220px;
            max-height: 60vh;
            overflow: auto;
            display: grid;
            place-items: center;
            padding: 20px;
            background: repeating-conic-gradient(#1f1f2e 0 25%, #14141e 0 50%) 0 0 / 16px 16px;
          ">
            <img src="${url}" alt="${k}" style="max-width: 100%; max-height: 100%; object-fit: contain; filter: drop-shadow(0 4px 20px rgba(0,0,0,0.5));" />
          </div>
          <div style="
            padding: 12px 18px;
            border-top: 1px solid #1e1e2c;
            display: flex;
            gap: 10px;
            justify-content: flex-end;
            background: #171722;
          ">
            <a href="${url}" download="${k}.png" style="
              padding: 8px 16px;
              border-radius: 8px;
              background: #7c5cff;
              color: #fff;
              text-decoration: none;
              font-weight: 700;
              font-size: 12px;
              display: inline-flex;
              align-items: center;
              gap: 6px;
            ">⬇️ تحميل الصورة</a>
            <button id="pvCopyBtn" style="
              padding: 8px 16px;
              border-radius: 8px;
              background: #272738;
              border: 1px solid #3a3a52;
              color: #fff;
              font-weight: 700;
              font-size: 12px;
              cursor: pointer;
            ">📋 نسخ</button>
            <button id="pvEditBtn" style="
              padding: 8px 16px;
              border-radius: 8px;
              background: #272738;
              border: 1px solid #3a3a52;
              color: #fff;
              font-weight: 700;
              font-size: 12px;
              cursor: pointer;
            ">✎ تعديل</button>
          </div>
        </div>
      `;

      document.body.appendChild(modal);

      modal.addEventListener('click', (e) => {
        if (e.target === modal) modal.remove();
      });
      document.getElementById('closePvModalBtn')?.addEventListener('click', () => {
        modal.remove();
      });
      document.getElementById('pvCopyBtn')?.addEventListener('click', () => {
        copyImg(k);
      });
      document.getElementById('pvEditBtn')?.addEventListener('click', () => {
        modal.remove();
        openEdit(k);
      });
    };
  }

  const assetsEl = $('#assets');
  if (assetsEl) {
    assetsEl.addEventListener('click', (e: any) => {
      const t = e.target.closest('.th');
      if (!t) return;
      const k = t.dataset.k;
      if (e.target.closest('.rp')) {
        const inp = document.createElement('input');
        inp.type = 'file';
        inp.accept = 'image/*,.svga,.mp4,.mov,.webm,.vap,.yyeva,.pag,.gif,.webp,.apng,.json,.lottie';
        inp.onchange = async () => {
          const file = inp.files?.[0];
          if (file) {
            await (window as any).__replaceEmbeddedAssetWithPiece?.(k, file);
          }
        };
        inp.click();
      } else if (e.target.closest('.ed')) {
        openEdit(k);
      } else if (e.target.closest('.cp')) {
        copyImg(k);
      } else {
        openAssetPreviewModal(k);
      }
    });
  }

  function renderAssetCards(filterQuery = '') {
    if ((window as any).__silentBatchMode) return;
    try {
      window.dispatchEvent(new CustomEvent('motionassetschange', { detail: { ...A } }));
    } catch (_) {}
    const assetsContainer = $('#assets');
    if (!assetsContainer) return;
    const q = filterQuery.trim().toLowerCase();
    const keys = Object.keys(A).filter((k) => !q || k.toLowerCase().includes(q));

    if (keys.length === 0) {
      assetsContainer.innerHTML = `<div style="grid-column:1/-1;text-align:center;padding:16px;color:var(--mu);font-size:11px">لا توجد صور مطابقة</div>`;
      return;
    }

    assetsContainer.innerHTML = keys
      .map((k) => {
        const src = A[k];
        const ek = escAssetAttr(k);
        return `<div class="th" title="${ek}" data-k="${ek}">
          <div class="th-img-wrap">
            <img src="${src}" alt="${ek}" loading="lazy" />
          </div>
          <div class="th-info">
            <span class="th-name" title="${ek}">${ek}</span>
            <span class="ac">
              <button class="rp" title="استبدال بقطعة / صورة أخرى" aria-label="Replace ${ek}">🔄</button>
              <button class="ed" title="تعديل الصورة وتغيير الاسم" aria-label="Edit ${ek}">✎</button>
              <button class="cp" title="نسخ الصورة" aria-label="Copy ${ek}">⧉</button>
              <button class="pv" title="تكبير ومعاينة" aria-label="Preview ${ek}">🔍</button>
            </span>
          </div>
        </div>`;
      })
      .join('');
  }

  function buildAssets() {
    for (const k in A) delete A[k];
    const rawMap = (window as any).__svgaRawImages || {};
    const im =
      (window.VI && player && window.VI.images) ||
      (window.SV && window.SV.m && window.SV.m.im) ||
      {};
    for (const k in im) {
      if (window.EDIT && window.EDIT[k]) {
        A[k] = window.EDIT[k];
      } else if (rawMap[k] && rawMap[k] instanceof Uint8Array && rawMap[k][0] === 0x89) {
        A[k] = 'data:image/png;base64,' + base64(rawMap[k]);
      } else if (im[k] instanceof Uint8Array) {
        const d = im[k];
        const mt =
          d[0] === 0xff && d[1] === 0xd8
            ? 'image/jpeg'
            : d[0] === 0x52 && d.length >= 12 && d[8] === 0x57
              ? 'image/webp'
              : 'image/png';
        A[k] = `data:${mt};base64,` + base64(d);
      } else {
        const s = im[k];
        if (typeof s === 'string') {
          A[k] = /^data:|^http/.test(s) ? s : 'data:image/png;base64,' + s;
        }
      }
    }
    if (!Object.keys(A).length && (window as any).__lottieData?.assets) {
      ((window as any).__lottieData.assets as any[]).forEach((asset, idx) => {
        if (asset && typeof asset.p === 'string' && /^data:image\/|^https?:|^blob:/.test(asset.p)) {
          const key = String(asset.id || `img_${idx}`);
          A[key] = asset.p;
        }
      });
    }
    const wmLayers: any[] = (window as any).__WATERMARK_LAYERS || [];
    for (const wm of wmLayers) {
      if (wm && wm.imageKey && wm.dataUrl) {
        A[wm.imageKey] = (window.EDIT && window.EDIT[wm.imageKey]) || wm.dataUrl;
      }
    }
    if (S && S._vapSlotReplacements) {
      try {
        const effSlots = (window as any).__getEffectiveVapSlots?.(S) || [];
        for (const sl of effSlots) {
          const rep = S._vapSlotReplacements[sl.srcId];
          if (rep && rep.active && rep.dataUrl) {
            A[sl.assetKey] = rep.dataUrl;
          } else if (S.meta && S._vapOrigSilhouettes?.[sl.srcId]) {
            A[sl.assetKey] = S._vapOrigSilhouettes[sl.srcId];
          }
        }
      } catch (_) {}
    }
    const qVal = ($('#q') as HTMLInputElement)?.value || '';
    renderAssetCards(qVal);
  }

  (window as any).__getMotionAssets = () => ({ ...A });

  (window as any).__downloadAllImageAssets = async () => {
    const keys = Object.keys(A);
    if (!keys.length) {
      toast('No image assets available to download');
      return;
    }
    try {
      const z = new window.JSZip();
      for (const k of keys) {
        const url = A[k];
        if (!url) continue;
        const blob = await (await fetch(url)).blob();
        const fileName = /\.(png|jpe?g|webp|gif)$/i.test(k) ? k : `${k}.png`;
        z.file(fileName, blob);
      }
      const base = cur ? cur.name.replace(/\.[^.]+$/, '') : 'assets';
      const autoCertCfg = loadCertificateAutoSettings();
      if (autoCertCfg.enabled && autoCertCfg.embedInZipArchives) {
        const certRec = issueGiftCertificate({
          giftName: base,
          fileFormat: 'ZIP',
          sourceStudio: 'منصة المصمم أحمد للهدايا',
        });
        await injectCertificateIntoJsZipInstance(z, certRec);
      }
      const zipBlob: any = await z.generateAsync({ type: 'blob' });
      zipBlob.__certAlreadyEmbedded = true;
      await dl(zipBlob, `${base}_images.zip`);
    } catch (e: any) {
      toast(e?.message || 'Could not download image assets');
    }
  };

  (window as any).__downloadAudioAsset = async () => {
    const a = window.finalAudio && window.finalAudio();
    if (!a || (!a.bytes && !a.buf)) {
      toast('No audio asset in this file');
      return;
    }
    let dataBytes = a.bytes;
    if (!dataBytes && a.buf && typeof (window as any).mp3For === 'function') {
      try {
        dataBytes = await (window as any).mp3For(a);
      } catch (_) {}
    }
    if (!dataBytes) {
      toast('No audio asset in this file');
      return;
    }
    const base = cur ? cur.name.replace(/\.[^.]+$/, '') : 'audio';
    const isMpeg = a.isMp3 || (dataBytes[0] === 0x49 && dataBytes[1] === 0x44 && dataBytes[2] === 0x33) || (dataBytes[0] === 0xff && (dataBytes[1] & 0xe0) === 0xe0);
    const ext = isMpeg ? 'mp3' : 'wav';
    const audBlob: any = new Blob([dataBytes], { type: isMpeg ? 'audio/mpeg' : 'audio/wav' });
    await dl(audBlob, `${base}.${ext}`);
  };

  (window as any).__executeBatchImageOps = async (batchState: any) => {
    if (!batchState || !batchState.items) return;
    const itemEntries = Object.values(batchState.items) as any[];
    let opsApplied = 0;

    for (const op of itemEntries) {
      const key = op.key;
      if (!A[key]) continue;

      if (op.markedForDelete) {
        const origIm = await imgOf(A[key]);
        const W = Math.max(1, origIm?.naturalWidth || 1);
        const H = Math.max(1, origIm?.naturalHeight || 1);
        const c = mk(W, H);
        const transparentUrl = c.toDataURL('image/png');
        await applyEdit(transparentUrl, key);
        if ((window as any).__lottieData?.assets) {
          ((window as any).__lottieData.assets as any[]).forEach((asset, idx) => {
            const ak = String(asset?.id || `img_${idx}`);
            if (ak === key) asset.p = transparentUrl;
          });
        }
        delete A[key];
        if (Array.isArray((window as any).__WATERMARK_LAYERS)) {
          (window as any).__WATERMARK_LAYERS = (window as any).__WATERMARK_LAYERS.filter(
            (w: any) => w.imageKey !== key
          );
          (window as any).__syncStageWatermarks?.();
        }
        opsApplied++;
        continue;
      }

      let currentUrl = op.replacementDataUrl || A[key];
      const needsPixelPass = !!op.replacementDataUrl || !!batchState.removeBackground;

      if (needsPixelPass) {
        const origIm = await imgOf(A[key]);
        const newIm = await imgOf(currentUrl);
        if (newIm) {
          const W = Math.max(1, origIm?.naturalWidth || newIm.naturalWidth || 1);
          const H = Math.max(1, origIm?.naturalHeight || newIm.naturalHeight || 1);
          const c = mk(W, H);
          const ctx = c.getContext('2d', { willReadFrequently: true });
          ctx.clearRect(0, 0, W, H);
          ctx.drawImage(newIm, 0, 0, W, H);

          if (batchState.removeBackground) {
            const imgData = ctx.getImageData(0, 0, W, H);
            removeImageBackgroundData(imgData.data, W, H, 38);
            ctx.putImageData(imgData, 0, 0);
          }

          currentUrl = c.toDataURL('image/png');
          A[key] = currentUrl;
          await applyEdit(currentUrl, key);
          if ((window as any).__lottieData?.assets) {
            ((window as any).__lottieData.assets as any[]).forEach((asset, idx) => {
              const ak = String(asset?.id || `img_${idx}`);
              if (ak === key) asset.p = currentUrl;
            });
          }
          opsApplied++;
        }
      }

      const trimmedNewName = (op.newName || '').trim();
      if (trimmedNewName && trimmedNewName !== key) {
        const renamed = renameAssetKeyInPlace(key, trimmedNewName);
        if (renamed.ok) opsApplied++;
      }
    }

    // Reload live Lottie canvas if active
    if (anim && (window as any).__lottieData && typeof lottie !== 'undefined') {
      try {
        const v = $('#view');
        const container = v?.querySelector('div');
        if (container) {
          anim.destroy();
          container.innerHTML = '';
          anim = lottie.loadAnimation({
            container,
            renderer: 'canvas',
            loop: true,
            autoplay: !(S && S.paused),
            animationData: (window as any).__lottieData,
          });
          syncPreviewSize(S?.w, S?.h);
        }
      } catch (_) {}
    }

    const qVal = ($('#q') as HTMLInputElement)?.value || '';
    renderAssetCards(qVal);

    // Update Image Count badge in #info if present
    const infoSpans = $$('#info span');
    for (const sp of infoSpans) {
      if (sp.textContent && sp.textContent.startsWith('Image Count:')) {
        sp.textContent = `Image Count: ${Object.keys(A).length}`;
      }
    }

    toast(`Batch executed (${opsApplied} asset updates applied)`);
  };

  function paintStageWatermarkShineCanvases() {
    if (isStageExportFrozen(window as any)) return;
    const overlay = document.getElementById('stageWatermarkOverlay');
    if (!overlay) return;
    const layers: AppliedWatermarkLayer[] = (window as any).__WATERMARK_LAYERS || [];
    if (!layers.length) return;
    const hasShineWm = layers.some((ly) => ly?.shine?.enabled);
    if (!hasShineWm) return;
    const getCurFrame = (window as any).__getActiveComposerPlaybackFrame;
    const { frame: activeF, totalFrames: activeTot } =
      typeof getCurFrame === 'function' ? getCurFrame(36) : { frame: 0, totalFrames: 36 };
    for (const ly of layers) {
      if (!ly?.shine?.enabled) continue;
      const cv = Array.from(overlay.querySelectorAll('canvas[data-wm-key]')).find(
        (el) => el.getAttribute('data-wm-key') === ly.imageKey
      ) as HTMLCanvasElement | undefined;
      if (!cv) continue;
      const src = (ly as any)._bmp || (ly as any)._img;
      if (!src) continue;
      const cw = Math.max(2, cv.width);
      const ch = Math.max(2, cv.height);
      const cx = cv.getContext('2d');
      if (!cx) continue;
      cx.clearRect(0, 0, cw, ch);
      cx.drawImage(src, 0, 0, cw, ch);
      applyLayerShineToCanvasCtx(cx, cw, ch, activeF, Math.max(36, activeTot), ly.shine);
    }
  }
  (window as any).__paintStageWatermarkShineCanvases = paintStageWatermarkShineCanvases;

  function syncStageWatermarks() {
    const v = document.getElementById('view');
    if (!v) return;
    let overlay = document.getElementById('stageWatermarkOverlay');
    const layers: AppliedWatermarkLayer[] = (window as any).__WATERMARK_LAYERS || [];
    if (!layers.length) {
      overlay?.remove();
      return;
    }
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = 'stageWatermarkOverlay';
      overlay.style.cssText =
        'position:absolute;inset:0;pointer-events:none;overflow:hidden;z-index:15;';
      v.style.position = 'relative';
      v.appendChild(overlay);
    } else if (overlay.parentElement !== v) {
      v.style.position = 'relative';
      v.appendChild(overlay);
    }

    const baseW = S?.w || layers[0]?.animWidth || 413;
    const baseH = S?.h || layers[0]?.animHeight || 413;

    overlay.innerHTML = layers
      .map((ly) => {
        const currentSrc = A[ly.imageKey] || ly.dataUrl;
        const leftPct = (ly.x / Math.max(1, baseW)) * 100;
        const topPct = (ly.y / Math.max(1, baseH)) * 100;
        const wPct = ((ly.width * (ly.scale / 100)) / Math.max(1, baseW)) * 100;
        const hPct = ((ly.height * (ly.scale / 100)) / Math.max(1, baseH)) * 100;
        const op = Math.max(0, Math.min(1, ly.opacity / 100));
        const gridOp = Math.max(0, Math.min(1, (Number(ly.gridOpacity ?? 38) || 0) / 100));
        const gridMarkup = ly.gridDataUrl
          ? `<img
            src="${ly.gridDataUrl}"
            alt=""
            data-wm-grid="${ly.imageKey}"
            style="
              position:absolute;
              inset:0;
              width:100%;
              height:100%;
              object-fit:fill;
              opacity:${gridOp};
              pointer-events:none;
            "
          />`
          : '';
        if (ly.shine?.enabled) {
          const cw = Math.max(2, Math.round(ly.width || 64));
          const ch = Math.max(2, Math.round(ly.height || 64));
          return `${gridMarkup}<canvas
            width="${cw}"
            height="${ch}"
            data-wm-key="${ly.imageKey}"
            data-wm-shine="1"
            style="
              position:absolute;
              left:${leftPct}%;
              top:${topPct}%;
              width:${wPct}%;
              height:${hPct}%;
              transform:translate(-50%, -50%) rotate(${ly.rotation}deg);
              transform-origin:center center;
              opacity:${op};
              pointer-events:none;
            "
          ></canvas>`;
        }
        return `${gridMarkup}<img
          src="${currentSrc}"
          alt="${ly.imageKey}"
          data-wm-key="${ly.imageKey}"
          style="
            position:absolute;
            left:${leftPct}%;
            top:${topPct}%;
            width:${wPct}%;
            height:${hPct}%;
            transform:translate(-50%, -50%) rotate(${ly.rotation}deg);
            transform-origin:center center;
            opacity:${op};
            object-fit:contain;
            pointer-events:none;
          "
        />`;
      })
      .join('');
    paintStageWatermarkShineCanvases();
  }

  (window as any).__syncStageWatermarks = syncStageWatermarks;

  const WATERMARK_STORAGE_KEY = 'saved_watermark_layers_v1';
  const persistWatermarkLayersToStorage = () => {
    try {
      const layers: AppliedWatermarkLayer[] = (window as any).__WATERMARK_LAYERS || [];
      const serializable = layers.map((ly) => ({
        imageKey: ly.imageKey,
        text: ly.text,
        dataUrl: ly.dataUrl,
        width: ly.width,
        height: ly.height,
        x: ly.x,
        y: ly.y,
        scale: ly.scale,
        rotation: ly.rotation,
        opacity: ly.opacity,
        animWidth: ly.animWidth,
        animHeight: ly.animHeight,
        ...(ly.gridDataUrl ? { gridDataUrl: ly.gridDataUrl, gridOpacity: ly.gridOpacity } : {}),
        ...(ly.antiAiShield !== undefined ? { antiAiShield: ly.antiAiShield } : {}),
        ...(ly.antiAiHardBake !== undefined ? { antiAiHardBake: ly.antiAiHardBake } : {}),
        ...(ly.shine ? { shine: ly.shine } : {}),
      }));
      if (serializable.length > 0) {
        localStorage.setItem(WATERMARK_STORAGE_KEY, JSON.stringify(serializable));
      } else {
        localStorage.removeItem(WATERMARK_STORAGE_KEY);
      }
    } catch (_) {}
  };

  if (!(window as any).__WATERMARK_LAYERS) {
    try {
      const rawSaved = localStorage.getItem(WATERMARK_STORAGE_KEY);
      if (rawSaved) {
        const parsed = JSON.parse(rawSaved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          (window as any).__WATERMARK_LAYERS = parsed;
          Promise.all(
            parsed.map(async (ly: any) => {
              if (!ly?.dataUrl) return;
              const im = await imgOf(ly.dataUrl);
              const bmp = im ? await createImageBitmap(im).catch(() => null) : null;
              ly._img = im;
              ly._bmp = bmp;
              if (ly.gridDataUrl) {
                const gim = await imgOf(ly.gridDataUrl);
                const gbmp = gim ? await createImageBitmap(gim).catch(() => null) : null;
                ly._gridImg = gim;
                ly._gridBmp = gbmp;
              }
            })
          ).then(() => {
            syncStageWatermarks();
            try {
              window.dispatchEvent(new CustomEvent('watermarklayerschange'));
            } catch (_) {}
          });
        }
      }
    } catch (_) {}
  }

  (window as any).__applyWatermarkLayer = async (
    layer: AppliedWatermarkLayer,
    opts?: { silent?: boolean }
  ) => {
    if (!layer || !layer.imageKey || !layer.dataUrl) return;
    const key = layer.imageKey;
    A[key] = layer.dataUrl;
    (window.EDIT = window.EDIT || {})[key] = layer.dataUrl;

    const existingList: AppliedWatermarkLayer[] = (window as any).__WATERMARK_LAYERS || [];
    const im = await imgOf(layer.dataUrl);
    const bmp = im ? await createImageBitmap(im).catch(() => null) : null;
    const gim = layer.gridDataUrl ? await imgOf(layer.gridDataUrl) : null;
    const gbmp = gim ? await createImageBitmap(gim).catch(() => null) : null;
    const enrichedLayer = {
      ...layer,
      _img: im,
      _bmp: bmp,
      ...(gim ? { _gridImg: gim, _gridBmp: gbmp } : {}),
    };
    const idx = existingList.findIndex((w) => w.imageKey === key);
    if (idx >= 0) {
      existingList[idx] = enrichedLayer;
    } else {
      existingList.push(enrichedLayer);
    }
    (window as any).__WATERMARK_LAYERS = existingList;
    persistWatermarkLayersToStorage();

    if (window.SV && bmp) {
      window.SV.bm[key] = bmp;
    }

    const qVal = ($('#q') as HTMLInputElement)?.value || '';
    renderAssetCards(qVal);

    const infoSpans = $$('#info span');
    for (const sp of infoSpans) {
      if (sp.textContent && sp.textContent.startsWith('Image Count:')) {
        sp.textContent = `Image Count: ${Object.keys(A).length}`;
      }
    }

    syncStageWatermarks();
    try {
      window.dispatchEvent(new CustomEvent('watermarklayerschange'));
    } catch (_) {}
    if (!opts?.silent) {
      toast(`Watermark "${key}" added as top layer`);
    }
  };

  (window as any).__getWatermarkLayersSnapshot = () => {
    const layers: AppliedWatermarkLayer[] = (window as any).__WATERMARK_LAYERS || [];
    return layers.map((ly) => ({
      imageKey: ly.imageKey,
      text: ly.text,
      dataUrl: ly.dataUrl,
      width: ly.width,
      height: ly.height,
      x: ly.x,
      y: ly.y,
      scale: ly.scale,
      rotation: ly.rotation,
      opacity: ly.opacity,
      animWidth: ly.animWidth,
      animHeight: ly.animHeight,
      ...(ly.gridDataUrl ? { gridDataUrl: ly.gridDataUrl, gridOpacity: ly.gridOpacity } : {}),
      ...(ly.antiAiShield !== undefined ? { antiAiShield: ly.antiAiShield } : {}),
      ...(ly.antiAiHardBake !== undefined ? { antiAiHardBake: ly.antiAiHardBake } : {}),
      ...(ly.shine ? { shine: ly.shine } : {}),
    }));
  };

  (window as any).__setWatermarkShineConfig = (imageKey: string, shine?: LayerShineConfig) => {
    const layers: AppliedWatermarkLayer[] = (window as any).__WATERMARK_LAYERS || [];
    const target = layers.find((ly) => ly.imageKey === imageKey);
    if (!target) return;
    target.shine = shine;
    persistWatermarkLayersToStorage();
    syncStageWatermarks();
    paintStageWatermarkShineCanvases();
    try {
      window.dispatchEvent(new CustomEvent('watermarklayerschange'));
    } catch (_) {}
  };

  (window as any).__getAssetShinesSnapshot = (): Record<string, LayerShineConfig> => {
    const map = (S && S._assetShines) || {};
    return { ...map };
  };

  (window as any).__setAssetShineConfig = (assetKey: string, shine?: LayerShineConfig) => {
    if (!S || !assetKey) return;
    S._assetShines = S._assetShines || {};
    if (shine && shine.enabled) {
      S._assetShines[assetKey] = shine;
    } else {
      delete S._assetShines[assetKey];
    }
    const curF = Math.max(
      0,
      Number(
        (window as any).__svgaCurrentFrame ??
          (window.SVP as any)?.currentFrame ??
          (window as any).__currentAnimationStepIdx ??
          0
      ) || 0
    );
    if (window.SVP) {
      syncSvgaAssetShineTexturesForPlayer(window.SVP, curF);
      try {
        if (S.paused) {
          window.SVP.stepToFrame?.(curF, false);
        }
        window.SVP._renderer?.drawFrame?.(curF);
      } catch (_) {}
    }
    if (typeof S._repaintCurrent === 'function') {
      try {
        S._repaintCurrent();
      } catch (_) {}
    }
    if (S.meta && typeof (window as any).__repaintVapStageNow === 'function') {
      S._vapPreviewDirty = true;
      (window as any).__repaintVapStageNow(S);
    }
    (window as any).__primaryShineMaskSeq = ((window as any).__primaryShineMaskSeq || 0) + 1;
    (window as any).__composerStageForceDirty = true;
    try {
      window.dispatchEvent(new CustomEvent('assetshineschange'));
    } catch (_) {}
  };

  let _assetShinesBatchRaf = 0;
  (window as any).__setAssetShinesBatch = (
    shinesPatch: Record<string, LayerShineConfig | undefined>,
    replaceAll = false
  ) => {
    if (!S || !shinesPatch || typeof shinesPatch !== 'object') return;
    if (replaceAll) {
      S._assetShines = {};
    } else {
      S._assetShines = S._assetShines || {};
    }
    for (const [ak, sh] of Object.entries(shinesPatch)) {
      if (!ak) continue;
      if (sh && sh.enabled) {
        S._assetShines[ak] = sh;
      } else {
        delete S._assetShines[ak];
      }
    }
    if (_assetShinesBatchRaf) cancelAnimationFrame(_assetShinesBatchRaf);
    _assetShinesBatchRaf = requestAnimationFrame(() => {
      _assetShinesBatchRaf = 0;
      if (isStageExportFrozen(window as any)) return;
      const curF = Math.max(
        0,
        Number(
          (window as any).__svgaCurrentFrame ??
            (window.SVP as any)?.currentFrame ??
            (window as any).__currentAnimationStepIdx ??
            0
          ) || 0
      );
      if (window.SVP) {
        syncSvgaAssetShineTexturesForPlayer(window.SVP, curF);
        try {
          if (S.paused) {
            window.SVP.stepToFrame?.(curF, false);
          }
          window.SVP._renderer?.drawFrame?.(curF);
        } catch (_) {}
      }
      if (typeof S._repaintCurrent === 'function') {
        try {
          S._repaintCurrent();
        } catch (_) {}
      }
      if (S.meta && typeof (window as any).__repaintVapStageNow === 'function') {
        S._vapPreviewDirty = true;
        (window as any).__repaintVapStageNow(S);
      }
      (window as any).__primaryShineMaskSeq = ((window as any).__primaryShineMaskSeq || 0) + 1;
      (window as any).__composerStageForceDirty = true;
    });
    try {
      window.dispatchEvent(new CustomEvent('assetshineschange'));
    } catch (_) {}
  };

  (window as any).__removeWatermarkLayerByKey = (imageKey: string) => {
    const layers: AppliedWatermarkLayer[] = (window as any).__WATERMARK_LAYERS || [];
    const target = layers.find((ly) => ly.imageKey === imageKey);
    if (!target) return;
    delete A[target.imageKey];
    if (window.EDIT) delete window.EDIT[target.imageKey];
    if (window.SV?.bm) delete window.SV.bm[target.imageKey];
    (window as any).__WATERMARK_LAYERS = layers.filter((ly) => ly.imageKey !== imageKey);
    persistWatermarkLayersToStorage();
    syncStageWatermarks();
    const qVal = ($('#q') as HTMLInputElement)?.value || '';
    renderAssetCards(qVal);
    try {
      window.dispatchEvent(new CustomEvent('watermarklayerschange'));
    } catch (_) {}
    toast('🗑️ تمت إزالة العلامة المائية');
  };

  (window as any).__clearWatermarkLayers = (silent = false) => {
    const layers: AppliedWatermarkLayer[] = (window as any).__WATERMARK_LAYERS || [];
    for (const ly of layers) {
      delete A[ly.imageKey];
      if (window.EDIT) delete window.EDIT[ly.imageKey];
      if (window.SV?.bm) delete window.SV.bm[ly.imageKey];
    }
    (window as any).__WATERMARK_LAYERS = [];
    persistWatermarkLayersToStorage();
    syncStageWatermarks();
    const qVal = ($('#q') as HTMLInputElement)?.value || '';
    renderAssetCards(qVal);
    try {
      window.dispatchEvent(new CustomEvent('watermarklayerschange'));
    } catch (_) {}
    if (!silent) toast('Watermark removed');
  };

  (window as any).__replaceWatermarkImage = async (imageKey: string, file: File) => {
    const layers: AppliedWatermarkLayer[] = (window as any).__WATERMARK_LAYERS || [];
    const existing = layers.find((ly) => ly.imageKey === imageKey);
    if (!existing || !file) return false;
    try {
      const dataUrl: string = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read watermark replacement file'));
        reader.readAsDataURL(file);
      });
      const im = await imgOf(dataUrl);
      if (!im) throw new Error('تعذر قراءة الصورة الجديدة');
      const prevW = Math.max(8, Math.round(existing.width || im.naturalWidth || 120));
      const prevH = Math.max(8, Math.round(existing.height || prevW));
      const rFit = Math.min(
        prevW / Math.max(1, im.naturalWidth),
        prevH / Math.max(1, im.naturalHeight)
      );
      const nextWidth = Math.max(8, Math.round(Math.max(1, im.naturalWidth) * rFit));
      const nextHeight = Math.max(8, Math.round(Math.max(1, im.naturalHeight) * rFit));
      const updatedLayer: AppliedWatermarkLayer = {
        ...existing,
        dataUrl,
        width: nextWidth,
        height: nextHeight,
      };
      await (window as any).__applyWatermarkLayer(updatedLayer, { silent: true });
      toast(`✅ تم استبدال صورة العلامة المائية بـ "${file.name}"`);
      return true;
    } catch (err: any) {
      toast(`❌ تعذر استبدال صورة العلامة: ${err?.message || err}`);
      return false;
    }
  };

  const qInput = $('#q') as HTMLInputElement | null;
  if (qInput) {
    qInput.oninput = (e: any) => {
      renderAssetCards(e.target.value);
    };
  }
  let origPreChromaAssets: Record<string, string> = {};

  function syncVideoChromaPreview() {
    const v = document.getElementById('view');
    if (!v) return;
    const cfg: ChromaKeyConfig = (window as any).__chromaKey;
    const existingCv = document.getElementById('chromaLiveCanvas') as HTMLCanvasElement | null;

    if (!S || !S.vid || S.meta || !cfg || !cfg.enabled) {
      if (existingCv) existingCv.remove();
      if (S && S.vid && !S.meta) {
        S.vid.style.cssText = '';
        syncPreviewSize();
      }
      return;
    }

    const m = S.vid as HTMLVideoElement;
    const [cw, ch] = getPreviewChromaDims(S.w || 360, S.h || 360);

    let cv = existingCv;
    if (!cv || !cv.isConnected) {
      cv = mk(cw, ch);
      cv.id = 'chromaLiveCanvas';
      cv.style.background = 'transparent';
      v.appendChild(cv);
      const ctx = cv.getContext('2d', { willReadFrequently: true });
      const activeSource = S;
      let lastVideoTime = -1;
      let lastChromaKeyStr = '';
      let lastDrawMs = 0;
      (function loopVideoChroma() {
        if (activeSource !== S || !cv || !cv.isConnected || !(window as any).__chromaKey?.enabled) return;
        const isConvertActive = Boolean(document.getElementById('convert')?.classList.contains('on'));
        const step = resolvePreviewLoopStep({
          convertVisible: isConvertActive,
          documentHidden: document.hidden,
          frozen: isStageExportFrozen(window as any),
          paused: m.paused,
        });
        if (!step.shouldRender) {
          window.setTimeout(loopVideoChroma, step.sleepMs);
          return;
        }
        const curCfg = (window as any).__chromaKey;
        const cfgStr = `${curCfg?.keyColor || ''}_${curCfg?.similarity ?? 42}_${curCfg?.smoothness ?? 14}_${curCfg?.spillSuppression ?? 65}_${curCfg?.edgeChoke ?? 1}_${curCfg?.decontaminate ?? 88}`;
        const timeOrCfgChanged = m.currentTime !== lastVideoTime || cfgStr !== lastChromaKeyStr;
        if (m.readyState >= 2 && ctx && timeOrCfgChanged) {
          lastVideoTime = m.currentTime;
          lastChromaKeyStr = cfgStr;
          lastDrawMs = performance.now();
          ctx.clearRect(0, 0, cv.width, cv.height);
          ctx.drawImage(m, 0, 0, cv.width, cv.height);
          applyChromaKeyToContext(ctx, cv.width, cv.height, curCfg);
        }
        if (step.useRaf && !m.paused) {
          requestAnimationFrame(loopVideoChroma);
        } else {
          window.setTimeout(loopVideoChroma, step.sleepMs);
        }
      })();
    } else if (cv.width !== cw || cv.height !== ch) {
      cv.width = cw;
      cv.height = ch;
    }

    m.style.cssText =
      'position:absolute;width:2px;height:2px;opacity:0.001;pointer-events:none;left:0;top:0;z-index:-1';
    syncPreviewSize();
  }

  (window as any).__applyChromaKeyToStageAndAssets = async (cfg: ChromaKeyConfig) => {
    (window as any).__chromaKey = cfg || INITIAL_CHROMA_KEY;

    // 1. Handle SVGA / Lottie Image Assets (A[k])
    const assetKeys = Object.keys(A);
    if (assetKeys.length > 0) {
      if (cfg && cfg.enabled && cfg.applyToLayers !== false) {
        // Backup pristine assets first
        for (const k of assetKeys) {
          if (!origPreChromaAssets[k] && A[k]) {
            origPreChromaAssets[k] = A[k];
          }
        }
        let processed = 0;
        for (const k of assetKeys) {
          const baseSrc = origPreChromaAssets[k] || A[k];
          if (!baseSrc) continue;
          const im = await imgOf(baseSrc);
          if (!im) continue;
          const W = Math.max(1, im.naturalWidth || 1);
          const H = Math.max(1, im.naturalHeight || 1);
          const c = mk(W, H);
          const ctx = c.getContext('2d', { willReadFrequently: true });
          ctx.clearRect(0, 0, W, H);
          ctx.drawImage(im, 0, 0, W, H);
          applyChromaKeyToContext(ctx, W, H, cfg);
          const keyedUrl = c.toDataURL('image/png');
          A[k] = keyedUrl;
          await applyEdit(keyedUrl, k);
          if ((window as any).__lottieData?.assets) {
            ((window as any).__lottieData.assets as any[]).forEach((asset, idx) => {
              const ak = String(asset?.id || `img_${idx}`);
              if (ak === k) asset.p = keyedUrl;
            });
          }
          processed++;
        }
        const qVal = ($('#q') as HTMLInputElement)?.value || '';
        renderAssetCards(qVal);
        if (processed > 0) {
          toast(`✨ تمت إزالة الكروما الخضراء من ${processed} طبقة بنجاح`);
        }
      } else if (Object.keys(origPreChromaAssets).length > 0) {
        // Restore original assets when Chroma Key is turned off
        for (const [k, origUrl] of Object.entries(origPreChromaAssets)) {
          if (!A[k]) continue;
          A[k] = origUrl;
          if (window.EDIT) delete window.EDIT[k];
          await applyEdit(origUrl, k);
          if ((window as any).__lottieData?.assets) {
            ((window as any).__lottieData.assets as any[]).forEach((asset, idx) => {
              const ak = String(asset?.id || `img_${idx}`);
              if (ak === k) asset.p = origUrl;
            });
          }
        }
        origPreChromaAssets = {};
        const qVal = ($('#q') as HTMLInputElement)?.value || '';
        renderAssetCards(qVal);
        toast('↺ تمت استعادة ألوان الطبقات الأصلية');
      }

      // Reload Lottie player if active
      if (anim && (window as any).__lottieData && typeof lottie !== 'undefined') {
        try {
          const v = $('#view');
          const container = v?.querySelector('div');
          if (container) {
            anim.destroy();
            container.innerHTML = '';
            anim = lottie.loadAnimation({
              container,
              renderer: 'canvas',
              loop: true,
              autoplay: !(S && S.paused),
              animationData: (window as any).__lottieData,
            });
            syncPreviewSize();
          }
        } catch (_) {}
      }
    } else if (cfg && cfg.enabled) {
      toast('✨ تم تفعيل إزالة الكروما الخضراء على العرض والتصدير');
    } else {
      toast('↺ تم إيقاف إزالة الكروما الخضراء');
    }

    // 2. Sync live video / animated image stage preview
    syncVideoChromaPreview();
    if (S && typeof S._repaintCurrent === 'function') {
      S._repaintCurrent();
    }
    (window as any).__primaryShineMaskSeq = ((window as any).__primaryShineMaskSeq || 0) + 1;
  };

  function prep(f) {
    cur = f;
    (window as any).__currentMotionFile = f;
    sessionSticky.beginFileLoad(f);
    if (sessionSticky.shouldAutoPopulate('zoom', f)) {
      userAdjustedZoom = false;
      previewZoom = 1;
    }
    origPreChromaAssets = {};
    if (window.SVP) {
      try {
        window.SVP.pauseAnimation?.();
        window.SVP.clear?.();
      } catch (_) {}
      window.SVP = null;
    }
    if (player) {
      try {
        player.pauseAnimation?.();
        player.clear?.();
      } catch (_) {}
      player = null;
    }
    S = null;
    anim = null;
    window.VI = null;
    (window as any).__lottieData = null;
    window.EDIT = {};
    (window as any).__svgaAssetKeyRenamed = false;
    const vapMasksEl = document.getElementById('vapDynamicMasksPanel');
    if (vapMasksEl) {
      vapMasksEl.style.display = 'none';
      vapMasksEl.innerHTML = '';
    }
    if (!(window as any).__silentBatchMode) show('convert');
    const v = $('#view');
    v.innerHTML = '';
    v.style.border = '0';
    v.classList.add('loaded');
    const curB = (window as any).__getGiftBg?.();
    if (curB) (window as any).__applyGiftBg?.(curB.val, curB.type === 'image');
    (window as any).__reapplyStageEdgeFeather?.();
    $('#assets').innerHTML = '';
    $('#pp').textContent = 'Pause';
    return v;
  }
  function fin() {
    if (S) S._finDone = true;
    sessionSticky.runProgrammatic(() => {
      if (sessionSticky.shouldAutoPopulate('w', cur)) $('#w').value = S.w;
      if (sessionSticky.shouldAutoPopulate('h', cur)) $('#h').value = S.h;
      if (sessionSticky.shouldAutoPopulate('fps', cur)) $('#fps').value = Math.round(S.fps) || 15;
    });
    if (sessionSticky.shouldAutoPopulate('zoom', cur) && !userAdjustedZoom && S && S.w > 0 && S.h > 0) {
      previewZoom = getAutoDefaultZoom(S.w, S.h);
    }
    syncPreviewSize();
    (window as any).__syncSeekTimeUi?.();
    if (typeof (window as any).__rehydrateSessionVisualsOnSource === 'function') {
      queueMicrotask(() => {
        if (S) {
          void (window as any).__rehydrateSessionVisualsOnSource(S);
        }
      });
    } else if (S && !S.meta) {
      queueMicrotask(() => {
        if (S && !S.meta) {
          (window as any).__refreshVapDynamicMasksPanel?.(S);
          (window as any).__emitVapMasksChange?.(S);
        }
      });
    }
  }
  async function lot(data, f, v, fmt) {
    if (!data || typeof data !== 'object') throw Error('Invalid Lottie JSON');
    const lw = Math.max(1, Math.round(Number(data.w) || 500)),
      lh = Math.max(1, Math.round(Number(data.h) || 500)),
      lfr = Math.max(1, Math.min(120, Number(data.fr) || 30)),
      lip = Number(data.ip) || 0,
      lop = Number(data.op) > lip ? Number(data.op) : lip + lfr;
    data.w = lw;
    data.h = lh;
    data.fr = lfr;
    data.ip = lip;
    data.op = lop;
    (window as any).__lottieData = data;
    const s = Math.min(2, 400 / Math.max(lw, lh)),
      d = document.createElement('div');
    d.style.cssText = 'width:' + lw * s + 'px;height:' + lh * s + 'px';
    v.appendChild(d);
    anim = lottie.loadAnimation({
      container: d,
      renderer: 'canvas',
      loop: true,
      autoplay: true,
      animationData: data,
    });
    await new Promise((resolve) => {
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        clearTimeout(tm);
        resolve(undefined);
      };
      const tm = setTimeout(finish, 2500);
      if (anim.isLoaded && d.querySelector('canvas')) {
        finish();
      } else {
        const onDom = () => {
          const hasExtImg = Array.isArray(data.assets) && data.assets.some((a) => a && a.p && !a.e);
          if (hasExtImg) {
            try {
              anim.addEventListener?.('loaded_images', () => setTimeout(finish, 30));
              setTimeout(finish, 1000);
            } catch {
              finish();
            }
          } else {
            finish();
          }
        };
        try {
          anim.addEventListener?.('DOMLoaded', onDom);
        } catch {
          finish();
        }
      }
    });
    const totalFrames = Math.max(1, Math.round(lop - lip));
    S = {
      w: lw,
      h: lh,
      fps: lfr,
      n: totalFrames,
      set: async (i) => {
        const clampedFrame = Math.max(0, Math.min(totalFrames - 1, i));
        (window as any).__currentAnimationStepIdx = clampedFrame;
        anim.goToAndStop(clampedFrame, true);
        await sleep(0);
      },
      draw: (c, W, H) => {
        const lc = d.querySelector('canvas');
        if (lc) c.drawImage(lc, 0, 0, W, H);
      },
      stop: () => anim.pause(),
      go: () => anim.play(),
    };
    info({
      Format: fmt,
      Resolution: lw + ' × ' + lh,
      'Frame Rate': lfr + ' FPS',
      Duration: (S.n / lfr).toFixed(2) + ' S',
      Layers: (data.layers || []).length,
      'File Size': formatOriginalFileSize((f as any).__originalSize ?? f.size),
      'File Name': f.name,
    });
    fin();
    buildAssets();
  }
  async function openDot(f) {
    const v = prep(f);
    try {
      await LIBS.all;
      if (typeof lottie === 'undefined') throw Error('Lottie library could not load');
      const z = await JSZip.loadAsync(f);
      const findZipFile = (candidate: string) => {
        if (!candidate) return null;
        if (z.file(candidate)) return z.file(candidate);
        const norm = candidate.replace(/^\/+/, '');
        if (z.file(norm)) return z.file(norm);
        const key = Object.keys(z.files).find((k) => k.replace(/^\/+/, '').toLowerCase() === norm.toLowerCase());
        return key ? z.file(key) : null;
      };
      let p = null;
      const manFile = findZipFile('manifest.json');
      if (manFile) {
        try {
          const man = JSON.parse(await manFile.async('string'));
          const id = man?.animations?.[0]?.id;
          if (id) {
            p =
              findZipFile('animations/' + id + '.json') ||
              findZipFile('a/' + id + '.json') ||
              findZipFile(id + '.json');
          }
        } catch {}
      }
      if (!p) {
        const fallbackAnimKey = Object.keys(z.files).find(
          (k) => !/__MACOSX/.test(k) && /\.json$/i.test(k) && !/(?:^|\/)manifest\.json$/i.test(k)
        );
        if (fallbackAnimKey) p = z.file(fallbackAnimKey);
      }
      if (!p) throw Error('No Lottie animation JSON found inside .lottie archive');
      const data = JSON.parse(await p.async('string'));
      for (const a of data.assets || []) {
        if (a && a.p && !a.e && !String(a.p).startsWith('data:')) {
          const n = String(a.p).replace(/^\/+/, ''),
            uClean = String(a.u || '').replace(/^\/+|\/+$/g, '');
          const baseN = n.split('/').pop() || n;
          const fl =
            (uClean ? findZipFile(uClean + '/' + n) : null) ||
            findZipFile('images/' + n) ||
            findZipFile('i/' + n) ||
            findZipFile(n) ||
            findZipFile('images/' + baseN) ||
            findZipFile('i/' + baseN);
          if (fl) {
            const x = n.split('.').pop()?.toLowerCase() || 'png';
            const mime =
              x === 'jpg' || x === 'jpeg'
                ? 'image/jpeg'
                : x === 'svg'
                  ? 'image/svg+xml'
                  : x === 'webp'
                    ? 'image/webp'
                    : x === 'gif'
                      ? 'image/gif'
                      : 'image/png';
            a.p = 'data:' + mime + ';base64,' + (await fl.async('base64'));
            a.u = '';
            a.e = 1;
          }
        }
      }
      await lot(data, f, v, 'DotLottie');
    } catch (e) {
      const msg = 'Could not open this DotLottie: ' + (e.message || e);
      (window as any).__lastLoadError = msg;
      v.textContent = msg;
    }
  }
  async function openSeq(f) {
    const v = prep(f);
    try {
      const z = await JSZip.loadAsync(f),
        allFiles = Object.keys(z.files).filter((n) => !/__MACOSX/.test(n));
      if (allFiles.some((n) => /(?:^|\/)movie\.spec$/i.test(n))) {
        return openSvga(f);
      }
      if (
        allFiles.some((n) => /(?:^|\/)manifest\.json$/i.test(n)) &&
        allFiles.some((n) => /(?:^|\/)(?:animations|a)\/.+\.json$/i.test(n))
      ) {
        return openDot(f);
      }
      const vidEntry = allFiles.find((n) => /\.(mp4|mov|webm|vap|yyeva)$/i.test(n)),
        names = allFiles
          .filter((n) => /\.(png|jpe?g|webp)$/i.test(n))
          .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
      if (vidEntry && (!names.length || allFiles.some((n) => /\.json$/i.test(n)))) {
        const vb = await z.file(vidEntry).async('blob');
        const extMatch = vidEntry.split('.').pop().toLowerCase();
        const vf = new File([vb], f.name.replace(/\.zip$/i, '.' + (extMatch || 'vap')), {
          type: extMatch === 'webm' ? 'video/webm' : extMatch === 'mov' ? 'video/quicktime' : 'video/mp4',
        });
        for (const jn of allFiles.filter((n) => /\.json$/i.test(n))) {
          try {
            const parsed = JSON.parse(await z.file(jn).async('string'));
            const zm = metaFromAnyObject(parsed);
            if (zm) {
              vf.__zipMeta = zm;
              break;
            }
          } catch (_) {}
        }
        return load(vf);
      }
      if (!names.length) throw Error('No images found in this ZIP');
      const bm = [];
      for (const n of names) {
        try {
          const extN = n.split('.').pop()?.toLowerCase() || 'png';
          const mime = extN === 'webp' ? 'image/webp' : extN === 'jpg' || extN === 'jpeg' ? 'image/jpeg' : 'image/png';
          const rawBlob = await z.file(n).async('blob');
          bm.push(await createImageBitmap(new Blob([rawBlob], { type: mime })));
        } catch (_) {}
      }
      if (!bm.length) throw Error('No readable images found in this ZIP');
      const c = mk(bm[0].width, bm[0].height),
        x = c.getContext('2d');
      v.appendChild(c);
      let i = 0,
        run = true;
      const paintIdx = (idx) => {
        (window as any).__currentAnimationStepIdx = idx;
        if (isStageExportFrozen(window as any) || !x || !bm[idx]) return;
        x.clearRect(0, 0, c.width, c.height);
        x.drawImage(bm[idx], 0, 0, c.width, c.height);
      };
      paintIdx(0);
      const tk = setInterval(() => {
        if (!document.body.contains(c)) return clearInterval(tk);
        if (!run || document.hidden || isStageExportFrozen(window as any) || !document.getElementById('convert')?.classList.contains('on')) return;
        paintIdx(i);
        i = (i + 1) % bm.length;
      }, 40);
      S = {
        w: c.width,
        h: c.height,
        fps: 25,
        n: bm.length,
        _cleanup: () => {
          clearInterval(tk);
          for (const b of bm) {
            try {
              b.close?.();
            } catch {}
          }
        },
        set: async (k) => {
          i = Math.max(0, Math.min(bm.length - 1, k));
          paintIdx(i);
        },
        draw: (cx, W, H) => {
          const curBm = bm[i] || bm[0];
          if (curBm) cx.drawImage(curBm, 0, 0, W, H);
        },
        stop: () => (run = false),
        go: () => (run = true),
      };
      info({
        Format: 'PNG Sequence ZIP',
        Resolution: S.w + ' × ' + S.h,
        Frames: bm.length,
        'File Size': formatOriginalFileSize((f as any).__originalSize ?? f.size),
        'File Name': f.name,
      });
      fin();
    } catch (e) {
      const msg = 'Could not open this ZIP: ' + (e.message || e);
      (window as any).__lastLoadError = msg;
      v.textContent = msg;
    }
  }
  async function openSvg(f) {
    const v = prep(f);
    try {
      const t = await f.text(),
        d = document.createElement('div');
      d.innerHTML = t;
      const sv = d.querySelector('svg');
      if (!sv) throw Error('Not an SVG file');
      const vbParts = (sv.getAttribute('viewBox') || '').trim().split(/[ ,]+/).map(Number);
      const vbW = vbParts.length >= 4 && Number.isFinite(vbParts[2]) && vbParts[2] > 0 ? vbParts[2] : 400;
      const vbH = vbParts.length >= 4 && Number.isFinite(vbParts[3]) && vbParts[3] > 0 ? vbParts[3] : 400;
      const wAttr = (sv.getAttribute('width') || '').trim();
      const hAttr = (sv.getAttribute('height') || '').trim();
      const wParsed = wAttr && !/%/.test(wAttr) ? parseFloat(wAttr) : NaN;
      const hParsed = hAttr && !/%/.test(hAttr) ? parseFloat(hAttr) : NaN;
      const w = Math.max(1, Math.round(Number.isFinite(wParsed) && wParsed > 0 ? wParsed : vbW));
      const h = Math.max(1, Math.round(Number.isFinite(hParsed) && hParsed > 0 ? hParsed : vbH));
      sv.setAttribute('width', String(Math.min(400, w)));
      sv.setAttribute('height', String(Math.max(1, Math.round((Math.min(400, w) * h) / w))));
      v.appendChild(d);
      const isAnimatedSvg = /<(?:animate|animateTransform|animateMotion|set)\b|@keyframes|animation\s*:/i.test(t);
      const fps = isAnimatedSvg ? 20 : 15;
      const totalFrames = isAnimatedSvg ? 60 : 1;
      const renderSvgFrame = async (i) => {
        try {
          if (isAnimatedSvg && typeof sv.pauseAnimations === 'function') {
            sv.pauseAnimations();
            sv.setCurrentTime?.(i / fps);
          }
        } catch {}
        const c = sv.cloneNode(true) as SVGElement;
        c.setAttribute('width', String(w));
        c.setAttribute('height', String(h));
        if (!c.getAttribute('xmlns')) c.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
        return imgOf('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(c)));
      };
      let bmp = await renderSvgFrame(0);
      S = {
        w,
        h,
        fps,
        n: totalFrames,
        set: async (i) => {
          if (!isAnimatedSvg && bmp) return;
          bmp = await renderSvgFrame(i);
        },
        draw: (c, W, H) => bmp && c.drawImage(bmp, 0, 0, W, H),
        stop: () => {
          try {
            sv.pauseAnimations?.();
          } catch {}
        },
        go: () => {
          try {
            sv.unpauseAnimations?.();
          } catch {}
        },
      };
      info({
        Format: isAnimatedSvg ? 'SVG / SMIL' : 'SVG Vector',
        Resolution: w + ' × ' + h,
        Frames: totalFrames,
        'File Size': formatOriginalFileSize((f as any).__originalSize ?? f.size),
        'File Name': f.name,
      });
      fin();
    } catch (e) {
      const msg = 'Could not open this SVG: ' + (e.message || e);
      (window as any).__lastLoadError = msg;
      v.textContent = msg;
    }
  }
  async function openPag(f) {
    const v = prep(f);
    try {
      for (const k in A) delete A[k];
      const decoded = await decodePagWithLibpagFallback(f);
      const m = decoded.svgaMovie;
      const bm = {};
      (window as any).__svgaRawImages = m.im;
      (window as any).M = m;

      for (const k in m.im) {
        const d = m.im[k];
        if (!d || !d.length) continue;
        const mt =
          d[0] === 0x89 && d[1] === 0x50
            ? 'image/png'
            : d[0] === 0xff && d[1] === 0xd8
              ? 'image/jpeg'
              : d[0] === 0x52 && d.length >= 12 && d[8] === 0x57 && d[9] === 0x45 && d[10] === 0x42 && d[11] === 0x50
                ? 'image/webp'
                : 'image/png';
        try {
          const b = await createImageBitmap(new Blob([d], { type: mt }));
          bm[k] = b;
          if (mt === 'image/png') {
            A[k] = 'data:image/png;base64,' + base64(d);
          } else {
            const t = mk(b.width, b.height);
            t.getContext('2d').drawImage(b, 0, 0);
            A[k] = t.toDataURL('image/png');
          }
        } catch (err) {
          A[k] = `data:${mt};base64,` + base64(d);
        }
      }

      if (decoded.audioBytes && decoded.audioBytes.byteLength > 0 && window.AU) {
        let pagAudioCtx: AudioContext | null = null;
        try {
          pagAudioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
          const abuf = await pagAudioCtx.decodeAudioData(decoded.audioBytes.slice().buffer);
          const pagEntry = {
            name: f.name.replace(/\.[^.]+$/, '') + '.mp3',
            bytes: decoded.audioBytes,
            buf: abuf,
            mp3: true,
          };
          window.AU.orig = pagEntry;
          if (!window.AU.add && !window.AU.del) {
            window.AU.cur = pagEntry;
          }
          const audEl = $('#audBox');
          if (audEl && !window.AU.del && !window.AU.add) {
            audEl.textContent = '♪ ' + pagEntry.name + ' · ' + abuf.duration.toFixed(1) + ' s (click to edit)';
          }
          if (window.PA) {
            window.PA.dur = abuf.duration;
            window.PA.t = 0;
            window.PA.restart();
          }
        } catch (_) {
        } finally {
          if (pagAudioCtx) await pagAudioCtx.close().catch(() => {});
        }
      }

      window.SV = { m, bm, isPag: true };
      if (!m.n) m.n = Math.max(...m.sp.map((s) => s.fr.length), 1);

      const [hiW, hiH] = getHiResCanvasDims(m.w || 500, m.h || 500),
        cv = mk(hiW, hiH),
        cx = cv.getContext('2d');
      if (cx) {
        cx.imageSmoothingEnabled = true;
        cx.imageSmoothingQuality = 'high';
      }
      v.appendChild(cv);

      let i = 0,
        run = true,
        ix = 0;
      const tk = setInterval(() => {
        if (!document.body.contains(cv)) return clearInterval(tk);
        if (!run || document.hidden || isStageExportFrozen(window as any) || !document.getElementById('convert')?.classList.contains('on')) return;
        (window as any).__svgaCurrentFrame = i;
        svPaint(cx, cv.width, cv.height, i);
        if (window.PA) window.PA.sync(i / Math.max(1, m.fps));
        i = (i + 1) % Math.max(1, m.n);
      }, 1000 / Math.max(1, m.fps));

      S = {
        w: Math.round(m.w || 500),
        h: Math.round(m.h || 500),
        fps: m.fps || 30,
        n: Math.max(1, m.n || 1),
        _cleanup: () => {
          clearInterval(tk);
          for (const b of Object.values(bm)) {
            try {
              (b as any)?.close?.();
            } catch {}
          }
        },
        _repaintCurrent: () => {
          if (!isStageExportFrozen(window as any) && cx) svPaint(cx, cv.width, cv.height, ix);
        },
        set: async (k) => {
          ix = Math.max(0, Math.min(m.n - 1, k));
          i = ix;
          (window as any).__svgaCurrentFrame = ix;
          if (!isStageExportFrozen(window as any) && cx) {
            svPaint(cx, cv.width, cv.height, ix);
          }
        },
        draw: (c, W, H) => svPaint(c, W, H, ix),
        stop: () => (run = false),
        go: () => (run = true),
      };

      info({
        Format: 'PAG (Tencent Portable Animated Graphics)',
        Resolution: S.w + ' × ' + S.h,
        'Frame Rate': S.fps + ' FPS',
        Duration: (S.n / S.fps).toFixed(2) + ' S',
        Frames: S.n,
        'Image Count': Object.keys(A).length,
        'Decomposed Layers': (m.sp || []).length,
        'File Size': formatOriginalFileSize((f as any).__originalSize ?? f.size),
        'File Name': f.name,
      });
      fin();
      renderAssetCards(($('#q') as HTMLInputElement)?.value || '');
    } catch (e) {
      window.SV = null;
      const msg = 'Could not decode this PAG file: ' + (e.message || e);
      (window as any).__lastLoadError = msg;
      v.textContent = msg;
    }
  }
  const _load = load;
  const cleanFileExt = (fname: string) =>
    String(fname || '')
      .trim()
      .replace(/(?:\s*\(\d+\)|\s*\[\d+\]|\s+-\s*copy(?:\s*\(\d+\))?|\s+copy(?:\s*\d+)?|\s*-\s*نسخة(?:\s*\(\d+\))?)+$/gi, '')
      .split('.')
      .pop()
      ?.toLowerCase() || '';
  load = async function (f) {
    const ext = cleanFileExt(f.name);
    if (ext === 'lottie') return openDot(f);
    if (ext === 'pag') return openPag(f);
    if (f && typeof f.slice === 'function') {
      try {
        const hdr = new Uint8Array(await f.slice(0, 16).arrayBuffer());
        if (isPagBinary(hdr)) return openPag(f);
      } catch {}
    }
    if (ext === 'svg') return openSvg(f);
    if (ext === 'zip') return openSeq(f);
    if (window.SVGA && !SVGA.__p) {
      const o = SVGA.Player.prototype.setVideoItem;
      SVGA.Player.prototype.setVideoItem = function (vi) {
        window.VI = vi;
        return o.call(this, vi);
      };
      SVGA.__p = 1;
    }
    window.VI = null;
    await _load(f);
    if (!(window as any).__silentBatchMode) {
      setTimeout(() => {
        if (cur === f) buildAssets();
      }, 0);
    }
  };

  /* Block 5: Native Engines (SVGA 2.x, ZIP, APNG) */
  const TD = new TextDecoder(),
    inf = async (d, t) => {
      if (pako?.inflate) {
        try {
          return t === 'deflate-raw' && pako.inflateRaw ? pako.inflateRaw(d) : pako.inflate(d);
        } catch (_) {
          try {
            if (pako.inflateRaw) return pako.inflateRaw(d);
          } catch (_) {}
        }
      }
      return new Uint8Array(
        await new Response(new Blob([d]).stream().pipeThrough(new DecompressionStream(t))).arrayBuffer()
      );
    },
    inf2 = async (d) => {
      if (pako?.deflate) {
        try {
          return pako.deflate(d, { level: 9 });
        } catch (_) {}
      }
      return new Uint8Array(
        await new Response(new Blob([d]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer()
      );
    };
  class ZS {
    constructor() {
      this.files = {};
      this.q = [];
    }
    static async loadAsync(f) {
      const buf = await f.arrayBuffer(),
        v = new DataView(buf),
        u = new Uint8Array(buf);
      let e = u.length - 22;
      while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
      if (e < 0) throw Error('Not a ZIP file');
      const n = v.getUint16(e + 10, true);
      let p = v.getUint32(e + 16, true);
      const z = new ZS();
      for (let i = 0; i < n; i++) {
        const me = v.getUint16(p + 10, true),
          cs = v.getUint32(p + 20, true),
          nl = v.getUint16(p + 28, true),
          el = v.getUint16(p + 30, true),
          cl = v.getUint16(p + 32, true),
          off = v.getUint32(p + 42, true),
          name = TD.decode(u.subarray(p + 46, p + 46 + nl));
        p += 46 + nl + el + cl;
        z.files[name] = {
          name,
          async: async (t) => {
            const lo = off + 30 + v.getUint16(off + 26, true) + v.getUint16(off + 28, true);
            let d = u.subarray(lo, lo + cs);
            if (me === 8) d = await inf(d, 'deflate-raw');
            if (t === 'string') return TD.decode(d);
            if (t === 'blob') return new Blob([d]);
            if (t === 'base64') return base64(d);
            return d;
          },
        };
      }
      return z;
    }
    file(n, d) {
      if (d === undefined) return this.files[n] || null;
      this.q.push([n, d]);
    }
    async generateAsync() {
      const parts = [],
        cd = [];
      let off = 0;
      for (const [name, data] of this.q) {
        const d = new Uint8Array(data instanceof Blob ? await data.arrayBuffer() : data),
          nb = new TextEncoder().encode(name),
          c = crc32(d);
        const h = new DataView(new ArrayBuffer(30));
        h.setUint32(0, 0x04034b50, true);
        h.setUint16(4, 20, true);
        h.setUint32(14, c, true);
        h.setUint32(18, d.length, true);
        h.setUint32(22, d.length, true);
        h.setUint16(26, nb.length, true);
        parts.push(h.buffer, nb, d);
        const g = new DataView(new ArrayBuffer(46));
        g.setUint32(0, 0x02014b50, true);
        g.setUint16(4, 20, true);
        g.setUint16(6, 20, true);
        g.setUint32(16, c, true);
        g.setUint32(20, d.length, true);
        g.setUint32(24, d.length, true);
        g.setUint16(28, nb.length, true);
        g.setUint32(42, off, true);
        cd.push(g.buffer, nb);
        off += 30 + nb.length + d.length;
      }
      let cs = 0;
      for (const x of cd) cs += x.byteLength;
      const e = new DataView(new ArrayBuffer(22));
      e.setUint32(0, 0x06054b50, true);
      e.setUint16(8, this.q.length, true);
      e.setUint16(10, this.q.length, true);
      e.setUint32(12, cs, true);
      e.setUint32(16, off, true);
      return new Blob([...parts, ...cd, e.buffer], { type: 'application/zip' });
    }
  }
  window.JSZip = ZS;
  async function apngEnc(fr, W, H, fps) {
    const out = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])];
    let seq = 0;
    const ck = (t, d) => {
      const b = new Uint8Array(12 + d.length),
        v = new DataView(b.buffer);
      v.setUint32(0, d.length);
      for (let i = 0; i < 4; i++) b[4 + i] = t.charCodeAt(i);
      b.set(d, 8);
      v.setUint32(8 + d.length, crc32(b.subarray(4, 8 + d.length)));
      out.push(b);
    };
    const ih = new Uint8Array(13),
      iv = new DataView(ih.buffer);
    iv.setUint32(0, W);
    iv.setUint32(4, H);
    ih[8] = 8;
    ih[9] = 6;
    ck('IHDR', ih);
    const ac = new Uint8Array(8);
    new DataView(ac.buffer).setUint32(0, fr.length);
    ck('acTL', ac);
    for (let i = 0; i < fr.length; i++) {
      const f = new Uint8Array(26),
        v = new DataView(f.buffer);
      v.setUint32(0, seq++);
      v.setUint32(4, W);
      v.setUint32(8, H);
      v.setUint16(20, Math.round(1000 / fps));
      v.setUint16(22, 1000);
      f[24] = 1;
      ck('fcTL', f);
      const rw = W * 4 + 1,
        raw = new Uint8Array(rw * H);
      for (let y = 0; y < H; y++) raw.set(fr[i].subarray(y * W * 4, (y + 1) * W * 4), y * rw + 1);
      const z = await inf2(raw);
      if (i === 0) ck('IDAT', z);
      else {
        const d = new Uint8Array(4 + z.length);
        new DataView(d.buffer).setUint32(0, seq++);
        d.set(z, 4);
        ck('fdAT', d);
      }
    }
    ck('IEND', new Uint8Array(0));
    return new Blob(out, { type: 'image/png' });
  }
  window.SV = null;
  function getOrPaintSvgaAssetShineCanvas(
    key: string,
    srcImg: any,
    frameIdx: number,
    totalFrames: number,
    shine: LayerShineConfig
  ): HTMLCanvasElement | null {
    if (!srcImg || !shine?.enabled) return null;
    const sw = Math.max(1, Number(srcImg.width || srcImg.naturalWidth || 0));
    const sh = Math.max(1, Number(srcImg.height || srcImg.naturalHeight || 0));
    if (sw < 1 || sh < 1) return null;
    const cache = (S && (S._assetShineCanvases = S._assetShineCanvases || {})) || {};
    let cv: HTMLCanvasElement | undefined = cache[key];
    if (!cv || cv.width !== sw || cv.height !== sh) {
      cv = mk(sw, sh);
      cache[key] = cv;
    }
    const cx = cv.getContext('2d');
    if (!cx) return null;
    cx.clearRect(0, 0, sw, sh);
    cx.drawImage(srcImg, 0, 0, sw, sh);

    const trim = Math.max(0, Math.min(20, Number(shine.edgeTrimPx) || 0));
    const softPct = Math.max(
      0,
      Math.min(100, Number.isFinite(Number(shine.edgeSoftnessPct)) ? Number(shine.edgeSoftnessPct) : 75)
    );
    let preMask: HTMLCanvasElement | null = null;
    if (trim > 0.1 || softPct > 0) {
      const maskCache = (S && (S._assetShineMaskCache = S._assetShineMaskCache || {})) || {};
      const mSig = `${sw}x${sh}_${trim.toFixed(1)}_${softPct}`;
      let entry = maskCache[key];
      if (!entry || entry.sig !== mSig || entry.srcImg !== srcImg) {
        const scratch = entry?.scratch || { maskCanvas: null, maskCtx: null };
        const built = buildTrimmedSilhouetteMaskCanvas(
          srcImg,
          sw,
          sh,
          trim,
          scratch,
          softPct
        );
        entry = { sig: mSig, srcImg, scratch, maskCanvas: built };
        maskCache[key] = entry;
      }
      preMask = entry.maskCanvas || null;
    }

    applyLayerShineToCanvasCtx(
      cx,
      sw,
      sh,
      frameIdx,
      Math.max(1, totalFrames),
      shine,
      preMask
    );
    return cv;
  }

  function syncSvgaAssetShineTexturesForPlayer(pl: any, frameIdx: number) {
    if (!pl || !pl._dynamicImage) return;
    const assetShines: Record<string, LayerShineConfig> = (S && S._assetShines) || {};
    const matteKeysSet = new Set<string>();
    for (const sp of window.SV?.m?.sp || []) {
      if (sp?.mk) matteKeysSet.add(String(sp.mk).trim());
    }
    const appliedKeys: Set<string> =
      (S && (S._assetShineAppliedKeys = S._assetShineAppliedKeys || new Set<string>())) || new Set();
    const savedDyn: Record<string, any> =
      (S && (S._assetShineSavedDyn = S._assetShineSavedDyn || {})) || {};
    const totalF = Math.max(1, (window.SV?.m?.n || S?.n || 36));

    // Restore any keys whose shine was disabled or that are matte definitions
    for (const ak of Array.from(appliedKeys)) {
      const isMatteDef = ak.endsWith('.matte') || matteKeysSet.has(ak);
      if (!assetShines[ak]?.enabled || isMatteDef) {
        if (Object.prototype.hasOwnProperty.call(savedDyn, ak)) {
          pl._dynamicImage[ak] = savedDyn[ak];
          delete savedDyn[ak];
        } else {
          delete pl._dynamicImage[ak];
        }
        appliedKeys.delete(ak);
      }
    }

    for (const [ak, shCfg] of Object.entries(assetShines)) {
      if (!shCfg?.enabled) continue;
      if (ak.endsWith('.matte') || matteKeysSet.has(ak)) continue;
      if (!appliedKeys.has(ak) && Object.prototype.hasOwnProperty.call(pl._dynamicImage, ak)) {
        const prev = pl._dynamicImage[ak];
        if (prev !== S?._assetShineCanvases?.[ak]) {
          savedDyn[ak] = prev;
        }
      }
      const origImg =
        window.SV?.bm?.[ak] ||
        pl._renderer?._bitmapCache?.[ak] ||
        pl._bitmapCache?.[ak];
      if (!origImg) continue;
      const shCv = getOrPaintSvgaAssetShineCanvas(ak, origImg, frameIdx, totalF, shCfg);
      if (shCv) {
        pl._dynamicImage[ak] = shCv;
        appliedKeys.add(ak);
      }
    }
  }

  function svPaint(c, W, H, i) {
    const m = window.SV.m;
    const assetShines: Record<string, LayerShineConfig> = (S && S._assetShines) || {};
    const totalF = Math.max(1, m.n || S?.n || 36);
    c.clearRect(0, 0, W, H);
    const matteKeysSet = new Set<string>();
    const matteSpriteMap = new Map<string, any>();
    for (const sp of m.sp || []) {
      if (sp?.mk) matteKeysSet.add(String(sp.mk).trim());
    }
    for (const sp of m.sp || []) {
      const sk = sp?.key ? String(sp.key).trim() : '';
      if (sk && !sp.mk && (sk.endsWith('.matte') || matteKeysSet.has(sk))) {
        matteSpriteMap.set(sk, sp);
      }
    }

    const drawSvSprite = (targetCtx: CanvasRenderingContext2D, s: any, skipAssetShine = false) => {
      const f = s.fr[i];
      const cleanK = s.key ? String(s.key).replace(/\.matte$/i, '') : '';
      const b = window.SV.bm[s.key] || (cleanK ? window.SV.bm[cleanK] : undefined);
      if (!f || !b || f.a <= 0.001) return;
      targetCtx.globalAlpha = Math.min(1, f.a);
      targetCtx.save();
      targetCtx.transform(...f.t);
      if (f.clipPath) {
        try {
          targetCtx.clip(new Path2D(f.clipPath), 'evenodd');
        } catch {}
      }
      const shCfg = skipAssetShine ? undefined : assetShines[s.key];
      const drawSrc = shCfg?.enabled
        ? getOrPaintSvgaAssetShineCanvas(s.key, b, i, totalF, shCfg) || b
        : b;
      targetCtx.drawImage(drawSrc, f.x, f.y, f.w || b.width, f.h || b.height);
      targetCtx.restore();
    };

    const ensureMatteCanvases = () => {
      if (!(window as any).__svMatteOffC) (window as any).__svMatteOffC = mk(W, H);
      if (!(window as any).__svMatteMskC) (window as any).__svMatteMskC = mk(W, H);
      const offC: HTMLCanvasElement = (window as any).__svMatteOffC;
      const mskC: HTMLCanvasElement = (window as any).__svMatteMskC;
      if (offC.width !== W || offC.height !== H) {
        offC.width = W;
        offC.height = H;
      }
      if (mskC.width !== W || mskC.height !== H) {
        mskC.width = W;
        mskC.height = H;
      }
      return { offC, mskC, offCtx: offC.getContext('2d')!, mskCtx: mskC.getContext('2d')! };
    };

    c.save();
    c.scale(W / m.w, H / m.h);
    for (const s of m.sp) {
      const sKey = s?.key ? String(s.key).trim() : '';
      if (sKey && !s.mk && (sKey.endsWith('.matte') || matteKeysSet.has(sKey))) {
        matteSpriteMap.set(sKey, s);
        continue;
      }
      if (s?.mk && matteSpriteMap.has(String(s.mk).trim())) {
        const matteSp = matteSpriteMap.get(String(s.mk).trim());
        const { offC, mskC, offCtx, mskCtx } = ensureMatteCanvases();
        offCtx.setTransform(1, 0, 0, 1, 0, 0);
        offCtx.clearRect(0, 0, W, H);
        offCtx.save();
        offCtx.scale(W / m.w, H / m.h);
        drawSvSprite(offCtx, s);
        offCtx.restore();

        mskCtx.setTransform(1, 0, 0, 1, 0, 0);
        mskCtx.clearRect(0, 0, W, H);
        mskCtx.save();
        mskCtx.scale(W / m.w, H / m.h);
        drawSvSprite(mskCtx, matteSp, true);
        mskCtx.restore();

        offCtx.save();
        offCtx.globalCompositeOperation = 'destination-in';
        offCtx.drawImage(mskC, 0, 0);
        offCtx.restore();

        c.save();
        c.setTransform(1, 0, 0, 1, 0, 0);
        c.globalAlpha = 1;
        c.drawImage(offC, 0, 0);
        c.restore();
        continue;
      }
      drawSvSprite(c, s);
    }
    c.restore();
    c.globalAlpha = 1;
  }
  async function openSvga(f) {
    const v = prep(f);
    try {
      const raw = new Uint8Array(await f.arrayBuffer());
      const isSvga1 = raw.length >= 2 && raw[0] === 0x50 && raw[1] === 0x4b;
      const m = isSvga1 ? await parseSvga1ZipToMovie(raw) : parseMovie(await inf(raw, 'deflate'));
      if (!m || !m.w || !m.h) throw Error('Invalid SVGA file');
      const bm = {};
      (window as any).__svgaRawImages = m.im;
      const imEntries = Object.entries(m.im || {});
      const decodedMeta: Array<{ k: string; d: Uint8Array; mt: string; b: ImageBitmap }> = [];
      const BATCH_SIZE = 16;
      for (let bi = 0; bi < imEntries.length; bi += BATCH_SIZE) {
        const slice = imEntries.slice(bi, bi + BATCH_SIZE);
        await Promise.all(
          slice.map(async ([k, d]: [string, any]) => {
            if (!d || !d.length) return;
            const mt =
              d[0] === 0x89 && d[1] === 0x50
                ? 'image/png'
                : d[0] === 0xff && d[1] === 0xd8
                  ? 'image/jpeg'
                  : d[0] === 0x52 && d.length >= 12 && d[8] === 0x57 && d[9] === 0x45 && d[10] === 0x42 && d[11] === 0x50
                    ? 'image/webp'
                    : d[0] === 0x47 && d[1] === 0x49 && d[2] === 0x46
                      ? 'image/gif'
                      : '';
            if (!mt) return;
            try {
              const b = await createImageBitmap(new Blob([d], { type: mt }));
              bm[k] = b;
              decodedMeta.push({ k, d, mt, b });
            } catch (_) {}
          })
        );
      }
      window.SV = { m, bm, isPag: false };
      if (!m.n) m.n = Math.max(...m.sp.map((s) => s.fr.length), 1);
      m.fps = Math.max(1, Number(m.fps) || 20);
      const isSilentBatch = Boolean((window as any).__silentBatchMode);
      const [hiW, hiH] = isSilentBatch ? [Math.round(m.w), Math.round(m.h)] : getHiResCanvasDims(m.w, m.h),
        cv = mk(hiW, hiH),
        cx = cv.getContext('2d');
      if (cx) {
        cx.imageSmoothingEnabled = true;
        cx.imageSmoothingQuality = 'high';
      }
      v.appendChild(cv);
      if (cx) svPaint(cx, cv.width, cv.height, 0);
      let i = 0,
        run = !isSilentBatch,
        ix = 0;
      const tk = setInterval(() => {
        if (!document.body.contains(cv)) return clearInterval(tk);
        if (!run || document.hidden || isStageExportFrozen(window as any) || !document.getElementById('convert')?.classList.contains('on')) return;
        (window as any).__svgaCurrentFrame = i;
        svPaint(cx, cv.width, cv.height, i);
        if (window.PA) window.PA.sync(i / m.fps);
        i = (i + 1) % m.n;
      }, 1000 / m.fps);
      S = {
        w: Math.round(m.w),
        h: Math.round(m.h),
        fps: m.fps,
        n: m.n,
        _syncFallbackIdx: (k) => {
          ix = k;
        },
        _cleanup: () => {
          clearInterval(tk);
          for (const b of Object.values(bm)) {
            try {
              (b as any)?.close?.();
            } catch {}
          }
        },
        _repaintCurrent: () => {
          if (!isStageExportFrozen(window as any) && cx) svPaint(cx, cv.width, cv.height, ix);
        },
        set: async (k) => {
          ix = k;
          i = k;
          (window as any).__svgaCurrentFrame = k;
          if (!isStageExportFrozen(window as any) && cx) {
            svPaint(cx, cv.width, cv.height, k);
          }
        },
        draw: (c, W, H) => svPaint(c, W, H, ix),
        stop: () => (run = false),
        go: () => (run = true),
      };
      info({
        Format: 'SVGA',
        Version: isSvga1 ? '1.0' : '2.0',
        Resolution: S.w + ' × ' + S.h,
        'Frame Rate': m.fps + ' FPS',
        Duration: (m.n / m.fps).toFixed(2) + ' S',
        'File Size': formatOriginalFileSize((f as any).__originalSize ?? f.size),
        'Image Count': decodedMeta.length,
        'File Name': f.name,
      });
      fin();
      if (!isSilentBatch) {
        // Populate thumbnail asset cards in small non-blocking slices after frame 0 is visible so upload feels instantaneous
        setTimeout(() => {
          void (async () => {
            if (cur !== f || (window as any).__silentBatchMode) return;
            for (let ai = 0; ai < decodedMeta.length; ai++) {
              if (cur !== f || (window as any).__silentBatchMode) return;
              const item = decodedMeta[ai];
              try {
                if (item.mt === 'image/png') {
                  A[item.k] = 'data:image/png;base64,' + base64(item.d);
                } else {
                  const t = mk(item.b.width, item.b.height);
                  t.getContext('2d').drawImage(item.b, 0, 0);
                  A[item.k] = t.toDataURL('image/png');
                }
              } catch (_) {}
              if ((ai + 1) % 12 === 0) await sleep(0);
            }
            if (cur === f) {
              renderAssetCards(($('#q') as HTMLInputElement)?.value || '');
            }
          })();
        }, 0);
        if (m.shapes || m.matte) {
          await svgaUpgrade(f, v, cv);
        } else {
          // Defer non-critical SVGA web player upgrade slightly so initial preview renders without contention
          setTimeout(() => {
            if (cur === f && !(window as any).__silentBatchMode) {
              void svgaUpgrade(f, v, cv);
            }
          }, 60);
        }
      } else if (m.shapes || m.matte) {
        try {
          await svgaUpgrade(f, v, cv);
          if (window.SVP) window.SVP.pauseAnimation?.();
        } catch (_) {}
      }
    } catch (e) {
      window.SV = null;
      const msg = 'Could not open this SVGA: ' + (e.message || e);
      (window as any).__lastLoadError = msg;
      v.textContent = msg;
    }
  }
  const _load2 = load;
  load = async function (f) {
    for (const k in A) delete A[k];
    if (cleanFileExt(f.name) === 'svga') return openSvga(f);
    window.SV = null;
    return _load2(f);
  };

  /* Block 6: VAP / YYEVA */
  LIBS.defs.SVGA = [
    './svga.min.js',
    'https://cdn.jsdelivr.net/npm/svgaplayerweb@2.3.2/build/svga.min.js',
    'https://unpkg.com/svgaplayerweb@2.3.2/build/svga.min.js',
    'https://cdn.jsdelivr.net/npm/svgaplayerweb@2.3.1/build/svga.min.js',
  ];
  let readMeta = baseReadMeta;
  let _vapScratchCanvas: HTMLCanvasElement | null = null;
  let _vapScratchCtx: CanvasRenderingContext2D | null = null;
  let _vapCompCanvas: HTMLCanvasElement | null = null;
  let _vapCompCtx: CanvasRenderingContext2D | null = null;
  let _vapSlotLayerCanvas: HTMLCanvasElement | null = null;
  let _vapSlotLayerCtx: CanvasRenderingContext2D | null = null;
  let _vapSlotMaskCanvas: HTMLCanvasElement | null = null;
  let _vapSlotMaskCtx: CanvasRenderingContext2D | null = null;
  let _vapAssetShineCanvas: HTMLCanvasElement | null = null;
  let _vapAssetShineCtx: CanvasRenderingContext2D | null = null;

  function vapDraw(c, W, H, m, M) {
    if (!m || m.readyState < 2 || !m.videoWidth || !m.videoHeight) return;
    const [cx, cy, cw, ch] = M.c,
      [ax, ay, aw, ah] = M.a;
    if (cw < 1 || ch < 1 || aw < 1 || ah < 1) return;
    if (!_vapScratchCanvas || _vapScratchCanvas.width !== cw || _vapScratchCanvas.height !== ch) {
      _vapScratchCanvas = mk(cw, ch);
      _vapScratchCtx = _vapScratchCanvas.getContext('2d', { willReadFrequently: true });
    }
    if (!_vapCompCanvas || _vapCompCanvas.width !== cw || _vapCompCanvas.height !== ch) {
      _vapCompCanvas = mk(cw, ch);
      _vapCompCtx = _vapCompCanvas.getContext('2d', { willReadFrequently: true });
    }
    const t = _vapScratchCanvas,
      x = _vapScratchCtx!,
      compCanvas = _vapCompCanvas!,
      compCtx = _vapCompCtx!;
    x.clearRect(0, 0, cw, ch);
    x.drawImage(m, cx, cy, cw, ch, 0, 0, cw, ch);
    const C = x.getImageData(0, 0, cw, ch);
    x.clearRect(0, 0, cw, ch);
    x.drawImage(m, ax, ay, aw, ah, 0, 0, cw, ch);
    const A_alpha = x.getImageData(0, 0, cw, ch),
      d = C.data;
    for (let i = 0; i < d.length; i += 4) {
      const rawA = (A_alpha.data[i] * 77 + A_alpha.data[i + 1] * 150 + A_alpha.data[i + 2] * 29) >> 8;
      const a = rawA <= 2 ? 0 : rawA >= 253 ? 255 : rawA;
      d[i + 3] = a;
      if (a > 0 && a < 255) {
        const k = 255 / a;
        d[i] = Math.min(255, d[i] * k);
        d[i + 1] = Math.min(255, d[i + 1] * k);
        d[i + 2] = Math.min(255, d[i + 2] * k);
      }
    }
    if ((window as any).__chromaKey?.enabled) {
      applyChromaKeyToRgbaBuffer(d, cw, ch, (window as any).__chromaKey);
    }

    const isMainSource = S && S.meta === M;
    const isExporting = Boolean((window as any).__vapExportingFrames || window.__busy);
    const showGuides = !isExporting && Boolean((window as any).__vapShowMaskGuides);
    const effRes =
      isMainSource && typeof (window as any).__getEffectiveVapSlotsAndPlacements === 'function'
        ? (window as any).__getEffectiveVapSlotsAndPlacements(S, M, m)
        : null;
    const slots = effRes ? effRes.slots : M.dynamicSlots;

    // Cleanly erase any dummy/placeholder masks converted or deleted by user before rendering gift
    if (isMainSource && Array.isArray(S._dummyMaskErasures) && S._dummyMaskErasures.length > 0) {
      eraseDummyMaskPixelsFromRgba(d, cw, ch, S._dummyMaskErasures);
    }

    // Auto-detect embedded video frames & dummy placeholder masks once an active frame is rendered
    if (
      isMainSource &&
      !isExporting &&
      !S._vapInitialRgbaScanDone &&
      (!S._vapInitialScanScheduled || S._vapInitialScanAttempted) &&
      (!Array.isArray(S._detectedEmbeddedFrames) || S._detectedEmbeddedFrames.length === 0) &&
      (!Array.isArray(S._detectedDummyMasks) || S._detectedDummyMasks.length === 0) &&
      typeof (window as any).__ingestDetectedVapEmbeddedFramesFromRgba === 'function'
    ) {
      let sampledVisible = 0;
      const stride = 16; // every 4th pixel
      for (let i = 0; i < d.length; i += stride) {
        if (d[i + 3] >= 32 && (d[i] >= 12 || d[i + 1] >= 12 || d[i + 2] >= 12 || d[i + 3] >= 70)) {
          sampledVisible++;
        }
      }
      if (sampledVisible >= Math.max(24, (cw * ch * 0.015) / 4)) {
        const foundEmb = (window as any).__ingestDetectedVapEmbeddedFramesFromRgba(S, d, cw, ch, slots || []);
        const foundDummies = S._detectedDummyMasks || [];
        S._vapScanAttempts = (S._vapScanAttempts || 0) + 1;
        if ((foundEmb && foundEmb.length > 0) || foundDummies.length > 0 || S._vapScanAttempts >= 4) {
          S._vapInitialRgbaScanDone = true;
        }
      }
    }

    // Apply any user overrides (hide/erase, move/scale, or clear for replacement) on detected embedded video frames
    if (
      isMainSource &&
      Array.isArray(S._detectedEmbeddedFrames) &&
      S._detectedEmbeddedFrames.length > 0 &&
      S._embeddedFrameOverrides
    ) {
      applyEmbeddedFrameOverridesToRgba(d, cw, ch, S._detectedEmbeddedFrames, S._embeddedFrameOverrides);
    }

    x.putImageData(C, 0, 0);

    // Draw replacement images for detected embedded video frames onto main scratch buffer
    const pendingFrameGuides: Array<{
      df: VapDetectedEmbeddedFrame;
      fx: number;
      fy: number;
      fw: number;
      fh: number;
      isSelFrame: boolean;
    }> = [];
    if (isMainSource && Array.isArray(S._detectedEmbeddedFrames) && S._detectedEmbeddedFrames.length > 0) {
      const fOverrides: Record<string, VapEmbeddedFrameOverride> = S._embeddedFrameOverrides || {};
      for (const df of S._detectedEmbeddedFrames as VapDetectedEmbeddedFrame[]) {
        const ov = fOverrides[df.id];
        if (ov?.hidden) continue;
        const [fx, fy, fw, fh] = resolveEmbeddedFrameTargetBox(df.frame, ov);

        if (ov?.replacementSource) {
          x.save();
          x.imageSmoothingEnabled = true;
          x.imageSmoothingQuality = 'high';
          x.drawImage(ov.replacementSource, fx, fy, fw, fh);
          x.restore();
        }

        const assetShines: Record<string, LayerShineConfig> = S._assetShines || {};
        const dfShine = assetShines[df.assetKey] || assetShines[df.id];
        if (dfShine?.enabled && fw >= 1 && fh >= 1) {
          const sx0 = Math.max(0, Math.floor(fx));
          const sy0 = Math.max(0, Math.floor(fy));
          const sw0 = Math.min(cw - sx0, Math.max(1, Math.ceil(fw)));
          const sh0 = Math.min(ch - sy0, Math.max(1, Math.ceil(fh)));
          if (sw0 >= 1 && sh0 >= 1) {
            if (!_vapAssetShineCanvas || _vapAssetShineCanvas.width !== sw0 || _vapAssetShineCanvas.height !== sh0) {
              _vapAssetShineCanvas = mk(sw0, sh0);
              _vapAssetShineCtx = _vapAssetShineCanvas.getContext('2d');
            }
            const aCtx = _vapAssetShineCtx;
            if (aCtx && _vapAssetShineCanvas) {
              const vfTotal = Math.max(1, M.frames || S?.n || 1);
              const vfCur = Math.max(
                0,
                Math.min(
                  vfTotal - 1,
                  typeof (window as any).__activeRenderFrame === 'number'
                    ? (window as any).__activeRenderFrame
                    : Math.floor(((Number(m?.currentTime) || 0) + 0.0005) * Math.max(1, M.fps || S?.fps || 30))
                )
              );
              aCtx.clearRect(0, 0, sw0, sh0);
              aCtx.drawImage(t, sx0, sy0, sw0, sh0, 0, 0, sw0, sh0);
              applyLayerShineToCanvasCtx(aCtx, sw0, sh0, vfCur, vfTotal, dfShine);
              x.save();
              x.clearRect(sx0, sy0, sw0, sh0);
              x.drawImage(_vapAssetShineCanvas, 0, 0, sw0, sh0, sx0, sy0, sw0, sh0);
              x.restore();
            }
          }
        }

        const isSelFrame = String((window as any).__selectedVapMaskId || '') === String(df.id);
        if (showGuides && (df.isIsolatedFrame || isSelFrame)) {
          pendingFrameGuides.push({ df, fx, fy, fw, fh, isSelFrame });
        }
      }
    }

    // Helper that renders one dynamic mask placement onto a target 2D canvas context using source-over painter's order
    const drawMaskPlacementToTarget = (targetCtx: CanvasRenderingContext2D, pl: any, slot: any) => {
      const [dx, dy, dw, dh] = pl.frame;
      const [mx, my, mw, mh] = pl.mFrame;
      if (dw <= 0 || dh <= 0) return;

      const effTotalFrames = Math.max(
        1,
        typeof (window as any).__activeRenderTotalFrames === 'number'
          ? (window as any).__activeRenderTotalFrames
          : M.frames || S?.n || 1
      );
      const effFrameIdx = Math.max(
        0,
        typeof (window as any).__activeRenderFrame === 'number'
          ? (window as any).__activeRenderFrame
          : Math.floor(((Number(m?.currentTime) || 0) + 0.0005) * Math.max(1, M.fps || S?.fps || 30))
      );
      const stForMask: ProjectComposerState | undefined = (window as any).__projectComposerState;
      const rawPTrans = stForMask?.primaryTransform || DEFAULT_LAYER_TRANSFORM;
      const primaryAtFrame = interpolateTransformAtFrame(rawPTrans, effFrameIdx, effTotalFrames, cw, ch);
      const effMaskT = resolveLinkedTransformAtFrame(
        (slot as any).motionTransform as ProjectLayerTransform | undefined,
        rawPTrans,
        primaryAtFrame,
        effFrameIdx,
        effTotalFrames,
        cw,
        ch
      );
      if (effMaskT.visible === false || (Number(effMaskT.opacity ?? 100) || 0) <= 0.001) {
        return;
      }

      const drawTransformedMaskCanvas = (srcCanvas: HTMLCanvasElement) => {
        const offX = Number(effMaskT.offsetX) || 0;
        const offY = Number(effMaskT.offsetY) || 0;
        const mScale = Math.max(0.05, Math.min(5, (Number(effMaskT.scale ?? 100) || 100) / 100));
        const mRot = ((Number(effMaskT.rotation) || 0) * Math.PI) / 180;
        const mFlipX = effMaskT.flipH ? -1 : 1;
        const mFlipY = effMaskT.flipV ? -1 : 1;
        const mAlpha = Math.max(0, Math.min(1, (Number(effMaskT.opacity ?? 100) || 0) / 100));
        const isIdentity =
          Math.abs(offX) < 0.01 &&
          Math.abs(offY) < 0.01 &&
          Math.abs(mScale - 1) < 0.001 &&
          Math.abs(mRot) < 0.0001 &&
          mFlipX === 1 &&
          mFlipY === 1 &&
          mAlpha > 0.999;
        if (isIdentity) {
          targetCtx.drawImage(srcCanvas, dx, dy, dw, dh);
          return;
        }
        targetCtx.save();
        targetCtx.globalAlpha *= mAlpha;
        targetCtx.translate(dx + dw / 2 + offX, dy + dh / 2 + offY);
        if (Math.abs(mRot) > 0.0001) targetCtx.rotate(mRot);
        if (mScale !== 1 || mFlipX !== 1 || mFlipY !== 1) targetCtx.scale(mScale * mFlipX, mScale * mFlipY);
        targetCtx.drawImage(srcCanvas, -dw / 2, -dh / 2, dw, dh);
        targetCtx.restore();
      };

      const replacements = (isMainSource ? S?._vapSlotReplacements : null) || {};
      const allowBake = !isExporting || (window as any).__bakeReplacedVapSlotsInRender !== false;
      const rep = replacements[slot.srcId];
      const drawMaskHelper = isMainSource ? (window as any).__drawSlotMaskToCtx : null;
      const fillRgb = parseHexColorRgb((slot as any).fillColor);
      const validSrcM = isValidExternalMFrame(pl.mFrame, M.c, M.videoW, M.videoH);
      const customMaskCanvas = isMainSource ? S?._customMaskCanvases?.[slot.srcId] : null;

      if (allowBake && rep && rep.active && !rep.hidden && rep.source) {
        if (!_vapSlotLayerCanvas || _vapSlotLayerCanvas.width !== dw || _vapSlotLayerCanvas.height !== dh) {
          _vapSlotLayerCanvas = mk(dw, dh);
          _vapSlotLayerCtx = _vapSlotLayerCanvas.getContext('2d', { willReadFrequently: true });
        }
        const lx = _vapSlotLayerCtx!;
        lx.clearRect(0, 0, dw, dh);

        const srcEl = rep.source;
        const srcW = Number(srcEl.naturalWidth || srcEl.width || dw) || dw;
        const srcH = Number(srcEl.naturalHeight || srcEl.height || dh) || dh;
        const fitMode = rep.fitMode || slot.fitType || 'fitXY';
        const scale = Number(rep.scale) > 0 ? Number(rep.scale) : 1;
        const offX = Number(rep.offsetX) || 0;
        const offY = Number(rep.offsetY) || 0;
        const rect = computeSlotFitDrawRect(srcW, srcH, dw, dh, fitMode, scale, offX, offY);
        lx.imageSmoothingEnabled = true;
        lx.imageSmoothingQuality = 'high';
        lx.drawImage(srcEl, rect.dx, rect.dy, rect.dw, rect.dh);

        const useMask = rep.useMask !== false;
        if (useMask && (customMaskCanvas || slot.hasCustomShape || validSrcM || slot.isCustomAdded)) {
          if (!_vapSlotMaskCanvas || _vapSlotMaskCanvas.width !== dw || _vapSlotMaskCanvas.height !== dh) {
            _vapSlotMaskCanvas = mk(dw, dh);
            _vapSlotMaskCtx = _vapSlotMaskCanvas.getContext('2d', { willReadFrequently: true });
          }
          const mxCtx = _vapSlotMaskCtx!;
          mxCtx.clearRect(0, 0, dw, dh);
          if (drawMaskHelper) {
            drawMaskHelper(slot, S, m, pl.mFrame, mxCtx, dw, dh);
          } else if (validSrcM) {
            mxCtx.drawImage(m, mx, my, mw, mh, 0, 0, dw, dh);
          }
          const layerData = lx.getImageData(0, 0, dw, dh);
          const maskData = mxCtx.getImageData(0, 0, dw, dh);
          applyLuminanceMaskToRgba(layerData.data, maskData.data, dw, dh);
          lx.putImageData(layerData, 0, 0);
        }

        if (effMaskT.shine?.enabled) {
          applyLayerShineToCanvasCtx(lx, dw, dh, effFrameIdx, effTotalFrames, effMaskT.shine);
        }

        drawTransformedMaskCanvas(_vapSlotLayerCanvas);
      } else if (allowBake && fillRgb) {
        if (!_vapSlotMaskCanvas || _vapSlotMaskCanvas.width !== dw || _vapSlotMaskCanvas.height !== dh) {
          _vapSlotMaskCanvas = mk(dw, dh);
          _vapSlotMaskCtx = _vapSlotMaskCanvas.getContext('2d', { willReadFrequently: true });
        }
        const mxCtx = _vapSlotMaskCtx!;
        mxCtx.clearRect(0, 0, dw, dh);
        if (customMaskCanvas || slot.hasCustomShape || validSrcM || slot.isCustomAdded) {
          if (drawMaskHelper) {
            drawMaskHelper(slot, S, m, pl.mFrame, mxCtx, dw, dh);
          } else if (validSrcM) {
            mxCtx.drawImage(m, mx, my, mw, mh, 0, 0, dw, dh);
          }
          const maskData = mxCtx.getImageData(0, 0, dw, dh);
          const coloredRgba = extractMaskPreviewRgba(maskData.data, dw, dh, fillRgb);
          mxCtx.putImageData(new ImageData(coloredRgba, dw, dh), 0, 0);
        } else {
          mxCtx.fillStyle = `rgb(${fillRgb[0]},${fillRgb[1]},${fillRgb[2]})`;
          mxCtx.fillRect(0, 0, dw, dh);
        }
        if (effMaskT.shine?.enabled) {
          applyLayerShineToCanvasCtx(mxCtx, dw, dh, effFrameIdx, effTotalFrames, effMaskT.shine);
        }
        drawTransformedMaskCanvas(_vapSlotMaskCanvas);
      }
    };

    // 3-Pass / 4-Band Painter's Order Compositing:
    // Pass 1: behindPrimary (or all below during single-pass VAP export)
    // Pass 2: main gift video layer
    // Pass 3: abovePrimary (or all above during single-pass VAP export)
    // External bands (belowOverlays / aboveOverlays) & selection guides sync cleanly to dedicated stage overlays in Live Preview,
    // and split around Composer overlays during contentDraw exports.
    compCtx.clearRect(0, 0, cw, ch);
    let activePairs: Array<{ pl: any; slot: any }> = [];
    if (Array.isArray(slots) && slots.length > 0) {
      const fps = Math.max(1, M.fps || S?.fps || 30);
      const totalFrames = Math.max(1, M.frames || S?.n || 1);
      const curTime = Number(m?.currentTime) || 0;
      const curFrameIdx = Math.max(0, Math.min(totalFrames - 1, Math.floor((curTime + 0.0005) * fps)));
      const placements = effRes ? effRes.placements(curFrameIdx) : resolveDynamicFramePlacements(M, curFrameIdx);
      for (const pl of placements) {
        const slot = slots.find((s: any) => String(s.srcId) === String(pl.srcId));
        if (slot) activePairs.push({ pl, slot });
      }
      activePairs.sort((a, b) => Number(a.slot.z ?? 0) - Number(b.slot.z ?? 0));
    }

    const renderAllBandsExternally =
      isMainSource && (!isExporting || Boolean((window as any).__contentDrawSplitExtMaskBands));
    const belowAllPairs = activePairs.filter((p) => resolveMaskDepthBand(p.slot) === 'belowOverlays');
    const belowPrimPairs = activePairs.filter((p) => {
      const b = resolveMaskDepthBand(p.slot);
      return renderAllBandsExternally ? b === 'behindPrimary' : b === 'belowOverlays' || b === 'behindPrimary';
    });
    const abovePrimPairs = activePairs.filter((p) => {
      const b = resolveMaskDepthBand(p.slot);
      return renderAllBandsExternally ? b === 'abovePrimary' : b === 'abovePrimary' || b === 'aboveOverlays';
    });
    const aboveAllPairs = activePairs.filter((p) => resolveMaskDepthBand(p.slot) === 'aboveOverlays');

    const vapCompSt: ProjectComposerState | undefined = isMainSource ? (window as any).__projectComposerState : undefined;
    const vapPrimShine = vapCompSt?.primaryTransform?.shine;
    const drawVapPrimaryWithShine = (destCtx: CanvasRenderingContext2D) => {
      if (isMainSource && !isExporting && vapPrimShine?.enabled) {
        const scCv = mk(cw, ch);
        const scX = scCv.getContext('2d');
        if (scX) {
          scX.drawImage(t, 0, 0, cw, ch);
          const vfTotal = Math.max(1, M.frames || S?.n || 1);
          const vfCur = Math.max(0, Math.min(vfTotal - 1, Math.floor(((Number(m?.currentTime) || 0) + 0.0005) * Math.max(1, M.fps || S?.fps || 30))));
          applyLayerShineToCanvasCtx(scX, cw, ch, vfCur, vfTotal, vapPrimShine);
          destCtx.drawImage(scCv, 0, 0, cw, ch);
          return;
        }
      }
      destCtx.drawImage(t, 0, 0, cw, ch);
    };

    if (renderAllBandsExternally) {
      // Keep primary canvas strictly containing primary gift pixels so primaryTransform CSS / affine transforms
      // NEVER shift behindPrimary/abovePrimary masks out of alignment with guides & stage overlays.
      drawVapPrimaryWithShine(compCtx);
    } else {
      for (const p of belowPrimPairs) {
        drawMaskPlacementToTarget(compCtx, p.pl, p.slot);
      }
      drawVapPrimaryWithShine(compCtx);
      for (const p of abovePrimPairs) {
        drawMaskPlacementToTarget(compCtx, p.pl, p.slot);
      }
    }

    // Expose live external-band paint helper for contentDraw when exporting with overlays
    if (isMainSource && isExporting) {
      (window as any).__vapCurrentBelowAllPairs = belowAllPairs;
      (window as any).__vapCurrentAboveAllPairs = aboveAllPairs;
      (window as any).__vapPaintExtPairs = (tCtx: CanvasRenderingContext2D, tW: number, tH: number, band: MaskDepthBand) => {
        const pairs =
          band === 'belowOverlays'
            ? belowAllPairs
            : band === 'behindPrimary'
              ? belowPrimPairs
              : band === 'abovePrimary'
                ? abovePrimPairs
                : aboveAllPairs;
        if (!pairs || pairs.length === 0) return;
        const tmp = mk(cw, ch);
        const tx = tmp.getContext('2d')!;
        for (const p of pairs) drawMaskPlacementToTarget(tx, p.pl, p.slot);
        tCtx.drawImage(tmp, 0, 0, tW, tH);
      };
    }

    // In Live Preview, sync ALL 4 mask bands ('belowOverlays':1, 'behindPrimary':3, 'abovePrimary':5, 'aboveOverlays':7) & guides (9)
    if (isMainSource && !isExporting) {
      const viewEl = document.getElementById('view');
      const ensureVapExtCv = (id: string, zIdx: string, show: boolean) => {
        let cv = document.getElementById(id) as HTMLCanvasElement | null;
        if (!show || !viewEl) {
          if (cv) cv.style.display = 'none';
          return null;
        }
        if (!cv) {
          cv = document.createElement('canvas');
          cv.id = id;
          viewEl.appendChild(cv);
        }
        cv.style.display = 'block';
        cv.style.position = 'absolute';
        cv.style.inset = '0';
        cv.style.left = '0px';
        cv.style.top = '0px';
        cv.style.width = '100%';
        cv.style.height = '100%';
        cv.style.transform = 'none';
        cv.style.zIndex = zIdx;
        cv.style.pointerEvents = 'none';
        if (cv.width !== cw) cv.width = cw;
        if (cv.height !== ch) cv.height = ch;
        return cv;
      };

      const belowCv = ensureVapExtCv('vapDynamicMaskBelowAll', '1', belowAllPairs.length > 0);
      if (belowCv) {
        const bx = belowCv.getContext('2d')!;
        bx.clearRect(0, 0, cw, ch);
        for (const p of belowAllPairs) drawMaskPlacementToTarget(bx, p.pl, p.slot);
      }
      const underlayCv = ensureVapExtCv('vapDynamicMaskUnderlay', '3', belowPrimPairs.length > 0);
      if (underlayCv) {
        const ux = underlayCv.getContext('2d')!;
        ux.clearRect(0, 0, cw, ch);
        for (const p of belowPrimPairs) drawMaskPlacementToTarget(ux, p.pl, p.slot);
      }
      const overlayCv = ensureVapExtCv('vapDynamicMaskOverlay', '5', abovePrimPairs.length > 0);
      if (overlayCv) {
        const ox = overlayCv.getContext('2d')!;
        ox.clearRect(0, 0, cw, ch);
        for (const p of abovePrimPairs) drawMaskPlacementToTarget(ox, p.pl, p.slot);
      }
      const aboveCv = ensureVapExtCv('vapDynamicMaskAboveAll', '7', aboveAllPairs.length > 0);
      if (aboveCv) {
        const ax = aboveCv.getContext('2d')!;
        ax.clearRect(0, 0, cw, ch);
        for (const p of aboveAllPairs) drawMaskPlacementToTarget(ax, p.pl, p.slot);
      }

      const guidesCv = ensureVapExtCv(
        'vapDynamicMaskGuides',
        '9',
        Boolean(showGuides && (pendingFrameGuides.length > 0 || activePairs.length > 0))
      );
      if (guidesCv) {
        const gx = guidesCv.getContext('2d')!;
        gx.clearRect(0, 0, cw, ch);
        for (const g of pendingFrameGuides) {
          gx.save();
          gx.strokeStyle = g.isSelFrame ? '#fbbf24' : '#10b981';
          gx.lineWidth = Math.max(g.isSelFrame ? 3 : 2, Math.round(cw / (g.isSelFrame ? 200 : 280)));
          gx.setLineDash(g.isSelFrame ? [] : [5, 3]);
          gx.strokeRect(g.fx + 1, g.fy + 1, Math.max(2, g.fw - 2), Math.max(2, g.fh - 2));
          gx.setLineDash([]);
          const hs = Math.max(9, Math.min(16, Math.round(cw / 40)));
          gx.fillStyle = g.isSelFrame ? '#fbbf24' : '#10b981';
          gx.strokeStyle = '#064e3b';
          gx.lineWidth = 2;
          gx.fillRect(g.fx + g.fw - hs, g.fy + g.fh - hs, hs, hs);
          gx.strokeRect(g.fx + g.fw - hs, g.fy + g.fh - hs, hs, hs);
          const label = `🖼️ ${g.df.labelAr}`;
          const fontSize = Math.max(10, Math.min(16, Math.round(cw / 45)));
          gx.font = `bold ${fontSize}px system-ui, sans-serif`;
          const tw = gx.measureText(label).width + 10;
          const th = fontSize + 6;
          const bx = Math.max(0, Math.min(cw - tw, g.fx));
          const by = Math.max(0, g.fy - th - 2);
          gx.fillStyle = g.isSelFrame ? 'rgba(217, 119, 6, 0.95)' : 'rgba(5, 150, 105, 0.92)';
          gx.fillRect(bx, by, tw, th);
          gx.fillStyle = '#fff';
          gx.textBaseline = 'middle';
          gx.fillText(label, bx + 5, by + th / 2);
          gx.restore();
        }
        const resolveGuideEffTransform = (slot: any) => {
          const effTotalFrames = Math.max(
            1,
            typeof (window as any).__activeRenderTotalFrames === 'number'
              ? (window as any).__activeRenderTotalFrames
              : M.frames || S?.n || 1
          );
          const effFrameIdx = Math.max(
            0,
            typeof (window as any).__activeRenderFrame === 'number'
              ? (window as any).__activeRenderFrame
              : Math.floor(((Number(m?.currentTime) || 0) + 0.0005) * Math.max(1, M.fps || S?.fps || 30))
          );
          const stForMask: ProjectComposerState | undefined = (window as any).__projectComposerState;
          const rawPTrans = stForMask?.primaryTransform || DEFAULT_LAYER_TRANSFORM;
          const primaryAtFrame = interpolateTransformAtFrame(rawPTrans, effFrameIdx, effTotalFrames, cw, ch);
          return resolveLinkedTransformAtFrame(
            (slot as any).motionTransform as ProjectLayerTransform | undefined,
            rawPTrans,
            primaryAtFrame,
            effFrameIdx,
            effTotalFrames,
            cw,
            ch
          );
        };
        for (const { pl, slot } of activePairs) {
          const [dx, dy, dw, dh] = pl.frame;
          if (dw <= 0 || dh <= 0) continue;
          const isSel = String((window as any).__selectedVapMaskId || '') === String(slot.srcId);
          const gT = resolveGuideEffTransform(slot);
          const gOffX = Number(gT.offsetX) || 0;
          const gOffY = Number(gT.offsetY) || 0;
          const gScale = Math.max(0.05, Math.min(5, (Number(gT.scale ?? 100) || 100) / 100));
          const gRot = ((Number(gT.rotation) || 0) * Math.PI) / 180;
          const cxGuide = dx + dw / 2 + gOffX;
          const cyGuide = dy + dh / 2 + gOffY;

          gx.save();
          gx.save();
          gx.translate(cxGuide, cyGuide);
          if (Math.abs(gRot) > 0.0001) gx.rotate(gRot);
          if (Math.abs(gScale - 1) > 0.001) gx.scale(gScale, gScale);
          gx.strokeStyle = isSel ? '#fbbf24' : slot.isTextSlot ? '#38bdf8' : '#c084fc';
          gx.lineWidth = Math.max(isSel ? 3 : 2, Math.round(cw / (isSel ? 200 : 280))) / gScale;
          gx.setLineDash(isSel ? [] : [6, 4]);
          gx.strokeRect(-dw / 2 + 1, -dh / 2 + 1, Math.max(2, dw - 2), Math.max(2, dh - 2));
          gx.setLineDash([]);
          if (isSel) {
            const cr = Math.max(6, Math.min(12, Math.round(Math.min(dw, dh) * 0.1))) / gScale;
            gx.beginPath();
            gx.moveTo(-cr, 0);
            gx.lineTo(cr, 0);
            gx.moveTo(0, -cr);
            gx.lineTo(0, cr);
            gx.stroke();
          }
          const hs = Math.max(9, Math.min(16, Math.round(cw / 40))) / gScale;
          gx.fillStyle = isSel ? '#fbbf24' : '#ffffff';
          gx.strokeStyle = slot.isTextSlot ? '#0284c7' : '#7e22ce';
          gx.lineWidth = 2 / gScale;
          gx.fillRect(dw / 2 - hs, dh / 2 - hs, hs, hs);
          gx.strokeRect(dw / 2 - hs, dh / 2 - hs, hs, hs);
          gx.restore();

          const label = `${slot.srcTag} (${slot.srcType})`;
          const fontSize = Math.max(11, Math.min(18, Math.round(cw / 42)));
          gx.font = `bold ${fontSize}px system-ui, sans-serif`;
          const tw = gx.measureText(label).width + 10;
          const th = fontSize + 6;
          const scaledW = dw * gScale;
          const scaledH = dh * gScale;
          const bx = Math.max(0, Math.min(cw - tw, cxGuide - scaledW / 2));
          const by = Math.max(0, cyGuide - scaledH / 2 - th - 2);
          gx.fillStyle = isSel ? 'rgba(217, 119, 6, 0.95)' : slot.isTextSlot ? 'rgba(2, 132, 199, 0.9)' : 'rgba(126, 34, 206, 0.9)';
          gx.fillRect(bx, by, tw, th);
          gx.fillStyle = '#fff';
          gx.textBaseline = 'middle';
          gx.fillText(label, bx + 5, by + th / 2);
          gx.restore();
        }
      }
    }

    c.imageSmoothingEnabled = true;
    c.imageSmoothingQuality = 'high';
    c.drawImage(compCanvas, 0, 0, W, H);
  }
  const _dv = drawVid;
  drawVid = function (c, W, H, m) {
    return S && S.meta ? vapDraw(c, W, H, m, S.meta) : _dv(c, W, H, m);
  };
  let vapDetect = async function (f) {
    const m = S && S.vid;
    if (!m) return;
    let meta = null;
    try {
      if ((f as any).__rawBytes) {
        meta = readMeta((f as any).__rawBytes);
      } else if (f.size > 16 * 1024 * 1024) {
        meta = readMeta(await extractMp4MetadataBoxesFromFile(f));
      } else {
        meta = readMeta(new Uint8Array(await f.arrayBuffer()));
      }
    } catch (e) {}
    if (!meta) return;
    S.meta = meta;
    S.w = meta.c[2];
    S.h = meta.c[3];
    if (meta.fps) S.fps = meta.fps;
    const safeVidDur =
      Number.isFinite(m.duration) && m.duration > 0
        ? m.duration
        : S._durationSec || (meta.frames && meta.fps ? meta.frames / meta.fps : 3);
    S._durationSec = safeVidDur;
    S.n = Math.max(1, Math.floor(safeVidDur * S.fps));
    S.set = async (i) => {
      const d = Number.isFinite(m.duration) && m.duration > 0 ? m.duration : safeVidDur;
      const t = Math.max(0, Math.min((i + 0.5) / S.fps, Math.max(0.001, d - 0.001)));
      if (!m.seeking && Math.abs(m.currentTime - t) < 0.001 && m.readyState >= 2) return;
      await Promise.race([
        new Promise((r) => {
          const done = () => {
            if (!m.seeking && m.readyState >= 2) {
              m.removeEventListener('seeked', done);
              m.removeEventListener('canplay', done);
              r(undefined);
            }
          };
          m.addEventListener('seeked', done);
          m.addEventListener('canplay', done);
          try {
            m.currentTime = t;
            if (!m.seeking && m.readyState >= 2) done();
          } catch {
            r(undefined);
          }
        }),
        sleep(1000),
      ]);
    };
    const [hiW, hiH] = getHiResCanvasDims(S.w, S.h),
      cv = mk(hiW, hiH),
      x = cv.getContext('2d');
    cv.style.background = 'transparent';
    const bgMeta = (window as any).__getGiftBg?.();
    if (bgMeta) (window as any).__applyGiftBg?.(bgMeta.val, bgMeta.type === 'image');
    m.dataset.vapSourceVideo = '1';
    m.style.cssText =
      'position:absolute;inset:0;width:100%;height:100%;opacity:0.01;pointer-events:none;z-index:1;object-fit:fill;visibility:visible';
    $('#view').appendChild(cv);
    (function lp() {
      if (!document.body.contains(cv)) return;
      const isConvertVisible = Boolean(document.getElementById('convert')?.classList.contains('on'));
      const step = resolvePreviewLoopStep({
        convertVisible: isConvertVisible,
        documentHidden: document.hidden,
        frozen: isStageExportFrozen(window as any),
        paused: m.paused,
      });
      if (step.shouldRender && m.readyState >= 2) {
        x.clearRect(0, 0, cv.width, cv.height);
        vapDraw(x, cv.width, cv.height, m, meta);
      }
      if (step.useRaf) {
        requestAnimationFrame(lp);
      } else {
        window.setTimeout(lp, step.sleepMs);
      }
    })();
    info({
      Format: meta.kind,
      Resolution: S.w + ' × ' + S.h,
      'Video Size': m.videoWidth + ' × ' + m.videoHeight,
      'Frame Rate': S.fps + ' FPS',
      Duration: safeVidDur.toFixed(2) + ' S',
      'File Size': formatOriginalFileSize((f as any).__originalSize ?? f.size),
      'File Name': f.name,
    });
    fin();
  };
  const _l5 = load;
  load = async function (f) {
    await _l5(f);
    const detFmt = (cur as any)?._detectedFormat;
    if (
      detFmt === 'vap' ||
      detFmt === 'yyeva' ||
      /^(mp4|mov|webm|vap|yyeva)$/.test(cleanFileExt(f.name))
    ) {
      await vapDetect(f);
    }
  };
  const box = (t, b) => {
    const o = new Uint8Array(8 + b.length);
    new DataView(o.buffer).setUint32(0, o.length);
    for (let i = 0; i < 4; i++) o[4 + i] = t.charCodeAt(i);
    o.set(b, 8);
    return o;
  };
  let afterFtyp = async function (blob, bx) {
    const u = new Uint8Array(await blob.arrayBuffer()),
      n = new DataView(u.buffer).getUint32(0);
    if (TD.decode(u.subarray(4, 8)) !== 'ftyp') throw Error('Browser did not produce a valid MP4');
    return new Blob([u.subarray(0, n), bx, u.subarray(n)], { type: 'video/mp4' });
  };
  let exportVY = async function (F) {
    if (!cur || !S) return toast('Upload a supported file first');
    const W0 = +$('#w').value || S.w,
      H0 = +$('#h').value || S.h,
      W = W0 + (W0 % 2),
      H = H0 + (H0 % 2),
      fps = Math.max(1, +$('#fps').value || 15),
      q = (+$('#qual').value || 100) / 100,
      base = cur.name.replace(/\.\w+$/, ''),
      nk = Math.max(1, Math.round((S.n * fps) / S.fps)),
      btn = $('#start');
    btn.disabled = true;
    S.stop();
    const Y = F === 'yyeva',
      aw = Y ? W : W / 2,
      ah = Y ? H : H / 2,
      VW = Y ? W * 2 : Math.ceil((W + 4 + aw) / 16) * 16,
      VH = Y ? H : Math.ceil(H / 16) * 16,
      aF = Y ? [W, 0, W, H] : [W + 4, 0, aw, ah],
      rF = [0, 0, W, H];
    try {
      const r = await record(VW, VH, fps, q, 'mp4', {
        size: [W, H],
        paint: (o, c, x) => {
          o.fillStyle = '#000';
          o.fillRect(0, 0, VW, VH);
          o.drawImage(c, 0, 0);
          const d = x.getImageData(0, 0, W, H),
            g = mk(W, H),
            gx = g.getContext('2d');
          for (let i = 0; i < d.data.length; i += 4) {
            d.data[i] = d.data[i + 1] = d.data[i + 2] = d.data[i + 3];
            d.data[i + 3] = 255;
          }
          gx.putImageData(d, 0, 0);
          o.imageSmoothingQuality = 'high';
          o.drawImage(g, aF[0], 0, aw, ah);
        },
      });
      const te = new TextEncoder(),
        js =
          F === 'vap'
            ? JSON.stringify({
                info: {
                  v: 2,
                  f: nk,
                  w: W,
                  h: H,
                  fps,
                  videoW: VW,
                  videoH: VH,
                  aFrame: aF,
                  rgbFrame: rF,
                  isVapx: 0,
                  orien: 0,
                },
              })
            : JSON.stringify({
                descript: {
                  width: W,
                  height: H,
                  isEffect: 0,
                  version: 1,
                  rgbFrame: rF,
                  alphaFrame: aF,
                  totalFrame: nk,
                  fps,
                },
              });
      await dl(
        F === 'vap'
          ? await afterFtyp(r.blob, box('vapc', te.encode(js)))
          : new Blob([r.blob, box('yyev', te.encode(js))], { type: 'video/mp4' }),
        base + '_' + F + '.mp4'
      );
    } catch (e) {
      toast(e.message || 'Export failed');
      if ((window as any).__silentBatchMode) throw e;
    } finally {
      btn.disabled = false;
      if (!S.paused) S.go();
    }
  };
  const _st = $('#start').onclick;
  $('#start').onclick = () => {
    const F = (window as any).__overrideExportFmt || $('#fmt').value;
    return F === 'vap' || F === 'yyeva' ? exportVY(F) : _st();
  };

  /* Block 7: Exporters: Lottie, DotLottie, WebP, MOV, SVGA 2.0, PAG */
  (() => {
    const le = (n, b) => Array.from({ length: b }, (_, i) => (n >>> (8 * i)) & 255),
      cat = (a) => {
        const o = new Uint8Array(a.reduce((t, x) => t + x.length, 0));
        let p = 0;
        for (const x of a) {
          o.set(x, p);
          p += x.length;
        }
        return o;
      },
      T4 = (t) => Uint8Array.from(t, (c) => c.charCodeAt(0)),
      ck4 = (t, d) => cat([T4(t), Uint8Array.from(le(d.length, 4)), d, new Uint8Array(d.length & 1)]),
      b64 = (b) =>
        new Promise((r) => {
          const f = new FileReader();
          f.onload = () => r(f.result);
          f.readAsDataURL(b);
        });
    function webpMux(bufs, W, H, fps) {
      const muxedBytes = muxAnimatedWebPFrames(bufs, W, H, fps, 0);
      return new Blob([muxedBytes], { type: 'image/webp' });
    }
    const pv = (n) => {
        const o = [];
        while (n > 127) {
          o.push((n % 128) | 128);
          n = Math.floor(n / 128);
        }
        o.push(n);
        return Uint8Array.from(o);
      },
      pf = (f, v) => cat([pv((f << 3) | 5), new Uint8Array(new Float32Array([v]).buffer)]),
      pi = (f, v) => cat([pv(f << 3), pv(v)]),
      pb = (f, d) => cat([pv((f << 3) | 2), pv(d.length), d]),
      ps2 = (f, s) => pb(f, new TextEncoder().encode(s));
    async function svgaEnc(pngs, W, H, fps, audioPayload = null) {
      const framesPng: Uint8Array[] = [];
      const spriteScales: Array<OfficialSvgaSpriteScale | null> = [];
      for (let i = 0; i < pngs.length; i++) {
        const pngBlob = pngs[i];
        const u8 = new Uint8Array(await pngBlob.arrayBuffer());
        framesPng.push(u8);
        const sc = pngBlob && (pngBlob as any).__spriteScale;
        spriteScales.push(
          sc
            ? {
                origW: sc.origW || W,
                origH: sc.origH || H,
                targetW: sc.targetW || W,
                targetH: sc.targetH || H,
              }
            : null
        );
      }
      const svgaBytes = encodeFrameSequenceToOfficialSvga2({
        width: W,
        height: H,
        fps,
        framesPng,
        spriteScales,
        audio:
          audioPayload && audioPayload.bytes && audioPayload.bytes.length > 0
            ? { bytes: audioPayload.bytes, durSec: audioPayload.dur }
            : null,
        compressionLevel: 9,
      });
      const outBlob: any = new Blob([svgaBytes.slice()], { type: 'application/octet-stream' });
      if (audioPayload && audioPayload.bytes && audioPayload.bytes.length > 0) {
        outBlob.__hasEmbeddedAudio = true;
      }
      return outBlob;
    }
    window.__svgaEnc = svgaEnc;
    const prev = $('#start').onclick;
    $('#start').onclick = async () => {
      let F = (window as any).__overrideExportFmt || $('#fmt').value;
      const activeExt = cur
        ? String(cur.name || '')
            .trim()
            .replace(/(?:\s*\(\d+\)|\s*\[\d+\]|\s+-\s*copy(?:\s*\(\d+\))?|\s+copy(?:\s*\d+)?|\s*-\s*نسخة(?:\s*\(\d+\))?)+$/gi, '')
            .split('.')
            .pop()
            ?.toLowerCase() || ''
        : '';
      if (F === 'orig' && activeExt === 'pag') {
        const hasAssetShinesPag = Boolean(
          S?._assetShines && Object.values(S._assetShines).some((sh: any) => sh?.enabled)
        );
        const hasMaskEditsPag = Boolean(
          S &&
            ((S._vapSlotReplacements && Object.values(S._vapSlotReplacements).some((r: any) => r && r.active)) ||
              (S._customVapSlots && S._customVapSlots.length > 0) ||
              Object.values(S._slotGeometryOverrides || {}).some(
                (ov: any) =>
                  Boolean(parseHexColorRgb(ov?.fillColor)) ||
                  hasAnimatedMotion(ov?.motionTransform as ProjectLayerTransform | undefined)
              ) ||
              Boolean((window as any).__anySlotHasAnimatedMotion?.(S)) ||
              S._hasMaskEdits)
        );
        const hasPagEdits =
          Boolean(window.AU?.dirty) ||
          Boolean((window as any).__svgaAssetKeyRenamed) ||
          Object.keys(window.EDIT || {}).length > 0 ||
          Boolean((window as any).__WATERMARK_LAYERS?.length) ||
          Boolean((window as any).__chromaKey?.enabled) ||
          Boolean((window as any).__edgeFeather?.enabled) ||
          hasAssetShinesPag ||
          hasMaskEditsPag ||
          hasActiveComposerModifications((window as any).__projectComposerState) ||
          (S &&
            ((+$('#w').value && +$('#w').value !== S.w) ||
              (+$('#h').value && +$('#h').value !== S.h) ||
              (+$('#fps').value && Math.abs(+$('#fps').value - Math.round(S.fps)) > 0.5)));
        if (hasPagEdits) F = 'pag';
      }
      if (!/^(lottie|dotlottie|svga|webp|apng|mov|pag)$/.test(F)) return prev();
      if (!cur || !S) return toast('Upload a supported file first');
      const W = +$('#w').value || S.w,
        H = +$('#h').value || S.h,
        fps = Math.max(1, +$('#fps').value || 15),
        q = (+$('#qual').value || 100) / 100,
        base = cur.name.replace(/\.\w+$/, ''),
        btn = $('#start');
      btn.disabled = true;
      S.stop();
      try {
        if (F === 'pag') {
          const stEl = document.getElementById('exportStatus');
          if (stEl) stEl.textContent = 'جاري تشفير وتصدير ملف PAG الاحترافي (.pag)…';
          const forceHardBakePag = Boolean(
            (window as any).__WATERMARK_LAYERS?.some((w: any) => w?.antiAiShield && w?.antiAiHardBake)
          );

          const audioPayload =
            typeof (window as any).svgaPrepareAudioPayload === 'function'
              ? await (window as any).svgaPrepareAudioPayload(fps, S.n || 1)
              : null;

          // If we have decomposed layers in window.SV.m and raster-only effects (no chroma/edgeFeather/trim/vector shapes),
          // compose decomposed SVGA with unified 1-piece .matte shines and render matte-aware WebP frames for PAG.
          if (
            window.SV &&
            window.SV.m &&
            !forceHardBakePag &&
            !(window as any).__chromaKey?.enabled &&
            !(window as any).__edgeFeather?.enabled &&
            !Boolean($('#trim')?.checked) &&
            !window.SV.m.shapes
          ) {
            const timelineBaseMoviePag =
              S && S._timelineModified
                ? resampleSvgaMovieForTimeline(
                    window.SV.m,
                    S._timelineStartSec || 0,
                    S.n,
                    fps
                  )
                : window.SV.m;
            const decomposedBlob = await exportDecomposedSvgaProject(timelineBaseMoviePag, W, H, fps, 100);
            const pagMovie = await parseMovie(
              await inf(new Uint8Array(await decomposedBlob.arrayBuffer()), 'deflate')
            );
            const webpFrames = await renderSvgaMovieToWebpFrames(pagMovie, 180);
            const pagBytes = encodePagFileBinary({
              width: W,
              height: H,
              fps,
              svgaMovie: pagMovie,
              webpFrames,
              audioBytes: audioPayload?.bytes || null,
            });
            await dl(new Blob([pagBytes as any], { type: 'application/octet-stream' }), base + '.pag');
          } else {
            // Render frames from any source format (MP4, VAP, YYEVA, SVGA, GIF, WebP, Lottie, PAG) into PAG binary
            const frPngBytes: Uint8Array[] = [];
            const webpFrames: Uint8Array[] = [];
            await render(W, H, fps, async (c, x) => {
              if (!forceHardBakePag) {
                const pngBlob = await window.pngQ(c, q < 1, false);
                frPngBytes.push(new Uint8Array(await pngBlob.arrayBuffer()));
              }
              const wBlob = await bl(c, 'image/webp', q);
              if (wBlob && wBlob.type === 'image/webp') {
                const u = new Uint8Array(await wBlob.arrayBuffer());
                if (u.length >= 20 && u[0] === 0x52 && u[8] === 0x57) {
                  webpFrames.push(u);
                  return;
                }
              }
              const id = x.getImageData(0, 0, W, H);
              webpFrames.push(encodeLosslessWebPFrame(id.data, W, H));
            });
            const pagBytes = encodePagFileBinary({
              width: W,
              height: H,
              fps,
              totalFrames: webpFrames.length,
              ...(forceHardBakePag ? {} : { framesPng: frPngBytes }),
              webpFrames,
              audioBytes: audioPayload?.bytes || null,
            });
            await dl(new Blob([pagBytes as any], { type: 'application/octet-stream' }), base + '.pag');
          }
          if (stEl) stEl.textContent = '';
        } else if (F === 'mov') {
          const w2 = W + (W % 2),
            h2 = H + (H % 2),
            r = await record(w2, h2, fps, q, 'mp4', {
              size: [w2, h2],
              paint: (o, c) => {
                o.clearRect(0, 0, w2, h2);
                o.drawImage(c, 0, 0);
              },
            });
          if (r.ext !== 'mp4') throw Error('MOV needs MP4 recording (use latest Chrome or Edge)');
          const u = new Uint8Array(await r.blob.arrayBuffer());
          u.set([113, 116, 32, 32], 8);
          await dl(new Blob([u], { type: 'video/quicktime' }), base + '.mov');
        } else if (F === 'apng') {
          const rgbaFrames: Uint8Array[] = [];
          await render(W, H, fps, async (c, x) => {
            const id = x.getImageData(0, 0, W, H);
            rgbaFrames.push(new Uint8Array(id.data.buffer.slice(0)));
          });
          const stEl = document.getElementById('exportStatus');
          if (stEl) stEl.textContent = 'Encoding Animated PNG (APNG)…';
          const apngBytes = await encodeAnimatedApngAsync(rgbaFrames, W, H, fps, q, 0);
          await dl(new Blob([apngBytes.slice()], { type: 'image/apng' }), base + '.apng');
        } else if (F === 'webp') {
          const webpBuffers: Uint8Array[] = [];
          await render(W, H, fps, async (c, x) => {
            const blob = await bl(c, 'image/webp', q);
            if (blob && blob.type === 'image/webp') {
              const ab = await blob.arrayBuffer();
              const u = new Uint8Array(ab);
              if (
                u.length >= 20 &&
                TD.decode(u.subarray(0, 4)) === 'RIFF' &&
                TD.decode(u.subarray(8, 12)) === 'WEBP'
              ) {
                webpBuffers.push(u);
                return;
              }
            }
            // Fallback to pure TypeScript Lossless VP8L encoder if browser canvas.toBlob('image/webp') fell back to PNG
            const id = x.getImageData(0, 0, W, H);
            webpBuffers.push(encodeLosslessWebPFrame(id.data, W, H));
          });
          const stEl = document.getElementById('exportStatus');
          if (stEl) stEl.textContent = 'Muxing Animated WebP…';
          await dl(webpMux(webpBuffers, W, H, fps), base + '.webp');
        } else {
          const fr = [];
          const isSvgaOut = F === 'svga';
          await render(W, H, fps, async (c) => {
            fr.push(await window.pngQ(c, isSvgaOut ? true : window.__cmp, isSvgaOut));
          });
          if (F === 'svga') {
            const audioPayload =
              typeof (window as any).svgaPrepareAudioPayload === 'function'
                ? await (window as any).svgaPrepareAudioPayload(fps, fr.length)
                : null;
            const sv = await svgaEnc(fr, W, H, fps, audioPayload);
            await dl(await window.svgaAddAudio(sv, fps, fr.length), base + '.svga');
          } else if (F === 'lottie')
            await dl(
              new Blob([JSON.stringify(lotJson(await Promise.all(fr.map(b64)), W, H, fps, 0))], {
                type: 'application/json',
              }),
              base + '.json'
            );
          else {
            const z = new JSZip(),
              nm = fr.map((_, i) => 'f' + String(i).padStart(4, '0') + '.png');
            z.file(
              'manifest.json',
              new Blob([
                JSON.stringify({
                  version: '1.0',
                  generator: 'MotionTools',
                  author: 'MotionTools',
                  animations: [{ id: 'animation', speed: 1, loop: true }],
                }),
              ])
            );
            z.file('animations/animation.json', new Blob([JSON.stringify(lotJson(nm, W, H, fps, 1))]));
            fr.forEach((b, i) => z.file('images/' + nm[i], b));
            await dl(await z.generateAsync({ type: 'blob' }), base + '.lottie');
          }
        }
      } catch (e) {
        toast(e.message || 'Conversion failed');
        throw e;
      } finally {
        btn.disabled = false;
        if (!S.paused) S.go();
      }
    };
  })();

  /* Block 8: Compression engine */
  (() => {
    const cat = (a) => {
      const o = new Uint8Array(a.reduce((t, x) => t + x.length, 0));
      let p = 0;
      for (const x of a) {
        o.set(x, p);
        p += x.length;
      }
      return o;
    };
    const qv = () => (+$('#qual').value || 100) / 100;
    async function ready() {
      if (!window.pako) (window as any).pako = pako;
      if (!window.UPNG) (window as any).UPNG = UPNG;
      if (!window.UPNG || !window.pako) {
        toast('Compression library could not load; saving uncompressed');
        return false;
      }
      return true;
    }
    window.cmpReady = ready;
    window.pngQ = async function (c, use, forSvga = false) {
      if (!use && !forSvga) return bl(c, 'image/png');
      const { qualityPercent, mode } = getSvgaCompressionConfig();
      const effectiveMode: SvgaCompressionMode = forSvga ? mode : 'png8_only';
      const target = computeSvgaSpriteCompressionTarget(
        c.width,
        c.height,
        qualityPercent,
        effectiveMode
      );
      const d = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, c.width, c.height);
      const resampled =
        target.targetW !== c.width || target.targetH !== c.height
          ? resampleRgbaPremultiplied(d.data, c.width, c.height, target.targetW, target.targetH)
          : new Uint8Array(d.data.buffer, d.data.byteOffset, d.data.byteLength);
      const png8Bytes = quantizeAndEncodePng8Dithered(resampled, target.targetW, target.targetH, {
        maxColors: target.maxColors,
        ditherStrength: target.ditherStrength,
      });
      const blob: any = new Blob([png8Bytes], { type: 'image/png' });
      blob.__spriteScale = {
        origW: c.width,
        origH: c.height,
        targetW: target.targetW,
        targetH: target.targetH,
        sx: target.sx,
        sy: target.sy,
      };
      return blob;
    };
    const pv = (n) => {
      const o = [];
      while (n > 127) {
        o.push((n % 128) | 128);
        n = Math.floor(n / 128);
      }
      o.push(n);
      return Uint8Array.from(o);
    };
    async function svgaRecomp(f) {
      const raw = new Uint8Array(await f.arrayBuffer());
      const { qualityPercent, mode } = getSvgaCompressionConfig();
      if (raw[0] === 0x50 && raw[1] === 0x4b) {
        const movie1 = await parseSvga1ZipToMovie(raw);
        const deflated = encodeOfficialSvga2MoviePayload(movie1, { compressionLevel: 5 });
        const res = await compressSvga2BinaryAsync(deflated, qualityPercent, mode);
        return new Blob([res.bytes.slice()], { type: 'application/octet-stream' });
      }
      const res = await compressSvga2BinaryAsync(raw, qualityPercent, mode);
      return new Blob([res.bytes.slice()], { type: 'application/octet-stream' });
    }
    const prev = $('#start').onclick;
    $('#start').onclick = async () => {
      let F = (window as any).__overrideExportFmt || $('#fmt').value;
      const L = qv() < 1;
      if (!cur) {
        toast('Upload a supported file first');
        if ((window as any).__silentBatchMode) throw Error('Upload a supported file first');
        return;
      }
      const cleanCurName = String(cur.name || '')
        .trim()
        .replace(/(?:\s*\(\d+\)|\s*\[\d+\]|\s+-\s*copy(?:\s*\(\d+\))?|\s+copy(?:\s*\d+)?|\s*-\s*نسخة(?:\s*\(\d+\))?)+$/gi, '');
      const ext = cleanCurName.split('.').pop().toLowerCase(),
        base = cleanCurName.replace(/\.\w+$/, '');
      if (F === 'orig' && L) {
        if (ext === 'svga' || (cur as any)._detectedFormat === 'svga') {
          const b = $('#start');
          b.disabled = true;
          try {
            if (await ready()) {
              const o = await svgaRecomp(cur);
              return await dl(o, base + '_min.svga');
            }
          } catch (e) {
            toast(e.message);
            if ((window as any).__silentBatchMode) throw e;
          } finally {
            b.disabled = false;
          }
          return;
        }
        const resolvedLossyFmt = resolveEffectiveTargetFormat({
          requestedFmt: F,
          overrideFmt: (window as any).__overrideExportFmt,
          fileName: cur.name,
          detectedFormat: (cur as any)._detectedFormat,
          sourceMetaKind: S?.meta?.kind,
          hasMultiFrames: Boolean(S && S.n > 1),
          needsReencode: true,
        });
        if (!resolvedLossyFmt || resolvedLossyFmt === 'orig') {
          toast('Pick a target format to compress this file');
          if ((window as any).__silentBatchMode) throw Error('Pick a target format to compress this file');
          return;
        }
        F = resolvedLossyFmt;
        (window as any).__overrideExportFmt = F;
        if (Array.from($('#fmt').options).some((opt: any) => opt.value === F)) {
          $('#fmt').value = F;
        }
      }
      const ok = (L || F === 'svga') && (await ready());
      window.__cmp = ok;
      return prev();
    };
  })();

  /* Block 9: SVGA 2.0 Upgrade */
  window.SVP = null;
  function normalizeSvgaVideoEntity(vi, parsedMovie) {
    if (!vi || typeof vi !== 'object') return vi;
    const rawImages = vi.images || {};
    const imgDims = {};
    for (const [k, val] of Object.entries(rawImages)) {
      if (typeof val !== 'string' || !val) continue;
      let rawB64 = val;
      if (val.startsWith('data:')) {
        const commaIdx = val.indexOf(',');
        if (commaIdx >= 0) rawB64 = val.slice(commaIdx + 1);
      } else if (!val.startsWith('blob:') && !val.startsWith('http:') && !val.startsWith('https:')) {
        if (val.startsWith('/9j/') && !val.startsWith('/9j/2w')) {
          rawImages[k] = 'data:image/jpeg;base64,' + val;
        } else if (val.startsWith('UklGR')) {
          rawImages[k] = 'data:image/webp;base64,' + val;
        } else if (val.startsWith('R0lGOD')) {
          rawImages[k] = 'data:image/gif;base64,' + val;
        }
      }
      if (parsedMovie && parsedMovie.im && parsedMovie.im[k]) {
        const d = readImageDimensionsFromBytes(parsedMovie.im[k]);
        if (d) {
          imgDims[k] = d;
          continue;
        }
      }
      try {
        const headB64 = rawB64.slice(0, 1200);
        const d = readImageDimensionsFromBytes(unbase64(headB64));
        if (d) imgDims[k] = d;
      } catch (_) {}
    }

    const sprites = Array.isArray(vi.sprites) ? vi.sprites : [];
    for (let spIdx = 0; spIdx < sprites.length; spIdx++) {
      const sp = sprites[spIdx];
      if (!sp || !Array.isArray(sp.frames)) continue;
      const cleanKey = (sp.imageKey || '').replace(/\.matte$/, '');
      if (cleanKey.startsWith('vapmask_') || cleanKey.startsWith('avatar') || cleanKey.startsWith('textName')) {
        continue;
      }
      const dim = imgDims[sp.imageKey] || imgDims[cleanKey];
      const parsedSp =
        parsedMovie && Array.isArray(parsedMovie.sp) ? parsedMovie.sp[spIdx] : null;

      for (let fIdx = 0; fIdx < sp.frames.length; fIdx++) {
        const f = sp.frames[fIdx];
        if (!f) continue;
        if (f.shapes && f.shapes.length > 0) continue;

        const pf =
          parsedSp &&
          parsedSp.key === sp.imageKey &&
          Array.isArray(parsedSp.fr) &&
          parsedSp.fr[fIdx]
            ? parsedSp.fr[fIdx]
            : null;

        if (pf && pf.w > 0 && pf.h > 0 && pf.t && pf.t.length === 6) {
          f.layout = f.layout || { x: 0, y: 0, width: pf.w, height: pf.h };
          f.layout.x = pf.x || 0;
          f.layout.y = pf.y || 0;
          f.layout.width = pf.w;
          f.layout.height = pf.h;
          f.transform = f.transform || { a: 1, b: 0, c: 0, d: 1, tx: 0, ty: 0 };
          f.transform.a = pf.t[0];
          f.transform.b = pf.t[1];
          f.transform.c = pf.t[2];
          f.transform.d = pf.t[3];
          f.transform.tx = pf.t[4];
          f.transform.ty = pf.t[5];
          if (pf.clipPath) {
            f.clipPath = pf.clipPath;
            if (f.maskPath) f.maskPath._d = pf.clipPath;
          }
          continue;
        }

        if (!dim || dim.w <= 0 || dim.h <= 0) continue;
        const imgW = dim.w;
        const imgH = dim.h;
        const fw = f.layout && f.layout.width > 0 ? f.layout.width : imgW;
        const fh = f.layout && f.layout.height > 0 ? f.layout.height : imgH;
        const fx = (f.layout && f.layout.x) || 0;
        const fy = (f.layout && f.layout.y) || 0;
        const clipD = (f.maskPath && f.maskPath._d) || f.clipPath || '';

        if (isSpriteSheetAtlasClipFrame(clipD, fw, fh, imgW, imgH)) continue;

        if (
          Math.abs(fw - imgW) > 0.25 ||
          Math.abs(fh - imgH) > 0.25 ||
          Math.abs(fx) > 0.01 ||
          Math.abs(fy) > 0.01
        ) {
          const sx = fw / imgW;
          const sy = fh / imgH;
          const tr = f.transform || { a: 1, b: 0, c: 0, d: 1, tx: 0, ty: 0 };
          const a = tr.a ?? 1;
          const b = tr.b ?? 0;
          const c = tr.c ?? 0;
          const d = tr.d ?? 1;
          const tx = tr.tx ?? 0;
          const ty = tr.ty ?? 0;
          f.transform = {
            a: a * sx,
            b: b * sx,
            c: c * sy,
            d: d * sy,
            tx: a * fx + c * fy + tx,
            ty: b * fx + d * fy + ty,
          };
          f.layout = { x: 0, y: 0, width: imgW, height: imgH };
          if (clipD && clipD.trim().length > 0) {
            const scaledD = transformSvgPath2D(clipD, 1 / sx, 1 / sy, -fx / sx, -fy / sy);
            f.clipPath = scaledD;
            if (f.maskPath) f.maskPath._d = scaledD;
          }
        }
      }
    }
    return vi;
  }

  async function svgaUpgrade(f, v, cv) {
    window.SVP = null;
    await getLib('SVGA');
    if (!window.SVGA) {
      if (window.SV && (window.SV.m.shapes || window.SV.m.matte))
        toast('SVGA library could not load (check connection); matte/vector layers may look wrong');
      return;
    }
    let upgradeUrl = '';
    try {
      upgradeUrl = URL.createObjectURL(f);
      const vi = await new Promise((ok, no) => new SVGA.Parser().load(f, ok, no)).catch(
          () => new Promise((ok, no) => new SVGA.Parser().load(upgradeUrl, ok, no))
        );
      if (!S || cur !== f) return;
      normalizeSvgaVideoEntity(vi, window.SV?.m);
      const baseW = S.w || (vi && vi.videoSize && vi.videoSize.width) || 360;
      const baseH = S.h || (vi && vi.videoSize && vi.videoSize.height) || 360;
      const baseFps = S.fps || (vi && vi.FPS) || 20;
      const [hiW, hiH] = getHiResCanvasDims(baseW, baseH),
        d = document.createElement('div');
      d.style.cssText = 'width:' + hiW + 'px;height:' + hiH + 'px;flex-shrink:0';
      cv.remove();
      v.appendChild(d);
      const pl = new SVGA.Player(d);
      if (vi && Array.isArray(vi.audios)) {
        vi.audios = [];
      }
      pl.setVideoItem(vi);
      try {
        pl._resize = () => {};
        const origPlUpdate = typeof pl._update === 'function' ? pl._update.bind(pl) : null;
        if (origPlUpdate && !(pl as any)._assetShineUpdateWrapped) {
          (pl as any)._assetShineUpdateWrapped = true;
          pl._update = function () {
            if (
              S &&
              window.SVP === pl &&
              S._assetShines &&
              Object.keys(S._assetShines).length > 0
            ) {
              const curIdx = Number((pl as any)._currentFrame ?? (pl as any).currentFrame ?? 0) || 0;
              syncSvgaAssetShineTexturesForPlayer(pl, curIdx);
            }
            return origPlUpdate();
          };
        }
      } catch (_) {}
      // Apply any existing edited/chroma-keyed images to the upgraded player
      if (window.EDIT) {
        for (const [ek, eu] of Object.entries(window.EDIT)) {
          try {
            pl.setImage(eu, ek);
          } catch (_) {}
        }
      }
      if (!S.paused && (!S._timelineModified || S._timelineFpsOnlyChanged) && !isStageExportFrozen(window as any)) {
        pl.startAnimation();
      } else {
        try {
          pl.pauseAnimation?.();
        } catch (_) {}
      }
      window.SVP = pl;
      if (S?._assetShines && Object.keys(S._assetShines).length > 0) {
        syncSvgaAssetShineTexturesForPlayer(pl, Number((window as any).__svgaCurrentFrame) || 0);
      }
      syncPreviewSize();
      pl.onFrame((fr) => {
        if (!S || window.SVP !== pl) return;
        curSvgaIdx = fr;
        if (!S._timelineModified || S._timelineFpsOnlyChanged) {
          (window as any).__svgaCurrentFrame = fr;
          (pl as any).currentFrame = fr;
        }
        if (S._assetShines && Object.keys(S._assetShines).length > 0) {
          syncSvgaAssetShineTexturesForPlayer(pl, fr);
        }
        if ((!S._timelineModified || S._timelineFpsOnlyChanged) && !isStageExportFrozen(window as any)) {
          const activeFps = (S && S._naturalFps) || baseFps || (S && S.fps) || 20;
          if (window.PA) window.PA.sync(fr / activeFps);
        }
      });
      let curSvgaIdx = Number((window as any).__svgaCurrentFrame) || 0;
      const upgradedRawDraw = (c, W, H) => {
        const svCv = d.querySelector('canvas') as HTMLCanvasElement | null;
        if (svCv && svCv.width > 0 && svCv.height > 0) {
          try {
            c.drawImage(svCv, 0, 0, W, H);
            return;
          } catch (_) {}
        }
        if (window.SV && window.SV.m) {
          svPaint(c, W, H, curSvgaIdx);
        }
      };
      Object.assign(S, {
        _repaintCurrent: () => {
          if (S._assetShines && Object.keys(S._assetShines).length > 0) {
            syncSvgaAssetShineTexturesForPlayer(pl, curSvgaIdx);
          }
          try {
            if (S.paused) {
              pl.stepToFrame(curSvgaIdx, false);
            }
            pl._renderer?.drawFrame?.(curSvgaIdx);
          } catch (_) {}
        },
        _rawSet: async (i) => {
          const natN = Math.max(1, S._naturalN || S.n || 1);
          curSvgaIdx = Math.max(0, Math.min(natN - 1, Math.round(i)));
          (window as any).__svgaCurrentFrame = curSvgaIdx;
          (pl as any).currentFrame = curSvgaIdx;
          S._syncFallbackIdx?.(curSvgaIdx);
          if (S._assetShines && Object.keys(S._assetShines).length > 0) {
            syncSvgaAssetShineTexturesForPlayer(pl, curSvgaIdx);
          }
          try {
            pl.pauseAnimation?.();
          } catch (_) {}
          pl.stepToFrame(curSvgaIdx, false);
          try {
            pl._renderer?.drawFrame?.(curSvgaIdx);
          } catch (_) {}
          await sleep(8);
        },
        _rawStop: () => pl.pauseAnimation(),
        _rawGo: () => pl.startAnimation(),
        set: async (i) => {
          const natN = Math.max(1, S._naturalN || S.n || 1);
          curSvgaIdx = Math.max(0, Math.min(natN - 1, Math.round(i)));
          (window as any).__svgaCurrentFrame = curSvgaIdx;
          (pl as any).currentFrame = curSvgaIdx;
          S._syncFallbackIdx?.(curSvgaIdx);
          if (S._assetShines && Object.keys(S._assetShines).length > 0) {
            syncSvgaAssetShineTexturesForPlayer(pl, curSvgaIdx);
          }
          try {
            pl.pauseAnimation?.();
          } catch (_) {}
          pl.stepToFrame(curSvgaIdx, false);
          try {
            pl._renderer?.drawFrame?.(curSvgaIdx);
          } catch (_) {}
          await sleep(8);
        },
        stop: () => pl.pauseAnimation(),
        go: () => pl.startAnimation(),
      });
      S._setWrappedByTimeline = false;
      rebindTimelineHandlersOnSource(S);
      if (S._timelineModified) {
        S._syncTimelinePlaybackLoop?.();
      }
      if (typeof S._bindRawDraw === 'function') {
        S._bindRawDraw(upgradedRawDraw);
      } else {
        S._rawDraw = upgradedRawDraw;
        S.draw = upgradedRawDraw;
      }
      if ((window as any).__chromaKey?.enabled && (window as any).__chromaKey?.applyToLayers !== false) {
        (window as any).__applyChromaKeyToStageAndAssets?.((window as any).__chromaKey);
      }
      if (S && typeof (window as any).__rehydrateSessionVisualsOnSource === 'function') {
        void (window as any).__rehydrateSessionVisualsOnSource(S);
      }
    } catch (e) {} finally {
      if (upgradeUrl) {
        try {
          URL.revokeObjectURL(upgradeUrl);
        } catch (_) {}
      }
    }
  }
  const _ae = applyEdit;
  applyEdit = async function (u, k) {
    (window.EDIT = window.EDIT || {})[k] = u;
    (window as any).__primaryShineMaskSeq = ((window as any).__primaryShineMaskSeq || 0) + 1;
    if (window.SVP)
      try {
        window.SVP.setImage(u, k);
      } catch (e) {}
    const allSlots = (window as any).__getEffectiveVapSlots?.(S) || S?.meta?.dynamicSlots || [];
    if (allSlots.length > 0) {
      const slot = allSlots.find((s: any) => s.assetKey === k);
      if (slot) {
        S._slotGeometryOverrides = S._slotGeometryOverrides || {};
        S._slotGeometryOverrides[slot.srcId] = preserveMaskPlacementOnContentReplace(
          S._slotGeometryOverrides[slot.srcId],
          slot
        );
        S._vapSlotReplacements = S._vapSlotReplacements || {};
        const im = await imgOf(u);
        if (im) {
          const prev = S._vapSlotReplacements[slot.srcId] || {};
          S._vapSlotReplacements[slot.srcId] = {
            ...prev,
            active: true,
            hidden: false,
            source: im,
            customImg: true,
            dataUrl: u,
            fitMode: prev.fitMode || slot.fitType || 'fitXY',
            useMask: prev.useMask !== false,
          };
          S._bakeReplacedSlots = true;
          S._hasMaskEdits = true;
          const thumbEl = document.querySelector(`#vapDynamicMasksPanel [data-vap-thumb="${slot.srcId}"]`) as HTMLImageElement | null;
          if (thumbEl) thumbEl.src = u;
          const badgeEl = document.querySelector(`#vapDynamicMasksPanel [data-vap-status="${slot.srcId}"]`) as HTMLElement | null;
          if (badgeEl) {
            badgeEl.textContent = '✓ تم الاستبدال';
            badgeEl.style.background = 'rgba(16, 185, 129, 0.2)';
            badgeEl.style.color = '#34d399';
          }
          if (S.vid && S._alphaCanvas && S.meta) {
            const x = S._alphaCanvas.getContext('2d');
            if (x) {
              x.clearRect(0, 0, S._alphaCanvas.width, S._alphaCanvas.height);
              vapDraw(x, S._alphaCanvas.width, S._alphaCanvas.height, S.vid, S.meta);
            }
          } else {
            (window as any).__syncNonVapMaskStageOverlay?.(S);
          }
          (window as any).__emitVapMasksChange?.(S);
          (window as any).__refreshVapDynamicMasksPanel?.(S);
        }
      }
    }
    const detectedFrames: VapDetectedEmbeddedFrame[] = S?._detectedEmbeddedFrames || [];
    if (detectedFrames.length > 0) {
      const df = detectedFrames.find((f) => f.assetKey === k || f.id === k);
      if (df) {
        S._embeddedFrameOverrides = S._embeddedFrameOverrides || {};
        const im = await imgOf(u);
        if (im) {
          S._embeddedFrameOverrides[df.id] = {
            ...(S._embeddedFrameOverrides[df.id] || { id: df.id }),
            hidden: false,
            replacementDataUrl: u,
            replacementSource: im,
          };
          S._hasMaskEdits = true;
          if (S.vid && S._alphaCanvas && S.meta) {
            const x = S._alphaCanvas.getContext('2d');
            if (x) {
              x.clearRect(0, 0, S._alphaCanvas.width, S._alphaCanvas.height);
              vapDraw(x, S._alphaCanvas.width, S._alphaCanvas.height, S.vid, S.meta);
            }
          }
          (window as any).__emitVapMasksChange?.(S);
          (window as any).__refreshVapDynamicMasksPanel?.(S);
        }
      }
    }
    return _ae(u, k);
  };

  let exportDecomposedSvgaProject: any = null;
  let buildNonSvgaDecomposedSvgaBlob: any = null;
  let exportOptionsRef: any = null;
  let getEffectiveMaskSlotsRef: any = null;
  let resolveEffectivePlacementsForSourceRef: any = null;
  let seekVideoRef: any = null;
  let contentDrawRef: any = null;

  /* Block 10: Audio engine + native SVGA patch export */
  (() => {
    const cat = (a) => {
        const o = new Uint8Array(a.reduce((t, x) => t + x.length, 0));
        let p = 0;
        for (const x of a) {
          o.set(x, p);
          p += x.length;
        }
        return o;
      },
      pv = (n) => {
        const o = [];
        while (n > 127) {
          o.push((n % 128) | 128);
          n = Math.floor(n / 128);
        }
        o.push(n);
        return Uint8Array.from(o);
      },
      pi = (f, v) => cat([pv(f << 3), pv(v)]),
      pf = (f, v) => cat([pv((f << 3) | 5), new Uint8Array(new Float32Array([v]).buffer)]),
      pb = (f, d) => cat([pv((f << 3) | 2), pv(d.length), d]),
      ps2 = (f, s) => pb(f, new TextEncoder().encode(s));
    window.EDIT = window.EDIT || {};
    const AU = (window.AU = { cur: null, add: null, vol: 1, del: false, dirty: false, mix: null as any });
    let AC = null;
    const actx = () => AC || (AC = new (window.AudioContext || window.webkitAudioContext)());
    const isMp3 = (b) =>
      !!b &&
      b.length > 3 &&
      ((b[0] === 0x49 && b[1] === 0x44 && b[2] === 0x33) || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0));
    const isAudioBin = (b) => {
      if (!b || b.length < 4) return false;
      if (isMp3(b)) return true;
      if (
        b.length >= 12 &&
        b[0] === 0x52 &&
        b[1] === 0x49 &&
        b[2] === 0x46 &&
        b[3] === 0x46 &&
        b[8] === 0x57 &&
        b[9] === 0x41 &&
        b[10] === 0x56 &&
        b[11] === 0x45
      )
        return true;
      if (b[0] === 0x4f && b[1] === 0x67 && b[2] === 0x67 && b[3] === 0x53) return true;
      if (b[0] === 0xff && (b[1] & 0xf6) === 0xf0) return true;
      if (b.length >= 8 && b[4] === 0x66 && b[5] === 0x74 && b[6] === 0x79 && b[7] === 0x70) return true;
      return false;
    };
    const ensureMp3Id3Header = (b: Uint8Array | null | undefined): Uint8Array => {
      if (!b || b.length === 0) return new Uint8Array(0);
      // Official SVGA 2.0 players (svgaplayerweb, SVGAPlayer-iOS/Android/Web) check
      // bytes[0..2] === "ID3" (0x49, 0x44, 0x33 -> Base64 "SUQz") to recognize MP3 audio in MovieEntity.images.
      if (b.length >= 3 && b[0] === 0x49 && b[1] === 0x44 && b[2] === 0x33) {
        return b;
      }
      const id3v2Header = new Uint8Array([0x49, 0x44, 0x33, 0x03, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00]);
      return cat([id3v2Header, b]);
    };
    async function svgaParts(f) {
      const raw = new Uint8Array(await f.arrayBuffer());
      if (raw[0] === 0x50) return null;
      const u = await inf(raw, 'deflate'),
        r = new PB(u),
        ents = [],
        imgs = {},
        unscalableKeys = new Set<string>();
      let movieFps = 20,
        movieFrames = 0;
      while (!r.end) {
        const t = r.vi(),
          fl = t >>> 3,
          w = t & 7;
        if (fl === 2 && w === 2) {
          pm(r.by(), (g, q) => {
            if (g === 1 || g === 2) {
              q.f32();
              return 1;
            }
            if (g === 3) {
              movieFps = q.vi() || 20;
              return 1;
            }
            if (g === 4) {
              movieFrames = q.vi() || 0;
              return 1;
            }
            return 0;
          });
        } else if (fl === 5 && w === 2) {
          const e = {};
          pm(r.by(), (g, q) => {
            if (g === 1) e.key = TD.decode(q.by());
            else if (g >= 2 && g <= 5) e['n' + g] = q.vi();
            else return 0;
            return 1;
          });
          ents.push(e);
        } else if (fl === 3 && w === 2) {
          let k = '',
            v = null;
          pm(r.by(), (g, q) => {
            if (g === 1) k = TD.decode(q.by());
            else if (g === 2) v = q.by().slice();
            else return 0;
            return 1;
          });
          imgs[k] = v;
        } else if (fl === 4 && w === 2) {
          let sKey = '';
          let hasClipOrShapes = false;
          pm(r.by(), (g, q) => {
            if (g === 1) {
              sKey = TD.decode(q.by());
              return 1;
            }
            if (g === 2) {
              pm(q.by(), (fg, fq) => {
                if (fg === 4) {
                  const cp = fq.by();
                  if (cp && cp.length > 0) hasClipOrShapes = true;
                  return 1;
                }
                if (fg === 5) {
                  fq.by();
                  hasClipOrShapes = true;
                  return 1;
                }
                return 0;
              });
              return 1;
            }
            return 0;
          });
          if (sKey && hasClipOrShapes) unscalableKeys.add(sKey);
        } else r.skip(w);
      }
      return { u, ents, imgs, unscalableKeys, movieFps, movieFrames };
    }
    async function toCv(b) {
      const bm = await createImageBitmap(b),
        c = mk(bm.width, bm.height);
      c.getContext('2d').drawImage(bm, 0, 0);
      return c;
    }
    async function svgaPatch(f, o) {
      o = o || {};
      const P = await svgaParts(f);
      if (!P) throw Error('SVGA 1.x files cannot be patched');
      const u = P.u,
        ak = new Set(P.ents.map((e) => e.key)),
        au = o.audio,
        drop = au && (au.del || au.set),
        { qualityPercent, mode } = getSvgaCompressionConfig(),
        scaleMap: Record<string, SpriteScaleEntry> = {},
        compressedImages: Record<string, Uint8Array> = {};

      // Pass 1: Compress and/or apply edits to all image entries in P.imgs so scaleMap is ready for SpriteEntity (field 4)
      for (const [ks, val] of Object.entries(P.imgs)) {
        if (ak.has(ks) || isAudioBin(val)) continue;
        const canDownscale = !P.unscalableKeys?.has(ks);
        const effMode = canDownscale ? mode : 'png8_only';
        const ed = o.edits && o.edits[ks];
        if (ed) {
          const cv = await toCv(ed);
          const pngBlob: any = await window.pngQ(cv, true, !!o.comp && canDownscale);
          compressedImages[ks] = new Uint8Array(await pngBlob.arrayBuffer());
          if (canDownscale && pngBlob.__spriteScale) {
            scaleMap[ks] = pngBlob.__spriteScale;
          }
        } else if (o.comp && val && val.length > 8) {
          if (val[0] === 0x89 && val[1] === 0x50) {
            try {
              const res = compressPngBufferLikeReference(val, qualityPercent, effMode);
              compressedImages[ks] = res.bytes;
              if (canDownscale) {
                scaleMap[ks] = {
                  origW: res.origW,
                  origH: res.origH,
                  targetW: res.targetW,
                  targetH: res.targetH,
                  sx: res.sx,
                  sy: res.sy,
                };
              }
            } catch (_) {
              const cv = await toCv(new Blob([val]));
              const pngBlob: any = await window.pngQ(cv, true, canDownscale);
              const nb = new Uint8Array(await pngBlob.arrayBuffer());
              if (nb.length < val.length || (canDownscale && pngBlob.__spriteScale && pngBlob.__spriteScale.sx > 1)) {
                compressedImages[ks] = nb;
                if (canDownscale && pngBlob.__spriteScale) scaleMap[ks] = pngBlob.__spriteScale;
              }
            }
          } else if (val[0] === 0xff || val[0] === 0x52) {
            try {
              const cv = await toCv(new Blob([val]));
              const pngBlob: any = await window.pngQ(cv, true, canDownscale);
              const nb = new Uint8Array(await pngBlob.arrayBuffer());
              if (nb.length < val.length || (canDownscale && pngBlob.__spriteScale && pngBlob.__spriteScale.sx > 1)) {
                compressedImages[ks] = nb;
                if (canDownscale && pngBlob.__spriteScale) scaleMap[ks] = pngBlob.__spriteScale;
              }
            } catch (_) {}
          }
        }
        if (!scaleMap[ks]) {
          const actualBytes = compressedImages[ks] || val;
          const dim = readImageDimensionsFromBytes(actualBytes);
          if (dim) {
            scaleMap[ks] = {
              origW: dim.w,
              origH: dim.h,
              targetW: dim.w,
              targetH: dim.h,
              sx: 1,
              sy: 1,
            };
          }
        }
      }

      // Pass 2: Rebuild MovieEntity in strict ascending Protobuf field order (1 -> 2 -> 3 -> 4 -> 5)
      const r = new PB(u),
        f12 = [],
        f3 = [],
        f4 = [],
        f5 = [];
      while (!r.end) {
        const st = r.p,
          t = r.vi(),
          fl = t >>> 3,
          w = t & 7;
        if (fl === 3 && w === 2) {
          const ent = r.by();
          let key = null,
            val = null;
          pm(ent, (g, q) => {
            if (g === 1) {
              key = q.by();
              return 1;
            }
            if (g === 2) {
              val = q.by();
              return 1;
            }
            return 0;
          });
          const ks = TD.decode(key);
          if (drop && (ak.has(ks) || ks === 'audio_0' || isAudioBin(val))) continue;
          let nv = compressedImages[ks] || val;
          if ((ak.has(ks) || isMp3(nv)) && nv) {
            nv = ensureMp3Id3Header(nv);
          }
          const e = cat([pv((1 << 3) | 2), pv(key.length), key, pv((2 << 3) | 2), pv(nv.length), nv]);
          f3.push(cat([pv((3 << 3) | 2), pv(e.length), e]));
        } else if (fl === 4 && w === 2) {
          const spriteRaw = r.by();
          const updatedSprite = rescaleSvgaSpriteEntityProtobuf(spriteRaw, scaleMap);
          f4.push(pb(4, updatedSprite));
        } else if (fl === 5 && w === 2) {
          r.by();
          if (!drop) f5.push(u.subarray(st, r.p));
        } else {
          r.skip(w);
          f12.push(u.subarray(st, r.p));
        }
      }
      if (au && au.set) {
        const mp3WithId3 = ensureMp3Id3Header(au.set);
        const effFps = Math.max(1, o.fps || P.movieFps || (S && S.fps) || 20);
        const totalFrames = Math.max(1, o.n || P.movieFrames || (S && S.n) || Math.ceil(au.dur * effFps));
        const durMs = Math.max(1, Math.round((au.dur || totalFrames / effFps) * 1000));
        const ae = cat([ps2(1, 'audio_0'), pi(2, 0), pi(3, totalFrames), pi(4, 0), pi(5, durMs)]);
        f3.push(pb(3, cat([ps2(1, 'audio_0'), pb(2, mp3WithId3)])));
        f5.push(pb(5, ae));
      }
      const wmLayers: AppliedWatermarkLayer[] = (window as any).__WATERMARK_LAYERS || [];
      if (wmLayers.length > 0) {
        const totalFrames = Math.max(1, o.n || P.movieFrames || (S && S.n) || 1);
        for (let wmIdx = 0; wmIdx < wmLayers.length; wmIdx++) {
          const wm = wmLayers[wmIdx];
          const url = A[wm.imageKey] || wm.dataUrl;
          if (!url) continue;
          if (wm.gridDataUrl) {
            try {
              const gBytes = new Uint8Array(await (await fetch(wm.gridDataUrl)).arrayBuffer());
              const gKey = wm.antiAiShield
                ? generateStealthWatermarkSpriteKey(`${wm.imageKey}_g`, wmIdx + 10)
                : `${wm.imageKey}_grid`;
              const gW = wm.animWidth || (S && S.w) || 413;
              const gH = wm.animHeight || (S && S.h) || 413;
              f3.push(pb(3, cat([ps2(1, gKey), pb(2, gBytes)])));
              const gLay = pb(2, cat([pf(1, 0), pf(2, 0), pf(3, gW), pf(4, gH)]));
              const gTr = pb(3, cat([pf(1, 1), pf(2, 0), pf(3, 0), pf(4, 1), pf(5, 0), pf(6, 0)]));
              const gFrameBytes = pb(
                2,
                cat([pf(1, Math.max(0.02, Math.min(1, (wm.gridOpacity ?? 38) / 100))), gLay, gTr])
              );
              const gFrames = [];
              for (let fi = 0; fi < totalFrames; fi++) gFrames.push(gFrameBytes);
              f4.push(pb(4, cat([ps2(1, gKey), ...gFrames])));
            } catch (_) {}
          }
          const rawWmBytes = new Uint8Array(await (await fetch(url)).arrayBuffer());
          let pngBytes = rawWmBytes;
          try {
            if (rawWmBytes[0] === 0x89 && rawWmBytes[1] === 0x50) {
              pngBytes = compressPngBufferLikeReference(rawWmBytes, qualityPercent, 'png8_only').bytes;
            }
          } catch (_) {}
          const spriteKey = wm.antiAiShield
            ? generateStealthWatermarkSpriteKey(wm.imageKey, wmIdx)
            : wm.imageKey;
          f3.push(pb(3, cat([ps2(1, spriteKey), pb(2, pngBytes)])));
          const [a, b, c, d, tx, ty] = computeAffineMatrix2D(
            wm.x,
            wm.y,
            wm.width,
            wm.height,
            wm.scale,
            wm.rotation
          );
          const lay = pb(2, cat([pf(1, 0), pf(2, 0), pf(3, wm.width), pf(4, wm.height)]));
          const tr = pb(3, cat([pf(1, a), pf(2, b), pf(3, c), pf(4, d), pf(5, tx), pf(6, ty)]));
          const frameBytes = pb(2, cat([pf(1, Math.max(0, Math.min(1, wm.opacity / 100))), lay, tr]));
          const allFrames = [];
          for (let fi = 0; fi < totalFrames; fi++) allFrames.push(frameBytes);
          f4.push(pb(4, cat([ps2(1, spriteKey), ...allFrames])));
        }
      }
      const rawMovieOut = cat([...f12, ...f3, ...f4, ...f5]);
      const deflated = pako?.deflate ? pako.deflate(rawMovieOut, { level: 9 }) : await inf2(rawMovieOut);
      return new Blob([deflated], { type: 'application/octet-stream' });
    }
    window.svgaPatch = svgaPatch;
    LIBS.defs.Howl = [
      './howler.min.js',
      'https://cdn.jsdelivr.net/npm/howler@2.2.4/dist/howler.core.min.js',
    ];
    LIBS.defs.lamejs = [
      'https://cdn.jsdelivr.net/npm/lamejs@1.2.1/lame.min.js',
      'https://cdnjs.cloudflare.com/ajax/libs/lamejs/1.2.1/lame.all.min.js',
      'https://unpkg.com/lamejs@1.2.1/lame.min.js',
    ];
    async function encodeMp3(buf, vol, startSec = 0, endSec = 0) {
      await getLib('lamejs');
      if (!window.lamejs) throw Error('MP3 encoder (lamejs) could not load');
      const srcSr = buf.sampleRate || 48000,
        sr = srcSr === 44100 || srcSr === 48000 || srcSr === 32000 ? srcSr : 44100,
        ch = Math.min(2, Math.max(1, buf.numberOfChannels || 1)),
        enc = new lamejs.Mp3Encoder(ch, sr, 128),
        sIdx = Math.max(0, Math.min(buf.length, Math.round((startSec || 0) * srcSr))),
        eIdx =
          endSec && endSec > startSec
            ? Math.max(sIdx, Math.min(buf.length, Math.round(endSec * srcSr)))
            : buf.length,
        srcSliceLen = Math.max(0, eIdx - sIdx),
        dstSliceLen = Math.max(0, Math.round((srcSliceLen * sr) / srcSr)),
        fadeLen = Math.min(128, Math.floor(dstSliceLen / 8)),
        cv = (x) => {
          const floatSlice =
            sr === srcSr
              ? x.subarray(sIdx, eIdx)
              : resampleChannelFloat32(x, srcSr, sr, dstSliceLen, 1, sIdx, false);
          const o = new Int16Array(floatSlice.length);
          for (let i = 0; i < floatSlice.length; i++) {
            let env = 1;
            if (sIdx > 0 && fadeLen > 4 && i < fadeLen) env = i / fadeLen;
            else if (fadeLen > 4 && i > floatSlice.length - 1 - fadeLen)
              env = (floatSlice.length - 1 - i) / fadeLen;
            const v = Math.max(-1, Math.min(1, floatSlice[i] * vol * env));
            o[i] = v < 0 ? v * 32768 : v * 32767;
          }
          return o;
        },
        L = cv(buf.getChannelData(0)),
        R = ch > 1 ? cv(buf.getChannelData(1)) : null,
        parts = [];
      for (let i = 0; i < L.length; i += 1152) {
        const a =
          ch > 1
            ? enc.encodeBuffer(L.subarray(i, i + 1152), R.subarray(i, i + 1152))
            : enc.encodeBuffer(L.subarray(i, i + 1152));
        if (a.length) parts.push(new Uint8Array(a.buffer, a.byteOffset, a.byteLength).slice());
      }
      const e = enc.flush();
      if (e.length) parts.push(new Uint8Array(e.buffer, e.byteOffset, e.byteLength).slice());
      return ensureMp3Id3Header(cat(parts));
    }
    const finalAudio = (window.finalAudio = () => {
      if (AU.del) return null;
      const s = AU.add || AU.cur;
      return s ? { buf: s.buf, vol: AU.vol, bytes: s.bytes, isMp3: s.mp3 } : null;
    });
    const mp3For = async (a, startSec = 0, endSec = 0) => {
      const isTrimmed = startSec > 0.005 || (endSec > 0 && endSec < a.buf.duration - 0.01);
      if (a.isMp3 && a.vol === 1 && a.bytes && !isTrimmed) {
        return ensureMp3Id3Header(a.bytes);
      }
      return encodeMp3(a.buf, a.vol, startSec, endSec);
    };
    const prepareSvgaAudioPayload = async (fps, n) => {
      if (AU.detectPromise) {
        try {
          await AU.detectPromise;
        } catch (_) {}
      }
      if (!finalAudio() && !AU.del && cur && (cur.__rawBytes || (S && S.vid))) {
        try {
          await detect(cur);
        } catch (_) {}
      }
      const a = finalAudio();
      if (!a || !a.buf) return null;
      const featherCfg = (window as any).__edgeFeather;
      const trimCheck = $('#trim') as HTMLInputElement | null;
      const isTrimOn = Boolean((trimCheck && trimCheck.checked) || (featherCfg && featherCfg.trimEnabled));
      let sSec = 0,
        eSec = 0;
      if (isTrimOn) {
        sSec = Number(
          trimCheck && trimCheck.checked
            ? ($('#trimStart') as HTMLInputElement)?.value || 0
            : featherCfg?.trimStartTime || 0
        );
        eSec = Number(
          trimCheck && trimCheck.checked
            ? ($('#trimEnd') as HTMLInputElement)?.value || 0
            : featherCfg?.trimEndTime || 0
        );
      }
      const mp3Bytes = await mp3For(a, sSec, eSec);
      const effDur = eSec > sSec ? eSec - sSec : a.buf.duration;
      return { bytes: ensureMp3Id3Header(mp3Bytes), dur: effDur, fps, n };
    };
    (window as any).svgaPrepareAudioPayload = prepareSvgaAudioPayload;
    window.svgaAddAudio = async (b, fps, n) => {
      if (b && (b as any).__hasEmbeddedAudio) return b;
      try {
        const payload = await prepareSvgaAudioPayload(fps, n);
        if (!payload || !payload.bytes || payload.bytes.length === 0) return b;
        return await svgaPatch(b, { audio: { set: payload.bytes, dur: payload.dur }, fps, n });
      } catch (e) {
        console.warn('svgaAddAudio error:', e);
        toast((e?.message || 'Audio error') + ' - saved without audio');
        return b;
      }
    };

    const bakeEdgeFeatherIntoActiveMovie = async (cfg: EdgeFeatherConfig): Promise<number> => {
      let bakedCount = 0;
      if (window.SV && window.SV.m && window.SV.m.im && Object.keys(window.SV.m.im).length > 0) {
        const movie = window.SV.m;
        const bitmaps = window.SV.bm || {};

        const res = await bakeEdgeFeatherIntoSvgaMovie(movie, cfg, bitmaps);
        if (res.bakedCount > 0) {
          bakedCount = res.bakedCount;
          if (!window.EDIT) window.EDIT = {};
          for (const [k, u8] of Object.entries(res.updatedImages)) {
            movie.im[k] = u8;
            if (res.updatedBitmaps?.[k]) {
              window.SV.bm[k] = res.updatedBitmaps[k];
            }
            const blob = new Blob([u8 as unknown as BlobPart], { type: 'image/png' });
            window.EDIT[k] = URL.createObjectURL(blob);
          }
        }
      }

      // Store persistent baked edge feather configuration for all project types (VAP, MP4, Canvas, Video, GIF, PAG, APNG, Lottie, etc.)
      (window as any).__bakedEdgeFeather = { ...cfg, enabled: true };
      (window as any).__edgeFeather = { ...cfg, enabled: true };

      // Re-apply stage feather view
      if (typeof (window as any).__reapplyStageEdgeFeather === 'function') {
        (window as any).__reapplyStageEdgeFeather();
      }

      // Update layers panel thumbnails
      try {
        buildAssets();
      } catch (_) {}

      // Refresh SVG player if active
      if (window.SVP && typeof window.SVP.stepToFrame === 'function') {
        const cf = window.SVP.currentFrame || 0;
        window.SVP.stepToFrame(cf, false);
      }
      (window as any).__primaryShineMaskSeq = ((window as any).__primaryShineMaskSeq || 0) + 1;

      return Math.max(1, bakedCount);
    };

    (window as any).__bakeEdgeFeatherIntoLayers = bakeEdgeFeatherIntoActiveMovie;

    window.withAudio = async (st) => {
      window.__aStart = window.__aStop = null;
      const a = finalAudio();
      if (!a) return st;
      try {
        const c = new (window.AudioContext || window.webkitAudioContext)(),
          d = c.createMediaStreamDestination(),
          s = c.createBufferSource(),
          g = c.createGain();
        s.buffer = a.buf;
        g.gain.value = a.vol;
        s.connect(g);
        g.connect(d);
        d.stream.getAudioTracks().forEach((t) => st.addTrack(t));
        window.__aStart = () => {
          c.resume();
          s.start();
        };
        window.__aStop = () => {
          try {
            s.stop();
          } catch (e) {}
          c.close();
        };
      } catch (e) {
        window.__hasAu = false;
      }
      return st;
    };
    exportDecomposedSvgaProject = async (
      baseMovie: any,
      targetW: number,
      targetH: number,
      targetFps: number,
      qualityPercent: number = 100,
      exportOpts?: {
        composerStateOverride?: ProjectComposerState;
        ignoreGlobalPrimaryTransform?: boolean;
        primaryShineCroppedFramesOverride?: Array<CroppedShineFrameItem | null>;
        standaloneShineOnly?: {
          targetKind: StandaloneShineTargetKind;
          targetId?: string;
        };
        onComposedMovie?: (movie: any) => void;
      }
    ): Promise<Blob> => {
      // Preserve exact playback duration whenever targetFps differs from baseMovie.fps
      const srcMovieFps = Math.max(1, Number(baseMovie?.fps) || 20);
      const srcMovieN = Math.max(1, Math.round(Number(baseMovie?.n) || 1));
      const safeOutFps = Math.max(1, Math.round(Number(targetFps) || srcMovieFps));
      if (!exportOpts?.standaloneShineOnly && srcMovieN > 1 && Math.abs(safeOutFps - srcMovieFps) > 0.05) {
        const preservedFrames = Math.max(1, Math.round((srcMovieN / srcMovieFps) * safeOutFps));
        baseMovie = resampleSvgaMovieForTimeline(baseMovie, 0, preservedFrames, safeOutFps);
      }

      const composerState: ProjectComposerState =
        exportOpts?.composerStateOverride ||
        (window as any).__projectComposerState ||
        INITIAL_PROJECT_COMPOSER_STATE;
      const needsShineFor = (kind: StandaloneShineTargetKind, id?: string): boolean => {
        const s = exportOpts?.standaloneShineOnly;
        if (!s) return true;
        if (s.targetKind === 'all') return true;
        if (s.targetKind !== kind) return false;
        if (!s.targetId || !id) return true;
        return s.targetId === id;
      };

      // 1. Collect image edits from window.EDIT
      const imageReplacements: Record<string, Uint8Array> = {};
      if (window.EDIT) {
        for (const [k, url] of Object.entries(window.EDIT)) {
          try {
            const resp = await fetch(url as string);
            const ab = await resp.arrayBuffer();
            imageReplacements[k] = new Uint8Array(ab);
          } catch (_) {}
        }
      }

      // 1b. If Edge Feather is active and hasn't been baked yet, bake it into layer images now
      const activeFeather: EdgeFeatherConfig | undefined = (window as any).__edgeFeather;
      if (
        activeFeather?.enabled &&
        (activeFeather.topMargin > 0 ||
          activeFeather.bottomMargin > 0 ||
          activeFeather.leftMargin > 0 ||
          activeFeather.rightMargin > 0 ||
          activeFeather.featherRadius > 0)
      ) {
        try {
          const baked = await bakeEdgeFeatherIntoSvgaMovie(baseMovie, activeFeather, window.SV?.bm);
          if (baked.bakedCount > 0) {
            for (const [k, u8] of Object.entries(baked.updatedImages)) {
              imageReplacements[k] = u8;
            }
          }
        } catch (e) {
          console.warn('Edge feather auto-bake during export:', e);
        }
      }

      // 2. Handle audio
      let finalAudiosRaw = Array.isArray(baseMovie.audiosRaw) ? [...baseMovie.audiosRaw] : undefined;
      if (AU.dirty) {
        if (AU.del) {
          finalAudiosRaw = [];
          for (const k of Object.keys(baseMovie.im || {})) {
            if (/^audio[_-]/i.test(k)) {
              delete baseMovie.im[k];
            }
          }
        } else if (AU.add || AU.vol !== 1) {
          const a = finalAudio();
          if (a) {
            const mp3Bytes = await mp3For(a);
            if (mp3Bytes && mp3Bytes.length > 0) {
              imageReplacements['audio_main'] = mp3Bytes;
              finalAudiosRaw = [];
            }
          }
        }
      } else if (
        (!finalAudiosRaw || !finalAudiosRaw.length) &&
        !Object.keys(baseMovie.im || {}).some((k) => /^audio[_-]/i.test(k)) &&
        !AU.del &&
        AU.cur
      ) {
        const a = finalAudio();
        if (a) {
          const mp3Bytes = await mp3For(a);
          if (mp3Bytes && mp3Bytes.length > 0) {
            imageReplacements['audio_main'] = mp3Bytes;
            finalAudiosRaw = [];
          }
        }
      }

      const canvasToPngBytes = (cv: HTMLCanvasElement): Promise<Uint8Array> =>
        new Promise<Uint8Array>((resolve) => {
          cv.toBlob((blob) => {
            if (!blob) {
              resolve(new Uint8Array());
              return;
            }
            blob.arrayBuffer().then((ab) => resolve(new Uint8Array(ab)));
          }, 'image/png');
        });
      const tinyBlankCv = mk(2, 2);
      const tinyBlankPngBytes = await canvasToPngBytes(tinyBlankCv);

      // 3. Handle secondary overlay layers
      const encodeUnifiedShineBeam = async (
        w: number,
        h: number,
        cfg: LayerShineConfig | undefined | null
      ): Promise<{
        beamPngBytes: Uint8Array;
        beamW: number;
        beamH: number;
        worldBeamW: number;
        worldBeamH: number;
      } | null> => {
        if (!cfg?.enabled) return null;
        const rendered = renderUnifiedShineBeamCanvas(Math.max(1, w), Math.max(1, h), cfg);
        if (!rendered) return null;
        const bytes = await canvasToPngBytes(rendered.canvas);
        if (!bytes || bytes.length === 0) return null;
        return {
          beamPngBytes: bytes,
          beamW: rendered.beamW,
          beamH: rendered.beamH,
          worldBeamW: rendered.worldBeamW,
          worldBeamH: rendered.worldBeamH,
        };
      };

      const overlayMovies = new Map<string, any>();
      const overlayRenderedFrames = new Map<string, { width: number; height: number; frames: Uint8Array[] }>();
      const overlayShineFrames = new Map<string, { width: number; height: number; frames: Uint8Array[] }>();
      const overlayShineCroppedFrames = new Map<string, Array<CroppedShineFrameItem | null>>();
      const overlayShineSpecs = new Map<string, UnifiedShineSpec>();
      const baseSvgaTotal = Math.max(1, Math.round(baseMovie.n || 1));

      const overlays = composerState.overlays || [];
      const preserveMasksPreCheck = S ? S._preserveMasksOnExport !== false : false;
      const effSlotsPreCheck = preserveMasksPreCheck ? (window as any).__getEffectiveVapSlots?.(S) || [] : [];
      const wmLayersPreCheck: AppliedWatermarkLayer[] = (window as any).__WATERMARK_LAYERS || [];
      const preActiveAssetShines: Record<string, LayerShineConfig> = (S && S._assetShines) || {};
      const overlayTotalFramesList: number[] = [];
      for (const layer of overlays) {
        if (layer.transform?.visible === false) continue;
        const rt = (window as any).__getSecondaryOverlayRuntime?.(layer.id);
        if (!rt) continue;
        const ovF = Math.max(1, Math.round(rt.parsedMovie?.n || rt.totalFrames || 1));
        overlayTotalFramesList.push(ovF);
      }
      const hasAnyActiveShineForLen = Boolean(
        composerState.primaryTransform?.shine?.enabled ||
        overlays.some((ov) => ov.transform?.visible !== false && ov.transform?.shine?.enabled) ||
        effSlotsPreCheck.some((sl: any) => sl?.motionTransform?.shine?.enabled) ||
        Object.values(preActiveAssetShines).some((sh) => sh?.enabled) ||
        wmLayersPreCheck.some((wm) => wm?.shine?.enabled)
      );
      const effectiveComposedTotalFrames = computeComposedMovieTotalFrames({
        primaryFramesCount: baseSvgaTotal,
        pTrans: composerState.primaryTransform,
        overlays,
        overlayTotalFramesList,
        maskTransforms: effSlotsPreCheck.map((sl: any) => sl?.motionTransform),
        hasAnyStaticShine: hasAnyActiveShineForLen,
      });

      for (const layer of overlays) {
        if (layer.transform?.visible === false) continue;
        const rt = (window as any).__getSecondaryOverlayRuntime?.(layer.id);
        if (!rt) continue;
        const wantOvShine = Boolean(layer.transform?.shine?.enabled && needsShineFor('overlay', layer.id));

        if (rt.parsedMovie && rt.parsedMovie.im && rt.parsedMovie.sp) {
          overlayMovies.set(layer.id, rt.parsedMovie);
          if (wantOvShine && typeof rt.drawAtTime === 'function') {
            const ovW = Math.max(1, Math.round(rt.parsedMovie.w || rt.width || layer.width || 300));
            const ovH = Math.max(1, Math.round(rt.parsedMovie.h || rt.height || layer.height || 300));
            const ovRawN = Math.max(1, Math.round(rt.parsedMovie.n || rt.totalFrames || 1));
            const oShineTotal = effectiveComposedTotalFrames;
            const mCv = mk(ovW, ovH);
            const mCtx = mCv.getContext('2d', { willReadFrequently: true });
            const shScratch: CroppedShineCanvasScratch = {};
            const croppedArr: Array<CroppedShineFrameItem | null> = [];
            if (mCtx) {
              if (ovRawN === 1) {
                if (typeof rt.seekToTime === 'function') {
                  try { await rt.seekToTime(0); } catch (_) {}
                }
                mCtx.clearRect(0, 0, ovW, ovH);
                mCtx.save();
                mCtx.translate(ovW / 2, ovH / 2);
                rt.drawAtTime(mCtx, ovW, ovH, 0, layer.alphaMode || 'auto');
                mCtx.restore();
                for (let fi = 0; fi < oShineTotal; fi++) {
                  croppedArr.push(
                    renderCroppedShinePngFrameFromCanvas(
                      mCv,
                      ovW,
                      ovH,
                      fi,
                      oShineTotal,
                      layer.transform.shine,
                      undefined,
                      shScratch
                    )
                  );
                }
              } else {
                const ovFps = Math.max(1, rt.fps || 24);
                for (let fi = 0; fi < oShineTotal; fi++) {
                  const pre = computeUnifiedShineBeamFrameTransform(
                    ovW,
                    ovH,
                    fi,
                    oShineTotal,
                    layer.transform.shine
                  );
                  if (!pre.active) {
                    croppedArr.push(null);
                    continue;
                  }
                  const tSec = (fi % ovRawN) / ovFps;
                  if (typeof rt.seekToTime === 'function') {
                    try { await rt.seekToTime(tSec); } catch (_) {}
                  }
                  mCtx.clearRect(0, 0, ovW, ovH);
                  mCtx.save();
                  mCtx.translate(ovW / 2, ovH / 2);
                  rt.drawAtTime(mCtx, ovW, ovH, tSec, layer.alphaMode || 'auto');
                  mCtx.restore();
                  croppedArr.push(
                    renderCroppedShinePngFrameFromCanvas(
                      mCv,
                      ovW,
                      ovH,
                      fi,
                      oShineTotal,
                      layer.transform.shine,
                      undefined,
                      shScratch
                    )
                  );
                }
              }
            }
            if (croppedArr.some(Boolean)) {
              overlayShineCroppedFrames.set(layer.id, croppedArr);
            }
          }
        } else if (typeof rt.drawAtTime === 'function') {
          const lw = Math.max(1, Math.round(rt.width || layer.width || 300));
          const lh = Math.max(1, Math.round(rt.height || layer.height || 300));
          const rawNFrames = Math.max(1, rt.totalFrames || 1);
          const scratch = mk(lw, lh);
          const sCtx = scratch.getContext('2d', { willReadFrequently: true })!;
          const frames: Uint8Array[] = [];
          const ovTotalShine = effectiveComposedTotalFrames;
          const shScratch: CroppedShineCanvasScratch = {};
          const croppedArr: Array<CroppedShineFrameItem | null> = [];

          for (let fi = 0; fi < rawNFrames; fi++) {
            const tSec = fi / Math.max(1, rt.fps || 25);
            if (typeof rt.seekToTime === 'function') {
              try {
                await rt.seekToTime(tSec);
              } catch (_) {}
            }
            sCtx.clearRect(0, 0, lw, lh);
            sCtx.save();
            sCtx.translate(lw / 2, lh / 2);
            rt.drawAtTime(sCtx, lw, lh, tSec, layer.alphaMode || 'auto');
            sCtx.restore();
            const pngBytes = await canvasToPngBytes(scratch);
            if (pngBytes.length > 0) {
              frames.push(pngBytes);
            }
            if (wantOvShine && rawNFrames > 1 && fi < ovTotalShine) {
              croppedArr.push(
                renderCroppedShinePngFrameFromCanvas(
                  scratch,
                  lw,
                  lh,
                  fi,
                  ovTotalShine,
                  layer.transform.shine,
                  undefined,
                  shScratch
                )
              );
            }
          }

          if (wantOvShine && frames.length > 0) {
            if (rawNFrames === 1) {
              for (let fi = 0; fi < ovTotalShine; fi++) {
                croppedArr.push(
                  renderCroppedShinePngFrameFromCanvas(
                    scratch,
                    lw,
                    lh,
                    fi,
                    ovTotalShine,
                    layer.transform.shine,
                    undefined,
                    shScratch
                  )
                );
              }
            } else if (ovTotalShine > rawNFrames) {
              for (let fi = rawNFrames; fi < ovTotalShine; fi++) {
                const pre = computeUnifiedShineBeamFrameTransform(
                  lw,
                  lh,
                  fi,
                  ovTotalShine,
                  layer.transform.shine
                );
                if (!pre.active) {
                  croppedArr.push(null);
                  continue;
                }
                const srcBytes = frames[fi % frames.length];
                let bmp: ImageBitmap | null = null;
                try {
                  bmp = await createImageBitmap(new Blob([srcBytes as any], { type: 'image/png' }));
                  croppedArr.push(
                    renderCroppedShinePngFrameFromCanvas(
                      bmp,
                      lw,
                      lh,
                      fi,
                      ovTotalShine,
                      layer.transform.shine,
                      undefined,
                      shScratch
                    )
                  );
                } catch (_) {
                  croppedArr.push(null);
                } finally {
                  try { bmp?.close?.(); } catch {}
                }
              }
            }
            if (croppedArr.some(Boolean)) {
              overlayShineCroppedFrames.set(layer.id, croppedArr);
            }
          }

          if (frames.length > 0) {
            overlayRenderedFrames.set(layer.id, {
              width: lw,
              height: lh,
              frames,
            });
          }
        }
      }

      // 4. Global scale and mirror options
      const globalScalePercent = exportOpts?.ignoreGlobalPrimaryTransform
        ? 100
        : Number(($('#scale') as HTMLInputElement)?.value) || 100;
      const globalMirror: 'none' | 'horizontal' | 'vertical' = exportOpts?.ignoreGlobalPrimaryTransform
        ? 'none'
        : ((($('#mirror') as HTMLSelectElement)?.value || 'none') as 'none' | 'horizontal' | 'vertical');
      const maskShineFrames = new Map<string, Uint8Array[]>();
      const maskShineCroppedFrames = new Map<string, Array<CroppedShineFrameItem | null>>();
      const maskShineSpecs = new Map<string, UnifiedShineSpec>();

      // 4b. Collect ALL active VAP mask slots (including unreplaced slots so SVGA replacement keeps exact Z-band & clipPath)
      const maskSprites: Array<{
        id: string;
        x: number;
        y: number;
        w: number;
        h: number;
        z: number;
        zLayer?: MaskDepthBand;
        clipPath?: string;
        motionTransform?: ProjectLayerTransform;
        perFrameRects?: Array<{
          visible: boolean;
          frame: [number, number, number, number];
          mt?: number;
        }>;
        pngBytes: Uint8Array;
      }> = [];
      if (S) {
        const preserveMasksOnExport = S?._preserveMasksOnExport !== false;
        const effSlots = preserveMasksOnExport ? (window as any).__getEffectiveVapSlots?.(S) || [] : [];
        const reps = S._vapSlotReplacements || {};
        const svgaTotalFrames = Math.max(1, Math.round(baseMovie.n || S.n || 1));
        const hasDynamicMetaFrames = Boolean(S.meta && Array.isArray(S.meta.dynamicFrames) && S.meta.dynamicFrames.length > 0);
        for (const sl of effSlots) {
          const rep = reps[sl.srcId];
          if (rep && rep.hidden) continue;
          const fillRgb = parseHexColorRgb((sl as any).fillColor);
          const hasRep = Boolean(rep && rep.active && !rep.hidden && rep.source);
          const f = sl.defaultFrame || [0, 0, sl.w || 120, sl.h || 120];
          const sw = Math.max(2, Math.round(f[2]));
          const sh = Math.max(2, Math.round(f[3]));
          const useMaskClip = rep?.useMask !== false;
          const clipPath = useMaskClip
            ? buildSvgClipPathForMaskPreset(sl.shapePreset, sw, sh, sl.isTextSlot)
            : undefined;
          const mc = mk(sw, sh);
          const mx = mc.getContext('2d', { willReadFrequently: true });
          if (!mx) continue;
          mx.clearRect(0, 0, sw, sh);
          if (hasRep && rep.source) {
            const srcEl = rep.source;
            const sW = Number(srcEl.naturalWidth || srcEl.width || sw) || sw;
            const sH = Number(srcEl.naturalHeight || srcEl.height || sh) || sh;
            const rect = computeSlotFitDrawRect(
              sW,
              sH,
              sw,
              sh,
              rep.fitMode || sl.fitType || 'fitXY',
              Number(rep.scale) > 0 ? Number(rep.scale) : 1,
              Number(rep.offsetX) || 0,
              Number(rep.offsetY) || 0
            );
            mx.imageSmoothingEnabled = true;
            mx.imageSmoothingQuality = 'high';
            mx.drawImage(srcEl, rect.dx, rect.dy, rect.dw, rect.dh);
            if (useMaskClip && typeof (window as any).__buildSlotMaskCanvas === 'function') {
              const maskCv = (window as any).__buildSlotMaskCanvas(sl, S, S.vid, sl.defaultMFrame, sw, sh);
              const mCtx = maskCv?.getContext('2d', { willReadFrequently: true });
              if (mCtx) {
                const ld = mx.getImageData(0, 0, sw, sh);
                const md = mCtx.getImageData(0, 0, sw, sh);
                applyLuminanceMaskToRgba(ld.data, md.data, sw, sh);
                mx.putImageData(ld, 0, 0);
              }
            }
          } else if (fillRgb && typeof (window as any).__buildSlotMaskCanvas === 'function') {
            const maskCv = (window as any).__buildSlotMaskCanvas(sl, S, S.vid, sl.defaultMFrame, sw, sh);
            const mCtx = maskCv?.getContext('2d', { willReadFrequently: true });
            if (mCtx) {
              const md = mCtx.getImageData(0, 0, sw, sh);
              const colored = extractMaskPreviewRgba(md.data, sw, sh, fillRgb);
              mx.putImageData(new ImageData(colored, sw, sh), 0, 0);
            }
          }
          const pngBytes = await canvasToPngBytes(mc);
          if (pngBytes.length > 0) {
            let perFrameRects:
              | Array<{ visible: boolean; frame: [number, number, number, number]; mt?: number }>
              | undefined;
            if (hasDynamicMetaFrames && svgaTotalFrames > 1) {
              perFrameRects = [];
              for (let fi = 0; fi < svgaTotalFrames; fi++) {
                const pls = resolveEffectivePlacementsForSourceRef
                  ? resolveEffectivePlacementsForSourceRef(S, S.meta, fi)
                  : [];
                const act = resolveActiveMaskSlotDrawFrame(sl, pls);
                perFrameRects.push({ visible: act.visible, frame: act.frame, mt: act.mt });
              }
            }
            const maskSpriteId = `${sl.srcId}_${sl.srcTag}`;
            maskSprites.push({
              id: maskSpriteId,
              x: f[0],
              y: f[1],
              w: sw,
              h: sh,
              z: Number(sl.z ?? 0),
              zLayer: resolveMaskDepthBand(sl),
              ...(clipPath ? { clipPath } : {}),
              ...((sl as any).motionTransform ? { motionTransform: (sl as any).motionTransform as ProjectLayerTransform } : {}),
              ...(perFrameRects ? { perFrameRects } : {}),
              pngBytes,
            });

            const maskShine = (sl as any).motionTransform?.shine;
            if (
              maskShine?.enabled &&
              (needsShineFor('mask', sl.srcId) || needsShineFor('mask', maskSpriteId))
            ) {
              const maskTotalShine = effectiveComposedTotalFrames;
              const shScratch: CroppedShineCanvasScratch = {};
              const croppedArr: Array<CroppedShineFrameItem | null> = [];
              for (let fi = 0; fi < maskTotalShine; fi++) {
                croppedArr.push(
                  renderCroppedShinePngFrameFromCanvas(
                    mc,
                    sw,
                    sh,
                    fi,
                    maskTotalShine,
                    maskShine,
                    clipPath,
                    shScratch
                  )
                );
              }
              if (croppedArr.some(Boolean)) {
                maskShineCroppedFrames.set(maskSpriteId, croppedArr);
              }
            }
          }
        }
      }

      // 4c. Collect active watermark layers so decomposed SVGA export embeds them as top layers
      const watermarkSprites: Array<{
        imageKey: string;
        x: number;
        y: number;
        width: number;
        height: number;
        scale: number;
        rotation: number;
        opacity: number;
        animWidth?: number;
        animHeight?: number;
        pngBytes: Uint8Array;
        gridPngBytes?: Uint8Array;
        gridOpacity?: number;
        antiAiShield?: boolean;
      }> = [];
      const wmLayers: AppliedWatermarkLayer[] = (window as any).__WATERMARK_LAYERS || [];
      for (const wm of wmLayers) {
        if (!wm || !wm.imageKey) continue;
        const url = A[wm.imageKey] || (window.EDIT && window.EDIT[wm.imageKey]) || wm.dataUrl;
        if (!url) continue;
        try {
          const resp = await fetch(url);
          const ab = await resp.arrayBuffer();
          const pngBytes = new Uint8Array(ab);
          let gridPngBytes: Uint8Array | undefined;
          if (wm.gridDataUrl) {
            try {
              const gResp = await fetch(wm.gridDataUrl);
              const gAb = await gResp.arrayBuffer();
              const gU8 = new Uint8Array(gAb);
              if (gU8.length > 0) gridPngBytes = gU8;
            } catch (_) {}
          }
          if (pngBytes.length > 0) {
            watermarkSprites.push({
              imageKey: wm.imageKey,
              x: wm.x,
              y: wm.y,
              width: wm.width,
              height: wm.height,
              scale: wm.scale,
              rotation: wm.rotation,
              opacity: wm.opacity,
              animWidth: wm.animWidth || baseMovie.w || targetW,
              animHeight: wm.animHeight || baseMovie.h || targetH,
              pngBytes,
              ...(gridPngBytes ? { gridPngBytes, gridOpacity: wm.gridOpacity } : {}),
              antiAiShield: wm.antiAiShield,
            });
          }
        } catch (_) {}
      }

      // 4d. Normalize any non-PNG/JPEG raster sprite images (e.g. WebP from decomposed PAGs or merged overlays) to PNG for SVGA compatibility
      for (const [ik, rawAsset] of Object.entries(baseMovie.im || {})) {
        const candidate = imageReplacements[ik] || (rawAsset as Uint8Array);
        if (!candidate || candidate.byteLength < 8) continue;
        if (/^audio[_-]/i.test(ik)) continue;
        const isPng =
          candidate[0] === 0x89 && candidate[1] === 0x50 && candidate[2] === 0x4e && candidate[3] === 0x47;
        const isJpg = candidate[0] === 0xff && candidate[1] === 0xd8 && candidate[2] === 0xff;
        const isAudio =
          (candidate[0] === 0x49 && candidate[1] === 0x44 && candidate[2] === 0x33) ||
          (candidate[0] === 0xff && candidate[1] !== 0xd8 && (candidate[1] & 0xe0) === 0xe0) ||
          (candidate[0] === 0x52 &&
            candidate[1] === 0x49 &&
            candidate[2] === 0x46 &&
            candidate[3] === 0x46 &&
            candidate.byteLength >= 12 &&
            candidate[8] === 0x57 &&
            candidate[9] === 0x41 &&
            candidate[10] === 0x56 &&
            candidate[11] === 0x45);
        if (isPng || isJpg || isAudio) continue;
        try {
          const mime =
            candidate[0] === 0x52 &&
            candidate.byteLength >= 12 &&
            candidate[8] === 0x57 &&
            candidate[9] === 0x45
              ? 'image/webp'
              : candidate[0] === 0x47 && candidate[1] === 0x49 && candidate[2] === 0x46
                ? 'image/gif'
                : 'image/webp';
          const bm = await createImageBitmap(new Blob([candidate as any], { type: mime }));
          const nc = mk(Math.max(1, bm.width), Math.max(1, bm.height));
          nc.getContext('2d')?.drawImage(bm, 0, 0);
          try {
            bm.close?.();
          } catch {}
          const pngArr = await new Promise<Uint8Array>((resolve) => {
            nc.toBlob((blob) => {
              if (!blob) return resolve(new Uint8Array());
              blob.arrayBuffer().then((ab) => resolve(new Uint8Array(ab)));
            }, 'image/png');
          });
          if (pngArr.byteLength > 0) {
            imageReplacements[ik] = pngArr;
          }
        } catch (_) {}
      }

      // 5. Render Primary shine as tightly cropped pre-clipped PNG-8 frames (exact artwork curves/holes, 0 .matte bleed)
      let primaryShineFrames: Uint8Array[] | undefined;
      let primaryShineCroppedFrames: Array<CroppedShineFrameItem | null> | undefined =
        exportOpts?.primaryShineCroppedFramesOverride;
      let primaryShineSpec: UnifiedShineSpec | undefined;
      if (
        !primaryShineCroppedFrames &&
        composerState.primaryTransform?.shine?.enabled &&
        needsShineFor('primary') &&
        S
      ) {
        try {
          const pRawN = Math.max(1, Math.round(baseMovie.n || S.n || 1));
          const pShineTotal = effectiveComposedTotalFrames;
          const baseW0 = Math.max(1, Math.round(baseMovie.w || S.w || targetW));
          const baseH0 = Math.max(1, Math.round(baseMovie.h || S.h || targetH));
          const wasPaused0 = Boolean(S.paused);
          const savedFrame0 =
            typeof (window as any).__svgaCurrentFrame === 'number' ? (window as any).__svgaCurrentFrame : 0;
          S.stop?.();
          const savedSuppressPrim = (window as any).__suppressPrimaryShineInRender;
          (window as any).__suppressPrimaryShineInRender = true;
          try {
            const pDrawFn = S._rawDraw || S.draw;
            const pSilCv = mk(baseW0, baseH0);
            const pSilCtx = pSilCv.getContext('2d', { willReadFrequently: true });
            const shScratch: CroppedShineCanvasScratch = {};
            const croppedArr: Array<CroppedShineFrameItem | null> = [];
            if (pSilCtx && typeof pDrawFn === 'function') {
              if (pRawN === 1) {
                if (typeof S.set === 'function') {
                  try { await S.set(0); } catch (_) {}
                }
                pSilCtx.clearRect(0, 0, baseW0, baseH0);
                pDrawFn(pSilCtx, baseW0, baseH0);
                if (
                  activeFeather?.enabled &&
                  (activeFeather.topMargin > 0 ||
                    activeFeather.bottomMargin > 0 ||
                    activeFeather.leftMargin > 0 ||
                    activeFeather.rightMargin > 0 ||
                    activeFeather.featherRadius > 0)
                ) {
                  applyEdgeFeatherToContext(pSilCtx, baseW0, baseH0, activeFeather);
                }
                for (let fi = 0; fi < pShineTotal; fi++) {
                  croppedArr.push(
                    renderCroppedShinePngFrameFromCanvas(
                      pSilCv,
                      baseW0,
                      baseH0,
                      fi,
                      pShineTotal,
                      composerState.primaryTransform.shine,
                      undefined,
                      shScratch
                    )
                  );
                }
              } else {
                for (let fi = 0; fi < pShineTotal; fi++) {
                  const pre = computeUnifiedShineBeamFrameTransform(
                    baseW0,
                    baseH0,
                    fi,
                    pShineTotal,
                    composerState.primaryTransform.shine
                  );
                  if (!pre.active) {
                    croppedArr.push(null);
                    continue;
                  }
                  if (typeof S.set === 'function') {
                    try { await S.set(fi % pRawN); } catch (_) {}
                  }
                  pSilCtx.clearRect(0, 0, baseW0, baseH0);
                  pDrawFn(pSilCtx, baseW0, baseH0);
                  if (
                    activeFeather?.enabled &&
                    (activeFeather.topMargin > 0 ||
                      activeFeather.bottomMargin > 0 ||
                      activeFeather.leftMargin > 0 ||
                      activeFeather.rightMargin > 0 ||
                      activeFeather.featherRadius > 0)
                  ) {
                    applyEdgeFeatherToContext(pSilCtx, baseW0, baseH0, activeFeather);
                  }
                  croppedArr.push(
                    renderCroppedShinePngFrameFromCanvas(
                      pSilCv,
                      baseW0,
                      baseH0,
                      fi,
                      pShineTotal,
                      composerState.primaryTransform.shine,
                      undefined,
                      shScratch
                    )
                  );
                }
              }
            }
            if (croppedArr.some(Boolean)) {
              primaryShineCroppedFrames = croppedArr;
            }
          } finally {
            (window as any).__suppressPrimaryShineInRender = savedSuppressPrim;
            if (typeof S.set === 'function' && pRawN > 1) {
              try { await S.set(savedFrame0 % pRawN); } catch (_) {}
            }
            if (!wasPaused0 && !(window as any).__exportUiFrozen) {
              try { S.go?.(); } catch (_) {}
            }
          }
        } catch (err) {
          console.warn('Primary cropped PNG shine skipped:', err);
        }
      }

      // 5b. Build pre-clipped cropped PNG-8 per-asset shine tracks (matching each sprite's exact frame matrix & silhouette)
      const assetShineFrames = new Map<string, Uint8Array[]>();
      const assetShineCroppedFrames = new Map<string, Array<CroppedShineFrameItem | null>>();
      const assetShineSpecs = new Map<string, UnifiedShineSpec>();
      const activeAssetShines: Record<string, LayerShineConfig> = (S && S._assetShines) || {};
      const baseMatteKeysSet = new Set<string>();
      for (const bsp of baseMovie.sp || []) {
        if (bsp?.mk) baseMatteKeysSet.add(String(bsp.mk).trim());
      }
      for (const [ak, aShCfg] of Object.entries(activeAssetShines)) {
        if (!aShCfg?.enabled || !needsShineFor('asset', ak)) continue;
        if (ak.endsWith('.matte') || baseMatteKeysSet.has(ak)) continue;
        let assetImg: any = null;
        if (imageReplacements[ak]?.length) {
          try {
            assetImg = await createImageBitmap(new Blob([imageReplacements[ak] as any], { type: 'image/png' }));
          } catch (_) {}
        }
        if (!assetImg) {
          assetImg = window.SV?.bm?.[ak] || null;
        }
        if (!assetImg) {
          const rawBytes = baseMovie.im?.[ak];
          if (rawBytes && rawBytes.length > 0) {
            try {
              assetImg = await createImageBitmap(new Blob([rawBytes as any], { type: 'image/png' }));
            } catch (_) {}
          }
        }
        if (!assetImg) continue;
        const aw = Math.max(2, Math.round(assetImg.width || assetImg.naturalWidth || 64));
        const ah = Math.max(2, Math.round(assetImg.height || assetImg.naturalHeight || 64));
        const aShCount = effectiveComposedTotalFrames;
        const shScratch: CroppedShineCanvasScratch = {};
        const croppedArr: Array<CroppedShineFrameItem | null> = [];
        for (let fi = 0; fi < aShCount; fi++) {
          const item = renderCroppedShinePngFrameFromCanvas(
            assetImg,
            aw,
            ah,
            fi,
            aShCount,
            aShCfg,
            undefined,
            shScratch
          );
          croppedArr.push(item ? { ...item, sourceW: aw, sourceH: ah } : null);
        }
        if (croppedArr.some(Boolean)) {
          assetShineCroppedFrames.set(ak, croppedArr);
        }
      }

      // 5c. Build pre-clipped cropped PNG-8 watermark shine tracks (exact watermark bounds & silhouette)
      const watermarkShineFrames = new Map<string, Uint8Array[]>();
      const watermarkShineCroppedFrames = new Map<string, Array<CroppedShineFrameItem | null>>();
      const watermarkShineSpecs = new Map<string, UnifiedShineSpec>();
      for (let wmIdx = 0; wmIdx < wmLayers.length; wmIdx++) {
        const wm = wmLayers[wmIdx];
        if (!wm || !wm.imageKey || !wm.shine?.enabled) continue;
        const stealthK = wm.antiAiShield ? generateStealthWatermarkSpriteKey(wm.imageKey, wmIdx) : wm.imageKey;
        if (!needsShineFor('watermark', wm.imageKey) && !needsShineFor('watermark', stealthK)) continue;
        const wmSrc = wm._bmp || wm._img;
        if (!wmSrc) continue;
        const wmBaseW = Math.max(1, wm.animWidth || baseMovie.w || targetW);
        const wmBaseH = Math.max(1, wm.animHeight || baseMovie.h || targetH);
        const wmw = Math.max(2, Math.round(wm.width * (targetW / wmBaseW)));
        const wmh = Math.max(2, Math.round(wm.height * (targetH / wmBaseH)));
        const wmShCount = effectiveComposedTotalFrames;
        const shScratch: CroppedShineCanvasScratch = {};
        const croppedArr: Array<CroppedShineFrameItem | null> = [];
        for (let fi = 0; fi < wmShCount; fi++) {
          croppedArr.push(
            renderCroppedShinePngFrameFromCanvas(
              wmSrc,
              wmw,
              wmh,
              fi,
              wmShCount,
              wm.shine,
              undefined,
              shScratch
            )
          );
        }
        if (croppedArr.some(Boolean)) {
          watermarkShineCroppedFrames.set(wm.imageKey, croppedArr);
        }
      }

      // 6. Compose full unflattened movie (Zero canvas rasterization of primary layers!)
      const fitMode = (exportOpts?.ignoreGlobalPrimaryTransform
        ? 'stretch'
        : (($('#fit') as HTMLSelectElement)?.value || 'stretch')) as 'stretch' | 'contain' | 'cover';
      const compositeMovie = composeDecomposedSvgaMovie(
        { ...baseMovie, audiosRaw: finalAudiosRaw },
        composerState,
        {
          targetW,
          targetH,
          targetFps,
          globalScalePercent,
          globalMirror,
          fitMode,
          imageReplacements,
          overlayMovies,
          overlayRenderedFrames,
          maskSprites,
          watermarkSprites,
          ...(primaryShineCroppedFrames?.length ? { primaryShineCroppedFrames } : {}),
          ...(primaryShineSpec ? { primaryShineSpec } : {}),
          ...(primaryShineFrames ? { primaryShineFrames } : {}),
          ...(overlayShineCroppedFrames.size > 0 ? { overlayShineCroppedFrames } : {}),
          ...(overlayShineSpecs.size > 0 ? { overlayShineSpecs } : {}),
          ...(overlayShineFrames.size > 0 ? { overlayShineFrames } : {}),
          ...(maskShineCroppedFrames.size > 0 ? { maskShineCroppedFrames } : {}),
          ...(maskShineSpecs.size > 0 ? { maskShineSpecs } : {}),
          ...(maskShineFrames.size > 0 ? { maskShineFrames } : {}),
          ...(assetShineCroppedFrames.size > 0 ? { assetShineCroppedFrames } : {}),
          ...(assetShineSpecs.size > 0 ? { assetShineSpecs } : {}),
          ...(assetShineFrames.size > 0 ? { assetShineFrames } : {}),
          ...(watermarkShineCroppedFrames.size > 0 ? { watermarkShineCroppedFrames } : {}),
          ...(watermarkShineSpecs.size > 0 ? { watermarkShineSpecs } : {}),
          ...(watermarkShineFrames.size > 0 ? { watermarkShineFrames } : {}),
        }
      );

      // 7. Optionally isolate ONLY standalone cropped shine PNG-8 sprites (zero base RGB artwork, zero audio)
      const movieForEncode = exportOpts?.standaloneShineOnly
        ? extractStandaloneShineOnlySvgaMovie(compositeMovie, {
            targetKind: exportOpts.standaloneShineOnly.targetKind,
            targetId: exportOpts.standaloneShineOnly.targetId,
            lightweightWhiteAlpha: true,
          })
        : compositeMovie;
      if (exportOpts?.standaloneShineOnly && (!movieForEncode.sp || movieForEncode.sp.length === 0)) {
        throw new Error('لا توجد لمعة مفعلة على هذه الطبقة للتصدير');
      }
      exportOpts?.onComposedMovie?.(movieForEncode);

      // 8. Encode into official SVGA 2.0 protobuf (protobufjs + RFC 1950 zlib)
      const deflated = encodeOfficialSvga2MoviePayload(movieForEncode);

      // 9. Quality compression if requested (skip for standalone shine whose cropped PNG-8s are already ultra-lightweight)
      if (qualityPercent < 100 && !exportOpts?.standaloneShineOnly) {
        try {
          const compReady = await window.cmpReady();
          if (compReady) {
            const { mode } = getSvgaCompressionConfig();
            const compressed = compressSvga2Binary(deflated, qualityPercent, mode);
            if (compressed && compressed.bytes && compressed.bytes.length > 0) {
              return new Blob([compressed.bytes], { type: 'application/octet-stream' });
            }
          }
        } catch (e) {
          console.warn('SVGA compression fallback', e);
        }
      }

      return new Blob([deflated], { type: 'application/octet-stream' });
    };
    (window as any).__exportDecomposedSvgaProject = exportDecomposedSvgaProject;

    buildNonSvgaDecomposedSvgaBlob = async (opts: {
      W: number;
      H: number;
      fps: number;
      nk: number;
      start: number;
      end: number;
      qualityPercent: number;
      composerSt: ProjectComposerState;
      skipPrimaryRaster?: boolean;
      onlyActiveShineFramesForPrimary?: LayerShineConfig;
      standaloneShineOnly?: {
        targetKind: StandaloneShineTargetKind;
        targetId?: string;
      };
      onComposedMovie?: (movie: any) => void;
    }): Promise<Blob> => {
      const W = even(opts.W);
      const H = even(opts.H);
      const fps = Math.max(1, opts.fps || 15);
      const nk = Math.max(1, opts.nk || 1);
      const raw = S._rawDraw || S.draw;
      const baseW = Math.max(1, S.w || W);
      const baseH = Math.max(1, S.h || H);
      const invSx = baseW / W;
      const invSy = baseH / H;

      if (opts.skipPrimaryRaster) {
        const stubMovie = {
          w: baseW,
          h: baseH,
          fps,
          n: nk,
          im: {},
          sp: [],
        };
        return await exportDecomposedSvgaProject(stubMovie, W, H, fps, opts.qualityPercent, {
          composerStateOverride: opts.composerSt,
          ...(opts.standaloneShineOnly ? { standaloneShineOnly: opts.standaloneShineOnly } : {}),
          ...(opts.onComposedMovie ? { onComposedMovie: opts.onComposedMovie } : {}),
        });
      }

      const isStaticPrimary = Boolean(S && !S.vid && ((S._naturalN || S.n || 1) <= 1));
      const primarySprites: any[] = [];
      const primaryImages: Record<string, Uint8Array> = {};
      const hasPrimaryShine = Boolean(opts.composerSt?.primaryTransform?.shine?.enabled);

      if (isStaticPrimary) {
        const singleCv = mk(baseW, baseH);
        const singleCtx = singleCv.getContext('2d', { willReadFrequently: true })!;
        await S.set(0);
        singleCtx.clearRect(0, 0, baseW, baseH);
        raw(singleCtx, baseW, baseH);
        const nonVapErasures: VapDummyErasureRegion[] =
          S && !S.meta && Array.isArray(S._dummyMaskErasures) ? S._dummyMaskErasures : [];
        if (nonVapErasures.length > 0) {
          const imgData = singleCtx.getImageData(0, 0, baseW, baseH);
          eraseDummyMaskPixelsFromRgba(imgData.data, baseW, baseH, nonVapErasures);
          singleCtx.putImageData(imgData, 0, 0);
        }
        const featherCfg = (window as any).__edgeFeather || (window as any).__bakedEdgeFeather;
        if (
          featherCfg?.enabled &&
          (featherCfg.topMargin > 0 ||
            featherCfg.bottomMargin > 0 ||
            featherCfg.leftMargin > 0 ||
            featherCfg.rightMargin > 0 ||
            featherCfg.featherRadius > 0)
        ) {
          applyEdgeFeatherToContext(singleCtx, baseW, baseH, featherCfg);
        }

        let staticCroppedShine: Array<CroppedShineFrameItem | null> | undefined;
        if (hasPrimaryShine && opts.composerSt.primaryTransform.shine) {
          const totalStaticSh = S?._timelineModified ? Math.max(1, nk) : Math.max(36, nk);
          const shScratch: CroppedShineCanvasScratch = {};
          const arr: Array<CroppedShineFrameItem | null> = [];
          for (let fi = 0; fi < totalStaticSh; fi++) {
            arr.push(
              renderCroppedShinePngFrameFromCanvas(
                singleCv,
                baseW,
                baseH,
                fi,
                totalStaticSh,
                opts.composerSt.primaryTransform.shine,
                undefined,
                shScratch
              )
            );
          }
          if (arr.some(Boolean)) staticCroppedShine = arr;
        }

        if (!opts.standaloneShineOnly) {
          const pngBlob = await bl(singleCv, 'image/png');
          const pngBytes: Uint8Array = new Uint8Array(await pngBlob.arrayBuffer());
          primaryImages['primary_main'] = pngBytes;
          primarySprites.push({
            key: 'primary_main',
            fr: [
              {
                a: 1,
                x: 0,
                y: 0,
                w: baseW,
                h: baseH,
                t: [1, 0, 0, 1, 0, 0],
              },
            ],
          });
        }

        const syntheticBaseMovie = {
          w: baseW,
          h: baseH,
          fps,
          n: Math.max(1, nk),
          im: primaryImages,
          sp: primarySprites,
        };
        return await exportDecomposedSvgaProject(
          syntheticBaseMovie,
          W,
          H,
          fps,
          opts.qualityPercent,
          {
            composerStateOverride: opts.composerSt,
            ...(staticCroppedShine ? { primaryShineCroppedFramesOverride: staticCroppedShine } : {}),
            ...(opts.standaloneShineOnly ? { standaloneShineOnly: opts.standaloneShineOnly } : {}),
            ...(opts.onComposedMovie ? { onComposedMovie: opts.onComposedMovie } : {}),
          }
        );
      }

      const frameCv = mk(W, H);
      const frameCtx = frameCv.getContext('2d', { willReadFrequently: true })!;
      const savedBake = (window as any).__bakeReplacedVapSlotsInRender;
      const savedPrimOnly = (window as any).__vapRenderPrimaryOnly;
      const savedSuppressPrimShine = (window as any).__suppressPrimaryShineInRender;
      const videoCroppedShine: Array<CroppedShineFrameItem | null> = new Array(nk).fill(null);
      const videoShScratch: CroppedShineCanvasScratch = {};
      (window as any).__bakeReplacedVapSlotsInRender = false;
      (window as any).__vapRenderPrimaryOnly = true;
      (window as any).__suppressPrimaryShineInRender = hasPrimaryShine;
      try {
        for (let k = 0; k < nk; k++) {
          if (opts.onlyActiveShineFramesForPrimary?.enabled) {
            const btCheck = computeUnifiedShineBeamFrameTransform(
              W,
              H,
              k,
              nk,
              opts.onlyActiveShineFramesForPrimary
            );
            if (!btCheck.active) continue;
          }
          (window as any).__activeRenderFrame = k;
          (window as any).__activeRenderTotalFrames = nk;
          const t = Math.min(opts.start + (k + 0.5) / fps, opts.end - 0.0001);
          if (S.vid && seekVideoRef) await seekVideoRef(S.vid, t);
          else await S.set(Math.min(S.n - 1, Math.floor(t * S.fps)));
          frameCtx.clearRect(0, 0, W, H);
          if (contentDrawRef) {
            contentDrawRef(raw, frameCtx, W, H);
          } else {
            raw(frameCtx, W, H);
          }

          if (hasPrimaryShine && opts.composerSt.primaryTransform.shine) {
            const cItem = renderCroppedShinePngFrameFromCanvas(
              frameCv,
              W,
              H,
              k,
              nk,
              opts.composerSt.primaryTransform.shine,
              undefined,
              videoShScratch
            );
            if (cItem) {
              videoCroppedShine[k] = {
                ...cItem,
                x: cItem.x * invSx,
                y: cItem.y * invSy,
                scaleX: invSx,
                scaleY: invSy,
              };
            }
          }

          if (!opts.standaloneShineOnly) {
            const pngBlob = await bl(frameCv, 'image/png');
            const pngBytes: Uint8Array = new Uint8Array(await pngBlob.arrayBuffer());
            const key = `primary_f${k}`;
            primaryImages[key] = pngBytes;
            const fr: any[] = [];
            for (let fi = 0; fi < nk; fi++) {
              fr.push({
                a: fi === k ? 1 : 0,
                x: 0,
                y: 0,
                w: W,
                h: H,
                t: [invSx, 0, 0, invSy, 0, 0],
              });
            }
            primarySprites.push({ key, fr });
          }
        }
      } finally {
        delete (window as any).__activeRenderFrame;
        delete (window as any).__activeRenderTotalFrames;
        (window as any).__bakeReplacedVapSlotsInRender = savedBake;
        (window as any).__vapRenderPrimaryOnly = savedPrimOnly;
        (window as any).__suppressPrimaryShineInRender = savedSuppressPrimShine;
      }

      const syntheticBaseMovie = {
        w: baseW,
        h: baseH,
        fps,
        n: nk,
        im: primaryImages,
        sp: primarySprites,
      };
      const composerForPrimaryBaked: ProjectComposerState = {
        ...opts.composerSt,
        primaryTransform: {
          ...DEFAULT_LAYER_TRANSFORM,
          ...(hasPrimaryShine ? { shine: opts.composerSt.primaryTransform.shine } : {}),
        },
      };
      const hasAnyVideoCroppedShine = videoCroppedShine.some(Boolean);
      return await exportDecomposedSvgaProject(
        syntheticBaseMovie,
        W,
        H,
        fps,
        opts.qualityPercent,
        {
          composerStateOverride: composerForPrimaryBaked,
          ignoreGlobalPrimaryTransform: true,
          ...(hasAnyVideoCroppedShine ? { primaryShineCroppedFramesOverride: videoCroppedShine } : {}),
          ...(opts.standaloneShineOnly ? { standaloneShineOnly: opts.standaloneShineOnly } : {}),
          ...(opts.onComposedMovie ? { onComposedMovie: opts.onComposedMovie } : {}),
        }
      );
    };

    const runStandaloneShineExport = async (
      mode: 'svga' | 'png_zip',
      targetKind: StandaloneShineTargetKind,
      targetId?: string,
      shineConfigOverride?: LayerShineConfig
    ): Promise<{
      ok: boolean;
      bytes?: number;
      fileName?: string;
      frameCount?: number;
      activeFrames?: number;
      error?: string;
    }> => {
      if (!S && !cur) {
        toast('يرجى رفع أو فتح مشروع أولاً');
        return { ok: false, error: 'No project loaded' };
      }
      if (S?._framesReadyPromise) {
        try {
          await S._framesReadyPromise;
        } catch (_) {}
      }
      const freezeSnap = (window as any).__freezeStageForExport?.();
      const baseSt: ProjectComposerState =
        (window as any).__projectComposerState || INITIAL_PROJECT_COMPOSER_STATE;
      const effShine = shineConfigOverride
        ? { ...shineConfigOverride, enabled: true }
        : undefined;

      // Temporarily stage override onto non-composerState targets (asset / mask / watermark) and restore in finally
      let prevAssetVal: any;
      let hadAssetVal = false;
      let assetRestoreKey = '';
      let prevMaskVal: any;
      let maskRestoreSlot: any = null;
      let prevWmVal: any;
      let wmRestoreLayer: any = null;
      let wmStealthResolvedKey = targetId;

      try {
        let composerForExport: ProjectComposerState = {
          ...baseSt,
          primaryTransform: { ...baseSt.primaryTransform },
          overlays: (baseSt.overlays || []).map((ov) => ({
            ...ov,
            transform: { ...ov.transform },
          })),
        };

        if (targetKind === 'primary' && effShine) {
          composerForExport.primaryTransform = {
            ...composerForExport.primaryTransform,
            shine: effShine,
          };
        } else if (targetKind === 'overlay' && targetId && effShine) {
          composerForExport.overlays = composerForExport.overlays.map((ov) =>
            ov.id === targetId
              ? { ...ov, transform: { ...ov.transform, shine: effShine } }
              : ov
          );
        } else if (targetKind === 'asset' && targetId && S) {
          if (!S._assetShines) S._assetShines = {};
          hadAssetVal = Object.prototype.hasOwnProperty.call(S._assetShines, targetId);
          prevAssetVal = S._assetShines[targetId];
          assetRestoreKey = targetId;
          if (effShine) S._assetShines[targetId] = effShine;
        } else if (targetKind === 'mask' && targetId && S) {
          const allSlots = getEffectiveMaskSlotsRef
            ? getEffectiveMaskSlotsRef(S)
            : (window as any).__getEffectiveVapSlots?.(S) || [];
          const foundSlot = allSlots.find(
            (sl: any) =>
              sl.srcId === targetId || `${sl.srcId}_${sl.srcTag}` === targetId
          );
          if (foundSlot) {
            maskRestoreSlot = foundSlot;
            prevMaskVal = (foundSlot as any).motionTransform;
            if (effShine) {
              (foundSlot as any).motionTransform = {
                ...DEFAULT_LAYER_TRANSFORM,
                ...((foundSlot as any).motionTransform || {}),
                shine: effShine,
              };
            }
          }
        } else if (targetKind === 'watermark' && targetId) {
          const wmList: any[] = (window as any).__WATERMARK_LAYERS || [];
          const idx = wmList.findIndex((w) => w && w.imageKey === targetId);
          if (idx >= 0) {
            wmRestoreLayer = wmList[idx];
            prevWmVal = wmRestoreLayer.shine;
            if (effShine) wmRestoreLayer.shine = effShine;
            if (wmRestoreLayer.antiAiShield) {
              wmStealthResolvedKey = generateStealthWatermarkSpriteKey(wmRestoreLayer.imageKey, idx);
            }
          }
        }

        const safeReadExportOpts = () => {
          if (typeof exportOptionsRef === 'function') {
            try {
              return exportOptionsRef();
            } catch (_) {}
          }
          const rawW = Number(($('#w') as HTMLInputElement | null)?.value || S?.w || 500);
          const rawH = Number(($('#h') as HTMLInputElement | null)?.value || S?.h || 500);
          const rawFps = Number(($('#fps') as HTMLInputElement | null)?.value || S?.fps || 24);
          const rawQual = Number(($('#qual') as HTMLInputElement | null)?.value || 100);
          const dur = S?.vid && Number.isFinite(S.vid.duration) && S.vid.duration > 0
            ? S.vid.duration
            : (S?.n || 36) / Math.max(1, S?.fps || rawFps || 24);
          return {
            W: Math.max(1, Math.round(rawW || 500)),
            H: Math.max(1, Math.round(rawH || 500)),
            fps: Math.max(1, rawFps || 24),
            q: Math.max(0.01, Math.min(1, (rawQual || 100) / 100)),
            start: 0,
            end: dur,
            nk: Math.max(1, Math.round(dur * Math.max(1, rawFps || 24))),
          };
        };

        const o = safeReadExportOpts();
        const W = even(o.W || S?.w || 500);
        const H = even(o.H || S?.h || 500);
        const fps = Math.max(1, o.fps || S?.fps || 24);
        const nk = Math.max(1, o.nk || S?.n || 36);
        const isDecomposedPrimarySvga = Boolean(
          (window.SV && window.SV.m) || (cur && /\.svga$/i.test(cur.name || ''))
        );

        let capturedMovie: any = null;
        let blob: Blob;
        const resolvedTargetId = targetKind === 'watermark' ? wmStealthResolvedKey : targetId;
        if (isDecomposedPrimarySvga) {
          let baseMovie = window.SV?.m;
          if (!baseMovie && cur) {
            const curRaw = new Uint8Array(await cur.arrayBuffer());
            baseMovie =
              curRaw[0] === 0x50 && curRaw[1] === 0x4b
                ? await parseSvga1ZipToMovie(curRaw)
                : await parseMovie(await inf(curRaw, 'deflate'));
          }
          blob = await exportDecomposedSvgaProject(baseMovie, W, H, fps, 100, {
            composerStateOverride: composerForExport,
            standaloneShineOnly: { targetKind, targetId: resolvedTargetId },
            onComposedMovie: (mv) => {
              capturedMovie = mv;
            },
          });
        } else {
          const needPrimaryVideoFrames =
            targetKind === 'primary' ||
            (targetKind === 'all' && Boolean(composerForExport.primaryTransform?.shine?.enabled));
          blob = await buildNonSvgaDecomposedSvgaBlob({
            W,
            H,
            fps,
            nk,
            start: o.start,
            end: o.end,
            qualityPercent: 100,
            composerSt: composerForExport,
            skipPrimaryRaster: !needPrimaryVideoFrames,
            onlyActiveShineFramesForPrimary:
              targetKind === 'primary'
                ? composerForExport.primaryTransform?.shine
                : undefined,
            standaloneShineOnly: { targetKind, targetId: resolvedTargetId },
            onComposedMovie: (mv) => {
              capturedMovie = mv;
            },
          });
        }

        const baseName =
          String(cur?.name || 'project').replace(/\.[^.]+$/i, '') || 'project';

        if (mode === 'svga') {
          const outName = `${baseName}_shine_only.svga`;
          await dl(blob, outName);
          const kbSize = (blob.size / 1024).toFixed(1);
          toast(`✨ تم رندرة اللمعة لوحدها بنجاح (${kbSize} KB)`);
          return { ok: true, bytes: blob.size, fileName: outName };
        }

        // Pure transparent Indexed PNG-8 image sequence ZIP export
        if (!capturedMovie || !capturedMovie.sp?.length) {
          throw new Error('لا توجد لمعة مفعلة على هذه الطبقة للتصدير');
        }
        if (typeof JSZip === 'undefined') {
          throw new Error('مكتبة ضغط ZIP غير متوفرة حالياً');
        }
        const zip = new JSZip();
        const outW = Math.max(2, Math.round(capturedMovie.w || W));
        const outH = Math.max(2, Math.round(capturedMovie.h || H));
        const totalOutFrames = Math.max(1, Math.round(capturedMovie.n || nk));
        const bmpMap = new Map<string, ImageBitmap>();
        try {
          for (const [k, u8] of Object.entries((capturedMovie.im || {}) as Record<string, Uint8Array>)) {
            if (!u8 || u8.length === 0) continue;
            try {
              const bm = await createImageBitmap(new Blob([u8 as any], { type: 'image/png' }));
              bmpMap.set(k, bm);
            } catch (_) {}
          }
          const stageCv = mk(outW, outH);
          const stageCtx = stageCv.getContext('2d', { willReadFrequently: true })!;
          const matteOffCv = mk(outW, outH);
          const matteOffCtx = matteOffCv.getContext('2d', { willReadFrequently: true })!;
          const matteMaskCv = mk(outW, outH);
          const matteMaskCtx = matteMaskCv.getContext('2d', { willReadFrequently: true })!;
          const emptyRgba = new Uint8Array(outW * outH * 4);
          const emptyFramePng = new Uint8Array((UPNG as any).encode([emptyRgba.buffer], outW, outH, 16));
          let activeFramesCount = 0;

          const shineMatteKeysSet = new Set<string>();
          const shineMatteSpriteMap = new Map<string, any>();
          for (const sp of capturedMovie.sp || []) {
            if (sp?.mk) shineMatteKeysSet.add(String(sp.mk).trim());
          }
          for (const sp of capturedMovie.sp || []) {
            const sk = sp?.key ? String(sp.key).trim() : '';
            if (sk && !sp.mk && (sk.endsWith('.matte') || shineMatteKeysSet.has(sk))) {
              shineMatteSpriteMap.set(sk, sp);
            }
          }

          const drawZipSprite = (ctx: CanvasRenderingContext2D, fr: any, bm: ImageBitmap) => {
            ctx.save();
            ctx.globalAlpha = Math.max(0, Math.min(1, Number(fr.a ?? 1)));
            if (Array.isArray(fr.t) && fr.t.length === 6) {
              ctx.transform(fr.t[0], fr.t[1], fr.t[2], fr.t[3], fr.t[4], fr.t[5]);
            }
            if (fr.clipPath && typeof Path2D !== 'undefined') {
              try {
                ctx.clip(new Path2D(fr.clipPath), 'evenodd');
              } catch (_) {}
            }
            ctx.drawImage(
              bm,
              Number(fr.x || 0),
              Number(fr.y || 0),
              Number(fr.w > 0 ? fr.w : bm.width),
              Number(fr.h > 0 ? fr.h : bm.height)
            );
            ctx.restore();
          };

          for (let fi = 0; fi < totalOutFrames; fi++) {
            const activeSprites: Array<{ sp: any; fr: any; bmp: ImageBitmap; matteSp?: any; matteFr?: any; matteBmp?: ImageBitmap }> = [];
            for (const sp of capturedMovie.sp || []) {
              const sk = sp?.key ? String(sp.key).trim() : '';
              if (sk && !sp.mk && (sk.endsWith('.matte') || shineMatteKeysSet.has(sk))) continue;
              const f = sp.fr?.[fi];
              const bm = bmpMap.get(sp.key);
              if (f && bm && Number(f.a ?? 0) > 0.001) {
                const mkKey = sp?.mk ? String(sp.mk).trim() : '';
                const matteSp = mkKey ? shineMatteSpriteMap.get(mkKey) : undefined;
                const matteFr = matteSp?.fr?.[fi];
                const matteBmp = matteSp ? bmpMap.get(matteSp.key) : undefined;
                if (mkKey && matteSp && (!matteFr || !matteBmp || Number(matteFr.a ?? 0) <= 0.001)) {
                  continue;
                }
                activeSprites.push({ sp, fr: f, bmp: bm, matteSp, matteFr, matteBmp });
              }
            }
            const fileNameInZip = `shine_${String(fi).padStart(4, '0')}.png`;
            if (activeSprites.length === 0) {
              zip.file(fileNameInZip, emptyFramePng);
              continue;
            }
            activeFramesCount++;
            stageCtx.clearRect(0, 0, outW, outH);
            for (const { fr, bmp, matteFr, matteBmp } of activeSprites) {
              if (matteFr && matteBmp) {
                matteOffCtx.clearRect(0, 0, outW, outH);
                drawZipSprite(matteOffCtx, fr, bmp);
                matteMaskCtx.clearRect(0, 0, outW, outH);
                drawZipSprite(matteMaskCtx, matteFr, matteBmp);
                matteOffCtx.save();
                matteOffCtx.globalCompositeOperation = 'destination-in';
                matteOffCtx.drawImage(matteMaskCv, 0, 0);
                matteOffCtx.restore();
                stageCtx.drawImage(matteOffCv, 0, 0);
              } else {
                drawZipSprite(stageCtx, fr, bmp);
              }
            }
            const rgba = stageCtx.getImageData(0, 0, outW, outH).data;
            const cleanRgba = new Uint8Array(rgba);
            for (let p = 0; p < cleanRgba.length; p += 4) {
              if (cleanRgba[p + 3] <= 2) {
                cleanRgba[p] = 0;
                cleanRgba[p + 1] = 0;
                cleanRgba[p + 2] = 0;
                cleanRgba[p + 3] = 0;
              }
            }
            const png8 = new Uint8Array((UPNG as any).encode([cleanRgba.buffer], outW, outH, 64));
            zip.file(fileNameInZip, png8);
          }

          const zipBlob: Blob = await zip.generateAsync({
            type: 'blob',
            compression: 'DEFLATE',
            compressionOptions: { level: 9 },
          });
          const outZipName = `${baseName}_shine_frames.zip`;
          await dl(zipBlob, outZipName);
          const kbSize = (zipBlob.size / 1024).toFixed(1);
          toast(`🖼️ تم تصدير ${totalOutFrames} صورة PNG للمعة (${kbSize} KB)`);
          return {
            ok: true,
            bytes: zipBlob.size,
            fileName: outZipName,
            frameCount: totalOutFrames,
            activeFrames: activeFramesCount,
          };
        } finally {
          bmpMap.forEach((bm) => {
            try { bm.close?.(); } catch {}
          });
        }
      } catch (err: any) {
        const msg = err?.message || 'فشل رندرة اللمعة لوحدها';
        toast(msg);
        return { ok: false, error: msg };
      } finally {
        if (assetRestoreKey && S?._assetShines) {
          if (hadAssetVal) S._assetShines[assetRestoreKey] = prevAssetVal;
          else delete S._assetShines[assetRestoreKey];
        }
        if (maskRestoreSlot) {
          maskRestoreSlot.motionTransform = prevMaskVal;
        }
        if (wmRestoreLayer) {
          wmRestoreLayer.shine = prevWmVal;
        }
        await (window as any).__restoreStageAfterExport?.(freezeSnap);
      }
    };

    (window as any).__exportStandaloneShineOnly = (
      targetKind: StandaloneShineTargetKind,
      targetId?: string,
      shineConfigOverride?: LayerShineConfig
    ) => runStandaloneShineExport('svga', targetKind, targetId, shineConfigOverride);

    (window as any).__exportStandaloneShinePngZip = (
      targetKind: StandaloneShineTargetKind,
      targetId?: string,
      shineConfigOverride?: LayerShineConfig
    ) => runStandaloneShineExport('png_zip', targetKind, targetId, shineConfigOverride);

    const prevS = $('#start').onclick;
    $('#start').onclick = async () => {
      const F = (window as any).__overrideExportFmt || $('#fmt').value,
        ext = cur ? cleanFileExt(cur.name) : '';
      const geomChanged =
        Boolean(S) &&
        ((+$('#w').value && +$('#w').value !== S.w) ||
          (+$('#h').value && +$('#h').value !== S.h) ||
          (+$('#fps').value && Math.abs(+$('#fps').value - Math.round(S.fps)) > 0.5) ||
          (+$('#scale').value && +$('#scale').value !== 100) ||
          ($('#mirror').value && $('#mirror').value !== 'none') ||
          ($('#fit').value && $('#fit').value !== 'stretch') ||
          Boolean(S && S._timelineModified) ||
          Boolean($('#trim')?.checked) ||
          Boolean((window as any).__edgeFeather?.trimEnabled) ||
          hasActiveComposerModifications((window as any).__projectComposerState));

      const isSvgaMovieSource = Boolean(window.SV && window.SV.m && !window.SV.isPag);
      const forceHardBakeSvga = Boolean(
        (window as any).__WATERMARK_LAYERS?.some((w: any) => w?.antiAiShield && w?.antiAiHardBake)
      );
      if (
        forceHardBakeSvga &&
        cur &&
        ((F === 'svga' && (ext === 'svga' || Boolean(window.SV && window.SV.m))) ||
          (F === 'orig' && (ext === 'svga' || isSvgaMovieSource)))
      ) {
        if (F === 'orig') {
          $('#fmt').value = 'svga';
          (window as any).__overrideExportFmt = 'svga';
        }
        return prevS();
      }
      // If source has a decomposed movie (SVGA/PAG) and export is SVGA, or Original for SVGA:
      // Export as decomposed SVGA layers without hijacking PAG -> orig!
      if (
        !forceHardBakeSvga &&
        cur &&
        ((F === 'svga' && (ext === 'svga' || Boolean(window.SV && window.SV.m))) ||
          (F === 'orig' && (ext === 'svga' || isSvgaMovieSource)))
      ) {
        const b = $('#start');
        b.disabled = true;
        const freezeSnap = (window as any).__freezeStageForExport?.();
        try {
          const cfg = getSvgaCompressionConfig();
          const wantCompress = cfg.qualityPercent < 100;
          const hasMaskEditsForSvga = Boolean(
            S &&
              ((S._vapSlotReplacements && Object.values(S._vapSlotReplacements).some((r: any) => r && r.active)) ||
                (S._customVapSlots && S._customVapSlots.length > 0) ||
                Object.values(S._slotGeometryOverrides || {}).some(
                  (ov: any) =>
                    Boolean(parseHexColorRgb(ov?.fillColor)) ||
                    hasAnimatedMotion(ov?.motionTransform as ProjectLayerTransform | undefined)
                ) ||
                Boolean((window as any).__anySlotHasAnimatedMotion?.(S)) ||
                S._hasMaskEdits)
          );
          const hasActiveAssetShines = Boolean(
            S?._assetShines && Object.values(S._assetShines).some((sh: any) => sh?.enabled)
          );
          const hasActiveWmShines = Boolean(
            Array.isArray((window as any).__WATERMARK_LAYERS) &&
              (window as any).__WATERMARK_LAYERS.some((w: any) => w?.shine?.enabled)
          );
          const hasEdits =
            AU.dirty ||
            Boolean((window as any).__svgaAssetKeyRenamed) ||
            Boolean(S?._renamedAssetKeys) ||
            Object.keys(window.EDIT || {}).length > 0 ||
            Boolean((window as any).__WATERMARK_LAYERS?.length) ||
            hasActiveAssetShines ||
            hasActiveWmShines ||
            hasMaskEditsForSvga;
          const hasComposerEdits = hasActiveComposerModifications((window as any).__projectComposerState);
          const needsLayoutRepair = Boolean(window.SV?.m?.layoutNormalized);

          if (
            !geomChanged &&
            !wantCompress &&
            !hasEdits &&
            !hasComposerEdits &&
            !needsLayoutRepair &&
            ext === 'svga'
          ) {
            await dl(cur, cur.name);
            return;
          }

          const stEl = document.getElementById('exportStatus');
          if (stEl) {
            stEl.textContent = wantCompress
              ? `جاري حفظ ملف SVGA كطبقات متفككة وضغط (${cfg.qualityPercent}%)…`
              : 'جاري حفظ ملف SVGA كطبقات متفككة بالجودة الأصلية (100%)…';
          }

          const targetW = +$('#w').value || S?.w || 300;
          const targetH = +$('#h').value || S?.h || 300;
          const targetFps = +$('#fps').value || S?.fps || 30;

          let baseMovie = window.SV?.m;
          if (!baseMovie) {
            const curRaw = new Uint8Array(await cur.arrayBuffer());
            baseMovie =
              curRaw[0] === 0x50 && curRaw[1] === 0x4b
                ? await parseSvga1ZipToMovie(curRaw)
                : await parseMovie(await inf(curRaw, 'deflate'));
          }
          if (S && S._timelineModified) {
            baseMovie = resampleSvgaMovieForTimeline(
              baseMovie,
              S._timelineStartSec || 0,
              S.n,
              targetFps
            );
          }

          const blob = await exportDecomposedSvgaProject(
            baseMovie,
            targetW,
            targetH,
            targetFps,
            cfg.qualityPercent
          );

          const baseName = cur.name.replace(/\.svga$/i, '').replace(/\.[^.]+$/, '');
          const outName = wantCompress ? `${baseName}_compressed.svga` : `${baseName}.svga`;

          await dl(blob, outName);
        } catch (e: any) {
          toast(e.message || 'Export failed');
          if ((window as any).__silentBatchMode) throw e;
        } finally {
          await (window as any).__restoreStageAfterExport?.(freezeSnap);
          b.disabled = false;
        }
        return;
      }
      if (cur && ext === 'svga' && F === 'orig' && geomChanged) {
        $('#fmt').value = 'svga';
        (window as any).__overrideExportFmt = 'svga';
      }
      return prevS();
    };

    (window as any).__exportCurrentMotionToSvgaEditorFile = async (): Promise<File | null> => {
      const activeFile = cur || (window as any).__currentMotionFile;
      if (!activeFile) return null;
      const activeExt = (activeFile.name.split('.').pop() || '').toLowerCase();

      if (activeExt === 'pag' && window.SV && window.SV.m) {
        try {
          const targetW = +$('#w')?.value || S?.w || window.SV.m.w || 500;
          const targetH = +$('#h')?.value || S?.h || window.SV.m.h || 500;
          const targetFps = +$('#fps')?.value || S?.fps || window.SV.m.fps || 30;
          const hasMaskEditsPag = Boolean(
            S &&
              ((S._vapSlotReplacements && Object.values(S._vapSlotReplacements).some((r: any) => r && r.active)) ||
                (S._customVapSlots && S._customVapSlots.length > 0) ||
                Object.values(S._slotGeometryOverrides || {}).some(
                  (ov: any) =>
                    Boolean(parseHexColorRgb(ov?.fillColor)) ||
                    hasAnimatedMotion(ov?.motionTransform as ProjectLayerTransform | undefined)
                ) ||
                Boolean((window as any).__anySlotHasAnimatedMotion?.(S)) ||
                S._hasMaskEdits)
          );
          const hasActiveAssetShinesPag = Boolean(
            S?._assetShines && Object.values(S._assetShines).some((sh: any) => sh?.enabled)
          );
          const hasComposerEditsPag = hasActiveComposerModifications((window as any).__projectComposerState);
          const hasPagEditorEdits =
            AU.dirty ||
            Object.keys(window.EDIT || {}).length > 0 ||
            Boolean((window as any).__WATERMARK_LAYERS?.length) ||
            hasActiveAssetShinesPag ||
            hasMaskEditsPag ||
            hasComposerEditsPag ||
            Boolean(S?._timelineModified);
          if (hasPagEditorEdits && S && !window.SV.m.shapes) {
            const pagBaseM = S._timelineModified
              ? resampleSvgaMovieForTimeline(
                  window.SV.m,
                  S._timelineStartSec || 0,
                  S.n,
                  targetFps
                )
              : window.SV.m;
            const decomposedBlob = await exportDecomposedSvgaProject(pagBaseM, targetW, targetH, targetFps, 100);
            const pagMovie = await parseMovie(
              await inf(new Uint8Array(await decomposedBlob.arrayBuffer()), 'deflate')
            );
            const webpFrames = await renderSvgaMovieToWebpFrames(pagMovie, 180);
            const pagBytes = encodePagFileBinary({
              width: targetW,
              height: targetH,
              fps: targetFps,
              svgaMovie: pagMovie,
              webpFrames,
            });
            return new File([pagBytes as any], activeFile.name, {
              type: 'application/octet-stream',
              lastModified: Date.now(),
            });
          }
          const clonedIm: Record<string, Uint8Array> = { ...(window.SV.m.im || {}) };
          if (window.EDIT) {
            for (const [ek, eu] of Object.entries(window.EDIT)) {
              try {
                const b = await (await fetch(eu as string)).blob();
                clonedIm[ek] = new Uint8Array(await b.arrayBuffer());
              } catch (_) {}
            }
          }
          const pagBytes = encodePagFileBinary({
            width: targetW,
            height: targetH,
            fps: targetFps,
            svgaMovie: {
              ...window.SV.m,
              im: clonedIm,
            },
          });
          return new File([pagBytes as any], activeFile.name, {
            type: 'application/octet-stream',
            lastModified: Date.now(),
          });
        } catch (err) {
          console.warn('Fallback to raw PAG file for editor:', err);
        }
        const buf = await activeFile.arrayBuffer();
        return new File([buf], activeFile.name, {
          type: 'application/octet-stream',
          lastModified: Date.now(),
        });
      }

      if (activeExt === 'svga' || (window.SV && window.SV.m)) {
        const hasMaskEditsForSvga = Boolean(
          S &&
            ((S._vapSlotReplacements && Object.values(S._vapSlotReplacements).some((r: any) => r && r.active)) ||
              (S._customVapSlots && S._customVapSlots.length > 0) ||
              Object.values(S._slotGeometryOverrides || {}).some(
                (ov: any) =>
                  Boolean(parseHexColorRgb(ov?.fillColor)) ||
                  hasAnimatedMotion(ov?.motionTransform as ProjectLayerTransform | undefined)
              ) ||
              Boolean((window as any).__anySlotHasAnimatedMotion?.(S)) ||
              S._hasMaskEdits)
        );
        const hasActiveAssetShines = Boolean(
          S?._assetShines && Object.values(S._assetShines).some((sh: any) => sh?.enabled)
        );
        const hasComposerEdits = hasActiveComposerModifications((window as any).__projectComposerState);
        const hasEdits =
          AU.dirty ||
          Object.keys(window.EDIT || {}).length > 0 ||
          Boolean((window as any).__WATERMARK_LAYERS?.length) ||
          hasActiveAssetShines ||
          hasMaskEditsForSvga ||
          hasComposerEdits ||
          Boolean(S?._timelineModified);
        if (hasEdits && S) {
          try {
            const targetW = +$('#w')?.value || S.w || 500;
            const targetH = +$('#h')?.value || S.h || 500;
            const targetFps = +$('#fps')?.value || S.fps || 30;
            const rawBaseMovie =
              window.SV?.m ||
              (await parseMovie(await inf(new Uint8Array(await activeFile.arrayBuffer()), 'deflate')));
            const baseMovie = S._timelineModified
              ? resampleSvgaMovieForTimeline(
                  rawBaseMovie,
                  S._timelineStartSec || 0,
                  S.n,
                  targetFps
                )
              : rawBaseMovie;
            const decomposedBlob = await exportDecomposedSvgaProject(
              baseMovie,
              targetW,
              targetH,
              targetFps,
              100
            );
            return new File([decomposedBlob], activeFile.name, {
              type: 'application/octet-stream',
              lastModified: Date.now(),
            });
          } catch (err) {
            console.warn('Fallback to raw SVGA file for editor:', err);
          }
        }
        const buf = await activeFile.arrayBuffer();
        return new File([buf], activeFile.name, {
          type: 'application/octet-stream',
          lastModified: Date.now(),
        });
      }

      if (S && typeof (window as any).__svgaEnc === 'function') {
        const W = +$('#w')?.value || S.w || 500;
        const H = +$('#h')?.value || S.h || 500;
        const fps = Math.max(1, +$('#fps')?.value || S.fps || 15);
        const base = activeFile.name.replace(/\.\w+$/, '') || 'project';
        const wasPaused = S.paused;
        S.stop?.();
        try {
          toast('⏳ جاري تحويل المشروع وفتحه في محرر SVGA / After Effects...');
          const activeComposerEd: ProjectComposerState =
            (window as any).__projectComposerState || INITIAL_PROJECT_COMPOSER_STATE;
          const isStaticNonSvgaEd = Boolean(S && !S.vid && (!S.n || S.n <= 1));
          const edNonMaskOverlays = (activeComposerEd.overlays || []).filter(
            (ov: any) => ov && ov.transform?.visible !== false && !(ov.isVapMask && ov.linkedMaskSlotId)
          );
          const maskCountEd = getEffectiveMaskSlotsRef
            ? getEffectiveMaskSlotsRef(S).length
            : ((window as any).__getEffectiveVapSlots?.(S) || []).length;
          const useDecomposedForEd =
            isStaticNonSvgaEd ||
            maskCountEd > 0 ||
            edNonMaskOverlays.length > 0 ||
            hasActiveComposerModifications(activeComposerEd) ||
            Boolean(Array.isArray((window as any).__WATERMARK_LAYERS) && (window as any).__WATERMARK_LAYERS.length > 0);
          if (useDecomposedForEd) {
            const oEd = typeof exportOptionsRef === 'function' ? exportOptionsRef() : { W, H, fps, nk: S.n || 30, start: 0, end: (S.n || 30) / Math.max(1, fps) };
            const svBlob = await buildNonSvgaDecomposedSvgaBlob({
              W: oEd.W || W,
              H: oEd.H || H,
              fps: oEd.fps || fps,
              nk: Math.max(1, oEd.nk || 1),
              start: oEd.start,
              end: oEd.end,
              qualityPercent: 100,
              composerSt: activeComposerEd,
            });
            return new File([svBlob], `${base}.svga`, {
              type: 'application/octet-stream',
              lastModified: Date.now(),
            });
          }
          const fr: Blob[] = [];
          await render(W, H, fps, async (c: HTMLCanvasElement) => {
            fr.push(await window.pngQ(c, true, true));
          });
          if (fr.length > 0) {
            const audioPayload =
              typeof (window as any).svgaPrepareAudioPayload === 'function'
                ? await (window as any).svgaPrepareAudioPayload(fps, fr.length)
                : null;
            let svBlob = await (window as any).__svgaEnc(fr, W, H, fps, audioPayload);
            if (typeof (window as any).svgaAddAudio === 'function') {
              svBlob = await (window as any).svgaAddAudio(svBlob, fps, fr.length);
            }
            return new File([svBlob], `${base}.svga`, {
              type: 'application/octet-stream',
              lastModified: Date.now(),
            });
          }
        } catch (err) {
          console.warn('Auto-convert non-SVGA to SVGA for editor failed:', err);
        } finally {
          if (!wasPaused) S.go?.();
        }
      }

      const buf = await activeFile.arrayBuffer();
      return new File([buf], activeFile.name, {
        type: activeFile.type || 'application/octet-stream',
        lastModified: Date.now(),
      });
    };
    document.head.insertAdjacentHTML(
      'beforeend',
      '<style>#aoe{background:#13805a;border-color:#13805a}#aoe:disabled{opacity:.45;cursor:not-allowed}.pos button.on{background:#2a2a35;border-color:var(--ac2)}#audBox{cursor:pointer}#audBox:hover{border-color:var(--ac)}#aomp4card{border-color:#44347a;background:linear-gradient(180deg,#151323,#111219)}#aoextractmp4{width:100%;padding:10px 12px;border-radius:8px;border:1px solid #6f56e8;background:linear-gradient(135deg,#2d2259,#16382f);color:#f3f1ff;font-weight:700;font-size:12px;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:6px;transition:filter .15s,transform .15s}#aoextractmp4:hover:not(:disabled){filter:brightness(1.12)}#aoextractmp4:disabled{opacity:.55;cursor:wait}.aomp4-badge{font-size:10px;padding:2px 7px;border-radius:6px;background:#1d3b31;border:1px solid #2d7d5e;color:#6ef0bc;font-weight:700}#aomp4st{font-size:11px;line-height:1.45;color:#8be9c2;background:#11231d;border:1px solid #215743;border-radius:7px;padding:6px 8px;display:none}#aomp4st.err{color:#ff9ba4;background:#261417;border-color:#6a2c33}#aomp4st.busy{color:#c9bfff;background:#1b1730;border-color:#4d3c94}#aomp4mode{display:none;gap:6px;margin-top:2px}#aomp4mode button{font-size:11px;padding:6px 8px}#aotrimcard{border-color:#265947;background:linear-gradient(180deg,#111b19,#101218)}#aotrimcard.disabled{opacity:.5;pointer-events:none}.aotrim-badge{font-size:10px;padding:2px 7px;border-radius:6px;background:#2a2112;border:1px solid #8a6423;color:#fcd379;font-weight:700;font-variant-numeric:tabular-nums}.aotrim-sliders{display:flex;flex-direction:column;gap:8px;margin-top:4px}.aotrim-row{display:grid;grid-template-columns:64px 1fr 68px;align-items:center;gap:8px;font-size:11px;color:#cfd4df}.aotrim-row input[type=range]{width:100%;accent-color:#f59e0b}.aotrim-row input[type=number]{width:100%;padding:4px 6px;border-radius:6px;border:1px solid #2e3442;background:#0c0f16;color:#f3f4f6;font-size:11px;text-align:center;font-variant-numeric:tabular-nums}#aotrimApply{background:linear-gradient(135deg,#0f6e50,#165c78);border-color:#249e76;color:#ecfdf5;font-weight:700}#aotrimApply:hover{filter:brightness(1.1)}#awv{cursor:crosshair;touch-action:none}.ao-track-box{display:flex;flex-direction:column;gap:6px;padding:8px;border-radius:9px;border:1px solid #284b3e;background:rgba(15,30,26,0.55)}.ao-track-box.t2{border-color:#3a356d;background:rgba(20,18,40,0.62)}.ao-track-box.t2.empty{border-style:dashed;border-color:#3f3a6d;background:rgba(18,16,32,0.45)}.ao-track-head{display:flex;align-items:center;justify-content:space-between;gap:6px;font-size:10.5px;font-weight:700;color:#8be9c2}.ao-track-box.t2 .ao-track-head{color:#a5d8ff}.ao-track-chip{font-size:9.5px;padding:1.5px 6px;border-radius:5px;background:rgba(45,125,94,0.28);color:#6ef0bc;font-weight:700;white-space:nowrap}.ao-track-box.t2 .ao-track-chip{background:rgba(56,189,248,0.18);color:#7dd3fc}.ao-track-row{display:flex;gap:6px;align-items:center}.ao-track-row button{min-width:0}.ao-track-name{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:11px;text-align:start;padding:6px 8px;border-radius:7px;border:1px solid #2a7a5a;background:#16302a;color:#5de0ad}.ao-track-box.t2 .ao-track-name{border-color:#2e6f99;background:#122536;color:#7dd3fc}.ao-mini-btn{padding:6px 8px;border-radius:7px;border:1px solid #35394b;background:#181a26;color:#e2e8f0;font-size:10.5px;font-weight:700;cursor:pointer;white-space:nowrap;flex-shrink:0}.ao-mini-btn:hover{border-color:var(--ac2);color:#fff}.ao-mini-btn.danger{border-color:#682a34;background:#2a1419;color:#fca5a5}.ao-mini-btn.danger:hover{background:#3b1a22;color:#fff}#aoadd2.primary-add{width:100%;padding:8px 10px;border-radius:7px;border:1px dashed #6d5ce7;background:linear-gradient(135deg,rgba(99,102,241,0.16),rgba(56,189,248,0.12));color:#e0e7ff;font-size:11px;font-weight:700;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:6px}#aoadd2.primary-add:hover{border-style:solid;filter:brightness(1.12)}.ao-vol-row{display:flex;flex-direction:column;gap:4px}.ao-vol-row+.ao-vol-row{margin-top:8px;padding-top:8px;border-top:1px solid rgba(255,255,255,0.08)}.ao-vol-presets{display:flex;flex-wrap:wrap;gap:4px;margin-top:6px}.ao-vol-presets button{flex:1 1 auto;padding:4px 6px;border-radius:6px;border:1px solid #2c3044;background:#151724;color:#cbd5e1;font-size:9.5px;font-weight:700;cursor:pointer;white-space:nowrap}.ao-vol-presets button:hover{border-color:#7dd3fc;color:#fff}.ao-wave-legend{display:flex;align-items:center;gap:12px;justify-content:center;font-size:10px;color:#b8bfd4;margin-top:6px}.ao-wave-legend span{display:inline-flex;align-items:center;gap:5px}.ao-wave-legend i{display:inline-block;width:9px;height:9px;border-radius:3px}#aotrimTrackBar{display:none;gap:5px;margin-bottom:4px}#aotrimTrackBar button{flex:1;padding:4px 6px;font-size:10.5px;font-weight:700;border-radius:6px;border:1px solid #2f3548;background:#121622;color:#cbd5e1;cursor:pointer}#aotrimTrackBar button.on{border-color:#f59e0b;background:rgba(245,158,11,0.16);color:#fde68a}#aotrimTrackBar button#aotrimT2.on{border-color:#38bdf8;background:rgba(56,189,248,0.16);color:#bae6fd}</style>'
    );
    if (!document.getElementById('ao')) {
      document.body.insertAdjacentHTML(
        'beforeend',
        `<div class='mo' id='ao' hidden><div class='md' role='dialog' aria-label='Audio Edit Tool'>
<header><div><b id='aot'>Audio Edit Tool</b><small>استبدل الصوت أو ادمج صوتين معاً وتحكم في علو كل صوت بشكل مستقل</small></div><button id='aox' aria-label='Close'>✕</button></header>
<div class='mb'><section class='ml'><div class='mh'><div style='width:38px;height:38px;border-radius:8px;background:#3a2a10;display:grid;place-items:center'>♪</div><div><b id='aon'></b><small id='aos'></small></div></div>
<div class='mst' style='min-height:260px;padding:8px;flex-direction:column'><canvas id='awv' style='width:100%;height:224px'></canvas><div class='ao-wave-legend' id='aoWaveLegend' style='display:none'><span><i style='background:linear-gradient(180deg,#f59e0b,#2fa86a)'></i>الصوت 1 (الأصلي / الأساسي)</span><span><i style='background:linear-gradient(180deg,#38bdf8,#8b5cf6)'></i>الصوت 2 (المضاف)</span></div></div>
<div class='card' style='margin-top:10px;flex-direction:row;align-items:center'><button class='pill' id='aop' style='width:42px'>▶</button><small id='aoi'></small></div></section>
<aside class='mr'><div class='pos'><button id='ak1' class='on'>Audio | Volume</button><button id='ak2'>Delete Audio</button></div>
<div id='aop1' style='display:flex;flex-direction:column;gap:10px'><div class='card' style='gap:8px'><div class='tg'><b>ملفات الصوت (حتى صوتين معاً)</b><span class='aomp4-badge' id='aoMixBadge' style='display:none'>♪ صوتان مدمجان</span></div>
<div class='ao-track-box t1'><div class='ao-track-head'><span id='aoT1Label'>1 · الصوت الأصلي / الأساسي</span><span class='ao-track-chip' id='aoT1Chip'>Track 1</span></div><div class='ao-track-row'><button id='aof' class='ao-track-name' type='button'></button><button id='aoadd' class='ao-mini-btn' type='button'>استبدال</button><button id='aorest1' class='ao-mini-btn' type='button' style='display:none' title='إرجاع الصوت الأصلي المدمج'>↺ الأصلي</button></div></div>
<div class='ao-track-box t2 empty' id='aoT2Box'><div class='ao-track-head'><span id='aoT2Label'>2 · صوت إضافي (يُدمج مع الأول)</span><span class='ao-track-chip' id='aoT2Chip'>اختياري</span></div><div class='ao-track-row' id='aoT2EmptyRow'><button id='aoadd2' class='primary-add' type='button'>+ إضافة صوت ثانٍ مع الحالي (أو استبدال بصوتين)</button></div><div class='ao-track-row' id='aoT2LoadedRow' style='display:none'><button id='aof2' class='ao-track-name' type='button'></button><button id='aorep2' class='ao-mini-btn' type='button'>تغيير</button><button id='aodel2' class='ao-mini-btn danger' type='button' title='إزالة الصوت الثاني'>✕</button></div></div>
</div>
<div class='card' id='aoVolCard'><div class='ao-vol-row'><div class='tg'><b id='aovl1Title'>Volume</b><b id='aovl' style='color:#6ef0bc'>100%</b></div><input type='range' id='aorg' min='0' max='200' value='100' style='accent-color:#2fa86a'></div><div class='ao-vol-row' id='aorow2' style='display:none'><div class='tg'><b>علو الصوت 2 (الصوت المضاف)</b><b id='aovl2' style='color:#7dd3fc'>100%</b></div><input type='range' id='aorg2' min='0' max='200' value='100' style='accent-color:#38bdf8'><div class='ao-vol-presets' id='aoMixPresets'><button type='button' data-v1='100' data-v2='100'>متوازن 100/100</button><button type='button' data-v1='100' data-v2='50'>الأول أعلى</button><button type='button' data-v1='50' data-v2='100'>الثاني أعلى</button><button type='button' data-v1='100' data-v2='25'>خلفية هادئة</button></div></div></div>
<div class='card' id='aomp4card'><div class='tg'><b>استخراج صوت من فيديو MP4</b><span class='aomp4-badge'>⚡ سريع ودمج فوري</span></div><small>استدعِ أي ملف فيديو MP4 لاستخراج مساره الصوتي فوراً ودمجه مع الأنيميشن</small><div class='pos' id='aomp4mode'><button id='aomRep' class='on' type='button'>استبدال الصوت الأول</button><button id='aomMix' type='button'>إضافة كصوت ثانٍ (مزج)</button></div><button id='aoextractmp4' type='button'>🎬 استدعاء فيديو MP4 واستخراج الصوت ودمجه</button><div id='aomp4st'></div></div>
<div class='card' id='aotrimcard'><div class='tg'><b>✂️ قص جزء من الأغنية / الصوت</b><span class='aotrim-badge' id='aotrimDur'>0.00s</span></div><div id='aotrimTrackBar'><button type='button' id='aotrimT1' class='on'>قص الصوت 1</button><button type='button' id='aotrimT2'>قص الصوت 2</button></div><small>حدد البداية والنهاية (أو اسحب على الموجة) لقص جزء معين من الصوت المحدد</small><div class='aotrim-sliders'><div class='aotrim-row'><span>من (ث)</span><input type='range' id='aotrimStartRg' min='0' max='10' step='0.05' value='0'><input type='number' id='aotrimStartIn' min='0' step='0.05' value='0'></div><div class='aotrim-row'><span>إلى (ث)</span><input type='range' id='aotrimEndRg' min='0' max='10' step='0.05' value='0'><input type='number' id='aotrimEndIn' min='0' step='0.05' value='0'></div></div><div class='pos' style='margin-top:4px'><button id='aotrimReset' type='button'>↺ كامل الصوت</button><button id='aotrimApply' type='button'>✂️ قص وتطبيق الجزء</button></div></div></div>
<div id='aop2' style='display:none'><div class='card'><b>Delete Audio</b><small>Removes the audio from the exported file</small><button class='rd' id='aodb'></button></div></div></aside></div>
<footer><small id='aost'></small><span><button id='aoc'>Cancel</button><button id='aoe' disabled>Execute</button></span></footer></div></div>`
      );
    }
    const g = (id) => document.getElementById(id);
    let T: any = null,
      pl: any = null,
      waveRaf = 0;
    const lab = () => (S && S.meta && S.meta.kind) || (cur ? cur.name.split('.').pop().toUpperCase() : '');
    const makeTrackEntry = (entry: any) => {
      if (!entry) return null;
      const rawBuf = entry.rawBuf || entry.buf;
      if (!rawBuf) return null;
      const cleanName = String(entry.rawName || entry.name || 'Audio').replace(/\s*\[✂[^\]]*\]$/, '');
      const dur = rawBuf.duration || 0;
      const trimStart = typeof entry.trimStart === 'number' ? Math.max(0, Math.min(entry.trimStart, dur)) : 0;
      const trimEnd =
        typeof entry.trimEnd === 'number' && entry.trimEnd > trimStart && entry.trimEnd <= dur
          ? entry.trimEnd
          : dur;
      return {
        name: cleanName,
        buf: rawBuf,
        bytes: entry.rawBytes !== undefined ? entry.rawBytes : entry.bytes ?? null,
        mp3: entry.rawMp3 !== undefined ? Boolean(entry.rawMp3) : Boolean(entry.mp3),
        trimStart,
        trimEnd,
        isOriginal: Boolean(entry.isOriginal),
      };
    };
    const getTrack1 = () => {
      if (!T || T.del) return null;
      if (T.t1) return T.t1;
      return null;
    };
    const getTrack2 = () => {
      if (!T || T.del) return null;
      return T.t2 || null;
    };
    const getActiveTrimTrackNum = (): 1 | 2 => {
      if (T && T.trimTarget === 2 && getTrack2()) return 2;
      return 1;
    };
    const getTrimTrackEntry = () => (getActiveTrimTrackNum() === 2 ? getTrack2() : getTrack1());
    const curS = () => getTrack1() || getTrack2();
    const getTrackTrimWin = (s: any) => {
      if (!s || !s.buf || !s.buf.duration) {
        return { startSec: 0, endSec: 0, durationSec: 0, isTrimmed: false };
      }
      return clampAudioTrimRange(
        s.buf.duration,
        typeof s.trimStart === 'number' ? s.trimStart : 0,
        typeof s.trimEnd === 'number' && s.trimEnd > 0 ? s.trimEnd : s.buf.duration
      );
    };
    const getActiveTrimWin = (s?: any) => getTrackTrimWin(s || getTrimTrackEntry());
    const sliceTrackIfNeeded = (track: any) => {
      if (!track || !track.buf) return null;
      const win = getTrackTrimWin(track);
      if (!win.isTrimmed) {
        return {
          name: track.name,
          buf: track.buf,
          bytes: track.bytes,
          mp3: track.mp3,
          rawBuf: track.buf,
          rawName: track.name,
          rawBytes: track.bytes,
          rawMp3: track.mp3,
          trimStart: 0,
          trimEnd: track.buf.duration,
        };
      }
      const sliced = sliceAudioBuffer(actx(), track.buf, win.startSec, win.endSec);
      const cleanBase = track.name.replace(/\s*\[✂[^\]]*\]$/, '');
      const tag = `[✂ ${formatAudioSeconds(win.startSec)}→${formatAudioSeconds(win.endSec)}]`;
      return {
        name: `${cleanBase} ${tag}`,
        buf: sliced,
        bytes: null,
        mp3: false,
        rawBuf: track.buf,
        rawName: cleanBase,
        rawBytes: track.bytes,
        rawMp3: track.mp3,
        trimStart: win.startSec,
        trimEnd: win.endSec,
      };
    };
    const buildCombinedResult = () => {
      const t1 = getTrack1();
      const t2 = getTrack2();
      if (!t1 && !t2) return { entry: null, vol: 1, mix: null };
      if (t1 && t2) {
        const eff1 = sliceTrackIfNeeded(t1)!;
        const eff2 = sliceTrackIfNeeded(t2)!;
        const mixedBuf = mixTwoAudioBuffers(actx(), eff1.buf, eff2.buf, T.vol1, T.vol2);
        const mixedName = `${eff1.name} + ${eff2.name}`;
        return {
          entry: {
            name: mixedName,
            buf: mixedBuf,
            bytes: null,
            mp3: false,
            rawBuf: mixedBuf,
            rawName: mixedName,
            rawBytes: null,
            rawMp3: false,
            trimStart: 0,
            trimEnd: mixedBuf.duration,
          },
          vol: 1,
          mix: {
            track1: { ...t1 },
            track2: { ...t2 },
            vol1: T.vol1,
            vol2: T.vol2,
          },
        };
      }
      const only = t1 || t2;
      const onlyVol = t1 ? T.vol1 : T.vol2;
      return {
        entry: sliceTrackIfNeeded(only),
        vol: onlyVol,
        mix: null,
      };
    };
    function wave(t1Entry: any, t2Entry: any, playheadSec = -1) {
      const c = g('awv') as HTMLCanvasElement | null;
      if (!c) return;
      const x = c.getContext('2d');
      if (!x) return;
      const W = (c.width = 600),
        H = (c.height = 300),
        N = 72;
      x.clearRect(0, 0, W, H);

      const has1 = Boolean(t1Entry && t1Entry.buf && t1Entry.buf.duration > 0);
      const has2 = Boolean(t2Entry && t2Entry.buf && t2Entry.buf.duration > 0);
      const win1 = has1 ? getTrackTrimWin(t1Entry) : null;
      const win2 = has2 ? getTrackTrimWin(t2Entry) : null;
      const dur1 = has1 ? t1Entry.buf.duration : 0;
      const dur2 = has2 ? t2Entry.buf.duration : 0;
      const totalDur = Math.max(has1 && win1 ? win1.durationSec : 0, has2 && win2 ? win2.durationSec : 0, dur1, dur2);
      const activeNum = getActiveTrimTrackNum();
      const activeTrack = activeNum === 2 && has2 ? t2Entry : t1Entry || t2Entry;
      const activeWin = activeTrack ? getTrackTrimWin(activeTrack) : null;
      const activeDur = activeTrack && activeTrack.buf ? activeTrack.buf.duration : 0;

      const buildPeaks = (buf: AudioBuffer, gain: number) => {
        const d = buf.getChannelData(0),
          bs = Math.floor(d.length / N) || 1;
        const arr: number[] = [];
        for (let i = 0; i < N; i++) {
          let m = 0;
          for (let j = i * bs; j < (i + 1) * bs && j < d.length; j++) {
            const a = Math.abs(d[j]);
            if (a > m) m = a;
          }
          arr.push(m);
        }
        const mx = Math.max(...arr, 1e-6);
        const visualScale = Math.max(0.08, Math.min(1.15, gain));
        return arr.map((v) => Math.min(1, (0.08 + (0.92 * v) / mx) * visualScale));
      };

      const drawBars = (
        pk: number[],
        fill: CanvasGradient | string,
        alphaScale: number,
        win: any,
        dur: number,
        barScale = 0.56,
        xShift = 0
      ) => {
        const selStartX = win && dur > 0 ? (Math.max(0, win.startSec) / dur) * W : 0;
        const selEndX = win && dur > 0 ? (Math.min(dur, win.endSec) / dur) * W : W;
        pk.forEach((v, i) => {
          const bw = (W / N) * barScale,
            xx = (i * W) / N + (W / N) * 0.2 + xShift,
            barCenter = xx + bw / 2,
            h = v * H * 0.84;
          const inSelection = !win || !win.isTrimmed || (barCenter >= selStartX - 1 && barCenter <= selEndX + 1);
          x.save();
          x.globalAlpha = (inSelection ? 1 : 0.2) * alphaScale;
          x.fillStyle = fill;
          x.beginPath();
          x.roundRect ? x.roundRect(xx, (H - h) / 2, bw, h, bw / 2) : x.rect(xx, (H - h) / 2, bw, h);
          x.fill();
          x.restore();
        });
      };

      if (!has1 && !has2) {
        const gr = x.createLinearGradient(0, 0, 0, H);
        gr.addColorStop(0, '#f59e0b');
        gr.addColorStop(1, '#2fa86a');
        const pk = Array.from({ length: N }, (_, i) => 0.25 + 0.6 * Math.abs(Math.sin(i * 1.7) * Math.cos(i * 0.45)));
        drawBars(pk, gr, 1, null, 0);
        return;
      }

      if (activeWin && activeWin.isTrimmed && activeDur > 0) {
        const sX = (Math.max(0, activeWin.startSec) / activeDur) * W;
        const eX = (Math.min(activeDur, activeWin.endSec) / activeDur) * W;
        x.fillStyle = activeNum === 2 ? 'rgba(56, 189, 248, 0.12)' : 'rgba(20, 184, 166, 0.11)';
        x.fillRect(sX, 0, Math.max(2, eX - sX), H);
      }

      if (has1) {
        const gr1 = x.createLinearGradient(0, 0, 0, H);
        gr1.addColorStop(0, '#f59e0b');
        gr1.addColorStop(1, '#2fa86a');
        const g1 = T ? T.vol1 : 1;
        drawBars(buildPeaks(t1Entry.buf, g1), gr1, has2 ? 0.88 : 1, win1, dur1, has2 ? 0.38 : 0.56, 0);
      }
      if (has2) {
        const gr2 = x.createLinearGradient(0, 0, 0, H);
        gr2.addColorStop(0, '#38bdf8');
        gr2.addColorStop(1, '#8b5cf6');
        const g2 = T ? T.vol2 : 1;
        drawBars(buildPeaks(t2Entry.buf, g2), gr2, 0.85, win2, dur2, has1 ? 0.38 : 0.56, has1 ? 3 : 0);
      }

      if (activeWin && activeWin.isTrimmed && activeDur > 0) {
        const selStartX = (Math.max(0, activeWin.startSec) / activeDur) * W;
        const selEndX = (Math.min(activeDur, activeWin.endSec) / activeDur) * W;
        const c1 = activeNum === 2 ? '#38bdf8' : '#f59e0b';
        const c2 = activeNum === 2 ? '#a78bfa' : '#34d399';
        x.save();
        x.strokeStyle = c1;
        x.lineWidth = 2.5;
        x.beginPath();
        x.moveTo(selStartX, 6);
        x.lineTo(selStartX, H - 6);
        x.stroke();
        x.strokeStyle = c2;
        x.beginPath();
        x.moveTo(selEndX, 6);
        x.lineTo(selEndX, H - 6);
        x.stroke();
        x.fillStyle = c1;
        x.fillRect(Math.max(0, selStartX - 4), 4, 8, 16);
        x.fillStyle = c2;
        x.fillRect(Math.min(W - 8, selEndX - 4), 4, 8, 16);
        x.restore();
      }

      const refDur = has1 && has2 ? Math.max(win1?.durationSec || 0, win2?.durationSec || 0) : activeDur || totalDur;
      if (refDur > 0 && playheadSec >= 0 && playheadSec <= refDur + 0.05) {
        const px = Math.min(W, Math.max(0, (playheadSec / refDur) * W));
        x.save();
        x.strokeStyle = '#ffffff';
        x.lineWidth = 2;
        x.beginPath();
        x.moveTo(px, 4);
        x.lineTo(px, H - 4);
        x.stroke();
        x.restore();
      }
    }
    const syncTrimControlsUi = (s: any, win: any) => {
      const card = g('aotrimcard');
      const durBadge = g('aotrimDur');
      const trackBar = g('aotrimTrackBar');
      const sRg = g('aotrimStartRg') as HTMLInputElement | null;
      const eRg = g('aotrimEndRg') as HTMLInputElement | null;
      const sIn = g('aotrimStartIn') as HTMLInputElement | null;
      const eIn = g('aotrimEndIn') as HTMLInputElement | null;
      if (!card || !sRg || !eRg || !sIn || !eIn || !durBadge) return;
      const hasBoth = Boolean(getTrack1() && getTrack2());
      if (trackBar) {
        trackBar.style.display = hasBoth ? 'flex' : 'none';
        const activeNum = getActiveTrimTrackNum();
        g('aotrimT1')?.classList.toggle('on', activeNum === 1);
        g('aotrimT2')?.classList.toggle('on', activeNum === 2);
      }
      if (!s || !s.buf || !s.buf.duration) {
        card.classList.add('disabled');
        durBadge.textContent = '0.00s';
        sRg.value = sIn.value = '0';
        eRg.value = eIn.value = '0';
        return;
      }
      card.classList.remove('disabled');
      const dur = s.buf.duration;
      const durStr = dur.toFixed(2);
      sRg.max = eRg.max = sIn.max = eIn.max = durStr;
      const stepVal = dur > 60 ? '0.1' : '0.05';
      sRg.step = eRg.step = stepVal;
      if (document.activeElement !== sRg) sRg.value = win.startSec.toFixed(2);
      if (document.activeElement !== eRg) eRg.value = win.endSec.toFixed(2);
      if (document.activeElement !== sIn) sIn.value = win.startSec.toFixed(2);
      if (document.activeElement !== eIn) eIn.value = win.endSec.toFixed(2);
      durBadge.textContent = win.isTrimmed
        ? `المقطع: ${win.durationSec.toFixed(2)}s من ${dur.toFixed(2)}s`
        : `كامل الصوت: ${dur.toFixed(2)}s`;
    };
    function ui() {
      const t1 = getTrack1();
      const t2 = getTrack2();
      const hasBoth = Boolean(t1 && t2);
      const win1 = getTrackTrimWin(t1);
      const win2 = getTrackTrimWin(t2);
      const trimEntry = getTrimTrackEntry();
      const trimWin = getTrackTrimWin(trimEntry);
      const maxDur = Math.max(t1 ? win1.durationSec : 0, t2 ? win2.durationSec : 0);

      g('aon').textContent = hasBoth
        ? `صوتان معاً: ${t1.name} + ${t2.name}`
        : t1
          ? t1.name
          : t2
            ? t2.name
            : 'No current audio';
      g('aos').textContent =
        lab() +
        ' · ' +
        (hasBoth
          ? `مدمجان معاً · ${maxDur.toFixed(2)} s`
          : t1
            ? win1.isTrimmed
              ? `${win1.durationSec.toFixed(2)} s (مقصوص من ${t1.buf.duration.toFixed(2)} s)`
              : t1.buf.duration.toFixed(2) + ' s'
            : t2
              ? `${win2.durationSec.toFixed(2)} s`
              : 'Unknown duration');

      const aof = g('aof');
      if (aof) {
        aof.textContent = t1 ? `${t1.name} (${win1.durationSec.toFixed(1)}s)` : 'لا يوجد صوت أول — اضغط استبدال';
      }
      const aoT1Label = g('aoT1Label');
      const aoT1Chip = g('aoT1Chip');
      if (aoT1Label) {
        aoT1Label.textContent =
          t1 && t1.isOriginal ? '1 · الصوت الأصلي (مدمج بالملف)' : '1 · الصوت الأول / الأساسي';
      }
      if (aoT1Chip) {
        aoT1Chip.textContent = t1 ? (t1.isOriginal ? 'أصلي' : 'مرفوع') : 'فارغ';
      }
      const restBtn = g('aorest1');
      if (restBtn) {
        restBtn.style.display = AU.cur && (!t1 || !t1.isOriginal) && !T.del ? 'inline-flex' : 'none';
      }

      const t2Box = g('aoT2Box');
      const t2Empty = g('aoT2EmptyRow');
      const t2Loaded = g('aoT2LoadedRow');
      const t2Chip = g('aoT2Chip');
      const mixBadge = g('aoMixBadge');
      const waveLegend = g('aoWaveLegend');
      if (t2Box) t2Box.classList.toggle('empty', !t2);
      if (t2Empty) t2Empty.style.display = t2 ? 'none' : 'flex';
      if (t2Loaded) t2Loaded.style.display = t2 ? 'flex' : 'none';
      if (t2Chip) t2Chip.textContent = t2 ? 'مدمج مع الأول' : 'اختياري';
      if (mixBadge) mixBadge.style.display = hasBoth ? 'inline-flex' : 'none';
      if (waveLegend) waveLegend.style.display = hasBoth ? 'flex' : 'none';
      if (g('aof2') && t2) {
        g('aof2').textContent = `${t2.name} (${win2.durationSec.toFixed(1)}s)`;
      }

      const v1Pct = Math.round((T ? T.vol1 : 1) * 100);
      const v2Pct = Math.round((T ? T.vol2 : 1) * 100);
      g('aovl').textContent = v1Pct + '%';
      (g('aorg') as HTMLInputElement).value = String(v1Pct);
      const v1Title = g('aovl1Title');
      if (v1Title) {
        v1Title.textContent = hasBoth
          ? t1?.isOriginal
            ? 'علو الصوت 1 (الصوت الأصلي)'
            : 'علو الصوت 1 (الصوت الأول)'
          : 'Volume (علو الصوت)';
      }
      const row2 = g('aorow2');
      if (row2) row2.style.display = t2 ? 'flex' : 'none';
      if (g('aovl2')) g('aovl2').textContent = v2Pct + '%';
      if (g('aorg2')) (g('aorg2') as HTMLInputElement).value = String(v2Pct);

      if (!pl) {
        g('aoi').textContent = hasBoth
          ? `معاينة الصوتين معاً (${v1Pct}% + ${v2Pct}%) — ${maxDur.toFixed(2)}s`
          : t1
            ? win1.isTrimmed
              ? `معاينة الجزء المحدد: ${formatAudioSeconds(win1.startSec)} → ${formatAudioSeconds(win1.endSec)} (${win1.durationSec.toFixed(2)}s)`
              : 'Click play to preview'
            : t2
              ? 'Click play to preview'
              : 'No audio to preview';
      }
      g('aodb').textContent = T.del ? 'Audio will be deleted (click to undo)' : 'Delete current audio';
      syncTrimControlsUi(trimEntry, trimWin);
      wave(t1, t2);
      g('awv').style.opacity = t1 || t2 ? '1' : '0.35';
      (g('aoe') as HTMLButtonElement).disabled = !T.chg;
      g('aost').textContent = T.chg
        ? hasBoth
          ? 'صوتان جاهزان للدمج — اضغط Execute للحفظ'
          : 'Pending changes. Press Execute'
        : 'Please select operations to execute';
      if (typeof syncMp4ModeUi === 'function') syncMp4ModeUi();
    }
    const stopP = () => {
      if (waveRaf) {
        cancelAnimationFrame(waveRaf);
        waveRaf = 0;
      }
      if (pl) {
        try {
          pl.s1?.stop();
        } catch (e) {}
        try {
          pl.s2?.stop();
        } catch (e) {}
        pl = null;
      }
      if (g('aop')) g('aop').textContent = '▶';
      if (T) {
        const t1 = getTrack1();
        const t2 = getTrack2();
        wave(t1, t2);
        if (g('aoi')) {
          if (t1 && t2) {
            const maxDur = Math.max(getTrackTrimWin(t1).durationSec, getTrackTrimWin(t2).durationSec);
            g('aoi').textContent = `معاينة الصوتين معاً (${Math.round(T.vol1 * 100)}% + ${Math.round(T.vol2 * 100)}%) — ${maxDur.toFixed(2)}s`;
          } else if (t1) {
            const win1 = getTrackTrimWin(t1);
            g('aoi').textContent = win1.isTrimmed
              ? `معاينة الجزء المحدد: ${formatAudioSeconds(win1.startSec)} → ${formatAudioSeconds(win1.endSec)} (${win1.durationSec.toFixed(2)}s)`
              : 'Click play to preview';
          }
        }
      }
    };
    const tab = (k) => {
      g('ak1').classList.toggle('on', k === 1);
      g('ak2').classList.toggle('on', k === 2);
      g('aop1').style.display = k === 1 ? 'flex' : 'none';
      g('aop2').style.display = k === 2 ? 'block' : 'none';
    };
    g('ak1').onclick = () => tab(1);
    g('ak2').onclick = () => tab(2);
    g('aop').onclick = () => {
      if (pl) return stopP();
      const t1 = getTrack1();
      const t2 = getTrack2();
      if (!t1 && !t2) return;
      if (window.PA && window.PA.on) window.PA.stop();
      const c = actx();
      c.resume().catch(() => {});
      const win1 = getTrackTrimWin(t1);
      const win2 = getTrackTrimWin(t2);
      const dur1 = t1 ? Math.max(0.02, win1.endSec - win1.startSec) : 0;
      const dur2 = t2 ? Math.max(0.02, win2.endSec - win2.startSec) : 0;
      const totalDur = Math.max(dur1, dur2);
      const startedAt = c.currentTime;
      const token: any = {
        s1: null,
        g1: null,
        s2: null,
        g2: null,
        startedAt,
        totalDur,
        activeCount: 0,
      };
      const onTrackDone = () => {
        if (pl !== token) return;
        token.activeCount -= 1;
        if (token.activeCount <= 0) stopP();
      };
      if (t1 && t1.buf) {
        const s1 = c.createBufferSource();
        const g1 = c.createGain();
        s1.buffer = t1.buf;
        g1.gain.value = T.vol1;
        s1.connect(g1);
        g1.connect(c.destination);
        s1.onended = onTrackDone;
        token.s1 = s1;
        token.g1 = g1;
        token.activeCount += 1;
        s1.start(startedAt, win1.startSec, dur1);
      }
      if (t2 && t2.buf) {
        const s2 = c.createBufferSource();
        const g2 = c.createGain();
        s2.buffer = t2.buf;
        g2.gain.value = T.vol2;
        s2.connect(g2);
        g2.connect(c.destination);
        s2.onended = onTrackDone;
        token.s2 = s2;
        token.g2 = g2;
        token.activeCount += 1;
        s2.start(startedAt, win2.startSec, dur2);
      }
      pl = token;
      g('aop').textContent = '■';
      const tickWavePlayhead = () => {
        if (pl !== token) return;
        const elapsed = Math.max(0, c.currentTime - token.startedAt);
        const pos = Math.min(token.totalDur, elapsed);
        const drawPos =
          t1 && t2
            ? pos
            : t1
              ? Math.min(win1.endSec, win1.startSec + elapsed)
              : Math.min(win2.endSec, win2.startSec + elapsed);
        wave(t1, t2, drawPos);
        g('aoi').textContent = `جاري التشغيل: ${formatAudioSeconds(pos)} / ${formatAudioSeconds(token.totalDur)}`;
        waveRaf = requestAnimationFrame(tickWavePlayhead);
      };
      waveRaf = requestAnimationFrame(tickWavePlayhead);
    };
    const applyTrimUpdate = (newStart: number, newEnd: number) => {
      const target = getTrimTrackEntry();
      if (!target || !target.buf) return;
      const clamped = clampAudioTrimRange(target.buf.duration, newStart, newEnd);
      target.trimStart = clamped.startSec;
      target.trimEnd = clamped.endSec;
      T.chg = 1;
      stopP();
      ui();
    };
    const bindTrimInput = (id: string, isStart: boolean) => {
      const el = g(id) as HTMLInputElement | null;
      if (!el) return;
      const handler = () => {
        const s = getTrimTrackEntry();
        if (!s || !s.buf) return;
        const val = parseFloat(el.value);
        if (!Number.isFinite(val)) return;
        const curWin = getTrackTrimWin(s);
        if (isStart) {
          const nextStart = Math.min(val, curWin.endSec - 0.05);
          applyTrimUpdate(nextStart, curWin.endSec);
        } else {
          const nextEnd = Math.max(val, curWin.startSec + 0.05);
          applyTrimUpdate(curWin.startSec, nextEnd);
        }
      };
      el.addEventListener('input', handler);
      el.addEventListener('change', handler);
    };
    bindTrimInput('aotrimStartRg', true);
    bindTrimInput('aotrimStartIn', true);
    bindTrimInput('aotrimEndRg', false);
    bindTrimInput('aotrimEndIn', false);
    if (g('aotrimT1')) {
      g('aotrimT1').onclick = () => {
        if (!T) return;
        T.trimTarget = 1;
        ui();
      };
    }
    if (g('aotrimT2')) {
      g('aotrimT2').onclick = () => {
        if (!T || !getTrack2()) return;
        T.trimTarget = 2;
        ui();
      };
    }
    if (g('aotrimReset')) {
      g('aotrimReset').onclick = () => {
        const s = getTrimTrackEntry();
        if (!s || !s.buf) return;
        applyTrimUpdate(0, s.buf.duration);
        toast('تمت استعادة كامل مدة الصوت');
      };
    }
    if (g('aotrimApply')) {
      g('aotrimApply').onclick = () => {
        const s = getTrimTrackEntry();
        if (!s || !s.buf) return toast('لا يوجد ملف صوتي للقص');
        stopP();
        const win = getTrackTrimWin(s);
        const res = buildCombinedResult();
        T.del = false;
        T.chg = 1;
        Object.assign(AU, { add: res.entry, vol: res.vol, del: false, dirty: true, mix: res.mix });
        syncLiveAudioPreview();
        ui();
        g('aost').textContent = win.isTrimmed
          ? `تم قص وتطبيق الجزء (${win.durationSec.toFixed(2)}s) بنجاح ✓`
          : 'تم تطبيق كامل الصوت بنجاح ✓';
        toast(
          win.isTrimmed
            ? `✓ تم قص المقطع (${formatAudioSeconds(win.startSec)} → ${formatAudioSeconds(win.endSec)}) وتطبيقه`
            : '✓ تم تطبيق الصوت بالكامل'
        );
      };
    }
    // Interactive drag-selection directly on #awv waveform canvas
    (() => {
      const cv = g('awv') as HTMLCanvasElement | null;
      if (!cv) return;
      let dragging: null | { mode: 'start' | 'end' | 'range'; anchorSec: number; startX: number; moved: boolean } = null;
      const clientXToSec = (clientX: number, dur: number) => {
        const r = cv.getBoundingClientRect();
        const ratio = r.width > 0 ? Math.max(0, Math.min(1, (clientX - r.left) / r.width)) : 0;
        return ratio * dur;
      };
      cv.addEventListener('pointerdown', (ev) => {
        const s = getTrimTrackEntry();
        if (!s || !s.buf || !s.buf.duration) return;
        const dur = s.buf.duration;
        const r = cv.getBoundingClientRect();
        const x = ev.clientX - r.left;
        const win = getTrackTrimWin(s);
        const startX = r.width > 0 ? (win.startSec / dur) * r.width : 0;
        const endX = r.width > 0 ? (win.endSec / dur) * r.width : r.width;
        const hitPx = 14;
        let mode: 'start' | 'end' | 'range' = 'range';
        if (win.isTrimmed && Math.abs(x - startX) <= hitPx) mode = 'start';
        else if (win.isTrimmed && Math.abs(x - endX) <= hitPx) mode = 'end';
        dragging = { mode, anchorSec: clientXToSec(ev.clientX, dur), startX: ev.clientX, moved: false };
        cv.setPointerCapture?.(ev.pointerId);
      });
      cv.addEventListener('pointermove', (ev) => {
        if (!dragging) return;
        const s = getTrimTrackEntry();
        if (!s || !s.buf || !s.buf.duration) return;
        if (Math.abs(ev.clientX - dragging.startX) < 4 && !dragging.moved) return;
        dragging.moved = true;
        const dur = s.buf.duration;
        const curSec = clientXToSec(ev.clientX, dur);
        const curWin = getTrackTrimWin(s);
        if (dragging.mode === 'start') {
          applyTrimUpdate(Math.min(curSec, curWin.endSec - 0.05), curWin.endSec);
        } else if (dragging.mode === 'end') {
          applyTrimUpdate(curWin.startSec, Math.max(curSec, curWin.startSec + 0.05));
        } else {
          const a = Math.min(dragging.anchorSec, curSec);
          const b = Math.max(dragging.anchorSec, curSec);
          if (b - a >= 0.05) applyTrimUpdate(a, b);
        }
      });
      const finishDrag = () => {
        dragging = null;
      };
      cv.addEventListener('pointerup', finishDrag);
      cv.addEventListener('pointercancel', finishDrag);
    })();
    g('aorg').oninput = (e) => {
      T.vol1 = e.target.value / 100;
      T.chg = 1;
      if (pl && pl.g1) pl.g1.gain.value = T.vol1;
      ui();
    };
    if (g('aorg2')) {
      g('aorg2').oninput = (e: any) => {
        T.vol2 = e.target.value / 100;
        T.chg = 1;
        if (pl && pl.g2) pl.g2.gain.value = T.vol2;
        ui();
      };
    }
    const mixPresetsEl = g('aoMixPresets');
    if (mixPresetsEl) {
      mixPresetsEl.querySelectorAll('button[data-v1]').forEach((btn) => {
        (btn as HTMLButtonElement).onclick = () => {
          if (!T) return;
          const v1 = parseFloat(btn.getAttribute('data-v1') || '100') / 100;
          const v2 = parseFloat(btn.getAttribute('data-v2') || '100') / 100;
          T.vol1 = v1;
          T.vol2 = v2;
          T.chg = 1;
          if (pl && pl.g1) pl.g1.gain.value = v1;
          if (pl && pl.g2) pl.g2.gain.value = v2;
          ui();
        };
      });
    }
    if (g('aorest1')) {
      g('aorest1').onclick = () => {
        if (!T || !AU.cur) return;
        stopP();
        T.t1 = makeTrackEntry({ ...AU.cur, isOriginal: true });
        T.del = false;
        T.trimTarget = 1;
        T.chg = 1;
        ui();
        toast('تم إرجاع الصوت الأصلي المدمج ✓');
      };
    }
    if (g('aodel2')) {
      g('aodel2').onclick = () => {
        if (!T) return;
        stopP();
        T.t2 = null;
        T.trimTarget = 1;
        T.chg = 1;
        ui();
        toast('تمت إزالة الصوت الثاني');
      };
    }
    g('aodb').onclick = () => {
      T.del = !T.del;
      if (T.del) {
        T.t1 = null;
        T.t2 = null;
      } else if (AU.cur) {
        T.t1 = makeTrackEntry({ ...AU.cur, isOriginal: true });
      }
      T.chg = 1;
      stopP();
      ui();
    };
    let mp4MergeMode: 'replace' | 'mix' = 'replace';
    const setMp4Status = (msg: string, state: 'ok' | 'err' | 'busy' | 'hide' = 'ok') => {
      const el = g('aomp4st');
      if (!el) return;
      if (state === 'hide' || !msg) {
        el.style.display = 'none';
        el.className = '';
        el.textContent = '';
        return;
      }
      el.style.display = 'block';
      el.className = state === 'err' ? 'err' : state === 'busy' ? 'busy' : '';
      el.textContent = msg;
    };
    const syncMp4ModeUi = () => {
      const modeRow = g('aomp4mode');
      if (!modeRow) return;
      const hasExisting = Boolean(getTrack1());
      modeRow.style.display = hasExisting ? 'flex' : 'none';
      if (!hasExisting) mp4MergeMode = 'replace';
      g('aomRep')?.classList.toggle('on', mp4MergeMode === 'replace');
      g('aomMix')?.classList.toggle('on', mp4MergeMode === 'mix');
    };
    if (g('aomRep')) {
      g('aomRep').onclick = () => {
        mp4MergeMode = 'replace';
        syncMp4ModeUi();
      };
    }
    if (g('aomMix')) {
      g('aomMix').onclick = () => {
        mp4MergeMode = 'mix';
        syncMp4ModeUi();
      };
    }
    const syncLiveAudioPreview = () => {
      setBox();
      const a = finalAudio();
      if (window.PA) {
        window.PA.dur = a && a.buf ? a.buf.duration : 0;
        window.PA.t = 0;
        window.PA.restart();
      }
      const sndEl = $('#snd');
      if (a && sndEl && sndEl.textContent === 'Muted') {
        sndEl.style.opacity = '1';
      }
    };
    const handleMp4AudioExtractAndMerge = async (f: File, autoMergeNow = true, explicitTarget?: 1 | 2) => {
      const btn = g('aoextractmp4') as HTMLButtonElement | null;
      const hasT1 = Boolean(getTrack1());
      const targetTrack: 1 | 2 = explicitTarget || (hasT1 && mp4MergeMode === 'mix' ? 2 : 1);
      if (btn) btn.disabled = true;
      setMp4Status(`⚡ جاري استخراج الصوت من «${f.name}» بسرعة...`, 'busy');
      try {
        const extracted = await extractAudioFromVideoFile(f, actx);
        const newTrack = {
          name: extracted.sourceName,
          buf: extracted.buffer,
          bytes: extracted.bytes,
          mp3: extracted.isMp3,
          trimStart: 0,
          trimEnd: extracted.buffer.duration,
          isOriginal: false,
        };
        if (targetTrack === 2 && hasT1) {
          T.t2 = newTrack;
          T.trimTarget = 2;
        } else {
          T.t1 = newTrack;
          T.trimTarget = 1;
        }
        T.del = false;
        T.chg = 1;
        stopP();
        tab(1);

        if (autoMergeNow) {
          const res = buildCombinedResult();
          Object.assign(AU, { add: res.entry, vol: res.vol, del: false, dirty: true, mix: res.mix });
          syncLiveAudioPreview();
        }

        ui();
        const modeLabel = targetTrack === 2 ? 'وإضافته كصوت ثانٍ للدمج' : 'كصوت أول / أساسي';
        const speedStr = extracted.elapsedMs < 1000 ? `${extracted.elapsedMs}ms` : `${(extracted.elapsedMs / 1000).toFixed(2)}s`;
        setMp4Status(
          `✓ تم استخراج الصوت ${modeLabel} خلال ${speedStr} · المدة ${extracted.buffer.duration.toFixed(2)}s`,
          'ok'
        );
        g('aost').textContent =
          targetTrack === 2
            ? 'تمت إضافة الصوت الثاني ✓ — يمكنك التحكم في علو الصوتين ثم الضغط على Execute'
            : 'تم استخراج الصوت من MP4 ✓ — يمكنك قص جزء منه أو إضافة صوت ثانٍ ثم Execute';
        toast(`✓ تم استخراج الصوت من MP4 ${modeLabel} (${speedStr})`);
      } catch (err: any) {
        const code = String(err?.message || '');
        if (code === 'NO_AUDIO_TRACK') {
          setMp4Status('هذا الفيديو (MP4) صامت ولا يحتوي على مسار صوتي لاستخراجه.', 'err');
          toast('ملف الفيديو لا يحتوي على صوت');
        } else {
          setMp4Status('تعذّر استخراج الصوت من هذا الفيديو — تأكد أن الملف MP4 صالح ويحتوي على مسار صوتي.', 'err');
          toast('تعذّر استخراج الصوت من ملف الفيديو');
        }
      } finally {
        if (btn) btn.disabled = false;
      }
    };
    const pickAudioIntoTrack = (target: 1 | 2) => {
      const i = document.createElement('input');
      i.type = 'file';
      i.accept = 'audio/*,.mp3,.wav,.m4a,.aac,.ogg,video/mp4,.mp4,.mov,.webm';
      i.onchange = async () => {
        const f = i.files?.[0];
        if (!f) return;
        const effectiveTarget: 1 | 2 = target === 2 && !getTrack1() ? 1 : target;
        if (/\.(mp4|m4v|mov|webm|vap)$/i.test(f.name) || /^video\//i.test(f.type || '')) {
          await handleMp4AudioExtractAndMerge(f, false, effectiveTarget);
          return;
        }
        try {
          const by = new Uint8Array(await f.arrayBuffer()),
            buf = await actx().decodeAudioData(by.slice().buffer),
            mp3Flag = isMp3(by);
          const entry = {
            name: f.name,
            buf,
            bytes: by,
            mp3: mp3Flag,
            trimStart: 0,
            trimEnd: buf.duration,
            isOriginal: false,
          };
          if (effectiveTarget === 2) {
            T.t2 = entry;
            T.trimTarget = 2;
            toast(`✓ تمت إضافة الصوت الثاني: ${f.name} — اضبط علو الصوتين معاً`);
          } else {
            T.t1 = entry;
            T.trimTarget = 1;
            toast(`✓ تم تحديث الصوت الأول: ${f.name}`);
          }
          T.del = false;
          T.chg = 1;
          stopP();
          tab(1);
          setMp4Status('', 'hide');
          ui();
        } catch (e) {
          toast('Cannot decode this audio file');
        }
      };
      i.click();
    };
    if (g('aoextractmp4')) {
      g('aoextractmp4').onclick = () => {
        const i = document.createElement('input');
        i.type = 'file';
        i.accept = 'video/mp4,.mp4,.m4v,.mov,.webm,.vap';
        i.onchange = async () => {
          const f = i.files?.[0];
          if (!f) return;
          await handleMp4AudioExtractAndMerge(f, true);
        };
        i.click();
      };
    }
    g('aoadd').onclick = () => pickAudioIntoTrack(1);
    if (g('aoadd2')) g('aoadd2').onclick = () => pickAudioIntoTrack(2);
    if (g('aorep2')) g('aorep2').onclick = () => pickAudioIntoTrack(2);
    if (g('aof')) g('aof').onclick = () => pickAudioIntoTrack(1);
    if (g('aof2')) g('aof2').onclick = () => pickAudioIntoTrack(2);
    const shut = () => {
      stopP();
      g('ao').hidden = true;
    };
    g('aox').onclick = g('aoc').onclick = shut;
    g('aoe').onclick = () => {
      if (T.del) {
        Object.assign(AU, { add: null, vol: 1, del: true, dirty: true, mix: null });
      } else {
        const res = buildCombinedResult();
        Object.assign(AU, { add: res.entry, vol: res.vol, del: false, dirty: true, mix: res.mix });
      }
      shut();
      syncLiveAudioPreview();
      const hasBoth = Boolean(AU.mix && AU.mix.track1 && AU.mix.track2);
      toast(
        hasBoth
          ? '✓ تم دمج الصوتين مع مستوى العلو المحدد بنجاح!'
          : /svga/i.test(lab())
            ? 'Audio saved - applied when you export (Keep Original / SVGA)'
            : 'Audio saved - merged when you export a video format or SVGA'
      );
    };
    function setBox() {
      const b = $('#audBox'),
        a = finalAudio();
      if (!b) return;
      b.textContent = a
        ? '♪ ' + (AU.add?.name || AU.cur?.name || 'Audio') + ' · ' + a.buf.duration.toFixed(1) + ' s (click to edit)'
        : AU.del
          ? 'Audio deleted (click to edit)'
          : '+ Click to add audio';
    }
    const audBoxEl = $('#audBox');
    if (audBoxEl) {
      audBoxEl.onclick = () => {
        if (!cur) return toast('Upload a file first');
        const savedMix = AU.mix;
        const active = AU.add || AU.cur;
        let t1Init: any = null;
        let t2Init: any = null;
        let vol1Init = AU.vol ?? 1;
        let vol2Init = 1;
        if (!AU.del && savedMix && savedMix.track1) {
          t1Init = { ...savedMix.track1 };
          t2Init = savedMix.track2 ? { ...savedMix.track2 } : null;
          vol1Init = typeof savedMix.vol1 === 'number' ? savedMix.vol1 : 1;
          vol2Init = typeof savedMix.vol2 === 'number' ? savedMix.vol2 : 1;
        } else if (!AU.del && active) {
          t1Init = makeTrackEntry({ ...active, isOriginal: !AU.add && Boolean(AU.cur) });
        }
        T = {
          t1: t1Init,
          t2: t2Init,
          vol1: vol1Init,
          vol2: vol2Init,
          trimTarget: 1,
          del: AU.del,
          chg: 0,
        };
        mp4MergeMode = t1Init ? 'mix' : 'replace';
        setMp4Status('', 'hide');
        g('aot').textContent = lab() + ' Audio Edit Tool';
        tab(1);
        g('ao').hidden = false;
        ui();
      };
    }
    const sanitizeMp4ContainerForAudioDecode = (rawU8: Uint8Array): Uint8Array => {
      if (!rawU8 || rawU8.byteLength < 16) return rawU8;
      let u8 = rawU8;
      const fp = bidx(u8, 'ftyp');
      if (fp >= 4 && fp < 65536) {
        u8 = u8.subarray(fp - 4);
      }
      try {
        const top = boxes(u8);
        if (top && top.length > 0 && top.some((b) => b.type === 'moov' || b.type === 'mdat')) {
          const lastBoxEnd = top[top.length - 1].end;
          const copy = u8.slice(0, Math.min(u8.byteLength, lastBoxEnd));
          for (const b of top) {
            if (b.type === 'vapc' || b.type === 'yyev' || b.type === 'yyeva') {
              if (b.start + 8 <= copy.byteLength) {
                // Replace custom VAP/YYEVA box tag with standard ISO-BMFF 'free' box tag
                // so chunk offsets (stco/co64) stay 100% identical while strict MP4 demuxers never reject custom boxes
                copy[b.start + 4] = 0x66; // 'f'
                copy[b.start + 5] = 0x72; // 'r'
                copy[b.start + 6] = 0x65; // 'e'
                copy[b.start + 7] = 0x65; // 'e'
              }
            }
          }
          return copy;
        }
      } catch (_) {}
      const yyTrail = bidx(u8, 'yyeffectmp4json[[');
      if (yyTrail > 8) {
        const prevTag = TD.decode(u8.subarray(yyTrail - 4, yyTrail));
        if (prevTag === 'free' || prevTag === 'skip' || prevTag === 'yyev') {
          return u8.subarray(0, yyTrail - 8);
        }
        return u8.subarray(0, yyTrail);
      }
      return u8;
    };
    let sharedDecodeOac = null;
    async function detect(f) {
      const ext = f.name.split('.').pop().toLowerCase();
      let by = null,
        nm = 'Embedded audio',
        keep = null;
      try {
        const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
        const getDecodeCtx = () => {
          if (OAC) {
            if (!sharedDecodeOac) sharedDecodeOac = new OAC(2, 48000, 48000);
            return sharedDecodeOac;
          }
          return actx();
        };
        const tryDecodeBuffer = async (u8) => {
          if (!u8 || u8.byteLength < 16) return null;
          const ctx = getDecodeCtx();
          const ab = u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength);
          let decoded = await ctx.decodeAudioData(ab).catch(() => null);
          if (!decoded && OAC) {
            const fallbackAb = u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength);
            decoded = await actx().decodeAudioData(fallbackAb).catch(() => null);
          }
          if (!decoded && (isMp3(u8) || (u8[0] === 0xff && (u8[1] & 0xe0) === 0xe0))) {
            const withId3 = ensureMp3Id3Header(u8);
            const ab2 = withId3.buffer.slice(withId3.byteOffset, withId3.byteOffset + withId3.byteLength);
            const ctx2 = getDecodeCtx();
            decoded = await ctx2.decodeAudioData(ab2).catch(() => null);
          }
          return decoded;
        };
        const decodeBytes = async (u8, isVideoContainer = false) => {
          if (!u8 || u8.byteLength < 16) return null;
          if (isVideoContainer) {
            const sanitized = sanitizeMp4ContainerForAudioDecode(u8);
            const fromSanitized = await tryDecodeBuffer(sanitized);
            if (fromSanitized && fromSanitized.length > 0) return fromSanitized;
          }
          return await tryDecodeBuffer(u8);
        };
        // Brief yield so video/canvas preview paints frame 0 immediately without audio decode contention
        await sleep(90);
        if (cur !== f) return;
        if (ext === 'svga') {
          let P: any = null;
          const parsedMovie = window.SV && window.SV.m && !window.SV.isPag ? window.SV.m : null;
          if (parsedMovie && parsedMovie.im) {
            const ents: any[] = [];
            if (Array.isArray(parsedMovie.audiosRaw)) {
              for (const rawAudio of parsedMovie.audiosRaw) {
                const e: any = {};
                pm(rawAudio, (g, q) => {
                  if (g === 1) e.key = TD.decode(q.by());
                  else if (g >= 2 && g <= 5) e['n' + g] = q.vi();
                  else return 0;
                  return 1;
                });
                if (e.key) ents.push(e);
              }
            }
            let hasAnyAudioCandidate = ents.length > 0;
            if (!hasAnyAudioCandidate) {
              for (const [k, v] of Object.entries(parsedMovie.im)) {
                const bin = v instanceof Uint8Array ? v : null;
                if (
                  (bin && isAudioBin(bin)) ||
                  (/audio|sound|bgm|voice|music|\.(mp3|wav|ogg|m4a|aac)$/i.test(k) &&
                    !(bin && bin[0] === 0x89 && bin[1] === 0x50))
                ) {
                  hasAnyAudioCandidate = true;
                  break;
                }
              }
            }
            if (!hasAnyAudioCandidate) return;
            P = {
              ents,
              imgs: parsedMovie.im,
              movieFps: parsedMovie.fps || 20,
              movieFrames: parsedMovie.n || 0,
            };
          } else {
            P = await svgaParts(f);
          }
          if (!P || cur !== f) return;

          const findImgKey = (key: string, imgs: Record<string, Uint8Array>) => {
            if (!key || !imgs) return null;
            if (imgs[key]) return key;
            const lower = key.toLowerCase();
            for (const k in imgs) {
              if (k.toLowerCase() === lower) return k;
            }
            const noExt = key.replace(/\.[^.]+$/, '').toLowerCase();
            for (const k in imgs) {
              if (k.replace(/\.[^.]+$/, '').toLowerCase() === noExt) return k;
            }
            return null;
          };

          const validEnts = (P.ents || []).filter((e) => {
            if (!e || !e.key || !P.imgs) return false;
            const matched = findImgKey(e.key, P.imgs);
            if (matched) {
              e.matchedKey = matched;
              return true;
            }
            return false;
          });

          if (
            validEnts.length > 1 ||
            (validEnts.length === 1 && ((validEnts[0].n2 || 0) > 0 || (validEnts[0].n4 || 0) > 0))
          ) {
            const svgaFps = Math.max(1, (S && S.fps) || P.movieFps || 20);
            const animDur = S && S.n ? S.n / svgaFps : P.movieFrames ? P.movieFrames / svgaFps : 3;
            const decodedClips = [];
            let maxEndSec = animDur;
            for (const ent of validEnts) {
              const rawClip = P.imgs[ent.matchedKey || ent.key];
              const clipBuf = await decodeBytes(rawClip, false);
              if (!clipBuf || !clipBuf.length) continue;
              const startSec = Math.max(0, (ent.n2 || 0) / svgaFps);
              const offsetSec = Math.max(0, (ent.n4 || 0) / 1000);
              const endSec =
                ent.n3 && ent.n3 > (ent.n2 || 0)
                  ? ent.n3 / svgaFps
                  : startSec + Math.max(0, clipBuf.duration - offsetSec);
              if (endSec > maxEndSec) maxEndSec = endSec;
              decodedClips.push({ clipBuf, startSec, offsetSec, endSec, key: ent.key, rawClip });
            }
            if (decodedClips.length > 0) {
              if (
                decodedClips.length === 1 &&
                decodedClips[0].startSec === 0 &&
                decodedClips[0].offsetSec === 0
              ) {
                const only = decodedClips[0];
                if (cur !== f) return;
                keep = only.rawClip.slice();
                AU.cur = { name: only.key, buf: only.clipBuf, bytes: keep, mp3: isMp3(keep) };
                setBox();
                if (window.PA) {
                  window.PA.dur = only.clipBuf.duration;
                  window.PA.t = 0;
                }
                const sndEl = $('#snd');
                if (sndEl && sndEl.textContent === 'Muted') sndEl.style.opacity = '1';
                window.PA && window.PA.restart();
                return;
              }
              const masterSr = 48000;
              const totalFrames = Math.max(1, Math.ceil(maxEndSec * masterSr));
              const mixCtx = OAC ? new OAC(2, totalFrames, masterSr) : actx();
              const mixedBuf = mixCtx.createBuffer(2, totalFrames, masterSr);
              for (const c of decodedClips) {
                const dstStart = Math.round(c.startSec * masterSr);
                const srcStart = Math.round(c.offsetSec * (c.clipBuf.sampleRate || masterSr));
                const maxDurSec = Math.max(0, c.endSec - c.startSec);
                const dstCount = Math.min(
                  totalFrames - dstStart,
                  Math.round(maxDurSec * masterSr)
                );
                if (dstCount <= 0) continue;
                for (let ch = 0; ch < 2; ch++) {
                  const srcCh = c.clipBuf.getChannelData(Math.min(ch, c.clipBuf.numberOfChannels - 1));
                  const resampled = resampleChannelFloat32(
                    srcCh,
                    c.clipBuf.sampleRate || masterSr,
                    masterSr,
                    dstCount,
                    1,
                    srcStart
                  );
                  const dstCh = mixedBuf.getChannelData(ch);
                  for (let i = 0; i < dstCount; i++) {
                    const v = dstCh[dstStart + i] + resampled[i];
                    dstCh[dstStart + i] = v > 1 ? 1 : v < -1 ? -1 : v;
                  }
                }
              }
              if (cur !== f) return;
              AU.cur = {
                name: decodedClips.map((c) => c.key).join(' + '),
                buf: mixedBuf,
                bytes: null,
                mp3: false,
              };
              setBox();
              if (window.PA) {
                window.PA.dur = mixedBuf.duration;
                window.PA.t = 0;
              }
              const sndEl = $('#snd');
              if (sndEl && sndEl.textContent === 'Muted') sndEl.style.opacity = '1';
              window.PA && window.PA.restart();
              return;
            }
          }
          if (validEnts.length > 0 && P.imgs[validEnts[0].matchedKey || validEnts[0].key]) {
            const ent = validEnts[0];
            by = P.imgs[ent.matchedKey || ent.key];
            nm = ent.key;
          } else if (P.ents && P.ents.length && P.imgs[P.ents[0].key]) {
            by = P.imgs[P.ents[0].key];
            nm = P.ents[0].key;
          } else if (P.imgs) {
            for (const [k, v] of Object.entries(P.imgs)) {
              if (
                isAudioBin(v) ||
                (/audio|sound|bgm|voice|music|\.(mp3|wav|ogg|m4a|aac)$/i.test(k) &&
                  !(v && v[0] === 0x89 && v[1] === 0x50))
              ) {
                by = v;
                nm = k;
                break;
              }
            }
          }
          keep = by && by.slice();
          if (!by || by.byteLength < 16) return;
          const buf = await decodeBytes(by, false);
          if (cur !== f || !buf || !buf.length) return;
          AU.cur = { name: nm, buf, bytes: keep, mp3: isMp3(keep) };
          setBox();
          if (window.PA) {
            window.PA.dur = buf.duration;
            window.PA.t = 0;
          }
          const sndEl = $('#snd');
          if (sndEl && sndEl.textContent === 'Muted') sndEl.style.opacity = '1';
          window.PA && window.PA.restart();
          return;
        } else if (/^(mp4|mov|webm|vap|yyeva)$/.test(ext) || f.__rawBytes || (S && S.vid)) {
          // Fast-skip silent MP4/VAP/YYEVA/MOV files using MP4 box metadata without reading full video into RAM
          if (/^(mp4|mov|vap|yyeva)$/.test(ext)) {
            const metaBytes = f.__rawBytes || f.__metaBytes || (await extractMp4MetadataBoxesFromFile(f));
            f.__metaBytes = metaBytes;
            const fastMp4 = parseMp4BasicMetaFast(metaBytes);
            if (fastMp4 && !fastMp4.hasAudio) {
              return;
            }
          }
          if (cur !== f) return;
          by = f.__rawBytes ? f.__rawBytes.slice() : new Uint8Array(await f.arrayBuffer());
          let buf = null;
          if (by && by.byteLength >= 16) {
            buf = await decodeBytes(by, true);
          }
          if (!buf && S && S.vid && S.vid.src) {
            try {
              const resp = await fetch(S.vid.src);
              const blob = await resp.blob();
              const ab = await blob.arrayBuffer();
              buf = await tryDecodeBuffer(new Uint8Array(ab));
            } catch (_) {}
          }
          if (cur !== f || !buf || !buf.length) return;
          AU.cur = { name: nm, buf, bytes: null, mp3: false };
          setBox();
          const sndEl = $('#snd');
          if (sndEl && sndEl.textContent === 'Muted') {
            sndEl.style.opacity = '1';
          }
          window.PA && window.PA.restart();
          return;
        }
      } catch (e) {}
    }
    const _lz = load;
    load = async function (f) {
      stopP();
      Object.assign(AU, { cur: null, add: null, vol: 1, del: false, dirty: false, mix: null, detectPromise: null });
      window.EDIT = {};
      (window as any).__svgaAssetKeyRenamed = false;
      setBox();
      await _lz(f);
      const p = detect(f);
      AU.detectPromise = p;
      // Non-blocking audio detection so file preview appears instantaneously (<1s)
      void p.catch(() => {});
    };
  })();

  /* Block 11: WebCodecs MP4 + Preview Audio */
  (() => {
    LIBS.defs.Mp4Muxer = [
      './mp4-muxer.js',
      'https://cdn.jsdelivr.net/npm/mp4-muxer@5.2.1/build/mp4-muxer.js',
      'https://cdn.jsdelivr.net/npm/mp4-muxer@4.3.0/build/mp4-muxer.js',
    ];
    const C = () => window.__AC || (window.__AC = new (window.AudioContext || window.webkitAudioContext)());
    const PA = (window.PA = {
      on: false,
      t: 0,
      _lastT: 0,
      dur: 0,
      muted: true,
      src: null,
      g: null,
      t0: 0,
      pos() {
        return this.on ? C().currentTime - this.t0 : 0;
      },
      stop() {
        if (this.src) {
          try {
            this.src.stop();
          } catch (e) {}
          this.src = null;
        }
        this.on = false;
      },
      start(off) {
        this.stop();
        const a = window.finalAudio && window.finalAudio();
        if (!a || !a.buf || !a.buf.duration) return;
        const c = C(),
          s = c.createBufferSource(),
          g = c.createGain();
        this.dur = a.buf.duration;
        const safeOff = Math.max(0, (off || 0) % a.buf.duration);
        s.buffer = a.buf;
        const animDur = S && S.n && S.fps ? S.n / S.fps : a.buf.duration;
        const isMatchingLoop = Math.abs(a.buf.duration - animDur) < 0.45;
        s.loop = isMatchingLoop;
        if (s.loop) {
          s.loopStart = 0;
          s.loopEnd = a.buf.duration;
        }
        g.gain.value = this.muted ? 0 : a.vol;
        s.connect(g);
        g.connect(c.destination);
        s.onended = () => {
          if (this.src === s) {
            this.src = null;
            this.on = false;
          }
        };
        s.start(0, safeOff);
        this.src = s;
        this.g = g;
        this.t0 = c.currentTime - safeOff;
        this._lastT = safeOff;
        this.on = true;
        if (c.state !== 'running') c.resume().catch(() => {});
      },
      restart() {
        if (!(window.finalAudio && window.finalAudio()) || !S || S.paused) return this.stop();
        this.start(this.t || 0);
      },
      sync(t, isManualSeek = false) {
        const prevT = this._lastT || 0;
        this.t = t;
        this._lastT = t;
        if (!this.dur || C().state !== 'running' || this.muted) return;

        // If user explicitly scrubbed the timeline slider
        if (isManualSeek) {
          this.start(t);
          return;
        }

        // If audio is not currently playing, start it smoothly
        if (!this.on) {
          if (t < this.dur - 0.05) this.start(t);
          return;
        }

        // Only on actual animation loop back to frame 0 (large backwards jump)
        if (t < prevT - 1.2 && t < 0.6) {
          if (!this.src || !this.src.loop) {
            this.start(t);
          }
        }
      },
    });
    ['pointerdown', 'keydown', 'touchstart'].forEach((e) =>
      addEventListener(
        e,
        () => {
          const c = C();
          if (c.state !== 'running') c.resume().catch(() => {});
        },
        true
      )
    );
    let pumpTimer = 0;
    (function pump() {
      const convertVisible = Boolean(document.getElementById('convert')?.classList.contains('on'));
      const step = resolvePreviewLoopStep({
        convertVisible,
        documentHidden: document.hidden,
        frozen: isStageExportFrozen(window as any),
        paused: Boolean(!S || !S.vid || S.vid.paused),
      });
      if (step.shouldRender && S && S.vid) {
        if (!S.vid.paused) PA.sync(S.vid.currentTime);
        else PA.t = S.vid.currentTime;
      }
      if (step.useRaf) {
        pumpTimer = requestAnimationFrame(pump);
      } else {
        pumpTimer = window.setTimeout(pump, step.sleepMs);
      }
    })();
    void pumpTimer;
    document.getElementById('aoe')?.addEventListener('click', () => setTimeout(() => PA.restart(), 0));
    const sndBtn = $('#snd');
    if (sndBtn) {
      sndBtn.textContent = 'Muted';
      sndBtn.onclick = async function () {
        const c = C();
        if (c && c.state !== 'running') {
          try {
            await c.resume();
          } catch (_) {}
        }
        if (AU.detectPromise) {
          try {
            await AU.detectPromise;
          } catch (_) {}
        }
        const a = window.finalAudio && window.finalAudio();
        if (!a || !a.buf) {
          return toast('No audio track detected in this file');
        }
        PA.muted = !PA.muted;
        if (PA.g) {
          PA.g.gain.value = PA.muted ? 0 : a.vol;
        }
        this.textContent = PA.muted ? 'Muted' : 'Sound';
        if (!PA.muted) {
          let curTime = 0;
          if (S && S.vid) {
            curTime = S.vid.currentTime || 0;
          } else if (window.SVP && typeof window.SVP.currentFrame === 'number') {
            const fps = (S && S.fps) || 20;
            curTime = (window.SVP.currentFrame || 0) / fps;
          } else {
            curTime = PA.t || 0;
          }
          PA.start(curTime);
        } else {
          PA.stop();
        }
      };
    }
    const ppBtn = $('#pp');
    const _pp = ppBtn?.onclick;
    if (ppBtn && _pp) {
      ppBtn.onclick = function () {
        _pp.call(this);
        if (S && S.paused) PA.stop();
        else if (!PA.muted) {
          let curTime = 0;
          if (S && S.vid) curTime = S.vid.currentTime || 0;
          else if (window.SVP && typeof window.SVP.currentFrame === 'number') {
            curTime = (window.SVP.currentFrame || 0) / ((S && S.fps) || 20);
          } else curTime = PA.t || 0;
          PA.start(curTime);
        }
      };
    }
    const _lp = load;
    load = async function (f) {
      PA.stop();
      PA.t = 0;
      PA.muted = true;
      const sb = $('#snd');
      if (sb) sb.textContent = 'Muted';
      await _lp(f);
    };
    const prev2 = $('#start').onclick;
    $('#start').onclick = async () => {
      const origFmt = $('#fmt').value;
      const F = (window as any).__overrideExportFmt || origFmt;
      PA.stop();
      if (F === 'orig' && window.AU && window.AU.dirty && cur && S) {
        const k = S.meta ? S.meta.kind.toLowerCase() : cur.name.split('.').pop().toLowerCase();
        if (/^(vap|yyeva|mp4|mov|webm)$/.test(k)) {
          (window as any).__overrideExportFmt = k;
          $('#fmt').value = k;
        }
      }
      try {
        await prev2();
      } finally {
        $('#fmt').value = origFmt;
        PA.restart();
      }
    };
  })();

  /* Block 12: Reliable MP4 export, standard YYEVA metadata, portable projects (v12.0-fixed) */
  (() => {
    const te = new TextEncoder(),
      td = new TextDecoder();
    const status = (s) => {
      const el = $('#exportStatus');
      if (el) el.textContent = s;
      const batchCb = (window as any).__batchProgressCb;
      if (typeof batchCb === 'function') {
        const m = String(s || '').match(/(\d{1,3})\s*%/);
        const pct = m ? Math.min(98, Math.max(10, Number(m[1]))) : undefined;
        batchCb(pct, String(s || ''));
      }
    };
    const timed = (p, ms, label) => {
      let t;
      return Promise.race([
        p,
        new Promise((_, r) => {
          t = setTimeout(() => r(Error(label + ' timed out')), ms);
        }),
      ]).finally(() => clearTimeout(t));
    };
    async function compressed(u, decompress = false) {
      const C = decompress ? window.DecompressionStream : window.CompressionStream;
      if (C)
        return new Uint8Array(
          await new Response(new Blob([u]).stream().pipeThrough(new C('deflate'))).arrayBuffer()
        );
      await getLib('pako');
      if (!window.pako) throw Error('Zlib support is unavailable');
      return decompress ? pako.inflate(u) : pako.deflate(u);
    }
    async function readMediaMeta(u) {
      const fastMeta = baseReadMeta(u);
      if (fastMeta) return fastMeta;
      const syncMeta = detectVapYyevaSequentialSync(u);
      if (syncMeta) return syncMeta;

      let top = [];
      try {
        top = boxes(u);
      } catch (_) {}
      for (const b of top) {
        if (b.type === 'vapc' || b.type === 'yyev' || b.type === 'yyeva') {
          const slice = u.subarray(b.start + b.header, b.end);
          const kind = b.type === 'vapc' ? 'VAP' : 'YYEVA';
          const direct = metaFromAnyObject(parseJsonSlice(slice), kind);
          if (direct) return direct;
          try {
            const inflated = await compressed(slice, true);
            const fromInflated = metaFromAnyObject(parseJsonSlice(inflated), kind);
            if (fromInflated) return fromInflated;
          } catch (_) {}
        }
      }
      const begin = 'yyeffectmp4json[[',
        end = ']]yyeffectmp4json',
        i = bidx(u, begin);
      if (i >= 0) {
        const e = bidx(u, end, i + begin.length);
        if (e > i) {
          try {
            const s = td.decode(u.subarray(i + begin.length, e)).trim(),
              text = s.startsWith('{') ? s : td.decode(await compressed(unbase64(s), true));
            const m = metaFromAnyObject(parseJsonSlice(te.encode(text)), 'YYEVA');
            if (m) return m;
          } catch (_) {}
        }
      }
      return null;
    }
    afterFtyp = async function (blob, bx) {
      const u = new Uint8Array(await blob.arrayBuffer()),
        top = boxes(u),
        f = top[0];
      if (!f || f.type !== 'ftyp') throw Error('Encoder did not produce MP4');
      if (top.some((b) => b.type === 'moof')) throw Error('Fragmented MP4 cannot be repackaged as VAP');
      const cut = f.end,
        v = new DataView(u.buffer, u.byteOffset, u.byteLength);
      function walk(s, e) {
        for (const b of boxes(u, s, e)) {
          if (['moov', 'trak', 'mdia', 'minf', 'stbl'].includes(b.type)) walk(b.start + b.header, b.end);
          if (b.type !== 'stco' && b.type !== 'co64') continue;
          const p = b.start + b.header,
            step = b.type === 'co64' ? 8 : 4;
          if (p + 8 > b.end) throw Error('Incomplete chunk table');
          const n = v.getUint32(p + 4);
          if (p + 8 + n * step > b.end) throw Error('Invalid chunk table');
          for (let i = 0; i < n; i++) {
            const off = p + 8 + i * step;
            if (step === 8) {
              const old = v.getBigUint64(off);
              if (old >= BigInt(cut)) v.setBigUint64(off, old + BigInt(bx.length));
            } else {
              const old = v.getUint32(off);
              if (old >= cut) {
                if (old + bx.length > 0xffffffff) throw Error('MP4 offset overflow');
                v.setUint32(off, old + bx.length);
              }
            }
          }
        }
      }
      walk(0, u.length);
      return new Blob([u.subarray(0, cut), bx, u.subarray(cut)], { type: 'video/mp4' });
    };
    async function packageVideo(blob, format, meta) {
      if (format === 'vap') return afterFtyp(blob, box('vapc', te.encode(JSON.stringify(meta))));
      const payload = base64(await compressed(te.encode(JSON.stringify(meta))));
      return new Blob(
        [blob, box('free', te.encode('yyeffectmp4json[[' + payload + ']]yyeffectmp4json'))],
        { type: 'video/mp4' }
      );
    }
    async function seekVideo(m, t) {
      const dur = Number.isFinite(m.duration) && m.duration > 0 ? m.duration : 0;
      t = dur > 0.002 ? Math.max(0, Math.min(t, dur - 0.001)) : Math.max(0, t);
      if (!m.seeking && Math.abs(m.currentTime - t) < 0.0005 && m.readyState >= 2) return;
      await new Promise((resolve, reject) => {
        let settled = false;
        const clean = () => {
            clearTimeout(timer);
            m.removeEventListener('seeked', checkReady);
            m.removeEventListener('canplay', checkReady);
            m.removeEventListener('loadeddata', checkReady);
            m.removeEventListener('error', fail);
          },
          finish = () => {
            if (settled) return;
            settled = true;
            clean();
            resolve();
          },
          checkReady = () => {
            if (!m.seeking && m.readyState >= 2) finish();
          },
          fail = () => {
            if (settled) return;
            settled = true;
            clean();
            reject(Error('Video frame decode failed'));
          },
          timer = setTimeout(() => {
            finish();
          }, 5000);
        m.addEventListener('seeked', checkReady);
        m.addEventListener('canplay', checkReady);
        m.addEventListener('loadeddata', checkReady);
        m.addEventListener('error', fail);
        try {
          m.currentTime = t;
          if (!m.seeking && m.readyState >= 2 && Math.abs(m.currentTime - t) < 0.001) {
            finish();
          }
        } catch (e) {
          clean();
          reject(e);
        }
      });
    }
    function ensureAlphaPreviewCanvas(source, m) {
      let cv = source._alphaCanvas;
      const [cw, ch] = getHiResCanvasDims(source.w, source.h);
      if (!cv || !cv.isConnected) {
        cv = mk(cw, ch);
        cv.dataset.vapAlphaPreview = '1';
        cv.style.background = 'transparent';
        const bgMeta2 = (window as any).__getGiftBg?.();
        if (bgMeta2) (window as any).__applyGiftBg?.(bgMeta2.val, bgMeta2.type === 'image');
        source._alphaCanvas = cv;
        $('#view').appendChild(cv);
        const x = cv.getContext('2d');
        let lastPaintTime = -1;
        (function paint() {
          if (source !== S || !cv.isConnected) return;
          const isConvertVisible = Boolean(document.getElementById('convert')?.classList.contains('on'));
          const step = resolvePreviewLoopStep({
            convertVisible: isConvertVisible,
            documentHidden: document.hidden,
            frozen: isStageExportFrozen(window as any),
            paused: m.paused,
          });
          const needsDraw = !m.paused || m.currentTime !== lastPaintTime || source._vapPreviewDirty;
          if (step.shouldRender && m.readyState >= 2 && source.meta && needsDraw && x) {
            lastPaintTime = m.currentTime;
            source._vapPreviewDirty = false;
            x.clearRect(0, 0, cv.width, cv.height);
            vapDraw(x, cv.width, cv.height, m, source.meta);
          }
          if (step.useRaf) {
            requestAnimationFrame(paint);
          } else {
            window.setTimeout(paint, step.sleepMs);
          }
        })();
      } else if (cv.width !== cw || cv.height !== ch) {
        cv.width = cw;
        cv.height = ch;
      }
      cv.dataset.vapAlphaPreview = '1';
      cv.style.display = '';
      m.dataset.vapSourceVideo = '1';
      m.style.cssText =
        'position:absolute;inset:0;width:100%;height:100%;opacity:0.01;pointer-events:none;z-index:1;object-fit:fill;visibility:visible';
      if (!isStageExportFrozen(window as any) && m.readyState >= 2 && source.meta) {
        const cx = cv.getContext('2d');
        if (cx) {
          source._vapPreviewDirty = false;
          cx.clearRect(0, 0, cv.width, cv.height);
          vapDraw(cx, cv.width, cv.height, m, source.meta);
        }
      }
    }
    function getEffectiveMaskSlots(source: any): CustomEditableVapSlot[] {
      if (!source) return [];
      const baseSlots: any[] = Array.isArray(source?.meta?.dynamicSlots) ? source.meta.dynamicSlots : [];
      const customSlots: any[] = Array.isArray(source?._customVapSlots) ? source._customVapSlots : [];
      const deletedIds: Set<string> = source?._deletedSlotIds instanceof Set ? source._deletedSlotIds : new Set();
      const overrides: Record<string, any> = source?._slotGeometryOverrides || {};

      const merged: CustomEditableVapSlot[] = [];
      let fallbackIdx = 0;
      for (const sl of [...baseSlots, ...customSlots]) {
        if (!sl || deletedIds.has(String(sl.srcId))) continue;
        const ov = overrides[sl.srcId];
        const baseZ = Number.isFinite(Number(sl.z)) ? Number(sl.z) : fallbackIdx;
        fallbackIdx++;
        if (ov) {
          const resolvedZ = ov.z !== undefined && Number.isFinite(Number(ov.z)) ? Number(ov.z) : baseZ;
          const resolvedBand = resolveMaskDepthBand({ z: resolvedZ, zLayer: ov.zLayer ?? sl.zLayer });
          merged.push({
            ...sl,
            ...ov,
            z: resolvedZ,
            zLayer: resolvedBand,
            defaultFrame: Array.isArray(ov.defaultFrame) ? ov.defaultFrame : sl.defaultFrame,
            w: Number(ov.w || ov.defaultFrame?.[2] || sl.w),
            h: Number(ov.h || ov.defaultFrame?.[3] || sl.h),
            isTextSlot: (ov.srcType || sl.srcType) === 'txt',
            labelAr: (ov.srcType || sl.srcType) === 'txt' ? `قناع الاسم (${ov.srcTag || sl.srcTag})` : `قناع الصورة (${ov.srcTag || sl.srcTag})`,
            labelEn: (ov.srcType || sl.srcType) === 'txt' ? `Name Mask (${ov.srcTag || sl.srcTag})` : `Image Mask (${ov.srcTag || sl.srcTag})`,
          });
        } else {
          const resolvedBand = resolveMaskDepthBand({ z: baseZ, zLayer: sl.zLayer });
          merged.push({ ...sl, z: baseZ, zLayer: resolvedBand });
        }
      }
      return sortSlotsByZ(merged);
    }

    function anySlotHasAnimatedMotion(source: any): boolean {
      if (!source) return false;
      return getEffectiveMaskSlots(source).some((sl: any) =>
        hasAnimatedMotion(sl?.motionTransform as ProjectLayerTransform | undefined)
      );
    }
    (window as any).__anySlotHasAnimatedMotion = anySlotHasAnimatedMotion;

    function resolveEffectivePlacementsForSource(source: any, meta: any, frameIdx: number) {
      const baseList = meta ? resolveDynamicFramePlacements(meta, frameIdx) : [];
      const deletedIds: Set<string> = source?._deletedSlotIds instanceof Set ? source._deletedSlotIds : new Set();
      const overrides: Record<string, any> = source?._slotGeometryOverrides || {};
      const customSlots: any[] = Array.isArray(source?._customVapSlots) ? source._customVapSlots : [];
      return resolveMaskPlacementWithOverrides({
        basePlacements: baseList,
        overrides,
        customSlots,
        deletedIds,
      });
    }

    function buildMaskCanvasFromPresetOrSource(
      slot: CustomEditableVapSlot,
      source: any,
      videoEl: HTMLVideoElement | null,
      srcMFrame: [number, number, number, number] | null | undefined,
      w: number,
      h: number
    ): HTMLCanvasElement {
      const safeW = Math.max(2, Math.round(w));
      const safeH = Math.max(2, Math.round(h));
      const c = mk(safeW, safeH);
      const x = c.getContext('2d', { willReadFrequently: true })!;
      x.fillStyle = '#000';
      x.fillRect(0, 0, safeW, safeH);

      const customCanvas = source?._customMaskCanvases?.[slot.srcId] as HTMLCanvasElement | undefined;
      if (customCanvas && customCanvas.width > 0 && customCanvas.height > 0) {
        x.imageSmoothingEnabled = true;
        x.imageSmoothingQuality = 'high';
        x.drawImage(customCanvas, 0, 0, safeW, safeH);
        return c;
      }

      const validSrcM = isValidExternalMFrame(srcMFrame, source?.meta?.c, source?.meta?.videoW, source?.meta?.videoH);
      if (
        !slot.isCustomAdded &&
        !slot.hasCustomShape &&
        validSrcM &&
        videoEl &&
        videoEl.readyState >= 2 &&
        srcMFrame
      ) {
        x.imageSmoothingEnabled = true;
        x.imageSmoothingQuality = 'high';
        x.drawImage(videoEl, srcMFrame[0], srcMFrame[1], srcMFrame[2], srcMFrame[3], 0, 0, safeW, safeH);
        return c;
      }

      const preset: Exclude<VapMaskShapePreset, 'customImage'> =
        slot.shapePreset && slot.shapePreset !== 'customImage'
          ? slot.shapePreset
          : slot.isTextSlot
            ? 'roundedRect'
            : 'circle';
      const rgba = buildPresetWhiteMaskRgba(preset, safeW, safeH);
      x.putImageData(new ImageData(new Uint8ClampedArray(rgba), safeW, safeH), 0, 0);
      return c;
    }

    function drawSlotMaskToCtx(
      slot: CustomEditableVapSlot,
      source: any,
      videoEl: HTMLVideoElement | null,
      srcMFrame: [number, number, number, number] | null | undefined,
      targetCtx: CanvasRenderingContext2D,
      dw: number,
      dh: number
    ) {
      const customCanvas = source?._customMaskCanvases?.[slot.srcId] as HTMLCanvasElement | undefined;
      if (customCanvas) {
        targetCtx.drawImage(customCanvas, 0, 0, dw, dh);
        return;
      }
      const validSrcM = isValidExternalMFrame(srcMFrame, source?.meta?.c, source?.meta?.videoW, source?.meta?.videoH);
      if (!slot.isCustomAdded && !slot.hasCustomShape && validSrcM && videoEl && videoEl.readyState >= 2 && srcMFrame) {
        targetCtx.drawImage(videoEl, srcMFrame[0], srcMFrame[1], srcMFrame[2], srcMFrame[3], 0, 0, dw, dh);
        return;
      }
      const presetCanvas = buildMaskCanvasFromPresetOrSource(slot, source, null, null, dw, dh);
      targetCtx.drawImage(presetCanvas, 0, 0, dw, dh);
    }

    async function convertUploadedMaskFileToWhiteOnBlack(file: File): Promise<{
      canvas: HTMLCanvasElement;
      dataUrl: string;
      w: number;
      h: number;
    } | null> {
      const objUrl = URL.createObjectURL(file);
      try {
        const im = await imgOf(objUrl);
        if (!im) return null;
        const mw = Math.max(8, Math.min(1024, im.naturalWidth || 160));
        const mh = Math.max(8, Math.min(1024, im.naturalHeight || 160));
        const c = mk(mw, mh);
        const x = c.getContext('2d', { willReadFrequently: true })!;
        x.clearRect(0, 0, mw, mh);
        x.drawImage(im, 0, 0, mw, mh);
        const raw = x.getImageData(0, 0, mw, mh);
        const bw = rgbaToWhiteOnBlackMaskBuffer(raw.data, mw, mh);
        x.putImageData(new ImageData(new Uint8ClampedArray(bw), mw, mh), 0, 0);
        return { canvas: c, dataUrl: c.toDataURL('image/png'), w: mw, h: mh };
      } finally {
        URL.revokeObjectURL(objUrl);
      }
    }

    (window as any).__getEffectiveVapSlots = getEffectiveMaskSlots;
    (window as any).__getEffectiveVapSlotsAndPlacements = (source: any, meta: any, _m: any) => ({
      slots: getEffectiveMaskSlots(source),
      placements: (frameIdx: number) => resolveEffectivePlacementsForSource(source, meta, frameIdx),
    });
    (window as any).__drawSlotMaskToCtx = drawSlotMaskToCtx;
    (window as any).__getVapSlotPreviewUrl = (source: any, slot: any) =>
      buildVapMaskSilhouetteDataUrl(source?.vid, slot, source);

    function buildVapMaskSilhouetteDataUrl(m: HTMLVideoElement | null | undefined, slot: any, source?: any): string {
      const w = Math.max(1, Number(slot.w) || 100);
      const h = Math.max(1, Number(slot.h) || 100);
      const c = mk(w, h);
      const x = c.getContext('2d', { willReadFrequently: true })!;
      const mf = slot.defaultMFrame;
      const customCanvas = source?._customMaskCanvases?.[slot.srcId];
      const tint: [number, number, number] = slot.isTextSlot ? [56, 189, 248] : [192, 132, 252];
      const validSrcM = isValidExternalMFrame(mf, source?.meta?.c, source?.meta?.videoW, source?.meta?.videoH);

      if (customCanvas) {
        x.drawImage(customCanvas, 0, 0, w, h);
        const raw = x.getImageData(0, 0, w, h);
        const rgba = extractMaskPreviewRgba(raw.data, w, h, tint);
        x.putImageData(new ImageData(rgba, w, h), 0, 0);
      } else if (!slot.isCustomAdded && !slot.hasCustomShape && validSrcM && m && m.readyState >= 2) {
        try {
          x.drawImage(m, mf[0], mf[1], mf[2], mf[3], 0, 0, w, h);
          const raw = x.getImageData(0, 0, w, h);
          const rgba = extractMaskPreviewRgba(raw.data, w, h, tint);
          x.putImageData(new ImageData(rgba, w, h), 0, 0);
        } catch (_) {}
      } else {
        const preset: Exclude<VapMaskShapePreset, 'customImage'> =
          slot.shapePreset && slot.shapePreset !== 'customImage'
            ? slot.shapePreset
            : slot.isTextSlot
              ? 'roundedRect'
              : 'circle';
        const bw = buildPresetWhiteMaskRgba(preset, w, h);
        const rgba = extractMaskPreviewRgba(bw, w, h, tint);
        x.putImageData(new ImageData(rgba, w, h), 0, 0);
      }
      // Draw subtle label inside silhouette preview so user recognizes the mask slot
      x.save();
      x.strokeStyle = slot.isTextSlot ? 'rgba(56, 189, 248, 0.85)' : 'rgba(192, 132, 252, 0.85)';
      x.lineWidth = 2;
      x.strokeRect(1, 1, Math.max(1, w - 2), Math.max(1, h - 2));
      const fsz = Math.max(10, Math.min(18, Math.round(Math.min(w, h) * 0.24)));
      x.font = `bold ${fsz}px system-ui, sans-serif`;
      x.fillStyle = '#ffffff';
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      x.shadowColor = 'rgba(0,0,0,0.85)';
      x.shadowBlur = 4;
      x.fillText(slot.isTextSlot ? `نص: ${slot.srcTag}` : `صورة: ${slot.srcTag}`, w / 2, h / 2);
      x.restore();
      return c.toDataURL('image/png');
    }

    function renderTextSlotCanvas(slot: any, text: string, color: string, fontSize?: number, bgColor?: string): HTMLCanvasElement {
      const w = Math.max(1, Number(slot.w) || 234);
      const h = Math.max(1, Number(slot.h) || 54);
      const c = mk(w, h);
      const x = c.getContext('2d')!;
      x.clearRect(0, 0, w, h);
      if (bgColor && bgColor !== 'transparent') {
        x.fillStyle = bgColor;
        x.fillRect(0, 0, w, h);
      }
      const fsz = fontSize || Math.max(14, Math.round(h * 0.5));
      x.font = `bold ${fsz}px "Cairo", "Tajawal", system-ui, -apple-system, sans-serif`;
      x.fillStyle = color || slot.color || '#ffffff';
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      x.fillText(text, w / 2, h / 2);
      return c;
    }

    (window as any).__buildSlotMaskCanvas = buildMaskCanvasFromPresetOrSource;

    function renderMaskOverlaySlotsIntoCtx(
      x: CanvasRenderingContext2D,
      W: number,
      H: number,
      source: any,
      includeGuides: boolean,
      includeReplacedContent: boolean,
      passFilter: 'all' | 'below' | 'above' | MaskDepthBand = 'all'
    ) {
      const slots = getEffectiveMaskSlots(source);
      if (!slots.length) return;
      const baseW = Math.max(1, source.w || W);
      const baseH = Math.max(1, source.h || H);
      const sx = W / baseW;
      const sy = H / baseH;
      const replacements = source?._vapSlotReplacements || {};
      const selId = String((window as any).__selectedVapMaskId || '');

      const stForMasks: ProjectComposerState | undefined = (window as any).__projectComposerState;
      const rawPTrans = stForMasks?.primaryTransform || DEFAULT_LAYER_TRANSFORM;
      const { frame: activeFrame, totalFrames: activeTotal } = getActiveComposerPlaybackFrame();
      const primaryAtFrame = interpolateTransformAtFrame(rawPTrans, activeFrame, activeTotal, baseW, baseH);
      const activePlacements =
        source.meta && Array.isArray(source.meta.dynamicFrames) && source.meta.dynamicFrames.length > 0
          ? resolveEffectivePlacementsForSource(source, source.meta, activeFrame)
          : null;

      for (const slot of slots) {
        const band = resolveMaskDepthBand(slot);
        if (passFilter === 'below' && band !== 'belowOverlays' && band !== 'behindPrimary') continue;
        if (passFilter === 'above' && band !== 'abovePrimary' && band !== 'aboveOverlays') continue;
        if (
          passFilter !== 'all' &&
          passFilter !== 'below' &&
          passFilter !== 'above' &&
          band !== passFilter
        ) {
          continue;
        }

        const resolvedSlotFrame = resolveActiveMaskSlotDrawFrame(slot, activePlacements);
        const f = resolvedSlotFrame.frame;
        const dx = Math.round(f[0] * sx);
        const dy = Math.round(f[1] * sy);
        const dw = Math.max(2, Math.round(f[2] * sx));
        const dh = Math.max(2, Math.round(f[3] * sy));
        const rep = replacements[slot.srcId];
        const isSel = selId === String(slot.srcId);
        const fillRgb = parseHexColorRgb((slot as any).fillColor);

        const effMaskT = resolveLinkedTransformAtFrame(
          (slot as any).motionTransform as ProjectLayerTransform | undefined,
          rawPTrans,
          primaryAtFrame,
          activeFrame,
          activeTotal,
          baseW,
          baseH
        );
        const maskAlpha = Math.max(0, Math.min(1, (Number(effMaskT.opacity ?? 100) || 0) / 100));
        const isMaskVisibleAtFrame = effMaskT.visible !== false && maskAlpha > 0.001;
        const offX = (Number(effMaskT.offsetX) || 0) * sx;
        const offY = (Number(effMaskT.offsetY) || 0) * sy;
        const mScale = Math.max(0.05, Math.min(5, (Number(effMaskT.scale ?? 100) || 100) / 100));
        const mRot = ((Number(effMaskT.rotation) || 0) * Math.PI) / 180;
        const mFlipX = effMaskT.flipH ? -1 : 1;
        const mFlipY = effMaskT.flipV ? -1 : 1;

        const drawSlotCanvasWithMotion = (srcCanvas: HTMLCanvasElement) => {
          const isIdentity =
            Math.abs(offX) < 0.01 &&
            Math.abs(offY) < 0.01 &&
            Math.abs(mScale - 1) < 0.001 &&
            Math.abs(mRot) < 0.0001 &&
            mFlipX === 1 &&
            mFlipY === 1 &&
            maskAlpha > 0.999;
          if (isIdentity) {
            x.drawImage(srcCanvas, dx, dy, dw, dh);
            return;
          }
          x.save();
          x.globalAlpha *= maskAlpha;
          x.translate(dx + dw / 2 + offX, dy + dh / 2 + offY);
          if (Math.abs(mRot) > 0.0001) x.rotate(mRot);
          if (mScale !== 1 || mFlipX !== 1 || mFlipY !== 1) x.scale(mScale * mFlipX, mScale * mFlipY);
          x.drawImage(srcCanvas, -dw / 2, -dh / 2, dw, dh);
          x.restore();
        };

        if (isMaskVisibleAtFrame && includeReplacedContent && rep && rep.active && !rep.hidden && rep.source) {
          const lc = mk(dw, dh);
          const lx = lc.getContext('2d', { willReadFrequently: true })!;
          const srcEl = rep.source;
          const srcW = Number(srcEl.naturalWidth || srcEl.width || dw) || dw;
          const srcH = Number(srcEl.naturalHeight || srcEl.height || dh) || dh;
          const rect = computeSlotFitDrawRect(
            srcW,
            srcH,
            dw,
            dh,
            rep.fitMode || slot.fitType || 'fitXY',
            Number(rep.scale) > 0 ? Number(rep.scale) : 1,
            Number(rep.offsetX) || 0,
            Number(rep.offsetY) || 0
          );
          lx.imageSmoothingEnabled = true;
          lx.imageSmoothingQuality = 'high';
          lx.drawImage(srcEl, rect.dx, rect.dy, rect.dw, rect.dh);

          if (rep.useMask !== false) {
            const mc = buildMaskCanvasFromPresetOrSource(slot, source, source.vid, slot.defaultMFrame, dw, dh);
            const mCtx = mc.getContext('2d', { willReadFrequently: true })!;
            const layerData = lx.getImageData(0, 0, dw, dh);
            const maskData = mCtx.getImageData(0, 0, dw, dh);
            applyLuminanceMaskToRgba(layerData.data, maskData.data, dw, dh);
            lx.putImageData(layerData, 0, 0);
          }
          if (effMaskT.shine?.enabled) {
            applyLayerShineToCanvasCtx(lx, dw, dh, activeFrame, activeTotal, effMaskT.shine);
          }
          drawSlotCanvasWithMotion(lc);
        } else if (isMaskVisibleAtFrame && includeReplacedContent && fillRgb) {
          const mc = buildMaskCanvasFromPresetOrSource(slot, source, source.vid, slot.defaultMFrame, dw, dh);
          const mCtx = mc.getContext('2d', { willReadFrequently: true })!;
          const maskData = mCtx.getImageData(0, 0, dw, dh);
          const coloredRgba = extractMaskPreviewRgba(maskData.data, dw, dh, fillRgb);
          mCtx.putImageData(new ImageData(coloredRgba, dw, dh), 0, 0);
          if (effMaskT.shine?.enabled) {
            applyLayerShineToCanvasCtx(mCtx, dw, dh, activeFrame, activeTotal, effMaskT.shine);
          }
          drawSlotCanvasWithMotion(mc);
        }

        if (includeGuides) {
          const cxGuide = dx + dw / 2 + offX;
          const cyGuide = dy + dh / 2 + offY;
          x.save();
          if (!isMaskVisibleAtFrame) x.globalAlpha = 0.35;
          x.save();
          x.translate(cxGuide, cyGuide);
          if (Math.abs(mRot) > 0.0001) x.rotate(mRot);
          if (Math.abs(mScale - 1) > 0.001) x.scale(mScale, mScale);
          x.strokeStyle = isSel ? '#fbbf24' : slot.isTextSlot ? '#38bdf8' : '#c084fc';
          x.lineWidth = Math.max(isSel ? 3 : 2, Math.round(W / (isSel ? 180 : 240))) / mScale;
          x.setLineDash(isSel && isMaskVisibleAtFrame ? [] : [6, 4]);
          x.strokeRect(-dw / 2 + 1, -dh / 2 + 1, Math.max(2, dw - 2), Math.max(2, dh - 2));
          x.setLineDash([]);
          if (isSel) {
            const cr = Math.max(5, Math.min(11, Math.round(Math.min(dw, dh) * 0.1))) / mScale;
            x.beginPath();
            x.moveTo(-cr, 0);
            x.lineTo(cr, 0);
            x.moveTo(0, -cr);
            x.lineTo(0, cr);
            x.stroke();
          }

          // Bottom-right corner resize handle
          const hs = Math.max(8, Math.min(14, Math.round(W / 32))) / mScale;
          x.fillStyle = isSel ? '#fbbf24' : '#ffffff';
          x.strokeStyle = slot.isTextSlot ? '#0284c7' : '#7e22ce';
          x.lineWidth = 2 / mScale;
          x.fillRect(dw / 2 - hs, dh / 2 - hs, hs, hs);
          x.strokeRect(dw / 2 - hs, dh / 2 - hs, hs, hs);
          x.restore();

          const label = `${slot.srcTag}`;
          const fontSize = Math.max(10, Math.min(16, Math.round(W / 34)));
          x.font = `bold ${fontSize}px system-ui, sans-serif`;
          const tw = x.measureText(label).width + 10;
          const th = fontSize + 5;
          const bx = Math.max(0, Math.min(W - tw, cxGuide - (dw * mScale) / 2));
          const by = Math.max(0, cyGuide - (dh * mScale) / 2 - th - 2);
          x.fillStyle = isSel
            ? 'rgba(217, 119, 6, 0.95)'
            : slot.isTextSlot
              ? 'rgba(2, 132, 199, 0.92)'
              : 'rgba(126, 34, 206, 0.92)';
          x.fillRect(bx, by, tw, th);
          x.fillStyle = '#fff';
          x.textBaseline = 'middle';
          x.fillText(label, bx + 5, by + th / 2);
          x.restore();
        }
      }
    }

    function syncNonVapMaskStageOverlay(source: any) {
      if (isStageExportFrozen(window as any)) return;
      const viewEl = document.getElementById('view');
      const ids = [
        'vapDynamicMaskBelowAll',
        'vapDynamicMaskUnderlay',
        'vapDynamicMaskOverlay',
        'vapDynamicMaskAboveAll',
        'vapDynamicMaskGuides',
      ];
      if (!viewEl || !source || source.meta) {
        if (!source || !viewEl) {
          ids.forEach((id) => document.getElementById(id)?.remove());
        }
        return;
      }
      const slots = getEffectiveMaskSlots(source);
      const isExporting = Boolean((window as any).__vapExportingFrames || window.__busy);
      const showGuides = !isExporting && Boolean((window as any).__vapShowMaskGuides);
      const hasRep = Object.values(source._vapSlotReplacements || {}).some((r: any) => r && r.active && !r.hidden);
      const hasColoredFill = slots.some((sl: any) => Boolean(parseHexColorRgb((sl as any).fillColor)));
      const hasMotion = anySlotHasAnimatedMotion(source);
      if (!slots.length || (!showGuides && !hasRep && !hasColoredFill && !hasMotion)) {
        ids.forEach((id) => {
          const el = document.getElementById(id);
          if (el) el.style.display = 'none';
        });
        return;
      }
      const [rawTargetW, rawTargetH] = getTargetOutputDims();
      const W = Math.max(2, Math.round(rawTargetW || source.w || 300));
      const H = Math.max(2, Math.round(rawTargetH || source.h || 300));

      const ensureLayerCanvas = (id: string, zIndex: string, visible: boolean) => {
        let cv = document.getElementById(id) as HTMLCanvasElement | null;
        if (!visible) {
          if (cv) cv.style.display = 'none';
          return null;
        }
        if (!cv) {
          cv = document.createElement('canvas');
          cv.id = id;
          viewEl.appendChild(cv);
        }
        cv.style.display = 'block';
        cv.style.position = 'absolute';
        cv.style.inset = '0';
        cv.style.left = '0px';
        cv.style.top = '0px';
        cv.style.width = '100%';
        cv.style.height = '100%';
        cv.style.transform = 'none';
        cv.style.zIndex = zIndex;
        cv.style.pointerEvents = 'none';
        cv.style.background = 'transparent';
        if (cv.width !== W || cv.height !== H) {
          cv.width = W;
          cv.height = H;
        }
        return cv;
      };

      const renderBand = (id: string, zIndex: string, band: MaskDepthBand) => {
        const active = slots.some((s) => resolveMaskDepthBand(s) === band);
        const cv = ensureLayerCanvas(id, zIndex, active);
        if (cv) {
          const cx = cv.getContext('2d');
          if (cx) {
            cx.clearRect(0, 0, W, H);
            renderMaskOverlaySlotsIntoCtx(cx, W, H, source, false, true, band);
          }
        }
      };

      // Exact 9-tier z-stack:
      // 1: belowOverlays | 2: composer underlay | 3: behindPrimary | 4: primary
      // 5: abovePrimary  | 6: composer overlay  | 7: aboveOverlays | 8: watermark | 9: guides
      renderBand('vapDynamicMaskBelowAll', '1', 'belowOverlays');
      renderBand('vapDynamicMaskUnderlay', '3', 'behindPrimary');
      renderBand('vapDynamicMaskOverlay', '5', 'abovePrimary');
      renderBand('vapDynamicMaskAboveAll', '7', 'aboveOverlays');

      const guidesCv = ensureLayerCanvas('vapDynamicMaskGuides', '9', showGuides && slots.length > 0);
      if (guidesCv) {
        const gx = guidesCv.getContext('2d');
        if (gx) {
          gx.clearRect(0, 0, W, H);
          renderMaskOverlaySlotsIntoCtx(gx, W, H, source, true, false, 'all');
        }
      }
      syncPreviewSize();
    }
    (window as any).__syncNonVapMaskStageOverlay = syncNonVapMaskStageOverlay;

    function repaintVapStageNow(source: any) {
      if (!source || isStageExportFrozen(window as any)) return;
      if (source?.vid && source?._alphaCanvas && source?.meta) {
        const x = source._alphaCanvas.getContext('2d');
        if (x) {
          x.clearRect(0, 0, source._alphaCanvas.width, source._alphaCanvas.height);
          vapDraw(x, source._alphaCanvas.width, source._alphaCanvas.height, source.vid, source.meta);
        }
      } else {
        syncNonVapMaskStageOverlay(source);
      }
    }
    (window as any).__repaintVapStageNow = repaintVapStageNow;

    function updateInfoDynamicMasksSummary(source: any) {
      const slots = getEffectiveMaskSlots(source);
      const detectedFrames: VapDetectedEmbeddedFrame[] = source?._detectedEmbeddedFrames || [];
      const infoBox = document.getElementById('info');
      if (!infoBox) return;
      const existingLine = infoBox.querySelector('[data-dynamic-masks-info="1"]');
      if (existingLine) existingLine.remove();
      const existingFramesLine = infoBox.querySelector('[data-embedded-frames-info="1"]');
      if (existingFramesLine) existingFramesLine.remove();
      if (slots.length > 0) {
        const div = document.createElement('div');
        div.setAttribute('data-dynamic-masks-info', '1');
        const label = slots
          .map((s) => `${s.srcTag} (${s.isTextSlot ? 'Text' : 'Image'} ${s.w}×${s.h})`)
          .join(' + ');
        div.innerHTML = `<b>Dynamic Masks:</b> ${label}`;
        infoBox.appendChild(div);
      }
      if (detectedFrames.length > 0) {
        const div = document.createElement('div');
        div.setAttribute('data-embedded-frames-info', '1');
        const label = detectedFrames
          .map((df) => `${df.labelAr} (${df.frame[2]}×${df.frame[3]})`)
          .join(' + ');
        div.innerHTML = `<b>Video Frames:</b> ${label}`;
        infoBox.appendChild(div);
      }
    }

    function buildVapMasksSnapshotObj(source: any) {
      const slots = source ? getEffectiveMaskSlots(source) : [];
      const dummies = Array.isArray(source?._detectedDummyMasks)
        ? source._detectedDummyMasks.map((dm: VapDetectedDummyMask) => ({
            id: dm.id,
            kind: dm.kind,
            labelAr: dm.labelAr,
            frame: dm.frame,
            fillRgb: dm.fillRgb,
            thumbUrl: source?._detectedDummyThumbs?.[dm.id] || '',
          }))
        : [];
      return {
        hasSource: Boolean(source),
        isVapVideo: Boolean(source?.meta),
        baseW: Math.max(1, source?.w || 300),
        baseH: Math.max(1, source?.h || 300),
        slots,
        detectedDummies: dummies,
        silhouettes: source?._vapOrigSilhouettes || {},
        bakeReplacedSlots: source?._bakeReplacedSlots !== false,
        selectedSrcId: (window as any).__selectedVapMaskId || null,
        guidesEnabled: Boolean((window as any).__vapShowMaskGuides),
        replacements: source?._vapSlotReplacements || {},
      };
    }

    const sessionMaskVault: SessionMaskVaultState =
      ((window as any).__sessionMaskVault as SessionMaskVaultState) || createEmptySessionMaskVault();
    (window as any).__sessionMaskVault = sessionMaskVault;
    let isRehydratingSessionMasks = false;

    function saveSessionMasksFromSource(source: any) {
      if (!source || isRehydratingSessionMasks) return;
      if (source._bakeReplacedSlots !== undefined) {
        sessionMaskVault.bakeReplacedSlots = source._bakeReplacedSlots !== false;
      }
      if (source._preserveMasksOnExport !== undefined) {
        sessionMaskVault.preserveMasksOnExport = source._preserveMasksOnExport !== false;
      }
      sessionMaskVault.guidesEnabled = Boolean((window as any).__vapShowMaskGuides);

      const customSlots: CustomEditableVapSlot[] = Array.isArray(source._customVapSlots)
        ? source._customVapSlots
        : [];
      const customIds = new Set(customSlots.map((c) => String(c.srcId)));
      const deletedIds: Set<string> =
        source._deletedSlotIds instanceof Set ? source._deletedSlotIds : new Set();

      const nextCustom: CustomEditableVapSlot[] = [];
      const nextEditedNative: Record<string, SessionEditedSlotSnapshot> = {
        ...(sessionMaskVault.editedNativeSlotsByTag || {}),
      };
      const nextReplacements: Record<string, PersistedSlotReplacementData> = {};
      const nextCustomUrls: Record<string, string> = {};
      const nextOverrides: Record<string, Record<string, any>> = {};

      const toPlainReplacement = (rawRep: any): PersistedSlotReplacementData | undefined => {
        if (!rawRep) return undefined;
        const out: PersistedSlotReplacementData = {};
        if (rawRep.active !== undefined) out.active = Boolean(rawRep.active);
        if (rawRep.hidden !== undefined) out.hidden = Boolean(rawRep.hidden);
        if (rawRep.customImg !== undefined) out.customImg = Boolean(rawRep.customImg);
        if (rawRep.dataUrl) out.dataUrl = String(rawRep.dataUrl);
        if (rawRep.text) out.text = String(rawRep.text);
        if (rawRep.textColor) out.textColor = String(rawRep.textColor);
        if (rawRep.fitMode) out.fitMode = String(rawRep.fitMode);
        if (rawRep.useMask !== undefined) out.useMask = rawRep.useMask !== false;
        if (rawRep.scale !== undefined) out.scale = Number(rawRep.scale);
        if (rawRep.offsetX !== undefined) out.offsetX = Number(rawRep.offsetX);
        if (rawRep.offsetY !== undefined) out.offsetY = Number(rawRep.offsetY);
        return out;
      };

      const allEff = getEffectiveMaskSlots(source);
      for (const sl of allEff) {
        const sid = String(sl.srcId);
        if (deletedIds.has(sid)) continue;
        const rep = toPlainReplacement(source._vapSlotReplacements?.[sid]);
        const customUrl = source._customMaskDataUrls?.[sid];
        const rawOv = source._slotGeometryOverrides?.[sid]
          ? { ...source._slotGeometryOverrides[sid] }
          : undefined;

        if (customIds.has(sid) || sl.isCustomAdded) {
          const origCs = customSlots.find((c) => String(c.srcId) === sid) || sl;
          nextCustom.push({ ...origCs, isCustomAdded: true });
          if (rep) nextReplacements[sid] = rep;
          if (customUrl) nextCustomUrls[sid] = String(customUrl);
          if (rawOv) nextOverrides[sid] = rawOv;
        } else {
          // Only persist native slots that the user explicitly customized
          const isModified = Boolean(
            (rep && (rep.active || rep.text || rep.fitMode || rep.useMask === false)) ||
              customUrl ||
              (rawOv &&
                (rawOv.hasCustomFrame ||
                  rawOv.hasCustomShape ||
                  rawOv.fillColor ||
                  rawOv.zLayer !== undefined ||
                  rawOv.z !== undefined ||
                  rawOv.srcTag ||
                  hasAnimatedMotion(rawOv.motionTransform as ProjectLayerTransform | undefined)))
          );
          if (isModified) {
            const tagKey = String(sl.srcTag || sid).trim().toLowerCase();
            nextEditedNative[tagKey] = {
              slot: { ...sl },
              replacement: rep,
              geometryOverride: rawOv,
              customMaskDataUrl: customUrl ? String(customUrl) : undefined,
            };
          }
        }
      }

      sessionMaskVault.customSlots = nextCustom;
      sessionMaskVault.editedNativeSlotsByTag = nextEditedNative;
      sessionMaskVault.replacements = nextReplacements;
      sessionMaskVault.customMaskDataUrls = nextCustomUrls;
      sessionMaskVault.slotGeometryOverrides = nextOverrides;
    }

    function removeSlotFromSessionVault(srcId: string, srcTag?: string, photoOnly = false) {
      const sid = String(srcId);
      const tagKey = srcTag ? String(srcTag).trim().toLowerCase() : '';
      if (photoOnly) {
        if (sessionMaskVault.replacements) delete sessionMaskVault.replacements[sid];
        if (tagKey && sessionMaskVault.editedNativeSlotsByTag?.[tagKey]) {
          delete sessionMaskVault.editedNativeSlotsByTag[tagKey].replacement;
        }
        return;
      }
      sessionMaskVault.customSlots = (sessionMaskVault.customSlots || []).filter(
        (s) => String(s.srcId) !== sid
      );
      if (sessionMaskVault.replacements) delete sessionMaskVault.replacements[sid];
      if (sessionMaskVault.customMaskDataUrls) delete sessionMaskVault.customMaskDataUrls[sid];
      if (sessionMaskVault.slotGeometryOverrides) delete sessionMaskVault.slotGeometryOverrides[sid];
      if (tagKey && sessionMaskVault.editedNativeSlotsByTag) {
        delete sessionMaskVault.editedNativeSlotsByTag[tagKey];
      }
      for (const k of Object.keys(sessionMaskVault.editedNativeSlotsByTag || {})) {
        if (String(sessionMaskVault.editedNativeSlotsByTag[k]?.slot?.srcId) === sid) {
          delete sessionMaskVault.editedNativeSlotsByTag[k];
        }
      }
    }

    async function rehydrateSessionMasksOnSource(source: any) {
      if (!source) return;
      const nativeSlots: any[] = Array.isArray(source?.meta?.dynamicSlots)
        ? source.meta.dynamicSlots
        : [];
      const nativeSig = nativeSlots.map((s) => `${s.srcId}:${s.srcTag}`).join('|');
      if (source._sessionMasksNativeSig === nativeSig && source._sessionVisualsRehydrated) {
        return;
      }

      isRehydratingSessionMasks = true;
      try {
        source._sessionMasksNativeSig = nativeSig;
        source._sessionVisualsRehydrated = true;

        source._vapSlotReplacements = source._vapSlotReplacements || {};
        source._vapOrigSilhouettes = source._vapOrigSilhouettes || {};
        source._customVapSlots = [];
        source._customMaskCanvases = {};
        source._customMaskDataUrls = {};
        source._slotGeometryOverrides = {};

        const rec = reconcileSessionMasksOntoSource(sessionMaskVault, nativeSlots);
        if (rec.hasAnyRestoredEdits) {
          if (sessionMaskVault.bakeReplacedSlots !== undefined) {
            source._bakeReplacedSlots = sessionMaskVault.bakeReplacedSlots !== false;
          }
          if (sessionMaskVault.preserveMasksOnExport !== undefined) {
            source._preserveMasksOnExport = sessionMaskVault.preserveMasksOnExport !== false;
          }
          if (sessionMaskVault.guidesEnabled) {
            (window as any).__vapShowMaskGuides = true;
          }
          source._customVapSlots = rec.customSlots;
          source._slotGeometryOverrides = rec.slotGeometryOverrides;
          source._hasMaskEdits = true;

          // Hydrate custom silhouette canvases
          for (const [sid, dataUrl] of Object.entries(rec.customMaskDataUrls || {})) {
            if (!dataUrl) continue;
            source._customMaskDataUrls[sid] = dataUrl;
            const im = await imgOf(dataUrl);
            if (im) {
              const cw = Math.max(8, im.naturalWidth || 160);
              const ch = Math.max(8, im.naturalHeight || 160);
              const cv = mk(cw, ch);
              cv.getContext('2d')?.drawImage(im, 0, 0, cw, ch);
              source._customMaskCanvases[sid] = cv;
            }
          }

          // Hydrate active replacement photos/texts onto S & asset map A & window.EDIT
          const allEff = getEffectiveMaskSlots(source);
          for (const [sid, rep] of Object.entries(rec.replacements || {})) {
            if (!rep) continue;
            const hydrated: any = { ...rep };
            const matchingSlot = allEff.find((s) => String(s.srcId) === String(sid));
            if (rep.dataUrl) {
              const im = await imgOf(rep.dataUrl);
              if (im) hydrated.source = im;
              if (matchingSlot?.assetKey) {
                A[matchingSlot.assetKey] = rep.dataUrl;
                (window.EDIT = window.EDIT || {})[matchingSlot.assetKey] = rep.dataUrl;
              }
            }
            source._vapSlotReplacements[sid] = hydrated;
          }

          // Update any composer layer links whose slotId remapped due to collision with new primary native slots
          const remapEntries = Object.entries(rec.composerLinkRemaps || {});
          if (remapEntries.length > 0) {
            const st: ProjectComposerState | undefined = (window as any).__projectComposerState;
            if (st && Array.isArray(st.overlays) && typeof (window as any).__setProjectComposerState === 'function') {
              let linkChanged = false;
              const nextOverlays = st.overlays.map((ov) => {
                if (ov.isVapMask && ov.linkedMaskSlotId && rec.composerLinkRemaps[String(ov.linkedMaskSlotId)]) {
                  linkChanged = true;
                  return { ...ov, linkedMaskSlotId: rec.composerLinkRemaps[String(ov.linkedMaskSlotId)] };
                }
                return ov;
              });
              if (linkChanged) {
                (window as any).__setProjectComposerState({ ...st, overlays: nextOverlays });
              }
            }
          }
        }
      } finally {
        isRehydratingSessionMasks = false;
      }
    }

    async function rehydrateSessionVisualsOnSource(source: any) {
      if ((window as any).__silentBatchMode || (window as any).__suppressSessionRehydrateDuringRestore) return;
      if (!source || S !== source) return;
      await rehydrateSessionMasksOnSource(source);

      // Re-apply gift background & stage edge feather
      const curB = (window as any).__getGiftBg?.();
      if (curB) (window as any).__applyGiftBg?.(curB.val, curB.type === 'image');
      (window as any).__reapplyStageEdgeFeather?.();

      // Re-inject persisted watermarks into A, window.EDIT, window.SV.bm and stage DOM
      const wmLayers: any[] = (window as any).__WATERMARK_LAYERS || [];
      if (wmLayers.length > 0) {
        for (const wm of wmLayers) {
          if (!wm?.imageKey || !wm?.dataUrl) continue;
          A[wm.imageKey] = wm.dataUrl;
          (window.EDIT = window.EDIT || {})[wm.imageKey] = wm.dataUrl;
          if (window.SV?.bm && wm._bmp) {
            window.SV.bm[wm.imageKey] = wm._bmp;
          }
        }
        syncStageWatermarks();
      }

      // Sync composer stage canvases (primary transform & secondary layers)
      if (typeof (window as any).__syncComposerStagePreview === 'function') {
        (window as any).__syncComposerStagePreview();
      }

      setupVapDynamicMasksUI(source, source.vid || null, source.meta || null);
      repaintVapStageNow(source);
      emitVapMasksChange(source);
      if (wmLayers.length > 0 || (source?._customVapSlots?.length || 0) > 0) {
        renderAssetCards(($('#q') as HTMLInputElement)?.value || '');
      }
    }
    (window as any).__rehydrateSessionVisualsOnSource = rehydrateSessionVisualsOnSource;
    (window as any).__resetSessionMaskVault = () => {
      Object.assign(sessionMaskVault, createEmptySessionMaskVault());
    };
    (window as any).__syncVapMasksAfterProjectRestore = (source: any) => {
      if (!source) return;
      setupVapDynamicMasksUI(source, source.vid || null, source.meta || null);
      repaintVapStageNow(source);
      saveSessionMasksFromSource(source);
      emitVapMasksChange(source);
    };

    function emitVapMasksChange(source: any) {
      saveSessionMasksFromSource(source);
      const snap = buildVapMasksSnapshotObj(source);
      window.dispatchEvent(new CustomEvent('vapmaskschange', { detail: snap }));
    }
    (window as any).__emitVapMasksChange = emitVapMasksChange;

    (window as any).__getVapMasksSnapshot = () => buildVapMasksSnapshotObj(S);

    (window as any).__toggleVapMaskGuides = (force?: boolean) => {
      (window as any).__vapShowMaskGuides =
        typeof force === 'boolean' ? force : !(window as any).__vapShowMaskGuides;
      if (S) {
        setupVapDynamicMasksUI(S, S.vid || null, S.meta || null);
        repaintVapStageNow(S);
        emitVapMasksChange(S);
      }
    };

    (window as any).__selectVapMaskSlot = (srcId: string | null) => {
      (window as any).__selectedVapMaskId = srcId ? String(srcId) : null;
      if (srcId) (window as any).__vapShowMaskGuides = true;
      if (S) {
        setupVapDynamicMasksUI(S, S.vid || null, S.meta || null);
        repaintVapStageNow(S);
        emitVapMasksChange(S);
      }
    };

    (window as any).__setVapMaskDepthBand = (srcId: string, band: MaskDepthBand) => {
      const source = S;
      if (!source) return;
      source._slotGeometryOverrides = source._slotGeometryOverrides || {};
      const slots = getEffectiveMaskSlots(source);
      const bMap = setSlotDepthBand(slots, srcId, band);
      for (const [id, vals] of Object.entries(bMap)) {
        source._slotGeometryOverrides[id] = {
          ...(source._slotGeometryOverrides[id] || {}),
          z: vals.z,
          zLayer: vals.zLayer,
        };
      }
      source._hasMaskEdits = true;
      setupVapDynamicMasksUI(source, source.vid || null, source.meta || null);
      repaintVapStageNow(source);
      emitVapMasksChange(source);
    };

    (window as any).__ensureMasksBehindAddedFrames = (targetBand: 'behindPrimary' | 'abovePrimary' = 'abovePrimary') => {
      const source = S;
      if (!source) return 0;
      source._slotGeometryOverrides = source._slotGeometryOverrides || {};
      let movedCount = 0;
      let curSlots = getEffectiveMaskSlots(source);
      const toDemote = curSlots.filter((sl) => {
        const b = resolveMaskDepthBand(sl);
        if (targetBand === 'behindPrimary') return b !== 'belowOverlays' && b !== 'behindPrimary';
        return b === 'aboveOverlays';
      });
      for (const sl of toDemote) {
        curSlots = getEffectiveMaskSlots(source);
        const bMap = setSlotDepthBand(curSlots, sl.srcId, targetBand);
        for (const [id, vals] of Object.entries(bMap)) {
          source._slotGeometryOverrides[id] = {
            ...(source._slotGeometryOverrides[id] || {}),
            z: vals.z,
            zLayer: vals.zLayer,
          };
        }
        movedCount++;
      }
      if (movedCount > 0) {
        source._hasMaskEdits = true;
        setupVapDynamicMasksUI(source, source.vid || null, source.meta || null);
        repaintVapStageNow(source);
        emitVapMasksChange(source);
      }
      return movedCount;
    };

    (window as any).__reorderVapMaskSlot = (
      srcId: string,
      direction: 'up' | 'down' | 'top' | 'bottom' | 'toggleBehind' | 'toFront' | 'toBack' | 'belowAll' | 'aboveAll'
    ) => {
      const source = S;
      if (!source) return;
      source._slotGeometryOverrides = source._slotGeometryOverrides || {};
      const slots = getEffectiveMaskSlots(source);
      const target = slots.find((s) => String(s.srcId) === String(srcId));
      if (!target) return;

      const curBand = resolveMaskDepthBand(target);
      const mappedDir: 'up' | 'down' | 'top' | 'bottom' | 'toFront' | 'toBack' | 'belowAll' | 'aboveAll' =
        direction === 'toggleBehind'
          ? curBand === 'belowOverlays' || curBand === 'behindPrimary'
            ? 'toFront'
            : 'toBack'
          : direction;
      const bMap = reorderMaskSlotsWithBands(slots, srcId, mappedDir);
      for (const [id, vals] of Object.entries(bMap)) {
        source._slotGeometryOverrides[id] = {
          ...(source._slotGeometryOverrides[id] || {}),
          z: vals.z,
          zLayer: vals.zLayer,
        };
      }
      source._hasMaskEdits = true;
      setupVapDynamicMasksUI(source, source.vid || null, source.meta || null);
      repaintVapStageNow(source);
      emitVapMasksChange(source);
    };

    (window as any).__createQuickVapMask = (opts?: {
      srcType?: 'img' | 'txt';
      srcTag?: string;
      shapePreset?: VapMaskShapePreset;
      band?: MaskDepthBand;
      fillColor?: string;
    }) => {
      const source = S;
      if (!source) {
        toast('يرجى فتح ملف مشروع أولاً');
        return null;
      }
      source._customVapSlots = source._customVapSlots || [];
      source._slotGeometryOverrides = source._slotGeometryOverrides || {};
      const srcType: 'img' | 'txt' = opts?.srcType === 'txt' ? 'txt' : 'img';
      const slots = getEffectiveMaskSlots(source);
      const existingTags = new Set(slots.map((s) => s.srcTag));
      const prefix = srcType === 'txt' ? 'textName' : 'avatar';
      let idx = 1;
      while (existingTags.has(`${prefix}${idx}`)) idx++;
      const srcTag = (opts?.srcTag || `${prefix}${idx}`).trim();
      const nextId = buildNextSlotId([...(source?.meta?.dynamicSlots || []), ...(source._customVapSlots || [])]);
      const sw = Math.max(40, source.w || 300);
      const sh = Math.max(40, source.h || 300);
      const mw = srcType === 'txt' ? Math.max(60, Math.round(sw * 0.68)) : Math.max(40, Math.round(sw * 0.42));
      const mh = srcType === 'txt' ? Math.max(24, Math.round(sh * 0.12)) : mw;
      const mx = Math.round((sw - mw) / 2);
      const my = srcType === 'txt' ? Math.round((sh - mh) * 0.72) : Math.round((sh - mh) / 2);
      const band: MaskDepthBand = opts?.band || 'behindPrimary';
      const maxZ = slots.length ? Math.max(...slots.map((s) => Number(s.z ?? 0))) : -1;

      const slot = makeCustomVapSlot({
        srcId: nextId,
        srcType,
        srcTag,
        x: mx,
        y: my,
        w: mw,
        h: mh,
        shapePreset: opts?.shapePreset || (srcType === 'txt' ? 'roundedRect' : 'circle'),
        z: band === 'belowOverlays' || band === 'behindPrimary' ? -1 : maxZ + 1,
      });
      slot.zLayer = band;
      if (opts?.fillColor) slot.fillColor = opts.fillColor;
      source._customVapSlots.push(slot);

      const bMap = setSlotDepthBand(getEffectiveMaskSlots(source), slot.srcId, band);
      for (const [id, vals] of Object.entries(bMap)) {
        source._slotGeometryOverrides[id] = {
          ...(source._slotGeometryOverrides[id] || {}),
          z: vals.z,
          zLayer: vals.zLayer,
          defaultFrame: id === String(slot.srcId) ? [mx, my, mw, mh] : source._slotGeometryOverrides[id]?.defaultFrame,
        };
      }
      source._hasMaskEdits = true;
      (window as any).__selectedVapMaskId = slot.srcId;
      (window as any).__vapShowMaskGuides = true;
      setupVapDynamicMasksUI(source, source.vid || null, source.meta || null);
      repaintVapStageNow(source);
      emitVapMasksChange(source);
      toast(`✅ تمت إضافة القناع "${srcTag}"`);
      return slot;
    };

    (window as any).__updateVapMaskSlotProps = async (
      srcId: string,
      patch: {
        srcTag?: string;
        fillColor?: string;
        shapePreset?: VapMaskShapePreset;
        fitMode?: string;
        useMask?: boolean;
        frame?: [number, number, number, number];
        zLayer?: MaskDepthBand;
        text?: string;
        textColor?: string;
        reset?: boolean;
      }
    ) => {
      const source = S;
      if (!source) return;
      source._slotGeometryOverrides = source._slotGeometryOverrides || {};
      source._vapSlotReplacements = source._vapSlotReplacements || {};
      source._customMaskCanvases = source._customMaskCanvases || {};
      source._customMaskDataUrls = source._customMaskDataUrls || {};

      const slots = getEffectiveMaskSlots(source);
      const slot = slots.find((s) => String(s.srcId) === String(srcId));
      if (!slot) return;

      if (patch.reset) {
        removeSlotFromSessionVault(srcId, slot.srcTag, false);
        delete source._vapSlotReplacements[srcId];
        if (window.EDIT) delete window.EDIT[slot.assetKey];
        delete source._slotGeometryOverrides[srcId];
        delete source._customMaskCanvases[srcId];
        delete source._customMaskDataUrls[srcId];
        const fresh = getEffectiveMaskSlots(source).find((s) => String(s.srcId) === String(srcId)) || slot;
        const silUrl = buildVapMaskSilhouetteDataUrl(source.vid, fresh, source);
        source._vapOrigSilhouettes[srcId] = silUrl;
        if (source.meta) A[fresh.assetKey] = silUrl;
        setupVapDynamicMasksUI(source, source.vid || null, source.meta || null);
        repaintVapStageNow(source);
        emitVapMasksChange(source);
        return;
      }

      const ov = { ...(source._slotGeometryOverrides[srcId] || {}) };
      if (patch.srcTag !== undefined && patch.srcTag.trim()) ov.srcTag = patch.srcTag.trim();
      if (patch.fillColor !== undefined) ov.fillColor = patch.fillColor;
      if (patch.shapePreset !== undefined) {
        if (patch.shapePreset !== 'customImage') {
          delete source._customMaskCanvases[srcId];
          delete source._customMaskDataUrls[srcId];
        }
        ov.shapePreset = patch.shapePreset;
        ov.hasCustomShape = true;
      }
      if (Array.isArray(patch.frame)) {
        const sw = Math.max(16, source.w || 300);
        const sh = Math.max(16, source.h || 300);
        const nw = Math.max(8, Math.min(sw, Math.round(patch.frame[2])));
        const nh = Math.max(8, Math.min(sh, Math.round(patch.frame[3])));
        const nx = Math.max(0, Math.min(sw - nw, Math.round(patch.frame[0])));
        const ny = Math.max(0, Math.min(sh - nh, Math.round(patch.frame[1])));
        ov.w = nw;
        ov.h = nh;
        ov.defaultFrame = [nx, ny, nw, nh];
        ov.hasCustomFrame = true;
      }
      source._slotGeometryOverrides[srcId] = ov;

      if (patch.zLayer) {
        const bMap = setSlotDepthBand(getEffectiveMaskSlots(source), srcId, patch.zLayer);
        for (const [id, vals] of Object.entries(bMap)) {
          source._slotGeometryOverrides[id] = {
            ...(source._slotGeometryOverrides[id] || {}),
            z: vals.z,
            zLayer: vals.zLayer,
          };
        }
      }

      if (patch.fitMode !== undefined || patch.useMask !== undefined) {
        const rep = { ...(source._vapSlotReplacements[srcId] || {}) };
        if (patch.fitMode !== undefined) rep.fitMode = patch.fitMode;
        if (patch.useMask !== undefined) rep.useMask = patch.useMask;
        source._vapSlotReplacements[srcId] = rep;
      }

      if (patch.text !== undefined) {
        const val = patch.text.trim();
        if (val) {
          const col = patch.textColor || source._vapSlotReplacements[srcId]?.textColor || slot.color || '#ffffff';
          const c = renderTextSlotCanvas(slot, val, col);
          const dataUrl = c.toDataURL('image/png');
          const prev = source._vapSlotReplacements[srcId] || {};
          source._vapSlotReplacements[srcId] = {
            ...prev,
            text: val,
            textColor: col,
            fitMode: prev.fitMode || 'contain',
            useMask: prev.useMask !== false,
          };
          A[slot.assetKey] = dataUrl;
          await applyEdit(dataUrl, slot.assetKey);
        }
      }

      source._hasMaskEdits = true;
      setupVapDynamicMasksUI(source, source.vid || null, source.meta || null);
      repaintVapStageNow(source);
      emitVapMasksChange(source);
    };

    (window as any).__uploadVapMaskPhoto = (srcId: string) => {
      const source = S;
      if (!source) return;
      const slot = getEffectiveMaskSlots(source).find((s) => String(s.srcId) === String(srcId));
      if (!slot) return;
      source._slotGeometryOverrides = source._slotGeometryOverrides || {};
      source._slotGeometryOverrides[slot.srcId] = preserveMaskPlacementOnContentReplace(
        source._slotGeometryOverrides[slot.srcId],
        slot
      );
      const inp = document.createElement('input');
      inp.type = 'file';
      inp.accept = 'image/*';
      inp.onchange = () => {
        const file = inp.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = async () => {
          const dataUrl = String(reader.result || '');
          if (!dataUrl) return;
          A[slot.assetKey] = dataUrl;
          const prev = source._vapSlotReplacements[slot.srcId] || {};
          source._vapSlotReplacements[slot.srcId] = {
            ...prev,
            dataUrl,
            active: true,
            fitMode: prev.fitMode || 'cover',
            useMask: prev.useMask !== false,
          };
          source._bakeReplacedSlots = true;
          source._hasMaskEdits = true;
          await applyEdit(dataUrl, slot.assetKey);
          saveSessionMasksFromSource(source);
          setupVapDynamicMasksUI(source, source.vid || null, source.meta || null);
          repaintVapStageNow(source);
          emitVapMasksChange(source);
          toast(`✅ تم رفع وحفظ الصورة داخل القناع "${slot.srcTag}"`);
        };
        reader.readAsDataURL(file);
      };
      inp.click();
    };

    (window as any).__clearVapMaskPhoto = (srcId: string) => {
      const source = S;
      if (!source) return;
      const slot = getEffectiveMaskSlots(source).find((s) => String(s.srcId) === String(srcId));
      if (!slot) return;
      removeSlotFromSessionVault(srcId, slot.srcTag, true);
      delete source._vapSlotReplacements?.[srcId];
      if (window.EDIT) delete window.EDIT[slot.assetKey];
      const silUrl = buildVapMaskSilhouetteDataUrl(source.vid, slot, source);
      source._vapOrigSilhouettes[srcId] = silUrl;
      if (source.meta) A[slot.assetKey] = silUrl;
      else delete A[slot.assetKey];
      setupVapDynamicMasksUI(source, source.vid || null, source.meta || null);
      repaintVapStageNow(source);
      emitVapMasksChange(source);
      toast(`🧹 تم مسح الصورة من القناع "${slot.srcTag}"`);
    };

    (window as any).__uploadVapMaskShapePng = (srcId: string) => {
      const source = S;
      if (!source) return;
      const slot = getEffectiveMaskSlots(source).find((s) => String(s.srcId) === String(srcId));
      if (!slot) return;
      const inp = document.createElement('input');
      inp.type = 'file';
      inp.accept = 'image/*';
      inp.onchange = async () => {
        const file = inp.files?.[0];
        if (!file) return;
        const res = await convertUploadedMaskFileToWhiteOnBlack(file);
        if (!res) return toast('تعذر قراءة صورة القناع');
        source._customMaskCanvases[srcId] = res.canvas;
        source._customMaskDataUrls[srcId] = res.dataUrl;
        source._slotGeometryOverrides[srcId] = {
          ...(source._slotGeometryOverrides[srcId] || {}),
          shapePreset: 'customImage',
          hasCustomShape: true,
          maskSilhouetteDataUrl: res.dataUrl,
        };
        source._hasMaskEdits = true;
        setupVapDynamicMasksUI(source, source.vid || null, source.meta || null);
        repaintVapStageNow(source);
        emitVapMasksChange(source);
        toast(`🎭 تم تحديث شكل القناع "${slot.srcTag}"`);
      };
      inp.click();
    };

    (window as any).__convertVapDummyMask = (
      dummyId: string,
      mode: 'convert' | 'convertAndReplace' | 'eraseOnly'
    ) => {
      const source = S;
      if (!source) return;
      const dm = (source._detectedDummyMasks || []).find((d: any) => String(d.id) === String(dummyId));
      if (dm) convertDetectedDummyMask(source, dm, mode);
    };

    (window as any).__setVapBakeReplaced = (val: boolean) => {
      if (!S) return;
      S._bakeReplacedSlots = Boolean(val);
      repaintVapStageNow(S);
      emitVapMasksChange(S);
    };

    (window as any).__openComposerMasksTab = () => {
      (window as any).__pendingComposerTab = 'masks';
      (window as any).__openComposerMenu?.();
      window.dispatchEvent(new CustomEvent('opencomposermaskstab'));
      setTimeout(() => {
        window.dispatchEvent(new CustomEvent('opencomposermaskstab'));
      }, 40);
    };

    (window as any).__openComposerAllLayersTab = () => {
      (window as any).__pendingComposerTab = 'all';
      (window as any).__openComposerMenu?.();
      window.dispatchEvent(new CustomEvent('opencomposeralllayerstab'));
      setTimeout(() => {
        window.dispatchEvent(new CustomEvent('opencomposeralllayerstab'));
      }, 40);
    };

    (window as any).__getPrimaryProjectInfo = () => {
      const f = cur || (window as any).__currentMotionFile || null;
      return {
        hasSource: Boolean(S || f),
        name: f?.name || (S ? 'المشروع الأساسي' : ''),
        format: S?.meta?.kind || (f?.name?.split('.').pop() || 'PROJECT').toUpperCase(),
        width: Math.max(1, (S && S.w) || +($('#w') as HTMLInputElement)?.value || 400),
        height: Math.max(1, (S && S.h) || +($('#h') as HTMLInputElement)?.value || 400),
        fps: Math.max(1, (S && S.fps) || +($('#fps') as HTMLInputElement)?.value || 24),
        frames: Math.max(1, (S && S.n) || 30),
      };
    };

    (window as any).__getPrimaryLayerPreviewThumb = (): string => {
      try {
        const w = Math.max(1, (S && S.w) || +($('#w') as HTMLInputElement)?.value || 400);
        const h = Math.max(1, (S && S.h) || +($('#h') as HTMLInputElement)?.value || 400);
        const maxSide = 128;
        const sc = Math.min(1, maxSide / Math.max(w, h));
        const tw = Math.max(32, Math.round(w * sc));
        const th = Math.max(32, Math.round(h * sc));
        const tc = mk(tw, th);
        const tx = tc.getContext('2d', { willReadFrequently: true });
        if (tx) {
          let drew = false;
          const rawDraw = S?._rawDraw || S?.draw;
          if (typeof rawDraw === 'function') {
            try {
              rawDraw(tx, tw, th);
              const px = tx.getImageData(0, 0, tw, th).data;
              for (let i = 3; i < px.length; i += 16) {
                if (px[i] > 8) {
                  drew = true;
                  break;
                }
              }
            } catch (_) {}
          }
          if (!drew) {
            const liveCanvas = document.querySelector(
              '#view canvas:not(#projectComposerUnderlayCanvas):not(#projectComposerOverlayCanvas):not(#projectComposerPrimaryShineCanvas):not(#vapDynamicMaskGuides)'
            ) as HTMLCanvasElement | null;
            if (liveCanvas && liveCanvas.width > 0 && liveCanvas.height > 0) {
              tx.clearRect(0, 0, tw, th);
              tx.drawImage(liveCanvas, 0, 0, tw, th);
              drew = true;
            } else {
              const liveVid = document.querySelector('#view video') as HTMLVideoElement | null;
              if (liveVid && liveVid.readyState >= 2) {
                tx.clearRect(0, 0, tw, th);
                tx.drawImage(liveVid, 0, 0, tw, th);
                drew = true;
              }
            }
          }
          if (drew) {
            return tc.toDataURL('image/png');
          }
        }
      } catch (_) {}
      const firstKey = Object.keys(A)[0];
      return firstKey ? A[firstKey] : '';
    };

    (window as any).__openAssetEditModal = (k: string) => openEdit(k);
    (window as any).__openAssetPreviewModal = (k: string) => openAssetPreviewModal(k);
    (window as any).__copyAssetImage = (k: string) => copyImg(k);
    (window as any).__downloadSingleAsset = async (k: string) => {
      const url = A[k];
      if (!url) return;
      try {
        const blob: any = await (await fetch(url)).blob();
        const fileName = /\.(png|jpe?g|webp|gif)$/i.test(k) ? k : `${k}.png`;
        await dl(blob, fileName);
      } catch (e: any) {
        toast(e?.message || 'تعذر تحميل الصورة');
      }
    };

    (window as any).__isStaticAssetHidden = (k: string) => Boolean(S?._hiddenAssetOriginals?.[k]);

    (window as any).__toggleStaticAssetVisibility = async (k: string) => {
      if (!S) return;
      S._hiddenAssetOriginals = S._hiddenAssetOriginals || {};
      const blankUrl =
        'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAACXBIWXMAAAsTAAALEwEAmpwYAAAAB3RJTUUH5AoFEhQY42k7UQAAAB1pVFh0Q29tbWVudAAAAAAAQ3JlYXRlZCB3aXRoIEdJTVBkLmUHAAAADElEQVQI12NgYGBgAAAABQABXvMqOgAAAABJRU5ErkJggg==';
      if (S._hiddenAssetOriginals[k]) {
        const orig = S._hiddenAssetOriginals[k];
        delete S._hiddenAssetOriginals[k];
        A[k] = orig;
        if (window.EDIT) window.EDIT[k] = orig;
        await applyEdit(orig, k);
        const thImg = document.querySelector(`.th[data-k="${k}"] img`) as HTMLImageElement | null;
        if (thImg) thImg.src = orig;
        toast(`👁️ تم إظهار العنصر الأصلي (${k})`);
      } else {
        const origUrl = A[k];
        if (!origUrl) return;
        S._hiddenAssetOriginals[k] = origUrl;
        if (window.EDIT) window.EDIT[k] = blankUrl;
        await applyEdit(blankUrl, k);
        toast(`🚫 تم إخفاء النسخة الثابتة (${k}) داخل المشروع`);
      }
      try {
        window.dispatchEvent(new CustomEvent('motionassetschange', { detail: { ...A } }));
      } catch (_) {}
    };

    const getEmbeddedAssetStageBox = async (
      assetKey: string
    ): Promise<{ centerX: number; centerY: number; width: number; height: number } | null> => {
      if (!S || !assetKey) return null;
      const baseW = Math.max(1, Number(S.w) || +($('#w') as HTMLInputElement)?.value || 400);
      const baseH = Math.max(1, Number(S.h) || +($('#h') as HTMLInputElement)?.value || 400);

      // 1. Check detected embedded frames / VAP slots matching this assetKey
      const detectedFrames: VapDetectedEmbeddedFrame[] = S._detectedEmbeddedFrames || [];
      const dfMatch = detectedFrames.find(
        (df) => df && (df.assetKey === assetKey || df.id === assetKey) && Array.isArray(df.frame)
      );
      if (dfMatch) {
        const [fx, fy, fw, fh] = dfMatch.frame;
        if (fw > 1 && fh > 1) {
          return { centerX: fx + fw / 2, centerY: fy + fh / 2, width: fw, height: fh };
        }
      }
      const slots = getEffectiveMaskSlots(S);
      const slotMatch = slots.find((sl) => sl && sl.assetKey === assetKey);
      if (slotMatch) {
        const f = slotMatch.defaultFrame || [slotMatch.x || 0, slotMatch.y || 0, slotMatch.w || 100, slotMatch.h || 100];
        if (f[2] > 1 && f[3] > 1) {
          return { centerX: f[0] + f[2] / 2, centerY: f[1] + f[3] / 2, width: f[2], height: f[3] };
        }
      }

      // 2. Check SVGA / PAG sprite geometry in window.SV.m.sp
      const svMovie = (window as any).SV?.m;
      if (svMovie && Array.isArray(svMovie.sp)) {
        const mw = Math.max(1, Number(svMovie.w) || baseW);
        const mh = Math.max(1, Number(svMovie.h) || baseH);
        const sxRatio = baseW / mw;
        const syRatio = baseH / mh;
        const matchingSprites = svMovie.sp.filter(
          (sp: any) => sp && String(sp.key || '') === assetKey && Array.isArray(sp.fr)
        );
        const origImUrl = S._hiddenAssetOriginals?.[assetKey] || A[assetKey];
        const origIm = origImUrl ? ((await imgOf(origImUrl)) as HTMLImageElement | null) : null;
        const fallbackW = origIm?.naturalWidth || 100;
        const fallbackH = origIm?.naturalHeight || 100;

        let minX = Infinity;
        let minY = Infinity;
        let maxX = -Infinity;
        let maxY = -Infinity;
        for (const sp of matchingSprites) {
          const visFrame =
            sp.fr.find((f: any) => f && Number(f.a ?? 1) > 0.001) || sp.fr[0];
          if (!visFrame) continue;
          const x0 = Number(visFrame.x) || 0;
          const y0 = Number(visFrame.y) || 0;
          const fw = Math.max(1, Number(visFrame.w) || fallbackW);
          const fh = Math.max(1, Number(visFrame.h) || fallbackH);
          const t = Array.isArray(visFrame.t) && visFrame.t.length >= 6 ? visFrame.t : [1, 0, 0, 1, 0, 0];
          const corners: Array<[number, number]> = [
            [x0, y0],
            [x0 + fw, y0],
            [x0 + fw, y0 + fh],
            [x0, y0 + fh],
          ];
          for (const [cx, cy] of corners) {
            const px = (t[0] * cx + t[2] * cy + t[4]) * sxRatio;
            const py = (t[1] * cx + t[3] * cy + t[5]) * syRatio;
            if (px < minX) minX = px;
            if (px > maxX) maxX = px;
            if (py < minY) minY = py;
            if (py > maxY) maxY = py;
          }
        }
        if (Number.isFinite(minX) && maxX > minX && maxY > minY) {
          return {
            centerX: (minX + maxX) / 2,
            centerY: (minY + maxY) / 2,
            width: Math.max(4, maxX - minX),
            height: Math.max(4, maxY - minY),
          };
        }
      }

      // 3. Check Lottie layer transform referencing assetKey
      const ld = (window as any).__lottieData;
      if (ld && Array.isArray(ld.layers) && Array.isArray(ld.assets)) {
        const lw = Math.max(1, Number(ld.w) || baseW);
        const lh = Math.max(1, Number(ld.h) || baseH);
        const lAsset = ld.assets.find((a: any, idx: number) => String(a?.id || `img_${idx}`) === assetKey);
        const lLayer = ld.layers.find((ly: any) => String(ly?.refId || '') === assetKey);
        if (lAsset && lLayer) {
          const readVec = (prop: any, def: number[]) => {
            const k = prop?.k;
            if (Array.isArray(k)) {
              if (typeof k[0] === 'number') return k;
              if (Array.isArray(k[0]?.s)) return k[0].s;
            }
            return def;
          };
          const p = readVec(lLayer.ks?.p, [lw / 2, lh / 2]);
          const sc = readVec(lLayer.ks?.s, [100, 100]);
          const anc = readVec(lLayer.ks?.a, [(lAsset.w || 100) / 2, (lAsset.h || 100) / 2]);
          const wPx = Math.max(4, (Number(lAsset.w) || 100) * (Math.abs(Number(sc[0]) || 100) / 100) * (baseW / lw));
          const hPx = Math.max(4, (Number(lAsset.h) || 100) * (Math.abs(Number(sc[1]) || 100) / 100) * (baseH / lh));
          const left = ((Number(p[0]) || lw / 2) - (Number(anc[0]) || 0) * (Math.abs(Number(sc[0]) || 100) / 100)) * (baseW / lw);
          const top = ((Number(p[1]) || lh / 2) - (Number(anc[1]) || 0) * (Math.abs(Number(sc[1]) || 100) / 100)) * (baseH / lh);
          return {
            centerX: left + wPx / 2,
            centerY: top + hPx / 2,
            width: wPx,
            height: hPx,
          };
        }
      }

      // 4. Fallback: use the piece's own natural pixel dimensions centered on canvas
      const prevUrl = S._hiddenAssetOriginals?.[assetKey] || A[assetKey];
      const origIm = prevUrl ? ((await imgOf(prevUrl)) as HTMLImageElement | null) : null;
      if (origIm && origIm.naturalWidth > 0 && origIm.naturalHeight > 0) {
        return {
          centerX: baseW / 2,
          centerY: baseH / 2,
          width: Math.min(baseW, origIm.naturalWidth),
          height: Math.min(baseH, origIm.naturalHeight),
        };
      }
      return null;
    };

    (window as any).__replaceEmbeddedAssetWithPiece = async (assetKey: string, file: File) => {
      if (!S || !assetKey || !file) return null;
      try {
        const ext = String(file.name.split('.').pop() || '').toLowerCase();
        let treatAsAnimated = /^(svga|mp4|mov|webm|vap|yyeva|pag|json|lottie)$/.test(ext);
        if (!treatAsAnimated && /^(gif|webp|png|apng)$/.test(ext)) {
          const rawBytes = new Uint8Array(await file.arrayBuffer());
          if (ext === 'png' || ext === 'apng') {
            const ap = parseApngInfo(rawBytes);
            if (ap?.isApng && ap.numFrames > 1) treatAsAnimated = true;
          } else if (ext === 'webp') {
            const wp = parseAnimatedWebPInfo(rawBytes);
            if (wp?.isAnimated && wp.frameCount > 1) treatAsAnimated = true;
          } else if (ext === 'gif') {
            try {
              const dec = decodeGifFramesRgba(rawBytes);
              if (dec && dec.frames && dec.frames.length > 1) treatAsAnimated = true;
            } catch (_) {}
          }
        }

        const compState: ProjectComposerState | undefined = (window as any).__projectComposerState;
        const existingLinkedOv = compState?.overlays?.find((o) => o.replacedAssetKey === assetKey);

        if (treatAsAnimated) {
          const targetBox = existingLinkedOv ? null : await getEmbeddedAssetStageBox(assetKey);
          if (!S._hiddenAssetOriginals?.[assetKey]) {
            await (window as any).__toggleStaticAssetVisibility?.(assetKey);
          }
          const created = await (window as any).__loadSecondaryOverlayFile?.(
            file,
            existingLinkedOv?.id,
            {
              ...(targetBox ? { targetBox } : {}),
              replacedAssetKey: assetKey,
            }
          );
          if (created) {
            toast(`✅ تم استبدال "${assetKey}" بـ "${file.name}" بنفس المقاسات!`);
          }
          return created || null;
        }

        if (existingLinkedOv && typeof (window as any).__removeSecondaryOverlayFile === 'function') {
          (window as any).__removeSecondaryOverlayFile(existingLinkedOv.id);
        }

        const blobUrl = URL.createObjectURL(file);
        let newIm: HTMLImageElement | null = null;
        try {
          newIm = (await imgOf(blobUrl)) as HTMLImageElement | null;
        } finally {
          URL.revokeObjectURL(blobUrl);
        }
        if (!newIm) throw new Error('تعذر قراءة الصورة المختارة');

        const prevUrl = S._hiddenAssetOriginals?.[assetKey] || A[assetKey];
        const origIm = prevUrl ? ((await imgOf(prevUrl)) as HTMLImageElement | null) : null;
        const W = Math.max(1, origIm?.naturalWidth || newIm.naturalWidth || 100);
        const H = Math.max(1, origIm?.naturalHeight || newIm.naturalHeight || 100);
        const c = mk(W, H);
        const cx = c.getContext('2d');
        if (cx) {
          cx.clearRect(0, 0, W, H);
          cx.drawImage(newIm, 0, 0, W, H);
        }
        const replacedDataUrl = c.toDataURL('image/png');

        if (S._hiddenAssetOriginals?.[assetKey]) {
          delete S._hiddenAssetOriginals[assetKey];
        }
        A[assetKey] = replacedDataUrl;
        (window.EDIT = window.EDIT || {})[assetKey] = replacedDataUrl;
        await applyEdit(replacedDataUrl, assetKey);

        if ((window as any).__lottieData?.assets) {
          let touchedLottie = false;
          ((window as any).__lottieData.assets as any[]).forEach((asset, idx) => {
            const ak = String(asset?.id || `img_${idx}`);
            if (ak === assetKey) {
              asset.p = replacedDataUrl;
              touchedLottie = true;
            }
          });
          if (touchedLottie && anim && typeof lottie !== 'undefined') {
            const container = $('#view')?.querySelector('div');
            if (container) {
              anim.destroy();
              container.innerHTML = '';
              anim = lottie.loadAnimation({
                container,
                renderer: 'canvas',
                loop: true,
                autoplay: !(S && S.paused),
                animationData: (window as any).__lottieData,
              });
              syncPreviewSize(S?.w, S?.h);
            }
          }
        }

        const thImg = document.querySelector(`.th[data-k="${assetKey}"] img`) as HTMLImageElement | null;
        if (thImg) thImg.src = replacedDataUrl;
        renderAssetCards(($('#q') as HTMLInputElement)?.value || '');
        (window as any).__syncComposerStagePreview?.();
        repaintVapStageNow(S);
        try {
          window.dispatchEvent(new CustomEvent('motionassetschange', { detail: { ...A } }));
        } catch (_) {}
        toast(`✅ تم استبدال "${assetKey}" بالقطعة "${file.name}"`);
        return { assetKey, dataUrl: replacedDataUrl };
      } catch (err: any) {
        toast(`❌ تعذر استبدال المكون: ${err?.message || err}`);
        return null;
      }
    };

    (window as any).__replacePrimarySourceFile = async (file: File) => {
      if (!file) return false;
      try {
        const prevOutW = +($('#w') as HTMLInputElement)?.value || S?.w || 0;
        const prevOutH = +($('#h') as HTMLInputElement)?.value || S?.h || 0;
        const prevFit = ($('#fit') as HTMLSelectElement)?.value || 'stretch';
        const prevScale = ($('#scale') as HTMLInputElement)?.value || '100';
        const prevBaseW = Math.max(1, S?.w || prevOutW || 300);
        const prevBaseH = Math.max(1, S?.h || prevOutH || 300);

        const savedComposer: ProjectComposerState | undefined = (window as any).__projectComposerState
          ? {
              ...(window as any).__projectComposerState,
              primaryTransform: { ...((window as any).__projectComposerState.primaryTransform || DEFAULT_LAYER_TRANSFORM) },
              overlays: [...(((window as any).__projectComposerState.overlays || []))],
            }
          : undefined;
        const savedEdgeFeather = (window as any).__edgeFeather ? { ...(window as any).__edgeFeather } : undefined;
        const savedChromaKey = (window as any).__chromaKey ? { ...(window as any).__chromaKey } : undefined;
        const savedBg = { ...curGiftBg };

        await load(file);
        if (!S) return false;

        if (prevOutW > 0 && prevOutH > 0) {
          sessionSticky.runProgrammatic(() => {
            if ($('#w')) $('#w').value = String(prevOutW);
            if ($('#h')) $('#h').value = String(prevOutH);
            if ($('#fit') && prevFit) $('#fit').value = prevFit;
            if ($('#scale') && prevScale) $('#scale').value = prevScale;
          });
          sessionSticky.markUserEdited('w');
          sessionSticky.markUserEdited('h');
          syncPreviewSize(prevOutW, prevOutH);
        }

        if (savedBg?.val) {
          applyGiftBg(savedBg.val, savedBg.type === 'image');
        }
        if (savedEdgeFeather) {
          (window as any).__edgeFeather = savedEdgeFeather;
          applyEdgeFeatherToStageView(savedEdgeFeather);
          window.dispatchEvent(new CustomEvent('edgefeatherrestore', { detail: savedEdgeFeather }));
        }
        if (savedChromaKey) {
          (window as any).__chromaKey = savedChromaKey;
          window.dispatchEvent(new CustomEvent('chromakeyrestore', { detail: savedChromaKey }));
        }
        if (savedComposer && typeof (window as any).__setProjectComposerState === 'function') {
          const targetOutW = Math.max(1, prevOutW || S.w || prevBaseW);
          const targetOutH = Math.max(1, prevOutH || S.h || prevBaseH);
          const rescaledComposer = rescaleComposerStateForPrimarySwap({
            composerState: savedComposer,
            prevBaseW,
            prevBaseH,
            newBaseW: Math.max(1, S.w || prevBaseW),
            newBaseH: Math.max(1, S.h || prevBaseH),
            targetW: targetOutW,
            targetH: targetOutH,
          });
          (window as any).__setProjectComposerState(rescaledComposer);
        }
        (window as any).__syncComposerStagePreview?.();
        window.dispatchEvent(new CustomEvent('primaryprojectchange'));
        toast(
          prevOutW > 0 && prevOutH > 0
            ? `🔄 تم استبدال الملف الأساسي بـ "${file.name}" بنفس المقاسات (${prevOutW}×${prevOutH}) مع إبقاء القطع`
            : `🔄 تم استبدال الملف الأساسي بـ "${file.name}" مع الاحتفاظ بالقطع والطبقات`
        );
        return true;
      } catch (err: any) {
        toast(`❌ تعذر استبدال الملف الأساسي: ${err?.message || err}`);
        return false;
      }
    };

    (window as any).__promoteAssetToComposerLayer = async (
      k: string,
      hideOriginal = true
    ): Promise<SecondaryOverlayLayer | null> => {
      const origUrl = S?._hiddenAssetOriginals?.[k] || A[k];
      if (!origUrl) return null;
      try {
        const blob = await (await fetch(origUrl)).blob();
        const fileName = /\.(png|jpe?g|webp|gif)$/i.test(k) ? k : `${k}.png`;
        const file = new File([blob], fileName, { type: blob.type || 'image/png' });
        const created = await (window as any).__loadSecondaryOverlayFile?.(file);
        if (created && hideOriginal && S && !S._hiddenAssetOriginals?.[k]) {
          await (window as any).__toggleStaticAssetVisibility?.(k);
        }
        return created || null;
      } catch (err: any) {
        toast(`❌ تعذر تحويل العنصر لطبقة: ${err?.message || err}`);
        return null;
      }
    };

    (window as any).__convertAssetToVapMask = async (k: string) => {
      const source = S;
      const origUrl = source?._hiddenAssetOriginals?.[k] || A[k];
      if (!source || !origUrl) return;
      try {
        const created = await (window as any).__createQuickVapMask?.({
          srcType: 'img',
          band: 'behindPrimary',
        });
        const slots = getEffectiveMaskSlots(source);
        const target = created || slots[slots.length - 1];
        if (!target) return;
        A[target.assetKey] = origUrl;
        source._vapSlotReplacements = source._vapSlotReplacements || {};
        source._vapSlotReplacements[target.srcId] = {
          ...(source._vapSlotReplacements[target.srcId] || {}),
          dataUrl: origUrl,
          active: true,
          fitMode: 'contain',
          useMask: true,
        };
        source._bakeReplacedSlots = true;
        source._hasMaskEdits = true;
        await applyEdit(origUrl, target.assetKey);
        saveSessionMasksFromSource(source);
        setupVapDynamicMasksUI(source, source.vid || null, source.meta || null);
        repaintVapStageNow(source);
        emitVapMasksChange(source);
        toast(`🎭 تم تحويل "${k}" إلى قناع قابل للتحريك`);
      } catch (err: any) {
        toast(`❌ تعذر التحويل لقناع: ${err?.message || err}`);
      }
    };

    (window as any).__promoteWatermarkToComposerLayer = async (
      imageKey: string,
      removeWatermark = true
    ): Promise<SecondaryOverlayLayer | null> => {
      const layers: AppliedWatermarkLayer[] = (window as any).__WATERMARK_LAYERS || [];
      const wm = layers.find((ly) => ly.imageKey === imageKey);
      if (!wm || !wm.dataUrl) return null;
      try {
        const blob = await (await fetch(wm.dataUrl)).blob();
        const fileName = `${wm.text ? wm.text.slice(0, 18) : wm.imageKey}.png`;
        const file = new File([blob], fileName, { type: blob.type || 'image/png' });
        const created = await (window as any).__loadSecondaryOverlayFile?.(file);
        if (created && removeWatermark) {
          (window as any).__removeWatermarkLayerByKey?.(imageKey);
        }
        return created || null;
      } catch (err: any) {
        toast(`❌ تعذر تحويل العلامة المائية لطبقة: ${err?.message || err}`);
        return null;
      }
    };

    (window as any).__setVapMaskMotionTransform = (
      srcId: string,
      motionTransform: ProjectLayerTransform
    ) => {
      const source = S;
      if (!source) return;
      const slot = getEffectiveMaskSlots(source).find((s) => String(s.srcId) === String(srcId));
      if (!slot) return;
      source._slotGeometryOverrides = source._slotGeometryOverrides || {};
      const sw = Math.max(16, source.w || 300);
      const sh = Math.max(16, source.h || 300);
      const clamped = clampTransformValues(motionTransform, sw, sh);
      source._slotGeometryOverrides[srcId] = {
        ...(source._slotGeometryOverrides[srcId] || {}),
        motionTransform: clamped,
      };
      source._hasMaskEdits = true;
      repaintVapStageNow(source);
      if (typeof (window as any).__syncComposerStagePreview === 'function') {
        (window as any).__syncComposerStagePreview();
      }
      emitVapMasksChange(source);
    };

    (window as any).__openComposerMotionForMask = (srcId: string) => {
      (window as any).__selectedVapMaskId = srcId ? String(srcId) : null;
      (window as any).__openComposerMenu?.();
      window.dispatchEvent(new CustomEvent('opencomposermotionformask', { detail: { srcId } }));
      setTimeout(() => {
        window.dispatchEvent(new CustomEvent('opencomposermotionformask', { detail: { srcId } }));
      }, 40);
    };

    (window as any).__getProjectTimelineInfo = () => {
      const fps = Math.max(1, (S && S.fps) || Number(($('#fps') as HTMLInputElement)?.value) || 24);
      const totalFrames = Math.max(1, (S && S.n) || 30);
      return {
        totalFrames,
        fps,
        durationSec: totalFrames / fps,
      };
    };

    (window as any).__deleteVapMaskSlot = (srcId: string) => {
      const source = S;
      if (!source) return;
      const slots = getEffectiveMaskSlots(source);
      const target = slots.find((s) => String(s.srcId) === String(srcId));
      removeSlotFromSessionVault(srcId, target?.srcTag, false);
      source._deletedSlotIds = source._deletedSlotIds instanceof Set ? source._deletedSlotIds : new Set();
      source._deletedSlotIds.add(String(srcId));
      source._customVapSlots = (source._customVapSlots || []).filter((s: any) => String(s.srcId) !== String(srcId));
      if (source._vapSlotReplacements) delete source._vapSlotReplacements[srcId];
      if (source._customMaskCanvases) delete source._customMaskCanvases[srcId];
      if (source._customMaskDataUrls) delete source._customMaskDataUrls[srcId];
      if (source._slotGeometryOverrides) delete source._slotGeometryOverrides[srcId];
      if (source._vapOrigSilhouettes) delete source._vapOrigSilhouettes[srcId];
      if (target?.assetKey) {
        if (A[target.assetKey]) delete A[target.assetKey];
        if (window.EDIT && window.EDIT[target.assetKey]) delete window.EDIT[target.assetKey];
      }
      if (Array.isArray(source._detectedEmbeddedFrames)) {
        source._detectedEmbeddedFrames = source._detectedEmbeddedFrames.map((df: any) =>
          String(df.linkedSlotId || '') === String(srcId) ? { ...df, linkedSlotId: undefined } : df
        );
      }
      if (String((window as any).__selectedVapMaskId || '') === String(srcId)) {
        (window as any).__selectedVapMaskId = null;
      }
      source._hasMaskEdits = true;

      // Unlink Composer layer if attached
      const st: ProjectComposerState | undefined = (window as any).__projectComposerState;
      if (st && target?.linkedComposerLayerId) {
        const hasMatch = st.overlays.some((o) => o.id === target.linkedComposerLayerId && o.isVapMask);
        if (hasMatch && typeof (window as any).__setProjectComposerState === 'function') {
          (window as any).__setProjectComposerState({
            ...st,
            overlays: st.overlays.map((o) =>
              o.id === target.linkedComposerLayerId
                ? { ...o, isVapMask: false, linkedMaskSlotId: undefined }
                : o
            ),
          });
        }
      }

      renderAssetCards(($('#q') as HTMLInputElement)?.value || '');
      setupVapDynamicMasksUI(source, source.vid || null, source.meta || null);
      repaintVapStageNow(source);
      emitVapMasksChange(source);
    };

    (window as any).__updateVapMaskFrame = (
      srcId: string,
      frame: [number, number, number, number]
    ) => {
      const source = S;
      if (!source) return;
      const sw = Math.max(16, source.w || 300);
      const sh = Math.max(16, source.h || 300);
      const nw = Math.max(8, Math.min(sw, Math.round(frame[2])));
      const nh = Math.max(8, Math.min(sh, Math.round(frame[3])));
      const nx = Math.max(0, Math.min(sw - nw, Math.round(frame[0])));
      const ny = Math.max(0, Math.min(sh - nh, Math.round(frame[1])));
      source._slotGeometryOverrides = source._slotGeometryOverrides || {};
      source._slotGeometryOverrides[srcId] = {
        ...(source._slotGeometryOverrides[srcId] || {}),
        w: nw,
        h: nh,
        defaultFrame: [nx, ny, nw, nh],
        hasCustomFrame: true,
      };
      source._hasMaskEdits = true;
      repaintVapStageNow(source);
      emitVapMasksChange(source);
    };

    (window as any).__updateVapEmbeddedFrameBox = (
      frameId: string,
      box: [number, number, number, number]
    ) => {
      const source = S;
      if (!source) return;
      const sw = Math.max(16, source.w || 300);
      const sh = Math.max(16, source.h || 300);
      const nw = Math.max(8, Math.min(sw, Math.round(box[2])));
      const nh = Math.max(8, Math.min(sh, Math.round(box[3])));
      const nx = Math.max(0, Math.min(sw - nw, Math.round(box[0])));
      const ny = Math.max(0, Math.min(sh - nh, Math.round(box[1])));
      source._embeddedFrameOverrides = source._embeddedFrameOverrides || {};
      source._embeddedFrameOverrides[frameId] = {
        ...(source._embeddedFrameOverrides[frameId] || { id: frameId }),
        customFrame: [nx, ny, nw, nh],
        offsetX: 0,
        offsetY: 0,
        scale: 1,
      };
      source._hasMaskEdits = true;
      const dimEl = document.querySelector(`#vapDynamicMasksPanel [data-vap-frame-dims="${frameId}"]`);
      if (dimEl) {
        dimEl.textContent = `${nw}×${nh} · (${nx},${ny})`;
      }
      repaintVapStageNow(source);
    };

    function buildDummyPreviewThumbUrl(dm: VapDetectedDummyMask): string {
      const [_, __, dw, dh] = dm.frame;
      const cv = mk(Math.max(2, dw), Math.max(2, dh));
      const cx2 = cv.getContext('2d')!;
      const idata = cx2.createImageData(Math.max(2, dw), Math.max(2, dh));
      const src = dm.silhouetteRgba;
      const rgb = dm.fillRgb || [192, 132, 252];
      const d = idata.data;
      const len = Math.min(d.length, src.length);
      for (let i = 0; i < len; i += 4) {
        if (src[i] > 128) {
          d[i] = rgb[0];
          d[i + 1] = rgb[1];
          d[i + 2] = rgb[2];
          d[i + 3] = 235;
        }
      }
      cx2.putImageData(idata, 0, 0);
      return cv.toDataURL('image/png');
    }

    function convertDetectedDummyMask(
      source: any,
      dm: VapDetectedDummyMask,
      mode: 'convert' | 'convertAndReplace' | 'eraseOnly'
    ) {
      if (!source || !dm) return;
      source._dummyMaskErasures = Array.isArray(source._dummyMaskErasures) ? source._dummyMaskErasures : [];
      source._convertedDummyIds = source._convertedDummyIds instanceof Set ? source._convertedDummyIds : new Set();
      source._customVapSlots = Array.isArray(source._customVapSlots) ? source._customVapSlots : [];
      source._customMaskCanvases = source._customMaskCanvases || {};
      source._customMaskDataUrls = source._customMaskDataUrls || {};

      const erasure: VapDummyErasureRegion = {
        id: dm.id,
        kind: dm.kind,
        frame: dm.frame,
        fillRgb: dm.fillRgb,
        silhouetteRgba: dm.silhouetteRgba,
      };
      source._dummyMaskErasures = source._dummyMaskErasures.filter((e: any) => e.id !== dm.id);
      source._dummyMaskErasures.push(erasure);
      source._convertedDummyIds.add(dm.id);
      source._detectedDummyMasks = (source._detectedDummyMasks || []).filter((x: any) => x.id !== dm.id);
      source._hasMaskEdits = true;

      if (mode === 'eraseOnly') {
        setupVapDynamicMasksUI(source, source.vid || null, source.meta || null);
        repaintVapStageNow(source);
        emitVapMasksChange(source);
        toast(`🧹 تم مسح "${dm.labelAr}" نظيفاً من الفيديو`);
        return;
      }

      const [fx, fy, fw, fh] = dm.frame;
      const silCanvas = mk(Math.max(2, fw), Math.max(2, fh));
      const silCtx = silCanvas.getContext('2d')!;
      silCtx.putImageData(new ImageData(new Uint8ClampedArray(dm.silhouetteRgba), Math.max(2, fw), Math.max(2, fh)), 0, 0);
      const silDataUrl = silCanvas.toDataURL('image/png');

      const existingSlots = getEffectiveMaskSlots(source);
      const existingTags = new Set(existingSlots.map((s) => s.srcTag));
      let idx = 1;
      while (existingTags.has(`avatar${idx}`)) idx++;
      const srcTag = `avatar${idx}`;
      const nextId = buildNextSlotId([...(source?.meta?.dynamicSlots || []), ...(source._customVapSlots || [])]);
      const maxZ = existingSlots.length ? Math.max(...existingSlots.map((s) => Number(s.z ?? 0))) : -1;

      const newSlot = makeCustomVapSlot({
        srcId: nextId,
        srcType: 'img',
        srcTag,
        x: fx,
        y: fy,
        w: fw,
        h: fh,
        fitType: 'cover',
        shapePreset: 'customImage',
        maskSilhouetteDataUrl: silDataUrl,
        z: maxZ + 1,
      });
      newSlot.hasCustomFrame = true;
      newSlot.hasCustomShape = true;
      newSlot.fillColor = 'transparent';

      source._customVapSlots.push(newSlot);
      source._customMaskCanvases[newSlot.srcId] = silCanvas;
      source._customMaskDataUrls[newSlot.srcId] = silDataUrl;
      (window as any).__selectedVapMaskId = newSlot.srcId;
      (window as any).__vapShowMaskGuides = true;

      setupVapDynamicMasksUI(source, source.vid || null, source.meta || null);
      repaintVapStageNow(source);
      emitVapMasksChange(source);
      toast(`🎭 تم تحويل "${dm.labelAr}" إلى قناع نظيف (${srcTag})`);

      if (mode === 'convertAndReplace') {
        const inp = document.createElement('input');
        inp.type = 'file';
        inp.accept = 'image/*';
        inp.onchange = () => {
          const file = inp.files?.[0];
          if (!file) return;
          const reader = new FileReader();
          reader.onload = async () => {
            const dataUrl = String(reader.result || '');
            if (!dataUrl) return;
            A[newSlot.assetKey] = dataUrl;
            const prev = source._vapSlotReplacements?.[newSlot.srcId] || {};
            if (!prev.fitMode) prev.fitMode = 'cover';
            source._vapSlotReplacements[newSlot.srcId] = prev;
            source._bakeReplacedSlots = true;
            source._hasMaskEdits = true;
            await applyEdit(dataUrl, newSlot.assetKey);
            setupVapDynamicMasksUI(source, source.vid || null, source.meta || null);
            repaintVapStageNow(source);
            toast(`✅ تم وضع الصورة داخل القناع النظيف "${srcTag}"`);
          };
          reader.readAsDataURL(file);
        };
        inp.click();
      }
    }

    function ingestDetectedVapEmbeddedFramesFromRgba(
      source: any,
      rgba: Uint8ClampedArray | Uint8Array,
      cw: number,
      ch: number,
      slots: any[]
    ): VapDetectedEmbeddedFrame[] {
      if (!source || !rgba || cw < 16 || ch < 16) return [];
      const rawEmbedded =
        !slots || slots.length === 0
          ? detectVapEmbeddedFramesFromRgba(rgba, cw, ch, slots || []).filter((f) => f.isIsolatedFrame)
          : [];
      source._detectedEmbeddedFrames = rawEmbedded;
      for (const k of Object.keys(A)) {
        if (k.startsWith('vap_frame_')) delete A[k];
      }

      // Auto-detect cutout holes and solid-color dummy placeholder masks
      const erasures: VapDummyErasureRegion[] = Array.isArray(source._dummyMaskErasures) ? source._dummyMaskErasures : [];
      const convertedSet: Set<string> = source._convertedDummyIds instanceof Set ? source._convertedDummyIds : new Set();
      const rawDummies = detectDummyMasksFromRgba(rgba, cw, ch, slots || []);
      const filteredDummies = rawDummies.filter((dm) => {
        if (convertedSet.has(dm.id)) return false;
        const [dx, dy, dw, dh] = dm.frame;
        const cx = dx + dw / 2;
        const cy = dy + dh / 2;
        for (const er of erasures) {
          const [ex, ey, ew, eh] = er.frame;
          if (cx >= ex && cx <= ex + ew && cy >= ey && cy <= ey + eh) return false;
        }
        return true;
      });
      source._detectedDummyMasks = filteredDummies;
      source._detectedDummyThumbs = source._detectedDummyThumbs || {};
      for (const dm of filteredDummies) {
        source._detectedDummyThumbs[dm.id] = buildDummyPreviewThumbUrl(dm);
      }

      updateInfoDynamicMasksSummary(source);
      return rawEmbedded;
    }
    (window as any).__ingestDetectedVapEmbeddedFramesFromRgba = ingestDetectedVapEmbeddedFramesFromRgba;

    (window as any).__uploadSvgaFrameInMasksBundle = () => {
      const inp = document.createElement('input');
      inp.type = 'file';
      inp.accept = '.svga,application/octet-stream';
      inp.onchange = async () => {
        const file = inp.files?.[0];
        if (!file) return;
        if (!S) {
          await load(file);
          toast('✅ تم تحميل ملف SVGA الأساسي للمشروع');
          return;
        }
        const loader = (window as any).__loadSecondaryOverlayFile;
        if (typeof loader !== 'function') {
          toast('❌ محرك الطبقات الإضافية غير جاهز بعد');
          return;
        }
        const addedLayer = await loader(file, undefined, {
          zOrder: 'above',
          fitMode: 'contain',
          keepActiveTarget: true,
        });
        if (addedLayer) {
          const moved = (window as any).__ensureMasksBehindAddedFrames?.('abovePrimary') || 0;
          if (S) {
            setupVapDynamicMasksUI(S, S.vid || null, S.meta || null);
            repaintVapStageNow(S);
            emitVapMasksChange(S);
          }
          toast(
            moved > 0
              ? `✅ تمت إضافة ملف SVGA "${addedLayer.name}" وتثبيت الأقنعة خلفه`
              : `✅ تمت إضافة ملف SVGA "${addedLayer.name}" فوق الأقنعة`
          );
        }
      };
      inp.click();
    };

    async function scanVapEmbeddedVideoFrames(
      source: any,
      m: HTMLVideoElement | null | undefined,
      clamped: any,
      forceToast = false
    ): Promise<VapDetectedEmbeddedFrame[]> {
      const M = clamped || source?.meta;
      if (!source || !m || !M || !Array.isArray(M.c) || !Array.isArray(M.a)) return [];
      const [cx, cy, cw, ch] = M.c;
      const [ax, ay, aw, ah] = M.a;
      if (cw < 16 || ch < 16) return [];

      const extractAtCurrentTime = (): { rgba: Uint8ClampedArray; visibleCount: number } | null => {
        if (m.readyState < 2) return null;
        const sc = mk(cw, ch);
        const sx = sc.getContext('2d', { willReadFrequently: true })!;
        sx.clearRect(0, 0, cw, ch);
        sx.drawImage(m, cx, cy, cw, ch, 0, 0, cw, ch);
        const C = sx.getImageData(0, 0, cw, ch);
        sx.clearRect(0, 0, cw, ch);
        sx.drawImage(m, ax, ay, aw, ah, 0, 0, cw, ch);
        const A_alpha = sx.getImageData(0, 0, cw, ch);
        const d = C.data;
        let visibleCount = 0;
        for (let i = 0; i < d.length; i += 4) {
          const a = A_alpha.data[i];
          d[i + 3] = a;
          if (a > 0 && a < 255) {
            const k = 255 / a;
            d[i] = Math.min(255, d[i] * k);
            d[i + 1] = Math.min(255, d[i + 1] * k);
            d[i + 2] = Math.min(255, d[i + 2] * k);
          }
          if (a >= 32 && (d[i] >= 12 || d[i + 1] >= 12 || d[i + 2] >= 12 || a >= 70)) {
            visibleCount++;
          }
        }
        return { rgba: d, visibleCount };
      };

      let snap = extractAtCurrentTime();
      const minPixels = Math.max(80, cw * ch * 0.015);
      // Only perform seeking scan if forced by user or video is paused; during live startup playback,
      // vapDraw's passive non-seeking frame scanner captures the first active frame smoothly without stuttering playback.
      if (
        (!snap || snap.visibleCount < minPixels) &&
        (forceToast || m.paused) &&
        Number.isFinite(m.duration) &&
        m.duration > 0.15
      ) {
        const origTime = m.currentTime;
        const wasPaused = m.paused;
        for (const ratio of [0.35, 0.55, 0.2]) {
          if (source !== S) return [];
          try {
            await seekVideo(m, Math.min(m.duration - 0.05, Math.max(0.05, m.duration * ratio)));
            const candidate = extractAtCurrentTime();
            if (candidate && (!snap || candidate.visibleCount > snap.visibleCount)) {
              snap = candidate;
            }
            if (snap && snap.visibleCount >= minPixels) break;
          } catch (_) {}
        }
        try {
          if (source === S) {
            await seekVideo(m, origTime);
            if (!wasPaused && !source.paused) void m.play().catch(() => {});
          }
        } catch (_) {}
      }

      if (!snap || snap.visibleCount === 0) {
        if (forceToast) toast('⚠️ اللقطة الحالية فارغة — قدم الفيديو قليلاً ثم اضغط فحص الإطارات');
        return [];
      }

      const slots = getEffectiveMaskSlots(source);
      const detected = ingestDetectedVapEmbeddedFramesFromRgba(source, snap.rgba, cw, ch, slots);
      if (forceToast) {
        const isolatedCount = detected.filter((d) => d.isIsolatedFrame).length;
        const dummyCount = (source._detectedDummyMasks || []).length;
        toast(
          detected.length > 0 || dummyCount > 0
            ? `✅ تم التعرف على ${detected.length} إطار/مشهد (${isolatedCount} إطار منفصل) و ${dummyCount} قناع وهمي`
            : 'لم يتم العثور على إطارات أو أقنعة وهمية في هذه اللقطة'
        );
      }
      return detected;
    }
    (window as any).__scanVapEmbeddedVideoFrames = scanVapEmbeddedVideoFrames;

    function setupVapDynamicMasksUI(source: any, m: HTMLVideoElement | null | undefined, clamped: any) {
      const panel = document.getElementById('vapDynamicMasksPanel');
      if (!source) {
        if (panel) {
          panel.style.display = 'none';
          panel.innerHTML = '';
        }
        return;
      }
      source._vapSlotReplacements = source._vapSlotReplacements || {};
      source._vapOrigSilhouettes = source._vapOrigSilhouettes || {};
      source._customVapSlots = source._customVapSlots || [];
      source._customMaskCanvases = source._customMaskCanvases || {};
      source._customMaskDataUrls = source._customMaskDataUrls || {};
      source._slotGeometryOverrides = source._slotGeometryOverrides || {};
      source._detectedEmbeddedFrames = source._detectedEmbeddedFrames || [];
      source._embeddedFrameThumbnails = source._embeddedFrameThumbnails || {};
      source._embeddedFrameOverrides = source._embeddedFrameOverrides || {};
      source._detectedDummyMasks = source._detectedDummyMasks || [];
      source._dummyMaskErasures = source._dummyMaskErasures || [];
      if (!(source._convertedDummyIds instanceof Set)) source._convertedDummyIds = new Set();
      if (!(source._deletedSlotIds instanceof Set)) source._deletedSlotIds = new Set();
      if (source._preserveMasksOnExport === undefined) source._preserveMasksOnExport = true;
      if (source._bakeReplacedSlots === undefined) source._bakeReplacedSlots = true;

      const slots = getEffectiveMaskSlots(source);
      const detectedFrames: VapDetectedEmbeddedFrame[] = source._detectedEmbeddedFrames || [];
      const detectedDummies: VapDetectedDummyMask[] = source._detectedDummyMasks || [];
      const isVapVideo = Boolean(clamped || source.meta);

      if (isVapVideo) {
        for (const k of Object.keys(A)) {
          if (k.startsWith('mask_') || k.startsWith('vap_frame_')) delete A[k];
        }
        for (const slot of slots) {
          const silUrl = buildVapMaskSilhouetteDataUrl(m, slot, source);
          source._vapOrigSilhouettes[slot.srcId] = silUrl;
          const rep = source._vapSlotReplacements[slot.srcId];
          A[slot.assetKey] = rep && rep.active && rep.dataUrl ? rep.dataUrl : silUrl;
        }
        for (const df of detectedFrames) {
          if (!df.isIsolatedFrame) continue;
          const ov = source._embeddedFrameOverrides[df.id];
          const thumbUrl = ov?.replacementDataUrl || source._embeddedFrameThumbnails[df.id];
          if (thumbUrl) A[df.assetKey] = thumbUrl;
        }
        renderAssetCards(($('#q') as HTMLInputElement)?.value || '');
      } else {
        for (const slot of slots) {
          const silUrl = buildVapMaskSilhouetteDataUrl(null, slot, source);
          source._vapOrigSilhouettes[slot.srcId] = silUrl;
        }
      }

      if (m && isVapVideo && !source._vapEmbeddedFramesScanHooked) {
        source._vapEmbeddedFramesScanHooked = true;
        const triggerInitialFrameScan = () => {
          m.removeEventListener('loadeddata', triggerInitialFrameScan);
          m.removeEventListener('canplay', triggerInitialFrameScan);
          if (source !== S || m.readyState < 2) return;
          for (const slot of getEffectiveMaskSlots(source)) {
            const silUrl = buildVapMaskSilhouetteDataUrl(m, slot, source);
            source._vapOrigSilhouettes[slot.srcId] = silUrl;
            const rep = source._vapSlotReplacements[slot.srcId];
            if (!rep || !rep.active) {
              A[slot.assetKey] = silUrl;
              const thumbEl = document.querySelector(`#vapDynamicMasksPanel [data-vap-thumb="${slot.srcId}"]`) as HTMLImageElement | null;
              if (thumbEl) thumbEl.src = silUrl;
            }
          }
          if (!source._detectedEmbeddedFrames || source._detectedEmbeddedFrames.length === 0) {
            void scanVapEmbeddedVideoFrames(source, m, clamped || source.meta, false);
          } else {
            renderAssetCards(($('#q') as HTMLInputElement)?.value || '');
          }
        };
        if (m.readyState >= 2) {
          setTimeout(triggerInitialFrameScan, 30);
        } else {
          m.addEventListener('loadeddata', triggerInitialFrameScan);
          m.addEventListener('canplay', triggerInitialFrameScan);
        }
      }

      updateInfoDynamicMasksSummary(source);
      emitVapMasksChange(source);

      if (!panel) return;
      panel.style.display = 'block';
      const guidesOn = Boolean((window as any).__vapShowMaskGuides);
      const selectedId = String((window as any).__selectedVapMaskId || '');
      const addFormOpen = Boolean(source._vapAddFormOpen);
      const activeTab: 'all' | 'frames' | 'masks' = source._vapPanelTab || 'all';
      const showFramesSection = isVapVideo && (activeTab === 'all' || activeTab === 'frames');
      const showMasksSection = activeTab === 'all' || activeTab === 'masks';

      const draftTagDefault = (() => {
        const existingTags = new Set(slots.map((s) => s.srcTag));
        let idx = 1;
        while (existingTags.has(`avatar${idx}`)) idx++;
        return `avatar${idx}`;
      })();
      const defImgW = Math.max(40, Math.min(source.w || 300, Math.round((source.w || 300) * 0.42)));
      const defImgH = defImgW;
      const defImgX = Math.max(0, Math.round(((source.w || 300) - defImgW) / 2));
      const defImgY = Math.max(0, Math.round(((source.h || 300) - defImgH) * 0.3));
      // Display stack front-to-back (top item = highest Z / drawn last / in front)
      const displaySlots = [...slots].reverse();

      panel.innerHTML = `
        <div style="
          background: rgba(19, 17, 32, 0.95);
          border: 1px solid rgba(168, 85, 247, 0.35);
          border-radius: 12px;
          padding: 9px;
          display: flex;
          flex-direction: column;
          gap: 7px;
        ">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:5px;flex-wrap:wrap;">
            <div style="font-size:11.5px;font-weight:800;color:#e9d5ff;display:flex;align-items:center;gap:5px;">
              <span>🎭 إطارات وأقنعة الفيديو</span>
              <span data-vap-slots-count style="background:rgba(168,85,247,0.22);color:#d8b4fe;padding:1px 6px;border-radius:6px;font-size:10px;">${slots.length + detectedFrames.length}</span>
            </div>
            <div style="display:flex;gap:4px;align-items:center;">
              ${
                isVapVideo
                  ? `<button type="button" id="vapRescanFramesBtn" style="
                      padding: 3px 7px;
                      font-size: 10px;
                      font-weight: 700;
                      border-radius: 7px;
                      cursor: pointer;
                      border: 1px solid rgba(16, 185, 129, 0.5);
                      background: rgba(16, 185, 129, 0.16);
                      color: #6ee7b7;
                      white-space: nowrap;
                    " title="التعرف على الإطارات والطبقات المحطوطة داخل الفيديو في هذه اللقطة">🔍 فحص الإطارات</button>`
                  : ''
              }
              <button type="button" id="vapOpenComposerMasksBtn" style="
                padding: 3px 7px;
                font-size: 10px;
                font-weight: 700;
                border-radius: 7px;
                cursor: pointer;
                border: 1px solid rgba(56, 189, 248, 0.5);
                background: rgba(14, 165, 233, 0.16);
                color: #bae6fd;
                white-space: nowrap;
              " title="فتح حزمة التحكم الموحدة في الأقنعة داخل قائمة تحريك المشروع">🎛️ حزمة الأقنعة</button>
              <button type="button" id="vapToggleAddMaskBtn" style="
                padding: 3px 7px;
                font-size: 10px;
                font-weight: 700;
                border-radius: 7px;
                cursor: pointer;
                border: 1px solid rgba(168, 85, 247, 0.5);
                background: ${addFormOpen ? 'rgba(168, 85, 247, 0.35)' : 'rgba(139, 92, 246, 0.2)'};
                color: #f3e8ff;
                white-space: nowrap;
              " title="إضافة قناع جديد">+ قناع</button>
              ${
                slots.length > 0 || detectedFrames.length > 0
                  ? `<button type="button" id="vapToggleMaskGuidesBtn" style="
                      padding: 3px 7px;
                      font-size: 11px;
                      border-radius: 7px;
                      cursor: pointer;
                      border: 1px solid ${guidesOn ? '#38bdf8' : 'rgba(255,255,255,0.14)'};
                      background: ${guidesOn ? 'rgba(56, 189, 248, 0.2)' : '#1a1a28'};
                      color: ${guidesOn ? '#7dd3fc' : '#cbd5e1'};
                    " title="${guidesOn ? 'إخفاء حدود الإطارات والأقنعة' : 'إظهار حدود الإطارات والأقنعة للتحريك بالماوس'}">👁️</button>`
                  : ''
              }
            </div>
          </div>

          ${
            isVapVideo
              ? `<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:4px;background:#11111c;padding:3px;border-radius:8px;border:1px solid rgba(255,255,255,0.07);">
                  <button type="button" data-vap-tab-btn="all" style="padding:4px 4px;font-size:10px;font-weight:700;border-radius:6px;border:none;cursor:pointer;background:${activeTab === 'all' ? 'rgba(139,92,246,0.32)' : 'transparent'};color:${activeTab === 'all' ? '#f3e8ff' : '#94a3b8'};">الكل (${slots.length + detectedFrames.length})</button>
                  <button type="button" data-vap-tab-btn="frames" style="padding:4px 4px;font-size:10px;font-weight:700;border-radius:6px;border:none;cursor:pointer;background:${activeTab === 'frames' ? 'rgba(16,185,129,0.28)' : 'transparent'};color:${activeTab === 'frames' ? '#6ee7b7' : '#94a3b8'};">🖼️ الإطارات (${detectedFrames.length})</button>
                  <button type="button" data-vap-tab-btn="masks" style="padding:4px 4px;font-size:10px;font-weight:700;border-radius:6px;border:none;cursor:pointer;background:${activeTab === 'masks' ? 'rgba(168,85,247,0.32)' : 'transparent'};color:${activeTab === 'masks' ? '#e9d5ff' : '#94a3b8'};">🎭 الأقنعة (${slots.length})</button>
                </div>`
              : ''
          }

          <div id="vapAddMaskForm" style="
            display: ${addFormOpen ? 'flex' : 'none'};
            flex-direction: column;
            gap: 6px;
            background: rgba(12, 12, 20, 0.92);
            border: 1px dashed rgba(168, 85, 247, 0.55);
            border-radius: 9px;
            padding: 8px;
          ">
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:5px;">
              <select id="vapNewMaskType" aria-label="نوع القناع" style="padding:4px 6px;font-size:11px;border-radius:6px;background:#161622;border:1px solid #2e2e44;color:#fff;">
                <option value="img">🖼️ قناع صورة</option>
                <option value="txt">🏷️ قناع اسم</option>
              </select>
              <input id="vapNewMaskTag" type="text" value="${draftTagDefault}" placeholder="avatar1" aria-label="معرف القناع" style="padding:4px 6px;font-size:11px;border-radius:6px;background:#161622;border:1px solid #2e2e44;color:#fff;min-width:0;" />
            </div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:5px;">
              <select id="vapNewMaskShape" aria-label="شكل القناع" style="padding:4px 6px;font-size:11px;border-radius:6px;background:#161622;border:1px solid #2e2e44;color:#fff;">
                <option value="circle">⚪ دائرة</option>
                <option value="roundedRect">▢ مستطيل دائري</option>
                <option value="shield">🛡️ درع</option>
                <option value="rect">⬜ مربع كامل</option>
                <option value="customImage">🖼️ صورة مخصصة</option>
              </select>
              <button type="button" id="vapNewMaskUploadShapeBtn" style="padding:4px 6px;font-size:10.5px;font-weight:700;border-radius:6px;background:#1f1f33;border:1px solid #4c3f7a;color:#e9d5ff;cursor:pointer;white-space:nowrap;">
                🎭 رفع PNG القناع
              </button>
            </div>
            <div id="vapNewMaskShapeStatus" style="font-size:10px;color:#9ca3af;display:none;align-items:center;gap:6px;"></div>
            <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:4px;">
              <label style="font-size:9px;color:#9ca3af;">X<input id="vapNewMaskX" type="number" value="${defImgX}" style="width:100%;padding:2px 4px;font-size:10px;border-radius:4px;background:#161622;border:1px solid #2e2e44;color:#fff;" /></label>
              <label style="font-size:9px;color:#9ca3af;">Y<input id="vapNewMaskY" type="number" value="${defImgY}" style="width:100%;padding:2px 4px;font-size:10px;border-radius:4px;background:#161622;border:1px solid #2e2e44;color:#fff;" /></label>
              <label style="font-size:9px;color:#9ca3af;">W<input id="vapNewMaskW" type="number" value="${defImgW}" min="8" style="width:100%;padding:2px 4px;font-size:10px;border-radius:4px;background:#161622;border:1px solid #2e2e44;color:#fff;" /></label>
              <label style="font-size:9px;color:#9ca3af;">H<input id="vapNewMaskH" type="number" value="${defImgH}" min="8" style="width:100%;padding:2px 4px;font-size:10px;border-radius:4px;background:#161622;border:1px solid #2e2e44;color:#fff;" /></label>
            </div>
            <button type="button" id="vapConfirmAddMaskBtn" style="
              padding:5px 10px;
              font-size:11px;
              font-weight:800;
              border-radius:7px;
              border:1px solid #22c55e;
              background:rgba(16, 185, 129, 0.22);
              color:#86efac;
              cursor:pointer;
            ">✅ إضافة القناع</button>
          </div>

          ${
            detectedDummies.length > 0
              ? `
            <div style="
              display:flex;
              flex-direction:column;
              gap:5px;
              background:rgba(48, 12, 34, 0.55);
              border:1px solid rgba(244, 114, 182, 0.42);
              border-radius:9px;
              padding:7px;
            ">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:4px;">
                <span style="font-size:10.5px;font-weight:800;color:#f9a8d4;display:flex;align-items:center;gap:4px;">
                  <span>🎯 أقنعة وهمية مكتشفة تلقائياً</span>
                  <span style="background:rgba(244,114,182,0.22);color:#fbcfe8;padding:0 5px;border-radius:5px;font-size:9.5px;">${detectedDummies.length}</span>
                </span>
              </div>
              ${detectedDummies
                .map((dm) => {
                  const dmThumb = source._detectedDummyThumbs?.[dm.id] || '';
                  const dmKind = dm.kind === 'chroma_dummy' ? 'قناع لوني وهمي' : 'فراغ مفرغ داخل الإطار';
                  return `
                    <div data-vap-dummy-card="${dm.id}" style="
                      background:rgba(15, 11, 20, 0.92);
                      border:1px solid rgba(244, 114, 182, 0.35);
                      border-radius:8px;
                      padding:6px;
                      display:flex;
                      flex-direction:column;
                      gap:5px;
                    ">
                      <div style="display:flex;align-items:center;gap:6px;min-width:0;">
                        <div style="width:30px;height:30px;border-radius:6px;overflow:hidden;flex-shrink:0;border:1px solid rgba(244,114,182,0.45);background:repeating-conic-gradient(#232334 0 25%, #171723 0 50%) 0 0 / 8px 8px;display:grid;place-items:center;">
                          ${dmThumb ? `<img src="${dmThumb}" alt="${dm.labelAr}" style="max-width:100%;max-height:100%;object-fit:contain;" />` : ''}
                        </div>
                        <div style="flex:1;min-width:0;">
                          <div style="font-size:10.5px;font-weight:800;color:#fce7f3;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${dm.labelAr}</div>
                          <div style="font-size:9px;color:#f472b6;font-variant-numeric:tabular-nums;">${dmKind} · ${dm.frame[2]}×${dm.frame[3]} · (${dm.frame[0]},${dm.frame[1]})</div>
                        </div>
                      </div>
                      <div style="display:flex;align-items:center;gap:3px;flex-wrap:wrap;">
                        <button type="button" data-vap-dummy-convert="${dm.id}" style="flex:1;height:21px;padding:0 5px;border-radius:5px;border:1px solid rgba(168,85,247,0.5);background:rgba(139,92,246,0.22);color:#e9d5ff;font-size:9.5px;font-weight:700;cursor:pointer;white-space:nowrap;">🎭 تحويل لقناع نظيف</button>
                        <button type="button" data-vap-dummy-replace="${dm.id}" style="flex:1;height:21px;padding:0 5px;border-radius:5px;border:1px solid rgba(16,185,129,0.45);background:rgba(16,185,129,0.18);color:#a7f3d0;font-size:9.5px;font-weight:700;cursor:pointer;white-space:nowrap;">📁 إزالة + صورة</button>
                        <button type="button" data-vap-dummy-erase="${dm.id}" title="مسح القناع الوهمي من الفيديو فقط" style="height:21px;padding:0 6px;border-radius:5px;border:1px solid rgba(239,68,68,0.4);background:rgba(239,68,68,0.14);color:#fca5a5;font-size:9.5px;font-weight:700;cursor:pointer;white-space:nowrap;">🧹 مسح الوهمي</button>
                      </div>
                    </div>
                  `;
                })
                .join('')}
            </div>
          `
              : ''
          }

          ${
            showFramesSection
              ? `
            <div style="
              display:flex;
              flex-direction:column;
              gap:5px;
              background:rgba(6, 24, 20, 0.55);
              border:1px solid rgba(16, 185, 129, 0.28);
              border-radius:9px;
              padding:7px;
            ">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:4px;">
                <span style="font-size:10.5px;font-weight:800;color:#6ee7b7;display:flex;align-items:center;gap:4px;">
                  <span>🖼️ إطارات وطبقات الفيديو (غير الأقنعة)</span>
                  <span style="background:rgba(16,185,129,0.22);color:#a7f3d0;padding:0 5px;border-radius:5px;font-size:9.5px;">${detectedFrames.length}</span>
                </span>
              </div>
              ${
                detectedFrames.length === 0
                  ? `<div style="font-size:10px;color:#94a3b8;padding:4px 2px;">اضغط <b>🔍 فحص الإطارات</b> للتعرف تلقائياً على إطار الصورة وإطار الاسم والطبقات المدمجة داخل الفيديو.</div>`
                  : `<div style="display:flex;flex-direction:column;gap:5px;">
                      ${detectedFrames
                        .map((df) => {
                          const ov: VapEmbeddedFrameOverride = source._embeddedFrameOverrides?.[df.id] || { id: df.id };
                          const isHidden = Boolean(ov.hidden);
                          const isReplaced = Boolean(ov.replacementDataUrl || ov.replacementSource);
                          const isSel = selectedId === String(df.id);
                          const fBox: [number, number, number, number] = resolveEmbeddedFrameTargetBox(df.frame, ov);
                          const thumbUrl = ov.replacementDataUrl || source._embeddedFrameThumbnails?.[df.id] || A[df.assetKey] || '';
                          const geomOpen = Boolean(source._openGeomFrameIds?.[df.id]);
                          const kindBadge =
                            df.kind === 'avatar_frame'
                              ? 'إطار صورة'
                              : df.kind === 'banner_frame'
                                ? 'إطار اسم / شريط'
                                : df.kind === 'main_scene'
                                  ? 'المشهد الأساسي'
                                  : 'طبقة فيديو';
                          const badgeColor =
                            df.kind === 'avatar_frame'
                              ? '#34d399'
                              : df.kind === 'banner_frame'
                                ? '#38bdf8'
                                : df.kind === 'main_scene'
                                  ? '#a78bfa'
                                  : '#fbbf24';

                          return `
                            <div data-vap-frame-card="${df.id}" style="
                              background: ${isSel ? 'rgba(16, 185, 129, 0.14)' : 'rgba(11, 15, 22, 0.94)'};
                              border: 1px solid ${isSel ? '#fbbf24' : isHidden ? 'rgba(239,68,68,0.4)' : 'rgba(16, 185, 129, 0.32)'};
                              border-radius: 8px;
                              padding: 6px;
                              display: flex;
                              flex-direction: column;
                              gap: 5px;
                              cursor: pointer;
                              opacity: ${isHidden ? '0.6' : '1'};
                            ">
                              <div style="display:flex;align-items:center;gap:6px;min-width:0;">
                                <div data-vap-frame-replace="${df.id}" title="اضغط لاستبدال هذا الإطار بصورة من جهازك" style="
                                  width: 34px;
                                  height: 34px;
                                  border-radius: 6px;
                                  overflow: hidden;
                                  flex-shrink: 0;
                                  border: 1px solid ${isReplaced ? '#34d399' : 'rgba(255,255,255,0.16)'};
                                  background: repeating-conic-gradient(#232334 0 25%, #171723 0 50%) 0 0 / 8px 8px;
                                  display: grid;
                                  place-items: center;
                                  cursor: pointer;
                                ">
                                  <img data-vap-frame-thumb="${df.id}" src="${thumbUrl}" alt="${df.labelAr}" style="max-width:100%;max-height:100%;object-fit:contain;" />
                                </div>
                                <div style="flex:1;min-width:0;">
                                  <div style="display:flex;align-items:center;gap:4px;min-width:0;">
                                    <span style="font-size:10.5px;font-weight:800;color:${isSel ? '#fde68a' : '#ecfdf5'};overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
                                      ${df.labelAr}
                                    </span>
                                    ${isReplaced ? `<span style="font-size:8.5px;background:rgba(16,185,129,0.22);color:#6ee7b7;padding:0 4px;border-radius:4px;">مستبدل</span>` : ''}
                                  </div>
                                  <div style="font-size:9px;color:${badgeColor};font-variant-numeric:tabular-nums;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" data-vap-frame-dims="${df.id}">
                                    ${kindBadge} · ${Math.round(fBox[2])}×${Math.round(fBox[3])} · (${Math.round(fBox[0])},${Math.round(fBox[1])})
                                  </div>
                                </div>
                              </div>

                              <div style="display:flex;align-items:center;gap:3px;flex-wrap:wrap;">
                                <button type="button" data-vap-frame-replace-btn="${df.id}" title="استبدال هذا الإطار بصورة شفافة PNG" style="flex:1;height:21px;padding:0 5px;border-radius:5px;border:1px solid rgba(16,185,129,0.4);background:rgba(16,185,129,0.16);color:#a7f3d0;font-size:9.5px;font-weight:700;cursor:pointer;white-space:nowrap;">📁 استبدال</button>
                                <button type="button" data-vap-frame-dl="${df.id}" title="تنزيل هذا الإطار كصورة PNG شفافة" style="height:21px;padding:0 6px;border-radius:5px;border:1px solid rgba(56,189,248,0.35);background:rgba(14,165,233,0.15);color:#bae6fd;font-size:9.5px;font-weight:700;cursor:pointer;white-space:nowrap;">⬇ PNG</button>
                                <button type="button" data-vap-frame-hide="${df.id}" title="${isHidden ? 'إظهار الإطار في الفيديو' : 'إخفاء/مسح هذا الإطار من الفيديو'}" style="height:21px;padding:0 6px;border-radius:5px;border:1px solid ${isHidden ? 'rgba(239,68,68,0.5)' : 'rgba(255,255,255,0.12)'};background:${isHidden ? 'rgba(239,68,68,0.2)' : '#1b1b2b'};color:${isHidden ? '#fca5a5' : '#cbd5e1'};font-size:9.5px;font-weight:700;cursor:pointer;white-space:nowrap;">${isHidden ? '🚫 مخفي' : '👁️ إخفاء'}</button>
                                ${
                                  df.isIsolatedFrame
                                    ? `<button type="button" data-vap-frame-mkslot="${df.id}" title="إنشاء قناع ديناميكي مطابق داخل هذا الإطار" style="height:21px;padding:0 5px;border-radius:5px;border:1px solid rgba(168,85,247,0.4);background:rgba(139,92,246,0.18);color:#e9d5ff;font-size:9.5px;font-weight:700;cursor:pointer;white-space:nowrap;">+🎭 قناع</button>`
                                    : ''
                                }
                                <button type="button" data-vap-frame-geom-toggle="${df.id}" title="تحريك وتغيير أبعاد الإطار" style="width:21px;height:21px;border-radius:5px;border:1px solid ${geomOpen ? '#10b981' : 'rgba(255,255,255,0.1)'};background:${geomOpen ? 'rgba(16,185,129,0.25)' : '#1b1b2b'};color:#e2e8f0;font-size:10px;cursor:pointer;display:grid;place-items:center;">⚙</button>
                              </div>

                              <div data-vap-frame-geom-box="${df.id}" style="
                                display: ${geomOpen ? 'flex' : 'none'};
                                flex-direction: column;
                                gap: 4px;
                                padding: 5px;
                                border-radius: 6px;
                                background: rgba(8, 11, 16, 0.92);
                                border: 1px solid rgba(16, 185, 129, 0.28);
                              ">
                                <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:4px;">
                                  <label style="font-size:9px;color:#9ca3af;">X<input type="number" data-vap-frame-x="${df.id}" value="${Math.round(fBox[0])}" style="width:100%;padding:2px 4px;font-size:10px;border-radius:4px;background:#161622;border:1px solid #2e2e44;color:#fff;" /></label>
                                  <label style="font-size:9px;color:#9ca3af;">Y<input type="number" data-vap-frame-y="${df.id}" value="${Math.round(fBox[1])}" style="width:100%;padding:2px 4px;font-size:10px;border-radius:4px;background:#161622;border:1px solid #2e2e44;color:#fff;" /></label>
                                  <label style="font-size:9px;color:#9ca3af;">W<input type="number" data-vap-frame-w="${df.id}" value="${Math.round(fBox[2])}" min="8" style="width:100%;padding:2px 4px;font-size:10px;border-radius:4px;background:#161622;border:1px solid #2e2e44;color:#fff;" /></label>
                                  <label style="font-size:9px;color:#9ca3af;">H<input type="number" data-vap-frame-h="${df.id}" value="${Math.round(fBox[3])}" min="8" style="width:100%;padding:2px 4px;font-size:10px;border-radius:4px;background:#161622;border:1px solid #2e2e44;color:#fff;" /></label>
                                </div>
                                <div style="display:flex;gap:4px;">
                                  <button type="button" data-vap-frame-geom-save="${df.id}" style="flex:1;padding:3px 7px;font-size:10px;font-weight:700;border-radius:5px;border:1px solid #10b981;background:rgba(16,185,129,0.22);color:#ecfdf5;cursor:pointer;">💾 حفظ المكان والمقاس</button>
                                  <button type="button" data-vap-frame-reset="${df.id}" style="padding:3px 7px;font-size:10px;border-radius:5px;border:1px solid #323248;background:#1c1c2b;color:#fde68a;cursor:pointer;" title="استعادة الإطار الأصلي">↺ استعادة</button>
                                </div>
                              </div>
                            </div>
                          `;
                        })
                        .join('')}
                    </div>`
              }
            </div>
          `
              : ''
          }

          ${
            showMasksSection
              ? `
            <div style="display:flex;flex-direction:column;gap:6px;">
              ${
                isVapVideo && activeTab === 'all'
                  ? `<div style="display:flex;align-items:center;justify-content:space-between;padding:2px 2px 0;">
                      <span style="font-size:10.5px;font-weight:800;color:#d8b4fe;">🎭 الأقنعة الديناميكية (mFrame) (${slots.length})</span>
                    </div>`
                  : ''
              }
              ${
                isVapVideo && slots.length > 0
                  ? `<label style="display:flex;align-items:center;justify-content:space-between;gap:6px;padding:4px 7px;border-radius:7px;background:rgba(255,255,255,0.03);border:1px solid rgba(255,255,255,0.08);font-size:10px;color:#cbd5e1;cursor:pointer;">
                      <span>تضمين الصور المستبدلة داخل الفيديو (Bake)</span>
                      <input type="checkbox" id="vapBakeReplacedToggle" ${source._bakeReplacedSlots !== false ? 'checked' : ''} />
                    </label>`
                  : ''
              }
              ${
                slots.length === 0
                  ? `<div style="font-size:10px;color:#94a3b8;padding:2px;">لا توجد أقنعة مضافة حالياً — اضغط <b>+ قناع</b> أو <b>+🎭 قناع</b> من أي إطار أعلاه.</div>`
                  : ''
              }
              ${displaySlots
                .map((slot: any, visIdx: number) => {
                  const rep = source._vapSlotReplacements[slot.srcId] || {};
                  const isActive = Boolean(rep.active);
                  const isSelected = selectedId === String(slot.srcId);
                  const thumbSrc =
                    (rep.active && rep.dataUrl) ||
                    source._vapOrigSilhouettes?.[slot.srcId] ||
                    A[slot.assetKey] ||
                    '';
                  const isTxt = Boolean(slot.isTextSlot);
                  const typeBadgeColor = isTxt ? '#38bdf8' : '#c084fc';
                  const fitMode = rep.fitMode || slot.fitType || 'fitXY';
                  const useMask = rep.useMask !== false;
                  const fRect = slot.defaultFrame || [0, 0, slot.w, slot.h];
                  const geomOpen = Boolean(source._openGeomSlotIds?.[slot.srcId]);
                  const currentShape = slot.shapePreset || (source._customMaskCanvases?.[slot.srcId] ? 'customImage' : isTxt ? 'roundedRect' : 'circle');
                  const depthBand = resolveMaskDepthBand(slot);
                  const prevBand = visIdx > 0 ? resolveMaskDepthBand(displaySlots[visIdx - 1]) : null;
                  const showGiftDividerBefore =
                    (depthBand === 'behindPrimary' || depthBand === 'belowOverlays') &&
                    (visIdx === 0 || (prevBand !== 'behindPrimary' && prevBand !== 'belowOverlays'));
                  const isBehindProj = depthBand === 'behindPrimary' || depthBand === 'belowOverlays';
                  const canMoveUp = visIdx > 0;
                  const canMoveDown = visIdx < displaySlots.length - 1;
                  const currentFill = String((slot as any).fillColor || 'transparent');
                  const isColored = Boolean(parseHexColorRgb(currentFill));

                  return `
                    ${
                      showGiftDividerBefore
                        ? `<div data-vap-gift-divider="1" style="display:flex;align-items:center;gap:6px;margin:2px 0;font-size:9.5px;font-weight:800;color:#fbbf24;opacity:0.9;">
                            <span style="flex:1;height:1px;background:rgba(251,191,36,0.35);"></span>
                            <span>🎁 جسم الهدية الأساسية</span>
                            <span style="flex:1;height:1px;background:rgba(251,191,36,0.35);"></span>
                          </div>`
                        : ''
                    }
                    <div data-vap-slot-card="${slot.srcId}" style="
                      background: ${isSelected ? 'rgba(251, 191, 36, 0.08)' : 'rgba(13, 13, 21, 0.92)'};
                      border: 1px solid ${isSelected ? 'rgba(251, 191, 36, 0.7)' : isTxt ? 'rgba(56, 189, 248, 0.25)' : 'rgba(192, 132, 252, 0.25)'};
                      border-radius: 9px;
                      padding: 6px;
                      display: flex;
                      flex-direction: column;
                      gap: 5px;
                      cursor: pointer;
                      min-width: 0;
                    ">
                      <div style="display:flex;align-items:center;gap:6px;min-width:0;">
                        <div data-vap-upload-btn="${slot.srcId}" title="اضغط لرفع/استبدال صورة داخل القناع" style="
                          width: 32px;
                          height: 32px;
                          border-radius: 6px;
                          overflow: hidden;
                          flex-shrink: 0;
                          border: 1px solid ${isActive ? '#34d399' : 'rgba(255,255,255,0.14)'};
                          background: repeating-conic-gradient(#232334 0 25%, #171723 0 50%) 0 0 / 8px 8px;
                          display: grid;
                          place-items: center;
                          cursor: pointer;
                        ">
                          <img data-vap-thumb="${slot.srcId}" src="${thumbSrc}" alt="${slot.srcTag}" style="max-width:100%;max-height:100%;object-fit:contain;" />
                        </div>
                        <div style="flex:1;min-width:0;">
                          <div style="display:flex;align-items:center;gap:4px;min-width:0;">
                            <span style="font-size:11px;font-weight:800;color:${isSelected ? '#fde68a' : '#f3f4f6'};overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
                              ${slot.srcTag}
                            </span>
                            ${isActive ? `<span style="width:6px;height:6px;border-radius:50%;background:#34d399;flex-shrink:0;" title="تم استبدال المحتوى وسيُحفظ في التصدير"></span>` : ''}
                          </div>
                          <div style="font-size:9px;color:${typeBadgeColor};font-variant-numeric:tabular-nums;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" data-vap-dims-label="${slot.srcId}">
                            ${isTxt ? 'اسم' : 'صورة'} · ${Math.round(fRect[2])}×${Math.round(fRect[3])} · (${Math.round(fRect[0])},${Math.round(fRect[1])})
                          </div>
                        </div>
                        <button type="button" data-vap-delete-btn="${slot.srcId}" title="حذف القناع" aria-label="حذف القناع ${slot.srcTag}" style="width:20px;height:20px;flex-shrink:0;border-radius:5px;border:1px solid rgba(239,68,68,0.3);background:rgba(239,68,68,0.12);color:#fca5a5;font-size:12px;line-height:1;cursor:pointer;display:grid;place-items:center;">×</button>
                      </div>
                      <div style="display:flex;align-items:center;justify-content:space-between;gap:3px;">
                        <div style="display:flex;align-items:center;gap:2px;">
                          <button type="button" data-vap-zup-btn="${slot.srcId}" title="تقديم القناع للأمام" aria-label="تقديم القناع ${slot.srcTag}" ${!canMoveUp ? 'disabled' : ''} style="width:20px;height:20px;border-radius:5px;border:1px solid rgba(255,255,255,0.1);background:#1b1b2b;color:${canMoveUp ? '#e2e8f0' : '#4b5563'};font-size:10px;cursor:${canMoveUp ? 'pointer' : 'default'};display:grid;place-items:center;">↑</button>
                          <button type="button" data-vap-zdown-btn="${slot.srcId}" title="إنزال القناع للخلف" aria-label="إنزال القناع ${slot.srcTag}" ${!canMoveDown ? 'disabled' : ''} style="width:20px;height:20px;border-radius:5px;border:1px solid rgba(255,255,255,0.1);background:#1b1b2b;color:${canMoveDown ? '#e2e8f0' : '#4b5563'};font-size:10px;cursor:${canMoveDown ? 'pointer' : 'default'};display:grid;place-items:center;">↓</button>
                        </div>
                        <select data-vap-depth-select="${slot.srcId}" title="تحديد موضع القناع بالنسبة للهدية والإطارات المضافة" aria-label="عمق القناع ${slot.srcTag}" style="flex:1;min-width:0;height:20px;padding:0 3px;border-radius:5px;border:1px solid ${isBehindProj ? 'rgba(251,191,36,0.45)' : 'rgba(139,92,246,0.35)'};background:${isBehindProj ? 'rgba(251,191,36,0.16)' : '#1b1b2b'};color:${isBehindProj ? '#fde68a' : '#e2e8f0'};font-size:9px;font-weight:700;cursor:pointer;">
                          <option value="belowOverlays" ${depthBand === 'belowOverlays' ? 'selected' : ''}>⬇️⬇️ خلف الكل والإطارات</option>
                          <option value="behindPrimary" ${depthBand === 'behindPrimary' ? 'selected' : ''}>⬇️ خلف الهدية</option>
                          <option value="abovePrimary" ${depthBand === 'abovePrimary' ? 'selected' : ''}>⬆️ أمام الهدية (خلف الإطار)</option>
                          <option value="aboveOverlays" ${depthBand === 'aboveOverlays' ? 'selected' : ''}>🔝 فوق كل الإطارات</option>
                        </select>
                        <button type="button" data-vap-fill-toggle="${slot.srcId}" title="${isColored ? 'تحويل الطبقة إلى شفاف (بدون لون)' : 'لون الطبقة الآن: شفاف — اضغط لتلوينها بمبي'}" style="height:20px;padding:0 5px;border-radius:5px;border:1px solid ${isColored ? currentFill : 'rgba(255,255,255,0.14)'};background:${isColored ? currentFill : 'repeating-conic-gradient(#2d2d40 0 25%, #191926 0 50%) 0 0 / 6px 6px'};color:${isColored ? '#fff' : '#cbd5e1'};font-size:9px;font-weight:700;cursor:pointer;white-space:nowrap;text-shadow:${isColored ? '0 1px 2px #000' : 'none'};">${isColored ? 'لون' : 'شفاف'}</button>
                        <input type="color" data-vap-fill-picker="${slot.srcId}" value="${isColored ? currentFill : '#ec4899'}" title="اختر لون مخصص للطبقة (بمبي أو أي لون)" aria-label="لون الطبقة ${slot.srcTag}" style="width:20px;height:20px;padding:0;border:1px solid rgba(255,255,255,0.18);border-radius:5px;background:transparent;cursor:pointer;flex-shrink:0;" />
                        <button type="button" data-vap-geom-toggle="${slot.srcId}" title="خيارات الشكل والمقاس والاستبدال" aria-label="إعدادات القناع ${slot.srcTag}" style="width:20px;height:20px;flex-shrink:0;border-radius:5px;border:1px solid ${geomOpen ? '#8b5cf6' : 'rgba(255,255,255,0.1)'};background:${geomOpen ? 'rgba(139,92,246,0.28)' : '#1b1b2b'};color:#e2e8f0;font-size:11px;cursor:pointer;display:grid;place-items:center;">⚙</button>
                      </div>

                      ${
                        isTxt
                          ? `
                        <div style="display:flex;gap:4px;align-items:center;">
                          <input
                            type="text"
                            data-vap-txt-input="${slot.srcId}"
                            placeholder="اكتب الاسم (اضغط Enter)..."
                            value="${rep.text ? String(rep.text).replace(/"/g, '&quot;') : ''}"
                            style="flex:1;min-width:0;padding:4px 7px;font-size:11px;border-radius:6px;border:1px solid #2e2e42;background:#141420;color:#fff;"
                          />
                          <input
                            type="color"
                            data-vap-txt-color="${slot.srcId}"
                            value="${rep.textColor || slot.color || '#ffffff'}"
                            title="لون النص"
                            style="width:24px;height:24px;padding:0;border:1px solid #2e2e42;border-radius:5px;background:transparent;cursor:pointer;flex-shrink:0;"
                          />
                        </div>
                      `
                          : ''
                      }

                      <div data-vap-geom-box="${slot.srcId}" style="
                        display: ${geomOpen ? 'flex' : 'none'};
                        flex-direction: column;
                        gap: 5px;
                        padding: 6px;
                        border-radius: 7px;
                        background: rgba(9, 9, 16, 0.92);
                        border: 1px solid rgba(168, 85, 247, 0.28);
                      ">
                        <div style="display:grid;grid-template-columns:1fr 1fr;gap:4px;">
                          <button type="button" data-vap-upload-btn-inner="${slot.srcId}" style="padding:4px 6px;font-size:10px;font-weight:700;border-radius:5px;border:1px solid rgba(168,85,247,0.45);background:rgba(139,92,246,0.2);color:#e9d5ff;cursor:pointer;">📁 صورة داخل القناع</button>
                          <button type="button" data-vap-maskfile-btn="${slot.srcId}" style="padding:4px 6px;font-size:10px;font-weight:700;border-radius:5px;border:1px solid rgba(56,189,248,0.45);background:rgba(14,165,233,0.16);color:#bae6fd;cursor:pointer;">🎭 شكل القناع PNG</button>
                        </div>
                        <div style="display:grid;grid-template-columns:1fr 1fr;gap:4px;">
                          <input type="text" data-vap-geom-tag="${slot.srcId}" value="${String(slot.srcTag).replace(/"/g, '&quot;')}" aria-label="معرف القناع" style="padding:3px 5px;font-size:10px;border-radius:5px;background:#161622;border:1px solid #2e2e44;color:#fff;" />
                          <select data-vap-geom-shape="${slot.srcId}" aria-label="شكل القص" style="padding:3px 5px;font-size:10px;border-radius:5px;background:#161622;border:1px solid #2e2e44;color:#fff;">
                            <option value="circle" ${currentShape === 'circle' ? 'selected' : ''}>⚪ دائرة</option>
                            <option value="roundedRect" ${currentShape === 'roundedRect' ? 'selected' : ''}>▢ مستطيل دائري</option>
                            <option value="shield" ${currentShape === 'shield' ? 'selected' : ''}>🛡️ درع</option>
                            <option value="rect" ${currentShape === 'rect' ? 'selected' : ''}>⬜ مربع</option>
                            <option value="customImage" ${currentShape === 'customImage' ? 'selected' : ''}>🎭 مخصص</option>
                          </select>
                        </div>
                        <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:4px;">
                          <label style="font-size:9px;color:#9ca3af;">X<input type="number" data-vap-geom-x="${slot.srcId}" value="${Math.round(fRect[0])}" style="width:100%;padding:2px 4px;font-size:10px;border-radius:4px;background:#161622;border:1px solid #2e2e44;color:#fff;" /></label>
                          <label style="font-size:9px;color:#9ca3af;">Y<input type="number" data-vap-geom-y="${slot.srcId}" value="${Math.round(fRect[1])}" style="width:100%;padding:2px 4px;font-size:10px;border-radius:4px;background:#161622;border:1px solid #2e2e44;color:#fff;" /></label>
                          <label style="font-size:9px;color:#9ca3af;">W<input type="number" data-vap-geom-w="${slot.srcId}" value="${Math.round(fRect[2])}" min="8" style="width:100%;padding:2px 4px;font-size:10px;border-radius:4px;background:#161622;border:1px solid #2e2e44;color:#fff;" /></label>
                          <label style="font-size:9px;color:#9ca3af;">H<input type="number" data-vap-geom-h="${slot.srcId}" value="${Math.round(fRect[3])}" min="8" style="width:100%;padding:2px 4px;font-size:10px;border-radius:4px;background:#161622;border:1px solid #2e2e44;color:#fff;" /></label>
                        </div>
                        <div style="display:flex;align-items:center;justify-content:space-between;gap:4px;font-size:10px;color:#9ca3af;">
                          <label style="display:flex;align-items:center;gap:4px;cursor:pointer;">
                            <input type="checkbox" data-vap-mask-toggle="${slot.srcId}" ${useMask ? 'checked' : ''} />
                            <span>قص (mFrame)</span>
                          </label>
                          <select data-vap-fit-select="${slot.srcId}" style="padding:2px 4px;font-size:10px;border-radius:4px;background:#161622;border:1px solid #2d2d42;color:#e5e7eb;">
                            <option value="cover" ${fitMode === 'cover' ? 'selected' : ''}>Cover</option>
                            <option value="contain" ${fitMode === 'contain' ? 'selected' : ''}>Contain</option>
                            <option value="fitXY" ${fitMode === 'fitXY' || fitMode === 'stretch' ? 'selected' : ''}>FitXY</option>
                          </select>
                        </div>
                        <div style="display:flex;gap:4px;">
                          <button type="button" data-vap-geom-save="${slot.srcId}" style="flex:1;padding:4px 8px;font-size:10px;font-weight:700;border-radius:5px;border:1px solid #8b5cf6;background:rgba(139,92,246,0.28);color:#f3e8ff;cursor:pointer;">💾 حفظ</button>
                          <button type="button" data-vap-edit-btn="${slot.srcId}" style="padding:4px 7px;font-size:10px;border-radius:5px;border:1px solid #323248;background:#1c1c2b;color:#d1d5db;cursor:pointer;" title="محرر">✎</button>
                          <button type="button" data-vap-reset-btn="${slot.srcId}" style="padding:4px 7px;font-size:10px;border-radius:5px;border:1px solid #323248;background:#1c1c2b;color:#fde68a;cursor:pointer;" title="استعادة">↺</button>
                        </div>
                      </div>
                    </div>
                  `;
                })
                .join('')}
            </div>
          `
              : ''
          }
        </div>
      `;

      const bakeToggleEl = document.getElementById('vapBakeReplacedToggle') as HTMLInputElement | null;
      if (bakeToggleEl) {
        bakeToggleEl.onchange = () => {
          source._bakeReplacedSlots = bakeToggleEl.checked;
        };
      }

      // Wire Detected Dummy Placeholder Mask action buttons
      detectedDummies.forEach((dm) => {
        const convertBtn = panel.querySelector(`[data-vap-dummy-convert="${dm.id}"]`) as HTMLButtonElement | null;
        if (convertBtn) {
          convertBtn.onclick = (ev) => {
            ev.stopPropagation();
            convertDetectedDummyMask(source, dm, 'convert');
          };
        }
        const replaceBtn = panel.querySelector(`[data-vap-dummy-replace="${dm.id}"]`) as HTMLButtonElement | null;
        if (replaceBtn) {
          replaceBtn.onclick = (ev) => {
            ev.stopPropagation();
            convertDetectedDummyMask(source, dm, 'convertAndReplace');
          };
        }
        const eraseBtn = panel.querySelector(`[data-vap-dummy-erase="${dm.id}"]`) as HTMLButtonElement | null;
        if (eraseBtn) {
          eraseBtn.onclick = (ev) => {
            ev.stopPropagation();
            convertDetectedDummyMask(source, dm, 'eraseOnly');
          };
        }
      });

      // Tab switching handlers
      panel.querySelectorAll('[data-vap-tab-btn]').forEach((btn) => {
        (btn as HTMLButtonElement).onclick = () => {
          const nextTab = (btn as HTMLElement).getAttribute('data-vap-tab-btn') as 'all' | 'frames' | 'masks';
          source._vapPanelTab = nextTab || 'all';
          setupVapDynamicMasksUI(source, m, clamped);
        };
      });

      const rescanBtn = document.getElementById('vapRescanFramesBtn');
      if (rescanBtn) {
        rescanBtn.onclick = async () => {
          await scanVapEmbeddedVideoFrames(source, m, clamped || source.meta, true);
          setupVapDynamicMasksUI(source, m, clamped);
          repaintVapStageNow(source);
        };
      }

      // Wire Embedded Video Frame cards & controls
      detectedFrames.forEach((df) => {
        const card = panel.querySelector(`[data-vap-frame-card="${df.id}"]`) as HTMLElement | null;
        if (card) {
          card.onclick = (ev) => {
            const targetEl = ev.target as HTMLElement;
            if (targetEl.closest('button, input, select, [data-vap-frame-replace]')) return;
            (window as any).__selectedVapMaskId = df.id;
            (window as any).__vapShowMaskGuides = true;
            setupVapDynamicMasksUI(source, m, clamped);
            repaintVapStageNow(source);
          };
        }

        const triggerFrameReplace = () => {
          const inp = document.createElement('input');
          inp.type = 'file';
          inp.accept = 'image/*';
          inp.onchange = () => {
            const file = inp.files?.[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = async () => {
              const dataUrl = String(reader.result || '');
              if (!dataUrl) return;
              A[df.assetKey] = dataUrl;
              await applyEdit(dataUrl, df.assetKey);
              setupVapDynamicMasksUI(source, m, clamped);
              repaintVapStageNow(source);
              toast(`✅ تم استبدال "${df.labelAr}" في الفيديو`);
            };
            reader.readAsDataURL(file);
          };
          inp.click();
        };

        const repThumb = panel.querySelector(`[data-vap-frame-replace="${df.id}"]`) as HTMLElement | null;
        if (repThumb) repThumb.onclick = (ev) => { ev.stopPropagation(); triggerFrameReplace(); };
        const repBtn = panel.querySelector(`[data-vap-frame-replace-btn="${df.id}"]`) as HTMLButtonElement | null;
        if (repBtn) repBtn.onclick = (ev) => { ev.stopPropagation(); triggerFrameReplace(); };

        const dlBtn = panel.querySelector(`[data-vap-frame-dl="${df.id}"]`) as HTMLButtonElement | null;
        if (dlBtn) {
          dlBtn.onclick = (ev) => {
            ev.stopPropagation();
            const url =
              source._embeddedFrameOverrides?.[df.id]?.replacementDataUrl ||
              source._embeddedFrameThumbnails?.[df.id] ||
              A[df.assetKey];
            if (!url) return toast('لا توجد صورة جاهزة لهذا الإطار');
            const a = document.createElement('a');
            a.href = url;
            a.download = `${df.id}.png`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            toast(`⬇ تم تنزيل "${df.labelAr}" كصورة PNG شفافة`);
          };
        }

        const hideBtn = panel.querySelector(`[data-vap-frame-hide="${df.id}"]`) as HTMLButtonElement | null;
        if (hideBtn) {
          hideBtn.onclick = (ev) => {
            ev.stopPropagation();
            source._embeddedFrameOverrides = source._embeddedFrameOverrides || {};
            const cur = source._embeddedFrameOverrides[df.id] || { id: df.id };
            const nextHidden = !cur.hidden;
            source._embeddedFrameOverrides[df.id] = { ...cur, hidden: nextHidden };
            source._hasMaskEdits = true;
            setupVapDynamicMasksUI(source, m, clamped);
            repaintVapStageNow(source);
            toast(nextHidden ? `🚫 تم إخفاء "${df.labelAr}" من الفيديو` : `👁️ تم إظهار "${df.labelAr}" في الفيديو`);
          };
        }

        const mkSlotBtn = panel.querySelector(`[data-vap-frame-mkslot="${df.id}"]`) as HTMLButtonElement | null;
        if (mkSlotBtn) {
          mkSlotBtn.onclick = (ev) => {
            ev.stopPropagation();
            const isBanner = df.kind === 'banner_frame';
            const srcType: 'img' | 'txt' = isBanner ? 'txt' : 'img';
            const existingSlots = getEffectiveMaskSlots(source);
            const existingTags = new Set(existingSlots.map((s) => s.srcTag));
            const prefix = isBanner ? 'textName' : 'avatar';
            let idx = 1;
            while (existingTags.has(`${prefix}${idx}`)) idx++;
            const srcTag = `${prefix}${idx}`;
            const nextId = buildNextSlotId([...(source?.meta?.dynamicSlots || []), ...(source._customVapSlots || [])]);
            const maxZ = existingSlots.length ? Math.max(...existingSlots.map((s) => Number(s.z ?? 0))) : -1;

            const ov = source._embeddedFrameOverrides?.[df.id];
            const fBox = Array.isArray(ov?.customFrame) ? ov.customFrame : df.frame;
            // Inset slightly inside the decorative frame so the avatar/name sits neatly inside the frame border
            const insetRatioX = isBanner ? 0.14 : 0.22;
            const insetRatioY = isBanner ? 0.20 : 0.18;
            const mw = Math.max(16, Math.round(fBox[2] * (1 - insetRatioX * 2)));
            const mh = Math.max(16, Math.round(fBox[3] * (1 - insetRatioY * 2)));
            const mx = Math.round(fBox[0] + (fBox[2] - mw) / 2);
            const my = Math.round(fBox[1] + (fBox[3] - mh) / 2);

            const newSlot = makeCustomVapSlot({
              srcId: nextId,
              srcType,
              srcTag,
              x: mx,
              y: my,
              w: mw,
              h: mh,
              shapePreset: isBanner ? 'roundedRect' : 'circle',
              z: maxZ + 1,
            });
            source._customVapSlots.push(newSlot);
            source._hasMaskEdits = true;
            (window as any).__selectedVapMaskId = newSlot.srcId;
            (window as any).__vapShowMaskGuides = true;
            setupVapDynamicMasksUI(source, m, clamped);
            repaintVapStageNow(source);
            toast(`🎭 تم إنشاء قناع "${srcTag}" داخل "${df.labelAr}"`);
          };
        }

        const geomToggle = panel.querySelector(`[data-vap-frame-geom-toggle="${df.id}"]`) as HTMLButtonElement | null;
        if (geomToggle) {
          geomToggle.onclick = (ev) => {
            ev.stopPropagation();
            source._openGeomFrameIds = source._openGeomFrameIds || {};
            source._openGeomFrameIds[df.id] = !source._openGeomFrameIds[df.id];
            setupVapDynamicMasksUI(source, m, clamped);
          };
        }

        const geomSave = panel.querySelector(`[data-vap-frame-geom-save="${df.id}"]`) as HTMLButtonElement | null;
        if (geomSave) {
          geomSave.onclick = (ev) => {
            ev.stopPropagation();
            const nx = Number((panel.querySelector(`[data-vap-frame-x="${df.id}"]`) as HTMLInputElement | null)?.value) || 0;
            const ny = Number((panel.querySelector(`[data-vap-frame-y="${df.id}"]`) as HTMLInputElement | null)?.value) || 0;
            const nw = Math.max(8, Number((panel.querySelector(`[data-vap-frame-w="${df.id}"]`) as HTMLInputElement | null)?.value) || df.frame[2]);
            const nh = Math.max(8, Number((panel.querySelector(`[data-vap-frame-h="${df.id}"]`) as HTMLInputElement | null)?.value) || df.frame[3]);
            (window as any).__updateVapEmbeddedFrameBox(df.id, [nx, ny, nw, nh]);
            source._openGeomFrameIds = source._openGeomFrameIds || {};
            source._openGeomFrameIds[df.id] = false;
            setupVapDynamicMasksUI(source, m, clamped);
            toast(`✅ تم تحديث مكان ومقاس "${df.labelAr}"`);
          };
        }

        const resetFrameBtn = panel.querySelector(`[data-vap-frame-reset="${df.id}"]`) as HTMLButtonElement | null;
        if (resetFrameBtn) {
          resetFrameBtn.onclick = (ev) => {
            ev.stopPropagation();
            if (source._embeddedFrameOverrides) delete source._embeddedFrameOverrides[df.id];
            if (window.EDIT) delete window.EDIT[df.assetKey];
            if (source._embeddedFrameThumbnails?.[df.id]) {
              A[df.assetKey] = source._embeddedFrameThumbnails[df.id];
            }
            setupVapDynamicMasksUI(source, m, clamped);
            repaintVapStageNow(source);
            toast(`↺ تمت استعادة "${df.labelAr}" إلى وضعه الأصلي`);
          };
        }
      });

      const toggleAddBtn = document.getElementById('vapToggleAddMaskBtn');
      if (toggleAddBtn) {
        toggleAddBtn.onclick = () => {
          source._vapAddFormOpen = !source._vapAddFormOpen;
          setupVapDynamicMasksUI(source, m, clamped);
        };
      }

      const newTypeEl = document.getElementById('vapNewMaskType') as HTMLSelectElement | null;
      const newTagEl = document.getElementById('vapNewMaskTag') as HTMLInputElement | null;
      const newShapeEl = document.getElementById('vapNewMaskShape') as HTMLSelectElement | null;
      const newXEl = document.getElementById('vapNewMaskX') as HTMLInputElement | null;
      const newYEl = document.getElementById('vapNewMaskY') as HTMLInputElement | null;
      const newWEl = document.getElementById('vapNewMaskW') as HTMLInputElement | null;
      const newHEl = document.getElementById('vapNewMaskH') as HTMLInputElement | null;
      const newShapeBtn = document.getElementById('vapNewMaskUploadShapeBtn');
      const newShapeStatus = document.getElementById('vapNewMaskShapeStatus');

      let pendingNewMaskData: { canvas: HTMLCanvasElement; dataUrl: string } | null = null;
      if (newTypeEl && newTagEl && newWEl && newHEl && newXEl && newYEl && newShapeEl) {
        newTypeEl.onchange = () => {
          const isTxt = newTypeEl.value === 'txt';
          const existingTags = new Set(getEffectiveMaskSlots(source).map((s) => s.srcTag));
          const prefix = isTxt ? 'textName' : 'avatar';
          let idx = 1;
          while (existingTags.has(`${prefix}${idx}`)) idx++;
          newTagEl.value = `${prefix}${idx}`;
          const sw = source.w || 300;
          const sh = source.h || 300;
          if (isTxt) {
            const w = Math.max(60, Math.round(sw * 0.68));
            const h = Math.max(24, Math.round(sh * 0.12));
            newWEl.value = String(w);
            newHEl.value = String(h);
            newXEl.value = String(Math.round((sw - w) / 2));
            newYEl.value = String(Math.round(sh * 0.72));
            if (!pendingNewMaskData) newShapeEl.value = 'roundedRect';
          } else {
            const w = Math.max(40, Math.round(sw * 0.42));
            newWEl.value = String(w);
            newHEl.value = String(w);
            newXEl.value = String(Math.round((sw - w) / 2));
            newYEl.value = String(Math.round(sh * 0.2));
            if (!pendingNewMaskData) newShapeEl.value = 'circle';
          }
        };
      }

      if (newShapeBtn) {
        newShapeBtn.onclick = () => {
          const inp = document.createElement('input');
          inp.type = 'file';
          inp.accept = 'image/*';
          inp.onchange = async () => {
            const file = inp.files?.[0];
            if (!file) return;
            const res = await convertUploadedMaskFileToWhiteOnBlack(file);
            if (!res) return toast('تعذر قراءة صورة القناع');
            pendingNewMaskData = { canvas: res.canvas, dataUrl: res.dataUrl };
            if (newShapeEl) newShapeEl.value = 'customImage';
            if (newShapeStatus) {
              newShapeStatus.style.display = 'flex';
              newShapeStatus.innerHTML = `<img src="${res.dataUrl}" style="width:22px;height:22px;border-radius:4px;border:1px solid #4c3f7a;background:#000;object-fit:contain;" /> <span style="color:#34d399;">✓ شكل قناع جاهز (${res.w}×${res.h})</span>`;
            }
          };
          inp.click();
        };
      }

      const confirmAddBtn = document.getElementById('vapConfirmAddMaskBtn');
      if (confirmAddBtn) {
        confirmAddBtn.onclick = () => {
          const srcType = (newTypeEl?.value === 'txt' ? 'txt' : 'img') as 'img' | 'txt';
          const srcTag = (newTagEl?.value || (srcType === 'txt' ? 'textName1' : 'avatar1')).trim();
          const sw = source.w || 300;
          const sh = source.h || 300;
          const w = Math.max(8, Math.min(sw, Number(newWEl?.value) || 120));
          const h = Math.max(8, Math.min(sh, Number(newHEl?.value) || 120));
          const x = Math.max(0, Math.min(sw - w, Number(newXEl?.value) || 0));
          const y = Math.max(0, Math.min(sh - h, Number(newYEl?.value) || 0));
          const shape = (newShapeEl?.value || (srcType === 'txt' ? 'roundedRect' : 'circle')) as VapMaskShapePreset;
          const nextId = buildNextSlotId([...(source?.meta?.dynamicSlots || []), ...(source._customVapSlots || [])]);
          const minExistingZ = slots.length ? Math.min(0, ...slots.map((s) => Number(s.z ?? 0))) : 0;

          const slot = makeCustomVapSlot({
            srcId: nextId,
            srcType,
            srcTag,
            x,
            y,
            w,
            h,
            shapePreset: pendingNewMaskData ? 'customImage' : shape,
            maskSilhouetteDataUrl: pendingNewMaskData?.dataUrl,
            z: minExistingZ - 1,
          });
          slot.zLayer = 'behindPrimary';
          source._customVapSlots.push(slot);
          source._slotGeometryOverrides = source._slotGeometryOverrides || {};
          const bMap = setSlotDepthBand(getEffectiveMaskSlots(source), slot.srcId, 'behindPrimary');
          for (const [id, vals] of Object.entries(bMap)) {
            source._slotGeometryOverrides[id] = {
              ...(source._slotGeometryOverrides[id] || {}),
              z: vals.z,
              zLayer: vals.zLayer,
              defaultFrame: id === String(slot.srcId) ? [x, y, w, h] : source._slotGeometryOverrides[id]?.defaultFrame,
            };
          }
          if (pendingNewMaskData) {
            source._customMaskCanvases[slot.srcId] = pendingNewMaskData.canvas;
            source._customMaskDataUrls[slot.srcId] = pendingNewMaskData.dataUrl;
          }
          source._hasMaskEdits = true;
          source._vapAddFormOpen = false;
          (window as any).__selectedVapMaskId = slot.srcId;
          (window as any).__vapShowMaskGuides = true;
          setupVapDynamicMasksUI(source, m, clamped);
          repaintVapStageNow(source);
          emitVapMasksChange(source);
          toast(`✅ تمت إضافة القناع "${srcTag}" خلف الهدية — اسحبه بالماوس على الشاشة`);
        };
      }

      const openMasksBundleBtn = document.getElementById('vapOpenComposerMasksBtn');
      if (openMasksBundleBtn) {
        openMasksBundleBtn.onclick = () => {
          (window as any).__openComposerMasksTab?.();
        };
      }

      const guideBtn = document.getElementById('vapToggleMaskGuidesBtn');
      if (guideBtn) {
        guideBtn.onclick = () => {
          (window as any).__vapShowMaskGuides = !(window as any).__vapShowMaskGuides;
          setupVapDynamicMasksUI(source, m, clamped);
          repaintVapStageNow(source);
          emitVapMasksChange(source);
        };
      }

      displaySlots.forEach((slot: any) => {
        const card = panel.querySelector(`[data-vap-slot-card="${slot.srcId}"]`) as HTMLElement | null;
        if (card) {
          card.onclick = (ev) => {
            const targetEl = ev.target as HTMLElement;
            if (targetEl.closest('button, input, select, [data-vap-upload-btn]')) return;
            (window as any).__selectVapMaskSlot(slot.srcId);
          };
        }

        const triggerLayerReplace = () => {
          (window as any).__uploadVapMaskPhoto?.(slot.srcId);
        };

        const uploadBtn = panel.querySelector(`[data-vap-upload-btn="${slot.srcId}"]`) as HTMLElement | null;
        if (uploadBtn) uploadBtn.onclick = (ev) => { ev.stopPropagation(); triggerLayerReplace(); };
        const uploadInnerBtn = panel.querySelector(`[data-vap-upload-btn-inner="${slot.srcId}"]`) as HTMLButtonElement | null;
        if (uploadInnerBtn) uploadInnerBtn.onclick = (ev) => { ev.stopPropagation(); triggerLayerReplace(); };

        const zUpBtn = panel.querySelector(`[data-vap-zup-btn="${slot.srcId}"]`) as HTMLButtonElement | null;
        if (zUpBtn) {
          zUpBtn.onclick = (ev) => {
            ev.stopPropagation();
            (window as any).__reorderVapMaskSlot(slot.srcId, 'up');
          };
        }
        const zDownBtn = panel.querySelector(`[data-vap-zdown-btn="${slot.srcId}"]`) as HTMLButtonElement | null;
        if (zDownBtn) {
          zDownBtn.onclick = (ev) => {
            ev.stopPropagation();
            (window as any).__reorderVapMaskSlot(slot.srcId, 'down');
          };
        }
        const depthSelect = panel.querySelector(`[data-vap-depth-select="${slot.srcId}"]`) as HTMLSelectElement | null;
        if (depthSelect) {
          depthSelect.onclick = (ev) => ev.stopPropagation();
          depthSelect.onchange = (ev) => {
            ev.stopPropagation();
            (window as any).__setVapMaskDepthBand?.(slot.srcId, depthSelect.value as MaskDepthBand);
          };
        }

        const fillToggleBtn = panel.querySelector(`[data-vap-fill-toggle="${slot.srcId}"]`) as HTMLButtonElement | null;
        if (fillToggleBtn) {
          fillToggleBtn.onclick = (ev) => {
            ev.stopPropagation();
            const curColored = Boolean(parseHexColorRgb(source._slotGeometryOverrides?.[slot.srcId]?.fillColor || slot.fillColor));
            const nextFill = curColored ? 'transparent' : '#ec4899';
            source._slotGeometryOverrides[slot.srcId] = {
              ...(source._slotGeometryOverrides[slot.srcId] || {}),
              fillColor: nextFill,
            };
            source._hasMaskEdits = true;
            setupVapDynamicMasksUI(source, m, clamped);
            repaintVapStageNow(source);
            emitVapMasksChange(source);
            toast(nextFill === 'transparent' ? `تم جعل القناع "${slot.srcTag}" شفافاً` : `تم تلوين القناع "${slot.srcTag}"`);
          };
        }

        const fillPicker = panel.querySelector(`[data-vap-fill-picker="${slot.srcId}"]`) as HTMLInputElement | null;
        if (fillPicker) {
          fillPicker.onclick = (ev) => ev.stopPropagation();
          fillPicker.oninput = (ev) => {
            ev.stopPropagation();
            const val = fillPicker.value || '#ec4899';
            source._slotGeometryOverrides[slot.srcId] = {
              ...(source._slotGeometryOverrides[slot.srcId] || {}),
              fillColor: val,
            };
            source._hasMaskEdits = true;
            if (fillToggleBtn) {
              fillToggleBtn.textContent = 'لون';
              fillToggleBtn.style.background = val;
              fillToggleBtn.style.borderColor = val;
              fillToggleBtn.style.color = '#fff';
            }
            repaintVapStageNow(source);
          };
          fillPicker.onchange = (ev) => {
            ev.stopPropagation();
            setupVapDynamicMasksUI(source, m, clamped);
            repaintVapStageNow(source);
            emitVapMasksChange(source);
          };
        }

        const maskFileBtn = panel.querySelector(`[data-vap-maskfile-btn="${slot.srcId}"]`) as HTMLButtonElement | null;
        if (maskFileBtn) {
          maskFileBtn.onclick = (ev) => {
            ev.stopPropagation();
            const inp = document.createElement('input');
            inp.type = 'file';
            inp.accept = 'image/*';
            inp.onchange = async () => {
              const file = inp.files?.[0];
              if (!file) return;
              const res = await convertUploadedMaskFileToWhiteOnBlack(file);
              if (!res) return toast('تعذر قراءة صورة القناع');
              source._customMaskCanvases[slot.srcId] = res.canvas;
              source._customMaskDataUrls[slot.srcId] = res.dataUrl;
              source._slotGeometryOverrides[slot.srcId] = {
                ...(source._slotGeometryOverrides[slot.srcId] || {}),
                shapePreset: 'customImage',
                hasCustomShape: true,
                maskSilhouetteDataUrl: res.dataUrl,
              };
              source._hasMaskEdits = true;
              setupVapDynamicMasksUI(source, m, clamped);
              repaintVapStageNow(source);
              emitVapMasksChange(source);
              toast(`🎭 تم تحديث شكل القناع "${slot.srcTag}"`);
            };
            inp.click();
          };
        }

        const geomToggleBtn = panel.querySelector(`[data-vap-geom-toggle="${slot.srcId}"]`) as HTMLButtonElement | null;
        if (geomToggleBtn) {
          geomToggleBtn.onclick = (ev) => {
            ev.stopPropagation();
            source._openGeomSlotIds = source._openGeomSlotIds || {};
            source._openGeomSlotIds[slot.srcId] = !source._openGeomSlotIds[slot.srcId];
            setupVapDynamicMasksUI(source, m, clamped);
          };
        }

        const geomShapeSelect = panel.querySelector(`[data-vap-geom-shape="${slot.srcId}"]`) as HTMLSelectElement | null;
        if (geomShapeSelect) {
          geomShapeSelect.onclick = (ev) => ev.stopPropagation();
          geomShapeSelect.onchange = (ev) => {
            ev.stopPropagation();
            const nextShape = (geomShapeSelect.value || 'circle') as VapMaskShapePreset;
            if (nextShape === 'customImage' && !source._customMaskCanvases?.[slot.srcId]) {
              maskFileBtn?.click();
              return;
            }
            if (nextShape !== 'customImage') {
              delete source._customMaskCanvases[slot.srcId];
              delete source._customMaskDataUrls[slot.srcId];
            }
            source._slotGeometryOverrides[slot.srcId] = {
              ...(source._slotGeometryOverrides[slot.srcId] || {}),
              shapePreset: nextShape,
              hasCustomShape: true,
            };
            source._hasMaskEdits = true;
            setupVapDynamicMasksUI(source, m, clamped);
            repaintVapStageNow(source);
            emitVapMasksChange(source);
          };
        }

        const geomSaveBtn = panel.querySelector(`[data-vap-geom-save="${slot.srcId}"]`) as HTMLButtonElement | null;
        if (geomSaveBtn) {
          geomSaveBtn.onclick = (ev) => {
            ev.stopPropagation();
            const nextTag = (panel.querySelector(`[data-vap-geom-tag="${slot.srcId}"]`) as HTMLInputElement | null)?.value?.trim() || slot.srcTag;
            const nextShape = ((panel.querySelector(`[data-vap-geom-shape="${slot.srcId}"]`) as HTMLSelectElement | null)?.value || slot.shapePreset || 'circle') as VapMaskShapePreset;
            const sw = source.w || 300;
            const sh = source.h || 300;
            const nw = Math.max(8, Math.min(sw, Number((panel.querySelector(`[data-vap-geom-w="${slot.srcId}"]`) as HTMLInputElement | null)?.value) || slot.w));
            const nh = Math.max(8, Math.min(sh, Number((panel.querySelector(`[data-vap-geom-h="${slot.srcId}"]`) as HTMLInputElement | null)?.value) || slot.h));
            const nx = Math.max(0, Math.min(sw - nw, Number((panel.querySelector(`[data-vap-geom-x="${slot.srcId}"]`) as HTMLInputElement | null)?.value) || 0));
            const ny = Math.max(0, Math.min(sh - nh, Number((panel.querySelector(`[data-vap-geom-y="${slot.srcId}"]`) as HTMLInputElement | null)?.value) || 0));

            if (nextShape !== 'customImage') {
              delete source._customMaskCanvases[slot.srcId];
              delete source._customMaskDataUrls[slot.srcId];
            }

            const hasCustomShapeEdit =
              nextShape === 'customImage'
                ? Boolean(source._customMaskCanvases?.[slot.srcId]) || Boolean(slot.hasCustomShape)
                : Boolean(slot.hasCustomShape || nextShape !== (slot.isTextSlot ? 'roundedRect' : 'circle') || slot.isCustomAdded);

            source._slotGeometryOverrides[slot.srcId] = {
              ...(source._slotGeometryOverrides[slot.srcId] || {}),
              srcTag: nextTag,
              w: nw,
              h: nh,
              defaultFrame: [nx, ny, nw, nh],
              shapePreset: nextShape,
              hasCustomFrame: true,
              hasCustomShape: hasCustomShapeEdit,
            };
            source._hasMaskEdits = true;
            source._openGeomSlotIds = source._openGeomSlotIds || {};
            source._openGeomSlotIds[slot.srcId] = false;
            setupVapDynamicMasksUI(source, m, clamped);
            repaintVapStageNow(source);
            emitVapMasksChange(source);
            toast(`✅ تم حفظ القناع "${nextTag}"`);
          };
        }

        const editBtn = panel.querySelector(`[data-vap-edit-btn="${slot.srcId}"]`) as HTMLButtonElement | null;
        if (editBtn) editBtn.onclick = (ev) => { ev.stopPropagation(); openEdit(slot.assetKey); };

        const resetBtn = panel.querySelector(`[data-vap-reset-btn="${slot.srcId}"]`) as HTMLButtonElement | null;
        if (resetBtn) {
          resetBtn.onclick = (ev) => {
            ev.stopPropagation();
            removeSlotFromSessionVault(slot.srcId, slot.srcTag, false);
            delete source._vapSlotReplacements[slot.srcId];
            if (window.EDIT) delete window.EDIT[slot.assetKey];
            if (source._slotGeometryOverrides?.[slot.srcId]) {
              delete source._slotGeometryOverrides[slot.srcId];
            }
            delete source._customMaskCanvases[slot.srcId];
            delete source._customMaskDataUrls[slot.srcId];
            const freshSlot = getEffectiveMaskSlots(source).find((sl) => String(sl.srcId) === String(slot.srcId)) || slot;
            const silUrl = buildVapMaskSilhouetteDataUrl(m, freshSlot, source);
            source._vapOrigSilhouettes[slot.srcId] = silUrl;
            if (isVapVideo) A[freshSlot.assetKey] = silUrl;
            setupVapDynamicMasksUI(source, m, clamped);
            repaintVapStageNow(source);
            emitVapMasksChange(source);
            toast(`تمت استعادة القناع "${freshSlot.srcTag}"`);
          };
        }

        const delBtn = panel.querySelector(`[data-vap-delete-btn="${slot.srcId}"]`) as HTMLButtonElement | null;
        if (delBtn) {
          delBtn.onclick = (ev) => {
            ev.stopPropagation();
            (window as any).__deleteVapMaskSlot(slot.srcId);
            toast(`🗑️ تم حذف القناع "${slot.srcTag}"`);
          };
        }

        const txtInput = panel.querySelector(`[data-vap-txt-input="${slot.srcId}"]`) as HTMLInputElement | null;
        const txtColor = panel.querySelector(`[data-vap-txt-color="${slot.srcId}"]`) as HTMLInputElement | null;
        const applyQuickText = async () => {
          const val = (txtInput?.value || '').trim();
          if (!val) return;
          const col = txtColor?.value || slot.color || '#ffffff';
          const c = renderTextSlotCanvas(slot, val, col);
          const dataUrl = c.toDataURL('image/png');
          const prev = source._vapSlotReplacements[slot.srcId] || {};
          source._vapSlotReplacements[slot.srcId] = {
            ...prev,
            text: val,
            textColor: col,
            fitMode: prev.fitMode || 'contain',
            useMask: prev.useMask !== false,
          };
          A[slot.assetKey] = dataUrl;
          const thImg = document.querySelector(`.th[data-k="${slot.assetKey}"] img`) as HTMLImageElement | null;
          if (thImg) thImg.src = dataUrl;
          await applyEdit(dataUrl, slot.assetKey);
        };
        if (txtInput) {
          txtInput.onkeydown = (ev) => {
            if (ev.key === 'Enter') {
              ev.preventDefault();
              void applyQuickText();
            }
          };
          txtInput.onblur = () => {
            if ((txtInput.value || '').trim()) void applyQuickText();
          };
        }
        if (txtColor) {
          txtColor.onchange = () => {
            if ((txtInput?.value || '').trim()) void applyQuickText();
          };
        }

        const maskToggle = panel.querySelector(`[data-vap-mask-toggle="${slot.srcId}"]`) as HTMLInputElement | null;
        if (maskToggle) {
          maskToggle.onchange = () => {
            const prev = source._vapSlotReplacements[slot.srcId] || {};
            prev.useMask = maskToggle.checked;
            source._vapSlotReplacements[slot.srcId] = prev;
            repaintVapStageNow(source);
            emitVapMasksChange(source);
          };
        }

        const fitSelect = panel.querySelector(`[data-vap-fit-select="${slot.srcId}"]`) as HTMLSelectElement | null;
        if (fitSelect) {
          fitSelect.onchange = () => {
            const prev = source._vapSlotReplacements[slot.srcId] || {};
            prev.fitMode = fitSelect.value;
            source._vapSlotReplacements[slot.srcId] = prev;
            repaintVapStageNow(source);
            emitVapMasksChange(source);
          };
        }
      });
    }
    (window as any).__refreshVapDynamicMasksPanel = (source: any) =>
      setupVapDynamicMasksUI(source, source?.vid || null, source?.meta || null);

    function applyVideoMetaAndLayout(source, m, f, meta) {
      const safeDur =
        (Number.isFinite(m.duration) && m.duration > 0 ? m.duration : source._durationSec) ||
        (meta?.frames && (meta?.fps || source.fps) ? meta.frames / (meta.fps || source.fps) : 3);
      if (!meta) {
        source.meta = null;
        source.w = m.videoWidth;
        source.h = m.videoHeight;
        if (source._alphaCanvas) source._alphaCanvas.style.display = 'none';
        delete m.dataset.vapSourceVideo;
        m.style.cssText = '';
        info({
          Format: f.name.split('.').pop().toUpperCase(),
          Resolution: source.w + ' × ' + source.h,
          Duration: safeDur.toFixed(2) + ' S',
          'File Size': formatOriginalFileSize((f as any).__originalSize ?? f.size),
          'File Name': f.name,
        });
        fin();
        setupVapDynamicMasksUI(source, m, null);
        void rehydrateSessionVisualsOnSource(source);
        return;
      }
      const clamped = clampMetaToVideoBounds(meta, m.videoWidth, m.videoHeight);
      const side = clamped.alphaLayout || inferAlphaSideFromRects(clamped.a, clamped.c);
      if (sessionSticky.shouldAutoPopulate('lay', f)) {
        sessionSticky.runProgrammatic(() => {
          $('#lay').value = side;
        });
      }
      Object.assign(source, {
        meta: clamped,
        w: clamped.c[2],
        h: clamped.c[3],
        fps: clamped.fps || source.fps,
      });
      source.n = clamped.frames || Math.max(1, Math.round(safeDur * source.fps));
      source._naturalN = source.n;
      source._naturalFps = source.fps;
      source._naturalDurationSec = safeDur;
      source._rawSet = (i) => seekVideo(m, (i + 0.5) / (source._naturalFps || source.fps));
      source.set = source._rawSet;
      source._setWrappedByTimeline = false;
      rebindTimelineHandlersOnSource(source);
      ensureAlphaPreviewCanvas(source, m);
      setupVapDynamicMasksUI(source, m, clamped);
      source._vapInitialScanScheduled = true;
      setTimeout(() => {
        if (source !== S) return;
        source._vapInitialScanAttempted = true;
        if (!source._vapInitialRgbaScanDone) {
          void scanVapEmbeddedVideoFrames(source, m, clamped, false);
        }
      }, 140);
      const layoutLabel =
        side === 'r'
          ? 'Alpha on right (Auto)'
          : side === 'l'
            ? 'Alpha on left (Auto)'
            : side === 't'
              ? 'Alpha on top (Auto)'
              : 'Alpha on bottom (Auto)';
      const infoObj: Record<string, any> = {
        Format: clamped.kind,
        'Alpha Layout': layoutLabel,
        Resolution: source.w + ' × ' + source.h,
        'Video Size': m.videoWidth + ' × ' + m.videoHeight,
        'Frame Rate': source.fps + ' FPS',
        Duration: safeDur.toFixed(2) + ' S',
        'File Size': formatOriginalFileSize((f as any).__originalSize ?? f.size),
        'File Name': f.name,
      };
      if (clamped.dynamicSlots && clamped.dynamicSlots.length > 0) {
        infoObj['Dynamic Masks'] = clamped.dynamicSlots
          .map((s: any) => `${s.srcTag} (${s.srcType === 'txt' ? 'Text' : 'Image'} ${s.w}×${s.h})`)
          .join(' + ');
      }
      info(infoObj);
      fin();
      void rehydrateSessionVisualsOnSource(source);
    }
    $('#lay').onchange = () => {
      if (!S || !S.vid || !cur) return;
      const L = LY(),
        m = S.vid,
        vw = m.videoWidth,
        vh = m.videoHeight,
        hw = Math.max(2, Math.floor(vw / 2)),
        hh = Math.max(2, Math.floor(vh / 2));
      if (L === 'n') {
        applyVideoMetaAndLayout(S, m, cur, null);
      } else {
        const det = S._detectedMeta;
        const detSide = det ? det.alphaLayout || inferAlphaSideFromRects(det.a, det.c) : null;
        const nextRects =
          L === 't'
            ? { c: [0, hh, vw, hh], a: [0, 0, vw, hh] }
            : L === 'b'
              ? { c: [0, 0, vw, hh], a: [0, hh, vw, hh] }
              : L === 'r'
                ? { c: [0, 0, hw, vh], a: [hw, 0, hw, vh] }
                : { c: [hw, 0, hw, vh], a: [0, 0, hw, vh] };
        const nextMeta =
          det && detSide === L
            ? det
            : {
                kind: det?.kind || (/\.vap$/i.test(cur.name) ? 'VAP' : 'YYEVA'),
                c: nextRects.c,
                a: nextRects.a,
                fps: S.fps,
                frames: S.n,
                alphaLayout: L,
              };
        applyVideoMetaAndLayout(S, m, cur, nextMeta);
      }
    };
    vapDetect = async function (f) {
      const source = S,
        m = source && source.vid;
      if (!m) return;
      const metaSourceBytes =
        f.__rawBytes || f.__metaBytes || (f.__metaBytes = await extractMp4MetadataBoxesFromFile(f));
      let meta = f.__zipMeta || (await readMediaMeta(metaSourceBytes));
      if (source !== S) return;

      const ext = (f.name.split('.').pop() || '').toLowerCase();
      const isExplicitVapYyeva =
        ext === 'vap' || ext === 'yyeva' || /_(vap|yyeva)\.(mp4|mov|webm)$/i.test(f.name);

      if (!meta && m.videoWidth >= 4 && m.videoHeight >= 4) {
        // Fast downscaled probe canvas (up to 256px wide) so alpha layout detection completes in <5ms
        const vw = m.videoWidth;
        const vh = m.videoHeight;
        const scaleDown = Math.min(1, 256 / Math.max(vw, vh));
        const pw = Math.max(16, even(Math.round(vw * scaleDown)));
        const ph = Math.max(16, even(Math.round(vh * scaleDown)));
        const sxRatio = vw / pw;
        const syRatio = vh / ph;
        const ac = mk(pw, ph),
          ax = ac.getContext('2d', { willReadFrequently: true });
        const origTime = m.currentTime || 0;
        const wasPaused = m.paused;
        const dur = Number.isFinite(m.duration) && m.duration > 0 ? m.duration : source._durationSec || 1;
        const rawTimes = isExplicitVapYyeva
          ? [origTime > 0 ? origTime : Math.min(0.12, dur * 0.12), dur * 0.35, dur * 0.65]
          : [origTime > 0 ? origTime : Math.min(0.15, dur * 0.15), dur * 0.45];
        const sampleTimes = Array.from(
          new Set(rawTimes.map((t) => Math.max(0, Math.min(Math.max(0, dur - 0.02), Number(t.toFixed(3))))))
        );
        for (const t of sampleTimes) {
          if (source !== S) return;
          try {
            if (m.readyState < 2 || Math.abs(m.currentTime - t) > 0.05) {
              await Promise.race([seekVideo(m, t), sleep(380)]);
            }
            if (m.readyState >= 2) {
              ax.clearRect(0, 0, pw, ph);
              ax.drawImage(m, 0, 0, pw, ph);
              const imgData = ax.getImageData(0, 0, pw, ph);
              const res = detectAlphaLayoutFromRgbaFrame(
                imgData.data,
                pw,
                ph,
                isExplicitVapYyeva ? (ext === 'vap' || /_vap\./i.test(f.name) ? 'vap' : 'yyeva') : ext
              );
              if (res.layout !== 'n' && res.meta) {
                const scaleRect = (r: number[]) => [
                  Math.round(r[0] * sxRatio),
                  Math.round(r[1] * syRatio),
                  even(Math.max(2, Math.round(r[2] * sxRatio))),
                  even(Math.max(2, Math.round(r[3] * syRatio))),
                ];
                meta = {
                  ...res.meta,
                  c: scaleRect(res.meta.c),
                  a: scaleRect(res.meta.a),
                  videoW: vw,
                  videoH: vh,
                };
                break;
              }
            }
          } catch (_) {}
        }
        try {
          if (Math.abs(m.currentTime - origTime) > 0.05) {
            m.currentTime = origTime;
          }
          if (!wasPaused && !source.paused) m.play().catch(() => {});
        } catch (_) {}
      }

      if (!meta && isExplicitVapYyeva && m.videoWidth >= 4 && m.videoHeight >= 4) {
        const vw = m.videoWidth;
        const vh = m.videoHeight;
        const isVapName = ext === 'vap' || /_vap\./i.test(f.name);
        const aspect = vw / Math.max(1, vh);
        if (isVapName && aspect >= 1.25 && aspect <= 1.72) {
          const aw = Math.floor(vw / 3) & ~1;
          const cw = vw - aw;
          const ah = Math.floor(vh / 2) & ~1;
          meta = {
            kind: 'VAP',
            c: [0, 0, cw, vh],
            a: [cw, 0, aw, ah],
            fps: source.fps,
            frames: source.n,
            videoW: vw,
            videoH: vh,
            alphaLayout: 'r',
          };
        } else {
          const hw = Math.max(2, Math.floor(vw / 2));
          meta = {
            kind: isVapName ? 'VAP' : 'YYEVA',
            c: [0, 0, hw, vh],
            a: [hw, 0, hw, vh],
            fps: source.fps,
            frames: source.n,
            videoW: vw,
            videoH: vh,
            alphaLayout: 'r',
          };
        }
      }

      if (source !== S) return;
      if (!meta) {
        delete m.dataset.vapSourceVideo;
        m.style.visibility = '';
        if (!source._finDone) fin();
        return;
      }
      source._detectedMeta = meta;
      applyVideoMetaAndLayout(source, m, f, meta);
    };
    let lastURL = null;
    dlBar = window.dlBar = function (message, blob, name) {
      let el = $('#dlbar');
      if (!el) {
        el = document.createElement('div');
        el.id = 'dlbar';
        el.style.cssText =
          'position:fixed;left:50%;transform:translateX(-50%);bottom:24px;z-index:99;background:#14141c;border:1px solid var(--ac);padding:12px;display:flex;gap:10px;align-items:center;flex-wrap:wrap;max-width:92vw;overflow-wrap:anywhere';
        document.body.appendChild(el);
      }
      if (lastURL) {
        URL.revokeObjectURL(lastURL);
        lastURL = null;
      }
      el.replaceChildren();
      const span = document.createElement('span');
      span.textContent = message;
      el.appendChild(span);
      if (blob) {
        lastURL = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = lastURL;
        a.download = name;
        a.className = 'pill';
        a.textContent = 'Download file';
        el.appendChild(a);
        const save = document.createElement('button');
        save.className = 'pill';
        save.textContent = 'تنزيل تلقائي';
        save.onclick = () => {
          a.click();
          toast('تم التنزيل تلقائياً: ' + name);
        };
        el.appendChild(save);
      }
      const close = document.createElement('button');
      close.className = 'pill';
      close.textContent = '✕';
      close.onclick = () => {
        if (lastURL) URL.revokeObjectURL(lastURL);
        lastURL = null;
        el.remove();
      };
      el.appendChild(close);
    };
    dl0 = async function (blob, name) {
      if (!(blob instanceof Blob) || !blob.size) throw Error('Exporter returned an empty file');
      const a = document.createElement('a'),
        url = URL.createObjectURL(blob);
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      toast('Download requested: ' + name);
    };
    dl = async function (blob, name) {
      if (!(blob instanceof Blob) || !blob.size) throw Error('Exporter returned an empty file');
      const batchInterceptor = (window as any).__batchDlInterceptor;
      if (typeof batchInterceptor === 'function') {
        batchInterceptor(blob, name);
        return blob;
      }
      const savedPct =
        cur && cur.size > 0 && blob.size < cur.size && /\.(mp4|mov|webm|svga|gif|webp|png|pag)$/i.test(name)
          ? Math.max(1, Math.round(((cur.size - blob.size) / cur.size) * 100))
          : 0;
      const sizeInfo =
        savedPct > 0
          ? `${kb(blob.size)} (↓ ${savedPct}% من ${kb(cur.size)})`
          : kb(blob.size);
      dlBar('File ready: ' + name + ' · ' + sizeInfo, blob, name);
      status('Ready: ' + name + ' · ' + sizeInfo + ' — use Download file if the download did not start.');
      await dl0(blob, name);
      if (!(blob as any)?.__certAlreadyEmbedded) {
        void issueAndAutoAttachGiftCertificate({
          giftFileName: name,
          fileSizeBytes: blob.size,
          sourceStudio: 'منصة المصمم أحمد للهدايا',
        });
      }
      return blob;
    };
    function settings() {
      return Object.fromEntries(
        ['w', 'h', 'fps', 'projectDurationSec', 'qual', 'fmt', 'lay', 'fit', 'scale', 'mirror', 'trimStart', 'trimEnd']
          .map((id) => [id, $('#' + id)?.value ?? ''])
          .concat([['trim', $('#trim').checked]])
      );
    }
    function geometry(W, H) {
      const scale = Number($('#scale').value) / 100,
        fit = $('#fit').value,
        mirror = $('#mirror').value;
      if (!Number.isFinite(scale) || scale <= 0 || scale > 10)
        throw Error('Content scale must be between 1 and 1000%');
      let w = W,
        h = H;
      if (fit !== 'stretch') {
        const r = fit === 'contain' ? Math.min(W / S.w, H / S.h) : Math.max(W / S.w, H / S.h);
        w = S.w * r;
        h = S.h * r;
      }
      return {
        w: w * scale,
        h: h * scale,
        sx: mirror === 'horizontal' ? -1 : 1,
        sy: mirror === 'vertical' ? -1 : 1,
      };
    }
    let _wmShineScratchCv: HTMLCanvasElement | null = null;
    let _wmShineScratchCtx: CanvasRenderingContext2D | null = null;
    function drawWatermarksToCtx(x: CanvasRenderingContext2D, W: number, H: number) {
      const wmLayers: any[] = (window as any).__WATERMARK_LAYERS || [];
      if (wmLayers.length === 0) return;
      const wmBaseW = (S && S.w) || wmLayers[0]?.animWidth || W;
      const wmBaseH = (S && S.h) || wmLayers[0]?.animHeight || H;
      const { frame: activeFrame, totalFrames: activeTotal } = getActiveComposerPlaybackFrame(36);
      for (const wm of wmLayers) {
        const gridSource = wm._gridBmp || wm._gridImg;
        if (gridSource) {
          x.save();
          x.globalAlpha = Math.max(0.02, Math.min(1, (Number(wm.gridOpacity ?? 38) || 0) / 100));
          x.drawImage(gridSource, 0, 0, W, H);
          x.restore();
        }
        const imSource = wm._bmp || wm._img;
        if (!imSource) continue;
        const drawW = wm.width * (W / Math.max(1, wmBaseW));
        const drawH = wm.height * (H / Math.max(1, wmBaseH));
        const [a, b, c, d, tx, ty] = computeAffineMatrix2D(
          wm.x * (W / Math.max(1, wmBaseW)),
          wm.y * (H / Math.max(1, wmBaseH)),
          drawW,
          drawH,
          wm.scale,
          wm.rotation
        );
        x.save();
        x.globalAlpha = Math.max(0, Math.min(1, wm.opacity / 100));
        x.transform(a, b, c, d, tx, ty);
        if (wm.shine?.enabled && drawW >= 1 && drawH >= 1) {
          const sw = Math.max(2, Math.round(drawW));
          const sh = Math.max(2, Math.round(drawH));
          if (!_wmShineScratchCv || _wmShineScratchCv.width !== sw || _wmShineScratchCv.height !== sh) {
            _wmShineScratchCv = mk(sw, sh);
            _wmShineScratchCtx = _wmShineScratchCv.getContext('2d');
          }
          const scx = _wmShineScratchCtx;
          if (scx && _wmShineScratchCv) {
            scx.clearRect(0, 0, sw, sh);
            scx.drawImage(imSource, 0, 0, sw, sh);
            applyLayerShineToCanvasCtx(scx, sw, sh, activeFrame, Math.max(36, activeTotal), wm.shine);
            x.drawImage(_wmShineScratchCv, 0, 0, drawW, drawH);
          } else {
            x.drawImage(imSource, 0, 0, drawW, drawH);
          }
        } else {
          x.drawImage(imSource, 0, 0, drawW, drawH);
        }
        x.restore();
      }
    }

    function getActiveComposerPlaybackFrame(fallbackBaseTotal = 30): { frame: number; totalFrames: number } {
      const renderIdx = (window as any).__activeRenderFrame;
      const renderTot = (window as any).__activeRenderTotalFrames;
      if (typeof renderIdx === 'number' && Number.isFinite(renderIdx)) {
        return {
          frame: Math.max(0, renderIdx),
          totalFrames: Math.max(1, Number(renderTot) || (S && S.n) || fallbackBaseTotal),
        };
      }
      const st: ProjectComposerState | undefined = (window as any).__projectComposerState;
      const getTransformMaxFrame = (t: ProjectLayerTransform | null | undefined): number => {
        if (!t) return 0;
        const e = Number(t.endFrame ?? 0);
        const ve = t.visibilityEnabled ? Number(t.visibilityEndFrame ?? 0) : 0;
        const wp = Array.isArray(t.motionWaypoints)
          ? Math.max(0, ...t.motionWaypoints.map((w) => Number(w.frame) || 0))
          : 0;
        return Math.max(e, ve, wp);
      };
      const hasAnyStaticShine = Boolean(
        st?.primaryTransform?.shine?.enabled ||
        st?.overlays?.some((o) => o?.transform?.shine?.enabled)
      );
      let animMaxF = Math.max(hasAnyStaticShine ? 35 : 29, getTransformMaxFrame(st?.primaryTransform));
      for (const ov of st?.overlays || []) {
        animMaxF = Math.max(animMaxF, getTransformMaxFrame(ov?.transform));
      }
      if (S) {
        for (const sl of getEffectiveMaskSlots(S)) {
          animMaxF = Math.max(animMaxF, getTransformMaxFrame((sl as any).motionTransform));
        }
      }
      const minAnimFrames = animMaxF + 1;
      const fps = Math.max(1, (S && S.fps) || 24);
      const hasAnyAnim =
        hasAnimatedMotion(st?.primaryTransform) ||
        Boolean(st?.overlays?.some((o) => hasAnimatedMotion(o?.transform))) ||
        anySlotHasAnimatedMotion(S);
      const srcFrames = S && S.n > 1 ? S.n : hasAnyAnim ? minAnimFrames : Math.max(1, (S && S.n) || fallbackBaseTotal);

      if (S && S.vid && Number.isFinite(S.vid.currentTime)) {
        return { frame: Math.max(0, Math.floor(S.vid.currentTime * fps)), totalFrames: srcFrames };
      }
      if (typeof (window as any).__svgaCurrentFrame === 'number') {
        return { frame: Math.max(0, (window as any).__svgaCurrentFrame), totalFrames: srcFrames };
      }
      if (window.SVP) {
        const cf =
          window.SVP.currentFrame ??
          (window.SVP as any)._currentFrame ??
          (window.SVP._renderer?.currentFrame || 0);
        return { frame: Math.max(0, Number(cf) || 0), totalFrames: srcFrames };
      }
      if (anim && typeof anim.currentFrame === 'number') {
        return { frame: Math.max(0, anim.currentFrame), totalFrames: srcFrames };
      }
      if (typeof (window as any).__currentAnimationStepIdx === 'number') {
        return { frame: Math.max(0, (window as any).__currentAnimationStepIdx), totalFrames: srcFrames };
      }
      if (S && typeof (S as any).currentFrame === 'number') {
        return { frame: Math.max(0, (S as any).currentFrame), totalFrames: srcFrames };
      }
      if (!S || S.n <= 1) {
        const startMs = Number((window as any).__composerAnimStartMs || 0) || performance.now();
        if (!(window as any).__composerAnimStartMs) (window as any).__composerAnimStartMs = startMs;
        if (S && S.paused) {
          return { frame: Math.max(0, Number((window as any).__composerStaticPausedFrame || 0)), totalFrames: srcFrames };
        }
        const elapsedFrames = Math.floor(((performance.now() - startMs) / 1000) * fps) % Math.max(1, srcFrames);
        return { frame: Math.max(0, elapsedFrames), totalFrames: srcFrames };
      }
      return { frame: 0, totalFrames: srcFrames };
    }
    (window as any).__getActiveComposerPlaybackFrame = getActiveComposerPlaybackFrame;
    (window as any).__getCurrentComposerFrame = () => getActiveComposerPlaybackFrame().frame;

    let _featherScratchCv: HTMLCanvasElement | null = null;
    let _featherScratchCtx: CanvasRenderingContext2D | null = null;
    let _bufferedPrimaryCv: HTMLCanvasElement | null = null;
    let _bufferedPrimaryCtx: CanvasRenderingContext2D | null = null;

    function contentDraw(draw, x, W, H) {
      const g = geometry(W, H);
      const compState: ProjectComposerState | undefined = (window as any).__projectComposerState;
      const rawPTrans = compState?.primaryTransform || DEFAULT_LAYER_TRANSFORM;
      const baseW = Math.max(1, (S && S.w) || W);
      const baseH = Math.max(1, (S && S.h) || H);
      const { frame: activeFrame, totalFrames: activeTotal } = getActiveComposerPlaybackFrame();
      const pTrans = interpolateTransformAtFrame(rawPTrans, activeFrame, activeTotal, baseW, baseH);
      const primaryOnlyPass = Boolean((window as any).__vapRenderPrimaryOnly);

      const isVapSrc = Boolean(S && S.meta);
      const hasNonVapMaskReps =
        !primaryOnlyPass &&
        S &&
        !isVapSrc &&
        (window as any).__bakeReplacedVapSlotsInRender !== false &&
        (Object.values(S?._vapSlotReplacements || {}).some((r: any) => r && r.active && !r.hidden) ||
          getEffectiveMaskSlots(S).some((sl: any) => Boolean(parseHexColorRgb((sl as any).fillColor))));

      // Render transformed primary canvas into an offscreen buffer first when VAP is active
      // (so __vapPaintExtPairs is populated for belowOverlays & aboveOverlays before compositing!)
      let bufferedPrimaryCanvas: HTMLCanvasElement | null = null;
      const drawPrimaryToCtx = (targetCtx: CanvasRenderingContext2D) => {
        if (pTrans.visible === false || (Number(pTrans.opacity ?? 100) || 0) <= 0.001) return;
        const dx = (Number(pTrans.offsetX) || 0) * (W / baseW);
        const dy = (Number(pTrans.offsetY) || 0) * (H / baseH);
        const pScale = Math.max(0.05, Math.min(5, (Number(pTrans.scale) || 100) / 100));
        const pRot = ((Number(pTrans.rotation) || 0) * Math.PI) / 180;
        const pFlipX = pTrans.flipH ? -1 : 1;
        const pFlipY = pTrans.flipV ? -1 : 1;
        const pAlpha = Math.max(0, Math.min(1, (Number(pTrans.opacity ?? 100) || 0) / 100));

        targetCtx.save();
        targetCtx.globalAlpha = pAlpha;
        targetCtx.translate(W / 2 + dx, H / 2 + dy);
        if (Math.abs(pRot) > 0.0001) targetCtx.rotate(pRot);
        targetCtx.scale(g.sx * pFlipX * pScale, g.sy * pFlipY * pScale);
        targetCtx.translate(-g.w / 2, -g.h / 2);

        const featherCfg = (window as any).__edgeFeather || (window as any).__bakedEdgeFeather;
        const needsFeather = Boolean(
          featherCfg?.enabled &&
            (featherCfg.topMargin > 0 ||
              featherCfg.bottomMargin > 0 ||
              featherCfg.leftMargin > 0 ||
              featherCfg.rightMargin > 0 ||
              featherCfg.featherRadius > 0)
        );
        const nonVapErasures: VapDummyErasureRegion[] =
          S && !S.meta && Array.isArray(S._dummyMaskErasures) ? S._dummyMaskErasures : [];
        const needsPrimaryShine = Boolean(
          pTrans.shine?.enabled && !(window as any).__suppressPrimaryShineInRender
        );

        if (needsFeather || nonVapErasures.length > 0 || needsPrimaryShine) {
          const pw = Math.max(1, Math.round(g.w));
          const ph = Math.max(1, Math.round(g.h));
          if (!_featherScratchCv || _featherScratchCv.width !== pw || _featherScratchCv.height !== ph) {
            _featherScratchCv = document.createElement('canvas');
            _featherScratchCv.width = pw;
            _featherScratchCv.height = ph;
            _featherScratchCtx = _featherScratchCv.getContext('2d', { willReadFrequently: true });
          }
          const pCv = _featherScratchCv;
          const pCtx = _featherScratchCtx;
          if (pCtx) {
            pCtx.clearRect(0, 0, pw, ph);
            draw(pCtx, g.w, g.h);
            if (nonVapErasures.length > 0) {
              const rsx = pw / baseW;
              const rsy = ph / baseH;
              const imgData = pCtx.getImageData(0, 0, pw, ph);
              const scaledErasures: VapDummyErasureRegion[] = nonVapErasures.map((er) => {
                const sfW = Math.max(1, Math.round(er.frame[2] * rsx));
                const sfH = Math.max(1, Math.round(er.frame[3] * rsy));
                let scaledSil = er.silhouetteRgba;
                if (er.silhouetteRgba && (pw !== baseW || ph !== baseH)) {
                  const ow = Math.max(1, Math.round(er.frame[2]));
                  const oh = Math.max(1, Math.round(er.frame[3]));
                  const outSil = new Uint8ClampedArray(sfW * sfH * 4);
                  for (let y = 0; y < sfH; y++) {
                    const sy = Math.min(oh - 1, Math.floor((y * oh) / sfH));
                    for (let x = 0; x < sfW; x++) {
                      const sx = Math.min(ow - 1, Math.floor((x * ow) / sfW));
                      const sOff = (sy * ow + sx) * 4;
                      const dOff = (y * sfW + x) * 4;
                      outSil[dOff] = er.silhouetteRgba[sOff];
                      outSil[dOff + 1] = er.silhouetteRgba[sOff + 1];
                      outSil[dOff + 2] = er.silhouetteRgba[sOff + 2];
                      outSil[dOff + 3] = er.silhouetteRgba[sOff + 3];
                    }
                  }
                  scaledSil = outSil;
                }
                return {
                  ...er,
                  frame: [Math.round(er.frame[0] * rsx), Math.round(er.frame[1] * rsy), sfW, sfH],
                  silhouetteRgba: scaledSil,
                };
              });
              eraseDummyMaskPixelsFromRgba(imgData.data, pw, ph, scaledErasures);
              pCtx.putImageData(imgData, 0, 0);
            }
            if (needsFeather) {
              applyEdgeFeatherToContext(pCtx, g.w, g.h, featherCfg);
            }
            if (needsPrimaryShine && pTrans.shine) {
              applyLayerShineToCanvasCtx(pCtx, pw, ph, activeFrame, activeTotal, pTrans.shine);
            }
            targetCtx.drawImage(pCv, 0, 0, g.w, g.h);
          } else {
            draw(targetCtx, g.w, g.h);
          }
        } else {
          draw(targetCtx, g.w, g.h);
        }
        targetCtx.restore();
      };

      if (primaryOnlyPass) {
        const prevSplit = (window as any).__contentDrawSplitExtMaskBands;
        (window as any).__contentDrawSplitExtMaskBands = true;
        try {
          drawPrimaryToCtx(x);
          if ((window as any).__chromaKey?.enabled) {
            applyChromaKeyToContext(x, W, H, (window as any).__chromaKey);
          }
        } finally {
          (window as any).__contentDrawSplitExtMaskBands = prevSplit;
        }
        return;
      }

      try {
        if (isVapSrc) {
          (window as any).__contentDrawSplitExtMaskBands = true;
          if (!_bufferedPrimaryCv || _bufferedPrimaryCv.width !== W || _bufferedPrimaryCv.height !== H) {
            _bufferedPrimaryCv = mk(W, H);
            _bufferedPrimaryCtx = _bufferedPrimaryCv.getContext('2d');
          }
          bufferedPrimaryCanvas = _bufferedPrimaryCv;
          const bCtx = _bufferedPrimaryCtx!;
          bCtx.clearRect(0, 0, W, H);
          drawPrimaryToCtx(bCtx);
        }

        // Exact 7-Pass Unified Stack Compositing:
        // 1. belowOverlays masks
        if (isVapSrc && typeof (window as any).__vapPaintExtPairs === 'function') {
          (window as any).__vapPaintExtPairs(x, W, H, 'belowOverlays');
        } else if (hasNonVapMaskReps) {
          renderMaskOverlaySlotsIntoCtx(x, W, H, S, false, true, 'belowOverlays');
        }

        // 2. Composer 'below' overlays / frames
        if (typeof (window as any).__drawComposerOverlays === 'function') {
          (window as any).__drawComposerOverlays(x, W, H, 'below');
        }

        // 3. behindPrimary masks (both VAP and Non-VAP render in unshifted stage coordinates!)
        if (isVapSrc && typeof (window as any).__vapPaintExtPairs === 'function') {
          (window as any).__vapPaintExtPairs(x, W, H, 'behindPrimary');
        } else if (hasNonVapMaskReps) {
          renderMaskOverlaySlotsIntoCtx(x, W, H, S, false, true, 'behindPrimary');
        }

        // 4. Primary Gift (cleanly transformed by primaryTransform without shifting masks)
        if (bufferedPrimaryCanvas) {
          x.drawImage(bufferedPrimaryCanvas, 0, 0, W, H);
        } else {
          drawPrimaryToCtx(x);
        }

        // 5. abovePrimary masks (sit above primary gift, yet strictly BEHIND added 'above' frames/overlays!)
        if (isVapSrc && typeof (window as any).__vapPaintExtPairs === 'function') {
          (window as any).__vapPaintExtPairs(x, W, H, 'abovePrimary');
        } else if (hasNonVapMaskReps) {
          renderMaskOverlaySlotsIntoCtx(x, W, H, S, false, true, 'abovePrimary');
        }

        // 6. Composer 'above' added frames / images / videos / SVGAs
        if (typeof (window as any).__drawComposerOverlays === 'function') {
          (window as any).__drawComposerOverlays(x, W, H, 'above');
        }

        // 7. Watermark layers & aboveOverlays masks
        drawWatermarksToCtx(x, W, H);

        if (isVapSrc && typeof (window as any).__vapPaintExtPairs === 'function') {
          (window as any).__vapPaintExtPairs(x, W, H, 'aboveOverlays');
        } else if (hasNonVapMaskReps) {
          renderMaskOverlaySlotsIntoCtx(x, W, H, S, false, true, 'aboveOverlays');
        }

        if ((window as any).__chromaKey?.enabled) {
          applyChromaKeyToContext(x, W, H, (window as any).__chromaKey);
        }
      } finally {
        (window as any).__contentDrawSplitExtMaskBands = false;
        (window as any).__vapPaintExtPairs = null;
      }
    }
    function exportOptions() {
      const W = Number($('#w').value),
        H = Number($('#h').value),
        fps = Number($('#fps').value),
        quality = Number($('#qual').value);
      if (!Number.isInteger(W) || !Number.isInteger(H) || W < 1 || H < 1 || W > 8192 || H > 8192)
        throw Error('Width and height must be whole numbers between 1 and 8192');
      if (!Number.isFinite(fps) || fps < 1 || fps > 120) throw Error('FPS must be between 1 and 120');
      if (!Number.isFinite(quality) || quality < 1 || quality > 100)
        throw Error('Quality must be between 1 and 100');
      const natTotalDur = S.vid
        ? Number.isFinite(S.vid.duration) && S.vid.duration > 0
          ? S.vid.duration
          : S._naturalDurationSec || S._durationSec || S.n / Math.max(1, S.fps)
        : S._naturalDurationSec || S.n / Math.max(1, S.fps);
      const activeDur =
        typeof S._durationSec === 'number' && S._durationSec > 0
          ? S._durationSec
          : S.n / Math.max(1, S.fps);
      let start = Number(S._timelineStartSec || 0),
        end = start + activeDur;
      const featherCfg = (window as any).__edgeFeather;
      const trimCheckbox = $('#trim') as HTMLInputElement | null;
      const isTrimChecked = Boolean(trimCheckbox && trimCheckbox.checked);
      const isFeatherTrimActive = Boolean(featherCfg && featherCfg.trimEnabled);

      if (isTrimChecked) {
        start = Number(($('#trimStart') as HTMLInputElement)?.value || 0);
        const rawTrimEnd = Number(($('#trimEnd') as HTMLInputElement)?.value || 0);
        end = Number.isFinite(rawTrimEnd) && rawTrimEnd > start ? rawTrimEnd : start + activeDur;
        start = Math.max(0, Math.min(300, start));
        end = Math.max(start + 0.05, Math.min(start + 300, end));
      } else if (isFeatherTrimActive) {
        start = Number(featherCfg.trimStartTime || 0);
        end = Number(featherCfg.trimEndTime || Math.max(natTotalDur, activeDur));
        const maxLim = Math.max(natTotalDur, activeDur);
        start = Math.max(0, Math.min(maxLim - 0.001, start));
        end = Math.max(start + 0.001, Math.min(maxLim, end));
      } else if (S._timelineFpsOnlyChanged && S._naturalDurationSec > 0) {
        start = 0;
        end = Math.max(0.05, Math.min(300, S._naturalDurationSec));
      } else {
        const durInputEl = document.getElementById('projectDurationSec') as HTMLInputElement | null;
        const rawDurInput = durInputEl ? Number(durInputEl.value) : NaN;
        if (S._timelineModified && Number.isFinite(rawDurInput) && rawDurInput > 0) {
          start = 0;
          end = Math.max(0.05, Math.min(300, rawDurInput));
        }
      }
      geometry(W, H);
      return { W, H, fps, q: quality / 100, start, end, nk: Math.max(1, Math.round((end - start) * fps)) };
    }
    exportOptionsRef = exportOptions;
    getEffectiveMaskSlotsRef = getEffectiveMaskSlots;
    resolveEffectivePlacementsForSourceRef = resolveEffectivePlacementsForSource;
    seekVideoRef = seekVideo;
    contentDrawRef = contentDraw;
    async function encodeMP4(o) {
      if (window.AU?.detectPromise) {
        try {
          await window.AU.detectPromise;
        } catch (_) {}
      }
      if (!window.VideoEncoder || !window.VideoFrame || !window.Mp4Muxer) {
        if (o.vapCompat) {
          throw Error('WebCodecs H.264 encoder is unavailable in this browser for VAP/YYEVA export.');
        }
        return recordMP4(o);
      }
      let config = null;
      const qualityPct = Math.max(1, Math.min(100, Math.round((Number(o.q) || 1) * 100)));
      const bitrateFps = Math.max(1, Number(o.bitrateFps) > 0 ? Number(o.bitrateFps) : o.fps);
      const vapSmartPlan = o.vapCompat && o.vapSmartPlan ? o.vapSmartPlan : null;
      const targetBitrate = o.vapCompat
        ? vapSmartPlan
          ? vapSmartPlan.targetBitrate
          : computeVapYyevaVideoBitrate(o.VW, o.VH, bitrateFps, qualityPct, Boolean(o.hasDynamicMasks))
        : Math.round(Math.min(60e6, Math.max(150_000, o.VW * o.VH * bitrateFps * 0.28)) * o.q);
      const encoderConfigs = buildMp4VideoEncoderConfigs(
        o.VW,
        o.VH,
        o.fps,
        targetBitrate,
        Boolean(o.vapCompat),
        o.vapCompat
          ? {
              minBitrate: vapSmartPlan ? vapSmartPlan.minBitrate : 100_000,
              preferVariableBitrate: vapSmartPlan ? vapSmartPlan.preferVariableBitrate : true,
              preferCabacMain: vapSmartPlan ? vapSmartPlan.preferCabacMain : false,
              preserveColorSpace: true,
            }
          : { preserveColorSpace: true }
      );
      for (const c of encoderConfigs) {
        try {
          if ((await VideoEncoder.isConfigSupported(c)).supported) {
            config = c;
            break;
          }
        } catch (_) {}
      }
      if (!config) {
        if (o.vapCompat) {
          throw Error('No compatible H.264 Constrained Baseline/Main encoder found for VAP/YYEVA.');
        }
        return recordMP4(o);
      }
      const audio = window.finalAudio && window.finalAudio();
      let audioConfig = null;
      if (audio && audio.buf && window.AudioEncoder && window.AudioData) {
        const audioBitrateHint = o.vapCompat
          ? vapSmartPlan
            ? vapSmartPlan.audioBitrate
            : qualityPct < 65
              ? 64_000
              : qualityPct < 90
                ? 96_000
                : 128_000
          : undefined;
        const audioCandidates = buildAudioEncoderCandidates(
          audio.buf.sampleRate,
          audio.buf.numberOfChannels,
          audioBitrateHint
        );
        for (const cand of audioCandidates) {
          try {
            const sup = await AudioEncoder.isConfigSupported({
              codec: cand.codec,
              sampleRate: cand.sampleRate,
              numberOfChannels: cand.numberOfChannels,
              bitrate: cand.bitrate,
            });
            if (sup && sup.supported) {
              audioConfig = cand;
              break;
            }
          } catch (_) {}
        }
      }
      const target = new Mp4Muxer.ArrayBufferTarget(),
        // Omit `frameRate` so Mp4Muxer uses its high-precision 57600 timescale (exact ticks for 10/12/15/20/24/25/30/60 FPS)
        mux = new Mp4Muxer.Muxer({
          target,
          fastStart: 'in-memory',
          firstTimestampBehavior: 'offset',
          video: { codec: 'avc', width: o.VW, height: o.VH },
          ...(audioConfig
            ? {
                audio: {
                  codec: audioConfig.muxCodec,
                  sampleRate: audioConfig.sampleRate,
                  numberOfChannels: audioConfig.numberOfChannels,
                },
              }
            : {}),
        });
      let failure = null,
        ve = null,
        ae = null;
      const rawVChunks: Array<{ data: Uint8Array; type: 'key' | 'delta'; meta: any }> = [];
      const rawAChunks: Array<{ data: Uint8Array; type: 'key' | 'delta'; meta: any; timestamp: number; duration?: number }> = [];
      const fail = (e) => {
          failure = e;
        },
        guard = () => {
          if (failure) throw failure;
        };
      try {
        ve = new VideoEncoder({
          output: (chunk, meta) => {
            const data = new Uint8Array(chunk.byteLength);
            chunk.copyTo(data);
            rawVChunks.push({
              data,
              type: chunk.type === 'key' ? 'key' : 'delta',
              meta,
            });
          },
          error: fail,
        });
        ve.configure(config);
        const cvs = [mk(o.VW, o.VH), mk(o.VW, o.VH)],
          ctxs = cvs.map(
            (cv) =>
              cv.getContext('2d', {
                alpha: false,
                colorSpace: 'srgb',
                willReadFrequently: Boolean(o.vapCompat),
              } as CanvasRenderingContext2DSettings) ||
              cv.getContext('2d', { alpha: false, willReadFrequently: Boolean(o.vapCompat) })
          );
        const keyInterval =
          Number(o.keyInterval) > 0
            ? Math.max(1, Math.round(o.keyInterval))
            : o.nk <= 3
              ? 1
              : Math.min(Math.max(1, Math.round(o.fps)), Math.max(2, Math.floor(o.nk / 2)));
        let lastYieldMs = performance.now();
        let lastEncPct = -1;
        for (let k = 0; k < o.nk; k++) {
          guard();
          const bufIdx = k & 1;
          const c = cvs[bufIdx];
          const x = ctxs[bufIdx];
          await o.paint(x, k);
          const timing = buildDeterministicVideoChunkTiming(k, o.fps);
          const f = new VideoFrame(c, {
            timestamp: timing.timestampUs,
            duration: timing.durationUs,
          });
          try {
            ve.encode(f, { keyFrame: k % keyInterval === 0 });
          } finally {
            f.close();
          }
          const deadline = performance.now() + 15000;
          while (ve.encodeQueueSize > 8) {
            guard();
            if (performance.now() > deadline) throw Error('Video encoder stalled');
            await sleep(4);
          }
          const nowYield = performance.now();
          if (nowYield - lastYieldMs >= 16) {
            lastYieldMs = nowYield;
            await new Promise((r) => requestAnimationFrame(r));
          }
          const pct = Math.round(((k + 1) * 100) / o.nk);
          if (pct !== lastEncPct && (k % 5 === 0 || k + 1 === o.nk)) {
            lastEncPct = pct;
            status('Encoding ' + pct + '%');
          }
        }
        await timed(ve.flush(), 30000, 'Video encoder');
        guard();
        if (!rawVChunks.length) throw Error('Video encoder emitted zero frames');
        let audioFrameLen = 1024;
        if (audioConfig && audio && audio.buf) {
          ae = new AudioEncoder({
            output: (chunk, meta) => {
              const data = new Uint8Array(chunk.byteLength);
              chunk.copyTo(data);
              rawAChunks.push({
                data,
                type: chunk.type === 'key' ? 'key' : 'delta',
                meta,
                timestamp: Number.isFinite(chunk.timestamp) ? chunk.timestamp : 0,
                duration: Number.isFinite(chunk.duration) && chunk.duration > 0 ? chunk.duration : undefined,
              });
            },
            error: fail,
          });
          ae.configure({
            codec: audioConfig.codec,
            sampleRate: audioConfig.sampleRate,
            numberOfChannels: audioConfig.numberOfChannels,
            bitrate: audioConfig.bitrate,
          });
          const sr = audioConfig.sampleRate,
            ch = audioConfig.numberOfChannels,
            srcSr = audio.buf.sampleRate || sr,
            chunkLen = (audioFrameLen = getOptimalAudioFrameSize(audioConfig.muxCodec)),
            rawTotal = Math.max(1, Math.round((o.nk / o.fps) * sr)),
            total = Math.ceil(rawTotal / chunkLen) * chunkLen;
          for (let off = 0; off < total; off += chunkLen) {
            guard();
            const n = Math.min(chunkLen, total - off),
              data = new Float32Array(n * ch),
              srcOff = computeAudioChunkSampleOffset(o.start, off, srcSr, sr);
            for (let c = 0; c < ch; c++) {
              const src = audio.buf.getChannelData(Math.min(c, audio.buf.numberOfChannels - 1));
              const resampled = resampleChannelFloat32(src, srcSr, sr, n, audio.vol, srcOff, false);
              data.set(resampled, c * n);
            }
            const f = new AudioData({
              format: 'f32-planar',
              sampleRate: sr,
              numberOfChannels: ch,
              numberOfFrames: n,
              timestamp: Math.round((off * 1e6) / sr),
              data,
            });
            try {
              ae.encode(f);
            } finally {
              f.close();
            }
            const deadline = performance.now() + 15000;
            while (ae.encodeQueueSize > 16) {
              guard();
              if (performance.now() > deadline) throw Error('Audio encoder stalled');
              await sleep(3);
            }
          }
          await timed(ae.flush(), 30000, 'Audio encoder');
          guard();
        }
        status('Packaging MP4…');
        const vChunksTimed = rawVChunks.map((vc, idx) => {
          const timing = buildDeterministicVideoChunkTiming(idx, o.fps, rawVChunks.length, o.nk);
          return {
            ...vc,
            timestamp: timing.timestampUs,
            timestampUs: timing.timestampUs,
            durationUs: timing.durationUs,
          };
        });
        const aChunksTimed = normalizeMonotonicAudioChunkTimings(
          rawAChunks,
          audioConfig?.sampleRate || 48000,
          audioFrameLen
        );
        const interleaved = interleaveTimestampedMediaChunks(vChunksTimed, aChunksTimed);
        for (const item of interleaved) {
          if (item.kind === 'video' && item.video) {
            mux.addVideoChunkRaw(
              item.video.data,
              item.video.type,
              item.video.timestampUs,
              item.video.durationUs,
              ensureVapChunkColorSpaceMeta(item.video.meta)
            );
          } else if (item.kind === 'audio' && item.audio) {
            mux.addAudioChunkRaw(
              item.audio.data,
              item.audio.type,
              item.audio.timestampUs,
              item.audio.durationUs,
              item.audio.meta
            );
          }
        }
        mux.finalize();
        if (!target.buffer || !target.buffer.byteLength) throw Error('MP4 muxer returned no data');
        return new Blob([target.buffer], { type: 'video/mp4' });
      } finally {
        if (ve && ve.state !== 'closed') ve.close();
        if (ae && ae.state !== 'closed') ae.close();
      }
    }
    async function recordMP4(o) {
      if (!window.MediaRecorder)
        throw Error('MP4 encoding is unavailable. Open this file in Chrome or Edge.');
      const audio = window.finalAudio && window.finalAudio(),
        mime = (
          audio
            ? ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4']
            : ['video/mp4;codecs=avc1.42E01E', 'video/mp4']
        ).find((t) => MediaRecorder.isTypeSupported(t));
      if (!mime) throw Error('MP4 encoding is unavailable. Open this file in current Chrome or Edge.');
      status('Using real-time MP4 encoder…');
      const c = mk(o.VW, o.VH),
        x = c.getContext('2d', { alpha: false }),
        stream = c.captureStream(0),
        track = stream.getVideoTracks()[0],
        chunks = [];
      let context, source, recorder, failed;
      try {
        if (audio) {
          context = new AudioContext();
          await context.resume();
          const dest = context.createMediaStreamDestination(),
            gain = context.createGain();
          source = context.createBufferSource();
          source.buffer = audio.buf;
          gain.gain.value = audio.vol;
          source.connect(gain).connect(dest);
          dest.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
        }
        recorder = new MediaRecorder(stream, {
          mimeType: mime,
          videoBitsPerSecond: Math.round(Math.max(2e6, o.VW * o.VH * o.fps * 0.35) * o.q),
        });
        recorder.ondataavailable = (e) => {
          if (e.data.size) chunks.push(e.data);
        };
        const done = new Promise((resolve, reject) => {
          recorder.onstop = resolve;
          recorder.onerror = (e) => {
            failed = e.error || Error('MP4 recording failed');
            reject(failed);
          };
        });
        done.catch(() => {});
        await o.paint(x, 0);
        recorder.start();
        if (source && o.start < source.buffer.duration) source.start(0, o.start);
        const start = performance.now();
        for (let k = 0; k < o.nk; k++) {
          if (failed) throw failed;
          if (k) await o.paint(x, k);
          track.requestFrame();
          status('Recording ' + Math.round(((k + 1) * 100) / o.nk) + '%');
          await sleep(Math.max(0, start + ((k + 1) * 1000) / o.fps - performance.now()));
        }
        recorder.stop();
        await timed(done, 10000, 'MP4 recorder');
        if (!chunks.length) throw Error('MP4 recorder returned no data');
        return new Blob(chunks, { type: 'video/mp4' });
      } finally {
        if (recorder && recorder.state !== 'inactive') recorder.stop();
        if (source)
          try {
            source.stop();
          } catch (_) {}
        stream.getTracks().forEach((t) => t.stop());
        if (context) await context.close();
      }
    }
    exportVY = async function (format) {
      const o = exportOptions(),
        W = even(o.W),
        H = even(o.H),
        Y = format === 'yyeva',
        M = S.meta,
        m = S.vid,
        raw = S._rawDraw || S.draw,
        preserveMasks = S?._preserveMasksOnExport !== false,
        allActiveSlots = preserveMasks ? getEffectiveMaskSlots(S) : [],
        hasActiveReplacements = Boolean(
          S?._vapSlotReplacements &&
            Object.values(S._vapSlotReplacements).some((r: any) => r && r.active && !r.hidden && r.source)
        ),
        hasColoredFills = allActiveSlots.some((sl: any) => Boolean(parseHexColorRgb((sl as any).fillColor))),
        hasEmbeddedFrameEdits = Boolean(
          S?._embeddedFrameOverrides &&
            Object.values(S._embeddedFrameOverrides).some(
              (ov: any) =>
                ov &&
                (ov.hidden ||
                  ov.replacementSource ||
                  ov.replacementDataUrl ||
                  Array.isArray(ov.customFrame) ||
                  Math.abs(Number(ov.offsetX) || 0) > 0.5 ||
                  Math.abs(Number(ov.offsetY) || 0) > 0.5 ||
                  (Number(ov.scale) > 0 && Math.abs(Number(ov.scale) - 1) > 0.01))
            )
        ),
        hasDummyMaskErasures = Boolean(Array.isArray(S?._dummyMaskErasures) && S._dummyMaskErasures.length > 0),
        hasAnimatedMasks = anySlotHasAnimatedMotion(S),
        bakeReplaced = Boolean(S?._bakeReplacedSlots !== false && (hasActiveReplacements || hasColoredFills)),
        requiresVideoPixelReRender = Boolean(bakeReplaced || hasEmbeddedFrameEdits || hasDummyMaskErasures || hasAnimatedMasks),
        exportedSlots = allActiveSlots,
        plan = planVapMaskAtlasLayout({
          format: Y ? 'yyeva' : 'vap',
          W,
          H,
          srcW: S.w || W,
          srcH: S.h || H,
          slots: exportedSlots,
        }),
        { VW, VH, aFrame: a, rgbFrame: rgb, packedSlots } = plan;
      if (VW > 8192 || VH > 8192) throw Error('Packed video exceeds 8192 pixels. Reduce output dimensions.');

      const stForVap: ProjectComposerState | undefined = (window as any).__projectComposerState;
      const rawPTransForVap = stForVap?.primaryTransform || DEFAULT_LAYER_TRANSFORM;
      const isTrimActive = Boolean($('#trim')?.checked || (window as any).__edgeFeather?.trimEnabled);
      // For video sources, keep the actual encoded frame stream smooth at the source's natural FPS & duration,
      // and apply the user's requested FPS strictly to bitrate control so the animation never turns into a slideshow.
      const vyEncodeFps =
        S.vid && Number(S._naturalFps) > 0
          ? Math.max(1, Math.round(Number(S._naturalFps)))
          : o.fps;
      const vyRequestedNk =
        vyEncodeFps !== o.fps
          ? Math.max(1, Math.round((o.end - o.start) * vyEncodeFps))
          : o.nk;
      const vyPlan = planVapExportSequence({
        hasVideo: Boolean(S.vid),
        requestedNk: vyRequestedNk,
        fps: vyEncodeFps,
        start: o.start,
        end: o.end,
        trimActive: isTrimActive,
        srcTotalFrames: S._naturalN || S.n || vyRequestedNk,
      });
      const vyNk = vyPlan.nk;
      const vyEnd = vyPlan.end;
      const { metaJson, srcMFrameAtFrame, resolvedFrameAtFrame, opacityAtFrame } = buildVapDynamicMetadataJson({
        plan,
        nk: vyNk,
        fps: vyEncodeFps,
        start: o.start,
        end: vyEnd,
        srcFps: S._naturalFps || S.fps || vyEncodeFps,
        srcTotalFrames: S._naturalN || S.n || vyNk,
        srcW: S.w || W,
        srcH: S.h || H,
        loopSourceFrames: vyPlan.loopSourceFrames,
        sourceMeta: M,
        resolveSlotTransformAtFrame: (slot, fIdx, totalF) => {
          const mt = (slot as any).motionTransform as ProjectLayerTransform | undefined;
          const primaryLinked = hasAnimatedMotion(rawPTransForVap) && mt?.linkFrameAndLayer !== false;
          if (!hasAnimatedMotion(mt) && !primaryLinked && isDefaultLayerTransform(mt)) {
            return null;
          }
          const primaryAtF = interpolateTransformAtFrame(rawPTransForVap, fIdx, totalF, S.w || W, S.h || H);
          const eff = resolveLinkedTransformAtFrame(mt, rawPTransForVap, primaryAtF, fIdx, totalF, S.w || W, S.h || H);
          return {
            offsetX: Number(eff.offsetX) || 0,
            offsetY: Number(eff.offsetY) || 0,
            scale: Number(eff.scale ?? 100),
            rotation: Number(eff.rotation) || 0,
            opacity: Number(eff.opacity ?? 100),
            visible: eff.visible !== false,
          };
        },
      });

      const rgba = mk(W, H),
        rx = rgba.getContext('2d', { willReadFrequently: true }),
        alpha = mk(W, H),
        ax = alpha.getContext('2d'),
        compStateForOcc: ProjectComposerState | undefined = (window as any).__projectComposerState,
        activeOverlayList = (compStateForOcc?.overlays || []).filter(
          (ov: any) => ov && ov.transform?.visible !== false && !(ov.isVapMask && ov.linkedMaskSlotId)
        ),
        hasAboveComposerOverlays = activeOverlayList.some((ov: any) => (ov.zOrder || 'above') === 'above'),
        hasWatermarkLayers = !!(
          Array.isArray((window as any).__WATERMARK_LAYERS) &&
          (window as any).__WATERMARK_LAYERS.length > 0
        ),
        hasAboveForeground = hasAboveComposerOverlays || hasWatermarkLayers,
        hasAbovePrimarySlot = packedSlots.some((p) => resolveMaskDepthBand(p.slot) === 'abovePrimary'),
        hasBehindPrimarySlot = packedSlots.some((p) => resolveMaskDepthBand(p.slot) === 'behindPrimary'),
        hasBelowOverlaysSlot = packedSlots.some((p) => resolveMaskDepthBand(p.slot) === 'belowOverlays'),
        needAboveFgCanvas = hasAboveForeground && (hasAbovePrimarySlot || hasBehindPrimarySlot || hasBelowOverlaysSlot),
        needBehindPrimaryFgCanvas = hasBehindPrimarySlot || hasBelowOverlaysSlot,
        needBelowOverlaysFgCanvas = hasBelowOverlaysSlot,
        ocAboveCanvas = needAboveFgCanvas ? mk(W, H) : null,
        ocAboveCtx = ocAboveCanvas ? ocAboveCanvas.getContext('2d', { willReadFrequently: true }) : null,
        ocBehindCanvas = needBehindPrimaryFgCanvas ? mk(W, H) : null,
        ocBehindCtx = ocBehindCanvas ? ocBehindCanvas.getContext('2d', { willReadFrequently: true }) : null,
        ocBelowCanvas = needBelowOverlaysFgCanvas ? mk(W, H) : null,
        ocBelowCtx = ocBelowCanvas ? ocBelowCanvas.getContext('2d', { willReadFrequently: true }) : null,
        fgCropCanvas = packedSlots.length > 0 ? mk(64, 64) : null,
        fgCropCtx = fgCropCanvas ? fgCropCanvas.getContext('2d', { willReadFrequently: true }) : null,
        hasComposerEdits = hasActiveComposerModifications((window as any).__projectComposerState),
        direct = !!(
          M &&
          m &&
          $('#fit').value === 'stretch' &&
          +$('#scale').value === 100 &&
          $('#mirror').value === 'none' &&
          !(window as any).__edgeFeather?.enabled &&
          !(window as any).__chromaKey?.enabled &&
          !requiresVideoPixelReRender &&
          !hasWatermarkLayers &&
          !hasComposerEdits
        );

      const rawSmartMode = String((window as any).__vapSmartCompressMode || 'balanced');
      const smartMode: VapSmartCompressMode =
        rawSmartMode === 'off' || rawSmartMode === 'hq' || rawSmartMode === 'balanced' || rawSmartMode === 'deep'
          ? rawSmartMode
          : 'balanced';
      const vapSmartPlan = computeVapSmartCompressionPlan({
        mode: smartMode,
        videoWidth: VW,
        videoHeight: VH,
        fps: o.fps,
        qualityPercent: Math.round((Number(o.q) || 1) * 100),
        hasDynamicMasks: packedSlots.length > 0,
        sourceBytes: Number((cur as any)?.__originalSize ?? cur?.size ?? 0),
        durationSec: Math.max(0.1, vyEnd - o.start),
      });
      const alphaSnapLow = vapSmartPlan.alphaSnapThreshold;
      const alphaSnapHigh = 255 - alphaSnapLow;
      const vyKeyInterval =
        smartMode !== 'off' && vyNk > Math.round(vyEncodeFps * 2)
          ? Math.min(
              Math.max(vyPlan.keyInterval || 15, Math.round(vyEncodeFps * vapSmartPlan.gopSeconds)),
              Math.max(2, Math.floor(vyNk / 2))
            )
          : o.q < 0.95 && vyNk > Math.round(vyEncodeFps * 1.5)
            ? Math.min(
                Math.max(vyPlan.keyInterval || 15, Math.round(vyEncodeFps * 2)),
                Math.max(2, Math.floor(vyNk / 2))
              )
            : vyPlan.keyInterval;

      const prevBakeFlag = (window as any).__bakeReplacedVapSlotsInRender;
      (window as any).__bakeReplacedVapSlotsInRender = bakeReplaced;
      const prevExpFlag = (window as any).__vapExportingFrames;
      (window as any).__vapExportingFrames = true;
      let out: Blob;
      try {
        out = await encodeMP4({
          ...o,
          fps: vyEncodeFps,
          bitrateFps: o.fps,
          vapCompat: true,
          vapSmartPlan,
          hasDynamicMasks: packedSlots.length > 0,
          nk: vyNk,
          end: vyEnd,
          keyInterval: vyKeyInterval,
          VW,
          VH,
          paint: async (x, k) => {
            (window as any).__activeRenderFrame = k;
            (window as any).__activeRenderTotalFrames = Math.max(1, vyNk || 1);
            const { t, srcIdx } = resolveSourceFrameAtExportIndex({
              frameIdx: k,
              fps: vyEncodeFps,
              start: o.start,
              end: vyEnd,
              srcFps: S._naturalFps || S.fps || vyEncodeFps,
              srcTotalFrames: S._naturalN || S.n || 1,
              loopSourceFrames: vyPlan.loopSourceFrames,
            });
            if (m) await seekVideo(m, t);
            else await S.set(srcIdx);
            if (typeof (window as any).__seekComposerOverlays === 'function') {
              await (window as any).__seekComposerOverlays(t);
            }
            x.fillStyle = '#000';
            x.fillRect(0, 0, VW, VH);
            x.imageSmoothingQuality = 'high';

            if (direct) {
              x.drawImage(m, ...M.c, 0, 0, W, H);
              x.drawImage(m, ...M.a, ...a);
              if (W * H <= 4_500_000) {
                const [axX, axY, axW, axH] = a;
                const aImg = x.getImageData(axX, axY, axW, axH);
                const cImg = x.getImageData(0, 0, W, H);
                const aD = aImg.data;
                const cD = cImg.data;
                for (let py = 0; py < H; py++) {
                  const ayIdx = Math.min(axH - 1, Math.floor((py * axH) / H));
                  const rowC = py * W;
                  const rowA = ayIdx * axW;
                  for (let px = 0; px < W; px++) {
                    const axIdx = Math.min(axW - 1, Math.floor((px * axW) / W));
                    const aOff = (rowA + axIdx) * 4;
                    const cOff = (rowC + px) * 4;
                    const lum = aD[aOff];
                    if (lum <= alphaSnapLow) {
                      cD[cOff] = 0;
                      cD[cOff + 1] = 0;
                      cD[cOff + 2] = 0;
                    }
                  }
                }
                for (let ai = 0; ai < aD.length; ai += 4) {
                  const v = aD[ai] <= alphaSnapLow ? 0 : aD[ai] >= alphaSnapHigh ? 255 : aD[ai];
                  aD[ai] = v;
                  aD[ai + 1] = v;
                  aD[ai + 2] = v;
                  aD[ai + 3] = 255;
                }
                x.putImageData(cImg, 0, 0);
                x.putImageData(aImg, axX, axY);
              }
            } else {
              rx.clearRect(0, 0, W, H);
              contentDraw(raw, rx, W, H);
              const d = rx.getImageData(0, 0, W, H);
              cleanVapCanvasAlphaAndDeadRgbInPlace(d.data, alphaSnapLow);
              rx.putImageData(d, 0, 0);
              x.drawImage(rgba, 0, 0);
              for (let i = 0; i < d.data.length; i += 4) {
                d.data[i] = d.data[i + 1] = d.data[i + 2] = d.data[i + 3];
                d.data[i + 3] = 255;
              }
              ax.putImageData(d, 0, 0);
              x.drawImage(alpha, ...a);
            }

            // Build per-band foreground occlusion canvases (strictly excluding mask replacements themselves)
            if (packedSlots.length > 0) {
              if (ocAboveCtx && ocAboveCanvas) {
                ocAboveCtx.clearRect(0, 0, W, H);
                if (hasAboveComposerOverlays && typeof (window as any).__drawComposerOverlays === 'function') {
                  (window as any).__drawComposerOverlays(ocAboveCtx, W, H, 'above');
                }
                if (hasWatermarkLayers) {
                  drawWatermarksToCtx(ocAboveCtx, W, H);
                }
              }
              if (ocBehindCtx && ocBehindCanvas) {
                ocBehindCtx.clearRect(0, 0, W, H);
                const savedBake = (window as any).__bakeReplacedVapSlotsInRender;
                const savedPrimOnly = (window as any).__vapRenderPrimaryOnly;
                (window as any).__bakeReplacedVapSlotsInRender = false;
                (window as any).__vapRenderPrimaryOnly = true;
                try {
                  contentDraw(raw, ocBehindCtx, W, H);
                } finally {
                  (window as any).__bakeReplacedVapSlotsInRender = savedBake;
                  (window as any).__vapRenderPrimaryOnly = savedPrimOnly;
                }
                if (ocAboveCanvas) {
                  ocBehindCtx.drawImage(ocAboveCanvas, 0, 0, W, H);
                }
              }
              if (ocBelowCtx && ocBelowCanvas) {
                ocBelowCtx.clearRect(0, 0, W, H);
                if (typeof (window as any).__drawComposerOverlays === 'function') {
                  (window as any).__drawComposerOverlays(ocBelowCtx, W, H, 'below');
                }
                if (ocBehindCanvas) {
                  ocBelowCtx.drawImage(ocBehindCanvas, 0, 0, W, H);
                }
              }

              // Paint every dynamic slot's white-on-black silhouette (`mFrame`) into the packed atlas below `aFrame`,
              // attenuating luminance by any foreground layers sitting in front of that slot's depth band.
              const frameMMap = srcMFrameAtFrame[k] || {};
              const frameRectMap = resolvedFrameAtFrame[k] || {};
              const frameOpacityMap = opacityAtFrame[k] || {};
              for (const packed of packedSlots) {
                const { slot, mFrame, targetFrame } = packed;
                const [mx, my, mw, mh] = mFrame;
                if (!frameRectMap[slot.srcId]) {
                  // Hidden outside visibility window on frame k
                  continue;
                }
                const srcMf = frameMMap[slot.srcId] || slot.defaultMFrame;
                const maskCanvas = buildMaskCanvasFromPresetOrSource(slot, S, m, srcMf, mw, mh);

                const band = resolveMaskDepthBand(slot);
                const occCanvas =
                  band === 'belowOverlays'
                    ? ocBelowCanvas
                    : band === 'behindPrimary'
                      ? ocBehindCanvas
                      : band === 'abovePrimary'
                        ? hasAboveForeground
                          ? ocAboveCanvas
                          : null
                        : null;

                if (occCanvas && fgCropCanvas && fgCropCtx) {
                  if (fgCropCanvas.width !== mw || fgCropCanvas.height !== mh) {
                    fgCropCanvas.width = mw;
                    fgCropCanvas.height = mh;
                  }
                  const [fx, fy, fw, fh] = frameRectMap[slot.srcId] || targetFrame;
                  fgCropCtx.clearRect(0, 0, mw, mh);
                  fgCropCtx.imageSmoothingEnabled = true;
                  fgCropCtx.imageSmoothingQuality = 'high';
                  fgCropCtx.drawImage(occCanvas, fx, fy, fw, fh, 0, 0, mw, mh);

                  const maskCtx = maskCanvas.getContext('2d', { willReadFrequently: true });
                  if (maskCtx) {
                    const mImg = maskCtx.getImageData(0, 0, mw, mh);
                    const fImg = fgCropCtx.getImageData(0, 0, mw, mh);
                    attenuateMaskRgbaByForegroundAlpha(mImg.data, fImg.data, mw, mh);
                    maskCtx.putImageData(mImg, 0, 0);
                  }
                }

                const slotOp =
                  frameOpacityMap[slot.srcId] !== undefined ? Number(frameOpacityMap[slot.srcId]) : 1;
                if (slotOp < 0.999) {
                  const mCtx2 = maskCanvas.getContext('2d', { willReadFrequently: true });
                  if (mCtx2) {
                    const mImg2 = mCtx2.getImageData(0, 0, mw, mh);
                    for (let pi = 0; pi < mImg2.data.length; pi += 4) {
                      mImg2.data[pi] = Math.round(mImg2.data[pi] * slotOp);
                      mImg2.data[pi + 1] = Math.round(mImg2.data[pi + 1] * slotOp);
                      mImg2.data[pi + 2] = Math.round(mImg2.data[pi + 2] * slotOp);
                    }
                    mCtx2.putImageData(mImg2, 0, 0);
                  }
                }

                x.drawImage(maskCanvas, mx, my, mw, mh);
              }
            }
          },
        });
      } finally {
        delete (window as any).__activeRenderFrame;
        delete (window as any).__activeRenderTotalFrames;
        (window as any).__bakeReplacedVapSlotsInRender = prevBakeFlag;
        (window as any).__vapExportingFrames = prevExpFlag;
      }

      const blob = await packageVideo(out, format, metaJson),
        check = await readMediaMeta(new Uint8Array(await blob.arrayBuffer()));
      if (!check || check.kind !== (Y ? 'YYEVA' : 'VAP'))
        throw Error('Export metadata verification failed');
      await dl(blob, cur.name.replace(/\.[^.]+$/, '') + '_' + format + '.mp4');
      return blob;
    };
    async function exportVideo(format) {
      const o = exportOptions(),
        W = even(o.W),
        H = even(o.H),
        dual = format === 'dual',
        VW = dual ? W * 2 : W,
        VH = H,
        raw = S._rawDraw || S.draw,
        c = mk(W, H),
        x = c.getContext('2d', { willReadFrequently: true }),
        g = mk(W, H),
        gx = g.getContext('2d');

      // Preserve original smooth frame rate & duration on video exports; requested FPS drives bitrate.
      const vidEncodeFps =
        S.vid && Number(S._naturalFps) > 0
          ? Math.max(1, Math.round(Number(S._naturalFps)))
          : o.fps;
      const vidNk =
        S.vid
          ? Math.max(1, Math.round((o.end - o.start) * vidEncodeFps))
          : !S.vid && o.nk <= 1 && !$('#trim')?.checked && !(window as any).__edgeFeather?.trimEnabled
            ? Math.max(15, Math.min(30, Math.round(o.fps)))
            : o.nk;
      const vidEnd = !S.vid && vidNk !== o.nk ? o.start + vidNk / vidEncodeFps : o.end;
      const spanDur = Math.max(0.1, (vidEnd || o.dur || 3) - (o.start || 0));
      let heroTimeSec = spanDur * 0.48;
      let firstActiveSec = 0;
      let heroCanvas: HTMLCanvasElement | null = null;

      if (!dual && (S.n > 1 || S.vid)) {
        try {
          const probeW = Math.max(64, Math.min(160, Math.round(W / 3)));
          const probeH = Math.max(64, Math.min(160, Math.round(H / 3)));
          const probeCv = mk(probeW, probeH);
          const probeCx = probeCv.getContext('2d', { willReadFrequently: true });
          const isOpaqueVid = Boolean(S.vid && !S.meta);
          const sampleTimes = buildVideoHeroAndStartSampleTimes(spanDur);
          const samples: Array<{ timeSec: number; visiblePixels: number; clarityScore: number }> = [];
          for (const relT of sampleTimes) {
            const absT = Math.min(o.start + relT, vidEnd - 0.0005);
            if (S.vid) await seekVideo(S.vid, absT);
            else await S.set(Math.min(S.n - 1, Math.max(0, Math.floor(absT * S.fps))));
            if (typeof (window as any).__seekComposerOverlays === 'function') {
              await (window as any).__seekComposerOverlays(absT);
            }
            probeCx.clearRect(0, 0, probeW, probeH);
            contentDraw(raw, probeCx, probeW, probeH);
            const rgba = probeCx.getImageData(0, 0, probeW, probeH).data;
            let visiblePixels = 0;
            let clarityScore = 0;
            for (let i = 0; i < rgba.length; i += 4) {
              const r = rgba[i],
                gr = rgba[i + 1],
                b = rgba[i + 2],
                a = rgba[i + 3];
              if (isOpaqueVid) {
                const maxCh = Math.max(r, gr, b);
                if (maxCh > 22) {
                  visiblePixels++;
                  const luma = 0.299 * r + 0.587 * gr + 0.114 * b;
                  clarityScore += (luma / 255) * 0.7 + ((maxCh - Math.min(r, gr, b)) / 255) * 0.3;
                }
              } else if (a > 14 && (Math.max(r, gr, b) > 8 || a > 40)) {
                visiblePixels++;
                const luma = 0.299 * r + 0.587 * gr + 0.114 * b;
                clarityScore += (a / 255) * (0.4 + 0.6 * (luma / 255));
              }
            }
            samples.push({ timeSec: relT, visiblePixels, clarityScore });
          }
          const win = selectVideoCoverAndActiveWindow(samples, spanDur);
          heroTimeSec = win.heroTimeSec;
          firstActiveSec = win.firstActiveSec;

          const absHeroT = Math.min(o.start + heroTimeSec, vidEnd - 0.0005);
          if (S.vid) await seekVideo(S.vid, absHeroT);
          else await S.set(Math.min(S.n - 1, Math.max(0, Math.floor(absHeroT * S.fps))));
          if (typeof (window as any).__seekComposerOverlays === 'function') {
            await (window as any).__seekComposerOverlays(absHeroT);
          }
          x.clearRect(0, 0, W, H);
          contentDraw(raw, x, W, H);
          heroCanvas = mk(VW, VH);
          const hCx = heroCanvas.getContext('2d');
          hCx.fillStyle = '#000';
          hCx.fillRect(0, 0, VW, VH);
          hCx.drawImage(c, 0, 0);
        } catch (_) {}
      }

      const totalVideoFrames = Math.max(2, vidNk || Math.round(spanDur * vidEncodeFps));
      const heroCoverFrames = computeHeroCoverFrameCount(vidEncodeFps, totalVideoFrames);

      let blob = await encodeMP4({
        ...o,
        fps: vidEncodeFps,
        bitrateFps: o.fps,
        nk: vidNk,
        end: vidEnd,
        VW,
        VH,
        paint: async (out, k) => {
          let t: number;
          if (!dual) {
            const plan = computeGiftVideoExportFramePlan({
              frameIndex: k,
              totalFrames: totalVideoFrames,
              fps: vidEncodeFps,
              nativeDurationSec: spanDur,
              exportDurationSec: spanDur,
              heroTimeSec,
              firstActiveSec,
              heroCoverFrames,
              isMp4Source: Boolean(S.vid),
              customDurationEnabled: false,
            });
            if (plan.useHeroCoverFrame && heroCanvas) {
              out.drawImage(heroCanvas, 0, 0);
              return;
            }
            t = Math.min(o.start + plan.seekTimeSec, vidEnd - 0.0001);
          } else {
            t = Math.min(o.start + (k + 0.5) / vidEncodeFps, vidEnd - 0.0001);
          }
          (window as any).__activeRenderFrame = k;
          (window as any).__activeRenderTotalFrames = Math.max(1, vidNk || 1);
          if (S.vid) await seekVideo(S.vid, t);
          else await S.set(Math.min(S.n - 1, Math.floor(t * S.fps)));
          if (typeof (window as any).__seekComposerOverlays === 'function') {
            await (window as any).__seekComposerOverlays(t);
          }
          x.clearRect(0, 0, W, H);
          contentDraw(raw, x, W, H);
          out.fillStyle = '#000';
          out.fillRect(0, 0, VW, VH);
          out.drawImage(c, 0, 0);
          if (dual) {
            const d = x.getImageData(0, 0, W, H);
            for (let i = 0; i < d.data.length; i += 4) {
              d.data[i] = d.data[i + 1] = d.data[i + 2] = d.data[i + 3];
              d.data[i + 3] = 255;
            }
            gx.putImageData(d, 0, 0);
            out.drawImage(g, W, 0);
          }
        },
      });
      delete (window as any).__activeRenderFrame;
      delete (window as any).__activeRenderTotalFrames;
      if (format === 'mov') {
        const u = new Uint8Array(await blob.arrayBuffer());
        u.set([113, 116, 32, 32], 8);
        blob = new Blob([u], { type: 'video/quicktime' });
      }
      await dl(
        blob,
        cur.name.replace(/\.[^.]+$/, '') + (dual ? '_dual' : '') + (format === 'mov' ? '.mov' : '.mp4')
      );
      return blob;
    }
    interface ExportStageFreezeSnapshot {
      source: any;
      wasPlaying: boolean;
      savedTimeSec: number;
      savedFrame: number;
      savedManualSeek: any;
      savedPausedProp: boolean;
      snapshotWrapper: HTMLElement | null;
      savedPpDisabled: boolean;
      savedSnapDisabled: boolean;
      pausedOverlayRuntimes: Array<{ rt: any; wasPlaying: boolean }>;
    }

    let _activeFreezeDepth = 0;

    const freezeStageForExport = (): ExportStageFreezeSnapshot | null => {
      if (_activeFreezeDepth > 0 || (window as any).__exportUiFrozen) {
        _activeFreezeDepth++;
        return null;
      }
      _activeFreezeDepth = 1;
      const source = S;
      const v = document.getElementById('view') as HTMLElement | null;
      const ppBtn = document.getElementById('pp') as HTMLButtonElement | null;
      const snapBtn = document.getElementById('snapGiftBtn') as HTMLButtonElement | null;
      const savedPpDisabled = Boolean(ppBtn?.disabled);
      const savedSnapDisabled = Boolean(snapBtn?.disabled);
      const wasPlaying = Boolean(source && !source.paused);
      const savedTimeSec = source?.vid ? Number(source.vid.currentTime) || 0 : 0;
      const savedFrame =
        typeof (window as any).__svgaCurrentFrame === 'number'
          ? (window as any).__svgaCurrentFrame
          : typeof (window as any).__currentAnimationStepIdx === 'number'
            ? (window as any).__currentAnimationStepIdx
            : 0;
      const savedManualSeek = source?._manualSeekTimeSec;
      const savedPausedProp = Boolean(source?.paused);

      // Capture exact current stage appearance onto an opaque frozen top wrapper BEFORE stopping/seeking anything
      let snapshotWrapper: HTMLElement | null = null;
      if (v && !(window as any).__silentBatchMode) {
        try {
          document.getElementById('exportFrozenStageSnapshot')?.remove();
          const snapW = Math.max(2, Math.round(v.clientWidth || v.getBoundingClientRect().width || 300));
          const snapH = Math.max(2, Math.round(v.clientHeight || v.getBoundingClientRect().height || 300));
          const wrap = document.createElement('div');
          wrap.id = 'exportFrozenStageSnapshot';
          const backdrop = computeFrozenSnapshotBackdropStyle(v.style, defaultGiftBg);
          if (backdrop.backgroundImage) {
            wrap.style.backgroundColor = backdrop.backgroundColor;
            wrap.style.backgroundImage = backdrop.backgroundImage;
            wrap.style.backgroundSize = backdrop.backgroundSize;
            wrap.style.backgroundPosition = backdrop.backgroundPosition;
            wrap.style.backgroundRepeat = backdrop.backgroundRepeat;
          } else {
            wrap.style.background = backdrop.background;
          }
          const snapCv = mk(snapW, snapH);
          const snapCtx = snapCv.getContext('2d');
          if (snapCtx && source) {
            const raw = source._rawDraw || source.draw;
            if (typeof raw === 'function') {
              contentDraw(raw, snapCtx, snapW, snapH);
            }
          }
          wrap.appendChild(snapCv);
          v.appendChild(wrap);
          v.classList.add('export-frozen-stage');
          snapshotWrapper = wrap;
        } catch (_) {}
      }

      document.body.classList.add('export-ui-frozen');
      if (ppBtn) ppBtn.disabled = true;
      if (snapBtn) snapBtn.disabled = true;

      (window as any).__exportUiFrozen = true;
      window.__busy = 1;
      (window as any).__vapExportingFrames = true;

      if (source) {
        source.paused = true;
        try {
          source.stop?.();
        } catch (_) {}
      }
      if (window.PA) {
        try {
          window.PA.stop?.();
        } catch (_) {}
      }

      const pausedOverlayRuntimes: Array<{ rt: any; wasPlaying: boolean }> = [];
      const activeOverlayRuntimes = (window as any).__getAllSecondaryOverlayRuntimes?.() as
        | Map<string, any>
        | undefined;
      activeOverlayRuntimes?.forEach((rt) => {
        if (typeof rt.pauseMedia === 'function') {
          const ovWasPlaying = rt.pauseMedia();
          pausedOverlayRuntimes.push({ rt, wasPlaying: Boolean(ovWasPlaying) });
        }
      });

      return {
        source,
        wasPlaying,
        savedTimeSec,
        savedFrame,
        savedManualSeek,
        savedPausedProp,
        snapshotWrapper,
        savedPpDisabled,
        savedSnapDisabled,
        pausedOverlayRuntimes,
      };
    };

    const restoreStageAfterExport = async (freezeState: ExportStageFreezeSnapshot | null) => {
      _activeFreezeDepth = Math.max(0, _activeFreezeDepth - 1);
      if (_activeFreezeDepth > 0 || !freezeState) {
        return;
      }
      delete (window as any).__activeRenderFrame;
      delete (window as any).__activeRenderTotalFrames;

      const {
        source,
        wasPlaying,
        savedTimeSec,
        savedFrame,
        savedManualSeek,
        savedPausedProp,
        snapshotWrapper,
        savedPpDisabled,
        savedSnapDisabled,
        pausedOverlayRuntimes,
      } = freezeState;

      try {
        if (source && source === S) {
          source._manualSeekTimeSec = savedManualSeek;
          if (source.vid) {
            try {
              await seekVideo(source.vid, savedTimeSec);
            } catch (_) {}
            if (typeof (window as any).__seekComposerOverlays === 'function') {
              try {
                await (window as any).__seekComposerOverlays(savedTimeSec);
              } catch (_) {}
            }
          } else if (typeof source.set === 'function') {
            const fps = Math.max(1, source.fps || 15);
            try {
              await source.set(savedFrame);
            } catch (_) {}
            if (typeof (window as any).__seekComposerOverlays === 'function') {
              try {
                await (window as any).__seekComposerOverlays(savedFrame / fps);
              } catch (_) {}
            }
          }
          if (typeof source._repaintCurrent === 'function') {
            try {
              source._repaintCurrent();
            } catch (_) {}
          }
        }
      } finally {
        (window as any).__exportUiFrozen = false;
        window.__busy = 0;
        (window as any).__vapExportingFrames = false;
        document.body.classList.remove('export-ui-frozen');
        const vEl = document.getElementById('view');
        vEl?.classList.remove('export-frozen-stage');
        const ppBtn = document.getElementById('pp') as HTMLButtonElement | null;
        const snapBtn = document.getElementById('snapGiftBtn') as HTMLButtonElement | null;
        if (ppBtn) ppBtn.disabled = savedPpDisabled;
        if (snapBtn) snapBtn.disabled = savedSnapDisabled;
        try {
          snapshotWrapper?.remove();
          document.getElementById('exportFrozenStageSnapshot')?.remove();
        } catch (_) {}
      }

      if (source && source === S) {
        source.paused = savedPausedProp;
        const ppBtn = document.getElementById('pp');
        if (ppBtn) ppBtn.textContent = source.paused ? 'Play' : 'Pause';

        if (wasPlaying) {
          try {
            Promise.resolve(source.go?.()).catch(() => {});
          } catch (_) {}
          if (window.PA) {
            try {
              window.PA.restart?.();
            } catch (_) {}
          }
        }
        for (const item of pausedOverlayRuntimes) {
          if (item.wasPlaying) {
            try {
              item.rt.resumeMedia?.();
            } catch (_) {}
          }
        }
        if (source.meta) {
          source._vapPreviewDirty = true;
          repaintVapStageNow(source);
        }
        (window as any).__syncComposerStagePreview?.();
        (window as any).__composerStageForceDirty = true;
        (window as any).__syncSeekTimeUi?.();
      }
    };

    (window as any).__freezeStageForExport = freezeStageForExport;
    (window as any).__restoreStageAfterExport = restoreStageAfterExport;

    const previousStart = $('#start').onclick;
    let working = false;
    $('#start').onclick = async () => {
      if (working) return;
      if (typeof (window as any).__checkConversionAccess === 'function') {
        const allowed = (window as any).__checkConversionAccess(
          $('#fmt') ? $('#fmt').value : 'orig',
          cur ? cur.name : 'animation.svga'
        );
        if (!allowed) return;
      }
      if (!cur || !S) {
        status('Upload a supported file first.');
        toast('Upload a supported file first');
        return;
      }
      const btn = $('#start'),
        source = S,
        labelHtml = btn.innerHTML;
      working = true;
      const freezeSnap = freezeStageForExport();
      btn.disabled = true;
      btn.textContent = 'Exporting…';
      $('#saveProject').disabled = $('#openProject').disabled = true;
      status('Preparing export…');
      const controls = $$('#convert input,#convert select'),
        disabled = controls.map((e) => e.disabled);
      controls.forEach((e) => (e.disabled = true));
      try {
        if (source && source._framesReadyPromise) {
          await source._framesReadyPromise;
        }
        const o = exportOptions();
        const origF = (window as any).__overrideExportFmt || $('#fmt').value;
        let F = origF;
        const featherCfg = (window as any).__edgeFeather;
        const featherOn = !!featherCfg?.enabled;
        const chromaOn = !!(window as any).__chromaKey?.enabled;
        const hasComposerEdits = hasActiveComposerModifications((window as any).__projectComposerState);
        const hasWatermarkLayersForExport = Boolean(
          Array.isArray((window as any).__WATERMARK_LAYERS) &&
            (window as any).__WATERMARK_LAYERS.length > 0
        );
        const hasActiveAssetShines = Boolean(
          source?._assetShines && Object.values(source._assetShines).some((sh: any) => sh?.enabled)
        );
        const hasActiveMaskEdits = Boolean(
          source &&
            ((source._vapSlotReplacements &&
              Object.values(source._vapSlotReplacements).some((r: any) => r && r.active && !r.hidden)) ||
              getEffectiveMaskSlots(source).some((sl: any) => Boolean(parseHexColorRgb((sl as any).fillColor))) ||
              anySlotHasAnimatedMotion(source) ||
              source._customVapSlots?.length > 0 ||
              source._hasMaskEdits)
        );
        const geomChangedForOrig = Boolean(
          source &&
            ((o.W && o.W !== source.w) ||
              (o.H && o.H !== source.h) ||
              (o.fps && Math.abs(o.fps - (source.fps || 15)) > 0.5) ||
              (($('#fit') as HTMLSelectElement)?.value || 'stretch') !== 'stretch' ||
              (Number(($('#scale') as HTMLInputElement)?.value) || 100) !== 100 ||
              (($('#mirror') as HTMLSelectElement)?.value || 'none') !== 'none' ||
              Boolean(source._timelineModified) ||
              Boolean(($('#trim') as HTMLInputElement | null)?.checked) ||
              Boolean(featherCfg && featherCfg.trimEnabled))
        );
        if (
          F === 'orig' &&
          (featherOn ||
            chromaOn ||
            hasComposerEdits ||
            hasActiveAssetShines ||
            hasActiveMaskEdits ||
            hasWatermarkLayersForExport ||
            geomChangedForOrig) &&
          !source.meta &&
          cur
        ) {
          const resolvedOrigFmt = resolveEffectiveTargetFormat({
            requestedFmt: F,
            overrideFmt: (window as any).__overrideExportFmt,
            fileName: cur.name,
            detectedFormat: (cur as any)._detectedFormat,
            sourceMetaKind: source?.meta?.kind,
            hasMultiFrames: Boolean(source && source.n > 1),
            needsReencode: true,
          });
          if (resolvedOrigFmt && resolvedOrigFmt !== 'orig') {
            F = resolvedOrigFmt;
            (window as any).__overrideExportFmt = F;
            const fmtSelect = $('#fmt') as HTMLSelectElement | null;
            if (fmtSelect && Array.from(fmtSelect.options).some((opt) => opt.value === F)) {
              fmtSelect.value = F;
            }
          }
        }
        const exportAeScriptPackage = async (fileInput?: any) => {
          const file = fileInput || cur || (window as any).__currentMotionFile;
          if (!file) {
            status('يرجى اختيار أو رفع ملف SVGA أولاً.');
            toast('يرجى اختيار أو رفع ملف SVGA أولاً');
            return;
          }
          const updateProgressUI = (percent: number, text: string) => {
            const safePercent = Math.min(100, Math.max(0, Math.round(Number(percent) || 0)));
            const msgText = text || 'جاري المعالجة...';
            status(`[${safePercent}%] ${msgText}`);
            if (btn) {
              btn.textContent = `⏳ [${safePercent}%] ${msgText}`;
            }
            const stEl = document.getElementById('exportStatus');
            if (stEl) {
              stEl.textContent = `[${safePercent}%] ${msgText}`;
            }
          };

          // 1. Try Direct Native Engine first (Fastest, zero postMessage overhead, instant download)
          const batchInterceptor = (window as any).__batchDlInterceptor;
          try {
            let aeInputFile: File = file;
            const isInputSvga = /\.svga$/i.test(String(file?.name || ''));
            if (!isInputSvga && S && typeof (window as any).__svgaEnc === 'function') {
              updateProgressUI(10, 'جاري تجهيز الطبقات بصيغة SVGA...');
              const W = even(+$('#w')?.value || S.w || 500);
              const H = even(+$('#h')?.value || S.h || 500);
              const fps = Math.max(1, +$('#fps')?.value || Math.round(S.fps) || 15);
              const activeComposerForAe: ProjectComposerState =
                (window as any).__projectComposerState || INITIAL_PROJECT_COMPOSER_STATE;
              const isStaticNonSvga = Boolean(S && !S.vid && ((S._naturalN || S.n || 1) <= 1));
              const aeNonMaskOverlays = (activeComposerForAe.overlays || []).filter(
                (ov: any) => ov && ov.transform?.visible !== false && !(ov.isVapMask && ov.linkedMaskSlotId)
              );
              const useDecomposedForAe =
                isStaticNonSvga ||
                getEffectiveMaskSlots(S).length > 0 ||
                aeNonMaskOverlays.length > 0 ||
                hasActiveComposerModifications(activeComposerForAe) ||
                hasWatermarkLayersForExport;

              let svBlob: Blob;
              if (useDecomposedForAe) {
                svBlob = await buildNonSvgaDecomposedSvgaBlob({
                  W,
                  H,
                  fps,
                  nk: Math.max(1, o.nk || 1),
                  start: o.start,
                  end: o.end,
                  qualityPercent: 100,
                  composerSt: activeComposerForAe,
                });
              } else {
                const fr: Blob[] = [];
                await render(W, H, fps, async (c) => {
                  fr.push(await window.pngQ(c, true, true));
                });
                const audioPayload =
                  typeof (window as any).svgaPrepareAudioPayload === 'function'
                    ? await (window as any).svgaPrepareAudioPayload(fps, fr.length)
                    : null;
                svBlob = await (window as any).__svgaEnc(fr, W, H, fps, audioPayload);
                if (typeof (window as any).svgaAddAudio === 'function') {
                  svBlob = await (window as any).svgaAddAudio(svBlob, fps, fr.length);
                }
              }
              const baseName = String(file.name || 'animation').replace(/\.[^.]+$/i, '') || 'animation';
              aeInputFile = new File([svBlob], `${baseName}.svga`, { type: 'application/octet-stream' });
            }

            status('جاري قراءة ملف SVGA وتجهيز سكريبت After Effects...');
            updateProgressUI(15, 'جاري تفكيك وتجهيز ملف SVGA...');
            const result = await exportSvgaToAfterEffectsDirect(
              aeInputFile,
              aeInputFile.name.replace(/\.[^.]+$/i, ''),
              updateProgressUI,
              { skipDownload: typeof batchInterceptor === 'function' }
            );
            if (typeof batchInterceptor === 'function') {
              batchInterceptor(result.blob, result.zipFileName);
              return;
            }
            status(`تم تحميل سكريبت وحزمة After Effects بنجاح: ${result.zipFileName}`);
            toast('تم تصدير وتحميل حزمة After Effects بنجاح! ⚡');
            return;
          } catch (directErr: any) {
            console.warn('Native AE export encountered issue, falling back to bridge iframe:', directErr);
          }

          // 2. Fallback to Bridge Iframe if native run failed
          return new Promise<void>((resolve, reject) => {
            let bridge = document.getElementById('aeScriptHiddenBridge') as HTMLIFrameElement | null;
            if (!bridge) {
              bridge = document.createElement('iframe');
              bridge.id = 'aeScriptHiddenBridge';
              bridge.src = './svga-to-after-effects.html';
              bridge.style.position = 'fixed';
              bridge.style.left = '-9999px';
              bridge.style.top = '-9999px';
              bridge.style.width = '1px';
              bridge.style.height = '1px';
              bridge.style.opacity = '0';
              bridge.style.pointerEvents = 'none';
              bridge.style.border = '0';
              document.body.appendChild(bridge);
            }
            let sent = false;
            let doneFlag = false;
            const cleanupBridge = () => {
              window.removeEventListener('message', onMsg);
              clearTimeout(aeTimeout);
            };
            const aeTimeout = setTimeout(() => {
              if (doneFlag) return;
              doneFlag = true;
              cleanupBridge();
              reject(new Error('After Effects export bridge timed out'));
            }, 25000);
            const onMsg = (event: MessageEvent) => {
              if (doneFlag) return;
              if (event.data?.type === 'svga-ae-ready' && !sent) {
                send();
              } else if (event.data?.type === 'svga-ae-progress') {
                updateProgressUI(event.data.percent, event.data.text);
              } else if (event.data?.type === 'svga-ae-done') {
                doneFlag = true;
                cleanupBridge();
                updateProgressUI(100, 'تم التصدير بنجاح!');
                const fileName = event.data.fileName || `${file.name.replace(/\.[^.]+$/i, '')}-AfterEffects.zip`;
                const blob = event.data?.blob;
                if (blob && typeof batchInterceptor === 'function') {
                  batchInterceptor(blob, fileName);
                  resolve();
                  return;
                }
                if (blob) {
                  const zipUrl = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = zipUrl;
                  a.download = fileName;
                  document.body.appendChild(a);
                  a.click();
                  a.remove();
                  setTimeout(() => URL.revokeObjectURL(zipUrl), 30000);
                }
                status(`تم تحميل سكريبت وحزمة After Effects بنجاح: ${fileName}`);
                toast('تم تصدير وتحميل حزمة After Effects بنجاح! ⚡');
                resolve();
              } else if (event.data?.type === 'svga-ae-error') {
                doneFlag = true;
                cleanupBridge();
                status('خطأ في تصدير سكريبت After Effects: ' + event.data.error);
                reject(new Error(event.data.error || 'Failed to export After Effects package'));
              }
            };
            window.addEventListener('message', onMsg);
            bridge.onerror = () => {
              if (doneFlag) return;
              doneFlag = true;
              cleanupBridge();
              reject(new Error('Failed to load After Effects export bridge'));
            };
            const send = () => {
              if (sent || doneFlag) return;
              sent = true;
              try {
                updateProgressUI(5, 'جاري تفكيك وتجهيز ملف SVGA...');
                bridge!.contentWindow?.postMessage(
                  {
                    type: 'svga-ae-export',
                    file,
                    name: file.name.replace(/\.[^.]+$/i, ''),
                  },
                  '*'
                );
              } catch (e) {
                doneFlag = true;
                cleanupBridge();
                reject(e);
              }
            };
            if ((bridge as any).__loaded) {
              setTimeout(send, 50);
            } else {
              bridge.onload = () => {
                (bridge as any).__loaded = true;
                setTimeout(send, 100);
              };
              setTimeout(() => {
                try {
                  bridge!.contentWindow?.postMessage({ type: 'svga-ae-ping' }, '*');
                } catch (_) {}
                setTimeout(send, 200);
              }, 300);
            }
          });
        };
        (window as any).__exportAeScriptPackage = exportAeScriptPackage;
        try {
          const activeComposerSt: ProjectComposerState =
            (window as any).__projectComposerState || INITIAL_PROJECT_COMPOSER_STATE;
          const activeNonMaskOverlays = (activeComposerSt.overlays || []).filter(
            (ov: any) => ov && ov.transform?.visible !== false && !(ov.isVapMask && ov.linkedMaskSlotId)
          );
          const isDecomposedPrimarySvga = Boolean(
            (window.SV && window.SV.m) || (cur && /\.svga$/i.test(cur.name || ''))
          );
          const isStaticSingleFramePrimary = Boolean(
            S && !isDecomposedPrimarySvga && !S.vid && ((S._naturalN || S.n || 1) <= 1)
          );
          const forceHardBakeNonSvga = Boolean(
            (window as any).__WATERMARK_LAYERS?.some((w: any) => w?.antiAiShield && w?.antiAiHardBake)
          );
          const hasMasksOrOverlaysForSvga =
            F === 'svga' &&
            Boolean(S) &&
            !isDecomposedPrimarySvga &&
            !forceHardBakeNonSvga &&
            (isStaticSingleFramePrimary ||
              getEffectiveMaskSlots(S).length > 0 ||
              activeNonMaskOverlays.length > 0 ||
              hasComposerEdits);

          if (F === 'ae_script') await exportAeScriptPackage(cur);
          else if (F === 'vap' || F === 'yyeva') await exportVY(F);
          else if (['mp4', 'mov', 'dual'].includes(F)) await exportVideo(F);
          else if (hasMasksOrOverlaysForSvga) {
            const stEl = document.getElementById('exportStatus');
            if (stEl) stEl.textContent = 'جاري تجهيز الطبقات والأقنعة كملف SVGA متفكك…';
            const cfg = getSvgaCompressionConfig();
            const blob = await buildNonSvgaDecomposedSvgaBlob({
              W: o.W,
              H: o.H,
              fps: o.fps,
              nk: o.nk,
              start: o.start,
              end: o.end,
              qualityPercent: cfg.qualityPercent,
              composerSt: activeComposerSt,
            });
            const baseName = cur.name.replace(/\.[^.]+$/, '');
            await dl(blob, `${baseName}.svga`);
          } else if (F === 'orig' && source.meta) {
            const hasVapMaskEdits = !!(
              (S?._vapSlotReplacements &&
                Object.values(S._vapSlotReplacements).some((r: any) => r && r.active)) ||
              (S?._customVapSlots && S._customVapSlots.length > 0) ||
              S?._hasMaskEdits ||
              S?._deletedSlotIds?.size > 0 ||
              (Array.isArray(S?._dummyMaskErasures) && S._dummyMaskErasures.length > 0) ||
              Object.keys(S?._slotGeometryOverrides || {}).length > 0
            );
            const hasWatermarkLayers = !!(
              Array.isArray((window as any).__WATERMARK_LAYERS) &&
              (window as any).__WATERMARK_LAYERS.length > 0
            );
            const unchanged =
              o.W === S.w &&
              o.H === S.h &&
              Math.abs(o.fps - S.fps) < 0.001 &&
              o.q === 1 &&
              !window.AU.dirty &&
              !S._timelineModified &&
              !$('#trim').checked &&
              !(featherCfg && featherCfg.trimEnabled) &&
              $('#mirror').value === 'none' &&
              +$('#scale').value === 100 &&
              $('#fit').value === 'stretch' &&
              !featherOn &&
              !chromaOn &&
              !hasVapMaskEdits &&
              !hasWatermarkLayers &&
              !hasActiveAssetShines &&
              !hasComposerEdits;
            if (unchanged) await dl(cur, cur.name);
            else await exportVY(source.meta.kind.toLowerCase());
          } else {
            const oldN = S.n,
              oldSet = S.set;
            try {
              const isFeatherTrimOnly = Boolean(!S._timelineModified && !$('#trim').checked && featherCfg && featherCfg.trimEnabled);
              if (isFeatherTrimOnly) {
                S.n = Math.max(1, Math.round((o.end - o.start) * S.fps));
                S.set = (i) => oldSet(Math.min(oldN - 1, i + Math.floor(o.start * S.fps)));
              }
              await previousStart();
            } finally {
              S.n = oldN;
              S.set = oldSet;
            }
          }
          status('Ready to export or save the project.');
        } finally {
          delete (window as any).__overrideExportFmt;
          if ($('#fmt').value !== origF) {
            $('#fmt').value = origF;
          }
        }
      } catch (e) {
        console.error('Export failed', e);
        status('Export failed: ' + (e.message || e) + '. You can retry.');
        dlBar('Export failed: ' + (e.message || e));
        toast('Export failed: ' + (e.message || e));
        if ((window as any).__silentBatchMode) throw e;
      } finally {
        controls.forEach((e, i) => (e.disabled = disabled[i]));
        working = false;
        await restoreStageAfterExport(freezeSnap);
        btn.disabled = false;
        btn.innerHTML = labelHtml;
        $('#saveProject').disabled = $('#openProject').disabled = false;
      }
    };

    // Disabled Left-Click export on #view preview stage so user interactions, pause/play, and dragging don't trigger file export
    const stageViewEl = $('#view');
    if (stageViewEl) {
      stageViewEl.addEventListener('click', (ev: MouseEvent) => {
        // Prevent click on stage from triggering file conversion/export
        if (ev.button !== 0) return;
        if ((window as any).__leftClickExportEnabled === true && !(window as any).__composerMenuOpen && !(window as any).__composerJustDragged) {
          // Left click export is explicitly disabled by default for user preference
        }
      });
    }

    $('#trim').onchange = () => {
      $('#trimRange').hidden = !$('#trim').checked;
      applyLiveProjectTimeline('trim', Boolean($('#trim').checked));
    };
    function wav(buf) {
      const ch = buf.numberOfChannels,
        n = buf.length,
        u = new Uint8Array(44 + n * ch * 4),
        v = new DataView(u.buffer),
        str = (o, s) => {
          for (let i = 0; i < s.length; i++) u[o + i] = s.charCodeAt(i);
        };
      str(0, 'RIFF');
      v.setUint32(4, u.length - 8, true);
      str(8, 'WAVE');
      str(12, 'fmt ');
      v.setUint32(16, 16, true);
      v.setUint16(20, 3, true);
      v.setUint16(22, ch, true);
      v.setUint32(24, buf.sampleRate, true);
      v.setUint32(28, buf.sampleRate * ch * 4, true);
      v.setUint16(32, ch * 4, true);
      v.setUint16(34, 32, true);
      str(36, 'data');
      v.setUint32(40, n * ch * 4, true);
      for (let c = 0; c < ch; c++) {
        const a = buf.getChannelData(c);
        for (let i = 0; i < n; i++) v.setFloat32(44 + (i * ch + c) * 4, a[i], true);
      }
      return u;
    }
    async function buildProjectArchiveBlob(): Promise<{ blob: Blob; fileName: string }> {
      if (!cur || !S) throw Error('Upload a file before saving a project');
      const add = window.AU.add;
      const serializedReplacements: Record<string, any> = {};
      for (const [sid, rep] of Object.entries(S._vapSlotReplacements || {})) {
        const r = rep as any;
        if (!r) continue;
        serializedReplacements[sid] = {
          active: Boolean(r.active),
          hidden: Boolean(r.hidden),
          customImg: Boolean(r.customImg),
          dataUrl: r.dataUrl,
          text: r.text,
          textColor: r.textColor,
          fitMode: r.fitMode,
          useMask: r.useMask !== false,
          scale: r.scale,
          offsetX: r.offsetX,
          offsetY: r.offsetY,
        };
      }
      const vapMasksState = {
        guidesEnabled: Boolean((window as any).__vapShowMaskGuides),
        preserveMasksOnExport: S._preserveMasksOnExport !== false,
        bakeReplacedSlots: S._bakeReplacedSlots !== false,
        customSlots: (S._customVapSlots || []).map((cs: any) => ({ ...cs })),
        slotOverrides: { ...(S._slotGeometryOverrides || {}) },
        deletedSlotIds: Array.from(S._deletedSlotIds || []),
        convertedDummyIds: Array.from(S._convertedDummyIds || []),
        dummyMaskErasures: (S._dummyMaskErasures || []).map((er: any) => ({
          id: er.id,
          kind: er.kind,
          frame: er.frame,
          fillRgb: er.fillRgb,
          silBase64: er.silhouetteRgba ? base64(new Uint8Array(er.silhouetteRgba)) : undefined,
        })),
        customSilhouettes: { ...(S._customMaskDataUrls || {}) },
        replacements: serializedReplacements,
        detectedEmbeddedFrames: Array.isArray(S._detectedEmbeddedFrames)
          ? S._detectedEmbeddedFrames.map((df: any) => ({ ...df }))
          : [],
        embeddedFrameThumbnails: S._embeddedFrameThumbnails ? { ...S._embeddedFrameThumbnails } : {},
        embeddedFrameOverrides: S._embeddedFrameOverrides ? { ...S._embeddedFrameOverrides } : {},
      };

      const compSt: ProjectComposerState =
        (window as any).__projectComposerState || INITIAL_PROJECT_COMPOSER_STATE;
      const allRuntimes = (window as any).__getAllSecondaryOverlayRuntimes?.();
      const overlayInputs: ArchiveOverlayInput[] = [];
      for (const layer of compSt.overlays || []) {
        const rt = allRuntimes?.get?.(layer.id) || (window as any).__getSecondaryOverlayRuntime?.(layer.id);
        let fileEntry: ArchiveOverlayInput['file'] = null;
        if (rt?.file) {
          const ovBytes = new Uint8Array(await rt.file.arrayBuffer());
          fileEntry = {
            name: rt.file.name || layer.name || 'layer.bin',
            mime: rt.file.type || '',
            bytes: ovBytes,
          };
        }
        overlayInputs.push({ layer, file: fileEntry });
      }

      const sourceBytes = new Uint8Array(await cur.arrayBuffer());
      const addAudioBytes = add ? add.bytes || wav(add.buf) : null;

      const packed = await packMotionToolsArchive({
        source: {
          name: cur.name,
          mime: cur.type || '',
          bytes: sourceBytes,
        },
        settings: settings(),
        stage: {
          giftBg: (window as any).__getGiftBg?.() || curGiftBg,
          previewZoom,
          userAdjustedZoom,
          vapShowMaskGuides: Boolean((window as any).__vapShowMaskGuides),
        },
        images: { ...(window.EDIT || {}) },
        hiddenAssetOriginals: S._hiddenAssetOriginals ? { ...S._hiddenAssetOriginals } : {},
        assetShines: S._assetShines ? { ...S._assetShines } : {},
        watermarks: (window as any).__getWatermarkLayersSnapshot?.() || [],
        composer: {
          activeTargetId: compSt.activeTargetId || 'primary',
          directDragEnabled: compSt.directDragEnabled !== false,
          primaryTransform: compSt.primaryTransform || { ...DEFAULT_LAYER_TRANSFORM },
          overlays: overlayInputs,
        },
        effects: {
          edgeFeather: (window as any).__edgeFeather ? { ...(window as any).__edgeFeather } : undefined,
          chromaKey: (window as any).__chromaKey ? { ...(window as any).__chromaKey } : undefined,
        },
        vapMasks: vapMasksState,
        audio: {
          vol: window.AU.vol,
          del: window.AU.del,
          dirty: window.AU.dirty,
          add:
            add && addAudioBytes
              ? {
                  name: add.name || 'audio.wav',
                  mime: '',
                  bytes: addAudioBytes instanceof Uint8Array ? addAudioBytes : new Uint8Array(addAudioBytes),
                }
              : null,
        },
      });

      const outName = cur.name.replace(/\.[^.]+$/, '') + '.motiontools';
      return { blob: packed.blob, fileName: outName };
    }

    async function saveProject() {
      const { blob, fileName } = await buildProjectArchiveBlob();
      await dl(blob, fileName);
      status(`✅ تم حفظ المشروع بالكامل بجميع ملفاته وقطعه (${fileName})`);
      return blob;
    }

    (window as any).__exportProjectSnapshotBlob = async (): Promise<{
      blob: Blob;
      fileName: string;
      sourceName: string;
    } | null> => {
      if (!cur || !S) return null;
      const res = await buildProjectArchiveBlob();
      return {
        blob: res.blob,
        fileName: res.fileName,
        sourceName: cur.name,
      };
    };

    (window as any).__restoreProjectFromArchiveBlob = async (
      blobOrBuffer: Blob | ArrayBuffer,
      fileName?: string
    ) => {
      const file = new File(
        [blobOrBuffer],
        fileName || 'cloned_project.motiontools',
        { type: 'application/octet-stream' }
      );
      return await restoreProject(file);
    };

    (window as any).__getCurrentFileName = () =>
      cur?.name || (window as any).__currentMotionFile?.name || null;

    async function restoreProject(file) {
      const p = await unpackMotionToolsArchive(file);
      const f = new File([p.source.bytes.slice().buffer], p.source.name, {
        type: p.source.mime || '',
      });

      (window as any).__suppressSessionRehydrateDuringRestore = true;
      try {
        // Clear stale project state before opening the restored primary source
        (window as any).__clearAllComposerOverlays?.();
        (window as any).__clearWatermarkLayers?.(true);
        (window as any).__resetSessionMaskVault?.();
        (window as any).__selectedVapMaskId = null;
        (window as any).__vapShowMaskGuides = false;

        const cleanFeather = { ...INITIAL_EDGE_FEATHER };
        const cleanChroma = { ...INITIAL_CHROMA_KEY };
        (window as any).__edgeFeather = cleanFeather;
        (window as any).__chromaKey = cleanChroma;
        applyEdgeFeatherToStageView(cleanFeather);
        window.dispatchEvent(new CustomEvent('edgefeatherrestore', { detail: cleanFeather }));
        window.dispatchEvent(new CustomEvent('chromakeyrestore', { detail: cleanChroma }));

        await load(f);
        await Promise.resolve();
        if (!S) throw Error('Project source could not be opened');

        // 1. Right-panel conversion & timeline settings
        for (const [id, value] of Object.entries(p.settings || {})) {
          if (
            ![
              'w',
              'h',
              'fps',
              'projectDurationSec',
              'qual',
              'fmt',
              'lay',
              'fit',
              'scale',
              'mirror',
              'trimStart',
              'trimEnd',
              'trim',
            ].includes(id)
          ) {
            continue;
          }
          const e = $('#' + id);
          if (!e) continue;
          if (id === 'trim') e.checked = !!value;
          else e.value = value;
          sessionSticky.markUserEdited(id as StickySettingKey);
        }
        $('#trimRange').hidden = !$('#trim').checked;
        applyLiveProjectTimeline(p.settings?.trim ? 'trim' : 'duration', false);
        if (S.vid && !S.meta) S.w = $('#lay').value === 'n' ? S.vid.videoWidth : S.vid.videoWidth / 2;

        // 2. Stage background & zoom
        if (p.stage?.giftBg?.val) {
          applyGiftBg(p.stage.giftBg.val, p.stage.giftBg.type === 'image');
        }
        if (typeof p.stage?.previewZoom === 'number' && Number.isFinite(p.stage.previewZoom)) {
          previewZoom = p.stage.previewZoom;
          userAdjustedZoom = Boolean(p.stage.userAdjustedZoom);
        }
        syncPreviewSize();

        // 3. Embedded sprite edits, hidden static originals, and per-asset shines
        S._hiddenAssetOriginals = { ...(p.hiddenAssetOriginals || {}) };
        let lottieAssetsTouched = false;
        for (const [key, url] of Object.entries(p.images || {})) {
          if (typeof url !== 'string' || !/^data:image\/(png|jpeg|jpg|webp|gif|svg\+xml);/i.test(url)) {
            throw Error('Invalid project image');
          }
          const visibleThumbUrl = S._hiddenAssetOriginals[key] || url;
          A[key] = visibleThumbUrl;
          (window.EDIT = window.EDIT || {})[key] = url;
          await applyEdit(url, key);
          if ((window as any).__lottieData?.assets) {
            ((window as any).__lottieData.assets as any[]).forEach((asset, idx) => {
              const ak = String(asset?.id || `img_${idx}`);
              if (ak === key) {
                asset.p = url;
                lottieAssetsTouched = true;
              }
            });
          }
          for (const e of $$('#assets .th')) {
            if (e.dataset.k === key) {
              const imgEl = e.querySelector('img');
              if (imgEl) imgEl.src = visibleThumbUrl;
            }
          }
        }
        if (lottieAssetsTouched && anim && (window as any).__lottieData && typeof lottie !== 'undefined') {
          try {
            const container = $('#view')?.querySelector('div');
            if (container) {
              anim.destroy();
              container.innerHTML = '';
              anim = lottie.loadAnimation({
                container,
                renderer: 'canvas',
                loop: true,
                autoplay: !(S && S.paused),
                animationData: (window as any).__lottieData,
              });
              syncPreviewSize(S?.w, S?.h);
            }
          } catch (_) {}
        }

        if (p.assetShines && Object.keys(p.assetShines).length > 0) {
          S._assetShines = { ...p.assetShines };
          if (window.SVP) {
            syncSvgaAssetShineTexturesForPlayer(window.SVP, 0);
          }
        } else {
          S._assetShines = {};
        }
        window.dispatchEvent(new CustomEvent('assetshineschange'));

        // 4. Watermarks
        if (Array.isArray(p.watermarks) && typeof (window as any).__applyWatermarkLayer === 'function') {
          for (const wm of p.watermarks) {
            if (wm && wm.imageKey && wm.dataUrl) {
              await (window as any).__applyWatermarkLayer(wm, { silent: true });
            }
          }
        }

        // 5. Stage Effects (Edge Feather & Chroma Key)
        const nextFeather = p.effects?.edgeFeather
          ? { ...INITIAL_EDGE_FEATHER, ...p.effects.edgeFeather }
          : INITIAL_EDGE_FEATHER;
        (window as any).__edgeFeather = nextFeather;
        applyEdgeFeatherToStageView(nextFeather);
        window.dispatchEvent(new CustomEvent('edgefeatherrestore', { detail: nextFeather }));

        const nextChroma = p.effects?.chromaKey
          ? { ...INITIAL_CHROMA_KEY, ...p.effects.chromaKey }
          : INITIAL_CHROMA_KEY;
        (window as any).__chromaKey = nextChroma;
        window.dispatchEvent(new CustomEvent('chromakeyrestore', { detail: nextChroma }));
        if (nextChroma.enabled && typeof (window as any).__applyChromaKeyToStageAndAssets === 'function') {
          await (window as any).__applyChromaKeyToStageAndAssets(nextChroma);
        } else {
          syncVideoChromaPreview();
        }

        // 6. Restore VAP / YYEVA / Custom dynamic masks, embedded frames, silhouettes & replacements
        if (p.vapMasks && typeof p.vapMasks === 'object') {
          const vm = p.vapMasks;
          (window as any).__vapShowMaskGuides = Boolean(vm.guidesEnabled ?? p.stage?.vapShowMaskGuides);
          S._preserveMasksOnExport = vm.preserveMasksOnExport !== false;
          S._bakeReplacedSlots = vm.bakeReplacedSlots !== undefined ? Boolean(vm.bakeReplacedSlots) : true;
          S._customVapSlots = Array.isArray(vm.customSlots) ? vm.customSlots.map((cs: any) => ({ ...cs })) : [];
          S._slotGeometryOverrides =
            vm.slotOverrides && typeof vm.slotOverrides === 'object' ? { ...vm.slotOverrides } : {};
          S._deletedSlotIds = new Set(Array.isArray(vm.deletedSlotIds) ? vm.deletedSlotIds.map(String) : []);
          S._convertedDummyIds = new Set(
            Array.isArray(vm.convertedDummyIds) ? vm.convertedDummyIds.map(String) : []
          );
          S._dummyMaskErasures = Array.isArray(vm.dummyMaskErasures)
            ? vm.dummyMaskErasures.map((er: any) => ({
                id: String(er.id),
                kind: er.kind,
                frame: er.frame,
                fillRgb: er.fillRgb,
                silhouetteRgba:
                  typeof er.silBase64 === 'string' ? new Uint8ClampedArray(unbase64(er.silBase64)) : undefined,
              }))
            : [];
          S._customMaskDataUrls = {};
          S._customMaskCanvases = {};

          if (Array.isArray(vm.detectedEmbeddedFrames)) {
            S._detectedEmbeddedFrames = vm.detectedEmbeddedFrames.map((df: any) => ({ ...df }));
          }
          if (vm.embeddedFrameThumbnails && typeof vm.embeddedFrameThumbnails === 'object') {
            S._embeddedFrameThumbnails = { ...vm.embeddedFrameThumbnails };
          }
          if (vm.embeddedFrameOverrides && typeof vm.embeddedFrameOverrides === 'object') {
            S._embeddedFrameOverrides = {};
            for (const [fid, rawOv] of Object.entries(vm.embeddedFrameOverrides)) {
              const ov = { ...(rawOv as any) };
              if (typeof ov.replacementDataUrl === 'string' && ov.replacementDataUrl.startsWith('data:image/')) {
                ov.replacementSource = await imgOf(ov.replacementDataUrl);
              }
              S._embeddedFrameOverrides[fid] = ov;
            }
          }

          const silEntries = Object.entries(vm.customSilhouettes || {});
          for (const cs of S._customVapSlots) {
            if (cs.maskSilhouetteDataUrl && !vm.customSilhouettes?.[cs.srcId]) {
              silEntries.push([cs.srcId, cs.maskSilhouetteDataUrl]);
            }
          }
          for (const [sid, dataUrl] of silEntries) {
            if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) continue;
            const im = await imgOf(dataUrl);
            if (im) {
              const c = mk(im.naturalWidth || 120, im.naturalHeight || 120);
              c.getContext('2d')?.drawImage(im, 0, 0);
              S._customMaskCanvases[sid] = c;
              S._customMaskDataUrls[sid] = dataUrl;
            }
          }

          S._vapSlotReplacements = S._vapSlotReplacements || {};
          for (const [sid, rawRep] of Object.entries(vm.replacements || {})) {
            const r = rawRep as any;
            if (!r) continue;
            let sourceImg: HTMLImageElement | null = null;
            if (typeof r.dataUrl === 'string' && r.dataUrl.startsWith('data:image/')) {
              sourceImg = await imgOf(r.dataUrl);
            }
            S._vapSlotReplacements[sid] = {
              ...r,
              source: sourceImg,
            };
          }

          if (
            S._customVapSlots.length > 0 ||
            silEntries.length > 0 ||
            Object.keys(S._slotGeometryOverrides).length > 0 ||
            S._deletedSlotIds.size > 0 ||
            S._dummyMaskErasures.length > 0 ||
            Object.keys(S._embeddedFrameOverrides || {}).length > 0
          ) {
            S._hasMaskEdits = true;
          }
        }

        // 7. Restore Composer secondary overlay files, transforms, animations, shine & primaryTransform
        if (p.composer && typeof (window as any).__restoreComposerStateFromArchive === 'function') {
          await (window as any).__restoreComposerStateFromArchive(p.composer);
        }

        // Sync UI panels, stage previews & asset list
        (window as any).__syncVapMasksAfterProjectRestore?.(S);
        renderAssetCards(($('#q') as HTMLInputElement)?.value || '');
        (window as any).__syncComposerStagePreview?.();

        // 8. Audio track & controls
        const audio = p.audio || { vol: 1, del: false, dirty: false, add: null };
        let add = null;
        if (audio.add) {
          const bytes = audio.add.bytes;
          const ctx = new AudioContext();
          try {
            const buf = await ctx.decodeAudioData(bytes.slice().buffer);
            add = {
              name: audio.add.name,
              bytes,
              buf,
              mp3: bytes[0] === 0x49 || bytes[0] === 0xff,
            };
          } finally {
            await ctx.close().catch(() => {});
          }
        }
        Object.assign(window.AU, {
          add,
          vol: Number.isFinite(audio.vol) ? audio.vol : 1,
          del: !!audio.del,
          dirty: !!audio.dirty,
          mix: null,
        });
        $('#audBox').textContent = window.AU.del
          ? 'Audio deleted (click to edit)'
          : add
            ? '♪ ' + add.name + ' (click to edit)'
            : 'Audio assets (click to edit)';
        if (window.PA) window.PA.restart();

        window.dispatchEvent(new CustomEvent('primaryprojectchange'));
        status(`✅ تم استرجاع المشروع بالكامل: ${p.source.name}`);
        toast(`✅ تم فتح المشروع بالكامل (${p.source.name})`);
        return p;
      } finally {
        (window as any).__suppressSessionRehydrateDuringRestore = false;
      }
    }
    $('#saveProject').onclick = async () => {
      if (working) return;
      const b = $('#saveProject');
      b.disabled = true;
      try {
        await saveProject();
      } catch (e) {
        status('Could not save project: ' + e.message);
      } finally {
        b.disabled = false;
      }
    };
    $('#openProject').onclick = () => {
      if (!working) $('#projectFile').click();
    };
    $('#projectFile').onchange = async (e) => {
      const f = e.target.files[0];
      e.target.value = '';
      if (!f) return;
      try {
        await restoreProject(f);
      } catch (e) {
        status('Could not open project: ' + e.message);
      }
    };
    const previousLoad = load;
    load = async function (f) {
      if (working) {
        toast('Wait for export to finish before opening another file');
        return;
      }
      if (
        !(window as any).__silentBatchMode &&
        typeof File !== 'undefined' &&
        f instanceof File &&
        f.size > 0 &&
        !(f as any).__fromPersistentCacheRestore
      ) {
        void cacheUploadedMotionFile(f).catch(() => {});
      }
      if (/\.motiontools$/i.test(f.name)) return restoreProject(f);
      if (S) {
        S.stop();
        if (typeof S._cleanup === 'function') {
          try {
            S._cleanup();
          } catch (_) {}
        }
        if (S.vid) {
          const v = S.vid,
            url = v.src;
          v.pause();
          v.removeAttribute('src');
          v.load();
          if (url.startsWith('blob:')) URL.revokeObjectURL(url);
        }
      }
      if (anim)
        try {
          anim.destroy();
        } catch (_) {}
      if (player && player.clear)
        try {
          player.clear();
        } catch (_) {}
      sessionSticky.beginFileLoad(f);
      status('Opening ' + f.name + '…');
      try {
        await previousLoad(f);
      captureSourceTimelineBaseline = (source: any) => {
        if (!source || source._naturalBaselineCaptured) return;
        const natFps = Math.max(1, Number(source.fps) || 15);
        const natN = Math.max(1, Math.round(Number(source.n) || 1));
        const natDur = source.vid
          ? Number.isFinite(source.vid.duration) && source.vid.duration > 0
            ? source.vid.duration
            : typeof source._durationSec === 'number' && source._durationSec > 0
              ? source._durationSec
              : natN / natFps
          : typeof source._durationSec === 'number' && source._durationSec > 0
            ? source._durationSec
            : natN / natFps;
        source._naturalN = natN;
        source._naturalFps = natFps;
        source._naturalDurationSec = natDur;
        source._isStaticSource = Boolean(!source.vid && natN <= 1);
        source._naturalBaselineCaptured = true;
      };

      rebindTimelineHandlersOnSource = (source: any) => {
        if (!source) return;
        captureSourceTimelineBaseline(source);
        if (!source._rawSet) source._rawSet = source.set;
        if (!source._rawStop) source._rawStop = source.stop;
        if (!source._rawGo) source._rawGo = source.go;
        if (!source._rawCleanup) source._rawCleanup = source._cleanup;

        const stopTimelineTimer = () => {
          if (source._timelineTimerId) {
            clearInterval(source._timelineTimerId);
            source._timelineTimerId = null;
          }
        };

        source._syncTimelinePlaybackLoop = () => {
          stopTimelineTimer();
          if (source._isRasterSource && typeof source._syncRasterStepLoop === 'function') {
            source._syncRasterStepLoop(!source.paused);
            return;
          }
          if (!source._timelineModified || source._timelineFpsOnlyChanged) {
            if (!source.paused) {
              try {
                Promise.resolve(source._rawGo?.()).catch(() => {});
              } catch (_) {}
            } else {
              try {
                source._rawStop?.();
              } catch (_) {}
            }
            return;
          }
          // Modified duration/trim timeline: pause native auto-loop and drive wall-clock loop at exact 1.00x speed
          try {
            source._rawStop?.();
          } catch (_) {}
          if (source.paused || (source.n || 1) <= 1) return;
          const activeFps = Math.max(1, Number(source.fps) || 15);
          const activeDurSec = Math.max(
            0.05,
            typeof source._durationSec === 'number' && source._durationSec > 0
              ? source._durationSec
              : (Number(source.n) || 1) / activeFps
          );
          const resumeTimeSec = Math.max(0, Math.min(activeDurSec - 0.001, Number(source._timelinePlaybackTimeSec) || 0));
          const loopStartWallMs = performance.now() - resumeTimeSec * 1000;
          const intervalMs = Math.max(source.vid ? 33 : 16, Math.round(1000 / Math.min(activeFps, 60)));
          source._timelineTickBusy = false;
          source._timelineTimerId = setInterval(() => {
            if (source !== S) {
              stopTimelineTimer();
              return;
            }
            if (
              source._timelineTickBusy ||
              source.paused ||
              document.hidden ||
              isStageExportFrozen(window as any) ||
              !document.getElementById('convert')?.classList.contains('on')
            ) {
              return;
            }
            const elapsedSec = (((performance.now() - loopStartWallMs) / 1000) % activeDurSec + activeDurSec) % activeDurSec;
            const totalN = Math.max(1, Number(source.n) || 1);
            const nextFrame = Math.min(totalN - 1, Math.floor(elapsedSec * activeFps));
            source._timelinePlaybackTimeSec = elapsedSec;
            if (nextFrame === source._timelineCurFrame) return;
            source._timelineTickBusy = true;
            Promise.resolve(source.set?.(nextFrame))
              .catch(() => {})
              .finally(() => {
                source._timelineTickBusy = false;
              });
            if (window.PA) {
              window.PA.sync(elapsedSec);
            }
          }, intervalMs);
        };

        if (source._setWrappedByTimeline) return;
        source._setWrappedByTimeline = true;

        source._cleanup = () => {
          stopTimelineTimer();
          try {
            source._rawCleanup?.();
          } catch (_) {}
        };

        source.stop = () => {
          stopTimelineTimer();
          try {
            source._rawStop?.();
          } catch (_) {}
        };

        source.go = () => {
          if (source._isRasterSource || (source._timelineModified && !source._timelineFpsOnlyChanged)) {
            source._syncTimelinePlaybackLoop?.();
            return;
          }
          try {
            return source._rawGo?.();
          } catch (_) {}
        };

        source.set = async (timelineIdx: number) => {
          const totalN = Math.max(1, Number(source.n) || 1);
          const tIdx = Math.max(0, Math.min(totalN - 1, Math.round(Number(timelineIdx) || 0)));
          source._timelineCurFrame = tIdx;
          if (source._isRasterSource) {
            await source._rawSet?.(tIdx);
            (window as any).__currentAnimationStepIdx = tIdx;
            return;
          }
          const natN = Math.max(1, Number(source._naturalN) || 1);
          const natFps = Math.max(1, Number(source._naturalFps) || 15);
          const natDur = Math.max(0.01, Number(source._naturalDurationSec) || natN / natFps);
          const mapped = mapTimelineFrameToSource(
            tIdx,
            Math.max(1, Number(source.fps) || natFps),
            Number(source._timelineStartSec) || 0,
            natN,
            natFps,
            natDur,
            source._frameOffsetsSec
          );
          if (source.vid && source._timelineModified) {
            const vidDur =
              Number.isFinite(source.vid.duration) && source.vid.duration > 0
                ? source.vid.duration
                : natDur;
            const targetSec = Math.max(
              0,
              Math.min(mapped.sourceTimeSec + 0.5 / natFps, Math.max(0.001, vidDur - 0.001))
            );
            await seekVideo(source.vid, targetSec);
          } else {
            await source._rawSet?.(mapped.sourceFrameIdx);
          }
          (window as any).__currentAnimationStepIdx = tIdx;
          if (window.SVP || window.SV?.m) {
            (window as any).__svgaCurrentFrame = tIdx;
          }
        };
      };

      applyLiveProjectTimeline = (sourceCtrl = 'duration', autoPlayIfExtended = true) => {
        if (!S) return;
        captureSourceTimelineBaseline(S);
        rebindTimelineHandlersOnSource(S);

        const trimCheckbox = document.getElementById('trim') as HTMLInputElement | null;
        const trimStartEl = document.getElementById('trimStart') as HTMLInputElement | null;
        const trimEndEl = document.getElementById('trimEnd') as HTMLInputElement | null;
        const durInputEl = document.getElementById('projectDurationSec') as HTMLInputElement | null;
        const fpsInputEl = document.getElementById('fps') as HTMLInputElement | null;

        const trimEnabled = Boolean(trimCheckbox?.checked);
        const trimStartSec = Math.max(0, Number(trimStartEl?.value) || 0);
        const trimEndSec = Number(trimEndEl?.value);
        const rawDur = durInputEl ? Number(durInputEl.value) : NaN;
        const projectDurationSec =
          durInputEl && durInputEl.value.trim() !== '' && Number.isFinite(rawDur) && rawDur > 0
            ? rawDur
            : null;
        const targetFps = Math.max(1, Number(fpsInputEl?.value) || S._naturalFps || S.fps || 15);

        const plan = resolveTimelineTimingPlan({
          naturalFrames: S._naturalN || 1,
          naturalFps: S._naturalFps || 15,
          naturalDurationSec: S._naturalDurationSec || 1 / 15,
          isStaticSource: Boolean(S._isStaticSource),
          targetFps,
          trimEnabled,
          trimStartSec,
          trimEndSec: Number.isFinite(trimEndSec) ? trimEndSec : 0,
          projectDurationSec,
          activeControl: sourceCtrl,
        });

        S.fps = plan.fps;
        S.n = plan.totalFrames;
        S._timelineStartSec = plan.startSec;
        S._timelineEndSec = plan.endSec;
        S._timelineModified = plan.isTrimmedOrModified;
        S._timelineFpsOnlyChanged = plan.isFpsOnlyChange;
        S._durationSec =
          plan.isStaticSource && !plan.isTrimmedOrModified ? 0 : plan.durationSec;

        sessionSticky.runProgrammatic(() => {
          if (durInputEl && document.activeElement !== durInputEl) {
            durInputEl.value = plan.durationSec.toFixed(2);
          }
          if (trimEndEl && document.activeElement !== trimEndEl && sourceCtrl === 'duration') {
            trimEndEl.value = (trimStartSec + plan.durationSec).toFixed(2);
          }
        });

        updateInfoTimelineMetrics(plan.totalFrames, plan.fps, plan.durationSec);

        if (autoPlayIfExtended && plan.totalFrames > 1 && plan.isStaticSource) {
          S.paused = false;
          const ppBtn = document.getElementById('pp');
          if (ppBtn) ppBtn.textContent = 'Pause';
        }

        S._syncTimelinePlaybackLoop?.();
        (window as any).__syncSeekTimeUi?.();
        (window as any).__composerStageForceDirty = true;
        (window as any).__syncComposerStagePreview?.();
        try {
          window.dispatchEvent(new CustomEvent('primaryprojectchange'));
        } catch (_) {}
      };

        if (S) {
          S._bindRawDraw = (rawFn) => {
            S._rawDraw = rawFn;
            S.draw = (x, W, H) => contentDraw(rawFn, x, W, H);
            return rawFn;
          };
          S._bindRawDraw(S.draw);
          captureSourceTimelineBaseline(S);
          rebindTimelineHandlersOnSource(S);
          const safeLoadDur = S._naturalDurationSec || (S.n / Math.max(1, S.fps));
          sessionSticky.runProgrammatic(() => {
            if (sessionSticky.shouldAutoPopulate('trimEnd', f)) {
              $('#trimEnd').value = safeLoadDur.toFixed(2);
            }
            const durInputOnLoad = document.getElementById('projectDurationSec') as HTMLInputElement | null;
            if (durInputOnLoad) {
              durInputOnLoad.value = safeLoadDur.toFixed(2);
            }
          });
          if ($('#trim')?.checked || sessionSticky.hasUserEdited('fps')) {
            applyLiveProjectTimeline('init', false);
          }
          if ((window as any).__chromaKey?.enabled) {
            (window as any).__applyChromaKeyToStageAndAssets?.((window as any).__chromaKey);
          }
          await (window as any).__rehydrateSessionVisualsOnSource?.(S);
          (window as any).__primaryShineMaskSeq = ((window as any).__primaryShineMaskSeq || 0) + 1;
          status('Ready to export or save the project.');
          try {
            window.dispatchEvent(new CustomEvent('primaryprojectchange'));
            setTimeout(() => {
              window.dispatchEvent(new CustomEvent('primaryprojectchange'));
            }, 150);
          } catch (_) {}
        } else status('Could not open this file.');
      } catch (e) {
        S = null;
        status('Could not open file: ' + e.message);
        $('#view').textContent = 'Could not open file: ' + e.message;
      }
    };

    // =========================================================================
    // Interactive Scrubber (#seek), Play/Pause (#pp), and Gift Snapshot (#snapGiftBtn)
    // =========================================================================
    (() => {
      const seekEl = document.getElementById('seek') as HTMLInputElement | null;
      const seekTimeEl = document.getElementById('seekTime') as HTMLElement | null;
      let isUserScrubbing = false;

      const getTimingMetrics = () => {
        if (!S) return { curSec: 0, totalSec: 0, progress: 0 };
        const totalFrames = Math.max(1, Number(S.n) || 1);
        const fps = Math.max(1, Number(S.fps) || 15);
        const totalSec =
          S._timelineModified && typeof S._durationSec === 'number' && S._durationSec > 0
            ? S._durationSec
            : S.vid && Number.isFinite(S.vid.duration) && S.vid.duration > 0
              ? S.vid.duration
              : typeof S._durationSec === 'number' && S._durationSec >= 0
                ? S._durationSec
                : totalFrames / fps;

        let curSec = 0;
        let progress = 0;
        if (S.vid && S._timelineModified && totalSec > 0) {
          const curFrame = Math.max(0, Math.min(totalFrames - 1, Number(S._timelineCurFrame) || 0));
          curSec =
            typeof S._manualSeekTimeSec === 'number' && S.paused
              ? Math.max(0, Math.min(totalSec, S._manualSeekTimeSec))
              : totalFrames > 1
                ? curFrame / fps
                : 0;
          curSec = Math.max(0, Math.min(totalSec, curSec));
          progress = curSec / totalSec;
        } else if (S.vid && totalSec > 0) {
          curSec = Math.max(0, Math.min(totalSec, Number(S.vid.currentTime) || 0));
          progress = curSec / totalSec;
        } else {
          let curFrame = 0;
          if (typeof (window as any).__svgaCurrentFrame === 'number') {
            curFrame = (window as any).__svgaCurrentFrame;
          } else if (window.SVP) {
            curFrame =
              window.SVP.currentFrame ??
              (window.SVP as any)._currentFrame ??
              (window.SVP._renderer?.currentFrame || 0);
          } else if (anim) {
            curFrame = Number(anim.currentFrame) || 0;
          } else if (typeof (window as any).__currentAnimationStepIdx === 'number') {
            curFrame = (window as any).__currentAnimationStepIdx;
          }
          curFrame = Math.max(0, Math.min(totalFrames - 1, curFrame));
          if (!S._timelineModified && Array.isArray(S._frameOffsetsSec) && S._frameOffsetsSec.length > curFrame) {
            curSec = S._frameOffsetsSec[curFrame];
          } else if (totalFrames > 1) {
            curSec = curFrame / fps;
          }
          if (typeof S._manualSeekTimeSec === 'number' && S.paused) {
            curSec = Math.max(0, Math.min(totalSec, S._manualSeekTimeSec));
          }
          curSec = Math.max(0, Math.min(totalSec, curSec));
          progress = totalSec > 0 ? curSec / totalSec : totalFrames > 1 ? curFrame / Math.max(1, totalFrames - 1) : 0;
        }
        return { curSec, totalSec, progress: Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0)) };
      };

      const renderSeekTimeReadout = (curSec: number, totalSec: number) => {
        const el = seekTimeEl || document.getElementById('seekTime');
        if (!el) return;
        const text = `${formatPlaybackSeconds(curSec)} / ${formatPlaybackSeconds(totalSec)}`;
        if (el.textContent !== text) el.textContent = text;
      };

      (window as any).__syncSeekTimeUi = () => {
        if ((window as any).__exportUiFrozen) return;
        const { curSec, totalSec, progress } = getTimingMetrics();
        renderSeekTimeReadout(curSec, totalSec);
        const sEl = seekEl || (document.getElementById('seek') as HTMLInputElement | null);
        if (sEl && !isUserScrubbing) {
          const maxVal = Math.max(1, Number(sEl.max) || 100);
          sEl.value = String(Math.round(progress * maxVal));
        }
      };

      if (seekEl) {
        const updateSeekPosition = async (ratio: number) => {
          if (!S || (window as any).__exportUiFrozen) return;
          const clampedRatio = Math.max(0, Math.min(1, ratio));
          const totalFrames = Math.max(1, S.n || 1);
          const fps = Math.max(1, S.fps || 15);
          const totalDur =
            S._timelineModified && typeof S._durationSec === 'number' && S._durationSec > 0
              ? S._durationSec
              : S.vid && Number.isFinite(S.vid.duration) && S.vid.duration > 0
                ? S.vid.duration
                : typeof S._durationSec === 'number' && S._durationSec >= 0
                  ? S._durationSec
                  : totalFrames / fps;
          const targetTime = Math.max(0, Math.min(totalDur, clampedRatio * totalDur));
          const targetFrame = Math.max(0, Math.min(totalFrames - 1, Math.round(clampedRatio * (totalFrames - 1))));

          S._manualSeekTimeSec = targetTime;
          S._timelineCurFrame = targetFrame;
          renderSeekTimeReadout(targetTime, totalDur);

          if (S.vid && !S._timelineModified) {
            try {
              S.vid.currentTime = targetTime;
            } catch (_) {}
          }
          (window as any).__svgaCurrentFrame = targetFrame;
          (window as any).__currentAnimationStepIdx = targetFrame;
          (window as any).__composerStaticPausedFrame = targetFrame;
          if (typeof S.set === 'function') {
            try {
              await S.set(targetFrame);
            } catch (_) {}
          } else if (window.SVP && typeof window.SVP.stepToFrame === 'function') {
            try {
              (window.SVP as any).currentFrame = targetFrame;
              window.SVP.stepToFrame(targetFrame, false);
              window.SVP._renderer?.drawFrame?.(targetFrame);
            } catch (_) {}
          }
          if (typeof (window as any).__syncComposerStagePreview === 'function') {
            (window as any).__syncComposerStagePreview(targetFrame);
          }
          if (window.PA) {
            window.PA.t = targetTime;
            if (window.PA.on) window.PA.sync(targetTime, true);
          }
        };

        seekEl.addEventListener('mousedown', () => { isUserScrubbing = true; });
        seekEl.addEventListener('touchstart', () => { isUserScrubbing = true; }, { passive: true });

        seekEl.addEventListener('input', (e: any) => {
          isUserScrubbing = true;
          const maxVal = Math.max(1, Number(e.target.max) || 100);
          const ratio = Math.max(0, Math.min(1, (Number(e.target.value) || 0) / maxVal));
          updateSeekPosition(ratio);
        });

        seekEl.addEventListener('change', (e: any) => {
          const maxVal = Math.max(1, Number(e.target.max) || 100);
          const ratio = Math.max(0, Math.min(1, (Number(e.target.value) || 0) / maxVal));
          updateSeekPosition(ratio);
          setTimeout(() => { isUserScrubbing = false; }, 80);
        });

        window.addEventListener('mouseup', () => {
          if (isUserScrubbing) setTimeout(() => { isUserScrubbing = false; }, 80);
        });
        window.addEventListener('touchend', () => {
          if (isUserScrubbing) setTimeout(() => { isUserScrubbing = false; }, 80);
        });

        // Throttled progress loop updating #seek bar and #seekTime seconds readout without 60fps DOM thrashing
        let lastSeekSliderVal = -1;
        let lastSeekTimeKey = '';
        (function loopSeekProgress() {
          const isConvertOn = Boolean(document.getElementById('convert')?.classList.contains('on'));
          const step = resolvePreviewLoopStep({
            convertVisible: isConvertOn && Boolean(S),
            documentHidden: document.hidden,
            frozen: isStageExportFrozen(window as any),
            paused: Boolean(isUserScrubbing || S?.paused),
          });
          if (!step.shouldRender) {
            window.setTimeout(loopSeekProgress, step.sleepMs);
            return;
          }
          if (isUserScrubbing || S.paused) {
            if (!isUserScrubbing) {
              const { curSec, totalSec, progress } = getTimingMetrics();
              const timeKey = `${curSec.toFixed(2)}_${totalSec.toFixed(2)}`;
              if (timeKey !== lastSeekTimeKey) {
                lastSeekTimeKey = timeKey;
                renderSeekTimeReadout(curSec, totalSec);
              }
              const maxVal = Math.max(1, Number(seekEl.max) || 100);
              const nextVal = Math.round(progress * maxVal);
              if (nextVal !== lastSeekSliderVal) {
                lastSeekSliderVal = nextVal;
                seekEl.value = String(nextVal);
              }
            }
            window.setTimeout(loopSeekProgress, 240);
            return;
          }
          S._manualSeekTimeSec = undefined;
          const { curSec, totalSec, progress } = getTimingMetrics();
          const timeKey = `${curSec.toFixed(2)}_${totalSec.toFixed(2)}`;
          if (timeKey !== lastSeekTimeKey) {
            lastSeekTimeKey = timeKey;
            renderSeekTimeReadout(curSec, totalSec);
          }
          const maxVal = Math.max(1, Number(seekEl.max) || 100);
          const nextVal = Math.round(progress * maxVal);
          if (nextVal !== lastSeekSliderVal) {
            lastSeekSliderVal = nextVal;
            seekEl.value = String(nextVal);
          }
          window.setTimeout(loopSeekProgress, 80);
        })();
      }

      // Snapshot capture function: captures exact gift render on canvas (full resolution, transparent PNG)
      const captureGiftSnapshot = async () => {
        if (!S) {
          return toast('يرجى رفع ملف هدية للمعاينة أولاً');
        }
        try {
          const W = Math.max(1, +($('#w') as HTMLInputElement)?.value || S.w || 400);
          const H = Math.max(1, +($('#h') as HTMLInputElement)?.value || S.h || 400);
          const snapCanvas = mk(W, H);
          const snapCtx = snapCanvas.getContext('2d', { willReadFrequently: true });
          if (!snapCtx) throw new Error('Could not create canvas context');

          snapCtx.clearRect(0, 0, W, H);
          const prevSnapExp = (window as any).__vapExportingFrames;
          (window as any).__vapExportingFrames = true;
          try {
            const snapRaw = S._rawDraw || S.draw;
            if (typeof snapRaw === 'function') {
              contentDraw(snapRaw, snapCtx, W, H);
            } else {
              contentDraw(
                (x: CanvasRenderingContext2D, w: number, h: number) => {
                  const liveCanvas = document.querySelector(
                    '#view canvas:not(#projectComposerUnderlayCanvas):not(#projectComposerOverlayCanvas):not(#projectComposerPrimaryShineCanvas)'
                  ) as HTMLCanvasElement | null;
                  const liveVid = document.querySelector('#view video') as HTMLVideoElement | null;
                  if (liveCanvas) {
                    x.drawImage(liveCanvas, 0, 0, w, h);
                  } else if (liveVid) {
                    x.drawImage(liveVid, 0, 0, w, h);
                  }
                },
                snapCtx,
                W,
                H
              );
            }
          } finally {
            (window as any).__vapExportingFrames = prevSnapExp;
          }

          const blob: Blob | null = await new Promise((res) => snapCanvas.toBlob(res, 'image/png'));
          if (!blob) throw new Error('Canvas snapshot failed');

          const curName = (cur?.name || 'gift').replace(/\.\w+$/, '');
          const snapName = `${curName}_snapshot_${Date.now()}.png`;
          await dl(blob, snapName);
          toast(`✨ تم التقاط وحفظ لقطة شاشة للهدية بنجاح (${W}×${H}px)`);
        } catch (err: any) {
          toast('تعذر التقاط لقطة الشاشة: ' + (err?.message || err));
        }
      };

      (window as any).__captureGiftSnapshot = captureGiftSnapshot;

      // Bind snap button click
      const snapBtn = document.getElementById('snapGiftBtn');
      if (snapBtn) {
        snapBtn.onclick = (e) => {
          e.stopPropagation();
          captureGiftSnapshot();
        };
      }

      /* ═══════════════════════════════════════════════════════════════════════
       * PROJECT COMPOSER & SECONDARY FILE OVERLAY ENGINE
       * ═══════════════════════════════════════════════════════════════════════ */
      interface SecondaryOverlayRuntime {
        id: string;
        file: File;
        width: number;
        height: number;
        fps: number;
        totalFrames: number;
        durationSec: number;
        formatLabel: string;
        parsedMovie?: any;
        drawAtTime: (
          ctx: CanvasRenderingContext2D,
          w: number,
          h: number,
          timeSec: number,
          alphaMode?: 'auto' | 'none' | 'right' | 'left' | 'top' | 'bottom'
        ) => void;
        seekToTime?: (timeSec: number) => Promise<void>;
        pauseMedia?: () => boolean;
        resumeMedia?: () => void;
        dispose?: () => void;
      }

      const overlayRuntimes = new Map<string, SecondaryOverlayRuntime>();
      (window as any).__getSecondaryOverlayRuntime = (id: string) => overlayRuntimes.get(id);
      (window as any).__getAllSecondaryOverlayRuntimes = () => overlayRuntimes;
      if (!(window as any).__projectComposerState) {
        (window as any).__projectComposerState = {
          ...INITIAL_PROJECT_COMPOSER_STATE,
          primaryTransform: { ...DEFAULT_LAYER_TRANSFORM },
          overlays: [],
        };
      }

      const emitComposerChange = () => {
        const st: ProjectComposerState = (window as any).__projectComposerState;
        window.dispatchEvent(new CustomEvent('projectcomposerchange', { detail: st }));
      };

      const _primaryMaskScratch: CroppedShineCanvasScratch = {};
      let _lastPrimaryMaskKey = '';
      let _lastPrimaryPaintSig = '';
      function paintPrimaryComposerShineOverlay(overrideFrame?: number) {
        if (isStageExportFrozen(window as any) && typeof overrideFrame !== 'number') return;
        const st: ProjectComposerState | undefined = (window as any).__projectComposerState;
        const pShineCfg = st?.primaryTransform?.shine;
        if (!pShineCfg?.enabled || !S || S.meta) return;
        const pShineCv = document.getElementById('projectComposerPrimaryShineCanvas') as HTMLCanvasElement | null;
        if (!pShineCv) return;
        const psCtx = pShineCv.getContext('2d');
        if (!psCtx) return;

        const psw = pShineCv.width;
        const psh = pShineCv.height;
        const { frame: pActiveF, totalFrames: pActiveTotal } =
          typeof overrideFrame === 'number'
            ? { frame: Math.max(0, overrideFrame), totalFrames: Math.max(1, (S && S.n) || 30) }
            : getActiveComposerPlaybackFrame();

        const trim = Math.max(0, Math.min(20, Number(pShineCfg.edgeTrimPx) || 0));
        const soft = Math.max(
          0,
          Math.min(100, Number.isFinite(Number(pShineCfg.edgeSoftnessPct)) ? Number(pShineCfg.edgeSoftnessPct) : 75)
        );
        const maskSeq = Number((window as any).__primaryShineMaskSeq || 0);
        const primarySourceEl = document.querySelector(
          '#view canvas:not(#projectComposerUnderlayCanvas):not(#projectComposerOverlayCanvas):not(#projectComposerPrimaryShineCanvas):not(#exportFrozenStageSnapshot):not(#vapDynamicMaskGuides):not(#vapDynamicMaskBelowAll):not(#vapDynamicMaskUnderlay):not(#vapDynamicMaskOverlay):not(#vapDynamicMaskAboveAll), #view video:not([data-vap-source-video="1"]), #view img'
        ) as HTMLCanvasElement | HTMLVideoElement | HTMLImageElement | null;
        const vidTick =
          primarySourceEl instanceof HTMLVideoElement ? Math.round(primarySourceEl.currentTime * 60) : 0;
        const paintSig = `${pActiveF}_${pActiveTotal}_${psw}x${psh}_${trim}_${soft}_${maskSeq}_${vidTick}_${pShineCfg.preset}_${pShineCfg.color}_${pShineCfg.angleDeg}_${pShineCfg.widthPct}_${pShineCfg.intensity}_${pShineCfg.speed}_${pShineCfg.frequency || 'continuous'}_${pShineCfg.repeatCount ?? 3}_${pShineCfg.doubleBeam !== false}`;
        if (typeof overrideFrame !== 'number' && paintSig === _lastPrimaryPaintSig) {
          return;
        }
        _lastPrimaryPaintSig = paintSig;

        psCtx.clearRect(0, 0, psw, psh);
        const drewBeam = paintShineBeamGradient(psCtx, psw, psh, pActiveF, pActiveTotal, pShineCfg);
        if (!drewBeam || !primarySourceEl) return;

        const isVideoReady =
          !(primarySourceEl instanceof HTMLVideoElement) || primarySourceEl.readyState >= 2;
        const isImgReady =
          !(primarySourceEl instanceof HTMLImageElement) ||
          (primarySourceEl.complete && primarySourceEl.naturalWidth > 0);
        if (!isVideoReady || !isImgReady) return;

        try {
          const srcFrameKey = (S.n || 1) > 1 ? pActiveF : 0;
          const maskKey = `${srcFrameKey}_${psw}x${psh}_${trim}_${soft}_${maskSeq}_${vidTick}`;
          let maskCv = _primaryMaskScratch.maskCanvas || null;
          if (!maskCv || maskKey !== _lastPrimaryMaskKey || typeof overrideFrame === 'number') {
            maskCv = buildTrimmedSilhouetteMaskCanvas(
              primarySourceEl,
              psw,
              psh,
              trim,
              _primaryMaskScratch,
              soft
            );
            _lastPrimaryMaskKey = maskKey;
          }
          psCtx.save();
          psCtx.globalCompositeOperation = 'destination-in';
          psCtx.drawImage(maskCv || primarySourceEl, 0, 0, psw, psh);
          psCtx.restore();
        } catch (_) {}
      }

      const syncComposerStagePreview = (overrideFrame?: number) => {
        if ((window as any).__exportUiFrozen && typeof overrideFrame !== 'number') return;
        const v = document.getElementById('view') as HTMLElement | null;
        if (!v) return;
        const st: ProjectComposerState =
          (window as any).__projectComposerState || INITIAL_PROJECT_COMPOSER_STATE;
        const rawPTrans = st.primaryTransform || DEFAULT_LAYER_TRANSFORM;

        v.style.position = 'relative';
        v.style.overflow = 'hidden';

        const [rawTargetW, rawTargetH] = getTargetOutputDims();
        const baseW = Math.max(1, (S && S.w) || rawTargetW || 400);
        const baseH = Math.max(1, (S && S.h) || rawTargetH || 400);
        const targetW = Math.max(1, rawTargetW || baseW);
        const targetH = Math.max(1, rawTargetH || baseH);

        const baseScale = Math.min(2, 400 / Math.max(targetW, targetH));
        const displayW = Math.max(24, Math.round(targetW * baseScale * previewZoom));
        const displayH = Math.max(24, Math.round(targetH * baseScale * previewZoom));

        const { frame: activeFrame, totalFrames: activeTotal } =
          typeof overrideFrame === 'number'
            ? { frame: overrideFrame, totalFrames: Math.max(1, (S && S.n) || 30) }
            : getActiveComposerPlaybackFrame();
        const pTrans = interpolateTransformAtFrame(rawPTrans, activeFrame, activeTotal, baseW, baseH);

        const fitMode = ((($('#fit') as HTMLSelectElement | null)?.value || 'stretch') as
          | 'stretch'
          | 'contain'
          | 'cover');
        const globalScalePct = Number(($('#scale') as HTMLInputElement)?.value) || 100;
        const globalMirror =
          ((($('#mirror') as HTMLSelectElement)?.value || 'none') as
            | 'none'
            | 'horizontal'
            | 'vertical');

        const layout = computePrimaryStagePreviewLayout({
          baseW,
          baseH,
          targetW,
          targetH,
          displayW,
          displayH,
          fitMode,
          transform: pTrans,
          globalScalePercent: globalScalePct,
          globalMirror,
        });

        const children = Array.from(v.children) as HTMLElement[];
        for (const ch of children) {
          if (
            ch.id === 'exportFrozenStageSnapshot' ||
            ch.id === 'projectComposerUnderlayCanvas' ||
            ch.id === 'projectComposerOverlayCanvas' ||
            ch.id === 'projectComposerPrimaryShineCanvas' ||
            ch.id === 'vapDynamicMaskGuides' ||
            ch.id === 'stageWatermarkOverlay'
          ) {
            continue;
          }
          if (
            ch.id === 'vapDynamicMaskBelowAll' ||
            ch.id === 'vapDynamicMaskUnderlay' ||
            ch.id === 'vapDynamicMaskOverlay' ||
            ch.id === 'vapDynamicMaskAboveAll'
          ) {
            // Individual mask motion transforms & visibility windows are rendered per-slot on canvas
            // (in drawMaskPlacementToTarget / renderMaskOverlaySlotsIntoCtx) to prevent double-transforming.
            ch.style.transformOrigin = 'center center';
            ch.style.transform = 'none';
            ch.style.opacity = '1';
            continue;
          }
          if (
            ch.dataset?.vapSourceVideo === '1' ||
            (ch.tagName === 'VIDEO' &&
              (ch.style.width === '2px' || ch.style.opacity === '0.001' || ch.style.opacity === '0.01'))
          ) {
            continue;
          }
          ch.style.position = 'absolute';
          ch.style.left = '50%';
          ch.style.top = '50%';
          ch.style.width = `${layout.elemDisplayW.toFixed(2)}px`;
          ch.style.height = `${layout.elemDisplayH.toFixed(2)}px`;
          ch.style.maxWidth = 'none';
          ch.style.maxHeight = 'none';
          ch.style.zIndex = '4';
          ch.style.transformOrigin = 'center center';
          ch.style.transform = layout.transform;
          ch.style.opacity = layout.opacity;
          ch.style.visibility = layout.visibility;
          if (ch.tagName === 'VIDEO' || ch.tagName === 'IMG' || ch.tagName === 'CANVAS') {
            ch.style.display = 'block';
            ch.style.objectFit = 'fill';
          }
          const innerCanvas =
            ch.tagName === 'CANVAS' ? null : (ch.querySelector?.('canvas') as HTMLCanvasElement | null);
          if (innerCanvas) {
            innerCanvas.style.width = '100%';
            innerCanvas.style.height = '100%';
            innerCanvas.style.maxWidth = 'none';
            innerCanvas.style.maxHeight = 'none';
            innerCanvas.style.display = 'block';
          }
        }

        // Keep live primary shine canvas synced right atop primary element when primary shine is active (non-VAP)
        let pShineCv = document.getElementById('projectComposerPrimaryShineCanvas') as HTMLCanvasElement | null;
        const wantPrimShineOverlay = Boolean(rawPTrans.shine?.enabled && !(S && S.meta));
        if (!wantPrimShineOverlay) {
          if (pShineCv) pShineCv.style.display = 'none';
        } else {
          const psScale = Math.min(1, 720 / Math.max(baseW, baseH));
          const psw = Math.max(2, Math.round(baseW * psScale));
          const psh = Math.max(2, Math.round(baseH * psScale));
          if (!pShineCv || pShineCv.parentElement !== v) {
            if (pShineCv) pShineCv.remove();
            pShineCv = mk(psw, psh);
            pShineCv.id = 'projectComposerPrimaryShineCanvas';
            v.appendChild(pShineCv);
          }
          if (pShineCv.width !== psw) pShineCv.width = psw;
          if (pShineCv.height !== psh) pShineCv.height = psh;
          pShineCv.style.position = 'absolute';
          pShineCv.style.left = '50%';
          pShineCv.style.top = '50%';
          pShineCv.style.width = `${layout.elemDisplayW.toFixed(2)}px`;
          pShineCv.style.height = `${layout.elemDisplayH.toFixed(2)}px`;
          pShineCv.style.maxWidth = 'none';
          pShineCv.style.maxHeight = 'none';
          pShineCv.style.zIndex = '4';
          pShineCv.style.transformOrigin = 'center center';
          pShineCv.style.transform = layout.transform;
          pShineCv.style.opacity = layout.opacity;
          pShineCv.style.visibility = layout.visibility;
          pShineCv.style.pointerEvents = 'none';
          pShineCv.style.mixBlendMode = 'normal';
          pShineCv.style.display = 'block';
          paintPrimaryComposerShineOverlay?.(typeof overrideFrame === 'number' ? overrideFrame : undefined);
        }

        // Ensure underlay & overlay canvases exist when secondary layers are present
        const hasSecondary = Array.isArray(st.overlays) && st.overlays.length > 0;
        let underlayCv = document.getElementById(
          'projectComposerUnderlayCanvas'
        ) as HTMLCanvasElement | null;
        let overlayCv = document.getElementById(
          'projectComposerOverlayCanvas'
        ) as HTMLCanvasElement | null;

        if (!hasSecondary) {
          if (underlayCv) underlayCv.style.display = 'none';
          if (overlayCv) overlayCv.style.display = 'none';
          return;
        }

        const scaleCap = Math.min(1, 1440 / Math.max(targetW, targetH));
        const ovW = Math.max(2, Math.round(targetW * scaleCap));
        const ovH = Math.max(2, Math.round(targetH * scaleCap));
        const ensureOverlayCanvas = (
          id: string,
          zIndex: string
        ): HTMLCanvasElement => {
          let c = document.getElementById(id) as HTMLCanvasElement | null;
          if (!c || c.parentElement !== v) {
            if (c) c.remove();
            c = mk(ovW, ovH);
            c.id = id;
            v.appendChild(c);
          }
          if (c.width !== ovW) c.width = ovW;
          if (c.height !== ovH) c.height = ovH;
          c.style.cssText = `position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:${zIndex};background:transparent;display:block;`;
          return c;
        };

        underlayCv = ensureOverlayCanvas('projectComposerUnderlayCanvas', '2');
        overlayCv = ensureOverlayCanvas('projectComposerOverlayCanvas', '6');
        (window as any).__composerStageForceDirty = true;
      };

      (window as any).__syncComposerStagePreview = syncComposerStagePreview;

      const syncLinkedComposerMasksToSlots = (st: ProjectComposerState) => {
        const source = S;
        if (!source || !Array.isArray(st?.overlays)) return;
        let touched = false;
        const baseW = Math.max(1, source.w || +($('#w') as HTMLInputElement)?.value || 300);
        const baseH = Math.max(1, source.h || +($('#h') as HTMLInputElement)?.value || 300);
        source._slotGeometryOverrides = source._slotGeometryOverrides || {};
        source._lastSyncedComposerProps = source._lastSyncedComposerProps || {};

        for (const layer of st.overlays) {
          if (!layer.isVapMask || !layer.linkedMaskSlotId) continue;
          const slotId = String(layer.linkedMaskSlotId);
          const propSig = JSON.stringify({
            zOrder: layer.zOrder,
            fitMode: layer.fitMode,
            offsetX: layer.transform?.offsetX || 0,
            offsetY: layer.transform?.offsetY || 0,
            scale: layer.transform?.scale || 100,
            visible: layer.transform?.visible !== false,
          });
          const prevSig = source._lastSyncedComposerProps[layer.id];
          if (prevSig === propSig) continue;
          source._lastSyncedComposerProps[layer.id] = propSig;

          const rt = overlayRuntimes.get(layer.id);
          const geom = computeLayerDrawGeometry(
            Math.max(1, rt?.width || layer.width || baseW),
            Math.max(1, rt?.height || layer.height || baseH),
            baseW,
            baseH,
            baseW,
            baseH,
            layer.fitMode || 'contain',
            layer.transform || DEFAULT_LAYER_TRANSFORM
          );
          const frame = composerLayerBoxToMaskFrame(geom, baseW, baseH);
          const prevOv = source._slotGeometryOverrides[slotId] || {};
          const prevFrame = prevOv.defaultFrame;
          const changedFrame =
            !prevFrame ||
            prevFrame[0] !== frame[0] ||
            prevFrame[1] !== frame[1] ||
            prevFrame[2] !== frame[2] ||
            prevFrame[3] !== frame[3];
          const allSlots = getEffectiveMaskSlots(source);
          const matchingSlot = allSlots.find((s) => String(s.srcId) === slotId);
          const curBand = resolveMaskDepthBand(matchingSlot || prevOv);
          const wantBelow = layer.zOrder === 'below';
          let zVals: { z?: number; zLayer?: MaskDepthBand } = {};
          if (wantBelow && curBand !== 'belowOverlays' && curBand !== 'behindPrimary') {
            const bMap = setSlotDepthBand(allSlots, slotId, 'behindPrimary');
            if (bMap[slotId]) zVals = bMap[slotId];
          } else if (!wantBelow && (curBand === 'belowOverlays' || curBand === 'behindPrimary')) {
            const bMap = setSlotDepthBand(allSlots, slotId, 'abovePrimary');
            if (bMap[slotId]) zVals = bMap[slotId];
          }

          if (changedFrame || (zVals.z !== undefined && (zVals.z !== prevOv.z || zVals.zLayer !== prevOv.zLayer))) {
            source._slotGeometryOverrides[slotId] = {
              ...prevOv,
              w: frame[2],
              h: frame[3],
              defaultFrame: frame,
              ...(zVals.z !== undefined ? { z: zVals.z, zLayer: zVals.zLayer } : {}),
            };
            source._hasMaskEdits = true;
            touched = true;
          }
          if (source._vapSlotReplacements?.[slotId]) {
            source._vapSlotReplacements[slotId].hidden = layer.transform?.visible === false;
          }
        }
        if (touched) {
          repaintVapStageNow(source);
          setupVapDynamicMasksUI(source, source.vid || null, source.meta || null);
        }
      };

      (window as any).__setProjectComposerState = (nextState: ProjectComposerState) => {
        (window as any).__projectComposerState = nextState;
        syncLinkedComposerMasksToSlots(nextState);
        syncComposerStagePreview();
        emitComposerChange();
      };

      (window as any).__convertComposerLayerToVapMask = async (layerId: string, enable: boolean) => {
        const source = S;
        const st: ProjectComposerState =
          (window as any).__projectComposerState || INITIAL_PROJECT_COMPOSER_STATE;
        const layer = st.overlays.find((o) => o.id === layerId);
        if (!layer || !source) {
          toast('يرجى تحميل ملف مشروع أولاً');
          return;
        }

        if (!enable) {
          if (layer.linkedMaskSlotId) {
            (window as any).__deleteVapMaskSlot?.(layer.linkedMaskSlotId);
          } else {
            (window as any).__setProjectComposerState({
              ...st,
              overlays: st.overlays.map((o) =>
                o.id === layerId ? { ...o, isVapMask: false, linkedMaskSlotId: undefined } : o
              ),
            });
          }
          toast(`تمت إعادة "${layer.name}" كطبقة عادية`);
          return;
        }

        const baseW = Math.max(1, source.w || +($('#w') as HTMLInputElement)?.value || 300);
        const baseH = Math.max(1, source.h || +($('#h') as HTMLInputElement)?.value || 300);
        const rt = overlayRuntimes.get(layer.id);
        const srcW = Math.max(1, rt?.width || layer.width || 200);
        const srcH = Math.max(1, rt?.height || layer.height || 200);
        const geom = computeLayerDrawGeometry(
          srcW,
          srcH,
          baseW,
          baseH,
          baseW,
          baseH,
          layer.fitMode || 'contain',
          layer.transform || DEFAULT_LAYER_TRANSFORM
        );
        const frame = composerLayerBoxToMaskFrame(geom, baseW, baseH);

        // Render 1 representative frame of the layer for visual replacement & white-on-black mask silhouette
        const rw = Math.max(8, Math.min(1024, Math.round(srcW)));
        const rh = Math.max(8, Math.min(1024, Math.round(srcH)));
        const layerCv = mk(rw, rh);
        const lx = layerCv.getContext('2d', { willReadFrequently: true })!;
        lx.clearRect(0, 0, rw, rh);
        if (rt) {
          lx.save();
          lx.translate(rw / 2, rh / 2);
          rt.drawAtTime(lx, rw, rh, 0, layer.alphaMode || 'auto');
          lx.restore();
        }
        const layerDataUrl = layerCv.toDataURL('image/png');
        const rawData = lx.getImageData(0, 0, rw, rh);
        const bw = rgbaToWhiteOnBlackMaskBuffer(rawData.data, rw, rh);
        const maskCv = mk(rw, rh);
        const mx = maskCv.getContext('2d')!;
        mx.putImageData(new ImageData(new Uint8ClampedArray(bw), rw, rh), 0, 0);
        const maskDataUrl = maskCv.toDataURL('image/png');

        source._customVapSlots = source._customVapSlots || [];
        source._customMaskCanvases = source._customMaskCanvases || {};
        source._customMaskDataUrls = source._customMaskDataUrls || {};
        source._vapSlotReplacements = source._vapSlotReplacements || {};
        source._slotGeometryOverrides = source._slotGeometryOverrides || {};

        const existingSlots = getEffectiveMaskSlots(source);
        const slotId =
          layer.linkedMaskSlotId ||
          buildNextSlotId([...(source?.meta?.dynamicSlots || []), ...source._customVapSlots]);
        const existingTags = new Set(existingSlots.map((s) => s.srcTag));
        let tag = layer.maskTag || '';
        if (!tag) {
          let idx = 1;
          while (existingTags.has(`avatar${idx}`)) idx++;
          tag = `avatar${idx}`;
        }

        const minZ = existingSlots.length ? Math.min(0, ...existingSlots.map((s) => Number(s.z ?? 0))) : 0;
        const maxZ = existingSlots.length ? Math.max(0, ...existingSlots.map((s) => Number(s.z ?? 0))) : -1;
        const slotZ = layer.zOrder === 'below' ? minZ - 1 : maxZ + 1;

        const existingCustomIdx = source._customVapSlots.findIndex((s: any) => String(s.srcId) === String(slotId));
        const slotObj = makeCustomVapSlot({
          srcId: slotId,
          srcType: 'img',
          srcTag: tag,
          x: frame[0],
          y: frame[1],
          w: frame[2],
          h: frame[3],
          shapePreset: 'customImage',
          maskSilhouetteDataUrl: maskDataUrl,
          z: slotZ,
          linkedComposerLayerId: layer.id,
        });

        if (existingCustomIdx >= 0) {
          source._customVapSlots[existingCustomIdx] = slotObj;
        } else {
          source._customVapSlots.push(slotObj);
        }

        source._customMaskCanvases[slotId] = maskCv;
        source._customMaskDataUrls[slotId] = maskDataUrl;
        const layerImg = await imgOf(layerDataUrl);
        if (layerImg) {
          source._vapSlotReplacements[slotId] = {
            active: true,
            hidden: layer.transform?.visible === false,
            customImg: true,
            source: layerImg,
            dataUrl: layerDataUrl,
            fitMode: 'fitXY',
            useMask: true,
          };
          A[slotObj.assetKey] = layerDataUrl;
        }
        source._hasMaskEdits = true;
        (window as any).__selectedVapMaskId = slotId;
        (window as any).__vapShowMaskGuides = true;

        (window as any).__setProjectComposerState({
          ...st,
          overlays: st.overlays.map((o) =>
            o.id === layerId
              ? { ...o, isVapMask: true, linkedMaskSlotId: slotId, maskTag: tag }
              : o
          ),
        });
        setupVapDynamicMasksUI(source, source.vid || null, source.meta || null);
        repaintVapStageNow(source);
        toast(`🎭 تم تحويل "${layer.name}" إلى قناع VAP (${tag}) — اسحبه بالماوس بحرية!`);
      };

      (window as any).__getProjectBaseDims = () => {
        const w = Math.max(1, (S && S.w) || +($('#w') as HTMLInputElement)?.value || 750);
        const h = Math.max(1, (S && S.h) || +($('#h') as HTMLInputElement)?.value || 1334);
        return { w, h };
      };

      // Hook scale, fit, mirror inputs so live preview updates immediately
      ['scale', 'fit', 'mirror'].forEach((id) => {
        const el = document.getElementById(id);
        if (el) {
          el.addEventListener('input', () => syncPreviewSize());
          el.addEventListener('change', () => syncPreviewSize());
        }
      });

      const getCurrentPrimaryTimeSec = (): number => {
        if (!S) return performance.now() / 1000;
        const fps = Math.max(1, S.fps || 25);
        if (S.vid && Number.isFinite(S.vid.currentTime)) {
          return S.vid.currentTime;
        }
        if (typeof (window as any).__svgaCurrentFrame === 'number') {
          return (window as any).__svgaCurrentFrame / fps;
        }
        if (window.SVP) {
          const cf =
            window.SVP.currentFrame ??
            (window.SVP as any)._currentFrame ??
            (window.SVP._renderer?.currentFrame || 0);
          return cf / fps;
        }
        if (typeof (window as any).__currentAnimationStepIdx === 'number') {
          return (window as any).__currentAnimationStepIdx / fps;
        }
        return performance.now() / 1000;
      };

      let _ovShineScratchCv: HTMLCanvasElement | null = null;
      let _ovShineScratchCtx: CanvasRenderingContext2D | null = null;

      const drawComposerOverlaysForPass = (
        ctx: CanvasRenderingContext2D,
        W: number,
        H: number,
        pass: 'below' | 'above',
        overrideTimeSec?: number
      ) => {
        const st: ProjectComposerState | undefined = (window as any).__projectComposerState;
        if (!st || !Array.isArray(st.overlays) || st.overlays.length === 0) return;

        const baseW = Math.max(1, (S && S.w) || W);
        const baseH = Math.max(1, (S && S.h) || H);
        const nowSec =
          typeof overrideTimeSec === 'number' ? overrideTimeSec : getCurrentPrimaryTimeSec();

        const { frame: currentFrame, totalFrames } = getActiveComposerPlaybackFrame();
        const rawPTrans = st.primaryTransform || DEFAULT_LAYER_TRANSFORM;
        const primaryAtFrame = interpolateTransformAtFrame(rawPTrans, currentFrame, totalFrames, baseW, baseH);

        for (const layer of st.overlays) {
          if (layer.isVapMask && layer.linkedMaskSlotId && S) continue;
          if ((layer.zOrder || 'above') !== pass) continue;
          if (layer.transform?.visible === false) continue;
          const rt = overlayRuntimes.get(layer.id);
          if (!rt) continue;

          const effectiveTransform = resolveLinkedTransformAtFrame(
            layer.transform,
            rawPTrans,
            primaryAtFrame,
            currentFrame,
            totalFrames,
            baseW,
            baseH
          );
          const geom = computeLayerDrawGeometry(
            Math.max(1, rt.width || layer.width || W),
            Math.max(1, rt.height || layer.height || H),
            baseW,
            baseH,
            W,
            H,
            layer.fitMode || 'contain',
            effectiveTransform
          );
          if (!geom.visible || geom.opacity <= 0.001 || geom.drawWidth <= 0 || geom.drawHeight <= 0) {
            continue;
          }

          ctx.save();
          ctx.globalAlpha = geom.opacity;
          ctx.translate(geom.centerX, geom.centerY);
          if (geom.rotationRad) ctx.rotate(geom.rotationRad);
          ctx.scale(geom.scaleX, geom.scaleY);

          const lw = Math.max(1, Math.round(geom.drawWidth));
          const lh = Math.max(1, Math.round(geom.drawHeight));
          const ovShine = effectiveTransform.shine || layer.transform?.shine;
          if (ovShine?.enabled) {
            if (!_ovShineScratchCv || _ovShineScratchCv.width !== lw || _ovShineScratchCv.height !== lh) {
              _ovShineScratchCv = mk(lw, lh);
              _ovShineScratchCtx = _ovShineScratchCv.getContext('2d');
            }
            const scCtx = _ovShineScratchCtx;
            if (scCtx && _ovShineScratchCv) {
              scCtx.clearRect(0, 0, lw, lh);
              scCtx.save();
              scCtx.translate(lw / 2, lh / 2);
              rt.drawAtTime(scCtx, lw, lh, nowSec, layer.alphaMode || 'auto');
              scCtx.restore();
              applyLayerShineToCanvasCtx(scCtx, lw, lh, currentFrame, totalFrames, ovShine);
              ctx.drawImage(_ovShineScratchCv, -lw / 2, -lh / 2, lw, lh);
            } else {
              rt.drawAtTime(ctx, lw, lh, nowSec, layer.alphaMode || 'auto');
            }
          } else {
            rt.drawAtTime(ctx, lw, lh, nowSec, layer.alphaMode || 'auto');
          }
          ctx.restore();
        }
      };

      (window as any).__drawComposerOverlays = (
        ctx: CanvasRenderingContext2D,
        W: number,
        H: number,
        pass: 'below' | 'above'
      ) => {
        drawComposerOverlaysForPass(ctx, W, H, pass);
      };

      (window as any).__seekComposerOverlays = async (timeSec: number) => {
        const st: ProjectComposerState | undefined = (window as any).__projectComposerState;
        if (!st || !Array.isArray(st.overlays) || st.overlays.length === 0) return;
        for (const layer of st.overlays) {
          if (layer.transform?.visible === false) continue;
          const rt = overlayRuntimes.get(layer.id);
          if (rt && typeof rt.seekToTime === 'function') {
            try {
              await rt.seekToTime(timeSec);
            } catch (_) {}
          }
        }
      };

      (window as any).__ensureComposerPlaybackRunning = () => {
        if (!S || !S.paused) return;
        if (S.vid) {
          try {
            S.paused = false;
            const pp = document.getElementById('pp');
            if (pp) pp.textContent = 'Pause';
            S.go?.();
          } catch (_) {}
        } else {
          S.paused = false;
          const pp = document.getElementById('pp');
          if (pp) pp.textContent = 'Pause';
          try {
            S.go?.();
          } catch (_) {}
        }
      };

      (window as any).__replayComposerMotion = async (fromFrame = 0) => {
        (window as any).__composerAnimStartMs = performance.now();
        (window as any).__composerStaticPausedFrame = fromFrame;
        if (S) {
          if (S.vid) {
            try {
              S.vid.currentTime = fromFrame / Math.max(1, S.fps || 24);
              if (S.paused) {
                S.paused = false;
                const pp = document.getElementById('pp');
                if (pp) pp.textContent = 'Pause';
                S.go?.();
              }
            } catch (_) {}
          } else {
            (window as any).__svgaCurrentFrame = fromFrame;
            (window as any).__currentAnimationStepIdx = fromFrame;
            if (S.paused) {
              S.paused = false;
              const pp = document.getElementById('pp');
              if (pp) pp.textContent = 'Pause';
              try { S.go?.(); } catch (_) {}
            }
            if (window.SVP && typeof window.SVP.stepToFrame === 'function') {
              try {
                (window.SVP as any).currentFrame = fromFrame;
                window.SVP.stepToFrame(fromFrame, true);
              } catch (_) {}
            } else if (typeof S.set === 'function') {
              try {
                await S.set(fromFrame);
              } catch (_) {}
            }
          }
        }
        syncComposerStagePreview(fromFrame);
      };

      // Continuous live preview loop for primary motion, mask motion/visibility AND secondary overlay layers inside #view
      // Throttled automatically when #convert is hidden or paused/static to keep Web & Windows PC ultra-lightweight
      let _lastComposerOverlaySig = '';
      let _composerIdleTimerId: number | null = null;

      function renderComposerStageLoop() {
        _composerIdleTimerId = null;
        const convertVisible =
          !document.hidden &&
          !isStageExportFrozen(window as any) &&
          Boolean(document.getElementById('convert')?.classList.contains('on'));
        const st: ProjectComposerState | undefined = (window as any).__projectComposerState;
        if (convertVisible && st && S) {
          const hasPrimaryMotion = hasAnimatedMotion(st.primaryTransform);
          const hasPrimaryShine = Boolean(st?.primaryTransform?.shine?.enabled && !S.meta);
          const hasMaskMotion = anySlotHasAnimatedMotion(S);
          const hasOverlays = Array.isArray(st.overlays) && st.overlays.length > 0;
          const wmLayersNow: AppliedWatermarkLayer[] = (window as any).__WATERMARK_LAYERS || [];
          const hasWmShine = wmLayersNow.some((ly) => Boolean(ly?.shine?.enabled));
          const hasAssetShine = Boolean(
            S._assetShines && Object.values(S._assetShines).some((sh: any) => sh?.enabled)
          );
          if (hasPrimaryMotion || hasMaskMotion) {
            syncComposerStagePreview();
          }

          // Paint pixel-clipped & distance-feathered Primary Shine highlight on #projectComposerPrimaryShineCanvas in real time (non-VAP)
          paintPrimaryComposerShineOverlay();

          if (hasWmShine) {
            paintStageWatermarkShineCanvases();
          }

          if (hasAssetShine && !S.paused && (S.n || 1) <= 1) {
            if (window.SVP) {
              const { frame: aF } = getActiveComposerPlaybackFrame(36);
              syncSvgaAssetShineTexturesForPlayer(window.SVP, aF);
              try {
                window.SVP._renderer?.drawFrame?.(aF);
              } catch (_) {}
            } else if (S.meta) {
              repaintVapStageNow(S);
            } else if (typeof S._repaintCurrent === 'function') {
              try {
                S._repaintCurrent();
              } catch (_) {}
            }
          }

          if (S && (hasMaskMotion || (hasPrimaryMotion && getEffectiveMaskSlots(S).length > 0))) {
            if (S.meta) {
              if (S.paused) repaintVapStageNow(S);
            } else {
              syncNonVapMaskStageOverlay(S);
            }
          }
          if (hasOverlays) {
            const underlayCv = document.getElementById(
              'projectComposerUnderlayCanvas'
            ) as HTMLCanvasElement | null;
            const overlayCv = document.getElementById(
              'projectComposerOverlayCanvas'
            ) as HTMLCanvasElement | null;

            if (!underlayCv || !overlayCv) {
              syncComposerStagePreview();
            } else {
              const hasAnimatedOverlay = st.overlays.some((ov) => {
                if (!ov || ov.transform?.visible === false) return false;
                const rt = overlayRuntimes.get(ov.id);
                return Boolean(hasAnimatedMotion(ov.transform) || ov.transform?.shine?.enabled || (rt && rt.totalFrames > 1));
              });
              const { frame: activeF } = getActiveComposerPlaybackFrame();
              const shineSig = st.overlays
                .map((ov) =>
                  ov.transform?.shine?.enabled
                    ? `${ov.id}:${ov.transform.shine.preset}:${ov.transform.shine.speed}:${ov.transform.shine.intensity}:${ov.transform.shine.frequency || 'continuous'}:${ov.transform.shine.repeatCount ?? 3}:${ov.transform.shine.angleDeg}:${ov.transform.shine.widthPct}:${ov.transform.shine.edgeSoftnessPct ?? 75}:${ov.transform.shine.edgeTrimPx ?? 0}:${ov.transform.shine.doubleBeam !== false}`
                    : ''
                )
                .join('|');
              const ovSig = `${underlayCv.width}x${underlayCv.height}_${activeF}_${st.overlays.length}_${st.primaryTransform.offsetX}_${st.primaryTransform.offsetY}_${st.primaryTransform.scale}_${st.primaryTransform.rotation}_${shineSig}`;
              const needOverlayDraw =
                Boolean((window as any).__composerStageForceDirty) ||
                hasAnimatedOverlay ||
                !S.paused ||
                ovSig !== _lastComposerOverlaySig;
              if (needOverlayDraw) {
                (window as any).__composerStageForceDirty = false;
                _lastComposerOverlaySig = ovSig;
                const uCtx = underlayCv.getContext('2d');
                if (uCtx) {
                  uCtx.clearRect(0, 0, underlayCv.width, underlayCv.height);
                  drawComposerOverlaysForPass(uCtx, underlayCv.width, underlayCv.height, 'below');
                }
                const oCtx = overlayCv.getContext('2d');
                if (oCtx) {
                  oCtx.clearRect(0, 0, overlayCv.width, overlayCv.height);
                  drawComposerOverlaysForPass(oCtx, overlayCv.width, overlayCv.height, 'above');
                }
              }
              if (!hasPrimaryMotion && !hasPrimaryShine && !hasMaskMotion && !hasAnimatedOverlay && !hasWmShine && !hasAssetShine && S.paused) {
                _composerIdleTimerId = window.setTimeout(renderComposerStageLoop, 220);
                return;
              }
            }
          }
          const hasAnimatedAnyOverlay = hasOverlays
            ? st.overlays.some((ov) => {
                if (!ov || ov.transform?.visible === false) return false;
                const rt = overlayRuntimes.get(ov.id);
                return Boolean(hasAnimatedMotion(ov.transform) || ov.transform?.shine?.enabled || (rt && rt.totalFrames > 1));
              })
            : false;
          const needActiveRaf =
            hasPrimaryMotion ||
            hasPrimaryShine ||
            hasMaskMotion ||
            hasWmShine ||
            (hasAssetShine && !S.paused && (S.n || 1) <= 1) ||
            (hasAnimatedAnyOverlay && !S.paused);
          if (needActiveRaf) {
            requestAnimationFrame(renderComposerStageLoop);
            return;
          }
          if (hasOverlays || hasAssetShine) {
            _composerIdleTimerId = window.setTimeout(renderComposerStageLoop, 260);
            return;
          }
        }
        _composerIdleTimerId = window.setTimeout(renderComposerStageLoop, convertVisible ? 350 : 900);
      }
      (window as any).__wakeComposerStageLoop = () => {
        if (_composerIdleTimerId !== null) {
          window.clearTimeout(_composerIdleTimerId);
          _composerIdleTimerId = null;
          renderComposerStageLoop();
        }
      };
      renderComposerStageLoop();

      // Decode any supported secondary file into a SecondaryOverlayRuntime
      const buildSecondaryOverlayRuntime = async (
        file: File,
        id: string
      ): Promise<SecondaryOverlayRuntime> => {
        const ext = (file.name.split('.').pop() || '').toLowerCase();
        const rawBuf = new Uint8Array(await file.arrayBuffer());

        // 1. Check PAG binary (.pag or PAG magic bytes)
        const pagEng = (window as any).__pagEngine;
        if (ext === 'pag' || (pagEng?.isPagBinary && pagEng.isPagBinary(rawBuf))) {
          const decoded = await decodePagWithLibpagFallback(rawBuf);
          const movie = decoded.svgaMovie || (decoded as any).movie;
          const w = Math.max(1, Math.round(movie.w || 400));
          const h = Math.max(1, Math.round(movie.h || 400));
          const fps = Math.max(1, Math.round(movie.fps || 25));
          const n = Math.max(1, Math.round(movie.n || 1));

          const bmMap: Record<string, ImageBitmap> = {};
          for (const k in movie.im || {}) {
            const d = movie.im[k];
            if (!d || !d.length) continue;
            const mt =
              d[0] === 0x89 && d[1] === 0x50
                ? 'image/png'
                : d[0] === 0xff && d[1] === 0xd8
                ? 'image/jpeg'
                : d[0] === 0x52 && d.length >= 12 && d[8] === 0x57 && d[9] === 0x45
                ? 'image/webp'
                : 'image/png';
            try {
              bmMap[k] = await createImageBitmap(new Blob([d], { type: mt }));
            } catch (_) {}
          }

          const paintMovieSpritesMatteAware = (
            targetCtx: CanvasRenderingContext2D,
            mv: any,
            bmLookup: Record<string, ImageBitmap>,
            mw: number,
            mh: number,
            frameIdx: number,
            offCv: HTMLCanvasElement,
            offCtx: CanvasRenderingContext2D,
            mskCv: HTMLCanvasElement,
            mskCtx: CanvasRenderingContext2D
          ) => {
            const matteKeysSet = new Set<string>();
            const matteSpriteMap = new Map<string, any>();
            for (const sp of mv.sp || []) {
              if (sp?.mk) matteKeysSet.add(String(sp.mk).trim());
            }
            for (const sp of mv.sp || []) {
              const sk = sp?.key ? String(sp.key).trim() : '';
              if (sk && !sp.mk && (sk.endsWith('.matte') || matteKeysSet.has(sk))) {
                matteSpriteMap.set(sk, sp);
              }
            }
            const drawSingle = (c: CanvasRenderingContext2D, spObj: any) => {
              const fr = spObj.fr?.[frameIdx];
              const cleanK = spObj.key ? String(spObj.key).replace(/\.matte$/i, '') : '';
              const b = bmLookup[spObj.key] || (cleanK ? bmLookup[cleanK] : undefined);
              if (!fr || !b || fr.a <= 0.001) return;
              c.globalAlpha = Math.min(1, fr.a);
              c.save();
              if (fr.t) c.transform(...(fr.t as [number, number, number, number, number, number]));
              if (fr.clipPath) {
                try {
                  c.clip(new Path2D(fr.clipPath), 'evenodd');
                } catch (_) {}
              }
              c.drawImage(b, fr.x || 0, fr.y || 0, fr.w || b.width, fr.h || b.height);
              c.restore();
            };
            targetCtx.clearRect(0, 0, mw, mh);
            targetCtx.save();
            for (const s of mv.sp || []) {
              const sk = s?.key ? String(s.key).trim() : '';
              if (sk && !s.mk && (sk.endsWith('.matte') || matteKeysSet.has(sk))) {
                matteSpriteMap.set(sk, s);
                continue;
              }
              if (s?.mk && matteSpriteMap.has(String(s.mk).trim())) {
                const matteSp = matteSpriteMap.get(String(s.mk).trim());
                offCtx.setTransform(1, 0, 0, 1, 0, 0);
                offCtx.clearRect(0, 0, mw, mh);
                drawSingle(offCtx, s);
                mskCtx.setTransform(1, 0, 0, 1, 0, 0);
                mskCtx.clearRect(0, 0, mw, mh);
                drawSingle(mskCtx, matteSp);
                offCtx.save();
                offCtx.globalCompositeOperation = 'destination-in';
                offCtx.drawImage(mskCv, 0, 0);
                offCtx.restore();
                targetCtx.save();
                targetCtx.setTransform(1, 0, 0, 1, 0, 0);
                targetCtx.globalAlpha = 1;
                targetCtx.drawImage(offCv, 0, 0);
                targetCtx.restore();
                continue;
              }
              drawSingle(targetCtx, s);
            }
            targetCtx.restore();
            targetCtx.globalAlpha = 1;
          };

          const scratch = mk(w, h);
          const sCtx = scratch.getContext('2d')!;
          const offCv = mk(w, h);
          const offCtx = offCv.getContext('2d')!;
          const mskCv = mk(w, h);
          const mskCtx = mskCv.getContext('2d')!;
          return {
            id,
            file,
            width: w,
            height: h,
            fps,
            totalFrames: n,
            durationSec: n / fps,
            formatLabel: 'PAG',
            drawAtTime: (ctx, dw, dh, timeSec) => {
              const frameIdx = ((Math.floor(Math.max(0, timeSec) * fps) % n) + n) % n;
              paintMovieSpritesMatteAware(sCtx, movie, bmMap, w, h, frameIdx, offCv, offCtx, mskCv, mskCtx);
              ctx.drawImage(scratch, -dw / 2, -dh / 2, dw, dh);
            },
            dispose: () => {
              Object.values(bmMap).forEach((b) => b.close?.());
            },
          };
        }

        // 2. SVGA 2.x (.svga)
        if (ext === 'svga') {
          const movie = parseMovie(await inf(rawBuf, 'deflate'));
          const w = Math.max(1, Math.round(movie.w || 400));
          const h = Math.max(1, Math.round(movie.h || 400));
          const fps = Math.max(1, Math.round(movie.fps || 25));
          const n = Math.max(
            1,
            movie.n || Math.max(...(movie.sp || []).map((s: any) => s.fr.length), 1)
          );
          const bmMap: Record<string, ImageBitmap> = {};
          for (const k in movie.im || {}) {
            const d = movie.im[k];
            if (!d || !d.length) continue;
            const mt =
              d[0] === 0x89 && d[1] === 0x50
                ? 'image/png'
                : d[0] === 0xff && d[1] === 0xd8
                ? 'image/jpeg'
                : d[0] === 0x52 && d.length >= 12 && d[8] === 0x57 && d[9] === 0x45
                ? 'image/webp'
                : 'image/png';
            try {
              bmMap[k] = await createImageBitmap(new Blob([d], { type: mt }));
            } catch (_) {}
          }
          const matteKeysSet = new Set<string>();
          const matteSpriteMap = new Map<string, any>();
          for (const sp of movie.sp || []) {
            if (sp?.mk) matteKeysSet.add(String(sp.mk).trim());
          }
          for (const sp of movie.sp || []) {
            const sk = sp?.key ? String(sp.key).trim() : '';
            if (sk && !sp.mk && (sk.endsWith('.matte') || matteKeysSet.has(sk))) {
              matteSpriteMap.set(sk, sp);
            }
          }
          const scratch = mk(w, h);
          const sCtx = scratch.getContext('2d')!;
          const offCv = mk(w, h);
          const offCtx = offCv.getContext('2d')!;
          const mskCv = mk(w, h);
          const mskCtx = mskCv.getContext('2d')!;
          const drawSingleSvgaSp = (c: CanvasRenderingContext2D, spObj: any, frameIdx: number) => {
            const fr = spObj.fr?.[frameIdx];
            const cleanK = spObj.key ? String(spObj.key).replace(/\.matte$/i, '') : '';
            const b = bmMap[spObj.key] || (cleanK ? bmMap[cleanK] : undefined);
            if (!fr || !b || fr.a <= 0.001) return;
            c.globalAlpha = Math.min(1, fr.a);
            c.save();
            if (fr.t) c.transform(...(fr.t as [number, number, number, number, number, number]));
            if (fr.clipPath) {
              try {
                c.clip(new Path2D(fr.clipPath), 'evenodd');
              } catch (_) {}
            }
            c.drawImage(b, fr.x || 0, fr.y || 0, fr.w || b.width, fr.h || b.height);
            c.restore();
          };
          return {
            id,
            file,
            width: w,
            height: h,
            fps,
            totalFrames: n,
            durationSec: n / fps,
            formatLabel: 'SVGA',
            parsedMovie: movie,
            drawAtTime: (ctx, dw, dh, timeSec) => {
              const frameIdx = ((Math.floor(Math.max(0, timeSec) * fps) % n) + n) % n;
              sCtx.clearRect(0, 0, w, h);
              sCtx.save();
              for (const s of movie.sp || []) {
                const sk = s?.key ? String(s.key).trim() : '';
                if (sk && !s.mk && (sk.endsWith('.matte') || matteKeysSet.has(sk))) {
                  matteSpriteMap.set(sk, s);
                  continue;
                }
                if (s?.mk && matteSpriteMap.has(String(s.mk).trim())) {
                  const matteSp = matteSpriteMap.get(String(s.mk).trim());
                  offCtx.setTransform(1, 0, 0, 1, 0, 0);
                  offCtx.clearRect(0, 0, w, h);
                  drawSingleSvgaSp(offCtx, s, frameIdx);
                  mskCtx.setTransform(1, 0, 0, 1, 0, 0);
                  mskCtx.clearRect(0, 0, w, h);
                  drawSingleSvgaSp(mskCtx, matteSp, frameIdx);
                  offCtx.save();
                  offCtx.globalCompositeOperation = 'destination-in';
                  offCtx.drawImage(mskCv, 0, 0);
                  offCtx.restore();
                  sCtx.save();
                  sCtx.setTransform(1, 0, 0, 1, 0, 0);
                  sCtx.globalAlpha = 1;
                  sCtx.drawImage(offCv, 0, 0);
                  sCtx.restore();
                  continue;
                }
                drawSingleSvgaSp(sCtx, s, frameIdx);
              }
              sCtx.restore();
              sCtx.globalAlpha = 1;
              ctx.drawImage(scratch, -dw / 2, -dh / 2, dw, dh);
            },
            dispose: () => {
              Object.values(bmMap).forEach((b) => b.close?.());
            },
          };
        }

        // 3. Video / VAP / YYEVA (.mp4, .webm, .mov, .vap, .yyeva)
        if (/^(mp4|mov|webm|vap|yyeva)$/.test(ext)) {
          let videoBytes = rawBuf;
          let zipMeta: any = null;
          if (rawBuf[0] === 0x50 && rawBuf[1] === 0x4b && window.JSZip) {
            const z = await window.JSZip.loadAsync(file);
            const allNames = Object.keys(z.files).filter((n) => !/__MACOSX/.test(n));
            const vidEntry = allNames.find((n) => /\.(mp4|mov|webm|vap|yyeva)$/i.test(n));
            const jsonEntries = allNames.filter((n) => /\.json$/i.test(n));
            for (const jn of jsonEntries) {
              try {
                const jTxt = await z.file(jn).async('string');
                const parsed = JSON.parse(jTxt);
                const zm = metaFromAnyObject(parsed, ext === 'vap' ? 'VAP' : 'YYEVA');
                if (zm) {
                  zipMeta = zm;
                  break;
                }
              } catch (_) {}
            }
            if (vidEntry) {
              const vb = await z.file(vidEntry).async('blob');
              videoBytes = new Uint8Array(await vb.arrayBuffer());
            }
          }
          const ftypPos = bidx(videoBytes, 'ftyp');
          if (ftypPos > 4 && ftypPos < 65536) {
            videoBytes = videoBytes.subarray(ftypPos - 4);
          }
          const mimeType =
            ext === 'webm' ? 'video/webm' : ext === 'mov' ? 'video/quicktime' : 'video/mp4';
          const videoUrl = URL.createObjectURL(new Blob([videoBytes], { type: mimeType }));
          const vid = document.createElement('video');
          vid.src = videoUrl;
          vid.loop = true;
          vid.autoplay = true;
          vid.playsInline = true;
          vid.muted = true;
          await new Promise((ok, no) => {
            vid.onloadedmetadata = ok;
            vid.onerror = () => no(new Error('تعذر قراءة ملف الفيديو الإضافي'));
          });
          vid.play().catch(() => {});

          let detectedMeta = zipMeta || (await readMediaMeta(rawBuf));
          if (!detectedMeta && vid.videoWidth >= 4 && vid.videoHeight >= 4) {
            try {
              await Promise.race([seekVideo(vid, Math.min(0.2, (vid.duration || 1) * 0.25)), sleep(400)]);
              if (vid.readyState >= 2) {
                const tc = mk(vid.videoWidth, vid.videoHeight);
                const tx = tc.getContext('2d', { willReadFrequently: true })!;
                tx.drawImage(vid, 0, 0);
                const idData = tx.getImageData(0, 0, tc.width, tc.height);
                const det = detectAlphaLayoutFromRgbaFrame(idData.data, tc.width, tc.height, ext);
                if (det.layout !== 'n' && det.meta) detectedMeta = det.meta;
              }
              vid.play().catch(() => {});
            } catch (_) {}
          }

          const clampedMeta = detectedMeta
            ? clampMetaToVideoBounds(detectedMeta, vid.videoWidth, vid.videoHeight)
            : null;

          const vw = Math.max(1, vid.videoWidth || 400);
          const vh = Math.max(1, vid.videoHeight || 400);
          const contentW = clampedMeta ? clampedMeta.c[2] : vw;
          const contentH = clampedMeta ? clampedMeta.c[3] : vh;
          const fps = clampedMeta?.fps || 30;
          const dur = Math.max(0.1, Number.isFinite(vid.duration) && vid.duration > 0 ? vid.duration : 3);
          const totalFrames = clampedMeta?.frames || Math.max(1, Math.round(dur * fps));

          const scratch = mk(vw, vh);
          const sCtx = scratch.getContext('2d', { willReadFrequently: true })!;

          return {
            id,
            file,
            width: contentW,
            height: contentH,
            fps,
            totalFrames,
            durationSec: dur,
            formatLabel: clampedMeta?.kind || ext.toUpperCase(),
            seekToTime: async (timeSec: number) => {
              const targetT = dur > 0.05 ? timeSec % dur : 0;
              await seekVideo(vid, targetT);
            },
            pauseMedia: () => {
              const was = !vid.paused;
              try {
                vid.pause();
              } catch (_) {}
              return was;
            },
            resumeMedia: () => {
              try {
                vid.play().catch(() => {});
              } catch (_) {}
            },
            drawAtTime: (ctx, dw, dh, _timeSec, alphaMode = 'auto') => {
              if (vid.readyState < 2) return;
              let activeMeta = clampedMeta;
              if (alphaMode === 'none') {
                activeMeta = null;
              } else if (alphaMode === 'right' || alphaMode === 'left' || alphaMode === 'top' || alphaMode === 'bottom') {
                const sideCode =
                  alphaMode === 'right'
                    ? 'r'
                    : alphaMode === 'left'
                      ? 'l'
                      : alphaMode === 'top'
                        ? 't'
                        : 'b';
                const hw = Math.max(2, Math.floor(vw / 2));
                const hh = Math.max(2, Math.floor(vh / 2));
                const rects =
                  sideCode === 't'
                    ? { c: [0, hh, vw, hh], a: [0, 0, vw, hh] }
                    : sideCode === 'b'
                      ? { c: [0, 0, vw, hh], a: [0, hh, vw, hh] }
                      : sideCode === 'r'
                        ? { c: [0, 0, hw, vh], a: [hw, 0, hw, vh] }
                        : { c: [hw, 0, hw, vh], a: [0, 0, hw, vh] };
                activeMeta = {
                  kind: 'VAP',
                  c: rects.c,
                  a: rects.a,
                  fps,
                  frames: totalFrames,
                  alphaLayout: sideCode,
                };
              }
              if (activeMeta) {
                if (scratch.width !== dw || scratch.height !== dh) {
                  scratch.width = dw;
                  scratch.height = dh;
                }
                sCtx.clearRect(0, 0, dw, dh);
                vapDraw(sCtx, dw, dh, vid, activeMeta);
                ctx.drawImage(scratch, -dw / 2, -dh / 2, dw, dh);
              } else {
                ctx.drawImage(vid, -dw / 2, -dh / 2, dw, dh);
              }
            },
            dispose: () => {
              try {
                vid.pause();
                vid.removeAttribute('src');
                vid.load();
              } catch (_) {}
              URL.revokeObjectURL(videoUrl);
            },
          };
        }

        // 4. Lottie JSON (.json)
        if (ext === 'json') {
          await LIBS.all;
          const data = JSON.parse(await file.text());
          const w = Math.max(1, Math.round(data.w || 400));
          const h = Math.max(1, Math.round(data.h || 400));
          const fps = Math.max(1, Math.round(data.fr || 30));
          const n = Math.max(1, Math.round((data.op || 60) - (data.ip || 0)));
          const holder = document.createElement('div');
          holder.style.cssText = `position:fixed;left:-9999px;top:-9999px;width:${w}px;height:${h}px;pointer-events:none;opacity:0;`;
          document.body.appendChild(holder);
          const lottieAnim = lottie.loadAnimation({
            container: holder,
            renderer: 'canvas',
            loop: true,
            autoplay: true,
            animationData: data,
          });
          return {
            id,
            file,
            width: w,
            height: h,
            fps,
            totalFrames: n,
            durationSec: n / fps,
            formatLabel: 'LOTTIE',
            seekToTime: async (timeSec: number) => {
              const fi = ((Math.floor(Math.max(0, timeSec) * fps) % n) + n) % n;
              lottieAnim.goToAndStop(fi, true);
            },
            drawAtTime: (ctx, dw, dh) => {
              const cv = holder.querySelector('canvas');
              if (cv) {
                ctx.drawImage(cv, -dw / 2, -dh / 2, dw, dh);
              }
            },
            dispose: () => {
              try {
                lottieAnim.destroy();
                holder.remove();
              } catch (_) {}
            },
          };
        }

        // 5. GIF / WebP / APNG / PNG / JPG / SVG / ZIP / DotLottie
        let w = 0,
          h = 0,
          fps = 15;
        let frameBitmaps: ImageBitmap[] = [];
        let frameDurationsMs: number[] = [];

        const isPngSig =
          rawBuf.length > 8 &&
          rawBuf[0] === 0x89 &&
          rawBuf[1] === 0x50 &&
          rawBuf[2] === 0x4e &&
          rawBuf[3] === 0x47;
        const isWebpSig =
          rawBuf.length > 12 &&
          TD.decode(rawBuf.subarray(0, 4)) === 'RIFF' &&
          TD.decode(rawBuf.subarray(8, 12)) === 'WEBP';

        if (isPngSig) {
          try {
            const apngInfo = parseApngInfo(rawBuf);
            if (apngInfo && apngInfo.isApng && apngInfo.numFrames > 1) {
              const decoded = decodeApngFramesRgba(rawBuf);
              w = decoded.width;
              h = decoded.height;
              frameDurationsMs = decoded.delaysMs;
              const avgMs =
                frameDurationsMs.reduce((a, b) => a + b, 0) / Math.max(1, frameDurationsMs.length);
              fps = Math.max(1, Math.min(60, Math.round(1000 / Math.max(10, avgMs))));
              for (const rgba of decoded.frames) {
                const c = mk(w, h);
                const cx = c.getContext('2d')!;
                const idData = new ImageData(
                  new Uint8ClampedArray(rgba.buffer, rgba.byteOffset, rgba.byteLength),
                  w,
                  h
                );
                cx.putImageData(idData, 0, 0);
                frameBitmaps.push(await createImageBitmap(c));
              }
            }
          } catch (_) {}
        }

        if (frameBitmaps.length === 0 && window.ImageDecoder && /^(gif|webp|png|apng)$/.test(ext)) {
          try {
            const mimeType = isPngSig
              ? 'image/png'
              : isWebpSig
              ? 'image/webp'
              : ext === 'gif'
              ? 'image/gif'
              : 'image/png';
            const dec = new window.ImageDecoder({ data: rawBuf.slice().buffer, type: mimeType });
            await dec.tracks.ready;
            const total = dec.tracks.selectedTrack?.frameCount || 1;
            if (total > 1) {
              for (let fi = 0; fi < total; fi++) {
                const r = await dec.decode({ frameIndex: fi });
                if (!w) {
                  w = r.image.displayWidth || r.image.codedWidth;
                  h = r.image.displayHeight || r.image.codedHeight;
                }
                const durMs = r.image.duration ? Math.max(10, r.image.duration / 1000) : 67;
                frameDurationsMs.push(durMs);
                const c = mk(w, h);
                c.getContext('2d')!.drawImage(r.image, 0, 0, w, h);
                r.image.close();
                frameBitmaps.push(await createImageBitmap(c));
              }
              const avgMs =
                frameDurationsMs.reduce((a, b) => a + b, 0) / Math.max(1, frameDurationsMs.length);
              fps = Math.max(1, Math.min(60, Math.round(1000 / Math.max(10, avgMs))));
            }
            dec.close?.();
          } catch (_) {}
        }

        if (frameBitmaps.length === 0 && isWebpSig) {
          try {
            const wInfo = parseAnimatedWebPInfo(rawBuf);
            if (wInfo && wInfo.isAnimated && wInfo.frameCount > 1) {
              const demuxed = demuxAnimatedWebPToSingleFrames(rawBuf);
              w = demuxed.width;
              h = demuxed.height;
              frameDurationsMs = demuxed.durationsMs;
              for (const sf of demuxed.frames) {
                const bm = await createImageBitmap(new Blob([sf], { type: 'image/webp' }));
                frameBitmaps.push(bm);
              }
              const avgMs =
                frameDurationsMs.reduce((a, b) => a + b, 0) / Math.max(1, frameDurationsMs.length);
              fps = Math.max(1, Math.min(60, Math.round(1000 / Math.max(10, avgMs))));
            }
          } catch (_) {}
        }

        if (frameBitmaps.length === 0) {
          const blobUrl = URL.createObjectURL(file);
          try {
            const img = new Image();
            img.src = blobUrl;
            await img.decode();
            w = img.naturalWidth || 400;
            h = img.naturalHeight || 400;
            frameBitmaps = [await createImageBitmap(img)];
            frameDurationsMs = [67];
          } finally {
            URL.revokeObjectURL(blobUrl);
          }
        }

        const n = Math.max(1, frameBitmaps.length);
        const totalDurMs = frameDurationsMs.reduce((a, b) => a + (b || 67), 0) || 1000;

        return {
          id,
          file,
          width: w || 400,
          height: h || 400,
          fps,
          totalFrames: n,
          durationSec: n > 1 ? totalDurMs / 1000 : 1,
          formatLabel: (ext || 'IMG').toUpperCase(),
          drawAtTime: (ctx, dw, dh, timeSec) => {
            if (n === 1) {
              ctx.drawImage(frameBitmaps[0], -dw / 2, -dh / 2, dw, dh);
              return;
            }
            const tMs = ((Math.max(0, timeSec) * 1000) % totalDurMs + totalDurMs) % totalDurMs;
            let acc = 0;
            let idx = 0;
            for (let i = 0; i < n; i++) {
              acc += frameDurationsMs[i] || 67;
              if (tMs < acc) {
                idx = i;
                break;
              }
            }
            const bm = frameBitmaps[idx] || frameBitmaps[0];
            if (bm) {
              ctx.drawImage(bm, -dw / 2, -dh / 2, dw, dh);
            }
          },
          dispose: () => {
            frameBitmaps.forEach((b) => b.close?.());
          },
        };
      };

      const generateOverlayThumbnail = async (
        runtime: SecondaryOverlayRuntime
      ): Promise<string | undefined> => {
        try {
          const maxSide = 120;
          const rw = Math.max(1, runtime.width || 120);
          const rh = Math.max(1, runtime.height || 120);
          const sc = Math.min(1, maxSide / Math.max(rw, rh));
          const tw = Math.max(24, Math.round(rw * sc));
          const th = Math.max(24, Math.round(rh * sc));
          const tc = mk(tw, th);
          const tx = tc.getContext('2d', { willReadFrequently: true });
          if (!tx) return undefined;

          const dur = Math.max(0.05, runtime.durationSec || 1);
          const candidateTimes =
            runtime.totalFrames > 1 ? [0, dur * 0.25, dur * 0.5, dur * 0.1] : [0];

          for (const t of candidateTimes) {
            if (t > 0 && typeof runtime.seekToTime === 'function') {
              try {
                await Promise.race([runtime.seekToTime(t), sleep(250)]);
              } catch (_) {}
            }
            tx.clearRect(0, 0, tw, th);
            tx.save();
            tx.translate(tw / 2, th / 2);
            runtime.drawAtTime(tx, tw, th, t, 'auto');
            tx.restore();

            const px = tx.getImageData(0, 0, tw, th).data;
            let hasVisible = false;
            for (let i = 3; i < px.length; i += 16) {
              if (px[i] > 10) {
                hasVisible = true;
                break;
              }
            }
            if (hasVisible) {
              return tc.toDataURL('image/png');
            }
          }
          return tc.toDataURL('image/png');
        } catch (_) {
          return undefined;
        }
      };

      (window as any).__loadSecondaryOverlayFile = async (
        file: File,
        replaceLayerId?: string,
        opts?: {
          zOrder?: 'above' | 'below';
          fitMode?: 'contain' | 'cover' | 'stretch' | 'original';
          keepActiveTarget?: boolean;
          targetBox?: { centerX?: number; centerY?: number; width: number; height: number } | null;
          replacedAssetKey?: string;
        }
      ): Promise<SecondaryOverlayLayer | null> => {
        try {
          toast(`⏳ جاري تحميل الملف الإضافي: ${file.name}...`);
          const layerId = replaceLayerId || `sec_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
          const runtime = await buildSecondaryOverlayRuntime(file, layerId);
          const thumbDataUrl = await generateOverlayThumbnail(runtime);

          const st: ProjectComposerState =
            (window as any).__projectComposerState || INITIAL_PROJECT_COMPOSER_STATE;
          const existingIdx = st.overlays.findIndex((l) => l.id === replaceLayerId);
          const existingLayer = existingIdx >= 0 ? st.overlays[existingIdx] : null;
          const prevRt = replaceLayerId ? overlayRuntimes.get(replaceLayerId) : undefined;

          const baseW = Math.max(1, (S && S.w) || +($('#w') as HTMLInputElement)?.value || 400);
          const baseH = Math.max(1, (S && S.h) || +($('#h') as HTMLInputElement)?.value || 400);
          const targetW = Math.max(1, +($('#w') as HTMLInputElement)?.value || baseW);
          const targetH = Math.max(1, +($('#h') as HTMLInputElement)?.value || baseH);

          let resolvedFitMode: 'contain' | 'cover' | 'stretch' | 'original' =
            opts?.fitMode ?? (existingLayer ? existingLayer.fitMode : 'contain');
          let resolvedTransform: ProjectLayerTransform = existingLayer
            ? { ...existingLayer.transform }
            : { ...DEFAULT_LAYER_TRANSFORM };

          if ((existingLayer || opts?.targetBox) && !opts?.fitMode) {
            const matched = computeMatchedReplacementTransform({
              oldSourceW: prevRt?.width || existingLayer?.width || baseW,
              oldSourceH: prevRt?.height || existingLayer?.height || baseH,
              oldFitMode: existingLayer?.fitMode || 'contain',
              oldTransform: existingLayer?.transform || DEFAULT_LAYER_TRANSFORM,
              newSourceW: runtime.width,
              newSourceH: runtime.height,
              baseW,
              baseH,
              targetW,
              targetH,
              targetBoxOverride: opts?.targetBox || null,
            });
            resolvedFitMode = matched.fitMode;
            resolvedTransform = matched.transform;
          }

          if (replaceLayerId && overlayRuntimes.has(replaceLayerId)) {
            overlayRuntimes.get(replaceLayerId)?.dispose?.();
          }
          overlayRuntimes.set(layerId, runtime);

          const nextReplacedAssetKey = opts?.replacedAssetKey ?? existingLayer?.replacedAssetKey;
          const newLayerMeta: SecondaryOverlayLayer = {
            id: layerId,
            name: file.name,
            format: runtime.formatLabel,
            width: runtime.width,
            height: runtime.height,
            fps: runtime.fps,
            frames: runtime.totalFrames,
            duration: runtime.durationSec,
            zOrder:
              opts?.zOrder ??
              (existingLayer ? existingLayer.zOrder : 'above'),
            fitMode: resolvedFitMode,
            alphaMode:
              existingLayer ? existingLayer.alphaMode : 'auto',
            transform: resolvedTransform,
            ...(existingLayer?.isVapMask ? { isVapMask: true } : {}),
            ...(existingLayer?.linkedMaskSlotId ? { linkedMaskSlotId: existingLayer.linkedMaskSlotId } : {}),
            ...(existingLayer?.maskTag ? { maskTag: existingLayer.maskTag } : {}),
            ...(nextReplacedAssetKey ? { replacedAssetKey: nextReplacedAssetKey } : {}),
            ...(thumbDataUrl ? { thumbnailDataUrl: thumbDataUrl } : {}),
          };

          const nextOverlays =
            existingIdx >= 0
              ? st.overlays.map((l, idx) => (idx === existingIdx ? newLayerMeta : l))
              : [...st.overlays, newLayerMeta];

          const nextState: ProjectComposerState = {
            ...st,
            activeTargetId: opts?.keepActiveTarget ? st.activeTargetId : layerId,
            overlays: nextOverlays,
          };

          (window as any).__setProjectComposerState(nextState);

          if (newLayerMeta.isVapMask && newLayerMeta.linkedMaskSlotId && S) {
            await (window as any).__convertComposerLayerToVapMask?.(layerId, true);
          }

          toast(`✅ تم ${existingLayer ? 'استبدال' : 'إضافة'} القطعة بنجاح (${runtime.formatLabel} · ${runtime.width}×${runtime.height})`);
          return newLayerMeta;
        } catch (err: any) {
          toast(`❌ تعذر تحميل الملف الثاني: ${err?.message || err}`);
          return null;
        }
      };

      (window as any).__clearAllComposerOverlays = () => {
        for (const rt of overlayRuntimes.values()) {
          try {
            rt.dispose?.();
          } catch (_) {}
        }
        overlayRuntimes.clear();
        (window as any).__setProjectComposerState({
          ...INITIAL_PROJECT_COMPOSER_STATE,
          primaryTransform: { ...DEFAULT_LAYER_TRANSFORM },
          overlays: [],
        });
      };

      (window as any).__restoreComposerStateFromArchive = async (archived: {
        activeTargetId?: string;
        directDragEnabled?: boolean;
        primaryTransform?: ProjectLayerTransform;
        overlays?: Array<{
          layer: SecondaryOverlayLayer;
          file: { name: string; mime: string; bytes: Uint8Array } | null;
        }>;
      }) => {
        for (const rt of overlayRuntimes.values()) {
          try {
            rt.dispose?.();
          } catch (_) {}
        }
        overlayRuntimes.clear();

        const restoredLayers: SecondaryOverlayLayer[] = [];
        for (const item of archived?.overlays || []) {
          if (!item?.layer) continue;
          const layerCopy: SecondaryOverlayLayer = {
            ...item.layer,
            transform: {
              ...DEFAULT_LAYER_TRANSFORM,
              ...(item.layer.transform || {}),
            },
          };
          if (item.file && item.file.bytes && item.file.bytes.length > 0) {
            const ovFile = new File(
              [item.file.bytes.slice().buffer],
              item.file.name || layerCopy.name || 'layer.bin',
              { type: item.file.mime || '' }
            );
            try {
              const rt = await buildSecondaryOverlayRuntime(ovFile, layerCopy.id);
              overlayRuntimes.set(layerCopy.id, rt);
              if (!layerCopy.thumbnailDataUrl) {
                const thumb = await generateOverlayThumbnail(rt);
                if (thumb) layerCopy.thumbnailDataUrl = thumb;
              }
            } catch (err) {
              console.warn('Could not rebuild overlay runtime on restore:', layerCopy.name, err);
            }
          }
          restoredLayers.push(layerCopy);
        }

        if (S) {
          S._lastSyncedComposerProps = {};
        }

        const nextState: ProjectComposerState = {
          activeTargetId: archived?.activeTargetId || 'primary',
          directDragEnabled:
            archived?.directDragEnabled !== undefined ? Boolean(archived.directDragEnabled) : true,
          primaryTransform: {
            ...DEFAULT_LAYER_TRANSFORM,
            ...(archived?.primaryTransform || {}),
          },
          overlays: restoredLayers,
        };
        (window as any).__setProjectComposerState(nextState);
      };

      (window as any).__removeSecondaryOverlayFile = (layerId: string) => {
        const stBefore: ProjectComposerState =
          (window as any).__projectComposerState || INITIAL_PROJECT_COMPOSER_STATE;
        const removedLayer = stBefore.overlays.find((l) => l.id === layerId);
        if (removedLayer?.linkedMaskSlotId) {
          (window as any).__deleteVapMaskSlot?.(removedLayer.linkedMaskSlotId);
        }

        const rt = overlayRuntimes.get(layerId);
        if (rt) {
          rt.dispose?.();
          overlayRuntimes.delete(layerId);
        }
        const st: ProjectComposerState =
          (window as any).__projectComposerState || INITIAL_PROJECT_COMPOSER_STATE;
        const remaining = st.overlays.filter((l) => l.id !== layerId);
        const nextActive =
          st.activeTargetId === layerId
            ? remaining.length > 0
              ? remaining[remaining.length - 1].id
              : 'primary'
            : st.activeTargetId;
        (window as any).__setProjectComposerState({
          ...st,
          activeTargetId: nextActive,
          overlays: remaining,
        });
        toast('🗑️ تم حذف الملف الإضافي من المشروع');
      };

      // Direct mouse / touch drag & corner resize inside #view for BOTH VAP masks and Composer layers
      const viewStageEl = document.getElementById('view');
      if (viewStageEl) {
        let dragActive = false;
        let dragMoved = false;
        let dragMode: 'move' | 'scale' = 'move';
        let startClientX = 0;
        let startClientY = 0;
        let startOffsetX = 0;
        let startOffsetY = 0;
        let startScale = 100;
        let startDistFromCenter = 1;

        let maskDrag: {
          srcId: string;
          mode: 'move' | 'resize';
          startClientX: number;
          startClientY: number;
          startFrame: [number, number, number, number];
        } | null = null;

        const clientToStageXY = (clientX: number, clientY: number) => {
          const baseW = Math.max(1, (S && S.w) || +($('#w') as HTMLInputElement)?.value || 300);
          const baseH = Math.max(1, (S && S.h) || +($('#h') as HTMLInputElement)?.value || 300);
          const rect = viewStageEl.getBoundingClientRect();
          const contentLeft = rect.left + (viewStageEl.clientLeft || 0);
          const contentTop = rect.top + (viewStageEl.clientTop || 0);
          const contentW = Math.max(1, viewStageEl.clientWidth || rect.width);
          const contentH = Math.max(1, viewStageEl.clientHeight || rect.height);
          const stageX = ((clientX - contentLeft) / contentW) * baseW;
          const stageY = ((clientY - contentTop) / contentH) * baseH;
          return { stageX, stageY, baseW, baseH, rect, contentW, contentH };
        };

        const getLiveMaskSlotsForHitTest = (source: any) => {
          const slots = source ? getEffectiveMaskSlots(source) : [];
          if (!slots.length || !source?.meta) return slots;
          const fps = Math.max(1, source.meta.fps || source.fps || 30);
          const totalFrames = Math.max(1, source.meta.frames || source.n || 1);
          const curTime = Number(source.vid?.currentTime) || 0;
          const curFrameIdx = Math.max(0, Math.min(totalFrames - 1, Math.floor((curTime + 0.0005) * fps)));
          const placements = resolveEffectivePlacementsForSource(source, source.meta, curFrameIdx);
          return slots.map((sl) => {
            const pl = placements.find((p) => String(p.srcId) === String(sl.srcId));
            return pl && Array.isArray(pl.frame) ? { ...sl, defaultFrame: pl.frame } : sl;
          });
        };

        const getHitTestableEmbeddedFramesAsSlots = (source: any) => {
          const dfs: VapDetectedEmbeddedFrame[] = source?._detectedEmbeddedFrames || [];
          const ovs: Record<string, VapEmbeddedFrameOverride> = source?._embeddedFrameOverrides || {};
          return dfs
            .filter((df) => df.isIsolatedFrame && !ovs[df.id]?.hidden)
            .map((df, i) => {
              const ov = ovs[df.id];
              const box = resolveEmbeddedFrameTargetBox(df.frame, ov);
              return {
                srcId: df.id,
                srcTag: df.labelAr,
                srcType: 'img' as const,
                w: box[2],
                h: box[3],
                defaultFrame: box,
                z: -10 - i,
                isEmbeddedVideoFrame: true,
              };
            });
        };

        // 1. Mouse Wheel Scale (for VAP mask or embedded frame if hovered & selected, else Composer active target)
        viewStageEl.addEventListener(
          'wheel',
          (e: WheelEvent) => {
            const st: ProjectComposerState | undefined = (window as any).__projectComposerState;
            const panelOpen = Boolean((window as any).__projectComposerPanelOpen);
            const slots = getLiveMaskSlotsForHitTest(S);
            const frameSlots = S ? getHitTestableEmbeddedFramesAsSlots(S) : [];
            const combinedSlots = [...frameSlots, ...slots];
            const guidesOn = Boolean((window as any).__vapShowMaskGuides);
            const { stageX, stageY, baseW, baseH } = clientToStageXY(e.clientX, e.clientY);

            if (combinedSlots.length > 0 && guidesOn) {
              const hit = hitTestMaskSlotsOnStage(combinedSlots as any, stageX, stageY, {
                selectedSrcId: (window as any).__selectedVapMaskId || null,
                handleRadius: Math.max(18, Math.round(baseW * 0.045)),
              });
              if (hit) {
                e.preventDefault();
                const targetSlot: any = combinedSlots.find((s) => String(s.srcId) === String(hit.srcId));
                if (targetSlot) {
                  const f = targetSlot.defaultFrame || [0, 0, targetSlot.w, targetSlot.h];
                  const factor = e.deltaY < 0 ? 1.06 : 0.94;
                  const nw = Math.max(16, Math.min(baseW, Math.round(f[2] * factor)));
                  const nh = Math.max(16, Math.min(baseH, Math.round(f[3] * factor)));
                  const nx = Math.max(0, Math.min(baseW - nw, Math.round(f[0] + (f[2] - nw) / 2)));
                  const ny = Math.max(0, Math.min(baseH - nh, Math.round(f[1] + (f[3] - nh) / 2)));
                  (window as any).__selectedVapMaskId = targetSlot.srcId;
                  if (targetSlot.isEmbeddedVideoFrame) {
                    (window as any).__updateVapEmbeddedFrameBox(targetSlot.srcId, [nx, ny, nw, nh]);
                  } else {
                    (window as any).__updateVapMaskFrame(targetSlot.srcId, [nx, ny, nw, nh]);
                  }
                  return;
                }
              }
            }

            if (!st || !st.directDragEnabled) return;
            if (!panelOpen && !hasActiveComposerModifications(st)) return;

            e.preventDefault();

            const activeTransform =
              st.activeTargetId === 'primary'
                ? st.primaryTransform
                : st.overlays.find((l) => l.id === st.activeTargetId)?.transform ||
                  st.primaryTransform;

            const curScale = activeTransform.scale || 100;
            const delta = e.deltaY < 0 ? 5 : -5;
            const nextScale = Math.max(5, Math.min(500, Math.round(curScale + delta)));

            if (st.activeTargetId === 'primary') {
              (window as any).__setProjectComposerState({
                ...st,
                primaryTransform: clampTransformValues(
                  { ...st.primaryTransform, scale: nextScale },
                  baseW,
                  baseH
                ),
              });
            } else {
              (window as any).__setProjectComposerState({
                ...st,
                overlays: st.overlays.map((l) =>
                  l.id === st.activeTargetId
                    ? {
                        ...l,
                        transform: clampTransformValues(
                          { ...l.transform, scale: nextScale },
                          baseW,
                          baseH
                        ),
                      }
                    : l
                ),
              });
            }
          },
          { passive: false }
        );

        // 2. Direct Pointer Down (hits VAP mask or embedded frame first when guides/selection active, otherwise Composer active target)
        viewStageEl.addEventListener('pointerdown', (e: PointerEvent) => {
          if (e.button !== 0) return;

          const slots = getLiveMaskSlotsForHitTest(S);
          const frameSlots = S ? getHitTestableEmbeddedFramesAsSlots(S) : [];
          const combinedSlots = [...frameSlots, ...slots];
          const guidesOn = Boolean((window as any).__vapShowMaskGuides);
          const selectedMaskId = (window as any).__selectedVapMaskId || null;
          if (combinedSlots.length > 0 && (guidesOn || selectedMaskId)) {
            const { stageX, stageY, baseW } = clientToStageXY(e.clientX, e.clientY);
            const hit = hitTestMaskSlotsOnStage(combinedSlots as any, stageX, stageY, {
              selectedSrcId: selectedMaskId,
              handleRadius: Math.max(18, Math.round(baseW * 0.045)),
            });
            if (hit) {
              const slot: any = combinedSlots.find((s) => String(s.srcId) === String(hit.srcId));
              if (slot) {
                const startFrame = [...(slot.defaultFrame || [0, 0, slot.w, slot.h])] as [number, number, number, number];
                (window as any).__selectedVapMaskId = slot.srcId;
                maskDrag = {
                  srcId: slot.srcId,
                  mode: hit.mode,
                  startClientX: e.clientX,
                  startClientY: e.clientY,
                  startFrame,
                };
                dragMoved = false;
                try {
                  viewStageEl.setPointerCapture(e.pointerId);
                } catch (_) {}
                repaintVapStageNow(S);
                emitVapMasksChange(S);
                return;
              }
            }
          }

          const st: ProjectComposerState | undefined = (window as any).__projectComposerState;
          const panelOpen = Boolean((window as any).__projectComposerPanelOpen);
          if (!st || !st.directDragEnabled) return;
          if (!panelOpen && !hasActiveComposerModifications(st)) return;

          const activeTransform =
            st.activeTargetId === 'primary'
              ? st.primaryTransform
              : st.overlays.find((l) => l.id === st.activeTargetId)?.transform ||
                st.primaryTransform;

          dragActive = true;
          dragMoved = false;
          dragMode = e.shiftKey ? 'scale' : 'move';
          startClientX = e.clientX;
          startClientY = e.clientY;
          startOffsetX = activeTransform.offsetX || 0;
          startOffsetY = activeTransform.offsetY || 0;
          startScale = activeTransform.scale || 100;

          const rect = viewStageEl.getBoundingClientRect();
          const centerX = rect.left + rect.width / 2;
          const centerY = rect.top + rect.height / 2;
          startDistFromCenter = Math.hypot(e.clientX - centerX, e.clientY - centerY) || 1;

          try {
            viewStageEl.setPointerCapture(e.pointerId);
          } catch (_) {}
        });

        // 3. Pointer Move (mask or embedded frame drag/resize, hover cursor feedback, or Composer move/scale)
        viewStageEl.addEventListener('pointermove', (e: PointerEvent) => {
          if (maskDrag && S) {
            const dxScreen = e.clientX - maskDrag.startClientX;
            const dyScreen = e.clientY - maskDrag.startClientY;
            if (Math.abs(dxScreen) > 2 || Math.abs(dyScreen) > 2) {
              dragMoved = true;
              (window as any).__composerStageJustDragged = true;
            }
            const baseW = Math.max(1, (S && S.w) || +($('#w') as HTMLInputElement)?.value || 300);
            const baseH = Math.max(1, (S && S.h) || +($('#h') as HTMLInputElement)?.value || 300);
            const rect = viewStageEl.getBoundingClientRect();
            const contentW = Math.max(1, viewStageEl.clientWidth || rect.width);
            const contentH = Math.max(1, viewStageEl.clientHeight || rect.height);
            const dxStage = (dxScreen / contentW) * baseW;
            const dyStage = (dyScreen / contentH) * baseH;

            const nextFrame = computeDraggedOrResizedMaskFrame(
              maskDrag.startFrame,
              maskDrag.mode,
              dxStage,
              dyStage,
              baseW,
              baseH,
              e.shiftKey
            );

            if (String(maskDrag.srcId).startsWith('vap_frame_')) {
              (window as any).__updateVapEmbeddedFrameBox(maskDrag.srcId, nextFrame);
              return;
            }

            S._slotGeometryOverrides = S._slotGeometryOverrides || {};
            S._slotGeometryOverrides[maskDrag.srcId] = {
              ...(S._slotGeometryOverrides[maskDrag.srcId] || {}),
              w: nextFrame[2],
              h: nextFrame[3],
              defaultFrame: nextFrame,
              hasCustomFrame: true,
            };
            S._hasMaskEdits = true;
            repaintVapStageNow(S);

            // Live numeric badge update without re-rendering DOM mid-drag
            const dimsEl = document.querySelector(`[data-vap-dims-label="${maskDrag.srcId}"]`);
            if (dimsEl) {
              const slotsNow = getEffectiveMaskSlots(S);
              const sl = slotsNow.find((s) => String(s.srcId) === String(maskDrag!.srcId));
              dimsEl.textContent = `${sl?.isTextSlot ? 'اسم' : 'صورة'} · ${nextFrame[2]}×${nextFrame[3]} · (${nextFrame[0]},${nextFrame[1]})`;
            }
            return;
          }

          if (!dragActive) {
            // Update hover cursor over VAP masks or embedded video frames
            const slots = getLiveMaskSlotsForHitTest(S);
            const frameSlots = S ? getHitTestableEmbeddedFramesAsSlots(S) : [];
            const combinedSlots = [...frameSlots, ...slots];
            const guidesOn = Boolean((window as any).__vapShowMaskGuides);
            if (combinedSlots.length > 0 && guidesOn) {
              const { stageX, stageY, baseW } = clientToStageXY(e.clientX, e.clientY);
              const hit = hitTestMaskSlotsOnStage(combinedSlots as any, stageX, stageY, {
                selectedSrcId: (window as any).__selectedVapMaskId || null,
                handleRadius: Math.max(18, Math.round(baseW * 0.045)),
              });
              if (hit) {
                viewStageEl.style.cursor = hit.mode === 'resize' ? 'nwse-resize' : 'grab';
                return;
              }
            }
            viewStageEl.style.cursor = '';
            return;
          }

          const st: ProjectComposerState | undefined = (window as any).__projectComposerState;
          if (!st) return;

          const dxScreen = e.clientX - startClientX;
          const dyScreen = e.clientY - startClientY;
          if (Math.abs(dxScreen) > 3 || Math.abs(dyScreen) > 3) {
            dragMoved = true;
            (window as any).__composerStageJustDragged = true;
          }
          if (!dragMoved) return;

          const baseW = Math.max(1, (S && S.w) || +($('#w') as HTMLInputElement)?.value || 750);
          const baseH = Math.max(1, (S && S.h) || +($('#h') as HTMLInputElement)?.value || 1334);
          const rect = viewStageEl.getBoundingClientRect();

          if (dragMode === 'scale') {
            const centerX = rect.left + rect.width / 2;
            const centerY = rect.top + rect.height / 2;
            const currentDist = Math.hypot(e.clientX - centerX, e.clientY - centerY);
            const scaleRatio = currentDist / Math.max(10, startDistFromCenter);
            const nextScale = Math.max(5, Math.min(500, Math.round(startScale * scaleRatio)));

            if (st.activeTargetId === 'primary') {
              (window as any).__setProjectComposerState({
                ...st,
                primaryTransform: clampTransformValues(
                  { ...st.primaryTransform, scale: nextScale },
                  baseW,
                  baseH
                ),
              });
            } else {
              (window as any).__setProjectComposerState({
                ...st,
                overlays: st.overlays.map((l) =>
                  l.id === st.activeTargetId
                    ? {
                        ...l,
                        transform: clampTransformValues(
                          { ...l.transform, scale: nextScale },
                          baseW,
                          baseH
                        ),
                      }
                    : l
                ),
              });
            }
          } else {
            const ratioX = baseW / Math.max(1, rect.width);
            const ratioY = baseH / Math.max(1, rect.height);

            const nextOffsetX = Math.round(startOffsetX + dxScreen * ratioX);
            const nextOffsetY = Math.round(startOffsetY + dyScreen * ratioY);

            if (st.activeTargetId === 'primary') {
              (window as any).__setProjectComposerState({
                ...st,
                primaryTransform: clampTransformValues(
                  {
                    ...st.primaryTransform,
                    offsetX: nextOffsetX,
                    offsetY: nextOffsetY,
                  },
                  baseW,
                  baseH
                ),
              });
            } else {
              (window as any).__setProjectComposerState({
                ...st,
                overlays: st.overlays.map((l) =>
                  l.id === st.activeTargetId
                    ? {
                        ...l,
                        transform: clampTransformValues(
                          {
                            ...l.transform,
                            offsetX: nextOffsetX,
                            offsetY: nextOffsetY,
                          },
                          baseW,
                          baseH
                        ),
                      }
                    : l
                ),
              });
            }
          }
        });

        const endPointerDrag = (e: PointerEvent) => {
          if (maskDrag) {
            const finishedId = maskDrag.srcId;
            maskDrag = null;
            try {
              viewStageEl.releasePointerCapture(e.pointerId);
            } catch (_) {}
            if (S) {
              setupVapDynamicMasksUI(S, S.vid || null, S.meta || null);
              repaintVapStageNow(S);
              emitVapMasksChange(S);
            }
            if (dragMoved) {
              setTimeout(() => {
                (window as any).__composerStageJustDragged = false;
              }, 140);
            }
            void finishedId;
            return;
          }

          if (!dragActive) return;
          dragActive = false;
          try {
            viewStageEl.releasePointerCapture(e.pointerId);
          } catch (_) {}
          if (dragMoved) {
            setTimeout(() => {
              (window as any).__composerStageJustDragged = false;
            }, 140);
          }
        };

        viewStageEl.addEventListener('pointerup', endPointerDrag);
        viewStageEl.addEventListener('pointercancel', endPointerDrag);
      }
    })();

    window.MotionTools = {
      readMediaMeta,
      packageVideo,
      boxes,
      saveProject,
      restoreProject,
      encodeMP4,
      load,
      getCurrentFile: () => cur || (window as any).__currentMotionFile || null,
      version: '12.0-fixed',
    };
    (window as any).__getCurrentFile = () => cur || (window as any).__currentMotionFile || null;
  })();
}
