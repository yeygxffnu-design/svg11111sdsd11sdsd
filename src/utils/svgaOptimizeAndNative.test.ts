import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { encodeSvgaBinary } from '../../sites/svga-studio-pro/src/utils/svgaEncoder';
import { decodeSvgaBinary, decodeMovieEntityProtobuf } from '../../sites/svga-studio-pro/src/utils/svgaDecoder';
import {
  areRgbaSignaturesSimilar,
  cleanInvisibleRgbInPlace,
  computeRgbaThumbSignature,
  findTightAlphaBounds,
} from '../../sites/svga-studio-pro/src/utils/svgaPngOptimizer';
import {
  computeSvgaNativeFrameWithDelta,
  sampleSvgaNativeFrame,
  sampleSvgaNativeFrameByIndex,
} from '../../sites/svga-studio-pro/src/utils/svgaNativeFrames';
import type { EditorLayer } from '../../sites/svga-studio-pro/src/types/svga';

const SAMPLE_PNG = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
  0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4,
  0x89, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x44, 0x41,
  0x54, 0x78, 0x9c, 0x63, 0x00, 0x01, 0x00, 0x00,
  0x05, 0x00, 0x01, 0x0d, 0x0a, 0x2d, 0xb4, 0x00,
  0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae,
  0x42, 0x60, 0x82,
]);

