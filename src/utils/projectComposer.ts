import { MaskDepthBand, resolveMaskDepthBand } from './vapDynamicMaskPacking';
import { generateStealthWatermarkSpriteKey } from './watermark';
import { UPNG, crc32, readImageDimensionsFromBytes, transformSvgPath2D } from './codecs';

export type AnimationPreset =
  | 'none'
  | 'flyInLeft'
  | 'flyInRight'
  | 'swayRightLeft'
  | 'windBreeze'
  | 'glideRightToLeft'
  | 'glideLeftToRight'
  | 'slideBounceRightLeft'
  | 'dropFromTop'
  | 'riseFromBottom'
  | 'royalEntrance'
  | 'zoomIn'
  | 'elasticBounce'
  | 'rubberSnap'
  | 'popPulse'
  | 'heartbeatPulse'
  | 'breathingAura'
  | 'floatingHover'
  | 'orbitFloat'
  | 'spinFade'
  | 'spiralZoom'
  | 'slideFade'
  | 'flip3DReveal'
  | 'swingPendulum'
  | 'shakeImpact'
  | 'glowFlashReveal'
  | 'neonStrobe'
  | 'cinematicSlam'
  | 'diagonalSwoosh'
  | 'meteorDashRight'
  | 'meteorDashLeft'
  | 'curtainRevealCenter'
  | 'spiralOrbitLand'
  | 'shimmerWaveLoop'
  | 'figureEightOrbit'
  | 'luxuryCrownBob'
  | 'vortexSpinSlow'
  | 'glitchNeonPulse'
  | 'heroShowcaseLoop';

export type LayerShinePreset =
  | 'gold'
  | 'diamond'
  | 'cyan'
  | 'rose'
  | 'emerald'
  | 'rainbow'
  | 'custom';

export type LayerShineFrequency = 'continuous' | 'pulse' | 'sweepOnce' | 'repeat';

export interface LayerShineConfig {
  enabled: boolean;
  preset: LayerShinePreset;
  color: string;
  angleDeg: number;
  speed: number;
  widthPct: number;
  intensity: number;
  frequency?: LayerShineFrequency;
  repeatCount?: number;
  doubleBeam?: boolean;
  edgeSoftnessPct?: number;
  edgeTrimPx?: number;
}

export interface ProjectLayerTransform {
  offsetX: number;
  offsetY: number;
  scale: number;
  rotation: number;
  opacity: number;
  flipH: boolean;
  flipV: boolean;
  visible: boolean;
  animationPreset?: AnimationPreset;
  startFrame?: number;
  endFrame?: number;
  visibilityEnabled?: boolean;
  visibilityStartFrame?: number;
  visibilityEndFrame?: number;
  linkFrameAndLayer?: boolean;
  shine?: LayerShineConfig;
  motionWaypoints?: Array<{
    frame: number;
    offsetX: number;
    offsetY: number;
    scale: number;
    rotation: number;
    opacity: number;
  }>;
}

export type OverlayZOrder = 'above' | 'below';
export type OverlayFitMode = 'contain' | 'cover' | 'stretch' | 'original';
export type OverlayAlphaMode = 'auto' | 'none' | 'right' | 'left' | 'top' | 'bottom';

export interface SecondaryOverlayLayer {
  id: string;
  name: string;
  format: string;
  width: number;
  height: number;
  fps: number;
  frames: number;
  duration: number;
  zOrder: OverlayZOrder;
  fitMode: OverlayFitMode;
  alphaMode: OverlayAlphaMode;
  transform: ProjectLayerTransform;
  isVapMask?: boolean;
  linkedMaskSlotId?: string;
  maskTag?: string;
  replacedAssetKey?: string;
  thumbnailDataUrl?: string;
}

export interface ProjectComposerState {
  primaryTransform: ProjectLayerTransform;
  overlays: SecondaryOverlayLayer[];
  activeTargetId: 'primary' | string;
  directDragEnabled: boolean;
}

export const DEFAULT_LAYER_TRANSFORM: ProjectLayerTransform = {
  offsetX: 0,
  offsetY: 0,
  scale: 100,
  rotation: 0,
  opacity: 100,
  flipH: false,
  flipV: false,
  visible: true,
};

export const INITIAL_PROJECT_COMPOSER_STATE: ProjectComposerState = {
  primaryTransform: { ...DEFAULT_LAYER_TRANSFORM },
  overlays: [],
  activeTargetId: 'primary',
  directDragEnabled: true,
};

export const DEFAULT_LAYER_SHINE_CONFIG: LayerShineConfig = {
  enabled: false,
  preset: 'gold',
  color: '#fde68a',
  angleDeg: 28,
  speed: 1.25,
  widthPct: 28,
  intensity: 85,
  frequency: 'continuous',
  repeatCount: 3,
  doubleBeam: true,
  edgeSoftnessPct: 75,
  edgeTrimPx: 0,
};

export interface ShinePresetMeta {
  id: LayerShinePreset;
  labelAr: string;
  labelEn: string;
  coreColor: string;
  edgeColor: string;
  swatchGradient: string;
}

export const SHINE_COLOR_PRESETS: ShinePresetMeta[] = [
  {
    id: 'gold',
    labelAr: 'ذهبي ملكي',
    labelEn: 'Royal Gold',
    coreColor: '#fffbeb',
    edgeColor: '#fbbf24',
    swatchGradient: 'linear-gradient(135deg, #f59e0b, #fef3c7, #d97706)',
  },
  {
    id: 'diamond',
    labelAr: 'ألماسي أبيض',
    labelEn: 'Diamond White',
    coreColor: '#ffffff',
    edgeColor: '#e2e8f0',
    swatchGradient: 'linear-gradient(135deg, #94a3b8, #ffffff, #cbd5e1)',
  },
  {
    id: 'cyan',
    labelAr: 'سماوي كريستال',
    labelEn: 'Crystal Cyan',
    coreColor: '#f0f9ff',
    edgeColor: '#38bdf8',
    swatchGradient: 'linear-gradient(135deg, #0284c7, #e0f2fe, #38bdf8)',
  },
  {
    id: 'rose',
    labelAr: 'وردي فاخر',
    labelEn: 'Rose Glow',
    coreColor: '#fff1f2',
    edgeColor: '#f472b6',
    swatchGradient: 'linear-gradient(135deg, #db2777, #fce7f3, #f472b6)',
  },
  {
    id: 'emerald',
    labelAr: 'زمردي فخم',
    labelEn: 'Emerald',
    coreColor: '#ecfdf5',
    edgeColor: '#34d399',
    swatchGradient: 'linear-gradient(135deg, #059669, #d1fae5, #34d399)',
  },
  {
    id: 'rainbow',
    labelAr: 'قوس قزح VIP',
    labelEn: 'VIP Rainbow',
    coreColor: '#ffffff',
    edgeColor: '#a855f7',
    swatchGradient: 'linear-gradient(135deg, #f43f5e, #fbbf24, #34d399, #38bdf8, #a855f7)',
  },
  {
    id: 'custom',
    labelAr: 'لون مخصص',
    labelEn: 'Custom Color',
    coreColor: '#ffffff',
    edgeColor: '#a78bfa',
    swatchGradient: 'linear-gradient(135deg, #7c3aed, #f8fafc, #ec4899)',
  },
];

export function clampShineConfig(raw?: Partial<LayerShineConfig> | null): LayerShineConfig {
  const src = raw || {};
  const validPresets: LayerShinePreset[] = [
    'gold',
    'diamond',
    'cyan',
    'rose',
    'emerald',
    'rainbow',
    'custom',
  ];
  const preset: LayerShinePreset = validPresets.includes(src.preset as LayerShinePreset)
    ? (src.preset as LayerShinePreset)
    : DEFAULT_LAYER_SHINE_CONFIG.preset;
  const freq: LayerShineFrequency =
    src.frequency === 'pulse' || src.frequency === 'sweepOnce' || src.frequency === 'repeat'
      ? src.frequency
      : 'continuous';
  const rawAngle = Number(src.angleDeg);
  const rawSpeed = Number(src.speed);
  const rawWidth = Number(src.widthPct);
  const rawInt = Number(src.intensity);
  const rawRepeat = Number(src.repeatCount);
  const rawEdgeSoft = Number(src.edgeSoftnessPct);
  const rawEdgeTrim = Number(src.edgeTrimPx);
  const rawColor = typeof src.color === 'string' && /^#[0-9a-f]{3,8}$/i.test(src.color.trim())
    ? src.color.trim()
    : DEFAULT_LAYER_SHINE_CONFIG.color;
  return {
    enabled: Boolean(src.enabled),
    preset,
    color: rawColor,
    angleDeg: Number.isFinite(rawAngle) ? Math.max(-65, Math.min(65, Math.round(rawAngle))) : DEFAULT_LAYER_SHINE_CONFIG.angleDeg,
    speed: Number.isFinite(rawSpeed) ? Math.max(0.3, Math.min(3.5, Math.round(rawSpeed * 20) / 20)) : DEFAULT_LAYER_SHINE_CONFIG.speed,
    widthPct: Number.isFinite(rawWidth) ? Math.max(8, Math.min(90, Math.round(rawWidth))) : DEFAULT_LAYER_SHINE_CONFIG.widthPct,
    intensity: Number.isFinite(rawInt) ? Math.max(10, Math.min(100, Math.round(rawInt))) : DEFAULT_LAYER_SHINE_CONFIG.intensity,
    frequency: freq,
    repeatCount: Number.isFinite(rawRepeat) ? Math.max(1, Math.min(50, Math.round(rawRepeat))) : (DEFAULT_LAYER_SHINE_CONFIG.repeatCount ?? 3),
    doubleBeam: src.doubleBeam !== undefined ? Boolean(src.doubleBeam) : true,
    edgeSoftnessPct: Number.isFinite(rawEdgeSoft) ? Math.max(0, Math.min(100, Math.round(rawEdgeSoft))) : (DEFAULT_LAYER_SHINE_CONFIG.edgeSoftnessPct ?? 75),
    edgeTrimPx: Number.isFinite(rawEdgeTrim) ? Math.max(0, Math.min(20, Math.round(rawEdgeTrim * 2) / 2)) : 0,
  };
}

/**
 * Computes balanced, studio-grade shine + edge feathering/trimming settings automatically
 * tailored to the project canvas size and playback duration while preserving the active color style.
 */
export function buildAutoProShineConfig(
  current?: Partial<LayerShineConfig> | null,
  context?: { width?: number; height?: number; totalFrames?: number; fps?: number }
): LayerShineConfig {
  const base = clampShineConfig(current || DEFAULT_LAYER_SHINE_CONFIG);
  const maxDim = Math.max(1, Number(context?.width) || 400, Number(context?.height) || 400);
  const autoTrimPx =
    maxDim <= 160 ? 1.0 : maxDim <= 320 ? 1.5 : maxDim <= 640 ? 2.0 : 2.5;
  const totalF = Math.max(1, Number(context?.totalFrames) || 36);
  const fps = Math.max(1, Number(context?.fps) || 20);
  const durSec = totalF / fps;
  const autoSpeed =
    durSec <= 1.2 ? 1.4 : durSec <= 2.6 ? 1.2 : durSec <= 4.5 ? 1.05 : 0.95;

  return clampShineConfig({
    ...base,
    enabled: true,
    angleDeg: 28,
    widthPct: 34,
    intensity: 78,
    speed: autoSpeed,
    frequency: 'continuous',
    doubleBeam: true,
    edgeSoftnessPct: 88,
    edgeTrimPx: autoTrimPx,
  });
}

export function createDefaultLayerTransform(
  overrides?: Partial<ProjectLayerTransform>
): ProjectLayerTransform {
  return {
    ...DEFAULT_LAYER_TRANSFORM,
    ...(overrides || {}),
  };
}

export function hasAnimatedMotion(t: ProjectLayerTransform | null | undefined): boolean {
  if (!t) return false;
  if (t.animationPreset && t.animationPreset !== 'none') return true;
  if (Array.isArray(t.motionWaypoints) && t.motionWaypoints.length > 0) return true;
  if (t.visibilityEnabled) return true;
  if (t.shine?.enabled) return true;
  return false;
}

export function isDefaultLayerTransform(t: ProjectLayerTransform | null | undefined): boolean {
  if (!t) return true;
  if (hasAnimatedMotion(t)) return false;
  return (
    Math.abs(Number(t.offsetX) || 0) < 0.01 &&
    Math.abs(Number(t.offsetY) || 0) < 0.01 &&
    Math.abs((Number(t.scale) || 100) - 100) < 0.01 &&
    Math.abs(Number(t.rotation) || 0) < 0.01 &&
    Math.abs((Number(t.opacity) ?? 100) - 100) < 0.01 &&
    !t.flipH &&
    !t.flipV &&
    t.visible !== false
  );
}

export function hasActiveComposerModifications(
  state: ProjectComposerState | null | undefined,
  assetShines?: Record<string, LayerShineConfig> | null,
  watermarkLayers?: Array<{ shine?: LayerShineConfig }> | null
): boolean {
  if (
    assetShines &&
    Object.values(assetShines).some((sh) => Boolean(sh && sh.enabled))
  ) {
    return true;
  }
  if (
    Array.isArray(watermarkLayers) &&
    watermarkLayers.some((w) => Boolean(w?.shine?.enabled))
  ) {
    return true;
  }
  if (!state) return false;
  if (!isDefaultLayerTransform(state.primaryTransform)) return true;
  const visibleOverlays = (state.overlays || []).filter((o) => o && o.transform?.visible !== false);
  return visibleOverlays.length > 0;
}

export function clampTransformValues(
  t: Partial<ProjectLayerTransform>,
  baseW = 1000,
  baseH = 1000
): ProjectLayerTransform {
  const maxOffX = Math.max(2000, Math.round(baseW * 2));
  const maxOffY = Math.max(2000, Math.round(baseH * 2));
  const rawX = Number(t.offsetX);
  const rawY = Number(t.offsetY);
  const rawScale = Number(t.scale);
  const rawRot = Number(t.rotation);
  const rawOp = Number(t.opacity);

  const clampedWaypoints = Array.isArray(t.motionWaypoints)
    ? t.motionWaypoints.map((wp) => ({
        frame: Math.max(0, Math.round(Number(wp.frame) || 0)),
        offsetX: Number.isFinite(Number(wp.offsetX)) ? Math.max(-maxOffX, Math.min(maxOffX, Math.round(Number(wp.offsetX)))) : 0,
        offsetY: Number.isFinite(Number(wp.offsetY)) ? Math.max(-maxOffY, Math.min(maxOffY, Math.round(Number(wp.offsetY)))) : 0,
        scale: Number.isFinite(Number(wp.scale)) ? Math.max(0.5, Math.min(500, Math.round(Number(wp.scale) * 10) / 10)) : 100,
        rotation: Number.isFinite(Number(wp.rotation)) ? Math.max(-3600, Math.min(3600, Math.round(Number(wp.rotation)))) : 0,
        opacity: Number.isFinite(Number(wp.opacity)) ? Math.max(0, Math.min(100, Math.round(Number(wp.opacity)))) : 100,
      }))
    : undefined;

  return {
    offsetX: Number.isFinite(rawX) ? Math.max(-maxOffX, Math.min(maxOffX, Math.round(rawX))) : 0,
    offsetY: Number.isFinite(rawY) ? Math.max(-maxOffY, Math.min(maxOffY, Math.round(rawY))) : 0,
    scale: Number.isFinite(rawScale) ? Math.max(0.5, Math.min(500, Math.round(rawScale * 10) / 10)) : 100,
    rotation: Number.isFinite(rawRot) ? Math.max(-180, Math.min(180, Math.round(rawRot))) : 0,
    opacity: Number.isFinite(rawOp) ? Math.max(0, Math.min(100, Math.round(rawOp))) : 100,
    flipH: Boolean(t.flipH),
    flipV: Boolean(t.flipV),
    visible: t.visible !== undefined ? Boolean(t.visible) : true,
    ...(t.animationPreset !== undefined ? { animationPreset: t.animationPreset } : {}),
    ...(t.startFrame !== undefined ? { startFrame: Math.max(0, Math.round(Number(t.startFrame) || 0)) } : {}),
    ...(t.endFrame !== undefined ? { endFrame: Math.max(1, Number.isFinite(Number(t.endFrame)) ? Math.round(Number(t.endFrame)) : 30) } : {}),
    ...(t.visibilityEnabled !== undefined ? { visibilityEnabled: Boolean(t.visibilityEnabled) } : {}),
    ...(t.visibilityStartFrame !== undefined
      ? { visibilityStartFrame: Math.max(0, Math.round(Number(t.visibilityStartFrame) || 0)) }
      : {}),
    ...(t.visibilityEndFrame !== undefined
      ? {
          visibilityEndFrame: Math.max(
            0,
            Number.isFinite(Number(t.visibilityEndFrame)) ? Math.round(Number(t.visibilityEndFrame)) : 30
          ),
        }
      : {}),
    ...(t.linkFrameAndLayer !== undefined ? { linkFrameAndLayer: Boolean(t.linkFrameAndLayer) } : {}),
    ...(t.shine !== undefined ? { shine: clampShineConfig(t.shine) } : {}),
    ...(clampedWaypoints !== undefined ? { motionWaypoints: clampedWaypoints } : {}),
  };
}

export function nudgeLayerTransform(
  t: ProjectLayerTransform,
  dx: number,
  dy: number,
  baseW = 1000,
  baseH = 1000
): ProjectLayerTransform {
  return clampTransformValues(
    {
      ...t,
      offsetX: (Number(t.offsetX) || 0) + dx,
      offsetY: (Number(t.offsetY) || 0) + dy,
    },
    baseW,
    baseH
  );
}

/**
 * Moves a secondary overlay layer up by 1 step in visual Z-order stack.
 * If moving past the top of 'below' layers, transitions seamlessly to 'above' layers!
 */
export function moveOverlayLayerUp(
  state: ProjectComposerState,
  targetId: string
): ProjectComposerState {
  if (!state || !Array.isArray(state.overlays) || state.overlays.length === 0) return state;
  const idx = state.overlays.findIndex((o) => o.id === targetId);
  if (idx === -1) return state;

  const overlays = [...state.overlays];
  const target = { ...overlays[idx] };
  const isBelow = target.zOrder === 'below';

  if (isBelow) {
    let nextBelowIdx = -1;
    for (let i = idx + 1; i < overlays.length; i++) {
      if (overlays[i].zOrder === 'below') {
        nextBelowIdx = i;
        break;
      }
    }

    if (nextBelowIdx !== -1) {
      const temp = overlays[idx];
      overlays[idx] = overlays[nextBelowIdx];
      overlays[nextBelowIdx] = temp;
    } else {
      // Top 'below' layer -> promote to 'above' (moves right above primary project)
      target.zOrder = 'above';
      overlays.splice(idx, 1);
      const firstAboveIdx = overlays.findIndex((o) => (o.zOrder || 'above') === 'above');
      if (firstAboveIdx !== -1) {
        overlays.splice(firstAboveIdx, 0, target);
      } else {
        overlays.push(target);
      }
    }
  } else {
    // 'above' layer
    let nextAboveIdx = -1;
    for (let i = idx + 1; i < overlays.length; i++) {
      if ((overlays[i].zOrder || 'above') === 'above') {
        nextAboveIdx = i;
        break;
      }
    }

    if (nextAboveIdx !== -1) {
      const temp = overlays[idx];
      overlays[idx] = overlays[nextAboveIdx];
      overlays[nextAboveIdx] = temp;
    }
  }

  return {
    ...state,
    activeTargetId: targetId,
    overlays,
  };
}

/**
 * Moves a secondary overlay layer down by 1 step in visual Z-order stack.
 * If moving below the bottom of 'above' layers, transitions seamlessly to 'below' layers!
 */
export function moveOverlayLayerDown(
  state: ProjectComposerState,
  targetId: string
): ProjectComposerState {
  if (!state || !Array.isArray(state.overlays) || state.overlays.length === 0) return state;
  const idx = state.overlays.findIndex((o) => o.id === targetId);
  if (idx === -1) return state;

  const overlays = [...state.overlays];
  const target = { ...overlays[idx] };
  const isAbove = (target.zOrder || 'above') === 'above';

  if (isAbove) {
    let prevAboveIdx = -1;
    for (let i = idx - 1; i >= 0; i--) {
      if ((overlays[i].zOrder || 'above') === 'above') {
        prevAboveIdx = i;
        break;
      }
    }

    if (prevAboveIdx !== -1) {
      const temp = overlays[idx];
      overlays[idx] = overlays[prevAboveIdx];
      overlays[prevAboveIdx] = temp;
    } else {
      // Lowest 'above' layer -> demote to 'below' (moves right below primary project)
      target.zOrder = 'below';
      overlays.splice(idx, 1);
      let lastBelowIdx = -1;
      for (let i = overlays.length - 1; i >= 0; i--) {
        if (overlays[i].zOrder === 'below') {
          lastBelowIdx = i;
          break;
        }
      }
      if (lastBelowIdx !== -1) {
        overlays.splice(lastBelowIdx + 1, 0, target);
      } else {
        overlays.unshift(target);
      }
    }
  } else {
    // 'below' layer
    let prevBelowIdx = -1;
    for (let i = idx - 1; i >= 0; i--) {
      if (overlays[i].zOrder === 'below') {
        prevBelowIdx = i;
        break;
      }
    }

    if (prevBelowIdx !== -1) {
      const temp = overlays[idx];
      overlays[idx] = overlays[prevBelowIdx];
      overlays[prevBelowIdx] = temp;
    }
  }

  return {
    ...state,
    activeTargetId: targetId,
    overlays,
  };
}

/**
 * Brings a layer to the absolute top of the stack (front-most of all layers).
 */
export function moveOverlayLayerToTop(
  state: ProjectComposerState,
  targetId: string
): ProjectComposerState {
  if (!state || !Array.isArray(state.overlays) || state.overlays.length === 0) return state;
  const idx = state.overlays.findIndex((o) => o.id === targetId);
  if (idx === -1) return state;

  const overlays = [...state.overlays];
  const [target] = overlays.splice(idx, 1);
  target.zOrder = 'above';
  overlays.push(target);

  return {
    ...state,
    activeTargetId: targetId,
    overlays,
  };
}

/**
 * Sends a layer to the absolute bottom of the stack (back-most of all layers).
 */
export function moveOverlayLayerToBottom(
  state: ProjectComposerState,
  targetId: string
): ProjectComposerState {
  if (!state || !Array.isArray(state.overlays) || state.overlays.length === 0) return state;
  const idx = state.overlays.findIndex((o) => o.id === targetId);
  if (idx === -1) return state;

  const overlays = [...state.overlays];
  const [target] = overlays.splice(idx, 1);
  target.zOrder = 'below';
  overlays.unshift(target);

  return {
    ...state,
    activeTargetId: targetId,
    overlays,
  };
}

export interface UnifiedStackItem {
  id: string;
  name: string;
  type: 'primary' | 'overlay';
  zOrder: 'above' | 'primary' | 'below';
  format?: string;
  visible: boolean;
  overlay?: SecondaryOverlayLayer;
}

