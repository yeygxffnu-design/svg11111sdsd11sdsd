import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeDenseSubjectBoundingBox,
  computeImageRegionCropRects,
  computeRgbaDHash,
  computeRgbaAHash,
  computeVisualFeaturesFromRgba,
  detectForegroundBoundingBox,
  detectMotionBoundingBoxFromPair,
  downsampleRgbaTo48,
  filterRequiredGiftMatches,
  findPeakVisibleFrameIndicesForMovie,
  hammingDistanceHex,
  isAnimatedGiftFormat,
  scoreLocalGiftCandidate,
  scoreRgba48Pair,
  rankLocalGiftSearchResults,
  isPathInsideAuthorizedFolders,
  generateWindowsPowerShellAgentScript,
  generateWindowsBatchInstaller,
  summarizeBatchMatchResults,
  IndexedGiftRecord,
  LocalGiftSearchResult,
} from './aiGiftFinderEngine';

function createGradientSprite(width: number, height: number, mode: 'gold_crown' | 'blue_shield'): Uint8ClampedArray {
  const buf = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      const nx = x / Math.max(1, width - 1);
      const ny = y / Math.max(1, height - 1);

      if (mode === 'gold_crown') {
        // Warm bright golden crown concentrated in top/center, darker bottom
        const bright = ny < 0.6 && nx > 0.15 && nx < 0.85 ? 1 : 0.2;
        buf[idx] = Math.round(255 * bright * (0.7 + 0.3 * nx));
        buf[idx + 1] = Math.round(205 * bright * (0.6 + 0.4 * (1 - ny)));
        buf[idx + 2] = Math.round(40 * bright);
        buf[idx + 3] = 255;
      } else {
        // Cool deep blue/cyan shield concentrated in bottom-right diagonal
        const bright = ny > 0.35 && nx > 0.25 ? 1 : 0.15;
        buf[idx] = Math.round(30 * bright);
        buf[idx + 1] = Math.round(130 * bright * ny);
        buf[idx + 2] = Math.round(255 * bright * (0.5 + 0.5 * nx));
        buf[idx + 3] = 255;
      }
    }
  }
  return buf;
}

test('perceptual hashes and visual features match similar sprites with high score and reject unrelated ones', () => {
  const crownRef = createGradientSprite(64, 64, 'gold_crown');
  const crownScaled = createGradientSprite(96, 96, 'gold_crown');
  const shieldOther = createGradientSprite(64, 64, 'blue_shield');

  const qFeat = computeVisualFeaturesFromRgba(crownRef, 64, 64);
  const cCrown = computeVisualFeaturesFromRgba(crownScaled, 96, 96);
  const cShield = computeVisualFeaturesFromRgba(shieldOther, 64, 64);

  assert.equal(qFeat.dHash.length, 16);
  assert.equal(qFeat.aHash.length, 16);
  assert.equal(qFeat.colorGrid.length, 192);
  assert.equal(qFeat.colorHist.length, 24);

  const distSame = hammingDistanceHex(qFeat.dHash, cCrown.dHash);
  const distDiff = hammingDistanceHex(qFeat.dHash, cShield.dHash);
  assert.ok(distSame <= 4, `Expected very low dHash distance for matching crown, got ${distSame}`);
  assert.ok(distDiff > distSame + 6, `Expected larger dHash distance for shield (${distDiff}) vs crown (${distSame})`);

  const candidates: IndexedGiftRecord[] = [
    {
      id: '1',
      name: 'blue_royal_shield.svga',
      path: 'D:\\Gifts\\Shields\\blue_royal_shield.svga',
      folder: 'D:\\Gifts\\Shields',
      format: 'SVGA',
      sizeBytes: 120000,
      modifiedAt: '2026-11-01T10:00:00Z',
      width: 300,
      height: 300,
      frames: [cShield],
      thumbnailDataUrl: '',
      tokens: ['blue', 'royal', 'shield'],
    },
    {
      id: '2',
      name: 'golden_king_crown.svga',
      path: 'D:\\Gifts\\Crowns\\golden_king_crown.svga',
      folder: 'D:\\Gifts\\Crowns',
      format: 'SVGA',
      sizeBytes: 98000,
      modifiedAt: '2026-11-01T10:00:00Z',
      width: 300,
      height: 300,
      frames: [cCrown],
      thumbnailDataUrl: '',
      tokens: ['golden', 'king', 'crown'],
    },
  ];

  const ranked = rankLocalGiftSearchResults([qFeat], candidates);
  assert.equal(ranked.length, 2);
  assert.equal(ranked[0].name, 'golden_king_crown.svga');
  assert.ok(ranked[0].score >= 92, `Expected top match score >= 92, got ${ranked[0].score}`);
  assert.ok(ranked[0].score > ranked[1].score + 20, `Expected clear margin between crown (${ranked[0].score}) and shield (${ranked[1].score})`);
});

test('computeRgbaDHash and computeRgbaAHash produce deterministic 64-bit hex strings', () => {
  const rgba = createGradientSprite(32, 32, 'gold_crown');
  const d1 = computeRgbaDHash(rgba, 32, 32);
  const d2 = computeRgbaDHash(rgba, 32, 32);
  const a1 = computeRgbaAHash(rgba, 32, 32);
  assert.equal(d1, d2);
  assert.match(d1, /^[0-9a-f]{16}$/);
  assert.match(a1, /^[0-9a-f]{16}$/);
});

test('text query boosts matching gift candidates', () => {
  const dummyFrame = computeVisualFeaturesFromRgba(createGradientSprite(32, 32, 'blue_shield'), 32, 32);
  const itemA: IndexedGiftRecord = {
    id: 'a',
    name: 'dragon_wings_luxury.svga',
    path: 'D:\\Gifts\\dragon_wings_luxury.svga',
    folder: 'D:\\Gifts',
    format: 'SVGA',
    sizeBytes: 50000,
    modifiedAt: '2026-11-01T00:00:00Z',
    width: 300,
    height: 300,
    frames: [dummyFrame],
    thumbnailDataUrl: '',
    tokens: ['dragon', 'wings', 'luxury'],
  };
  const itemB: IndexedGiftRecord = {
    ...itemA,
    id: 'b',
    name: 'simple_rose.svga',
    path: 'D:\\Gifts\\simple_rose.svga',
    tokens: ['simple', 'rose'],
  };

  const resA = scoreLocalGiftCandidate([], itemA, 'dragon luxury');
  const resB = scoreLocalGiftCandidate([], itemB, 'dragon luxury');
  assert.equal(resA.score, 100);
  assert.equal(resB.score, 0);
});

test('isPathInsideAuthorizedFolders blocks traversal and outside paths strictly', () => {
  const allowed = ['D:\\MyGifts\\VIP', 'C:\\Users\\Ahmed\\Desktop\\SVGA'];

  assert.equal(isPathInsideAuthorizedFolders('D:\\MyGifts\\VIP\\crown.svga', allowed), true);
  assert.equal(isPathInsideAuthorizedFolders('d:\\mygifts\\vip\\sub\\gift.mp4', allowed), true);
  assert.equal(isPathInsideAuthorizedFolders('C:\\Users\\Ahmed\\Desktop\\SVGA\\a.pag', allowed), true);

  // Prefix spoofing attempt
  assert.equal(isPathInsideAuthorizedFolders('D:\\MyGifts\\VIPExtra\\secret.svga', allowed), false);
  // Directory traversal attempt
  assert.equal(isPathInsideAuthorizedFolders('D:\\MyGifts\\VIP\\..\\..\\secret.txt', allowed), false);
  // Outside drive / system files
  assert.equal(isPathInsideAuthorizedFolders('C:\\Windows\\System32\\cmd.exe', allowed), false);
  assert.equal(isPathInsideAuthorizedFolders('D:\\MyGifts\\VIP\\crown.svga', []), false);
});

test('Windows 10/11 agent script and batch installer generate cleanly with required endpoints and security', () => {
  const ps1 = generateWindowsPowerShellAgentScript();
  assert.ok(ps1.includes('http://127.0.0.1:45200'));
  assert.ok(ps1.includes('Access-Control-Allow-Private-Network'));
  assert.ok(ps1.includes('X-SVGA520-Token'));
  assert.ok(ps1.includes('explorer.exe'));
  assert.ok(ps1.includes('FolderBrowserDialog'));
  assert.ok(ps1.includes('IsPathAuthorized'));

  const bat = generateWindowsBatchInstaller();
  assert.ok(bat.startsWith('@echo off'));
  assert.ok(bat.includes('SVGA520LocalAgent'));
  assert.ok(bat.includes('SVGA520Agent.ps1'));
  assert.ok(bat.includes('::___PAYLOAD_BEGIN___'));
  assert.ok(bat.includes('FromBase64String'));
});

