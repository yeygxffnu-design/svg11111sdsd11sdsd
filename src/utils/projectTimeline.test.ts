import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  mapTimelineFrameToSource,
  resampleSvgaMovieForTimeline,
  resolveTimelineTimingPlan,
} from './projectTimeline';

describe('projectTimeline utilities', () => {
  it('extends a static 1-frame PNG immediately when projectDurationSec is set to 5s', () => {
    const plan = resolveTimelineTimingPlan({
      naturalFrames: 1,
      naturalFps: 15,
      naturalDurationSec: 1 / 15,
      isStaticSource: true,
      targetFps: 15,
      trimEnabled: false,
      trimStartSec: 0,
      trimEndSec: 0.07,
      projectDurationSec: 5,
      activeControl: 'duration',
    });

    assert.equal(plan.fps, 15);
    assert.equal(plan.durationSec, 5);
    assert.equal(plan.totalFrames, 75);
    assert.equal(plan.isStaticSource, true);
    assert.equal(plan.isExtendedBeyondNatural, true);
    assert.equal(plan.isTrimmedOrModified, true);
  });

  it('extends a static 1-frame PNG when trim checkbox is enabled and trimEndSec is 5s (0 -> 5)', () => {
    const plan = resolveTimelineTimingPlan({
      naturalFrames: 1,
      naturalFps: 15,
      naturalDurationSec: 1 / 15,
      isStaticSource: true,
      targetFps: 15,
      trimEnabled: true,
      trimStartSec: 0,
      trimEndSec: 5,
      projectDurationSec: null,
      activeControl: 'trim',
    });

    assert.equal(plan.startSec, 0);
    assert.equal(plan.endSec, 5);
    assert.equal(plan.durationSec, 5);
    assert.equal(plan.totalFrames, 75);
    assert.equal(plan.isExtendedBeyondNatural, true);
    assert.equal(plan.isTrimmedOrModified, true);
  });

  it('keeps untouched static image at 1 frame', () => {
    const plan = resolveTimelineTimingPlan({
      naturalFrames: 1,
      naturalFps: 15,
      naturalDurationSec: 1 / 15,
      isStaticSource: true,
      targetFps: 15,
      trimEnabled: false,
      trimStartSec: 0,
      trimEndSec: 0.07,
      projectDurationSec: null,
      activeControl: 'init',
    });

    assert.equal(plan.totalFrames, 1);
    assert.equal(plan.isTrimmedOrModified, false);
  });

  it('supports trimming a multi-frame SVGA from 0.5s to 1.5s at 20 FPS', () => {
    const plan = resolveTimelineTimingPlan({
      naturalFrames: 40,
      naturalFps: 20,
      naturalDurationSec: 2,
      isStaticSource: false,
      targetFps: 20,
      trimEnabled: true,
      trimStartSec: 0.5,
      trimEndSec: 1.5,
      projectDurationSec: 2,
      activeControl: 'trim',
    });

    assert.equal(plan.startSec, 0.5);
    assert.equal(plan.endSec, 1.5);
    assert.equal(plan.durationSec, 1);
    assert.equal(plan.totalFrames, 20);
    assert.equal(plan.isExtendedBeyondNatural, false);
  });

  it('maps extended timeline frames smoothly across static and looping animated sources', () => {
    const staticMap = mapTimelineFrameToSource(55, 15, 0, 1, 15, 1 / 15);
    assert.deepEqual(staticMap, { sourceFrameIdx: 0, sourceTimeSec: 0 });

    // 2s animation @ 20fps (40 frames) extended to 5s (frame 45 => 2.25s => wrapped to 0.25s => frame 5)
    const animMap = mapTimelineFrameToSource(45, 20, 0, 40, 20, 2);
    assert.equal(animMap.sourceFrameIdx, 5);
    assert.ok(Math.abs(animMap.sourceTimeSec - 0.25) < 0.001);
  });

  it('resamples SVGA movie frames cleanly when extending or trimming', () => {
    const movie = {
      w: 300,
      h: 300,
      fps: 20,
      n: 4,
      sp: [
        {
          key: 'hero',
          fr: [{ a: 1, x: 0 }, { a: 1, x: 1 }, { a: 1, x: 2 }, { a: 1, x: 3 }],
        },
      ],
    };
    const extended = resampleSvgaMovieForTimeline(movie, 0, 10, 20);
    assert.equal(extended.n, 10);
    assert.equal(extended.fps, 20);
    assert.deepEqual(
      extended.sp[0].fr.map((f: any) => f.x),
      [0, 1, 2, 3, 0, 1, 2, 3, 0, 1]
    );
  });

  it('preserves exact duration and flags isFpsOnlyChange when changing FPS on a 10.013s video', () => {
    const down = resolveTimelineTimingPlan({
      naturalFrames: 300,
      naturalFps: 30,
      naturalDurationSec: 10.013,
      isStaticSource: false,
      targetFps: 15,
      trimEnabled: false,
      trimStartSec: 0,
      trimEndSec: 10.01,
      projectDurationSec: 10.01,
      activeControl: 'fps',
    });
    assert.equal(down.fps, 15);
    assert.equal(down.durationSec, 10.013);
    assert.equal(down.totalFrames, 150);
    assert.equal(down.isFpsOnlyChange, true);

    const up = resolveTimelineTimingPlan({
      naturalFrames: 300,
      naturalFps: 30,
      naturalDurationSec: 10.013,
      isStaticSource: false,
      targetFps: 60,
      trimEnabled: false,
      trimStartSec: 0,
      trimEndSec: 10.01,
      projectDurationSec: 10.01,
      activeControl: 'fps',
    });
    assert.equal(up.fps, 60);
    assert.equal(up.durationSec, 10.013);
    assert.equal(up.totalFrames, 601);
    assert.equal(up.isFpsOnlyChange, true);
  });
});
