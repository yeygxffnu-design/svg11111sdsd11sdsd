export type MaskFitMode = 'contain' | 'cover' | 'fill' | 'fitXY' | 'centerFull';

export interface MaskGeometryOverride {
  z?: number;
  zLayer?: string;
  defaultFrame?: [number, number, number, number];
  hasCustomFrame?: boolean;
  fillColor?: string;
  motionTransform?: any;
  [key: string]: any;
}

export interface DynamicFramePlacementLike {
  srcId: string;
  z?: number;
  frame: [number, number, number, number];
  mFrame?: [number, number, number, number];
  mt?: number;
  [key: string]: any;
}

export interface MaskSlotLike {
  srcId: string;
  z?: number;
  zLayer?: string;
  w: number;
  h: number;
  mt?: number;
  defaultFrame?: [number, number, number, number];
  defaultMFrame?: [number, number, number, number];
}

/**
 * Updates geometry override metadata when replacing the PHOTO or TEXT inside an existing mask slot.
 *
 * CRITICAL INVARIANT:
 * Replacing a mask's image/content MUST preserve its exact original animated coordinates (`dynamicFrames`),
 * z-index, and depth band (`zLayer`) UNLESS the user previously moved/resized/reordered the mask explicitly
 * (`existingOverride?.hasCustomFrame === true`).
 */
export function preserveMaskPlacementOnContentReplace(
  existingOverride: MaskGeometryOverride | undefined,
  slot: Pick<MaskSlotLike, 'z' | 'zLayer' | 'defaultFrame' | 'w' | 'h'>
): MaskGeometryOverride {
  const prev = existingOverride || {};
  const next: MaskGeometryOverride = {
    ...prev,
    z: prev.z !== undefined && Number.isFinite(Number(prev.z)) ? Number(prev.z) : Number(slot.z ?? 0),
    zLayer: prev.zLayer || slot.zLayer,
  };

  // Only keep a static defaultFrame override if the user explicitly dragged/resized this mask.
  // Never invent `defaultFrame` or mark `hasCustomFrame = true` during photo/text replacement!
  if (prev.hasCustomFrame === true && Array.isArray(prev.defaultFrame)) {
    next.hasCustomFrame = true;
    next.defaultFrame = [
      Number(prev.defaultFrame[0]) || 0,
      Number(prev.defaultFrame[1]) || 0,
      Math.max(2, Number(prev.defaultFrame[2]) || slot.w),
      Math.max(2, Number(prev.defaultFrame[3]) || slot.h),
    ];
  } else {
    delete next.defaultFrame;
    if ('hasCustomFrame' in next) {
      next.hasCustomFrame = false;
    }
  }

  return next;
}

/**
 * Resolves effective per-frame placements for VAP/YYEVA slots while honoring user-customized frames
 * ONLY when `hasCustomFrame === true` (so replaced content continues following animated native keyframes).
 */
export function resolveMaskPlacementWithOverrides(options: {
  basePlacements: DynamicFramePlacementLike[];
  overrides?: Record<string, MaskGeometryOverride>;
  customSlots?: MaskSlotLike[];
  deletedIds?: Set<string>;
}): DynamicFramePlacementLike[] {
  const { basePlacements, overrides = {}, customSlots = [], deletedIds = new Set<string>() } = options;
  const out: DynamicFramePlacementLike[] = [];
  const seen = new Set<string>();

  for (const pl of basePlacements) {
    const id = String(pl.srcId);
    if (deletedIds.has(id)) continue;
    seen.add(id);
    const ov = overrides[id];
    const resolvedZ =
      ov && ov.z !== undefined && Number.isFinite(Number(ov.z)) ? Number(ov.z) : Number(pl.z || 0);

    if (ov && ov.hasCustomFrame === true && Array.isArray(ov.defaultFrame)) {
      out.push({
        ...pl,
        frame: ov.defaultFrame,
        z: resolvedZ,
      });
    } else {
      out.push({
        ...pl,
        z: resolvedZ,
      });
    }
  }

  for (const cs of customSlots) {
    if (!cs) continue;
    const id = String(cs.srcId);
    if (deletedIds.has(id) || seen.has(id)) continue;
    const ov = overrides[id];
    const fRect: [number, number, number, number] =
      ov && Array.isArray(ov.defaultFrame)
        ? ov.defaultFrame
        : cs.defaultFrame || [0, 0, Math.max(2, cs.w), Math.max(2, cs.h)];
    const resolvedZ =
      ov && ov.z !== undefined && Number.isFinite(Number(ov.z)) ? Number(ov.z) : Number(cs.z || 0);
    out.push({
      srcId: id,
      z: resolvedZ,
      frame: fRect,
      mFrame: cs.defaultMFrame || [0, 0, Math.max(8, fRect[2]), Math.max(8, fRect[3])],
      mt: cs.mt || 0,
    });
  }

  out.sort((a, b) => Number(a.z || 0) - Number(b.z || 0));
  return out;
}