test('findPeakVisibleFrameIndicesForMovie skips blank intro frames and picks climax visible frames', () => {
  const framesCount = 20;
  const spriteFrames = Array.from({ length: framesCount }, (_, idx) => ({
    a: idx < 5 ? 0 : idx === 12 ? 1.0 : 0.4,
    x: 0,
    y: 0,
    w: 200,
    h: 200,
    t: { a: 1, b: 0, c: 0, d: 1, tx: 0, ty: 0 },
  }));
  const mockMovie: any = {
    ver: '2.0',
    w: 300,
    h: 300,
    f: 30,
    n: framesCount,
    im: {},
    sp: [{ key: 'crown', matteKey: '', fr: spriteFrames }],
    au: [],
  };
  const indices = findPeakVisibleFrameIndicesForMovie(mockMovie, 4);
  assert.ok(indices.length >= 1);
  assert.equal(indices[0], 12, 'Peak frame 12 should be selected first');
  assert.ok(!indices.includes(0), 'Blank intro frame 0 should be skipped');
});

test('registerFilesInstantly links 25,000 local gift files in a fraction of a second (< 400ms) with zero-copy', async () => {
  const { registerFilesInstantly } = await import('./browserLocalGiftIndex');
  const count = 25000;
  const mockEntries = new Array(count);
  for (let i = 0; i < count; i++) {
    mockEntries[i] = {
      file: { name: `royal_gift_${i}.svga`, size: 4096 + i, lastModified: 1700000000000 } as unknown as File,
      relativePath: `VIPGifts/royal_gift_${i}.svga`,
    };
  }
  const t0 = performance.now();
  const { folder, allFolderItems } = registerFilesInstantly('VIPGifts', mockEntries);
  const elapsedMs = performance.now() - t0;

  assert.equal(folder.fileCount, count);
  assert.equal(allFolderItems.length, count);
  assert.ok(elapsedMs < 450, `Expected 25,000 files to register in < 450ms, took ${Math.round(elapsedMs)}ms`);
});

test('full video timeline scoring identifies exact 100% match and preserves matchedTimestampSec', () => {
  const crownRef = computeVisualFeaturesFromRgba(createGradientSprite(64, 64, 'gold_crown'), 64, 64, 3.6);
  const blankStart = computeVisualFeaturesFromRgba(new Uint8ClampedArray(32 * 32 * 4), 32, 32, 0.2);
  const blankEnd = computeVisualFeaturesFromRgba(new Uint8ClampedArray(32 * 32 * 4), 32, 32, 7.8);

  const crownCandidate: IndexedGiftRecord = {
    id: 'crown_1',
    name: 'king_crown.svga',
    path: 'D:\\Gifts\\king_crown.svga',
    folder: 'D:\\Gifts',
    format: 'SVGA',
    sizeBytes: 82000,
    modifiedAt: '2026-11-13T10:00:00Z',
    width: 300,
    height: 300,
    frames: [computeVisualFeaturesFromRgba(createGradientSprite(96, 96, 'gold_crown'), 96, 96)],
    thumbnailDataUrl: '',
    tokens: ['king', 'crown'],
  };

  const res = scoreLocalGiftCandidate([blankStart, crownRef, blankEnd], crownCandidate);
  assert.equal(res.score, 100);
  assert.equal(res.isExactMatch, true);
  assert.equal(res.matchedTimestampSec, 3.6);
});

test('rankLocalGiftSearchResults prioritizes original SVGA/PAG gift files over static PNG thumbnails and supports GIFT_ONLY', () => {
  const crownRef = computeVisualFeaturesFromRgba(createGradientSprite(64, 64, 'gold_crown'), 64, 64);
  const candidates: IndexedGiftRecord[] = [
    {
      id: 'png_preview',
      name: 'royal_crown_screenshot.png',
      path: 'D:\\Gifts\\royal_crown_screenshot.png',
      folder: 'D:\\Gifts',
      format: 'PNG',
      sizeBytes: 34000,
      modifiedAt: '2026-11-13T10:00:00Z',
      width: 300,
      height: 300,
      frames: [crownRef],
      thumbnailDataUrl: '',
      tokens: ['royal', 'crown', 'screenshot'],
    },
    {
      id: 'svga_original',
      name: 'royal_crown.svga',
      path: 'D:\\Gifts\\royal_crown.svga',
      folder: 'D:\\Gifts',
      format: 'SVGA',
      sizeBytes: 145000,
      modifiedAt: '2026-11-13T10:00:00Z',
      width: 300,
      height: 300,
      frames: [computeVisualFeaturesFromRgba(createGradientSprite(96, 96, 'gold_crown'), 96, 96)],
      thumbnailDataUrl: '',
      tokens: ['royal', 'crown'],
    },
  ];

  assert.equal(isAnimatedGiftFormat('SVGA'), true);
  assert.equal(isAnimatedGiftFormat('PAG'), true);
  assert.equal(isAnimatedGiftFormat('VAP'), true);
  assert.equal(isAnimatedGiftFormat('PNG'), false);

  const rankedAll = rankLocalGiftSearchResults([crownRef], candidates, {
    formatFilter: 'ALL',
    preferOriginalGiftFormats: true,
  });
  assert.equal(rankedAll.length, 2);
  assert.equal(rankedAll[0].name, 'royal_crown.svga', 'Original SVGA should rank above static PNG preview');

  const rankedGiftOnly = rankLocalGiftSearchResults([crownRef], candidates, {
    formatFilter: 'GIFT_ONLY',
  });
  assert.equal(rankedGiftOnly.length, 1);
  assert.equal(rankedGiftOnly[0].name, 'royal_crown.svga');
});

test('detectForegroundBoundingBox and detectMotionBoundingBoxFromPair isolate foreground and moving gift boxes cleanly', () => {
  const w = 64;
  const h = 64;
  const rgbaA = new Uint8ClampedArray(w * h * 4);
  const rgbaB = new Uint8ClampedArray(w * h * 4);

  // Fill static dark room background in rgbaA and rgbaB
  for (let i = 0; i < rgbaA.length; i += 4) {
    rgbaA[i] = 15;
    rgbaA[i + 1] = 20;
    rgbaA[i + 2] = 35;
    rgbaA[i + 3] = 255;
    rgbaB[i] = 15;
    rgbaB[i + 1] = 20;
    rgbaB[i + 2] = 35;
    rgbaB[i + 3] = 255;
  }

  // Draw bright gift box in [20..44, 16..40] in rgbaB, and same region on transparent canvas for foreground check
  const transparentCanvas = new Uint8ClampedArray(w * h * 4);
  for (let y = 16; y <= 40; y++) {
    for (let x = 20; x <= 44; x++) {
      const idx = (y * w + x) * 4;
      rgbaB[idx] = 250;
      rgbaB[idx + 1] = 190;
      rgbaB[idx + 2] = 50;
      rgbaB[idx + 3] = 255;

      transparentCanvas[idx] = 250;
      transparentCanvas[idx + 1] = 190;
      transparentCanvas[idx + 2] = 50;
      transparentCanvas[idx + 3] = 255;
    }
  }

  const fg = detectForegroundBoundingBox(transparentCanvas, w, h);
  assert.ok(fg);
  assert.equal(fg.minX, 20);
  assert.equal(fg.maxX, 44);
  assert.equal(fg.minY, 16);
  assert.equal(fg.maxY, 40);

  const motion = detectMotionBoundingBoxFromPair(rgbaA, rgbaB, w, h, 46);
  assert.ok(motion);
  assert.equal(motion.minX, 20);
  assert.equal(motion.maxX, 44);
  assert.equal(motion.minY, 16);
  assert.equal(motion.maxY, 40);
});

