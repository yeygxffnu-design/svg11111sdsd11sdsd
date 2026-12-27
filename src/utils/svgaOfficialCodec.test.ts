import test from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as protobufNs from 'protobufjs';
import { pako, UPNG } from './codecs';
import {
  decodeOfficialSvga2Binary,
  encodeFrameSequenceToOfficialSvga2,
  encodeOfficialSvga2MoviePayload,
  ensureMp3Id3Header,
  getOfficialShapeEntityType,
} from './svgaOfficialCodec';
import { compressSvga2Binary } from './svgaImageCompressor';

const protobuf: any = (protobufNs as any).default || protobufNs;

function makeSolidPng(width: number, height: number, rgba: [number, number, number, number]): Uint8Array {
  const buf = new Uint8Array(width * height * 4);
  for (let i = 0; i < buf.length; i += 4) {
    buf[i] = rgba[0];
    buf[i + 1] = rgba[1];
    buf[i + 2] = rgba[2];
    buf[i + 3] = rgba[3];
  }
  return new Uint8Array(UPNG.encode([buf.buffer], width, height, 0));
}

function loadRealSvgaLiteRoot(): any {
  const litePath = path.resolve(process.cwd(), 'node_modules/svga.lite/svga.lite.min.js');
  const src = fs.readFileSync(litePath, 'utf8');
  const marker = 'e.default={nested:{com:{';
  const start = src.indexOf(marker);
  assert.notEqual(start, -1, 'Could not locate protobuf JSON schema inside svga.lite.min.js');
  const objStart = start + 'e.default='.length;
  let depth = 0;
  let objEnd = -1;
  for (let i = objStart; i < src.length; i++) {
    const ch = src[i];
    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) {
        objEnd = i + 1;
        break;
      }
    }
  }
  assert.notEqual(objEnd, -1, 'Could not parse closing brace of svga.lite protobuf schema');
  const schemaExpr = src.slice(objStart, objEnd).replace(/\\"/g, '"');
  const schemaObj = new Function(`return (${schemaExpr});`)();
  return protobuf.Root.fromJSON(schemaObj);
}

test('encodeFrameSequenceToOfficialSvga2 produces valid RFC 1950 zlib + svga.lite & svgaplayerweb compatible protobuf', () => {
  const f0 = makeSolidPng(64, 64, [255, 60, 120, 255]);
  const f1 = makeSolidPng(64, 64, [40, 200, 255, 180]);
  const fakeMp3 = new Uint8Array([0xff, 0xfb, 0x90, 0x00, 0x11, 0x22, 0x33, 0x44]);

  const svgaBytes = encodeFrameSequenceToOfficialSvga2({
    width: 128,
    height: 128,
    fps: 24,
    framesPng: [f0, f1],
    spriteScales: [
      { origW: 128, origH: 128, targetW: 64, targetH: 64 },
      { origW: 128, origH: 128, targetW: 64, targetH: 64 },
    ],
    audio: { bytes: fakeMp3, durSec: 0.5 },
  });

  // Must start with valid RFC 1950 zlib header (CM=8 deflate, FCHECK % 31 === 0)
  assert.equal(svgaBytes[0] & 0x0f, 8);
  assert.equal(((svgaBytes[0] << 8) + svgaBytes[1]) % 31, 0);

  // Decode via our official codec
  const decoded = decodeOfficialSvga2Binary(svgaBytes);
  assert.equal(decoded.wasZlibCompressed, true);
  assert.equal(decoded.version, '2.0.0');
  assert.equal(decoded.params.viewBoxWidth, 128);
  assert.equal(decoded.params.viewBoxHeight, 128);
  assert.equal(decoded.params.fps, 24);
  assert.equal(decoded.params.frames, 2);
  assert.equal(decoded.sprites.length, 2);
  assert.equal(decoded.audios.length, 1);
  assert.equal(decoded.audios[0].audioKey, 'audio_0');
  assert.equal(decoded.audios[0].totalTime, 500);

  // Check audio ID3 header
  const audBytes = decoded.images['audio_0'];
  assert.ok(audBytes && audBytes.length > 10);
  assert.equal(audBytes[0], 0x49); // 'I'
  assert.equal(audBytes[1], 0x44); // 'D'
  assert.equal(audBytes[2], 0x33); // '3'

  // Check sprite frame layout matches 64x64 and transform scales by 2x to fill 128x128 stage
  const sp0Frame0 = decoded.sprites[0].frames[0];
  const sp0Frame1 = decoded.sprites[0].frames[1];
  assert.equal(sp0Frame0.alpha, 1);
  assert.equal(sp0Frame0.layout?.width, 64);
  assert.equal(sp0Frame0.layout?.height, 64);
  assert.equal(sp0Frame0.transform?.a, 2);
  assert.equal(sp0Frame0.transform?.d, 2);
  assert.equal(sp0Frame1.alpha, 0);

  // Verify against the REAL svga.lite@1.6.1 protobuf schema extracted from node_modules
  const inflated = pako.inflate(svgaBytes);
  const liteRoot = loadRealSvgaLiteRoot();
  const LiteMovieEntity = liteRoot.lookupType('com.opensource.svga.MovieEntity');
  const liteDecoded = LiteMovieEntity.decode(inflated);
  assert.equal(liteDecoded.version, '2.0.0');
  assert.equal(liteDecoded.params.viewBoxWidth, 128);
  assert.equal(liteDecoded.params.viewBoxHeight, 128);
  assert.equal(liteDecoded.params.fps, 24);
  assert.equal(liteDecoded.params.frames, 2);
  assert.equal(liteDecoded.sprites.length, 2);
  assert.equal(liteDecoded.images['img_1640'][0], 0x89);
  assert.equal(liteDecoded.images['img_1641'][0], 0x89);
});

