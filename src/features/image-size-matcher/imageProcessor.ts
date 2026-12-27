import JSZip from 'jszip';
import {
  formatToExt,
  formatToMime,
  injectJpegMetadata,
  injectPngMetadata,
  injectWebpMetadata,
  parseImageMetadata,
  sampleCornerColorHex,
  type ImageFormatId,
  type ParsedImageMetadata,
} from './metadata';

export type FitMode = 'fit' | 'fill' | 'stretch' | 'smart-fit';
export type OutputFormatMode = 'match-ref' | 'keep' | 'png' | 'jpeg' | 'webp';

export interface MatcherSettings {
  fitMode: FitMode;
  softBlurBackdrop: boolean;
  outputFormatMode: OutputFormatMode;
  preserveAlpha: boolean;
  bgColor: string;
  useRefCornerBg: boolean;
  quality: number; // 50..100
  lockFullRefMatch: boolean;
}

export interface ProcessedImageResult {
  blob: Blob;
  url: string;
  metadata: ParsedImageMetadata;
  fileName: string;
  exactMatch: boolean;
  mismatchReasons: string[];
}

export async function computeContentHash(file: File): Promise<string> {
  try {
    const buf = await file.arrayBuffer();
    if (typeof crypto !== 'undefined' && crypto.subtle) {
      const digest = await crypto.subtle.digest('SHA-256', buf);
      const arr = new Uint8Array(digest);
      let hex = '';
      for (let i = 0; i < Math.min(16, arr.length); i++) {
        hex += arr[i].toString(16).padStart(2, '0');
      }
      return `${file.size}:${hex}`;
    }
    const bytes = new Uint8Array(buf);
    let h = 2166136261;
    const step = Math.max(1, Math.floor(bytes.length / 4096));
    for (let i = 0; i < bytes.length; i += step) {
      h ^= bytes[i];
      h = Math.imul(h, 16777619);
    }
    return `${file.size}:${(h >>> 0).toString(16)}`;
  } catch {
    return `${file.size}:${file.name}:${file.lastModified}`;
  }
}

export async function inspectImageFile(file: File): Promise<{
  metadata: ParsedImageMetadata;
  previewUrl: string;
}> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const metadata = parseImageMetadata(bytes);
  const previewUrl = URL.createObjectURL(file);

  // Sample dimensions & corner background color if needed
  try {
    const bitmap = await createImageBitmap(file);
    try {
      if (metadata.width === 0) metadata.width = bitmap.width;
      if (metadata.height === 0) metadata.height = bitmap.height;
      const sw = Math.min(64, Math.max(2, bitmap.width));
      const sh = Math.min(64, Math.max(2, bitmap.height));
      const cv = document.createElement('canvas');
      cv.width = sw;
      cv.height = sh;
      const ctx = cv.getContext('2d', { willReadFrequently: true });
      if (ctx) {
        ctx.drawImage(bitmap, 0, 0, sw, sh);
        const data = ctx.getImageData(0, 0, sw, sh).data;
        metadata.cornerColorHex = sampleCornerColorHex(data, sw, sh);
        if (!metadata.hasAlpha && (metadata.format === 'png' || metadata.format === 'webp')) {
          for (let i = 3; i < data.length; i += 4) {
            if (data[i] < 252) {
              metadata.hasAlpha = true;
              break;
            }
          }
        }
      }
    } finally {
      bitmap.close();
    }
  } catch {
    // Fallback gracefully if image header alone was sufficient
  }

  return { metadata, previewUrl };
}