export function getUnifiedVisualLayerStack(
  state: ProjectComposerState,
  primaryName = 'المشروع الأساسي الرئيسي'
): UnifiedStackItem[] {
  if (!state) return [];
  const overlays = state.overlays || [];

  const aboveItems: UnifiedStackItem[] = overlays
    .filter((o) => (o.zOrder || 'above') === 'above')
    .map((o) => ({
      id: o.id,
      name: o.name,
      type: 'overlay' as const,
      zOrder: 'above' as const,
      format: o.format,
      visible: o.transform?.visible !== false,
      overlay: o,
    }))
    .reverse();

  const primaryItem: UnifiedStackItem = {
    id: 'primary',
    name: primaryName,
    type: 'primary' as const,
    zOrder: 'primary' as const,
    visible: state.primaryTransform?.visible !== false,
  };

  const belowItems: UnifiedStackItem[] = overlays
    .filter((o) => o.zOrder === 'below')
    .map((o) => ({
      id: o.id,
      name: o.name,
      type: 'overlay' as const,
      zOrder: 'below' as const,
      format: o.format,
      visible: o.transform?.visible !== false,
      overlay: o,
    }))
    .reverse();

  return [...aboveItems, primaryItem, ...belowItems];
}

export interface ComputedLayerBox {
  centerX: number;
  centerY: number;
  drawWidth: number;
  drawHeight: number;
  scaleX: number;
  scaleY: number;
  rotationRad: number;
  opacity: number;
  visible: boolean;
}

/**
 * Computes the exact placement geometry on a target canvas of size (targetW x targetH)
 * given the base project dimensions (baseW x baseH) and the layer's intrinsic size (sourceW x sourceH).
 */
export function computeLayerDrawGeometry(
  sourceW: number,
  sourceH: number,
  baseW: number,
  baseH: number,
  targetW: number,
  targetH: number,
  fitMode: OverlayFitMode,
  transform: ProjectLayerTransform
): ComputedLayerBox {
  const safeBaseW = Math.max(1, baseW || targetW || 1);
  const safeBaseH = Math.max(1, baseH || targetH || 1);
  const safeSrcW = Math.max(1, sourceW || safeBaseW);
  const safeSrcH = Math.max(1, sourceH || safeBaseH);
  const safeTargetW = Math.max(1, targetW || safeBaseW);
  const safeTargetH = Math.max(1, targetH || safeBaseH);

  let fittedW = safeTargetW;
  let fittedH = safeTargetH;

  if (fitMode === 'contain') {
    const r = Math.min(safeTargetW / safeSrcW, safeTargetH / safeSrcH);
    fittedW = safeSrcW * r;
    fittedH = safeSrcH * r;
  } else if (fitMode === 'cover') {
    const r = Math.max(safeTargetW / safeSrcW, safeTargetH / safeSrcH);
    fittedW = safeSrcW * r;
    fittedH = safeSrcH * r;
  } else if (fitMode === 'original') {
    fittedW = safeSrcW * (safeTargetW / safeBaseW);
    fittedH = safeSrcH * (safeTargetH / safeBaseH);
  }

  const scaleRatio = Math.max(0.005, Math.min(5, (Number(transform?.scale) || 100) / 100));
  const drawWidth = fittedW * scaleRatio;
  const drawHeight = fittedH * scaleRatio;

  const dx = (Number(transform?.offsetX) || 0) * (safeTargetW / safeBaseW);
  const dy = (Number(transform?.offsetY) || 0) * (safeTargetH / safeBaseH);

  const centerX = safeTargetW / 2 + dx;
  const centerY = safeTargetH / 2 + dy;

  const scaleX = transform?.flipH ? -1 : 1;
  const scaleY = transform?.flipV ? -1 : 1;
  const rotationRad = ((Number(transform?.rotation) || 0) * Math.PI) / 180;
  const opacity = Math.max(0, Math.min(1, (Number(transform?.opacity ?? 100) || 0) / 100));
  const visible = transform?.visible !== false && opacity > 0.001;

  return {
    centerX,
    centerY,
    drawWidth,
    drawHeight,
    scaleX,
    scaleY,
    rotationRad,
    opacity,
    visible,
  };
}

export function buildPrimaryPreviewCssTransform(
  transform: ProjectLayerTransform,
  baseW: number,
  baseH: number,
  globalScalePercent = 100,
  globalMirror: 'none' | 'horizontal' | 'vertical' = 'none'
): { transform: string; opacity: string; visibility: string } {
  const safeBaseW = Math.max(1, baseW || 1);
  const safeBaseH = Math.max(1, baseH || 1);
  const pctX = ((Number(transform?.offsetX) || 0) / safeBaseW) * 100;
  const pctY = ((Number(transform?.offsetY) || 0) / safeBaseH) * 100;

  const userScale = Math.max(0.05, Math.min(5, (Number(transform?.scale) || 100) / 100));
  const globalScale = Math.max(0.01, (Number(globalScalePercent) || 100) / 100);
  const totalScale = userScale * globalScale;

  let flipSignX = transform?.flipH ? -1 : 1;
  let flipSignY = transform?.flipV ? -1 : 1;
  if (globalMirror === 'horizontal') flipSignX *= -1;
  if (globalMirror === 'vertical') flipSignY *= -1;

  const scaleX = totalScale * flipSignX;
  const scaleY = totalScale * flipSignY;
  const rot = Number(transform?.rotation) || 0;
  const opacityVal = Math.max(0, Math.min(1, (Number(transform?.opacity ?? 100) || 0) / 100));

  const parts: string[] = [];
  if (pctX !== 0 || pctY !== 0) {
    parts.push(`translate(${pctX.toFixed(3)}%, ${pctY.toFixed(3)}%)`);
  }
  if (rot !== 0) {
    parts.push(`rotate(${rot}deg)`);
  }
  if (scaleX !== 1 || scaleY !== 1) {
    parts.push(`scale(${scaleX.toFixed(4)}, ${scaleY.toFixed(4)})`);
  }

  return {
    transform: parts.length > 0 ? parts.join(' ') : 'none',
    opacity: String(opacityVal),
    visibility: transform?.visible !== false && opacityVal > 0.001 ? 'visible' : 'hidden',
  };
}

export interface PrimaryStagePreviewLayout {
  elemDisplayW: number;
  elemDisplayH: number;
  fitW: number;
  fitH: number;
  dxDisplay: number;
  dyDisplay: number;
  scaleX: number;
  scaleY: number;
  rotationDeg: number;
  transform: string;
  opacity: string;
  visibility: string;
}

/**
 * Computes exact preview sizing and CSS transform for the primary stage element inside `#view`
 * so `stretch` / `contain` / `cover`, `#scale`, `#mirror`, `#w`/`#h`, and Project Composer
 * transforms match `contentDraw(raw, ctx, targetW, targetH)` 1:1.
 */
export function computePrimaryStagePreviewLayout(params: {
  baseW: number;
  baseH: number;
  targetW: number;
  targetH: number;
  displayW: number;
  displayH: number;
  fitMode?: 'stretch' | 'contain' | 'cover';
  transform?: ProjectLayerTransform;
  globalScalePercent?: number;
  globalMirror?: 'none' | 'horizontal' | 'vertical';
}): PrimaryStagePreviewLayout {
  const safeBaseW = Math.max(1, Number(params.baseW) || 1);
  const safeBaseH = Math.max(1, Number(params.baseH) || 1);
  const safeTargetW = Math.max(1, Number(params.targetW) || safeBaseW);
  const safeTargetH = Math.max(1, Number(params.targetH) || safeBaseH);
  const safeDisplayW = Math.max(1, Number(params.displayW) || safeTargetW);
  const safeDisplayH = Math.max(1, Number(params.displayH) || safeTargetH);
  const fitMode = params.fitMode || 'stretch';
  const tr = params.transform || DEFAULT_LAYER_TRANSFORM;

  let fitW = safeTargetW;
  let fitH = safeTargetH;
  if (fitMode === 'contain') {
    const r = Math.min(safeTargetW / safeBaseW, safeTargetH / safeBaseH);
    fitW = safeBaseW * r;
    fitH = safeBaseH * r;
  } else if (fitMode === 'cover') {
    const r = Math.max(safeTargetW / safeBaseW, safeTargetH / safeBaseH);
    fitW = safeBaseW * r;
    fitH = safeBaseH * r;
  }

  const elemDisplayW = Math.max(1, (fitW / safeTargetW) * safeDisplayW);
  const elemDisplayH = Math.max(1, (fitH / safeTargetH) * safeDisplayH);

  const dxDisplay = ((Number(tr.offsetX) || 0) / safeBaseW) * safeDisplayW;
  const dyDisplay = ((Number(tr.offsetY) || 0) / safeBaseH) * safeDisplayH;

  const userScale = Math.max(0.05, Math.min(5, (Number(tr.scale) || 100) / 100));
  const globalScale = Math.max(0.01, (Number(params.globalScalePercent) || 100) / 100);
  const totalScale = userScale * globalScale;

  let flipSignX = tr.flipH ? -1 : 1;
  let flipSignY = tr.flipV ? -1 : 1;
  if (params.globalMirror === 'horizontal') flipSignX *= -1;
  if (params.globalMirror === 'vertical') flipSignY *= -1;

  const scaleX = totalScale * flipSignX;
  const scaleY = totalScale * flipSignY;
  const rotationDeg = Number(tr.rotation) || 0;
  const opacityVal = Math.max(0, Math.min(1, (Number(tr.opacity ?? 100) || 0) / 100));

  const parts: string[] = ['translate(-50%, -50%)'];
  if (Math.abs(dxDisplay) > 0.01 || Math.abs(dyDisplay) > 0.01) {
    parts.push(`translate(${dxDisplay.toFixed(2)}px, ${dyDisplay.toFixed(2)}px)`);
  }
  if (Math.abs(rotationDeg) > 0.001) {
    parts.push(`rotate(${rotationDeg}deg)`);
  }
  if (Math.abs(scaleX - 1) > 0.0001 || Math.abs(scaleY - 1) > 0.0001) {
    parts.push(`scale(${scaleX.toFixed(4)}, ${scaleY.toFixed(4)})`);
  }

  return {
    elemDisplayW,
    elemDisplayH,
    fitW,
    fitH,
    dxDisplay,
    dyDisplay,
    scaleX,
    scaleY,
    rotationDeg,
    transform: parts.join(' '),
    opacity: String(opacityVal),
    visibility: tr.visible !== false && opacityVal > 0.001 ? 'visible' : 'hidden',
  };
}

export type AffineMatrix = [number, number, number, number, number, number];

export function multiplyAffine(m1: AffineMatrix, m2: AffineMatrix): AffineMatrix {
  const [a1, b1, c1, d1, tx1, ty1] = m1;
  const [a2, b2, c2, d2, tx2, ty2] = m2;
  return [
    Number((a1 * a2 + c1 * b2).toFixed(6)),
    Number((b1 * a2 + d1 * b2).toFixed(6)),
    Number((a1 * c2 + c1 * d2).toFixed(6)),
    Number((b1 * c2 + d1 * d2).toFixed(6)),
    Number((a1 * tx2 + c1 * ty2 + tx1).toFixed(4)),
    Number((b1 * tx2 + d1 * ty2 + ty1).toFixed(4)),
  ];
}

/**
 * Computes the 2D affine matrix [a, b, c, d, tx, ty] for the primary project transform
 * mapping from original movie coordinates (0..baseW, 0..baseH) to target canvas (0..targetW, 0..targetH).
 */
export function buildPrimaryProjectAffineMatrix(
  baseW: number,
  baseH: number,
  targetW: number,
  targetH: number,
  primaryTransform: ProjectLayerTransform = DEFAULT_LAYER_TRANSFORM,
  globalScalePercent = 100,
  globalMirror: 'none' | 'horizontal' | 'vertical' = 'none',
  fitMode: 'stretch' | 'contain' | 'cover' = 'stretch'
): AffineMatrix {
  const safeBaseW = Math.max(1, baseW || targetW || 1);
  const safeBaseH = Math.max(1, baseH || targetH || 1);
  const safeTargetW = Math.max(1, targetW || safeBaseW);
  const safeTargetH = Math.max(1, targetH || safeBaseH);

  let scaleRatioX = safeTargetW / safeBaseW;
  let scaleRatioY = safeTargetH / safeBaseH;
  if (fitMode === 'contain') {
    const r = Math.min(scaleRatioX, scaleRatioY);
    scaleRatioX = r;
    scaleRatioY = r;
  } else if (fitMode === 'cover') {
    const r = Math.max(scaleRatioX, scaleRatioY);
    scaleRatioX = r;
    scaleRatioY = r;
  }

  const stageRatioX = safeTargetW / safeBaseW;
  const stageRatioY = safeTargetH / safeBaseH;

  const userScale = Math.max(0.05, Math.min(5, (Number(primaryTransform?.scale) || 100) / 100));
  const globalScale = Math.max(0.01, (Number(globalScalePercent) || 100) / 100);
  const totalScale = userScale * globalScale;

  let flipSignX = (primaryTransform?.flipH ? -1 : 1);
  let flipSignY = (primaryTransform?.flipV ? -1 : 1);
  if (globalMirror === 'horizontal') flipSignX *= -1;
  if (globalMirror === 'vertical') flipSignY *= -1;

  const sx = totalScale * flipSignX * scaleRatioX;
  const sy = totalScale * flipSignY * scaleRatioY;

  const rotRad = ((Number(primaryTransform?.rotation) || 0) * Math.PI) / 180;
  const cos = Math.cos(rotRad);
  const sin = Math.sin(rotRad);

  const a = cos * sx;
  const b = sin * sx;
  const c = -sin * sy;
  const d = cos * sy;

  const dx = (Number(primaryTransform?.offsetX) || 0) * stageRatioX;
  const dy = (Number(primaryTransform?.offsetY) || 0) * stageRatioY;

  const originX = safeBaseW / 2;
  const originY = safeBaseH / 2;
  const pivotX = safeTargetW / 2 + dx;
  const pivotY = safeTargetH / 2 + dy;

  const tx = a * -originX + c * -originY + pivotX;
  const ty = b * -originX + d * -originY + pivotY;

  return [
    Number(a.toFixed(6)),
    Number(b.toFixed(6)),
    Number(c.toFixed(6)),
    Number(d.toFixed(6)),
    Number(tx.toFixed(4)),
    Number(ty.toFixed(4)),
  ];
}

/**
 * Computes the 2D affine matrix mapping an overlay layer of size (sourceW x sourceH)
 * onto a target canvas of size (targetW x targetH) based on fit mode and layer transform.
 */
export function buildOverlayLayerAffineMatrix(
  sourceW: number,
  sourceH: number,
  baseW: number,
  baseH: number,
  targetW: number,
  targetH: number,
  fitMode: OverlayFitMode,
  transform: ProjectLayerTransform = DEFAULT_LAYER_TRANSFORM
): {
  matrix: AffineMatrix;
  opacity: number;
  visible: boolean;
} {
  const geom = computeLayerDrawGeometry(
    sourceW,
    sourceH,
    baseW,
    baseH,
    targetW,
    targetH,
    fitMode,
    transform
  );

  const safeSrcW = Math.max(1, sourceW);
  const safeSrcH = Math.max(1, sourceH);

  const sx = (geom.drawWidth / safeSrcW) * geom.scaleX;
  const sy = (geom.drawHeight / safeSrcH) * geom.scaleY;

  const cos = Math.cos(geom.rotationRad);
  const sin = Math.sin(geom.rotationRad);

  const a = cos * sx;
  const b = sin * sx;
  const c = -sin * sy;
  const d = cos * sy;

  const originX = safeSrcW / 2;
  const originY = safeSrcH / 2;

  const tx = a * -originX + c * -originY + geom.centerX;
  const ty = b * -originX + d * -originY + geom.centerY;

  return {
    matrix: [
      Number(a.toFixed(6)),
      Number(b.toFixed(6)),
      Number(c.toFixed(6)),
      Number(d.toFixed(6)),
      Number(tx.toFixed(4)),
      Number(ty.toFixed(4)),
    ],
    opacity: geom.opacity,
    visible: geom.visible,
  };
}

export interface ComposeDecomposedSvgaOptions {
  targetW?: number;
  targetH?: number;
  targetFps?: number;
  globalScalePercent?: number;
  globalMirror?: 'none' | 'horizontal' | 'vertical';
  fitMode?: 'stretch' | 'contain' | 'cover';
  imageReplacements?: Record<string, Uint8Array>;
  overlayMovies?: Map<string, any>;
  overlayRenderedFrames?: Map<
    string,
    { width: number; height: number; frames: Uint8Array[] }
  >;
  maskSprites?: Array<{
    id: string;
    x: number;
    y: number;
    w: number;
    h: number;
    z: number;
    zLayer?: MaskDepthBand;
    clipPath?: string;
    motionTransform?: ProjectLayerTransform;
    perFrameRects?: Array<{
      visible: boolean;
      frame: [number, number, number, number];
      mt?: number;
    }>;
    pngBytes: Uint8Array;
  }>;
  watermarkSprites?: Array<{
    imageKey: string;
    x: number;
    y: number;
    width: number;
    height: number;
    scale: number;
    rotation: number;
    opacity: number;
    animWidth?: number;
    animHeight?: number;
    pngBytes: Uint8Array;
    gridPngBytes?: Uint8Array;
    gridOpacity?: number;
    antiAiShield?: boolean;
  }>;
  primaryShineFrames?: Uint8Array[];
  overlayShineFrames?: Map<string, { width: number; height: number; frames: Uint8Array[] }>;
  maskShineFrames?: Map<string, Uint8Array[]>;
  assetShineFrames?: Map<string, Uint8Array[]>;
  watermarkShineFrames?: Map<string, Uint8Array[]>;
  primaryShineCroppedFrames?: Array<CroppedShineFrameItem | null | undefined>;
  overlayShineCroppedFrames?: Map<string, Array<CroppedShineFrameItem | null | undefined>>;
  maskShineCroppedFrames?: Map<string, Array<CroppedShineFrameItem | null | undefined>>;
  assetShineCroppedFrames?: Map<string, Array<CroppedShineFrameItem | null | undefined>>;
  watermarkShineCroppedFrames?: Map<string, Array<CroppedShineFrameItem | null | undefined>>;
  primaryShineSpec?: UnifiedShineSpec;
  overlayShineSpecs?: Map<string, UnifiedShineSpec>;
  maskShineSpecs?: Map<string, UnifiedShineSpec>;
  assetShineSpecs?: Map<string, UnifiedShineSpec>;
  watermarkShineSpecs?: Map<string, UnifiedShineSpec>;
}

/**
 * Composes a full decomposed SvgaMovie retaining 100% of the original separated images
 * and sprite tracks, applying affine transforms mathematically without canvas rasterization,
 * and embedding any added second files (overlays) as independent animated sprite tracks.
 */
export function resolveLinkedTransformAtFrame(
  layerTransform: ProjectLayerTransform | undefined,
  primaryBase: ProjectLayerTransform | undefined,
  primaryAtFrame: ProjectLayerTransform | undefined,
  currentFrame: number,
  totalFrames: number,
  baseW = 500,
  baseH = 500
): ProjectLayerTransform {
  const own = interpolateTransformAtFrame(layerTransform, currentFrame, totalFrames, baseW, baseH);
  if (
    primaryBase &&
    primaryAtFrame &&
    primaryBase.linkFrameAndLayer !== false &&
    own.linkFrameAndLayer !== false &&
    hasAnimatedMotion(primaryBase) &&
    !hasAnimatedMotion(layerTransform)
  ) {
    const dx = (Number(primaryAtFrame.offsetX) || 0) - (Number(primaryBase.offsetX) || 0);
    const dy = (Number(primaryAtFrame.offsetY) || 0) - (Number(primaryBase.offsetY) || 0);
    const scaleRatio = (Number(primaryAtFrame.scale) || 100) / Math.max(1, Number(primaryBase.scale) || 100);
    const dRot = (Number(primaryAtFrame.rotation) || 0) - (Number(primaryBase.rotation) || 0);
    const opRatio = (Number(primaryAtFrame.opacity ?? 100)) / Math.max(1, Number(primaryBase.opacity ?? 100));
    return {
      ...own,
      offsetX: (Number(own.offsetX) || 0) + dx,
      offsetY: (Number(own.offsetY) || 0) + dy,
      scale: Math.max(0.5, (Number(own.scale) || 100) * scaleRatio),
      rotation: (Number(own.rotation) || 0) + dRot,
      opacity: Math.max(0, Math.min(100, (Number(own.opacity ?? 100)) * opRatio)),
    };
  }
  return own;
}

export function computeComposedMovieTotalFrames(options: {
  primaryFramesCount?: number;
  pTrans?: ProjectLayerTransform;
  overlays?: SecondaryOverlayLayer[];
  overlayMovies?: Map<string, any>;
  overlayRenderedFrames?: Map<string, { frames: Uint8Array[] }>;
  overlayTotalFramesList?: number[];
  maskSprites?: Array<{ motionTransform?: ProjectLayerTransform }>;
  maskTransforms?: Array<ProjectLayerTransform | undefined>;
  assetShineFrames?: Map<string, Uint8Array[]>;
  watermarkShineFrames?: Map<string, Uint8Array[]>;
  primaryShineSpec?: UnifiedShineSpec;
  assetShineSpecs?: Map<string, UnifiedShineSpec>;
  overlayShineSpecs?: Map<string, UnifiedShineSpec>;
  maskShineSpecs?: Map<string, UnifiedShineSpec>;
  watermarkShineSpecs?: Map<string, UnifiedShineSpec>;
  primaryShineCroppedFrames?: Array<CroppedShineFrameItem | null | undefined> | null;
  assetShineCroppedFrames?: Map<string, Array<CroppedShineFrameItem | null | undefined>>;
  overlayShineCroppedFrames?: Map<string, Array<CroppedShineFrameItem | null | undefined>>;
  maskShineCroppedFrames?: Map<string, Array<CroppedShineFrameItem | null | undefined>>;
  watermarkShineCroppedFrames?: Map<string, Array<CroppedShineFrameItem | null | undefined>>;
  hasAnyStaticShine?: boolean;
}): number {
  const primaryFramesCount = Math.max(1, Math.round(options.primaryFramesCount || 1));
  if (primaryFramesCount > 1) return primaryFramesCount;

  const overlays = options.overlays || [];
  let maxOverlayFrames = primaryFramesCount;
  options.overlayMovies?.forEach((mv) => {
    if (mv && Number(mv.n) > maxOverlayFrames) maxOverlayFrames = Math.round(mv.n);
  });
  options.overlayRenderedFrames?.forEach((rf) => {
    if (rf && rf.frames.length > maxOverlayFrames) maxOverlayFrames = rf.frames.length;
  });
  for (const ovTotal of options.overlayTotalFramesList || []) {
    if (Number.isFinite(ovTotal) && ovTotal > maxOverlayFrames) {
      maxOverlayFrames = Math.round(ovTotal);
    }
  }
  const collectAnimMaxFrames = (t?: ProjectLayerTransform) => {
    if (!t || !hasAnimatedMotion(t)) return 0;
    let m = Number(t.endFrame ?? 30) + 1;
    if (t.visibilityEnabled && Number.isFinite(Number(t.visibilityEndFrame))) {
      m = Math.max(m, Number(t.visibilityEndFrame) + 1);
    }
    if (Array.isArray(t.motionWaypoints)) {
      for (const wp of t.motionWaypoints) {
        m = Math.max(m, (Number(wp.frame) || 0) + 1);
      }
    }
    return Math.max(30, m);
  };
  maxOverlayFrames = Math.max(maxOverlayFrames, collectAnimMaxFrames(options.pTrans));
  for (const ov of overlays) {
    maxOverlayFrames = Math.max(maxOverlayFrames, collectAnimMaxFrames(ov.transform));
  }
  for (const ms of options.maskSprites || []) {
    maxOverlayFrames = Math.max(maxOverlayFrames, collectAnimMaxFrames(ms.motionTransform));
  }
  for (const mt of options.maskTransforms || []) {
    maxOverlayFrames = Math.max(maxOverlayFrames, collectAnimMaxFrames(mt));
  }
  options.assetShineFrames?.forEach((frames) => {
    if (Array.isArray(frames) && frames.length > 1) {
      maxOverlayFrames = Math.max(maxOverlayFrames, frames.length);
    }
  });
  options.watermarkShineFrames?.forEach((frames) => {
    if (Array.isArray(frames) && frames.length > 1) {
      maxOverlayFrames = Math.max(maxOverlayFrames, frames.length);
    }
  });
  const collectShineMinFrames = (spec?: UnifiedShineSpec) => {
    if (spec?.config?.enabled) {
      maxOverlayFrames = Math.max(maxOverlayFrames, Math.max(1, Math.round(spec.totalShineFrames || 36)));
    }
  };
  collectShineMinFrames(options.primaryShineSpec);
  options.assetShineSpecs?.forEach((s) => collectShineMinFrames(s));
  options.overlayShineSpecs?.forEach((s) => collectShineMinFrames(s));
  options.maskShineSpecs?.forEach((s) => collectShineMinFrames(s));
  options.watermarkShineSpecs?.forEach((s) => collectShineMinFrames(s));
  if (Array.isArray(options.primaryShineCroppedFrames) && options.primaryShineCroppedFrames.length > 1) {
    maxOverlayFrames = Math.max(maxOverlayFrames, options.primaryShineCroppedFrames.length);
  }
  options.assetShineCroppedFrames?.forEach((arr) => {
    if (Array.isArray(arr) && arr.length > 1) maxOverlayFrames = Math.max(maxOverlayFrames, arr.length);
  });
  options.overlayShineCroppedFrames?.forEach((arr) => {
    if (Array.isArray(arr) && arr.length > 1) maxOverlayFrames = Math.max(maxOverlayFrames, arr.length);
  });
  options.maskShineCroppedFrames?.forEach((arr) => {
    if (Array.isArray(arr) && arr.length > 1) maxOverlayFrames = Math.max(maxOverlayFrames, arr.length);
  });
  options.watermarkShineCroppedFrames?.forEach((arr) => {
    if (Array.isArray(arr) && arr.length > 1) maxOverlayFrames = Math.max(maxOverlayFrames, arr.length);
  });
  if (options.hasAnyStaticShine) {
    maxOverlayFrames = Math.max(maxOverlayFrames, 36);
  }
  return maxOverlayFrames;
}

