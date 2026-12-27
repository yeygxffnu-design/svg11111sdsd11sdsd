import test from 'node:test';
import assert from 'node:assert/strict';
import {
  preserveMaskPlacementOnContentReplace,
  resolveMaskPlacementWithOverrides,
  resolveActiveMaskSlotDrawFrame,
  computePreservedBoundsImageDraw,
} from './maskReplacementPositioning';

test('preserveMaskPlacementOnContentReplace keeps dynamic placement unlocked when user has not moved/resized mask', () => {
  const ov = preserveMaskPlacementOnContentReplace(
    { z: 4, zLayer: 'abovePrimary' },
    { z: 4, zLayer: 'abovePrimary', defaultFrame: [10, 20, 120, 120], w: 120, h: 120 }
  );
  assert.equal(ov.zLayer, 'abovePrimary');
  assert.equal(ov.z, 4);
  assert.equal(ov.hasCustomFrame, undefined);
  assert.equal(ov.defaultFrame, undefined);
});

test('preserveMaskPlacementOnContentReplace retains user custom frame when explicitly moved/resized', () => {
  const ov = preserveMaskPlacementOnContentReplace(
    { z: 2, zLayer: 'behindPrimary', hasCustomFrame: true, defaultFrame: [40, 60, 150, 150] },
    { z: 1, zLayer: 'abovePrimary', defaultFrame: [10, 20, 120, 120], w: 120, h: 120 }
  );
  assert.equal(ov.hasCustomFrame, true);
  assert.deepEqual(ov.defaultFrame, [40, 60, 150, 150]);
  assert.equal(ov.zLayer, 'behindPrimary');
});

test('resolveMaskPlacementWithOverrides animates native dynamicFrames after photo replacement', () => {
  const ovAfterReplace = preserveMaskPlacementOnContentReplace(
    { z: 3, defaultFrame: [0, 0, 100, 100] },
    { z: 3, zLayer: 'abovePrimary', defaultFrame: [0, 0, 100, 100], w: 100, h: 100 }
  );

  const frame15 = resolveMaskPlacementWithOverrides({
    basePlacements: [
      {
        srcId: '1',
        z: 3,
        frame: [250, 310, 140, 140],
        mFrame: [10, 20, 140, 140],
        mt: 15,
      },
    ],
    overrides: { '1': ovAfterReplace },
  });

  assert.equal(frame15.length, 1);
  assert.deepEqual(frame15[0].frame, [250, 310, 140, 140]);
  assert.deepEqual(frame15[0].mFrame, [10, 20, 140, 140]);
  assert.equal(frame15[0].mt, 15);
});

test('resolveActiveMaskSlotDrawFrame selects matching dynamic placement frame for playback and export', () => {
  const slot = {
    srcId: 'avatar',
    w: 100,
    h: 100,
    mt: 0,
    defaultFrame: [10, 10, 100, 100] as [number, number, number, number],
    defaultMFrame: [0, 0, 100, 100] as [number, number, number, number],
  };

  const resolved = resolveActiveMaskSlotDrawFrame(slot, [
    {
      srcId: 'avatar',
      z: 2,
      frame: [180, 220, 130, 130],
      mFrame: [32, 44, 130, 130],
      mt: 90,
    },
  ]);

  assert.equal(resolved.visible, true);
  assert.deepEqual(resolved.frame, [180, 220, 130, 130]);
  assert.deepEqual(resolved.mFrame, [32, 44, 130, 130]);
  assert.equal(resolved.mt, 90);
});

test('computePreservedBoundsImageDraw centers aspect ratio inside exact target box', () => {
  const containRect = computePreservedBoundsImageDraw(400, 200, 200, 200, 'contain');
  assert.deepEqual(containRect, { dx: 0, dy: 50, dw: 200, dh: 100 });

  const coverRect = computePreservedBoundsImageDraw(400, 200, 200, 200, 'cover');
  assert.deepEqual(coverRect, { dx: -100, dy: 0, dw: 400, dh: 200 });

  const fillRect = computePreservedBoundsImageDraw(400, 200, 200, 200, 'fitXY');
  assert.deepEqual(fillRect, { dx: 0, dy: 0, dw: 200, dh: 200 });
});