/**
 * Finds the exact animated frame/mFrame/mt for a mask slot at playback/export frame `t`.
 * Falls back to `slot.defaultFrame` / `slot.defaultMFrame` only when no per-frame placement exists.
 */
export function resolveActiveMaskSlotDrawFrame(
  slot: Pick<MaskSlotLike, 'srcId' | 'w' | 'h' | 'mt' | 'defaultFrame' | 'defaultMFrame'>,
  activePlacements: DynamicFramePlacementLike[] | null | undefined,
  options?: { allowAbsentHide?: boolean }
): {
  visible: boolean;
  frame: [number, number, number, number];
  mFrame: [number, number, number, number] | undefined;
  mt: number;
} {
  const fallbackFrame: [number, number, number, number] = slot.defaultFrame || [
    0,
    0,
    Math.max(2, slot.w || 120),
    Math.max(2, slot.h || 120),
  ];

  if (Array.isArray(activePlacements) && activePlacements.length > 0) {
    const match = activePlacements.find((p) => String(p.srcId) === String(slot.srcId));
    if (match && Array.isArray(match.frame) && match.frame.length >= 4) {
      return {
        visible: true,
        frame: [
          Number(match.frame[0]) || 0,
          Number(match.frame[1]) || 0,
          Math.max(2, Number(match.frame[2]) || fallbackFrame[2]),
          Math.max(2, Number(match.frame[3]) || fallbackFrame[3]),
        ],
        mFrame:
          Array.isArray(match.mFrame) && match.mFrame.length >= 4
            ? [
                Number(match.mFrame[0]) || 0,
                Number(match.mFrame[1]) || 0,
                Math.max(2, Number(match.mFrame[2]) || fallbackFrame[2]),
                Math.max(2, Number(match.mFrame[3]) || fallbackFrame[3]),
              ]
            : slot.defaultMFrame,
        mt: Number.isFinite(Number(match.mt)) ? Number(match.mt) : Number(slot.mt || 0),
      };
    }
    if (options?.allowAbsentHide) {
      return {
        visible: false,
        frame: fallbackFrame,
        mFrame: slot.defaultMFrame,
        mt: Number(slot.mt || 0),
      };
    }
  }

  return {
    visible: true,
    frame: fallbackFrame,
    mFrame: slot.defaultMFrame,
    mt: Number(slot.mt || 0),
  };
}

/**
 * Computes exact centered drawing rectangle inside `[0, 0, targetW, targetH]` when replacing
 * an SVGA sprite/mask image so the replacement stays centered inside its original bounding box
 * without shifting position or anchor.
 */
export function computePreservedBoundsImageDraw(
  srcW: number,
  srcH: number,
  targetW: number,
  targetH: number,
  fitMode: MaskFitMode = 'contain'
): { dx: number; dy: number; dw: number; dh: number } {
  const sw = Math.max(1, Number(srcW) || 1);
  const sh = Math.max(1, Number(srcH) || 1);
  const tw = Math.max(1, Number(targetW) || 1);
  const th = Math.max(1, Number(targetH) || 1);

  if (fitMode === 'fill' || fitMode === 'fitXY' || fitMode === 'centerFull') {
    return { dx: 0, dy: 0, dw: tw, dh: th };
  }

  const ratio = fitMode === 'cover' ? Math.max(tw / sw, th / sh) : Math.min(tw / sw, th / sh);
  const dw = sw * ratio;
  const dh = sh * ratio;
  const dx = (tw - dw) / 2;
  const dy = (th - dh) / 2;
  return { dx, dy, dw, dh };
}