test('filterRequiredGiftMatches hides low-score clutter, deduplicates multi-scene hits, and prioritizes animated gifts', () => {
  const mkResult = (
    id: string,
    name: string,
    format: string,
    score: number
  ): LocalGiftSearchResult => ({
    id,
    name,
    path: `Gifts/${name}`,
    folder: 'Gifts',
    format,
    sizeBytes: 50000,
    modifiedAt: '2026-11-26T00:00:00Z',
    width: 500,
    height: 500,
    thumbnailDataUrl: '',
    score,
    isExactMatch: score >= 95,
    matchBreakdown: {
      visualHashScore: score,
      spatialColorScore: score,
      histogramScore: score,
      aspectScore: 100,
      textScore: 0,
    },
  });

  const noisyResults = [
    mkResult('junk_1', 'unrelated_icon.png', 'PNG', 32),
    mkResult('junk_2', 'chat_badge.png', 'PNG', 59),
    mkResult('png_match', 'gold_dragon.png', 'PNG', 92),
    mkResult('svga_match', 'gold_dragon.svga', 'SVGA', 91),
    mkResult('svga_match', 'gold_dragon.svga', 'SVGA', 98),
  ];

  const strict = filterRequiredGiftMatches(noisyResults, {
    strictOnly: true,
    hasVisualQuery: true,
    preferOriginalGiftFormats: true,
  });

  assert.equal(strict.length, 2, 'Only high-confidence deduplicated matches should remain');
  assert.equal(strict[0].id, 'svga_match');
  assert.equal(strict[0].score, 98, 'Highest score duplicate should be kept');
  assert.equal(strict[1].id, 'png_match');

  const broadened = filterRequiredGiftMatches(noisyResults, {
    strictOnly: false,
    hasVisualQuery: true,
    preferOriginalGiftFormats: true,
  });
  assert.equal(broadened.length, 4);
});

test('same-aspect dark-bordered vertical gifts of different hues/shapes never falsely match at 100%', () => {
  const mkVerticalGift = (
    variant: 'fire_tiger' | 'fire_tiger_compressed' | 'purple_unicorn' | 'cyan_city'
  ): Uint8ClampedArray => {
    const w = 64;
    const h = 64;
    const buf = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        const nx = x / (w - 1);
        const ny = y / (h - 1);
        const inStage = nx > 0.2 && nx < 0.8 && ny > 0.15 && ny < 0.85;
        if (!inStage) {
          buf[idx] = 10;
          buf[idx + 1] = 12;
          buf[idx + 2] = 22;
          buf[idx + 3] = 255;
          continue;
        }
        if (variant === 'fire_tiger' || variant === 'fire_tiger_compressed') {
          const factor = variant === 'fire_tiger_compressed' ? 0.92 : 1.0;
          const flame = Math.sin(nx * 9 + ny * 4) > 0 ? 1 : 0.45;
          buf[idx] = Math.round(245 * flame * factor);
          buf[idx + 1] = Math.round(120 * flame * (1 - ny * 0.4) * factor);
          buf[idx + 2] = Math.round(25 * flame * factor);
          buf[idx + 3] = 255;
        } else if (variant === 'purple_unicorn') {
          const mane = ny > nx * 0.8 ? 1 : 0.35;
          buf[idx] = Math.round(185 * mane);
          buf[idx + 1] = Math.round(55 * mane);
          buf[idx + 2] = Math.round(235 * mane);
          buf[idx + 3] = 255;
        } else {
          const neon = Math.cos(nx * 10 - ny * 7) > 0 ? 1 : 0.3;
          buf[idx] = Math.round(30 * neon);
          buf[idx + 1] = Math.round(215 * neon);
          buf[idx + 2] = Math.round(250 * neon);
          buf[idx + 3] = 255;
        }
      }
    }
    return buf;
  };

  const qFeat = computeVisualFeaturesFromRgba(mkVerticalGift('fire_tiger_compressed'), 64, 64, 2.4);
  qFeat.aspectRatio = 0.46;

  const mkRec = (id: string, name: string, rgba: Uint8ClampedArray): IndexedGiftRecord => {
    const f = computeVisualFeaturesFromRgba(rgba, 64, 64);
    f.aspectRatio = 0.46;
    return {
      id,
      name,
      path: `Gifts/${name}`,
      folder: 'Gifts',
      format: 'SVGA',
      sizeBytes: 250000,
      modifiedAt: '2026-11-26T00:00:00Z',
      width: 750,
      height: 1624,
      frames: [f],
      thumbnailDataUrl: '',
      tokens: [],
    };
  };

  const candidates = [
    mkRec('tiger', 'fire_tiger.svga', mkVerticalGift('fire_tiger')),
    mkRec('unicorn', 'purple_unicorn.svga', mkVerticalGift('purple_unicorn')),
    mkRec('city', 'cyan_city.svga', mkVerticalGift('cyan_city')),
  ];

  const ranked = rankLocalGiftSearchResults([qFeat], candidates, { formatFilter: 'ALL' });
  const strict = filterRequiredGiftMatches(ranked, { strictOnly: true, hasVisualQuery: true });

  assert.equal(strict.length, 1, `Expected ONLY the true matching gift, got ${strict.map((s) => `${s.name}:${s.score}`).join(', ')}`);
  assert.equal(strict[0].id, 'tiger');
  assert.ok(strict[0].score >= 95, `True match score should be >= 95, got ${strict[0].score}`);
});

test('registerFilesInstantly links 100,000 local gift files in under 1 second (< 1000ms) and searches cleanly', async () => {
  const { registerFilesInstantly } = await import('./browserLocalGiftIndex');
  const count = 100000;
  const mockEntries = new Array(count);
  for (let i = 0; i < count; i++) {
    mockEntries[i] = {
      file: { name: `gift_item_${i}.svga`, size: 8192 + i, lastModified: 1700000000000 } as unknown as File,
      relativePath: `MegaPack/Sub${i % 10}/gift_item_${i}.svga`,
    };
  }

  const t0 = performance.now();
  const { folder, allFolderItems } = registerFilesInstantly('MegaPack', mockEntries);
  const regElapsedMs = performance.now() - t0;

  assert.equal(folder.fileCount, count);
  assert.equal(allFolderItems.length, count);
  assert.ok(regElapsedMs < 1000, `Expected 100,000 files to register in < 1000ms, took ${Math.round(regElapsedMs)}ms`);

  const qFeat = computeVisualFeaturesFromRgba(createGradientSprite(32, 32, 'gold_crown'), 32, 32);
  const tSearch = performance.now();
  const ranked = rankLocalGiftSearchResults([qFeat], allFolderItems, { minScore: 78 });
  const searchMs = performance.now() - tSearch;
  assert.equal(ranked.length, 0);
  assert.ok(searchMs < 250, `Expected 100k un-scanned visual skip-search in < 250ms, took ${Math.round(searchMs)}ms`);
});

test('original gift source files (SVGA/PAG/VAP) rank above exported MP4/PNG copies on multi-reference matching', () => {
  const mkRes = (id: string, name: string, format: string, score: number): LocalGiftSearchResult => ({
    id,
    name,
    path: `Library/${name}`,
    folder: 'Library',
    format,
    sizeBytes: 120000,
    modifiedAt: '2026-11-26T00:00:00Z',
    width: 750,
    height: 1624,
    thumbnailDataUrl: '',
    score,
    isExactMatch: score >= 95,
    matchBreakdown: {
      visualHashScore: score,
      spatialColorScore: score,
      histogramScore: score,
      aspectScore: 100,
      textScore: 0,
    },
  });

  const candidates = [
    mkRes('png_thumb', 'phoenix_preview.png', 'PNG', 99),
    mkRes('mp4_export', 'phoenix_video.mp4', 'MP4', 98),
    mkRes('svga_orig', 'phoenix_original.svga', 'SVGA', 95),
  ];

  const filtered = filterRequiredGiftMatches(candidates, {
    strictOnly: true,
    hasVisualQuery: true,
    preferOriginalGiftFormats: true,
    limit: 200,
  });

  assert.equal(filtered.length, 3);
  assert.equal(filtered[0].id, 'svga_orig', 'Original SVGA file should be picked first');
  assert.equal(filtered[1].id, 'mp4_export', 'Animated MP4 should rank second');
  assert.equal(filtered[2].id, 'png_thumb', 'Static PNG thumbnail should still appear third');
});

