import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clearSelectiveCacheStorageKeys,
  countSelectiveCacheStorageKeys,
  formatCacheByteSize,
  isCacheLocalStorageKey,
} from './desktopCacheManager.ts';

test('formatCacheByteSize formats bytes cleanly across B, KB, MB, and GB', () => {
  assert.equal(formatCacheByteSize(0), '0 B');
  assert.equal(formatCacheByteSize(512), '512 B');
  assert.equal(formatCacheByteSize(2048), '2.0 KB');
  assert.equal(formatCacheByteSize(5 * 1024 * 1024), '5.00 MB');
  assert.equal(formatCacheByteSize(2 * 1024 * 1024 * 1024), '2.00 GB');
});

test('isCacheLocalStorageKey matches ONLY disposable cache keys and protects user/account/gallery keys', () => {
  assert.equal(isCacheLocalStorageKey('mt_th_cache_v1'), true);
  assert.equal(isCacheLocalStorageKey('mt_cache_thumbs_1'), true);
  assert.equal(isCacheLocalStorageKey('motiontools_cache_assets'), true);

  // Critical user/app data must NEVER match
  assert.equal(isCacheLocalStorageKey('motiontools_platform_state_v2'), false);
  assert.equal(isCacheLocalStorageKey('motiontools_permanent_branding_v1'), false);
  assert.equal(isCacheLocalStorageKey('motiontools_client_network_id_v1'), false);
  assert.equal(isCacheLocalStorageKey('mt_catbox_userhash_v1'), false);
  assert.equal(isCacheLocalStorageKey('mt_gallery_box_main'), false);
  assert.equal(isCacheLocalStorageKey('mt_vl_host_mode_v2'), false);
  assert.equal(isCacheLocalStorageKey('mt_windows_build_draft_v1'), false);
});

test('clearSelectiveCacheStorageKeys deletes ONLY cache entries and preserves protected data', () => {
  const map = new Map<string, string>([
    ['mt_th_cache_v1', '{"v1":"data:image/jpeg;base64,123"}'],
    ['mt_cache_preview_42', 'cached-blob'],
    ['motiontools_cache_svga', 'cached-svga'],
    ['motiontools_platform_state_v2', '{"users":[{"id":"admin"}]}'],
    ['mt_catbox_userhash_v1', 'secret_user_hash'],
    ['mt_gallery_box_main', '{"videos":[{"id":"g1"}]}'],
  ]);

  const fakeStorage = {
    get length() {
      return map.size;
    },
    key(idx: number) {
      return Array.from(map.keys())[idx] ?? null;
    },
    getItem(k: string) {
      return map.get(k) ?? null;
    },
    removeItem(k: string) {
      map.delete(k);
    },
  };

  const before = countSelectiveCacheStorageKeys(fakeStorage);
  assert.equal(before.count, 3);
  assert.ok(before.bytes > 0);

  const removedCount = clearSelectiveCacheStorageKeys(fakeStorage);
  assert.equal(removedCount, 3);

  assert.equal(map.has('mt_th_cache_v1'), false);
  assert.equal(map.has('mt_cache_preview_42'), false);
  assert.equal(map.has('motiontools_cache_svga'), false);

  // Protected user & gallery keys remain untouched
  assert.equal(map.get('motiontools_platform_state_v2'), '{"users":[{"id":"admin"}]}');
  assert.equal(map.get('mt_catbox_userhash_v1'), 'secret_user_hash');
  assert.equal(map.get('mt_gallery_box_main'), '{"videos":[{"id":"g1"}]}');
});

test('desktopCacheManager never matches or deletes Gift Finder isolated storage/token keys', () => {
  assert.equal(isCacheLocalStorageKey('svga520_local_gift_finder_v2'), false);
  assert.equal(isCacheLocalStorageKey('svga520_local_agent_token_v1'), false);

  const map = new Map<string, string>([
    ['mt_th_cache_v1', 'cached-thumb'],
    ['svga520_local_gift_finder_v2', 'gift-finder-db-ref'],
    ['svga520_local_agent_token_v1', 'agent-token-123'],
  ]);

  const fakeStorage = {
    get length() {
      return map.size;
    },
    key(idx: number) {
      return Array.from(map.keys())[idx] ?? null;
    },
    getItem(k: string) {
      return map.get(k) ?? null;
    },
    removeItem(k: string) {
      map.delete(k);
    },
  };

  const removed = clearSelectiveCacheStorageKeys(fakeStorage);
  assert.equal(removed, 1);
  assert.equal(map.has('mt_th_cache_v1'), false);
  assert.equal(map.get('svga520_local_gift_finder_v2'), 'gift-finder-db-ref');
  assert.equal(map.get('svga520_local_agent_token_v1'), 'agent-token-123');
});

test('cacheUploadedMotionFile persists uploaded files for quick reopen until explicitly removed', async () => {
  const {
    cacheUploadedMotionFile,
    listCachedUploadedMotionFiles,
    restoreCachedUploadedMotionFile,
    removeCachedUploadedMotionFile,
  } = await import('./desktopCacheManager.ts');

  const sampleBytes = new Uint8Array([0x53, 0x56, 0x47, 0x41, 1, 2, 3, 4]);
  const sampleFile = new File([sampleBytes], 'vip_gift.svga', {
    type: 'application/octet-stream',
    lastModified: 1700000000000,
  });

  const meta = await cacheUploadedMotionFile(sampleFile);
  assert.ok(meta);
  assert.equal(meta.name, 'vip_gift.svga');
  assert.equal(meta.format, 'SVGA');
  assert.equal(meta.size, sampleBytes.byteLength);

  const list = await listCachedUploadedMotionFiles();
  assert.ok(list.some((item) => item.id === meta.id && item.name === 'vip_gift.svga'));

  const restored = await restoreCachedUploadedMotionFile(meta.id);
  assert.ok(restored);
  assert.equal(restored.name, 'vip_gift.svga');
  assert.equal(restored.size, sampleBytes.byteLength);

  await removeCachedUploadedMotionFile(meta.id);
  const afterRemove = await listCachedUploadedMotionFiles();
  assert.equal(afterRemove.some((item) => item.id === meta.id), false);
});


