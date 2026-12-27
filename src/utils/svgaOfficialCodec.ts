import * as protobufNs from 'protobufjs';
import {
  pako,
  pm,
  readImageDimensionsFromBytes,
  SvgaMovie,
  SvgaSprite,
} from './codecs';

const protobuf: any = (protobufNs as any).default || protobufNs;
const TD = new TextDecoder('utf-8', { fatal: false });

/**
 * Official SVGA 2.0 Protobuf JSON descriptor (`com.opensource.svga.MovieEntity`),
 * identical to `svgaplayerweb@2.3.1`, `svga.lite@1.6.1`, and native iOS/Android SVGAPlayer.
 */
export const SVGA_OFFICIAL_PROTO_JSON = {
  nested: {
    com: {
      nested: {
        opensource: {
          nested: {
            svga: {
              options: {
                objc_class_prefix: 'SVGAProto',
                java_package: 'com.opensource.svgaplayer.proto',
              },
              nested: {
                MovieParams: {
                  fields: {
                    viewBoxWidth: { type: 'float', id: 1 },
                    viewBoxHeight: { type: 'float', id: 2 },
                    fps: { type: 'int32', id: 3 },
                    frames: { type: 'int32', id: 4 },
                  },
                },
                SpriteEntity: {
                  fields: {
                    imageKey: { type: 'string', id: 1 },
                    frames: { rule: 'repeated', type: 'FrameEntity', id: 2 },
                    matteKey: { type: 'string', id: 3 },
                  },
                },
                AudioEntity: {
                  fields: {
                    audioKey: { type: 'string', id: 1 },
                    startFrame: { type: 'int32', id: 2 },
                    endFrame: { type: 'int32', id: 3 },
                    startTime: { type: 'int32', id: 4 },
                    totalTime: { type: 'int32', id: 5 },
                  },
                },
                Layout: {
                  fields: {
                    x: { type: 'float', id: 1 },
                    y: { type: 'float', id: 2 },
                    width: { type: 'float', id: 3 },
                    height: { type: 'float', id: 4 },
                  },
                },
                Transform: {
                  fields: {
                    a: { type: 'float', id: 1 },
                    b: { type: 'float', id: 2 },
                    c: { type: 'float', id: 3 },
                    d: { type: 'float', id: 4 },
                    tx: { type: 'float', id: 5 },
                    ty: { type: 'float', id: 6 },
                  },
                },
                ShapeEntity: {
                  oneofs: {
                    args: { oneof: ['shape', 'rect', 'ellipse'] },
                  },
                  fields: {
                    type: { type: 'ShapeType', id: 1 },
                    shape: { type: 'ShapeArgs', id: 2 },
                    rect: { type: 'RectArgs', id: 3 },
                    ellipse: { type: 'EllipseArgs', id: 4 },
                    styles: { type: 'ShapeStyle', id: 10 },
                    transform: { type: 'Transform', id: 11 },
                  },
                  nested: {
                    ShapeType: {
                      values: { SHAPE: 0, RECT: 1, ELLIPSE: 2, KEEP: 3 },
                    },
                    ShapeArgs: {
                      fields: { d: { type: 'string', id: 1 } },
                    },
                    RectArgs: {
                      fields: {
                        x: { type: 'float', id: 1 },
                        y: { type: 'float', id: 2 },
                        width: { type: 'float', id: 3 },
                        height: { type: 'float', id: 4 },
                        cornerRadius: { type: 'float', id: 5 },
                      },
                    },
                    EllipseArgs: {
                      fields: {
                        x: { type: 'float', id: 1 },
                        y: { type: 'float', id: 2 },
                        radiusX: { type: 'float', id: 3 },
                        radiusY: { type: 'float', id: 4 },
                      },
                    },
                    ShapeStyle: {
                      fields: {
                        fill: { type: 'RGBAColor', id: 1 },
                        stroke: { type: 'RGBAColor', id: 2 },
                        strokeWidth: { type: 'float', id: 3 },
                        lineCap: { type: 'LineCap', id: 4 },
                        lineJoin: { type: 'LineJoin', id: 5 },
                        miterLimit: { type: 'float', id: 6 },
                        lineDashI: { type: 'float', id: 7 },
                        lineDashII: { type: 'float', id: 8 },
                        lineDashIII: { type: 'float', id: 9 },
                      },
                      nested: {
                        RGBAColor: {
                          fields: {
                            r: { type: 'float', id: 1 },
                            g: { type: 'float', id: 2 },
                            b: { type: 'float', id: 3 },
                            a: { type: 'float', id: 4 },
                          },
                        },
                        LineCap: {
                          values: { LineCap_BUTT: 0, LineCap_ROUND: 1, LineCap_SQUARE: 2 },
                        },
                        LineJoin: {
                          values: { LineJoin_MITER: 0, LineJoin_ROUND: 1, LineJoin_BEVEL: 2 },
                        },
                      },
                    },
                  },
                },
                FrameEntity: {
                  fields: {
                    alpha: { type: 'float', id: 1 },
                    layout: { type: 'Layout', id: 2 },
                    transform: { type: 'Transform', id: 3 },
                    clipPath: { type: 'string', id: 4 },
                    shapes: { rule: 'repeated', type: 'ShapeEntity', id: 5 },
                  },
                },
                MovieEntity: {
                  fields: {
                    version: { type: 'string', id: 1 },
                    params: { type: 'MovieParams', id: 2 },
                    images: { keyType: 'string', type: 'bytes', id: 3 },
                    sprites: { rule: 'repeated', type: 'SpriteEntity', id: 4 },
                    audios: { rule: 'repeated', type: 'AudioEntity', id: 5 },
                  },
                },
              },
            },
          },
        },
      },
    },
  },
} as const;