export function composeDecomposedSvgaMovie(
  primaryMovie: any,
  composerState: ProjectComposerState,
  options: ComposeDecomposedSvgaOptions = {}
): any {
  const baseW = Math.max(1, Math.round(primaryMovie.w || 300));
  const baseH = Math.max(1, Math.round(primaryMovie.h || 300));
  const targetW = Math.max(1, Math.round(options.targetW || baseW));
  const targetH = Math.max(1, Math.round(options.targetH || baseH));
  const targetFps = Math.max(1, Math.round(options.targetFps || primaryMovie.fps || 20));
  const primaryFramesCount = Math.max(1, Math.round(primaryMovie.n || 1));
  const pTrans = composerState?.primaryTransform || DEFAULT_LAYER_TRANSFORM;
  const overlays = composerState?.overlays || [];

  const totalFrames = computeComposedMovieTotalFrames({
    primaryFramesCount,
    pTrans,
    overlays,
    overlayMovies: options.overlayMovies,
    overlayRenderedFrames: options.overlayRenderedFrames,
    maskSprites: options.maskSprites,
    assetShineFrames: options.assetShineFrames,
    watermarkShineFrames: options.watermarkShineFrames,
    primaryShineSpec: options.primaryShineSpec,
    assetShineSpecs: options.assetShineSpecs,
    overlayShineSpecs: options.overlayShineSpecs,
    maskShineSpecs: options.maskShineSpecs,
    watermarkShineSpecs: options.watermarkShineSpecs,
    primaryShineCroppedFrames: options.primaryShineCroppedFrames,
    assetShineCroppedFrames: options.assetShineCroppedFrames,
    overlayShineCroppedFrames: options.overlayShineCroppedFrames,
    maskShineCroppedFrames: options.maskShineCroppedFrames,
    watermarkShineCroppedFrames: options.watermarkShineCroppedFrames,
  });

  const pTransFrames: ProjectLayerTransform[] = [];
  const pMatrixFrames: AffineMatrix[] = [];
  const pAlphaFrames: number[] = [];
  const pVisibleFrames: boolean[] = [];

  for (let fi = 0; fi < totalFrames; fi++) {
    const pt = interpolateTransformAtFrame(pTrans, fi, totalFrames, baseW, baseH);
    pTransFrames.push(pt);
    pMatrixFrames.push(
      buildPrimaryProjectAffineMatrix(
        baseW,
        baseH,
        targetW,
        targetH,
        pt,
        options.globalScalePercent || 100,
        options.globalMirror || 'none',
        options.fitMode || 'stretch'
      )
    );
    const pa = Math.max(0, Math.min(1, (Number(pt.opacity ?? 100) || 0) / 100));
    pAlphaFrames.push(pa);
    pVisibleFrames.push(pt.visible !== false && pa > 0.001);
  }

  // 1. Clone all original decomposed images (preserving img_20, img_105, etc.) and apply edits
  const composedImages: Record<string, Uint8Array> = { ...(primaryMovie.im || {}) };
  if (options.imageReplacements) {
    for (const [k, v] of Object.entries(options.imageReplacements)) {
      if (v && v.length > 0) composedImages[k] = v;
    }
  }

  // 2. Transform primary sprites purely via per-frame matrix multiplication (Zero rasterization!)
  const croppedHashToImgKey = new Map<string, string>();
  const appendCroppedShineTrack = (
    targetSprites: any[],
    keyPrefix: string,
    croppedFrames: Array<CroppedShineFrameItem | null | undefined>,
    getFramePlacement: (
      fi: number,
      item: CroppedShineFrameItem
    ) => { matrix: AffineMatrix; alpha: number; clipPath?: string },
    trackOpts?: { mk?: string }
  ) => {
    if (!croppedFrames || croppedFrames.length === 0) return;
    const srcLen = croppedFrames.length;
    interface CroppedBucket {
      key: string;
      repItem: CroppedShineFrameItem;
      hits: Map<number, { item: CroppedShineFrameItem; matrix: AffineMatrix; alpha: number; clipPath?: string }>;
    }
    const buckets: CroppedBucket[] = [];
    const hashToBucket = new Map<number, CroppedBucket>();
    for (let fi = 0; fi < totalFrames; fi++) {
      const item = croppedFrames[srcLen === 1 ? 0 : fi % srcLen];
      if (!item || !item.pngBytes || item.pngBytes.length === 0 || item.w <= 0 || item.h <= 0) continue;
      const pl = getFramePlacement(fi, item);
      const effA = Number((pl.alpha * (item.alpha ?? 1)).toFixed(4));
      if (effA <= 0.001) continue;
      const h = crc32(item.pngBytes);
      let bucket = hashToBucket.get(h);
      if (!bucket) {
        const scopedKeyPrefix = keyPrefix.replace(/_s\d+$/, '');
        const dedupeToken = `${scopedKeyPrefix}::${h}`;
        let imgKey = croppedHashToImgKey.get(dedupeToken);
        if (!imgKey) {
          imgKey = `${keyPrefix}_f${fi}`;
          composedImages[imgKey] = item.pngBytes;
          croppedHashToImgKey.set(dedupeToken, imgKey);
        }
        bucket = {
          key: imgKey,
          repItem: item,
          hits: new Map(),
        };
        hashToBucket.set(h, bucket);
        buckets.push(bucket);
      }
      bucket.hits.set(fi, { item, matrix: pl.matrix, alpha: effA, ...(pl.clipPath ? { clipPath: pl.clipPath } : {}) });
    }
    const zeroT: AffineMatrix = [1, 0, 0, 1, 0, 0];
    for (const b of buckets) {
      const fr: any[] = [];
      for (let fi = 0; fi < totalFrames; fi++) {
        const hit = b.hits.get(fi);
        if (!hit) {
          fr.push({ a: 0, x: 0, y: 0, w: b.repItem.w, h: b.repItem.h, t: zeroT });
        } else {
          const sx = hit.item.scaleX ?? 1;
          const sy = hit.item.scaleY ?? 1;
          const localMat: AffineMatrix = [
            Number(sx.toFixed(6)),
            0,
            0,
            Number(sy.toFixed(6)),
            Number(hit.item.x.toFixed(4)),
            Number(hit.item.y.toFixed(4)),
          ];
          fr.push({
            a: hit.alpha,
            x: 0,
            y: 0,
            w: hit.item.w,
            h: hit.item.h,
            t: multiplyAffine(hit.matrix, localMat),
            ...(hit.clipPath ? { clipPath: hit.clipPath } : {}),
          });
        }
      }
      targetSprites.push({
        key: b.key,
        ...(trackOpts?.mk ? { mk: trackOpts.mk } : {}),
        fr,
      });
    }
  };

  const transformedPrimarySprites: any[] = [];
  const primarySpriteSrc = primaryMovie.sp || [];
  const primaryMatteKeysSet = new Set<string>();
  for (const psp of primarySpriteSrc) {
    if (psp?.mk) primaryMatteKeysSet.add(String(psp.mk).trim());
  }
  const usedMatteKeyCounts = new Map<string, number>();
  for (let spIdx = 0; spIdx < primarySpriteSrc.length; spIdx++) {
    const sp = primarySpriteSrc[spIdx];
    const srcFrames = sp.fr || [];
    const srcLen = Math.max(1, srcFrames.length);
    const transformedFrames: any[] = [];
    for (let fi = 0; fi < totalFrames; fi++) {
      const origFr = srcFrames[fi % srcLen] || {
        a: 0,
        x: 0,
        y: 0,
        w: 0,
        h: 0,
        t: [1, 0, 0, 1, 0, 0],
      };
      const origT: AffineMatrix = origFr.t && origFr.t.length === 6 ? origFr.t : [1, 0, 0, 1, 0, 0];
      const newT = multiplyAffine(pMatrixFrames[fi], origT);
      const newAlpha = pVisibleFrames[fi] ? (origFr.a ?? 1) * pAlphaFrames[fi] : 0;
      transformedFrames.push({
        ...origFr,
        t: newT,
        a: Number(newAlpha.toFixed(4)),
      });
    }

    transformedPrimarySprites.push({
      ...sp,
      fr: transformedFrames,
    });

    const skStr = String(sp?.key || '').trim();
    const spMk = sp?.mk ? String(sp.mk).trim() : '';
    const isMatteDefSprite = !spMk && (skStr.endsWith('.matte') || primaryMatteKeysSet.has(skStr));
    if (isMatteDefSprite) continue;

    // Optional pre-clipped cropped PNG-8 per-asset shine (zero .matte bleed) or unified/frame fallback
    const aShineCropped = options.assetShineCroppedFrames?.get(sp.key);
    const aShineSpec = options.assetShineSpecs?.get(sp.key);
    if (aShineCropped && aShineCropped.length > 0) {
      const occ = usedMatteKeyCounts.get(sp.key) || 0;
      usedMatteKeyCounts.set(sp.key, occ + 1);
      const assetPrefix = occ === 0 ? `asset_shine_${sp.key}` : `asset_shine_${sp.key}_s${spIdx}`;
      const nativeDims = composedImages[sp.key] ? readImageDimensionsFromBytes(composedImages[sp.key]) : null;
      appendCroppedShineTrack(
        transformedPrimarySprites,
        assetPrefix,
        aShineCropped,
        (fi, item) => {
          const tf = transformedFrames[fi];
          const fx = Number(tf.x || 0);
          const fy = Number(tf.y || 0);
          const fw = Number(tf.w > 0 ? tf.w : item.sourceW || nativeDims?.w || 1);
          const fh = Number(tf.h > 0 ? tf.h : item.sourceH || nativeDims?.h || 1);
          const aw = Math.max(1, item.sourceW || nativeDims?.w || fw);
          const ah = Math.max(1, item.sourceH || nativeDims?.h || fh);
          const rectMat: AffineMatrix = [fw / aw, 0, 0, fh / ah, fx, fy];
          let transformedClip: string | undefined;
          if (tf.clipPath && String(tf.clipPath).trim().length > 0) {
            const sx = item.scaleX ?? 1;
            const sy = item.scaleY ?? 1;
            const combSx = (fw / aw) * sx;
            const combSy = (fh / ah) * sy;
            if (Math.abs(combSx) > 1e-6 && Math.abs(combSy) > 1e-6) {
              const combTx = fx + (fw / aw) * item.x;
              const combTy = fy + (fh / ah) * item.y;
              transformedClip = transformSvgPath2D(
                String(tf.clipPath),
                1 / combSx,
                1 / combSy,
                -combTx / combSx,
                -combTy / combSy
              );
            }
          }
          return {
            matrix: multiplyAffine(tf.t, rectMat),
            alpha: Number(tf.a ?? 0),
            ...(transformedClip ? { clipPath: transformedClip } : {}),
          };
        },
        spMk ? { mk: spMk } : undefined
      );
    } else if (aShineSpec && aShineSpec.config?.enabled && aShineSpec.beamPngBytes?.length > 0) {
      const aw = Math.max(1, aShineSpec.targetW);
      const ah = Math.max(1, aShineSpec.targetH);
      const shineTotal = Math.max(totalFrames, Math.round(aShineSpec.totalShineFrames || totalFrames));

      const beamFrames = transformedFrames.map((tf, fi) => {
        const bt = computeUnifiedShineBeamFrameTransform(aw, ah, fi, shineTotal, aShineSpec.config);
        const tfA = Number(tf.a ?? 0);
        if (!bt.active || tfA <= 0.001) {
          return {
            a: 0,
            x: 0,
            y: 0,
            w: aShineSpec.beamW,
            h: aShineSpec.beamH,
            t: tf.t,
          };
        }
        const fx = Number(tf.x || 0);
        const fy = Number(tf.y || 0);
        const fw = Number(tf.w > 0 ? tf.w : aw);
        const fh = Number(tf.h > 0 ? tf.h : ah);
        const rectMat: AffineMatrix = [fw / aw, 0, 0, fh / ah, fx, fy];
        const beamMat = multiplyAffine(tf.t, multiplyAffine(rectMat, applyUnifiedBeamTextureScale(bt.matrix, aShineSpec)));
        return {
          a: Number(Math.max(0, Math.min(1, bt.alpha)).toFixed(4)),
          x: 0,
          y: 0,
          w: aShineSpec.beamW,
          h: aShineSpec.beamH,
          t: beamMat,
        };
      });

      if (beamFrames.some((f: any) => Number(f?.a ?? 0) > 0.001)) {
        const occ = usedMatteKeyCounts.get(sp.key) || 0;
        usedMatteKeyCounts.set(sp.key, occ + 1);
        const reuseExistingMatte = Boolean(spMk && primaryMatteKeysSet.has(spMk));
        const matteKey = reuseExistingMatte
          ? spMk
          : occ === 0
            ? `${sp.key}.matte`
            : `${sp.key}__m${spIdx}.matte`;
        if (!reuseExistingMatte && occ > 0 && composedImages[sp.key]) {
          composedImages[matteKey] = composedImages[sp.key];
        }
        const shineKey = occ === 0 ? `asset_shine_${sp.key}` : `asset_shine_${sp.key}_${spIdx}`;
        composedImages[shineKey] = aShineSpec.beamPngBytes;

        if (!reuseExistingMatte) {
          transformedPrimarySprites.push({
            key: matteKey,
            fr: transformedFrames,
          });
        }

        transformedPrimarySprites.push({
          key: shineKey,
          mk: matteKey,
          fr: beamFrames,
        });
      }
    } else {
      // Optional in-place per-asset shine fallback synced frame-for-frame
      const aShine = options.assetShineFrames?.get(sp.key);
      if (aShine && aShine.length > 0) {
        const asfLen = aShine.length;
        for (let sfi = 0; sfi < asfLen; sfi++) {
          const bytes = aShine[sfi];
          if (!bytes || bytes.length === 0) continue;
          const aShineKey = `asset_shine_${sp.key}_f${sfi}`;
          composedImages[aShineKey] = bytes;
          const trackFrames = transformedFrames.map((tf, k) => ({
            ...tf,
            a: k % asfLen === sfi ? tf.a : 0,
          }));
          transformedPrimarySprites.push({
            key: aShineKey,
            ...(spMk ? { mk: spMk } : {}),
            fr: trackFrames,
          });
        }
      }
    }
  }

  // 2b. Primary shine (pre-clipped cropped PNG-8 images first, then unified .matte / full-frame fallbacks)
  const pShineCropped = options.primaryShineCroppedFrames;
  const pShineSpec = options.primaryShineSpec;
  if (pShineCropped && pShineCropped.length > 0) {
    appendCroppedShineTrack(transformedPrimarySprites, 'prim_shine', pShineCropped, (fi) => ({
      matrix: pMatrixFrames[fi],
      alpha: pVisibleFrames[fi] ? pAlphaFrames[fi] : 0,
    }));
  } else if (pShineSpec && pShineSpec.config?.enabled && pShineSpec.beamPngBytes?.length > 0) {
    const canReuseSinglePrimary =
      primarySpriteSrc.length === 1 &&
      Boolean(primarySpriteSrc[0]?.key) &&
      !primarySpriteSrc[0]?.mk &&
      Boolean(transformedPrimarySprites[0]);

    const pShineKey = 'prim_shine';
    const shineTotal = Math.max(totalFrames, Math.round(pShineSpec.totalShineFrames || totalFrames));
    const bwTarget = Math.max(1, pShineSpec.targetW);
    const bhTarget = Math.max(1, pShineSpec.targetH);
    const stageBtFrames = Array.from({ length: totalFrames }, (_, fi) =>
      computeUnifiedShineBeamFrameTransform(bwTarget, bhTarget, fi, shineTotal, pShineSpec.config)
    );

    let attachedPerSpritePrimaryMatte = false;
    if (!canReuseSinglePrimary && pShineSpec.preferPerSpriteMatte && primarySpriteSrc.length > 1) {
      const existingPrimaryMatteKeys = new Set<string>();
      for (const sp of primarySpriteSrc) {
        if (sp?.mk) existingPrimaryMatteKeys.add(String(sp.mk));
      }
      const nextPrimarySprites: any[] = [];
      for (const sp of transformedPrimarySprites) {
        nextPrimarySprites.push(sp);
        const sk = String(sp?.key || '');
        const existingMk = sp?.mk ? String(sp.mk) : '';
        const isMaskSprite = !existingMk && (sk.endsWith('.matte') || existingPrimaryMatteKeys.has(sk));
        if (
          isMaskSprite ||
          !sk ||
          sk.startsWith('asset_shine_') ||
          sk.endsWith('.matte') ||
          !composedImages[sk] ||
          options.assetShineSpecs?.has(sk)
        ) {
          continue;
        }
        const spBeamFrames = sp.fr.map((tf: any, fi: number) => {
          const bt = stageBtFrames[fi];
          const tfA = Number(tf?.a ?? 0);
          if (!bt?.active || !pVisibleFrames[fi] || tfA <= 0.001) {
            return {
              a: 0,
              x: 0,
              y: 0,
              w: pShineSpec.beamW,
              h: pShineSpec.beamH,
              t: pMatrixFrames[fi],
            };
          }
          const beamMat = multiplyAffine(
            pMatrixFrames[fi],
            applyUnifiedBeamTextureScale(bt.matrix, pShineSpec)
          );
          return {
            a: Number(Math.max(0, Math.min(1, bt.alpha)).toFixed(4)),
            x: 0,
            y: 0,
            w: pShineSpec.beamW,
            h: pShineSpec.beamH,
            t: beamMat,
          };
        });
        if (!spBeamFrames.some((f: any) => Number(f?.a ?? 0) > 0.001)) {
          continue;
        }
        let targetMatteKey = '';
        if (existingMk) {
          if (!existingPrimaryMatteKeys.has(existingMk)) continue;
          targetMatteKey = existingMk;
        } else {
          const occ = usedMatteKeyCounts.get(sk) || 0;
          usedMatteKeyCounts.set(sk, occ + 1);
          targetMatteKey = occ === 0 ? `${sk}.matte` : `${sk}__p${occ}.matte`;
          if (occ > 0 && composedImages[sk]) {
            composedImages[targetMatteKey] = composedImages[sk];
          }
          nextPrimarySprites.push({
            key: targetMatteKey,
            fr: sp.fr,
          });
        }
        composedImages[pShineKey] = pShineSpec.beamPngBytes;
        nextPrimarySprites.push({
          key: pShineKey,
          mk: targetMatteKey,
          fr: spBeamFrames,
        });
        attachedPerSpritePrimaryMatte = true;
      }
      if (attachedPerSpritePrimaryMatte) {
        transformedPrimarySprites.splice(0, transformedPrimarySprites.length, ...nextPrimarySprites);
      }
    }

    if (!attachedPerSpritePrimaryMatte) {
      let pMatteKey = 'prim_shine__matte.matte';
      let hasPMatte = false;
      let singlePrimaryFrames: any[] | null = null;
      if (canReuseSinglePrimary) {
        const origKey = String(primarySpriteSrc[0].key);
        pMatteKey = `${origKey}__prim.matte`;
        if (composedImages[origKey]) {
          composedImages[pMatteKey] = composedImages[origKey];
        }
        singlePrimaryFrames = transformedPrimarySprites[0].fr;
        transformedPrimarySprites.push({
          key: pMatteKey,
          fr: singlePrimaryFrames,
        });
        hasPMatte = true;
      } else if (pShineSpec.mattePngBytes && pShineSpec.mattePngBytes.length > 0) {
        composedImages[pMatteKey] = pShineSpec.mattePngBytes;
        const mw = Math.max(1, pShineSpec.matteW || baseW);
        const mh = Math.max(1, pShineSpec.matteH || baseH);
        transformedPrimarySprites.push({
          key: pMatteKey,
          fr: Array.from({ length: totalFrames }, (_, fi) => ({
            a: pVisibleFrames[fi] ? Number(pAlphaFrames[fi].toFixed(4)) : 0,
            x: 0,
            y: 0,
            w: mw,
            h: mh,
            t: pMatrixFrames[fi],
          })),
        });
        hasPMatte = true;
      }

      if (hasPMatte) {
        composedImages[pShineKey] = pShineSpec.beamPngBytes;
        const beamFrames = Array.from({ length: totalFrames }, (_, fi) => {
          const bt = stageBtFrames[fi];
          const singleFrA = singlePrimaryFrames ? Number(singlePrimaryFrames[fi]?.a ?? 0) : 1;
          if (!bt.active || !pVisibleFrames[fi] || singleFrA <= 0.001) {
            return {
              a: 0,
              x: 0,
              y: 0,
              w: pShineSpec.beamW,
              h: pShineSpec.beamH,
              t: pMatrixFrames[fi],
            };
          }
          const beamMat = multiplyAffine(
            pMatrixFrames[fi],
            applyUnifiedBeamTextureScale(bt.matrix, pShineSpec)
          );
          return {
            a: Number(Math.max(0, Math.min(1, bt.alpha)).toFixed(4)),
            x: 0,
            y: 0,
            w: pShineSpec.beamW,
            h: pShineSpec.beamH,
            t: beamMat,
          };
        });
        transformedPrimarySprites.push({
          key: pShineKey,
          mk: pMatteKey,
          fr: beamFrames,
        });
      }
    }
  } else if (options.primaryShineFrames && options.primaryShineFrames.length > 0) {
    const pShineCount = options.primaryShineFrames.length;
    for (let sfi = 0; sfi < pShineCount; sfi++) {
      const bytes = options.primaryShineFrames[sfi];
      if (!bytes || bytes.length === 0) continue;
      const shineKey = `prim_shine_f${sfi}`;
      composedImages[shineKey] = bytes;
      const trackFrames: any[] = [];
      for (let k = 0; k < totalFrames; k++) {
        const active = k % pShineCount === sfi && pVisibleFrames[k];
        trackFrames.push({
          a: active ? 1 : 0,
          x: 0,
          y: 0,
          w: targetW,
          h: targetH,
          t: [1, 0, 0, 1, 0, 0],
        });
      }
      transformedPrimarySprites.push({
        key: shineKey,
        fr: trackFrames,
      });
    }
  }

  // 3. Process secondary overlay files (underlay or overlay tracks)
  const underlaySprites: any[] = [];
  const overlaySprites: any[] = [];

  for (const layer of overlays) {
    if (layer.transform?.visible === false) continue;
    if (layer.isVapMask && layer.linkedMaskSlotId) continue;
    const isBelow = (layer.zOrder || 'above') === 'below';
    const targetBucket = isBelow ? underlaySprites : overlaySprites;

    // Case A: Overlay is a decomposed SVGA movie
    const secondarySvga = options.overlayMovies?.get(layer.id);
    if (secondarySvga && secondarySvga.im && secondarySvga.sp) {
      const ovW = Math.max(1, Math.round(secondarySvga.w || baseW));
      const ovH = Math.max(1, Math.round(secondarySvga.h || baseH));

      const ovFrameMats: AffineMatrix[] = [];
      const ovFrameOps: number[] = [];
      const ovFrameVis: boolean[] = [];
      for (let fi = 0; fi < totalFrames; fi++) {
        const effT = resolveLinkedTransformAtFrame(
          layer.transform || DEFAULT_LAYER_TRANSFORM,
          pTrans,
          pTransFrames[fi],
          fi,
          totalFrames,
          baseW,
          baseH
        );
        const res = buildOverlayLayerAffineMatrix(
          ovW,
          ovH,
          baseW,
          baseH,
          targetW,
          targetH,
          layer.fitMode || 'contain',
          effT
        );
        ovFrameMats.push(res.matrix);
        ovFrameOps.push(res.opacity);
        ovFrameVis.push(res.visible);
      }

      // Prefix images to prevent key collisions
      for (const [k, v] of Object.entries(secondarySvga.im as Record<string, Uint8Array>)) {
        composedImages[`ov_${layer.id}_${k}`] = v;
      }

      // Add transformed secondary sprites
      let firstOvFrames: any[] | null = null;
      for (const osp of secondarySvga.sp || []) {
        const ospFrames = osp.fr || [];
        const ospCount = Math.max(1, ospFrames.length);
        const transformedFrames: any[] = [];
        for (let fi = 0; fi < totalFrames; fi++) {
          const origFr = ospFrames[fi % ospCount] || { a: 0, x: 0, y: 0, w: 0, h: 0, t: [1, 0, 0, 1, 0, 0] };
          const origT: AffineMatrix = origFr.t && origFr.t.length === 6 ? origFr.t : [1, 0, 0, 1, 0, 0];
          const newT = multiplyAffine(ovFrameMats[fi], origT);
          const newAlpha = ovFrameVis[fi] ? (origFr.a ?? 1) * ovFrameOps[fi] : 0;
          transformedFrames.push({
            ...origFr,
            t: newT,
            a: Number(newAlpha.toFixed(4)),
          });
        }
        if (!firstOvFrames) firstOvFrames = transformedFrames;

        targetBucket.push({
          key: `ov_${layer.id}_${osp.key}`,
          fr: transformedFrames,
          mk: osp.mk ? `ov_${layer.id}_${osp.mk}` : undefined,
        });
      }

      const ovCropped = options.overlayShineCroppedFrames?.get(layer.id);
      const ovSpec = options.overlayShineSpecs?.get(layer.id);
      if (ovCropped && ovCropped.length > 0) {
        appendCroppedShineTrack(targetBucket, `ov_shine_${layer.id}`, ovCropped, (fi) => ({
          matrix: ovFrameMats[fi],
          alpha: ovFrameVis[fi] ? ovFrameOps[fi] : 0,
        }));
      } else if (ovSpec && ovSpec.config?.enabled && ovSpec.beamPngBytes?.length > 0) {
        const ovSpritesSrc = secondarySvga.sp || [];
        const canReuseSingleOv =
          ovSpritesSrc.length === 1 &&
          Boolean(ovSpritesSrc[0]?.key) &&
          !ovSpritesSrc[0]?.mk &&
          Boolean(firstOvFrames);
        const ovShineKey = `ov_shine_${layer.id}`;
        const shineTotal = Math.max(totalFrames, Math.round(ovSpec.totalShineFrames || totalFrames));
        const tw = Math.max(1, ovSpec.targetW || ovW);
        const th = Math.max(1, ovSpec.targetH || ovH);
        const ovBtFrames = Array.from({ length: totalFrames }, (_, fi) =>
          computeUnifiedShineBeamFrameTransform(tw, th, fi, shineTotal, ovSpec.config)
        );

        let attachedPerSpriteOvMatte = false;
        if (!canReuseSingleOv && ovSpec.preferPerSpriteMatte && ovSpritesSrc.length > 1) {
          const ovMatteKeysSet = new Set<string>();
          for (const osp of ovSpritesSrc) {
            if (osp?.mk) ovMatteKeysSet.add(`ov_${layer.id}_${osp.mk}`);
          }
          const addedBucketIdxStart = targetBucket.length - ovSpritesSrc.length;
          if (addedBucketIdxStart >= 0) {
            const addedSlice = targetBucket.splice(addedBucketIdxStart);
            const usedOvMatteCounts = new Map<string, number>();
            for (const oEntry of addedSlice) {
              targetBucket.push(oEntry);
              const ok = String(oEntry?.key || '');
              const oMk = oEntry?.mk ? String(oEntry.mk) : '';
              const isMask = !oMk && (ok.endsWith('.matte') || ovMatteKeysSet.has(ok));
              if (isMask || !ok || ok.endsWith('.matte') || !composedImages[ok]) continue;
              const ovSpBeamFrames = oEntry.fr.map((ef: any, fi: number) => {
                const bt = ovBtFrames[fi];
                const efA = Number(ef?.a ?? 0);
                if (!bt?.active || !ovFrameVis[fi] || efA <= 0.001) {
                  return {
                    a: 0,
                    x: 0,
                    y: 0,
                    w: ovSpec.beamW,
                    h: ovSpec.beamH,
                    t: ovFrameMats[fi],
                  };
                }
                return {
                  a: Number(Math.max(0, Math.min(1, bt.alpha)).toFixed(4)),
                  x: 0,
                  y: 0,
                  w: ovSpec.beamW,
                  h: ovSpec.beamH,
                  t: multiplyAffine(
                    ovFrameMats[fi],
                    applyUnifiedBeamTextureScale(bt.matrix, ovSpec)
                  ),
                };
              });
              if (!ovSpBeamFrames.some((f: any) => Number(f?.a ?? 0) > 0.001)) {
                continue;
              }
              let targetOvMatteKey = '';
              if (oMk) {
                if (!ovMatteKeysSet.has(oMk)) continue;
                targetOvMatteKey = oMk;
              } else {
                const occ = usedOvMatteCounts.get(ok) || 0;
                usedOvMatteCounts.set(ok, occ + 1);
                targetOvMatteKey = occ === 0 ? `${ok}.matte` : `${ok}__m${occ}.matte`;
                if (occ > 0) {
                  composedImages[targetOvMatteKey] = composedImages[ok];
                }
                targetBucket.push({ key: targetOvMatteKey, fr: oEntry.fr });
              }
              composedImages[ovShineKey] = ovSpec.beamPngBytes;
              targetBucket.push({
                key: ovShineKey,
                mk: targetOvMatteKey,
                fr: ovSpBeamFrames,
              });
              attachedPerSpriteOvMatte = true;
            }
          }
        }

        if (!attachedPerSpriteOvMatte) {
          let ovMatteKey = `ov_shine_${layer.id}__matte.matte`;
          let hasOvMatte = false;
          if (canReuseSingleOv && firstOvFrames) {
            const origOvAssetKey = `ov_${layer.id}_${ovSpritesSrc[0].key}`;
            ovMatteKey = `${origOvAssetKey}.matte`;
            targetBucket.push({
              key: ovMatteKey,
              fr: firstOvFrames,
            });
            hasOvMatte = true;
          } else if (ovSpec.mattePngBytes && ovSpec.mattePngBytes.length > 0) {
            composedImages[ovMatteKey] = ovSpec.mattePngBytes;
            const mw = Math.max(1, ovSpec.matteW || ovW);
            const mh = Math.max(1, ovSpec.matteH || ovH);
            targetBucket.push({
              key: ovMatteKey,
              fr: Array.from({ length: totalFrames }, (_, fi) => ({
                a: ovFrameVis[fi] ? Number(ovFrameOps[fi].toFixed(4)) : 0,
                x: 0,
                y: 0,
                w: mw,
                h: mh,
                t: ovFrameMats[fi],
              })),
            });
            hasOvMatte = true;
          }

          if (hasOvMatte) {
            composedImages[ovShineKey] = ovSpec.beamPngBytes;
            const beamFrames = Array.from({ length: totalFrames }, (_, fi) => {
              const bt = ovBtFrames[fi];
              if (!bt.active || !ovFrameVis[fi]) {
                return {
                  a: 0,
                  x: 0,
                  y: 0,
                  w: ovSpec.beamW,
                  h: ovSpec.beamH,
                  t: ovFrameMats[fi],
                };
              }
              const beamMat = multiplyAffine(
                ovFrameMats[fi],
                applyUnifiedBeamTextureScale(bt.matrix, ovSpec)
              );
              return {
                a: Number(Math.max(0, Math.min(1, bt.alpha)).toFixed(4)),
                x: 0,
                y: 0,
                w: ovSpec.beamW,
                h: ovSpec.beamH,
                t: beamMat,
              };
            });
            targetBucket.push({
              key: ovShineKey,
              mk: ovMatteKey,
              fr: beamFrames,
            });
          }
        }
      } else {
        const ovShine = options.overlayShineFrames?.get(layer.id);
        if (ovShine && ovShine.frames.length > 0) {
          const osCount = ovShine.frames.length;
          for (let sfi = 0; sfi < osCount; sfi++) {
            const bytes = ovShine.frames[sfi];
            if (!bytes || bytes.length === 0) continue;
            const shineKey = `ov_shine_${layer.id}_f${sfi}`;
            composedImages[shineKey] = bytes;
            const trackFrames: any[] = [];
            for (let k = 0; k < totalFrames; k++) {
              const active = k % osCount === sfi && ovFrameVis[k];
              trackFrames.push({
                a: active ? 1 : 0,
                x: 0,
                y: 0,
                w: ovShine.width,
                h: ovShine.height,
                t: [1, 0, 0, 1, 0, 0],
              });
            }
            targetBucket.push({
              key: shineKey,
              fr: trackFrames,
            });
          }
        }
      }
      continue;
    }

    // Case B: Overlay is an animated/static image sequence (PAG, GIF, WebP, APNG, VAP, MP4, PNG)
    const renderedLayer = options.overlayRenderedFrames?.get(layer.id);
    if (renderedLayer && renderedLayer.frames.length > 0) {
      const ovW = Math.max(1, renderedLayer.width || layer.width || 300);
      const ovH = Math.max(1, renderedLayer.height || layer.height || 300);
      const ovFrameMats: AffineMatrix[] = [];
      const ovFrameOps: number[] = [];
      const ovFrameVis: boolean[] = [];

      for (let fi = 0; fi < totalFrames; fi++) {
        const effT = resolveLinkedTransformAtFrame(
          layer.transform || DEFAULT_LAYER_TRANSFORM,
          pTrans,
          pTransFrames[fi],
          fi,
          totalFrames,
          baseW,
          baseH
        );
        const res = buildOverlayLayerAffineMatrix(
          ovW,
          ovH,
          baseW,
          baseH,
          targetW,
          targetH,
          layer.fitMode || 'contain',
          effT
        );
        ovFrameMats.push(res.matrix);
        ovFrameOps.push(res.opacity);
        ovFrameVis.push(res.visible);
      }

      const framesCount = renderedLayer.frames.length;
      const spriteFrames: any[] = [];

      for (let fi = 0; fi < totalFrames; fi++) {
        const frameIdx = framesCount === 1 ? 0 : fi % framesCount;
        const frameKey = `ov_${layer.id}_f${frameIdx}`;
        if (!composedImages[frameKey]) {
          composedImages[frameKey] = renderedLayer.frames[frameIdx];
        }

        spriteFrames.push({
          a: ovFrameVis[fi] ? Number(ovFrameOps[fi].toFixed(4)) : 0,
          x: 0,
          y: 0,
          w: ovW,
          h: ovH,
          t: ovFrameMats[fi],
        });
      }

      // If static 1 frame, can use single sprite with that key
      const ovCaseBCropped = options.overlayShineCroppedFrames?.get(layer.id);
      if (framesCount === 1) {
        targetBucket.push({
          key: `ov_${layer.id}_f0`,
          fr: spriteFrames,
        });
        const ovStaticSpec = options.overlayShineSpecs?.get(layer.id);
        if (ovCaseBCropped && ovCaseBCropped.length > 0) {
          appendCroppedShineTrack(targetBucket, `ov_shine_${layer.id}`, ovCaseBCropped, (fi) => ({
            matrix: ovFrameMats[fi],
            alpha: ovFrameVis[fi] ? ovFrameOps[fi] : 0,
          }));
        } else if (ovStaticSpec && ovStaticSpec.config?.enabled && ovStaticSpec.beamPngBytes?.length > 0) {
          const matteKey = `ov_${layer.id}_f0.matte`;
          const shineKey = `ov_shine_${layer.id}`;
          composedImages[shineKey] = ovStaticSpec.beamPngBytes;
          targetBucket.push({
            key: matteKey,
            fr: spriteFrames,
          });
          const shineTotal = Math.max(totalFrames, Math.round(ovStaticSpec.totalShineFrames || totalFrames));
          const tw = Math.max(1, ovStaticSpec.targetW || ovW);
          const th = Math.max(1, ovStaticSpec.targetH || ovH);
          const beamFrames = Array.from({ length: totalFrames }, (_, fi) => {
            const bt = computeUnifiedShineBeamFrameTransform(tw, th, fi, shineTotal, ovStaticSpec.config);
            if (!bt.active || !ovFrameVis[fi]) {
              return {
                a: 0,
                x: 0,
                y: 0,
                w: ovStaticSpec.beamW,
                h: ovStaticSpec.beamH,
                t: ovFrameMats[fi],
              };
            }
            const beamMat = multiplyAffine(
              ovFrameMats[fi],
              applyUnifiedBeamTextureScale(bt.matrix, ovStaticSpec)
            );
            return {
              a: Number(Math.max(0, Math.min(1, bt.alpha)).toFixed(4)),
              x: 0,
              y: 0,
              w: ovStaticSpec.beamW,
              h: ovStaticSpec.beamH,
              t: beamMat,
            };
          });
          targetBucket.push({
            key: shineKey,
            mk: matteKey,
            fr: beamFrames,
          });
        }
      } else {
        // Multi-frame animated sprite: each frame points to its corresponding pure untouched image,
        // and optional standalone shine renders separately cleanly clipped as PNG-8 images (or .matte fallback)
        const ovMultiSpec = options.overlayShineSpecs?.get(layer.id);
        const hasCroppedMultiShine = Boolean(ovCaseBCropped && ovCaseBCropped.length > 0);
        const hasMultiShine = Boolean(
          !hasCroppedMultiShine &&
            ovMultiSpec &&
            ovMultiSpec.config?.enabled &&
            ovMultiSpec.beamPngBytes?.length > 0
        );
        const shineKey = `ov_shine_${layer.id}`;
        const shineTotal = hasMultiShine
          ? Math.max(totalFrames, Math.round(ovMultiSpec!.totalShineFrames || totalFrames))
          : totalFrames;
        const ovMultiBtFrames = hasMultiShine
          ? Array.from({ length: totalFrames }, (_, fi) =>
              computeUnifiedShineBeamFrameTransform(
                Math.max(1, ovMultiSpec!.targetW || ovW),
                Math.max(1, ovMultiSpec!.targetH || ovH),
                fi,
                shineTotal,
                ovMultiSpec!.config
              )
            )
          : null;
        if (hasMultiShine && ovMultiSpec) {
          composedImages[shineKey] = ovMultiSpec.beamPngBytes;
        }
        for (let fi = 0; fi < framesCount; fi++) {
          const frameKey = `ov_${layer.id}_f${fi}`;
          const trackFrames: any[] = [];
          for (let k = 0; k < totalFrames; k++) {
            const active = k % framesCount === fi;
            trackFrames.push({
              a: active && ovFrameVis[k] ? Number(ovFrameOps[k].toFixed(4)) : 0,
              x: 0,
              y: 0,
              w: ovW,
              h: ovH,
              t: ovFrameMats[k],
            });
          }
          targetBucket.push({
            key: frameKey,
            fr: trackFrames,
          });
          if (hasMultiShine && ovMultiSpec && ovMultiBtFrames) {
            const ovMultiBeamFrs = Array.from({ length: totalFrames }, (_, k) => {
              const bt = ovMultiBtFrames[k];
              const active = k % framesCount === fi && bt?.active && ovFrameVis[k];
              if (!active) {
                return {
                  a: 0,
                  x: 0,
                  y: 0,
                  w: ovMultiSpec.beamW,
                  h: ovMultiSpec.beamH,
                  t: ovFrameMats[k],
                };
              }
              return {
                a: Number(Math.max(0, Math.min(1, bt.alpha)).toFixed(4)),
                x: 0,
                y: 0,
                w: ovMultiSpec.beamW,
                h: ovMultiSpec.beamH,
                t: multiplyAffine(
                  ovFrameMats[k],
                  applyUnifiedBeamTextureScale(bt.matrix, ovMultiSpec)
                ),
              };
            });
            if (ovMultiBeamFrs.some((f: any) => Number(f?.a ?? 0) > 0.001)) {
              const matteKey = `${frameKey}.matte`;
              targetBucket.push({
                key: matteKey,
                fr: trackFrames,
              });
              targetBucket.push({
                key: shineKey,
                mk: matteKey,
                fr: ovMultiBeamFrs,
              });
            }
          }
        }
        if (hasCroppedMultiShine && ovCaseBCropped) {
          appendCroppedShineTrack(targetBucket, `ov_shine_${layer.id}`, ovCaseBCropped, (fi) => ({
            matrix: ovFrameMats[fi],
            alpha: ovFrameVis[fi] ? ovFrameOps[fi] : 0,
          }));
        }
      }
    }
  }

  // 4. Process active replaced/colored mask sprites cleanly across the 4 depth bands
  const maskSprites = [...(options.maskSprites || [])].sort((a, b) => a.z - b.z);
  const scaleX = targetW / baseW;
  const scaleY = targetH / baseH;
  const belowOverlaysMaskSprites: any[] = [];
  const behindPrimaryMaskSprites: any[] = [];
  const abovePrimaryMaskSprites: any[] = [];
  const aboveOverlaysMaskSprites: any[] = [];

  for (const ms of maskSprites) {
    if (!ms.pngBytes || ms.pngBytes.length === 0) continue;
    const key = `vapmask_${ms.id}`;
    composedImages[key] = ms.pngBytes;
    const lw = Math.max(2, Math.round(ms.w));
    const lh = Math.max(2, Math.round(ms.h));
    const staticBaseMat: AffineMatrix = [scaleX, 0, 0, scaleY, ms.x * scaleX, ms.y * scaleY];
    const spriteFrames: any[] = [];
    for (let fi = 0; fi < totalFrames; fi++) {
      const pfr = ms.perFrameRects && ms.perFrameRects[fi];
      const fRect = pfr?.frame || [ms.x, ms.y, lw, lh];
      const fVis = pfr ? pfr.visible !== false : true;
      const fScaleX = (Math.max(2, fRect[2]) / lw) * scaleX;
      const fScaleY = (Math.max(2, fRect[3]) / lh) * scaleY;
      let frameBaseMat: AffineMatrix = pfr
        ? [fScaleX, 0, 0, fScaleY, fRect[0] * scaleX, fRect[1] * scaleY]
        : staticBaseMat;
      const mcx = (fRect[0] + Math.max(2, fRect[2]) / 2) * scaleX;
      const mcy = (fRect[1] + Math.max(2, fRect[3]) / 2) * scaleY;

      if (pfr && pfr.mt && Math.abs(pfr.mt) > 0.01) {
        const mtRad = (Number(pfr.mt) * Math.PI) / 180;
        const cosM = Math.cos(mtRad);
        const sinM = Math.sin(mtRad);
        const mtx = mcx - (cosM * mcx - sinM * mcy);
        const mty = mcy - (sinM * mcx + cosM * mcy);
        frameBaseMat = multiplyAffine([cosM, sinM, -sinM, cosM, mtx, mty], frameBaseMat);
      }

      const effT = resolveLinkedTransformAtFrame(
        ms.motionTransform || DEFAULT_LAYER_TRANSFORM,
        pTrans,
        pTransFrames[fi],
        fi,
        totalFrames,
        baseW,
        baseH
      );
      const isVis = fVis && effT.visible !== false && (Number(effT.opacity ?? 100) || 0) > 0.001;
      const alpha = isVis ? Math.max(0, Math.min(1, (Number(effT.opacity ?? 100) || 0) / 100)) : 0;

      let mat = frameBaseMat;
      if (!isDefaultLayerTransform(effT)) {
        const dx = (Number(effT.offsetX) || 0) * scaleX;
        const dy = (Number(effT.offsetY) || 0) * scaleY;
        const sRatio = Math.max(0.05, Math.min(5, (Number(effT.scale) || 100) / 100));
        const rotRad = ((Number(effT.rotation) || 0) * Math.PI) / 180;
        const fx = effT.flipH ? -1 : 1;
        const fy = effT.flipV ? -1 : 1;
        const cos = Math.cos(rotRad);
        const sin = Math.sin(rotRad);
        const a = cos * sRatio * fx;
        const b = sin * sRatio * fx;
        const c = -sin * sRatio * fy;
        const d = cos * sRatio * fy;
        const tx = mcx + dx - (a * mcx + c * mcy);
        const ty = mcy + dy - (b * mcx + d * mcy);
        mat = multiplyAffine([a, b, c, d, tx, ty], frameBaseMat);
      }

      spriteFrames.push({
        a: Number(alpha.toFixed(4)),
        x: 0,
        y: 0,
        w: lw,
        h: lh,
        t: mat,
        ...(ms.clipPath ? { clipPath: ms.clipPath } : {}),
      });
    }
    const band = resolveMaskDepthBand(ms);
    const entry = { key, fr: spriteFrames };
    if (band === 'belowOverlays') belowOverlaysMaskSprites.push(entry);
    else if (band === 'behindPrimary') behindPrimaryMaskSprites.push(entry);
    else if (band === 'aboveOverlays') aboveOverlaysMaskSprites.push(entry);
    else abovePrimaryMaskSprites.push(entry);

    const msShineCropped = options.maskShineCroppedFrames?.get(ms.id);
    const msShineSpec = options.maskShineSpecs?.get(ms.id);
    if (msShineCropped && msShineCropped.length > 0) {
      const targetMaskBucket =
        band === 'belowOverlays'
          ? belowOverlaysMaskSprites
          : band === 'behindPrimary'
          ? behindPrimaryMaskSprites
          : band === 'aboveOverlays'
          ? aboveOverlaysMaskSprites
          : abovePrimaryMaskSprites;
      appendCroppedShineTrack(targetMaskBucket, `vapmask_shine_${ms.id}`, msShineCropped, (fi, item) => {
        let transformedClip: string | undefined;
        if (ms.clipPath && String(ms.clipPath).trim().length > 0) {
          const sx = item.scaleX ?? 1;
          const sy = item.scaleY ?? 1;
          if (Math.abs(sx) > 1e-6 && Math.abs(sy) > 1e-6) {
            transformedClip = transformSvgPath2D(
              String(ms.clipPath),
              1 / sx,
              1 / sy,
              -item.x / sx,
              -item.y / sy
            );
          }
        }
        return {
          matrix: spriteFrames[fi].t,
          alpha: Number(spriteFrames[fi].a ?? 0),
          ...(transformedClip ? { clipPath: transformedClip } : {}),
        };
      });
    } else if (msShineSpec && msShineSpec.config?.enabled && msShineSpec.beamPngBytes?.length > 0) {
      const matteKey = `${key}.matte`;
      const mShineKey = `vapmask_shine_${ms.id}`;
      composedImages[mShineKey] = msShineSpec.beamPngBytes;
      const shineTotal = Math.max(totalFrames, Math.round(msShineSpec.totalShineFrames || totalFrames));
      const tw = Math.max(1, msShineSpec.targetW || lw);
      const th = Math.max(1, msShineSpec.targetH || lh);
      const mMatteEntry = { key: matteKey, fr: spriteFrames };
      const beamFrames = spriteFrames.map((sf, fi) => {
        const bt = computeUnifiedShineBeamFrameTransform(tw, th, fi, shineTotal, msShineSpec.config);
        const sfA = Number(sf.a ?? 0);
        if (!bt.active || sfA <= 0.001) {
          return {
            a: 0,
            x: 0,
            y: 0,
            w: msShineSpec.beamW,
            h: msShineSpec.beamH,
            t: sf.t,
          };
        }
        const beamMat = multiplyAffine(sf.t, applyUnifiedBeamTextureScale(bt.matrix, msShineSpec));
        return {
          a: Number(Math.max(0, Math.min(1, bt.alpha)).toFixed(4)),
          x: 0,
          y: 0,
          w: msShineSpec.beamW,
          h: msShineSpec.beamH,
          t: beamMat,
        };
      });
      const mShineEntry = { key: mShineKey, mk: matteKey, fr: beamFrames };
      if (band === 'belowOverlays') belowOverlaysMaskSprites.push(mMatteEntry, mShineEntry);
      else if (band === 'behindPrimary') behindPrimaryMaskSprites.push(mMatteEntry, mShineEntry);
      else if (band === 'aboveOverlays') aboveOverlaysMaskSprites.push(mMatteEntry, mShineEntry);
      else abovePrimaryMaskSprites.push(mMatteEntry, mShineEntry);
    } else {
      const msShineFrames = options.maskShineFrames?.get(ms.id);
      if (msShineFrames && msShineFrames.length > 0) {
        const msc = msShineFrames.length;
        for (let sfi = 0; sfi < msc; sfi++) {
          const bytes = msShineFrames[sfi];
          if (!bytes || bytes.length === 0) continue;
          const mShineKey = `vapmask_shine_${ms.id}_f${sfi}`;
          composedImages[mShineKey] = bytes;
          const shineFrs = spriteFrames.map((sf, k) => ({
            ...sf,
            a: k % msc === sfi ? sf.a : 0,
          }));
          const shineEntry = { key: mShineKey, fr: shineFrs };
          if (band === 'belowOverlays') belowOverlaysMaskSprites.push(shineEntry);
          else if (band === 'behindPrimary') behindPrimaryMaskSprites.push(shineEntry);
          else if (band === 'aboveOverlays') aboveOverlaysMaskSprites.push(shineEntry);
          else abovePrimaryMaskSprites.push(shineEntry);
        }
      }
    }
  }

  // 5. Process active watermark layers as top-level SVGA sprites (with optional full-screen Anti-AI grid & stealth keys)
  const watermarkFinalSprites: any[] = [];
  const wmList = options.watermarkSprites || [];
  for (let wmIdx = 0; wmIdx < wmList.length; wmIdx++) {
    const wm = wmList[wmIdx];
    if (!wm || !wm.imageKey || !wm.pngBytes || wm.pngBytes.length === 0) continue;

    // Optional full-screen diagonal dashed security grid underneath the movable hero badge
    if (wm.gridPngBytes && wm.gridPngBytes.length > 0) {
      const gridKey = wm.antiAiShield
        ? generateStealthWatermarkSpriteKey(`${wm.imageKey}_g`, wmIdx + 10)
        : `${wm.imageKey}_grid`;
      composedImages[gridKey] = wm.gridPngBytes;
      const gAlpha = Number(Math.max(0.02, Math.min(1, (Number(wm.gridOpacity ?? 38) || 0) / 100)).toFixed(4));
      const gMat: AffineMatrix = [1, 0, 0, 1, 0, 0];
      const gFrames: any[] = [];
      for (let fi = 0; fi < totalFrames; fi++) {
        const frameA = wm.antiAiShield
          ? Number(Math.max(0.01, Math.min(1, gAlpha * (0.985 + 0.015 * Math.sin(fi * 0.7)))).toFixed(4))
          : gAlpha;
        gFrames.push({
          a: frameA,
          x: 0,
          y: 0,
          w: targetW,
          h: targetH,
          t: gMat,
        });
      }
      watermarkFinalSprites.push({
        key: gridKey,
        fr: gFrames,
      });
    }

    const effectiveKey = wm.antiAiShield
      ? generateStealthWatermarkSpriteKey(wm.imageKey, wmIdx)
      : wm.imageKey;
    composedImages[effectiveKey] = wm.pngBytes;
    const wmBaseW = Math.max(1, wm.animWidth || baseW);
    const wmBaseH = Math.max(1, wm.animHeight || baseH);
    const sx = targetW / wmBaseW;
    const sy = targetH / wmBaseH;
    const w = Math.max(1, Math.round(wm.width * sx));
    const h = Math.max(1, Math.round(wm.height * sy));
    const cx = wm.x * sx;
    const cy = wm.y * sy;
    const s = Math.max(0.01, (Number(wm.scale) || 100) / 100);
    const rad = ((Number(wm.rotation) || 0) * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const a = Number((s * cos).toFixed(6));
    const b = Number((s * sin).toFixed(6));
    const c = Number((-s * sin).toFixed(6));
    const d = Number((s * cos).toFixed(6));
    const hw = w / 2;
    const hh = h / 2;
    const tx = Number((cx - a * hw - c * hh).toFixed(4));
    const ty = Number((cy - b * hw - d * hh).toFixed(4));
    const alpha = Number(Math.max(0, Math.min(1, (Number(wm.opacity ?? 100) || 0) / 100)).toFixed(4));
    const mat: AffineMatrix = [a, b, c, d, tx, ty];
    const wmFrames: any[] = [];
    for (let fi = 0; fi < totalFrames; fi++) {
      const frameA = wm.antiAiShield
        ? Number(Math.max(0.01, Math.min(1, alpha * (0.985 + 0.015 * Math.sin(fi * 0.7)))).toFixed(4))
        : alpha;
      wmFrames.push({
        a: frameA,
        x: 0,
        y: 0,
        w,
        h,
        t: mat,
      });
    }
    watermarkFinalSprites.push({
      key: effectiveKey,
      fr: wmFrames,
    });
    const wmShineCropped = options.watermarkShineCroppedFrames?.get(wm.imageKey);
    const wmShineSpec = options.watermarkShineSpecs?.get(wm.imageKey);
    if (wmShineCropped && wmShineCropped.length > 0) {
      appendCroppedShineTrack(watermarkFinalSprites, `${effectiveKey}_sh`, wmShineCropped, (fi) => ({
        matrix: wmFrames[fi].t,
        alpha: Number(wmFrames[fi].a ?? 0),
      }));
    } else if (wmShineSpec && wmShineSpec.config?.enabled && wmShineSpec.beamPngBytes?.length > 0) {
      const matteKey = `${effectiveKey}.matte`;
      const wmShineKey = `${effectiveKey}_sh`;
      composedImages[wmShineKey] = wmShineSpec.beamPngBytes;
      const shineTotal = Math.max(totalFrames, Math.round(wmShineSpec.totalShineFrames || totalFrames));
      const tw = Math.max(1, wmShineSpec.targetW || w);
      const th = Math.max(1, wmShineSpec.targetH || h);
      watermarkFinalSprites.push({
        key: matteKey,
        fr: wmFrames,
      });
      watermarkFinalSprites.push({
        key: wmShineKey,
        mk: matteKey,
        fr: wmFrames.map((wf, fi) => {
          const bt = computeUnifiedShineBeamFrameTransform(tw, th, fi, shineTotal, wmShineSpec.config);
          const wfA = Number(wf.a ?? 0);
          if (!bt.active || wfA <= 0.001) {
            return {
              a: 0,
              x: 0,
              y: 0,
              w: wmShineSpec.beamW,
              h: wmShineSpec.beamH,
              t: wf.t,
            };
          }
          const beamMat = multiplyAffine(wf.t, applyUnifiedBeamTextureScale(bt.matrix, wmShineSpec));
          return {
            a: Number(Math.max(0, Math.min(1, bt.alpha)).toFixed(4)),
            x: 0,
            y: 0,
            w: wmShineSpec.beamW,
            h: wmShineSpec.beamH,
            t: beamMat,
          };
        }),
      });
    } else {
      const wmShine = options.watermarkShineFrames?.get(wm.imageKey);
      if (wmShine && wmShine.length > 0) {
        const wsc = wmShine.length;
        for (let sfi = 0; sfi < wsc; sfi++) {
          const bytes = wmShine[sfi];
          if (!bytes || bytes.length === 0) continue;
          const wmShineKey = `${effectiveKey}_sh_f${sfi}`;
          composedImages[wmShineKey] = bytes;
          watermarkFinalSprites.push({
            key: wmShineKey,
            fr: wmFrames.map((wf, k) => ({
              ...wf,
              a: k % wsc === sfi ? wf.a : 0,
            })),
          });
        }
      }
    }
  }

  // Combine in exact visual order:
  // Below-All Masks -> Underlay Added Layers -> Behind-Gift Masks -> Primary Sprites -> Above-Gift (Behind-Frame) Masks -> Overlay Added Layers -> Above-All Masks -> Watermarks
  const finalSprites = [
    ...belowOverlaysMaskSprites,
    ...underlaySprites,
    ...behindPrimaryMaskSprites,
    ...transformedPrimarySprites,
    ...abovePrimaryMaskSprites,
    ...overlaySprites,
    ...aboveOverlaysMaskSprites,
    ...watermarkFinalSprites,
  ];

  return {
    w: targetW,
    h: targetH,
    fps: targetFps,
    n: totalFrames,
    im: composedImages,
    sp: finalSprites,
    audiosRaw: primaryMovie.audiosRaw,
    shapes: primaryMovie.shapes,
    matte: primaryMovie.matte,
  };
}

export function interpolateTransformAtFrame(
  transform: ProjectLayerTransform | undefined,
  currentFrame: number,
  totalFrames: number,
  baseW = 500,
  baseH = 500
): ProjectLayerTransform {
  if (!transform) return DEFAULT_LAYER_TRANSFORM;
  if (transform.visible === false) {
    return { ...transform, visible: false, opacity: 0 };
  }

  // Respect explicit visibility duration window inside the gift (e.g. show from frame 15 to 60)
  let visStart = 0;
  if (transform.visibilityEnabled) {
    visStart = Math.max(0, Math.round(Number(transform.visibilityStartFrame ?? 0)));
    const rawVisEnd = transform.visibilityEndFrame;
    const visEnd =
      rawVisEnd !== undefined && Number.isFinite(Number(rawVisEnd))
        ? Math.max(visStart, Math.round(Number(rawVisEnd)))
        : Math.max(visStart, Math.max(1, totalFrames) - 1);
    if (currentFrame < visStart || currentFrame > visEnd) {
      return { ...transform, visible: false, opacity: 0 };
    }
  }

  const rawStartF = Number(transform.startFrame ?? 0);
  const rawEndF = Number(transform.endFrame ?? 30);
  const span = Math.max(1, rawEndF - rawStartF);
  const effStartF = transform.visibilityEnabled ? Math.max(visStart, rawStartF) : rawStartF;
  const effEndF = effStartF + span;
  const rawProgress = Math.max(0, Math.min(1, (currentFrame - effStartF) / span));

  if (Array.isArray(transform.motionWaypoints) && transform.motionWaypoints.length > 0) {
    const wps = [...transform.motionWaypoints].sort((a, b) => a.frame - b.frame);
    if (currentFrame <= wps[0].frame) {
      return { ...transform, offsetX: wps[0].offsetX, offsetY: wps[0].offsetY, scale: wps[0].scale, rotation: wps[0].rotation, opacity: wps[0].opacity };
    }
    if (currentFrame >= wps[wps.length - 1].frame) {
      const last = wps[wps.length - 1];
      return { ...transform, offsetX: last.offsetX, offsetY: last.offsetY, scale: last.scale, rotation: last.rotation, opacity: last.opacity };
    }
    let prev = wps[0];
    let next = wps[1];
    for (let i = 0; i < wps.length - 1; i++) {
      if (currentFrame >= wps[i].frame && currentFrame <= wps[i + 1].frame) {
        prev = wps[i];
        next = wps[i + 1];
        break;
      }
    }
    const segSpan = Math.max(1, next.frame - prev.frame);
    const p = Math.max(0, Math.min(1, (currentFrame - prev.frame) / segSpan));
    const easeP = p * p * (3 - 2 * p);
    return {
      ...transform,
      offsetX: prev.offsetX + (next.offsetX - prev.offsetX) * easeP,
      offsetY: prev.offsetY + (next.offsetY - prev.offsetY) * easeP,
      scale: prev.scale + (next.scale - prev.scale) * easeP,
      rotation: prev.rotation + (next.rotation - prev.rotation) * easeP,
      opacity: prev.opacity + (next.opacity - prev.opacity) * easeP,
    };
  }

  const preset = transform.animationPreset || 'none';
  const targetX = Number(transform.offsetX) || 0;
  const targetY = Number(transform.offsetY) || 0;
  const targetScale = Number(transform.scale) || 100;
  const targetOpacity = Number(transform.opacity ?? 100);
  const targetRot = Number(transform.rotation) || 0;

  if (preset === 'none') {
    return transform;
  }

  // Continuous loop presets remain alive throughout the visible window after smooth fade-in
  const loopAge = Math.max(0, currentFrame - effStartF);
  const entranceFade = Math.min(1, loopAge / Math.max(3, Math.min(8, Math.round(span * 0.35))));

  if (preset === 'heartbeatPulse') {
    const phase = (loopAge % 20) / 20;
    let boost = 0;
    if (phase < 0.16) boost = Math.sin((phase / 0.16) * Math.PI) * 0.14;
    else if (phase >= 0.22 && phase < 0.4) boost = Math.sin(((phase - 0.22) / 0.18) * Math.PI) * 0.08;
    return {
      ...transform,
      scale: targetScale * (1 + boost),
      opacity: targetOpacity * (loopAge < 3 ? 0.3 + 0.7 * entranceFade : 1),
    };
  }

  if (preset === 'breathingAura') {
    const wave = Math.sin((loopAge / 28) * Math.PI * 2);
    return {
      ...transform,
      scale: targetScale * (1 + wave * 0.065),
      opacity: targetOpacity * (0.88 + wave * 0.12) * (loopAge < 4 ? entranceFade : 1),
    };
  }

  if (preset === 'floatingHover') {
    const wave = Math.sin((loopAge / 24) * Math.PI * 2);
    const sway = Math.cos((loopAge / 30) * Math.PI * 2);
    return {
      ...transform,
      offsetY: targetY + wave * (baseH * 0.032),
      offsetX: targetX + sway * (baseW * 0.014),
      rotation: targetRot + wave * 3.5,
      opacity: targetOpacity * (loopAge < 4 ? entranceFade : 1),
    };
  }

  if (preset === 'swayRightLeft') {
    // Smooth continuous right <-> left horizontal sway with gentle banking angle
    const cycle = Math.sin((loopAge / 26) * Math.PI * 2);
    const tilt = Math.cos((loopAge / 26) * Math.PI * 2);
    return {
      ...transform,
      offsetX: targetX + cycle * (baseW * 0.16),
      offsetY: targetY,
      rotation: targetRot + tilt * 3.5,
      opacity: targetOpacity * (loopAge < 4 ? entranceFade : 1),
    };
  }

  if (preset === 'windBreeze') {
    // Multi-harmonic organic wind gust drifting left & right with subtle lift and tilt
    const gustMain = Math.sin((loopAge / 28) * Math.PI * 2);
    const gustSub = Math.sin((loopAge / 13) * Math.PI * 2) * 0.32;
    const combined = (gustMain + gustSub) / 1.32;
    const lift = Math.cos((loopAge / 20) * Math.PI * 2);
    return {
      ...transform,
      offsetX: targetX + combined * (baseW * 0.2),
      offsetY: targetY + lift * (baseH * 0.028),
      rotation: targetRot + combined * 7.5,
      scale: targetScale * (1 + Math.abs(combined) * 0.03),
      opacity: targetOpacity * (loopAge < 4 ? entranceFade : 1),
    };
  }

  if (preset === 'orbitFloat') {
    const ang = (loopAge / 32) * Math.PI * 2;
    const orbitX = Math.cos(ang) * (baseW * 0.085);
    const orbitY = Math.sin(ang) * (baseH * 0.048);
    const depth = Math.sin(ang);
    return {
      ...transform,
      offsetX: targetX + orbitX,
      offsetY: targetY + orbitY,
      scale: targetScale * (1 + depth * 0.055),
      rotation: targetRot + Math.cos(ang) * 2.5,
      opacity: targetOpacity * (loopAge < 4 ? entranceFade : 1),
    };
  }

  if (preset === 'neonStrobe') {
    const pulse = 0.5 + 0.5 * Math.sin((loopAge / 14) * Math.PI * 2);
    return {
      ...transform,
      scale: targetScale * (0.98 + pulse * 0.065),
      opacity: targetOpacity * (0.68 + pulse * 0.32) * (loopAge < 3 ? entranceFade : 1),
    };
  }

  if (preset === 'shimmerWaveLoop') {
    const wave = Math.sin((loopAge / 24) * Math.PI * 2);
    const sub = Math.cos((loopAge / 12) * Math.PI * 2);
    return {
      ...transform,
      offsetY: targetY + wave * (baseH * 0.018),
      scale: targetScale * (1 + wave * 0.045 + sub * 0.015),
      rotation: targetRot + Math.sin((loopAge / 30) * Math.PI * 2) * 2.2,
      opacity: targetOpacity * (0.9 + 0.1 * sub) * (loopAge < 4 ? entranceFade : 1),
    };
  }

  if (preset === 'figureEightOrbit') {
    const t = (loopAge / 34) * Math.PI * 2;
    return {
      ...transform,
      offsetX: targetX + Math.sin(t) * (baseW * 0.095),
      offsetY: targetY + Math.sin(2 * t) * (baseH * 0.042),
      scale: targetScale * (1 + Math.cos(t) * 0.045),
      rotation: targetRot + Math.sin(t) * 3.5,
      opacity: targetOpacity * (loopAge < 4 ? entranceFade : 1),
    };
  }

  if (preset === 'luxuryCrownBob') {
    const t = (loopAge / 26) * Math.PI * 2;
    const hover = Math.sin(t);
    return {
      ...transform,
      offsetY: targetY - Math.abs(hover) * (baseH * 0.025),
      scale: targetScale * (1 + Math.max(0, hover) * 0.055),
      rotation: targetRot + Math.cos(t) * 2.8,
      opacity: targetOpacity * (loopAge < 4 ? entranceFade : 1),
    };
  }

  if (preset === 'vortexSpinSlow') {
    const deg = ((loopAge / 48) * 360) % 360;
    const signedDeg = deg > 180 ? deg - 360 : deg;
    const breath = Math.sin((loopAge / 24) * Math.PI * 2);
    return {
      ...transform,
      scale: targetScale * (1 + breath * 0.04),
      rotation: signedDeg + targetRot,
      opacity: targetOpacity * (loopAge < 4 ? entranceFade : 1),
    };
  }

  if (preset === 'glitchNeonPulse') {
    const phase = (loopAge % 18) / 18;
    const sharp = phase < 0.14 ? 1 : phase > 0.5 && phase < 0.58 ? 0.85 : 0;
    const jitterX = sharp > 0 ? Math.sin(loopAge * 9.7) * (baseW * 0.014) : 0;
    return {
      ...transform,
      offsetX: targetX + jitterX,
      scale: targetScale * (1 + sharp * 0.07),
      opacity: targetOpacity * (sharp > 0 ? 0.78 + 0.22 * sharp : 1) * (loopAge < 3 ? entranceFade : 1),
    };
  }

  if (preset === 'heroShowcaseLoop') {
    const t = (loopAge / 30) * Math.PI * 2;
    const peak = 0.5 - 0.5 * Math.cos(t);
    return {
      ...transform,
      offsetY: targetY - peak * (baseH * 0.028),
      scale: targetScale * (1 + peak * 0.085),
      rotation: targetRot + Math.sin(t) * 3,
      opacity: targetOpacity * (loopAge < 4 ? entranceFade : 1),
    };
  }

  if (rawProgress >= 1 || currentFrame >= effEndF) {
    if (preset === 'glideRightToLeft') {
      return { ...transform, offsetX: targetX - baseW * 1.05, opacity: 0, visible: false };
    }
    if (preset === 'glideLeftToRight') {
      return { ...transform, offsetX: targetX + baseW * 1.05, opacity: 0, visible: false };
    }
    return transform;
  }

  // Smooth cubic / quartic ease-out & smoothstep helpers
  const p = rawProgress * rawProgress * (3 - 2 * rawProgress);
  const easeOutCubic = 1 - Math.pow(1 - rawProgress, 3);
  const easeOutQuart = 1 - Math.pow(1 - rawProgress, 4);
  const easeOutBack = (t: number, s = 1.70158) => {
    const inv = t - 1;
    return 1 + (s + 1) * Math.pow(inv, 3) + s * Math.pow(inv, 2);
  };
  const easeOutElastic = (t: number) => {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    const c4 = (2 * Math.PI) / 3;
    return Math.pow(2, -9 * t) * Math.sin((t * 10 - 0.75) * c4) + 1;
  };

  if (preset === 'flyInLeft') {
    // Enters from left side (-offset) gliding smoothly rightward to center
    const e = easeOutQuart;
    return {
      ...transform,
      offsetX: targetX - baseW * 0.88 * (1 - e),
      offsetY: targetY,
      scale: targetScale * (0.72 + 0.28 * e),
      opacity: targetOpacity * Math.min(1, rawProgress * 2.4),
      rotation: targetRot - 8 * (1 - e),
    };
  } else if (preset === 'flyInRight') {
    // Enters from right side (+offset) gliding smoothly leftward to center
    const e = easeOutQuart;
    return {
      ...transform,
      offsetX: targetX + baseW * 0.88 * (1 - e),
      offsetY: targetY,
      scale: targetScale * (0.72 + 0.28 * e),
      opacity: targetOpacity * Math.min(1, rawProgress * 2.4),
      rotation: targetRot + 8 * (1 - e),
    };
  } else if (preset === 'glideRightToLeft') {
    // Full smooth horizontal pass from far right edge across to far left edge
    const edgeFade =
      rawProgress < 0.14
        ? rawProgress / 0.14
        : rawProgress > 0.86
        ? (1 - rawProgress) / 0.14
        : 1;
    return {
      ...transform,
      offsetX: targetX + baseW * 1.05 * (1 - 2 * p),
      offsetY: targetY - Math.sin(rawProgress * Math.PI) * (baseH * 0.04),
      scale: targetScale * (0.94 + 0.08 * Math.sin(rawProgress * Math.PI)),
      opacity: targetOpacity * Math.max(0, Math.min(1, edgeFade)),
      rotation: targetRot - Math.sin(rawProgress * Math.PI) * 4,
    };
  } else if (preset === 'glideLeftToRight') {
    // Full smooth horizontal pass from far left edge across to far right edge
    const edgeFade =
      rawProgress < 0.14
        ? rawProgress / 0.14
        : rawProgress > 0.86
        ? (1 - rawProgress) / 0.14
        : 1;
    return {
      ...transform,
      offsetX: targetX - baseW * 1.05 * (1 - 2 * p),
      offsetY: targetY - Math.sin(rawProgress * Math.PI) * (baseH * 0.04),
      scale: targetScale * (0.94 + 0.08 * Math.sin(rawProgress * Math.PI)),
      opacity: targetOpacity * Math.max(0, Math.min(1, edgeFade)),
      rotation: targetRot + Math.sin(rawProgress * Math.PI) * 4,
    };
  } else if (preset === 'slideBounceRightLeft') {
    // Damped springy horizontal left-right settle onto target center
    const decay = Math.pow(1 - rawProgress, 1.8);
    const dampSwing = Math.cos(rawProgress * Math.PI * 3.5) * (baseW * 0.34) * decay;
    return {
      ...transform,
      offsetX: targetX + dampSwing,
      offsetY: targetY,
      scale: targetScale * (0.85 + 0.15 * easeOutCubic),
      rotation: targetRot + Math.cos(rawProgress * Math.PI * 3.5) * 8 * decay,
      opacity: targetOpacity * Math.min(1, rawProgress * 3),
    };
  } else if (preset === 'dropFromTop') {
    const e = easeOutBack(rawProgress, 1.45);
    return {
      ...transform,
      offsetX: targetX,
      offsetY: targetY - baseH * 0.65 * (1 - e),
      scale: targetScale * (1.16 - 0.16 * Math.min(1, easeOutCubic)),
      opacity: targetOpacity * Math.min(1, rawProgress * 2.5),
      rotation: targetRot,
    };
  } else if (preset === 'riseFromBottom') {
    const e = easeOutBack(rawProgress, 1.35);
    return {
      ...transform,
      offsetX: targetX,
      offsetY: targetY + baseH * 0.68 * (1 - e),
      scale: targetScale * (0.82 + 0.18 * Math.min(1, easeOutCubic)),
      opacity: targetOpacity * Math.min(1, rawProgress * 2.4),
      rotation: targetRot,
    };
  } else if (preset === 'royalEntrance') {
    const e = easeOutQuart;
    const settleScale = 1 + (1 - e) * 0.35 + Math.sin(e * Math.PI) * 0.06;
    return {
      ...transform,
      offsetX: targetX,
      offsetY: targetY - baseH * 0.16 * (1 - e),
      scale: targetScale * settleScale,
      opacity: targetOpacity * Math.min(1, rawProgress * 2.6),
      rotation: targetRot + (1 - e) * 6,
    };
  } else if (preset === 'zoomIn') {
    return {
      ...transform,
      offsetX: targetX,
      offsetY: targetY,
      scale: targetScale * (0.1 + 0.9 * easeOutCubic),
      opacity: targetOpacity * p,
      rotation: targetRot,
    };
  } else if (preset === 'elasticBounce') {
    const el = Math.max(0.05, easeOutElastic(rawProgress));
    return {
      ...transform,
      offsetX: targetX,
      offsetY: targetY,
      scale: targetScale * el,
      opacity: targetOpacity * Math.min(1, rawProgress * 3),
      rotation: targetRot,
    };
  } else if (preset === 'rubberSnap') {
    const el = Math.max(0.2, easeOutElastic(rawProgress));
    return {
      ...transform,
      offsetX: targetX,
      offsetY: targetY,
      scale: targetScale * (1.28 - 0.28 * el),
      opacity: targetOpacity * Math.min(1, rawProgress * 3.2),
      rotation: targetRot + (1 - Math.min(1, easeOutCubic)) * -10,
    };
  } else if (preset === 'popPulse') {
    const popScale =
      p < 0.7
        ? targetScale * (p / 0.7) * 1.18
        : targetScale * (1.18 - 0.18 * ((p - 0.7) / 0.3));
    return {
      ...transform,
      offsetX: targetX,
      offsetY: targetY,
      scale: popScale,
      opacity: targetOpacity * Math.min(1, p * 1.6),
      rotation: targetRot,
    };
  } else if (preset === 'spinFade') {
    return {
      ...transform,
      offsetX: targetX,
      offsetY: targetY,
      scale: targetScale * Math.max(0.05, easeOutCubic),
      opacity: targetOpacity * p,
      rotation: targetRot + (1 - easeOutCubic) * -180,
    };
  } else if (preset === 'spiralZoom') {
    const arcY = Math.sin(rawProgress * Math.PI) * (-baseH * 0.12) * (1 - rawProgress);
    return {
      ...transform,
      offsetX: targetX,
      offsetY: targetY + arcY,
      scale: targetScale * (0.12 + 0.88 * easeOutCubic),
      opacity: targetOpacity * Math.min(1, rawProgress * 1.8),
      rotation: targetRot + (1 - easeOutCubic) * -360,
    };
  } else if (preset === 'slideFade') {
    return {
      ...transform,
      offsetX: targetX,
      offsetY: targetY + baseH * 0.4 * (1 - easeOutCubic),
      scale: targetScale,
      opacity: targetOpacity * p,
      rotation: targetRot,
    };
  } else if (preset === 'flip3DReveal') {
    const flipWave = Math.cos((1 - easeOutCubic) * Math.PI * 1.5);
    const sc = targetScale * Math.max(0.08, Math.abs(flipWave) * 0.45 + 0.55 * easeOutCubic);
    return {
      ...transform,
      offsetX: targetX,
      offsetY: targetY - Math.sin(rawProgress * Math.PI) * (baseH * 0.08),
      scale: sc,
      rotation: targetRot + (1 - easeOutCubic) * 28,
      opacity: targetOpacity * Math.min(1, rawProgress * 2.2),
    };
  } else if (preset === 'swingPendulum') {
    const decay = Math.pow(1 - rawProgress, 1.5);
    const swing = Math.sin(rawProgress * Math.PI * 3.5) * 24 * decay;
    return {
      ...transform,
      offsetX: targetX + Math.sin(rawProgress * Math.PI * 3.5) * (baseW * 0.06) * decay,
      offsetY: targetY - (1 - easeOutCubic) * (baseH * 0.18),
      scale: targetScale * (0.75 + 0.25 * easeOutCubic),
      rotation: targetRot + swing,
      opacity: targetOpacity * Math.min(1, rawProgress * 2.5),
    };
  } else if (preset === 'shakeImpact') {
    if (rawProgress < 0.3) {
      const k = rawProgress / 0.3;
      return {
        ...transform,
        offsetX: targetX,
        offsetY: targetY,
        scale: targetScale * (1.42 - 0.42 * k),
        opacity: targetOpacity * k,
        rotation: targetRot,
      };
    }
    const tShake = (rawProgress - 0.3) / 0.7;
    const damp = (1 - tShake) * (1 - tShake);
    return {
      ...transform,
      offsetX: targetX + Math.sin(tShake * Math.PI * 6) * (baseW * 0.045) * damp,
      offsetY: targetY + Math.cos(tShake * Math.PI * 5) * (baseH * 0.025) * damp,
      scale: targetScale * (1 + 0.05 * damp),
      rotation: targetRot + Math.sin(tShake * Math.PI * 6) * 5 * damp,
      opacity: targetOpacity,
    };
  } else if (preset === 'glowFlashReveal') {
    const flash =
      rawProgress < 0.2
        ? rawProgress / 0.2
        : 0.55 + 0.45 * Math.abs(Math.sin(rawProgress * Math.PI * 3.5));
    return {
      ...transform,
      offsetX: targetX,
      offsetY: targetY,
      scale: targetScale * (1.28 - 0.28 * easeOutCubic),
      opacity: targetOpacity * (rawProgress > 0.85 ? 1 : flash),
      rotation: targetRot,
    };
  } else if (preset === 'cinematicSlam') {
    if (rawProgress < 0.55) {
      const k = rawProgress / 0.55;
      const slam = k * k * k;
      return {
        ...transform,
        offsetX: targetX,
        offsetY: targetY - baseH * 0.24 * (1 - slam),
        scale: targetScale * (1.7 - 0.7 * slam),
        opacity: targetOpacity * Math.min(1, k * 2.2),
        rotation: targetRot + (1 - slam) * -4,
      };
    }
    const r = (rawProgress - 0.55) / 0.45;
    const damp = Math.pow(1 - r, 2);
    const bounce = Math.sin(r * Math.PI * 3) * damp;
    return {
      ...transform,
      offsetX: targetX,
      offsetY: targetY - Math.abs(bounce) * (baseH * 0.03),
      scale: targetScale * (1 + bounce * 0.09),
      rotation: targetRot + bounce * 2.5,
      opacity: targetOpacity,
    };
  } else if (preset === 'diagonalSwoosh') {
    const e = easeOutQuart;
    const arc = Math.sin(e * Math.PI) * (baseH * 0.09) * (1 - e);
    return {
      ...transform,
      offsetX: targetX + baseW * 0.72 * (1 - e),
      offsetY: targetY - baseH * 0.52 * (1 - e) + arc,
      scale: targetScale * (0.42 + 0.58 * easeOutBack(rawProgress, 1.15)),
      rotation: targetRot + 18 * (1 - e),
      opacity: targetOpacity * Math.min(1, rawProgress * 2.5),
    };
  } else if (preset === 'meteorDashRight') {
    const e = 1 - Math.pow(1 - rawProgress, 5);
    const overshoot = rawProgress > 0.7 ? Math.sin(((rawProgress - 0.7) / 0.3) * Math.PI) * (-baseW * 0.025) : 0;
    return {
      ...transform,
      offsetX: targetX + baseW * 1.12 * (1 - e) + overshoot,
      offsetY: targetY - baseH * 0.18 * (1 - e),
      scale: targetScale * (0.65 + 0.35 * easeOutCubic),
      rotation: targetRot + 14 * (1 - e),
      opacity: targetOpacity * Math.min(1, rawProgress * 3.5),
    };
  } else if (preset === 'meteorDashLeft') {
    const e = 1 - Math.pow(1 - rawProgress, 5);
    const overshoot = rawProgress > 0.7 ? Math.sin(((rawProgress - 0.7) / 0.3) * Math.PI) * (baseW * 0.025) : 0;
    return {
      ...transform,
      offsetX: targetX - baseW * 1.12 * (1 - e) + overshoot,
      offsetY: targetY - baseH * 0.18 * (1 - e),
      scale: targetScale * (0.65 + 0.35 * easeOutCubic),
      rotation: targetRot - 14 * (1 - e),
      opacity: targetOpacity * Math.min(1, rawProgress * 3.5),
    };
  } else if (preset === 'curtainRevealCenter') {
    const e = easeOutBack(rawProgress, 1.35);
    return {
      ...transform,
      offsetX: targetX,
      offsetY: targetY + (1 - easeOutCubic) * (baseH * 0.06),
      scale: targetScale * (0.2 + 0.8 * e),
      rotation: targetRot,
      opacity: targetOpacity * Math.min(1, rawProgress * 2.4),
    };
  } else if (preset === 'spiralOrbitLand') {
    const remain = 1 - easeOutCubic;
    const rad = remain * Math.PI * 2.4;
    const radiusX = remain * baseW * 0.32;
    const radiusY = remain * baseH * 0.22;
    return {
      ...transform,
      offsetX: targetX + Math.cos(rad) * radiusX,
      offsetY: targetY + Math.sin(rad) * radiusY,
      scale: targetScale * (0.35 + 0.65 * easeOutCubic),
      rotation: targetRot + remain * -90,
      opacity: targetOpacity * Math.min(1, rawProgress * 2.4),
    };
  }

  return transform;
}

export interface ShineSweepGeometry {
  active: boolean;
  sweepPos: number;
  envelope: number;
  beamWidthRatio: number;
}

/**
 * Computes normalized sweep position (-0.45..1.45 across beam normal) & brightness envelope
 * for per-layer luxury metallic shine/shimmer highlights.
 */
export function computeShineSweepProgress(
  frameIdx: number,
  totalFrames: number,
  shine?: LayerShineConfig | null
): ShineSweepGeometry {
  if (!shine || !shine.enabled) {
    return { active: false, sweepPos: -1, envelope: 0, beamWidthRatio: 0.28 };
  }
  const safeTotal = Math.max(1, Math.round(totalFrames));
  const safeFrame = Math.max(0, frameIdx);
  const speed = Math.max(0.3, Math.min(3.5, Number(shine.speed) || 1.25));
  const widthPct = Math.max(8, Math.min(90, Number(shine.widthPct) || 28));
  const freq = shine.frequency || 'continuous';

  const periodFrames = Math.max(12, Math.round(36 / speed));
  let cycleT = 0;
  let envelope = 1;

  const effWidthRatio = (widthPct / 100) * (shine.doubleBeam !== false ? 1.36 : 1.0);
  const halfSweepSpan = Math.max(0.92, (0.62 + 0.5 * effWidthRatio) / 1.2);
  const sweepStart = 0.5 - halfSweepSpan;
  const sweepDist = halfSweepSpan * 2;

  if (freq === 'sweepOnce') {
    const win = Math.max(8, Math.min(safeTotal, periodFrames));
    cycleT = Math.min(1, safeFrame / Math.max(1, win - 1));
    envelope = cycleT >= 1 ? 0 : Math.sin(cycleT * Math.PI);
    return {
      active: envelope > 0.01,
      sweepPos: sweepStart + cycleT * sweepDist,
      envelope,
      beamWidthRatio: widthPct / 100,
    };
  }

  if (freq === 'repeat') {
    const repeatN = Math.max(1, Math.min(50, Math.round(Number(shine.repeatCount) || 3)));
    if (safeTotal <= 1) {
      return {
        active: true,
        sweepPos: 0.5,
        envelope: 1,
        beamWidthRatio: widthPct / 100,
      };
    }
    const wrappedFrame = safeFrame % safeTotal;
    const slotFrames = safeTotal / repeatN;
    const slotPos = (wrappedFrame / safeTotal) * repeatN;
    const slotPhase = slotPos - Math.floor(slotPos);
    const naturalSweepFrames = Math.max(6, Math.round((36 * 0.78) / speed));
    const activePortion = Math.min(
      0.86,
      Math.max(2, naturalSweepFrames) / Math.max(1, slotFrames)
    );
    if (slotPhase > activePortion) {
      return {
        active: false,
        sweepPos: 0.5 + halfSweepSpan,
        envelope: 0,
        beamWidthRatio: widthPct / 100,
      };
    }
    cycleT = slotPhase / activePortion;
    envelope = Math.sin(cycleT * Math.PI);
    return {
      active: envelope > 0.01,
      sweepPos: sweepStart + cycleT * sweepDist,
      envelope,
      beamWidthRatio: widthPct / 100,
    };
  }

  if (safeTotal <= 1) {
    return {
      active: true,
      sweepPos: 0.5,
      envelope: 1,
      beamWidthRatio: widthPct / 100,
    };
  }

  // Align continuous/pulse loop cycles seamlessly to totalFrames so the shine
  // finishes cleanly without freezing or clipping abruptly at the end of duration.
  const wrappedFrame = safeFrame % safeTotal;
  const cycles = Math.max(1, Math.round(safeTotal / periodFrames));
  const slotPos = (wrappedFrame / safeTotal) * cycles;
  const slotPhase = slotPos - Math.floor(slotPos);

  if (freq === 'pulse') {
    const activePortion = 0.92;
    if (slotPhase > activePortion) {
      return {
        active: false,
        sweepPos: 1.5,
        envelope: 0,
        beamWidthRatio: widthPct / 100,
      };
    }
    const doublePhase = ((slotPhase / activePortion) * 2) % 1;
    cycleT = doublePhase;
    envelope = Math.sin(doublePhase * Math.PI);
  } else {
    // 'continuous': smooth metallic glint occupying ~86% of cycle + brief clean rest gap at end
    const activePortion = 0.86;
    if (slotPhase > activePortion) {
      return {
        active: false,
        sweepPos: 1.5,
        envelope: 0,
        beamWidthRatio: widthPct / 100,
      };
    }
    cycleT = slotPhase / activePortion;
    envelope = Math.sin(cycleT * Math.PI);
  }

  return {
    active: envelope > 0.01,
    sweepPos: sweepStart + cycleT * sweepDist,
    envelope,
    beamWidthRatio: widthPct / 100,
  };
}

function hexToRgbTuple(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    return [
      parseInt(clean[0] + clean[0], 16) || 255,
      parseInt(clean[1] + clean[1], 16) || 255,
      parseInt(clean[2] + clean[2], 16) || 255,
    ];
  }
  if (clean.length >= 6) {
    return [
      parseInt(clean.slice(0, 2), 16) || 255,
      parseInt(clean.slice(2, 4), 16) || 255,
      parseInt(clean.slice(4, 6), 16) || 255,
    ];
  }
  return [255, 255, 255];
}

