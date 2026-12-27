export type DetectedMediaFormat =
  | 'svga'
  | 'pag'
  | 'vap'
  | 'yyeva'
  | 'mp4'
  | 'mov'
  | 'webm'
  | 'gif'
  | 'apng'
  | 'png'
  | 'webp'
  | 'jpg'
  | 'svg'
  | 'lottie'
  | 'dotlottie'
  | 'zip'
  | 'motiontools'
  | 'unknown';

export interface FileFormatDetectionResult {
  format: DetectedMediaFormat;
  isAnimatedImage: boolean;
  /** True when detected from binary magic bytes / container headers rather than extension alone */
  fromSignature: boolean;
  /** Crisp uppercase badge label (e.g. 'SVGA', 'VAP', 'APNG', 'LOTTIE') */
  badge: string;
}

const TD = new TextDecoder('utf-8', { fatal: false });

export function cleanMediaFileExtension(fileName: string): string {
  const cleaned = String(fileName || '')
    .trim()
    .replace(
      /(?:\s*\(\d+\)|\s*\[\d+\]|\s+-\s*copy(?:\s*\(\d+\))?|\s+copy(?:\s*\d+)?|\s*-\s*نسخة(?:\s*\(\d+\))?)+$/gi,
      ''
    );
  const dot = cleaned.lastIndexOf('.');
  if (dot <= 0 || dot === cleaned.length - 1) return '';
  return cleaned.slice(dot + 1).toLowerCase();
}

function indexOfAscii(buf: Uint8Array, needle: string, maxOffset = buf.length): number {
  const nLen = needle.length;
  const limit = Math.min(buf.length, maxOffset) - nLen;
  if (limit < 0 || nLen === 0) return -1;
  const c0 = needle.charCodeAt(0);
  for (let i = 0; i <= limit; i++) {
    if (buf[i] !== c0) continue;
    let match = true;
    for (let j = 1; j < nLen; j++) {
      if (buf[i + j] !== needle.charCodeAt(j)) {
        match = false;
        break;
      }
    }
    if (match) return i;
  }
  return -1;
}

function hasPagMagic(bytes: Uint8Array): boolean {
  if (bytes.length < 4) return false;
  // Standard Tencent PAG binary header starts with ASCII "PAG" (0x50 0x41 0x47)
  if (bytes[0] === 0x50 && bytes[1] === 0x41 && bytes[2] === 0x47) return true;
  return false;
}

function hasPngActlChunk(bytes: Uint8Array): boolean {
  // Scan PNG chunks before first IDAT for 'acTL' (0x61 0x63 0x54 0x4c)
  let pos = 8;
  const limit = Math.min(bytes.length, 65536);
  while (pos + 8 <= limit) {
    const chunkLen =
      ((bytes[pos] << 24) |
        (bytes[pos + 1] << 16) |
        (bytes[pos + 2] << 8) |
        bytes[pos + 3]) >>>
      0;
    const t0 = bytes[pos + 4];
    const t1 = bytes[pos + 5];
    const t2 = bytes[pos + 6];
    const t3 = bytes[pos + 7];
    // 'acTL'
    if (t0 === 0x61 && t1 === 0x63 && t2 === 0x54 && t3 === 0x4c) return true;
    // 'IDAT' or 'IEND' — acTL must appear before IDAT per APNG spec
    if (
      (t0 === 0x49 && t1 === 0x44 && t2 === 0x41 && t3 === 0x54) ||
      (t0 === 0x49 && t1 === 0x45 && t2 === 0x4e && t3 === 0x44)
    ) {
      return false;
    }
    const nextPos = pos + 12 + chunkLen;
    if (nextPos <= pos || nextPos > limit) break;
    pos = nextPos;
  }
  return false;
}

function hasWebpAnimChunk(bytes: Uint8Array): boolean {
  const limit = Math.min(bytes.length, 4096);
  // VP8X flag bit 1 (0x02) at offset 20 indicates animation, or presence of 'ANIM'/'ANMF'
  if (
    limit >= 24 &&
    bytes[12] === 0x56 &&
    bytes[13] === 0x50 &&
    bytes[14] === 0x38 &&
    bytes[15] === 0x58
  ) {
    if ((bytes[20] & 0x02) !== 0) return true;
  }
  return indexOfAscii(bytes, 'ANIM', limit) >= 0 || indexOfAscii(bytes, 'ANMF', limit) >= 0;
}

