import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as jszipNs from 'jszip';
import {
  isSafeArchiveEntryPath,
  isValidImageDataUrl,
  isZipMagicBytes,
  packMotionToolsArchive,
  sanitizeArchiveEntrySegment,
  unpackMotionToolsArchive,
} from '../projectArchive';
import { base64 } from '../codecs';
import { DEFAULT_LAYER_TRANSFORM } from '../projectComposer';
import { INITIAL_EDGE_FEATHER } from '../edgeFeather';
import { INITIAL_CHROMA_KEY } from '../chromaKey';

const JSZipCtor: any = (jszipNs as any).default || jszipNs;

const SAMPLE_PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAADElEQVQI12NgYGBgAAAABQABXvMqOgAAAABJRU5ErkJggg==';

describe('projectArchive', () => {
  it('sanitizes archive entry segments and rejects traversal paths', () => {
    assert.equal(sanitizeArchiveEntrySegment('../../etc/passwd'), 'passwd');
    assert.equal(sanitizeArchiveEntrySegment('..'), 'file.bin');
    assert.equal(sanitizeArchiveEntrySegment('frame:01*test?.svga'), 'frame_01_test_.svga');
    assert.equal(isSafeArchiveEntryPath('files/primary/gift.svga'), true);
    assert.equal(isSafeArchiveEntryPath('files/../manifest.json'), false);
    assert.equal(isSafeArchiveEntryPath('/etc/passwd'), false);
    assert.equal(isSafeArchiveEntryPath('C:\\gift.svga'), false);
    assert.equal(isSafeArchiveEntryPath('other/file.bin'), false);
  });

  it('validates image data URLs safely', () => {
    assert.equal(isValidImageDataUrl(SAMPLE_PNG_DATA_URL), true);
    assert.equal(isValidImageDataUrl('data:text/html;base64,PHNjcmlwdD4='), false);
    assert.equal(isValidImageDataUrl('javascript:alert(1)'), false);
  });

  it('packs and unpacks a full v2 ZIP .motiontools archive with all components intact', async () => {
    const primaryBytes = new Uint8Array([0x53, 0x56, 0x47, 0x41, 1, 2, 3, 4]);
    const overlay1Bytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 10, 20, 30, 40]);
    const overlay2Bytes = new Uint8Array([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70]);
    const audioBytes = new Uint8Array([0x49, 0x44, 0x33, 3, 0, 0, 0, 1]);

    const packed = await packMotionToolsArchive({
      source: {
        name: 'royal_gift.svga',
        mime: 'application/octet-stream',
        bytes: primaryBytes,
      },
      settings: {
        w: 750,
        h: 1334,
        fps: 30,
        projectDurationSec: '4.50',
        qual: 95,
        fmt: 'vap',
        lay: 'r',
        fit: 'contain',
        scale: '100',
        mirror: 'none',
        trim: true,
        trimStart: '0.5',
        trimEnd: '4.0',
      },
      stage: {
        giftBg: { type: 'color', val: '#12131f' },
        previewZoom: 1.4,
        userAdjustedZoom: true,
        vapShowMaskGuides: true,
      },
      images: {
        sprite_1: SAMPLE_PNG_DATA_URL,
      },
      hiddenAssetOriginals: {
        sprite_2: SAMPLE_PNG_DATA_URL,
      },
      assetShines: {
        sprite_1: {
          enabled: true,
          preset: 'gold',
          color: '#ffd700',
          angleDeg: 25,
          speed: 1.5,
          widthPct: 30,
          intensity: 80,
          frequency: 'continuous',
          repeatCount: 3,
          doubleBeam: true,
        },
      },
      watermarks: [
        {
          imageKey: 'wm_brand',
          text: 'VIP Designer',
          dataUrl: SAMPLE_PNG_DATA_URL,
          width: 120,
          height: 40,
          x: 100,
          y: 1200,
          scale: 100,
          rotation: 0,
          opacity: 85,
          animWidth: 750,
          animHeight: 1334,
        },
      ],
      composer: {
        activeTargetId: 'sec_2',
        directDragEnabled: true,
        primaryTransform: {
          ...DEFAULT_LAYER_TRANSFORM,
          offsetX: 12,
          offsetY: -24,
          scale: 110,
          rotation: 5,
        },
        overlays: [
          {
            layer: {
              id: 'sec_1',
              name: 'avatar_frame.png',
              format: 'PNG',
              width: 300,
              height: 300,
              fps: 30,
              frames: 1,
              duration: 1,
              zOrder: 'above',
              fitMode: 'contain',
              alphaMode: 'auto',
              transform: {
                ...DEFAULT_LAYER_TRANSFORM,
                offsetY: -150,
                linkFrameAndLayer: true,
                visibilityEnabled: true,
                visibilityStartFrame: 5,
                visibilityEndFrame: 60,
                motionWaypoints: [
                  { frame: 0, offsetX: 0, offsetY: -150, scale: 80, rotation: 0, opacity: 0 },
                  { frame: 15, offsetX: 0, offsetY: -150, scale: 100, rotation: 0, opacity: 100 },
                ],
              },
              isVapMask: true,
              linkedMaskSlotId: 'slot_1',
              maskTag: 'avatar1',
              thumbnailDataUrl: SAMPLE_PNG_DATA_URL,
            },
            file: {
              name: 'avatar_frame.png',
              mime: 'image/png',
              bytes: overlay1Bytes,
            },
          },
          {
            layer: {
              id: 'sec_2',
              name: 'sparkles.mp4',
              format: 'VAP',
              width: 750,
              height: 1334,
              fps: 30,
              frames: 90,
              duration: 3,
              zOrder: 'below',
              fitMode: 'cover',
              alphaMode: 'right',
              transform: { ...DEFAULT_LAYER_TRANSFORM, scale: 105 },
            },
            file: {
              name: 'sparkles.mp4',
              mime: 'video/mp4',
              bytes: overlay2Bytes,
            },
          },
        ],
      },
      effects: {
        edgeFeather: {
          ...INITIAL_EDGE_FEATHER,
          enabled: true,
          topMargin: 20,
          bottomMargin: 15,
        },
        chromaKey: {
          ...INITIAL_CHROMA_KEY,
          enabled: true,
          keyColor: '#00ff00',
          similarity: 44,
        },
      },
      vapMasks: {
        guidesEnabled: true,
        preserveMasksOnExport: true,
        bakeReplacedSlots: true,
        customSlots: [{ srcId: 'slot_1', srcTag: 'avatar1', w: 200, h: 200 }],
        slotOverrides: { slot_1: { zLayer: 'abovePrimary', z: 1 } },
        deletedSlotIds: ['old_0'],
        convertedDummyIds: [],
        dummyMaskErasures: [],
        customSilhouettes: { slot_1: SAMPLE_PNG_DATA_URL },
        replacements: {
          slot_1: { active: true, dataUrl: SAMPLE_PNG_DATA_URL, fitMode: 'cover', useMask: true },
        },
        detectedEmbeddedFrames: [{ id: 'df_1', kind: 'avatar_frame', frame: [100, 100, 200, 200] }],
        embeddedFrameThumbnails: { df_1: SAMPLE_PNG_DATA_URL },
        embeddedFrameOverrides: { df_1: { id: 'df_1', offsetX: 15, scale: 110 } },
      },
      audio: {
        vol: 0.75,
        del: false,
        dirty: true,
        add: {
          name: 'theme.mp3',
          mime: 'audio/mpeg',
          bytes: audioBytes,
        },
      },
    });

    assert.equal(isZipMagicBytes(packed.bytes), true);
    assert.equal(packed.manifest.version, 2);

    const unpacked = await unpackMotionToolsArchive(packed.blob);
    assert.equal(unpacked.version, 2);
    assert.equal(unpacked.source.name, 'royal_gift.svga');
    assert.deepEqual(unpacked.source.bytes, primaryBytes);

    assert.equal(unpacked.settings.w, 750);
    assert.equal(unpacked.settings.trim, true);
    assert.equal(unpacked.stage.previewZoom, 1.4);
    assert.equal(unpacked.stage.giftBg?.val, '#12131f');
    assert.equal(unpacked.images.sprite_1, SAMPLE_PNG_DATA_URL);
    assert.equal(unpacked.hiddenAssetOriginals.sprite_2, SAMPLE_PNG_DATA_URL);
    assert.equal(unpacked.assetShines.sprite_1?.enabled, true);
    assert.equal(unpacked.watermarks.length, 1);
    assert.equal(unpacked.watermarks[0].text, 'VIP Designer');

    assert.equal(unpacked.composer.activeTargetId, 'sec_2');
    assert.equal(unpacked.composer.primaryTransform.offsetY, -24);
    assert.equal(unpacked.composer.overlays.length, 2);
    assert.equal(unpacked.composer.overlays[0].layer.isVapMask, true);
    assert.equal(unpacked.composer.overlays[0].layer.linkedMaskSlotId, 'slot_1');
    assert.equal(unpacked.composer.overlays[0].layer.transform.motionWaypoints?.length, 2);
    assert.deepEqual(unpacked.composer.overlays[0].file?.bytes, overlay1Bytes);
    assert.deepEqual(unpacked.composer.overlays[1].file?.bytes, overlay2Bytes);

    assert.equal(unpacked.effects.edgeFeather?.enabled, true);
    assert.equal(unpacked.effects.edgeFeather?.topMargin, 20);
    assert.equal(unpacked.effects.chromaKey?.enabled, true);
    assert.equal(unpacked.effects.chromaKey?.similarity, 44);

    assert.equal(unpacked.vapMasks?.detectedEmbeddedFrames?.length, 1);
    assert.equal(unpacked.vapMasks?.embeddedFrameOverrides?.df_1?.offsetX, 15);

    assert.equal(unpacked.audio.vol, 0.75);
    assert.equal(unpacked.audio.dirty, true);
    assert.equal(unpacked.audio.add?.name, 'theme.mp3');
    assert.deepEqual(unpacked.audio.add?.bytes, audioBytes);
  });

  it('remains backwards-compatible with legacy JSON v1 .motiontools files', async () => {
    const srcBytes = new Uint8Array([1, 2, 3, 4, 5]);
    const legacyJson = JSON.stringify({
      type: 'MotionToolsProject',
      version: 1,
      source: {
        name: 'legacy.svga',
        mime: 'application/octet-stream',
        data: base64(srcBytes),
      },
      settings: { w: 500, h: 500, fps: 20, fmt: 'mp4' },
      images: { img_1: SAMPLE_PNG_DATA_URL },
      watermarks: [],
      audio: { vol: 1, del: false, dirty: false, add: null },
    });

    const unpacked = await unpackMotionToolsArchive(new TextEncoder().encode(legacyJson));
    assert.equal(unpacked.version, 1);
    assert.equal(unpacked.source.name, 'legacy.svga');
    assert.deepEqual(unpacked.source.bytes, srcBytes);
    assert.equal(unpacked.settings.fmt, 'mp4');
    assert.equal(unpacked.images.img_1, SAMPLE_PNG_DATA_URL);
    assert.equal(unpacked.composer.overlays.length, 0);
  });

  it('rejects malformed archives with unsafe zip paths', async () => {
    const zip = new JSZipCtor();
    zip.file(
      'manifest.json',
      JSON.stringify({
        type: 'MotionToolsProject',
        version: 2,
        source: {
          name: 'bad.svga',
          mime: '',
          entryPath: '../outside.svga',
          size: 4,
        },
        settings: {},
        images: {},
        watermarks: [],
      })
    );
    const bytes = (await zip.generateAsync({ type: 'uint8array' })) as Uint8Array;
    await assert.rejects(() => unpackMotionToolsArchive(bytes), /Not a supported MotionTools project/);
  });
});