function computeShinePeakAlpha(shine: LayerShineConfig, envelope: number): number {
  const intensity = Math.max(0.1, Math.min(1, (Number(shine.intensity) || 85) / 100));
  const env = Math.max(0, Math.min(1, envelope));
  return Math.max(0, Math.min(0.96, intensity * Math.pow(env, 1.15)));
}

function computeShineBeamBellProfile(dist: number, edgeSoftnessPct?: number): number {
  const softPct = Math.max(0, Math.min(100, Number.isFinite(Number(edgeSoftnessPct)) ? Number(edgeSoftnessPct) : 75));
  const softNorm = softPct / 100;
  const cosBase = Math.max(0, 0.5 + 0.5 * Math.cos(Math.PI * dist));
  const defaultBell = Math.pow(cosBase, 1.9);
  if (Math.abs(softNorm - 0.75) < 0.005) {
    return defaultBell;
  }
  if (softNorm < 0.75) {
    const u = softNorm / 0.75;
    const crispPlateau = Math.pow(Math.max(0, 1 - Math.pow(Math.min(1, Math.abs(dist)), 2.6)), 1.25);
    return crispPlateau * (1 - u) + defaultBell * u;
  }
  const extraExp = 1.9 + ((softNorm - 0.75) / 0.25) * 1.7;
  return Math.pow(cosBase, extraExp);
}

