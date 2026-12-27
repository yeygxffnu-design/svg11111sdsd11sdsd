import test from 'node:test';
import assert from 'node:assert/strict';
import * as jszipNs from 'jszip';
import {
  BATCH_FORMAT_INFO_MAP,
  buildVariantOutputFileName,
  checkEstimatedDecodeMemory,
  classifyMp4ContainerSubformat,
  compositeDualChannelRgba,
  createDefaultVariantConfig,
  extractMp4MetadataBoxesFromFile,
  formatVariantConfigSummary,
  getCommonOutputFormats,
  getCommonParameterCapabilities,
  getSupportedOutputFormats,
  probeBatchSourceFile,
  resolveDualChannelRects,
  resolveEffectiveOutputFormat,
  resolveUniqueZipEntryNames,
  BatchSourceMeta,
  BatchOutputVariant,
} from './batchConvertEngine';
import { detectFormatFromHeaderBytes } from './fileFormatDetector';
import { base64, encodeLosslessWebPFrame, muxAnimatedWebPFrames, pako, readMeta } from './codecs';
import { buildMp4AtomBox, packageMp4WithVapYyevaMeta } from './svgaUniversalFormats';

const JSZip: any = (jszipNs as any).default || jszipNs;

test('Compatibility matrix supports SVGA 2.0 and Keep Original (orig) across Lottie/DotLottie/All formats', () => {
  const lottieOuts = getSupportedOutputFormats('lottie');
  assert.equal(lottieOuts.includes('svga'), true);
  assert.equal(lottieOuts.includes('orig'), true);
  assert.equal(lottieOuts.includes('mp4'), true);

  const dotLottieOuts = getSupportedOutputFormats('dotlottie');
  assert.equal(dotLottieOuts.includes('svga'), true);
  assert.equal(dotLottieOuts.includes('orig'), true);

  const pagOuts = getSupportedOutputFormats('pag');
  assert.equal(pagOuts.includes('pag'), false);
  assert.equal(pagOuts.includes('svga'), true);
  assert.equal(pagOuts.includes('orig'), true);

  const zipOuts = getSupportedOutputFormats('zip');
  assert.equal(zipOuts.includes('zip'), false);
  assert.equal(zipOuts.includes('svga'), true);
  assert.equal(zipOuts.includes('gif'), true);

  // Intersection across [lottie, pag, zip] still includes svga (SVGA 2.0), orig, webp, mp4
  const common = getCommonOutputFormats(['lottie', 'pag', 'zip']);
  assert.equal(common.includes('svga'), true);
  assert.equal(common.includes('orig'), true);
  assert.equal(common.includes('pag'), false);
  assert.equal(common.includes('zip'), false);
  assert.equal(common.includes('webp'), true);
  assert.equal(common.includes('mp4'), true);

  assert.equal(BATCH_FORMAT_INFO_MAP.svga.label, 'SVGA 2.0');
  assert.equal(BATCH_FORMAT_INFO_MAP.svga.labelAr.includes('الصيغة الأصلية'), false);
  assert.equal(BATCH_FORMAT_INFO_MAP.orig.labelAr, 'نفس الصيغة الأصلية');
  assert.equal(resolveEffectiveOutputFormat('orig', 'svga'), 'svga');
  assert.equal(buildVariantOutputFileName('gift.svga', 'orig', 1, 'svga'), 'gift_svga_orig_01.svga');
});

test('Large files and large estimated decode memory are never blocked', async () => {
  // 4096x4096x120 (~8 GB raw RGBA) should be allowed cleanly
  const mem = checkEstimatedDecodeMemory(4096, 4096, 120);
  assert.equal(mem.ok, true);
  assert.equal(mem.estimatedBytes > 1024 * 1024 * 1024, true);

  // Simulate huge File (> 600 MB reported size) with valid animated WebP bytes
  const rgba = new Uint8Array(8 * 8 * 4);
  rgba.fill(180);
  const f1 = encodeLosslessWebPFrame(rgba, 8, 8);
  const f2 = encodeLosslessWebPFrame(rgba, 8, 8);
  const animWebp = muxAnimatedWebPFrames([f1, f2], 8, 8, 12, 0);
  const hugeFile = new File([animWebp.slice()], 'huge_gift.webp', { type: 'image/webp' });
  Object.defineProperty(hugeFile, 'size', { value: 750 * 1024 * 1024 });

  const probed = await probeBatchSourceFile(hugeFile, 0);
  assert.equal(probed.ok, true);
  if (probed.ok) {
    assert.equal(probed.item.meta.format, 'webp');
    assert.equal(probed.item.meta.sizeBytes, 750 * 1024 * 1024);
  }
});

