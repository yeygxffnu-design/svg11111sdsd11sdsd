import { zlibSync } from 'fflate';

/**
 * Pure TypeScript SVGA 2.0 binary encoder (Protobuf wire format + RFC-1950 Zlib Deflate Level 9).
 * Produces ultra-compact, spec-compliant `.svga` files matching `svga.proto` (MovieEntity v2.0)
 * with pixel-accurate coordinates across SVGAPlayer-iOS, SVGAPlayer-Android, and SVGAPlayer-Web.
 */

function round3(value: number): number {
  const r = Math.round(value * 1000) / 1000;
  return Math.abs(r) < 0.0005 ? 0 : r;
}

export interface SvgaSpriteInput {
  imageKey: string;
  pngBytes: Uint8Array;
  width: number;
  height: number;
  frames: Array<{
    alpha: number;
    x: number;
    y: number;
    width: number;
    height: number;
    a: number;
    b: number;
    c: number;
    d: number;
    tx: number;
    ty: number;
    clipPath?: string;
  }>;
}

export interface SvgaMovieInput {
  version?: string;
  width: number;
  height: number;
  fps: number;
  frames: number;
  sprites: SvgaSpriteInput[];
}

class ProtobufWriter {
  private chunks: Uint8Array[] = [];

  private push(bytes: number[] | Uint8Array) {
    this.chunks.push(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes));
  }

  writeVarint(value: number) {
    let v = value >>> 0;
    const out: number[] = [];
    while (v >= 0x80) {
      out.push((v & 0x7f) | 0x80);
      v >>>= 7;
    }
    out.push(v & 0x7f);
    this.push(out);
  }

  writeTag(fieldNumber: number, wireType: 0 | 2 | 5) {
    this.writeVarint((fieldNumber << 3) | wireType);
  }

  writeInt32(fieldNumber: number, value: number) {
    if (value === 0) return;
    this.writeTag(fieldNumber, 0);
    this.writeVarint(value);
  }

  writeFloat(fieldNumber: number, value: number) {
    if (value === 0) return;
    this.writeFloatAlways(fieldNumber, value);
  }

  /**
   * Explicitly writes float even when value === 0.
   * Critical for SVGA Transform.a / Transform.d because iOS & Android SVGAPlayers
   * default omitted a/d fields to 1.0 instead of 0.0 (breaking 90° rotations!).
   */
  writeFloatAlways(fieldNumber: number, value: number) {
    this.writeTag(fieldNumber, 5);
    const buf = new ArrayBuffer(4);
    new DataView(buf).setFloat32(0, value, true);
    this.push(new Uint8Array(buf));
  }

  writeString(fieldNumber: number, str: string) {
    if (!str) return;
    const encoded = new TextEncoder().encode(str);
    this.writeBytes(fieldNumber, encoded);
  }

  writeBytes(fieldNumber: number, bytes: Uint8Array) {
    this.writeTag(fieldNumber, 2);
    this.writeVarint(bytes.length);
    this.push(bytes);
  }

  toUint8Array(): Uint8Array {
    let total = 0;
    for (const c of this.chunks) total += c.length;
    const result = new Uint8Array(total);
    let offset = 0;
    for (const c of this.chunks) {
      result.set(c, offset);
      offset += c.length;
    }
    return result;
  }
}

function encodeMovieParams(width: number, height: number, fps: number, frames: number): Uint8Array {
  const w = new ProtobufWriter();
  w.writeFloatAlways(1, width);
  w.writeFloatAlways(2, height);
  w.writeInt32(3, fps);
  w.writeInt32(4, frames);
  return w.toUint8Array();
}

function encodeMapEntry(key: string, value: Uint8Array): Uint8Array {
  const w = new ProtobufWriter();
  w.writeString(1, key);
  w.writeBytes(2, value);
  return w.toUint8Array();
}

function encodeLayout(x: number, y: number, width: number, height: number): Uint8Array {
  const w = new ProtobufWriter();
  w.writeFloat(1, x);
  w.writeFloat(2, y);
  w.writeFloatAlways(3, width);
  w.writeFloatAlways(4, height);
  return w.toUint8Array();
}

function encodeTransform(a: number, b: number, c: number, d: number, tx: number, ty: number): Uint8Array {
  const w = new ProtobufWriter();
  // Round to 0.001 precision (zero visual difference, dramatically better zlib compression across frames).
  // Always write a and d so mobile SVGA players never default 0 -> 1 on 90° rotations.
  w.writeFloatAlways(1, round3(a));
  w.writeFloat(2, round3(b));
  w.writeFloat(3, round3(c));
  w.writeFloatAlways(4, round3(d));
  w.writeFloat(5, round3(tx));
  w.writeFloat(6, round3(ty));
  return w.toUint8Array();
}