test('encodeOfficialSvga2MoviePayload strips empty invalid images, preserves shapes/clipPath, and survives compressSvga2Binary at quality 80', () => {
  const ShapeEntity = getOfficialShapeEntityType();
  const shapeBytes = ShapeEntity.encode(
    ShapeEntity.create({
      type: 1,
      rect: { x: 0, y: 0, width: 100, height: 100, cornerRadius: 8 },
      styles: { fill: { r: 1, g: 0.2, b: 0.4, a: 1 } },
    })
  ).finish();

  const validPng = makeSolidPng(320, 320, [20, 180, 90, 255]);
  const svgaBytes = encodeOfficialSvga2MoviePayload({
    w: 320,
    h: 320,
    fps: 30,
    n: 2,
    im: {
      sprite_ok: validPng,
      sprite_empty: new Uint8Array(0),
      sprite_garbage: new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9]),
    },
    sp: [
      {
        key: 'sprite_ok',
        fr: [
          { a: 1, x: 0, y: 0, w: 320, h: 320, t: [1, 0, 0, 1, 0, 0], clipPath: 'M 0 0 L 320 0 L 320 320 Z' },
          { a: 0, x: 0, y: 0, w: 0, h: 0, t: [1, 0, 0, 1, 0, 0] },
        ],
      },
      {
        key: 'vector_only',
        fr: [
          { a: 1, x: 0, y: 0, w: 100, h: 100, t: [1, 0, 0, 1, 10, 10], shapesRaw: [shapeBytes] },
          { a: 1, x: 0, y: 0, w: 100, h: 100, t: [1, 0, 0, 1, 10, 10], shapesRaw: [shapeBytes] },
        ],
      },
    ],
  });

  const decoded = decodeOfficialSvga2Binary(svgaBytes);
  assert.equal(Boolean(decoded.images['sprite_ok']), true);
  assert.equal(decoded.images['sprite_empty'], undefined);
  assert.equal(decoded.images['sprite_garbage'], undefined);
  assert.equal(decoded.sprites[0].frames[0].clipPath, 'M 0 0 L 320 0 L 320 320 Z');
  assert.equal(decoded.sprites[1].frames[0].shapes?.length, 1);

  // Compress at 80% and re-verify against svga.lite schema
  const comp = compressSvga2Binary(svgaBytes, 80, 'auto_quality');
  assert.equal(comp.bytes[0] & 0x0f, 8);
  assert.equal(((comp.bytes[0] << 8) + comp.bytes[1]) % 31, 0);

  const liteRoot = loadRealSvgaLiteRoot();
  const LiteMovieEntity = liteRoot.lookupType('com.opensource.svga.MovieEntity');
  const compDecoded = LiteMovieEntity.decode(pako.inflate(comp.bytes));
  assert.equal(compDecoded.params.viewBoxWidth, 320);
  assert.equal(compDecoded.params.frames, 2);
  assert.equal(compDecoded.images['sprite_ok'][0], 0x89);
});

test('ensureMp3Id3Header prefixes ID3v2 header when missing and stays idempotent when present', () => {
  const raw = new Uint8Array([0xff, 0xfb, 0x90, 0x64]);
  const withId3 = ensureMp3Id3Header(raw);
  assert.equal(withId3[0], 0x49);
  assert.equal(withId3[1], 0x44);
  assert.equal(withId3[2], 0x33);
  assert.equal(withId3.length, 14);
  const twice = ensureMp3Id3Header(withId3);
  assert.equal(twice.length, 14);
});