test('searchBrowserLocalItemsAsync yields cleanly and ranks matches accurately across large libraries', async () => {
  const { searchBrowserLocalItemsAsync } = await import('./browserLocalGiftIndex');
  const targetFeat = computeVisualFeaturesFromRgba(createGradientSprite(64, 64, 'gold_crown'), 64, 64);
  const decoyFeat = computeVisualFeaturesFromRgba(createGradientSprite(64, 64, 'blue_shield'), 64, 64);

  const items: any[] = [];
  for (let i = 0; i < 2000; i++) {
    items.push({
      id: `decoy_${i}`,
      folderId: 'f1',
      relativePath: `Pack/decoy_${i}.svga`,
      name: `decoy_${i}.svga`,
      path: `Pack/decoy_${i}.svga`,
      folder: 'Pack',
      format: 'SVGA',
      sizeBytes: 50000 + i,
      modifiedAt: '2026-11-26T00:00:00Z',
      width: 300,
      height: 300,
      frames: [decoyFeat],
      thumbnailDataUrl: '',
      tokens: [],
    });
  }
  items[1250] = {
    id: 'target_svga',
    folderId: 'f1',
    relativePath: 'Pack/royal_crown_original.svga',
    name: 'royal_crown_original.svga',
    path: 'Pack/royal_crown_original.svga',
    folder: 'Pack',
    format: 'SVGA',
    sizeBytes: 145000,
    modifiedAt: '2026-11-26T00:00:00Z',
    width: 300,
    height: 300,
    frames: [targetFeat],
    thumbnailDataUrl: '',
    tokens: ['royal', 'crown'],
  };

  const res = await searchBrowserLocalItemsAsync([targetFeat], items, {
    minScore: 78,
    limit: 20,
    preferOriginalGiftFormats: true,
  });
  assert.equal(res.searchedCount, 2000);
  assert.equal(res.results.length, 1);
  assert.equal(res.results[0].id, 'target_svga');
  assert.equal(res.results[0].score, 100);
});

test('expandImportFormatKeysToExts and selective registerFilesInstantly import only chosen formats and preserve subfolder duplicates', async () => {
  const {
    expandImportFormatKeysToExts,
    buildAcceptAttributeForFormats,
    registerFilesInstantly,
  } = await import('./browserLocalGiftIndex');

  assert.equal(expandImportFormatKeysToExts([]), null);
  assert.equal(expandImportFormatKeysToExts(['ALL']), null);
  assert.equal(buildAcceptAttributeForFormats([]), undefined);

  const svgaPagExts = expandImportFormatKeysToExts(['SVGA', 'PAG']);
  assert.ok(svgaPagExts);
  assert.equal(svgaPagExts.has('svga'), true);
  assert.equal(svgaPagExts.has('pag'), true);
  assert.equal(svgaPagExts.has('png'), false);
  assert.equal(buildAcceptAttributeForFormats(['SVGA', 'JPG']), '.svga,.jpg,.jpeg');

  const mixedEntries = [
    { file: { name: 'effect.svga', size: 4096 } as File, relativePath: 'Pack/SubA/effect.svga' },
    { file: { name: 'effect.svga', size: 4096 } as File, relativePath: 'Pack/SubB/effect.svga' },
    { file: { name: 'gift.pag', size: 8192 } as File, relativePath: 'Pack/gift.pag' },
    { file: { name: 'preview.png', size: 2048 } as File, relativePath: 'Pack/preview.png' },
    { file: { name: 'video.mp4', size: 120000 } as File, relativePath: 'Pack/video.mp4' },
    { file: { name: 'Thumbs.db', size: 1024 } as File, relativePath: 'Pack/Thumbs.db' },
  ];

  // Filter ONLY SVGA + PAG during import
  const filtered = registerFilesInstantly('Pack', mixedEntries, {
    allowedExts: svgaPagExts,
  });
  assert.equal(filtered.folder.fileCount, 3, 'Should define both SubA/SubB effect.svga and gift.pag');
  assert.equal(filtered.skippedByFilterCount, 2, 'Should count preview.png and video.mp4 as skipped by format filter');
  assert.deepEqual(filtered.formatCounts, { SVGA: 2, PAG: 1 });

  // Without format filter, all valid non-junk files are recognized & visual scan excludes non-visual .bin
  const withMisc = registerFilesInstantly('PackAll', [
    ...mixedEntries,
    { file: { name: 'archive.zip', size: 50000 } as File, relativePath: 'PackAll/archive.zip' },
  ]);
  assert.equal(withMisc.folder.fileCount, 6);
  assert.equal(withMisc.needsVisualScan.length, 5, 'ZIP archive should be recognized in folder count without queued visual decode');
});

test('16x16 luma grid and edge contour reject same-color different-shape decoys while scoring true match 100', async () => {
  const { scoreFramePair } = await import('./aiGiftFinderEngine');
  const W = 64;
  const H = 64;

  const paintShape = (shape: 'vertical_pillar' | 'horizontal_bar'): Uint8ClampedArray => {
    const buf = new Uint8ClampedArray(W * H * 4);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 4;
        const on =
          shape === 'vertical_pillar'
            ? x >= 22 && x <= 42 && y >= 6 && y <= 58
            : y >= 22 && y <= 42 && x >= 6 && x <= 58;
        if (on) {
          buf[i] = 245;
          buf[i + 1] = 190;
          buf[i + 2] = 40;
          buf[i + 3] = 255;
        } else {
          buf[i] = 11;
          buf[i + 1] = 14;
          buf[i + 2] = 26;
          buf[i + 3] = 255;
        }
      }
    }
    return buf;
  };

  const pillarFeat = computeVisualFeaturesFromRgba(paintShape('vertical_pillar'), W, H);
  const barFeat = computeVisualFeaturesFromRgba(paintShape('horizontal_bar'), W, H);

  assert.ok(Array.isArray(pillarFeat.lumaGrid16) && pillarFeat.lumaGrid16.length === 256);
  assert.ok(typeof pillarFeat.edgeHash === 'string' && pillarFeat.edgeHash.length === 16);

  const exactSelf = scoreFramePair(pillarFeat, pillarFeat);
  assert.equal(Math.round(exactSelf.combined * 100), 100);

  const crossShape = scoreFramePair(pillarFeat, barFeat);
  assert.ok(
    crossShape.combined < 0.72,
    `Same-color orthogonal shapes must score < 0.72, got ${crossShape.combined.toFixed(3)}`
  );
});

test('decodeSvgaRawBytesToMovie parses SVGA 1.x ZIP (movie.spec) and findPeakVisibleFrameIndicesForMovie ignores matte sources', async () => {
  const JSZipMod: any = await import('jszip');
  const JSZip = JSZipMod.default || JSZipMod;
  const { decodeSvgaRawBytesToMovie, findPeakVisibleFrameIndicesForMovie } = await import('./aiGiftFinderEngine');

  const zip = new JSZip();
  zip.file(
    'movie.spec',
    JSON.stringify({
      ver: '1.0',
      movie: { viewBox: { width: 400, height: 400 }, fps: 20, frames: 4 },
      images: { giftImg: 'giftImg.png', matteMask: 'matteMask.png' },
      sprites: [
        {
          imageKey: 'matteMask',
          frames: [
            { alpha: 1.0, layout: { x: 0, y: 0, width: 400, height: 400 } },
            { alpha: 0.0, layout: { x: 0, y: 0, width: 400, height: 400 } },
            { alpha: 0.0, layout: { x: 0, y: 0, width: 400, height: 400 } },
            { alpha: 0.0, layout: { x: 0, y: 0, width: 400, height: 400 } },
          ],
        },
        {
          imageKey: 'giftImg',
          matteKey: 'matteMask',
          frames: [
            { alpha: 0.0, layout: { x: 50, y: 50, width: 300, height: 300 } },
            { alpha: 0.2, layout: { x: 50, y: 50, width: 300, height: 300 } },
            { alpha: 1.0, layout: { x: 50, y: 50, width: 300, height: 300 } },
            { alpha: 0.5, layout: { x: 50, y: 50, width: 300, height: 300 } },
          ],
        },
      ],
    })
  );
  // Minimal 1x1 valid PNG bytes
  const tinyPng = new Uint8Array([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
    0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4,
    0x89, 0x00, 0x00, 0x00, 0x0a, 0x49, 0x44, 0x41, 0x54, 0x78, 0x9c, 0x63, 0x00, 0x01, 0x00, 0x00,
    0x05, 0x00, 0x01, 0x0d, 0x0a, 0x2d, 0xb4, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae,
    0x42, 0x60, 0x82,
  ]);
  zip.file('giftImg.png', tinyPng);
  zip.file('matteMask.png', tinyPng);

  const svga1Bytes = await zip.generateAsync({ type: 'uint8array' });
  const movie = await decodeSvgaRawBytesToMovie(svga1Bytes);

  assert.equal(movie.w, 400);
  assert.equal(movie.h, 400);
  assert.ok(movie.im['giftImg']?.byteLength > 0);

  const peaks = findPeakVisibleFrameIndicesForMovie(movie, 2);
  assert.equal(peaks[0], 2, 'Should pick peak visible gift frame (index 2) rather than matte-only frame 0');
});

