import * as jszipNs from 'jszip';
import {
  base64,
  decodeApngFramesRgba,
  decodeGifFramesRgba,
  demuxAnimatedWebPToSingleFrames,
  encodeAnimatedApngAsync,
  encodeLosslessWebPFrame,
  even,
  lotJson,
  muxAnimatedWebPFrames,
  pako,
  parseAnimatedWebPInfo,
  parseApngInfo,
  parseGifInfoFast,
  parseMovie,
  parseSvgaParamsFast,
  readMeta,
  SvgaMovie,
  UPNG,
  VapYyevaMeta,
} from './codecs';
import {
  detectFormatFromHeaderBytes,
  FileFormatDetectionResult,
} from './fileFormatDetector';
import { clampExportFps, normalizeEvenDimensions } from './formatConversionRouter';
import {
  compressSvga2BinaryAsync,
  computeSvgaSpriteCompressionTarget,
  quantizeAndEncodePng8Dithered,
  resampleRgbaPremultiplied,
} from './svgaImageCompressor';
import {
  decodeAudioEntityRaw,
  encodeFrameSequenceToOfficialSvga2,
  encodeOfficialSvga2MoviePayload,
  ensureMp3Id3Header,
  isLikelyAudioBytes,
  isValidSvgaImageBytes,
  OfficialSvgaSpriteScale,
} from './svgaOfficialCodec';
import {
  encodeAudioBufferToMp3Bytes,
  extractAudioFromVideoFile,
  extractAudioTrackFromMp4,
  sanitizeMp4ContainerBytes,
  sliceAudioBuffer,
} from './mp4AudioExtractor';
import {
  decodePagWithLibpagFallback,
  encodePagFileBinary,
  probePagMetadataFast,
  renderSvgaMovieToWebpFrames,
} from './pagEngine';
import {
  encodeAnimatedGifRgbaAsync,
  packageMp4WithVapYyevaMeta,
  parseSvga1ZipToMovie,
} from './svgaUniversalFormats';
import {
  buildAudioEncoderCandidates,
  buildDeterministicVideoChunkTiming,
  computeAudioChunkSampleOffset,
  getOptimalAudioFrameSize,
  interleaveTimestampedMediaChunks,
  normalizeMonotonicAudioChunkTimings,
  resampleChannelFloat32,
} from './giftStudioUtils';
import { buildVapDynamicMetadataJson, planVapMaskAtlasLayout } from './vapDynamicMaskPacking';
import {
  clampMetaToVideoBounds,
  detectAlphaLayoutFromRgbaFrame,
  inferAlphaSideFromRects,
} from './vapYyevaDetection';

const JSZip: any = (jszipNs as any).default || jszipNs;
const TD = new TextDecoder('utf-8', { fatal: false });
const BATCH_YIELD_MS = 10;

async function yieldToMain(): Promise<void> {
  if (typeof window !== 'undefined' && typeof (window as any).scheduler?.yield === 'function') {
    try {
      await (window as any).scheduler.yield();
      return;
    } catch {}
  }
  await new Promise<void>((r) => setTimeout(r, 0));
}

// ─── Limits & Quota Constants (Unlimited file size & decode capacity) ────────
export const MAX_BATCH_FILES = 10000;
export const MAX_SINGLE_FILE_BYTES = Number.POSITIVE_INFINITY;
export const MAX_TOTAL_INPUT_BYTES = Number.POSITIVE_INFINITY;
export const MAX_TOTAL_OUTPUT_BYTES = Number.POSITIVE_INFINITY;
export const MAX_ESTIMATED_DECODE_MEMORY_BYTES = Number.POSITIVE_INFINITY;

export type BatchSourceFormat =
  | 'svga'
  | 'lottie'
  | 'dotlottie'
  | 'pag'
  | 'webp'
  | 'gif'
  | 'apng'
  | 'zip'
  | 'mp4'
  | 'mov'
  | 'webm'
  | 'vap'
  | 'yyeva'
  | 'dual';

export type BatchOutputFormat =
  | 'orig'
  | 'webp'
  | 'gif'
  | 'apng'
  | 'mp4'
  | 'mov'
  | 'webm'
  | 'vap'
  | 'yyeva'
  | 'dual'
  | 'svga'
  | 'pag'
  | 'lottie'
  | 'dotlottie'
  | 'zip';

export type BatchContentFit = 'stretch' | 'contain' | 'cover' | 'fitHeight' | 'fitWidth';
export type BatchMirrorMode = 'none' | 'horizontal' | 'vertical';
export type BatchAlphaLayout =
  | 'auto'
  | 'none'
  | 'alpha-right'
  | 'alpha-left'
  | 'alpha-top'
  | 'alpha-bottom';

export type BatchVariantStatus =
  | 'pending'
  | 'processing'
  | 'done'
  | 'failed'
  | 'cancelled'
  | 'confirm_deduction';

export interface BatchSourceMeta {
  format: BatchSourceFormat;
  correctedFromExtension?: string | null;
  width: number;
  height: number;
  rawVideoWidth?: number;
  rawVideoHeight?: number;
  vapMeta?: VapYyevaMeta | null;
  durationSec: number;
  fps: number;
  frameCount: number;
  sizeBytes: number;
  hasAudio: boolean;
  hasAlpha: boolean;
  isDualChannelCandidate: boolean;
  detectedLayout?: BatchAlphaLayout;
  estimatedDecodeBytes: number;
  thumbnailUrl?: string;
}

export interface BatchVariantConfig {
  targetFormat: BatchOutputFormat;
  width: number;
  height: number;
  customWidth?: number | null;
  customHeight?: number | null;
  lockAspect: boolean;
  contentFit: BatchContentFit;
  contentScale: number; // percentage 10..200
  fpsMode: 'original' | 'custom';
  customFps: number;
  trimEnabled: boolean;
  trimStartSec: number;
  trimEndSec: number;
  mirrorMode: BatchMirrorMode;
  alphaLayout: BatchAlphaLayout;
  dualContentWidth: number;
  dualContentHeight: number;
  backgroundColor: string;
  keepAudio: boolean;
  quality: number; // 1..100
}

export interface BatchOutputResult {
  blob: Blob;
  url: string;
  fileName: string;
  format: BatchOutputFormat;
  width: number;
  height: number;
  fps: number;
  durationSec: number;
  sizeBytes: number;
  hasAudio: boolean;
  actualExt: string;
}

export interface BatchOutputVariant {
  id: string;
  sourceId: string;
  variantIndex: number; // 1-based index within same format per source
  outputFileName: string;
  config: BatchVariantConfig;
  status: BatchVariantStatus;
  progressPct: number;
  errorMessage?: string;
  result?: BatchOutputResult;
  quotaCharged?: boolean;
  createdAt: number;
}

export interface BatchSourceItem {
  id: string;
  index: number;
  file: File;
  fileName: string;
  meta: BatchSourceMeta;
  variants: BatchOutputVariant[];
}

export interface BatchFormatOptionInfo {
  key: BatchOutputFormat;
  label: string;
  labelAr: string;
  ext: string;
  badgeColor: string;
  badgeBg: string;
  supportsAlpha: boolean;
  supportsAudio: boolean;
  isOpaque: boolean;
}

export const BATCH_OUTPUT_FORMATS: BatchFormatOptionInfo[] = [
  {
    key: 'orig',
    label: 'Keep Original',
    labelAr: 'نفس الصيغة الأصلية',
    ext: 'orig',
    badgeColor: '#38bdf8',
    badgeBg: 'rgba(56, 189, 248, 0.16)',
    supportsAlpha: true,
    supportsAudio: true,
    isOpaque: false,
  },
  {
    key: 'webp',
    label: 'WebP',
    labelAr: 'WebP متحرك',
    ext: 'webp',
    badgeColor: '#34d399',
    badgeBg: 'rgba(16, 185, 129, 0.16)',
    supportsAlpha: true,
    supportsAudio: false,
    isOpaque: false,
  },
  {
    key: 'gif',
    label: 'GIF',
    labelAr: 'GIF متحرك',
    ext: 'gif',
    badgeColor: '#fbbf24',
    badgeBg: 'rgba(245, 158, 11, 0.16)',
    supportsAlpha: true,
    supportsAudio: false,
    isOpaque: false,
  },
  {
    key: 'apng',
    label: 'APNG',
    labelAr: 'APNG متحرك',
    ext: 'apng',
    badgeColor: '#38bdf8',
    badgeBg: 'rgba(56, 189, 248, 0.16)',
    supportsAlpha: true,
    supportsAudio: false,
    isOpaque: false,
  },
  {
    key: 'svga',
    label: 'SVGA 2.0',
    labelAr: 'SVGA 2.0 (القياسية .svga)',
    ext: 'svga',
    badgeColor: '#c084fc',
    badgeBg: 'rgba(168, 85, 247, 0.16)',
    supportsAlpha: true,
    supportsAudio: true,
    isOpaque: false,
  },
  {
    key: 'mp4',
    label: 'MP4',
    labelAr: 'فيديو MP4',
    ext: 'mp4',
    badgeColor: '#60a5fa',
    badgeBg: 'rgba(59, 130, 246, 0.16)',
    supportsAlpha: false,
    supportsAudio: true,
    isOpaque: true,
  },
  {
    key: 'mov',
    label: 'MOV',
    labelAr: 'فيديو MOV',
    ext: 'mov',
    badgeColor: '#818cf8',
    badgeBg: 'rgba(99, 102, 241, 0.16)',
    supportsAlpha: false,
    supportsAudio: true,
    isOpaque: true,
  },
  {
    key: 'webm',
    label: 'WebM',
    labelAr: 'WebM شفاف',
    ext: 'webm',
    badgeColor: '#2dd4bf',
    badgeBg: 'rgba(45, 212, 191, 0.16)',
    supportsAlpha: true,
    supportsAudio: true,
    isOpaque: false,
  },
  {
    key: 'vap',
    label: 'VAP',
    labelAr: 'VAP MP4',
    ext: 'mp4',
    badgeColor: '#f472b6',
    badgeBg: 'rgba(236, 72, 153, 0.16)',
    supportsAlpha: true,
    supportsAudio: true,
    isOpaque: false,
  },
  {
    key: 'yyeva',
    label: 'YYEVA',
    labelAr: 'YYEVA MP4',
    ext: 'mp4',
    badgeColor: '#fb7185',
    badgeBg: 'rgba(244, 63, 94, 0.16)',
    supportsAlpha: true,
    supportsAudio: true,
    isOpaque: false,
  },
  {
    key: 'dual',
    label: 'Dual Alpha MP4',
    labelAr: 'ثنائي القناة MP4',
    ext: 'mp4',
    badgeColor: '#a78bfa',
    badgeBg: 'rgba(139, 92, 246, 0.16)',
    supportsAlpha: true,
    supportsAudio: true,
    isOpaque: false,
  },
  {
    key: 'lottie',
    label: 'Lottie JSON',
    labelAr: 'Lottie JSON',
    ext: 'json',
    badgeColor: '#a3e635',
    badgeBg: 'rgba(132, 204, 22, 0.16)',
    supportsAlpha: true,
    supportsAudio: false,
    isOpaque: false,
  },
  {
    key: 'dotlottie',
    label: 'DotLottie',
    labelAr: 'DotLottie',
    ext: 'lottie',
    badgeColor: '#4ade80',
    badgeBg: 'rgba(74, 222, 128, 0.16)',
    supportsAlpha: true,
    supportsAudio: false,
    isOpaque: false,
  },
  {
    key: 'pag',
    label: 'PAG',
    labelAr: 'PAG',
    ext: 'pag',
    badgeColor: '#f97316',
    badgeBg: 'rgba(249, 115, 22, 0.16)',
    supportsAlpha: true,
    supportsAudio: true,
    isOpaque: false,
  },
  {
    key: 'zip',
    label: 'PNG ZIP',
    labelAr: 'تسلسل صور ZIP',
    ext: 'zip',
    badgeColor: '#94a3b8',
    badgeBg: 'rgba(148, 163, 184, 0.16)',
    supportsAlpha: true,
    supportsAudio: false,
    isOpaque: false,
  },
];

export const BATCH_FORMAT_INFO_MAP: Record<BatchOutputFormat, BatchFormatOptionInfo> =
  Object.fromEntries(BATCH_OUTPUT_FORMATS.map((f) => [f.key, f])) as Record<
    BatchOutputFormat,
    BatchFormatOptionInfo
  >;

export const ALL_BATCH_OUTPUT_KEYS: BatchOutputFormat[] = BATCH_OUTPUT_FORMATS.map((f) => f.key);

export function resolveEffectiveOutputFormat(
  targetFormat: BatchOutputFormat,
  sourceFormat: BatchSourceFormat
): Exclude<BatchOutputFormat, 'orig'> {
  if (targetFormat !== 'orig') return targetFormat;
  return sourceFormat as Exclude<BatchOutputFormat, 'orig'>;
}

// ─── Format Compatibility Matrix ────────────────────────────────────────────
export function getSupportedOutputFormats(sourceFormat: BatchSourceFormat): BatchOutputFormat[] {
  switch (sourceFormat) {
    case 'pag':
      // Spec: "PAG → PAG" not offered directly (Keep Original 'orig' remains available)
      return ALL_BATCH_OUTPUT_KEYS.filter((f) => f !== 'pag');
    case 'zip':
      // Spec: "PNG ZIP → ZIP" not offered directly (Keep Original 'orig' remains available)
      return ALL_BATCH_OUTPUT_KEYS.filter((f) => f !== 'zip');
    default:
      // Includes svga (SVGA 2.0) and orig for Lottie, DotLottie, SVGA, WebP, GIF, APNG, Videos, VAP, YYEVA, Dual
      return [...ALL_BATCH_OUTPUT_KEYS];
  }
}

export function getCommonOutputFormats(sourceFormats: BatchSourceFormat[]): BatchOutputFormat[] {
  if (!sourceFormats.length) return [...ALL_BATCH_OUTPUT_KEYS];
  const unique = Array.from(new Set(sourceFormats));
  let intersection = new Set<BatchOutputFormat>(getSupportedOutputFormats(unique[0]));
  for (let i = 1; i < unique.length; i++) {
    const allowed = new Set(getSupportedOutputFormats(unique[i]));
    intersection = new Set([...intersection].filter((f) => allowed.has(f)));
  }
  return ALL_BATCH_OUTPUT_KEYS.filter((f) => intersection.has(f));
}

export interface ParameterCapabilities {
  resize: boolean;
  contentFit: boolean;
  contentScale: boolean;
  fps: boolean;
  trim: boolean;
  mirror: boolean;
  quality: boolean;
  backgroundColor: boolean;
  keepAudio: boolean;
  alphaLayout: boolean;
  dualContentDims: boolean;
  restrictions: Array<{ key: string; reasonEn: string; reasonAr: string }>;
}

export function getCommonParameterCapabilities(
  selectedTasks: Array<{ source: BatchSourceMeta; variant: BatchOutputVariant }>
): ParameterCapabilities {
  if (!selectedTasks.length) {
    return {
      resize: false,
      contentFit: false,
      contentScale: false,
      fps: false,
      trim: false,
      mirror: false,
      quality: false,
      backgroundColor: false,
      keepAudio: false,
      alphaLayout: false,
      dualContentDims: false,
      restrictions: [],
    };
  }

  const restrictions: Array<{ key: string; reasonEn: string; reasonAr: string }> = [];

  const resolvedFormats = selectedTasks.map((t) =>
    resolveEffectiveOutputFormat(t.variant.config.targetFormat, t.source.format)
  );

  const allTargetsOpaque = resolvedFormats.every(
    (fmt) => BATCH_FORMAT_INFO_MAP[fmt]?.isOpaque
  );
  const anyTargetOpaque = resolvedFormats.some(
    (fmt) => BATCH_FORMAT_INFO_MAP[fmt]?.isOpaque
  );
  if (!allTargetsOpaque && anyTargetOpaque) {
    restrictions.push({
      key: 'backgroundColor',
      reasonEn: 'Background color only applies when all selected outputs are opaque formats (MP4/MOV).',
      reasonAr: 'لون الخلفية يظهر فقط عند اختيار صيغ غير شفافة بالكامل (MP4/MOV).',
    });
  }

  const allTargetsAudio = resolvedFormats.every(
    (fmt) => BATCH_FORMAT_INFO_MAP[fmt]?.supportsAudio
  );
  const anySourceAudio = selectedTasks.some((t) => t.source.hasAudio);
  const keepAudio = allTargetsAudio && anySourceAudio;
  if (!keepAudio && selectedTasks.some((t, i) => t.source.hasAudio || BATCH_FORMAT_INFO_MAP[resolvedFormats[i]]?.supportsAudio)) {
    restrictions.push({
      key: 'keepAudio',
      reasonEn: 'Keep Audio requires both source and selected output formats to carry an audio track (MP4/MOV/WebM/VAP/YYEVA/SVGA 2.0/PAG).',
      reasonAr: 'الاحتفاظ بالصوت يتطلب أن يدعم كل من الملف الأصلي والصيغة المختارة مسار الصوت.',
    });
  }

  const allDualLayoutCapable = selectedTasks.every(
    (t, i) =>
      t.source.isDualChannelCandidate ||
      resolvedFormats[i] === 'dual' ||
      resolvedFormats[i] === 'vap' ||
      resolvedFormats[i] === 'yyeva'
  );

  const allDualSourceInput = selectedTasks.every((t) => t.source.isDualChannelCandidate);

  const allTrimCapable = selectedTasks.every((t) => t.source.durationSec > 0.05);
  const allQualityCapable = resolvedFormats.every((fmt) => fmt !== 'zip');
  if (!allQualityCapable) {
    restrictions.push({
      key: 'quality',
      reasonEn: 'PNG Sequence ZIP uses lossless PNG frames; compression quality slider is omitted when ZIP is selected.',
      reasonAr: 'حزمة PNG ZIP تستخدم إطارات غير فاقدة، لذا يتعطل منزلق جودة الضغط عند تحديدها.',
    });
  }

  return {
    resize: true,
    contentFit: true,
    contentScale: true,
    fps: true,
    trim: allTrimCapable,
    mirror: true,
    quality: allQualityCapable,
    backgroundColor: allTargetsOpaque,
    keepAudio,
    alphaLayout: allDualLayoutCapable,
    dualContentDims: allDualSourceInput,
    restrictions,
  };
}

// ─── Naming & Defaults Helpers ──────────────────────────────────────────────
export function stripFileExtension(fileName: string): string {
  const clean = String(fileName || 'animation').trim();
  const idx = clean.lastIndexOf('.');
  return idx > 0 ? clean.slice(0, idx) : clean;
}

