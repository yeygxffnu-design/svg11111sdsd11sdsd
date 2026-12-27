import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {
  CATBOX_MAX_UPLOAD_BYTES,
  MAX_VIDEO_LINK_BYTES,
  POMF_MAX_UPLOAD_BYTES,
  adaptGalleryLinksToOrigin,
  buildGalleryWhatsAppHref,
  clampCompressOptions,
  computeGalleryContentSignature,
  escapeHtml,
  getMediaFormatKind,
  getSafeAssetMimeType,
  getSafeVideoExtension,
  isArchiveFilename,
  isDirectUploadAssetFilename,
  isLegacyPlainTextGalleryUrl,
  isPermanentHostedUrl,
  isSafeHostedVideoFilename,
  isSafeHttpUrl,
  isTemporaryExpiringUrl,
  needsGalleryRepublish,
  normalizeGalleryData,
  normalizePermanentBaseUrl,
  renderPublicGalleryHtml,
  sanitizeHexColor,
  sanitizeVideoFilename,
} from './videoLinksGallery';

describe('videoLinksGallery helpers', () => {
  it('validates HTTP/HTTPS URLs and rejects unsafe schemes', () => {
    assert.equal(isSafeHttpUrl('https://files.catbox.moe/abc.mp4'), true);
    assert.equal(isSafeHttpUrl('http://localhost:3000/video.mp4'), true);
    assert.equal(isSafeHttpUrl('javascript:alert(1)'), false);
    assert.equal(isSafeHttpUrl('data:text/html,<script>alert(1)</script>'), false);
    assert.equal(isSafeHttpUrl(''), false);
    assert.equal(CATBOX_MAX_UPLOAD_BYTES, 200 * 1024 * 1024);
    assert.equal(POMF_MAX_UPLOAD_BYTES, 1024 * 1024 * 1024);
    assert.ok(MAX_VIDEO_LINK_BYTES > 10 * 1024 * 1024 * 1024);
  });

  it('sanitizes filenames against traversal and validates hosted filenames', () => {
    assert.equal(sanitizeVideoFilename('../../etc/passwd'), 'passwd');
    assert.equal(sanitizeVideoFilename('C:\\Users\\test\\my_gift<1>.mp4'), 'my_gift_1_.mp4');
    assert.equal(getSafeVideoExtension('clip.mov'), '.mov');
    assert.equal(getSafeVideoExtension('bundle.zip'), '.zip');
    assert.equal(getSafeVideoExtension('pack.rar'), '.rar');
    assert.equal(getSafeVideoExtension('gift.gif'), '.gif');
    assert.equal(getSafeVideoExtension('gift.webp'), '.webp');
    assert.equal(getSafeVideoExtension('gift.apng'), '.apng');
    assert.equal(getSafeVideoExtension('gift.pag'), '.pag');
    assert.equal(getSafeVideoExtension('gift.svga'), '.svga');
    assert.equal(getSafeVideoExtension('payload.exe'), '.mp4');
    assert.equal(isArchiveFilename('https://files.catbox.moe/abc123.zip'), true);
    assert.equal(isArchiveFilename('my_folder.7z'), true);
    assert.equal(isArchiveFilename('video.mp4'), false);
    assert.equal(isDirectUploadAssetFilename('gift.gif'), true);
    assert.equal(isDirectUploadAssetFilename('gift.webp'), true);
    assert.equal(isDirectUploadAssetFilename('gift.apng'), true);
    assert.equal(isDirectUploadAssetFilename('gift.pag'), true);
    assert.equal(isDirectUploadAssetFilename('gift.svga'), true);
    assert.equal(isDirectUploadAssetFilename('video.mp4'), false);
    assert.equal(getMediaFormatKind('a.gif'), 'image');
    assert.equal(getMediaFormatKind('a.webp'), 'image');
    assert.equal(getMediaFormatKind('a.apng'), 'image');
    assert.equal(getMediaFormatKind('a.svga'), 'svga');
    assert.equal(getMediaFormatKind('a.pag'), 'pag');
    assert.equal(getMediaFormatKind('a.zip'), 'archive');
    assert.equal(getMediaFormatKind('a.mp4'), 'video');
    assert.equal(getSafeAssetMimeType('a.gif'), 'image/gif');
    assert.equal(getSafeAssetMimeType('a.webp'), 'image/webp');
    assert.equal(getSafeAssetMimeType('a.apng'), 'image/apng');
    assert.equal(getSafeAssetMimeType('a.pag'), 'application/octet-stream');
    assert.equal(getSafeAssetMimeType('a.svga'), 'application/octet-stream');
    assert.equal(isSafeHostedVideoFilename('vid_abc123.mp4'), true);
    assert.equal(isSafeHostedVideoFilename('vid_abc123.zip'), true);
    assert.equal(isSafeHostedVideoFilename('gift_abc123.gif'), true);
    assert.equal(isSafeHostedVideoFilename('gift_abc123.apng'), true);
    assert.equal(isSafeHostedVideoFilename('gift_abc123.pag'), true);
    assert.equal(isSafeHostedVideoFilename('gift_abc123.svga'), true);
    assert.equal(isSafeHostedVideoFilename('thumb_abc123.jpg'), true);
    assert.equal(isSafeHostedVideoFilename('thumb_abc123.webp'), true);
    assert.equal(isSafeHostedVideoFilename('../secret.mp4'), false);
    assert.equal(isSafeHostedVideoFilename('script.js'), false);
  });

  it('adapts /v/ self-hosted gallery links to the active origin', () => {
    const adapted = adaptGalleryLinksToOrigin(
      {
        title: 'Test',
        subtitle: '',
        whatsapp: '',
        accent: '#22d3a7',
        publicId: 'mt_test1',
        publicUrl: 'http://localhost:3000/g/mt_test1',
        categories: [{ id: 'all', name: 'الكل' }],
        videos: [
          {
            id: '1',
            name: 'Local',
            link: 'https://ais-dev-old.run.app/v/vid_123.mp4',
            thumb: 'https://ais-dev-old.run.app/v/thumb_123.jpg',
            size: 100,
            category: 'all',
            date: '2026-12-11T00:00:00.000Z',
          },
          {
            id: '2',
            name: 'Catbox',
            link: 'https://files.catbox.moe/abc.mp4',
            thumb: 'https://files.catbox.moe/abc_cover.jpg',
            size: 100,
            category: 'all',
            date: '2026-12-11T00:00:00.000Z',
          },
        ],
      },
      'https://ais-pre-new.run.app'
    );
    assert.equal(adapted.publicUrl, 'https://ais-pre-new.run.app/g/mt_test1');
    assert.equal(adapted.videos[0].link, 'https://ais-pre-new.run.app/v/vid_123.mp4');
    assert.equal(adapted.videos[0].thumb, 'https://ais-pre-new.run.app/v/thumb_123.jpg');
    assert.equal(adapted.videos[1].link, 'https://files.catbox.moe/abc.mp4');
    assert.equal(adapted.videos[1].thumb, 'https://files.catbox.moe/abc_cover.jpg');
  });

  it('clamps compression parameters safely', () => {
    assert.deepEqual(clampCompressOptions({ maxw: 99999, crf: 2 }), { maxw: 1920, crf: 16 });
    assert.deepEqual(clampCompressOptions({ maxw: 100, crf: 80 }), { maxw: 320, crf: 35 });
    assert.deepEqual(clampCompressOptions({}), { maxw: 720, crf: 29 });
  });

  it('builds safe WhatsApp links and sanitizes colors', () => {
    assert.equal(buildGalleryWhatsAppHref('0021027633072'), 'https://wa.me/21027633072');
    assert.equal(buildGalleryWhatsAppHref('+201027633072'), 'https://wa.me/201027633072');
    assert.equal(buildGalleryWhatsAppHref('abc'), '');
    assert.equal(sanitizeHexColor('#22D3A7'), '#22d3a7');
    assert.equal(sanitizeHexColor('red;background:url(x)'), '#22d3a7');
  });

  it('normalizes gallery data, drops unsafe URLs, and ensures "all" category exists', () => {
    const normalized = normalizeGalleryData({
      title: 'موقع ديزاين أحمد',
      categories: [{ id: 'vip', name: 'VIP' }],
      videos: [
        { id: '1', name: 'Good', link: 'https://files.catbox.moe/ok.mp4', thumb: 'https://files.catbox.moe/ok.jpg', size: 1024, category: 'vip' },
        { id: '2', name: 'Bad', link: 'javascript:alert(1)', size: 100, category: 'vip' },
        { id: '3', name: 'Orphan', link: 'https://files.catbox.moe/o.mp4', thumb: 'javascript:alert(2)', size: 50, category: 'missing' },
      ],
    });
    assert.equal(normalized.categories[0].id, 'all');
    assert.equal(normalized.videos.length, 2);
    assert.equal(normalized.videos[0].category, 'vip');
    assert.equal(normalized.videos[0].thumb, 'https://files.catbox.moe/ok.jpg');
    assert.equal(normalized.videos[1].category, 'all');
    assert.equal(normalized.videos[1].thumb, undefined);
  });

  it('escapes HTML and inline script payloads against XSS in exported gallery', () => {
    const xssTitle = '</script><img src=x onerror=alert(1)>';
    assert.equal(escapeHtml(xssTitle).includes('<img'), false);
    const html = renderPublicGalleryHtml({
      title: xssTitle,
      subtitle: 'test',
      whatsapp: '00201012345678',
      accent: '#22d3a7',
      categories: [{ id: 'all', name: 'الكل' }],
      videos: [
        {
          id: 'v1',
          name: '<script>evil()</script>',
          link: 'https://files.catbox.moe/test.mp4',
          size: 500,
          category: 'all',
          date: '2026-12-11T00:00:00.000Z',
        },
      ],
    });
    assert.equal(html.includes('</script><img'), false);
    assert.equal(html.includes('\\u003c/script\\u003e'), true);
    assert.equal(html.includes('https://wa.me/201012345678'), true);
    assert.equal(html.includes('مجلد / ملف مضغوط جاهز للتحميل'), true);
    assert.equal(html.includes('<meta name="referrer" content="no-referrer" />'), true);
    assert.equal(html.includes('play-trigger'), true);
    assert.equal(html.includes('theaterModal'), true);
    assert.equal(html.includes('hero-phone-wrap'), true);
    assert.equal(html.includes('featuredTrack'), true);
    assert.equal(html.includes('boxModal'), true);
    assert.equal(html.includes('catsSidebar'), true);
    assert.equal(html.includes('card-thumb'), true);
    assert.equal(html.includes('thumb-scrim'), true);
    assert.equal(html.includes('attachOuterVisual'), true);
    assert.equal(html.includes('rel="dns-prefetch"'), true);
    assert.equal(html.includes('rel="preconnect"'), true);
    assert.equal(html.includes('mt_th_cache_v1'), true);
    assert.equal(html.includes('desktop-thumb'), true);
    assert.equal(html.includes('crossOrigin'), true);
    assert.equal(html.includes('mainLoadingCount'), true);
    assert.equal(html.includes('preload="metadata"'), false);
    assert.equal(html.includes('svga-stage'), true);
    assert.equal(html.includes('getGalleryLibpag'), true);
    assert.equal(html.includes('isImgItem'), true);

    const scriptMatch = html.match(/<script>([\s\S]*?)<\/script>/);
    assert.ok(scriptMatch && scriptMatch[1]);
    assert.doesNotThrow(() => new vm.Script(scriptMatch[1]));
  });

  it('validates public gallery metadata and computes deterministic content signatures', () => {
    const normalized = normalizeGalleryData({
      title: 'معرض أحمد',
      publicId: 'mt_a1b2c3',
      publicUrl: 'https://files.catbox.moe/demo99.html',
      publicSignature: 'sig1',
      publicUpdatedAt: '2026-12-11T10:00:00.000Z',
      categories: [],
      videos: [],
    });
    assert.equal(normalized.publicId, 'mt_a1b2c3');
    assert.equal(normalized.publicUrl, 'https://files.catbox.moe/demo99.html');

    const unsafe = normalizeGalleryData({
      publicId: '../bad/id',
      publicUrl: 'javascript:alert(1)',
    });
    assert.equal(unsafe.publicId, undefined);
    assert.equal(unsafe.publicUrl, undefined);

    const sigA = computeGalleryContentSignature({
      title: 'A',
      videos: [{ id: '1', name: 'v1', link: 'https://files.catbox.moe/1.mp4', size: 10, category: 'all', date: '' }],
    });
    const sigB = computeGalleryContentSignature({
      title: 'A',
      videos: [{ id: '1', name: 'v1', link: 'https://files.catbox.moe/1.mp4', size: 10, category: 'all', date: '' }],
    });
    const sigC = computeGalleryContentSignature({
      title: 'A',
      videos: [{ id: '1', name: 'v1', link: 'https://files.catbox.moe/2.mp4', size: 10, category: 'all', date: '' }],
    });
    const sigThumb = computeGalleryContentSignature({
      title: 'A',
      videos: [{ id: '1', name: 'v1', link: 'https://files.catbox.moe/1.mp4', thumb: 'https://files.catbox.moe/1.jpg', size: 10, category: 'all', date: '' }],
    });
    assert.equal(sigA.startsWith('v4\n'), true);
    assert.equal(sigA, sigB);
    assert.notEqual(sigA, sigC);
    assert.notEqual(sigA, sigThumb);

    assert.equal(isLegacyPlainTextGalleryUrl('https://files.catbox.moe/abc123.html'), true);
    assert.equal(isLegacyPlainTextGalleryUrl('https://demo.ship.place/'), false);

    const freshGallery = {
      title: 'A',
      subtitle: '',
      whatsapp: '',
      accent: '#22d3a7',
      categories: [{ id: 'all', name: 'الكل' }],
      videos: [],
      publicUrl: 'https://demo.ship.place/',
      publicSignature: computeGalleryContentSignature({ title: 'A', subtitle: '', whatsapp: '', accent: '#22d3a7', categories: [{ id: 'all', name: 'الكل' }], videos: [] }),
      publicExpiresAt: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString(),
    };
    assert.equal(needsGalleryRepublish(freshGallery, freshGallery.publicSignature), false);
    assert.equal(
      needsGalleryRepublish(
        { ...freshGallery, publicUrl: 'https://files.catbox.moe/old.html' },
        freshGallery.publicSignature
      ),
      true
    );
    assert.equal(
      needsGalleryRepublish(
        { ...freshGallery, publicExpiresAt: new Date(Date.now() + 3600_000).toISOString() },
        freshGallery.publicSignature
      ),
      true
    );
  });

  it('classifies permanent lifetime URLs vs temporary expiring URLs and preserves permanentBaseUrl', () => {
    assert.equal(isTemporaryExpiringUrl('https://fate-vacuum-kiroy.ship.place/'), true);
    assert.equal(isTemporaryExpiringUrl('https://demo.ship.page/xyz'), true);
    assert.equal(isTemporaryExpiringUrl('https://gofile.io/d/abc123'), true);
    assert.equal(isTemporaryExpiringUrl('https://buzzheavier.com/abc123'), true);
    assert.equal(isTemporaryExpiringUrl('https://litterbox.catbox.moe/tmp.mp4'), true);
    assert.equal(isTemporaryExpiringUrl('https://tmpfiles.org/dl/123/a.mp4'), true);
    assert.equal(isTemporaryExpiringUrl('https://files.catbox.moe/old.html'), true);
    assert.equal(isTemporaryExpiringUrl('https://files.catbox.moe/video.mp4'), false);
    assert.equal(isTemporaryExpiringUrl('https://example.com/g/mt_a6fcc656'), false);

    assert.equal(isPermanentHostedUrl('https://files.catbox.moe/video.mp4'), true);
    assert.equal(isPermanentHostedUrl('https://pomf2.lain.la/f/abc.mp4'), true);
    assert.equal(isPermanentHostedUrl('https://example.com/g/mt_a6fcc656'), true);
    assert.equal(isPermanentHostedUrl('https://example.com/v/vid_abc123.mp4'), true);
    assert.equal(isPermanentHostedUrl('https://gofile.io/d/abc123'), false);
    assert.equal(isPermanentHostedUrl('https://fate-vacuum-kiroy.ship.place/'), false);

    assert.equal(normalizePermanentBaseUrl('https://my-gallery.example.com/some/path/'), 'https://my-gallery.example.com');
    assert.equal(normalizePermanentBaseUrl('https://demo.ship.place/'), undefined);

    const normalizedPerm = normalizeGalleryData({
      title: 'معرض دائم',
      permanentBaseUrl: 'https://shared.example.com/sub',
      publicId: 'mt_a6fcc656',
      publicUrl: 'http://localhost:3000/g/mt_a6fcc656',
    });
    assert.equal(normalizedPerm.permanentBaseUrl, 'https://shared.example.com');

    const adaptedPerm = adaptGalleryLinksToOrigin(normalizedPerm, 'https://fallback.example.com');
    assert.equal(adaptedPerm.publicUrl, 'https://shared.example.com/g/mt_a6fcc656');
  });
});