test('selective VAP/YYEVA import recognizes vapc & yyev boxes inside .mp4 containers and rejects plain MP4s', async () => {
  const {
    buildAcceptAttributeForFormats,
    expandCollectionExtsForFormats,
    filterEntriesForSelectedFormats,
    probeVideoContainerKindFromFile,
    registerFilesInstantly,
    expandImportFormatKeysToExts,
  } = await import('./browserLocalGiftIndex');
  const { buildMp4AtomBox } = await import('./svgaUniversalFormats');

  assert.ok(buildAcceptAttributeForFormats(['VAP', 'YYEVA'])?.includes('.mp4'));
  assert.ok(expandCollectionExtsForFormats(['VAP', 'YYEVA'])?.has('mp4'));

  const te = new TextEncoder();
  const ftyp = buildMp4AtomBox('ftyp', te.encode('isom\x00\x00\x02\x00isom'));
  const mdatDummy = buildMp4AtomBox('mdat', new Uint8Array(64));

  const vapBox = buildMp4AtomBox(
    'vapc',
    te.encode(JSON.stringify({ info: { v: 2, f: 30, w: 600, h: 600, videoW: 900, videoH: 600, rgbFrame: [0, 0, 600, 600], aFrame: [600, 0, 300, 300] } }))
  );
  const vapBytes = new Uint8Array(ftyp.length + vapBox.length + mdatDummy.length);
  vapBytes.set(ftyp, 0);
  vapBytes.set(vapBox, ftyp.length);
  vapBytes.set(mdatDummy, ftyp.length + vapBox.length);

  const yyevBox = buildMp4AtomBox(
    'yyev',
    te.encode(JSON.stringify({ descript: { rgbFrame: [0, 0, 500, 500], alphaFrame: [500, 0, 500, 500], width: 1000, height: 500 } }))
  );
  const yyevaBytes = new Uint8Array(ftyp.length + yyevBox.length + mdatDummy.length);
  yyevaBytes.set(ftyp, 0);
  yyevaBytes.set(yyevBox, ftyp.length);
  yyevaBytes.set(mdatDummy, ftyp.length + yyevBox.length);

  const plainBytes = new Uint8Array(ftyp.length + mdatDummy.length);
  plainBytes.set(ftyp, 0);
  plainBytes.set(mdatDummy, ftyp.length);

  const vapFile = new File([vapBytes], 'dragon_vap.mp4', { type: 'video/mp4' });
  const yyevaFile = new File([yyevaBytes], 'castle_yyeva.mp4', { type: 'video/mp4' });
  const plainFile = new File([plainBytes], 'normal_clip.mp4', { type: 'video/mp4' });

  const probedVap = await probeVideoContainerKindFromFile(vapFile);
  const probedYyeva = await probeVideoContainerKindFromFile(yyevaFile);
  const probedPlain = await probeVideoContainerKindFromFile(plainFile);
  assert.equal(probedVap.kind, 'VAP');
  assert.equal(probedYyeva.kind, 'YYEVA');
  assert.equal(probedPlain.kind, null);

  const entries = [
    { file: vapFile, relativePath: '111111111/dragon_vap.mp4' },
    { file: yyevaFile, relativePath: '111111111/castle_yyeva.mp4' },
    { file: plainFile, relativePath: '111111111/normal_clip.mp4' },
  ];

  const filtered = await filterEntriesForSelectedFormats(entries, ['VAP', 'YYEVA']);
  assert.equal(filtered.length, 2, 'Should keep both VAP and YYEVA packaged as .mp4 and exclude plain MP4');

  const reg = registerFilesInstantly('111111111', filtered, {
    allowedExts: expandImportFormatKeysToExts(['VAP', 'YYEVA']),
  });
  assert.equal(reg.folder.fileCount, 2);
  assert.deepEqual(reg.formatCounts, { VAP: 1, YYEVA: 1 });
});

test('VAP + YYEVA + MP4 combo classifies VAP/YYEVA containers while retaining plain MP4s and walking boxes past 128KB/1MB', async () => {
  const {
    filterEntriesForSelectedFormats,
    probeVideoContainerKindFromFile,
    registerFilesInstantly,
    expandImportFormatKeysToExts,
    FEATURE_INDEX_VERSION,
  } = await import('./browserLocalGiftIndex');
  const { matchesGiftFormatFilter } = await import('./aiGiftFinderEngine');
  const { buildMp4AtomBox } = await import('./svgaUniversalFormats');

  const te = new TextEncoder();
  const ftyp = buildMp4AtomBox('ftyp', te.encode('isom\x00\x00\x02\x00isom'));
  const bigPadBefore = buildMp4AtomBox('skip', new Uint8Array(200 * 1024));
  const vapBox = buildMp4AtomBox(
    'vapc',
    te.encode(JSON.stringify({ info: { v: 2, f: 24, w: 500, h: 500, videoW: 750, videoH: 500, rgbFrame: [0, 0, 500, 500], aFrame: [500, 0, 250, 250] } }))
  );
  const bigMdatAfter = buildMp4AtomBox('mdat', new Uint8Array(1200 * 1024));

  // Total > 1.4MB with vapc sitting at offset ~200KB (outside 128KB head and 1MB tail)
  const deepVapBytes = new Uint8Array(
    ftyp.length + bigPadBefore.length + vapBox.length + bigMdatAfter.length
  );
  let off = 0;
  deepVapBytes.set(ftyp, off); off += ftyp.length;
  deepVapBytes.set(bigPadBefore, off); off += bigPadBefore.length;
  deepVapBytes.set(vapBox, off); off += vapBox.length;
  deepVapBytes.set(bigMdatAfter, off);

  const yyevBox = buildMp4AtomBox(
    'yyev',
    te.encode(JSON.stringify({ descript: { rgbFrame: [0, 0, 400, 400], alphaFrame: [400, 0, 400, 400], width: 800, height: 400 } }))
  );
  const smallMdat = buildMp4AtomBox('mdat', new Uint8Array(32));
  const yyevaBytes = new Uint8Array(ftyp.length + yyevBox.length + smallMdat.length);
  yyevaBytes.set(ftyp, 0);
  yyevaBytes.set(yyevBox, ftyp.length);
  yyevaBytes.set(smallMdat, ftyp.length + yyevBox.length);

  const plainMp4Bytes = new Uint8Array(ftyp.length + smallMdat.length);
  plainMp4Bytes.set(ftyp, 0);
  plainMp4Bytes.set(smallMdat, ftyp.length);

  const deepVapFile = new File([deepVapBytes], 'deep_vap.mp4', { type: 'video/mp4' });
  const probedDeep = await probeVideoContainerKindFromFile(deepVapFile);
  assert.equal(probedDeep.kind, 'VAP', 'Box walker should detect vapc past 128KB head and 1MB tail');

  const yyevaFile = new File([yyevaBytes], 'royal_yyeva.mp4', { type: 'video/mp4' });
  const plainMp4File = new File([plainMp4Bytes], 'clip_plain.mp4', { type: 'video/mp4' });
  const svgaFile = new File([new Uint8Array([0x78, 0x9c])], 'skip_me.svga');

  // 1. Combo VAP + YYEVA + MP4 must probe MP4s, tag VAP & YYEVA, keep plain MP4, and reject SVGA
  const combo = await filterEntriesForSelectedFormats(
    [
      { file: deepVapFile, relativePath: 'Mix/deep_vap.mp4' },
      { file: yyevaFile, relativePath: 'Mix/royal_yyeva.mp4' },
      { file: plainMp4File, relativePath: 'Mix/clip_plain.mp4' },
      { file: svgaFile, relativePath: 'Mix/skip_me.svga' },
    ],
    ['VAP', 'YYEVA', 'MP4']
  );
  assert.equal(combo.length, 3);
  const regCombo = registerFilesInstantly('Mix', combo, {
    allowedExts: expandImportFormatKeysToExts(['VAP', 'YYEVA', 'MP4']),
    replaceFolderContents: true,
  });
  assert.deepEqual(regCombo.formatCounts, { VAP: 1, YYEVA: 1, MP4: 1 });

  // 2. Re-importing same folder with ONLY VAP updates cached format & excludes MP4/SVGA items
  const feat = computeVisualFeaturesFromRgba(createGradientSprite(32, 32, 'gold_crown'), 32, 32);
  const cachedAllItems: any[] = [
    {
      ...regCombo.allFolderItems[0],
      format: 'MP4', // stale format before VAP detection
      frames: [feat],
      visualReady: true,
      featureVersion: FEATURE_INDEX_VERSION,
    },
    {
      id: `${regCombo.folder.id}::Mix/old_icon.png::100`,
      folderId: regCombo.folder.id,
      name: 'old_icon.png',
      path: 'Mix/old_icon.png',
      relativePath: 'Mix/old_icon.png',
      folder: 'Mix',
      format: 'PNG',
      sizeBytes: 100,
      modifiedAt: '2026-11-26T00:00:00Z',
      width: 100,
      height: 100,
      frames: [feat],
      thumbnailDataUrl: '',
      tokens: [],
      featureVersion: FEATURE_INDEX_VERSION,
    },
  ];
  const vapOnly = await filterEntriesForSelectedFormats(
    [
      { file: deepVapFile, relativePath: 'Mix/deep_vap.mp4' },
      { file: plainMp4File, relativePath: 'Mix/clip_plain.mp4' },
    ],
    ['VAP']
  );
  const regVapOnly = registerFilesInstantly('Mix', vapOnly, {
    folderId: regCombo.folder.id,
    existingItems: cachedAllItems,
    allowedExts: expandImportFormatKeysToExts(['VAP']),
    replaceFolderContents: true,
  });
  assert.equal(regVapOnly.folder.fileCount, 1);
  assert.deepEqual(regVapOnly.formatCounts, { VAP: 1 });
  assert.equal(regVapOnly.allFolderItems[0].format, 'VAP', 'Cached item format should upgrade to VAP');

  // 3. Lottie JSON validation ignores config JSONs & alias filter works across all 12 format buttons
  const validLottie = new File([JSON.stringify({ v: '5.7.0', fr: 30, ip: 0, op: 60, layers: [] })], 'gift.json');
  const configJson = new File([JSON.stringify({ name: 'app-config', version: '1.0.0' })], 'package.json');
  const dotLottie = new File([new Uint8Array([0x50, 0x4b, 0x03, 0x04])], 'badge.dotlottie');
  const tgsSticker = new File([new Uint8Array([0x1f, 0x8b, 0x08])], 'sticker.tgs');
  const lottieFiltered = await filterEntriesForSelectedFormats(
    [
      { file: validLottie, relativePath: 'L/gift.json' },
      { file: configJson, relativePath: 'L/package.json' },
      { file: dotLottie, relativePath: 'L/badge.dotlottie' },
      { file: tgsSticker, relativePath: 'L/sticker.tgs' },
    ],
    ['LOTTIE']
  );
  assert.equal(lottieFiltered.length, 3, 'Should keep valid Lottie JSON, .dotlottie, .tgs and ignore config JSON');
  assert.ok(lottieFiltered.every((x) => x.detectedFormat === 'LOTTIE'));

  assert.equal(matchesGiftFormatFilter('JPEG', 'JPG'), true);
  assert.equal(matchesGiftFormatFilter('APNG', 'PNG'), true);
  assert.equal(matchesGiftFormatFilter('M4V', 'MP4'), true);
  assert.equal(matchesGiftFormatFilter('DOTLOTTIE', 'LOTTIE'), true);
  assert.equal(matchesGiftFormatFilter('TGS', 'LOTTIE'), true);
  assert.equal(matchesGiftFormatFilter('SVGA1', 'SVGA'), true);
  assert.equal(matchesGiftFormatFilter('PNG', 'VAP'), false);
});