function encodeFrame(f: SvgaSpriteInput['frames'][number]): Uint8Array {
  const w = new ProtobufWriter();
  const alpha = round3(Math.max(0, Math.min(1, f.alpha)));
  if (alpha <= 0.0005) {
    // In SVGA 2.0 proto3, an empty FrameEntity represents alpha=0 (hidden) compactly
    return w.toUint8Array();
  }
  w.writeFloatAlways(1, alpha);
  w.writeBytes(2, encodeLayout(round3(f.x), round3(f.y), round3(f.width), round3(f.height)));
  w.writeBytes(3, encodeTransform(f.a, f.b, f.c, f.d, f.tx, f.ty));
  if (f.clipPath) {
    // SVGA 2.0 native FrameEntity.clipPath (field 4, SVG path in stage coordinates)
    w.writeString(4, f.clipPath);
  }
  return w.toUint8Array();
}

export type Mat2D = { a: number; b: number; c: number; d: number; tx: number; ty: number };

export function mulMat2D(m1: Mat2D, m2: Mat2D): Mat2D {
  return {
    a: m1.a * m2.a + m1.c * m2.b,
    b: m1.b * m2.a + m1.d * m2.b,
    c: m1.a * m2.c + m1.c * m2.d,
    d: m1.b * m2.c + m1.d * m2.d,
    tx: m1.a * m2.tx + m1.c * m2.ty + m1.tx,
    ty: m1.b * m2.tx + m1.d * m2.ty + m1.ty,
  };
}

/**
 * Computes exact 2D affine matrix mapping PNG pixel coordinates [0..texWidth, 0..texHeight]
 * directly onto exact SVGA stage coordinates — 100% consistent across Canvas2D,
 * SVGAPlayer-Android (drawBitmap with Matrix), SVGAPlayer-iOS (CALayer transform), and SVGAPlayer-Web.
 *
 * Matrix order (matches canvasRenderer.ts identically):
 *   T(axWorld, ayWorld) * R(rotationDeg) * Skew(skewXDeg, skewYDeg) * S(scaleX, scaleY) * T(-ax, -ay)
 *   * InPlaceFlip(flipX, flipY inside [0..width, 0..height])
 *   * T(offsetX - padPx, offsetY - padPx)
 *   * S(logicalWidth / texWidth, logicalHeight / texHeight)
 */