test('MP4 container subdivision applies for explicit .mp4, .vap, and .yyeva extensions while keeping extensionless as mp4', () => {
  // Construct minimal ISO BMFF bytes containing 'ftyp' and 'vapc' marker
  const raw = new Uint8Array(64);
  raw.set([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d], 0); // ftypisom
  raw.set([0x76, 0x61, 0x70, 0x63], 32); // 'vapc'
  const headerDet = detectFormatFromHeaderBytes(raw, null, 'gift_effect.mp4');
  assert.equal(headerDet.format, 'vap');

  const withMp4 = classifyMp4ContainerSubformat('gift_effect.mp4', raw, headerDet);
  assert.equal(withMp4.format, 'vap');
  assert.equal(withMp4.isDual, true);

  // Explicit .vap and .yyeva filenames are recognized cleanly
  const withVapExt = classifyMp4ContainerSubformat('gift_effect.vap', raw, headerDet);
  assert.equal(withVapExt.format, 'vap');
  assert.equal(withVapExt.isDual, true);

  const yyevRaw = new Uint8Array(64);
  yyevRaw.set([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d], 0);
  yyevRaw.set([0x79, 0x79, 0x65, 0x76], 32); // 'yyev'
  const yyevDet = detectFormatFromHeaderBytes(yyevRaw, null, 'gift.yyeva');
  const withYyevaExt = classifyMp4ContainerSubformat('gift.yyeva', yyevRaw, yyevDet);
  assert.equal(withYyevaExt.format, 'yyeva');
  assert.equal(withYyevaExt.isDual, true);

  // When uploaded without explicit .mp4/.vap/.yyeva extension, treat as generic mp4
  const withoutMp4Header = detectFormatFromHeaderBytes(raw, null, 'gift_effect_noext');
  const withoutMp4 = classifyMp4ContainerSubformat('gift_effect_noext', raw, withoutMp4Header);
  assert.equal(withoutMp4.format, 'mp4');
  assert.equal(withoutMp4.isDual, false);
});

test('probeBatchSourceFile rejects static PNG, defaults sequence ZIP to 30 FPS, and corrects mismatched extensions', async () => {
  // 1. Static PNG
  const pngHeader = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52]);
  const pngFile = new File([pngHeader], 'static.png', { type: 'image/png' });
  const pngProbe = await probeBatchSourceFile(pngFile, 0);
  assert.equal(pngProbe.ok, false);

  // 2. Mismatched extension: Animated WebP bytes named as .svga
  const rgba = new Uint8Array(16 * 16 * 4);
  rgba.fill(200);
  const f1 = encodeLosslessWebPFrame(rgba, 16, 16);
  const f2 = encodeLosslessWebPFrame(rgba, 16, 16);
  const animWebp = muxAnimatedWebPFrames([f1, f2], 16, 16, 10, 0);
  const fakeSvgaFile = new File([animWebp.slice()], 'wrong_ext.svga', { type: 'application/octet-stream' });
  const webpProbe = await probeBatchSourceFile(fakeSvgaFile, 1);
  assert.equal(webpProbe.ok, true);
  if (webpProbe.ok) {
    assert.equal(webpProbe.item.meta.format, 'webp');
    assert.equal(webpProbe.item.meta.correctedFromExtension, 'SVGA');
    assert.equal(webpProbe.item.meta.width, 16);
    assert.equal(webpProbe.item.meta.height, 16);
  }

  // 3. PNG Sequence ZIP -> defaults to 30 FPS
  const zip = new JSZip();
  // Minimal 1x1 valid PNG with IHDR (width=32, height=24)
  const fakePng = new Uint8Array(32);
  fakePng.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  fakePng.set([0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52], 8);
  fakePng.set([0, 0, 0, 32, 0, 0, 0, 24], 16);
  zip.file('001.png', fakePng);
  zip.file('002.png', fakePng);
  zip.file('003.png', fakePng);
  const zipBytes = await zip.generateAsync({ type: 'uint8array' });
  const zipFile = new File([zipBytes], 'frames_seq.zip', { type: 'application/zip' });
  const zipProbe = await probeBatchSourceFile(zipFile, 2);
  assert.equal(zipProbe.ok, true);
  if (zipProbe.ok) {
    assert.equal(zipProbe.item.meta.format, 'zip');
    assert.equal(zipProbe.item.meta.fps, 30);
    assert.equal(zipProbe.item.meta.frameCount, 3);
    assert.equal(zipProbe.item.meta.width, 32);
    assert.equal(zipProbe.item.meta.height, 24);
  }
});