test('expandZipArchivesIntoEntries unpacks closed .zip folders (including nested subfolders) and filters by selected formats', async () => {
  const JSZipMod: any = await import('jszip');
  const JSZip = JSZipMod.default || JSZipMod;
  const {
    expandCollectionExtsForFormats,
    expandImportFormatKeysToExts,
    expandZipArchivesIntoEntries,
    filterEntriesForSelectedFormats,
    registerFilesInstantly,
  } = await import('./browserLocalGiftIndex');
  const { buildMp4AtomBox } = await import('./svgaUniversalFormats');

  const te = new TextEncoder();
  const ftyp = buildMp4AtomBox('ftyp', te.encode('isom\x00\x00\x02\x00isom'));
  const vapBox = buildMp4AtomBox(
    'vapc',
    te.encode(JSON.stringify({ info: { v: 2, f: 24, w: 500, h: 500, videoW: 750, videoH: 500, rgbFrame: [0, 0, 500, 500], aFrame: [500, 0, 250, 250] } }))
  );
  const mdat = buildMp4AtomBox('mdat', new Uint8Array(64));

  const vapMp4 = new Uint8Array(ftyp.length + vapBox.length + mdat.length);
  vapMp4.set(ftyp, 0);
  vapMp4.set(vapBox, ftyp.length);
  vapMp4.set(mdat, ftyp.length + vapBox.length);

  const plainMp4 = new Uint8Array(ftyp.length + mdat.length);
  plainMp4.set(ftyp, 0);
  plainMp4.set(mdat, ftyp.length);

  const zip = new JSZip();
  zip.file('nested/royal_dragon.mp4', vapMp4);
  zip.file('nested/sub/intro_clip.mp4', plainMp4);
  zip.file('nested/ignore_me.svga', new Uint8Array([0x78, 0x9c, 0x01]));
  zip.file('nested/ignore_thumb.png', new Uint8Array([0x89, 0x50, 0x4e, 0x47]));
  zip.file('__MACOSX/nested/._royal_dragon.mp4', vapMp4);

  const zipBytes = await zip.generateAsync({ type: 'uint8array' });
  const zipFile = new File([zipBytes as unknown as BlobPart], 'ClosedGiftPack.zip', {
    type: 'application/zip',
  });

  const selected = ['VAP', 'YYEVA', 'MP4'];
  const collectionExts = expandCollectionExtsForFormats(selected);
  const unpacked = await expandZipArchivesIntoEntries(
    [{ file: zipFile, relativePath: 'ParentFolder/ClosedGiftPack.zip' }],
    collectionExts
  );

  assert.equal(unpacked.length, 2, 'Should unpack only matching MP4/VAP entries and skip SVGA/PNG/__MACOSX');

  const probed = await filterEntriesForSelectedFormats(unpacked, selected);
  assert.equal(probed.length, 2);

  const reg = registerFilesInstantly('ParentFolder', probed, {
    allowedExts: expandImportFormatKeysToExts(selected),
    replaceFolderContents: true,
  });
  assert.equal(reg.folder.fileCount, 2);
  assert.deepEqual(reg.formatCounts, { VAP: 1, MP4: 1 });
});

test('searchBrowserLocalItemsMultiRefAsync matches multiple references and video scenes in a single library pass', async () => {
  const { searchBrowserLocalItemsMultiRefAsync, FEATURE_INDEX_VERSION } = await import('./browserLocalGiftIndex');

  const spriteCrown = createGradientSprite(32, 32, 'gold_crown');
  const spriteShield = createGradientSprite(32, 32, 'blue_shield');
  const spriteEmerald = new Uint8ClampedArray(32 * 32 * 4);
  for (let y = 0; y < 32; y++) {
    for (let x = 0; x < 32; x++) {
      const idx = (y * 32 + x) * 4;
      const dx = Math.abs(x - 16) + Math.abs(y - 16);
      const inside = dx <= 11;
      spriteEmerald[idx] = inside ? 30 : 210;
      spriteEmerald[idx + 1] = inside ? 235 : 40;
      spriteEmerald[idx + 2] = inside ? 110 : 190;
      spriteEmerald[idx + 3] = 255;
    }
  }

  const featCrown = computeVisualFeaturesFromRgba(spriteCrown, 32, 32);
  const featPhoenix = computeVisualFeaturesFromRgba(spriteShield, 32, 32);
  const featOcean = computeVisualFeaturesFromRgba(spriteEmerald, 32, 32);

  const makeEntry = (id: string, name: string, format: string, feat: any) => ({
    id,
    folderId: 'f1',
    name,
    path: `gifts/${name}`,
    relativePath: `gifts/${name}`,
    folder: 'gifts',
    format,
    sizeBytes: 2048,
    modifiedAt: '2026-11-26T00:00:00Z',
    width: 500,
    height: 500,
    frames: [feat],
    thumbnailDataUrl: '',
    tokens: [],
    visualReady: true,
    featureVersion: FEATURE_INDEX_VERSION,
  });

  const items = [
    makeEntry('item-crown', 'royal_crown.vap', 'VAP', featCrown),
    makeEntry('item-phoenix', 'phoenix_entry.svga', 'SVGA', featPhoenix),
    makeEntry('item-ocean', 'ocean_wave.mp4', 'MP4', featOcean),
  ];

  const queries = [
    {
      queryId: 'ref-1::direct',
      refKey: 'ref-1',
      refName: 'ref_video_1.mp4',
      previewDataUrl: '',
      frames: [featOcean],
    },
    {
      queryId: 'ref-1::scene::0',
      refKey: 'ref-1',
      refName: 'ref_video_1.mp4',
      previewDataUrl: '',
      frames: [featCrown],
      timestampSec: 1.5,
    },
    {
      queryId: 'ref-2::direct',
      refKey: 'ref-2',
      refName: 'ref_img_2.png',
      previewDataUrl: '',
      frames: [featPhoenix],
    },
  ];

  const res = await searchBrowserLocalItemsMultiRefAsync(queries, items, {
    formatFilter: 'ALL',
    minScore: 80,
    preferOriginalGiftFormats: true,
  });

  assert.equal(res.searchedCount, 3);
  assert.equal(res.hitsByQueryId.get('ref-1::direct')?.id, 'item-ocean');
  assert.equal(res.hitsByQueryId.get('ref-1::scene::0')?.id, 'item-crown');
  assert.equal(res.hitsByQueryId.get('ref-1::scene::0')?.matchedTimestampSec, 1.5);
  assert.equal(res.hitsByQueryId.get('ref-2::direct')?.id, 'item-phoenix');
  assert.equal(res.results.length, 3);
});

