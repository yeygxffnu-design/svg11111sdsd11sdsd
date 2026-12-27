import assert from 'node:assert/strict';
import test from 'node:test';
import {
  aspectRatioLabel,
  crc32,
  formatBytesShort,
  injectJpegMetadata,
  injectPngMetadata,
  injectWebpMetadata,
  parseImageMetadata,
  sampleCornerColorHex,
} from '../features/image-size-matcher/metadata';
import { ensureUniqueZipNames } from '../features/image-size-matcher/imageProcessor';

function makeMinimalPng(width = 16, height = 16, colorType = 6): Uint8Array {
  const sig = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const makeChunk = (type: string, data: Uint8Array) => {
    const out = new Uint8Array(12 + data.length);
    const dv = new DataView(out.buffer);
    dv.setUint32(0, data.length, false);
    for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
    out.set(data, 8);
    dv.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)), false);
    return out;
  };
  const ihdr = new Uint8Array(13);
  const ihdrView = new DataView(ihdr.buffer);
  ihdrView.setUint32(0, width, false);
  ihdrView.setUint32(4, height, false);
  ihdr[8] = 8; // bit depth
  ihdr[9] = colorType; // 6 = RGBA
  const ihdrChunk = makeChunk('IHDR', ihdr);
  const iendChunk = makeChunk('IEND', new Uint8Array(0));

  const out = new Uint8Array(sig.length + ihdrChunk.length + iendChunk.length);
  out.set(sig, 0);
  out.set(ihdrChunk, sig.length);
  out.set(iendChunk, sig.length + ihdrChunk.length);
  return out;
}

function makeMinimalJpeg(width = 640, height = 480): Uint8Array {
  // SOI + SOF0 + SOS + EOI
  const buf = new Uint8Array([
    0xff, 0xd8,
    0xff, 0xc0, 0x00, 0x0b, 0x08,
    (height >> 8) & 0xff, height & 0xff,
    (width >> 8) & 0xff, width & 0xff,
    0x01, 0x01, 0x11, 0x00,
    0xff, 0xda, 0x00, 0x02,
    0xff, 0xd9,
  ]);
  return buf;
}

function makeMinimalWebp(width = 100, height = 80): Uint8Array {
  // VP8L minimal 5-byte payload encoding width/height + alpha flag
  const wm1 = width - 1;
  const hm1 = height - 1;
  const vp8l = new Uint8Array(16);
  vp8l[0] = 0x56; vp8l[1] = 0x50; vp8l[2] = 0x38; vp8l[3] = 0x4c; // 'VP8L'
  const dv = new DataView(vp8l.buffer);
  dv.setUint32(4, 8, true); // payload size
  vp8l[8] = 0x2f; // VP8L signature
  vp8l[9] = wm1 & 0xff;
  vp8l[10] = ((wm1 >> 8) & 0x3f) | ((hm1 & 0x03) << 6);
  vp8l[11] = (hm1 >> 2) & 0xff;
  vp8l[12] = ((hm1 >> 10) & 0x0f) | 0x10; // alpha bit

  const out = new Uint8Array(12 + vp8l.length);
  out.set([0x52, 0x49, 0x46, 0x46], 0); // RIFF
  new DataView(out.buffer).setUint32(4, 4 + vp8l.length, true);
  out.set([0x57, 0x45, 0x42, 0x50], 8); // WEBP
  out.set(vp8l, 12);
  return out;
}

test('PNG metadata parse + inject pHYs/sRGB round-trip', () => {
  const png = makeMinimalPng(320, 240, 6);
  const injected = injectPngMetadata(png, 300, 300, { srgb: true });
  const parsed = parseImageMetadata(injected);

  assert.equal(parsed.format, 'png');
  assert.equal(parsed.width, 320);
  assert.equal(parsed.height, 240);
  assert.equal(parsed.hasAlpha, true);
  assert.equal(parsed.dpiX, 300);
  assert.equal(parsed.dpiY, 300);
  assert.equal(parsed.hasSrgbChunk, true);
  assert.equal(parsed.colorSpace, 'sRGB');
});

test('PNG metadata preserves injected iCCP chunk', () => {
  const png = makeMinimalPng(64, 64, 2);
  const fakeIcc = new Uint8Array([0x73, 0x52, 0x47, 0x42, 0x00, 0x00, 0x78, 0x9c, 0x01, 0x02]);
  const injected = injectPngMetadata(png, 150, 150, { iccChunkData: fakeIcc });
  const parsed = parseImageMetadata(injected);

  assert.equal(parsed.hasAlpha, false);
  assert.equal(parsed.dpiX, 150);
  assert.equal(parsed.colorSpace, 'ICC');
  assert.ok(parsed.iccProfile && parsed.iccProfile.length === fakeIcc.length);
});

test('JPEG metadata parse + inject JFIF DPI and ICC_PROFILE round-trip', () => {
  const jpg = makeMinimalJpeg(1080, 1920);
  const fakeIcc = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]);
  const injected = injectJpegMetadata(jpg, 300, 300, fakeIcc);
  const parsed = parseImageMetadata(injected);

  assert.equal(parsed.format, 'jpeg');
  assert.equal(parsed.width, 1080);
  assert.equal(parsed.height, 1920);
  assert.equal(parsed.dpiX, 300);
  assert.equal(parsed.dpiY, 300);
  assert.equal(parsed.colorSpace, 'ICC');
  assert.deepEqual(Array.from(parsed.iccProfile || []), Array.from(fakeIcc));
});

test('WebP metadata parse + inject VP8X/EXIF/ICCP round-trip', () => {
  const webp = makeMinimalWebp(512, 256);
  const fakeIcc = new Uint8Array([10, 20, 30, 40]);
  const injected = injectWebpMetadata(webp, 512, 256, true, 144, 144, fakeIcc);
  const parsed = parseImageMetadata(injected);

  assert.equal(parsed.format, 'webp');
  assert.equal(parsed.width, 512);
  assert.equal(parsed.height, 256);
  assert.equal(parsed.hasAlpha, true);
  assert.equal(parsed.dpiX, 144);
  assert.equal(parsed.dpiY, 144);
  assert.equal(parsed.colorSpace, 'ICC');
});

test('sampleCornerColorHex detects opaque corner color and transparent corners', () => {
  // 2x2 opaque dark violet (#102030)
  const opaque = new Uint8ClampedArray([
    16, 32, 48, 255, 16, 32, 48, 255,
    16, 32, 48, 255, 16, 32, 48, 255,
  ]);
  assert.equal(sampleCornerColorHex(opaque, 2, 2), '#102030');

  // transparent corner
  const trans = new Uint8ClampedArray([
    16, 32, 48, 0, 16, 32, 48, 255,
    16, 32, 48, 255, 16, 32, 48, 255,
  ]);
  assert.equal(sampleCornerColorHex(trans, 2, 2), null);
});

test('aspectRatioLabel, formatBytesShort, and ensureUniqueZipNames', () => {
  assert.equal(aspectRatioLabel(1920, 1080), '16:9');
  assert.equal(aspectRatioLabel(500, 500), '1:1');
  assert.equal(formatBytesShort(512), '512 B');
  assert.equal(formatBytesShort(2048), '2.0 KB');
  assert.equal(formatBytesShort(2 * 1024 * 1024), '2.00 MB');
  assert.deepEqual(
    ensureUniqueZipNames(['هدية.png', 'هدية.png', 'هدية.PNG', 'banner.webp']),
    ['هدية.png', 'هدية_2.png', 'هدية_3.PNG', 'banner.webp']
  );
});
