import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeFrozenSnapshotBackdropStyle,
  isStageExportFrozen,
  resolvePreviewLoopStep,
} from './exportFreezeGuard.ts';

test('isStageExportFrozen detects any active export/freeze flag', () => {
  assert.equal(isStageExportFrozen(null), false);
  assert.equal(isStageExportFrozen({}), false);
  assert.equal(isStageExportFrozen({ __exportUiFrozen: true }), true);
  assert.equal(isStageExportFrozen({ __vapExportingFrames: true }), true);
  assert.equal(isStageExportFrozen({ __busy: 1 }), true);
  assert.equal(isStageExportFrozen({ __silentBatchMode: true }), true);
});

test('resolvePreviewLoopStep halts RAF and sleeps lazily while exporting or hidden', () => {
  assert.deepEqual(
    resolvePreviewLoopStep({
      convertVisible: true,
      documentHidden: false,
      frozen: true,
      paused: false,
    }),
    { shouldRender: false, useRaf: false, sleepMs: 350 }
  );

  assert.deepEqual(
    resolvePreviewLoopStep({
      convertVisible: false,
      documentHidden: false,
      frozen: false,
      paused: false,
    }),
    { shouldRender: false, useRaf: false, sleepMs: 350 }
  );

  assert.deepEqual(
    resolvePreviewLoopStep({
      convertVisible: true,
      documentHidden: true,
      frozen: false,
      paused: false,
    }),
    { shouldRender: false, useRaf: false, sleepMs: 350 }
  );
});

test('resolvePreviewLoopStep avoids 60fps RAF when paused and runs RAF when playing visibly', () => {
  assert.deepEqual(
    resolvePreviewLoopStep({
      convertVisible: true,
      documentHidden: false,
      frozen: false,
      paused: true,
    }),
    { shouldRender: true, useRaf: false, sleepMs: 160 }
  );

  assert.deepEqual(
    resolvePreviewLoopStep({
      convertVisible: true,
      documentHidden: false,
      frozen: false,
      paused: false,
    }),
    { shouldRender: true, useRaf: true, sleepMs: 0 }
  );
});

test('computeFrozenSnapshotBackdropStyle guarantees opaque backdrop for snapshot overlay', () => {
  const withBgImg = computeFrozenSnapshotBackdropStyle(
    { backgroundImage: 'url(data:image/png;base64,abc)', backgroundColor: 'transparent' },
    '#0c0d14'
  );
  assert.equal(withBgImg.backgroundColor, '#0c0d14');
  assert.equal(withBgImg.backgroundImage, 'url(data:image/png;base64,abc)');

  const withTransparentView = computeFrozenSnapshotBackdropStyle(
    { background: 'transparent', backgroundColor: 'rgba(0,0,0,0)' },
    'repeating-conic-gradient(#999 0 25%,#ccc 0 50%) 0 0/14px 14px'
  );
  assert.equal(
    withTransparentView.background,
    'repeating-conic-gradient(#999 0 25%,#ccc 0 50%) 0 0/14px 14px'
  );

  const withSolidView = computeFrozenSnapshotBackdropStyle(
    { background: '#111827' },
    '#0c0d14'
  );
  assert.equal(withSolidView.background, '#111827');
});