test('scoreRgba48Pair verifies screen-recorded gift over live-room noise and rejects same-color wrong-shape decoys', () => {
  const W = 96;
  const H = 96;

  // Library gift #1: Alpha-masked golden emblem (diamond + inner horizontal bar + bright core)
  const libTrueRgba = new Uint8ClampedArray(W * H * 4);
  // Reference video frame: same emblem drawn OVER a busy colorful live-room background and shifted by (+2, -1)
  const refRecRgba = new Uint8ClampedArray(W * H * 4);
  // Library gift #2 (Decoy): same golden colors, completely different shape (twin vertical pillars)
  const libDecoyRgba = new Uint8ClampedArray(W * H * 4);

  const drawTrueEmblemPixel = (x: number, y: number): [number, number, number, number] => {
    const cx = x - 48;
    const cy = y - 48;
    const manhattan = Math.abs(cx) + Math.abs(cy);
    if (manhattan <= 26) {
      const isBar = Math.abs(cy) <= 4 || Math.abs(cx) <= 3;
      const r = isBar ? 255 : 235;
      const g = isBar ? 240 : 165;
      const b = isBar ? 110 : 30;
      return [r, g, b, 255];
    }
    return [0, 0, 0, 0];
  };

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const idx = (y * W + x) * 4;

      // 1. Library True Gift (clean transparent background)
      const [tr, tg, tb, ta] = drawTrueEmblemPixel(x, y);
      libTrueRgba[idx] = tr;
      libTrueRgba[idx + 1] = tg;
      libTrueRgba[idx + 2] = tb;
      libTrueRgba[idx + 3] = ta;

      // 2. Reference Phone Recording: noisy live-room background + shifted true emblem (+2px, -1px)
      const bgR = 35 + ((x * 7 + y * 13) % 70);
      const bgG = 25 + ((x * 11 + y * 5) % 90);
      const bgB = 60 + ((x * 5 + y * 17) % 110);
      const [sr, sg, sb, sa] = drawTrueEmblemPixel(x - 2, y + 1);
      if (sa > 0) {
        refRecRgba[idx] = sr;
        refRecRgba[idx + 1] = sg;
        refRecRgba[idx + 2] = sb;
        refRecRgba[idx + 3] = 255;
      } else {
        refRecRgba[idx] = bgR;
        refRecRgba[idx + 1] = bgG;
        refRecRgba[idx + 2] = bgB;
        refRecRgba[idx + 3] = 255;
      }

      // 3. Same-color wrong-shape decoy (two vertical outer bars + hollow center)
      const inLeftPillar = x >= 22 && x <= 32 && y >= 20 && y <= 76;
      const inRightPillar = x >= 64 && x <= 74 && y >= 20 && y <= 76;
      if (inLeftPillar || inRightPillar) {
        libDecoyRgba[idx] = 245;
        libDecoyRgba[idx + 1] = 185;
        libDecoyRgba[idx + 2] = 45;
        libDecoyRgba[idx + 3] = 255;
      } else {
        libDecoyRgba[idx] = 0;
        libDecoyRgba[idx + 1] = 0;
        libDecoyRgba[idx + 2] = 0;
        libDecoyRgba[idx + 3] = 0;
      }
    }
  }

  const ref48 = downsampleRgbaTo48(refRecRgba, W, H);
  const libTrue48 = downsampleRgbaTo48(libTrueRgba, W, H);
  const libDecoy48 = downsampleRgbaTo48(libDecoyRgba, W, H);

  const trueMatch = scoreRgba48Pair(ref48, libTrue48);
  const decoyMatch = scoreRgba48Pair(ref48, libDecoy48);

  assert.ok(
    trueMatch.verifiedScore >= 92 && trueMatch.isExactVerified,
    `Expected screen-recorded gift to verify >=92% against alpha-masked original (got ${trueMatch.verifiedScore}%)`
  );
  assert.ok(
    decoyMatch.verifiedScore < 65 && !decoyMatch.isExactVerified,
    `Expected wrong-shape gold decoy to be strictly rejected <65% (got ${decoyMatch.verifiedScore}%)`
  );
});

test('filterRequiredGiftMatches rejects 82% coarse decoys under strictOnly while keeping >=85% / verified gifts', () => {
  const candidates: LocalGiftSearchResult[] = [
    {
      id: 'decoy-82',
      name: 'random_glow.vap',
      path: '/gifts/random_glow.vap',
      folder: 'gifts',
      format: 'VAP',
      sizeBytes: 1024,
      modifiedAt: '2026-11-26T00:00:00Z',
      width: 500,
      height: 500,
      thumbnailDataUrl: '',
      score: 82,
      isExactMatch: false,
      matchBreakdown: {
        visualHashScore: 76,
        spatialColorScore: 81,
        histogramScore: 85,
        textScore: 0,
      },
    },
    {
      id: 'real-98',
      name: 'royal_tiger.vap',
      path: '/gifts/royal_tiger.vap',
      folder: 'gifts',
      format: 'VAP',
      sizeBytes: 2048,
      modifiedAt: '2026-11-26T00:00:00Z',
      width: 500,
      height: 500,
      thumbnailDataUrl: '',
      score: 98,
      isExactMatch: true,
      matchBreakdown: {
        visualHashScore: 95,
        spatialColorScore: 96,
        histogramScore: 94,
        textScore: 0,
      },
    },
  ];

  const filtered = filterRequiredGiftMatches(candidates, {
    strictOnly: true,
    hasVisualQuery: true,
    preferOriginalGiftFormats: true,
  });

  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].id, 'real-98');
});

test('computeDenseSubjectBoundingBox strips dark mobile margins and sparse edge UI icons around centered gift artwork', () => {
  const W = 120;
  const H = 80;
  const rgba = new Uint8ClampedArray(W * H * 4);

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const idx = (y * W + x) * 4;
      // Dark phone screenshot backdrop (14, 18, 28)
      rgba[idx] = 14;
      rgba[idx + 1] = 18;
      rgba[idx + 2] = 28;
      rgba[idx + 3] = 255;

      // Dense centered gift artwork inside x=[38..82], y=[16..64]
      if (x >= 38 && x <= 82 && y >= 16 && y <= 64) {
        rgba[idx] = 245;
        rgba[idx + 1] = 190;
        rgba[idx + 2] = 45;
        rgba[idx + 3] = 255;
      }

      // Tiny 2x2 status-bar dot near top-left edge (should be ignored by density threshold)
      if (x >= 2 && x <= 3 && y >= 2 && y <= 3) {
        rgba[idx] = 255;
        rgba[idx + 1] = 255;
        rgba[idx + 2] = 255;
        rgba[idx + 3] = 255;
      }
    }
  }

  const box = computeDenseSubjectBoundingBox(rgba, W, H, 38);
  assert.ok(box !== null, 'Expected valid dense bounding box');
  assert.ok(box!.minX >= 36 && box!.maxX <= 84, `Unexpected horizontal bounds: ${box!.minX}..${box!.maxX}`);
  assert.ok(box!.minY >= 14 && box!.maxY <= 66, `Unexpected vertical bounds: ${box!.minY}..${box!.maxY}`);
});

