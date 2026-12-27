import { unzlibSync } from 'fflate';

/**
 * Pure TypeScript SVGA 2.0 binary decoder (Zlib Inflate + Protobuf MovieEntity reader)
 * + Standard SVGAPlayer 2D canvas renderer.
 * Allows real round-trip verification and exact binary `.svga` playback in ExportSvgaModal.
 */

export interface DecodedSvgaFrame {
  alpha: number;
  layout: { x: number; y: number; width: number; height: number };
  transform: { a: number; b: number; c: number; d: number; tx: number; ty: number };
  clipPath?: string;
}

export interface DecodedSvgaSprite {
  imageKey: string;
  frames: DecodedSvgaFrame[];
}

export interface DecodedSvgaMovie {
  version: string;
  width: number;
  height: number;
  fps: number;
  frames: number;
  images: Map<string, Uint8Array>;
  sprites: DecodedSvgaSprite[];
}

class ProtobufReader {
  private view: DataView;
  private offset = 0;

  constructor(private bytes: Uint8Array) {
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  }

  get eof(): boolean {
    return this.offset >= this.bytes.length;
  }

  readVarint(): number {
    let result = 0;
    let shift = 0;
    while (this.offset < this.bytes.length) {
      const byte = this.bytes[this.offset++];
      result |= (byte & 0x7f) << shift;
      if ((byte & 0x80) === 0) return result >>> 0;
      shift += 7;
    }
    return result >>> 0;
  }

  readFloat(): number {
    const val = this.view.getFloat32(this.offset, true);
    this.offset += 4;
    return val;
  }

  readBytes(): Uint8Array {
    const len = this.readVarint();
    const slice = this.bytes.subarray(this.offset, this.offset + len);
    this.offset += len;
    return slice;
  }

  readString(): string {
    return new TextDecoder().decode(this.readBytes());
  }

  skip(wireType: number) {
    if (wireType === 0) this.readVarint();
    else if (wireType === 1) this.offset += 8;
    else if (wireType === 2) {
      const len = this.readVarint();
      this.offset += len;
    } else if (wireType === 5) this.offset += 4;
  }
}

function decodeLayout(bytes: Uint8Array) {
  const r = new ProtobufReader(bytes);
  const layout = { x: 0, y: 0, width: 0, height: 0 };
  while (!r.eof) {
    const tag = r.readVarint();
    const field = tag >>> 3;
    const wire = tag & 7;
    if (field === 1 && wire === 5) layout.x = r.readFloat();
    else if (field === 2 && wire === 5) layout.y = r.readFloat();
    else if (field === 3 && wire === 5) layout.width = r.readFloat();
    else if (field === 4 && wire === 5) layout.height = r.readFloat();
    else r.skip(wire);
  }
  return layout;
}

function decodeTransform(bytes: Uint8Array) {
  const r = new ProtobufReader(bytes);
  const tr = { a: 0, b: 0, c: 0, d: 0, tx: 0, ty: 0 };
  let hasA = false;
  let hasD = false;
  while (!r.eof) {
    const tag = r.readVarint();
    const field = tag >>> 3;
    const wire = tag & 7;
    if (field === 1 && wire === 5) {
      tr.a = r.readFloat();
      hasA = true;
    } else if (field === 2 && wire === 5) tr.b = r.readFloat();
    else if (field === 3 && wire === 5) tr.c = r.readFloat();
    else if (field === 4 && wire === 5) {
      tr.d = r.readFloat();
      hasD = true;
    } else if (field === 5 && wire === 5) tr.tx = r.readFloat();
    else if (field === 6 && wire === 5) tr.ty = r.readFloat();
    else r.skip(wire);
  }
  if (!hasA && !hasD && tr.b === 0 && tr.c === 0) {
    tr.a = 1;
    tr.d = 1;
  }
  return tr;
}

function decodeFrame(bytes: Uint8Array): DecodedSvgaFrame {
  const r = new ProtobufReader(bytes);
  const frame: DecodedSvgaFrame = {
    alpha: 0,
    layout: { x: 0, y: 0, width: 0, height: 0 },
    transform: { a: 1, b: 0, c: 0, d: 1, tx: 0, ty: 0 },
  };
  while (!r.eof) {
    const tag = r.readVarint();
    const field = tag >>> 3;
    const wire = tag & 7;
    if (field === 1 && wire === 5) frame.alpha = r.readFloat();
    else if (field === 2 && wire === 2) frame.layout = decodeLayout(r.readBytes());
    else if (field === 3 && wire === 2) frame.transform = decodeTransform(r.readBytes());
    else if (field === 4 && wire === 2) frame.clipPath = r.readString();
    else r.skip(wire);
  }
  return frame;
}

function decodeSprite(bytes: Uint8Array): DecodedSvgaSprite {
  const r = new ProtobufReader(bytes);
  let imageKey = '';
  const frames: DecodedSvgaFrame[] = [];
  while (!r.eof) {
    const tag = r.readVarint();
    const field = tag >>> 3;
    const wire = tag & 7;
    if (field === 1 && wire === 2) imageKey = r.readString();
    else if (field === 2 && wire === 2) frames.push(decodeFrame(r.readBytes()));
    else r.skip(wire);
  }
  return { imageKey, frames };
}