test('Common parameter capabilities and conflict-safe output / ZIP naming', () => {
  const srcMeta: BatchSourceMeta = {
    format: 'mp4',
    width: 400,
    height: 400,
    durationSec: 2,
    fps: 30,
    frameCount: 60,
    sizeBytes: 1024,
    hasAudio: true,
    hasAlpha: false,
    isDualChannelCandidate: true,
    detectedLayout: 'auto',
    estimatedDecodeBytes: 400 * 400 * 4 * 60,
  };

  const mp4Variant: BatchOutputVariant = {
    id: 'v1',
    sourceId: 's1',
    variantIndex: 1,
    outputFileName: buildVariantOutputFileName('demo.mp4', 'mp4', 1),
    config: createDefaultVariantConfig(srcMeta, 'mp4'),
    status: 'pending',
    progressPct: 0,
    createdAt: Date.now(),
  };

  const capsMp4Only = getCommonParameterCapabilities([{ source: srcMeta, variant: mp4Variant }]);
  assert.equal(capsMp4Only.backgroundColor, true);
  assert.equal(capsMp4Only.keepAudio, true);

  const gifVariant: BatchOutputVariant = {
    id: 'v2',
    sourceId: 's1',
    variantIndex: 1,
    outputFileName: buildVariantOutputFileName('demo.mp4', 'gif', 1),
    config: createDefaultVariantConfig(srcMeta, 'gif'),
    status: 'pending',
    progressPct: 0,
    createdAt: Date.now(),
  };

  const capsMixed = getCommonParameterCapabilities([
    { source: srcMeta, variant: mp4Variant },
    { source: srcMeta, variant: gifVariant },
  ]);
  assert.equal(capsMixed.backgroundColor, false);
  assert.equal(capsMixed.keepAudio, false);
  assert.equal(capsMixed.restrictions.length >= 2, true);

  assert.equal(buildVariantOutputFileName('demo-settings.webp', 'webp', 3), 'demo-settings_webp_03.webp');

  const uniqueZipNames = resolveUniqueZipEntryNames([
    'gift_webp_01.webp',
    'gift_webp_01.webp',
    'gift_webp_01.webp',
  ]);
  assert.deepEqual(uniqueZipNames, [
    'gift_webp_01.webp',
    'gift_webp_01 (1).webp',
    'gift_webp_01 (2).webp',
  ]);

  const summary = formatVariantConfigSummary(
    { ...createDefaultVariantConfig(srcMeta, 'webp'), width: 64, height: 48, quality: 55 },
    srcMeta,
    false
  );
  assert.equal(summary.includes('64x48'), true);
  assert.equal(summary.includes('55%'), true);
});