function addAfterEffectsShineStops(
  grad: CanvasGradient,
  shine: LayerShineConfig,
  alphaScale: number
): void {
  const s = Math.max(0, Math.min(1, alphaScale));
  const steps = 20;
  if (shine.preset === 'rainbow') {
    const anchors: Array<{ t: number; rgb: [number, number, number] }> = [
      { t: 0.0, rgb: [244, 114, 182] },
      { t: 0.22, rgb: [244, 114, 182] },
      { t: 0.36, rgb: [251, 191, 36] },
      { t: 0.5, rgb: [255, 255, 255] },
      { t: 0.64, rgb: [56, 189, 248] },
      { t: 0.8, rgb: [168, 85, 247] },
      { t: 1.0, rgb: [168, 85, 247] },
    ];
    const sampleAnchor = (t: number): [number, number, number] => {
      for (let i = 0; i < anchors.length - 1; i++) {
        const a = anchors[i];
        const b = anchors[i + 1];
        if (t >= a.t && t <= b.t) {
          const u = (t - a.t) / Math.max(1e-5, b.t - a.t);
          return [
            Math.round(a.rgb[0] + (b.rgb[0] - a.rgb[0]) * u),
            Math.round(a.rgb[1] + (b.rgb[1] - a.rgb[1]) * u),
            Math.round(a.rgb[2] + (b.rgb[2] - a.rgb[2]) * u),
          ];
        }
      }
      return [255, 255, 255];
    };
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const dist = Math.abs(t * 2 - 1);
      const bell = computeShineBeamBellProfile(dist, shine.edgeSoftnessPct);
      const hot = Math.pow(0.5 + 0.5 * Math.cos(Math.PI * dist), 7.5);
      const [br, bg, bb] = sampleAnchor(t);
      const r = Math.round(br + (255 - br) * hot);
      const g = Math.round(bg + (255 - bg) * hot);
      const b = Math.round(bb + (255 - bb) * hot);
      const a = i === 0 || i === steps ? 0 : Number((s * bell * 0.96).toFixed(4));
      grad.addColorStop(t, `rgba(${r},${g},${b},${a})`);
    }
    return;
  }

  const presetMeta =
    SHINE_COLOR_PRESETS.find((p) => p.id === shine.preset) || SHINE_COLOR_PRESETS[0];
  const [er, eg, eb] =
    shine.preset === 'custom'
      ? hexToRgbTuple(shine.color || '#ffffff')
      : hexToRgbTuple(presetMeta.edgeColor);
  const [cr, cg, cb] =
    shine.preset === 'custom'
      ? hexToRgbTuple('#ffffff')
      : hexToRgbTuple(presetMeta.coreColor);

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const dist = Math.abs(t * 2 - 1);
    const bell = computeShineBeamBellProfile(dist, shine.edgeSoftnessPct);
    const coreMix = Math.pow(0.5 + 0.5 * Math.cos(Math.PI * dist), 4.2);
    const whiteHot = Math.pow(0.5 + 0.5 * Math.cos(Math.PI * dist), 10.0) * 0.65;
    const r0 = er + (cr - er) * coreMix;
    const g0 = eg + (cg - eg) * coreMix;
    const b0 = eb + (cb - eb) * coreMix;
    const r = Math.round(r0 + (255 - r0) * whiteHot);
    const g = Math.round(g0 + (255 - g0) * whiteHot);
    const b = Math.round(b0 + (255 - b0) * whiteHot);
    const a = i === 0 || i === steps ? 0 : Number((s * bell).toFixed(4));
    grad.addColorStop(t, `rgba(${r},${g},${b},${a})`);
  }
}