let _cachedRoot: any = null;
let _cachedMovieType: any = null;
let _cachedShapeType: any = null;
let _cachedAudioType: any = null;

export function getOfficialSvgaRoot(): any {
  if (!_cachedRoot) {
    _cachedRoot = protobuf.Root.fromJSON(SVGA_OFFICIAL_PROTO_JSON);
  }
  return _cachedRoot;
}

export function getOfficialMovieEntityType(): any {
  if (!_cachedMovieType) {
    _cachedMovieType = getOfficialSvgaRoot().lookupType('com.opensource.svga.MovieEntity');
  }
  return _cachedMovieType;
}

export function getOfficialShapeEntityType(): any {
  if (!_cachedShapeType) {
    _cachedShapeType = getOfficialSvgaRoot().lookupType('com.opensource.svga.ShapeEntity');
  }
  return _cachedShapeType;
}

export function getOfficialAudioEntityType(): any {
  if (!_cachedAudioType) {
    _cachedAudioType = getOfficialSvgaRoot().lookupType('com.opensource.svga.AudioEntity');
  }
  return _cachedAudioType;
}

/**
 * Ensures an MP3 audio buffer carries an ID3v2 header (`ID3...` -> Base64 `SUQz`),
 * required by `svgaplayerweb`, `svga.lite`, Android SVGAPlayer, and iOS SVGAPlayer.
 */
export function ensureMp3Id3Header(bytes: Uint8Array | null | undefined): Uint8Array {
  if (!bytes || bytes.length === 0) return new Uint8Array(0);
  if (bytes.length >= 3 && bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) {
    return bytes;
  }
  const id3v2Header = new Uint8Array([0x49, 0x44, 0x33, 0x03, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00]);
  const out = new Uint8Array(id3v2Header.length + bytes.length);
  out.set(id3v2Header, 0);
  out.set(bytes, id3v2Header.length);
  return out;
}

export function isLikelyAudioBytes(key: string, bytes: Uint8Array): boolean {
  if (!bytes || bytes.length < 4) return false;
  const isId3 = bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33;
  const isMp3Sync = bytes[0] === 0xff && bytes[1] !== 0xd8 && (bytes[1] & 0xe0) === 0xe0;
  const isRiffWav =
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x41 &&
    bytes[10] === 0x56 &&
    bytes[11] === 0x45;
  const isAacAdts = bytes[0] === 0xff && (bytes[1] & 0xf6) === 0xf0;
  return isId3 || isMp3Sync || isRiffWav || isAacAdts || /^audio[_-]/i.test(key);
}

export function isValidSvgaImageBytes(bytes: Uint8Array | null | undefined): boolean {
  if (!bytes || bytes.length < 8) return false;
  // PNG: \x89PNG
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return true;
  // JPEG: \xFF\xD8\xFF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return true;
  return false;
}

export interface OfficialSvgaAudioInput {
  audioKey: string;
  startFrame: number;
  endFrame: number;
  startTime: number;
  totalTime: number;
}

export interface OfficialSvgaSpriteScale {
  origW: number;
  origH: number;
  targetW: number;
  targetH: number;
}