function looksLikeZlibHeader(bytes: Uint8Array): boolean {
  if (bytes.length < 2) return false;
  const cmf = bytes[0];
  const flg = bytes[1];
  // RFC 1950 zlib header: CM=8 (deflate), CINFO<=7, and ((cmf*256 + flg) % 31 === 0)
  if ((cmf & 0x0f) !== 8) return false;
  if ((cmf >>> 4) > 7) return false;
  return ((cmf << 8) + flg) % 31 === 0;
}

function formatToBadge(format: DetectedMediaFormat, fallbackExt: string): string {
  switch (format) {
    case 'svga':
      return 'SVGA';
    case 'pag':
      return 'PAG';
    case 'vap':
      return 'VAP';
    case 'yyeva':
      return 'YYEVA';
    case 'mp4':
      return 'MP4';
    case 'mov':
      return 'MOV';
    case 'webm':
      return 'WEBM';
    case 'gif':
      return 'GIF';
    case 'apng':
      return 'APNG';
    case 'png':
      return 'PNG';
    case 'webp':
      return 'WEBP';
    case 'jpg':
      return 'JPG';
    case 'svg':
      return 'SVG';
    case 'lottie':
      return 'LOTTIE';
    case 'dotlottie':
      return 'LOTTIE';
    case 'zip':
      return 'ZIP';
    case 'motiontools':
      return 'PROJ';
    default:
      return (fallbackExt || 'FILE').toUpperCase().slice(0, 6);
  }
}

/**
 * Pure, ultra-fast (<1ms) media format classifier using binary magic bytes + header/tail chunks.
 * Works accurately even when file extensions are missing, uppercase, or mismatched.
 */