test('VAP / YYEVA rect resolution, default dualContentWidth, Rec.601 alpha compositing, and streaming box extraction', async () => {
  // 1. Packed VAP metadata with half-res alpha rect (1136x750 video, 750x750 RGB, 375x375 alpha)
  const vapMeta = {
    kind: 'VAP' as const,
    c: [0, 0, 750, 750] as [number, number, number, number],
    a: [754, 0, 375, 375] as [number, number, number, number],
    fps: 24,
    frames: 48,
    videoW: 1136,
    videoH: 750,
    alphaLayout: 'r' as const,
  };
  const vapAuto = resolveDualChannelRects(1136, 750, 'vap', 'auto', vapMeta, 'alpha-right');
  assert.equal(vapAuto.isSplitDual, true);
  assert.equal(vapAuto.outW, 750);
  assert.equal(vapAuto.outH, 750);
  assert.deepEqual(vapAuto.rgbRect, [0, 0, 750, 750]);
  assert.deepEqual(vapAuto.alphaRect, [754, 0, 375, 375]);

  const vapNone = resolveDualChannelRects(1136, 750, 'vap', 'none', vapMeta, 'alpha-right');
  assert.equal(vapNone.isSplitDual, false);
  assert.equal(vapNone.outW, 1136);

  // Heuristic VAP 1.5x without box metadata
  const vapHeuristic = resolveDualChannelRects(1136, 750, 'vap', 'auto', null, 'alpha-right');
  assert.equal(vapHeuristic.isSplitDual, true);
  assert.equal(vapHeuristic.outW, 756);
  assert.equal(vapHeuristic.outH, 750);
  assert.equal(vapHeuristic.alphaRect[2], 378);
  assert.equal(vapHeuristic.alphaRect[3], 375);

  // 2. YYEVA 50/50 split (1500x750 video -> 750x750 content width MUST NOT be halved twice)
  const yyevaSourceMeta: BatchSourceMeta = {
    format: 'yyeva',
    width: 750,
    height: 750,
    rawVideoWidth: 1500,
    rawVideoHeight: 750,
    durationSec: 2,
    fps: 24,
    frameCount: 48,
    sizeBytes: 2048,
    hasAudio: true,
    hasAlpha: true,
    isDualChannelCandidate: true,
    detectedLayout: 'alpha-right',
    estimatedDecodeBytes: 750 * 750 * 4 * 48,
  };
  const cfg = createDefaultVariantConfig(yyevaSourceMeta, 'svga');
  assert.equal(cfg.dualContentWidth, 750);
  assert.equal(cfg.width, 750);
  assert.equal(cfg.height, 750);

  // 3. Rec.601 luminance + noise clamp + premultiplied alpha RGB recovery
  const rgb = new Uint8ClampedArray([
    100, 50, 25, 255, // pixel 0: full alpha -> unchanged
    128, 64, 0, 255, // pixel 1: alpha ~128 -> un-premultiplied ~255, 128, 0
    255, 255, 255, 255, // pixel 2: alpha <= 2 -> clamped to 0 transparent
  ]);
  const alpha = new Uint8ClampedArray([
    255, 255, 255, 255, // luma 255
    128, 128, 128, 255, // luma 128
    2, 2, 2, 255, // luma 2 (video noise floor)
  ]);
  const comp = compositeDualChannelRgba(rgb, alpha);
  assert.deepEqual(Array.from(comp.slice(0, 4)), [100, 50, 25, 255]);
  assert.equal(comp[7], 128);
  assert.equal(comp[4] >= 253, true); // un-premultiplied 128 * 255 / 128
  assert.deepEqual(Array.from(comp.slice(8, 12)), [0, 0, 0, 0]);

  // 4. Streaming MP4 box extractor skipping huge mdat cleanly
  const te = new TextEncoder();
  const makeBox = (type: string, body: Uint8Array) => {
    const out = new Uint8Array(8 + body.length);
    new DataView(out.buffer).setUint32(0, out.length, false);
    out.set(te.encode(type), 4);
    out.set(body, 8);
    return out;
  };
  const ftyp = makeBox('ftyp', te.encode('isom\x00\x00\x02\x00isommp42'));
  const mdat = makeBox('mdat', new Uint8Array(4096));
  const vapc = makeBox(
    'vapc',
    te.encode(
      JSON.stringify({
        info: {
          v: 2,
          f: 60,
          w: 750,
          h: 750,
          fps: 25,
          videoW: 1136,
          videoH: 750,
          rgbFrame: [0, 0, 750, 750],
          aFrame: [754, 0, 375, 375],
        },
      })
    )
  );
  const mp4Blob = new File([ftyp, vapc, mdat], 'sample_vap.mp4', { type: 'video/mp4' });
  const metaBytes = await extractMp4MetadataBoxesFromFile(mp4Blob);
  const extracted = readMeta(metaBytes);
  assert.ok(extracted);
  assert.equal(extracted?.kind, 'VAP');
  assert.equal(extracted?.fps, 25);
  assert.equal(extracted?.frames, 60);
  assert.deepEqual(extracted?.c, [0, 0, 750, 750]);
  assert.deepEqual(extracted?.a, [754, 0, 375, 375]);
});