export function decodeAudioEntityRaw(raw: Uint8Array): OfficialSvgaAudioInput | null {
  try {
    const AudioEntity = getOfficialAudioEntityType();
    const dec = AudioEntity.decode(raw);
    return {
      audioKey: String(dec.audioKey || ''),
      startFrame: Math.max(0, Math.round(Number(dec.startFrame || 0))),
      endFrame: Math.max(0, Math.round(Number(dec.endFrame || 0))),
      startTime: Math.max(0, Math.round(Number(dec.startTime || 0))),
      totalTime: Math.max(0, Math.round(Number(dec.totalTime || 0))),
    };
  } catch {
    let audioKey = '';
    let startFrame = 0;
    let endFrame = 0;
    let startTime = 0;
    let totalTime = 0;
    pm(raw, (f, r) => {
      if (f === 1) {
        audioKey = TD.decode(r.by());
        return 1;
      }
      if (f === 2) {
        startFrame = r.vi();
        return 1;
      }
      if (f === 3) {
        endFrame = r.vi();
        return 1;
      }
      if (f === 4) {
        startTime = r.vi();
        return 1;
      }
      if (f === 5) {
        totalTime = r.vi();
        return 1;
      }
      return 0;
    });
    return audioKey ? { audioKey, startFrame, endFrame, startTime, totalTime } : null;
  }
}

/**
 * Encodes an `SvgaMovie` object into a standards-compliant SVGA 2.0 binary file
 * using official `protobufjs` (`com.opensource.svga.MovieEntity`) + RFC 1950 zlib (`pako.deflate`).
 */