export function detectFormatFromHeaderBytes(
  headBytes: Uint8Array,
  tailBytes: Uint8Array | null,
  fileName = ''
): FileFormatDetectionResult {
  const ext = cleanMediaFileExtension(fileName);

  if (ext === 'motiontools') {
    return {
      format: 'motiontools',
      isAnimatedImage: false,
      fromSignature: false,
      badge: 'PROJ',
    };
  }

  const head = headBytes || new Uint8Array(0);
  const tail = tailBytes && tailBytes.length > 0 ? tailBytes : null;

  // 1. PAG binary signature ("PAG...")
  if (hasPagMagic(head)) {
    return { format: 'pag', isAnimatedImage: true, fromSignature: true, badge: 'PAG' };
  }

  // 2. PNG / APNG signature (89 50 4E 47)
  if (
    head.length >= 8 &&
    head[0] === 0x89 &&
    head[1] === 0x50 &&
    head[2] === 0x4e &&
    head[3] === 0x47
  ) {
    const isApng = hasPngActlChunk(head);
    const fmt: DetectedMediaFormat = isApng ? 'apng' : 'png';
    return {
      format: fmt,
      isAnimatedImage: isApng,
      fromSignature: true,
      badge: isApng ? 'APNG' : 'PNG',
    };
  }

  // 3. JPEG signature (FF D8 FF)
  if (head.length >= 3 && head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) {
    return { format: 'jpg', isAnimatedImage: false, fromSignature: true, badge: 'JPG' };
  }

  // 4. GIF signature ("GIF87a" / "GIF89a")
  if (
    head.length >= 6 &&
    head[0] === 0x47 &&
    head[1] === 0x49 &&
    head[2] === 0x46 &&
    head[3] === 0x38
  ) {
    return { format: 'gif', isAnimatedImage: true, fromSignature: true, badge: 'GIF' };
  }

  // 5. WebP signature ("RIFF....WEBP")
  if (
    head.length >= 12 &&
    head[0] === 0x52 &&
    head[1] === 0x49 &&
    head[2] === 0x46 &&
    head[3] === 0x46 &&
    head[8] === 0x57 &&
    head[9] === 0x45 &&
    head[10] === 0x42 &&
    head[11] === 0x50
  ) {
    const isAnim = hasWebpAnimChunk(head);
    return { format: 'webp', isAnimatedImage: isAnim, fromSignature: true, badge: 'WEBP' };
  }

  // 6. WebM / Matroska EBML signature (1A 45 DF A3)
  if (
    head.length >= 4 &&
    head[0] === 0x1a &&
    head[1] === 0x45 &&
    head[2] === 0xdf &&
    head[3] === 0xa3
  ) {
    return { format: 'webm', isAnimatedImage: true, fromSignature: true, badge: 'WEBM' };
  }

  // 7. ISO BMFF containers: MP4 / MOV / VAP / YYEVA ('ftyp' at offset 4..64KB)
  const ftypPos = indexOfAscii(head, 'ftyp', Math.min(head.length, 65536));
  if (ftypPos >= 4) {
    const hasVapc =
      indexOfAscii(head, 'vapc') >= 0 || (tail !== null && indexOfAscii(tail, 'vapc') >= 0);
    if (hasVapc) {
      return { format: 'vap', isAnimatedImage: true, fromSignature: true, badge: 'VAP' };
    }
    const hasYyeva =
      indexOfAscii(head, 'yyev') >= 0 ||
      indexOfAscii(head, 'yyeva') >= 0 ||
      (tail !== null && (indexOfAscii(tail, 'yyev') >= 0 || indexOfAscii(tail, 'yyeva') >= 0));
    if (hasYyeva) {
      return { format: 'yyeva', isAnimatedImage: true, fromSignature: true, badge: 'YYEVA' };
    }
    const brandStart = ftypPos + 4;
    const majorBrand =
      brandStart + 4 <= head.length ? TD.decode(head.subarray(brandStart, brandStart + 4)) : '';
    if (majorBrand === 'qt  ' || ext === 'mov') {
      return { format: 'mov', isAnimatedImage: true, fromSignature: true, badge: 'MOV' };
    }
    if (ext === 'vap') {
      return { format: 'vap', isAnimatedImage: true, fromSignature: true, badge: 'VAP' };
    }
    if (ext === 'yyeva') {
      return { format: 'yyeva', isAnimatedImage: true, fromSignature: true, badge: 'YYEVA' };
    }
    return { format: 'mp4', isAnimatedImage: true, fromSignature: true, badge: 'MP4' };
  }

  // 8. ZIP containers (PK\x03\x04 / PK\x05\x06): SVGA 1.x, DotLottie (.lottie), VAP/YYEVA zip, or PNG Sequence ZIP
  if (head.length >= 4 && head[0] === 0x50 && head[1] === 0x4b && (head[2] === 0x03 || head[2] === 0x05)) {
    const hasMovieSpec =
      indexOfAscii(head, 'movie.spec') >= 0 ||
      (tail !== null && indexOfAscii(tail, 'movie.spec') >= 0);
    if (hasMovieSpec || ext === 'svga') {
      return { format: 'svga', isAnimatedImage: true, fromSignature: true, badge: 'SVGA' };
    }
    const hasDotLottieManifest =
      (indexOfAscii(head, 'manifest.json') >= 0 ||
        (tail !== null && indexOfAscii(tail, 'manifest.json') >= 0)) &&
      (indexOfAscii(head, 'animations/') >= 0 ||
        indexOfAscii(head, 'a/') >= 0 ||
        (tail !== null &&
          (indexOfAscii(tail, 'animations/') >= 0 || indexOfAscii(tail, 'a/') >= 0)));
    if (hasDotLottieManifest || ext === 'lottie') {
      return { format: 'dotlottie', isAnimatedImage: true, fromSignature: true, badge: 'LOTTIE' };
    }
    if (ext === 'vap') {
      return { format: 'vap', isAnimatedImage: true, fromSignature: true, badge: 'VAP' };
    }
    if (ext === 'yyeva') {
      return { format: 'yyeva', isAnimatedImage: true, fromSignature: true, badge: 'YYEVA' };
    }
    return { format: 'zip', isAnimatedImage: true, fromSignature: true, badge: 'ZIP' };
  }

  // 9. SVGA 2.0 zlib-compressed protobuf stream (RFC 1950 zlib header: 0x78 0x9C / 0x78 0xDA / 0x78 0x01 / 0x78 0x5E)
  if (looksLikeZlibHeader(head)) {
    return { format: 'svga', isAnimatedImage: true, fromSignature: true, badge: 'SVGA' };
  }

  // 10. Text-based formats: Lottie JSON or SVG
  const textSample = TD.decode(head.subarray(0, Math.min(head.length, 4096))).trimStart();
  if (textSample.startsWith('{')) {
    if (
      /"layers"\s*:/.test(textSample) ||
      /"fr"\s*:/.test(textSample) ||
      /"op"\s*:/.test(textSample) ||
      ext === 'json'
    ) {
      return { format: 'lottie', isAnimatedImage: true, fromSignature: true, badge: 'LOTTIE' };
    }
  }
  if (
    /^<svg[\s>]/i.test(textSample) ||
    (/^<\?xml/i.test(textSample) && /<svg[\s>]/i.test(textSample))
  ) {
    return { format: 'svg', isAnimatedImage: false, fromSignature: true, badge: 'SVG' };
  }

  // 11. Extension fallback when signature was ambiguous
  const extMap: Record<string, DetectedMediaFormat> = {
    svga: 'svga',
    pag: 'pag',
    vap: 'vap',
    yyeva: 'yyeva',
    mp4: 'mp4',
    mov: 'mov',
    webm: 'webm',
    gif: 'gif',
    apng: 'apng',
    png: 'png',
    webp: 'webp',
    jpg: 'jpg',
    jpeg: 'jpg',
    svg: 'svg',
    json: 'lottie',
    lottie: 'dotlottie',
    zip: 'zip',
  };
  const mapped = extMap[ext] || 'unknown';
  return {
    format: mapped,
    isAnimatedImage: !['png', 'jpg', 'svg', 'unknown', 'motiontools'].includes(mapped),
    fromSignature: false,
    badge: formatToBadge(mapped, ext),
  };
}