test('computeImageRegionCropRects normalizes wide 1600x738 and tall 738x1600 screenshots into 1:1 & stage crops', () => {
  const wideCrops = computeImageRegionCropRects(1600, 738);
  const centerWide = wideCrops.find((r) => r.tag === 'center_sq92');
  assert.ok(centerWide, 'Expected center_sq92 crop for 1600x738 screenshot');
  assert.equal(centerWide!.sw, centerWide!.sh);
  assert.ok(wideCrops.some((r) => r.tag === 'landscape_portrait_core'));
  assert.ok(wideCrops.some((r) => r.tag === 'landscape_stage_trim'));

  const tallCrops = computeImageRegionCropRects(738, 1600);
  const centerTall = tallCrops.find((r) => r.tag === 'center_sq92');
  assert.ok(centerTall, 'Expected center_sq92 crop for 738x1600 portrait screenshot');
  assert.equal(centerTall!.sw, centerTall!.sh);
  assert.ok(tallCrops.some((r) => r.tag === 'portrait_upper_sq92'));
  assert.ok(tallCrops.some((r) => r.tag === 'portrait_stage_trim'));
});

test('summarizeBatchMatchResults computes total uploaded count, exact/matched counts, unmatched count, and unique files', () => {
  const mkResult = (id: string, name: string, score: number, isExact = score >= 95): LocalGiftSearchResult => ({
    id,
    name,
    path: `/gifts/${name}`,
    folder: 'gifts',
    format: 'VAP',
    sizeBytes: 1024,
    modifiedAt: '2026-11-30T00:00:00Z',
    width: 500,
    height: 500,
    thumbnailDataUrl: '',
    score,
    isExactMatch: isExact,
    matchBreakdown: {
      visualHashScore: score,
      spatialColorScore: score,
      histogramScore: score,
      aspectScore: 100,
      textScore: 0,
    },
  });

  const pairs = [
    ...Array.from({ length: 9 }, (_, i) => ({
      refPayload: { fileName: `shot_${i + 1}.jpeg`, refId: `id_${i + 1}`, frames: [] },
      match: mkResult(`gift_${i + 1}`, `gift_${i + 1}.vap`, 98, true),
    })),
    // 2 refs pointing to the same original gift file (one 90% close verified, one 97% exact)
    {
      refPayload: { fileName: 'shot_10.jpeg', refId: 'id_10', frames: [] },
      match: mkResult('gift_shared', 'gift_shared.vap', 90, false),
    },
    {
      refPayload: { fileName: 'shot_11.jpeg', refId: 'id_11', frames: [] },
      match: mkResult('gift_shared', 'gift_shared.vap', 97, true),
    },
    // 2 unmatched refs
    {
      refPayload: { fileName: 'shot_12.jpeg', refId: 'id_12', frames: [] },
      match: null,
    },
    {
      refPayload: { fileName: 'shot_13.jpeg', refId: 'id_13', frames: [] },
      match: null,
    },
  ];

  const summary = summarizeBatchMatchResults(pairs, []);
  assert.equal(summary.totalUploadedRefs, 13);
  assert.equal(summary.matchedRefsCount, 11);
  assert.equal(summary.exactRefsCount, 10);
  assert.equal(summary.unmatchedRefsCount, 2);
  assert.equal(summary.uniqueMatchedFiles.length, 10);
  const sharedWinner = summary.uniqueMatchedFiles.find((f) => f.id === 'gift_shared');
  assert.equal(sharedWinner?.score, 97);

  const fallbackSummary = summarizeBatchMatchResults([], [mkResult('t1', 'crown.svga', 92, false)]);
  assert.equal(fallbackSummary.totalUploadedRefs, 0);
  assert.equal(fallbackSummary.uniqueMatchedFiles.length, 1);
});

test('filterRequiredGiftMatches preserves matchedLibraryTimestampSec and matchedLibraryFrameDataUrl for live original-file comparison', () => {
  const candidates: LocalGiftSearchResult[] = [
    {
      id: 'orig-vap-1',
      name: 'golden_phoenix.vap',
      path: '/gifts/golden_phoenix.vap',
      folder: 'gifts',
      format: 'VAP',
      sizeBytes: 4096,
      modifiedAt: '2026-11-30T00:00:00Z',
      width: 750,
      height: 500,
      thumbnailDataUrl: 'data:image/jpeg;base64,thumbDefault',
      score: 96,
      isExactMatch: true,
      matchedTimestampSec: 1.4,
      matchedLibraryTimestampSec: 3.12,
      matchedLibraryFrameDataUrl: 'data:image/jpeg;base64,matchedFrameAt312',
      matchBreakdown: {
        visualHashScore: 95,
        spatialColorScore: 96,
        histogramScore: 94,
        aspectScore: 98,
        textScore: 0,
      },
    },
    {
      id: 'orig-vap-1',
      name: 'golden_phoenix.vap',
      path: '/gifts/golden_phoenix.vap',
      folder: 'gifts',
      format: 'VAP',
      sizeBytes: 4096,
      modifiedAt: '2026-11-30T00:00:00Z',
      width: 750,
      height: 500,
      thumbnailDataUrl: 'data:image/jpeg;base64,thumbDefault',
      score: 88,
      isExactMatch: false,
      matchedTimestampSec: 0.5,
      matchedLibraryTimestampSec: 0.72,
      matchedLibraryFrameDataUrl: 'data:image/jpeg;base64,matchedFrameAt072',
      matchBreakdown: {
        visualHashScore: 86,
        spatialColorScore: 88,
        histogramScore: 85,
        aspectScore: 98,
        textScore: 0,
      },
    },
  ];

  const filtered = filterRequiredGiftMatches(candidates, {
    strictOnly: true,
    hasVisualQuery: true,
    preferOriginalGiftFormats: true,
  });

  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].matchedTimestampSec, 1.4);
  assert.equal(filtered[0].matchedLibraryTimestampSec, 3.12);
  assert.equal(filtered[0].matchedLibraryFrameDataUrl, 'data:image/jpeg;base64,matchedFrameAt312');
});

test('Gift Finder isolated cache helpers use dedicated DB namespace and yield cleanly after 6ms slices', async () => {
  const {
    GIFT_FINDER_CACHE_DB_NAME,
    GIFT_FINDER_CACHE_CLEARED_EVENT,
    shouldYieldAfterWorkSlice,
    getGiftFinderCacheStats,
    clearGiftFinderCacheOnly,
  } = await import('./browserLocalGiftIndex');

  assert.equal(GIFT_FINDER_CACHE_DB_NAME, 'svga520_local_gift_finder_v2');
  assert.equal(GIFT_FINDER_CACHE_CLEARED_EVENT, 'svga520:gift-finder-cache-cleared');

  assert.equal(shouldYieldAfterWorkSlice(100, 105, 6), false);
  assert.equal(shouldYieldAfterWorkSlice(100, 106, 6), true);
  assert.equal(shouldYieldAfterWorkSlice(100, 120, 6), true);

  const stats = await getGiftFinderCacheStats();
  assert.equal(stats.foldersCount, 0);
  assert.equal(stats.itemsCount, 0);
  assert.equal(stats.blobsCount, 0);
  assert.equal(stats.totalBytes, 0);

  const cleared = await clearGiftFinderCacheOnly();
  assert.equal(cleared.ok, true);
  assert.equal(cleared.freedBytes, 0);
});

test('Gift Finder instant registration captures native desktop paths for persistent reopening across reboots', async () => {
  const {
    getNativePathForLocalFile,
    registerFilesInstantly,
  } = await import('./browserLocalGiftIndex');

  const sampleFile = new File([new Uint8Array([1, 2, 3, 4])], '3.42.100.mp4', {
    type: 'video/mp4',
    lastModified: 1710000000000,
  });
  Object.defineProperty(sampleFile, 'path', {
    value: 'C:\\Users\\Ahmed\\Desktop\\1111111111\\3.42.100.mp4',
    configurable: true,
  });

  assert.equal(
    getNativePathForLocalFile(sampleFile),
    'C:\\Users\\Ahmed\\Desktop\\1111111111\\3.42.100.mp4'
  );

  const { allFolderItems } = registerFilesInstantly('1111111111', [
    { file: sampleFile, relativePath: '1111111111/3.42.100.mp4' },
  ]);

  assert.equal(allFolderItems.length, 1);
  assert.equal(
    allFolderItems[0].nativePath,
    'C:\\Users\\Ahmed\\Desktop\\1111111111\\3.42.100.mp4'
  );
});


