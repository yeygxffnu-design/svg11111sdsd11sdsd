import React, { useEffect, useRef, useState } from 'react';
import {
  Play,
  Pause,
  FlipHorizontal2,
  FlipVertical2,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Crosshair,
  Save,
  FolderOpen,
  Eraser,
  Clock,
  Scaling,
  Lock,
  Unlock,
  ArrowLeftRight,
  ChevronDown,
  Check,
  ImagePlus,
} from 'lucide-react';
import type {
  CanvasBgMode,
  CanvasToolMode,
  EditorLayer,
  Locale,
  MotionRegionPart,
  Point2D,
  SequenceLibraryItem,
} from '../types/svga';
import { renderComposition } from '../engine/canvasRenderer';
import { computeDefaultBranchWeightPolygon, pointToSegmentDist } from '../engine/meshDeformEngine';
import {
  autoComputePartPivot,
  computePolygonCentroid,
  createDefaultRegionPartsConfig,
  createRegionPart,
  createRegionPin,
  findRegionPartAtPoint,
  simplifyLassoPoints,
  smartSelectRegionContour,
  smoothPolygonChaikin,
} from '../engine/regionPartsEngine';
import { getLayerTransformGeometry, hitTestLayerPoint } from '../utils/math';
import { UI_STRINGS } from '../utils/i18n';

interface StageViewportProps {
  locale: Locale;
  canvasName: string;
  canvasWidth: number;
  canvasHeight: number;
  durationSec: number;
  sourceFps?: number | null;
  sourceFrameCount?: number | null;
  layers: EditorLayer[];
  selectedLayerId: string | null;
  isPlaying: boolean;
  hostActive?: boolean;
  bgMode: CanvasBgMode;
  isDrawingPath: boolean;
  isPickingAnchor: boolean;
  isPickingLight: boolean;
  canvasTool: CanvasToolMode;
  imageCache: Map<string, HTMLImageElement>;
  sequenceLibrary: SequenceLibraryItem[];
  onCanvasNameChange: (name: string) => void;
  onCanvasSizeChange: (width: number, height: number, scaleContent: boolean) => void;
  onDurationChange: (sec: number) => void;
  onTogglePlay: () => void;
  onBgModeChange: (mode: CanvasBgMode) => void;
  onSelectLayer: (id: string | null) => void;
  onUpdateLayer: (id: string, patch: Partial<EditorLayer>) => void;
  onAddPathPoint: (pt: Point2D) => void;
  onFinishPathDraw: () => void;
  onCancelInteractiveMode: () => void;
  onPickAnchorPoint: (anchorX: number, anchorY: number) => void;
  onPlaceLightSource: (originX: number, originY: number) => void;
  onFinishCanvasTool: () => void;
  onSetCanvasTool?: (tool: CanvasToolMode) => void;
  onAddSkeletonJoint: (normPt: Point2D, branchFromJointId?: string, startDisconnectedChain?: boolean) => void;
  onAddHairMaskPoint: (normPt: Point2D) => void;
  onAddHairPathPoint: (normPt: Point2D) => void;
  onAddFlamePathPoint: (normPt: Point2D) => void;
  onAddLightningSegment: (start: Point2D, end: Point2D) => void;
  onSaveConfig: () => void;
  onReuseConfig: () => void;
  onClearConfig: () => void;
  onFlipSelected: (axis: 'x' | 'y') => void;
  onImportImageExactSize?: (files: FileList) => void;
  onExtractRegionLayer?: (sourceLayer: EditorLayer, part: MotionRegionPart, cutFromSource?: boolean) => void;
}