/**
 * Ultra-fast async file format detector (<1ms even on 50MB+ files) that slices only
 * the first 64KB and last 64KB instead of reading the entire file into memory.
 */
export async function detectFileFormatFast(file: File): Promise<FileFormatDetectionResult> {
  if (!file) {
    return { format: 'unknown', isAnimatedImage: false, fromSignature: false, badge: 'FILE' };
  }
  const cached = (file as any).__fastDetectedFormat as FileFormatDetectionResult | undefined;
  if (cached) return cached;

  const HEAD_LIMIT = 65536;
  const TAIL_LIMIT = 65536;

  let headBytes: Uint8Array = new Uint8Array(0);
  let tailBytes: Uint8Array | null = null;

  try {
    const size = file.size || 0;
    const headEnd = Math.min(size, HEAD_LIMIT);
    const reads: Promise<ArrayBuffer>[] = [file.slice(0, headEnd).arrayBuffer()];
    if (size > HEAD_LIMIT) {
      const tailStart = Math.max(headEnd, size - TAIL_LIMIT);
      reads.push(file.slice(tailStart, size).arrayBuffer());
    }
    const buffers = await Promise.all(reads);
    headBytes = new Uint8Array(buffers[0]);
    if (buffers[1]) {
      tailBytes = new Uint8Array(buffers[1]);
    }
  } catch {
    // Fall back to extension-only detection if slice fails
  }

  const result = detectFormatFromHeaderBytes(headBytes, tailBytes, file.name);
  try {
    (file as any).__fastDetectedFormat = result;
  } catch {
    // Ignore non-extensible File objects
  }
  return result;
}

/**
 * Maps any detected format to its corresponding batch/exporter target format key
 * (used when targetFormat === 'orig' with compression or edits).
 */
export function detectedFormatToExportKey(format: DetectedMediaFormat): string {
  switch (format) {
    case 'svga':
      return 'svga';
    case 'pag':
      return 'pag';
    case 'vap':
      return 'vap';
    case 'yyeva':
      return 'yyeva';
    case 'mp4':
      return 'mp4';
    case 'mov':
      return 'mov';
    case 'webm':
      return 'webm';
    case 'gif':
      return 'gif';
    case 'apng':
      return 'apng';
    case 'png':
      return 'png';
    case 'webp':
      return 'webp';
    case 'jpg':
      return 'jpg';
    case 'svg':
      return 'png';
    case 'lottie':
      return 'lottie';
    case 'dotlottie':
      return 'dotlottie';
    case 'zip':
      return 'zip';
    default:
      return 'orig';
  }
}