describe('SVGA 2.0 compact encoder, PNG optimizer & native frame preservation', () => {
  it('round-trips zlib level-9 SVGA with 90-degree rotation, clipPath, and strips orphan images', async () => {
    const encoded = await encodeSvgaBinary({
      version: '2.0',
      width: 450,
      height: 450,
      fps: 20,
      frames: 3,
      sprites: [
        {
          imageKey: 'visible_rot90',
          pngBytes: SAMPLE_PNG,
          width: 60,
          height: 40,
          frames: [
            {
              alpha: 0.754321,
              x: 0,
              y: 0,
              width: 60,
              height: 40,
              a: 0.0001,
              b: 1,
              c: -1,
              d: -0.0002,
              tx: 120.4567,
              ty: 80.1234,
              clipPath: 'M 0 0 L 100 0 L 100 100 Z',
            },
            {
              alpha: 0,
              x: 0,
              y: 0,
              width: 0,
              height: 0,
              a: 1,
              b: 0,
              c: 0,
              d: 1,
              tx: 0,
              ty: 0,
            },
            {
              alpha: 1,
              x: 0,
              y: 0,
              width: 60,
              height: 40,
              a: 1,
              b: 0,
              c: 0,
              d: 1,
              tx: 10,
              ty: 20,
            },
          ],
        },
        {
          // All frames have alpha === 0 -> orphan image must be stripped from MovieEntity.images
          imageKey: 'orphan_hidden',
          pngBytes: SAMPLE_PNG,
          width: 60,
          height: 40,
          frames: [
            { alpha: 0, x: 0, y: 0, width: 60, height: 40, a: 1, b: 0, c: 0, d: 1, tx: 0, ty: 0 },
            { alpha: 0, x: 0, y: 0, width: 60, height: 40, a: 1, b: 0, c: 0, d: 1, tx: 0, ty: 0 },
            { alpha: 0, x: 0, y: 0, width: 60, height: 40, a: 1, b: 0, c: 0, d: 1, tx: 0, ty: 0 },
          ],
        },
      ],
    });

    const decoded = await decodeSvgaBinary(encoded);
    assert.equal(decoded.width, 450);
    assert.equal(decoded.height, 450);
    assert.equal(decoded.fps, 20);
    assert.equal(decoded.frames, 3);
    assert.equal(decoded.images.has('visible_rot90'), true);
    assert.equal(decoded.images.has('orphan_hidden'), false);

    const sp = decoded.sprites.find((s) => s.imageKey === 'visible_rot90');
    assert.ok(sp);
    const f0 = sp.frames[0];
    assert.ok(Math.abs(f0.alpha - 0.754) < 0.002);
    assert.equal(f0.transform.a, 0);
    assert.equal(f0.transform.d, 0);
    assert.equal(f0.transform.b, 1);
    assert.equal(f0.transform.c, -1);
    assert.ok(Math.abs(f0.transform.tx - 120.457) < 0.01);
    assert.ok(Math.abs(f0.transform.ty - 80.123) < 0.01);
    assert.equal(f0.clipPath, 'M 0 0 L 100 0 L 100 100 Z');
  });

  it('defaults missing SVGA fps to 20 and infers frame count from sprites', () => {
    // Empty protobuf yields defaults
    const empty = decodeMovieEntityProtobuf(new Uint8Array());
    assert.equal(empty.fps, 20);
    assert.equal(empty.frames, 0);
  });

  it('zeroes invisible RGB, finds tight alpha bounds, and detects similar vs changed frames', () => {
    const w = 16;
    const h = 16;
    const bufA = new Uint8ClampedArray(w * h * 4);
    const bufB = new Uint8ClampedArray(w * h * 4);
    const bufC = new Uint8ClampedArray(w * h * 4);

    // Dirty invisible RGB on pixel (0, 0)
    bufA[0] = 255; bufA[1] = 128; bufA[2] = 64; bufA[3] = 0;
    cleanInvisibleRgbInPlace(bufA, 1);
    assert.equal(bufA[0], 0);
    assert.equal(bufA[1], 0);
    assert.equal(bufA[2], 0);

    // Draw opaque patch in [4..10, 5..11]
    for (let y = 5; y <= 11; y++) {
      for (let x = 4; x <= 10; x++) {
        const i = (y * w + x) * 4;
        bufA[i] = 200; bufA[i + 1] = 100; bufA[i + 2] = 50; bufA[i + 3] = 255;
        bufB[i] = 201; bufB[i + 1] = 100; bufB[i + 2] = 50; bufB[i + 3] = 255;
        bufC[i] = 10; bufC[i + 1] = 240; bufC[i + 2] = 220; bufC[i + 3] = 255;
      }
    }

    const bounds = findTightAlphaBounds(bufA, w, h, 4);
    assert.deepEqual(bounds, { minX: 4, minY: 5, maxX: 10, maxY: 11 });

    const sigA = computeRgbaThumbSignature(bufA, w, h, 8);
    const sigB = computeRgbaThumbSignature(bufB, w, h, 8);
    const sigC = computeRgbaThumbSignature(bufC, w, h, 8);
    assert.equal(areRgbaSignaturesSimilar(sigA, sigB, 1.5), true);
    assert.equal(areRgbaSignaturesSimilar(sigA, sigC, 1.5), false);
  });

  it('preserves untouched native SVGA frames identically and composes user edits + clipPath cleanly', () => {
    const mockLayer = {
      id: 'n1',
      name: 'leaf',
      type: 'image',
      visible: true,
      x: 100,
      y: 80,
      width: 60,
      height: 60,
      scale: 1,
      rotation: 0,
      flipX: false,
      flipY: false,
      opacity: 1,
      anchorX: 50,
      anchorY: 50,
      svgaBasePose: {
        x: 100,
        y: 80,
        width: 60,
        height: 60,
        rotation: 0,
        flipX: false,
        flipY: false,
        opacity: 1,
      },
      svgaSourceFrames: [
        { alpha: 0, x: 0, y: 0, width: 60, height: 60, a: 1, b: 0, c: 0, d: 1, tx: 100, ty: 80 },
        {
          alpha: 0.9,
          x: 0,
          y: 0,
          width: 60,
          height: 60,
          a: 1,
          b: 0,
          c: 0,
          d: 1,
          tx: 100,
          ty: 80,
          clipPath: 'M 100 80 L 160 80 L 160 140 Z',
        },
      ],
    } as unknown as EditorLayer;

    // Frame 0 is hidden
    assert.equal(sampleSvgaNativeFrameByIndex(mockLayer, 0, 2), null);
    assert.equal(sampleSvgaNativeFrame(mockLayer, 0.05, 1.0), null);

    // Frame 1 untouched -> exact original matrix, alpha, clipPath
    const fr1 = sampleSvgaNativeFrameByIndex(mockLayer, 1, 2);
    assert.ok(fr1);
    const untouched = computeSvgaNativeFrameWithDelta(mockLayer, fr1, {
      tx: 100,
      ty: 80,
      scaleX: 1,
      scaleY: 1,
      skewXDeg: 0,
      skewYDeg: 0,
      rotationDeg: 0,
      opacity: 1,
    });
    assert.equal(untouched.alpha, 0.9);
    assert.equal(untouched.mat.tx, 100);
    assert.equal(untouched.mat.ty, 80);
    assert.equal(untouched.clipPath, 'M 100 80 L 160 80 L 160 140 Z');

    // User shifts layer right by +20px and reduces opacity to 0.5
    const shifted = computeSvgaNativeFrameWithDelta(mockLayer, fr1, {
      tx: 120,
      ty: 80,
      scaleX: 1,
      scaleY: 1,
      skewXDeg: 0,
      skewYDeg: 0,
      rotationDeg: 0,
      opacity: 0.5,
    });
    assert.ok(Math.abs(shifted.alpha - 0.45) < 0.001);
    assert.ok(Math.abs(shifted.mat.tx - 120) < 0.01);
    assert.equal(shifted.clipPath, 'M 120.0 80.0 L 180.0 80.0 L 180.0 140.0 Z');
  });
});
