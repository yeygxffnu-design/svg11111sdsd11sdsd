import test from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveEffectiveTargetFormat,
  normalizeEvenDimensions,
  clampExportFps,
} from './formatConversionRouter';

test('resolveEffectiveTargetFormat honors overrideFmt over requestedFmt without clobbering', () => {
  assert.equal(
    resolveEffectiveTargetFormat({
      requestedFmt: 'svga',
      overrideFmt: 'pag',
      fileName: 'gift.svga',
    }),
    'pag'
  );
  assert.equal(
    resolveEffectiveTargetFormat({
      requestedFmt: 'yyeva',
      fileName: 'gift.vap',
    }),
    'yyeva'
  );
});

test('resolveEffectiveTargetFormat keeps orig when no reencode is needed', () => {
  assert.equal(
    resolveEffectiveTargetFormat({
      requestedFmt: 'orig',
      fileName: 'gift.svga',
      needsReencode: false,
    }),
    'orig'
  );
});

test('resolveEffectiveTargetFormat resolves orig using binary signature before extension when edits require reencode', () => {
  // APNG disguised as .png
  assert.equal(
    resolveEffectiveTargetFormat({
      requestedFmt: 'orig',
      fileName: 'sticker.png',
      detectedFormat: 'apng',
      needsReencode: true,
    }),
    'apng'
  );

  // Multi-frame PNG
  assert.equal(
    resolveEffectiveTargetFormat({
      requestedFmt: 'orig',
      fileName: 'sticker.png',
      detectedFormat: 'png',
      hasMultiFrames: true,
      needsReencode: true,
    }),
    'apng'
  );

  // YYEVA source loaded as mp4
  assert.equal(
    resolveEffectiveTargetFormat({
      requestedFmt: 'orig',
      fileName: 'effect.mp4',
      sourceMetaKind: 'yyeva',
      needsReencode: true,
    }),
    'yyeva'
  );

  // Binary SVGA named .json
  assert.equal(
    resolveEffectiveTargetFormat({
      requestedFmt: 'orig',
      fileName: 'gift.json',
      detectedFormat: 'svga',
      needsReencode: true,
    }),
    'svga'
  );
});

test('normalizeEvenDimensions rounds odd encoder sizes up to even positive pixels', () => {
  assert.deepEqual(normalizeEvenDimensions(501, 751), { width: 502, height: 752 });
  assert.deepEqual(normalizeEvenDimensions(750, 750), { width: 750, height: 750 });
  assert.deepEqual(normalizeEvenDimensions(0, -10), { width: 2, height: 2 });
});

test('clampExportFps guards invalid and extreme values cleanly', () => {
  assert.equal(clampExportFps(0), 30);
  assert.equal(clampExportFps(240), 120);
  assert.equal(clampExportFps(24.4), 24);
});
