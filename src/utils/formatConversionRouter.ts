import type { DetectedMediaFormat } from './fileFormatDetector';
import { cleanMediaFileExtension } from './fileFormatDetector';

export const CANONICAL_EXPORT_FORMATS = new Set([
  'orig',
  'svga',
  'pag',
  'vap',
  'yyeva',
  'dual',
  'mp4',
  'webm',
  'mov',
  'gif',
  'apng',
  'webp',
  'lottie',
  'dotlottie',
  'zip',
  'ae_script',
  'png',
  'jpg',
]);

const EXT_OR_FORMAT_TO_TARGET: Record<string, string> = {
  svga: 'svga',
  pag: 'pag',
  vap: 'vap',
  yyeva: 'yyeva',
  mp4: 'mp4',
  mov: 'mov',
  webm: 'webm',
  gif: 'gif',
  apng: 'apng',
  webp: 'webp',
  png: 'png',
  jpg: 'jpg',
  jpeg: 'jpg',
  json: 'lottie',
  lottie: 'dotlottie',
  dotlottie: 'dotlottie',
  zip: 'zip',
  svg: 'png',
};

export interface ResolveTargetFormatInput {
  requestedFmt?: string | null;
  overrideFmt?: string | null;
  fileName?: string | null;
  detectedFormat?: DetectedMediaFormat | string | null;
  sourceMetaKind?: 'vap' | 'yyeva' | string | null;
  hasMultiFrames?: boolean;
  needsReencode?: boolean;
}

/**
 * Deterministically resolves the effective target format across single conversion,
 * batch conversion, and re-encoding when `orig` is selected.
 * Consults binary signature (`detectedFormat`) before file extension so misnamed files
 * (e.g. APNG named `.png`, binary SVGA named `.json`, YYEVA named `.mp4`) never drop.
 */
export function resolveEffectiveTargetFormat(input: ResolveTargetFormatInput): string {
  const raw = String(input.overrideFmt || input.requestedFmt || 'orig')
    .trim()
    .toLowerCase();

  const normalizedRaw = CANONICAL_EXPORT_FORMATS.has(raw)
    ? raw
    : EXT_OR_FORMAT_TO_TARGET[raw] || 'orig';

  if (normalizedRaw !== 'orig') {
    return normalizedRaw;
  }

  if (!input.needsReencode) {
    return 'orig';
  }

  if (input.sourceMetaKind) {
    const metaKind = String(input.sourceMetaKind).toLowerCase();
    if (metaKind === 'vap' || metaKind === 'yyeva') {
      return metaKind;
    }
  }

  if (input.detectedFormat && input.detectedFormat !== 'unknown') {
    const det = String(input.detectedFormat).toLowerCase();
    if (det === 'png' && input.hasMultiFrames) return 'apng';
    if (EXT_OR_FORMAT_TO_TARGET[det]) return EXT_OR_FORMAT_TO_TARGET[det];
  }

  const ext = cleanMediaFileExtension(String(input.fileName || ''));
  if (ext === 'png' && input.hasMultiFrames) {
    return 'apng';
  }
  return EXT_OR_FORMAT_TO_TARGET[ext] || 'orig';
}

/**
 * Ensures dimensions are positive even integers (required by H.264/HEVC/WebM/SVGA encoders).
 */
export function normalizeEvenDimensions(width: number, height: number): { width: number; height: number } {
  const wRaw = Math.max(2, Math.round(Number(width) || 2));
  const hRaw = Math.max(2, Math.round(Number(height) || 2));
  return {
    width: wRaw % 2 === 0 ? wRaw : wRaw + 1,
    height: hRaw % 2 === 0 ? hRaw : hRaw + 1,
  };
}

/**
 * Clamps export framerate within safe bounds across all codecs.
 */
export function clampExportFps(fps: number, minFps = 1, maxFps = 120, fallback = 30): number {
  const n = Number(fps);
  if (!Number.isFinite(n) || n <= 0) return fallback;
  return Math.max(minFps, Math.min(maxFps, Math.round(n)));
}

/**
 * Safely seeks an HTMLVideoElement to `targetTimeSec` with guaranteed listener cleanup and timeout
 * so browser seek stalls never hang batch or single exports.
 */
export function safeSeekVideoElement(
  video: HTMLVideoElement,
  targetTimeSec: number,
  timeoutMs = 1500
): Promise<void> {
  return new Promise<void>((resolve) => {
    const dur = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : targetTimeSec + 1;
    const clamped = Math.max(0, Math.min(dur, targetTimeSec));

    if (Math.abs(video.currentTime - clamped) < 0.002 && video.readyState >= 2) {
      resolve();
      return;
    }

    let settled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const finish = () => {
      if (settled) return;
      settled = true;
      if (timer !== null) clearTimeout(timer);
      video.removeEventListener('seeked', finish);
      video.removeEventListener('error', finish);
      resolve();
    };

    timer = setTimeout(finish, Math.max(200, timeoutMs));
    video.addEventListener('seeked', finish, { once: true });
    video.addEventListener('error', finish, { once: true });
    try {
      video.currentTime = clamped;
    } catch {
      finish();
    }
  });
}