function findTrimBounds(bitmap: ImageBitmap): { sx: number; sy: number; sw: number; sh: number } {
  const maxProbe = 256;
  const k = Math.min(1, maxProbe / Math.max(1, bitmap.width, bitmap.height));
  const pw = Math.max(2, Math.round(bitmap.width * k));
  const ph = Math.max(2, Math.round(bitmap.height * k));
  const cv = document.createElement('canvas');
  cv.width = pw;
  cv.height = ph;
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  if (!ctx) return { sx: 0, sy: 0, sw: bitmap.width, sh: bitmap.height };
  ctx.drawImage(bitmap, 0, 0, pw, ph);
  const d = ctx.getImageData(0, 0, pw, ph).data;

  // Detect transparent edge trim; otherwise detect nearly uniform background color trim
  let minX = pw, minY = ph, maxX = -1, maxY = -1;
  let hasTrans = false;
  for (let i = 3; i < d.length; i += 4) {
    if (d[i] < 20) {
      hasTrans = true;
      break;
    }
  }

  if (hasTrans) {
    for (let y = 0; y < ph; y++) {
      for (let x = 0; x < pw; x++) {
        if (d[(y * pw + x) * 4 + 3] > 12) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
  } else {
    return { sx: 0, sy: 0, sw: bitmap.width, sh: bitmap.height };
  }

  if (maxX < minX || maxY < minY) {
    return { sx: 0, sy: 0, sw: bitmap.width, sh: bitmap.height };
  }

  const sx = Math.max(0, Math.floor(minX / k) - 2);
  const sy = Math.max(0, Math.floor(minY / k) - 2);
  const sw = Math.min(bitmap.width - sx, Math.ceil((maxX - minX + 1) / k) + 4);
  const sh = Math.min(bitmap.height - sy, Math.ceil((maxY - minY + 1) / k) + 4);
  return { sx, sy, sw: Math.max(1, sw), sh: Math.max(1, sh) };
}

function resolveTargetFormat(
  refMeta: ParsedImageMetadata,
  sourceFormat: ImageFormatId,
  settings: MatcherSettings
): ImageFormatId {
  if (settings.lockFullRefMatch || settings.outputFormatMode === 'match-ref') {
    return refMeta.format === 'png' || refMeta.format === 'jpeg' || refMeta.format === 'webp'
      ? refMeta.format
      : 'png';
  }
  if (settings.outputFormatMode === 'keep') {
    return sourceFormat === 'png' || sourceFormat === 'jpeg' || sourceFormat === 'webp'
      ? sourceFormat
      : 'png';
  }
  return settings.outputFormatMode;
}

function replaceExtension(originalName: string, newExt: string): string {
  const base = originalName.replace(/\.[^.]+$/, '');
  return `${base}.${newExt}`;
}

function canvasToBlob(cv: HTMLCanvasElement, mime: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    cv.toBlob(
      (b) => {
        if (b) resolve(b);
        else reject(new Error('Failed to encode canvas'));
      },
      mime,
      mime === 'image/png' ? undefined : Math.max(0.1, Math.min(1, quality))
    );
  });
}