function addAfterEffectsGlintStops(
  grad: CanvasGradient,
  shine: LayerShineConfig,
  alphaScale: number
): void {
  const s = Math.max(0, Math.min(1, alphaScale)) * 0.58;
  const presetMeta =
    SHINE_COLOR_PRESETS.find((p) => p.id === shine.preset) || SHINE_COLOR_PRESETS[0];
  const [cr, cg, cb] =
    shine.preset === 'custom'
      ? hexToRgbTuple(shine.color || '#ffffff')
      : shine.preset === 'rainbow'
        ? ([255, 255, 255] as [number, number, number])
        : hexToRgbTuple(presetMeta.coreColor);
  const steps = 10;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const dist = Math.abs(t * 2 - 1);
    const bell = computeShineBeamBellProfile(dist, shine.edgeSoftnessPct);
    const whiteMix = Math.pow(0.5 + 0.5 * Math.cos(Math.PI * dist), 4.0);
    const r = Math.round(cr + (255 - cr) * whiteMix);
    const g = Math.round(cg + (255 - cg) * whiteMix);
    const b = Math.round(cb + (255 - cb) * whiteMix);
    const a = i === 0 || i === steps ? 0 : Number((s * bell).toFixed(4));
    grad.addColorStop(t, `rgba(${r},${g},${b},${a})`);
  }
}

