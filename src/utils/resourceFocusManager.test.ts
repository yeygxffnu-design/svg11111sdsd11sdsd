import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { computeNextMountedViews } from './resourceFocusManager.ts';

describe('resourceFocusManager.computeNextMountedViews', () => {
  it('evicts idle background views that have no active jobs and no loaded work', () => {
    const res = computeNextMountedViews({
      currentMounted: ['home', 'convert', 'genius', 'svga-studio-pro', 'gift-finder'],
      activeView: 'gold-designer',
      statesByView: {
        genius: { viewId: 'genius', activeJobs: 0, hasLoadedWork: false, lastActiveAt: 100 },
        'svga-studio-pro': {
          viewId: 'svga-studio-pro',
          activeJobs: 0,
          hasLoadedWork: false,
          lastActiveAt: 200,
        },
        'gift-finder': {
          viewId: 'gift-finder',
          activeJobs: 0,
          hasLoadedWork: false,
          lastActiveAt: 300,
        },
      },
    });

    assert.equal(res.nextMounted.has('home'), true);
    assert.equal(res.nextMounted.has('convert'), true);
    assert.equal(res.nextMounted.has('gold-designer'), true);
    assert.deepEqual([...res.evictedViews].sort(), ['genius', 'gift-finder', 'svga-studio-pro']);
  });

  it('never evicts views with active exports/downloads even above cache limit', () => {
    const res = computeNextMountedViews({
      currentMounted: [
        'home',
        'convert',
        'gifts',
        'batch-convert',
        'video-downloader',
        'video-links',
        'gift-image',
      ],
      activeView: 'editor',
      maxBackgroundLoadedViews: 1,
      statesByView: {
        gifts: { viewId: 'gifts', activeJobs: 1, hasLoadedWork: true, lastActiveAt: 10 },
        'batch-convert': {
          viewId: 'batch-convert',
          activeJobs: 2,
          hasLoadedWork: true,
          lastActiveAt: 20,
        },
        'video-downloader': {
          viewId: 'video-downloader',
          activeJobs: 1,
          hasLoadedWork: false,
          lastActiveAt: 30,
        },
        'video-links': {
          viewId: 'video-links',
          activeJobs: 0,
          hasLoadedWork: true,
          lastActiveAt: 500,
        },
        'gift-image': {
          viewId: 'gift-image',
          activeJobs: 0,
          hasLoadedWork: true,
          lastActiveAt: 200,
        },
      },
    });

    assert.equal(res.nextMounted.has('gifts'), true);
    assert.equal(res.nextMounted.has('batch-convert'), true);
    assert.equal(res.nextMounted.has('video-downloader'), true);
    // Most recent idle loaded view ('video-links', lastActiveAt=500) is kept; older 'gift-image' evicted
    assert.equal(res.nextMounted.has('video-links'), true);
    assert.equal(res.nextMounted.has('gift-image'), false);
    assert.deepEqual(res.evictedViews, ['gift-image']);
  });

  it('respects extraProtectedViews such as AE modal or bgExport', () => {
    const res = computeNextMountedViews({
      currentMounted: ['home', 'convert', 'editor', 'gifts', 'genius'],
      activeView: 'convert',
      extraProtectedViews: ['editor', 'gifts'],
      statesByView: {
        editor: { viewId: 'editor', activeJobs: 0, hasLoadedWork: false, lastActiveAt: 10 },
        gifts: { viewId: 'gifts', activeJobs: 0, hasLoadedWork: false, lastActiveAt: 20 },
        genius: { viewId: 'genius', activeJobs: 0, hasLoadedWork: false, lastActiveAt: 30 },
      },
    });

    assert.equal(res.nextMounted.has('editor'), true);
    assert.equal(res.nextMounted.has('gifts'), true);
    assert.equal(res.nextMounted.has('genius'), false);
    assert.deepEqual(res.evictedViews, ['genius']);
  });
});
