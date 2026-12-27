import test from 'node:test';
import assert from 'node:assert/strict';
import {
  cleanMediaFileExtension,
  detectFormatFromHeaderBytes,
  detectFileFormatFast,
  detectedFormatToExportKey,
} from './fileFormatDetector';

const TE = new TextEncoder();

test('cleanMediaFileExtension strips copy/duplicate suffixes cleanly', () => {
  assert.equal(cleanMediaFileExtension('gift.svga'), 'svga');
  assert.equal(cleanMediaFileExtension('gift.SVGA (1)'), 'svga');
  assert.equal(cleanMediaFileExtension('gift.pag - copy'), 'pag');
  assert.equal(cleanMediaFileExtension('gift.mp4 - نسخة (2)'), 'mp4');
  assert.equal(cleanMediaFileExtension('noextension'), '');
});

test('detectFormatFromHeaderBytes detects every supported format from magic bytes even without extension', () => {
  // SVGA 2.0 zlib header (0x78 0x9C) with no extension
  const svga2 = detectFormatFromHeaderBytes(new Uint8Array([0x78, 0x9c, 0x01, 0x02]), null, 'mystery_file');
  assert.equal(svga2.format, 'svga');
  assert.equal(svga2.fromSignature, true);
  assert.equal(svga2.badge, 'SVGA');

  // SVGA 1.x ZIP with movie.spec
  const svga1 = detectFormatFromHeaderBytes(
    new Uint8Array([0x50, 0x4b, 0x03, 0x04, ...TE.encode('movie.spec')]),
    null,
    'archive.zip'
  );
  assert.equal(svga1.format, 'svga');

  // PAG binary magic
  const pag = detectFormatFromHeaderBytes(new Uint8Array([0x50, 0x41, 0x47, 0x01, 0x00]), null, 'gift.bin');
  assert.equal(pag.format, 'pag');
  assert.equal(pag.badge, 'PAG');

  // Static PNG vs APNG (acTL chunk before IDAT)
  const staticPng = new Uint8Array([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    0x00, 0x00, 0x00, 0x00, 0x49, 0x44, 0x41, 0x54,
  ]);
  const rPng = detectFormatFromHeaderBytes(staticPng, null, 'pic.bin');
  assert.equal(rPng.format, 'png');
  assert.equal(rPng.isAnimatedImage, false);

  const apng = new Uint8Array([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    0x00, 0x00, 0x00, 0x08, 0x61, 0x63, 0x54, 0x4c, // acTL
    0, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0,
  ]);
  const rApng = detectFormatFromHeaderBytes(apng, null, 'still_named.png');
  assert.equal(rApng.format, 'apng');
  assert.equal(rApng.isAnimatedImage, true);
  assert.equal(rApng.badge, 'APNG');

  // JPEG
  const jpg = detectFormatFromHeaderBytes(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]), null, 'photo.unknown');
  assert.equal(jpg.format, 'jpg');
  assert.equal(jpg.isAnimatedImage, false);

  // GIF89a
  const gif = detectFormatFromHeaderBytes(TE.encode('GIF89a\x01\x00\x01\x00'), null, 'anim.bin');
  assert.equal(gif.format, 'gif');
  assert.equal(gif.isAnimatedImage, true);

  // Static WebP vs Animated WebP
  const webpStatic = TE.encode('RIFF\x20\x00\x00\x00WEBPVP8 \x00\x00\x00\x00');
  const rWebpStatic = detectFormatFromHeaderBytes(webpStatic, null, 'img.bin');
  assert.equal(rWebpStatic.format, 'webp');
  assert.equal(rWebpStatic.isAnimatedImage, false);

  const webpAnim = TE.encode('RIFF\x30\x00\x00\x00WEBPVP8X\x0a\x00\x00\x00\x02\x00\x00\x00ANIM');
  const rWebpAnim = detectFormatFromHeaderBytes(webpAnim, null, 'anim.bin');
  assert.equal(rWebpAnim.format, 'webp');
  assert.equal(rWebpAnim.isAnimatedImage, true);

  // WebM EBML
  const webm = detectFormatFromHeaderBytes(new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0x9f]), null, 'clip');
  assert.equal(webm.format, 'webm');

  // MP4 vs MOV vs VAP vs YYEVA (even if named .mp4!)
  const mp4Head = new Uint8Array([0, 0, 0, 20, ...TE.encode('ftypisom\x00\x00\x02\x00isom')]);
  assert.equal(detectFormatFromHeaderBytes(mp4Head, null, 'video.bin').format, 'mp4');

  const movHead = new Uint8Array([0, 0, 0, 20, ...TE.encode('ftypqt  \x00\x00\x02\x00qt  ')]);
  assert.equal(detectFormatFromHeaderBytes(movHead, null, 'video.bin').format, 'mov');

  const vapHead = new Uint8Array([0, 0, 0, 20, ...TE.encode('ftypisom\x00\x00\x02\x00vapc{"info":{}}')]);
  assert.equal(detectFormatFromHeaderBytes(vapHead, null, 'gift.mp4').format, 'vap');

  const yyevaTail = TE.encode('....yyev{"descript":{}}');
  assert.equal(detectFormatFromHeaderBytes(mp4Head, yyevaTail, 'gift.mp4').format, 'yyeva');

  // DotLottie vs generic ZIP
  const dotLottieHead = new Uint8Array([
    0x50, 0x4b, 0x03, 0x04,
    ...TE.encode('manifest.json...animations/animation.json'),
  ]);
  assert.equal(detectFormatFromHeaderBytes(dotLottieHead, null, 'pack.zip').format, 'dotlottie');

  const genericZip = new Uint8Array([0x50, 0x4b, 0x03, 0x04, ...TE.encode('frame_0001.png')]);
  assert.equal(detectFormatFromHeaderBytes(genericZip, null, 'frames.zip').format, 'zip');

  // Lottie JSON & SVG
  const lottieJson = TE.encode('{"v":"5.7.4","fr":30,"ip":0,"op":60,"w":500,"h":500,"layers":[]}');
  assert.equal(detectFormatFromHeaderBytes(lottieJson, null, 'anim.txt').format, 'lottie');

  const svgText = TE.encode('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"></svg>');
  assert.equal(detectFormatFromHeaderBytes(svgText, null, 'vector.bin').format, 'svg');
});

test('detectFileFormatFast works on real File objects and caches result', async () => {
  const bytes = new Uint8Array([0x78, 0x9c, 0x03, 0x00, 0x00, 0x00, 0x00, 0x01]);
  const f = new File([bytes], 'raw_gift_without_ext');
  const first = await detectFileFormatFast(f);
  assert.equal(first.format, 'svga');
  assert.equal(first.badge, 'SVGA');
  const second = await detectFileFormatFast(f);
  assert.strictEqual(first, second);
  assert.equal(detectedFormatToExportKey('svg'), 'png');
  assert.equal(detectedFormatToExportKey('lottie'), 'lottie');
  assert.equal(detectedFormatToExportKey('dotlottie'), 'dotlottie');
});