test('probeBatchSourceFile parses MP4 moov boxes, GIF headers, and SVGA 2.0 headers in pure JS without DOM/pixel decode', async () => {
  const te = new TextEncoder();
  const makeBox = (type: string, body: Uint8Array) => {
    const out = new Uint8Array(8 + body.length);
    new DataView(out.buffer).setUint32(0, out.length, false);
    out.set(te.encode(type), 4);
    out.set(body, 8);
    return out;
  };
  const concat = (...parts: Uint8Array[]) => {
    const len = parts.reduce((s, p) => s + p.length, 0);
    const out = new Uint8Array(len);
    let off = 0;
    for (const p of parts) {
      out.set(p, off);
      off += p.length;
    }
    return out;
  };

  // Build valid MP4 moov (640x480, 2s @ 25fps = 50 frames, plus audio track)
  const mvhdBody = new Uint8Array(100);
  const mvhdDv = new DataView(mvhdBody.buffer);
  mvhdDv.setUint32(12, 1000, false); // timescale
  mvhdDv.setUint32(16, 2000, false); // duration = 2s

  const tkhdBody = new Uint8Array(84);
  const tkhdDv = new DataView(tkhdBody.buffer);
  tkhdDv.setUint32(76, 640 << 16, false);
  tkhdDv.setUint32(80, 480 << 16, false);

  const hdlrVide = new Uint8Array(24);
  hdlrVide.set(te.encode('vide'), 8);
  const mdhdBody = new Uint8Array(24);
  const mdhdDv = new DataView(mdhdBody.buffer);
  mdhdDv.setUint32(12, 25, false);
  mdhdDv.setUint32(16, 50, false);
  const sttsBody = new Uint8Array(16);
  const sttsDv = new DataView(sttsBody.buffer);
  sttsDv.setUint32(4, 1, false);
  sttsDv.setUint32(8, 50, false); // 50 samples
  sttsDv.setUint32(12, 1, false); // delta 1 @ timescale 25 => 25fps
  const stbl = makeBox('stbl', makeBox('stts', sttsBody));
  const minf = makeBox('minf', stbl);
  const mdiaVide = makeBox('mdia', concat(makeBox('mdhd', mdhdBody), makeBox('hdlr', hdlrVide), minf));
  const trakVide = makeBox('trak', concat(makeBox('tkhd', tkhdBody), mdiaVide));

  const hdlrSoun = new Uint8Array(24);
  hdlrSoun.set(te.encode('soun'), 8);
  const trakSoun = makeBox('trak', makeBox('mdia', makeBox('hdlr', hdlrSoun)));

  const moov = makeBox('moov', concat(makeBox('mvhd', mvhdBody), trakVide, trakSoun));
  const ftyp = makeBox('ftyp', te.encode('isom\x00\x00\x02\x00isommp42'));
  const mp4File = new File([ftyp, moov], 'fast_probe.mp4', { type: 'video/mp4' });
  const mp4Res = await probeBatchSourceFile(mp4File, 0);
  assert.equal(mp4Res.ok, true);
  if (mp4Res.ok) {
    assert.equal(mp4Res.item.meta.width, 640);
    assert.equal(mp4Res.item.meta.height, 480);
    assert.equal(mp4Res.item.meta.fps, 25);
    assert.equal(mp4Res.item.meta.frameCount, 50);
    assert.equal(mp4Res.item.meta.durationSec, 2);
    assert.equal(mp4Res.item.meta.hasAudio, true);
  }

  // Build minimal 2-frame GIF89a (32x24, 50ms per frame => 20fps, 0.1s)
  const gifBytes = new Uint8Array([
    0x47, 0x49, 0x46, 0x38, 0x39, 0x61, // GIF89a
    32, 0, 24, 0, 0x00, 0, 0, // LSD 32x24, no GCT
    0x21, 0xf9, 4, 0, 5, 0, 0, 0, // GCE 50ms
    0x2c, 0, 0, 0, 0, 32, 0, 24, 0, 0x00, 2, 2, 0x4c, 0x01, 0x00, // Frame 1
    0x21, 0xf9, 4, 0, 5, 0, 0, 0, // GCE 50ms
    0x2c, 0, 0, 0, 0, 32, 0, 24, 0, 0x00, 2, 2, 0x4c, 0x01, 0x00, // Frame 2
    0x3b, // Trailer
  ]);
  const gifFile = new File([gifBytes], 'fast.gif', { type: 'image/gif' });
  const gifRes = await probeBatchSourceFile(gifFile, 1);
  assert.equal(gifRes.ok, true);
  if (gifRes.ok) {
    assert.equal(gifRes.item.meta.format, 'gif');
    assert.equal(gifRes.item.meta.width, 32);
    assert.equal(gifRes.item.meta.height, 24);
    assert.equal(gifRes.item.meta.frameCount, 2);
    assert.equal(gifRes.item.meta.durationSec, 0.1);
  }
});

