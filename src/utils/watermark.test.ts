import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createDefaultWatermarkConfig,
  normalizeHexColor,
  estimateTextDimensions,
  getWatermarkBaseDimensions,
  computeSnapPosition,
  computeAffineMatrix2D,
  validateWatermarkImageKey,
  generateStealthWatermarkSpriteKey,
  applyAntiAiDefenseToBuffer,
} from './watermark';

test('createDefaultWatermarkConfig picks an available key and defaults', () => {
  const cfg1 = createDefaultWatermarkConfig(400, 400, {});
  assert.equal(cfg1.imageKey, 'watermark');
  assert.equal(cfg1.contentType, 'text');
  assert.equal(cfg1.text, 'Watermark');
  assert.equal(cfg1.x, 200);
  assert.equal(cfg1.antiAiShield, true);
  assert.equal(cfg1.showFullScreenGrid, true);

  const cfg2 = createDefaultWatermarkConfig(400, 400, { watermark: 'data:image/png;base64,AAA' });
  assert.equal(cfg2.imageKey, 'watermark_1');
});

test('normalizeHexColor normalizes 3-digit and 6-digit hex strings', () => {
  assert.equal(normalizeHexColor('#FFF'), '#ffffff');
  assert.equal(normalizeHexColor('10B981'), '#10b981');
  assert.equal(normalizeHexColor('invalid', '#000000'), '#000000');
});

test('estimateTextDimensions returns positive width and height proportional to font size', () => {
  const d1 = estimateTextDimensions('Watermark', 32, 'Semibold');
  const d2 = estimateTextDimensions('Watermark', 64, 'Semibold');
  assert.ok(d1.width > 100);
  assert.ok(d1.height >= 32);
  assert.ok(d2.width > d1.width);
  assert.ok(d2.height > d1.height);
});

test('getWatermarkBaseDimensions accounts for signature icon + title + subtitle', () => {
  const cfg = createDefaultWatermarkConfig(500, 500, {});
  cfg.contentType = 'signature';
  cfg.brandTitle = 'أحمد ستوديو';
  cfg.brandSubtitle = '';
  const noSub = getWatermarkBaseDimensions(cfg);

  cfg.brandSubtitle = 'ahmed.gifts';
  const withSub = getWatermarkBaseDimensions(cfg);

  assert.ok(noSub.width >= 80 && noSub.height >= 40);
  assert.ok(withSub.height > noSub.height);
});

test('computeSnapPosition snaps accurately to 3x3 grid points', () => {
  const center = computeSnapPosition(1, 1, 400, 400, 100, 40, 100);
  assert.equal(center.x, 200);
  assert.equal(center.y, 200);

  const topLeft = computeSnapPosition(0, 0, 400, 400, 100, 40, 100);
  const bottomRight = computeSnapPosition(2, 2, 400, 400, 100, 40, 100);
  assert.ok(topLeft.x < center.x);
  assert.ok(topLeft.y < center.y);
  assert.ok(bottomRight.x > center.x);
  assert.ok(bottomRight.y > center.y);
});

test('computeAffineMatrix2D maps local center (w/2, h/2) to (centerX, centerY)', () => {
  const w = 180;
  const h = 40;
  const cx = 207;
  const cy = 354;
  const [a, b, c, d, tx, ty] = computeAffineMatrix2D(cx, cy, w, h, 69, -161);

  const mappedX = a * (w / 2) + c * (h / 2) + tx;
  const mappedY = b * (w / 2) + d * (h / 2) + ty;

  assert.ok(Math.abs(mappedX - cx) < 1e-6);
  assert.ok(Math.abs(mappedY - cy) < 1e-6);
});

test('validateWatermarkImageKey checks key availability and validity', () => {
  const assets = { existing_key: 'data:image/png;base64,AAA' };
  assert.deepEqual(validateWatermarkImageKey('watermark', assets), {
    valid: true,
    available: true,
    normalizedKey: 'watermark',
    status: 'available',
  });
  assert.deepEqual(validateWatermarkImageKey('existing_key', assets), {
    valid: true,
    available: false,
    normalizedKey: 'existing_key',
    status: 'exists',
  });
  assert.equal(validateWatermarkImageKey('   ', assets).status, 'empty');
  assert.equal(validateWatermarkImageKey('bad/key', assets).status, 'invalid');
});

test('generateStealthWatermarkSpriteKey disguises watermark keys deterministically', () => {
  const k1 = generateStealthWatermarkSpriteKey('watermark', 0);
  const k2 = generateStealthWatermarkSpriteKey('watermark', 0);
  const kGrid = generateStealthWatermarkSpriteKey('watermark_g', 10);

  assert.equal(k1, k2);
  assert.notEqual(k1, kGrid);
  assert.equal(k1.toLowerCase().includes('watermark'), false);
  assert.equal(kGrid.toLowerCase().includes('watermark'), false);
});

test('applyAntiAiDefenseToBuffer perturbs visible pixels while leaving transparent pixels untouched', () => {
  const rgba = new Uint8ClampedArray([
    200, 200, 200, 0,   // transparent pixel -> untouched
    200, 200, 200, 128, // semi-transparent pixel -> perturbed
    200, 200, 200, 220, // visible pixel -> luminance perturbed
  ]);
  applyAntiAiDefenseToBuffer(rgba, 3, 1);

  assert.deepEqual(Array.from(rgba.slice(0, 4)), [200, 200, 200, 0]);
  assert.notEqual(rgba[4], 200);
  assert.notEqual(rgba[7], 128);
  assert.notEqual(rgba[8], 200);
});