export function encodeOfficialSvga2MoviePayload(
  movie: SvgaMovie,
  options?: { compressionLevel?: number; version?: string }
): Uint8Array {
  const MovieEntity = getOfficialMovieEntityType();
  const ShapeEntity = getOfficialShapeEntityType();

  const W = Math.max(1, Math.round(movie.w || 500));
  const H = Math.max(1, Math.round(movie.h || 500));
  const fps = Math.max(1, Math.min(120, Math.round(movie.fps || 20)));
  const totalFrames = Math.max(1, Math.round(movie.n || 1));

  const images: Record<string, Uint8Array> = {};
  const detectedAudioKeys: string[] = [];

  for (const [key, raw] of Object.entries(movie.im || {})) {
    if (!key || !raw || raw.byteLength === 0) continue;
    let bytes = raw instanceof Uint8Array ? raw : new Uint8Array(raw);
    if (isLikelyAudioBytes(key, bytes)) {
      const isMp3 =
        (bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) ||
        (bytes[0] === 0xff && bytes[1] !== 0xd8 && (bytes[1] & 0xe0) === 0xe0);
      if (isMp3 || /^audio[_-]/i.test(key)) {
        bytes = ensureMp3Id3Header(bytes);
      }
      detectedAudioKeys.push(key);
      images[key] = bytes;
    } else if (isValidSvgaImageBytes(bytes)) {
      images[key] = bytes;
    }
  }

  const imageDims = new Map<string, { w: number; h: number }>();
  for (const [key, bytes] of Object.entries(images)) {
    if (isValidSvgaImageBytes(bytes)) {
      const d = readImageDimensionsFromBytes(bytes);
      if (d && d.w > 0 && d.h > 0) imageDims.set(key, d);
    }
  }

  const sprites = (movie.sp || []).map((sp: SvgaSprite) => {
    const cleanKey = sp.key ? sp.key.replace(/\.matte$/i, '') : '';
    const dim =
      (sp.key && imageDims.get(sp.key)) ||
      (cleanKey && imageDims.get(cleanKey)) || { w: W, h: H };
    const frames = [];
    for (let i = 0; i < totalFrames; i++) {
      const fe = sp.fr?.[i];
      if (!fe) {
        frames.push({ alpha: 0 });
        continue;
      }
      const alpha = Number.isFinite(fe.a) ? Math.max(0, Math.min(1, fe.a)) : 0;
      const hasShapes = Boolean(fe.shapesRaw && fe.shapesRaw.length > 0);
      const hasClip = Boolean(fe.clipPath && fe.clipPath.length > 0);

      if (alpha <= 0.001 && !hasShapes && !hasClip) {
        frames.push({ alpha: 0 });
        continue;
      }

      const fw = fe.w && fe.w > 0 ? fe.w : dim.w;
      const fh = fe.h && fe.h > 0 ? fe.h : dim.h;
      const fx = Number.isFinite(fe.x) ? fe.x : 0;
      const fy = Number.isFinite(fe.y) ? fe.y : 0;
      const t = fe.t && fe.t.length >= 6 ? fe.t : [1, 0, 0, 1, 0, 0];

      // Note: svgaplayerweb and svga.lite use `parseFloat(transform.a) || 1` and `parseFloat(transform.d) || 1`.
      // For unrotated/unskewed matrices (b===0 && c===0), avoid emitting literal 0 for a/d.
      const hasRotSkew = Math.abs(t[1] || 0) > 1e-6 || Math.abs(t[2] || 0) > 1e-6;
      const safeA = Math.abs(t[0] ?? 1) < 1e-6 ? (hasRotSkew ? 0 : 1e-6) : (t[0] ?? 1);
      const safeD = Math.abs(t[3] ?? 1) < 1e-6 ? (hasRotSkew ? 0 : 1e-6) : (t[3] ?? 1);

      const framePayload: Record<string, any> = {
        alpha,
        layout: {
          x: fx,
          y: fy,
          width: fw,
          height: fh,
        },
        transform: {
          a: safeA,
          b: Number(t[1] || 0),
          c: Number(t[2] || 0),
          d: safeD,
          tx: Number(t[4] || 0),
          ty: Number(t[5] || 0),
        },
      };

      if (hasClip) {
        framePayload.clipPath = fe.clipPath;
      }

      if (hasShapes && fe.shapesRaw) {
        const decodedShapes: any[] = [];
        for (const rawShape of fe.shapesRaw) {
          try {
            const shapeObj = ShapeEntity.decode(rawShape);
            decodedShapes.push(ShapeEntity.toObject(shapeObj, { enums: Number }));
          } catch {
            // Skip malformed shape
          }
        }
        if (decodedShapes.length > 0) {
          framePayload.shapes = decodedShapes;
        }
      }

      frames.push(framePayload);
    }

    const spOut: Record<string, any> = {
      imageKey: sp.key || '',
      frames,
    };
    if (sp.mk) {
      spOut.matteKey = sp.mk;
    }
    return spOut;
  });

  const audios: OfficialSvgaAudioInput[] = [];
  if (movie.audiosRaw && movie.audiosRaw.length > 0) {
    for (const rawAud of movie.audiosRaw) {
      const parsed = decodeAudioEntityRaw(rawAud);
      if (parsed && parsed.audioKey && images[parsed.audioKey]) {
        audios.push(parsed);
      }
    }
  } else if (detectedAudioKeys.length > 0) {
    const totalTime = Math.max(1, Math.round((totalFrames / fps) * 1000));
    for (const audioKey of detectedAudioKeys) {
      audios.push({
        audioKey,
        startFrame: 0,
        endFrame: totalFrames,
        startTime: 0,
        totalTime,
      });
    }
  }

  const payload: Record<string, any> = {
    version: options?.version || '2.0.0',
    params: {
      viewBoxWidth: W,
      viewBoxHeight: H,
      fps,
      frames: totalFrames,
    },
    images,
    sprites,
  };
  if (audios.length > 0) {
    payload.audios = audios;
  }

  const errMsg = MovieEntity.verify(payload);
  if (errMsg) {
    throw new Error(`SVGA MovieEntity validation failed: ${errMsg}`);
  }

  const message = MovieEntity.create(payload);
  const protoBytes: Uint8Array = MovieEntity.encode(message).finish();
  const level = Math.max(1, Math.min(9, Math.round(options?.compressionLevel ?? 9))) as
    | 1
    | 2
    | 3
    | 4
    | 5
    | 6
    | 7
    | 8
    | 9;
  return pako.deflate(protoBytes, { level });
}

/**
 * Encodes an array of per-frame PNG images (e.g., from VAP / YYEVA / Lottie / WebP / Video)
 * into an official zlib-deflated SVGA 2.0 binary compatible with `svgaplayerweb`, `svga.lite`,
 * iOS SVGAPlayer, Android SVGAImageView, and all standard SVGA tools.
 */