test('Top/Bottom alpha layouts, YYEVA compressed free-box streaming extraction, and VAP<->YYEVA metadata packaging round-trip', async () => {
  // 1. Resolve 50/50 Top/Bottom and asymmetric Vertical VAP rects
  const topRects = resolveDualChannelRects(640, 960, 'mp4', 'alpha-top', null, 'alpha-top');
  assert.equal(topRects.isSplitDual, true);
  assert.equal(topRects.outW, 640);
  assert.equal(topRects.outH, 480);
  assert.deepEqual(topRects.alphaRect, [0, 0, 640, 480]);
  assert.deepEqual(topRects.rgbRect, [0, 480, 640, 480]);

  const botRects = resolveDualChannelRects(640, 960, 'mp4', 'alpha-bottom', null, 'alpha-bottom');
  assert.equal(botRects.isSplitDual, true);
  assert.deepEqual(botRects.rgbRect, [0, 0, 640, 480]);
  assert.deepEqual(botRects.alphaRect, [0, 480, 640, 480]);

  const vertVapRects = resolveDualChannelRects(500, 754, 'vap', 'alpha-bottom', null, 'alpha-bottom');
  assert.equal(vertVapRects.isSplitDual, true);
  assert.equal(vertVapRects.outW, 500);
  assert.equal(vertVapRects.outH, 500);
  assert.equal(vertVapRects.alphaRect[2], 250);
  assert.equal(vertVapRects.alphaRect[3], 250);

  // User overriding axis from detected alpha-right to alpha-top overrides horizontal vapMeta safely
  const overrideVert = resolveDualChannelRects(
    640,
    960,
    'mp4',
    'alpha-top',
    { kind: 'YYEVA', c: [0, 0, 320, 960], a: [320, 0, 320, 960], videoW: 640, videoH: 960, alphaLayout: 'r' },
    'alpha-right'
  );
  assert.deepEqual(overrideVert.alphaRect, [0, 0, 640, 480]);
  assert.deepEqual(overrideVert.rgbRect, [0, 480, 640, 480]);

  // 2. Large MP4 (>256KB) with YYEVA zlib-base64 `yyeffectmp4json` inside a `free` box before huge mdat
  const ftyp = buildMp4AtomBox('ftyp', new Uint8Array([0x69, 0x73, 0x6f, 0x6d, 0, 0, 0, 0]));
  const yyevaJson = {
    descript: {
      width: 500,
      height: 1000,
      rgbFrame: [0, 500, 500, 500],
      alphaFrame: [0, 0, 500, 500],
      fps: 24,
      totalFrame: 48,
    },
  };
  const te = new TextEncoder();
  const compressedB64 = base64(pako.deflate(te.encode(JSON.stringify(yyevaJson))));
  const freeBox = buildMp4AtomBox(
    'free',
    te.encode(`yyeffectmp4json[[${compressedB64}]]yyeffectmp4json`)
  );
  const bigMdat = buildMp4AtomBox('mdat', new Uint8Array(300 * 1024));
  const yyevaFile = new File([ftyp, freeBox, bigMdat], 'top_alpha_gift.mp4', { type: 'video/mp4' });
  const extractedBytes = await extractMp4MetadataBoxesFromFile(yyevaFile);
  const det = detectFormatFromHeaderBytes(extractedBytes, null, yyevaFile.name);
  const sub = classifyMp4ContainerSubformat(yyevaFile.name, extractedBytes, det);
  assert.equal(sub.format, 'yyeva');
  assert.equal(sub.detectedLayout, 'alpha-top');
  assert.ok(sub.meta);
  assert.deepEqual(sub.meta?.a, [0, 0, 500, 500]);
  assert.deepEqual(sub.meta?.c, [0, 500, 500, 500]);

  // 3. Round-trip VAP <-> YYEVA packaging via packageMp4WithVapYyevaMeta
  const moov = buildMp4AtomBox('moov', new Uint8Array(16));
  const baseMp4 = new Uint8Array(ftyp.length + moov.length + 16);
  baseMp4.set(ftyp, 0);
  baseMp4.set(moov, ftyp.length);
  baseMp4.set(buildMp4AtomBox('mdat', new Uint8Array(8)), ftyp.length + moov.length);

  const asVap = packageMp4WithVapYyevaMeta(baseMp4, 'vap', {
    info: { v: 2, f: 24, w: 300, h: 300, fps: 24, videoW: 464, videoH: 304, aFrame: [304, 0, 150, 150], rgbFrame: [0, 0, 300, 300] },
  });
  const vapMetaRead = readMeta(asVap);
  assert.equal(vapMetaRead?.kind, 'VAP');
  assert.equal(vapMetaRead?.alphaLayout, 'r');

  const asYyeva = packageMp4WithVapYyevaMeta(baseMp4, 'yyeva', {
    descript: { width: 600, height: 300, rgbFrame: [0, 0, 300, 300], alphaFrame: [300, 0, 300, 300], fps: 24, totalFrame: 24 },
  });
  const yyevaMetaRead = readMeta(asYyeva);
  assert.equal(yyevaMetaRead?.kind, 'YYEVA');
  assert.equal(yyevaMetaRead?.alphaLayout, 'r');
});

