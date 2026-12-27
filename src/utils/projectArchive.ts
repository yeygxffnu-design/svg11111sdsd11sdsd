import * as jszipNs from 'jszip';
import { base64, unbase64 } from './codecs';
import {
  DEFAULT_LAYER_TRANSFORM,
  INITIAL_PROJECT_COMPOSER_STATE,
  LayerShineConfig,
  ProjectLayerTransform,
  SecondaryOverlayLayer,
} from './projectComposer';
import { AppliedWatermarkLayer } from './watermark';
import { EdgeFeatherConfig } from './edgeFeather';
import { ChromaKeyConfig } from './chromaKey';

const JSZipCtor: any = (jszipNs as any).default || jszipNs;

export interface ArchiveBinaryFileEntry {
  name: string;
  mime: string;
  bytes: Uint8Array;
}

export interface ArchiveOverlayInput {
  layer: SecondaryOverlayLayer;
  file?: ArchiveBinaryFileEntry | null;
}

export interface MotionToolsProjectStageState {
  giftBg?: { type: 'color' | 'chk' | 'image'; val: string };
  previewZoom?: number;
  userAdjustedZoom?: boolean;
  vapShowMaskGuides?: boolean;
}

export interface MotionToolsProjectEffectsState {
  edgeFeather?: EdgeFeatherConfig;
  chromaKey?: ChromaKeyConfig;
}

export interface MotionToolsProjectVapMasksState {
  guidesEnabled?: boolean;
  preserveMasksOnExport?: boolean;
  bakeReplacedSlots?: boolean;
  customSlots?: any[];
  slotOverrides?: Record<string, any>;
  deletedSlotIds?: string[];
  convertedDummyIds?: string[];
  dummyMaskErasures?: Array<{
    id: string;
    kind?: string;
    frame?: [number, number, number, number];
    fillRgb?: [number, number, number];
    silBase64?: string;
  }>;
  customSilhouettes?: Record<string, string>;
  replacements?: Record<string, any>;
  detectedEmbeddedFrames?: any[];
  embeddedFrameThumbnails?: Record<string, string>;
  embeddedFrameOverrides?: Record<string, any>;
}

export interface MotionToolsProjectManifestV2 {
  type: 'MotionToolsProject';
  version: 2;
  createdAt: string;
  source: {
    name: string;
    mime: string;
    entryPath: string;
    size: number;
  };
  settings: Record<string, any>;
  stage?: MotionToolsProjectStageState;
  images: Record<string, string>;
  hiddenAssetOriginals?: Record<string, string>;
  assetShines?: Record<string, LayerShineConfig>;
  watermarks: AppliedWatermarkLayer[];
  composer?: {
    activeTargetId: string;
    directDragEnabled: boolean;
    primaryTransform: ProjectLayerTransform;
    overlays: Array<{
      layer: SecondaryOverlayLayer;
      entryPath: string | null;
      mime: string;
      size: number;
    }>;
  };
  effects?: MotionToolsProjectEffectsState;
  vapMasks?: MotionToolsProjectVapMasksState;
  audio?: {
    vol: number;
    del: boolean;
    dirty: boolean;
    add?: {
      name: string;
      mime?: string;
      entryPath: string;
      size: number;
    } | null;
  };
}

export interface PackMotionToolsProjectInput {
  source: ArchiveBinaryFileEntry;
  settings?: Record<string, any>;
  stage?: MotionToolsProjectStageState;
  images?: Record<string, string>;
  hiddenAssetOriginals?: Record<string, string>;
  assetShines?: Record<string, LayerShineConfig>;
  watermarks?: AppliedWatermarkLayer[];
  composer?: {
    activeTargetId?: string;
    directDragEnabled?: boolean;
    primaryTransform?: ProjectLayerTransform;
    overlays?: ArchiveOverlayInput[];
  };
  effects?: MotionToolsProjectEffectsState;
  vapMasks?: MotionToolsProjectVapMasksState;
  audio?: {
    vol?: number;
    del?: boolean;
    dirty?: boolean;
    add?: ArchiveBinaryFileEntry | null;
  };
}

