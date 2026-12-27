export type ImageFormatId = 'png' | 'jpeg' | 'webp' | 'gif' | 'bmp' | 'unknown';

export interface ParsedImageMetadata {
  format: ImageFormatId;
  mime: string;
  extension: string;
  width: number;
  height: number;
  dpiX: number | null;
  dpiY: number | null;
  hasAlpha: boolean;
  orientation: number;
  colorSpace: 'sRGB' | 'ICC' | 'unknown';
  iccProfile: Uint8Array | null;
  hasSrgbChunk: boolean;
  fileSize: number;
  cornerColorHex: string | null;
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

export function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) {
    c = CRC_TABLE[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function readU32BE(b: Uint8Array, o: number): number {
  return ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0;
}
function readU16BE(b: Uint8Array, o: number): number {
  return (b[o] << 8) | b[o + 1];
}
function readU16LE(b: Uint8Array, o: number): number {
  return b[o] | (b[o + 1] << 8);
}
function readU24LE(b: Uint8Array, o: number): number {
  return b[o] | (b[o + 1] << 8) | (b[o + 2] << 16);
}
function readU32LE(b: Uint8Array, o: number): number {
  return (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;
}
function writeU32BE(b: Uint8Array, o: number, v: number): void {
  b[o] = (v >>> 24) & 0xff;
  b[o + 1] = (v >>> 16) & 0xff;
  b[o + 2] = (v >>> 8) & 0xff;
  b[o + 3] = v & 0xff;
}
function writeU16BE(b: Uint8Array, o: number, v: number): void {
  b[o] = (v >>> 8) & 0xff;
  b[o + 1] = v & 0xff;
}
function writeU32LE(b: Uint8Array, o: number, v: number): void {
  b[o] = v & 0xff;
  b[o + 1] = (v >>> 8) & 0xff;
  b[o + 2] = (v >>> 16) & 0xff;
  b[o + 3] = (v >>> 24) & 0xff;
}
function writeU24LE(b: Uint8Array, o: number, v: number): void {
  b[o] = v & 0xff;
  b[o + 1] = (v >>> 8) & 0xff;
  b[o + 2] = (v >>> 16) & 0xff;
}
function readAscii(b: Uint8Array, o: number, len: number): string {
  let s = '';
  for (let i = 0; i < len && o + i < b.length; i++) {
    s += String.fromCharCode(b[o + i]);
  }
  return s;
}

export function formatToMime(fmt: ImageFormatId): string {
  if (fmt === 'png') return 'image/png';
  if (fmt === 'jpeg') return 'image/jpeg';
  if (fmt === 'webp') return 'image/webp';
  if (fmt === 'gif') return 'image/gif';
  if (fmt === 'bmp') return 'image/bmp';
  return 'image/png';
}

export function formatToExt(fmt: ImageFormatId): string {
  if (fmt === 'jpeg') return 'jpg';
  if (fmt === 'unknown') return 'png';
  return fmt;
}

function parseExifTiff(tiff: Uint8Array): { orientation: number; dpiX: number | null; dpiY: number | null } {
  let orientation = 1;
  let dpiX: number | null = null;
  let dpiY: number | null = null;
  if (tiff.length < 8) return { orientation, dpiX, dpiY };
  const le = tiff[0] === 0x49 && tiff[1] === 0x49;
  const be = tiff[0] === 0x4d && tiff[1] === 0x4d;
  if (!le && !be) return { orientation, dpiX, dpiY };
  const u16 = (o: number) => (le ? readU16LE(tiff, o) : readU16BE(tiff, o));
  const u32 = (o: number) => (le ? readU32LE(tiff, o) : readU32BE(tiff, o));
  const magic = u16(2);
  if (magic !== 42) return { orientation, dpiX, dpiY };
  const ifd0 = u32(4);
  if (ifd0 + 2 > tiff.length) return { orientation, dpiX, dpiY };
  const count = u16(ifd0);
  let resUnit = 2; // inches by default
  let xRes: number | null = null;
  let yRes: number | null = null;

  for (let i = 0; i < count; i++) {
    const e = ifd0 + 2 + i * 12;
    if (e + 12 > tiff.length) break;
    const tag = u16(e);
    const type = u16(e + 2);
    const valOffset = e + 8;
    if (tag === 0x0112) {
      orientation = u16(valOffset) || 1;
    } else if (tag === 0x0128) {
      resUnit = u16(valOffset) || 2;
    } else if ((tag === 0x011a || tag === 0x011b) && type === 5) {
      const ptr = u32(valOffset);
      if (ptr + 8 <= tiff.length) {
        const num = u32(ptr);
        const den = u32(ptr + 4);
        if (den > 0) {
          const val = num / den;
          if (tag === 0x011a) xRes = val;
          else yRes = val;
        }
      }
    }
  }
  if (xRes && yRes) {
    if (resUnit === 3) {
      // pixels per cm -> DPI
      dpiX = Math.round(xRes * 2.54);
      dpiY = Math.round(yRes * 2.54);
    } else {
      dpiX = Math.round(xRes);
      dpiY = Math.round(yRes);
    }
  }
  return { orientation, dpiX, dpiY };
}

function parsePngMetadata(bytes: Uint8Array): ParsedImageMetadata {
  let width = 0;
  let height = 0;
  let hasAlpha = false;
  let dpiX: number | null = null;
  let dpiY: number | null = null;
  let hasSrgbChunk = false;
  let iccProfile: Uint8Array | null = null;

  let offset = 8;
  while (offset + 12 <= bytes.length) {
    const len = readU32BE(bytes, offset);
    const type = readAscii(bytes, offset + 4, 4);
    const dataStart = offset + 8;
    const dataEnd = dataStart + len;
    if (dataEnd > bytes.length) break;

    if (type === 'IHDR' && len >= 13) {
      width = readU32BE(bytes, dataStart);
      height = readU32BE(bytes, dataStart + 4);
      const colorType = bytes[dataStart + 9];
      if (colorType === 4 || colorType === 6) hasAlpha = true;
    } else if (type === 'tRNS') {
      hasAlpha = true;
    } else if (type === 'pHYs' && len >= 9) {
      const ppuX = readU32BE(bytes, dataStart);
      const ppuY = readU32BE(bytes, dataStart + 4);
      const unit = bytes[dataStart + 8];
      if (unit === 1 && ppuX > 0 && ppuY > 0) {
        dpiX = Math.round(ppuX * 0.0254);
        dpiY = Math.round(ppuY * 0.0254);
      }
    } else if (type === 'sRGB') {
      hasSrgbChunk = true;
    } else if (type === 'iCCP' && len > 2) {
      iccProfile = bytes.slice(dataStart, dataEnd);
    } else if (type === 'IEND') {
      break;
    }
    offset = dataEnd + 4;
  }

  return {
    format: 'png',
    mime: 'image/png',
    extension: 'png',
    width,
    height,
    dpiX,
    dpiY,
    hasAlpha,
    orientation: 1,
    colorSpace: iccProfile ? 'ICC' : hasSrgbChunk ? 'sRGB' : 'unknown',
    iccProfile,
    hasSrgbChunk,
    fileSize: bytes.length,
    cornerColorHex: null,
  };
}

function parseJpegMetadata(bytes: Uint8Array): ParsedImageMetadata {
  let width = 0;
  let height = 0;
  let dpiX: number | null = null;
  let dpiY: number | null = null;
  let orientation = 1;
  const iccChunks: Array<{ seq: number; total: number; data: Uint8Array }> = [];

  let offset = 2;
  while (offset + 4 <= bytes.length) {
    if (bytes[offset] !== 0xff) {
      offset++;
      continue;
    }
    const marker = bytes[offset + 1];
    if (marker === 0xd8 || marker === 0xd9 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      offset += 2;
      continue;
    }
    if (marker === 0xda) break; // SOS
    const segLen = readU16BE(bytes, offset + 2);
    const dataStart = offset + 4;
    const dataEnd = offset + 2 + segLen;
    if (dataEnd > bytes.length || segLen < 2) break;

    if (marker === 0xe0 && segLen >= 16 && readAscii(bytes, dataStart, 5) === 'JFIF\0') {
      const units = bytes[dataStart + 7];
      const xDen = readU16BE(bytes, dataStart + 8);
      const yDen = readU16BE(bytes, dataStart + 10);
      if (units === 1 && xDen > 0 && yDen > 0) {
        dpiX = xDen;
        dpiY = yDen;
      } else if (units === 2 && xDen > 0 && yDen > 0) {
        dpiX = Math.round(xDen * 2.54);
        dpiY = Math.round(yDen * 2.54);
      }
    } else if (marker === 0xe1 && segLen >= 14 && readAscii(bytes, dataStart, 6) === 'Exif\0\0') {
      const exif = parseExifTiff(bytes.subarray(dataStart + 6, dataEnd));
      orientation = exif.orientation;
      if (exif.dpiX && !dpiX) dpiX = exif.dpiX;
      if (exif.dpiY && !dpiY) dpiY = exif.dpiY;
    } else if (marker === 0xe2 && segLen >= 16 && readAscii(bytes, dataStart, 12) === 'ICC_PROFILE\0') {
      const seq = bytes[dataStart + 12];
      const total = bytes[dataStart + 13];
      iccChunks.push({ seq, total, data: bytes.slice(dataStart + 14, dataEnd) });
    } else if (
      marker === 0xc0 ||
      marker === 0xc1 ||
      marker === 0xc2 ||
      marker === 0xc3
    ) {
      height = readU16BE(bytes, dataStart + 1);
      width = readU16BE(bytes, dataStart + 3);
    }

    offset = dataEnd;
  }

  let iccProfile: Uint8Array | null = null;
  if (iccChunks.length > 0) {
    iccChunks.sort((a, b) => a.seq - b.seq);
    const totalLen = iccChunks.reduce((acc, c) => acc + c.data.length, 0);
    const merged = new Uint8Array(totalLen);
    let pos = 0;
    for (const c of iccChunks) {
      merged.set(c.data, pos);
      pos += c.data.length;
    }
    iccProfile = merged;
  }

  return {
    format: 'jpeg',
    mime: 'image/jpeg',
    extension: 'jpg',
    width,
    height,
    dpiX,
    dpiY,
    hasAlpha: false,
    orientation,
    colorSpace: iccProfile ? 'ICC' : 'sRGB',
    iccProfile,
    hasSrgbChunk: false,
    fileSize: bytes.length,
    cornerColorHex: null,
  };
}

function parseWebpMetadata(bytes: Uint8Array): ParsedImageMetadata {
  let width = 0;
  let height = 0;
  let hasAlpha = false;
  let dpiX: number | null = null;
  let dpiY: number | null = null;
  let orientation = 1;
  let iccProfile: Uint8Array | null = null;

  let offset = 12;
  while (offset + 8 <= bytes.length) {
    const fourcc = readAscii(bytes, offset, 4);
    const size = readU32LE(bytes, offset + 4);
    const dataStart = offset + 8;
    const dataEnd = dataStart + size;
    if (dataEnd > bytes.length) break;

    if (fourcc === 'VP8X' && size >= 10) {
      const flags = bytes[dataStart];
      hasAlpha = (flags & 0x10) !== 0;
      width = readU24LE(bytes, dataStart + 4) + 1;
      height = readU24LE(bytes, dataStart + 7) + 1;
    } else if (fourcc === 'ALPH') {
      hasAlpha = true;
    } else if (fourcc === 'ICCP' && size > 0) {
      iccProfile = bytes.slice(dataStart, dataEnd);
    } else if (fourcc === 'EXIF' && size > 8) {
      const maybeExif = readAscii(bytes, dataStart, 6) === 'Exif\0\0' ? bytes.subarray(dataStart + 6, dataEnd) : bytes.subarray(dataStart, dataEnd);
      const exif = parseExifTiff(maybeExif);
      orientation = exif.orientation;
      if (exif.dpiX) dpiX = exif.dpiX;
      if (exif.dpiY) dpiY = exif.dpiY;
    } else if (fourcc === 'VP8L' && size >= 5 && width === 0) {
      const b0 = bytes[dataStart + 1];
      const b1 = bytes[dataStart + 2];
      const b2 = bytes[dataStart + 3];
      const b3 = bytes[dataStart + 4];
      width = 1 + (((b1 & 0x3f) << 8) | b0);
      height = 1 + (((b3 & 0x0f) << 10) | (b2 << 2) | ((b1 & 0xc0) >> 6));
      hasAlpha = (b3 & 0x10) !== 0;
    } else if (fourcc === 'VP8 ' && size >= 10 && width === 0) {
      width = readU16LE(bytes, dataStart + 6) & 0x3fff;
      height = readU16LE(bytes, dataStart + 8) & 0x3fff;
    }

    offset = dataEnd + (size & 1);
  }

  return {
    format: 'webp',
    mime: 'image/webp',
    extension: 'webp',
    width,
    height,
    dpiX,
    dpiY,
    hasAlpha,
    orientation,
    colorSpace: iccProfile ? 'ICC' : 'sRGB',
    iccProfile,
    hasSrgbChunk: false,
    fileSize: bytes.length,
    cornerColorHex: null,
  };
}

export function parseImageMetadata(bytes: Uint8Array): ParsedImageMetadata {
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return parsePngMetadata(bytes);
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return parseJpegMetadata(bytes);
  }
  if (
    bytes.length >= 12 &&
    readAscii(bytes, 0, 4) === 'RIFF' &&
    readAscii(bytes, 8, 4) === 'WEBP'
  ) {
    return parseWebpMetadata(bytes);
  }
  if (bytes.length >= 10 && readAscii(bytes, 0, 3) === 'GIF') {
    return {
      format: 'gif',
      mime: 'image/gif',
      extension: 'gif',
      width: readU16LE(bytes, 6),
      height: readU16LE(bytes, 8),
      dpiX: null,
      dpiY: null,
      hasAlpha: true,
      orientation: 1,
      colorSpace: 'sRGB',
      iccProfile: null,
      hasSrgbChunk: false,
      fileSize: bytes.length,
      cornerColorHex: null,
    };
  }
  if (bytes.length >= 26 && bytes[0] === 0x42 && bytes[1] === 0x4d) {
    return {
      format: 'bmp',
      mime: 'image/bmp',
      extension: 'bmp',
      width: Math.abs(readU32LE(bytes, 18) | 0),
      height: Math.abs(readU32LE(bytes, 22) | 0),
      dpiX: null,
      dpiY: null,
      hasAlpha: false,
      orientation: 1,
      colorSpace: 'sRGB',
      iccProfile: null,
      hasSrgbChunk: false,
      fileSize: bytes.length,
      cornerColorHex: null,
    };
  }
  return {
    format: 'unknown',
    mime: 'application/octet-stream',
    extension: 'png',
    width: 0,
    height: 0,
    dpiX: null,
    dpiY: null,
    hasAlpha: false,
    orientation: 1,
    colorSpace: 'unknown',
    iccProfile: null,
    hasSrgbChunk: false,
    fileSize: bytes.length,
    cornerColorHex: null,
  };
}

function makePngChunk(type: string, data: Uint8Array): Uint8Array {
  const chunk = new Uint8Array(12 + data.length);
  writeU32BE(chunk, 0, data.length);
  for (let i = 0; i < 4; i++) chunk[4 + i] = type.charCodeAt(i);
  chunk.set(data, 8);
  const crc = crc32(chunk.subarray(4, 8 + data.length));
  writeU32BE(chunk, 8 + data.length, crc);
  return chunk;
}

export function injectPngMetadata(
  pngBytes: Uint8Array,
  dpiX: number | null,
  dpiY: number | null,
  options?: { iccChunkData?: Uint8Array | null; srgb?: boolean }
): Uint8Array {
  if (pngBytes.length < 33) return pngBytes;
  const insertChunks: Uint8Array[] = [];
  if (dpiX && dpiX > 0 && dpiY && dpiY > 0) {
    const p = new Uint8Array(9);
    writeU32BE(p, 0, Math.round(dpiX / 0.0254));
    writeU32BE(p, 4, Math.round(dpiY / 0.0254));
    p[8] = 1; // meters
    insertChunks.push(makePngChunk('pHYs', p));
  }
  if (options?.iccChunkData && options.iccChunkData.length > 0) {
    insertChunks.push(makePngChunk('iCCP', options.iccChunkData));
  } else if (options?.srgb) {
    insertChunks.push(makePngChunk('sRGB', new Uint8Array([0])));
  }
  if (insertChunks.length === 0) return pngBytes;

  // Rebuild PNG keeping IHDR first, stripping old pHYs/sRGB/iCCP, injecting new chunks right after IHDR
  const outParts: Uint8Array[] = [pngBytes.slice(0, 8)];
  let offset = 8;
  let injected = false;
  while (offset + 12 <= pngBytes.length) {
    const len = readU32BE(pngBytes, offset);
    const type = readAscii(pngBytes, offset + 4, 4);
    const total = 12 + len;
    if (offset + total > pngBytes.length) break;
    if (type !== 'pHYs' && type !== 'sRGB' && type !== 'iCCP') {
      outParts.push(pngBytes.slice(offset, offset + total));
    }
    if (type === 'IHDR' && !injected) {
      outParts.push(...insertChunks);
      injected = true;
    }
    offset += total;
    if (type === 'IEND') break;
  }
  const totalLen = outParts.reduce((a, p) => a + p.length, 0);
  const out = new Uint8Array(totalLen);
  let pos = 0;
  for (const part of outParts) {
    out.set(part, pos);
    pos += part.length;
  }
  return out;
}

export function injectJpegMetadata(
  jpegBytes: Uint8Array,
  dpiX: number | null,
  dpiY: number | null,
  iccProfile?: Uint8Array | null
): Uint8Array {
  if (jpegBytes.length < 4 || jpegBytes[0] !== 0xff || jpegBytes[1] !== 0xd8) return jpegBytes;
  const copy = jpegBytes.slice();
  // Patch existing JFIF APP0 DPI if present
  let app0Found = false;
  let pos = 2;
  while (pos + 4 <= copy.length && copy[pos] === 0xff) {
    const marker = copy[pos + 1];
    if (marker === 0xda) break;
    const segLen = readU16BE(copy, pos + 2);
    if (marker === 0xe0 && segLen >= 16 && readAscii(copy, pos + 4, 5) === 'JFIF\0') {
      if (dpiX && dpiY && dpiX > 0 && dpiY > 0) {
        copy[pos + 11] = 1; // DPI units = dots per inch
        writeU16BE(copy, pos + 12, Math.min(65535, Math.round(dpiX)));
        writeU16BE(copy, pos + 14, Math.min(65535, Math.round(dpiY)));
      }
      app0Found = true;
      break;
    }
    pos += 2 + segLen;
  }

  const extras: Uint8Array[] = [];
  if (!app0Found && dpiX && dpiY && dpiX > 0 && dpiY > 0) {
    const jfif = new Uint8Array(18);
    jfif[0] = 0xff; jfif[1] = 0xe0;
    writeU16BE(jfif, 2, 16);
    jfif.set([0x4a, 0x46, 0x49, 0x46, 0x00], 4);
    jfif[9] = 1; jfif[10] = 1;
    jfif[11] = 1;
    writeU16BE(jfif, 12, Math.min(65535, Math.round(dpiX)));
    writeU16BE(jfif, 14, Math.min(65535, Math.round(dpiY)));
    extras.push(jfif);
  }
  if (iccProfile && iccProfile.length > 0) {
    const maxChunk = 65519;
    const totalChunks = Math.ceil(iccProfile.length / maxChunk);
    if (totalChunks <= 255) {
      for (let i = 0; i < totalChunks; i++) {
        const slice = iccProfile.subarray(i * maxChunk, (i + 1) * maxChunk);
        const seg = new Uint8Array(4 + 14 + slice.length);
        seg[0] = 0xff; seg[1] = 0xe2;
        writeU16BE(seg, 2, 2 + 14 + slice.length);
        for (let k = 0; k < 12; k++) seg[4 + k] = 'ICC_PROFILE\0'.charCodeAt(k);
        seg[16] = i + 1;
        seg[17] = totalChunks;
        seg.set(slice, 18);
        extras.push(seg);
      }
    }
  }
  if (extras.length === 0) return copy;
  const totalLen = copy.length + extras.reduce((a, e) => a + e.length, 0);
  const out = new Uint8Array(totalLen);
  out.set(copy.subarray(0, 2), 0);
  let wp = 2;
  for (const e of extras) {
    out.set(e, wp);
    wp += e.length;
  }
  out.set(copy.subarray(2), wp);
  return out;
}

function buildExifDpiBytes(dpiX: number, dpiY: number): Uint8Array {
  // Minimal TIFF little-endian EXIF block with XResolution, YResolution, ResolutionUnit=2
  const buf = new Uint8Array(64);
  buf[0] = 0x49; buf[1] = 0x49; // II
  buf[2] = 42; buf[3] = 0;
  writeU32LE(buf, 4, 8); // IFD0 offset
  buf[8] = 3; buf[9] = 0; // 3 entries
  // Entry 1: XResolution (0x011A), RATIONAL (5), count 1, offset 46
  buf[10] = 0x1a; buf[11] = 0x01; buf[12] = 5; buf[13] = 0; writeU32LE(buf, 14, 1); writeU32LE(buf, 18, 46);
  // Entry 2: YResolution (0x011B), RATIONAL (5), count 1, offset 54
  buf[22] = 0x1b; buf[23] = 0x01; buf[24] = 5; buf[25] = 0; writeU32LE(buf, 26, 1); writeU32LE(buf, 30, 54);
  // Entry 3: ResolutionUnit (0x0128), SHORT (3), count 1, value 2 (inches)
  buf[34] = 0x28; buf[35] = 0x01; buf[36] = 3; buf[37] = 0; writeU32LE(buf, 38, 1); buf[42] = 2; buf[43] = 0;
  // Next IFD = 0 (already 0)
  writeU32LE(buf, 46, Math.round(dpiX)); writeU32LE(buf, 50, 1);
  writeU32LE(buf, 54, Math.round(dpiY)); writeU32LE(buf, 58, 1);
  return buf.subarray(0, 62);
}

function makeRiffChunk(fourcc: string, data: Uint8Array): Uint8Array {
  const pad = data.length & 1;
  const out = new Uint8Array(8 + data.length + pad);
  for (let i = 0; i < 4; i++) out[i] = fourcc.charCodeAt(i);
  writeU32LE(out, 4, data.length);
  out.set(data, 8);
  return out;
}

export function injectWebpMetadata(
  webpBytes: Uint8Array,
  width: number,
  height: number,
  hasAlpha: boolean,
  dpiX: number | null,
  dpiY: number | null,
  iccProfile?: Uint8Array | null
): Uint8Array {
  if (
    webpBytes.length < 16 ||
    readAscii(webpBytes, 0, 4) !== 'RIFF' ||
    readAscii(webpBytes, 8, 4) !== 'WEBP'
  ) {
    return webpBytes;
  }
  const hasDpi = Boolean(dpiX && dpiY && dpiX > 0 && dpiY > 0);
  const hasIcc = Boolean(iccProfile && iccProfile.length > 0);
  if (!hasDpi && !hasIcc) return webpBytes;

  // Parse existing chunks except VP8X/EXIF/ICCP
  const kept: Uint8Array[] = [];
  let offset = 12;
  let foundAlpha = hasAlpha;
  while (offset + 8 <= webpBytes.length) {
    const fourcc = readAscii(webpBytes, offset, 4);
    const size = readU32LE(webpBytes, offset + 4);
    const total = 8 + size + (size & 1);
    if (offset + total > webpBytes.length) break;
    if (fourcc === 'ALPH') foundAlpha = true;
    if (fourcc !== 'VP8X' && fourcc !== 'EXIF' && fourcc !== 'ICCP') {
      kept.push(webpBytes.slice(offset, offset + total));
    }
    offset += total;
  }

  const vp8x = new Uint8Array(10);
  let flags = 0;
  if (hasIcc) flags |= 0x20;
  if (foundAlpha) flags |= 0x10;
  if (hasDpi) flags |= 0x08;
  vp8x[0] = flags;
  writeU24LE(vp8x, 4, Math.max(0, width - 1));
  writeU24LE(vp8x, 7, Math.max(0, height - 1));

  const chunks: Uint8Array[] = [makeRiffChunk('VP8X', vp8x)];
  if (hasIcc && iccProfile) chunks.push(makeRiffChunk('ICCP', iccProfile));
  chunks.push(...kept);
  if (hasDpi && dpiX && dpiY) chunks.push(makeRiffChunk('EXIF', buildExifDpiBytes(dpiX, dpiY)));

  const bodyLen = 4 + chunks.reduce((a, c) => a + c.length, 0);
  const out = new Uint8Array(8 + bodyLen);
  out.set([0x52, 0x49, 0x46, 0x46], 0); // RIFF
  writeU32LE(out, 4, bodyLen);
  out.set([0x57, 0x45, 0x42, 0x50], 8); // WEBP
  let wp = 12;
  for (const ch of chunks) {
    out.set(ch, wp);
    wp += ch.length;
  }
  return out;
}

export function sampleCornerColorHex(imgData: Uint8ClampedArray, w: number, h: number): string | null {
  if (w < 2 || h < 2) return null;
  const pts = [
    [0, 0],
    [w - 1, 0],
    [0, h - 1],
    [w - 1, h - 1],
  ];
  let r = 0, g = 0, b = 0, count = 0;
  for (const [x, y] of pts) {
    const i = (y * w + x) * 4;
    if (imgData[i + 3] < 20) return null; // transparent corner
    r += imgData[i];
    g += imgData[i + 1];
    b += imgData[i + 2];
    count++;
  }
  if (count === 0) return null;
  const hex = (v: number) => Math.max(0, Math.min(255, Math.round(v / count))).toString(16).padStart(2, '0');
  return `#${hex(r)}${hex(g)}${hex(b)}`;
}

export function formatBytesShort(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 1024) return `${Math.max(0, Math.round(bytes || 0))} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function aspectRatioLabel(w: number, h: number): string {
  if (w <= 0 || h <= 0) return '—';
  const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
  const d = gcd(w, h);
  const rw = Math.round(w / d);
  const rh = Math.round(h / d);
  if (rw <= 32 && rh <= 32) return `${rw}:${rh}`;
  return (w / h).toFixed(2) + ':1';
}