export function encodeFrameSequenceToOfficialSvga2(params: {
  width: number;
  height: number;
  fps: number;
  framesPng: Uint8Array[];
  spriteScales?: Array<OfficialSvgaSpriteScale | null | undefined>;
  audio?: { bytes: Uint8Array; durSec?: number } | null;
  compressionLevel?: number;
}): Uint8Array {
  const W = Math.max(2, Math.round(params.width || 500));
  const H = Math.max(2, Math.round(params.height || 500));
  const fps = Math.max(1, Math.min(120, Math.round(params.fps || 20)));
  const validPngs = params.framesPng.filter((b) => isValidSvgaImageBytes(b));
  const n = validPngs.length;
  if (n === 0) {
    throw new Error('Cannot encode SVGA 2.0: no valid PNG/JPEG frame images');
  }

  const im: Record<string, Uint8Array> = {};
  const sp: SvgaSprite[] = [];

  for (let i = 0; i < n; i++) {
    const keyName = `img_${1640 + i}`;
    const pngBytes = validPngs[i];
    im[keyName] = pngBytes;

    const sc = params.spriteScales?.[i];
    const headerDim = readImageDimensionsFromBytes(pngBytes);
    const layW = Math.max(1, sc?.targetW || headerDim?.w || W);
    const layH = Math.max(1, sc?.targetH || headerDim?.h || H);
    const sx = W / layW;
    const sy = H / layH;

    const frames = Array.from({ length: n }, (_, k) =>
      k === i
        ? {
            a: 1,
            x: 0,
            y: 0,
            w: layW,
            h: layH,
            t: [sx, 0, 0, sy, 0, 0],
          }
        : {
            a: 0,
            x: 0,
            y: 0,
            w: 0,
            h: 0,
            t: [1, 0, 0, 1, 0, 0],
          }
    );
    sp.push({ key: keyName, fr: frames });
  }

  const audiosRaw: Uint8Array[] = [];
  if (params.audio && params.audio.bytes && params.audio.bytes.length > 0) {
    const audioKey = 'audio_0';
    im[audioKey] = ensureMp3Id3Header(params.audio.bytes);
    const totalTime = Math.max(1, Math.round((params.audio.durSec || n / fps) * 1000));
    const AudioEntity = getOfficialAudioEntityType();
    const audioMsg = AudioEntity.create({
      audioKey,
      startFrame: 0,
      endFrame: n,
      startTime: 0,
      totalTime,
    });
    audiosRaw.push(AudioEntity.encode(audioMsg).finish());
  }

  return encodeOfficialSvga2MoviePayload(
    {
      w: W,
      h: H,
      fps,
      n,
      im,
      sp,
      audiosRaw,
    },
    { compressionLevel: params.compressionLevel ?? 9 }
  );
}

/**
 * Decodes an SVGA 2.0 binary via RFC 1950 `pako.inflate` + official `protobufjs` `MovieEntity.decode`.
 * Used to verify player compatibility and inspect encoded SVGA 2.0 files.
 */
export function decodeOfficialSvga2Binary(svgaBytes: Uint8Array): {
  version: string;
  params: { viewBoxWidth: number; viewBoxHeight: number; fps: number; frames: number };
  images: Record<string, Uint8Array>;
  sprites: Array<{
    imageKey: string;
    matteKey?: string;
    frames: Array<{
      alpha: number;
      layout?: { x: number; y: number; width: number; height: number };
      transform?: { a: number; b: number; c: number; d: number; tx: number; ty: number };
      clipPath?: string;
      shapes?: any[];
    }>;
  }>;
  audios: OfficialSvgaAudioInput[];
  wasZlibCompressed: boolean;
} {
  if (!svgaBytes || svgaBytes.length < 4) {
    throw new Error('Empty SVGA binary');
  }
  if (svgaBytes[0] === 0x50 && svgaBytes[1] === 0x4b) {
    throw new Error('Binary is SVGA 1.x ZIP archive, not SVGA 2.0');
  }

  let protoBytes: Uint8Array;
  let wasZlibCompressed = false;
  if ((svgaBytes[0] & 0x0f) === 8 && ((svgaBytes[0] << 8) + svgaBytes[1]) % 31 === 0) {
    protoBytes = pako.inflate(svgaBytes);
    wasZlibCompressed = true;
  } else {
    try {
      protoBytes = pako.inflate(svgaBytes);
      wasZlibCompressed = true;
    } catch {
      protoBytes = svgaBytes;
      wasZlibCompressed = false;
    }
  }

  const MovieEntity = getOfficialMovieEntityType();
  const decoded = MovieEntity.decode(protoBytes);
  const obj = MovieEntity.toObject(decoded, {
    defaults: true,
    arrays: true,
    objects: true,
    bytes: Uint8Array,
  });

  return {
    version: String(obj.version || '2.0.0'),
    params: {
      viewBoxWidth: Number(obj.params?.viewBoxWidth || 0),
      viewBoxHeight: Number(obj.params?.viewBoxHeight || 0),
      fps: Number(obj.params?.fps || 20),
      frames: Number(obj.params?.frames || 0),
    },
    images: (obj.images || {}) as Record<string, Uint8Array>,
    sprites: Array.isArray(obj.sprites) ? obj.sprites : [],
    audios: Array.isArray(obj.audios) ? obj.audios : [],
    wasZlibCompressed,
  };
}