export async function processImageToMatchReference(
  file: File,
  sourceMeta: ParsedImageMetadata,
  refMeta: ParsedImageMetadata,
  settings: MatcherSettings
): Promise<ProcessedImageResult> {
  const targetW = Math.max(1, Math.round(refMeta.width));
  const targetH = Math.max(1, Math.round(refMeta.height));
  const targetFmt = resolveTargetFormat(refMeta, sourceMeta.format, settings);
  const targetMime = formatToMime(targetFmt);
  const targetExt = formatToExt(targetFmt);
  const wantAlpha =
    targetFmt !== 'jpeg' &&
    (settings.lockFullRefMatch ? refMeta.hasAlpha || sourceMeta.hasAlpha : settings.preserveAlpha);

  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  let blob: Blob;
  try {
    const cv = document.createElement('canvas');
    cv.width = targetW;
    cv.height = targetH;
    const ctx = cv.getContext('2d', { alpha: wantAlpha || targetFmt !== 'jpeg' });
    if (!ctx) throw new Error('Canvas 2D unavailable');

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    // Fill background when opaque or when user chose a background color / ref corner match
    const fillBg =
      targetFmt === 'jpeg' ||
      !wantAlpha ||
      (!settings.useRefCornerBg && settings.bgColor !== 'transparent');
    const resolvedBg = settings.useRefCornerBg
      ? refMeta.cornerColorHex || settings.bgColor || '#000000'
      : settings.bgColor || '#000000';

    if (targetFmt === 'jpeg' || !wantAlpha) {
      ctx.fillStyle = resolvedBg === 'transparent' ? '#000000' : resolvedBg;
      ctx.fillRect(0, 0, targetW, targetH);
    } else if (fillBg && resolvedBg !== 'transparent' && settings.fitMode !== 'fill' && settings.fitMode !== 'stretch') {
      // Only fill margins if reference itself has an opaque corner background
      if (settings.useRefCornerBg && refMeta.cornerColorHex && !refMeta.hasAlpha) {
        ctx.fillStyle = refMeta.cornerColorHex;
        ctx.fillRect(0, 0, targetW, targetH);
      } else if (!settings.useRefCornerBg && settings.bgColor !== 'transparent') {
        ctx.fillStyle = settings.bgColor;
        ctx.fillRect(0, 0, targetW, targetH);
      }
    } else {
      ctx.clearRect(0, 0, targetW, targetH);
    }

    const srcRect =
      settings.fitMode === 'smart-fit'
        ? findTrimBounds(bitmap)
        : { sx: 0, sy: 0, sw: bitmap.width, sh: bitmap.height };

    // Optional soft blurred backdrop for margins in fit / smart-fit
    if (settings.softBlurBackdrop && (settings.fitMode === 'fit' || settings.fitMode === 'smart-fit')) {
      const kCover = Math.max(targetW / srcRect.sw, targetH / srcRect.sh);
      const bw = srcRect.sw * kCover;
      const bh = srcRect.sh * kCover;
      ctx.save();
      ctx.filter = `blur(${Math.max(10, Math.round(Math.min(targetW, targetH) * 0.03))}px) brightness(0.75)`;
      ctx.drawImage(
        bitmap,
        srcRect.sx,
        srcRect.sy,
        srcRect.sw,
        srcRect.sh,
        (targetW - bw) / 2,
        (targetH - bh) / 2,
        bw,
        bh
      );
      ctx.restore();
    }

    if (settings.fitMode === 'stretch') {
      ctx.drawImage(bitmap, 0, 0, bitmap.width, bitmap.height, 0, 0, targetW, targetH);
    } else if (settings.fitMode === 'fill') {
      const k = Math.max(targetW / bitmap.width, targetH / bitmap.height);
      const dw = bitmap.width * k;
      const dh = bitmap.height * k;
      ctx.drawImage(bitmap, 0, 0, bitmap.width, bitmap.height, (targetW - dw) / 2, (targetH - dh) / 2, dw, dh);
    } else {
      // fit or smart-fit
      const padRatio = settings.fitMode === 'smart-fit' ? 0.94 : 1.0;
      const k = Math.min((targetW * padRatio) / srcRect.sw, (targetH * padRatio) / srcRect.sh);
      const dw = srcRect.sw * k;
      const dh = srcRect.sh * k;
      ctx.drawImage(
        bitmap,
        srcRect.sx,
        srcRect.sy,
        srcRect.sw,
        srcRect.sh,
        (targetW - dw) / 2,
        (targetH - dh) / 2,
        dw,
        dh
      );
    }

    blob = await canvasToBlob(cv, targetMime, settings.quality / 100);
  } finally {
    bitmap.close();
  }

  // Inject exact DPI & ICC/sRGB metadata from reference image
  const rawBytes = new Uint8Array(await blob.arrayBuffer());
  let finalBytes: Uint8Array = rawBytes;
  if (targetFmt === 'png') {
    finalBytes = injectPngMetadata(rawBytes, refMeta.dpiX, refMeta.dpiY, {
      iccChunkData: refMeta.format === 'png' ? refMeta.iccProfile : null,
      srgb: refMeta.hasSrgbChunk || refMeta.colorSpace === 'sRGB',
    });
  } else if (targetFmt === 'jpeg') {
    finalBytes = injectJpegMetadata(
      rawBytes,
      refMeta.dpiX,
      refMeta.dpiY,
      refMeta.format === 'jpeg' ? refMeta.iccProfile : null
    );
  } else if (targetFmt === 'webp') {
    finalBytes = injectWebpMetadata(
      rawBytes,
      targetW,
      targetH,
      wantAlpha,
      refMeta.dpiX,
      refMeta.dpiY,
      refMeta.format === 'webp' ? refMeta.iccProfile : null
    );
  }

  const finalBlob = new Blob([new Uint8Array(finalBytes)], { type: targetMime });
  const outMeta = parseImageMetadata(finalBytes);
  const mismatchReasons: string[] = [];
  if (outMeta.width !== targetW || outMeta.height !== targetH) mismatchReasons.push('dimensions');
  if (outMeta.format !== targetFmt) mismatchReasons.push('format');
  if (refMeta.dpiX && outMeta.dpiX && Math.abs(outMeta.dpiX - refMeta.dpiX) > 2) mismatchReasons.push('dpi');

  return {
    blob: finalBlob,
    url: URL.createObjectURL(finalBlob),
    metadata: outMeta,
    fileName: replaceExtension(file.name, targetExt),
    exactMatch: mismatchReasons.length === 0,
    mismatchReasons,
  };
}

export function ensureUniqueZipNames(names: string[]): string[] {
  const seen = new Map<string, number>();
  return names.map((name) => {
    const key = name.toLowerCase();
    const count = seen.get(key) ?? 0;
    seen.set(key, count + 1);
    if (count === 0) return name;
    const dot = name.lastIndexOf('.');
    if (dot > 0) {
      return `${name.slice(0, dot)}_${count + 1}${name.slice(dot)}`;
    }
    return `${name}_${count + 1}`;
  });
}

export async function downloadResultsAsZip(
  items: Array<{ fileName: string; blob: Blob }>,
  zipName = 'matched-images.zip'
): Promise<void> {
  const zip = new JSZip();
  const uniqueNames = ensureUniqueZipNames(items.map((i) => i.fileName));
  items.forEach((item, idx) => {
    zip.file(uniqueNames[idx], item.blob, { compression: 'STORE' });
  });
  const blob = await zip.generateAsync({ type: 'blob', compression: 'STORE' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = zipName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