function canvasPtToLayerNorm(layer: EditorLayer, pt: Point2D): Point2D {
  const ax = (layer.anchorX / 100) * layer.width;
  const ay = (layer.anchorY / 100) * layer.height;
  const pivotX = layer.x + ax;
  const pivotY = layer.y + ay;
  const scale = Math.max(0.05, layer.scale);
  const rad = (-layer.rotation * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const dx = pt.x - pivotX;
  const dy = pt.y - pivotY;
  let lx = (dx * cos - dy * sin) / scale + ax;
  let ly = (dx * sin + dy * cos) / scale + ay;
  if (layer.flipX) lx = layer.width - lx;
  if (layer.flipY) ly = layer.height - ly;
  return {
    x: Number((lx / Math.max(1, layer.width)).toFixed(4)),
    y: Number((ly / Math.max(1, layer.height)).toFixed(4)),
  };
}

function layerNormToCanvasPt(layer: EditorLayer, norm: Point2D): Point2D {
  let lx = norm.x * layer.width;
  let ly = norm.y * layer.height;
  if (layer.flipX) lx = layer.width - lx;
  if (layer.flipY) ly = layer.height - ly;
  const ax = (layer.anchorX / 100) * layer.width;
  const ay = (layer.anchorY / 100) * layer.height;
  const pivotX = layer.x + ax;
  const pivotY = layer.y + ay;
  const scale = Math.max(0.05, layer.scale);
  const rad = (layer.rotation * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const sx = (lx - ax) * scale;
  const sy = (ly - ay) * scale;
  return {
    x: pivotX + sx * cos - sy * sin,
    y: pivotY + sx * sin + sy * cos,
  };
}

const CANVAS_SIZE_PRESETS: Array<{
  w: number;
  h: number;
  labelZh: string;
  labelAr: string;
  labelEn: string;
}> = [
  { w: 420, h: 420, labelZh: '标准头像框', labelAr: 'إطار أفاتار قياسي', labelEn: 'Avatar Frame' },
  { w: 500, h: 500, labelZh: '高清 VIP 框', labelAr: 'إطار VIP عالي', labelEn: 'VIP Frame HD' },
  { w: 750, h: 750, labelZh: '方形礼物', labelAr: 'هدية مربعة', labelEn: 'Square Gift' },
  { w: 750, h: 1334, labelZh: '全屏礼物 9:16', labelAr: 'شاشة كاملة موبايل', labelEn: 'Mobile Full 9:16' },
  { w: 1080, h: 1920, labelZh: '超清竖屏', labelAr: 'طولي Full HD', labelEn: 'FHD Vertical' },
  { w: 750, h: 300, labelZh: '进场横幅', labelAr: 'شريط دخول', labelEn: 'Entry Banner' },
  { w: 1280, h: 720, labelZh: '横屏 16:9', labelAr: 'عرضي 16:9', labelEn: 'Landscape HD' },
  { w: 300, h: 300, labelZh: '徽章贴纸', labelAr: 'شارة صغيرة', labelEn: 'Badge / Icon' },
];

export const StageViewport: React.FC<StageViewportProps> = ({
  locale,
  canvasName,
  canvasWidth,
  canvasHeight,
  durationSec,
  sourceFps,
  sourceFrameCount,
  layers,
  selectedLayerId,
  isPlaying,
  hostActive = true,
  bgMode,
  isDrawingPath,
  isPickingAnchor,
  isPickingLight,
  canvasTool,
  imageCache,
  sequenceLibrary,
  onCanvasNameChange,
  onCanvasSizeChange,
  onDurationChange,
  onTogglePlay,
  onBgModeChange,
  onSelectLayer,
  onUpdateLayer,
  onAddPathPoint,
  onFinishPathDraw,
  onCancelInteractiveMode,
  onPickAnchorPoint,
  onPlaceLightSource,
  onFinishCanvasTool,
  onSetCanvasTool,
  onAddSkeletonJoint,
  onAddHairMaskPoint,
  onAddHairPathPoint,
  onAddFlamePathPoint,
  onAddLightningSegment,
  onSaveConfig,
  onReuseConfig,
  onClearConfig,
  onFlipSelected,
  onImportImageExactSize,
  onExtractRegionLayer,
}) => {
  const t = UI_STRINGS[locale];
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sizePopoverRef = useRef<HTMLDivElement | null>(null);
  const [zoom, setZoom] = useState(1.0);
  const [showOverlayBox, setShowOverlayBox] = useState(true);
  const [showSizePopover, setShowSizePopover] = useState(false);
  const [draftW, setDraftW] = useState(canvasWidth);
  const [draftH, setDraftH] = useState(canvasHeight);
  const [lockAspect, setLockAspect] = useState(false);
  const [scaleLayers, setScaleLayers] = useState(true);
  const [dragHud, setDragHud] = useState<{ label: string; detail: string } | null>(null);
  const [hoverCursor, setHoverCursor] = useState<string | null>(null);
  const [lightningDraftStart, setLightningDraftStart] = useState<Point2D | null>(null);
  const [regionDraftPoints, setRegionDraftPoints] = useState<Point2D[] | null>(null);
  const regionFreehandRef = useRef<{ layerId: string; points: Point2D[]; isDragging: boolean } | null>(null);
  const timeRef = useRef(0);
  const lastTsRef = useRef<number | null>(null);
  const snapGuidesRef = useRef<{ vCenter?: boolean; hCenter?: boolean } | null>(null);

  useEffect(() => {
    if (canvasTool !== 'lightning-draw') {
      setLightningDraftStart(null);
    }
    if (canvasTool !== 'region-draw') {
      setRegionDraftPoints(null);
      regionFreehandRef.current = null;
    }
  }, [canvasTool]);

  useEffect(() => {
    setDraftW(canvasWidth);
    setDraftH(canvasHeight);
  }, [canvasWidth, canvasHeight]);

  // Automatically reveal crisp selection box whenever the user picks a layer
  useEffect(() => {
    if (selectedLayerId) {
      setShowOverlayBox(true);
    }
  }, [selectedLayerId]);

  useEffect(() => {
    if (!showSizePopover) return;
    const onDocClick = (e: MouseEvent) => {
      if (sizePopoverRef.current && !sizePopoverRef.current.contains(e.target as Node)) {
        setShowSizePopover(false);
      }
    };
    window.addEventListener('mousedown', onDocClick);
    return () => window.removeEventListener('mousedown', onDocClick);
  }, [showSizePopover]);

  const applyDraftSize = (w: number, h: number) => {
    const safeW = Math.max(100, Math.min(2000, Math.round(w) || canvasWidth));
    const safeH = Math.max(100, Math.min(2000, Math.round(h) || canvasHeight));
    onCanvasSizeChange(safeW, safeH, scaleLayers);
    setShowSizePopover(false);
  };

  // Auto-fit large canvases (e.g. 750x1334 or 1080x1920) cleanly inside the stage viewport
  const baseFitScale = Math.min(1, 520 / Math.max(canvasWidth, canvasHeight));

  // Store latest render state in a ref so the animation loop never tears down
  const stateRef = useRef({
    layers,
    canvasWidth,
    canvasHeight,
    durationSec,
    selectedLayerId,
    isPlaying,
    hostActive,
    showOverlayBox,
    isDrawingPath,
    isPickingAnchor,
    isPickingLight,
    canvasTool,
    lightningDraftStart,
    regionDraftPoints,
    zoom,
    baseFitScale,
    imageCache,
    sequenceLibrary,
  });

  stateRef.current = {
    layers,
    canvasWidth,
    canvasHeight,
    durationSec,
    selectedLayerId,
    isPlaying,
    hostActive,
    showOverlayBox,
    isDrawingPath,
    isPickingAnchor,
    isPickingLight,
    canvasTool,
    lightningDraftStart,
    regionDraftPoints,
    zoom,
    baseFitScale,
    imageCache,
    sequenceLibrary,
  };
  const wakeRenderLoopRef = useRef<(() => void) | null>(null);
  useEffect(() => {
    if (hostActive) {
      lastTsRef.current = null;
      wakeRenderLoopRef.current?.();
    }
  }, [hostActive]);

  // Dragging interaction state
  const dragRef = useRef<{
    mode:
      | 'move'
      | 'scale'
      | 'resize-edge'
      | 'rotate'
      | 'light'
      | 'bone-joint'
      | 'weight-vertex'
      | 'hair-mask-vertex'
      | 'flame-path-node'
      | 'lightning-end'
      | 'region-lasso'
      | 'region-vertex'
      | 'region-pivot'
      | 'region-pin-move';
    layerId: string;
    layerName: string;
    startCanvasPt: Point2D;
    origX: number;
    origY: number;
    origWidth: number;
    origHeight: number;
    origScale: number;
    origRotation: number;
    origAnchorX?: number;
    origAnchorY?: number;
    edge?: 'left' | 'right' | 'top' | 'bottom';
    centerX: number;
    centerY: number;
    hasMoved: boolean;
    targetId?: string;
    vertexIndex?: number;
    endpoint?: 'start' | 'end';
    pinId?: string;
  } | null>(null);

  // Esc / Enter / Arrow-key micro-nudge shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLightningDraftStart(null);
        onCancelInteractiveMode();
        return;
      }
      if (e.key === 'Enter') {
        if (isDrawingPath) {
          onFinishPathDraw();
          return;
        }
        if (
          canvasTool === 'region-draw' &&
          stateRef.current.regionDraftPoints &&
          stateRef.current.regionDraftPoints.length >= 3 &&
          stateRef.current.selectedLayerId
        ) {
          const cur = stateRef.current.layers.find((l) => l.id === stateRef.current.selectedLayerId);
          if (cur) {
            const rp = cur.regionParts ?? createDefaultRegionPartsConfig();
            const cleaned = simplifyLassoPoints(stateRef.current.regionDraftPoints, 0.015);
            if (cleaned.length >= 3) {
              const center = computePolygonCentroid(cleaned);
              const smartMode = Math.abs(center.x - 0.5) < 0.22 ? 'pulse' : 'flap';
              const partName =
                locale === 'ar'
                  ? `جزء ${rp.parts.length + 1}`
                  : locale === 'en'
                  ? `Part ${rp.parts.length + 1}`
                  : `区域 ${rp.parts.length + 1}`;
              const newPart = createRegionPart(partName, cleaned, rp.parts.length, smartMode);
              onUpdateLayer(cur.id, {
                regionParts: {
                  ...rp,
                  enabled: true,
                  showGuides: true,
                  parts: [...rp.parts, newPart],
                  activePartId: newPart.id,
                },
              });
            }
          }
          setRegionDraftPoints(null);
          regionFreehandRef.current = null;
          onFinishCanvasTool();
          return;
        }
        if (canvasTool !== 'select') {
          onFinishCanvasTool();
          return;
        }
      }

      // Keyboard arrow micro-nudge (1px, or 10px with Shift) for steady pixel-accurate positioning
      if (
        e.key === 'ArrowUp' ||
        e.key === 'ArrowDown' ||
        e.key === 'ArrowLeft' ||
        e.key === 'ArrowRight'
      ) {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
        const s = stateRef.current;
        if (!s.selectedLayerId) return;
        const sel = s.layers.find(
          (l) => l.id === s.selectedLayerId && l.visible && (l.type === 'image' || l.type === 'sequence')
        );
        if (!sel) return;
        e.preventDefault();
        const step = e.shiftKey ? 10 : 1;
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
        onUpdateLayer(sel.id, { x: Math.round(sel.x + dx), y: Math.round(sel.y + dy) });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isDrawingPath, canvasTool, onCancelInteractiveMode, onFinishPathDraw, onFinishCanvasTool, onUpdateLayer]);

  // Smooth 24fps SVGA playback loop, automatically boosting to 60fps locked preview while dragging a layer,
  // and suspending completely when host portal view is inactive or document is hidden.
  useEffect(() => {
    let rafId = 0;
    let idleTimerId = 0;
    let disposed = false;
    let lastDrawTs = 0;
    const frameIntervalMs = 1000 / 24;

    const scheduleNext = (immediate = false) => {
      if (disposed) return;
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      if (idleTimerId) {
        window.clearTimeout(idleTimerId);
        idleTimerId = 0;
      }
      const s = stateRef.current;
      const isHidden = typeof document !== 'undefined' && document.hidden;
      if (!s.hostActive || isHidden) {
        lastTsRef.current = null;
        idleTimerId = window.setTimeout(() => {
          idleTimerId = 0;
          scheduleNext(true);
        }, 350);
        return;
      }
      if (immediate) {
        rafId = requestAnimationFrame(tick);
      } else {
        rafId = requestAnimationFrame(tick);
      }
    };

    wakeRenderLoopRef.current = () => {
      lastDrawTs = 0;
      scheduleNext(true);
    };

    const tick = (ts: number) => {
      rafId = 0;
      if (disposed) return;
      const s = stateRef.current;
      const isHidden = typeof document !== 'undefined' && document.hidden;
      if (!s.hostActive || isHidden) {
        scheduleNext(false);
        return;
      }
      const activeDrag = dragRef.current;
      if (lastTsRef.current !== null && s.isPlaying) {
        const dt = Math.min(0.1, (ts - lastTsRef.current) / 1000);
        timeRef.current = (timeRef.current + dt) % Math.max(0.1, s.durationSec);
      }
      lastTsRef.current = ts;

      if (activeDrag !== null || ts - lastDrawTs >= frameIntervalMs || lastDrawTs === 0) {
        lastDrawTs = ts;
        const canvas = canvasRef.current;
        if (canvas) {
          const dpr = typeof window !== 'undefined' ? Math.min(3, Math.max(2, window.devicePixelRatio || 1)) : 2;
          const visualScale = Math.max(1, (s.baseFitScale || 1) * (s.zoom || 1));
          const maxSide = 2200;
          const rawScale = Math.max(dpr, visualScale * Math.min(2, dpr));
          const safeScale = Math.min(
            rawScale,
            maxSide / Math.max(1, s.canvasWidth, s.canvasHeight)
          );
          const targetW = Math.max(1, Math.round(s.canvasWidth * safeScale));
          const targetH = Math.max(1, Math.round(s.canvasHeight * safeScale));
          if (canvas.width !== targetW || canvas.height !== targetH) {
            canvas.width = targetW;
            canvas.height = targetH;
          }
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.setTransform(safeScale, 0, 0, safeScale, 0, 0);
            ctx.imageSmoothingEnabled = true;
            ctx.imageSmoothingQuality = 'high';
            renderComposition(ctx, {
              layers: s.layers,
              canvasWidth: s.canvasWidth,
              canvasHeight: s.canvasHeight,
              timeSec: timeRef.current,
              durationSec: s.durationSec,
              selectedLayerId: s.selectedLayerId,
              showOverlays:
                s.showOverlayBox ||
                activeDrag !== null ||
                s.isDrawingPath ||
                s.isPickingAnchor ||
                s.isPickingLight ||
                s.canvasTool !== 'select',
              isDrawingPath: s.isDrawingPath,
              isPickingAnchor: s.isPickingAnchor,
              isPickingLight: s.isPickingLight,
              canvasTool: s.canvasTool,
              lightningDraftStart: s.lightningDraftStart,
              regionDraftPoints: regionFreehandRef.current?.points ?? s.regionDraftPoints,
              imageCache: s.imageCache,
              sequenceLibrary: s.sequenceLibrary,
              frozenLayerId: activeDrag
                ? activeDrag.layerId
                : s.canvasTool === 'skeleton-draw' ||
                  s.canvasTool === 'skeleton-branch' ||
                  s.canvasTool === 'skeleton-new-chain' ||
                  s.canvasTool === 'skeleton-weight' ||
                  s.canvasTool === 'hair-mask' ||
                  s.canvasTool === 'hair-path' ||
                  s.canvasTool === 'flame-path' ||
                  s.canvasTool === 'region-draw' ||
                  s.canvasTool === 'region-smart' ||
                  s.canvasTool === 'region-pin'
                ? s.selectedLayerId
                : null,
              snapGuides: activeDrag ? snapGuidesRef.current : null,
            });
          }
        }
      }
      scheduleNext(false);
    };
    const onVisibilityChange = () => {
      if (!document.hidden && stateRef.current.hostActive) {
        lastTsRef.current = null;
        lastDrawTs = 0;
        scheduleNext(true);
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    scheduleNext(true);
    return () => {
      disposed = true;
      wakeRenderLoopRef.current = null;
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (rafId) cancelAnimationFrame(rafId);
      if (idleTimerId) window.clearTimeout(idleTimerId);
    };
  }, []);

  const toCanvasCoords = (e: React.PointerEvent<HTMLCanvasElement> | React.MouseEvent<HTMLCanvasElement>): Point2D => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * canvasWidth;
    const y = ((e.clientY - rect.top) / rect.height) * canvasHeight;
    return { x, y };
  };

  const applyOptimisticLayerPatch = (layerId: string, patch: Partial<EditorLayer>) => {
    stateRef.current = {
      ...stateRef.current,
      layers: stateRef.current.layers.map((l) => (l.id === layerId ? { ...l, ...patch } : l)),
    };
    onUpdateLayer(layerId, patch);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0) return;
    const pt = toCanvasCoords(e);

    // 1. Light placement mode
    if (isPickingLight) {
      const ox = Number(Math.max(0, Math.min(100, (pt.x / canvasWidth) * 100)).toFixed(1));
      const oy = Number(Math.max(0, Math.min(100, (pt.y / canvasHeight) * 100)).toFixed(1));
      onPlaceLightSource(ox, oy);
      return;
    }

    // 2. Particle guide path drawing mode
    if (isDrawingPath) {
      onAddPathPoint({ x: Math.round(pt.x), y: Math.round(pt.y) });
      return;
    }

    // 3. Anchor point picking mode
    if (isPickingAnchor && selectedLayerId) {
      const sel = layers.find((l) => l.id === selectedLayerId);
      if (sel && sel.width > 0 && sel.height > 0) {
        const ax = Math.round(((pt.x - sel.x) / sel.width) * 100);
        const ay = Math.round(((pt.y - sel.y) / sel.height) * 100);
        onPickAnchorPoint(Math.max(0, Math.min(100, ax)), Math.max(0, Math.min(100, ay)));
      }
      return;
    }

    // 3b. Interactive Lightning start -> end point placement
    if (canvasTool === 'lightning-draw') {
      const snapped = { x: Math.round(pt.x), y: Math.round(pt.y) };
      if (!lightningDraftStart) {
        setLightningDraftStart(snapped);
      } else {
        onAddLightningSegment(lightningDraftStart, snapped);
        setLightningDraftStart(null);
      }
      return;
    }

    const selectedLayer = layers.find((l) => l.id === selectedLayerId && l.visible);

    // 3c. Interactive Skeleton drawing / branching / independent disconnected chain / joint dragging
    if (
      (canvasTool === 'skeleton-draw' ||
        canvasTool === 'skeleton-branch' ||
        canvasTool === 'skeleton-new-chain') &&
      selectedLayer &&
      selectedLayer.type === 'image'
    ) {
      const skel = selectedLayer.skeleton;
      // In new-chain mode, ALWAYS start a disconnected root joint where clicked (never attach to old joints!)
      if (canvasTool === 'skeleton-new-chain') {
        const norm = canvasPtToLayerNorm(selectedLayer, pt);
        onAddSkeletonJoint(norm, undefined, true);
        return;
      }
      // Check if user clicked an existing joint (within 12px)
      if (skel && skel.joints.length > 0) {
        for (const j of skel.joints) {
          const jPt = layerNormToCanvasPt(selectedLayer, { x: j.x, y: j.y });
          if (Math.hypot(pt.x - jPt.x, pt.y - jPt.y) <= 12) {
            if (canvasTool === 'skeleton-branch') {
              // Selecting an existing joint in branch mode picks it as the branch parent!
              onUpdateLayer(selectedLayer.id, {
                skeleton: { ...skel, activeJointId: j.id },
              });
              return;
            }
            // In draw mode, allow dragging existing joints smoothly & selecting their chain
            onUpdateLayer(selectedLayer.id, {
              skeleton: { ...skel, activeJointId: j.id, activeBranchId: j.branchId },
            });
            e.currentTarget.setPointerCapture(e.pointerId);
            dragRef.current = {
              mode: 'bone-joint',
              layerId: selectedLayer.id,
              layerName: selectedLayer.name,
              startCanvasPt: pt,
              origX: selectedLayer.x,
              origY: selectedLayer.y,
              origWidth: selectedLayer.width,
              origHeight: selectedLayer.height,
              origScale: selectedLayer.scale,
              origRotation: selectedLayer.rotation,
              centerX: 0,
              centerY: 0,
              hasMoved: false,
              targetId: j.id,
            };
            return;
          }
        }
      }
      // Otherwise add a new joint at clicked layer-normalized coordinates
      const norm = canvasPtToLayerNorm(selectedLayer, pt);
      onAddSkeletonJoint(norm);
      return;
    }

    // 3d. Interactive Weight Range Polygon Sculpting
    if (
      canvasTool === 'skeleton-weight' &&
      selectedLayer &&
      selectedLayer.type === 'image' &&
      selectedLayer.skeleton
    ) {
      const skel = selectedLayer.skeleton;
      const activeBranch =
        skel.branches.find((b) => b.id === skel.activeBranchId) ?? skel.branches[0];
      if (activeBranch && activeBranch.weightPolygon.length >= 3) {
        const poly = activeBranch.weightPolygon;
        // Hit-test existing corner vertices
        for (let idx = 0; idx < poly.length; idx++) {
          const vPt = layerNormToCanvasPt(selectedLayer, poly[idx]);
          if (Math.hypot(pt.x - vPt.x, pt.y - vPt.y) <= 12) {
            e.currentTarget.setPointerCapture(e.pointerId);
            dragRef.current = {
              mode: 'weight-vertex',
              layerId: selectedLayer.id,
              layerName: activeBranch.name,
              startCanvasPt: pt,
              origX: selectedLayer.x,
              origY: selectedLayer.y,
              origWidth: selectedLayer.width,
              origHeight: selectedLayer.height,
              origScale: selectedLayer.scale,
              origRotation: selectedLayer.rotation,
              centerX: 0,
              centerY: 0,
              hasMoved: false,
              targetId: activeBranch.id,
              vertexIndex: idx,
            };
            return;
          }
        }
        // Hit-test polygon edges to insert a new sculpted vertex immediately
        let bestEdgeIdx = -1;
        let bestEdgeDist = 14;
        for (let idx = 0; idx < poly.length; idx++) {
          const a = layerNormToCanvasPt(selectedLayer, poly[idx]);
          const b = layerNormToCanvasPt(selectedLayer, poly[(idx + 1) % poly.length]);
          const hit = pointToSegmentDist(pt, a, b);
          if (hit.dist < bestEdgeDist) {
            bestEdgeDist = hit.dist;
            bestEdgeIdx = idx;
          }
        }
        if (bestEdgeIdx >= 0) {
          const norm = canvasPtToLayerNorm(selectedLayer, pt);
          const nextPoly = [...poly];
          nextPoly.splice(bestEdgeIdx + 1, 0, norm);
          const nextBranches = skel.branches.map((b) =>
            b.id === activeBranch.id
              ? { ...b, weightPolygon: nextPoly, customWeightEdited: true }
              : b
          );
          applyOptimisticLayerPatch(selectedLayer.id, {
            skeleton: { ...skel, branches: nextBranches },
          });
          e.currentTarget.setPointerCapture(e.pointerId);
          dragRef.current = {
            mode: 'weight-vertex',
            layerId: selectedLayer.id,
            layerName: activeBranch.name,
            startCanvasPt: pt,
            origX: selectedLayer.x,
            origY: selectedLayer.y,
            origWidth: selectedLayer.width,
            origHeight: selectedLayer.height,
            origScale: selectedLayer.scale,
            origRotation: selectedLayer.rotation,
            centerX: 0,
            centerY: 0,
            hasMoved: true,
            targetId: activeBranch.id,
            vertexIndex: bestEdgeIdx + 1,
          };
          return;
        }
      }
      return;
    }

    // 3e. Interactive Hair Static Freeze Mask drawing & vertex drag
    if (canvasTool === 'hair-mask' && selectedLayer && selectedLayer.type === 'image') {
      const maskPts = selectedLayer.displacement.hairFlow?.staticMaskPoints ?? [];
      for (let idx = 0; idx < maskPts.length; idx++) {
        const mPt = layerNormToCanvasPt(selectedLayer, maskPts[idx]);
        if (Math.hypot(pt.x - mPt.x, pt.y - mPt.y) <= 11) {
          if (idx === 0 && maskPts.length >= 3) {
            onFinishCanvasTool();
            return;
          }
          e.currentTarget.setPointerCapture(e.pointerId);
          dragRef.current = {
            mode: 'hair-mask-vertex',
            layerId: selectedLayer.id,
            layerName: selectedLayer.name,
            startCanvasPt: pt,
            origX: selectedLayer.x,
            origY: selectedLayer.y,
            origWidth: selectedLayer.width,
            origHeight: selectedLayer.height,
            origScale: selectedLayer.scale,
            origRotation: selectedLayer.rotation,
            centerX: 0,
            centerY: 0,
            hasMoved: false,
            vertexIndex: idx,
          };
          return;
        }
      }
      onAddHairMaskPoint(canvasPtToLayerNorm(selectedLayer, pt));
      return;
    }

    // 3f. Interactive Hair Flow directional path drawing
    if (canvasTool === 'hair-path' && selectedLayer && selectedLayer.type === 'image') {
      onAddHairPathPoint(canvasPtToLayerNorm(selectedLayer, pt));
      return;
    }

    // 3g. Interactive Flame Pen-Path drawing, node closing/dragging, and edge insertion
    if (canvasTool === 'flame-path' && selectedLayer && selectedLayer.type === 'image') {
      const flame = selectedLayer.other?.flame;
      const activePath =
        flame?.paths.find((p) => p.id === flame.activePathId) ??
        flame?.paths[flame.paths.length - 1];
      if (activePath && !activePath.hidden && activePath.points.length > 0) {
        const pts = activePath.points;
        for (let idx = 0; idx < pts.length; idx++) {
          const nPt = layerNormToCanvasPt(selectedLayer, pts[idx]);
          if (Math.hypot(pt.x - nPt.x, pt.y - nPt.y) <= 11) {
            if (idx === 0 && pts.length >= 3 && !activePath.closed && !activePath.completed) {
              const nextPaths = flame!.paths.map((p) =>
                p.id === activePath.id ? { ...p, closed: true, completed: true } : p
              );
              applyOptimisticLayerPatch(selectedLayer.id, {
                other: {
                  ...selectedLayer.other!,
                  flame: { ...flame!, enabled: true, paths: nextPaths },
                },
              });
              onFinishCanvasTool();
              return;
            }
            e.currentTarget.setPointerCapture(e.pointerId);
            dragRef.current = {
              mode: 'flame-path-node',
              layerId: selectedLayer.id,
              layerName: activePath.name,
              startCanvasPt: pt,
              origX: selectedLayer.x,
              origY: selectedLayer.y,
              origWidth: selectedLayer.width,
              origHeight: selectedLayer.height,
              origScale: selectedLayer.scale,
              origRotation: selectedLayer.rotation,
              centerX: 0,
              centerY: 0,
              hasMoved: false,
              targetId: activePath.id,
              vertexIndex: idx,
            };
            return;
          }
        }
        // Check segments for inserting a new control node along the flame curve
        if (pts.length >= 2) {
          const segCount = activePath.closed ? pts.length : pts.length - 1;
          let bestIdx = -1;
          let bestDist = 12;
          for (let i = 0; i < segCount; i++) {
            const a = layerNormToCanvasPt(selectedLayer, pts[i]);
            const b = layerNormToCanvasPt(selectedLayer, pts[(i + 1) % pts.length]);
            const hit = pointToSegmentDist(pt, a, b);
            if (hit.dist < bestDist) {
              bestDist = hit.dist;
              bestIdx = i;
            }
          }
          if (bestIdx >= 0 && activePath.completed) {
            const norm = canvasPtToLayerNorm(selectedLayer, pt);
            const nextPts = [...pts];
            nextPts.splice(bestIdx + 1, 0, norm);
            const nextPaths = flame!.paths.map((p) =>
              p.id === activePath.id ? { ...p, points: nextPts } : p
            );
            applyOptimisticLayerPatch(selectedLayer.id, {
              other: {
                ...selectedLayer.other!,
                flame: { ...flame!, paths: nextPaths },
              },
            });
            e.currentTarget.setPointerCapture(e.pointerId);
            dragRef.current = {
              mode: 'flame-path-node',
              layerId: selectedLayer.id,
              layerName: activePath.name,
              startCanvasPt: pt,
              origX: selectedLayer.x,
              origY: selectedLayer.y,
              origWidth: selectedLayer.width,
              origHeight: selectedLayer.height,
              origScale: selectedLayer.scale,
              origRotation: selectedLayer.rotation,
              centerX: 0,
              centerY: 0,
              hasMoved: true,
              targetId: activePath.id,
              vertexIndex: bestIdx + 1,
            };
            return;
          }
        }
      }
      onAddFlamePathPoint(canvasPtToLayerNorm(selectedLayer, pt));
      return;
    }

    // 3h. Quick-drag visible flame path nodes directly in select mode when guides are shown
    if (
      canvasTool === 'select' &&
      selectedLayer &&
      selectedLayer.type === 'image' &&
      selectedLayer.other?.flame.showGuides
    ) {
      const flame = selectedLayer.other.flame;
      const activePath =
        flame.paths.find((p) => p.id === flame.activePathId) ??
        flame.paths[flame.paths.length - 1];
      if (activePath && !activePath.hidden) {
        for (let idx = 0; idx < activePath.points.length; idx++) {
          const nPt = layerNormToCanvasPt(selectedLayer, activePath.points[idx]);
          if (Math.hypot(pt.x - nPt.x, pt.y - nPt.y) <= 9) {
            e.currentTarget.setPointerCapture(e.pointerId);
            dragRef.current = {
              mode: 'flame-path-node',
              layerId: selectedLayer.id,
              layerName: activePath.name,
              startCanvasPt: pt,
              origX: selectedLayer.x,
              origY: selectedLayer.y,
              origWidth: selectedLayer.width,
              origHeight: selectedLayer.height,
              origScale: selectedLayer.scale,
              origRotation: selectedLayer.rotation,
              centerX: 0,
              centerY: 0,
              hasMoved: false,
              targetId: activePath.id,
              vertexIndex: idx,
            };
            return;
          }
        }
      }
    }

    // 3i-0. One-Click Smart Select (Magic Flood-Fill + Smooth Outer Contour Tracer!)
    if (canvasTool === 'region-smart' && selectedLayer && selectedLayer.type === 'image') {
      const norm = canvasPtToLayerNorm(selectedLayer, pt);
      const srcImg = selectedLayer.imageSrc ? imageCache.get(selectedLayer.imageSrc) : null;
      const rp = selectedLayer.regionParts ?? createDefaultRegionPartsConfig();
      const tol = rp.smartTolerance ?? 42;
      if (srcImg && srcImg.complete) {
        const contour = smartSelectRegionContour(srcImg, norm, tol);
        if (contour && contour.length >= 3) {
          const center = computePolygonCentroid(contour);
          const smartMode = Math.abs(center.x - 0.5) < 0.22 ? 'pulse' : 'flap';
          const partName =
            locale === 'ar'
              ? `جزء ${rp.parts.length + 1}`
              : locale === 'en'
              ? `Part ${rp.parts.length + 1}`
              : `区域 ${rp.parts.length + 1}`;
          const newPart = createRegionPart(partName, contour, rp.parts.length, smartMode);
          newPart.pivot = autoComputePartPivot(contour, smartMode);
          applyOptimisticLayerPatch(selectedLayer.id, {
            regionParts: {
              ...rp,
              enabled: true,
              showGuides: true,
              parts: [...rp.parts, newPart],
              activePartId: newPart.id,
            },
          });
          setDragHud({
            label: partName,
            detail:
              locale === 'ar'
                ? 'تم التحديد الذكي ✓'
                : locale === 'en'
                ? 'Smart Selected ✓'
                : '智能选区完成 ✓',
          });
          window.setTimeout(() => setDragHud(null), 900);
          onFinishCanvasTool();
          return;
        }
      }
      return;
    }

    // 3i. Interactive Isolated Region-Part Lasso Drawing (supports BOTH freehand drag AND click-polygon!)
    if (canvasTool === 'region-draw' && selectedLayer && selectedLayer.type === 'image') {
      const norm = canvasPtToLayerNorm(selectedLayer, pt);
      // Clicking start dot of an existing click-polygon closes it immediately
      if (regionDraftPoints && regionDraftPoints.length >= 3) {
        const firstCanvas = layerNormToCanvasPt(selectedLayer, regionDraftPoints[0]);
        if (Math.hypot(pt.x - firstCanvas.x, pt.y - firstCanvas.y) <= 13) {
          const rp = selectedLayer.regionParts ?? createDefaultRegionPartsConfig();
          const cleaned = simplifyLassoPoints(regionDraftPoints, 0.015);
          const center = computePolygonCentroid(cleaned);
          const smartMode = Math.abs(center.x - 0.5) < 0.22 ? 'pulse' : 'flap';
          const partName =
            locale === 'ar'
              ? `جزء ${rp.parts.length + 1}`
              : locale === 'en'
              ? `Part ${rp.parts.length + 1}`
              : `区域 ${rp.parts.length + 1}`;
          const newPart = createRegionPart(partName, cleaned, rp.parts.length, smartMode);
          applyOptimisticLayerPatch(selectedLayer.id, {
            regionParts: {
              ...rp,
              enabled: true,
              showGuides: true,
              parts: [...rp.parts, newPart],
              activePartId: newPart.id,
            },
          });
          setRegionDraftPoints(null);
          regionFreehandRef.current = null;
          onFinishCanvasTool();
          return;
        }
      }

      // Fresh freehand stroke starts cleanly if a previous draft loop was already waiting for confirmation
      const hasFinishedFreehand = regionDraftPoints && regionDraftPoints.length >= 6;
      const seedPts = hasFinishedFreehand ? [norm] : regionDraftPoints ? [...regionDraftPoints, norm] : [norm];
      regionFreehandRef.current = { layerId: selectedLayer.id, points: seedPts, isDragging: true };
      if (!hasFinishedFreehand) {
        setRegionDraftPoints(seedPts);
      }
      e.currentTarget.setPointerCapture(e.pointerId);
      dragRef.current = {
        mode: 'region-lasso',
        layerId: selectedLayer.id,
        layerName: selectedLayer.name,
        startCanvasPt: pt,
        origX: selectedLayer.x,
        origY: selectedLayer.y,
        origWidth: selectedLayer.width,
        origHeight: selectedLayer.height,
        origScale: selectedLayer.scale,
        origRotation: selectedLayer.rotation,
        centerX: 0,
        centerY: 0,
        hasMoved: false,
      };
      return;
    }

    // 3j. Interactive Region Pin Placement & Dragging (works in region-pin AND quick-drag in select mode!)
    if (
      selectedLayer &&
      selectedLayer.type === 'image' &&
      selectedLayer.regionParts &&
      (canvasTool === 'region-pin' || (canvasTool === 'select' && selectedLayer.regionParts.showGuides))
    ) {
      const rp = selectedLayer.regionParts;
      const activePart = rp.parts.find((p) => p.id === rp.activePartId) ?? rp.parts[0] ?? null;

      // 1) Check existing pins first (allow dragging any pin directly)
      if (activePart && !activePart.hidden) {
        for (const pin of activePart.pins) {
          const pinPt = layerNormToCanvasPt(selectedLayer, { x: pin.x, y: pin.y });
          if (Math.hypot(pt.x - pinPt.x, pt.y - pinPt.y) <= 11) {
            e.currentTarget.setPointerCapture(e.pointerId);
            dragRef.current = {
              mode: 'region-pin-move',
              layerId: selectedLayer.id,
              layerName: activePart.name,
              startCanvasPt: pt,
              origX: selectedLayer.x,
              origY: selectedLayer.y,
              origWidth: selectedLayer.width,
              origHeight: selectedLayer.height,
              origScale: selectedLayer.scale,
              origRotation: selectedLayer.rotation,
              centerX: 0,
              centerY: 0,
              hasMoved: false,
              targetId: activePart.id,
              pinId: pin.id,
            };
            return;
          }
        }

        // 2) Check pivot ring (⊕)
        const pivPt = layerNormToCanvasPt(selectedLayer, activePart.pivot);
        if (Math.hypot(pt.x - pivPt.x, pt.y - pivPt.y) <= 11) {
          e.currentTarget.setPointerCapture(e.pointerId);
          dragRef.current = {
            mode: 'region-pivot',
            layerId: selectedLayer.id,
            layerName: activePart.name,
            startCanvasPt: pt,
            origX: selectedLayer.x,
            origY: selectedLayer.y,
            origWidth: selectedLayer.width,
            origHeight: selectedLayer.height,
            origScale: selectedLayer.scale,
            origRotation: selectedLayer.rotation,
            centerX: 0,
            centerY: 0,
            hasMoved: false,
            targetId: activePart.id,
          };
          return;
        }

        // 3) Check draggable green polygon outline vertices
        for (let vi = 0; vi < activePart.points.length; vi++) {
          const vPt = layerNormToCanvasPt(selectedLayer, activePart.points[vi]);
          if (Math.hypot(pt.x - vPt.x, pt.y - vPt.y) <= 8) {
            e.currentTarget.setPointerCapture(e.pointerId);
            dragRef.current = {
              mode: 'region-vertex',
              layerId: selectedLayer.id,
              layerName: activePart.name,
              startCanvasPt: pt,
              origX: selectedLayer.x,
              origY: selectedLayer.y,
              origWidth: selectedLayer.width,
              origHeight: selectedLayer.height,
              origScale: selectedLayer.scale,
              origRotation: selectedLayer.rotation,
              centerX: 0,
              centerY: 0,
              hasMoved: false,
              targetId: activePart.id,
              vertexIndex: vi,
            };
            return;
          }
        }
      }

      // 4) Clicking empty space inside a region in 'region-pin' mode drops a new anchor or motion pin!
      if (canvasTool === 'region-pin') {
        const norm = canvasPtToLayerNorm(selectedLayer, pt);
        const hitPart = findRegionPartAtPoint(selectedLayer, norm) ?? activePart;
        if (hitPart) {
          const newPin = createRegionPin(norm, rp.activePinRole);
          const nextParts = rp.parts.map((p) =>
            p.id === hitPart.id
              ? {
                  ...p,
                  pins: [...p.pins, newPin],
                  mode: rp.activePinRole === 'motion' && p.pins.filter((x) => x.role === 'motion').length >= 1 ? p.mode : p.mode,
                }
              : p
          );
          applyOptimisticLayerPatch(selectedLayer.id, {
            regionParts: {
              ...rp,
              enabled: true,
              showGuides: true,
              activePartId: hitPart.id,
              parts: nextParts,
            },
          });
          setDragHud({
            label: hitPart.name,
            detail:
              rp.activePinRole === 'anchor'
                ? locale === 'ar'
                  ? 'نقطة تثبيت'
                  : 'Anchor Pin'
                : locale === 'ar'
                ? 'نقطة تحريك'
                : 'Motion Pin',
          });
        }
        return;
      }
    }

    // 4a. Selected Tyndall light layer origin direct drag
    if (selectedLayer && selectedLayer.type === 'light' && selectedLayer.light) {
      const lx = (selectedLayer.light.originX / 100) * canvasWidth;
      const ly = (selectedLayer.light.originY / 100) * canvasHeight;
      if (Math.hypot(pt.x - lx, pt.y - ly) < 26) {
        e.currentTarget.setPointerCapture(e.pointerId);
        dragRef.current = {
          mode: 'light',
          layerId: selectedLayer.id,
          layerName: selectedLayer.name,
          startCanvasPt: pt,
          origX: selectedLayer.light.originX,
          origY: selectedLayer.light.originY,
          origWidth: canvasWidth,
          origHeight: canvasHeight,
          origScale: 1,
          origRotation: 0,
          centerX: lx,
          centerY: ly,
          hasMoved: false,
        };
        return;
      }
    }

    // 4a-2. Selected Lightning layer endpoint handle direct drag
    if (selectedLayer && selectedLayer.type === 'lightning' && selectedLayer.lightning) {
      for (const ch of selectedLayer.lightning.channels) {
        for (const endKey of ['start', 'end'] as const) {
          const ep = ch[endKey];
          if (Math.hypot(pt.x - ep.x, pt.y - ep.y) <= 14) {
            e.currentTarget.setPointerCapture(e.pointerId);
            dragRef.current = {
              mode: 'lightning-end',
              layerId: selectedLayer.id,
              layerName: ch.name,
              startCanvasPt: pt,
              origX: ep.x,
              origY: ep.y,
              origWidth: canvasWidth,
              origHeight: canvasHeight,
              origScale: 1,
              origRotation: 0,
              centerX: ep.x,
              centerY: ep.y,
              hasMoved: false,
              targetId: ch.id,
              endpoint: endKey,
            };
            return;
          }
        }
      }
    }

    // 4b. Selected image/sequence layer handles & body drag
    if (selectedLayer && (selectedLayer.type === 'image' || selectedLayer.type === 'sequence')) {
      const geom = getLayerTransformGeometry(selectedLayer);

      if (showOverlayBox && Math.hypot(pt.x - geom.rotHandle.x, pt.y - geom.rotHandle.y) < 12) {
        e.currentTarget.setPointerCapture(e.pointerId);
        dragRef.current = {
          mode: 'rotate',
          layerId: selectedLayer.id,
          layerName: selectedLayer.name,
          startCanvasPt: pt,
          origX: selectedLayer.x,
          origY: selectedLayer.y,
          origWidth: selectedLayer.width,
          origHeight: selectedLayer.height,
          origScale: selectedLayer.scale,
          origRotation: selectedLayer.rotation,
          centerX: geom.pivot.x,
          centerY: geom.pivot.y,
          hasMoved: false,
        };
        return;
      }

      if (showOverlayBox) {
        // Edge midpoint handles: independent width (left/right) and height (top/bottom) resize
        const [tl, tr, br, bl] = geom.corners;
        const edgeMidpoints: Array<{ edge: 'top' | 'right' | 'bottom' | 'left'; pt: Point2D }> = [
          { edge: 'top', pt: { x: (tl.x + tr.x) / 2, y: (tl.y + tr.y) / 2 } },
          { edge: 'right', pt: { x: (tr.x + br.x) / 2, y: (tr.y + br.y) / 2 } },
          { edge: 'bottom', pt: { x: (br.x + bl.x) / 2, y: (br.y + bl.y) / 2 } },
          { edge: 'left', pt: { x: (bl.x + tl.x) / 2, y: (bl.y + tl.y) / 2 } },
        ];
        const hitEdge = edgeMidpoints.find((m) => Math.hypot(pt.x - m.pt.x, pt.y - m.pt.y) < 10);
        if (hitEdge) {
          e.currentTarget.setPointerCapture(e.pointerId);
          dragRef.current = {
            mode: 'resize-edge',
            edge: hitEdge.edge,
            layerId: selectedLayer.id,
            layerName: selectedLayer.name,
            startCanvasPt: pt,
            origX: selectedLayer.x,
            origY: selectedLayer.y,
            origWidth: selectedLayer.width,
            origHeight: selectedLayer.height,
            origScale: selectedLayer.scale,
            origRotation: selectedLayer.rotation,
            origAnchorX: selectedLayer.anchorX,
            origAnchorY: selectedLayer.anchorY,
            centerX: geom.pivot.x,
            centerY: geom.pivot.y,
            hasMoved: false,
          };
          return;
        }
      }

      if (showOverlayBox && geom.corners.some((c) => Math.hypot(pt.x - c.x, pt.y - c.y) < 9)) {
        e.currentTarget.setPointerCapture(e.pointerId);
        dragRef.current = {
          mode: 'scale',
          layerId: selectedLayer.id,
          layerName: selectedLayer.name,
          startCanvasPt: pt,
          origX: selectedLayer.x,
          origY: selectedLayer.y,
          origWidth: selectedLayer.width,
          origHeight: selectedLayer.height,
          origScale: selectedLayer.scale,
          origRotation: selectedLayer.rotation,
          centerX: geom.pivot.x,
          centerY: geom.pivot.y,
          hasMoved: false,
        };
        return;
      }

      // If pointer lands inside the currently selected layer, lock drag strictly onto this layer!
      if (hitTestLayerPoint(selectedLayer, pt, 4)) {
        setShowOverlayBox(true);
        e.currentTarget.setPointerCapture(e.pointerId);
        dragRef.current = {
          mode: 'move',
          layerId: selectedLayer.id,
          layerName: selectedLayer.name,
          startCanvasPt: pt,
          origX: selectedLayer.x,
          origY: selectedLayer.y,
          origWidth: selectedLayer.width,
          origHeight: selectedLayer.height,
          origScale: selectedLayer.scale,
          origRotation: selectedLayer.rotation,
          centerX: geom.pivot.x,
          centerY: geom.pivot.y,
          hasMoved: false,
        };
        return;
      }
    }

    // 5. Pointer is outside the currently selected layer -> hit-test topmost visible image/sequence layer
    const hit = layers.find(
      (l) =>
        l.visible &&
        (l.type === 'image' || l.type === 'sequence') &&
        hitTestLayerPoint(l, pt)
    );

    if (hit) {
      const geom = getLayerTransformGeometry(hit);
      onSelectLayer(hit.id);
      setShowOverlayBox(true);
      e.currentTarget.setPointerCapture(e.pointerId);
      dragRef.current = {
        mode: 'move',
        layerId: hit.id,
        layerName: hit.name,
        startCanvasPt: pt,
        origX: hit.x,
        origY: hit.y,
        origWidth: hit.width,
        origHeight: hit.height,
        origScale: hit.scale,
        origRotation: hit.rotation,
        centerX: geom.pivot.x,
        centerY: geom.pivot.y,
        hasMoved: false,
      };
    } else {
      setShowOverlayBox(false);
    }
  };

  // Double-click: in skeleton-draw mode, double-clicking a joint immediately creates a new branch from it!
  // Otherwise cycles overlapping layers cleanly.
  const handleDoubleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const pt = toCanvasCoords(e);
    if (
      (canvasTool === 'skeleton-draw' || canvasTool === 'skeleton-branch') &&
      selectedLayerId
    ) {
      const sel = layers.find((l) => l.id === selectedLayerId && l.type === 'image');
      if (sel?.skeleton) {
        for (const j of sel.skeleton.joints) {
          const jPt = layerNormToCanvasPt(sel, { x: j.x, y: j.y });
          if (Math.hypot(pt.x - jPt.x, pt.y - jPt.y) <= 14) {
            // Add a branch joint offset slightly below/right from clicked joint so user sees branch immediately
            onAddSkeletonJoint(
              { x: Math.min(0.95, j.x + 0.08), y: Math.min(0.95, j.y + 0.14) },
              j.id
            );
            return;
          }
        }
      }
      return;
    }
    if (isDrawingPath || isPickingAnchor || isPickingLight || canvasTool !== 'select') return;
    const hits = layers.filter(
      (l) => l.visible && (l.type === 'image' || l.type === 'sequence') && hitTestLayerPoint(l, pt)
    );
    if (hits.length === 0) return;
    const curIdx = hits.findIndex((l) => l.id === selectedLayerId);
    const nextLayer = curIdx === -1 ? hits[0] : hits[(curIdx + 1) % hits.length];
    onSelectLayer(nextLayer.id);
    setShowOverlayBox(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = toCanvasCoords(e);
    const drag = dragRef.current;
    if (!drag) {
      if (
        canvasTool === 'select' &&
        !isDrawingPath &&
        !isPickingAnchor &&
        !isPickingLight &&
        showOverlayBox &&
        selectedLayerId
      ) {
        const sel = stateRef.current.layers.find(
          (l) => l.id === selectedLayerId && l.visible && (l.type === 'image' || l.type === 'sequence')
        );
        if (sel) {
          const g = getLayerTransformGeometry(sel);
          const [tl, tr, br, bl] = g.corners;
          const mids: Array<{ edge: 'top' | 'right' | 'bottom' | 'left'; pt: Point2D }> = [
            { edge: 'top', pt: { x: (tl.x + tr.x) / 2, y: (tl.y + tr.y) / 2 } },
            { edge: 'right', pt: { x: (tr.x + br.x) / 2, y: (tr.y + br.y) / 2 } },
            { edge: 'bottom', pt: { x: (br.x + bl.x) / 2, y: (br.y + bl.y) / 2 } },
            { edge: 'left', pt: { x: (bl.x + tl.x) / 2, y: (bl.y + tl.y) / 2 } },
          ];
          const hitM = mids.find((m) => Math.hypot(pt.x - m.pt.x, pt.y - m.pt.y) < 10);
          if (hitM) {
            const normRot = ((sel.rotation % 180) + 180) % 180;
            const isVerticalEdge = hitM.edge === 'left' || hitM.edge === 'right';
            const rotatedNear90 = normRot > 45 && normRot < 135;
            const useNS = isVerticalEdge ? rotatedNear90 : !rotatedNear90;
            setHoverCursor(useNS ? 'ns-resize' : 'ew-resize');
          } else if (g.corners.some((c) => Math.hypot(pt.x - c.x, pt.y - c.y) < 9)) {
            setHoverCursor('nwse-resize');
          } else if (Math.hypot(pt.x - g.rotHandle.x, pt.y - g.rotHandle.y) < 10) {
            setHoverCursor('grab');
          } else if (hoverCursor) {
            setHoverCursor(null);
          }
        } else if (hoverCursor) {
          setHoverCursor(null);
        }
      } else if (hoverCursor) {
        setHoverCursor(null);
      }
      return;
    }

    if (drag.mode === 'bone-joint' && drag.targetId) {
      const currentLayer = stateRef.current.layers.find((l) => l.id === drag.layerId);
      if (currentLayer?.skeleton) {
        const norm = canvasPtToLayerNorm(currentLayer, pt);
        const nextJoints = currentLayer.skeleton.joints.map((j) =>
          j.id === drag.targetId ? { ...j, x: norm.x, y: norm.y } : j
        );
        const nextBranches = currentLayer.skeleton.branches.map((b) =>
          b.customWeightEdited
            ? b
            : { ...b, weightPolygon: computeDefaultBranchWeightPolygon(b.id, nextJoints) }
        );
        drag.hasMoved = true;
        applyOptimisticLayerPatch(drag.layerId, {
          skeleton: { ...currentLayer.skeleton, joints: nextJoints, branches: nextBranches },
        });
        setDragHud({
          label: drag.layerName,
          detail: `${Math.round(norm.x * 100)}% , ${Math.round(norm.y * 100)}%`,
        });
      }
      return;
    }

    if (drag.mode === 'weight-vertex' && drag.targetId && drag.vertexIndex !== undefined) {
      const currentLayer = stateRef.current.layers.find((l) => l.id === drag.layerId);
      if (currentLayer?.skeleton) {
        const norm = canvasPtToLayerNorm(currentLayer, pt);
        const nextBranches = currentLayer.skeleton.branches.map((b) => {
          if (b.id !== drag.targetId) return b;
          const nextPoly = b.weightPolygon.map((v, idx) =>
            idx === drag.vertexIndex ? norm : v
          );
          return { ...b, weightPolygon: nextPoly, customWeightEdited: true };
        });
        drag.hasMoved = true;
        applyOptimisticLayerPatch(drag.layerId, {
          skeleton: { ...currentLayer.skeleton, branches: nextBranches },
        });
        setDragHud({
          label: drag.layerName,
          detail: `${Math.round(norm.x * 100)}% , ${Math.round(norm.y * 100)}%`,
        });
      }
      return;
    }

    if (drag.mode === 'hair-mask-vertex' && drag.vertexIndex !== undefined) {
      const currentLayer = stateRef.current.layers.find((l) => l.id === drag.layerId);
      const hair = currentLayer?.displacement.hairFlow;
      if (currentLayer && hair) {
        const norm = canvasPtToLayerNorm(currentLayer, pt);
        const nextMask = hair.staticMaskPoints.map((v, idx) =>
          idx === drag.vertexIndex ? norm : v
        );
        drag.hasMoved = true;
        applyOptimisticLayerPatch(drag.layerId, {
          displacement: {
            ...currentLayer.displacement,
            hairFlow: { ...hair, staticMaskPoints: nextMask },
          },
        });
      }
      return;
    }

    if (drag.mode === 'flame-path-node' && drag.targetId && drag.vertexIndex !== undefined) {
      const currentLayer = stateRef.current.layers.find((l) => l.id === drag.layerId);
      const flame = currentLayer?.other?.flame;
      if (currentLayer && currentLayer.other && flame) {
        const norm = canvasPtToLayerNorm(currentLayer, pt);
        const nextPaths = flame.paths.map((p) => {
          if (p.id !== drag.targetId) return p;
          const nextPts = p.points.map((v, idx) => (idx === drag.vertexIndex ? norm : v));
          return { ...p, points: nextPts };
        });
        drag.hasMoved = true;
        applyOptimisticLayerPatch(drag.layerId, {
          other: {
            ...currentLayer.other,
            flame: { ...flame, paths: nextPaths },
          },
        });
        setDragHud({
          label: drag.layerName,
          detail: `${Math.round(norm.x * 100)}% , ${Math.round(norm.y * 100)}%`,
        });
      }
      return;
    }

    if (drag.mode === 'region-lasso') {
      const currentLayer = stateRef.current.layers.find((l) => l.id === drag.layerId);
      const fh = regionFreehandRef.current;
      if (currentLayer && fh) {
        const norm = canvasPtToLayerNorm(currentLayer, pt);
        const last = fh.points[fh.points.length - 1];
        if (!last || Math.hypot(norm.x - last.x, norm.y - last.y) >= 0.012) {
          drag.hasMoved = true;
          // Push directly into ref without React setState for zero-lag 60fps drawing!
          fh.points.push(norm);
        }
      }
      return;
    }

    if (drag.mode === 'region-pin-move' && drag.targetId && drag.pinId) {
      const currentLayer = stateRef.current.layers.find((l) => l.id === drag.layerId);
      const rp = currentLayer?.regionParts;
      if (currentLayer && rp) {
        const norm = canvasPtToLayerNorm(currentLayer, pt);
        drag.hasMoved = true;
        applyOptimisticLayerPatch(drag.layerId, {
          regionParts: {
            ...rp,
            parts: rp.parts.map((p) =>
              p.id === drag.targetId
                ? {
                    ...p,
                    pins: p.pins.map((pin) =>
                      pin.id === drag.pinId ? { ...pin, x: norm.x, y: norm.y } : pin
                    ),
                  }
                : p
            ),
          },
        });
        setDragHud({
          label: drag.layerName,
          detail: `${Math.round(norm.x * 100)}% , ${Math.round(norm.y * 100)}%`,
        });
      }
      return;
    }

    if (drag.mode === 'region-pivot' && drag.targetId) {
      const currentLayer = stateRef.current.layers.find((l) => l.id === drag.layerId);
      const rp = currentLayer?.regionParts;
      if (currentLayer && rp) {
        const norm = canvasPtToLayerNorm(currentLayer, pt);
        drag.hasMoved = true;
        applyOptimisticLayerPatch(drag.layerId, {
          regionParts: {
            ...rp,
            parts: rp.parts.map((p) =>
              p.id === drag.targetId ? { ...p, pivot: norm } : p
            ),
          },
        });
        setDragHud({
          label: drag.layerName,
          detail: `⊕ ${Math.round(norm.x * 100)}% , ${Math.round(norm.y * 100)}%`,
        });
      }
      return;
    }

    if (drag.mode === 'region-vertex' && drag.targetId && drag.vertexIndex !== undefined) {
      const currentLayer = stateRef.current.layers.find((l) => l.id === drag.layerId);
      const rp = currentLayer?.regionParts;
      if (currentLayer && rp) {
        const norm = canvasPtToLayerNorm(currentLayer, pt);
        drag.hasMoved = true;
        applyOptimisticLayerPatch(drag.layerId, {
          regionParts: {
            ...rp,
            parts: rp.parts.map((p) =>
              p.id === drag.targetId
                ? {
                    ...p,
                    points: p.points.map((v, idx) => (idx === drag.vertexIndex ? norm : v)),
                  }
                : p
            ),
          },
        });
        setDragHud({
          label: drag.layerName,
          detail: `${Math.round(norm.x * 100)}% , ${Math.round(norm.y * 100)}%`,
        });
      }
      return;
    }

    if (drag.mode === 'lightning-end' && drag.targetId && drag.endpoint) {
      const currentLayer = stateRef.current.layers.find((l) => l.id === drag.layerId);
      if (currentLayer?.lightning) {
        const snapped = { x: Math.round(pt.x), y: Math.round(pt.y) };
        const nextChannels = currentLayer.lightning.channels.map((ch) =>
          ch.id === drag.targetId ? { ...ch, [drag.endpoint!]: snapped } : ch
        );
        drag.hasMoved = true;
        applyOptimisticLayerPatch(drag.layerId, {
          lightning: {
            ...currentLayer.lightning,
            activeChannelId: drag.targetId,
            channels: nextChannels,
          },
        });
        setDragHud({ label: drag.layerName, detail: `X: ${snapped.x}  Y: ${snapped.y}` });
      }
      return;
    }

    if (drag.mode === 'move') {
      const dx = pt.x - drag.startCanvasPt.x;
      const dy = pt.y - drag.startCanvasPt.y;

      // 2px deadzone prevents accidental 1px drift when simply clicking a layer to select it
      if (!drag.hasMoved && Math.hypot(dx, dy) < 2) return;
      drag.hasMoved = true;

      let nextX = Math.round(drag.origX + dx);
      let nextY = Math.round(drag.origY + dy);

      // Soft 4px magnetic center-snap (hold Alt to bypass)
      let vCenter = false;
      let hCenter = false;
      if (!e.altKey) {
        const snapCenterX = Math.round((canvasWidth - drag.origWidth) / 2);
        const snapCenterY = Math.round((canvasHeight - drag.origHeight) / 2);
        if (Math.abs(nextX - snapCenterX) <= 4) {
          nextX = snapCenterX;
          vCenter = true;
        }
        if (Math.abs(nextY - snapCenterY) <= 4) {
          nextY = snapCenterY;
          hCenter = true;
        }
      }
      snapGuidesRef.current = vCenter || hCenter ? { vCenter, hCenter } : null;

      applyOptimisticLayerPatch(drag.layerId, { x: nextX, y: nextY });
      setDragHud({ label: drag.layerName, detail: `X: ${nextX}  Y: ${nextY}` });
    } else if (drag.mode === 'light') {
      const ox = Number(Math.max(0, Math.min(100, (pt.x / canvasWidth) * 100)).toFixed(1));
      const oy = Number(Math.max(0, Math.min(100, (pt.y / canvasHeight) * 100)).toFixed(1));
      const currentLayer = stateRef.current.layers.find((l) => l.id === drag.layerId);
      if (currentLayer?.light) {
        drag.hasMoved = true;
        applyOptimisticLayerPatch(drag.layerId, {
          light: { ...currentLayer.light, originX: ox, originY: oy },
        });
        setDragHud({ label: drag.layerName, detail: `${ox}% , ${oy}%` });
      }
    } else if (drag.mode === 'scale') {
      const startDist = Math.max(12, Math.hypot(drag.startCanvasPt.x - drag.centerX, drag.startCanvasPt.y - drag.centerY));
      const curDist = Math.max(12, Math.hypot(pt.x - drag.centerX, pt.y - drag.centerY));
      const nextScale = Number(Math.max(0.2, Math.min(3.0, drag.origScale * (curDist / startDist))).toFixed(2));
      drag.hasMoved = true;
      applyOptimisticLayerPatch(drag.layerId, { scale: nextScale });
      setDragHud({ label: drag.layerName, detail: `${Math.round(nextScale * 100)}%` });
    } else if (drag.mode === 'resize-edge' && drag.edge) {
      const safeScale = Math.max(0.05, drag.origScale);
      const rad = (drag.origRotation * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      const dxWorld = pt.x - drag.startCanvasPt.x;
      const dyWorld = pt.y - drag.startCanvasPt.y;
      const localDx = (dxWorld * cos + dyWorld * sin) / safeScale;
      const localDy = (-dxWorld * sin + dyWorld * cos) / safeScale;
      const axFrac = (drag.origAnchorX ?? 50) / 100;
      const ayFrac = (drag.origAnchorY ?? 50) / 100;
      const oldPivotX = drag.origX + axFrac * drag.origWidth;
      const oldPivotY = drag.origY + ayFrac * drag.origHeight;
      const symmetric = e.altKey;

      let nextW = drag.origWidth;
      let nextH = drag.origHeight;
      let localShiftX = 0;
      let localShiftY = 0;
      const minSize = 8;
      const maxSize = 2400;

      if (drag.edge === 'right') {
        const dW = symmetric ? localDx * 2 : localDx;
        nextW = Math.max(minSize, Math.min(maxSize, Math.round(drag.origWidth + dW)));
        if (!symmetric) localShiftX = (nextW - drag.origWidth) * axFrac;
      } else if (drag.edge === 'left') {
        const dW = symmetric ? -localDx * 2 : -localDx;
        nextW = Math.max(minSize, Math.min(maxSize, Math.round(drag.origWidth + dW)));
        if (!symmetric) localShiftX = -(nextW - drag.origWidth) * (1 - axFrac);
      } else if (drag.edge === 'bottom') {
        const dH = symmetric ? localDy * 2 : localDy;
        nextH = Math.max(minSize, Math.min(maxSize, Math.round(drag.origHeight + dH)));
        if (!symmetric) localShiftY = (nextH - drag.origHeight) * ayFrac;
      } else if (drag.edge === 'top') {
        const dH = symmetric ? -localDy * 2 : -localDy;
        nextH = Math.max(minSize, Math.min(maxSize, Math.round(drag.origHeight + dH)));
        if (!symmetric) localShiftY = -(nextH - drag.origHeight) * (1 - ayFrac);
      }

      const worldShiftX = (localShiftX * cos - localShiftY * sin) * safeScale;
      const worldShiftY = (localShiftX * sin + localShiftY * cos) * safeScale;
      const newPivotX = oldPivotX + worldShiftX;
      const newPivotY = oldPivotY + worldShiftY;
      const nextX = Math.round((newPivotX - axFrac * nextW) * 10) / 10;
      const nextY = Math.round((newPivotY - ayFrac * nextH) * 10) / 10;

      drag.hasMoved = true;
      applyOptimisticLayerPatch(drag.layerId, {
        width: nextW,
        height: nextH,
        x: nextX,
        y: nextY,
      });
      setDragHud({
        label: drag.layerName,
        detail: `${Math.round(nextW)} × ${Math.round(nextH)} PX`,
      });
    } else if (drag.mode === 'rotate') {
      const startA = Math.atan2(drag.startCanvasPt.y - drag.centerY, drag.startCanvasPt.x - drag.centerX);
      const curA = Math.atan2(pt.y - drag.centerY, pt.x - drag.centerX);
      const deltaDeg = ((curA - startA) * 180) / Math.PI;
      const nextRot = Math.round(drag.origRotation + deltaDeg);
      drag.hasMoved = true;
      applyOptimisticLayerPatch(drag.layerId, { rotation: nextRot });
      setDragHud({ label: drag.layerName, detail: `${nextRot}°` });
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    // Smooth freehand lasso stroke on pointerup and KEEP it on canvas waiting for user confirmation!
    const finishedDrag = dragRef.current;
    if (finishedDrag?.mode === 'region-lasso' && regionFreehandRef.current) {
      const fh = regionFreehandRef.current;
      regionFreehandRef.current = null;
      if (finishedDrag.hasMoved && fh.points.length >= 6) {
        const simplified = simplifyLassoPoints(fh.points, 0.016);
        const cleaned = smoothPolygonChaikin(simplified, 1);
        if (cleaned.length >= 3) {
          setRegionDraftPoints(cleaned);
        }
      }
    }

    dragRef.current = null;
    snapGuidesRef.current = null;
    setDragHud(null);
  };

  const stageBgClass =
    bgMode === 'checker'
      ? 'checkerboard-bg'
      : bgMode === 'white'
      ? 'bg-white'
      : 'bg-black';

  return (
    <main className="flex-1 min-w-0 bg-[#0b0c10] flex flex-col h-full relative overflow-hidden">
      {/* Stage Top Info & Config Bar */}
      <div className="min-h-12 shrink-0 px-3 py-1.5 border-b border-[#1c1f29] bg-[#0e1015] flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0 text-[11.5px]">
          <div className="flex items-center gap-1 min-w-0">
            <span className="text-slate-400 whitespace-nowrap">{t.canvasName}:</span>
            <input
              type="text"
              aria-label={t.canvasName}
              value={canvasName}
              onChange={(e) => onCanvasNameChange(e.target.value)}
              className="w-16 bg-transparent text-slate-100 font-medium border-b border-transparent hover:border-[#34384a] focus:border-blue-500 focus:outline-none truncate"
            />
          </div>
          <span className="text-slate-500 font-mono tabular-nums whitespace-nowrap">
            {t.layerCount}: <strong className="text-slate-300 font-medium">{layers.length}</strong>
          </span>
          {/* Professional Interactive Project Canvas Size Picker */}
          <div className="relative" ref={sizePopoverRef}>
            <button
              type="button"
              onClick={() => setShowSizePopover((v) => !v)}
              data-testid="project-size-trigger"
              title={t.projectSizeTitle}
              className={`h-6.5 px-2 rounded-md border flex items-center gap-1.5 font-mono tabular-nums text-[11.5px] cursor-pointer transition-colors whitespace-nowrap ${
                showSizePopover
                  ? 'bg-[#1f2438] border-indigo-500 text-white'
                  : 'bg-[#161923] border-[#282d3f] hover:border-indigo-500/60 text-slate-200'
              }`}
            >
              <Scaling className="w-3 h-3 text-indigo-400 shrink-0" aria-hidden="true" />
              <span className="text-[11px] font-sans text-slate-400">{t.canvasSize}:</span>
              <strong className="text-indigo-200 font-semibold">
                {canvasWidth}×{canvasHeight}
              </strong>
              <ChevronDown className="w-3 h-3 text-slate-400" aria-hidden="true" />
            </button>

            {showSizePopover && (
              <div
                data-testid="project-size-popover"
                className="absolute left-0 top-8 z-50 w-[296px] rounded-xl bg-[#151822] border border-[#2d3348] shadow-[0_20px_50px_rgba(0,0,0,0.7)] p-3.5 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-semibold text-slate-100 flex items-center gap-1.5">
                    <Scaling className="w-3.5 h-3.5 text-indigo-400" />
                    <span>{t.projectSizeTitle}</span>
                  </span>
                  <span className="text-[10px] font-mono text-slate-500">100 – 2000 PX</span>
                </div>

                {onImportImageExactSize && (
                  <label
                    title={t.importExactSizeHint}
                    data-testid="popover-import-exact-size-btn"
                    className="w-full h-8 px-2.5 rounded-md bg-[#7c5cff]/18 hover:bg-[#7c5cff]/32 border border-[#7c5cff]/55 text-[11.5px] font-semibold text-white flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <ImagePlus className="w-3.5 h-3.5 text-[#a855f7] shrink-0" aria-hidden="true" />
                    <span className="truncate">{t.importExactSize}</span>
                    <input
                      type="file"
                      accept="image/*,.svga"
                      multiple
                      className="hidden"
                      onChange={(e) => {
                        if (e.target.files && e.target.files.length > 0) {
                          onImportImageExactSize(e.target.files);
                          e.target.value = '';
                          setShowSizePopover(false);
                        }
                      }}
                    />
                  </label>
                )}

                {/* Custom W × H Inputs + Lock + Swap */}
                <div className="flex items-end gap-1.5">
                  <div className="flex-1 space-y-1">
                    <label className="text-[10.5px] text-slate-400 block">{t.widthLabel}</label>
                    <input
                      type="number"
                      min={100}
                      max={2000}
                      step={10}
                      data-testid="project-width-input"
                      value={draftW}
                      onChange={(e) => {
                        const nextW = Math.max(100, Math.min(2000, Number(e.target.value) || 100));
                        setDraftW(nextW);
                        if (lockAspect && canvasWidth > 0) {
                          setDraftH(Math.max(100, Math.min(2000, Math.round((nextW * canvasHeight) / canvasWidth))));
                        }
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') applyDraftSize(draftW, draftH);
                      }}
                      className="w-full h-8 px-2 rounded-md bg-[#0f1119] border border-[#2b3044] text-slate-100 font-mono text-[12px] focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setLockAspect((v) => !v)}
                    title="Lock aspect ratio"
                    className={`h-8 w-8 rounded-md border flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                      lockAspect
                        ? 'bg-indigo-600/25 border-indigo-500 text-indigo-300'
                        : 'bg-[#1b1f2d] border-[#2b3044] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {lockAspect ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                  </button>
                  <div className="flex-1 space-y-1">
                    <label className="text-[10.5px] text-slate-400 block">{t.heightLabel}</label>
                    <input
                      type="number"
                      min={100}
                      max={2000}
                      step={10}
                      data-testid="project-height-input"
                      value={draftH}
                      onChange={(e) => {
                        const nextH = Math.max(100, Math.min(2000, Number(e.target.value) || 100));
                        setDraftH(nextH);
                        if (lockAspect && canvasHeight > 0) {
                          setDraftW(Math.max(100, Math.min(2000, Math.round((nextH * canvasWidth) / canvasHeight))));
                        }
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') applyDraftSize(draftW, draftH);
                      }}
                      className="w-full h-8 px-2 rounded-md bg-[#0f1119] border border-[#2b3044] text-slate-100 font-mono text-[12px] focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setDraftW(draftH);
                      setDraftH(draftW);
                    }}
                    title={t.swapSize}
                    className="h-8 w-8 rounded-md bg-[#1b1f2d] hover:bg-[#262b3d] border border-[#2b3044] text-slate-300 flex items-center justify-center shrink-0 cursor-pointer"
                  >
                    <ArrowLeftRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Curated Pro SVGA Presets Grid */}
                <div className="grid grid-cols-2 gap-1.5">
                  {CANVAS_SIZE_PRESETS.map((p) => {
                    const isCurrent = canvasWidth === p.w && canvasHeight === p.h;
                    const label =
                      locale === 'ar' ? p.labelAr : locale === 'en' ? p.labelEn : p.labelZh;
                    return (
                      <button
                        key={`${p.w}x${p.h}`}
                        type="button"
                        onClick={() => {
                          setDraftW(p.w);
                          setDraftH(p.h);
                          applyDraftSize(p.w, p.h);
                        }}
                        className={`px-2 py-1.5 rounded-md border text-left transition-colors cursor-pointer ${
                          isCurrent
                            ? 'bg-indigo-600/20 border-indigo-500 text-white'
                            : 'bg-[#1a1d28] border-[#262b3d] hover:border-[#3c4460] text-slate-300'
                        }`}
                      >
                        <div className="text-[11px] font-medium truncate">{label}</div>
                        <div className="text-[10px] font-mono text-indigo-300/90">
                          {p.w} × {p.h}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Proportional Layer Scaling Toggle */}
                <label className="flex items-center gap-2 text-[11px] text-slate-300 cursor-pointer select-none pt-1 border-t border-[#232738]">
                  <input
                    type="checkbox"
                    checked={scaleLayers}
                    onChange={(e) => setScaleLayers(e.target.checked)}
                    className="accent-indigo-500 rounded cursor-pointer"
                  />
                  <span>{t.scaleLayersWithSize}</span>
                </label>

                <button
                  type="button"
                  data-testid="project-size-apply-btn"
                  onClick={() => applyDraftSize(draftW, draftH)}
                  className="w-full h-8 rounded-md bg-indigo-600 hover:bg-indigo-500 text-white text-[11.5px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{t.applySize}</span>
                </button>
              </div>
            )}
          </div>

          {/* Professional Project Duration Control (Seconds) */}
          <div
            className="flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#161923] border border-[#282d3f] shrink-0"
            title={`${t.durationLabel} (0.1s – 15s)`}
          >
            <Clock className="w-3 h-3 text-indigo-400 shrink-0" aria-hidden="true" />
            <span className="text-[11px] text-slate-400 whitespace-nowrap">{t.durationLabel}:</span>
            <button
              type="button"
              aria-label="Decrease duration"
              onClick={() => onDurationChange(Math.max(0.1, Number((durationSec - 0.5).toFixed(2))))}
              className="w-4.5 h-4.5 rounded bg-[#222636] hover:bg-[#2f354a] text-slate-200 text-[11px] font-mono flex items-center justify-center cursor-pointer"
            >
              -
            </button>
            <input
              type="number"
              aria-label="Project duration in seconds"
              data-testid="project-duration-input"
              min={0.1}
              max={15}
              step={0.1}
              value={durationSec}
              onChange={(e) => {
                const parsed = parseFloat(e.target.value);
                if (!Number.isNaN(parsed)) {
                  onDurationChange(Math.max(0.1, Math.min(15, Number(parsed.toFixed(2)))));
                }
              }}
              className="w-12 bg-transparent text-center font-mono tabular-nums text-[11.5px] font-semibold text-indigo-200 focus:outline-none"
            />
            <span className="text-[11px] font-mono text-slate-400">s</span>
            <button
              type="button"
              aria-label="Increase duration"
              onClick={() => onDurationChange(Math.min(15, Number((durationSec + 0.5).toFixed(2))))}
              className="w-4.5 h-4.5 rounded bg-[#222636] hover:bg-[#2f354a] text-slate-200 text-[11px] font-mono flex items-center justify-center cursor-pointer"
            >
              +
            </button>
            {sourceFps ? (
              <span className="ml-1 pl-1.5 border-l border-[#282d3f] text-[10.5px] font-mono tabular-nums text-emerald-300/90 whitespace-nowrap">
                {sourceFps} FPS · {sourceFrameCount ?? Math.max(1, Math.round(sourceFps * durationSec))}F
              </span>
            ) : null}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onSaveConfig}
            className="h-7 px-2.5 rounded-md bg-[#254073] hover:bg-[#2d4d8a] text-[11px] font-medium text-blue-100 flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap"
          >
            <Save className="w-3 h-3" aria-hidden="true" />
            <span>{t.saveConfig}</span>
          </button>
          <button
            type="button"
            onClick={onReuseConfig}
            className="h-7 px-3 rounded-md bg-[#1d202b] hover:bg-[#272b3a] border border-[#2d3142] text-[11.5px] font-medium text-slate-200 flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
          >
            <FolderOpen className="w-3 h-3" aria-hidden="true" />
            <span>{t.reuseConfig}</span>
          </button>
          <button
            type="button"
            onClick={onClearConfig}
            className="h-7 px-3 rounded-md bg-[#1d202b] hover:bg-[#2b2229] border border-[#2d3142] text-[11.5px] font-medium text-slate-300 hover:text-red-200 flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
          >
            <Eraser className="w-3 h-3" aria-hidden="true" />
            <span>{t.clearConfig}</span>
          </button>
        </div>
      </div>

      {/* Center Canvas Stage */}
      <div className="flex-1 flex flex-col items-center justify-center p-6 relative overflow-auto">
        <div
          style={{
            width: Math.round(canvasWidth * baseFitScale * zoom),
            height: Math.round(canvasHeight * baseFitScale * zoom),
          }}
          className={`relative rounded-sm border border-[#232633] shadow-[0_24px_64px_rgba(0,0,0,0.75)] transition-colors duration-200 overflow-hidden ${stageBgClass}`}
        >
          <canvas
            ref={canvasRef}
            data-testid="svga-stage-canvas"
            data-playing={isPlaying ? 'true' : 'false'}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onDoubleClick={handleDoubleClick}
            onContextMenu={(e) => {
              if (canvasTool === 'skeleton-draw' && onSetCanvasTool) {
                e.preventDefault();
                onSetCanvasTool('skeleton-new-chain');
              }
            }}
            style={hoverCursor ? { cursor: hoverCursor } : undefined}
            className={`w-full h-full block touch-none ${
              isDrawingPath || isPickingLight || isPickingAnchor || canvasTool !== 'select'
                ? 'cursor-crosshair'
                : 'cursor-move'
            }`}
          />
          {dragHud && (
            <div
              data-testid="canvas-drag-hud"
              className="pointer-events-none absolute top-2 left-2 z-20 px-2.5 py-1 rounded-md bg-[#111420]/90 border border-blue-500/50 text-[11px] font-mono tabular-nums text-blue-100 shadow-lg flex items-center gap-2 backdrop-blur-sm"
            >
              <span className="font-sans font-medium text-slate-200 max-w-[110px] truncate">{dragHud.label}</span>
              <span className="text-blue-300">{dragHud.detail}</span>
            </div>
          )}
        </div>

        {/* Interactive Mode Guidance Banner */}
        {(isDrawingPath || isPickingLight || isPickingAnchor || canvasTool !== 'select') && (
          <div className="mt-3 px-4 py-1.5 rounded-md bg-[#181a24] border border-indigo-500/40 text-[11.5px] text-slate-200 flex items-center gap-3 shadow-lg">
            <span>
              {isDrawingPath
                ? locale === 'ar'
                  ? 'رسم المسار: انقر لإضافة نقاط المسار؛ اضغط Enter للإنهاء أو Esc للإلغاء.'
                  : '绘制模式：点击添加、拖拽拖动路径控制点；按 Enter 完成，按 Esc 取消。'
                : isPickingLight
                ? locale === 'ar'
                  ? 'انقر في أي مكان على اللوحة لوضع مصدر الضوء؛ اضغط Esc للإلغاء.'
                  : '在画布中点击一个位置放置光源；按 Esc 取消。'
                : isPickingAnchor
                ? locale === 'ar'
                  ? 'انقر لتحديد نقطة الارتكاز للطبقة الحالية؛ اضغط Esc للإلغاء.'
                  : '在画布中点击设置当前图层的旋转与缩放锚点；按 Esc 取消。'
                : canvasTool === 'skeleton-draw'
                ? locale === 'ar'
                  ? 'رسم العظام: انقر لإضافة نقاط السلسلة الحالية — أو اضغط بزر الماوس الأيمن (أو «سلسلة منفصلة») للبدء بجانب منفصل جديد!'
                  : '绘制骨骼：点击继续当前链；右键或点击「独立新链」可在另一侧新建互不相连的骨骼链。'
                : canvasTool === 'skeleton-new-chain'
                ? locale === 'ar'
                  ? 'سلسلة منفصلة جديدة: انقر الآن في الجانب الآخر (مثلاً الجهة الثانية) لبدء نقاط حركة منفصلة بدون ربطها بالجهة الأولى!'
                  : '独立新链：点击另一侧放置全新根节点（不与上一侧相连），随后继续点击延伸该侧骨骼。'
                : canvasTool === 'skeleton-branch'
                ? locale === 'ar'
                  ? 'إضافة فرع: انقر على مفصل موجود لاختيار نقطة التفرع ثم انقر لإضافة عظام الفرع.'
                  : '添加分支：先点击现有节点作为起点，再点击绘制分支骨骼。'
                : canvasTool === 'skeleton-weight'
                ? locale === 'ar'
                  ? 'تعديل نطاق الوزن (الأحمر): اسحب نقاط المضلع السماوي أو انقر على حافته لتوسيع/تقليص تأثير العظمة.'
                  : '编辑权重范围：拖拽青色多边形节点或点击边线加点，实时调整红色权重覆盖区域。'
                : canvasTool === 'hair-mask'
                ? locale === 'ar'
                  ? 'قناع التثبيت: انقر حول المنطقة التي تريد تثبيتها (مثل الوجه) ثم اضغط Enter أو انقر أول نقطة للإغلاق.'
                  : '静止蒙版：沿需要完全锁定的区域点击围合（如脸部/主体），按 Enter 完成。'
                : canvasTool === 'hair-path'
                ? locale === 'ar'
                  ? 'مسار انسياب الشعر: انقر من الجذر نحو الأطراف لرسم اتجاه حركة الشعر/الفرو؛ اضغط Enter للإنهاء.'
                  : '绘制毛发路径：从发根向发梢依次点击绘制飘动方向；按 Enter 完成当前路径。'
                : canvasTool === 'flame-path'
                ? locale === 'ar'
                  ? 'مسار اللهب: انقر على اللوحة لإضافة نقاط منحنى النار، انقر أول نقطة لإغلاق المسار، أو اسحب النقاط لتعديل الشكل؛ اضغط Enter للإنهاء.'
                  : locale === 'en'
                  ? 'Flame Path: Click to place flame curve nodes, click the first node to close, or drag nodes to reshape; press Enter when done.'
                  : '火焰路径：点击添加火焰曲线节点，点击起点闭合路径，拖拽节点微调形状；按 Enter 完成绘制。'
                : canvasTool === 'lightning-draw'
                ? lightningDraftStart
                  ? locale === 'ar'
                    ? 'البرق: تم تحديد البداية — انقر الآن لتحديد نقطة نهاية صاعقة البرق.'
                    : '闪电绘制：已确定起点，请点击画布设置闪电终点。'
                  : locale === 'ar'
                  ? 'البرق: انقر نقطة البداية ثم نقطة النهاية على اللوحة لإنشاء صاعقة برق.'
                  : '闪电绘制：依次点击起点与终点创建动态电弧。'
                : canvasTool === 'region-smart'
                ? locale === 'ar'
                  ? 'التحديد الذكي: اضغط ضغطة واحدة فقط على الجوهرة أو الجناح وسيتم قصه وتحديده تلقائياً بدقة وسلاسة!'
                  : locale === 'en'
                  ? 'Smart Select: Click ONCE directly on a gem or wing to auto-trace its exact contour smoothly!'
                  : '智能选区：只需在宝石或翅膀上单击一次，自动精准生成平滑轮廓！'
                : canvasTool === 'region-draw'
                ? regionDraftPoints && regionDraftPoints.length >= 3
                  ? locale === 'ar'
                    ? 'تم تحديد الجزء! اختر «تأكيد القص كطبقة» لإضافته كطبقة مستقلة، أو «حفظ بنفس الطبقة»، أو «إعادة الرسم».'
                    : locale === 'en'
                    ? 'Selection ready! Click Confirm Cut as Layer, Keep in Same Layer, or Redraw.'
                    : '选区已完成！请选择「确认剪切为图层」、「保留在当前图层」或「重绘」。'
                  : locale === 'ar'
                  ? 'رسم حر سلس: اسحب بالماوس حول الجزء المطلوب (أو انقر نقاط متتالية) ثم اضغط تأكيد.'
                  : locale === 'en'
                  ? 'Freehand Cut: Drag smoothly around the part (or click points), then click Confirm.'
                  : '自由圈选：按住鼠标顺滑圈选目标区域，完成后点击确认。'
                : canvasTool === 'region-pin'
                ? locale === 'ar'
                  ? 'نقاط التحريك: اضغط داخل الجزء المحدد لإضافة نقطة تحريك (سماوي) أو تثبيت (ذهبي)، ثم اسحبها لضبط الموقع.'
                  : locale === 'en'
                  ? 'Motion Pins: Click inside the selected part to add Motion (cyan) or Anchor (amber) pins, then drag to refine.'
                  : '运动锚点：在选区内点击添加运动点（青色）或固定点（琥珀色），可拖动微调。'
                : ''}
            </span>
            {canvasTool === 'skeleton-draw' && onSetCanvasTool && (
              <button
                type="button"
                onClick={() => onSetCanvasTool('skeleton-new-chain')}
                className="px-2.5 py-0.5 rounded bg-violet-600 hover:bg-violet-500 text-white text-[11px] font-medium cursor-pointer shrink-0"
              >
                {locale === 'ar' ? '+ سلسلة منفصلة' : locale === 'en' ? '+ Separate Chain' : '+ 独立新链'}
              </button>
            )}
            {canvasTool === 'region-draw' && regionDraftPoints && regionDraftPoints.length >= 3 ? (
              <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                {onExtractRegionLayer && (
                  <button
                    type="button"
                    data-testid="confirm-cut-as-layer-btn"
                    onClick={() => {
                      const curLayer = layers.find((l) => l.id === selectedLayerId);
                      if (curLayer) {
                        const rp = curLayer.regionParts ?? createDefaultRegionPartsConfig();
                        const cleaned = simplifyLassoPoints(regionDraftPoints, 0.015);
                        if (cleaned.length >= 3) {
                          const center = computePolygonCentroid(cleaned);
                          const smartMode = Math.abs(center.x - 0.5) < 0.22 ? 'pulse' : 'flap';
                          const partName =
                            locale === 'ar'
                              ? `جزء مقصوص ${rp.parts.length + 1}`
                              : locale === 'en'
                              ? `Cut Part ${rp.parts.length + 1}`
                              : `剪切区域 ${rp.parts.length + 1}`;
                          const newPart = createRegionPart(partName, cleaned, rp.parts.length, smartMode);
                          newPart.pivot = autoComputePartPivot(cleaned, smartMode);
                          onExtractRegionLayer(curLayer, newPart, true);
                        }
                      }
                      setRegionDraftPoints(null);
                      regionFreehandRef.current = null;
                      onFinishCanvasTool();
                    }}
                    className="px-2.5 py-0.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold cursor-pointer shrink-0"
                  >
                    {locale === 'ar'
                      ? '✓ تأكيد القص كطبقة'
                      : locale === 'en'
                      ? '✓ Confirm Cut as Layer'
                      : '✓ 确认剪切为图层'}
                  </button>
                )}
                <button
                  type="button"
                  data-testid="confirm-keep-same-layer-btn"
                  onClick={() => {
                    const curLayer = layers.find((l) => l.id === selectedLayerId);
                    if (curLayer) {
                      const rp = curLayer.regionParts ?? createDefaultRegionPartsConfig();
                      const cleaned = simplifyLassoPoints(regionDraftPoints, 0.015);
                      if (cleaned.length >= 3) {
                        const center = computePolygonCentroid(cleaned);
                        const smartMode = Math.abs(center.x - 0.5) < 0.22 ? 'pulse' : 'flap';
                        const partName =
                          locale === 'ar'
                            ? `جزء ${rp.parts.length + 1}`
                            : locale === 'en'
                            ? `Part ${rp.parts.length + 1}`
                            : `区域 ${rp.parts.length + 1}`;
                        const newPart = createRegionPart(partName, cleaned, rp.parts.length, smartMode);
                        newPart.pivot = autoComputePartPivot(cleaned, smartMode);
                        applyOptimisticLayerPatch(curLayer.id, {
                          regionParts: {
                            ...rp,
                            enabled: true,
                            showGuides: true,
                            parts: [...rp.parts, newPart],
                            activePartId: newPart.id,
                          },
                        });
                      }
                    }
                    setRegionDraftPoints(null);
                    regionFreehandRef.current = null;
                    onFinishCanvasTool();
                  }}
                  className="px-2.5 py-0.5 rounded bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-medium cursor-pointer shrink-0"
                >
                  {locale === 'ar'
                    ? '✓ حفظ بنفس الطبقة'
                    : locale === 'en'
                    ? '✓ Keep in Same Layer'
                    : '✓ 保留在当前图层'}
                </button>
                <button
                  type="button"
                  data-testid="redraw-region-btn"
                  onClick={() => {
                    setRegionDraftPoints(null);
                    regionFreehandRef.current = null;
                  }}
                  className="px-2 py-0.5 rounded bg-amber-600/80 hover:bg-amber-500 text-white text-[11px] cursor-pointer shrink-0"
                >
                  {locale === 'ar' ? 'إعادة الرسم' : locale === 'en' ? 'Redraw' : '重绘'}
                </button>
              </div>
            ) : (
              (isDrawingPath || canvasTool !== 'select') && (
                <button
                  type="button"
                  onClick={() => {
                    if (isDrawingPath) {
                      onFinishPathDraw();
                      return;
                    }
                    onFinishCanvasTool();
                  }}
                  className="px-2.5 py-0.5 rounded bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-medium cursor-pointer shrink-0"
                >
                  {locale === 'ar' ? 'إنهاء' : locale === 'en' ? 'Done' : '完成'}
                </button>
              )
            )}
            <button
              type="button"
              onClick={() => {
                setLightningDraftStart(null);
                setRegionDraftPoints(null);
                regionFreehandRef.current = null;
                onCancelInteractiveMode();
              }}
              className="px-2 py-0.5 rounded bg-[#272a38] hover:bg-[#34384a] text-slate-300 text-[11px] cursor-pointer shrink-0"
            >
              {t.cancel}
            </button>
          </div>
        )}
      </div>

      {/* Stage Bottom Control Pill Bar matching video 0:08 - 1:32 */}
      <div className="h-14 shrink-0 flex items-center justify-center px-4 pb-3">
        <div className="flex items-center gap-3">
          {/* Background Swatches + Canvas Controls */}
          <div className="h-9 px-2.5 rounded-full bg-[#15171f] border border-[#262936] flex items-center gap-1.5 shadow-lg">
            {/* Checkerboard */}
            <button
              type="button"
              onClick={() => onBgModeChange('checker')}
              aria-label="Transparent checkerboard background"
              title="透明网格背景"
              className={`w-5 h-5 rounded-full checkerboard-bg-sm border cursor-pointer transition-transform ${
                bgMode === 'checker'
                  ? 'border-blue-400 scale-110 ring-2 ring-blue-500/40'
                  : 'border-slate-600 hover:scale-105'
              }`}
            />
            {/* Black */}
            <button
              type="button"
              onClick={() => onBgModeChange('black')}
              aria-label="Black background"
              title="纯黑背景"
              className={`w-5 h-5 rounded-full bg-black border cursor-pointer transition-transform ${
                bgMode === 'black'
                  ? 'border-blue-400 scale-110 ring-2 ring-blue-500/40'
                  : 'border-slate-600 hover:scale-105'
              }`}
            />
            {/* White */}
            <button
              type="button"
              onClick={() => onBgModeChange('white')}
              aria-label="White background"
              title="纯白背景"
              className={`w-5 h-5 rounded-full bg-white border cursor-pointer transition-transform ${
                bgMode === 'white'
                  ? 'border-blue-400 scale-110 ring-2 ring-blue-500/40'
                  : 'border-slate-500 hover:scale-105'
              }`}
            />

            <div className="w-px h-4 bg-[#2a2e3d] mx-1" />

            <button
              type="button"
              onClick={() => setShowOverlayBox((v) => !v)}
              aria-label="Toggle selection bounding box"
              title="显示/隐藏选中边框"
              className={`w-7 h-7 rounded-md flex items-center justify-center cursor-pointer transition-colors ${
                showOverlayBox
                  ? 'bg-[#252938] text-blue-400'
                  : 'text-slate-400 hover:text-white hover:bg-[#222532]'
              }`}
            >
              <Crosshair className="w-3.5 h-3.5" />
            </button>
            {(() => {
              const selLayer = layers.find((l) => l.id === selectedLayerId);
              return (
                <>
                  <button
                    type="button"
                    onClick={() => onFlipSelected('x')}
                    aria-label={t.flipHorizontal}
                    title={t.flipHorizontal}
                    className={`w-7 h-7 rounded-md flex items-center justify-center cursor-pointer transition-colors ${
                      selLayer?.flipX
                        ? 'bg-sky-500/20 text-sky-300'
                        : 'text-slate-400 hover:text-white hover:bg-[#222532]'
                    }`}
                  >
                    <FlipHorizontal2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onFlipSelected('y')}
                    aria-label={t.flipVertical}
                    title={t.flipVertical}
                    className={`w-7 h-7 rounded-md flex items-center justify-center cursor-pointer transition-colors ${
                      selLayer?.flipY
                        ? 'bg-violet-500/20 text-violet-300'
                        : 'text-slate-400 hover:text-white hover:bg-[#222532]'
                    }`}
                  >
                    <FlipVertical2 className="w-3.5 h-3.5" />
                  </button>
                </>
              );
            })()}
            <button
              type="button"
              onClick={() => setZoom((z) => Number(Math.max(0.6, z - 0.1).toFixed(2)))}
              aria-label="Zoom out"
              title="缩小画布"
              className="w-7 h-7 rounded-md text-slate-400 hover:text-white hover:bg-[#222532] flex items-center justify-center cursor-pointer transition-colors"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => Number(Math.min(1.5, z + 0.1).toFixed(2)))}
              aria-label="Zoom in"
              title="放大画布"
              className="w-7 h-7 rounded-md text-slate-400 hover:text-white hover:bg-[#222532] flex items-center justify-center cursor-pointer transition-colors"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setZoom(1.0)}
              aria-label="Reset zoom"
              title="适应视图 100%"
              className="w-7 h-7 rounded-md text-slate-400 hover:text-white hover:bg-[#222532] flex items-center justify-center cursor-pointer transition-colors"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Crisp White Play / Pause Circle Button matching video */}
          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={isPlaying ? 'Pause animation' : 'Play animation'}
            className="w-9 h-9 rounded-full bg-white text-[#111318] hover:bg-slate-100 active:scale-95 flex items-center justify-center shadow-lg cursor-pointer transition-all"
          >
            {isPlaying ? (
              <Pause className="w-4 h-4 fill-current" />
            ) : (
              <Play className="w-4 h-4 fill-current ml-0.5" />
            )}
          </button>
        </div>
      </div>
    </main>
  );
};
