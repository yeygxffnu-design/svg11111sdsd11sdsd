import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_LAYER_TRANSFORM,
  INITIAL_PROJECT_COMPOSER_STATE,
  computeLayerDrawGeometry,
  computeMatchedReplacementTransform,
  rescaleComposerStateForPrimarySwap,
} from '../projectComposer';

describe('projectComposer replacement dimension matching', () => {
  it('matches the replaced layer bounding dimensions when swapping an image for a high-res video', () => {
    const baseW = 750;
    const baseH = 1334;
    const matched = computeMatchedReplacementTransform({
      oldSourceW: 300,
      oldSourceH: 300,
      oldFitMode: 'original',
      oldTransform: {
        ...DEFAULT_LAYER_TRANSFORM,
        offsetX: 110,
        offsetY: -220,
        scale: 100,
        rotation: 15,
        opacity: 85,
        motionWaypoints: [
          { frame: 0, offsetX: 110, offsetY: -220, scale: 100, rotation: 15, opacity: 85 },
          { frame: 20, offsetX: 140, offsetY: -180, scale: 150, rotation: 30, opacity: 100 },
        ],
      },
      newSourceW: 1080,
      newSourceH: 1920,
      baseW,
      baseH,
    });

    assert.equal(matched.fitMode, 'contain');
    assert.equal(matched.transform.offsetX, 110);
    assert.equal(matched.transform.offsetY, -220);
    assert.equal(matched.transform.rotation, 15);
    assert.equal(matched.transform.opacity, 85);

    const geom = computeLayerDrawGeometry(
      1080,
      1920,
      baseW,
      baseH,
      baseW,
      baseH,
      matched.fitMode,
      matched.transform
    );
    assert.ok(geom.drawWidth <= 302 && geom.drawHeight <= 302);
    assert.ok(Math.abs(geom.drawHeight - 300) < 3, `expected ~300px height, got ${geom.drawHeight}`);
    assert.ok(
      matched.transform.motionWaypoints &&
        matched.transform.motionWaypoints[1].scale > matched.transform.motionWaypoints[0].scale
    );
  });

  it('places a video or animated replacement into an embedded piece bounding box at tiny scales without clamping at 5%', () => {
    const baseW = 1000;
    const baseH = 1000;
    const matched = computeMatchedReplacementTransform({
      newSourceW: 1920,
      newSourceH: 1080,
      baseW,
      baseH,
      targetBoxOverride: {
        centerX: 220,
        centerY: 780,
        width: 40,
        height: 40,
      },
    });

    assert.equal(matched.fitMode, 'contain');
    assert.equal(matched.transform.offsetX, 220 - 500);
    assert.equal(matched.transform.offsetY, 780 - 500);
    assert.ok(matched.transform.scale < 5, `expected scale < 5%, got ${matched.transform.scale}`);

    const geom = computeLayerDrawGeometry(
      1920,
      1080,
      baseW,
      baseH,
      baseW,
      baseH,
      matched.fitMode,
      matched.transform
    );
    assert.ok(Math.abs(geom.drawWidth - 40) < 1.5, `expected ~40px width, got ${geom.drawWidth}`);
    assert.equal(geom.centerX, 220);
    assert.equal(geom.centerY, 780);
  });

  it('preserves exact rendered overlay position and size when swapping the primary source dimensions', () => {
    const prevBaseW = 750;
    const prevBaseH = 1334;
    const newBaseW = 1080;
    const newBaseH = 1920;
    const targetW = 750;
    const targetH = 1334;

    const initial = {
      ...INITIAL_PROJECT_COMPOSER_STATE,
      overlays: [
        {
          id: 'ov_1',
          name: 'badge.png',
          format: 'PNG',
          width: 240,
          height: 240,
          fps: 24,
          frames: 1,
          duration: 1,
          zOrder: 'above' as const,
          fitMode: 'original' as const,
          alphaMode: 'auto' as const,
          transform: {
            ...DEFAULT_LAYER_TRANSFORM,
            offsetX: 150,
            offsetY: -300,
            scale: 100,
          },
        },
      ],
    };

    const beforeGeom = computeLayerDrawGeometry(
      240,
      240,
      prevBaseW,
      prevBaseH,
      targetW,
      targetH,
      initial.overlays[0].fitMode,
      initial.overlays[0].transform
    );

    const rescaled = rescaleComposerStateForPrimarySwap({
      composerState: initial,
      prevBaseW,
      prevBaseH,
      newBaseW,
      newBaseH,
      targetW,
      targetH,
    });

    const afterGeom = computeLayerDrawGeometry(
      240,
      240,
      newBaseW,
      newBaseH,
      targetW,
      targetH,
      rescaled.overlays[0].fitMode,
      rescaled.overlays[0].transform
    );

    assert.ok(Math.abs(afterGeom.centerX - beforeGeom.centerX) < 2);
    assert.ok(Math.abs(afterGeom.centerY - beforeGeom.centerY) < 2);
    assert.ok(Math.abs(afterGeom.drawWidth - beforeGeom.drawWidth) < 2);
    assert.ok(Math.abs(afterGeom.drawHeight - beforeGeom.drawHeight) < 2);
  });
});