function decodeMovieParams(bytes: Uint8Array) {
  const r = new ProtobufReader(bytes);
  const p = { width: 0, height: 0, fps: 20, frames: 0 };
  while (!r.eof) {
    const tag = r.readVarint();
    const field = tag >>> 3;
    const wire = tag & 7;
    if (field === 1 && wire === 5) p.width = r.readFloat();
    else if (field === 2 && wire === 5) p.height = r.readFloat();
    else if (field === 3 && wire === 0) p.fps = r.readVarint();
    else if (field === 4 && wire === 0) p.frames = r.readVarint();
    else r.skip(wire);
  }
  return p;
}

export function decodeMovieEntityProtobuf(bytes: Uint8Array): DecodedSvgaMovie {
  const r = new ProtobufReader(bytes);
  let version = '2.0';
  let params = { width: 0, height: 0, fps: 20, frames: 0 };
  const images = new Map<string, Uint8Array>();
  const sprites: DecodedSvgaSprite[] = [];

  while (!r.eof) {
    const tag = r.readVarint();
    const field = tag >>> 3;
    const wire = tag & 7;
    if (field === 1 && wire === 2) {
      version = r.readString();
    } else if (field === 2 && wire === 2) {
      params = decodeMovieParams(r.readBytes());
    } else if (field === 3 && wire === 2) {
      const entryReader = new ProtobufReader(r.readBytes());
      let key = '';
      let val: Uint8Array = new Uint8Array();
      while (!entryReader.eof) {
        const etag = entryReader.readVarint();
        const efield = etag >>> 3;
        const ewire = etag & 7;
        if (efield === 1 && ewire === 2) key = entryReader.readString();
        else if (efield === 2 && ewire === 2) val = entryReader.readBytes();
        else entryReader.skip(ewire);
      }
      if (key) images.set(key, val);
    } else if (field === 4 && wire === 2) {
      sprites.push(decodeSprite(r.readBytes()));
    } else {
      r.skip(wire);
    }
  }

  const maxSpriteFrames = sprites.reduce((m, s) => Math.max(m, s.frames.length), 0);
  const resolvedFrames = params.frames > 0 ? params.frames : maxSpriteFrames;
  const resolvedFps = params.fps > 0 ? params.fps : 20;

  return {
    version,
    width: params.width,
    height: params.height,
    fps: resolvedFps,
    frames: resolvedFrames,
    images,
    sprites,
  };
}

export async function decompressZlib(compressed: Uint8Array): Promise<Uint8Array> {
  try {
    return unzlibSync(compressed);
  } catch {
    if (typeof DecompressionStream !== 'undefined') {
      const ds = new DecompressionStream('deflate');
      const writer = ds.writable.getWriter();
      const copy = new Uint8Array(compressed.length);
      copy.set(compressed);
      writer.write(copy);
      writer.close();
      const response = new Response(ds.readable);
      return new Uint8Array(await response.arrayBuffer());
    }
    throw new Error('Zlib decompression failed.');
  }
}

export async function decodeSvgaBinary(binary: Uint8Array): Promise<DecodedSvgaMovie> {
  const protoBytes = await decompressZlib(binary);
  return decodeMovieEntityProtobuf(protoBytes);
}

/**
 * Renders a single frame of a decoded SVGA 2.0 MovieEntity exactly as official SVGAPlayer-Web does
 * (standard source-over alpha compositing + 2D affine transforms).
 */
export function renderDecodedSvgaFrame(
  ctx: CanvasRenderingContext2D,
  movie: DecodedSvgaMovie,
  frameIdx: number,
  imageElements: Map<string, HTMLImageElement>
) {
  ctx.clearRect(0, 0, movie.width, movie.height);
  const safeFrame = movie.frames > 0 ? frameIdx % movie.frames : 0;

  for (const sprite of movie.sprites) {
    const frame = sprite.frames[safeFrame];
    if (!frame || frame.alpha <= 0.001) continue;
    const img = imageElements.get(sprite.imageKey);
    if (!img || !img.complete) continue;

    const { a, b, c, d, tx, ty } = frame.transform;
    const { x, y, width, height } = frame.layout;
    if (width <= 0 || height <= 0) continue;

    ctx.save();
    if (frame.clipPath && typeof Path2D !== 'undefined') {
      ctx.clip(new Path2D(frame.clipPath));
    }
    ctx.globalAlpha = Math.max(0, Math.min(1, frame.alpha));
    ctx.transform(a, b, c, d, tx, ty);
    if (
      img.naturalWidth > 0 &&
      img.naturalHeight > 0 &&
      (Math.abs(width - img.naturalWidth) > 1.5 || Math.abs(height - img.naturalHeight) > 1.5)
    ) {
      ctx.drawImage(img, x, y, width, height);
    } else {
      ctx.drawImage(img, x, y);
    }
    ctx.restore();
  }
}