export function buildVariantOutputFileName(
  sourceFileName: string,
  targetFormat: BatchOutputFormat,
  variantIndex: number,
  sourceFormat?: BatchSourceFormat
): string {
  const base = stripFileExtension(sourceFileName).replace(/[\\/:*?"<>|]/g, '_');
  const effectiveFmt =
    targetFormat === 'orig' && sourceFormat
      ? resolveEffectiveOutputFormat('orig', sourceFormat)
      : targetFormat;
  const ext = BATCH_FORMAT_INFO_MAP[effectiveFmt]?.ext || effectiveFmt;
  const fmtTag =
    targetFormat === 'orig'
      ? `${effectiveFmt}_orig`
      : effectiveFmt === 'dotlottie'
        ? 'lottie'
        : effectiveFmt;
  const idxStr = String(Math.max(1, variantIndex)).padStart(2, '0');
  return `${base}_${fmtTag}_${idxStr}.${ext}`;
}

export function createDefaultVariantConfig(
  source: BatchSourceMeta,
  targetFormat: BatchOutputFormat
): BatchVariantConfig {
  const hasPrecomputedContentDims =
    source.format === 'vap' || source.format === 'yyeva' || Boolean(source.vapMeta);
  const isHorizDual =
    source.detectedLayout === 'alpha-left' || source.detectedLayout === 'alpha-right';
  const isVertDual =
    source.detectedLayout === 'alpha-top' || source.detectedLayout === 'alpha-bottom';
  const defaultDualW = hasPrecomputedContentDims
    ? Math.max(2, source.width || 300)
    : isHorizDual
      ? Math.max(2, Math.floor((source.width || 300) / 2))
      : source.width || 300;
  const defaultDualH = hasPrecomputedContentDims
    ? Math.max(2, source.height || 300)
    : isVertDual
      ? Math.max(2, Math.floor((source.height || 300) / 2))
      : source.height || 300;
  return {
    targetFormat,
    width: Math.max(2, source.width || 300),
    height: Math.max(2, source.height || 300),
    customWidth: null,
    customHeight: null,
    lockAspect: true,
    contentFit: 'contain',
    contentScale: 100,
    fpsMode: 'original',
    customFps: Math.max(1, Math.min(60, Math.round(source.fps || 24))),
    trimEnabled: false,
    trimStartSec: 0,
    trimEndSec: Number(Math.max(0.1, source.durationSec || 1).toFixed(2)),
    mirrorMode: 'none',
    alphaLayout: source.detectedLayout || 'auto',
    dualContentWidth: defaultDualW,
    dualContentHeight: defaultDualH,
    backgroundColor: '#000000',
    keepAudio: Boolean(source.hasAudio),
    quality: 100,
  };
}

export function formatVariantConfigSummary(
  cfg: BatchVariantConfig,
  source: BatchSourceMeta,
  isAr = false
): string {
  const parts: string[] = [];
  const hasCustomOverride = cfg.customWidth != null || cfg.customHeight != null;
  const isOrigDim = !hasCustomOverride && cfg.width === source.width && cfg.height === source.height;
  parts.push(isOrigDim ? (isAr ? 'الأبعاد الأصلية' : 'Original Size') : `${cfg.width}x${cfg.height}`);
  parts.push(`${cfg.quality}%`);
  parts.push(
    cfg.fpsMode === 'original'
      ? isAr
        ? 'FPS الأصلي'
        : 'Original FPS'
      : `${cfg.customFps} FPS`
  );
  if (cfg.trimEnabled) {
    parts.push(`${cfg.trimStartSec.toFixed(1)}s–${cfg.trimEndSec.toFixed(1)}s`);
  }
  if (cfg.mirrorMode === 'horizontal') parts.push(isAr ? 'عكس أفقي' : 'Mirror H');
  if (cfg.mirrorMode === 'vertical') parts.push(isAr ? 'عكس عمودي' : 'Mirror V');
  if (cfg.contentScale !== 100) parts.push(`${cfg.contentScale}% scale`);
  return parts.join(' · ');
}

export function formatBytesCompact(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function resolveUniqueZipEntryNames(fileNames: string[]): string[] {
  const used = new Map<string, number>();
  return fileNames.map((rawName) => {
    const clean = (rawName || 'output.bin').replace(/^[\\/]+/, '');
    const lower = clean.toLowerCase();
    const count = used.get(lower) || 0;
    used.set(lower, count + 1);
    if (count === 0) return clean;
    const dot = clean.lastIndexOf('.');
    if (dot > 0) {
      return `${clean.slice(0, dot)} (${count})${clean.slice(dot)}`;
    }
    return `${clean} (${count})`;
  });
}

// ─── Format Classification & MP4 Subdivision Rules ──────────────────────────
/**
 * Enforces the spec rule:
 * "MP4 会按内容识别普通视频、VAP、YYEVA 或双通道布局；只有显式以 .mp4 扩展名传入的文件会触发容器内细分，未提供该扩展名时按通用 mp4 处理。"
 */
export function mapMetaAlphaSideToBatchLayout(
  side?: 'r' | 'l' | 't' | 'b' | null
): BatchAlphaLayout {
  if (side === 'l') return 'alpha-left';
  if (side === 't') return 'alpha-top';
  if (side === 'b') return 'alpha-bottom';
  if (side === 'r') return 'alpha-right';
  return 'alpha-right';
}

export function classifyMp4ContainerSubformat(
  fileName: string,
  bytes: Uint8Array,
  detectedFromHeader: FileFormatDetectionResult
): { format: BatchSourceFormat; detectedLayout: BatchAlphaLayout; isDual: boolean; meta: VapYyevaMeta | null } {
  const lower = (fileName || '').toLowerCase().trim();
  const hasExplicitMp4Ext = lower.endsWith('.mp4');
  const hasExplicitVapExt = lower.endsWith('.vap');
  const hasExplicitYyevaExt = lower.endsWith('.yyeva');

  if (!hasExplicitMp4Ext && !hasExplicitVapExt && !hasExplicitYyevaExt) {
    if (lower.endsWith('.mov') || detectedFromHeader.format === 'mov') {
      return { format: 'mov', detectedLayout: 'none', isDual: false, meta: null };
    }
    // Without explicit .mp4/.vap/.yyeva extension, do not subdivide container into VAP/YYEVA/dual
    return { format: 'mp4', detectedLayout: 'auto', isDual: false, meta: null };
  }

  const meta = bytes.length >= 16 ? readMeta(bytes) : null;
  const resolvedSide = meta
    ? meta.alphaLayout ||
      (Array.isArray(meta.a) && Array.isArray(meta.c) ? inferAlphaSideFromRects(meta.a, meta.c) : 'r')
    : null;
  if (meta?.kind === 'VAP' || detectedFromHeader.format === 'vap' || hasExplicitVapExt) {
    const layout = resolvedSide ? mapMetaAlphaSideToBatchLayout(resolvedSide) : 'alpha-right';
    return { format: 'vap', detectedLayout: layout, isDual: true, meta };
  }
  if (meta?.kind === 'YYEVA' || detectedFromHeader.format === 'yyeva' || hasExplicitYyevaExt) {
    const layout = resolvedSide ? mapMetaAlphaSideToBatchLayout(resolvedSide) : 'alpha-right';
    return { format: 'yyeva', detectedLayout: layout, isDual: true, meta };
  }
  return { format: 'mp4', detectedLayout: 'auto', isDual: false, meta: null };
}

/**
 * Streams ONLY top-level metadata MP4 boxes (`ftyp`, `moov`, `vapc`, `yyev`, `meta`, `udta`, `uuid`,
 * plus any `free`/`skip` boxes carrying YYEVA `yyeffectmp4json` / VAP JSON payloads),
 * skipping `mdat` completely so multi-GB MP4/VAP/YYEVA files parse metadata instantaneously with minimal RAM.
 */
export async function extractMp4MetadataBoxesFromFile(file: File): Promise<Uint8Array> {
  if (file.size <= 256 * 1024) {
    return new Uint8Array(await file.arrayBuffer());
  }
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  const MAX_META_BYTES = 32 * 1024 * 1024;
  let pos = 0;
  let boxCount = 0;
  let sawCustomMetaBox = false;
  const ftypOffset = 0;

  while (pos + 8 <= file.size && boxCount < 1024 && totalBytes < MAX_META_BYTES) {
    boxCount++;
    const hdrBuf = await file.slice(pos, Math.min(file.size, pos + 16)).arrayBuffer();
    const hdr = new Uint8Array(hdrBuf);
    if (hdr.length < 8) break;
    const dv = new DataView(hdr.buffer, hdr.byteOffset, hdr.byteLength);
    let size = dv.getUint32(0, false);
    let hdrLen = 8;
    const type = String.fromCharCode(hdr[4], hdr[5], hdr[6], hdr[7]);
    const validType =
      hdr[4] >= 0x20 && hdr[4] <= 0x7e &&
      hdr[5] >= 0x20 && hdr[5] <= 0x7e &&
      hdr[6] >= 0x20 && hdr[6] <= 0x7e &&
      hdr[7] >= 0x20 && hdr[7] <= 0x7e;
    if (!validType) break;
    if (size === 1) {
      if (hdr.length < 16) break;
      const hi = dv.getUint32(8, false);
      const lo = dv.getUint32(12, false);
      size = hi * 4294967296 + lo;
      hdrLen = 16;
    } else if (size === 0) {
      size = file.size - pos;
    }
    if (!Number.isFinite(size) || size < hdrLen) break;
    const boxEnd = Math.min(file.size, pos + size);
    const boxLen = boxEnd - pos;

    // Inspect small/medium `free`/`skip` boxes in case they hold YYEVA `yyeffectmp4json` or VAP metadata
    if (type === 'free' || type === 'skip') {
      if (boxLen > hdrLen && boxLen <= 4 * 1024 * 1024 && boxLen <= MAX_META_BYTES - totalBytes) {
        const peekLen = Math.min(boxLen, hdrLen + 96);
        const peekBuf = new Uint8Array(await file.slice(pos, pos + peekLen).arrayBuffer());
        const peekStr = TD.decode(peekBuf.subarray(hdrLen));
        if (
          peekStr.includes('yyeffectmp4json') ||
          peekStr.includes('descript') ||
          peekStr.includes('rgbFrame') ||
          peekStr.includes('alphaFrame') ||
          peekStr.includes('aFrame') ||
          peekStr.trimStart().startsWith('{')
        ) {
          const boxBuf =
            peekLen === boxLen
              ? peekBuf
              : new Uint8Array(await file.slice(pos, boxEnd).arrayBuffer());
          chunks.push(boxBuf);
          totalBytes += boxBuf.length;
          sawCustomMetaBox = true;
        }
      }
    } else if (type !== 'mdat' && type !== 'wide') {
      // Skip video/audio media payload (`mdat`, `wide`) without allocating memory!
      if (type === 'vapc' || type === 'yyev' || type === 'yyeva' || type === 'meta' || type === 'udta') {
        sawCustomMetaBox = true;
      }
      if (boxLen <= MAX_META_BYTES - totalBytes) {
        const boxBuf = new Uint8Array(await file.slice(pos, boxEnd).arrayBuffer());
        chunks.push(boxBuf);
        totalBytes += boxBuf.length;
      }
    } else if (chunks.length === 0 && ftypOffset === 0) {
      // Keep tiny 16B header placeholder if leading padding box precedes ftyp
      chunks.push(hdr.subarray(0, Math.min(hdr.length, 16)));
      totalBytes += Math.min(hdr.length, 16);
    }

    if (boxEnd <= pos) break;
    pos = boxEnd;
  }

  // Append tail slice only if parsing stopped early or no VAP/YYEVA/udta box was encountered
  if (pos < file.size || !sawCustomMetaBox) {
    const tailLen = Math.min(file.size, 65536);
    if (tailLen > 0) {
      const tail = new Uint8Array(await file.slice(file.size - tailLen, file.size).arrayBuffer());
      chunks.push(tail);
      totalBytes += tail.length;
    }
  }

  const out = new Uint8Array(totalBytes);
  let writePos = 0;
  for (const c of chunks) {
    out.set(c, writePos);
    writePos += c.length;
  }
  return out;
}

export function checkEstimatedDecodeMemory(
  width: number,
  height: number,
  frameCount: number
): { ok: boolean; estimatedBytes: number; message?: string } {
  const safeW = Math.max(1, width || 1);
  const safeH = Math.max(1, height || 1);
  const safeF = Math.max(1, Math.min(600, frameCount || 1));
  const estimatedBytes = safeW * safeH * 4 * safeF;
  // Never block large files due to estimated decode memory; allow any file size cleanly
  return { ok: true, estimatedBytes };
}

// ─── File Probing (Fast & Content-Aware) ────────────────────────────────────
function readU32BE(bytes: Uint8Array, off: number): number {
  return (
    ((bytes[off] << 24) |
      (bytes[off + 1] << 16) |
      (bytes[off + 2] << 8) |
      bytes[off + 3]) >>>
    0
  );
}

function walkMp4BoxesRange(
  bytes: Uint8Array,
  start: number,
  end: number,
  onBox: (type: string, bodyStart: number, boxEnd: number) => void
): void {
  let pos = start;
  let guard = 0;
  while (pos + 8 <= end && guard++ < 512) {
    let size = readU32BE(bytes, pos);
    let hdrLen = 8;
    const c0 = bytes[pos + 4];
    const c1 = bytes[pos + 5];
    const c2 = bytes[pos + 6];
    const c3 = bytes[pos + 7];
    if (
      c0 < 0x20 || c0 > 0x7e ||
      c1 < 0x20 || c1 > 0x7e ||
      c2 < 0x20 || c2 > 0x7e ||
      c3 < 0x20 || c3 > 0x7e
    ) {
      break;
    }
    const type = String.fromCharCode(c0, c1, c2, c3);
    if (size === 1) {
      if (pos + 16 > end) break;
      const hi = readU32BE(bytes, pos + 8);
      const lo = readU32BE(bytes, pos + 12);
      size = hi * 4294967296 + lo;
      hdrLen = 16;
    } else if (size === 0) {
      size = end - pos;
    }
    if (!Number.isFinite(size) || size < hdrLen) break;
    const boxEnd = Math.min(end, pos + size);
    onBox(type, pos + hdrLen, boxEnd);
    if (boxEnd <= pos) break;
    pos = boxEnd;
  }
}

/**
 * Pure-JS sub-millisecond MP4 `moov` parser: extracts video width/height, duration, FPS,
 * frameCount, and audio track presence directly from `mvhd`/`tkhd`/`hdlr`/`mdhd`/`stts`
 * without creating `<video>` DOM elements or spawning browser media decoders.
 */
export function parseMp4BasicMetaFast(bytes: Uint8Array): {
  width: number;
  height: number;
  durationSec: number;
  fps: number;
  frameCount: number;
  hasAudio: boolean;
} | null {
  if (!bytes || bytes.length < 32) return null;

  let width = 0;
  let height = 0;
  let mvhdDurationSec = 0;
  let videoTrackDurationSec = 0;
  let fps = 30;
  let frameCount = 0;
  let hasAudio = false;
  let foundVideoHandler = false;

  const inspectMoov = (moovStart: number, moovEnd: number) => {
    walkMp4BoxesRange(bytes, moovStart, moovEnd, (boxType, bStart, bEnd) => {
      if (boxType === 'mvhd' && bStart + 20 <= bEnd) {
        const ver = bytes[bStart];
        if (ver === 0 && bStart + 20 <= bEnd) {
          const ts = readU32BE(bytes, bStart + 12);
          const dur = readU32BE(bytes, bStart + 16);
          if (ts > 0 && dur > 0) mvhdDurationSec = dur / ts;
        } else if (ver === 1 && bStart + 32 <= bEnd) {
          const ts = readU32BE(bytes, bStart + 20);
          const durHi = readU32BE(bytes, bStart + 24);
          const durLo = readU32BE(bytes, bStart + 28);
          const dur = durHi * 4294967296 + durLo;
          if (ts > 0 && dur > 0) mvhdDurationSec = dur / ts;
        }
      } else if (boxType === 'trak') {
        let tkW = 0;
        let tkH = 0;
        let handler = '';
        let mdTs = 0;
        let mdDur = 0;
        let sttsSamples = 0;
        let sttsDelta = 0;

        walkMp4BoxesRange(bytes, bStart, bEnd, (tType, tStart, tEnd) => {
          if (tType === 'tkhd' && tStart + 84 <= tEnd) {
            const ver = bytes[tStart];
            const wOff = ver === 1 ? tStart + 88 : tStart + 76;
            const hOff = ver === 1 ? tStart + 92 : tStart + 80;
            if (hOff + 4 <= tEnd) {
              tkW = Math.round(readU32BE(bytes, wOff) / 65536);
              tkH = Math.round(readU32BE(bytes, hOff) / 65536);
            }
          } else if (tType === 'mdia') {
            walkMp4BoxesRange(bytes, tStart, tEnd, (mType, mStart, mEnd) => {
              if (mType === 'hdlr' && mStart + 12 <= mEnd) {
                handler = String.fromCharCode(
                  bytes[mStart + 8],
                  bytes[mStart + 9],
                  bytes[mStart + 10],
                  bytes[mStart + 11]
                );
              } else if (mType === 'mdhd' && mStart + 20 <= mEnd) {
                const ver = bytes[mStart];
                if (ver === 0 && mStart + 20 <= mEnd) {
                  mdTs = readU32BE(bytes, mStart + 12);
                  mdDur = readU32BE(bytes, mStart + 16);
                } else if (ver === 1 && mStart + 32 <= mEnd) {
                  mdTs = readU32BE(bytes, mStart + 20);
                  mdDur =
                    readU32BE(bytes, mStart + 24) * 4294967296 +
                    readU32BE(bytes, mStart + 28);
                }
              } else if (mType === 'minf') {
                walkMp4BoxesRange(bytes, mStart, mEnd, (minType, minStart, minEnd) => {
                  if (minType === 'stbl') {
                    walkMp4BoxesRange(bytes, minStart, minEnd, (sType, sStart, sEnd) => {
                      if (sType === 'stts' && sStart + 8 <= sEnd) {
                        const entryCount = Math.min(20000, readU32BE(bytes, sStart + 4));
                        let p = sStart + 8;
                        for (let e = 0; e < entryCount && p + 8 <= sEnd; e++) {
                          const cnt = readU32BE(bytes, p);
                          const dlt = readU32BE(bytes, p + 4);
                          sttsSamples += cnt;
                          sttsDelta += cnt * dlt;
                          p += 8;
                        }
                      }
                    });
                  }
                });
              }
            });
          }
        });

        if (handler === 'soun') {
          hasAudio = true;
        }
        const isVideoTrack = handler === 'vide';
        if ((isVideoTrack || (!foundVideoHandler && width === 0)) && tkW > 0 && tkH > 0) {
          width = tkW;
          height = tkH;
          if (isVideoTrack) foundVideoHandler = true;
          if (mdTs > 0 && sttsDelta > 0 && sttsSamples > 0) {
            const trDur = sttsDelta / mdTs;
            videoTrackDurationSec = trDur;
            const estFps = sttsSamples / trDur;
            if (Number.isFinite(estFps) && estFps >= 1 && estFps <= 120) {
              fps = Math.round(estFps);
            }
            frameCount = sttsSamples;
          } else if (mdTs > 0 && mdDur > 0) {
            videoTrackDurationSec = mdDur / mdTs;
            if (sttsSamples > 0) {
              frameCount = sttsSamples;
              const estFps = sttsSamples / videoTrackDurationSec;
              if (Number.isFinite(estFps) && estFps >= 1 && estFps <= 120) {
                fps = Math.round(estFps);
              }
            }
          }
        }
      }
    });
  };

  walkMp4BoxesRange(bytes, 0, bytes.length, (type, bodyStart, boxEnd) => {
    if (type === 'moov') {
      inspectMoov(bodyStart, boxEnd);
    }
  });

  const durationSec = mvhdDurationSec > 0 ? mvhdDurationSec : videoTrackDurationSec;
  if (width >= 2 && height >= 2 && durationSec > 0) {
    return {
      width,
      height,
      durationSec,
      fps: Math.max(1, Math.min(60, fps || 30)),
      frameCount: frameCount > 0 ? frameCount : Math.max(1, Math.round(durationSec * (fps || 30))),
      hasAudio,
    };
  }
  return null;
}

function fastMp4HasAudioTrack(bytes: Uint8Array): boolean {
  if (!bytes || bytes.length < 24) return false;
  let found = false;
  const scanTraks = (start: number, end: number) => {
    walkMp4BoxesRange(bytes, start, end, (boxType, bStart, bEnd) => {
      if (found) return;
      if (boxType === 'moov') {
        scanTraks(bStart, bEnd);
      } else if (boxType === 'trak') {
        walkMp4BoxesRange(bytes, bStart, bEnd, (tType, tStart, tEnd) => {
          if (found || tType !== 'mdia') return;
          walkMp4BoxesRange(bytes, tStart, tEnd, (mType, mStart, mEnd) => {
            if (found || mType !== 'hdlr' || mStart + 12 > mEnd) return;
            const handler = String.fromCharCode(
              bytes[mStart + 8],
              bytes[mStart + 9],
              bytes[mStart + 10],
              bytes[mStart + 11]
            );
            if (handler === 'soun') found = true;
          });
        });
      }
    });
  };
  scanTraks(0, bytes.length);
  return found;
}

/**
 * Pure-JS EBML parser for WebM header bytes: extracts PixelWidth, PixelHeight,
 * Duration, and audio track flag in <0.2ms without spawning a `<video>` element.
 */
function parseWebmMetaFast(bytes: Uint8Array): {
  width: number;
  height: number;
  durationSec: number;
  hasAudio: boolean;
} | null {
  if (!bytes || bytes.length < 24) return null;
  if (bytes[0] !== 0x1a || bytes[1] !== 0x45 || bytes[2] !== 0xdf || bytes[3] !== 0xa3) {
    return null;
  }

  const readVintId = (pos: number): { id: number; len: number } | null => {
    if (pos >= bytes.length) return null;
    const first = bytes[pos];
    if (first === 0) return null;
    let len = 1;
    let mask = 0x80;
    while (len <= 4 && (first & mask) === 0) {
      mask >>= 1;
      len++;
    }
    if (len > 4 || pos + len > bytes.length) return null;
    let id = 0;
    for (let i = 0; i < len; i++) id = id * 256 + bytes[pos + i];
    return { id, len };
  };

  const readVintSize = (pos: number): { val: number; len: number; unknown: boolean } | null => {
    if (pos >= bytes.length) return null;
    const first = bytes[pos];
    if (first === 0) return null;
    let len = 1;
    let mask = 0x80;
    while (len <= 8 && (first & mask) === 0) {
      mask >>= 1;
      len++;
    }
    if (len > 8 || pos + len > bytes.length) return null;
    let val = first & (mask - 1);
    let allOnes = val === mask - 1;
    for (let i = 1; i < len; i++) {
      const b = bytes[pos + i];
      if (b !== 0xff) allOnes = false;
      val = val * 256 + b;
    }
    return { val, len, unknown: allOnes };
  };

  const readUint = (start: number, len: number): number => {
    let v = 0;
    for (let i = 0; i < len && start + i < bytes.length; i++) {
      v = v * 256 + bytes[start + i];
    }
    return v;
  };

  const readFloat = (start: number, len: number): number => {
    if (start + len > bytes.length) return 0;
    const dv = new DataView(bytes.buffer, bytes.byteOffset + start, len);
    if (len === 4) return dv.getFloat32(0, false);
    if (len === 8) return dv.getFloat64(0, false);
    return 0;
  };

  let width = 0;
  let height = 0;
  let timecodeScaleNs = 1000000; // default 1ms
  let rawDuration = 0;
  let hasAudio = false;

  const parseRange = (start: number, end: number, depth: number) => {
    if (depth > 5) return;
    let pos = start;
    let guard = 0;
    while (pos < end && guard++ < 512) {
      const idInfo = readVintId(pos);
      if (!idInfo) break;
      const sizeInfo = readVintSize(pos + idInfo.len);
      if (!sizeInfo) break;
      const bodyStart = pos + idInfo.len + sizeInfo.len;
      const bodyEnd = sizeInfo.unknown
        ? end
        : Math.min(end, bodyStart + sizeInfo.val);
      const bodyLen = Math.max(0, bodyEnd - bodyStart);

      const id = idInfo.id;
      if (id === 0x18538067 || id === 0x1549a966 || id === 0x1654ae6b || id === 0xae || id === 0xe0) {
        // Segment, Info, Tracks, TrackEntry, Video
        parseRange(bodyStart, bodyEnd, depth + 1);
      } else if (id === 0x2ad7b1 && bodyLen > 0 && bodyLen <= 8) {
        timecodeScaleNs = readUint(bodyStart, bodyLen) || 1000000;
      } else if (id === 0x4489 && (bodyLen === 4 || bodyLen === 8)) {
        rawDuration = readFloat(bodyStart, bodyLen);
      } else if (id === 0x83 && bodyLen === 1) {
        if (bytes[bodyStart] === 2) hasAudio = true;
      } else if (id === 0xb0 && bodyLen > 0 && bodyLen <= 4) {
        width = readUint(bodyStart, bodyLen);
      } else if (id === 0xba && bodyLen > 0 && bodyLen <= 4) {
        height = readUint(bodyStart, bodyLen);
      } else if (id === 0x1f43b675) {
        // Cluster reached — header metadata ends here
        break;
      }

      if (bodyEnd <= pos) break;
      pos = bodyEnd;
    }
  };

  parseRange(0, bytes.length, 0);
  const durationSec = rawDuration > 0 ? (rawDuration * timecodeScaleNs) / 1e9 : 0;
  if (width >= 2 && height >= 2 && durationSec > 0) {
    return { width, height, durationSec, hasAudio };
  }
  return null;
}

function detectWebmAudioTrackInChunk(bytes: Uint8Array): boolean {
  if (!bytes || bytes.length < 16) return false;
  // Look for WebM EBML TrackType element (ID 0x83, size 1 [0x81], value 2 = audio [0x02])
  // or audio codec IDs (A_OPUS / A_VORBIS / A_AAC / A_MPEG)
  for (let i = 0; i + 2 < bytes.length; i++) {
    if (bytes[i] === 0x83 && bytes[i + 1] === 0x81 && bytes[i + 2] === 0x02) {
      return true;
    }
    if (
      bytes[i] === 0x41 &&
      bytes[i + 1] === 0x5f &&
      ((bytes[i + 2] === 0x4f && bytes[i + 3] === 0x50) || // A_OPUS
        (bytes[i + 2] === 0x56 && bytes[i + 3] === 0x4f) || // A_VORBIS
        (bytes[i + 2] === 0x41 && bytes[i + 3] === 0x41) || // A_AAC
        (bytes[i + 2] === 0x4d && bytes[i + 3] === 0x50)) // A_MPEG
    ) {
      return true;
    }
  }
  return false;
}

async function probeVideoElementMeta(
  blob: Blob
): Promise<{ width: number; height: number; durationSec: number; hasAudio: boolean }> {
  if (typeof document === 'undefined') {
    return { width: 512, height: 512, durationSec: 2, hasAudio: false };
  }
  const typedBlob =
    !blob.type && blob instanceof File && /\.(vap|yyeva)$/i.test(blob.name)
      ? blob.slice(0, blob.size, 'video/mp4')
      : blob;
  const url = URL.createObjectURL(typedBlob);
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'metadata';
  video.src = url;
  try {
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => resolve(), 3500);
      video.onloadedmetadata = () => {
        clearTimeout(timer);
        resolve();
      };
      video.onerror = () => {
        clearTimeout(timer);
        reject(new Error('Failed to read video metadata'));
      };
    });
    const width = Math.max(2, video.videoWidth || 512);
    const height = Math.max(2, video.videoHeight || 512);
    const durationSec =
      Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 2;
    const anyV = video as any;
    const hasAudio = Boolean(
      anyV.mozHasAudio ||
        anyV.webkitAudioDecodedByteCount > 0 ||
        (anyV.audioTracks && anyV.audioTracks.length > 0)
    );
    return { width, height, durationSec, hasAudio };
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
}

async function probeVideoAlphaLayoutFromBlob(
  file: Blob,
  durationSec: number,
  fileExt: string
): Promise<VapYyevaMeta | null> {
  if (typeof document === 'undefined' || typeof URL === 'undefined') return null;
  const typedBlob =
    !file.type && (/\.(vap|yyeva|mp4|m4v)$/i.test(fileExt) || /^(vap|yyeva|mp4)$/i.test(fileExt))
      ? file.slice(0, file.size, 'video/mp4')
      : !file.type && /^mov$/i.test(fileExt)
        ? file.slice(0, file.size, 'video/quicktime')
        : file;
  const url = URL.createObjectURL(typedBlob);
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  video.src = url;
  try {
    await new Promise<void>((resolve, reject) => {
      const tm = setTimeout(() => resolve(), 3000);
      video.onloadeddata = () => {
        clearTimeout(tm);
        resolve();
      };
      video.onerror = () => {
        clearTimeout(tm);
        reject(new Error('probe frame load error'));
      };
    });
    const vw = video.videoWidth;
    const vh = video.videoHeight;
    if (!vw || !vh || vw < 8 || vh < 8) return null;

    const scale = Math.min(1, 192 / Math.max(vw, vh));
    const pw = Math.max(8, even(Math.round(vw * scale)));
    const ph = Math.max(8, even(Math.round(vh * scale)));
    const cvs = document.createElement('canvas');
    cvs.width = pw;
    cvs.height = ph;
    const ctx = cvs.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;

    const dur = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : durationSec || 1;
    const times = Array.from(
      new Set([
        Math.max(0, Math.min(Math.max(0, dur - 0.05), dur * 0.18)),
        Math.max(0, Math.min(Math.max(0, dur - 0.05), dur * 0.48)),
      ])
    );
    for (const t of times) {
      try {
        if (Math.abs(video.currentTime - t) > 0.04 || video.readyState < 2) {
          await new Promise<void>((res) => {
            const tm = setTimeout(res, 450);
            const done = () => {
              if (!video.seeking && video.readyState >= 2) {
                clearTimeout(tm);
                video.removeEventListener('seeked', done);
                video.removeEventListener('canplay', done);
                res();
              }
            };
            video.addEventListener('seeked', done);
            video.addEventListener('canplay', done);
            try {
              video.currentTime = t;
              if (!video.seeking && video.readyState >= 2) done();
            } catch {
              clearTimeout(tm);
              res();
            }
          });
        }
        if (video.readyState >= 2) {
          ctx.clearRect(0, 0, pw, ph);
          ctx.drawImage(video, 0, 0, pw, ph);
          const rgba = ctx.getImageData(0, 0, pw, ph).data;
          const res = detectAlphaLayoutFromRgbaFrame(rgba, pw, ph, fileExt);
          if (res.layout !== 'n' && res.meta) {
            const sx = vw / pw;
            const sy = vh / ph;
            const scaled: VapYyevaMeta = {
              ...res.meta,
              c: [
                Math.round(res.meta.c[0] * sx),
                Math.round(res.meta.c[1] * sy),
                Math.max(2, Math.round(res.meta.c[2] * sx)),
                Math.max(2, Math.round(res.meta.c[3] * sy)),
              ],
              a: [
                Math.round(res.meta.a[0] * sx),
                Math.round(res.meta.a[1] * sy),
                Math.max(2, Math.round(res.meta.a[2] * sx)),
                Math.max(2, Math.round(res.meta.a[3] * sy)),
              ],
              videoW: vw,
              videoH: vh,
            };
            return clampMetaToVideoBounds(scaled, vw, vh);
          }
        }
      } catch {}
    }
    return null;
  } catch {
    return null;
  } finally {
    try {
      video.pause();
      video.onloadeddata = null;
      video.onerror = null;
      video.removeAttribute('src');
      video.load();
    } catch {}
    URL.revokeObjectURL(url);
  }
}

export async function probeBatchSourceFile(
  file: File,
  index: number
): Promise<
  | { ok: true; item: BatchSourceItem }
  | { ok: false; fileName: string; reason: string; reasonAr: string }
> {
  const sliceSize = 131072; // 128 KB head/tail inspection slice
  const workingFile: File = file;
  const headBuf = await workingFile.slice(0, Math.min(workingFile.size, sliceSize)).arrayBuffer();
  const head = new Uint8Array(headBuf);

  const tailBuf =
    workingFile.size > sliceSize
      ? await workingFile.slice(Math.max(sliceSize, workingFile.size - sliceSize), workingFile.size).arrayBuffer()
      : null;
  const tail = tailBuf ? new Uint8Array(tailBuf) : null;
  const headerDet = detectFormatFromHeaderBytes(head, tail, workingFile.name);

  // Spec: static PNG is not an APNG animation input
  if (headerDet.format === 'png') {
    return {
      ok: false,
      fileName: file.name,
      reason: 'Static PNG is not treated as an APNG animation input; use a PNG sequence ZIP for animations.',
      reasonAr: 'ملف PNG الثابت غير مدعوم كحركة APNG؛ استخدم ملف ZIP لمتسلسلة الصور المتحركة.',
    };
  }
  if (headerDet.format === 'jpg' || headerDet.format === 'svg' || headerDet.format === 'unknown' || headerDet.format === 'motiontools') {
    return {
      ok: false,
      fileName: file.name,
      reason: `Unsupported source format (${headerDet.badge}).`,
      reasonAr: `صيغة الملف غير مدعومة للتحويل الجماعي (${headerDet.badge}).`,
    };
  }

  const extMatch = (workingFile.name || '').toLowerCase().match(/\.([^.]+)$/);
  const extRaw = extMatch ? extMatch[1] : '';

  let resolvedFormat: BatchSourceFormat;
  let width = 300;
  let height = 300;
  let rawVideoWidth: number | undefined;
  let rawVideoHeight: number | undefined;
  let vapMeta: VapYyevaMeta | null = null;
  let fps = 24;
  let frameCount = 24;
  let durationSec = 1;
  let hasAudio = false;
  let hasAlpha = true;
  let isDualCandidate = false;
  let detectedLayout: BatchAlphaLayout = 'none';
  let thumbnailUrl: string | undefined;

  const isVideoContainer =
    headerDet.format === 'webm' ||
    headerDet.format === 'mp4' ||
    headerDet.format === 'mov' ||
    headerDet.format === 'vap' ||
    headerDet.format === 'yyeva';

  if (isVideoContainer) {
    // Stream-probe via pure-JS container parsers first, falling back to `<video>` DOM probe only when needed
    if (headerDet.format === 'webm') {
      resolvedFormat = 'webm';
      hasAlpha = true;
      isDualCandidate = false;
      const vm = parseWebmMetaFast(head) || (await probeVideoElementMeta(file));
      width = vm.width;
      height = vm.height;
      rawVideoWidth = vm.width;
      rawVideoHeight = vm.height;
      durationSec = vm.durationSec;
      hasAudio = Boolean(
        vm.hasAudio ||
          detectWebmAudioTrackInChunk(head) ||
          (tail ? detectWebmAudioTrackInChunk(tail) : false)
      );
      if (!hasAudio && file.size > head.length) {
        try {
          const midProbe = new Uint8Array(
            await file.slice(0, Math.min(file.size, 1024 * 1024)).arrayBuffer()
          );
          hasAudio = detectWebmAudioTrackInChunk(midProbe);
        } catch {}
      }
      fps = 30;
      frameCount = Math.max(1, Math.round(durationSec * fps));
    } else {
      const metaProbeBytes = await extractMp4MetadataBoxesFromFile(file);
      const refinedDet = detectFormatFromHeaderBytes(
        metaProbeBytes.subarray(0, Math.min(metaProbeBytes.length, 524288)),
        metaProbeBytes.length > 524288 ? metaProbeBytes.subarray(metaProbeBytes.length - 524288) : null,
        file.name
      );
      const effectiveHeaderDet =
        refinedDet.format === 'vap' || refinedDet.format === 'yyeva' ? refinedDet : headerDet;

      const sub = classifyMp4ContainerSubformat(file.name, metaProbeBytes, effectiveHeaderDet);
      resolvedFormat = sub.format;
      detectedLayout = sub.detectedLayout;
      const fastMp4 = parseMp4BasicMetaFast(metaProbeBytes);
      const vm = fastMp4 || (await probeVideoElementMeta(file));
      rawVideoWidth = vm.width;
      rawVideoHeight = vm.height;
      let mp4Meta = sub.meta || (resolvedFormat === 'vap' || resolvedFormat === 'yyeva' ? readMeta(metaProbeBytes) : null);
      if (!mp4Meta && (resolvedFormat === 'vap' || resolvedFormat === 'yyeva' || resolvedFormat === 'mp4' || resolvedFormat === 'mov')) {
        const pixelMeta = await probeVideoAlphaLayoutFromBlob(file, vm.durationSec, extRaw || resolvedFormat);
        if (pixelMeta) {
          mp4Meta = pixelMeta;
          detectedLayout = mapMetaAlphaSideToBatchLayout(
            pixelMeta.alphaLayout || inferAlphaSideFromRects(pixelMeta.a, pixelMeta.c)
          );
          if (resolvedFormat === 'mp4' && pixelMeta.kind === 'VAP' && (file.name || '').toLowerCase().endsWith('.mp4')) {
            resolvedFormat = 'vap';
          }
          isDualCandidate = true;
        }
      }
      vapMeta = mp4Meta;

      if (mp4Meta?.c && mp4Meta.c[2] > 0 && mp4Meta.c[3] > 0) {
        const scaleX = mp4Meta.videoW && mp4Meta.videoW > 0 ? vm.width / mp4Meta.videoW : 1;
        const scaleY = mp4Meta.videoH && mp4Meta.videoH > 0 ? vm.height / mp4Meta.videoH : 1;
        width = Math.max(2, Math.round(mp4Meta.c[2] * scaleX));
        height = Math.max(2, Math.round(mp4Meta.c[3] * scaleY));
        fps = mp4Meta.fps || fastMp4?.fps || 30;
      } else if (resolvedFormat === 'vap' || resolvedFormat === 'yyeva') {
        const fallback = resolveDualChannelRects(
          vm.width,
          vm.height,
          resolvedFormat,
          detectedLayout,
          null,
          detectedLayout
        );
        width = fallback.outW;
        height = fallback.outH;
        fps = mp4Meta?.fps || fastMp4?.fps || 30;
      } else {
        width = vm.width;
        height = vm.height;
        fps = fastMp4?.fps || 30;
      }
      durationSec = vm.durationSec;
      hasAudio = Boolean(vm.hasAudio || fastMp4HasAudioTrack(metaProbeBytes));
      frameCount =
        mp4Meta?.frames && mp4Meta.frames > 0
          ? mp4Meta.frames
          : fastMp4?.frameCount && fastMp4.frameCount > 0
            ? fastMp4.frameCount
            : Math.max(1, Math.round(durationSec * fps));
      hasAlpha = resolvedFormat === 'vap' || resolvedFormat === 'yyeva' || isDualCandidate;
      isDualCandidate = isDualCandidate || resolvedFormat === 'mp4' || resolvedFormat === 'mov' || sub.isDual;
    }
  } else {
    const bytes = file.size <= head.length ? head : new Uint8Array(await file.arrayBuffer());
    const probeSvga1ZipHeaderFast = async (zipBytes: Uint8Array) => {
      const z = await JSZip.loadAsync(zipBytes);
      const specFile = z.file('movie.spec');
      if (specFile) {
        try {
          const spec = JSON.parse(await specFile.async('string'));
          const w = Math.max(2, Math.round(Number(spec?.movie?.viewBox?.width || 500)));
          const h = Math.max(2, Math.round(Number(spec?.movie?.viewBox?.height || 500)));
          const f = Math.max(1, Math.round(Number(spec?.movie?.fps || 20)));
          const n = Math.max(1, Math.round(Number(spec?.movie?.frames || 1)));
          const aud = z.file(/\.(mp3|wav|aac|m4a|ogg)$/i).length > 0;
          return { w, h, fps: f, n, hasAudio: aud };
        } catch {
          // Fallback to full parser if malformed movie.spec
        }
      }
      const m = await parseSvga1ZipToMovie(zipBytes);
      return {
        w: m.w || 500,
        h: m.h || 500,
        fps: m.fps || 20,
        n: Math.max(1, m.n || 1),
        hasAudio: Boolean(m.audiosRaw && m.audiosRaw.length > 0),
      };
    };

    if (headerDet.format === 'svga') {
      resolvedFormat = 'svga';
      if (bytes[0] === 0x50 && bytes[1] === 0x4b) {
        const m = await probeSvga1ZipHeaderFast(bytes);
        width = m.w;
        height = m.h;
        fps = m.fps;
        frameCount = m.n;
        durationSec = frameCount / Math.max(1, fps);
        hasAudio = m.hasAudio;
      } else {
        try {
          const m = parseSvgaParamsFast(pako.inflate(bytes));
          width = m.w || 500;
          height = m.h || 500;
          fps = m.fps || 20;
          frameCount = Math.max(1, m.n || 1);
          durationSec = frameCount / Math.max(1, fps);
          hasAudio = m.hasAudio;
        } catch {
          const m = parseMovie(pako.inflate(bytes));
          width = m.w || 500;
          height = m.h || 500;
          fps = m.fps || 20;
          frameCount = Math.max(1, m.n || 1);
          durationSec = frameCount / Math.max(1, fps);
          hasAudio = Boolean(m.audiosRaw && m.audiosRaw.length > 0);
        }
      }
    } else if (headerDet.format === 'pag') {
      resolvedFormat = 'pag';
      try {
        const metaFast = await probePagMetadataFast(bytes);
        width = metaFast.width || 500;
        height = metaFast.height || 500;
        fps = metaFast.fps || 24;
        frameCount = Math.max(1, metaFast.totalFrames || 24);
        durationSec = frameCount / Math.max(1, fps);
        hasAudio = metaFast.hasAudio;
      } catch {
        width = 500;
        height = 500;
        fps = 24;
        frameCount = 24;
        durationSec = 1;
      }
    } else if (headerDet.format === 'webp') {
      resolvedFormat = 'webp';
      const info = parseAnimatedWebPInfo(bytes);
      if (!info || !info.isAnimated) {
        return {
          ok: false,
          fileName: file.name,
          reason: 'Static WebP image without animation frames is not supported in motion batch conversion.',
          reasonAr: 'ملف WebP الثابت بدون حركة غير مدعوم في التحويل الجماعي.',
        };
      }
      width = info.width;
      height = info.height;
      const durationsMs =
        info.durationsMs && info.durationsMs.length > 0
          ? info.durationsMs
          : demuxAnimatedWebPToSingleFrames(bytes).durationsMs;
      frameCount = Math.max(1, info.frameCount || durationsMs.length || 1);
      const totalMs = durationsMs.reduce((a, b) => a + Math.max(16, b), 0);
      durationSec = Math.max(0.05, totalMs / 1000);
      fps = Math.max(1, Math.min(60, Math.round(frameCount / Math.max(0.04, durationSec))));
      thumbnailUrl = URL.createObjectURL(file);
    } else if (headerDet.format === 'gif') {
      resolvedFormat = 'gif';
      const fastGif = parseGifInfoFast(bytes);
      if (fastGif) {
        width = fastGif.width;
        height = fastGif.height;
        frameCount = Math.max(1, fastGif.frameCount);
        const totalMs = fastGif.delaysMs.reduce((a, b) => a + Math.max(20, b), 0);
        durationSec = Math.max(0.05, totalMs / 1000);
      } else {
        const dec = decodeGifFramesRgba(bytes);
        width = dec.width;
        height = dec.height;
        frameCount = Math.max(1, dec.frames.length);
        const totalMs = dec.delaysMs.reduce((a, b) => a + Math.max(20, b), 0);
        durationSec = Math.max(0.05, totalMs / 1000);
      }
      fps = Math.max(1, Math.min(60, Math.round(frameCount / Math.max(0.04, durationSec))));
      thumbnailUrl = URL.createObjectURL(file);
    } else if (headerDet.format === 'apng') {
      resolvedFormat = 'apng';
      const info = parseApngInfo(bytes);
      if (info && info.isApng && info.width > 0 && info.height > 0 && info.numFrames > 0) {
        width = info.width;
        height = info.height;
        frameCount = Math.max(1, info.numFrames);
        const totalMs = (info.delaysMs?.length ? info.delaysMs : [40]).reduce(
          (a, b) => a + Math.max(16, b),
          0
        );
        durationSec = Math.max(0.05, totalMs / 1000);
      } else {
        const dec = decodeApngFramesRgba(bytes);
        width = dec.width || info?.width || 300;
        height = dec.height || info?.height || 300;
        frameCount = Math.max(1, dec.frames.length);
        const totalMs = dec.delaysMs.reduce((a, b) => a + Math.max(16, b), 0);
        durationSec = Math.max(0.05, totalMs / 1000);
      }
      fps = Math.max(1, Math.min(60, Math.round(frameCount / Math.max(0.04, durationSec))));
      thumbnailUrl = URL.createObjectURL(file);
    } else if (headerDet.format === 'lottie') {
      resolvedFormat = 'lottie';
      const jsonObj = JSON.parse(TD.decode(bytes));
      width = Math.max(2, Math.round(Number(jsonObj?.w || 500)));
      height = Math.max(2, Math.round(Number(jsonObj?.h || 500)));
      fps = Math.max(1, Math.min(60, Math.round(Number(jsonObj?.fr || 24))));
      const ip = Number(jsonObj?.ip || 0);
      const op = Math.max(ip + 1, Number(jsonObj?.op || ip + fps));
      frameCount = Math.max(1, Math.round(op - ip));
      durationSec = frameCount / fps;
    } else if (headerDet.format === 'dotlottie') {
      resolvedFormat = 'dotlottie';
      const zip = await JSZip.loadAsync(bytes);
      const animFile =
        zip.file(/^animations\/.*\.json$/i)[0] ||
        zip.file(/\.json$/i).find((f: any) => !/manifest\.json$/i.test(f.name));
      if (!animFile) {
        return {
          ok: false,
          fileName: file.name,
          reason: 'DotLottie archive does not contain an animation JSON.',
          reasonAr: 'ملف DotLottie لا يحتوي على ملف حركة JSON صالح.',
        };
      }
      const jsonObj = JSON.parse(await animFile.async('string'));
      width = Math.max(2, Math.round(Number(jsonObj?.w || 500)));
      height = Math.max(2, Math.round(Number(jsonObj?.h || 500)));
      fps = Math.max(1, Math.min(60, Math.round(Number(jsonObj?.fr || 24))));
      const ip = Number(jsonObj?.ip || 0);
      const op = Math.max(ip + 1, Number(jsonObj?.op || ip + fps));
      frameCount = Math.max(1, Math.round(op - ip));
      durationSec = frameCount / fps;
    } else {
      // ZIP (SVGA 1.x or PNG sequence)
      const zip = await JSZip.loadAsync(bytes);
      if (zip.file('movie.spec')) {
        resolvedFormat = 'svga';
        const m = await probeSvga1ZipHeaderFast(bytes);
        width = m.w;
        height = m.h;
        fps = m.fps;
        frameCount = m.n;
        durationSec = frameCount / Math.max(1, fps);
        hasAudio = m.hasAudio;
      } else {
        resolvedFormat = 'zip';
        // PNG sequence ZIP — Spec rule: default 30 FPS!
        const pngEntries = zip
          .file(/\.(png)$/i)
          .sort((a: any, b: any) =>
            String(a.name).localeCompare(String(b.name), undefined, { numeric: true })
          );
        if (!pngEntries.length) {
          return {
            ok: false,
            fileName: file.name,
            reason: 'ZIP archive does not contain PNG sequence frames.',
            reasonAr: 'الأرشيف لا يحتوي على صور PNG متسلسلة.',
          };
        }
        fps = 30;
        frameCount = pngEntries.length;
        durationSec = frameCount / fps;
        try {
          const firstBytes = await pngEntries[0].async('uint8array');
          if (firstBytes.length >= 24 && firstBytes[0] === 0x89) {
            width =
              ((firstBytes[16] << 24) |
                (firstBytes[17] << 16) |
                (firstBytes[18] << 8) |
                firstBytes[19]) >>>
              0;
            height =
              ((firstBytes[20] << 24) |
                (firstBytes[21] << 16) |
                (firstBytes[22] << 8) |
                firstBytes[23]) >>>
              0;
          }
          thumbnailUrl = URL.createObjectURL(new Blob([firstBytes], { type: 'image/png' }));
        } catch {
          width = 500;
          height = 500;
        }
      }
    }
  }

  const memCheck = checkEstimatedDecodeMemory(width, height, frameCount);
  const correctedFromExtension =
    extRaw && extRaw !== resolvedFormat && !(extRaw === 'json' && resolvedFormat === 'lottie') && !(extRaw === 'lottie' && resolvedFormat === 'dotlottie')
      ? extRaw.toUpperCase()
      : null;

  const meta: BatchSourceMeta = {
    format: resolvedFormat,
    correctedFromExtension,
    width: Math.max(2, width),
    height: Math.max(2, height),
    rawVideoWidth,
    rawVideoHeight,
    vapMeta,
    durationSec: Number(Math.max(0.05, durationSec).toFixed(2)),
    fps: Math.max(1, Math.min(60, Math.round(fps))),
    frameCount,
    sizeBytes: file.size,
    hasAudio,
    hasAlpha,
    isDualChannelCandidate: isDualCandidate,
    detectedLayout,
    estimatedDecodeBytes: memCheck.estimatedBytes,
    thumbnailUrl,
  };

  const defaultOut: BatchOutputFormat = getSupportedOutputFormats(resolvedFormat).includes('webp')
    ? 'webp'
    : getSupportedOutputFormats(resolvedFormat)[0];

  const sourceId = `src_${Date.now()}_${index}_${Math.random().toString(36).slice(2, 7)}`;
  const initialVariant: BatchOutputVariant = {
    id: `var_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    sourceId,
    variantIndex: 1,
    outputFileName: buildVariantOutputFileName(workingFile.name, defaultOut, 1, resolvedFormat),
    config: createDefaultVariantConfig(meta, defaultOut),
    status: 'pending',
    progressPct: 0,
    createdAt: Date.now(),
  };

  return {
    ok: true,
    item: {
      id: sourceId,
      index,
      file: workingFile,
      fileName: workingFile.name,
      meta,
      variants: [initialVariant],
    },
  };
}

// ─── Offscreen Source Frame Decoder ─────────────────────────────────────────
interface DecodedFrameSequence {
  width: number;
  height: number;
  fps: number;
  durationSec: number;
  hasAudio: boolean;
  audioBytes?: Uint8Array | null;
  audioIsMp3?: boolean;
  audioBuffer?: AudioBuffer | null;
  audioDecoded?: boolean;
  frames: HTMLCanvasElement[];
  svgaMovie?: SvgaMovie;
}

function rgbaToCanvas(rgba: Uint8ClampedArray | Uint8Array, w: number, h: number): HTMLCanvasElement {
  const cvs = document.createElement('canvas');
  cvs.width = w;
  cvs.height = h;
  const ctx = cvs.getContext('2d')!;
  const img = new ImageData(new Uint8ClampedArray(rgba), w, h);
  ctx.putImageData(img, 0, 0);
  return cvs;
}

async function decodeBlobImageToCanvas(blob: Blob): Promise<HTMLCanvasElement> {
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error('Image decode failed'));
      i.src = url;
    });
    const cvs = document.createElement('canvas');
    cvs.width = Math.max(1, img.naturalWidth || 300);
    cvs.height = Math.max(1, img.naturalHeight || 300);
    cvs.getContext('2d')!.drawImage(img, 0, 0, cvs.width, cvs.height);
    return cvs;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export interface DualChannelRectPlan {
  isSplitDual: boolean;
  rgbRect: [number, number, number, number];
  alphaRect: [number, number, number, number];
  outW: number;
  outH: number;
}

/**
 * Resolves exact source pixel rectangles for Color (`c`) and Alpha (`a`) channels inside
 * VAP (including half-res packed alpha & alignment padding), YYEVA, and Dual-Channel MP4 videos.
 */
export function resolveDualChannelRects(
  rawW: number,
  rawH: number,
  format: BatchSourceFormat,
  alphaLayout: BatchAlphaLayout,
  vapMeta?: VapYyevaMeta | null,
  detectedLayout?: BatchAlphaLayout,
  dualW?: number,
  dualH?: number
): DualChannelRectPlan {
  const safeRawW = Math.max(2, Math.round(rawW));
  const safeRawH = Math.max(2, Math.round(rawH));

  if (alphaLayout === 'none') {
    return {
      isSplitDual: false,
      rgbRect: [0, 0, safeRawW, safeRawH],
      alphaRect: [0, 0, safeRawW, safeRawH],
      outW: safeRawW,
      outH: safeRawH,
    };
  }

  const isExplicitSide =
    alphaLayout === 'alpha-right' ||
    alphaLayout === 'alpha-left' ||
    alphaLayout === 'alpha-top' ||
    alphaLayout === 'alpha-bottom';

  // 1. Exact box metadata from VAP (`vapc`) or YYEVA (`yyev`)
  if (vapMeta && Array.isArray(vapMeta.c) && vapMeta.c.length >= 4 && Array.isArray(vapMeta.a) && vapMeta.a.length >= 4) {
    const sx = vapMeta.videoW && vapMeta.videoW > 0 ? safeRawW / vapMeta.videoW : 1;
    const sy = vapMeta.videoH && vapMeta.videoH > 0 ? safeRawH / vapMeta.videoH : 1;
    const clampRect = (r: number[]): [number, number, number, number] => {
      const x = Math.max(0, Math.min(safeRawW - 1, Math.round((r[0] || 0) * sx)));
      const y = Math.max(0, Math.min(safeRawH - 1, Math.round((r[1] || 0) * sy)));
      const w = Math.max(1, Math.min(safeRawW - x, Math.round((r[2] || safeRawW) * sx)));
      const h = Math.max(1, Math.min(safeRawH - y, Math.round((r[3] || safeRawH) * sy)));
      return [x, y, w, h];
    };
    let rgbRect = clampRect(vapMeta.c);
    let alphaRect = clampRect(vapMeta.a);

    const metaSide = mapMetaAlphaSideToBatchLayout(
      vapMeta.alphaLayout || inferAlphaSideFromRects(vapMeta.a, vapMeta.c)
    );
    const matchesMetaSide = !isExplicitSide || alphaLayout === metaSide;
    const isMetaHoriz = metaSide === 'alpha-left' || metaSide === 'alpha-right';
    const isUserHoriz = alphaLayout === 'alpha-left' || alphaLayout === 'alpha-right';
    const isSameAxisOpposite =
      isExplicitSide && alphaLayout !== metaSide && isMetaHoriz === isUserHoriz;

    // If user switched to an orthogonal axis (e.g. from horizontal auto-guess to Top/Bottom),
    // fall through to heuristic split in the requested axis below unless same-axis symmetric swap applies.
    if (matchesMetaSide || isSameAxisOpposite) {
      if (isSameAxisOpposite) {
        const tmp = rgbRect;
        rgbRect = alphaRect;
        alphaRect = tmp;
      }

      const outW =
        dualW && dualW > 0 && dualW <= rgbRect[2] ? Math.max(2, Math.round(dualW)) : Math.max(2, rgbRect[2]);
      const outH =
        dualH && dualH > 0 && dualH <= rgbRect[3] ? Math.max(2, Math.round(dualH)) : Math.max(2, rgbRect[3]);
      return {
        isSplitDual: true,
        rgbRect: [rgbRect[0], rgbRect[1], outW, outH],
        alphaRect,
        outW,
        outH,
      };
    }
  }

  // 2. Side-by-side, top/bottom, or VAP packed dual heuristic when box metadata is unavailable or overridden
  const isDualByFormat = format === 'vap' || format === 'yyeva' || format === 'dual';
  const detectedIsExplicit =
    detectedLayout === 'alpha-right' ||
    detectedLayout === 'alpha-left' ||
    detectedLayout === 'alpha-top' ||
    detectedLayout === 'alpha-bottom';
  const shouldSplit = isExplicitSide || (alphaLayout === 'auto' && (isDualByFormat || detectedIsExplicit));

  if (!shouldSplit) {
    return {
      isSplitDual: false,
      rgbRect: [0, 0, safeRawW, safeRawH],
      alphaRect: [0, 0, safeRawW, safeRawH],
      outW: safeRawW,
      outH: safeRawH,
    };
  }

  const effectiveSide: Exclude<BatchAlphaLayout, 'auto' | 'none'> = isExplicitSide
    ? alphaLayout
    : detectedIsExplicit
      ? detectedLayout!
      : 'alpha-right';

  const isVertical = effectiveSide === 'alpha-top' || effectiveSide === 'alpha-bottom';

  if (isVertical) {
    // VAP packed vertical half-res alpha signature: total height ~ 1.5x content height
    if (format === 'vap' && !dualH && safeRawH >= 6 && Math.abs(safeRawH / safeRawW - 1.5) < 0.14) {
      const ch = Math.max(2, Math.min(safeRawH - 2, even(Math.round(((safeRawH - 4) * 2) / 3))));
      const cw = safeRawW;
      const aw = Math.max(1, Math.floor(cw / 2));
      const ah = Math.max(1, Math.min(safeRawH - ch, Math.floor(ch / 2)));
      const rgbRect: [number, number, number, number] =
        effectiveSide === 'alpha-bottom' ? [0, 0, cw, ch] : [0, safeRawH - ch, cw, ch];
      const alphaRect: [number, number, number, number] =
        effectiveSide === 'alpha-bottom' ? [0, safeRawH - ah, aw, ah] : [0, 0, aw, ah];
      return {
        isSplitDual: true,
        rgbRect,
        alphaRect,
        outW: cw,
        outH: ch,
      };
    }

    // Standard 50/50 vertical split (Alpha Top or Alpha Bottom)
    const halfH = Math.max(2, Math.floor(safeRawH / 2));
    const outW =
      dualW && dualW > 0 ? Math.max(2, Math.min(safeRawW, Math.round(dualW))) : safeRawW;
    const outH =
      dualH && dualH > 0 && dualH <= halfH ? Math.max(2, Math.round(dualH)) : halfH;

    const rgbRect: [number, number, number, number] =
      effectiveSide === 'alpha-bottom' ? [0, 0, outW, outH] : [0, halfH, outW, outH];
    const alphaRect: [number, number, number, number] =
      effectiveSide === 'alpha-bottom' ? [0, halfH, outW, outH] : [0, 0, outW, outH];

    return {
      isSplitDual: true,
      rgbRect,
      alphaRect,
      outW,
      outH,
    };
  }

  // VAP packed horizontal half-res alpha signature: total width is ~1.5x content width
  if (format === 'vap' && !dualW && safeRawW >= 6 && Math.abs(safeRawW / safeRawH - 1.5) < 0.14) {
    const cw = Math.max(2, Math.min(safeRawW - 2, even(Math.round(((safeRawW - 4) * 2) / 3))));
    const ch = safeRawH;
    const aw = Math.max(1, Math.min(safeRawW - cw, Math.floor(cw / 2)));
    const ah = Math.max(1, Math.floor(ch / 2));
    const rgbRect: [number, number, number, number] =
      effectiveSide === 'alpha-right' ? [0, 0, cw, ch] : [safeRawW - cw, 0, cw, ch];
    const alphaRect: [number, number, number, number] =
      effectiveSide === 'alpha-right' ? [safeRawW - aw, 0, aw, ah] : [0, 0, aw, ah];
    return {
      isSplitDual: true,
      rgbRect,
      alphaRect,
      outW: cw,
      outH: ch,
    };
  }

  // Standard 50/50 horizontal split (YYEVA & Dual Alpha MP4)
  const halfW = Math.max(2, Math.floor(safeRawW / 2));
  const outW =
    dualW && dualW > 0 && dualW <= halfW ? Math.max(2, Math.round(dualW)) : halfW;
  const outH =
    dualH && dualH > 0 ? Math.max(2, Math.min(safeRawH, Math.round(dualH))) : safeRawH;

  const rgbRect: [number, number, number, number] =
    effectiveSide === 'alpha-right' ? [0, 0, outW, outH] : [halfW, 0, outW, outH];
  const alphaRect: [number, number, number, number] =
    effectiveSide === 'alpha-right' ? [halfW, 0, outW, outH] : [0, 0, outW, outH];

  return {
    isSplitDual: true,
    rgbRect,
    alphaRect,
    outW,
    outH,
  };
}

/**
 * Composites RGB pixels with a grayscale alpha mask buffer using Rec.601 luminance,
 * video compression noise floor/ceiling clamping, and premultiplied-alpha color recovery.
 */
export function compositeDualChannelRgba(
  rgbRgba: Uint8ClampedArray | Uint8Array,
  alphaRgba: Uint8ClampedArray | Uint8Array
): Uint8ClampedArray<ArrayBuffer> {
  const out = new Uint8ClampedArray(rgbRgba.length);
  for (let p = 0; p < rgbRgba.length; p += 4) {
    const rawA = (alphaRgba[p] * 77 + alphaRgba[p + 1] * 150 + alphaRgba[p + 2] * 29) >> 8;
    const a = rawA <= 2 ? 0 : rawA >= 253 ? 255 : rawA;
    if (a === 0) {
      out[p] = 0;
      out[p + 1] = 0;
      out[p + 2] = 0;
      out[p + 3] = 0;
    } else if (a < 255) {
      const k = 255 / a;
      out[p] = Math.min(255, Math.round(rgbRgba[p] * k));
      out[p + 1] = Math.min(255, Math.round(rgbRgba[p + 1] * k));
      out[p + 2] = Math.min(255, Math.round(rgbRgba[p + 2] * k));
      out[p + 3] = a;
    } else {
      out[p] = rgbRgba[p];
      out[p + 1] = rgbRgba[p + 1];
      out[p + 2] = rgbRgba[p + 2];
      out[p + 3] = 255;
    }
  }
  return out;
}

let _batchAlphaGL: {
  cv: HTMLCanvasElement;
  gl: WebGLRenderingContext;
  tx: WebGLTexture;
  uC: WebGLUniformLocation | null;
  uA: WebGLUniformLocation | null;
} | false | null = null;

function getBatchAlphaGL() {
  if (_batchAlphaGL !== null) return _batchAlphaGL;
  if (typeof document === 'undefined') return (_batchAlphaGL = false);
  try {
    const cv = document.createElement('canvas');
    const gl = cv.getContext('webgl', {
      alpha: true,
      premultipliedAlpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      preserveDrawingBuffer: true,
    });
    if (!gl) return (_batchAlphaGL = false);
    const vs = gl.createShader(gl.VERTEX_SHADER)!;
    gl.shaderSource(
      vs,
      'attribute vec2 p;varying vec2 u;void main(){u=p;gl_Position=vec4(p.x*2.0-1.0,1.0-p.y*2.0,0.0,1.0);}'
    );
    gl.compileShader(vs);
    const fs = gl.createShader(gl.FRAGMENT_SHADER)!;
    gl.shaderSource(
      fs,
      'precision mediump float;varying vec2 u;uniform sampler2D t;uniform vec4 cR;uniform vec4 aR;void main(){vec4 c=texture2D(t,cR.xy+u*cR.zw);vec4 am=texture2D(t,aR.xy+u*aR.zw);float rA=(am.r*77.0+am.g*150.0+am.b*29.0)/256.0;float a=rA<=0.008?0.0:(rA>=0.992?1.0:rA);vec3 rgb=(a>0.004&&a<0.996)?clamp(c.rgb/a,0.0,1.0):c.rgb;gl_FragColor=vec4(rgb,a);}'
    );
    gl.compileShader(fs);
    const pr = gl.createProgram()!;
    gl.attachShader(pr, vs);
    gl.attachShader(pr, fs);
    gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return (_batchAlphaGL = false);
    gl.useProgram(pr);
    const bf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, bf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1, 1]), gl.STATIC_DRAW);
    const pl = gl.getAttribLocation(pr, 'p');
    gl.enableVertexAttribArray(pl);
    gl.vertexAttribPointer(pl, 2, gl.FLOAT, false, 0, 0);
    const tx = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tx);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    _batchAlphaGL = {
      cv,
      gl,
      tx,
      uC: gl.getUniformLocation(pr, 'cR'),
      uA: gl.getUniformLocation(pr, 'aR'),
    };
  } catch {
    _batchAlphaGL = false;
  }
  return _batchAlphaGL;
}

function drawBatchDualAlphaWebGL(
  src: any,
  srcW: number,
  srcH: number,
  rgbRect: [number, number, number, number],
  alphaRect: [number, number, number, number],
  outCtx: CanvasRenderingContext2D,
  outW: number,
  outH: number
): boolean {
  const g = getBatchAlphaGL();
  if (!g || g.gl.isContextLost()) return false;
  try {
    const { cv, gl, tx, uC, uA } = g;
    if (cv.width !== outW || cv.height !== outH) {
      cv.width = outW;
      cv.height = outH;
      gl.viewport(0, 0, outW, outH);
    }
    gl.bindTexture(gl.TEXTURE_2D, tx);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    gl.uniform4f(uC, rgbRect[0] / srcW, rgbRect[1] / srcH, rgbRect[2] / srcW, rgbRect[3] / srcH);
    gl.uniform4f(uA, alphaRect[0] / srcW, alphaRect[1] / srcH, alphaRect[2] / srcW, alphaRect[3] / srcH);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    outCtx.clearRect(0, 0, outW, outH);
    outCtx.drawImage(cv, 0, 0, outW, outH);
    return true;
  } catch {
    return false;
  }
}

let _batchAlphaGrayGL: {
  cv: HTMLCanvasElement;
  gl: WebGLRenderingContext;
  tx: WebGLTexture;
} | false | null = null;

function getBatchAlphaGrayGL() {
  if (_batchAlphaGrayGL !== null) return _batchAlphaGrayGL;
  if (typeof document === 'undefined') return (_batchAlphaGrayGL = false);
  try {
    const cv = document.createElement('canvas');
    const gl = cv.getContext('webgl', {
      alpha: false,
      premultipliedAlpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      preserveDrawingBuffer: true,
    });
    if (!gl) return (_batchAlphaGrayGL = false);
    const vs = gl.createShader(gl.VERTEX_SHADER)!;
    gl.shaderSource(
      vs,
      'attribute vec2 p;varying vec2 u;void main(){u=p;gl_Position=vec4(p.x*2.0-1.0,1.0-p.y*2.0,0.0,1.0);}'
    );
    gl.compileShader(vs);
    const fs = gl.createShader(gl.FRAGMENT_SHADER)!;
    gl.shaderSource(
      fs,
      'precision mediump float;varying vec2 u;uniform sampler2D t;void main(){float a=texture2D(t,u).a;gl_FragColor=vec4(a,a,a,1.0);}'
    );
    gl.compileShader(fs);
    const pr = gl.createProgram()!;
    gl.attachShader(pr, vs);
    gl.attachShader(pr, fs);
    gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return (_batchAlphaGrayGL = false);
    gl.useProgram(pr);
    const bf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, bf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1, 1]), gl.STATIC_DRAW);
    const pl = gl.getAttribLocation(pr, 'p');
    gl.enableVertexAttribArray(pl);
    gl.vertexAttribPointer(pl, 2, gl.FLOAT, false, 0, 0);
    const tx = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tx);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    _batchAlphaGrayGL = { cv, gl, tx };
  } catch {
    _batchAlphaGrayGL = false;
  }
  return _batchAlphaGrayGL;
}

function drawBatchAlphaGrayscaleWebGL(
  src: HTMLCanvasElement,
  dstCtx: CanvasRenderingContext2D,
  dx: number,
  dy: number,
  dw: number,
  dh: number
): boolean {
  const g = getBatchAlphaGrayGL();
  if (!g || g.gl.isContextLost()) return false;
  try {
    const { cv, gl, tx } = g;
    if (cv.width !== dw || cv.height !== dh) {
      cv.width = dw;
      cv.height = dh;
      gl.viewport(0, 0, dw, dh);
    }
    gl.bindTexture(gl.TEXTURE_2D, tx);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    dstCtx.drawImage(cv, dx, dy, dw, dh);
    return true;
  } catch {
    return false;
  }
}

interface FastBatchMp4Sample {
  offset: number;
  size: number;
  ptsUs: number;
  durationUs: number;
  isKey: boolean;
}

interface FastBatchMp4Demux {
  codec: string;
  description?: Uint8Array;
  width: number;
  height: number;
  durationSec: number;
  samples: FastBatchMp4Sample[];
  sortedPtsUs: Float64Array;
}

function parseBatchMp4FastDemux(u: Uint8Array): FastBatchMp4Demux | null {
  try {
    if (!u || u.length < 16) return null;
    const dv = new DataView(u.buffer, u.byteOffset, u.byteLength);
    const tag4 = (a: number) => String.fromCharCode(u[a], u[a + 1], u[a + 2], u[a + 3]);
    if (tag4(4) !== 'ftyp') return null;

    let moovS = -1;
    let moovE = -1;
    let hasFrag = false;
    const iterBoxes = (start: number, end: number, cb: (ty: string, ds: number, de: number) => boolean | void) => {
      let p = start;
      while (p + 8 <= end) {
        let sz = dv.getUint32(p);
        const ty = tag4(p + 4);
        let hdr = 8;
        if (sz === 1) {
          if (p + 16 > end) break;
          sz = dv.getUint32(p + 8) * 4294967296 + dv.getUint32(p + 12);
          hdr = 16;
        } else if (sz === 0) {
          sz = end - p;
        }
        if (sz < hdr || p + sz > end) break;
        if (cb(ty, p + hdr, p + sz) === true) return;
        p += sz;
      }
    };

    iterBoxes(0, u.length, (ty, ds, de) => {
      if (ty === 'moov') { moovS = ds; moovE = de; }
      else if (ty === 'moof') { hasFrag = true; return true; }
    });
    if (hasFrag || moovS < 0) return null;

    interface BatchVTrack { timescale: number; mdhdDur: number; boxes: Record<string, [number, number]>; }
    let vTrack: BatchVTrack | null = null;
    const setVTrack = (vt: BatchVTrack) => { vTrack = vt; };
    iterBoxes(moovS, moovE, (ty, ds, de) => {
      if (ty === 'mvex') { hasFrag = true; return true; }
      if (ty !== 'trak' || vTrack) return;
      let mdiaS = -1, mdiaE = -1;
      iterBoxes(ds, de, (cty, cs, ce) => { if (cty === 'mdia') { mdiaS = cs; mdiaE = ce; } });
      if (mdiaS < 0) return;
      let hType = '', timescale = 0, mdhdDur = 0, minfS = -1, minfE = -1;
      iterBoxes(mdiaS, mdiaE, (cty, cs, ce) => {
        if (cty === 'mdhd') {
          const ver = u[cs];
          if (ver === 0 && ce - cs >= 20) { timescale = dv.getUint32(cs + 12); mdhdDur = dv.getUint32(cs + 16); }
          else if (ver === 1 && ce - cs >= 32) {
            timescale = dv.getUint32(cs + 20);
            mdhdDur = dv.getUint32(cs + 24) * 4294967296 + dv.getUint32(cs + 28);
          }
        } else if (cty === 'hdlr' && ce - cs >= 12) hType = tag4(cs + 8);
        else if (cty === 'minf') { minfS = cs; minfE = ce; }
      });
      if (hType !== 'vide' || minfS < 0) return;
      let stblS = -1, stblE = -1;
      iterBoxes(minfS, minfE, (cty, cs, ce) => { if (cty === 'stbl') { stblS = cs; stblE = ce; } });
      if (stblS < 0) return;
      const boxes: Record<string, [number, number]> = {};
      iterBoxes(stblS, stblE, (cty, cs, ce) => { boxes[cty] = [cs, ce]; });
      setVTrack({ timescale, mdhdDur, boxes });
    });

    const foundTrack = vTrack as BatchVTrack | null;
    if (hasFrag || !foundTrack || !foundTrack.timescale) return null;
    const { timescale, mdhdDur, boxes } = foundTrack;
    if (!boxes.stsd || !boxes.stts || !boxes.stsc || (!boxes.stsz && !boxes.stz2) || (!boxes.stco && !boxes.co64)) return null;

    let codec = '', description: Uint8Array | undefined, width = 0, height = 0;
    {
      const [s, e] = boxes.stsd;
      if (e - s < 16 || dv.getUint32(s + 4) < 1) return null;
      const es = s + 8, eSize = dv.getUint32(es), eType = tag4(es + 4);
      if (es + eSize > e || eSize < 86) return null;
      width = dv.getUint16(es + 32);
      height = dv.getUint16(es + 34);
      let cfg: { ty: string; data: Uint8Array } | null = null;
      iterBoxes(es + 86, es + eSize, (cty, cs, ce) => {
        if (cty === 'avcC' || cty === 'hvcC' || cty === 'vpcC' || cty === 'av1C') cfg = { ty: cty, data: u.slice(cs, ce) };
      });
      if ((eType === 'avc1' || eType === 'avc3') && cfg && (cfg as any).ty === 'avcC' && (cfg as any).data.length >= 4) {
        const d: Uint8Array = (cfg as any).data;
        const hex = (b: number) => b.toString(16).padStart(2, '0').toUpperCase();
        codec = `${eType === 'avc3' ? 'avc3' : 'avc1'}.${hex(d[1])}${hex(d[2])}${hex(d[3])}`;
        description = d;
      } else if ((eType === 'hvc1' || eType === 'hev1') && cfg && (cfg as any).ty === 'hvcC' && (cfg as any).data.length >= 13) {
        const d: Uint8Array = (cfg as any).data;
        const pSpace = ['', 'A', 'B', 'C'][(d[1] >> 6) & 3], tier = (d[1] & 0x20) ? 'H' : 'L', pIdc = d[1] & 0x1F;
        const compat = ((d[2] << 24) | (d[3] << 16) | (d[4] << 8) | d[5]) >>> 0;
        let rev = 0; for (let b = 0; b < 32; b++) rev = ((rev << 1) | ((compat >>> b) & 1)) >>> 0;
        let cEnd = 11; while (cEnd > 6 && d[cEnd] === 0) cEnd--;
        const cParts: string[] = []; for (let k = 6; k <= cEnd; k++) cParts.push(d[k].toString(16).toUpperCase());
        codec = `${eType}.${pSpace}${pIdc}.${rev.toString(16).toUpperCase()}.${tier}${d[12]}.${cParts.join('.')}`;
        description = d;
      } else return null;
    }

    let sampleCount = 0;
    let sizes: Uint32Array;
    if (boxes.stsz) {
      const [s, e] = boxes.stsz;
      const fixedSize = dv.getUint32(s + 4);
      sampleCount = dv.getUint32(s + 8);
      if (!sampleCount || sampleCount > 500000) return null;
      sizes = new Uint32Array(sampleCount);
      if (fixedSize > 0) sizes.fill(fixedSize);
      else {
        if (e - s < 12 + sampleCount * 4) return null;
        for (let i = 0; i < sampleCount; i++) sizes[i] = dv.getUint32(s + 12 + i * 4);
      }
    } else {
      const [s, e] = boxes.stz2;
      const fs = u[s + 7];
      sampleCount = dv.getUint32(s + 8);
      if (!sampleCount || sampleCount > 500000) return null;
      sizes = new Uint32Array(sampleCount);
      const p = s + 12;
      if (fs === 16 && e - p >= sampleCount * 2) for (let i = 0; i < sampleCount; i++) sizes[i] = dv.getUint16(p + i * 2);
      else if (fs === 8 && e - p >= sampleCount) for (let i = 0; i < sampleCount; i++) sizes[i] = u[p + i];
      else return null;
    }

    let chunkCount = 0;
    let chunkOffsets: Float64Array;
    if (boxes.stco) {
      const [s, e] = boxes.stco;
      chunkCount = dv.getUint32(s + 4);
      if (e - s < 8 + chunkCount * 4) return null;
      chunkOffsets = new Float64Array(chunkCount);
      for (let i = 0; i < chunkCount; i++) chunkOffsets[i] = dv.getUint32(s + 8 + i * 4);
    } else {
      const [s, e] = boxes.co64!;
      chunkCount = dv.getUint32(s + 4);
      if (e - s < 8 + chunkCount * 8) return null;
      chunkOffsets = new Float64Array(chunkCount);
      for (let i = 0; i < chunkCount; i++) chunkOffsets[i] = dv.getUint32(s + 8 + i * 8) * 4294967296 + dv.getUint32(s + 12 + i * 8);
    }

    const sampleOffsets = new Float64Array(sampleCount);
    {
      const [s, e] = boxes.stsc;
      const cnt = dv.getUint32(s + 4);
      if (cnt < 1 || e - s < 8 + cnt * 12) return null;
      const entries: { firstChunk: number; spc: number; sdi: number }[] = [];
      for (let i = 0; i < cnt; i++) {
        const off = s + 8 + i * 12;
        entries.push({ firstChunk: dv.getUint32(off), spc: dv.getUint32(off + 4), sdi: dv.getUint32(off + 8) });
      }
      let sIdx = 0, eIdx = 0;
      for (let c = 0; c < chunkCount && sIdx < sampleCount; c++) {
        const cNum = c + 1;
        while (eIdx + 1 < entries.length && cNum >= entries[eIdx + 1].firstChunk) eIdx++;
        const ent = entries[eIdx];
        if (ent.sdi !== 1) return null;
        let curOff = chunkOffsets[c];
        for (let k = 0; k < ent.spc && sIdx < sampleCount; k++) {
          if (curOff + sizes[sIdx] > u.length) return null;
          sampleOffsets[sIdx] = curOff;
          curOff += sizes[sIdx];
          sIdx++;
        }
      }
      if (sIdx !== sampleCount) return null;
    }

    const dtsTicks = new Float64Array(sampleCount);
    const durTicks = new Uint32Array(sampleCount);
    let totalDts = 0;
    {
      const [s, e] = boxes.stts;
      const cnt = dv.getUint32(s + 4);
      if (e - s < 8 + cnt * 8) return null;
      let sIdx = 0, dts = 0;
      for (let i = 0; i < cnt && sIdx < sampleCount; i++) {
        const sc = dv.getUint32(s + 8 + i * 8), sd = dv.getUint32(s + 12 + i * 8);
        for (let k = 0; k < sc && sIdx < sampleCount; k++) { dtsTicks[sIdx] = dts; durTicks[sIdx] = sd || 1; dts += sd; sIdx++; }
      }
      totalDts = dts;
    }

    const ctsTicks = new Int32Array(sampleCount);
    if (boxes.ctts) {
      const [s, e] = boxes.ctts;
      const ver = u[s], cnt = dv.getUint32(s + 4);
      if (e - s >= 8 + cnt * 8) {
        let sIdx = 0;
        for (let i = 0; i < cnt && sIdx < sampleCount; i++) {
          const sc = dv.getUint32(s + 8 + i * 8);
          const co = ver === 1 ? dv.getInt32(s + 12 + i * 8) : dv.getUint32(s + 12 + i * 8);
          for (let k = 0; k < sc && sIdx < sampleCount; k++) { ctsTicks[sIdx] = co; sIdx++; }
        }
      }
    }

    const isKey = new Uint8Array(sampleCount);
    if (boxes.stss) {
      const [s, e] = boxes.stss;
      const cnt = dv.getUint32(s + 4);
      for (let i = 0; i < cnt && s + 8 + i * 4 + 4 <= e; i++) {
        const sn = dv.getUint32(s + 8 + i * 4);
        if (sn >= 1 && sn <= sampleCount) isKey[sn - 1] = 1;
      }
    } else isKey.fill(1);
    isKey[0] = 1;

    let minPts = Infinity;
    for (let i = 0; i < sampleCount; i++) {
      const pt = dtsTicks[i] + ctsTicks[i];
      if (pt < minPts) minPts = pt;
    }
    if (!Number.isFinite(minPts)) minPts = 0;

    const samples: FastBatchMp4Sample[] = new Array(sampleCount);
    const sortedPtsUs = new Float64Array(sampleCount);
    for (let i = 0; i < sampleCount; i++) {
      const ptsUs = Math.round(((dtsTicks[i] + ctsTicks[i] - minPts) * 1e6) / timescale);
      const durationUs = Math.max(1000, Math.round((durTicks[i] * 1e6) / timescale));
      samples[i] = { offset: sampleOffsets[i], size: sizes[i], ptsUs, durationUs, isKey: isKey[i] === 1 };
      sortedPtsUs[i] = ptsUs;
    }
    sortedPtsUs.sort();
    const durationSec = totalDts > 0 ? totalDts / timescale : mdhdDur > 0 ? mdhdDur / timescale : 2;
    return { codec, description, width, height, durationSec, samples, sortedPtsUs };
  } catch {
    return null;
  }
}

async function decodeVideoFramesWithWebCodecs(
  blob: Blob,
  meta: BatchSourceMeta,
  alphaLayout: BatchAlphaLayout,
  dualW?: number,
  dualH?: number
): Promise<DecodedFrameSequence | null> {
  const VD = typeof window !== 'undefined' ? (window as any).VideoDecoder : undefined;
  const EVC = typeof window !== 'undefined' ? (window as any).EncodedVideoChunk : undefined;
  if (typeof VD !== 'function' || typeof EVC !== 'function' || blob.size > 250 * 1024 * 1024) return null;

  const bytes = new Uint8Array(await blob.arrayBuffer());
  const demux = parseBatchMp4FastDemux(bytes);
  if (!demux || !demux.samples.length || !demux.width || !demux.height) return null;

  let decCfg: any = null;
  const codeCands = [demux.codec];
  if (demux.codec.startsWith('avc3.')) codeCands.push(`avc1.${demux.codec.slice(5)}`);
  for (const codec of codeCands) {
    for (const hw of ['prefer-hardware', undefined] as const) {
      const cand: any = { codec, ...(demux.description ? { description: demux.description } : {}), optimizeForLatency: false };
      if (hw) cand.hardwareAcceleration = hw;
      try {
        const sup = await VD.isConfigSupported(cand);
        if (sup && sup.supported) { decCfg = cand; break; }
      } catch {}
    }
    if (decCfg) break;
  }
  if (!decCfg) return null;

  const rawW = Math.max(2, demux.width || meta.rawVideoWidth || meta.width || 500);
  const rawH = Math.max(2, demux.height || meta.rawVideoHeight || meta.height || 500);
  const dur = demux.durationSec > 0 ? demux.durationSec : meta.durationSec || 2;
  const targetFps = Math.max(8, Math.min(30, meta.fps || 24));
  const totalFrames = Math.max(1, Math.min(300, Math.round(dur * targetFps)));

  const rectPlan = resolveDualChannelRects(
    rawW,
    rawH,
    meta.format,
    alphaLayout,
    meta.vapMeta,
    meta.detectedLayout,
    dualW,
    dualH
  );
  const { isSplitDual, rgbRect, alphaRect, outW, outH } = rectPlan;

  const targetPtsList: number[] = [];
  const sortedPts = demux.sortedPtsUs;
  for (let i = 0; i < totalFrames; i++) {
    const seekT = Math.min(Math.max(0, dur - 0.005), (i + 0.5) / Math.max(1, targetFps));
    const targetUs = Math.round(seekT * 1e6);
    let lo = 0, hi = sortedPts.length - 1, ans = 0;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (sortedPts[mid] <= targetUs + 500) { ans = mid; lo = mid + 1; }
      else hi = mid - 1;
    }
    targetPtsList.push(sortedPts[ans] || 0);
  }

  let tmpCvs: HTMLCanvasElement | null = null;
  let tmpCtx: CanvasRenderingContext2D | null = null;
  const ensureTmp = () => {
    if (!tmpCvs) {
      tmpCvs = document.createElement('canvas');
      tmpCvs.width = outW;
      tmpCvs.height = outH;
      tmpCtx = tmpCvs.getContext('2d', { willReadFrequently: true });
    }
    return tmpCtx!;
  };

  const renderFrameToCanvas = (vf: any): HTMLCanvasElement => {
    const outCvs = document.createElement('canvas');
    outCvs.width = outW;
    outCvs.height = outH;
    const outCtx = outCvs.getContext('2d')!;
    if (isSplitDual) {
      const glOk = drawBatchDualAlphaWebGL(vf, rawW, rawH, rgbRect, alphaRect, outCtx, outW, outH);
      if (!glOk) {
        const tc = ensureTmp();
        tc.clearRect(0, 0, outW, outH);
        tc.drawImage(vf, rgbRect[0], rgbRect[1], rgbRect[2], rgbRect[3], 0, 0, outW, outH);
        const rgbData = tc.getImageData(0, 0, outW, outH);
        tc.clearRect(0, 0, outW, outH);
        tc.drawImage(vf, alphaRect[0], alphaRect[1], alphaRect[2], alphaRect[3], 0, 0, outW, outH);
        const alphaData = tc.getImageData(0, 0, outW, outH);
        const comp = compositeDualChannelRgba(rgbData.data, alphaData.data);
        const outImgData = outCtx.createImageData(outW, outH);
        outImgData.data.set(comp);
        outCtx.putImageData(outImgData, 0, 0);
      }
    } else {
      outCtx.drawImage(vf, 0, 0, outW, outH);
    }
    return outCvs;
  };

  const readyQueue: { frame: any; ptsUs: number }[] = [];
  let decErr: any = null;
  let notify: (() => void) | null = null;
  const wake = () => { if (notify) { const f = notify; notify = null; f(); } };

  const dec = new VD({
    output(vf: any) {
      readyQueue.push({ frame: vf, ptsUs: Number.isFinite(vf.timestamp) ? vf.timestamp : 0 });
      wake();
    },
    error(e: any) {
      decErr = e || new Error('VideoDecoder failed');
      wake();
    },
  });
  dec.configure(decCfg);

  let nextIdx = 0;
  let flushStarted = false;
  let flushDone = false;
  const feed = () => {
    if (decErr || dec.state !== 'configured') return;
    while (nextIdx < demux.samples.length && dec.decodeQueueSize < 8 && readyQueue.length < 12) {
      const s = demux.samples[nextIdx];
      dec.decode(
        new EVC({
          type: nextIdx === 0 || s.isKey ? 'key' : 'delta',
          timestamp: s.ptsUs,
          duration: s.durationUs,
          data: bytes.subarray(s.offset, s.offset + s.size),
        })
      );
      nextIdx++;
    }
    if (nextIdx >= demux.samples.length && !flushStarted && dec.state === 'configured') {
      flushStarted = true;
      dec.flush().catch((e: any) => { decErr = decErr || e; }).finally(() => { flushDone = true; wake(); });
    }
  };

  const frames: HTMLCanvasElement[] = [];
  let curFrame: any = null;
  let curPtsUs = -1;
  let lastRenderedPtsUs = -1;
  let lastCanvas: HTMLCanvasElement | null = null;
  let sliceStart = typeof performance !== 'undefined' ? performance.now() : Date.now();

  try {
    for (let i = 0; i < targetPtsList.length; i++) {
      const wantPts = targetPtsList[i];
      while (!decErr && !(curFrame && Math.abs(curPtsUs - wantPts) <= 500)) {
        if (readyQueue.length > 0) {
          const item = readyQueue[0];
          if (item.ptsUs <= wantPts + 500 || !curFrame) {
            readyQueue.shift();
            if (curFrame) { try { curFrame.close(); } catch {} }
            curFrame = item.frame;
            curPtsUs = item.ptsUs;
            if (item.ptsUs > wantPts + 500) break;
            continue;
          } else {
            break;
          }
        }
        if (flushDone && dec.decodeQueueSize === 0) break;
        feed();
        if (readyQueue.length === 0 && !decErr) {
          await new Promise<void>((res) => {
            const tm = setTimeout(res, 4000);
            notify = () => { clearTimeout(tm); res(); };
          });
          sliceStart = typeof performance !== 'undefined' ? performance.now() : Date.now();
        }
      }
      if (decErr || !curFrame) return null;
      if (lastCanvas && lastRenderedPtsUs === curPtsUs) {
        const cloneCvs = document.createElement('canvas');
        cloneCvs.width = outW;
        cloneCvs.height = outH;
        cloneCvs.getContext('2d')!.drawImage(lastCanvas, 0, 0);
        frames.push(cloneCvs);
      } else {
        const cvs = renderFrameToCanvas(curFrame);
        lastCanvas = cvs;
        lastRenderedPtsUs = curPtsUs;
        frames.push(cvs);
      }
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      if (now - sliceStart >= BATCH_YIELD_MS) {
        await yieldToMain();
        sliceStart = typeof performance !== 'undefined' ? performance.now() : Date.now();
      }
    }

    if (!frames.length) return null;
    return {
      width: outW,
      height: outH,
      fps: targetFps,
      durationSec: dur,
      hasAudio: meta.hasAudio,
      frames,
    };
  } finally {
    for (const item of readyQueue) { try { item.frame.close(); } catch {} }
    if (curFrame) { try { curFrame.close(); } catch {} }
    try { if (dec.state !== 'closed') dec.close(); } catch {}
  }
}

async function decodeVideoFramesToCanvases(
  blob: Blob,
  meta: BatchSourceMeta,
  alphaLayout: BatchAlphaLayout,
  dualW?: number,
  dualH?: number
): Promise<DecodedFrameSequence> {
  if (
    meta.format === 'mp4' ||
    meta.format === 'mov' ||
    meta.format === 'vap' ||
    meta.format === 'yyeva' ||
    meta.format === 'dual'
  ) {
    const fastSeq = await decodeVideoFramesWithWebCodecs(blob, meta, alphaLayout, dualW, dualH).catch(() => null);
    if (fastSeq && fastSeq.frames.length > 0) return fastSeq;
  }

  const typedBlob =
    !blob.type &&
    (meta.format === 'vap' ||
      meta.format === 'yyeva' ||
      meta.format === 'mp4' ||
      meta.format === 'dual' ||
      (blob instanceof File && /\.(vap|yyeva|mp4|m4v)$/i.test(blob.name)))
      ? blob.slice(0, blob.size, 'video/mp4')
      : !blob.type && (meta.format === 'mov' || (blob instanceof File && /\.mov$/i.test(blob.name)))
        ? blob.slice(0, blob.size, 'video/quicktime')
        : blob;
  const url = URL.createObjectURL(typedBlob);
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  video.src = url;

  try {
    await new Promise<void>((resolve, reject) => {
      const t = setTimeout(() => resolve(), 6000);
      video.onloadeddata = () => {
        clearTimeout(t);
        resolve();
      };
      video.onerror = () => {
        clearTimeout(t);
        reject(new Error('Failed to load video stream'));
      };
    });

    const rawW = Math.max(2, video.videoWidth || meta.rawVideoWidth || meta.width || 500);
    const rawH = Math.max(2, video.videoHeight || meta.rawVideoHeight || meta.height || 500);
    const dur = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : meta.durationSec || 2;
    const targetFps = Math.max(8, Math.min(30, meta.fps || 24));
    const totalFrames = Math.max(1, Math.min(300, Math.round(dur * targetFps)));

    const rectPlan = resolveDualChannelRects(
      rawW,
      rawH,
      meta.format,
      alphaLayout,
      meta.vapMeta,
      meta.detectedLayout,
      dualW,
      dualH
    );
    const { isSplitDual, rgbRect, alphaRect, outW, outH } = rectPlan;

    const tmpCvs = document.createElement('canvas');
    tmpCvs.width = outW;
    tmpCvs.height = outH;
    const tmpCtx = tmpCvs.getContext('2d', { willReadFrequently: true })!;

    const frames: HTMLCanvasElement[] = [];
    let sliceStart = typeof performance !== 'undefined' ? performance.now() : Date.now();
    for (let i = 0; i < totalFrames; i++) {
      const seekT = Math.min(Math.max(0, dur - 0.005), (i + 0.5) / Math.max(1, targetFps));
      if (Math.abs(video.currentTime - seekT) > 0.001 || video.readyState < 2) {
        await new Promise<void>((resolve) => {
          let settled = false;
          const finish = () => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            video.removeEventListener('seeked', onReady);
            video.removeEventListener('canplay', onReady);
            resolve();
          };
          const timer = setTimeout(finish, 900);
          const onReady = () => {
            if (!video.seeking && video.readyState >= 2) finish();
          };
          video.addEventListener('seeked', onReady);
          video.addEventListener('canplay', onReady);
          try {
            video.currentTime = seekT;
            if (!video.seeking && video.readyState >= 2) finish();
          } catch {
            finish();
          }
        });
        sliceStart = typeof performance !== 'undefined' ? performance.now() : Date.now();
      }

      const outCvs = document.createElement('canvas');
      outCvs.width = outW;
      outCvs.height = outH;
      const outCtx = outCvs.getContext('2d')!;

      if (isSplitDual) {
        const glOk = drawBatchDualAlphaWebGL(
          video,
          rawW,
          rawH,
          rgbRect,
          alphaRect,
          outCtx,
          outW,
          outH
        );
        if (!glOk) {
          tmpCtx.clearRect(0, 0, outW, outH);
          tmpCtx.drawImage(
            video,
            rgbRect[0],
            rgbRect[1],
            rgbRect[2],
            rgbRect[3],
            0,
            0,
            outW,
            outH
          );
          const rgbData = tmpCtx.getImageData(0, 0, outW, outH);

          tmpCtx.clearRect(0, 0, outW, outH);
          tmpCtx.imageSmoothingEnabled = true;
          tmpCtx.imageSmoothingQuality = 'high';
          tmpCtx.drawImage(
            video,
            alphaRect[0],
            alphaRect[1],
            alphaRect[2],
            alphaRect[3],
            0,
            0,
            outW,
            outH
          );
          const alphaData = tmpCtx.getImageData(0, 0, outW, outH);
          const composited = compositeDualChannelRgba(rgbData.data, alphaData.data);
          const outImgData = outCtx.createImageData(outW, outH);
          outImgData.data.set(composited);
          outCtx.putImageData(outImgData, 0, 0);
        }
      } else {
        outCtx.drawImage(video, 0, 0, outW, outH);
      }
      frames.push(outCvs);
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      if (now - sliceStart >= BATCH_YIELD_MS) {
        await yieldToMain();
        sliceStart = typeof performance !== 'undefined' ? performance.now() : Date.now();
      }
    }

    return {
      width: outW,
      height: outH,
      fps: targetFps,
      durationSec: dur,
      hasAudio: meta.hasAudio,
      frames,
    };
  } finally {
    URL.revokeObjectURL(url);
    video.src = '';
  }
}

async function renderSvgaMovieToCanvases(movie: SvgaMovie, maxFrames = 300): Promise<HTMLCanvasElement[]> {
  const W = Math.max(2, Math.round(movie.w || 500));
  const H = Math.max(2, Math.round(movie.h || 500));
  const totalF = Math.max(1, Math.min(Math.round(movie.n || 1), maxFrames));

  const neededKeys = new Set<string>();
  for (const s of movie.sp || []) {
    if (s.key) neededKeys.add(s.key);
  }

  const imgMap: Record<string, HTMLImageElement | ImageBitmap> = {};
  const bitmapsToClose: ImageBitmap[] = [];
  const canUseBitmap = typeof createImageBitmap === 'function';

  await Promise.all(
    Object.entries(movie.im || {}).map(async ([k, raw]) => {
      if (!raw || !raw.byteLength) return;
      if (neededKeys.size > 0 && !neededKeys.has(k)) return;
      if (!isValidSvgaImageBytes(raw) && isLikelyAudioBytes(k, raw)) return;
      if (canUseBitmap) {
        try {
          const bm = await createImageBitmap(new Blob([raw.slice()]));
          imgMap[k] = bm;
          bitmapsToClose.push(bm);
          return;
        } catch {}
      }
      await new Promise<void>((resolve) => {
        const url = URL.createObjectURL(new Blob([raw.slice()]));
        const img = new Image();
        img.onload = () => {
          imgMap[k] = img;
          URL.revokeObjectURL(url);
          resolve();
        };
        img.onerror = () => {
          URL.revokeObjectURL(url);
          resolve();
        };
        img.src = url;
      });
    })
  );

  const frames: HTMLCanvasElement[] = [];
  let sliceStart = typeof performance !== 'undefined' ? performance.now() : Date.now();
  try {
    for (let f = 0; f < totalF; f++) {
      const c = document.createElement('canvas');
      c.width = W;
      c.height = H;
      const ctx = c.getContext('2d')!;
      for (const s of movie.sp || []) {
        const fe = s.fr?.[f];
        const img = imgMap[s.key];
        if (!fe || !(fe.a > 0.001) || !img) continue;
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, fe.a));
        const t = fe.t || [1, 0, 0, 1, 0, 0];
        ctx.transform(t[0] ?? 1, t[1] ?? 0, t[2] ?? 0, t[3] ?? 1, t[4] ?? 0, t[5] ?? 0);
        if (fe.clipPath && typeof Path2D !== 'undefined') {
          try {
            ctx.clip(new Path2D(fe.clipPath));
          } catch {}
        }
        const natW = (img as any).naturalWidth || (img as any).width || W;
        const natH = (img as any).naturalHeight || (img as any).height || H;
        ctx.drawImage(img, fe.x || 0, fe.y || 0, fe.w || natW, fe.h || natH);
        ctx.restore();
      }
      frames.push(c);
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      if (now - sliceStart >= BATCH_YIELD_MS) {
        await yieldToMain();
        sliceStart = typeof performance !== 'undefined' ? performance.now() : Date.now();
      }
    }
  } finally {
    for (const bm of bitmapsToClose) {
      try {
        bm.close();
      } catch {}
    }
  }
  return frames;
}

export async function decodeBatchSourceToSequence(
  item: BatchSourceItem,
  alphaLayout: BatchAlphaLayout,
  dualW?: number,
  dualH?: number
): Promise<DecodedFrameSequence> {
  const { meta } = item;

  // Video / VAP / YYEVA / Dual — stream directly from File Blob without loading entire file into RAM
  if (
    meta.format === 'mp4' ||
    meta.format === 'mov' ||
    meta.format === 'webm' ||
    meta.format === 'vap' ||
    meta.format === 'yyeva' ||
    meta.format === 'dual'
  ) {
    return decodeVideoFramesToCanvases(item.file, meta, alphaLayout, dualW, dualH);
  }

  const bytes = new Uint8Array(await item.file.arrayBuffer());

  if (meta.format === 'svga') {
    const movie =
      bytes[0] === 0x50 && bytes[1] === 0x4b
        ? await parseSvga1ZipToMovie(bytes)
        : parseMovie(pako.inflate(bytes));
    const frames = await renderSvgaMovieToCanvases(movie);
    const hasSvgaAud = Boolean(
      meta.hasAudio ||
        (movie.audiosRaw && movie.audiosRaw.length > 0) ||
        Object.entries(movie.im || {}).some(
          ([k, v]) => v && v.byteLength > 16 && !isValidSvgaImageBytes(v) && isLikelyAudioBytes(k, v)
        )
    );
    return {
      width: movie.w || meta.width,
      height: movie.h || meta.height,
      fps: movie.fps || meta.fps,
      durationSec: frames.length / Math.max(1, movie.fps || meta.fps),
      hasAudio: hasSvgaAud,
      frames,
      svgaMovie: movie,
    };
  }

  if (meta.format === 'pag') {
    const dec = await decodePagWithLibpagFallback(bytes);
    const frames = await renderSvgaMovieToCanvases(dec.svgaMovie);
    const pagAudio = dec.audioBytes && dec.audioBytes.byteLength > 0 ? dec.audioBytes : null;
    const isMp3 = Boolean(
      pagAudio &&
        pagAudio.byteLength >= 3 &&
        ((pagAudio[0] === 0x49 && pagAudio[1] === 0x44 && pagAudio[2] === 0x33) ||
          (pagAudio[0] === 0xff && pagAudio[1] !== 0xd8 && (pagAudio[1] & 0xe0) === 0xe0))
    );
    return {
      width: dec.svgaMovie.w || meta.width,
      height: dec.svgaMovie.h || meta.height,
      fps: dec.svgaMovie.fps || meta.fps,
      durationSec: frames.length / Math.max(1, dec.svgaMovie.fps || meta.fps),
      hasAudio: Boolean(pagAudio || meta.hasAudio),
      audioBytes: pagAudio,
      audioIsMp3: isMp3,
      frames,
      svgaMovie: dec.svgaMovie,
    };
  }

  if (meta.format === 'gif') {
    const dec = decodeGifFramesRgba(bytes);
    const frames: HTMLCanvasElement[] = [];
    let sliceStart = typeof performance !== 'undefined' ? performance.now() : 0;
    for (let i = 0; i < dec.frames.length; i++) {
      frames.push(rgbaToCanvas(dec.frames[i], dec.width, dec.height));
      if (typeof performance !== 'undefined' && performance.now() - sliceStart >= 14) {
        await new Promise<void>((r) => setTimeout(r, 0));
        sliceStart = performance.now();
      }
    }
    return {
      width: dec.width,
      height: dec.height,
      fps: meta.fps,
      durationSec: meta.durationSec,
      hasAudio: false,
      frames,
    };
  }

  if (meta.format === 'apng') {
    const dec = decodeApngFramesRgba(bytes);
    const frames: HTMLCanvasElement[] = [];
    let sliceStart = typeof performance !== 'undefined' ? performance.now() : 0;
    for (let i = 0; i < dec.frames.length; i++) {
      frames.push(rgbaToCanvas(dec.frames[i], dec.width, dec.height));
      if (typeof performance !== 'undefined' && performance.now() - sliceStart >= 14) {
        await new Promise<void>((r) => setTimeout(r, 0));
        sliceStart = performance.now();
      }
    }
    return {
      width: dec.width,
      height: dec.height,
      fps: meta.fps,
      durationSec: meta.durationSec,
      hasAudio: false,
      frames,
    };
  }

  if (meta.format === 'webp') {
    const NativeImageDecoder = typeof window !== 'undefined' ? (window as any).ImageDecoder : undefined;
    if (typeof NativeImageDecoder === 'function') {
      try {
        const decoder = new NativeImageDecoder({
          data: bytes.slice(),
          type: 'image/webp',
          preferAnimation: true,
        });
        await decoder.tracks.ready;
        const track = decoder.tracks.selectedTrack;
        const count = Math.max(1, Math.min(300, Number(track?.frameCount || meta.frameCount || 1)));
        const decodedFrames: HTMLCanvasElement[] = [];
        let decW = meta.width;
        let decH = meta.height;
        let totalDurMs = 0;

        for (let fi = 0; fi < count; fi++) {
          const res = await decoder.decode({ frameIndex: fi, completeFramesOnly: true });
          const img = res.image;
          if (img) {
            if (fi === 0) {
              decW = Math.max(2, img.displayWidth || img.codedWidth || meta.width);
              decH = Math.max(2, img.displayHeight || img.codedHeight || meta.height);
            }
            const durUs = Number(img.duration || 0);
            totalDurMs += durUs > 0 ? durUs / 1000 : Math.max(16, 1000 / Math.max(1, meta.fps));
            const frameCvs = document.createElement('canvas');
            frameCvs.width = decW;
            frameCvs.height = decH;
            frameCvs.getContext('2d')!.drawImage(img, 0, 0, decW, decH);
            decodedFrames.push(frameCvs);
            try {
              img.close();
            } catch {}
          }
        }
        try {
          decoder.close();
        } catch {}

        if (decodedFrames.length > 0) {
          const durSec = Math.max(0.05, totalDurMs / 1000 || meta.durationSec);
          return {
            width: decW,
            height: decH,
            fps: Math.max(1, Math.min(60, Math.round(decodedFrames.length / durSec))),
            durationSec: durSec,
            hasAudio: false,
            frames: decodedFrames,
          };
        }
      } catch {
        // Fallback to RIFF/ANMF demux + compositor below
      }
    }

    const demux = demuxAnimatedWebPToSingleFrames(bytes);
    const frames: HTMLCanvasElement[] = [];
    const compCvs = document.createElement('canvas');
    compCvs.width = demux.width;
    compCvs.height = demux.height;
    const compCtx = compCvs.getContext('2d')!;

    let sliceStart = typeof performance !== 'undefined' ? performance.now() : Date.now();
    for (let fi = 0; fi < demux.frames.length; fi++) {
      const fBytes = demux.frames[fi];
      const fMeta = demux.frameMetas?.[fi] || {
        x: 0,
        y: 0,
        width: demux.width,
        height: demux.height,
        durationMs: demux.durationsMs[fi] || 100,
        disposeToBackground: true,
        doNotBlend: true,
      };
      const fCvs = await decodeBlobImageToCanvas(new Blob([fBytes.slice()], { type: 'image/webp' }));
      const drawW = fMeta.width > 0 ? fMeta.width : fCvs.width;
      const drawH = fMeta.height > 0 ? fMeta.height : fCvs.height;

      if (fMeta.doNotBlend) {
        compCtx.clearRect(fMeta.x, fMeta.y, drawW, drawH);
      }
      compCtx.drawImage(fCvs, fMeta.x, fMeta.y, drawW, drawH);

      const snapshot = document.createElement('canvas');
      snapshot.width = demux.width;
      snapshot.height = demux.height;
      snapshot.getContext('2d')!.drawImage(compCvs, 0, 0);
      frames.push(snapshot);

      if (fMeta.disposeToBackground) {
        compCtx.clearRect(fMeta.x, fMeta.y, drawW, drawH);
      }
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      if (now - sliceStart >= BATCH_YIELD_MS) {
        await yieldToMain();
        sliceStart = typeof performance !== 'undefined' ? performance.now() : Date.now();
      }
    }
    return {
      width: demux.width,
      height: demux.height,
      fps: meta.fps,
      durationSec: meta.durationSec,
      hasAudio: false,
      frames,
    };
  }

  if (meta.format === 'zip') {
    const zip = await JSZip.loadAsync(bytes);
    const entries = zip
      .file(/\.png$/i)
      .sort((a: any, b: any) =>
        String(a.name).localeCompare(String(b.name), undefined, { numeric: true })
      )
      .slice(0, 180);
    const frames: HTMLCanvasElement[] = [];
    let W = meta.width;
    let H = meta.height;
    let sliceStart = typeof performance !== 'undefined' ? performance.now() : Date.now();
    for (const entry of entries) {
      const u = await entry.async('uint8array');
      const c = await decodeBlobImageToCanvas(new Blob([u], { type: 'image/png' }));
      if (!frames.length) {
        W = c.width;
        H = c.height;
      }
      if (c.width !== W || c.height !== H) {
        const norm = document.createElement('canvas');
        norm.width = W;
        norm.height = H;
        norm.getContext('2d')!.drawImage(c, 0, 0, W, H);
        frames.push(norm);
      } else {
        frames.push(c);
      }
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      if (now - sliceStart >= BATCH_YIELD_MS) {
        await yieldToMain();
        sliceStart = typeof performance !== 'undefined' ? performance.now() : Date.now();
      }
    }
    return {
      width: W,
      height: H,
      fps: 30,
      durationSec: frames.length / 30,
      hasAudio: false,
      frames,
    };
  }

  // Lottie JSON or DotLottie
  const { decodeUniversalFileToSvgaMovie } = await import('./svgaUniversalFormats');
  const dec = await decodeUniversalFileToSvgaMovie(bytes.buffer.slice(0), item.fileName);
  const frames = await renderSvgaMovieToCanvases(dec.movie);
  return {
    width: dec.movie.w || meta.width,
    height: dec.movie.h || meta.height,
    fps: dec.movie.fps || meta.fps,
    durationSec: frames.length / Math.max(1, dec.movie.fps || meta.fps),
    hasAudio: false,
    frames,
    svgaMovie: dec.movie,
  };
}

// ─── Frame Geometric Transform & Resampling ─────────────────────────────────
function drawTransformedFrame(
  ctx: CanvasRenderingContext2D,
  srcCanvas: HTMLCanvasElement,
  dstW: number,
  dstH: number,
  cfg: BatchVariantConfig,
  fillBackgroundColor: string | null
): void {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, dstW, dstH);

  if (fillBackgroundColor) {
    ctx.fillStyle = fillBackgroundColor;
    ctx.fillRect(0, 0, dstW, dstH);
  }

  const sW = Math.max(1, srcCanvas.width);
  const sH = Math.max(1, srcCanvas.height);

  let drawW = dstW;
  let drawH = dstH;

  if (cfg.contentFit === 'contain') {
    const ratio = Math.min(dstW / sW, dstH / sH);
    drawW = sW * ratio;
    drawH = sH * ratio;
  } else if (cfg.contentFit === 'cover') {
    const ratio = Math.max(dstW / sW, dstH / sH);
    drawW = sW * ratio;
    drawH = sH * ratio;
  } else if (cfg.contentFit === 'fitHeight') {
    const ratio = dstH / sH;
    drawW = sW * ratio;
    drawH = dstH;
  } else if (cfg.contentFit === 'fitWidth') {
    const ratio = dstW / sW;
    drawW = dstW;
    drawH = sH * ratio;
  }

  const scaleFactor = Math.max(0.1, Math.min(2, (cfg.contentScale || 100) / 100));
  drawW *= scaleFactor;
  drawH *= scaleFactor;

  ctx.translate(dstW / 2, dstH / 2);
  if (cfg.mirrorMode === 'horizontal') ctx.scale(-1, 1);
  if (cfg.mirrorMode === 'vertical') ctx.scale(1, -1);

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(srcCanvas, -drawW / 2, -drawH / 2, drawW, drawH);
  ctx.restore();
}

async function canvasToPngUint8Array(cvs: HTMLCanvasElement): Promise<Uint8Array> {
  const blob: Blob | null = await new Promise((res) => cvs.toBlob((b) => res(b), 'image/png'));
  if (blob) {
    const arr = new Uint8Array(await blob.arrayBuffer());
    if (isValidSvgaImageBytes(arr)) return arr;
  }
  const ctx = cvs.getContext('2d', { willReadFrequently: true });
  if (ctx) {
    const id = ctx.getImageData(0, 0, cvs.width, cvs.height);
    try {
      const encoded = UPNG.encode([id.data.buffer.slice(0)], cvs.width, cvs.height, 0);
      const u8 = new Uint8Array(encoded);
      if (isValidSvgaImageBytes(u8)) return u8;
    } catch {}
    return quantizeAndEncodePng8Dithered(id.data, cvs.width, cvs.height, { maxColors: 256 });
  }
  return new Uint8Array(0);
}

async function ensureMp4Muxer(): Promise<any> {
  if ((window as any).Mp4Muxer) return (window as any).Mp4Muxer;
  return new Promise((resolve) => {
    const s = document.createElement('script');
    s.src = '/mp4-muxer.js';
    s.onload = () => resolve((window as any).Mp4Muxer || null);
    s.onerror = () => resolve(null);
    document.head.appendChild(s);
  });
}

let _sharedBatchDecodeOac: BaseAudioContext | null = null;

function getSharedBatchAudioContext(): BaseAudioContext | null {
  if (typeof window === 'undefined') return null;
  if (_sharedBatchDecodeOac) return _sharedBatchDecodeOac;
  const OAC = (window as any).OfflineAudioContext || (window as any).webkitOfflineAudioContext;
  if (OAC) {
    _sharedBatchDecodeOac = new OAC(2, 48000, 48000);
    return _sharedBatchDecodeOac;
  }
  const AC = (window as any).AudioContext || (window as any).webkitAudioContext;
  if (AC) {
    _sharedBatchDecodeOac = new AC();
    return _sharedBatchDecodeOac;
  }
  return null;
}

function isLikelyMp3AudioBytes(u8: Uint8Array | null | undefined): boolean {
  if (!u8 || u8.byteLength < 4) return false;
  if (u8[0] === 0x49 && u8[1] === 0x44 && u8[2] === 0x33) return true;
  if (u8[0] === 0xff && u8[1] !== 0xd8 && (u8[1] & 0xe0) === 0xe0 && (u8[1] & 0xf6) !== 0xf0) return true;
  return false;
}

async function decodeBatchAudioBytes(u8: Uint8Array): Promise<AudioBuffer | null> {
  if (!u8 || u8.byteLength < 16) return null;
  const ctx = getSharedBatchAudioContext();
  if (!ctx) return null;
  try {
    const ab = u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength) as ArrayBuffer;
    const decoded = await ctx.decodeAudioData(ab);
    if (decoded && decoded.length > 0) return decoded;
  } catch {}
  if (isLikelyMp3AudioBytes(u8)) {
    try {
      const withId3 = ensureMp3Id3Header(u8);
      const ab2 = withId3.buffer.slice(withId3.byteOffset, withId3.byteOffset + withId3.byteLength) as ArrayBuffer;
      const decoded = await ctx.decodeAudioData(ab2);
      if (decoded && decoded.length > 0) return decoded;
    } catch {}
  }
  return null;
}

async function extractDecodedAudioFromSvgaMovie(
  movie: SvgaMovie
): Promise<{ buffer: AudioBuffer | null; mp3Bytes: Uint8Array | null }> {
  const im = movie.im || {};
  const findImgKey = (key: string): string | null => {
    if (!key) return null;
    if (im[key]) return key;
    const lower = key.toLowerCase();
    for (const k in im) {
      if (k.toLowerCase() === lower) return k;
    }
    const noExt = key.replace(/\.[^.]+$/, '').toLowerCase();
    for (const k in im) {
      if (k.replace(/\.[^.]+$/, '').toLowerCase() === noExt) return k;
    }
    return null;
  };

  const ents: Array<{ audioKey: string; matchedKey: string; startFrame: number; endFrame: number; startTime: number }> = [];
  for (const rawAudio of movie.audiosRaw || []) {
    const parsed = decodeAudioEntityRaw(rawAudio);
    if (!parsed || !parsed.audioKey) continue;
    const matchedKey = findImgKey(parsed.audioKey);
    if (matchedKey && im[matchedKey]?.byteLength) {
      ents.push({
        audioKey: parsed.audioKey,
        matchedKey,
        startFrame: parsed.startFrame,
        endFrame: parsed.endFrame,
        startTime: parsed.startTime,
      });
    }
  }

  if (ents.length === 0) {
    for (const [k, v] of Object.entries(im)) {
      if (v && v.byteLength >= 16 && !isValidSvgaImageBytes(v) && isLikelyAudioBytes(k, v)) {
        ents.push({
          audioKey: k,
          matchedKey: k,
          startFrame: 0,
          endFrame: movie.n || 0,
          startTime: 0,
        });
      }
    }
  }

  if (ents.length === 0) {
    return { buffer: null, mp3Bytes: null };
  }

  if (ents.length === 1 && ents[0].startFrame === 0 && ents[0].startTime === 0) {
    const rawClip = im[ents[0].matchedKey];
    const buf = await decodeBatchAudioBytes(rawClip);
    const mp3 = isLikelyMp3AudioBytes(rawClip) ? ensureMp3Id3Header(rawClip) : null;
    return { buffer: buf, mp3Bytes: mp3 };
  }

  const svgaFps = Math.max(1, movie.fps || 20);
  const animDur = movie.n ? movie.n / svgaFps : 3;
  const clips: Array<{ buf: AudioBuffer; startSec: number; offsetSec: number; endSec: number; raw: Uint8Array }> = [];
  let maxEndSec = animDur;

  for (const ent of ents) {
    const rawClip = im[ent.matchedKey];
    const clipBuf = await decodeBatchAudioBytes(rawClip);
    if (!clipBuf || !clipBuf.length) continue;
    const startSec = Math.max(0, ent.startFrame / svgaFps);
    const offsetSec = Math.max(0, ent.startTime / 1000);
    const endSec =
      ent.endFrame > ent.startFrame
        ? ent.endFrame / svgaFps
        : startSec + Math.max(0, clipBuf.duration - offsetSec);
    if (endSec > maxEndSec) maxEndSec = endSec;
    clips.push({ buf: clipBuf, startSec, offsetSec, endSec, raw: rawClip });
  }

  if (clips.length === 0) {
    const rawClip = im[ents[0].matchedKey];
    return {
      buffer: await decodeBatchAudioBytes(rawClip),
      mp3Bytes: isLikelyMp3AudioBytes(rawClip) ? ensureMp3Id3Header(rawClip) : null,
    };
  }

  if (clips.length === 1 && clips[0].startSec === 0 && clips[0].offsetSec === 0) {
    return {
      buffer: clips[0].buf,
      mp3Bytes: isLikelyMp3AudioBytes(clips[0].raw) ? ensureMp3Id3Header(clips[0].raw) : null,
    };
  }

  const ctx = getSharedBatchAudioContext();
  if (!ctx) return { buffer: clips[0].buf, mp3Bytes: null };
  const masterSr = 48000;
  const totalFrames = Math.max(1, Math.ceil(maxEndSec * masterSr));
  const mixedBuf = ctx.createBuffer(2, totalFrames, masterSr);

  for (const c of clips) {
    const dstStart = Math.round(c.startSec * masterSr);
    const srcStart = Math.round(c.offsetSec * (c.buf.sampleRate || masterSr));
    const maxDurSec = Math.max(0, c.endSec - c.startSec);
    const dstCount = Math.min(totalFrames - dstStart, Math.round(maxDurSec * masterSr));
    if (dstCount <= 0) continue;
    for (let ch = 0; ch < 2; ch++) {
      const srcCh = c.buf.getChannelData(Math.min(ch, c.buf.numberOfChannels - 1));
      const resampled = resampleChannelFloat32(
        srcCh,
        c.buf.sampleRate || masterSr,
        masterSr,
        dstCount,
        1,
        srcStart,
        false
      );
      const dstCh = mixedBuf.getChannelData(ch);
      for (let i = 0; i < dstCount; i++) {
        const v = dstCh[dstStart + i] + resampled[i];
        dstCh[dstStart + i] = v > 1 ? 1 : v < -1 ? -1 : v;
      }
    }
  }

  return { buffer: mixedBuf, mp3Bytes: null };
}

async function ensureDecodedAudioForSource(
  sourceItem: BatchSourceItem,
  decoded: DecodedFrameSequence
): Promise<DecodedFrameSequence> {
  if (decoded.audioDecoded) return decoded;
  decoded.audioDecoded = true;

  const fmt = sourceItem.meta.format;
  if (fmt === 'svga' && decoded.svgaMovie) {
    const svgaAud = await extractDecodedAudioFromSvgaMovie(decoded.svgaMovie);
    if (svgaAud.buffer) {
      decoded.audioBuffer = svgaAud.buffer;
      decoded.hasAudio = true;
    }
    if (svgaAud.mp3Bytes && svgaAud.mp3Bytes.byteLength > 0) {
      decoded.audioBytes = svgaAud.mp3Bytes;
      decoded.audioIsMp3 = true;
      decoded.hasAudio = true;
    }
    return decoded;
  }

  if (fmt === 'pag') {
    if (decoded.audioBytes && decoded.audioBytes.byteLength > 0) {
      const buf = await decodeBatchAudioBytes(decoded.audioBytes);
      if (buf) {
        decoded.audioBuffer = buf;
        decoded.hasAudio = true;
      }
      if (isLikelyMp3AudioBytes(decoded.audioBytes)) {
        decoded.audioBytes = ensureMp3Id3Header(decoded.audioBytes);
        decoded.audioIsMp3 = true;
      }
    }
    return decoded;
  }

  const isVideoContainer =
    fmt === 'mp4' || fmt === 'mov' || fmt === 'webm' || fmt === 'vap' || fmt === 'yyeva' || fmt === 'dual';
  if (isVideoContainer && (sourceItem.meta.hasAudio || decoded.hasAudio)) {
    try {
      const extracted = await extractAudioFromVideoFile(
        sourceItem.file,
        () => getSharedBatchAudioContext() as BaseAudioContext
      );
      if (extracted.buffer && extracted.buffer.length > 0) {
        decoded.audioBuffer = extracted.buffer;
        decoded.hasAudio = true;
        if (extracted.isMp3 && extracted.bytes && extracted.bytes.byteLength > 0) {
          decoded.audioBytes = ensureMp3Id3Header(extracted.bytes);
          decoded.audioIsMp3 = true;
        }
        return decoded;
      }
    } catch {
      // Fallback: decode directly from sanitized container bytes if extractAudioFromVideoFile failed
      try {
        const raw = new Uint8Array(await sourceItem.file.arrayBuffer());
        const san = sanitizeMp4ContainerBytes(raw);
        const fallbackBuf =
          (await decodeBatchAudioBytes(san)) ||
          (san !== raw ? await decodeBatchAudioBytes(raw) : null);
        if (fallbackBuf && fallbackBuf.length > 0) {
          decoded.audioBuffer = fallbackBuf;
          decoded.hasAudio = true;
        }
      } catch {}
    }
  }

  return decoded;
}

function sliceVariantAudioBuffer(
  audioBuffer: AudioBuffer | null | undefined,
  trimEnabled: boolean,
  startSec: number,
  endSec: number
): AudioBuffer | null {
  if (!audioBuffer || audioBuffer.length <= 0) return null;
  if (!trimEnabled) return audioBuffer;
  const ctx = getSharedBatchAudioContext();
  if (!ctx) return audioBuffer;
  return sliceAudioBuffer(ctx, audioBuffer, startSec, endSec);
}

async function encodeCanvasesToMp4OrWebm(
  VW: number,
  VH: number,
  fps: number,
  frameCount: number,
  qualityPct: number,
  paintFrame: (ctx: CanvasRenderingContext2D, idx: number) => void,
  preferWebm = false,
  audioBuffer: AudioBuffer | null = null
): Promise<{ bytes: Uint8Array; ext: 'mp4' | 'webm'; hasAudio: boolean }> {
  const safeFps = clampExportFps(fps);
  const Mp4Muxer = !preferWebm ? await ensureMp4Muxer() : null;
  const hasInputAudio = Boolean(audioBuffer && audioBuffer.length > 0);

  if (
    !preferWebm &&
    Mp4Muxer &&
    typeof (window as any).VideoEncoder !== 'undefined' &&
    typeof (window as any).VideoFrame !== 'undefined'
  ) {
    const mbCount = Math.ceil(VW / 16) * Math.ceil(VH / 16);
    const codecCandidates =
      mbCount > 8192 || Math.max(VW, VH) > 2048
        ? [
            'avc1.42E033',
            'avc1.4D4033',
            'avc1.640033',
            'avc1.42E032',
            'avc1.4D4032',
            'avc1.640032',
            'avc1.42E02A',
            'avc1.4D402A',
            'avc1.64002A',
            'avc1.42E028',
            'avc1.4D4028',
            'avc1.640028',
          ]
        : [
            'avc1.42E02A',
            'avc1.4D402A',
            'avc1.64002A',
            'avc1.42E028',
            'avc1.4D4028',
            'avc1.640028',
            'avc1.42E01F',
            'avc1.4D401F',
            'avc1.42E033',
            'avc1.640033',
          ];
    let supportedCfg: any = null;
    const qFactor = Math.max(0.2, Math.min(1.5, (qualityPct || 85) / 80));
    const bitrate = Math.round(Math.min(40e6, Math.max(800_000, VW * VH * safeFps * 0.22 * qFactor)));

    for (const hwAcc of [undefined, 'prefer-software'] as const) {
      for (const codec of codecCandidates) {
        const cfg: any = {
          codec,
          width: VW,
          height: VH,
          bitrate,
          framerate: safeFps,
          avc: { format: 'avc' as const },
        };
        if (hwAcc) cfg.hardwareAcceleration = hwAcc;
        try {
          if ((await (window as any).VideoEncoder.isConfigSupported(cfg)).supported) {
            supportedCfg = cfg;
            break;
          }
        } catch {}
      }
      if (supportedCfg) break;
    }

    if (supportedCfg) {
      let audioConfig: ReturnType<typeof buildAudioEncoderCandidates>[number] | null = null;
      if (
        hasInputAudio &&
        audioBuffer &&
        typeof (window as any).AudioEncoder !== 'undefined' &&
        typeof (window as any).AudioData !== 'undefined'
      ) {
        const audioCandidates = buildAudioEncoderCandidates(
          audioBuffer.sampleRate,
          audioBuffer.numberOfChannels
        );
        for (const cand of audioCandidates) {
          try {
            const sup = await (window as any).AudioEncoder.isConfigSupported({
              codec: cand.codec,
              sampleRate: cand.sampleRate,
              numberOfChannels: cand.numberOfChannels,
              bitrate: cand.bitrate,
            });
            if (sup && sup.supported) {
              audioConfig = cand;
              break;
            }
          } catch {}
        }
      }

      const target = new Mp4Muxer.ArrayBufferTarget();
      const mux = new Mp4Muxer.Muxer({
        target,
        fastStart: 'in-memory',
        firstTimestampBehavior: 'offset',
        video: { codec: 'avc', width: VW, height: VH },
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
      const chunks: Array<{ data: Uint8Array; type: 'key' | 'delta'; meta: any }> = [];
      const rawAChunks: Array<{
        data: Uint8Array;
        type: 'key' | 'delta';
        meta: any;
        timestamp: number;
        duration?: number;
      }> = [];
      let encErr: any = null;
      const ve = new (window as any).VideoEncoder({
        output: (chunk: any, meta: any) => {
          const d = new Uint8Array(chunk.byteLength);
          chunk.copyTo(d);
          chunks.push({ data: d, type: chunk.type === 'key' ? 'key' : 'delta', meta });
        },
        error: (e: any) => {
          encErr = e;
        },
      });
      let ae: any = null;
      try {
        ve.configure(supportedCfg);

        const cvs = document.createElement('canvas');
        cvs.width = VW;
        cvs.height = VH;
        const ctx = cvs.getContext('2d', { alpha: false })!;
        const keyInterval = frameCount <= 3 ? 1 : Math.min(safeFps, Math.max(2, Math.floor(frameCount / 2)));

        let sliceStart = typeof performance !== 'undefined' ? performance.now() : Date.now();
        for (let k = 0; k < frameCount; k++) {
          if (encErr) throw encErr;
          paintFrame(ctx, k);
          const tsUs = Math.round((k * 1_000_000) / safeFps);
          const nextTsUs = Math.round(((k + 1) * 1_000_000) / safeFps);
          const vf = new (window as any).VideoFrame(cvs, {
            timestamp: tsUs,
            duration: Math.max(1, nextTsUs - tsUs),
          });
          ve.encode(vf, { keyFrame: k % keyInterval === 0 });
          vf.close();
          while (ve.encodeQueueSize > 3) {
            await new Promise((r) => setTimeout(r, 4));
            sliceStart = typeof performance !== 'undefined' ? performance.now() : Date.now();
          }
          const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
          if (now - sliceStart >= BATCH_YIELD_MS) {
            await yieldToMain();
            sliceStart = typeof performance !== 'undefined' ? performance.now() : Date.now();
          }
        }
        await ve.flush();
        if (encErr) throw encErr;

        let audioFrameLen = 1024;
        if (audioConfig && audioBuffer) {
          ae = new (window as any).AudioEncoder({
            output: (chunk: any, meta: any) => {
              const d = new Uint8Array(chunk.byteLength);
              chunk.copyTo(d);
              rawAChunks.push({
                data: d,
                type: chunk.type === 'key' ? 'key' : 'delta',
                meta,
                timestamp: Number.isFinite(chunk.timestamp) ? chunk.timestamp : 0,
                duration:
                  Number.isFinite(chunk.duration) && chunk.duration > 0 ? chunk.duration : undefined,
              });
            },
            error: (e: any) => {
              encErr = encErr || e;
            },
          });
          ae.configure({
            codec: audioConfig.codec,
            sampleRate: audioConfig.sampleRate,
            numberOfChannels: audioConfig.numberOfChannels,
            bitrate: audioConfig.bitrate,
          });
          const sr = audioConfig.sampleRate;
          const ch = audioConfig.numberOfChannels;
          const srcSr = audioBuffer.sampleRate || sr;
          audioFrameLen = getOptimalAudioFrameSize(audioConfig.muxCodec);
          const rawTotal = Math.max(1, Math.round((frameCount / safeFps) * sr));
          const total = Math.ceil(rawTotal / audioFrameLen) * audioFrameLen;
          let audioSliceStart = typeof performance !== 'undefined' ? performance.now() : Date.now();
          for (let off = 0; off < total; off += audioFrameLen) {
            if (encErr) throw encErr;
            const n = Math.min(audioFrameLen, total - off);
            const data = new Float32Array(n * ch);
            const srcOff = computeAudioChunkSampleOffset(0, off, srcSr, sr);
            for (let c = 0; c < ch; c++) {
              const src = audioBuffer.getChannelData(Math.min(c, audioBuffer.numberOfChannels - 1));
              const resampled = resampleChannelFloat32(src, srcSr, sr, n, 1, srcOff, false);
              data.set(resampled, c * n);
            }
            const af = new (window as any).AudioData({
              format: 'f32-planar',
              sampleRate: sr,
              numberOfChannels: ch,
              numberOfFrames: n,
              timestamp: Math.round((off * 1e6) / sr),
              data,
            });
            try {
              ae.encode(af);
            } finally {
              af.close();
            }
            while (ae.encodeQueueSize > 16) {
              await new Promise((r) => setTimeout(r, 3));
              audioSliceStart = typeof performance !== 'undefined' ? performance.now() : Date.now();
            }
            const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
            if (now - audioSliceStart >= BATCH_YIELD_MS) {
              await yieldToMain();
              audioSliceStart = typeof performance !== 'undefined' ? performance.now() : Date.now();
            }
          }
          await ae.flush();
          if (encErr) throw encErr;
        }

        const vChunksTimed = chunks.map((vc, i) => {
          const timing = buildDeterministicVideoChunkTiming(i, safeFps, chunks.length, frameCount);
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
              item.video.meta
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
        return {
          bytes: new Uint8Array(target.buffer),
          ext: 'mp4',
          hasAudio: Boolean(audioConfig && aChunksTimed.length > 0),
        };
      } finally {
        try {
          if (ve && ve.state !== 'closed') ve.close();
        } catch {}
        try {
          if (ae && ae.state !== 'closed') ae.close();
        } catch {}
      }
    }
  }

  // MediaRecorder path (used for transparent WebM + Opus audio, or MP4 fallback)
  const cvs = document.createElement('canvas');
  cvs.width = VW;
  cvs.height = VH;
  const ctx = cvs.getContext('2d')!;
  const stream = cvs.captureStream(safeFps);
  const vTrack = stream.getVideoTracks?.()[0];

  let audioCtx: AudioContext | null = null;
  let audioSrc: AudioBufferSourceNode | null = null;
  let hasAttachedAudio = false;

  if (hasInputAudio && audioBuffer && typeof window !== 'undefined') {
    const AudioCtx = (window as any).AudioContext || (window as any).webkitAudioContext;
    if (AudioCtx) {
      try {
        audioCtx = new AudioCtx();
        await audioCtx!.resume().catch(() => {});
        const dest = audioCtx!.createMediaStreamDestination();
        const gain = audioCtx!.createGain();
        audioSrc = audioCtx!.createBufferSource();
        audioSrc.buffer = audioBuffer;
        gain.gain.value = 1;
        audioSrc.connect(gain);
        gain.connect(dest);
        dest.stream.getAudioTracks().forEach((t) => {
          stream.addTrack(t);
          hasAttachedAudio = true;
        });
      } catch {
        hasAttachedAudio = false;
      }
    }
  }

  const mimes = preferWebm
    ? [
        ...(hasAttachedAudio ? ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus'] : []),
        'video/webm;codecs=vp9',
        'video/webm;codecs=vp8',
        'video/webm',
      ]
    : [
        ...(hasAttachedAudio ? ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4;codecs=avc1,mp4a.40.2'] : []),
        'video/mp4;codecs=avc1',
        'video/mp4',
        ...(hasAttachedAudio ? ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus'] : []),
        'video/webm;codecs=vp9',
        'video/webm',
      ];
  const mimeType = mimes.find((m) => MediaRecorder.isTypeSupported(m)) || 'video/webm';
  const isMp4 = mimeType.includes('mp4');
  const rec = new MediaRecorder(stream, {
    mimeType,
    videoBitsPerSecond: Math.max(800_000, Math.round(6_000_000 * ((qualityPct || 85) / 100))),
  });
  const chunks: BlobPart[] = [];
  rec.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };
  const stopped = new Promise<void>((res) => {
    rec.onstop = () => res();
  });

  try {
    ctx.clearRect(0, 0, VW, VH);
    paintFrame(ctx, 0);
    rec.start(100);
    if (audioSrc) {
      try {
        audioSrc.start(0, 0);
      } catch {}
    }
    const startMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    for (let k = 0; k < frameCount; k++) {
      if (k > 0) {
        ctx.clearRect(0, 0, VW, VH);
        paintFrame(ctx, k);
      }
      try {
        (vTrack as any)?.requestFrame?.();
      } catch {}
      const targetElapsed = ((k + 1) * 1000) / safeFps;
      const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const waitMs = Math.max(0, startMs + targetElapsed - nowMs);
      if (waitMs > 0) {
        await new Promise((r) => setTimeout(r, waitMs));
      }
    }
    await new Promise((r) => setTimeout(r, 100));
    if (rec.state !== 'inactive') rec.stop();
    await stopped;
  } finally {
    try {
      if (rec.state !== 'inactive') rec.stop();
    } catch {}
    try {
      audioSrc?.stop();
    } catch {}
    try {
      stream.getTracks().forEach((t) => t.stop());
    } catch {}
    try {
      await audioCtx?.close();
    } catch {}
  }
  const blob = new Blob(chunks, { type: mimeType });
  return {
    bytes: new Uint8Array(await blob.arrayBuffer()),
    ext: isMp4 ? 'mp4' : 'webm',
    hasAudio: hasAttachedAudio,
  };
}

// ─── Variant Conversion Executor ────────────────────────────────────────────
export async function executeBatchVariant(
  sourceItem: BatchSourceItem,
  variant: BatchOutputVariant,
  decodedCache?: DecodedFrameSequence | null,
  onProgress?: (pct: number) => void
): Promise<{ result: BatchOutputResult; decoded: DecodedFrameSequence }> {
  const cfg = variant.config;
  onProgress?.(10);

  const decoded =
    decodedCache ||
    (await decodeBatchSourceToSequence(
      sourceItem,
      cfg.alphaLayout,
      cfg.dualContentWidth,
      cfg.dualContentHeight
    ));
  onProgress?.(35);

  const srcFps = Math.max(1, decoded.fps || sourceItem.meta.fps || 24);
  const targetFps =
    cfg.fpsMode === 'original' ? srcFps : clampExportFps(cfg.customFps || srcFps);

  // Trim frames
  const totalSrcFrames = Math.max(1, decoded.frames.length);
  const startSec = cfg.trimEnabled ? Math.max(0, Math.min(decoded.durationSec, cfg.trimStartSec)) : 0;
  const endSec = cfg.trimEnabled
    ? Math.max(startSec + 0.04, Math.min(decoded.durationSec, cfg.trimEndSec))
    : decoded.durationSec;

  const trimmedDuration = Math.max(1 / targetFps, endSec - startSec);
  const outFrameCount = Math.max(1, Math.min(240, Math.round(trimmedDuration * targetFps)));

  const effectiveFmt = resolveEffectiveOutputFormat(cfg.targetFormat, sourceItem.meta.format);

  if (cfg.keepAudio && BATCH_FORMAT_INFO_MAP[effectiveFmt]?.supportsAudio) {
    await ensureDecodedAudioForSource(sourceItem, decoded);
  }
  const activeAudioBuffer =
    cfg.keepAudio && BATCH_FORMAT_INFO_MAP[effectiveFmt]?.supportsAudio
      ? sliceVariantAudioBuffer(decoded.audioBuffer, cfg.trimEnabled, startSec, endSec)
      : null;

  const dstW = Math.max(2, Math.round(cfg.width || sourceItem.meta.width));
  const dstH = Math.max(2, Math.round(cfg.height || sourceItem.meta.height));
  const evenDims =
    ['mp4', 'mov', 'webm', 'vap', 'yyeva', 'dual'].includes(effectiveFmt)
      ? normalizeEvenDimensions(dstW, dstH)
      : { width: dstW, height: dstH };
  const W = evenDims.width;
  const H = evenDims.height;

  const isOpaqueTarget = BATCH_FORMAT_INFO_MAP[effectiveFmt]?.isOpaque;
  const bgFill = isOpaqueTarget ? cfg.backgroundColor || '#000000' : null;

  // Resample & transform frames onto working canvases
  const sampleAtOutIndex = (outIdx: number): HTMLCanvasElement => {
    const t = startSec + (outIdx / Math.max(1, outFrameCount)) * trimmedDuration;
    const srcIdx = Math.min(
      totalSrcFrames - 1,
      Math.max(0, Math.floor((t / Math.max(0.01, decoded.durationSec)) * totalSrcFrames))
    );
    return decoded.frames[srcIdx];
  };

  const workCvs = document.createElement('canvas');
  workCvs.width = W;
  workCvs.height = H;
  const workCtx = workCvs.getContext('2d', { willReadFrequently: true })!;

  const fmt = effectiveFmt;
  const outName = buildVariantOutputFileName(
    sourceItem.fileName,
    cfg.targetFormat,
    variant.variantIndex,
    sourceItem.meta.format
  );
  let finalBlob: Blob;
  let actualExt = BATCH_FORMAT_INFO_MAP[fmt].ext;
  let outputHasAudio = false;

  const resolveMp3PayloadForOutput = async (): Promise<{ bytes: Uint8Array; durSec?: number } | null> => {
    if (!cfg.keepAudio) return null;
    if (!cfg.trimEnabled && decoded.audioIsMp3 && decoded.audioBytes && decoded.audioBytes.byteLength > 0) {
      return { bytes: ensureMp3Id3Header(decoded.audioBytes), durSec: outFrameCount / targetFps };
    }
    if (activeAudioBuffer && activeAudioBuffer.length > 0) {
      try {
        const mp3 = encodeAudioBufferToMp3Bytes(activeAudioBuffer);
        if (mp3 && mp3.byteLength > 0) {
          return { bytes: mp3, durSec: outFrameCount / targetFps };
        }
      } catch {}
    }
    if (!cfg.trimEnabled && decoded.audioBytes && isLikelyMp3AudioBytes(decoded.audioBytes)) {
      return { bytes: ensureMp3Id3Header(decoded.audioBytes), durSec: outFrameCount / targetFps };
    }
    if (
      !cfg.trimEnabled &&
      sourceItem.meta.hasAudio &&
      sourceItem.meta.format !== 'svga' &&
      sourceItem.file.size <= 64 * 1024 * 1024
    ) {
      try {
        const mp4Bytes = new Uint8Array(await sourceItem.file.arrayBuffer());
        const track = extractAudioTrackFromMp4(mp4Bytes);
        if (track.format === 'mp3' && track.bytes && track.bytes.length > 0) {
          return { bytes: ensureMp3Id3Header(track.bytes), durSec: outFrameCount / targetFps };
        }
      } catch {}
    }
    return null;
  };

  if (fmt === 'webp') {
    const webpFrames: Uint8Array[] = [];
    const q = Math.max(0.15, Math.min(1, cfg.quality / 100));
    let sliceStart = typeof performance !== 'undefined' ? performance.now() : Date.now();
    for (let k = 0; k < outFrameCount; k++) {
      onProgress?.(35 + Math.round((k / outFrameCount) * 55));
      drawTransformedFrame(workCtx, sampleAtOutIndex(k), W, H, cfg, null);
      const b = await new Promise<Blob | null>((res) => workCvs.toBlob((v) => res(v), 'image/webp', q));
      let pushed = false;
      if (b) {
        const u = new Uint8Array(await b.arrayBuffer());
        if (u.length >= 20 && TD.decode(u.subarray(0, 4)) === 'RIFF' && TD.decode(u.subarray(8, 12)) === 'WEBP') {
          webpFrames.push(u);
          pushed = true;
        }
      }
      if (!pushed) {
        webpFrames.push(encodeLosslessWebPFrame(workCtx.getImageData(0, 0, W, H).data, W, H));
      }
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      if (now - sliceStart >= BATCH_YIELD_MS) {
        await yieldToMain();
        sliceStart = typeof performance !== 'undefined' ? performance.now() : Date.now();
      }
    }
    await yieldToMain();
    const muxed = muxAnimatedWebPFrames(webpFrames, W, H, targetFps, 0);
    finalBlob = new Blob([muxed.slice()], { type: 'image/webp' });
  } else if (fmt === 'gif') {
    const rgbaFrames: Uint8Array[] = [];
    let sliceStart = typeof performance !== 'undefined' ? performance.now() : Date.now();
    for (let k = 0; k < outFrameCount; k++) {
      onProgress?.(35 + Math.round((k / outFrameCount) * 25));
      drawTransformedFrame(workCtx, sampleAtOutIndex(k), W, H, cfg, null);
      rgbaFrames.push(new Uint8Array(workCtx.getImageData(0, 0, W, H).data.buffer.slice(0)));
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      if (now - sliceStart >= BATCH_YIELD_MS) {
        await yieldToMain();
        sliceStart = typeof performance !== 'undefined' ? performance.now() : Date.now();
      }
    }
    const gifBytes = await encodeAnimatedGifRgbaAsync(rgbaFrames, W, H, targetFps, 0, (f, tot) => {
      onProgress?.(60 + Math.round((f / Math.max(1, tot)) * 35));
    });
    finalBlob = new Blob([gifBytes.slice()], { type: 'image/gif' });
  } else if (fmt === 'apng') {
    const rgbaFrames: Uint8Array[] = [];
    let sliceStart = typeof performance !== 'undefined' ? performance.now() : Date.now();
    for (let k = 0; k < outFrameCount; k++) {
      onProgress?.(35 + Math.round((k / outFrameCount) * 25));
      drawTransformedFrame(workCtx, sampleAtOutIndex(k), W, H, cfg, null);
      rgbaFrames.push(new Uint8Array(workCtx.getImageData(0, 0, W, H).data.buffer.slice(0)));
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      if (now - sliceStart >= BATCH_YIELD_MS) {
        await yieldToMain();
        sliceStart = typeof performance !== 'undefined' ? performance.now() : Date.now();
      }
    }
    const apngBytes = await encodeAnimatedApngAsync(rgbaFrames, W, H, targetFps, 1, 0, (f, tot) => {
      onProgress?.(60 + Math.round((f / Math.max(1, tot)) * 35));
    });
    finalBlob = new Blob([apngBytes.slice()], { type: 'image/apng' });
  } else if (fmt === 'zip' || fmt === 'lottie' || fmt === 'dotlottie') {
    const pngFrames: Uint8Array[] = [];
    let sliceStart = typeof performance !== 'undefined' ? performance.now() : Date.now();
    for (let k = 0; k < outFrameCount; k++) {
      onProgress?.(35 + Math.round((k / outFrameCount) * 50));
      drawTransformedFrame(workCtx, sampleAtOutIndex(k), W, H, cfg, null);
      pngFrames.push(await canvasToPngUint8Array(workCvs));
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      if (now - sliceStart >= BATCH_YIELD_MS) {
        await yieldToMain();
        sliceStart = typeof performance !== 'undefined' ? performance.now() : Date.now();
      }
    }
    await yieldToMain();
    if (fmt === 'lottie') {
      const b64Names = pngFrames.map((u) => 'data:image/png;base64,' + base64(u));
      const lottie = lotJson(b64Names, W, H, targetFps, 0);
      finalBlob = new Blob([JSON.stringify(lottie)], { type: 'application/json' });
    } else if (fmt === 'dotlottie') {
      const zip = new JSZip();
      const names = pngFrames.map((_, i) => `f${String(i).padStart(4, '0')}.png`);
      zip.file(
        'manifest.json',
        JSON.stringify({
          version: '1.0',
          generator: 'MotionTools',
          author: 'MotionTools',
          animations: [{ id: 'animation', speed: 1, loop: true }],
        })
      );
      zip.file('animations/animation.json', JSON.stringify(lotJson(names, W, H, targetFps, 1)));
      pngFrames.forEach((b, i) => zip.file(`images/${names[i]}`, b));
      finalBlob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 4 } });
    } else {
      const zip = new JSZip();
      pngFrames.forEach((b, i) => zip.file(`frame_${String(i + 1).padStart(4, '0')}.png`, b));
      finalBlob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 4 } });
    }
  } else if (fmt === 'svga') {
    // Fast direct recompression if same source is SVGA and no crop/mirror/fit/FPS resize needed
    const isUnchangedGeo =
      decoded.svgaMovie &&
      sourceItem.meta.format === 'svga' &&
      W === decoded.width &&
      H === decoded.height &&
      !cfg.trimEnabled &&
      cfg.mirrorMode === 'none' &&
      cfg.contentScale === 100 &&
      cfg.fpsMode === 'original' &&
      (!decoded.hasAudio || cfg.keepAudio);

    if (isUnchangedGeo) {
      const srcBytes = new Uint8Array(await sourceItem.file.arrayBuffer());
      const isZipSvga1 = srcBytes[0] === 0x50 && srcBytes[1] === 0x4b;
      const isZlibSvga2 = !isZipSvga1 && (srcBytes[0] & 0x0f) === 8;
      if (cfg.quality === 100 && isZlibSvga2) {
        finalBlob = new Blob([srcBytes.slice()], { type: 'application/octet-stream' });
      } else if (cfg.quality < 100 && isZlibSvga2) {
        const comp = await compressSvga2BinaryAsync(srcBytes, cfg.quality, 'auto_quality', (d, tot) => {
          onProgress?.(40 + Math.round((d / Math.max(1, tot)) * 55));
        });
        finalBlob = new Blob([comp.bytes.slice()], { type: 'application/octet-stream' });
      } else {
        const officialBytes = encodeOfficialSvga2MoviePayload(decoded.svgaMovie!, { compressionLevel: 4 });
        if (cfg.quality < 100) {
          const comp = await compressSvga2BinaryAsync(officialBytes, cfg.quality, 'auto_quality', (d, tot) => {
            onProgress?.(40 + Math.round((d / Math.max(1, tot)) * 55));
          });
          finalBlob = new Blob([comp.bytes.slice()], { type: 'application/octet-stream' });
        } else {
          finalBlob = new Blob([officialBytes.slice()], { type: 'application/octet-stream' });
        }
      }
      outputHasAudio = Boolean(cfg.keepAudio && decoded.hasAudio);
    } else {
      // Build standards-compliant zlib-deflated SVGA 2.0 via official protobufjs MovieEntity
      const framesPng: Uint8Array[] = [];
      const spriteScales: OfficialSvgaSpriteScale[] = [];
      const applyQuantized = cfg.quality < 100;
      let sliceStart = typeof performance !== 'undefined' ? performance.now() : Date.now();

      for (let k = 0; k < outFrameCount; k++) {
        onProgress?.(35 + Math.round((k / outFrameCount) * 50));
        drawTransformedFrame(workCtx, sampleAtOutIndex(k), W, H, cfg, null);
        if (applyQuantized) {
          const target = computeSvgaSpriteCompressionTarget(W, H, cfg.quality, 'auto_quality');
          const rgba = workCtx.getImageData(0, 0, W, H).data;
          const resampled =
            target.targetW !== W || target.targetH !== H
              ? resampleRgbaPremultiplied(rgba, W, H, target.targetW, target.targetH)
              : new Uint8Array(rgba.buffer, rgba.byteOffset, rgba.byteLength);
          const png8 = quantizeAndEncodePng8Dithered(resampled, target.targetW, target.targetH, {
            maxColors: target.maxColors,
            ditherStrength: target.ditherStrength,
          });
          framesPng.push(png8);
          spriteScales.push({
            origW: W,
            origH: H,
            targetW: target.targetW,
            targetH: target.targetH,
          });
        } else {
          framesPng.push(await canvasToPngUint8Array(workCvs));
          spriteScales.push({
            origW: W,
            origH: H,
            targetW: W,
            targetH: H,
          });
        }
        const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
        if (now - sliceStart >= BATCH_YIELD_MS) {
          await yieldToMain();
          sliceStart = typeof performance !== 'undefined' ? performance.now() : Date.now();
        }
      }

      await yieldToMain();
      const canReuseRawSvgaAudio = Boolean(
        cfg.keepAudio &&
          !cfg.trimEnabled &&
          cfg.fpsMode === 'original' &&
          decoded.svgaMovie?.audiosRaw &&
          decoded.svgaMovie.audiosRaw.length > 0
      );

      if (canReuseRawSvgaAudio) {
        const im: Record<string, Uint8Array> = {};
        const sprites: any[] = [];
        for (const [ak, av] of Object.entries(decoded.svgaMovie!.im || {})) {
          if (av && av.byteLength > 0 && !isValidSvgaImageBytes(av)) {
            im[ak] = av;
          }
        }
        for (let k = 0; k < framesPng.length; k++) {
          const key = `img_${1640 + k}`;
          const sc = spriteScales[k];
          const sx = W / sc.targetW;
          const sy = H / sc.targetH;
          im[key] = framesPng[k];
          sprites.push({
            key,
            fr: Array.from({ length: framesPng.length }, (_, fIdx) =>
              fIdx === k
                ? { a: 1, x: 0, y: 0, w: sc.targetW, h: sc.targetH, t: [sx, 0, 0, sy, 0, 0] }
                : { a: 0, x: 0, y: 0, w: 0, h: 0, t: [1, 0, 0, 1, 0, 0] }
            ),
          });
        }
        const svgaBytes = encodeOfficialSvga2MoviePayload(
          {
            w: W,
            h: H,
            fps: targetFps,
            n: framesPng.length,
            im,
            sp: sprites,
            audiosRaw: decoded.svgaMovie!.audiosRaw,
          },
          { compressionLevel: 4 }
        );
        finalBlob = new Blob([svgaBytes.slice()], { type: 'application/octet-stream' });
        outputHasAudio = true;
      } else {
        const extractedMp3Audio = await resolveMp3PayloadForOutput();
        const svgaBytes = encodeFrameSequenceToOfficialSvga2({
          width: W,
          height: H,
          fps: targetFps,
          framesPng,
          spriteScales,
          audio: extractedMp3Audio,
          compressionLevel: 4,
        });
        finalBlob = new Blob([svgaBytes.slice()], { type: 'application/octet-stream' });
        outputHasAudio = Boolean(extractedMp3Audio && extractedMp3Audio.bytes.byteLength > 0);
      }
    }
  } else if (fmt === 'pag') {
    const webpFrames: Uint8Array[] = [];
    const q = Math.max(0.3, Math.min(1, cfg.quality / 100));
    let sliceStart = typeof performance !== 'undefined' ? performance.now() : Date.now();
    for (let k = 0; k < outFrameCount; k++) {
      onProgress?.(35 + Math.round((k / outFrameCount) * 50));
      drawTransformedFrame(workCtx, sampleAtOutIndex(k), W, H, cfg, null);
      const b = await new Promise<Blob | null>((res) => workCvs.toBlob((v) => res(v), 'image/webp', q));
      if (b) {
        webpFrames.push(new Uint8Array(await b.arrayBuffer()));
      } else {
        webpFrames.push(encodeLosslessWebPFrame(workCtx.getImageData(0, 0, W, H).data, W, H));
      }
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      if (now - sliceStart >= BATCH_YIELD_MS) {
        await yieldToMain();
        sliceStart = typeof performance !== 'undefined' ? performance.now() : Date.now();
      }
    }
    await yieldToMain();
    const mp3Audio = await resolveMp3PayloadForOutput();
    const pagBytes = encodePagFileBinary({
      width: W,
      height: H,
      fps: targetFps,
      totalFrames: outFrameCount,
      webpFrames,
      audioBytes: mp3Audio?.bytes || null,
    });
    finalBlob = new Blob([pagBytes.slice()], { type: 'application/octet-stream' });
    outputHasAudio = Boolean(mp3Audio && mp3Audio.bytes.byteLength > 0);
  } else if (fmt === 'webm') {
    const res = await encodeCanvasesToMp4OrWebm(
      W,
      H,
      targetFps,
      outFrameCount,
      cfg.quality,
      (ctx, idx) => {
        onProgress?.(35 + Math.round((idx / outFrameCount) * 55));
        drawTransformedFrame(ctx, sampleAtOutIndex(idx), W, H, cfg, null);
      },
      true,
      activeAudioBuffer
    );
    finalBlob = new Blob([res.bytes.slice()], { type: 'video/webm' });
    actualExt = 'webm';
    outputHasAudio = res.hasAudio;
  } else if (fmt === 'mp4' || fmt === 'mov') {
    const res = await encodeCanvasesToMp4OrWebm(
      W,
      H,
      targetFps,
      outFrameCount,
      cfg.quality,
      (ctx, idx) => {
        onProgress?.(35 + Math.round((idx / outFrameCount) * 55));
        drawTransformedFrame(ctx, sampleAtOutIndex(idx), W, H, cfg, bgFill || '#000000');
      },
      false,
      activeAudioBuffer
    );
    if (fmt === 'mov' && res.ext === 'mp4' && res.bytes.length >= 12) {
      const movBytes = new Uint8Array(res.bytes);
      movBytes.set([113, 116, 32, 32], 8);
      finalBlob = new Blob([movBytes.slice()], { type: 'video/quicktime' });
      actualExt = 'mov';
    } else {
      finalBlob = new Blob([res.bytes.slice()], {
        type: res.ext === 'mp4' ? 'video/mp4' : 'video/webm',
      });
      actualExt = res.ext;
    }
    outputHasAudio = res.hasAudio;
  } else {
    // VAP / YYEVA / Dual Alpha MP4
    const planFormat: 'vap' | 'yyeva' = fmt === 'vap' ? 'vap' : 'yyeva';
    const plan = planVapMaskAtlasLayout({
      format: planFormat,
      W,
      H,
      srcW: W,
      srcH: H,
      slots: [],
    });
    let grayCvs: HTMLCanvasElement | null = null;
    let grayCtx: CanvasRenderingContext2D | null = null;

    const res = await encodeCanvasesToMp4OrWebm(
      plan.VW,
      plan.VH,
      targetFps,
      outFrameCount,
      cfg.quality,
      (ctx, idx) => {
        onProgress?.(35 + Math.round((idx / outFrameCount) * 55));
        ctx.fillStyle = '#000000';
        ctx.fillRect(0, 0, plan.VW, plan.VH);
        drawTransformedFrame(workCtx, sampleAtOutIndex(idx), W, H, cfg, null);
        ctx.drawImage(workCvs, plan.rgbFrame[0], plan.rgbFrame[1], plan.rgbFrame[2], plan.rgbFrame[3]);

        const glGrayOk = drawBatchAlphaGrayscaleWebGL(
          workCvs,
          ctx,
          plan.aFrame[0],
          plan.aFrame[1],
          plan.aFrame[2],
          plan.aFrame[3]
        );
        if (!glGrayOk) {
          if (!grayCvs) {
            grayCvs = document.createElement('canvas');
            grayCvs.width = plan.W;
            grayCvs.height = plan.H;
            grayCtx = grayCvs.getContext('2d', { willReadFrequently: true });
          }
          if (grayCvs && grayCtx) {
            grayCtx.clearRect(0, 0, plan.W, plan.H);
            grayCtx.drawImage(workCvs, 0, 0, plan.W, plan.H);
            const imgData = grayCtx.getImageData(0, 0, plan.W, plan.H);
            const px = imgData.data;
            for (let i = 0; i < px.length; i += 4) {
              px[i] = px[i + 1] = px[i + 2] = px[i + 3];
              px[i + 3] = 255;
            }
            grayCtx.putImageData(imgData, 0, 0);
            ctx.drawImage(grayCvs, plan.aFrame[0], plan.aFrame[1], plan.aFrame[2], plan.aFrame[3]);
          }
        }
      },
      false,
      activeAudioBuffer
    );

    if (fmt === 'vap' || fmt === 'yyeva') {
      if (res.ext !== 'mp4') {
        throw new Error(
          `Failed to encode H.264 MP4 stream for ${fmt.toUpperCase()} (${plan.VW}x${plan.VH}).`
        );
      }
      const { metaJson } = buildVapDynamicMetadataJson({
        plan,
        nk: outFrameCount,
        fps: targetFps,
        start: 0,
        end: outFrameCount / targetFps,
        srcFps: targetFps,
        srcTotalFrames: outFrameCount,
        srcW: W,
        srcH: H,
        sourceMeta: null,
      });
      const packaged = packageMp4WithVapYyevaMeta(res.bytes, fmt, metaJson);
      finalBlob = new Blob([packaged.slice()], { type: 'video/mp4' });
      actualExt = 'mp4';
    } else {
      finalBlob = new Blob([res.bytes.slice()], {
        type: res.ext === 'mp4' ? 'video/mp4' : 'video/webm',
      });
      actualExt = res.ext;
    }
    outputHasAudio = res.hasAudio;
  }

  const finalOutName =
    actualExt && !outName.toLowerCase().endsWith(`.${actualExt.toLowerCase()}`)
      ? outName.replace(/\.[^.]+$/, `.${actualExt}`)
      : outName;

  onProgress?.(100);
  const url = URL.createObjectURL(finalBlob);
  return {
    decoded,
    result: {
      blob: finalBlob,
      url,
      fileName: finalOutName,
      format: fmt,
      width: W,
      height: H,
      fps: targetFps,
      durationSec: Number((outFrameCount / Math.max(1, targetFps)).toFixed(2)),
      sizeBytes: finalBlob.size,
      hasAudio: outputHasAudio,
      actualExt,
    },
  };
}

// ─── ZIP Packager ───────────────────────────────────────────────────────────
export async function packageBatchResultsAsZip(
  completedVariants: BatchOutputVariant[]
): Promise<{ blob: Blob; fileName: string; fileCount: number }> {
  const ready = completedVariants.filter((v) => v.status === 'done' && v.result?.blob);
  const zip = new JSZip();
  const rawNames = ready.map((v) => v.result!.fileName || v.outputFileName);
  const uniqueNames = resolveUniqueZipEntryNames(rawNames);
  for (let i = 0; i < ready.length; i++) {
    zip.file(uniqueNames[i], ready[i].result!.blob);
  }
  const blob = await zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: { level: 9 },
  });
  const stamp = new Date().toISOString().slice(0, 10);
  return {
    blob,
    fileName: `motiontools_batch_${stamp}.zip`,
    fileCount: ready.length,
  };
}

// Keep unused reference tree-shakable if needed cleanly
export const __batchEngineVersion = '1.0.0';
export { renderSvgaMovieToWebpFrames, even };
