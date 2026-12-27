import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildQualityOptionsFromYtdlpJson,
  buildSafeOutputFileName,
  extractFirstHttpUrlFromText,
  formatDownloaderBytes,
  formatDownloaderDuration,
  isBlockedPrivateHostname,
  isPrivateOrReservedIp,
  isSafeHttpMediaUrl,
  parseYtdlpProgressLine,
  sanitizeDownloaderUrlForDisplay,
} from './videoDownloaderUtils.ts';

test('isSafeHttpMediaUrl allows public http/https URLs and blocks private, local, and unsafe schemes', () => {
  assert.equal(isSafeHttpMediaUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ'), true);
  assert.equal(isSafeHttpMediaUrl('https://www.tiktok.com/@user/video/123456'), true);
  assert.equal(isSafeHttpMediaUrl('http://example.com/clip.mp4'), true);

  // Blocked schemes & injection patterns
  assert.equal(isSafeHttpMediaUrl('file:///etc/passwd'), false);
  assert.equal(isSafeHttpMediaUrl('javascript:alert(1)'), false);
  assert.equal(isSafeHttpMediaUrl('--exec=rm -rf /'), false);
  assert.equal(isSafeHttpMediaUrl('https://user:pass@example.com/video.mp4'), false);

  // Blocked loopback, private LAN, and cloud metadata endpoints
  assert.equal(isSafeHttpMediaUrl('http://localhost:3000/api/health'), false);
  assert.equal(isSafeHttpMediaUrl('http://127.0.0.1:8080/video.mp4'), false);
  assert.equal(isSafeHttpMediaUrl('http://169.254.169.254/latest/meta-data/'), false);
  assert.equal(isSafeHttpMediaUrl('http://10.0.0.5/internal.mp4'), false);
  assert.equal(isSafeHttpMediaUrl('http://192.168.1.10/cam.mp4'), false);
  assert.equal(isSafeHttpMediaUrl('http://172.16.0.12/stream.mp4'), false);
  assert.equal(isSafeHttpMediaUrl('http://[::1]:3000/'), false);

  assert.equal(isBlockedPrivateHostname('metadata.google.internal'), true);
  assert.equal(isPrivateOrReservedIp('::ffff:127.0.0.1'), true);
  assert.equal(isPrivateOrReservedIp('8.8.8.8'), false);
});

test('extractFirstHttpUrlFromText extracts clean URLs from pasted share captions, Arabic RTL marks, and redirect wrappers', () => {
  assert.equal(
    extractFirstHttpUrlFromText('شاهد هذا الفيديو الرائع: https://www.pinterest.com/pin/619526492536073837/!'),
    'https://www.pinterest.com/pin/619526492536073837/'
  );
  assert.equal(
    extractFirstHttpUrlFromText('Check out (https://vt.tiktok.com/ZSN12345/).'),
    'https://vt.tiktok.com/ZSN12345/'
  );
  assert.equal(
    extractFirstHttpUrlFromText('https://www.tiktok.com/@user/video/123456\u200F'),
    'https://www.tiktok.com/@user/video/123456'
  );
  assert.equal(
    extractFirstHttpUrlFromText(
      'https://l.facebook.com/l.php?u=https%3A%2F%2Fwww.tiktok.com%2F%40user%2Fvideo%2F999'
    ),
    'https://www.tiktok.com/@user/video/999'
  );
  assert.equal(
    extractFirstHttpUrlFromText('https://www.youtube.com/watch?v=abc123XYZ'),
    'https://www.youtube.com/watch?v=abc123XYZ'
  );
});

test('sanitizeDownloaderUrlForDisplay strips unsafe schemes', () => {
  assert.equal(sanitizeDownloaderUrlForDisplay('https://cdn.example.com/thumb.jpg'), 'https://cdn.example.com/thumb.jpg');
  assert.equal(sanitizeDownloaderUrlForDisplay('javascript:alert(1)'), '');
  assert.equal(sanitizeDownloaderUrlForDisplay('data:text/html,<script>alert(1)</script>'), '');
});

test('parseYtdlpProgressLine parses download percentage, speed, ETA, and merge stage', () => {
  const dl = parseYtdlpProgressLine('[download]  42.7% of ~ 58.20MiB at  4.12MiB/s ETA 00:08');
  assert.ok(dl);
  assert.equal(dl.percent, 42.7);
  assert.equal(dl.speedText, '4.12MiB/s');
  assert.equal(dl.etaText, '00:08');

  const merge = parseYtdlpProgressLine('[Merger] Merging formats into "output.mp4"');
  assert.ok(merge);
  assert.equal(merge.merging, true);
  assert.equal(merge.percent, 99);

  assert.equal(parseYtdlpProgressLine('[info] Extracting URL'), null);
});

test('buildQualityOptionsFromYtdlpJson extracts sorted quality tiers cleanly', () => {
  const opts = buildQualityOptionsFromYtdlpJson(
    {
      formats: [
        { vcodec: 'avc1', acodec: 'none', height: 1080, fps: 60, filesize: 45_000_000 },
        { vcodec: 'avc1', acodec: 'mp4a', height: 720, fps: 30, filesize: 18_000_000 },
        { vcodec: 'vp9', acodec: 'none', height: 2160, fps: 60, filesize: 120_000_000 },
        { vcodec: 'none', acodec: 'mp4a', height: 0, filesize: 3_000_000 },
      ],
    },
    true
  );

  assert.equal(opts[0].id, 'best');
  assert.equal(opts[1].height, 2160);
  assert.ok(opts[1].label.includes('4K'));
  assert.equal(opts[2].height, 1080);
  assert.ok(opts[2].label.includes('Full HD'));
  assert.equal(opts[3].height, 720);
});

test('buildSafeOutputFileName, formatDownloaderDuration, and formatDownloaderBytes sanitize and format cleanly', () => {
  assert.equal(buildSafeOutputFileName('My:Video/Name*Test?', 'mp4'), 'My Video Name Test.mp4');
  assert.equal(buildSafeOutputFileName('#اكسبلور #100%', 'mp4'), 'اكسبلور 100.mp4');
  assert.equal(formatDownloaderDuration(125), '2:05');
  assert.equal(formatDownloaderDuration(3665), '1:01:05');
  assert.equal(formatDownloaderBytes(5 * 1024 * 1024), '5.00 MB');
});