/**
 * Paints the angled diagonal metallic gloss beam gradient across a rectangular region [0..w, 0..h].
 * Pair with 'source-atop' onto an offscreen layer canvas or 'destination-in' onto a preview canvas
 * so the shine cleanly tracks only opaque layer pixels.
 */
export function paintShineBeamGradient(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  frameIdx: number,
  totalFrames: number,
  shine?: LayerShineConfig | null
): boolean {
  if (!shine || !shine.enabled || w <= 0 || h <= 0) return false;
  const geom = computeShineSweepProgress(frameIdx, totalFrames, shine);
  if (!geom.active) return false;

  const peakAlpha = computeShinePeakAlpha(shine, geom.envelope);
  if (peakAlpha <= 0.005) return false;
  const rad = ((Number(shine.angleDeg) || 28) * Math.PI) / 180;
  const diag = Math.hypot(w, h);
  const beamW = Math.max(18, diag * geom.beamWidthRatio);
  const cx = w / 2;
  const cy = h / 2;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  // Sweep travel axis perpendicular to rotated beam
  const travel = (geom.sweepPos - 0.5) * diag * 1.2;
  const hasDouble = shine.doubleBeam !== false;

  ctx.save();
  // Symmetric wide soft ambient bloom underneath when doubleBeam is active (identical start & end)
  if (hasDouble) {
    const auraW = Math.max(24, beamW * 1.36);
    const ax0 = cx + cos * (travel - auraW * 0.5);
    const ay0 = cy + sin * (travel - auraW * 0.5);
    const ax1 = cx + cos * (travel + auraW * 0.5);
    const ay1 = cy + sin * (travel + auraW * 0.5);
    const auraGrad = ctx.createLinearGradient(ax0, ay0, ax1, ay1);
    addAfterEffectsGlintStops(auraGrad, shine, peakAlpha * 0.72);
    ctx.fillStyle = auraGrad;
    ctx.fillRect(0, 0, w, h);
  }

  const coreW = hasDouble ? Math.max(14, beamW * 0.88) : beamW;
  const gx0 = cx + cos * (travel - coreW * 0.5);
  const gy0 = cy + sin * (travel - coreW * 0.5);
  const gx1 = cx + cos * (travel + coreW * 0.5);
  const gy1 = cy + sin * (travel + coreW * 0.5);

  const grad = ctx.createLinearGradient(gx0, gy0, gx1, gy1);
  addAfterEffectsShineStops(grad, shine, peakAlpha);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
  return true;
}

let _shineTrimMaskCv: HTMLCanvasElement | null = null;
let _shineTrimMaskCtx: CanvasRenderingContext2D | null = null;
let _shineTrimPaintCv: HTMLCanvasElement | null = null;
let _shineTrimPaintCtx: CanvasRenderingContext2D | null = null;