export function computeSvgaAffineTransform(params: {
  tx: number;
  ty: number;
  width: number;
  height: number;
  anchorXPercent: number;
  anchorYPercent: number;
  scale: number;
  scaleX?: number;
  scaleY?: number;
  skewXDeg?: number;
  skewYDeg?: number;
  rotationDeg: number;
  flipX: boolean;
  flipY: boolean;
  padPx?: number;
  offsetX?: number;
  offsetY?: number;
  logicalWidth?: number;
  logicalHeight?: number;
  texWidth?: number;
  texHeight?: number;
}): Mat2D {
  const pad = params.padPx ?? 0;
  const ox = params.offsetX ?? 0;
  const oy = params.offsetY ?? 0;

  const logicalW = params.logicalWidth ?? (params.width + pad * 2);
  const logicalH = params.logicalHeight ?? (params.height + pad * 2);
  const texW = params.texWidth ?? logicalW;
  const texH = params.texHeight ?? logicalH;
  const texScaleX = texW > 0 ? logicalW / texW : 1;
  const texScaleY = texH > 0 ? logicalH / texH : 1;

  const ax = (params.anchorXPercent / 100) * params.width;
  const ay = (params.anchorYPercent / 100) * params.height;
  const axWorld = params.tx + ax;
  const ayWorld = params.ty + ay;

  const rad = (params.rotationDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  // 1. World pivot + rotation
  let m: Mat2D = {
    a: cos,
    b: sin,
    c: -sin,
    d: cos,
    tx: axWorld,
    ty: ayWorld,
  };

  // 1b. Optional 2D affine shear/skew (used by zero-render relaxed wing flapping!)
  const skX = params.skewXDeg ?? 0;
  const skY = params.skewYDeg ?? 0;
  if (skX !== 0 || skY !== 0) {
    m = mulMat2D(m, {
      a: 1,
      b: Math.tan((skY * Math.PI) / 180),
      c: Math.tan((skX * Math.PI) / 180),
      d: 1,
      tx: 0,
      ty: 0,
    });
  }

  // 1c. Scale (uniform or non-uniform X/Y elastic breath) + un-pivot
  const sx = params.scaleX ?? params.scale;
  const sy = params.scaleY ?? params.scale;
  m = mulMat2D(m, { a: sx, b: 0, c: 0, d: sy, tx: 0, ty: 0 });
  m = mulMat2D(m, { a: 1, b: 0, c: 0, d: 1, tx: -ax, ty: -ay });

  // 2. In-place flip inside the layer's own [0..width, 0..height] box (independent of anchor!)
  if (params.flipX || params.flipY) {
    m = mulMat2D(m, {
      a: params.flipX ? -1 : 1,
      b: 0,
      c: 0,
      d: params.flipY ? -1 : 1,
      tx: params.flipX ? params.width : 0,
      ty: params.flipY ? params.height : 0,
    });
  }

  // 3. Crop/padding offset into layer-local space
  const localOffsetX = ox - pad;
  const localOffsetY = oy - pad;
  if (localOffsetX !== 0 || localOffsetY !== 0) {
    m = mulMat2D(m, { a: 1, b: 0, c: 0, d: 1, tx: localOffsetX, ty: localOffsetY });
  }

  // 4. Map natural PNG pixels (texW x texH) onto logical size (logicalW x logicalH)
  if (texScaleX !== 1 || texScaleY !== 1) {
    m = mulMat2D(m, { a: texScaleX, b: 0, c: 0, d: texScaleY, tx: 0, ty: 0 });
  }

  return m;
}

/**
 * Computes a compact 2D convex hull polygon (<= 24 vertices) around opaque pixels of an RGBA image,
 * scaled to logical layer dimensions [0..logicalW, 0..logicalH], for native SVGA 2.0 clipPath masking.
 */
export function computeAlphaConvexHull(
  rgba: Uint8ClampedArray,
  sampleW: number,
  sampleH: number,
  logicalW: number,
  logicalH: number
): Array<{ x: number; y: number }> {
  const pts: Array<{ x: number; y: number }> = [];
  const scaleX = logicalW / Math.max(1, sampleW);
  const scaleY = logicalH / Math.max(1, sampleH);

  // Collect leftmost & rightmost opaque pixel per scanline (guaranteed to contain all hull vertices)
  for (let y = 0; y < sampleH; y++) {
    let left = -1;
    let right = -1;
    const row = y * sampleW * 4;
    for (let x = 0; x < sampleW; x++) {
      if (rgba[row + x * 4 + 3] > 24) {
        if (left === -1) left = x;
        right = x;
      }
    }
    if (left !== -1) {
      pts.push({ x: left * scaleX, y: y * scaleY });
      if (right !== left) {
        pts.push({ x: (right + 1) * scaleX, y: y * scaleY });
      }
    }
  }

  if (pts.length < 3) {
    return [
      { x: 0, y: 0 },
      { x: logicalW, y: 0 },
      { x: logicalW, y: logicalH },
      { x: 0, y: logicalH },
    ];
  }

  // Andrew's monotone chain convex hull
  pts.sort((a, b) => (a.x === b.x ? a.y - b.y : a.x - b.x));
  const cross = (
    o: { x: number; y: number },
    a: { x: number; y: number },
    b: { x: number; y: number }
  ) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);

  const lower: Array<{ x: number; y: number }> = [];
  for (const p of pts) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) {
      lower.pop();
    }
    lower.push(p);
  }
  const upper: Array<{ x: number; y: number }> = [];
  for (let i = pts.length - 1; i >= 0; i--) {
    const p = pts[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) {
      upper.pop();
    }
    upper.push(p);
  }
  lower.pop();
  upper.pop();
  const hull = lower.concat(upper);
  if (hull.length <= 24) return hull;

  // Subsample evenly to <= 24 vertices for ultra-compact SVGA clipPath strings
  const step = hull.length / 24;
  const compact: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < 24; i++) {
    compact.push(hull[Math.floor(i * step)]);
  }
  return compact;
}

/**
 * Transforms a local polygon by a 2D affine matrix into an SVGA 2.0 stage-space SVG clipPath string.
 */
export function buildTransformedClipPath(
  localPoly: Array<{ x: number; y: number }>,
  mat: Mat2D
): string {
  if (localPoly.length < 3) return '';
  let d = '';
  for (let i = 0; i < localPoly.length; i++) {
    const p = localPoly[i];
    const wx = (mat.a * p.x + mat.c * p.y + mat.tx).toFixed(1);
    const wy = (mat.b * p.x + mat.d * p.y + mat.ty).toFixed(1);
    d += i === 0 ? `M ${wx} ${wy}` : ` L ${wx} ${wy}`;
  }
  return `${d} Z`;
}