export interface UnpackedMotionToolsProject {
  version: 1 | 2;
  source: ArchiveBinaryFileEntry;
  settings: Record<string, any>;
  stage: MotionToolsProjectStageState;
  images: Record<string, string>;
  hiddenAssetOriginals: Record<string, string>;
  assetShines: Record<string, LayerShineConfig>;
  watermarks: AppliedWatermarkLayer[];
  composer: {
    activeTargetId: string;
    directDragEnabled: boolean;
    primaryTransform: ProjectLayerTransform;
    overlays: Array<{
      layer: SecondaryOverlayLayer;
      file: ArchiveBinaryFileEntry | null;
    }>;
  };
  effects: MotionToolsProjectEffectsState;
  vapMasks: MotionToolsProjectVapMasksState | null;
  audio: {
    vol: number;
    del: boolean;
    dirty: boolean;
    add: ArchiveBinaryFileEntry | null;
  };
}

export function sanitizeArchiveEntrySegment(name: string, fallback = 'file.bin'): string {
  const cleaned = String(name || '')
    .replace(/[\0\r\n\t]+/g, '')
    .replace(/^.*[/\\]/, '')
    .replace(/\.{2,}/g, '.')
    .replace(/^\.+/, '')
    .replace(/[<>:"/\\|?*]/g, '_')
    .trim();
  if (!cleaned) return fallback;
  return cleaned.slice(0, 120);
}

export function isSafeArchiveEntryPath(entryPath: unknown): entryPath is string {
  if (typeof entryPath !== 'string' || !entryPath) return false;
  if (entryPath.startsWith('/') || entryPath.startsWith('\\')) return false;
  if (/^[a-zA-Z]:/.test(entryPath)) return false;
  if (entryPath.includes('\0')) return false;
  const parts = entryPath.split('/');
  if (parts.some((seg) => seg === '' || seg === '.' || seg === '..')) return false;
  return entryPath.startsWith('files/');
}

export function isZipMagicBytes(bytes: Uint8Array): boolean {
  if (!bytes || bytes.length < 4) return false;
  if (bytes[0] !== 0x50 || bytes[1] !== 0x4b) return false;
  return (
    (bytes[2] === 0x03 && bytes[3] === 0x04) ||
    (bytes[2] === 0x05 && bytes[3] === 0x06) ||
    (bytes[2] === 0x07 && bytes[3] === 0x08)
  );
}

export function isValidImageDataUrl(url: unknown): url is string {
  if (typeof url !== 'string') return false;
  return /^data:image\/(?:png|jpeg|jpg|webp|gif|svg\+xml);base64,[a-z0-9+/=\s]+$/i.test(
    url.trim()
  );
}

function stripRuntimeFieldsFromWatermark(wm: AppliedWatermarkLayer): AppliedWatermarkLayer {
  return {
    imageKey: wm.imageKey,
    text: wm.text,
    dataUrl: wm.dataUrl,
    width: wm.width,
    height: wm.height,
    x: wm.x,
    y: wm.y,
    scale: wm.scale,
    rotation: wm.rotation,
    opacity: wm.opacity,
    animWidth: wm.animWidth,
    animHeight: wm.animHeight,
    ...(wm.gridDataUrl ? { gridDataUrl: wm.gridDataUrl, gridOpacity: wm.gridOpacity } : {}),
    ...(wm.antiAiShield !== undefined ? { antiAiShield: wm.antiAiShield } : {}),
    ...(wm.antiAiHardBake !== undefined ? { antiAiHardBake: wm.antiAiHardBake } : {}),
    ...(wm.shine ? { shine: { ...wm.shine } } : {}),
  };
}

function sanitizeOverlayLayerForManifest(layer: SecondaryOverlayLayer): SecondaryOverlayLayer {
  return {
    id: String(layer.id),
    name: String(layer.name || 'layer'),
    format: String(layer.format || 'IMG'),
    width: Number(layer.width) || 100,
    height: Number(layer.height) || 100,
    fps: Number(layer.fps) || 24,
    frames: Number(layer.frames) || 1,
    duration: Number(layer.duration) || 1,
    zOrder: layer.zOrder === 'below' ? 'below' : 'above',
    fitMode: layer.fitMode || 'contain',
    alphaMode: layer.alphaMode || 'auto',
    transform: {
      ...DEFAULT_LAYER_TRANSFORM,
      ...(layer.transform || {}),
    },
    ...(layer.isVapMask ? { isVapMask: true } : {}),
    ...(layer.linkedMaskSlotId ? { linkedMaskSlotId: String(layer.linkedMaskSlotId) } : {}),
    ...(layer.maskTag ? { maskTag: String(layer.maskTag) } : {}),
    ...(layer.thumbnailDataUrl && isValidImageDataUrl(layer.thumbnailDataUrl)
      ? { thumbnailDataUrl: layer.thumbnailDataUrl }
      : {}),
  };
}

function sanitizeEmbeddedFrameOverride(ov: any): Record<string, any> {
  if (!ov || typeof ov !== 'object') return {};
  const copy: Record<string, any> = {
    id: String(ov.id || ''),
    ...(ov.hidden !== undefined ? { hidden: Boolean(ov.hidden) } : {}),
    ...(ov.offsetX !== undefined ? { offsetX: Number(ov.offsetX) || 0 } : {}),
    ...(ov.offsetY !== undefined ? { offsetY: Number(ov.offsetY) || 0 } : {}),
    ...(ov.scale !== undefined ? { scale: Number(ov.scale) || 100 } : {}),
    ...(Array.isArray(ov.customFrame) ? { customFrame: [...ov.customFrame] } : {}),
    ...(typeof ov.replacementDataUrl === 'string' && isValidImageDataUrl(ov.replacementDataUrl)
      ? { replacementDataUrl: ov.replacementDataUrl }
      : {}),
  };
  return copy;
}

export async function packMotionToolsArchive(
  input: PackMotionToolsProjectInput
): Promise<{
  blob: Blob;
  bytes: Uint8Array;
  manifest: MotionToolsProjectManifestV2;
}> {
  if (!input?.source || !(input.source.bytes instanceof Uint8Array) || !input.source.name) {
    throw new Error('Cannot pack project archive without a valid source file');
  }

  const zip = new JSZipCtor();
  const safeSourceName = sanitizeArchiveEntrySegment(input.source.name, 'primary.bin');
  const sourceEntryPath = `files/primary/${safeSourceName}`;
  zip.file(sourceEntryPath, input.source.bytes, { compression: 'STORE' });

  const composerInput = input.composer || {};
  const overlayManifestEntries: NonNullable<MotionToolsProjectManifestV2['composer']>['overlays'] =
    [];

  const rawOverlays = Array.isArray(composerInput.overlays) ? composerInput.overlays : [];
  for (let i = 0; i < rawOverlays.length; i++) {
    const item = rawOverlays[i];
    if (!item?.layer) continue;
    const cleanLayer = sanitizeOverlayLayerForManifest(item.layer);
    let entryPath: string | null = null;
    let mime = '';
    let size = 0;

    if (item.file && item.file.bytes instanceof Uint8Array && item.file.bytes.length > 0) {
      const safeId = sanitizeArchiveEntrySegment(cleanLayer.id, `layer_${i}`);
      const safeOvName = sanitizeArchiveEntrySegment(
        item.file.name || cleanLayer.name,
        `overlay_${i}.bin`
      );
      entryPath = `files/overlays/${i}_${safeId}_${safeOvName}`;
      mime = item.file.mime || '';
      size = item.file.bytes.byteLength;
      zip.file(entryPath, item.file.bytes, { compression: 'STORE' });
    }

    overlayManifestEntries.push({
      layer: cleanLayer,
      entryPath,
      mime,
      size,
    });
  }

  let audioAddManifest: NonNullable<MotionToolsProjectManifestV2['audio']>['add'] = null;
  if (input.audio?.add && input.audio.add.bytes instanceof Uint8Array) {
    const safeAudioName = sanitizeArchiveEntrySegment(input.audio.add.name, 'audio.wav');
    const audioEntryPath = `files/audio/${safeAudioName}`;
    zip.file(audioEntryPath, input.audio.add.bytes, { compression: 'STORE' });
    audioAddManifest = {
      name: input.audio.add.name || safeAudioName,
      mime: input.audio.add.mime || '',
      entryPath: audioEntryPath,
      size: input.audio.add.bytes.byteLength,
    };
  }

  const sanitizedEmbeddedOverrides: Record<string, any> = {};
  if (input.vapMasks?.embeddedFrameOverrides) {
    for (const [fid, ov] of Object.entries(input.vapMasks.embeddedFrameOverrides)) {
      sanitizedEmbeddedOverrides[fid] = sanitizeEmbeddedFrameOverride(ov);
    }
  }

  const sanitizedImages: Record<string, string> = {};
  for (const [k, url] of Object.entries(input.images || {})) {
    if (isValidImageDataUrl(url)) sanitizedImages[k] = url;
  }

  const sanitizedHiddenOriginals: Record<string, string> = {};
  for (const [k, url] of Object.entries(input.hiddenAssetOriginals || {})) {
    if (isValidImageDataUrl(url)) sanitizedHiddenOriginals[k] = url;
  }

  const manifest: MotionToolsProjectManifestV2 = {
    type: 'MotionToolsProject',
    version: 2,
    createdAt: new Date().toISOString(),
    source: {
      name: input.source.name,
      mime: input.source.mime || '',
      entryPath: sourceEntryPath,
      size: input.source.bytes.byteLength,
    },
    settings: { ...(input.settings || {}) },
    ...(input.stage ? { stage: { ...input.stage } } : {}),
    images: sanitizedImages,
    ...(Object.keys(sanitizedHiddenOriginals).length > 0
      ? { hiddenAssetOriginals: sanitizedHiddenOriginals }
      : {}),
    ...(input.assetShines && Object.keys(input.assetShines).length > 0
      ? { assetShines: { ...input.assetShines } }
      : {}),
    watermarks: Array.isArray(input.watermarks)
      ? input.watermarks.filter((w) => w && w.imageKey && w.dataUrl).map(stripRuntimeFieldsFromWatermark)
      : [],
    composer: {
      activeTargetId: composerInput.activeTargetId || 'primary',
      directDragEnabled:
        composerInput.directDragEnabled !== undefined
          ? Boolean(composerInput.directDragEnabled)
          : INITIAL_PROJECT_COMPOSER_STATE.directDragEnabled,
      primaryTransform: {
        ...DEFAULT_LAYER_TRANSFORM,
        ...(composerInput.primaryTransform || {}),
      },
      overlays: overlayManifestEntries,
    },
    ...(input.effects ? { effects: { ...input.effects } } : {}),
    ...(input.vapMasks
      ? {
          vapMasks: {
            ...input.vapMasks,
            ...(input.vapMasks.embeddedFrameOverrides
              ? { embeddedFrameOverrides: sanitizedEmbeddedOverrides }
              : {}),
          },
        }
      : {}),
    audio: {
      vol: Number.isFinite(input.audio?.vol) ? Number(input.audio!.vol) : 1,
      del: Boolean(input.audio?.del),
      dirty: Boolean(input.audio?.dirty),
      add: audioAddManifest,
    },
  };

  zip.file('manifest.json', JSON.stringify(manifest), {
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });

  const bytes = (await zip.generateAsync({ type: 'uint8array' })) as Uint8Array;
  const blob = new Blob([bytes.slice().buffer], { type: 'application/octet-stream' });
  return { blob, bytes, manifest };
}

async function readInputAsUint8Array(fileOrBytes: Blob | Uint8Array | ArrayBuffer): Promise<Uint8Array> {
  if (fileOrBytes instanceof Uint8Array) return fileOrBytes;
  if (fileOrBytes instanceof ArrayBuffer) return new Uint8Array(fileOrBytes);
  return new Uint8Array(await fileOrBytes.arrayBuffer());
}

export async function unpackMotionToolsArchive(
  fileOrBytes: Blob | Uint8Array | ArrayBuffer
): Promise<UnpackedMotionToolsProject> {
  const rawBytes = await readInputAsUint8Array(fileOrBytes);
  if (!rawBytes || rawBytes.length < 2) {
    throw new Error('Not a supported MotionTools project');
  }

  // Case 1: ZIP v2 Archive
  if (isZipMagicBytes(rawBytes)) {
    const zip = await JSZipCtor.loadAsync(rawBytes);
    const manifestEntry = zip.file('manifest.json');
    if (!manifestEntry) {
      throw new Error('Invalid MotionTools archive: missing manifest.json');
    }
    const manifestText = await manifestEntry.async('string');
    const p = JSON.parse(manifestText) as MotionToolsProjectManifestV2;
    if (
      !p ||
      p.type !== 'MotionToolsProject' ||
      p.version !== 2 ||
      !p.source ||
      typeof p.source.name !== 'string' ||
      !isSafeArchiveEntryPath(p.source.entryPath)
    ) {
      throw new Error('Not a supported MotionTools project');
    }

    const srcZipObj = zip.file(p.source.entryPath);
    if (!srcZipObj) {
      throw new Error('Project source binary is missing from archive');
    }
    const srcBytes = (await srcZipObj.async('uint8array')) as Uint8Array;

    const overlays: UnpackedMotionToolsProject['composer']['overlays'] = [];
    for (const ovMeta of p.composer?.overlays || []) {
      if (!ovMeta?.layer) continue;
      let ovFile: ArchiveBinaryFileEntry | null = null;
      if (ovMeta.entryPath && isSafeArchiveEntryPath(ovMeta.entryPath)) {
        const zf = zip.file(ovMeta.entryPath);
        if (zf) {
          const b = (await zf.async('uint8array')) as Uint8Array;
          ovFile = {
            name: ovMeta.layer.name || 'layer.bin',
            mime: ovMeta.mime || '',
            bytes: b,
          };
        }
      }
      overlays.push({
        layer: sanitizeOverlayLayerForManifest(ovMeta.layer),
        file: ovFile,
      });
    }

    let audioAdd: ArchiveBinaryFileEntry | null = null;
    if (p.audio?.add && isSafeArchiveEntryPath(p.audio.add.entryPath)) {
      const af = zip.file(p.audio.add.entryPath);
      if (af) {
        const ab = (await af.async('uint8array')) as Uint8Array;
        audioAdd = {
          name: p.audio.add.name || 'audio.wav',
          mime: p.audio.add.mime || '',
          bytes: ab,
        };
      }
    }

    const images: Record<string, string> = {};
    for (const [k, url] of Object.entries(p.images || {})) {
      if (isValidImageDataUrl(url)) images[k] = url;
    }
    const hiddenAssetOriginals: Record<string, string> = {};
    for (const [k, url] of Object.entries(p.hiddenAssetOriginals || {})) {
      if (isValidImageDataUrl(url)) hiddenAssetOriginals[k] = url;
    }

    return {
      version: 2,
      source: {
        name: p.source.name,
        mime: p.source.mime || '',
        bytes: srcBytes,
      },
      settings: p.settings && typeof p.settings === 'object' ? { ...p.settings } : {},
      stage: p.stage && typeof p.stage === 'object' ? { ...p.stage } : {},
      images,
      hiddenAssetOriginals,
      assetShines: p.assetShines && typeof p.assetShines === 'object' ? { ...p.assetShines } : {},
      watermarks: Array.isArray(p.watermarks) ? p.watermarks : [],
      composer: {
        activeTargetId: p.composer?.activeTargetId || 'primary',
        directDragEnabled:
          p.composer?.directDragEnabled !== undefined
            ? Boolean(p.composer.directDragEnabled)
            : true,
        primaryTransform: {
          ...DEFAULT_LAYER_TRANSFORM,
          ...(p.composer?.primaryTransform || {}),
        },
        overlays,
      },
      effects: p.effects && typeof p.effects === 'object' ? { ...p.effects } : {},
      vapMasks: p.vapMasks && typeof p.vapMasks === 'object' ? { ...p.vapMasks } : null,
      audio: {
        vol: Number.isFinite(p.audio?.vol) ? Number(p.audio!.vol) : 1,
        del: Boolean(p.audio?.del),
        dirty: Boolean(p.audio?.dirty),
        add: audioAdd,
      },
    };
  }

  // Case 2: Legacy JSON v1 (or raw JSON)
  const jsonText = new TextDecoder('utf-8').decode(rawBytes);
  const p = JSON.parse(jsonText);
  if (
    !p ||
    p.type !== 'MotionToolsProject' ||
    (p.version !== 1 && p.version !== 2) ||
    !p.source ||
    typeof p.source.name !== 'string' ||
    typeof p.source.data !== 'string'
  ) {
    throw new Error('Not a supported MotionTools project');
  }

  const images: Record<string, string> = {};
  for (const [k, url] of Object.entries(p.images || {})) {
    if (!isValidImageDataUrl(url)) {
      throw new Error('Invalid project image');
    }
    images[k] = url;
  }

  const hiddenAssetOriginals: Record<string, string> = {};
  for (const [k, url] of Object.entries(p.hiddenAssetOriginals || {})) {
    if (isValidImageDataUrl(url)) hiddenAssetOriginals[k] = url;
  }

  const audio = p.audio || {};
  const audioAdd: ArchiveBinaryFileEntry | null =
    audio.add && typeof audio.add.data === 'string'
      ? {
          name: String(audio.add.name || 'audio.wav'),
          mime: String(audio.add.mime || ''),
          bytes: unbase64(audio.add.data),
        }
      : null;

  return {
    version: p.version === 2 ? 2 : 1,
    source: {
      name: p.source.name,
      mime: String(p.source.mime || ''),
      bytes: unbase64(p.source.data),
    },
    settings: p.settings && typeof p.settings === 'object' ? { ...p.settings } : {},
    stage: p.stage && typeof p.stage === 'object' ? { ...p.stage } : {},
    images,
    hiddenAssetOriginals,
    assetShines: p.assetShines && typeof p.assetShines === 'object' ? { ...p.assetShines } : {},
    watermarks: Array.isArray(p.watermarks) ? p.watermarks : [],
    composer: {
      activeTargetId: p.composer?.activeTargetId || 'primary',
      directDragEnabled:
        p.composer?.directDragEnabled !== undefined ? Boolean(p.composer.directDragEnabled) : true,
      primaryTransform: {
        ...DEFAULT_LAYER_TRANSFORM,
        ...(p.composer?.primaryTransform || {}),
      },
      overlays: [],
    },
    effects: p.effects && typeof p.effects === 'object' ? { ...p.effects } : {},
    vapMasks: p.vapMasks && typeof p.vapMasks === 'object' ? { ...p.vapMasks } : null,
    audio: {
      vol: Number.isFinite(audio.vol) ? Number(audio.vol) : 1,
      del: Boolean(audio.del),
      dirty: Boolean(audio.dirty),
      add: audioAdd,
    },
  };
}

export function serializeUnpackedBytesFallback(bytes: Uint8Array): string {
  return base64(bytes);
}