function shineSmoothstep(edge0: number, edge1: number, x: number): number {
  if (edge1 <= edge0) return x >= edge1 ? 1 : 0;
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Computes a pure isotropic Chamfer inward distance-field alpha matte (255, 255, 255, alpha)
 * that smoothly pulls the shine silhouette inward by `edgeTrimPx`, feathers the perimeter
 * proportionally to `edgeSoftnessPct`, and suppresses semi-transparent outer glow halos so
 * curved wings/crowns never pick up jagged steps or bright border fringes.
 */
export function computeTrimmedFeatheredMaskRgba(
  srcRgba: Uint8ClampedArray | Uint8Array,
  w: number,
  h: number,
  edgeTrimPx: number,
  edgeSoftnessPct = 75
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(w * h * 4);
  if (w <= 0 || h <= 0 || srcRgba.length < w * h * 4) return out;

  const trim = Math.max(0, Math.min(20, Number(edgeTrimPx) || 0));
  const softNorm = Math.max(
    0,
    Math.min(1, (Number.isFinite(Number(edgeSoftnessPct)) ? Number(edgeSoftnessPct) : 75) / 100)
  );
  const featherSpan =
    trim > 0.1
      ? Math.max(1.8, trim * 0.5 + softNorm * 4.2)
      : 0.8 + softNorm * 4.2;
  const haloZoneEnd = trim + featherSpan + 4.0;

  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < h; y++) {
    const rowOff = y * w;
    for (let x = 0; x < w; x++) {
      if (srcRgba[(rowOff + x) * 4 + 3] > 20) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX || maxY < minY) return out;

  const pad = 2;
  const x0 = Math.max(0, minX - pad);
  const y0 = Math.max(0, minY - pad);
  const x1 = Math.min(w - 1, maxX + pad);
  const y1 = Math.min(h - 1, maxY + pad);
  const bw = x1 - x0 + 1;
  const bh = y1 - y0 + 1;

  const INF = 1e6;
  const SQRT2 = 1.41421356;
  const dist = new Float32Array(bw * bh);
  for (let ly = 0; ly < bh; ly++) {
    const gy = y0 + ly;
    const srcRow = gy * w;
    const dRow = ly * bw;
    for (let lx = 0; lx < bw; lx++) {
      const gx = x0 + lx;
      const a = srcRgba[(srcRow + gx) * 4 + 3];
      if (a <= 20 || gx === 0 || gy === 0 || gx === w - 1 || gy === h - 1) {
        dist[dRow + lx] = a <= 20 ? 0 : (a / 255) * 0.9;
      } else {
        dist[dRow + lx] = INF;
      }
    }
  }

  for (let ly = 1; ly < bh - 1; ly++) {
    const dRow = ly * bw;
    const prevRow = (ly - 1) * bw;
    for (let lx = 1; lx < bw - 1; lx++) {
      const idx = dRow + lx;
      let d = dist[idx];
      if (d === 0) continue;
      const dL = dist[idx - 1] + 1;
      const dU = dist[prevRow + lx] + 1;
      const dUL = dist[prevRow + lx - 1] + SQRT2;
      const dUR = dist[prevRow + lx + 1] + SQRT2;
      if (dL < d) d = dL;
      if (dU < d) d = dU;
      if (dUL < d) d = dUL;
      if (dUR < d) d = dUR;
      dist[idx] = d;
    }
  }

  for (let ly = bh - 2; ly >= 1; ly--) {
    const dRow = ly * bw;
    const nextRow = (ly + 1) * bw;
    for (let lx = bw - 2; lx >= 1; lx--) {
      const idx = dRow + lx;
      let d = dist[idx];
      if (d === 0) continue;
      const dR = dist[idx + 1] + 1;
      const dD = dist[nextRow + lx] + 1;
      const dDR = dist[nextRow + lx + 1] + SQRT2;
      const dDL = dist[nextRow + lx - 1] + SQRT2;
      if (dR < d) d = dR;
      if (dD < d) d = dD;
      if (dDR < d) d = dDR;
      if (dDL < d) d = dDL;
      dist[idx] = d;
    }
  }

  for (let ly = 0; ly < bh; ly++) {
    const gy = y0 + ly;
    const gRow = gy * w;
    const dRow = ly * bw;
    for (let lx = 0; lx < bw; lx++) {
      const gx = x0 + lx;
      const p = (gRow + gx) * 4;
      const origA = srcRgba[p + 3];
      if (origA <= 20) continue;
      const d = dist[dRow + lx];
      if (d <= trim) continue;

      const edgeFactor =
        d >= trim + featherSpan
          ? 1
          : shineSmoothstep(trim, trim + featherSpan, d);
      if (edgeFactor <= 0.002) continue;

      const a0 = origA / 255;
      let alphaWeight = a0;
      if (a0 < 0.85 && d < haloZoneEnd) {
        const rimT = shineSmoothstep(trim, haloZoneEnd, d);
        const suppressedA = Math.pow(a0 / 0.85, 1.35) * 0.85;
        alphaWeight = suppressedA * (1 - rimT) + a0 * rimT;
      }

      const finalA = Math.max(0, Math.min(255, Math.round(255 * alphaWeight * edgeFactor)));
      if (finalA <= 1) continue;
      out[p] = 255;
      out[p + 1] = 255;
      out[p + 2] = 255;
      out[p + 3] = finalA;
    }
  }

  return out;
}

export function buildTrimmedSilhouetteMaskCanvas(
  sourceCanvasOrBitmap: CanvasImageSource,
  w: number,
  h: number,
  edgeTrimPx: number,
  scratch?: CroppedShineCanvasScratch,
  edgeSoftnessPct = 75
): HTMLCanvasElement | null {
  if (typeof document === 'undefined' || w <= 0 || h <= 0) return null;
  let maskCv = scratch?.maskCanvas || _shineTrimMaskCv;
  let maskCtx = scratch?.maskCtx ?? _shineTrimMaskCtx;
  if (!maskCv) {
    maskCv = document.createElement('canvas');
    maskCv.width = w;
    maskCv.height = h;
    maskCtx = maskCv.getContext('2d', { willReadFrequently: true });
  } else {
    if (maskCv.width !== w) maskCv.width = w;
    if (maskCv.height !== h) maskCv.height = h;
    if (!maskCtx) maskCtx = maskCv.getContext('2d', { willReadFrequently: true });
  }
  if (scratch) {
    scratch.maskCanvas = maskCv;
    scratch.maskCtx = maskCtx;
  } else {
    _shineTrimMaskCv = maskCv;
    _shineTrimMaskCtx = maskCtx;
  }
  if (!maskCtx) return null;

  maskCtx.clearRect(0, 0, w, h);
  maskCtx.save();
  maskCtx.globalCompositeOperation = 'source-over';
  maskCtx.drawImage(sourceCanvasOrBitmap, 0, 0, w, h);
  maskCtx.restore();

  try {
    const imgData = maskCtx.getImageData(0, 0, w, h);
    const outRgba = computeTrimmedFeatheredMaskRgba(
      imgData.data,
      w,
      h,
      edgeTrimPx,
      edgeSoftnessPct
    );
    imgData.data.set(outRgba);
    maskCtx.putImageData(imgData, 0, 0);
  } catch (_) {}

  return maskCv;
}

/**
 * Applies metallic shine strictly inside an offscreen layer canvas's alpha silhouette (`source-atop`).
 * Supports `edgeTrimPx` inward boundary pullback & smooth distance-field perimeter feathering (`edgeSoftnessPct`)
 * so outer borders stay clean, concentric, and free of harsh halos.
 */
export function applyLayerShineToCanvasCtx(
  layerCtx: CanvasRenderingContext2D,
  w: number,
  h: number,
  frameIdx: number,
  totalFrames: number,
  shine?: LayerShineConfig | null,
  precomputedMask?: HTMLCanvasElement | null
): void {
  if (!shine || !shine.enabled || w <= 0 || h <= 0) return;
  if (!computeShineSweepProgress(frameIdx, totalFrames, shine).active) return;
  const trim = Math.max(0, Math.min(20, Number(shine.edgeTrimPx) || 0));
  const softPct = Math.max(
    0,
    Math.min(100, Number.isFinite(Number(shine.edgeSoftnessPct)) ? Number(shine.edgeSoftnessPct) : 75)
  );
  if ((trim <= 0.1 && softPct <= 0) || typeof document === 'undefined' || !layerCtx.canvas) {
    layerCtx.save();
    layerCtx.globalCompositeOperation = 'source-atop';
    paintShineBeamGradient(layerCtx, w, h, frameIdx, totalFrames, shine);
    layerCtx.restore();
    return;
  }

  const maskCv =
    precomputedMask ||
    buildTrimmedSilhouetteMaskCanvas(
      layerCtx.canvas,
      w,
      h,
      trim,
      undefined,
      softPct
    );
  if (!maskCv) {
    layerCtx.save();
    layerCtx.globalCompositeOperation = 'source-atop';
    paintShineBeamGradient(layerCtx, w, h, frameIdx, totalFrames, shine);
    layerCtx.restore();
    return;
  }

  if (!_shineTrimPaintCv) {
    _shineTrimPaintCv = document.createElement('canvas');
    _shineTrimPaintCv.width = w;
    _shineTrimPaintCv.height = h;
    _shineTrimPaintCtx = _shineTrimPaintCv.getContext('2d');
  } else {
    if (_shineTrimPaintCv.width !== w) _shineTrimPaintCv.width = w;
    if (_shineTrimPaintCv.height !== h) _shineTrimPaintCv.height = h;
    if (!_shineTrimPaintCtx) _shineTrimPaintCtx = _shineTrimPaintCv.getContext('2d');
  }
  const pCtx = _shineTrimPaintCtx;
  if (!pCtx || !_shineTrimPaintCv) return;

  pCtx.clearRect(0, 0, w, h);
  const painted = paintShineBeamGradient(pCtx, w, h, frameIdx, totalFrames, shine);
  if (!painted) return;
  pCtx.save();
  pCtx.globalCompositeOperation = 'destination-in';
  pCtx.drawImage(maskCv, 0, 0, w, h);
  pCtx.restore();

  layerCtx.save();
  layerCtx.globalCompositeOperation = 'source-atop';
  layerCtx.drawImage(_shineTrimPaintCv, 0, 0, w, h);
  layerCtx.restore();
}

export interface UnifiedShineSpec {
  config: LayerShineConfig;
  targetW: number;
  targetH: number;
  beamPngBytes: Uint8Array;
  beamW: number;
  beamH: number;
  worldBeamW?: number;
  worldBeamH?: number;
  mattePngBytes?: Uint8Array;
  matteW?: number;
  matteH?: number;
  totalShineFrames?: number;
  preferPerSpriteMatte?: boolean;
}

function applyUnifiedBeamTextureScale(
  btMatrix: AffineMatrix,
  spec: UnifiedShineSpec
): AffineMatrix {
  const texW = Math.max(1, spec.beamW || 1);
  const texH = Math.max(1, spec.beamH || 1);
  const worldW = Math.max(1, spec.worldBeamW || texW);
  const worldH = Math.max(1, spec.worldBeamH || texH);
  const sx = worldW / texW;
  const sy = worldH / texH;
  if (Math.abs(sx - 1) < 1e-4 && Math.abs(sy - 1) < 1e-4) {
    return btMatrix;
  }
  return multiplyAffine(btMatrix, [
    Number(sx.toFixed(6)),
    0,
    0,
    Number(sy.toFixed(6)),
    0,
    0,
  ]);
}

/**
 * Computes static rotated beam strip dimensions (`beamW x beamH`) and local pivot offset
 * (`uMin`, `cxLocal`, `cyLocal`) matching `paintShineBeamGradient` geometry cleanly.
 */
export function computeUnifiedShineBeamDimensions(
  targetW: number,
  targetH: number,
  shine?: LayerShineConfig | null
): {
  beamW: number;
  beamH: number;
  diag: number;
  primaryWidth: number;
  uMin: number;
  uMax: number;
  cxLocal: number;
  cyLocal: number;
  glintOffset: number;
  glintW: number;
  hasDoubleBeam: boolean;
} {
  const safeW = Math.max(1, targetW);
  const safeH = Math.max(1, targetH);
  const diag = Math.hypot(safeW, safeH);
  const widthPct = Math.max(8, Math.min(90, Number(shine?.widthPct) || 28));
  const primaryWidth = Math.max(18, diag * (widthPct / 100));
  const hasDoubleBeam = shine?.doubleBeam !== false;
  const effWidth = hasDoubleBeam
    ? Math.max(primaryWidth, Math.ceil(primaryWidth * 1.36))
    : primaryWidth;
  const glintOffset = 0;
  const glintW = effWidth;
  const uMin = -effWidth * 0.5;
  const uMax = effWidth * 0.5;
  const beamW = Math.max(4, Math.ceil(uMax - uMin));
  const beamH = Math.max(16, Math.ceil(diag * 2.2));
  return {
    beamW,
    beamH,
    diag,
    primaryWidth,
    uMin,
    uMax,
    cxLocal: effWidth * 0.5,
    cyLocal: beamH / 2,
    glintOffset,
    glintW,
    hasDoubleBeam,
  };
}

/**
 * Computes the per-frame 2D affine matrix & peak alpha placing a single static soft shine beam
 * (`beamW x beamH`) inside `(targetW x targetH)`, matching `paintShineBeamGradient` pixel-for-pixel
 * with ZERO per-frame sprite duplication.
 */
export function computeUnifiedShineBeamFrameTransform(
  targetW: number,
  targetH: number,
  frameIdx: number,
  totalFrames: number,
  shine?: LayerShineConfig | null
): {
  active: boolean;
  alpha: number;
  matrix: AffineMatrix;
} {
  const dims = computeUnifiedShineBeamDimensions(targetW, targetH, shine);
  if (!shine || !shine.enabled) {
    return { active: false, alpha: 0, matrix: [1, 0, 0, 1, 0, 0] };
  }
  const geom = computeShineSweepProgress(frameIdx, totalFrames, shine);
  if (!geom.active) {
    return { active: false, alpha: 0, matrix: [1, 0, 0, 1, 0, 0] };
  }
  const peakAlpha = computeShinePeakAlpha(shine, geom.envelope);
  if (peakAlpha <= 0.005) {
    return { active: false, alpha: 0, matrix: [1, 0, 0, 1, 0, 0] };
  }
  const rad = ((Number(shine.angleDeg) || 28) * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const travel = (geom.sweepPos - 0.5) * dims.diag * 1.2;
  const worldCx = targetW / 2 + cos * travel;
  const worldCy = targetH / 2 + sin * travel;
  const tx = worldCx - (cos * dims.cxLocal - sin * dims.cyLocal);
  const ty = worldCy - (sin * dims.cxLocal + cos * dims.cyLocal);
  return {
    active: true,
    alpha: Number(peakAlpha.toFixed(4)),
    matrix: [
      Number(cos.toFixed(6)),
      Number(sin.toFixed(6)),
      Number((-sin).toFixed(6)),
      Number(cos.toFixed(6)),
      Number(tx.toFixed(4)),
      Number(ty.toFixed(4)),
    ],
  };
}

/**
 * Renders the single reusable ultra-lightweight soft-gradient shine beam strip canvas (`texW x 8`)
 * at peak alpha 1.0, scaled back cleanly via affine transform to `worldBeamW x worldBeamH`.
 * Keeps PNG weight ~1-2 KB while preserving identical After Effects gradient edges & shape.
 */
export function renderUnifiedShineBeamCanvas(
  targetW: number,
  targetH: number,
  shine: LayerShineConfig
): {
  canvas: HTMLCanvasElement;
  beamW: number;
  beamH: number;
  worldBeamW: number;
  worldBeamH: number;
} | null {
  if (typeof document === 'undefined' || !shine || !shine.enabled) return null;
  const dims = computeUnifiedShineBeamDimensions(targetW, targetH, shine);
  const texW = Math.max(8, Math.min(240, dims.beamW));
  const texH = 8;
  const cv = document.createElement('canvas');
  cv.width = texW;
  cv.height = texH;
  const ctx = cv.getContext('2d');
  if (!ctx) return null;
  ctx.clearRect(0, 0, texW, texH);
  ctx.save();
  ctx.scale(texW / dims.beamW, 1);

  if (dims.hasDoubleBeam) {
    const ax0 = dims.cxLocal - dims.glintW * 0.5;
    const ax1 = dims.cxLocal + dims.glintW * 0.5;
    const auraGrad = ctx.createLinearGradient(ax0, 0, ax1, 0);
    addAfterEffectsGlintStops(auraGrad, shine, 0.72);
    ctx.fillStyle = auraGrad;
    ctx.fillRect(Math.max(0, Math.floor(ax0) - 1), 0, Math.ceil(dims.glintW) + 2, texH);
  }

  const coreW = dims.hasDoubleBeam ? Math.max(14, dims.primaryWidth * 0.88) : dims.primaryWidth;
  const px0 = dims.cxLocal - coreW * 0.5;
  const px1 = dims.cxLocal + coreW * 0.5;
  const grad = ctx.createLinearGradient(px0, 0, px1, 0);
  addAfterEffectsShineStops(grad, shine, 1);
  ctx.fillStyle = grad;
  ctx.fillRect(Math.max(0, Math.floor(px0) - 1), 0, Math.ceil(coreW) + 2, texH);
  ctx.restore();

  return {
    canvas: cv,
    beamW: texW,
    beamH: texH,
    worldBeamW: dims.beamW,
    worldBeamH: dims.beamH,
  };
}

/**
 * Converts any RGBA/RGB PNG into an ultra-lightweight pure-white silhouette PNG-8 (PLTE+tRNS)
 * preserving exact width, height, anti-aliased edges, and interior cutouts while discarding color entropy.
 */
export function convertPngBytesToLightweightWhiteAlphaMatte(
  pngBytes: Uint8Array,
  alphaStepQuant = 4
): Uint8Array {
  if (!pngBytes || pngBytes.length < 8) return pngBytes;
  if (!(pngBytes[0] === 0x89 && pngBytes[1] === 0x50 && pngBytes[2] === 0x4e && pngBytes[3] === 0x47)) {
    return pngBytes;
  }
  try {
    const ab = pngBytes.buffer.slice(pngBytes.byteOffset, pngBytes.byteOffset + pngBytes.byteLength);
    const dec = UPNG.decode(ab);
    const w = Math.max(1, Number(dec?.width || 0));
    const h = Math.max(1, Number(dec?.height || 0));
    if (!w || !h) return pngBytes;
    const rgbaFrames = UPNG.toRGBA8(dec);
    if (!rgbaFrames || !rgbaFrames.length) return pngBytes;
    const src = new Uint8Array(rgbaFrames[0]);
    const step = Math.max(1, Math.round(alphaStepQuant || 4));
    const out = new Uint8Array(w * h * 4);
    for (let i = 0; i < out.length; i += 4) {
      const a = src[i + 3] ?? 0;
      if (a <= 1) {
        out[i] = 0;
        out[i + 1] = 0;
        out[i + 2] = 0;
        out[i + 3] = 0;
      } else {
        const qa =
          a >= 254 || step <= 1
            ? a
            : Math.max(2, Math.min(254, Math.round(a / step) * step));
        out[i] = 255;
        out[i + 1] = 255;
        out[i + 2] = 255;
        out[i + 3] = qa;
      }
    }
    const encoded = new Uint8Array((UPNG as any).encode([out.buffer], w, h, 32));
    return encoded.byteLength > 0 ? encoded : pngBytes;
  } catch {
    return pngBytes;
  }
}

export type StandaloneShineTargetKind =
  | 'primary'
  | 'overlay'
  | 'mask'
  | 'asset'
  | 'watermark'
  | 'all';

function escapeShineKeyRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function matchesStandaloneShineSpriteKey(
  key: string,
  targetKind: StandaloneShineTargetKind,
  targetId?: string
): boolean {
  if (!key) return false;
  const isPrim = key === 'prim_shine' || key.startsWith('prim_shine_f');
  const isAsset = key.startsWith('asset_shine_');
  const isOv = key.startsWith('ov_shine_');
  const isMask = key.startsWith('vapmask_shine_');
  const isWm = /_sh(?:_f\d+)?$/i.test(key);
  if (targetKind === 'all') {
    return isPrim || isAsset || isOv || isMask || isWm;
  }
  if (targetKind === 'primary') {
    return isPrim;
  }
  const esc = targetId ? escapeShineKeyRegExp(targetId) : '';
  if (targetKind === 'asset') {
    if (!targetId) return isAsset;
    return new RegExp(`^asset_shine_${esc}(?:_s\\d+)?(?:_f\\d+)?$`).test(key);
  }
  if (targetKind === 'overlay') {
    if (!targetId) return isOv;
    return new RegExp(`^ov_shine_${esc}(?:_f\\d+)?$`).test(key);
  }
  if (targetKind === 'mask') {
    if (!targetId) return isMask;
    return (
      key === `vapmask_shine_${targetId}` ||
      key.startsWith(`vapmask_shine_${targetId}_`)
    );
  }
  if (targetKind === 'watermark') {
    if (!targetId) return isWm;
    return new RegExp(`^${esc}_sh(?:_f\\d+)?$`, 'i').test(key);
  }
  return false;
}

/**
 * Extracts ONLY the shine beams and their exact lightweight white-alpha `.matte` silhouettes
 * from a composed SVGA movie, discarding all heavy base RGB artwork and audio tracks while
 * keeping exact stage dimensions, FPS, frame count, edges, holes, and motion transforms.
 */
export function extractStandaloneShineOnlySvgaMovie<T extends Record<string, any>>(
  composedMovie: T,
  options: {
    targetKind?: StandaloneShineTargetKind;
    targetId?: string;
    lightweightWhiteAlpha?: boolean;
  } = {}
): T {
  const targetKind: StandaloneShineTargetKind = options.targetKind || 'all';
  const targetId = options.targetId;
  const lightweightWhiteAlpha = options.lightweightWhiteAlpha !== false;

  const srcSp: any[] = Array.isArray(composedMovie?.sp) ? composedMovie.sp : [];
  const srcIm: Record<string, Uint8Array> = composedMovie?.im || {};
  const totalFrames = Math.max(1, Math.round(Number(composedMovie?.n || 1)));

  const matteCache = new Map<number, Uint8Array>();
  const toLightMatte = (rawBytes: Uint8Array): Uint8Array => {
    if (!lightweightWhiteAlpha) return rawBytes;
    const h = crc32(rawBytes);
    const hit = matteCache.get(h);
    if (hit) return hit;
    const conv = convertPngBytesToLightweightWhiteAlphaMatte(rawBytes, 4);
    matteCache.set(h, conv);
    return conv;
  };

  interface SelectedShinePair {
    shineSp: any;
    matteSp?: any;
    matteHash?: number;
    matteBytes?: Uint8Array;
    matteHasStaticGeometry: boolean;
  }

  const pairs: SelectedShinePair[] = [];
  for (let i = 0; i < srcSp.length; i++) {
    const sp = srcSp[i];
    const key = String(sp?.key || '');
    if (!matchesStandaloneShineSpriteKey(key, targetKind, targetId)) continue;
    const spFr: any[] = Array.isArray(sp?.fr) ? sp.fr : [];
    if (!spFr.some((f) => Number(f?.a ?? 0) > 0.001)) continue;

    const mk = sp?.mk ? String(sp.mk) : '';
    let matteSp: any | undefined;
    if (mk) {
      for (let j = i - 1; j >= 0; j--) {
        if (String(srcSp[j]?.key || '') === mk && !srcSp[j]?.mk) {
          matteSp = srcSp[j];
          break;
        }
      }
      if (!matteSp) {
        matteSp = srcSp.find((cand) => String(cand?.key || '') === mk && !cand?.mk) ||
          srcSp.find((cand) => String(cand?.key || '') === mk);
      }
    }

    let matteBytes: Uint8Array | undefined;
    let matteHash: number | undefined;
    let matteHasStaticGeometry = false;
    if (matteSp) {
      const mKey = String(matteSp.key || '');
      const cleanMKey = mKey.replace(/\.matte$/i, '');
      const cleanSuffixKey = mKey.replace(/(?:__prim|__m\d+|__p\d+)?\.matte$/i, '');
      const rawMatte =
        srcIm[mKey] ||
        (cleanMKey ? srcIm[cleanMKey] : undefined) ||
        (cleanSuffixKey ? srcIm[cleanSuffixKey] : undefined);
      if (rawMatte && rawMatte.length > 0) {
        matteBytes = toLightMatte(rawMatte);
        matteHash = crc32(matteBytes);
      }
      const mFrs: any[] = Array.isArray(matteSp.fr) ? matteSp.fr : [];
      matteHasStaticGeometry = !mFrs.some(
        (f) => (f?.clipPath && String(f.clipPath).length > 0) || (Array.isArray(f?.shapesRaw) && f.shapesRaw.length > 0)
      );
    }

    pairs.push({
      shineSp: sp,
      matteSp,
      matteHash,
      matteBytes,
      matteHasStaticGeometry,
    });
  }

  // Merge non-overlapping active single-frame pairs that share identical matte silhouette + beam key + layout/transform
  const outSp: any[] = [];
  const outIm: Record<string, Uint8Array> = {};
  const cloneFr = (fr: any) => ({
    ...fr,
    t: Array.isArray(fr?.t) ? [...fr.t] : [1, 0, 0, 1, 0, 0],
  });

  interface MergeBucket {
    key: string;
    shineKey: string;
    matteKey: string;
    matteBytes?: Uint8Array;
    matteFr: any[];
    shineFr: any[];
    activeMask: Uint8Array;
  }

  const mergeableBuckets = new Map<string, MergeBucket>();
  const orderedOutputOps: Array<
    | { kind: 'bucket'; bucket: MergeBucket }
    | { kind: 'direct'; pair: SelectedShinePair }
  > = [];

  for (const pair of pairs) {
    const { shineSp, matteSp, matteHash, matteBytes, matteHasStaticGeometry } = pair;
    if (
      matteSp &&
      matteBytes &&
      matteHash !== undefined &&
      matteHasStaticGeometry &&
      Array.isArray(matteSp.fr) &&
      Array.isArray(shineSp.fr) &&
      matteSp.fr.length === totalFrames &&
      shineSp.fr.length === totalFrames
    ) {
      const sKey = String(shineSp.key || '');
      const firstActive = shineSp.fr.findIndex((f: any) => Number(f?.a ?? 0) > 0.001);
      const refMFr = firstActive >= 0 ? matteSp.fr[firstActive] : null;
      const tSig = refMFr
        ? `${refMFr.w || 0}x${refMFr.h || 0}:${(refMFr.t || []).map((n: number) => Number(n).toFixed(3)).join(',')}`
        : 'empty';
      const bucketSig = `${sKey}::${matteHash}::${tSig}`;
      let bucket = mergeableBuckets.get(bucketSig);

      const pairActiveIdx: number[] = [];
      for (let fi = 0; fi < totalFrames; fi++) {
        if (Number(shineSp.fr[fi]?.a ?? 0) > 0.001 && Number(matteSp.fr[fi]?.a ?? 0) > 0.001) {
          pairActiveIdx.push(fi);
        }
      }

      if (bucket && pairActiveIdx.every((fi) => bucket!.activeMask[fi] === 0)) {
        for (const fi of pairActiveIdx) {
          bucket.activeMask[fi] = 1;
          bucket.matteFr[fi] = cloneFr(matteSp.fr[fi]);
          bucket.shineFr[fi] = cloneFr(shineSp.fr[fi]);
        }
        continue;
      }

      if (!bucket && pairActiveIdx.length > 0 && pairActiveIdx.length <= Math.max(1, Math.floor(totalFrames / 2))) {
        const initMatteFr = matteSp.fr.map((f: any, fi: number) =>
          pairActiveIdx.includes(fi) ? cloneFr(f) : { a: 0, x: f?.x || 0, y: f?.y || 0, w: f?.w || 0, h: f?.h || 0, t: Array.isArray(f?.t) ? [...f.t] : [1, 0, 0, 1, 0, 0] }
        );
        const initShineFr = shineSp.fr.map((f: any, fi: number) =>
          pairActiveIdx.includes(fi) ? cloneFr(f) : { a: 0, x: f?.x || 0, y: f?.y || 0, w: f?.w || 0, h: f?.h || 0, t: Array.isArray(f?.t) ? [...f.t] : [1, 0, 0, 1, 0, 0] }
        );
        const activeMask = new Uint8Array(totalFrames);
        for (const fi of pairActiveIdx) activeMask[fi] = 1;
        bucket = {
          key: bucketSig,
          shineKey: sKey,
          matteKey: String(matteSp.key || ''),
          matteBytes,
          matteFr: initMatteFr,
          shineFr: initShineFr,
          activeMask,
        };
        mergeableBuckets.set(bucketSig, bucket);
        orderedOutputOps.push({ kind: 'bucket', bucket });
        continue;
      }
    }
    orderedOutputOps.push({ kind: 'direct', pair });
  }

  // Track which matte keys appear multiple times across direct pairs so we only zero inactive matte frames safely
  const matteShareCount = new Map<string, number>();
  for (const op of orderedOutputOps) {
    if (op.kind === 'direct' && op.pair.matteSp?.key) {
      const k = String(op.pair.matteSp.key);
      matteShareCount.set(k, (matteShareCount.get(k) || 0) + 1);
    }
  }
  const emittedMatteKeys = new Set<string>();

  for (const op of orderedOutputOps) {
    if (op.kind === 'bucket') {
      const bucket = op.bucket;
      if (srcIm[bucket.shineKey]) outIm[bucket.shineKey] = srcIm[bucket.shineKey];
      if (bucket.matteBytes) outIm[bucket.matteKey] = bucket.matteBytes;
      outSp.push({
        key: bucket.matteKey,
        fr: bucket.matteFr,
      });
      outSp.push({
        key: bucket.shineKey,
        mk: bucket.matteKey,
        fr: bucket.shineFr,
      });
      continue;
    }

    const { shineSp, matteSp, matteBytes } = op.pair;
    const sKey = String(shineSp.key || '');
    if (srcIm[sKey] && !outIm[sKey]) {
      outIm[sKey] = srcIm[sKey];
    }
    const shineFrs = (Array.isArray(shineSp.fr) ? shineSp.fr : []).map(cloneFr);

    if (matteSp) {
      const mKey = String(matteSp.key || '');
      if (matteBytes && !outIm[mKey]) {
        outIm[mKey] = matteBytes;
      }
      const isSharedMatte = (matteShareCount.get(mKey) || 0) > 1;
      if (!isSharedMatte || !emittedMatteKeys.has(mKey)) {
        emittedMatteKeys.add(mKey);
        const matteFrs = (Array.isArray(matteSp.fr) ? matteSp.fr : []).map((mf: any, fi: number) => {
          const cf = cloneFr(mf);
          if (!isSharedMatte && fi < shineFrs.length && Number(shineFrs[fi]?.a ?? 0) <= 0.001) {
            cf.a = 0;
          }
          return cf;
        });
        outSp.push({
          ...matteSp,
          mk: undefined,
          fr: matteFrs,
        });
      }
    }

    outSp.push({
      ...shineSp,
      fr: shineFrs,
    });
  }

  const hasShapes = outSp.some((sp) =>
    Array.isArray(sp?.fr) && sp.fr.some((f: any) => Array.isArray(f?.shapesRaw) && f.shapesRaw.length > 0)
  );
  const hasMatte = outSp.some((sp) => Boolean(sp?.mk));

  return {
    ...composedMovie,
    im: outIm,
    sp: outSp,
    audiosRaw: undefined,
    shapes: hasShapes ? 1 : undefined,
    matte: hasMatte ? 1 : undefined,
  };
}

export interface CroppedShineFrameItem {
  pngBytes: Uint8Array;
  x: number;
  y: number;
  w: number;
  h: number;
  scaleX?: number;
  scaleY?: number;
  alpha?: number;
  sourceW?: number;
  sourceH?: number;
}

export interface CroppedShineCanvasScratch {
  canvas?: HTMLCanvasElement;
  ctx?: CanvasRenderingContext2D | null;
  maskCanvas?: HTMLCanvasElement;
  maskCtx?: CanvasRenderingContext2D | null;
}

/**
 * Renders the shine sweep for a single frame pre-clipped strictly inside `sourceCanvasOrBitmap`
 * (and optional SVG `clipPath`), crops to the tight non-transparent bounding box, and encodes
 * an ultra-lightweight Indexed PNG-8 (64 colors) preserving exact curved edges, borders & inner holes.
 */
export function renderCroppedShinePngFrameFromCanvas(
  sourceCanvasOrBitmap: CanvasImageSource,
  targetW: number,
  targetH: number,
  frameIdx: number,
  totalFrames: number,
  shine?: LayerShineConfig | null,
  clipPath?: string,
  scratch?: CroppedShineCanvasScratch
): CroppedShineFrameItem | null {
  if (typeof document === 'undefined' || !shine || !shine.enabled) return null;
  const w = Math.max(1, Math.round(targetW));
  const h = Math.max(1, Math.round(targetH));

  // Fast exit before touching 2D canvas or reading RGBA pixels when beam sweep is resting
  const geomCheck = computeUnifiedShineBeamFrameTransform(w, h, frameIdx, totalFrames, shine);
  if (!geomCheck.active || geomCheck.alpha <= 0.005) return null;

  let cv = scratch?.canvas;
  let ctx = scratch?.ctx ?? null;
  if (!cv) {
    cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    ctx = cv.getContext('2d', { willReadFrequently: true });
    if (scratch) {
      scratch.canvas = cv;
      scratch.ctx = ctx;
    }
  } else {
    if (cv.width !== w) cv.width = w;
    if (cv.height !== h) cv.height = h;
    if (!ctx) {
      ctx = cv.getContext('2d', { willReadFrequently: true });
      if (scratch) scratch.ctx = ctx;
    }
  }
  if (!ctx) return null;

  ctx.clearRect(0, 0, w, h);
  ctx.save();
  if (clipPath && typeof Path2D !== 'undefined') {
    try {
      ctx.clip(new Path2D(clipPath), 'evenodd');
    } catch (_) {}
  }
  const painted = paintShineBeamGradient(ctx, w, h, frameIdx, totalFrames, shine);
  if (!painted) {
    ctx.restore();
    return null;
  }
  const trim = Math.max(0, Math.min(20, Number(shine.edgeTrimPx) || 0));
  const softPct = Math.max(
    0,
    Math.min(100, Number.isFinite(Number(shine.edgeSoftnessPct)) ? Number(shine.edgeSoftnessPct) : 75)
  );
  ctx.globalCompositeOperation = 'destination-in';
  const trimmedMask = buildTrimmedSilhouetteMaskCanvas(
    sourceCanvasOrBitmap,
    w,
    h,
    trim,
    scratch,
    softPct
  );
  if (trimmedMask) {
    ctx.drawImage(trimmedMask, 0, 0, w, h);
  } else {
    ctx.drawImage(sourceCanvasOrBitmap, 0, 0, w, h);
  }
  ctx.restore();

  const rgba = ctx.getImageData(0, 0, w, h).data;
  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < h; y++) {
    const rowOff = y * w;
    for (let x = 0; x < w; x++) {
      if (rgba[(rowOff + x) * 4 + 3] > 2) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX || maxY < minY) return null;

  minX = Math.max(0, minX - 1);
  minY = Math.max(0, minY - 1);
  maxX = Math.min(w - 1, maxX + 1);
  maxY = Math.min(h - 1, maxY + 1);
  const cropW = maxX - minX + 1;
  const cropH = maxY - minY + 1;

  const croppedRgba = new Uint8Array(cropW * cropH * 4);
  for (let y = 0; y < cropH; y++) {
    const srcStart = ((minY + y) * w + minX) * 4;
    const dstStart = y * cropW * 4;
    croppedRgba.set(rgba.subarray(srcStart, srcStart + cropW * 4), dstStart);
  }
  for (let i = 0; i < croppedRgba.length; i += 4) {
    if (croppedRgba[i + 3] <= 2) {
      croppedRgba[i] = 0;
      croppedRgba[i + 1] = 0;
      croppedRgba[i + 2] = 0;
      croppedRgba[i + 3] = 0;
    }
  }

  const pngBytes = new Uint8Array((UPNG as any).encode([croppedRgba.buffer], cropW, cropH, 256));
  if (!pngBytes || pngBytes.byteLength === 0) return null;

  return {
    pngBytes,
    x: minX,
    y: minY,
    w: cropW,
    h: cropH,
  };
}

/**
 * Computes fitMode and transform so a replacement video or image matches
 * the exact target bounding dimensions (either from an existing layer or an
 * explicit bounding box on the project canvas) while preserving position,
 * rotation, opacity, animation, and waypoints.
 */
export function computeMatchedReplacementTransform(params: {
  oldSourceW?: number;
  oldSourceH?: number;
  oldFitMode?: OverlayFitMode;
  oldTransform?: ProjectLayerTransform | null;
  newSourceW: number;
  newSourceH: number;
  baseW: number;
  baseH: number;
  targetW?: number;
  targetH?: number;
  targetBoxOverride?: {
    centerX?: number;
    centerY?: number;
    width: number;
    height: number;
  } | null;
}): { fitMode: OverlayFitMode; transform: ProjectLayerTransform } {
  const safeBaseW = Math.max(1, params.baseW || 1);
  const safeBaseH = Math.max(1, params.baseH || 1);
  const safeTargetW = Math.max(1, params.targetW || safeBaseW);
  const safeTargetH = Math.max(1, params.targetH || safeBaseH);
  const safeNewW = Math.max(1, params.newSourceW || safeBaseW);
  const safeNewH = Math.max(1, params.newSourceH || safeBaseH);

  const baseTransform: ProjectLayerTransform = params.oldTransform
    ? { ...params.oldTransform }
    : { ...DEFAULT_LAYER_TRANSFORM };

  let targetDrawW: number;
  let targetDrawH: number;
  let nextOffsetX = Number(baseTransform.offsetX) || 0;
  let nextOffsetY = Number(baseTransform.offsetY) || 0;
  let nextFitMode: OverlayFitMode = 'contain';

  if (params.targetBoxOverride) {
    // targetBoxOverride is specified in base canvas coordinates (baseW x baseH)
    targetDrawW = Math.max(1, params.targetBoxOverride.width) * (safeTargetW / safeBaseW);
    targetDrawH = Math.max(1, params.targetBoxOverride.height) * (safeTargetH / safeBaseH);
    if (typeof params.targetBoxOverride.centerX === 'number') {
      nextOffsetX = params.targetBoxOverride.centerX - safeBaseW / 2;
    }
    if (typeof params.targetBoxOverride.centerY === 'number') {
      nextOffsetY = params.targetBoxOverride.centerY - safeBaseH / 2;
    }
  } else {
    const oldFit: OverlayFitMode = params.oldFitMode || 'contain';
    const prevGeom = computeLayerDrawGeometry(
      Math.max(1, params.oldSourceW || safeBaseW),
      Math.max(1, params.oldSourceH || safeBaseH),
      safeBaseW,
      safeBaseH,
      safeTargetW,
      safeTargetH,
      oldFit,
      baseTransform
    );
    targetDrawW = Math.max(1, prevGeom.drawWidth);
    targetDrawH = Math.max(1, prevGeom.drawHeight);
    nextFitMode = oldFit === 'stretch' ? 'stretch' : oldFit === 'cover' ? 'cover' : 'contain';
  }

  let fittedNewW = safeTargetW;
  let fittedNewH = safeTargetH;
  if (nextFitMode === 'contain') {
    const r = Math.min(safeTargetW / safeNewW, safeTargetH / safeNewH);
    fittedNewW = safeNewW * r;
    fittedNewH = safeNewH * r;
  } else if (nextFitMode === 'cover') {
    const r = Math.max(safeTargetW / safeNewW, safeTargetH / safeNewH);
    fittedNewW = safeNewW * r;
    fittedNewH = safeNewH * r;
  }

  const ratioW = targetDrawW / Math.max(1, fittedNewW);
  const ratioH = targetDrawH / Math.max(1, fittedNewH);
  const rawScale =
    nextFitMode === 'cover'
      ? Math.max(ratioW, ratioH) * 100
      : Math.min(ratioW, ratioH) * 100;

  const prevScale = Math.max(0.5, Number(baseTransform.scale) || 100);
  const scaleFactor = rawScale / prevScale;

  const adjustedWaypoints = Array.isArray(baseTransform.motionWaypoints)
    ? baseTransform.motionWaypoints.map((wp) => ({
        ...wp,
        scale: Math.max(0.5, Math.min(500, (Number(wp.scale) || prevScale) * scaleFactor)),
      }))
    : undefined;

  const matchedTransform = clampTransformValues(
    {
      ...baseTransform,
      offsetX: nextOffsetX,
      offsetY: nextOffsetY,
      scale: rawScale,
      ...(adjustedWaypoints ? { motionWaypoints: adjustedWaypoints } : {}),
    },
    safeBaseW,
    safeBaseH
  );

  return {
    fitMode: nextFitMode,
    transform: matchedTransform,
  };
}

/**
 * Preserves existing primary & overlay pixel placements and dimensions on the stage
 * when the primary source file is swapped for another file whose intrinsic base size
 * differs from the previous primary source.
 */
export function rescaleComposerStateForPrimarySwap(params: {
  composerState: ProjectComposerState;
  prevBaseW: number;
  prevBaseH: number;
  newBaseW: number;
  newBaseH: number;
  targetW: number;
  targetH: number;
}): ProjectComposerState {
  const prevBW = Math.max(1, params.prevBaseW || 1);
  const prevBH = Math.max(1, params.prevBaseH || 1);
  const newBW = Math.max(1, params.newBaseW || prevBW);
  const newBH = Math.max(1, params.newBaseH || prevBH);
  const tgtW = Math.max(1, params.targetW || prevBW);
  const tgtH = Math.max(1, params.targetH || prevBH);

  if (prevBW === newBW && prevBH === newBH) {
    return params.composerState;
  }

  const rx = newBW / prevBW;
  const ry = newBH / prevBH;

  const scaleTransformOffsets = (t: ProjectLayerTransform): ProjectLayerTransform => {
    const waypoints = Array.isArray(t.motionWaypoints)
      ? t.motionWaypoints.map((wp) => ({
          ...wp,
          offsetX: (Number(wp.offsetX) || 0) * rx,
          offsetY: (Number(wp.offsetY) || 0) * ry,
        }))
      : undefined;
    return clampTransformValues(
      {
        ...t,
        offsetX: (Number(t.offsetX) || 0) * rx,
        offsetY: (Number(t.offsetY) || 0) * ry,
        ...(waypoints ? { motionWaypoints: waypoints } : {}),
      },
      newBW,
      newBH
    );
  };

  const nextPrimary = scaleTransformOffsets(
    params.composerState.primaryTransform || { ...DEFAULT_LAYER_TRANSFORM }
  );

  const nextOverlays = (params.composerState.overlays || []).map((ov) => {
    const prevT = ov.transform || { ...DEFAULT_LAYER_TRANSFORM };
    const scaledOff = scaleTransformOffsets(prevT);
    if (ov.fitMode === 'original') {
      const prevGeom = computeLayerDrawGeometry(
        ov.width || prevBW,
        ov.height || prevBH,
        prevBW,
        prevBH,
        tgtW,
        tgtH,
        ov.fitMode,
        prevT
      );
      const matched = computeMatchedReplacementTransform({
        oldSourceW: ov.width || prevBW,
        oldSourceH: ov.height || prevBH,
        oldFitMode: 'contain',
        oldTransform: { ...scaledOff, scale: 100 },
        newSourceW: ov.width || prevBW,
        newSourceH: ov.height || prevBH,
        baseW: newBW,
        baseH: newBH,
        targetW: tgtW,
        targetH: tgtH,
        targetBoxOverride: {
          width: prevGeom.drawWidth * (newBW / tgtW),
          height: prevGeom.drawHeight * (newBH / tgtH),
        },
      });
      return {
        ...ov,
        fitMode: matched.fitMode,
        transform: {
          ...scaledOff,
          scale: matched.transform.scale,
        },
      };
    }
    return {
      ...ov,
      transform: scaledOff,
    };
  });

  return {
    ...params.composerState,
    primaryTransform: nextPrimary,
    overlays: nextOverlays,
  };
}