test('Audio preservation: SVGA 1.x ZIP extracts audio, WebM detects audio track, and mixed audio+silent batch preserves keepAudio toggle', async () => {
  const { parseSvga1ZipToMovie } = await import('./svgaUniversalFormats');
  const { getOfficialAudioEntityType } = await import('./svgaOfficialCodec');

  // 1. SVGA 1.x ZIP with .mp3 audio entry and movie.spec
  const zip = new JSZip();
  zip.file(
    'movie.spec',
    JSON.stringify({
      ver: '1.0',
      movie: { viewBox: { width: 200, height: 200 }, fps: 24, frames: 24 },
      images: { img0: 'img0' },
      audios: [{ audioKey: 'bgm', startFrame: 0, endFrame: 24, startTime: 0, totalTime: 1000 }],
      sprites: [],
    })
  );
  zip.file('img0.png', new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  const fakeMp3 = new Uint8Array([0x49, 0x44, 0x33, 0x03, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0xff, 0xfb, 0x90, 0x00]);
  zip.file('bgm.mp3', fakeMp3);
  const svga1Bytes = await zip.generateAsync({ type: 'uint8array' });

  const movie = await parseSvga1ZipToMovie(svga1Bytes);
  assert.ok(movie.im.bgm instanceof Uint8Array);
  assert.equal(movie.audiosRaw?.length, 1);
  const decodedAudioEntity = getOfficialAudioEntityType().decode(movie.audiosRaw![0]);
  assert.equal(decodedAudioEntity.audioKey, 'bgm');

  const svga1File = new File([svga1Bytes], 'gift_v1_audio.svga', { type: 'application/octet-stream' });
  const svga1Probe = await probeBatchSourceFile(svga1File, 0);
  assert.equal(svga1Probe.ok, true);
  if (svga1Probe.ok) {
    assert.equal(svga1Probe.item.meta.format, 'svga');
    assert.equal(svga1Probe.item.meta.hasAudio, true);
  }

  // 2. WebM with EBML audio track element (TrackType=2) + A_OPUS codec
  const webmBytes = new Uint8Array([
    0x1a, 0x45, 0xdf, 0xa3, 0x8b, // EBML header (11 bytes)
    0x42, 0x86, 0x81, 0x01, // EBMLVersion = 1 (4 bytes)
    0x42, 0x82, 0x84, 0x77, 0x65, 0x62, 0x6d, // DocType = webm (7 bytes)
    0x18, 0x53, 0x80, 0x67, 0xff, // Segment (unknown size)
    0x15, 0x49, 0xa9, 0x66, 0x8e, // Info (14 bytes)
    0x2a, 0xd7, 0xb1, 0x83, 0x0f, 0x42, 0x40, // TimecodeScale 1ms (7 bytes)
    0x44, 0x89, 0x84, 0x44, 0xfa, 0x00, 0x00, // Duration = 2000ms = 2.0s (7 bytes)
    0x16, 0x54, 0xae, 0x6b, 0x9a, // Tracks (26 bytes)
    0xae, 0x8b, // TrackEntry 1 (video, 11 bytes)
    0x83, 0x81, 0x01, // TrackType = 1 (3 bytes)
    0xe0, 0x86, 0xb0, 0x81, 0x80, 0xba, 0x81, 0x80, // Video 128x128 (8 bytes)
    0xae, 0x8b, // TrackEntry 2 (audio, 11 bytes)
    0x83, 0x81, 0x02, // TrackType = 2 (audio, 3 bytes)
    0x86, 0x86, 0x41, 0x5f, 0x4f, 0x50, 0x55, 0x53, // CodecID = A_OPUS (8 bytes)
  ]);
  const webmFile = new File([webmBytes], 'sample_audio.webm', { type: 'video/webm' });
  const webmProbe = await probeBatchSourceFile(webmFile, 1);
  assert.equal(webmProbe.ok, true);
  if (webmProbe.ok) {
    assert.equal(webmProbe.item.meta.format, 'webm');
    assert.equal(webmProbe.item.meta.width, 128);
    assert.equal(webmProbe.item.meta.height, 128);
    assert.equal(webmProbe.item.meta.hasAudio, true);
  }

  // 3. Mixed audio + silent sources keep keepAudio toggle enabled for audio-capable targets (mp4, pag, svga)
  const audioSrc: BatchSourceMeta = {
    format: 'mp4',
    width: 300,
    height: 300,
    durationSec: 2,
    fps: 24,
    frameCount: 48,
    sizeBytes: 1024,
    hasAudio: true,
    hasAlpha: false,
    isDualChannelCandidate: false,
    estimatedDecodeBytes: 300 * 300 * 4 * 48,
  };
  const silentSrc: BatchSourceMeta = {
    ...audioSrc,
    hasAudio: false,
  };
  const capsMixedBatch = getCommonParameterCapabilities([
    {
      source: silentSrc,
      variant: {
        id: 'vs',
        sourceId: 's1',
        variantIndex: 1,
        outputFileName: 's_pag_01.pag',
        config: createDefaultVariantConfig(silentSrc, 'pag'),
        status: 'pending',
        progressPct: 0,
        createdAt: 1,
      },
    },
    {
      source: audioSrc,
      variant: {
        id: 'va',
        sourceId: 's2',
        variantIndex: 1,
        outputFileName: 'a_svga_01.svga',
        config: createDefaultVariantConfig(audioSrc, 'svga'),
        status: 'pending',
        progressPct: 0,
        createdAt: 1,
      },
    },
  ]);
  assert.equal(capsMixedBatch.keepAudio, true);
  assert.equal(BATCH_FORMAT_INFO_MAP.pag.supportsAudio, true);
});

test('Async non-blocking GIF, APNG, and SVGA 2.0 encoders produce valid outputs and progress callbacks', async () => {
  const { encodeAnimatedGifRgba, encodeAnimatedGifRgbaAsync } = await import('./svgaUniversalFormats');
  const { encodeAnimatedApngAsync, parseApngInfo } = await import('./codecs');
  const { compressSvga2BinaryAsync } = await import('./svgaImageCompressor');
  const { getOfficialMovieEntityType } = await import('./svgaOfficialCodec');

  const w = 16;
  const h = 16;
  const f1 = new Uint8Array(w * h * 4);
  const f2 = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    f1[i * 4] = 240;
    f1[i * 4 + 1] = 80;
    f1[i * 4 + 2] = 40;
    f1[i * 4 + 3] = 255;
    f2[i * 4] = 40;
    f2[i * 4 + 1] = 180;
    f2[i * 4 + 2] = 240;
    f2[i * 4 + 3] = i % 2 === 0 ? 255 : 0;
  }

  // 1. GIF async matches sync byte-for-byte
  let gifProgressCalls = 0;
  const syncGif = encodeAnimatedGifRgba([f1, f2], w, h, 12, 0);
  const asyncGif = await encodeAnimatedGifRgbaAsync([f1, f2], w, h, 12, 0, () => {
    gifProgressCalls++;
  });
  assert.equal(gifProgressCalls, 2);
  assert.equal(String.fromCharCode(...asyncGif.slice(0, 6)), 'GIF89a');
  assert.deepEqual(asyncGif, syncGif);

  // 2. APNG async parses cleanly with parseApngInfo
  let apngProgressCalls = 0;
  const asyncApng = await encodeAnimatedApngAsync([f1, f2], w, h, 20, 0.8, 0, () => {
    apngProgressCalls++;
  });
  assert.equal(apngProgressCalls, 2);
  const apngInfo = parseApngInfo(asyncApng);
  assert.ok(apngInfo);
  assert.equal(apngInfo?.isApng, true);
  assert.equal(apngInfo?.width, w);
  assert.equal(apngInfo?.height, h);
  assert.equal(apngInfo?.numFrames, 2);

  // 3. SVGA 2.0 async compression round-trips validly through official protobuf schema
  const MovieEntity = getOfficialMovieEntityType();
  const minimalPng = new Uint8Array([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
    0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
    0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4,
    0x89, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x44, 0x41,
    0x54, 0x78, 0x9c, 0x63, 0xf8, 0xcf, 0xc0, 0xf0,
    0x1f, 0x00, 0x05, 0x00, 0x01, 0xff, 0x89, 0x99,
    0x3d, 0x1d, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45,
    0x4e, 0x44, 0xae, 0x42, 0x60, 0x82,
  ]);
  const rawMovie = MovieEntity.encode(
    MovieEntity.create({
      version: '2.0.0',
      params: { viewBoxWidth: 16, viewBoxHeight: 16, fps: 24, frames: 2 },
      images: { img0: minimalPng },
      sprites: [
        {
          imageKey: 'img0',
          frames: [
            { alpha: 1, layout: { x: 0, y: 0, width: 1, height: 1 } },
            { alpha: 1, layout: { x: 0, y: 0, width: 1, height: 1 } },
          ],
        },
      ],
    })
  ).finish();
  const svga2Bytes = pako.deflate(rawMovie);
  let svgaProgressCalls = 0;
  const compressed = await compressSvga2BinaryAsync(svga2Bytes, 80, 'smart_300', () => {
    svgaProgressCalls++;
  });
  assert.equal(svgaProgressCalls, 1);
  const decoded = MovieEntity.decode(pako.inflate(compressed.bytes));
  assert.equal(decoded.version, '2.0.0');
  assert.ok(decoded.images.img0 instanceof Uint8Array);
});