function encodeSprite(sprite: SvgaSpriteInput): Uint8Array {
  const w = new ProtobufWriter();
  w.writeString(1, sprite.imageKey);
  for (const frame of sprite.frames) {
    w.writeBytes(2, encodeFrame(frame));
  }
  return w.toUint8Array();
}

export function encodeMovieEntityProtobuf(input: SvgaMovieInput): Uint8Array {
  const w = new ProtobufWriter();
  w.writeString(1, input.version ?? '2.0');
  w.writeBytes(2, encodeMovieParams(input.width, input.height, input.fps, input.frames));
  // Strip any orphan image entries not referenced by at least one visible frame.
  const activeKeys = new Set<string>();
  for (const sprite of input.sprites) {
    if (sprite.frames.some((f) => f.alpha > 0.0005)) {
      activeKeys.add(sprite.imageKey);
    }
  }
  const writtenKeys = new Set<string>();
  for (const sprite of input.sprites) {
    if (
      sprite.pngBytes.length > 0 &&
      activeKeys.has(sprite.imageKey) &&
      !writtenKeys.has(sprite.imageKey)
    ) {
      writtenKeys.add(sprite.imageKey);
      w.writeBytes(3, encodeMapEntry(sprite.imageKey, sprite.pngBytes));
    }
  }
  for (const sprite of input.sprites) {
    if (!activeKeys.has(sprite.imageKey)) continue;
    w.writeBytes(4, encodeSprite(sprite));
  }
  return w.toUint8Array();
}

/**
 * Pure-JS Adler32 checksum for zlib fallback.
 */
function adler32(data: Uint8Array): number {
  let a = 1;
  let b = 0;
  const MOD = 65521;
  for (let i = 0; i < data.length; i++) {
    a = (a + data[i]) % MOD;
    b = (b + a) % MOD;
  }
  return ((b << 16) | a) >>> 0;
}

/**
 * Fallback valid zlib stream (stored blocks) if CompressionStream is unavailable.
 */
function zlibStoreFallback(raw: Uint8Array): Uint8Array {
  const maxBlock = 65535;
  const blocks = Math.max(1, Math.ceil(raw.length / maxBlock));
  const out = new Uint8Array(2 + raw.length + blocks * 5 + 4);
  let pos = 0;
  // Standard zlib header (CMF=0x78, FLG=0x01)
  out[pos++] = 0x78;
  out[pos++] = 0x01;

  let offset = 0;
  for (let i = 0; i < blocks; i++) {
    const isFinal = i === blocks - 1 ? 1 : 0;
    const len = Math.min(maxBlock, raw.length - offset);
    const nlen = ~len & 0xffff;
    out[pos++] = isFinal;
    out[pos++] = len & 0xff;
    out[pos++] = (len >>> 8) & 0xff;
    out[pos++] = nlen & 0xff;
    out[pos++] = (nlen >>> 8) & 0xff;
    out.set(raw.subarray(offset, offset + len), pos);
    pos += len;
    offset += len;
  }

  const checksum = adler32(raw);
  out[pos++] = (checksum >>> 24) & 0xff;
  out[pos++] = (checksum >>> 16) & 0xff;
  out[pos++] = (checksum >>> 8) & 0xff;
  out[pos++] = checksum & 0xff;

  return out;
}

/**
 * Compresses raw protobuf bytes into standard RFC-1950 zlib-deflated SVGA 2.0 binary payload
 * using maximum compression (level 9) via fflate for the smallest possible `.svga` file size.
 */
export async function compressZlib(raw: Uint8Array): Promise<Uint8Array> {
  try {
    return zlibSync(raw, { level: 9, mem: 8 });
  } catch {
    if (typeof CompressionStream !== 'undefined') {
      try {
        const cs = new CompressionStream('deflate');
        const writer = cs.writable.getWriter();
        const copy = new Uint8Array(raw.length);
        copy.set(raw);
        writer.write(copy);
        writer.close();
        const response = new Response(cs.readable);
        const buffer = await response.arrayBuffer();
        return new Uint8Array(buffer);
      } catch {
        return zlibStoreFallback(raw);
      }
    }
    return zlibStoreFallback(raw);
  }
}

/**
 * Encodes a complete SVGA 2.0 binary file ready for `.svga` download & SVGA players.
 */
export async function encodeSvgaBinary(input: SvgaMovieInput): Promise<Uint8Array> {
  const protobufBytes = encodeMovieEntityProtobuf(input);
  return compressZlib(protobufBytes);
}

export function dataUrlToBytes(dataUrl: string): Uint8Array {
  const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}
