import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { SessionStickyTracker } from './stickySettings';

describe('SessionStickyTracker (Right Panel Settings Persistence Per Session)', () => {
  it('allows untouched fields to initialize on the first file (including async VAP pass), then locks all fields for subsequent files', () => {
    const tracker = new SessionStickyTracker();
    const file1 = { name: 'gift1.vap', size: 1000 };
    const file2 = { name: 'gift2.svga', size: 2000 };

    tracker.beginFileLoad(file1);
    assert.equal(tracker.shouldAutoPopulate('w', file1), true);
    assert.equal(tracker.shouldAutoPopulate('h', file1), true);
    assert.equal(tracker.shouldAutoPopulate('fps', file1), true);
    assert.equal(tracker.shouldAutoPopulate('zoom', file1), true);

    // Async vapDetect second pass on the SAME file1 still allowed if untouched
    assert.equal(tracker.shouldAutoPopulate('w', file1), true);
    assert.equal(tracker.shouldAutoPopulate('lay', file1), true);

    // Uploading file2 locks all settings across the entire right panel
    tracker.beginFileLoad(file2);
    assert.equal(tracker.isLockedForSubsequentFiles(), true);
    assert.equal(tracker.shouldAutoPopulate('w', file2), false);
    assert.equal(tracker.shouldAutoPopulate('h', file2), false);
    assert.equal(tracker.shouldAutoPopulate('fps', file2), false);
    assert.equal(tracker.shouldAutoPopulate('fit', file2), false);
    assert.equal(tracker.shouldAutoPopulate('scale', file2), false);
    assert.equal(tracker.shouldAutoPopulate('trim', file2), false);
    assert.equal(tracker.shouldAutoPopulate('trimStart', file2), false);
    assert.equal(tracker.shouldAutoPopulate('trimEnd', file2), false);
    assert.equal(tracker.shouldAutoPopulate('mirror', file2), false);
    assert.equal(tracker.shouldAutoPopulate('lay', file2), false);
    assert.equal(tracker.shouldAutoPopulate('fmt', file2), false);
    assert.equal(tracker.shouldAutoPopulate('qual', file2), false);
    assert.equal(tracker.shouldAutoPopulate('zoom', file2), false);
  });

  it('protects any manually edited fields even before the first file is uploaded', () => {
    const tracker = new SessionStickyTracker();
    const file1 = { name: 'gift1.mp4', size: 1500 };

    // User sets custom dimensions and format before uploading file1
    tracker.markUserEdited('w');
    tracker.markUserEdited('h');
    tracker.markUserEdited('fmt');
    tracker.markUserEdited('qual');
    tracker.markUserEdited('zoom');

    tracker.beginFileLoad(file1);
    assert.equal(tracker.shouldAutoPopulate('w', file1), false);
    assert.equal(tracker.shouldAutoPopulate('h', file1), false);
    assert.equal(tracker.shouldAutoPopulate('fmt', file1), false);
    assert.equal(tracker.shouldAutoPopulate('qual', file1), false);
    assert.equal(tracker.shouldAutoPopulate('zoom', file1), false);

    // Unedited fps on file1 can still populate once
    assert.equal(tracker.shouldAutoPopulate('fps', file1), true);
  });

  it('does not treat programmatic DOM updates as manual user edits', () => {
    const tracker = new SessionStickyTracker();
    const file1 = { name: 'gift1.svga', size: 500 };

    tracker.beginFileLoad(file1);
    tracker.runProgrammatic(() => {
      tracker.markUserEdited('w');
      tracker.markUserEdited('lay');
    });

    assert.equal(tracker.hasUserEdited('w'), false);
    assert.equal(tracker.hasUserEdited('lay'), false);
    assert.equal(tracker.shouldAutoPopulate('w', file1), true);
  });
});
