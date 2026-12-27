import type { SvgaFrame, SvgaMovie } from '../../utils/codecs';
import type {
  LayerTransform,
  LayerPropertyKeyframes,
  SpriteFrameRange,
} from '../../utils/svgaEditorLogic';
import type { ShineLayerConfig } from '../../utils/svgaShineEngine';

export type AeMaskShapePreset = 'circle' | 'roundedRect' | 'rect' | 'shield' | 'customImage';

export interface AeMaskConfig {
  isMaskSlot: true;
  srcType: 'img' | 'txt';
  shapePreset: AeMaskShapePreset;
  fillColor: string;
  textContent?: string;
  textColor?: string;
  photoDataUrl?: string;
  maskSilhouetteDataUrl?: string;
  fitMode?: 'cover' | 'contain' | 'fitXY';
}

export interface AddedLayer {
  id: string;
  assetKey: string;
  name: string;
  bitmap: ImageBitmap | HTMLCanvasElement;
  originalBitmap?: ImageBitmap | HTMLCanvasElement;
  cloneBaseBitmap?: ImageBitmap | HTMLCanvasElement;
  originalWidth?: number;
  originalHeight?: number;
  pngBytes: Uint8Array;
  dataUrl: string;
  width: number;
  height: number;
  bytes: number;
  transform: LayerTransform;
  inFrame: number;
  outFrame: number;
  copiedFrames?: SvgaFrame[];
  copiedFromKey?: string;
  copiedFromDisplayNum?: number;
  shineConfig?: ShineLayerConfig;
  maskConfig?: AeMaskConfig;
}

export interface ShapeObject {
  id: string;
  assetKey: string;
  type: 'rectangle' | 'ellipse' | 'polygon' | 'path' | 'text';
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
  strokeColor: string;
  strokeWidth: number;
  text?: string;
  fontSize?: number;
  points?: { x: number; y: number }[];
  transform: LayerTransform;
  inFrame: number;
  outFrame: number;
}

export interface MergedGroup {
  id: string;
  name: string;
  spriteIds: string[];
  transform: LayerTransform;
  isUngrouped: boolean;
}

export interface HistorySnapshot {
  docTransform: LayerTransform;
  layerTransforms: Record<string, LayerTransform>;
  layerKeyframes: Record<string, LayerPropertyKeyframes>;
  spriteFrameRanges: Record<number, SpriteFrameRange>;
  hiddenLayerIds: string[];
  deletedSpriteIndices: number[];
  addedLayers: AddedLayer[];
  shapes: ShapeObject[];
  mergedGroups?: MergedGroup[];
  layerOrder?: string[];
}

export interface SvgaAeEditorProps {
  title?: string;
  active?: boolean;
  externalSvgaFile?: File | null;
  onSyncToMotionTools?: (file: File) => void;
  aeModalOpen?: boolean;
  onCloseAeModal?: () => void;
}

export const EMPTY_MOVIE: SvgaMovie = {
  w: 500,
  h: 500,
  fps: 20,
  n: 40,
  im: {},
  sp: [],
};
