import React, { useEffect, useRef, useState, useMemo, useCallback } from 'react';
import {
  Layers,
  Image as ImageIcon,
  Shapes,
  GitCommitHorizontal,
} from 'lucide-react';
import { parseMovie, SvgaMovie } from '../utils/codecs';
import { compressPngBufferLikeReference } from '../utils/svgaImageCompressor';
import { issueAndAutoAttachGiftCertificate } from '../utils/giftCertificateEngine';
import {
  EDITOR_IMPORT_ACCEPT,
  EditorExportFormatKey,
  decodeUniversalFileToSvgaMovie,
  exportCompositeFramesToFormat,
} from '../utils/svgaUniversalFormats';
import {
  LayerTransform,
  AnimatableProperty,
  LayerPropertyKeyframes,
  SpriteFrameRange,
  DEFAULT_TRANSFORM,
  computeAssetUsage,
  generateTimeRulerMarks,
  generateAfterEffectsJsxScript,
  computeSpriteFrameMatrix,
  computeAddedLayerFrameMatrix,
  buildPivotTransformMatrix,
  interpolateLayerTransform,
  computeSpriteFrameSpan,
  resolveSpriteFrameAt,
  serializeDecomposedSvga,
  invertAffine,
  parseSvgaShapeEntity,
  DecomposedExtraLayer,
  isIdentityLayerTransform,
  multiplyAffine,
  cloneSvgaFrame,
  copySpriteFramesToLayer,
  retargetCopiedFramesDimensions,
  cloneLayerPropertyKeyframes,
  mirrorSvgaFramesHorizontally,
  mirrorSvgaFramesVertically,
  mirrorLayerTransformHorizontally,
  mirrorLayerTransformVertically,
  duplicateSvgaSprite,
  AffineMatrix,
} from '../utils/svgaEditorLogic';
import {
  ShineLayerConfig,
  ShineCanvasEditSubmode,
  ShineSystemMode,
  DEFAULT_CLONE_COLOR_ADJUSTMENTS,
  CLONE_COLOR_PRESETS,
  Point2D,
  Point2D as ShinePoint,
  generateRectMaskContours,
  generateRingFrameMaskContours,
  traceAlphaContourFromRgba,
  buildShineKeyframesFromMotionPoints,
  buildUnifiedSinglePieceShineSvgaExport,
  renderProceduralShineBitmapAndBytes,
  renderProceduralShineCanvasSync,
  renderColorAdjustedLayerBitmapAndBytes,
  renderColorAdjustedLayerCanvasSync,
  applyCloneLayerShineMaskToCanvas,
  featherCustomShineBitmap,
  extractShineConfigFromExistingSprite,
  applySmartSoftFeatherMatteToMaskCanvas,
  computeFullLayerShineSweepAndSize,
  CloneLayerColorAdjustments,
} from '../utils/svgaShineEngine';
import { ShineTargetOption } from './SvgaShineStudioPanel';
import { SvgaTimelinePanel } from './SvgaTimelinePanel';
import {
  CropSelectionRect,
  ContextMenuState,
} from './SvgaCropAndContextMenu';
import {
  encodePagFileBinary,
  decodePagWithLibpagFallback,
  renderSvgaMovieToWebpFrames,
  isPagBinary,
} from '../utils/pagEngine';
import {
  AeMaskShapePreset,
  AeMaskConfig,
  AddedLayer,
  ShapeObject,
  MergedGroup,
  HistorySnapshot,
  SvgaAeEditorProps,
  EMPTY_MOVIE,
} from './SvgaAeEditor/types';
import {
  decompressDeflate,
  compressDeflate,
  renderShapeObjectToPngBytes,
  renderAeMaskCanvasAssets,
} from './SvgaAeEditor/aeAssetHelpers';
import { AeSubHeaderToolbar } from './SvgaAeEditor/AeSubHeaderToolbar';
import { AeLeftLayersDrawer } from './SvgaAeEditor/AeLeftLayersDrawer';
import { AeCenterStage } from './SvgaAeEditor/AeCenterStage';
import { AeRightInspectorPanel } from './SvgaAeEditor/AeRightInspectorPanel';
import { AeEditorModals } from './SvgaAeEditor/AeEditorModals';
import { useViewResourceFocus } from '../utils/resourceFocusManager';

export type { AeMaskShapePreset, AeMaskConfig, MergedGroup };



export default function SvgaAeEditor({
  title,
  active = true,
  externalSvgaFile,
  onSyncToMotionTools,
  aeModalOpen = false,
  onCloseAeModal,
}: SvgaAeEditorProps) {
  const [docName, setDocName] = useState<string>('untitled.svga');
  const [isRenamingDoc, setIsRenamingDoc] = useState<boolean>(false);
  const [fileSize, setFileSize] = useState<number>(0);
  const [lastAction, setLastAction] = useState<string>(
    'Ready — Open an SVGA file or add decomposed layers'
  );
  const [movie, setMovie] = useState<SvgaMovie>(EMPTY_MOVIE);
  const [bitmaps, setBitmaps] = useState<Record<string, ImageBitmap>>({});
  const [thumbs, setThumbs] = useState<Record<string, { url: string; w: number; h: number }>>({});

  const [leftTab, setLeftTab] = useState<'layers' | 'assets' | 'shapes' | 'signals' | null>(
    'layers'
  );
  const [activeTool, setActiveTool] = useState<
    'Move' | 'Crop' | 'Shine' | 'Frame' | 'Shape' | 'Pen' | 'Text' | 'Hand' | 'Zoom'
  >('Move');

  // selectedTarget: 'DOCUMENT' | `sprite_${idx}` | `layer_${id}` | `shape_${id}`
  const [selectedTarget, setSelectedTarget] = useState<string>('DOCUMENT');
  const [selectedAssetKey, setSelectedAssetKey] = useState<string | null>(null);
  const [applyScope, setApplyScope] = useState<'current' | 'all'>('current');

  const [layerSearch, setLayerSearch] = useState<string>('');
  const [assetSearch, setAssetSearch] = useState<string>('');
  const [assetFilter, setAssetFilter] = useState<'all' | 'used' | 'unused'>('all');
  const [shapeSearch, setShapeSearch] = useState<string>('');

  const [playing, setPlaying] = useState<boolean>(false);
  const [currentFrame, setCurrentFrame] = useState<number>(0);
  const [zoom, setZoom] = useState<number>(100);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [timelineCollapsed, setTimelineCollapsed] = useState<boolean>(false);
  const [isTheaterMode, setIsTheaterMode] = useState<boolean>(false);
  const [stageBgMode, setStageBgMode] = useState<'checker' | 'color' | 'media'>('checker');
  const [stageBgColor, setStageBgColor] = useState<string>('#000000');
  const [stageBgUrl, setStageBgUrl] = useState<string | null>(null);
  const [stageBgName, setStageBgName] = useState<string>('');
  const [stageBgMediaType, setStageBgMediaType] = useState<'image' | 'video' | null>(null);
  const [stageBgFit, setStageBgFit] = useState<'cover' | 'contain'>('cover');
  const [stageBgOpacity, setStageBgOpacity] = useState<number>(100);
  const [stageBgSyncVideo, setStageBgSyncVideo] = useState<boolean>(true);
  const [stageBgIncludeInExport, setStageBgIncludeInExport] = useState<boolean>(false);
  const [stageBgControlsExpanded, setStageBgControlsExpanded] = useState<boolean>(false);
  const stageBgInputRef = useRef<HTMLInputElement | null>(null);
  const stageBgImgRef = useRef<HTMLImageElement | null>(null);
  const stageBgVideoRef = useRef<HTMLVideoElement | null>(null);
  const stageContainerRef = useRef<HTMLDivElement | null>(null);
  const [stageViewportSize, setStageViewportSize] = useState<{ w: number; h: number }>({
    w: 1020,
    h: 680,
  });

  const [docTrackExpanded, setDocTrackExpanded] = useState<boolean>(true);
  const [expandedTimelineLayerIds, setExpandedTimelineLayerIds] = useState<Set<string>>(
    () => new Set()
  );
  const [scaleLinked, setScaleLinked] = useState<boolean>(false);

  const [docTransform, setDocTransform] = useState<LayerTransform>({ ...DEFAULT_TRANSFORM });
  // Keyed by `sprite_${idx}` or asset key
  const [layerTransforms, setLayerTransforms] = useState<Record<string, LayerTransform>>({});
  // Per-property keyframes keyed by layerId -> { position, scale, rotation, opacity }
  const [layerKeyframes, setLayerKeyframes] = useState<Record<string, LayerPropertyKeyframes>>({});
  // Custom timeline bar trim/offset per spriteIdx
  const [spriteFrameRanges, setSpriteFrameRanges] = useState<Record<number, SpriteFrameRange>>({});

  const [hiddenLayerIds, setHiddenLayerIds] = useState<Set<string>>(() => new Set());
  const [deletedSpriteIndices, setDeletedSpriteIndices] = useState<Set<number>>(() => new Set());
  const [isAllLayersGrouped, setIsAllLayersGrouped] = useState<boolean>(false);
  const [isGroupSublayersExpanded, setIsGroupSublayersExpanded] = useState<boolean>(false);
  const [mergedGroups, setMergedGroups] = useState<MergedGroup[]>([]);

  const [addedLayers, setAddedLayers] = useState<AddedLayer[]>([]);
  const [shapes, setShapes] = useState<ShapeObject[]>([]);
  const [penDraftPoints, setPenDraftPoints] = useState<{ x: number; y: number }[]>([]);
  const [signals, setSignals] = useState<{ id: string; frame: number; label: string }[]>([]);
  const [shineEditSubmode, setShineEditSubmode] = useState<ShineCanvasEditSubmode>('mask_points');
  const [layerOrder, setLayerOrder] = useState<string[]>([]);
  const [moveMenuLayerId, setMoveMenuLayerId] = useState<string | null>(null);
  const [moveTargetSelectId, setMoveTargetSelectId] = useState<string>('');

  // Crop selection box in canvas coordinates
  const [cropRect, setCropRect] = useState<CropSelectionRect | null>(null);
  // Right-click custom context menu
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);

  const [history, setHistory] = useState<HistorySnapshot[]>([]);
  const [historyIdx, setHistoryIdx] = useState<number>(-1);

  const [editModalKey, setEditModalKey] = useState<string | null>(null);
  const [editText, setEditText] = useState<string>('');
  const [editColor, setEditColor] = useState<string>('#ffe0a4');
  const [editFontSize, setEditFontSize] = useState<number>(28);
  const [editShowImage, setEditShowImage] = useState<boolean>(true);

  const [newTextModalOpen, setNewTextModalOpen] = useState<boolean>(false);
  const [newTextValue, setNewTextValue] = useState<string>('MotionTools');
  const [newTextColor, setNewTextColor] = useState<string>('#fde047');
  const [newTextStroke, setNewTextStroke] = useState<string>('#7c5cff');
  const [newTextSize, setNewTextSize] = useState<number>(36);

  // Modal to pick a source SVGA layer to copy motion/animation/frames onto an AddedLayer
  const [copyMotionModalLayerId, setCopyMotionModalLayerId] = useState<string | null>(null);
  const [copyMotionSearch, setCopyMotionSearch] = useState<string>('');

  // Modal & File input for customizing Project Dimensions & importing image with original dimensions
  const [projectSizeModalOpen, setProjectSizeModalOpen] = useState<boolean>(false);
  const [customCanvasW, setCustomCanvasW] = useState<number>(750);
  const [customCanvasH, setCustomCanvasH] = useState<number>(1334);
  const projectSizeFileInputRef = useRef<HTMLInputElement | null>(null);

  // Universal Export Format Menu state (portaled to document.body so toolbar overflowY:hidden never clips it)
  const [exportMenuOpen, setExportMenuOpen] = useState<boolean>(false);
  const [isUniversalExporting, setIsUniversalExporting] = useState<boolean>(false);
  useViewResourceFocus(
    'editor',
    isUniversalExporting ? 1 : 0,
    fileSize > 0 || movie.sp.length > 0 || addedLayers.length > 0 || shapes.length > 0
  );
  const exportMenuRef = useRef<HTMLDivElement | null>(null);
  const exportPopoverRef = useRef<HTMLDivElement | null>(null);
  const [exportPopoverPos, setExportPopoverPos] = useState<{
    top: number;
    left: number;
    maxHeight: number;
  }>({ top: 52, left: 16, maxHeight: 420 });

  // Integrated Project Animation Composer & Secondary File Studio inside AE Editor
  const [aeComposerOpen, setAeComposerOpen] = useState<boolean>(false);
  const [aeComposerTab, setAeComposerTab] = useState<'primary' | 'secondary' | 'masks' | 'stack'>('primary');
  const [aeSecondaryZOrder, setAeSecondaryZOrder] = useState<'above' | 'below'>('above');
  const [aeMaskPlacement, setAeMaskPlacement] = useState<'above' | 'below'>('below');
  const [aeComposerStatus, setAeComposerStatus] = useState<string>('');
  const aeSecondaryFileInputRef = useRef<HTMLInputElement | null>(null);
  const aeMaskSvgaFrameInputRef = useRef<HTMLInputElement | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const shineCompCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const shineMaskCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const shineScratchCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const shineBakeTimerRef = useRef<number | null>(null);
  const activeHandlesRef = useRef<
    Array<{
      handle: 'tl' | 'tr' | 'br' | 'bl' | 'tm' | 'mr' | 'bm' | 'ml';
      x: number;
      y: number;
      cursor: string;
    }>
  >([]);
  const shineHandlesRef = useRef<
    Array<{
      kind: 'mask' | 'motion';
      contourIdx: number;
      pointIdx: number;
      x: number;
      y: number;
    }>
  >([]);
  const activeCenterRef = useRef<{ x: number; y: number } | null>(null);
  const rulerRef = useRef<HTMLDivElement | null>(null);
  const openSvgaInputRef = useRef<HTMLInputElement | null>(null);
  const addLayerInputRef = useRef<HTMLInputElement | null>(null);
  const mergeSvgaInputRef = useRef<HTMLInputElement | null>(null);
  const replaceImgInputRef = useRef<HTMLInputElement | null>(null);

  const pushHistory = useCallback(
    (
      nextDocT: LayerTransform,
      nextLayerT: Record<string, LayerTransform>,
      nextHidden: Set<string>,
      nextDeleted: Set<number>,
      overrides?: {
        layerKeyframes?: Record<string, LayerPropertyKeyframes>;
        spriteFrameRanges?: Record<number, SpriteFrameRange>;
        addedLayers?: AddedLayer[];
        shapes?: ShapeObject[];
        mergedGroups?: MergedGroup[];
        layerOrder?: string[];
      }
    ) => {
      const snap: HistorySnapshot = {
        docTransform: { ...nextDocT },
        layerTransforms: { ...nextLayerT },
        layerKeyframes: overrides?.layerKeyframes ?? { ...layerKeyframes },
        spriteFrameRanges: overrides?.spriteFrameRanges ?? { ...spriteFrameRanges },
        hiddenLayerIds: Array.from(nextHidden),
        deletedSpriteIndices: Array.from(nextDeleted),
        addedLayers: overrides?.addedLayers ?? [...addedLayers],
        shapes: overrides?.shapes ?? [...shapes],
        mergedGroups: overrides?.mergedGroups ?? [...mergedGroups],
        layerOrder: overrides?.layerOrder ?? [...layerOrder],
      };
      setHistory((prev) => [...prev.slice(0, historyIdx + 1), snap]);
      setHistoryIdx((idx) => idx + 1);
    },
    [historyIdx, layerKeyframes, spriteFrameRanges, addedLayers, shapes, mergedGroups, layerOrder]
  );

  const handleUndo = useCallback(() => {
    if (historyIdx > 0) {
      const prev = history[historyIdx - 1];
      setHistoryIdx(historyIdx - 1);
      setDocTransform(prev.docTransform);
      setLayerTransforms(prev.layerTransforms);
      setLayerKeyframes(prev.layerKeyframes || {});
      setSpriteFrameRanges(prev.spriteFrameRanges || {});
      setHiddenLayerIds(new Set(prev.hiddenLayerIds));
      setDeletedSpriteIndices(new Set(prev.deletedSpriteIndices));
      setAddedLayers(prev.addedLayers || []);
      setShapes(prev.shapes || []);
      setMergedGroups(prev.mergedGroups || []);
      if (prev.layerOrder) setLayerOrder(prev.layerOrder);
      setLastAction('رجوع للخلف / تراجع (Undo)');
    }
  }, [history, historyIdx]);

  const handleRedo = useCallback(() => {
    if (historyIdx + 1 < history.length) {
      const next = history[historyIdx + 1];
      setHistoryIdx(historyIdx + 1);
      setDocTransform(next.docTransform);
      setLayerTransforms(next.layerTransforms);
      setLayerKeyframes(next.layerKeyframes || {});
      setSpriteFrameRanges(next.spriteFrameRanges || {});
      setHiddenLayerIds(new Set(next.hiddenLayerIds));
      setDeletedSpriteIndices(new Set(next.deletedSpriteIndices));
      setAddedLayers(next.addedLayers || []);
      setShapes(next.shapes || []);
      setMergedGroups(next.mergedGroups || []);
      if (next.layerOrder) setLayerOrder(next.layerOrder);
      setLastAction('تقدم للأمام / إعادة (Redo)');
    }
  }, [history, historyIdx]);

  const loadSvgaBuffer = useCallback(
    async (buf: ArrayBuffer, name: string, reportedSize?: number) => {
      setLastAction(`جاري استيراد وتفكيك ${name}...`);
      try {
        const raw: Uint8Array = new Uint8Array(buf);
        const effectiveName = name;
        const workingBuf: ArrayBuffer = buf;

        const isPagFile = /\.pag(?:\s*\[\d+\]|\s*\(\d+\)|\s+-\s*copy|\s+copy)*$/i.test(effectiveName.trim());
        const isSvga2File =
          !isPagFile &&
          /\.svga$/i.test(effectiveName.trim()) &&
          !(raw.length >= 2 && raw[0] === 0x50 && raw[1] === 0x4b);

        let m: SvgaMovie;
        let detectedKindLabel = 'SVGA 2.0';
        let collapseGroupByDefault = false;

        if (isPagBinary(raw) || isPagFile) {
          const decodedPag = await decodePagWithLibpagFallback(raw);
          m = decodedPag.svgaMovie;
          detectedKindLabel = 'PAG';
        } else if (isSvga2File) {
          const inflated = await decompressDeflate(raw);
          m = parseMovie(inflated);
          detectedKindLabel = 'SVGA 2.0';
        } else {
          const universal = await decodeUniversalFileToSvgaMovie(workingBuf, effectiveName);
          m = universal.movie;
          detectedKindLabel = universal.detectedFormat.toUpperCase();
          collapseGroupByDefault = m.sp.length > 6;
        }
        if (!m.w || !m.h) throw new Error('Invalid animation header');
        if (!m.n) m.n = Math.max(...m.sp.map((s) => s.fr.length), 1);

        const newBitmaps: Record<string, ImageBitmap> = {};
        const newThumbs: Record<string, { url: string; w: number; h: number }> = {};

        for (const k of Object.keys(m.im)) {
          const d = m.im[k];
          if (!d || d.length < 4) continue;
          const mime =
            d[0] === 0x89
              ? 'image/png'
              : d[0] === 0xff
                ? 'image/jpeg'
                : d[0] === 0x52
                  ? 'image/webp'
                  : d[0] === 0x47
                    ? 'image/gif'
                    : 'image/png';
          try {
            const blob = new Blob([d as any], { type: mime });
            const bm = await createImageBitmap(blob);
            newBitmaps[k] = bm;
            const c = document.createElement('canvas');
            c.width = bm.width;
            c.height = bm.height;
            c.getContext('2d')?.drawImage(bm, 0, 0);
            newThumbs[k] = {
              url: c.toDataURL('image/png'),
              w: bm.width,
              h: bm.height,
            };
          } catch {}
        }

        const initialGroupId = `merged_group_main_${Date.now()}`;
        const initialSpriteIds = m.sp.map((_, idx) => `sprite_${idx}`);
        const initialGroup: MergedGroup = {
          id: initialGroupId,
          name: `📁 ${name}`,
          spriteIds: initialSpriteIds,
          transform: { ...DEFAULT_TRANSFORM },
          isUngrouped: !collapseGroupByDefault,
        };

        setMovie(m);
        setBitmaps(newBitmaps);
        setThumbs(newThumbs);
        setDocName(name);
        setFileSize(reportedSize ?? buf.byteLength);
        setCurrentFrame(0);
        setMergedGroups([initialGroup]);
        if (collapseGroupByDefault) {
          setSelectedTarget(initialGroupId);
          setSelectedAssetKey(null);
        } else if (m.sp.length > 0) {
          setSelectedTarget('sprite_0');
          setSelectedAssetKey(m.sp[0]?.key || null);
        } else {
          setSelectedTarget(initialGroupId);
          setSelectedAssetKey(null);
        }
        setDocTransform({ ...DEFAULT_TRANSFORM });
        setLayerTransforms({});
        setLayerKeyframes({});
        setSpriteFrameRanges({});
        setHiddenLayerIds(new Set());
        setDeletedSpriteIndices(new Set());
        setExpandedTimelineLayerIds(new Set());
        setAddedLayers([]);
        setShapes([]);
        setPenDraftPoints([]);
        setCropRect(null);
        const initialLayerOrder = m.sp.map((_, i) => `sprite_${i}`);
        setLayerOrder(initialLayerOrder);
        setHistory([
          {
            docTransform: { ...DEFAULT_TRANSFORM },
            layerTransforms: {},
            layerKeyframes: {},
            spriteFrameRanges: {},
            hiddenLayerIds: [],
            deletedSpriteIndices: [],
            addedLayers: [],
            shapes: [],
            mergedGroups: [initialGroup],
            layerOrder: initialLayerOrder,
          },
        ]);
        setHistoryIdx(0);
        setZoom(100);
        setPan({ x: 0, y: 0 });
        setLastAction(
          `✅ تم فتح وتفكيك ${name} [${detectedKindLabel}] (${m.sp.length} طبقة · ${m.w}×${m.h} · ${m.n} فريم)`
        );
      } catch (err: any) {
        // Fallback: If not standard SVGA 2.0 (e.g. PNG, JPG, WEBP, GIF, Lottie, etc.), load as decomposed image layer
        try {
          const blob = new Blob([buf], { type: 'image/png' });
          const bm = await createImageBitmap(blob);
          const canvas = document.createElement('canvas');
          canvas.width = bm.width;
          canvas.height = bm.height;
          const ctx = canvas.getContext('2d');
          ctx?.drawImage(bm, 0, 0);
          const dataUrl = canvas.toDataURL('image/png');

          const newLayer: AddedLayer = {
            id: `layer_img_${Date.now()}`,
            assetKey: `img_decomposed_${Date.now()}`,
            name: name || 'Decomposed Image Layer',
            bitmap: bm,
            originalBitmap: bm,
            originalWidth: bm.width,
            originalHeight: bm.height,
            pngBytes: new Uint8Array(buf),
            dataUrl,
            width: bm.width,
            height: bm.height,
            bytes: buf.byteLength,
            transform: { ...DEFAULT_TRANSFORM },
            inFrame: 0,
            outFrame: 39,
          };

          const emptyM: SvgaMovie = {
            w: bm.width,
            h: bm.height,
            fps: 20,
            n: 40,
            im: {},
            sp: [],
          };

          setMovie(emptyM);
          setBitmaps({});
          setThumbs({});
          setDocName(name);
          setFileSize(reportedSize ?? buf.byteLength);
          setCurrentFrame(0);
          setAddedLayers([newLayer]);
          setShapes([]);
          setSelectedTarget(newLayer.id);
          setSelectedAssetKey(null);
          setDocTransform({ ...DEFAULT_TRANSFORM });
          setLayerTransforms({});
          setLayerKeyframes({});
          setSpriteFrameRanges({});
          setHiddenLayerIds(new Set());
          setDeletedSpriteIndices(new Set());
          setExpandedTimelineLayerIds(new Set());
          setMergedGroups([]);
          setLayerOrder([newLayer.id]);
          setHistory([
            {
              docTransform: { ...DEFAULT_TRANSFORM },
              layerTransforms: {},
              layerKeyframes: {},
              spriteFrameRanges: {},
              hiddenLayerIds: [],
              deletedSpriteIndices: [],
              addedLayers: [newLayer],
              shapes: [],
              mergedGroups: [],
              layerOrder: [newLayer.id],
            },
          ]);
          setHistoryIdx(0);
          setZoom(100);
          setPan({ x: 0, y: 0 });
          setLastAction(`✨ تم استدعاء وتفكيك ملف ${name} (${bm.width}×${bm.height}px) بمحرر SVGA بنجاح`);
        } catch (_) {
          setLastAction(`Error: ${err?.message || 'Could not decode file'}`);
        }
      }
    },
    []
  );

  useEffect(() => {
    const el = stageContainerRef.current;
    if (!el) return;
    const updateSize = () => {
      const cw = el.clientWidth;
      const ch = el.clientHeight;
      if (cw > 100 && ch > 100) {
        setStageViewportSize((prev) =>
          Math.abs(prev.w - cw) > 2 || Math.abs(prev.h - ch) > 2 ? { w: cw, h: ch } : prev
        );
      }
    };
    updateSize();
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => updateSize());
      ro.observe(el);
    }
    window.addEventListener('resize', updateSize);
    return () => {
      if (ro) ro.disconnect();
      window.removeEventListener('resize', updateSize);
    };
  }, [timelineCollapsed, isTheaterMode]);

  const handleFitCanvasToCenter = useCallback(() => {
    const el = stageContainerRef.current;
    if (el && el.clientWidth > 100 && el.clientHeight > 100) {
      setStageViewportSize({ w: el.clientWidth, h: el.clientHeight });
    }
    setPan({ x: 0, y: 0 });
    const W = movie.w || 500;
    const H = movie.h || 500;
    setZoom(100);
    setLastAction(
      `🎯 تم ضبط وتكبير مقاس العرض بمنتصف الشاشة بوضوح كامل (${W}×${H}px — 100%)`
    );
  }, [movie.w, movie.h]);

  useEffect(() => {
    if (externalSvgaFile) {
      externalSvgaFile.arrayBuffer().then((buf) => {
        loadSvgaBuffer(buf, externalSvgaFile.name, externalSvgaFile.size);
      });
    }
  }, [externalSvgaFile, loadSvgaBuffer]);

  useEffect(() => {
    if (movie.w) setCustomCanvasW(movie.w);
    if (movie.h) setCustomCanvasH(movie.h);
    setZoom(100);
    setPan({ x: 0, y: 0 });
  }, [movie.w, movie.h]);

  // Active (non-deleted) movie view for asset usage stats
  const activeMovieForStats = useMemo<SvgaMovie>(() => {
    return {
      ...movie,
      sp: movie.sp.filter((_, idx) => !deletedSpriteIndices.has(idx)),
    };
  }, [movie, deletedSpriteIndices]);

  const assetStats = useMemo(() => computeAssetUsage(activeMovieForStats), [activeMovieForStats]);

  const filteredAssets = useMemo(() => {
    return assetStats.assets.filter((a) => {
      if (assetFilter === 'used' && a.usageCount === 0) return false;
      if (assetFilter === 'unused' && a.usageCount > 0) return false;
      if (assetSearch.trim() && !a.key.toLowerCase().includes(assetSearch.trim().toLowerCase())) {
        return false;
      }
      return true;
    });
  }, [assetStats.assets, assetFilter, assetSearch]);

  // Unified visual stacking order from bottom (0, background) to top (N-1, foreground)
  const effectiveLayerOrder = useMemo(() => {
    const validIds = new Set<string>();
    const defaultOrder: string[] = [];
    const total = movie.sp.length;

    for (let idx = 0; idx < total; idx++) {
      if (!deletedSpriteIndices.has(idx)) {
        const id = `sprite_${idx}`;
        validIds.add(id);
        defaultOrder.push(id);
      }
    }
    for (const al of addedLayers) {
      validIds.add(al.id);
      defaultOrder.push(al.id);
    }
    for (const sh of shapes) {
      validIds.add(sh.id);
      defaultOrder.push(sh.id);
    }

    if (!layerOrder || layerOrder.length === 0) {
      return defaultOrder;
    }

    const seen = new Set<string>();
    const result: string[] = [];

    for (const id of layerOrder) {
      if (validIds.has(id) && !seen.has(id)) {
        seen.add(id);
        result.push(id);
      }
    }

    for (const id of defaultOrder) {
      if (!seen.has(id)) {
        seen.add(id);
        result.push(id);
      }
    }

    return result;
  }, [movie.sp, deletedSpriteIndices, addedLayers, shapes, layerOrder]);

  // Decomposed Sprite Layers list in top-to-bottom visual stacking order (#N down to #1)
  const spriteLayers = useMemo(() => {
    const matteKeysSet = new Set<string>();
    for (let i = 0; i < movie.sp.length; i++) {
      if (!deletedSpriteIndices.has(i) && movie.sp[i]?.mk) {
        matteKeysSet.add(String(movie.sp[i].mk).trim());
      }
    }
    const list: {
      spriteIdx: number;
      id: string;
      displayNum: number;
      key: string;
      matteKey?: string;
      span: ReturnType<typeof computeSpriteFrameSpan>;
    }[] = [];
    const total = movie.sp.length;
    for (let idx = total - 1; idx >= 0; idx--) {
      if (deletedSpriteIndices.has(idx)) continue;
      const sp = movie.sp[idx];
      const spKey = sp?.key ? String(sp.key).trim() : '';
      if (spKey && !sp.mk && matteKeysSet.has(spKey)) continue;
      const displayNum = total - idx;
      list.push({
        spriteIdx: idx,
        id: `sprite_${idx}`,
        displayNum,
        key: sp.key || `vector_${displayNum}`,
        matteKey: sp.mk,
        span: computeSpriteFrameSpan(sp, movie.n || 40),
      });
    }
    return list;
  }, [movie.sp, movie.n, deletedSpriteIndices]);


  const filteredShapes = useMemo(() => {
    const q = shapeSearch.trim().toLowerCase();
    if (!q) return shapes;
    return shapes.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.type.toLowerCase().includes(q) ||
        (s.text && s.text.toLowerCase().includes(q))
    );
  }, [shapes, shapeSearch]);

  const filteredUnifiedLayers = useMemo(() => {
    const q = layerSearch.trim().toLowerCase();
    const reversed = [...effectiveLayerOrder].reverse();
    const items: Array<{
      id: string;
      type: 'sprite' | 'added' | 'shape';
      spriteIdx?: number;
      displayNum?: number;
      key?: string;
      matteKey?: string;
      name: string;
      span?: ReturnType<typeof computeSpriteFrameSpan>;
      addedLayer?: AddedLayer;
      shape?: ShapeObject;
    }> = [];

    const matteKeysSet = new Set<string>();
    for (let i = 0; i < movie.sp.length; i++) {
      if (!deletedSpriteIndices.has(i) && movie.sp[i]?.mk) {
        matteKeysSet.add(String(movie.sp[i].mk).trim());
      }
    }

    for (const lid of reversed) {
      if (lid.startsWith('sprite_')) {
        const sIdx = Number(lid.replace('sprite_', ''));
        const sp = movie.sp[sIdx];
        if (!sp || deletedSpriteIndices.has(sIdx)) continue;
        const spKey = sp.key ? String(sp.key).trim() : '';
        if (spKey && !sp.mk && matteKeysSet.has(spKey)) continue;
        const displayNum = movie.sp.length - sIdx;
        const key = sp.key || `vector_${displayNum}`;
        items.push({
          id: lid,
          type: 'sprite',
          spriteIdx: sIdx,
          displayNum,
          key,
          matteKey: sp.mk,
          name: `#${displayNum} ${key}`,
          span: computeSpriteFrameSpan(sp, movie.n || 40),
        });
      } else if (lid.startsWith('layer_')) {
        const al = addedLayers.find((l) => l.id === lid);
        if (!al) continue;
        items.push({
          id: lid,
          type: 'added',
          key: al.assetKey,
          name: al.name,
          addedLayer: al,
        });
      } else if (lid.startsWith('shape_')) {
        const sh = shapes.find((s) => s.id === lid);
        if (!sh) continue;
        items.push({
          id: lid,
          type: 'shape',
          key: sh.assetKey,
          name: sh.name,
          shape: sh,
        });
      }
    }

    if (!q) return items;
    return items.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        (item.key && item.key.toLowerCase().includes(q)) ||
        (item.displayNum && `#${item.displayNum}`.includes(q))
    );
  }, [effectiveLayerOrder, movie.sp, movie.n, deletedSpriteIndices, addedLayers, shapes, layerSearch]);

  const totalFrames = Math.max(1, movie.n || 40);
  const fps = Math.max(1, movie.fps || 20);
  const durationSec = totalFrames / fps;
  const canvasW = Math.max(1, Math.round(movie.w || 500));
  const canvasH = Math.max(1, Math.round(movie.h || 500));

  const baseStageDisplayDims = useMemo(() => {
    const padX = isTheaterMode ? 36 : 40;
    const padY = isTheaterMode ? 124 : 64;
    const availW = Math.max(260, stageViewportSize.w - padX);
    const availH = Math.max(240, stageViewportSize.h - padY);
    const fitScale = Math.min(availW / canvasW, availH / canvasH);
    const dispW = Math.max(96, Math.round(canvasW * fitScale));
    const dispH = Math.max(96, Math.round(canvasH * fitScale));
    return { w: dispW, h: dispH };
  }, [canvasW, canvasH, stageViewportSize.w, stageViewportSize.h, isTheaterMode]);

  const rulerMarks = useMemo(
    () => generateTimeRulerMarks(durationSec, totalFrames, fps),
    [durationSec, totalFrames, fps]
  );

  // Playback loop (paused automatically when view/tab is inactive or hidden)
  useEffect(() => {
    if (!playing || !active) return;
    const interval = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      setCurrentFrame((prev) => (prev + 1) % totalFrames);
    }, 1000 / fps);
    return () => clearInterval(interval);
  }, [playing, active, totalFrames, fps]);

  // Helper to resolve effective transform for any layer ID at `frame`
  const getEffectiveTransform = useCallback(
    (layerId: string, assetKey: string | undefined, frame: number): LayerTransform => {
      if (layerId === 'DOCUMENT' || layerId === 'GROUP_ALL') {
        return interpolateLayerTransform(docTransform, layerKeyframes['DOCUMENT'], frame);
      }
      if (layerId.startsWith('merged_group_')) {
        const mg = mergedGroups.find((g) => g.id === layerId);
        const base = mg ? mg.transform : DEFAULT_TRANSFORM;
        return interpolateLayerTransform(base, layerKeyframes[layerId], frame);
      }
      const added = addedLayers.find((l) => l.id === layerId);
      if (added) {
        return interpolateLayerTransform(added.transform, layerKeyframes[layerId], frame);
      }
      const sh = shapes.find((s) => s.id === layerId);
      if (sh) {
        return interpolateLayerTransform(sh.transform, layerKeyframes[layerId], frame);
      }
      const base =
        layerTransforms[layerId] ||
        (assetKey ? layerTransforms[assetKey] : undefined) ||
        DEFAULT_TRANSFORM;
      const kfs =
        layerKeyframes[layerId] || (assetKey ? layerKeyframes[assetKey] : undefined);
      return interpolateLayerTransform(base, kfs, frame);
    },
    [docTransform, layerTransforms, layerKeyframes, addedLayers, shapes, mergedGroups]
  );

  // Shared pure frame compositor used both by live canvas preview AND multi-format universal export
  const renderCompositeFrameToContext = useCallback(
    (
      ctx: CanvasRenderingContext2D,
      W: number,
      H: number,
      frameIdx: number,
      collectBounds = false
    ): {
      compMinX: number;
      compMinY: number;
      compMaxX: number;
      compMaxY: number;
      selectedBounds: {
        x: number;
        y: number;
        w: number;
        h: number;
        mat: AffineMatrix;
        label: string;
      } | null;
      docT: LayerTransform;
    } => {
      const docT = getEffectiveTransform('DOCUMENT', undefined, frameIdx);
      const docAlpha = hiddenLayerIds.has('DOCUMENT')
        ? 0
        : Math.max(0, Math.min(1, docT.opacity / 100));

      // Optional stage backdrop baking when export-with-background is enabled
      if (!collectBounds && stageBgIncludeInExport) {
        if (stageBgMode === 'color') {
          ctx.save();
          ctx.fillStyle = stageBgColor || '#000000';
          ctx.fillRect(0, 0, W, H);
          ctx.restore();
        } else if (stageBgMode === 'media') {
          const mediaEl =
            stageBgMediaType === 'video' ? stageBgVideoRef.current : stageBgImgRef.current;
          if (mediaEl) {
            const mw =
              stageBgMediaType === 'video'
                ? (mediaEl as HTMLVideoElement).videoWidth
                : (mediaEl as HTMLImageElement).naturalWidth;
            const mh =
              stageBgMediaType === 'video'
                ? (mediaEl as HTMLVideoElement).videoHeight
                : (mediaEl as HTMLImageElement).naturalHeight;
            if (mw > 0 && mh > 0) {
              ctx.save();
              ctx.globalAlpha = Math.max(0, Math.min(1, stageBgOpacity / 100));
              const scale =
                stageBgFit === 'contain' ? Math.min(W / mw, H / mh) : Math.max(W / mw, H / mh);
              const dw = mw * scale;
              const dh = mh * scale;
              ctx.drawImage(mediaEl, (W - dw) / 2, (H - dh) / 2, dw, dh);
              ctx.restore();
            }
          }
        }
      }

      let compMinX = Infinity;
      let compMinY = Infinity;
      let compMaxX = -Infinity;
      let compMaxY = -Infinity;

      let selectedBounds: {
        x: number;
        y: number;
        w: number;
        h: number;
        mat: [number, number, number, number, number, number];
        label: string;
      } | null = null;

      // 1. Map sprites to their parent MergedGroup (transform ALWAYS applies even if ungrouped!)
      const spriteToGroupMap = new Map<number, MergedGroup>();
      mergedGroups.forEach((g) => {
        g.spriteIds.forEach((sid) => {
          const idx = Number(sid.replace('sprite_', ''));
          spriteToGroupMap.set(idx, g);
        });
      });

      const matteKeysSet = new Set<string>();
      for (let i = 0; i < movie.sp.length; i++) {
        if (!deletedSpriteIndices.has(i) && movie.sp[i]?.mk) {
          matteKeysSet.add(String(movie.sp[i].mk).trim());
        }
      }

      const drawSpriteToTargetCtx = (
        targetCtx: CanvasRenderingContext2D,
        idx: number,
        isMaskRenderPass = false
      ) => {
        if (deletedSpriteIndices.has(idx)) return;
        const spriteId = `sprite_${idx}`;
        const parentGroup = spriteToGroupMap.get(idx);
        if (!isMaskRenderPass && (hiddenLayerIds.has(spriteId) || (parentGroup && hiddenLayerIds.has(parentGroup.id)))) return;

        const s = movie.sp[idx];
        const resolved = resolveSpriteFrameAt(s, frameIdx, totalFrames, spriteFrameRanges[idx]);
        const f = resolved.frameObj;
        if (!f || !resolved.visible) return;
        const bm = s.key
          ? bitmaps[s.key] || bitmaps[String(s.key).replace(/\.matte$/i, '')]
          : undefined;
        const hasShapes = f.shapesRaw && f.shapesRaw.length > 0;
        if (f.a <= 0.001 && !hasShapes) return;

        const lt = getEffectiveTransform(spriteId, s.key, frameIdx);
        const groupT = parentGroup
          ? getEffectiveTransform(parentGroup.id, undefined, frameIdx)
          : DEFAULT_TRANSFORM;

      const layerAlpha = Math.max(0, Math.min(1, lt.opacity / 100));
      const groupAlpha = Math.max(0, Math.min(1, groupT.opacity / 100));
      const finalAlpha = Math.min(1, Math.max(0, (f.a ?? 1) * docAlpha * groupAlpha * layerAlpha));
      if (finalAlpha <= 0.001) return;

      const assetW = bm?.width || thumbs[s.key]?.w || f.w || W;
      const assetH = bm?.height || thumbs[s.key]?.h || f.h || H;

      let mat = computeSpriteFrameMatrix(f, assetW, assetH, W, H, lt, DEFAULT_TRANSFORM);
      if (!isIdentityLayerTransform(groupT)) {
        const mGroup = buildPivotTransformMatrix(W / 2, H / 2, W / 2, H / 2, groupT);
        mat = multiplyAffine(mGroup, mat);
      }
      if (!isIdentityLayerTransform(docT)) {
        const mDoc = buildPivotTransformMatrix(W / 2, H / 2, W / 2, H / 2, docT);
        mat = multiplyAffine(mDoc, mat);
      }

      const fw = f.w > 0 ? f.w : assetW;
      const fh = f.h > 0 ? f.h : assetH;
      const fx = f.x || 0;
      const fy = f.y || 0;
      if (!isMaskRenderPass) {
        for (const p of [
          { x: fx, y: fy },
          { x: fx + fw, y: fy },
          { x: fx + fw, y: fy + fh },
          { x: fx, y: fy + fh },
        ]) {
          const sx = mat[0] * p.x + mat[2] * p.y + mat[4];
          const sy = mat[1] * p.x + mat[3] * p.y + mat[5];
          if (sx < compMinX) compMinX = sx;
          if (sy < compMinY) compMinY = sy;
          if (sx > compMaxX) compMaxX = sx;
          if (sy > compMaxY) compMaxY = sy;
        }
      }

      targetCtx.save();
      targetCtx.globalAlpha = finalAlpha;
      targetCtx.transform(mat[0], mat[1], mat[2], mat[3], mat[4], mat[5]);

      if (f.clipPath) {
        try {
          const clipP = new Path2D(f.clipPath);
          targetCtx.clip(clipP, 'evenodd');
        } catch {}
      }

      if (bm) {
        targetCtx.drawImage(bm, f.x || 0, f.y || 0, f.w || bm.width, f.h || bm.height);
      }

      if (hasShapes && f.shapesRaw) {
        for (const rawSh of f.shapesRaw) {
          const parsed = parseSvgaShapeEntity(rawSh);
          targetCtx.save();
          if (parsed.transform) {
            const st = parsed.transform;
            targetCtx.transform(st[0], st[1], st[2], st[3], st[4], st[5]);
          }
          if (parsed.pathD) {
            try {
              const p2d = new Path2D(parsed.pathD);
              if (parsed.fill) {
                targetCtx.fillStyle = parsed.fill;
                targetCtx.fill(p2d);
              }
              if (parsed.stroke && (parsed.strokeWidth ?? 0) > 0) {
                targetCtx.strokeStyle = parsed.stroke;
                targetCtx.lineWidth = parsed.strokeWidth || 1;
                targetCtx.stroke(p2d);
              }
            } catch {}
          } else if (parsed.rect) {
            const r = parsed.rect;
            if (parsed.fill) {
              targetCtx.fillStyle = parsed.fill;
              targetCtx.fillRect(r.x, r.y, r.w, r.h);
            }
            if (parsed.stroke && (parsed.strokeWidth ?? 0) > 0) {
              targetCtx.strokeStyle = parsed.stroke;
              targetCtx.lineWidth = parsed.strokeWidth || 1;
              targetCtx.strokeRect(r.x, r.y, r.w, r.h);
            }
          } else if (parsed.ellipse) {
            const el = parsed.ellipse;
            targetCtx.beginPath();
            targetCtx.ellipse(el.x, el.y, Math.max(0, el.rx), Math.max(0, el.ry), 0, 0, Math.PI * 2);
            if (parsed.fill) {
              targetCtx.fillStyle = parsed.fill;
              targetCtx.fill();
            }
            if (parsed.stroke && (parsed.strokeWidth ?? 0) > 0) {
              targetCtx.strokeStyle = parsed.stroke;
              targetCtx.lineWidth = parsed.strokeWidth || 1;
              targetCtx.stroke();
            }
          }
          targetCtx.restore();
        }
      }

      targetCtx.restore();

      if (!isMaskRenderPass && collectBounds && selectedTarget === spriteId && !isAllLayersGrouped) {
        selectedBounds = {
          x: f.x || 0,
          y: f.y || 0,
          w: f.w || assetW,
          h: f.h || assetH,
          mat,
          label: `#${movie.sp.length - idx} · ${s.key || 'layer'}`,
        };
      }
    };

    const drawSingleSprite = (idx: number) => {
      if (deletedSpriteIndices.has(idx)) return;
      const s = movie.sp[idx];
      if (!s) return;
      const sKey = s.key ? String(s.key).trim() : '';
      // Do not draw standalone matte template sprites onto final stage directly
      if (sKey && matteKeysSet.has(sKey) && !s.mk) return;

      if (s.mk) {
        const mkTarget = String(s.mk).trim();
        const maskIdx = movie.sp.findIndex((m, mi) => {
          if (mi === idx || deletedSpriteIndices.has(mi) || !m) return false;
          return m.key === mkTarget || `sprite_${mi}` === mkTarget || `img_${mi}` === mkTarget;
        });
        if (maskIdx >= 0) {
          if (!shineCompCanvasRef.current) shineCompCanvasRef.current = document.createElement('canvas');
          if (!shineMaskCanvasRef.current) shineMaskCanvasRef.current = document.createElement('canvas');
          const offC = shineCompCanvasRef.current;
          const mskC = shineMaskCanvasRef.current;
          if (offC.width !== W || offC.height !== H) {
            offC.width = W;
            offC.height = H;
          }
          if (mskC.width !== W || mskC.height !== H) {
            mskC.width = W;
            mskC.height = H;
          }
          const offCtxM = offC.getContext('2d');
          const mskCtxM = mskC.getContext('2d');
          if (offCtxM && mskCtxM) {
            offCtxM.clearRect(0, 0, W, H);
            mskCtxM.clearRect(0, 0, W, H);
            drawSpriteToTargetCtx(offCtxM, idx, false);
            drawSpriteToTargetCtx(mskCtxM, maskIdx, true);
            offCtxM.save();
            offCtxM.globalCompositeOperation = 'destination-in';
            offCtxM.drawImage(mskC, 0, 0);
            offCtxM.restore();
            ctx.drawImage(offC, 0, 0);
            return;
          }
        }
      }

      drawSpriteToTargetCtx(ctx, idx, false);
    };

    // Helper to compute target layer world matrix at any frame (for followTargetLayerTransform)
    const resolveLayerWorldMatrixAtFrame = (
      targetLayerId: string,
      fIdx: number
    ): [number, number, number, number, number, number] | null => {
      if (!targetLayerId || targetLayerId === 'DOCUMENT') {
        const dt = getEffectiveTransform('DOCUMENT', undefined, fIdx);
        return buildPivotTransformMatrix(W / 2, H / 2, W / 2, H / 2, dt);
      }
      if (targetLayerId.startsWith('sprite_')) {
        const sIdx = Number(targetLayerId.replace('sprite_', ''));
        const sp = movie.sp[sIdx];
        if (!sp) return null;
        const resolved = resolveSpriteFrameAt(sp, fIdx, totalFrames, spriteFrameRanges[sIdx]);
        const f = resolved.frameObj || sp.fr.find((fr) => fr && fr.a > 0.001) || sp.fr[0];
        if (!f) return null;
        const bm = sp.key ? bitmaps[sp.key] : undefined;
        const assetW = bm?.width || thumbs[sp.key]?.w || f.w || W;
        const assetH = bm?.height || thumbs[sp.key]?.h || f.h || H;
        const lt = getEffectiveTransform(targetLayerId, sp.key, fIdx);
        const dt = getEffectiveTransform('DOCUMENT', undefined, fIdx);
        let mat = computeSpriteFrameMatrix(f, assetW, assetH, W, H, lt, DEFAULT_TRANSFORM);
        const parentGroup = spriteToGroupMap.get(sIdx);
        const groupT = parentGroup
          ? getEffectiveTransform(parentGroup.id, undefined, fIdx)
          : DEFAULT_TRANSFORM;
        if (!isIdentityLayerTransform(groupT)) {
          const mGroup = buildPivotTransformMatrix(W / 2, H / 2, W / 2, H / 2, groupT);
          mat = multiplyAffine(mGroup, mat);
        }
        if (!isIdentityLayerTransform(dt)) {
          const mDoc = buildPivotTransformMatrix(W / 2, H / 2, W / 2, H / 2, dt);
          mat = multiplyAffine(mDoc, mat);
        }
        return mat;
      }
      const targetAl = addedLayers.find((x) => x.id === targetLayerId);
      if (targetAl) {
        const lt = getEffectiveTransform(targetAl.id, targetAl.assetKey, fIdx);
        const dt = getEffectiveTransform('DOCUMENT', undefined, fIdx);
        return computeAddedLayerFrameMatrix(targetAl.width, targetAl.height, W, H, lt, dt);
      }
      const targetSh = shapes.find((x) => x.id === targetLayerId);
      if (targetSh) {
        const lt = getEffectiveTransform(targetSh.id, targetSh.assetKey, fIdx);
        const dt = getEffectiveTransform('DOCUMENT', undefined, fIdx);
        return computeAddedLayerFrameMatrix(targetSh.w, targetSh.h, W, H, lt, dt);
      }
      return null;
    };

    // Helper to draw the exact rendered alpha silhouette of a target layer at frameIdx
    // for 100% pixel-perfect destination-in masking of Shine layers (zero cut marks)
    const drawTargetAlphaMaskAtCurrentFrame = (
      maskCtx: CanvasRenderingContext2D,
      targetLayerId: string
    ): boolean => {
      maskCtx.clearRect(0, 0, W, H);
      let drewAny = false;

      const drawSingleSpriteToMask = (sIdx: number) => {
        if (deletedSpriteIndices.has(sIdx)) return;
        const spriteId = `sprite_${sIdx}`;
        const parentGroup = spriteToGroupMap.get(sIdx);
        if (hiddenLayerIds.has(spriteId) || (parentGroup && hiddenLayerIds.has(parentGroup.id))) return;
        const s = movie.sp[sIdx];
        if (!s) return;
        const resolved = resolveSpriteFrameAt(s, frameIdx, totalFrames, spriteFrameRanges[sIdx]);
        const f = resolved.frameObj;
        if (!f || !resolved.visible) return;
        const bm = s.key
          ? bitmaps[s.key] || bitmaps[String(s.key).replace(/\.matte$/i, '')]
          : undefined;
        const hasShapes = f.shapesRaw && f.shapesRaw.length > 0;
        if (f.a <= 0.001 && !hasShapes) return;

        const lt = getEffectiveTransform(spriteId, s.key, frameIdx);
        const groupT = parentGroup
          ? getEffectiveTransform(parentGroup.id, undefined, frameIdx)
          : DEFAULT_TRANSFORM;
        const layerAlpha = Math.max(0, Math.min(1, lt.opacity / 100));
        const groupAlpha = Math.max(0, Math.min(1, groupT.opacity / 100));
        const finalAlpha = Math.min(1, Math.max(0, (f.a ?? 1) * docAlpha * groupAlpha * layerAlpha));
        if (finalAlpha <= 0.001) return;

        const assetW = bm?.width || thumbs[s.key]?.w || f.w || W;
        const assetH = bm?.height || thumbs[s.key]?.h || f.h || H;
        let mat = computeSpriteFrameMatrix(f, assetW, assetH, W, H, lt, DEFAULT_TRANSFORM);
        if (!isIdentityLayerTransform(groupT)) {
          const mGroup = buildPivotTransformMatrix(W / 2, H / 2, W / 2, H / 2, groupT);
          mat = multiplyAffine(mGroup, mat);
        }
        if (!isIdentityLayerTransform(docT)) {
          const mDoc = buildPivotTransformMatrix(W / 2, H / 2, W / 2, H / 2, docT);
          mat = multiplyAffine(mDoc, mat);
        }

        maskCtx.save();
        maskCtx.globalAlpha = finalAlpha;
        maskCtx.transform(mat[0], mat[1], mat[2], mat[3], mat[4], mat[5]);
        if (f.clipPath) {
          try {
            maskCtx.clip(new Path2D(f.clipPath), 'evenodd');
          } catch {}
        }
        if (bm) {
          maskCtx.drawImage(bm, f.x || 0, f.y || 0, f.w || bm.width, f.h || bm.height);
          drewAny = true;
        }
        if (hasShapes && f.shapesRaw) {
          for (const rawSh of f.shapesRaw) {
            const parsed = parseSvgaShapeEntity(rawSh);
            maskCtx.save();
            if (parsed.transform) {
              const st = parsed.transform;
              maskCtx.transform(st[0], st[1], st[2], st[3], st[4], st[5]);
            }
            if (parsed.pathD) {
              try {
                const p2d = new Path2D(parsed.pathD);
                if (parsed.fill) {
                  maskCtx.fillStyle = parsed.fill;
                  maskCtx.fill(p2d);
                  drewAny = true;
                }
                if (parsed.stroke && (parsed.strokeWidth ?? 0) > 0) {
                  maskCtx.strokeStyle = parsed.stroke;
                  maskCtx.lineWidth = parsed.strokeWidth || 1;
                  maskCtx.stroke(p2d);
                  drewAny = true;
                }
              } catch {}
            }
            maskCtx.restore();
          }
        }
        maskCtx.restore();
      };

      const drawSingleAddedLayerToMask = (targetAl: AddedLayer) => {
        if (hiddenLayerIds.has(targetAl.id) || targetAl.shineConfig?.enabled) return;
        if (frameIdx < targetAl.inFrame || frameIdx > targetAl.outFrame) return;
        const tLt = getEffectiveTransform(targetAl.id, targetAl.assetKey, frameIdx);
        if (targetAl.copiedFrames && targetAl.copiedFrames.length > 0) {
          const cf = targetAl.copiedFrames[Math.min(frameIdx, targetAl.copiedFrames.length - 1)];
          if (!cf || (cf.a ?? 0) <= 0.001) return;
          const fAlpha = Math.max(0, Math.min(1, (cf.a ?? 1) * (tLt.opacity / 100) * docAlpha));
          if (fAlpha <= 0.001) return;
          const fw = cf.w > 0 ? cf.w : targetAl.width;
          const fh = cf.h > 0 ? cf.h : targetAl.height;
          const fx = cf.x || 0;
          const fy = cf.y || 0;
          const mat = computeSpriteFrameMatrix(cf, fw, fh, W, H, tLt, docT);
          maskCtx.save();
          maskCtx.globalAlpha = fAlpha;
          maskCtx.transform(mat[0], mat[1], mat[2], mat[3], mat[4], mat[5]);
          if (cf.clipPath) {
            try {
              maskCtx.clip(new Path2D(cf.clipPath), 'evenodd');
            } catch {}
          }
          maskCtx.drawImage(targetAl.originalBitmap || targetAl.bitmap, fx, fy, fw, fh);
          maskCtx.restore();
          drewAny = true;
        } else {
          const fAlpha = Math.max(0, Math.min(1, (tLt.opacity / 100) * docAlpha));
          if (fAlpha <= 0.001) return;
          const mat = computeAddedLayerFrameMatrix(targetAl.width, targetAl.height, W, H, tLt, docT);
          maskCtx.save();
          maskCtx.globalAlpha = fAlpha;
          maskCtx.transform(mat[0], mat[1], mat[2], mat[3], mat[4], mat[5]);
          maskCtx.drawImage(
            targetAl.originalBitmap || targetAl.bitmap,
            0,
            0,
            targetAl.width,
            targetAl.height
          );
          maskCtx.restore();
          drewAny = true;
        }
      };

      if (!targetLayerId || targetLayerId === 'DOCUMENT') {
        effectiveLayerOrder.forEach((lid) => {
          if (lid.startsWith('sprite_')) {
            drawSingleSpriteToMask(Number(lid.replace('sprite_', '')));
          }
        });
        addedLayers.forEach((l) => drawSingleAddedLayerToMask(l));
        return drewAny;
      }

      if (targetLayerId.startsWith('sprite_')) {
        const sIdx = Number(targetLayerId.replace('sprite_', ''));
        drawSingleSpriteToMask(sIdx);
        return drewAny;
      }

      if (targetLayerId.startsWith('merged_group_')) {
        const mg = mergedGroups.find((g) => g.id === targetLayerId);
        if (mg) {
          mg.spriteIds.forEach((sid) => {
            const sIdx = Number(sid.replace('sprite_', ''));
            drawSingleSpriteToMask(sIdx);
          });
        }
        return drewAny;
      }

      const targetAl = addedLayers.find((x) => x.id === targetLayerId);
      if (targetAl) {
        drawSingleAddedLayerToMask(targetAl);
        return drewAny;
      }

      return drewAny;
    };

    // 2. Render added decomposed image layers helper (supporting static/keyframed, copied SVGA sprite motion, and Shine clipPath + destination-in alpha layers)
    const drawSingleAddedLayer = (al: AddedLayer) => {
      if (hiddenLayerIds.has(al.id)) return;
      if (frameIdx < al.inFrame || frameIdx > al.outFrame) return;
      const lt = getEffectiveTransform(al.id, al.assetKey, frameIdx);

      // Compute optional targetDeltaMatrix if this is a Shine layer locked to a moving target layer
      let shineTargetDelta: [number, number, number, number, number, number] | null = null;
      if (
        al.shineConfig?.enabled &&
        al.shineConfig.followTargetLayerTransform &&
        al.shineConfig.targetLayerId &&
        al.shineConfig.targetLayerId !== 'DOCUMENT'
      ) {
        const refFrame = al.shineConfig.referenceFrame ?? 0;
        const matRef = resolveLayerWorldMatrixAtFrame(al.shineConfig.targetLayerId, refFrame);
        const matCur = resolveLayerWorldMatrixAtFrame(al.shineConfig.targetLayerId, frameIdx);
        if (matRef && matCur) {
          const invRef = invertAffine(matRef);
          if (invRef) {
            shineTargetDelta = multiplyAffine(matCur, invRef);
          }
        }
      }

      if (al.copiedFrames && al.copiedFrames.length > 0 && !al.shineConfig?.enabled) {
        const cf = al.copiedFrames[Math.min(frameIdx, al.copiedFrames.length - 1)];
        if (!cf || (cf.a ?? 0) <= 0.001) return;
        const finalAlpha = Math.max(
          0,
          Math.min(1, (cf.a ?? 1) * (lt.opacity / 100) * docAlpha)
        );
        if (finalAlpha <= 0.001) return;

        const fw = cf.w > 0 ? cf.w : al.width;
        const fh = cf.h > 0 ? cf.h : al.height;
        const fx = cf.x || 0;
        const fy = cf.y || 0;
        const mat = computeSpriteFrameMatrix(cf, fw, fh, W, H, lt, docT);

        for (const p of [
          { x: fx, y: fy },
          { x: fx + fw, y: fy },
          { x: fx + fw, y: fy + fh },
          { x: fx, y: fy + fh },
        ]) {
          const sx = mat[0] * p.x + mat[2] * p.y + mat[4];
          const sy = mat[1] * p.x + mat[3] * p.y + mat[5];
          if (sx < compMinX) compMinX = sx;
          if (sy < compMinY) compMinY = sy;
          if (sx > compMaxX) compMaxX = sx;
          if (sy > compMaxY) compMaxY = sy;
        }

        ctx.save();
        ctx.globalAlpha = finalAlpha;
        ctx.transform(mat[0], mat[1], mat[2], mat[3], mat[4], mat[5]);
        if (cf.clipPath) {
          try {
            const clipP = new Path2D(cf.clipPath);
            ctx.clip(clipP, 'evenodd');
          } catch {}
        }
        ctx.drawImage(al.originalBitmap || al.bitmap, fx, fy, fw, fh);
        ctx.restore();

        if (collectBounds && selectedTarget === al.id && !isAllLayersGrouped) {
          selectedBounds = {
            x: fx,
            y: fy,
            w: fw,
            h: fh,
            mat,
            label: `${al.name} (🎬 ${al.copiedFromKey || 'SVGA'})`,
          };
        }
      } else {
        const finalAlpha = Math.max(0, Math.min(1, (lt.opacity / 100) * docAlpha));
        if (finalAlpha <= 0.001) return;

        let mat: AffineMatrix;
        let drawX = 0;
        let drawY = 0;
        let drawW = al.width;
        let drawH = al.height;
        let frameSpriteAlpha = 1;
        let cfClipPath: string | undefined;

        if (al.copiedFrames && al.copiedFrames.length > 0) {
          const cf = al.copiedFrames[Math.min(frameIdx, al.copiedFrames.length - 1)];
          if (!cf || (cf.a ?? 0) <= 0.001) return;
          frameSpriteAlpha = cf.a ?? 1;
          cfClipPath = cf.clipPath;
          drawW = cf.w > 0 ? cf.w : al.width;
          drawH = cf.h > 0 ? cf.h : al.height;
          drawX = cf.x || 0;
          drawY = cf.y || 0;
          mat = computeSpriteFrameMatrix(cf, drawW, drawH, W, H, lt, DEFAULT_TRANSFORM);
          if (
            al.shineConfig?.enabled &&
            al.shineConfig.targetLayerId?.startsWith('sprite_')
          ) {
            const targetSIdx = Number(al.shineConfig.targetLayerId.replace('sprite_', ''));
            const parentGroup = spriteToGroupMap.get(targetSIdx);
            const groupT = parentGroup
              ? getEffectiveTransform(parentGroup.id, undefined, frameIdx)
              : DEFAULT_TRANSFORM;
            if (!isIdentityLayerTransform(groupT)) {
              const mGroup = buildPivotTransformMatrix(W / 2, H / 2, W / 2, H / 2, groupT);
              mat = multiplyAffine(mGroup, mat);
            }
          }
          if (!isIdentityLayerTransform(docT)) {
            const mDoc = buildPivotTransformMatrix(W / 2, H / 2, W / 2, H / 2, docT);
            mat = multiplyAffine(mDoc, mat);
          }
        } else {
          mat = computeAddedLayerFrameMatrix(al.width, al.height, W, H, lt, docT);
          if (
            al.shineConfig?.enabled &&
            al.shineConfig.shineSystemMode === 'layer_color_clone' &&
            al.shineConfig.followTargetLayerTransform &&
            shineTargetDelta &&
            al.shineConfig.targetLayerId &&
            al.shineConfig.targetLayerId !== 'DOCUMENT' &&
            al.shineConfig.targetLayerId !== al.id
          ) {
            mat = multiplyAffine(shineTargetDelta, mat);
          }
        }

        for (const p of [
          { x: drawX, y: drawY },
          { x: drawX + drawW, y: drawY },
          { x: drawX + drawW, y: drawY + drawH },
          { x: drawX, y: drawY + drawH },
        ]) {
          const sx = mat[0] * p.x + mat[2] * p.y + mat[4];
          const sy = mat[1] * p.x + mat[3] * p.y + mat[5];
          if (sx < compMinX) compMinX = sx;
          if (sy < compMinY) compMinY = sy;
          if (sx > compMaxX) compMaxX = sx;
          if (sy > compMaxY) compMaxY = sy;
        }

        if (al.shineConfig?.enabled) {
          if (!shineCompCanvasRef.current) {
            shineCompCanvasRef.current = document.createElement('canvas');
          }
          const compC = shineCompCanvasRef.current;
          if (compC.width !== W || compC.height !== H) {
            compC.width = W;
            compC.height = H;
          }
          const compCtx = compC.getContext('2d');
          if (compCtx) {
            compCtx.clearRect(0, 0, W, H);
            compCtx.save();
            compCtx.transform(mat[0], mat[1], mat[2], mat[3], mat[4], mat[5]);
            if (cfClipPath) {
              try {
                compCtx.clip(new Path2D(cfClipPath), 'evenodd');
              } catch {}
            }
            compCtx.drawImage(al.originalBitmap || al.bitmap, drawX, drawY, drawW, drawH);
            compCtx.restore();

            if (!shineMaskCanvasRef.current) {
              shineMaskCanvasRef.current = document.createElement('canvas');
            }
            if (!shineScratchCanvasRef.current) {
              shineScratchCanvasRef.current = document.createElement('canvas');
            }
            const maskC = shineMaskCanvasRef.current;
            if (maskC.width !== W || maskC.height !== H) {
              maskC.width = W;
              maskC.height = H;
            }
            const maskCtx = maskC.getContext('2d');

            if (al.shineConfig.shineSystemMode === 'layer_color_clone') {
              if (maskCtx) {
                const cloneRes = applyCloneLayerShineMaskToCanvas({
                  compCtx,
                  maskCanvas: maskC,
                  maskCtx,
                  scratchCanvas: shineScratchCanvasRef.current,
                  config: al.shineConfig,
                  currentFrame: frameIdx,
                  totalFrames,
                  canvasW: W,
                  canvasH: H,
                  targetDeltaMatrix: shineTargetDelta,
                });
                if (cloneRes.visible && cloneRes.opacityMultiplier > 0.001) {
                  ctx.save();
                  ctx.globalAlpha = Math.max(
                    0,
                    Math.min(1, finalAlpha * frameSpriteAlpha * cloneRes.opacityMultiplier)
                  );
                  ctx.globalCompositeOperation = al.shineConfig.blendMode || 'source-over';
                  ctx.drawImage(compC, 0, 0);
                  ctx.restore();
                }
              }
            } else {
              if (maskCtx) {
                const useExactAlpha = al.shineConfig.exactLayerAlphaMask !== false;
                let hasMaskPixels = false;
                if (useExactAlpha) {
                  hasMaskPixels = drawTargetAlphaMaskAtCurrentFrame(
                    maskCtx,
                    al.shineConfig.targetLayerId
                  );
                } else {
                  maskCtx.clearRect(0, 0, W, H);
                }

                const hasFinalMatte = applySmartSoftFeatherMatteToMaskCanvas({
                  maskCanvas: maskC,
                  maskCtx,
                  scratchCanvas: shineScratchCanvasRef.current,
                  config: al.shineConfig,
                  targetDeltaMatrix: shineTargetDelta,
                  hasTargetMaskPixels: hasMaskPixels,
                  shineCanvas: compC,
                  shineCtx: compCtx,
                });

                if (hasFinalMatte) {
                  compCtx.save();
                  compCtx.globalCompositeOperation = 'destination-in';
                  compCtx.drawImage(maskC, 0, 0);
                  compCtx.restore();
                }
              }

              ctx.save();
              ctx.globalAlpha = Math.max(0, Math.min(1, finalAlpha * frameSpriteAlpha));
              ctx.globalCompositeOperation = al.shineConfig.blendMode || 'screen';
              ctx.drawImage(compC, 0, 0);
              ctx.restore();
            }
          }

          if (collectBounds && selectedTarget === al.id && !isAllLayersGrouped) {
            selectedBounds = {
              x: drawX,
              y: drawY,
              w: drawW,
              h: drawH,
              mat,
              label: al.name,
            };
          }
        } else {
          ctx.save();
          ctx.globalAlpha = finalAlpha;
          ctx.transform(mat[0], mat[1], mat[2], mat[3], mat[4], mat[5]);
          ctx.drawImage(al.originalBitmap || al.bitmap, 0, 0, al.width, al.height);
          ctx.restore();

          if (collectBounds && selectedTarget === al.id && !isAllLayersGrouped) {
            selectedBounds = {
              x: 0,
              y: 0,
              w: al.width,
              h: al.height,
              mat,
              label: al.name,
            };
          }
        }
      }
    };

    // 3. Render added decomposed shape / path / text layers helper
    const drawSingleShape = (sh: ShapeObject) => {
      if (hiddenLayerIds.has(sh.id)) return;
      if (frameIdx < sh.inFrame || frameIdx > sh.outFrame) return;
      const lt = getEffectiveTransform(sh.id, sh.assetKey, frameIdx);
      const finalAlpha = Math.max(0, Math.min(1, (lt.opacity / 100) * docAlpha));
      if (finalAlpha <= 0.001) return;

      const mat = computeAddedLayerFrameMatrix(sh.w, sh.h, W, H, lt, docT);

      for (const p of [
        { x: 0, y: 0 },
        { x: sh.w, y: 0 },
        { x: sh.w, y: sh.h },
        { x: 0, y: sh.h },
      ]) {
        const sx = mat[0] * p.x + mat[2] * p.y + mat[4];
        const sy = mat[1] * p.x + mat[3] * p.y + mat[5];
        if (sx < compMinX) compMinX = sx;
        if (sy < compMinY) compMinY = sy;
        if (sx > compMaxX) compMaxX = sx;
        if (sy > compMaxY) compMaxY = sy;
      }

      ctx.save();
      ctx.globalAlpha = finalAlpha;
      ctx.transform(mat[0], mat[1], mat[2], mat[3], mat[4], mat[5]);

      const sw = Math.max(0, sh.strokeWidth ?? 2);
      const pad = Math.ceil(sw / 2) + 2;
      ctx.fillStyle = sh.color + (sh.type === 'text' ? '' : '66');
      ctx.strokeStyle = sh.strokeColor || sh.color;
      ctx.lineWidth = sw;

      if (sh.type === 'rectangle') {
        ctx.fillRect(pad, pad, Math.max(2, sh.w - pad * 2), Math.max(2, sh.h - pad * 2));
        if (sw > 0)
          ctx.strokeRect(pad, pad, Math.max(2, sh.w - pad * 2), Math.max(2, sh.h - pad * 2));
      } else if (sh.type === 'ellipse') {
        ctx.beginPath();
        ctx.ellipse(
          sh.w / 2,
          sh.h / 2,
          Math.max(2, sh.w / 2 - pad),
          Math.max(2, sh.h / 2 - pad),
          0,
          0,
          Math.PI * 2
        );
        ctx.fill();
        if (sw > 0) ctx.stroke();
      } else if (sh.type === 'polygon') {
        ctx.beginPath();
        const cx = sh.w / 2;
        const cy = sh.h / 2;
        const r = Math.max(4, Math.min(sh.w, sh.h) / 2 - pad);
        for (let i = 0; i < 6; i++) {
          const ang = (i * Math.PI) / 3 - Math.PI / 2;
          const px = cx + r * Math.cos(ang);
          const py = cy + r * Math.sin(ang);
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        if (sw > 0) ctx.stroke();
      } else if (sh.type === 'path' && sh.points && sh.points.length >= 2) {
        ctx.beginPath();
        sh.points.forEach((pt, idx) => {
          const lx = pt.x - sh.x;
          const ly = pt.y - sh.y;
          if (idx === 0) ctx.moveTo(lx, ly);
          else ctx.lineTo(lx, ly);
        });
        if (sh.points.length >= 3) ctx.closePath();
        ctx.fill();
        if (sw > 0) ctx.stroke();
      } else if (sh.type === 'text') {
        const fSize = sh.fontSize || 32;
        ctx.font = `bold ${fSize}px Inter, system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        if (sw > 0) {
          ctx.lineWidth = sw;
          ctx.strokeText(sh.text || sh.name, sh.w / 2, sh.h / 2);
        }
        ctx.fillStyle = sh.color;
        ctx.fillText(sh.text || sh.name, sh.w / 2, sh.h / 2);
      }

      ctx.restore();

      if (collectBounds && selectedTarget === sh.id && !isAllLayersGrouped) {
        selectedBounds = {
          x: 0,
          y: 0,
          w: sh.w,
          h: sh.h,
          mat,
          label: sh.name,
        };
      }
    };

    // 4. Render all project layers in true visual stacking order
    for (const lid of effectiveLayerOrder) {
      if (lid.startsWith('sprite_')) {
        const sIdx = Number(lid.replace('sprite_', ''));
        if (!Number.isNaN(sIdx) && movie.sp[sIdx]) {
          drawSingleSprite(sIdx);
        }
      } else if (lid.startsWith('layer_')) {
        const al = addedLayers.find((l) => l.id === lid);
        if (al) {
          drawSingleAddedLayer(al);
        }
      } else if (lid.startsWith('shape_')) {
        const sh = shapes.find((s) => s.id === lid);
        if (sh) {
          drawSingleShape(sh);
        }
      }
    }

    return { compMinX, compMinY, compMaxX, compMaxY, selectedBounds, docT };
  },
  [
    movie,
    bitmaps,
    thumbs,
    getEffectiveTransform,
    hiddenLayerIds,
    deletedSpriteIndices,
    spriteFrameRanges,
    addedLayers,
    shapes,
    selectedTarget,
    canvasW,
    canvasH,
    totalFrames,
    mergedGroups,
    isAllLayersGrouped,
    effectiveLayerOrder,
    stageBgIncludeInExport,
    stageBgMode,
    stageBgColor,
    stageBgMediaType,
    stageBgFit,
    stageBgOpacity,
  ]
);

  // Canvas 2D Render Loop
  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;

    const W = canvasW;
    const H = canvasH;
    if (cv.width !== W) cv.width = W;
    if (cv.height !== H) cv.height = H;
    ctx.clearRect(0, 0, W, H);

    let { compMinX, compMinY, compMaxX, compMaxY, selectedBounds, docT } =
      renderCompositeFrameToContext(ctx, W, H, currentFrame, true);

    // 4. Render interactive Pen tool draft points on stage
    if (activeTool === 'Pen' && penDraftPoints.length > 0) {
      ctx.save();
      ctx.strokeStyle = '#a78bfa';
      ctx.fillStyle = 'rgba(124, 92, 255, 0.25)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      penDraftPoints.forEach((pt, i) => {
        if (i === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      });
      if (penDraftPoints.length >= 3) {
        ctx.closePath();
        ctx.fill();
      }
      ctx.stroke();
      for (const pt of penDraftPoints) {
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#7c5cff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }

    // 4b. Render interactive Shine Mask Contour Points & Motion Path Waypoints on stage
    // Only draw the specific overlay that matches shineEditSubmode (and hide during playback)
    shineHandlesRef.current = [];
    const activeShineLayer = addedLayers.find(
      (l) => l.id === selectedTarget && l.shineConfig?.enabled
    );
    if (
      activeShineLayer &&
      activeShineLayer.shineConfig &&
      !isAllLayersGrouped &&
      !playing &&
      shineEditSubmode !== 'none'
    ) {
      const sc = activeShineLayer.shineConfig;
      const nextHandles: typeof shineHandlesRef.current = [];

      ctx.save();
      if (shineEditSubmode === 'mask_points') {
        // Draw Mask Contours (Cyan for outer mask, Purple dashed for inner cutout hole)
        sc.maskContours.forEach((contour, cIdx) => {
          if (!contour || contour.length === 0) return;
          const isInner = cIdx > 0;
          ctx.beginPath();
          contour.forEach((pt, pIdx) => {
            if (pIdx === 0) ctx.moveTo(pt.x, pt.y);
            else ctx.lineTo(pt.x, pt.y);
          });
          if (contour.length >= 3) ctx.closePath();
          ctx.strokeStyle = isInner ? '#c084fc' : '#38bdf8';
          ctx.lineWidth = 1.8;
          ctx.setLineDash(isInner ? [4, 4] : [6, 4]);
          ctx.stroke();
          ctx.setLineDash([]);

          contour.forEach((pt, pIdx) => {
            nextHandles.push({
              kind: 'mask',
              contourIdx: cIdx,
              pointIdx: pIdx,
              x: pt.x,
              y: pt.y,
            });
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, 5, 0, Math.PI * 2);
            ctx.fillStyle = isInner ? '#a855f7' : '#0284c7';
            ctx.fill();
            ctx.lineWidth = 1.6;
            ctx.strokeStyle = '#ffffff';
            ctx.stroke();
          });
        });
      }

      if (shineEditSubmode === 'motion_points' && sc.motionPoints && sc.motionPoints.length > 0) {
        ctx.beginPath();
        sc.motionPoints.forEach((pt, idx) => {
          if (idx === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        });
        ctx.strokeStyle = '#a78bfa';
        ctx.lineWidth = 2.2;
        ctx.setLineDash([5, 3]);
        ctx.stroke();
        ctx.setLineDash([]);

        // Draw directional arrow head on each motion segment
        for (let i = 0; i < sc.motionPoints.length - 1; i++) {
          const pA = sc.motionPoints[i];
          const pB = sc.motionPoints[i + 1];
          const midX = (pA.x + pB.x) / 2;
          const midY = (pA.y + pB.y) / 2;
          const ang = Math.atan2(pB.y - pA.y, pB.x - pA.x);
          ctx.save();
          ctx.translate(midX, midY);
          ctx.rotate(ang);
          ctx.beginPath();
          ctx.moveTo(6, 0);
          ctx.lineTo(-5, -4.5);
          ctx.lineTo(-5, 4.5);
          ctx.closePath();
          ctx.fillStyle = '#c084fc';
          ctx.fill();
          ctx.restore();
        }

        sc.motionPoints.forEach((pt, idx) => {
          nextHandles.push({
            kind: 'motion',
            contourIdx: 0,
            pointIdx: idx,
            x: pt.x,
            y: pt.y,
          });
          const isStart = idx === 0;
          const isEnd = idx === sc.motionPoints.length - 1 && sc.motionPoints.length > 1;
          const r = 7;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
          ctx.fillStyle = isStart ? '#8b5cf6' : isEnd ? '#f43f5e' : '#a78bfa';
          ctx.fill();
          ctx.lineWidth = 2;
          ctx.strokeStyle = '#ffffff';
          ctx.stroke();

          ctx.fillStyle = '#ffffff';
          ctx.font = 'bold 8.5px Inter, system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(`P${idx + 1}`, pt.x, pt.y);
        });
      }
      ctx.restore();
      shineHandlesRef.current = nextHandles;
    }

    // 5. Render editor selection bounding box overlay (not exported into SVGA)
    if (selectedTarget.startsWith('merged_group_')) {
      const mg = mergedGroups.find((g) => g.id === selectedTarget);
      if (mg) {
        let groupMinX = Infinity;
        let groupMinY = Infinity;
        let groupMaxX = -Infinity;
        let groupMaxY = -Infinity;

        movie.sp.forEach((s, idx) => {
          const spriteId = `sprite_${idx}`;
          if (!mg.spriteIds.includes(spriteId) || deletedSpriteIndices.has(idx) || hiddenLayerIds.has(spriteId)) return;
          const resolved = resolveSpriteFrameAt(s, currentFrame, totalFrames, spriteFrameRanges[idx]);
          const f = resolved.frameObj;
          if (!f || !resolved.visible || f.a <= 0.001) return;

          const bm = s.key ? bitmaps[s.key] : undefined;
          const assetW = bm?.width || thumbs[s.key]?.w || f.w || W;
          const assetH = bm?.height || thumbs[s.key]?.h || f.h || H;
          const lt = getEffectiveTransform(spriteId, s.key, currentFrame);
          const groupT = getEffectiveTransform(mg.id, undefined, currentFrame);

          let mat = computeSpriteFrameMatrix(f, assetW, assetH, W, H, lt, DEFAULT_TRANSFORM);
          if (!isIdentityLayerTransform(groupT)) {
            const mGroup = buildPivotTransformMatrix(W / 2, H / 2, W / 2, H / 2, groupT);
            mat = multiplyAffine(mGroup, mat);
          }
          if (!isIdentityLayerTransform(docT)) {
            const mDoc = buildPivotTransformMatrix(W / 2, H / 2, W / 2, H / 2, docT);
            mat = multiplyAffine(mDoc, mat);
          }

          const fw = f.w > 0 ? f.w : assetW;
          const fh = f.h > 0 ? f.h : assetH;
          const fx = f.x || 0;
          const fy = f.y || 0;
          for (const p of [
            { x: fx, y: fy },
            { x: fx + fw, y: fy },
            { x: fx + fw, y: fy + fh },
            { x: fx, y: fy + fh },
          ]) {
            const sx = mat[0] * p.x + mat[2] * p.y + mat[4];
            const sy = mat[1] * p.x + mat[3] * p.y + mat[5];
            if (sx < groupMinX) groupMinX = sx;
            if (sy < groupMinY) groupMinY = sy;
            if (sx > groupMaxX) groupMaxX = sx;
            if (sy > groupMaxY) groupMaxY = sy;
          }
        });

        if (Number.isFinite(groupMinX) && Number.isFinite(groupMaxX) && groupMinX < groupMaxX && groupMinY < groupMaxY) {
          selectedBounds = {
            x: groupMinX,
            y: groupMinY,
            w: groupMaxX - groupMinX,
            h: groupMaxY - groupMinY,
            mat: [1, 0, 0, 1, 0, 0],
            label: mg.name,
          };
        }
      }
    } else if (isAllLayersGrouped || selectedTarget === 'GROUP_ALL') {
      const hasContent = Number.isFinite(compMinX) && Number.isFinite(compMaxX) && compMinX < compMaxX && compMinY < compMaxY;
      const totalLayers = movie.sp.length + addedLayers.length + shapes.length;
      const bX = hasContent ? Math.max(0, compMinX) : 0;
      const bY = hasContent ? Math.max(0, compMinY) : 0;
      const bW = hasContent ? Math.min(W - bX, compMaxX - compMinX) : W;
      const bH = hasContent ? Math.min(H - bY, compMaxY - compMinY) : H;
      selectedBounds = {
        x: bX,
        y: bY,
        w: Math.max(20, bW),
        h: Math.max(20, bH),
        mat: [1, 0, 0, 1, 0, 0],
        label: `📁 مجموعة كل الطبقات (${totalLayers} طبقة)`,
      };
    } else if (!selectedBounds && selectedTarget === 'DOCUMENT') {
      const docT = getEffectiveTransform('DOCUMENT', undefined, currentFrame);
      const mat = buildPivotTransformMatrix(W / 2, H / 2, W / 2, H / 2, docT);
      selectedBounds = {
        x: 0,
        y: 0,
        w: W,
        h: H,
        mat,
        label: docName,
      };
    }

    if (selectedBounds) {
      const b = selectedBounds as {
        x: number;
        y: number;
        w: number;
        h: number;
        mat: [number, number, number, number, number, number];
        label: string;
      };
      const corners = [
        { handle: 'tl' as const, x: b.x, y: b.y },
        { handle: 'tr' as const, x: b.x + b.w, y: b.y },
        { handle: 'br' as const, x: b.x + b.w, y: b.y + b.h },
        { handle: 'bl' as const, x: b.x, y: b.y + b.h },
      ].map((pt) => ({
        handle: pt.handle,
        x: b.mat[0] * pt.x + b.mat[2] * pt.y + b.mat[4],
        y: b.mat[1] * pt.x + b.mat[3] * pt.y + b.mat[5],
      }));

      const midpoints = [
        { handle: 'tm' as const, x: (corners[0].x + corners[1].x) / 2, y: (corners[0].y + corners[1].y) / 2 },
        { handle: 'mr' as const, x: (corners[1].x + corners[2].x) / 2, y: (corners[1].y + corners[2].y) / 2 },
        { handle: 'bm' as const, x: (corners[2].x + corners[3].x) / 2, y: (corners[2].y + corners[3].y) / 2 },
        { handle: 'ml' as const, x: (corners[3].x + corners[0].x) / 2, y: (corners[3].y + corners[0].y) / 2 },
      ];

      const center = {
        x: (corners[0].x + corners[2].x) / 2,
        y: (corners[0].y + corners[2].y) / 2,
      };

      activeHandlesRef.current = [
        { handle: 'tl', x: corners[0].x, y: corners[0].y, cursor: 'nwse-resize' },
        { handle: 'tr', x: corners[1].x, y: corners[1].y, cursor: 'nesw-resize' },
        { handle: 'br', x: corners[2].x, y: corners[2].y, cursor: 'nwse-resize' },
        { handle: 'bl', x: corners[3].x, y: corners[3].y, cursor: 'nesw-resize' },
        { handle: 'tm', x: midpoints[0].x, y: midpoints[0].y, cursor: 'ns-resize' },
        { handle: 'mr', x: midpoints[1].x, y: midpoints[1].y, cursor: 'ew-resize' },
        { handle: 'bm', x: midpoints[2].x, y: midpoints[2].y, cursor: 'ns-resize' },
        { handle: 'ml', x: midpoints[3].x, y: midpoints[3].y, cursor: 'ew-resize' },
      ];
      activeCenterRef.current = center;

      ctx.save();
      ctx.strokeStyle = '#7c5cff';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      corners.forEach((pt, i) => {
        if (i === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      });
      ctx.closePath();
      ctx.stroke();

      // Shadow for interactive handles
      ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
      ctx.shadowBlur = 4;
      ctx.shadowOffsetX = 1;
      ctx.shadowOffsetY = 1;

      // Draw 4 corner handles
      for (const pt of corners) {
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#7c5cff';
        ctx.lineWidth = 2;
        ctx.fillRect(pt.x - 5, pt.y - 5, 10, 10);
        ctx.strokeRect(pt.x - 5, pt.y - 5, 10, 10);
      }

      // Draw 4 edge midpoints
      ctx.shadowBlur = 0;
      for (const pt of midpoints) {
        ctx.fillStyle = '#f3e8ff';
        ctx.strokeStyle = '#8b5cf6';
        ctx.lineWidth = 1.5;
        ctx.fillRect(pt.x - 3.5, pt.y - 3.5, 7, 7);
        ctx.strokeRect(pt.x - 3.5, pt.y - 3.5, 7, 7);
      }

      ctx.restore();
    } else {
      activeHandlesRef.current = [];
      activeCenterRef.current = null;
    }

    // 6. Render mouse-dragged Crop / Cut selection marquee overlay
    if (cropRect && cropRect.w >= 2 && cropRect.h >= 2) {
      ctx.save();
      ctx.fillStyle = 'rgba(124, 92, 255, 0.16)';
      ctx.strokeStyle = '#a78bfa';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      ctx.fillRect(cropRect.x, cropRect.y, cropRect.w, cropRect.h);
      ctx.strokeRect(cropRect.x, cropRect.y, cropRect.w, cropRect.h);
      ctx.setLineDash([]);
      ctx.fillStyle = '#09090d';
      ctx.fillRect(cropRect.x, Math.max(0, cropRect.y - 18), 86, 17);
      ctx.fillStyle = '#c084fc';
      ctx.font = 'bold 10px Inter, sans-serif';
      ctx.fillText(
        `✂ ${Math.round(cropRect.w)}×${Math.round(cropRect.h)}`,
        cropRect.x + 4,
        Math.max(12, cropRect.y - 6)
      );
      ctx.restore();
    }

    ctx.globalAlpha = 1;
  }, [
    renderCompositeFrameToContext,
    movie,
    bitmaps,
    thumbs,
    currentFrame,
    getEffectiveTransform,
    hiddenLayerIds,
    deletedSpriteIndices,
    spriteFrameRanges,
    addedLayers,
    shapes,
    activeTool,
    penDraftPoints,
    selectedTarget,
    cropRect,
    canvasW,
    canvasH,
    totalFrames,
    mergedGroups,
    isAllLayersGrouped,
    shineEditSubmode,
    docName,
  ]);

  const activeLayerTransform: LayerTransform = useMemo(() => {
    return getEffectiveTransform(selectedTarget, selectedAssetKey || undefined, currentFrame);
  }, [getEffectiveTransform, selectedTarget, selectedAssetKey, currentFrame]);

  // Helper to sync updated transform properties into any active per-property keyframe tracks
  const syncKeyframePatch = useCallback(
    (targetId: string, effectiveAfterPatch: LayerTransform, patch: Partial<LayerTransform>) => {
      setLayerKeyframes((prev) => {
        const pkf = prev[targetId];
        if (!pkf) return prev;
        let changed = false;
        const nextPkf: LayerPropertyKeyframes = { ...pkf };

        if (
          (patch.x !== undefined || patch.y !== undefined) &&
          pkf.position &&
          Object.keys(pkf.position).length > 0
        ) {
          nextPkf.position = {
            ...pkf.position,
            [currentFrame]: { x: effectiveAfterPatch.x, y: effectiveAfterPatch.y },
          };
          changed = true;
        }
        if (
          (patch.sx !== undefined || patch.sy !== undefined) &&
          pkf.scale &&
          Object.keys(pkf.scale).length > 0
        ) {
          nextPkf.scale = {
            ...pkf.scale,
            [currentFrame]: { sx: effectiveAfterPatch.sx, sy: effectiveAfterPatch.sy },
          };
          changed = true;
        }
        if (
          patch.rotation !== undefined &&
          pkf.rotation &&
          Object.keys(pkf.rotation).length > 0
        ) {
          nextPkf.rotation = {
            ...pkf.rotation,
            [currentFrame]: effectiveAfterPatch.rotation,
          };
          changed = true;
        }
        if (
          patch.zoom !== undefined &&
          pkf.zoom &&
          Object.keys(pkf.zoom).length > 0
        ) {
          nextPkf.zoom = {
            ...pkf.zoom,
            [currentFrame]: effectiveAfterPatch.zoom ?? 100,
          };
          changed = true;
        }
        if (patch.opacity !== undefined && pkf.opacity && Object.keys(pkf.opacity).length > 0) {
          nextPkf.opacity = {
            ...pkf.opacity,
            [currentFrame]: effectiveAfterPatch.opacity,
          };
          changed = true;
        }
        return changed ? { ...prev, [targetId]: nextPkf } : prev;
      });
    },
    [currentFrame]
  );

  const updateLayerTransformById = useCallback(
    (
      targetId: string,
      assetKey: string | null,
      patch: Partial<LayerTransform>,
      actionDesc?: string
    ) => {
      const currentEff = getEffectiveTransform(targetId, assetKey || undefined, currentFrame);
      const mergedEff: LayerTransform = { ...currentEff, ...patch };

      if (targetId === 'DOCUMENT' || targetId === 'GROUP_ALL') {
        setDocTransform((prev) => {
          const next = { ...prev, ...patch };
          pushHistory(next, layerTransforms, hiddenLayerIds, deletedSpriteIndices);
          return next;
        });
        syncKeyframePatch('DOCUMENT', mergedEff, patch);
        if (actionDesc)
          setLastAction(`${actionDesc} (${targetId === 'GROUP_ALL' ? 'مجموعة كل الطبقات' : docName})`);
        return;
      }

      if (targetId.startsWith('merged_group_')) {
        const nextGroups = mergedGroups.map((g) =>
          g.id === targetId ? { ...g, transform: { ...g.transform, ...patch } } : g
        );
        setMergedGroups(nextGroups);
        syncKeyframePatch(targetId, mergedEff, patch);
        pushHistory(docTransform, layerTransforms, hiddenLayerIds, deletedSpriteIndices, {
          mergedGroups: nextGroups,
        });
        const gName = mergedGroups.find((g) => g.id === targetId)?.name || targetId;
        if (actionDesc) setLastAction(`${actionDesc} (${gName})`);
        return;
      }

      const addedIdx = addedLayers.findIndex((l) => l.id === targetId);
      if (addedIdx >= 0) {
        const updatedTransform = { ...addedLayers[addedIdx].transform, ...patch };
        const nextAdded = addedLayers.map((l, i) =>
          i === addedIdx
            ? {
                ...l,
                transform: updatedTransform,
                shineConfig:
                  l.shineConfig && patch.opacity !== undefined
                    ? { ...l.shineConfig, shineOpacity: patch.opacity }
                    : l.shineConfig,
              }
            : l
        );
        const nextLayerMap = { ...layerTransforms, [targetId]: updatedTransform };
        setAddedLayers(nextAdded);
        setLayerTransforms(nextLayerMap);
        syncKeyframePatch(targetId, mergedEff, patch);
        pushHistory(docTransform, nextLayerMap, hiddenLayerIds, deletedSpriteIndices, {
          addedLayers: nextAdded,
        });
        if (actionDesc) setLastAction(`${actionDesc} (${addedLayers[addedIdx].name})`);
        return;
      }

      const shapeIdx = shapes.findIndex((s) => s.id === targetId);
      if (shapeIdx >= 0) {
        const updatedTransform = { ...shapes[shapeIdx].transform, ...patch };
        const nextShapes = shapes.map((s, i) =>
          i === shapeIdx ? { ...s, transform: updatedTransform } : s
        );
        const nextLayerMap = { ...layerTransforms, [targetId]: updatedTransform };
        setShapes(nextShapes);
        setLayerTransforms(nextLayerMap);
        syncKeyframePatch(targetId, mergedEff, patch);
        pushHistory(docTransform, nextLayerMap, hiddenLayerIds, deletedSpriteIndices, {
          shapes: nextShapes,
        });
        if (actionDesc) setLastAction(`${actionDesc} (${shapes[shapeIdx].name})`);
        return;
      }

      // SVGA Sprite layer (`sprite_${idx}`)
      setLayerTransforms((prev) => {
        const cur =
          prev[targetId] ||
          (assetKey ? prev[assetKey] : undefined) || { ...DEFAULT_TRANSFORM };
        const next = { ...cur, ...patch };
        let nextMap: Record<string, LayerTransform>;
        if (applyScope === 'all' && assetKey) {
          nextMap = { ...prev, [assetKey]: next };
          movie.sp.forEach((sp, idx) => {
            if (sp.key === assetKey) {
              nextMap[`sprite_${idx}`] = { ...(prev[`sprite_${idx}`] || cur), ...patch };
            }
          });
        } else {
          nextMap = { ...prev, [targetId]: next };
        }
        pushHistory(docTransform, nextMap, hiddenLayerIds, deletedSpriteIndices);
        return nextMap;
      });

      syncKeyframePatch(targetId, mergedEff, patch);
      if (actionDesc) setLastAction(`${actionDesc} (${assetKey || targetId})`);
    },
    [
      getEffectiveTransform,
      currentFrame,
      addedLayers,
      shapes,
      applyScope,
      movie.sp,
      docTransform,
      layerTransforms,
      hiddenLayerIds,
      deletedSpriteIndices,
      docName,
      pushHistory,
      syncKeyframePatch,
    ]
  );

  // Import image and automatically adjust project canvas dimensions (W x H) to original image size
  const handleImportImageWithOriginalDimensions = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const files = e.target.files;
      if (!files || files.length === 0) return;
      const file = files[0];
      try {
        const arrayBuffer = await file.arrayBuffer();
        const rawBlob = new Blob([arrayBuffer], { type: file.type || 'image/png' });
        const bitmap = await createImageBitmap(rawBlob);
        const origW = bitmap.width;
        const origH = bitmap.height;

        // 1. Update project canvas dimensions to match original image size
        setMovie((m) => ({
          ...m,
          w: origW,
          h: origH,
        }));
        setCustomCanvasW(origW);
        setCustomCanvasH(origH);

        // 2. Create canvas PNG blob & dataUrl
        const canvas = document.createElement('canvas');
        canvas.width = origW;
        canvas.height = origH;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(bitmap, 0, 0);
        }
        const pngBlob: Blob | null = await new Promise((r) => canvas.toBlob(r, 'image/png'));
        const pngBytes = pngBlob
          ? new Uint8Array(await pngBlob.arrayBuffer())
          : new Uint8Array(arrayBuffer);
        const dataUrl = canvas.toDataURL('image/png');

        // 3. Add as new layer at 100% scale (0,0)
        const newId = `layer_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        const newAssetKey = `user_img_${Date.now().toString(36)}`;
        const newLayer: AddedLayer = {
          id: newId,
          assetKey: newAssetKey,
          name: file.name.replace(/\.[^/.]+$/, ''),
          bitmap,
          originalBitmap: bitmap,
          originalWidth: origW,
          originalHeight: origH,
          pngBytes,
          dataUrl,
          width: origW,
          height: origH,
          bytes: pngBytes.byteLength,
          transform: {
            x: 0,
            y: 0,
            sx: 100,
            sy: 100,
            rotation: 0,
            opacity: 100,
            zoom: 100,
          },
          inFrame: 0,
          outFrame: Math.max(0, totalFrames - 1),
        };

        const nextAdded = [...addedLayers, newLayer];
        setAddedLayers(nextAdded);
        setSelectedTarget(newId);
        setSelectedAssetKey(null);

        pushHistory(docTransform, layerTransforms, hiddenLayerIds, deletedSpriteIndices, {
          addedLayers: nextAdded,
        });

        setLastAction(`📐 تم استدعاء الصورة (${file.name}) وتحديد مقاسات المشروع عليها تلقائياً (${origW} × ${origH}px)`);
        setProjectSizeModalOpen(false);
      } catch (err) {
        console.error('Failed to import image with original dimensions:', err);
        setLastAction('خطأ أثناء استدعاء الصورة للقياسات الأصلية');
      } finally {
        if (e.target) e.target.value = '';
      }
    },
    [totalFrames, addedLayers, docTransform, layerTransforms, hiddenLayerIds, deletedSpriteIndices, pushHistory]
  );

  // Apply original image dimensions of currently selected layer to project canvas
  const handleSetCanvasToSelectedImageOriginalDimensions = useCallback(() => {
    const selLayer = addedLayers.find((l) => l.id === selectedTarget);
    if (!selLayer) {
      setLastAction('يرجى تحديد طبقة صورة أولاً لتطبيق مقاساتها الأصلية');
      return;
    }
    const targetW = selLayer.originalWidth || selLayer.width;
    const targetH = selLayer.originalHeight || selLayer.height;

    setMovie((m) => ({
      ...m,
      w: targetW,
      h: targetH,
    }));
    setCustomCanvasW(targetW);
    setCustomCanvasH(targetH);

    setLastAction(`📐 تم تطبيق المقاسات الأصلية للصورة (${selLayer.name}) على المشروع (${targetW} × ${targetH}px)`);
    setProjectSizeModalOpen(false);
  }, [addedLayers, selectedTarget]);

  const updateActiveTransform = (patch: Partial<LayerTransform>, actionDesc?: string) => {
    updateLayerTransformById(selectedTarget, selectedAssetKey, patch, actionDesc);
  };

  // Toggle per-property keyframe point (`position` | `scale` | `rotation` | `opacity` | `all`)
  const handleTogglePropertyKeyframe = useCallback(
    (targetId: string, prop: AnimatableProperty | 'all', atFrame?: number) => {
      const frame = atFrame ?? currentFrame;
      const currentT = getEffectiveTransform(
        targetId,
        targetId === selectedTarget ? selectedAssetKey || undefined : undefined,
        frame
      );

      setLayerKeyframes((prev) => {
        const existing: LayerPropertyKeyframes = prev[targetId] || {};
        const nextForLayer: LayerPropertyKeyframes = {
          position: { ...(existing.position || {}) },
          scale: { ...(existing.scale || {}) },
          rotation: { ...(existing.rotation || {}) },
          zoom: { ...(existing.zoom || {}) },
          opacity: { ...(existing.opacity || {}) },
        };

        if (prop === 'all') {
          const anyAtF =
            nextForLayer.position?.[frame] !== undefined ||
            nextForLayer.scale?.[frame] !== undefined ||
            nextForLayer.rotation?.[frame] !== undefined ||
            nextForLayer.zoom?.[frame] !== undefined ||
            nextForLayer.opacity?.[frame] !== undefined;
          if (anyAtF) {
            delete nextForLayer.position![frame];
            delete nextForLayer.scale![frame];
            delete nextForLayer.rotation![frame];
            delete nextForLayer.zoom![frame];
            delete nextForLayer.opacity![frame];
          } else {
            nextForLayer.position![frame] = { x: currentT.x, y: currentT.y };
            nextForLayer.scale![frame] = { sx: currentT.sx, sy: currentT.sy };
            nextForLayer.rotation![frame] = currentT.rotation;
            nextForLayer.zoom![frame] = currentT.zoom ?? 100;
            nextForLayer.opacity![frame] = currentT.opacity;
          }
        } else if (prop === 'position') {
          if (nextForLayer.position![frame] !== undefined) {
            delete nextForLayer.position![frame];
          } else {
            nextForLayer.position![frame] = { x: currentT.x, y: currentT.y };
          }
        } else if (prop === 'scale') {
          if (nextForLayer.scale![frame] !== undefined) {
            delete nextForLayer.scale![frame];
          } else {
            nextForLayer.scale![frame] = { sx: currentT.sx, sy: currentT.sy };
          }
        } else if (prop === 'rotation') {
          if (nextForLayer.rotation![frame] !== undefined) {
            delete nextForLayer.rotation![frame];
          } else {
            nextForLayer.rotation![frame] = currentT.rotation;
          }
        } else if (prop === 'zoom') {
          if (nextForLayer.zoom![frame] !== undefined) {
            delete nextForLayer.zoom![frame];
          } else {
            nextForLayer.zoom![frame] = currentT.zoom ?? 100;
          }
        } else if (prop === 'opacity') {
          if (nextForLayer.opacity![frame] !== undefined) {
            delete nextForLayer.opacity![frame];
          } else {
            nextForLayer.opacity![frame] = currentT.opacity;
          }
        }

        const updated = { ...prev, [targetId]: nextForLayer };
        pushHistory(docTransform, layerTransforms, hiddenLayerIds, deletedSpriteIndices, {
          layerKeyframes: updated,
        });
        return updated;
      });

      setExpandedTimelineLayerIds((prev) => {
        const next = new Set(prev);
        next.add(targetId);
        return next;
      });

      setLastAction(`نقطة تحريك (${prop}) للطبقة ${targetId} عند الفريم ${frame}`);
    },
    [
      currentFrame,
      getEffectiveTransform,
      selectedTarget,
      selectedAssetKey,
      docTransform,
      layerTransforms,
      hiddenLayerIds,
      deletedSpriteIndices,
      pushHistory,
    ]
  );

  // Start dragging or trimming a layer bar on the timeline with the mouse
  const handleStartLayerBarDrag = useCallback(
    (
      e: React.PointerEvent<HTMLElement>,
      layerId: string,
      mode: 'move' | 'trimStart' | 'trimEnd',
      currentIn: number,
      currentOut: number,
      currentOffset = 0
    ) => {
      const startClientX = e.clientX;
      const rulerEl = rulerRef.current;
      const trackWidth = Math.max(120, (rulerEl?.getBoundingClientRect().width || 600) - 36);
      const spanLen = Math.max(0, currentOut - currentIn);

      const onMove = (ev: PointerEvent) => {
        const dx = ev.clientX - startClientX;
        const deltaFrames = Math.round((dx / trackWidth) * Math.max(1, totalFrames - 1));

        let nextIn = currentIn;
        let nextOut = currentOut;
        let nextOffset = currentOffset;

        if (mode === 'move') {
          nextIn = Math.max(0, Math.min(totalFrames - 1 - spanLen, currentIn + deltaFrames));
          nextOut = nextIn + spanLen;
          nextOffset = currentOffset + (nextIn - currentIn);
        } else if (mode === 'trimStart') {
          nextIn = Math.max(0, Math.min(currentOut, currentIn + deltaFrames));
        } else if (mode === 'trimEnd') {
          nextOut = Math.max(currentIn, Math.min(totalFrames - 1, currentOut + deltaFrames));
        }

        if (layerId.startsWith('sprite_')) {
          const spIdx = Number(layerId.replace('sprite_', ''));
          if (Number.isFinite(spIdx)) {
            setSpriteFrameRanges((prev) => ({
              ...prev,
              [spIdx]: {
                inFrame: nextIn,
                outFrame: nextOut,
                offsetFrames: nextOffset,
              },
            }));
          }
        } else if (layerId.startsWith('layer_')) {
          setAddedLayers((prev) =>
            prev.map((l) => (l.id === layerId ? { ...l, inFrame: nextIn, outFrame: nextOut } : l))
          );
        } else if (layerId.startsWith('shape_')) {
          setShapes((prev) =>
            prev.map((s) => (s.id === layerId ? { ...s, inFrame: nextIn, outFrame: nextOut } : s))
          );
        }
      };

      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        setLastAction(`تحديث شريط توقيت الطبقة (${layerId})`);
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    },
    [totalFrames]
  );

  // Trim/Split a layer's timeline bar at the current playhead frame
  const handleSplitOrTrimLayerAtCurrentFrame = useCallback(
    (layerId: string, mode: 'trimIn' | 'trimOut') => {
      if (layerId === 'DOCUMENT') return;
      if (layerId.startsWith('sprite_')) {
        const spIdx = Number(layerId.replace('sprite_', ''));
        const sp = movie.sp[spIdx];
        if (!sp) return;
        const baseSpan = computeSpriteFrameSpan(sp, totalFrames);
        const curRange = spriteFrameRanges[spIdx] || {
          inFrame: baseSpan.firstFrame,
          outFrame: baseSpan.lastFrame,
          offsetFrames: 0,
        };
        const nextRange: SpriteFrameRange =
          mode === 'trimIn'
            ? {
                ...curRange,
                inFrame: Math.min(curRange.outFrame, currentFrame),
              }
            : {
                ...curRange,
                outFrame: Math.max(curRange.inFrame, currentFrame),
              };
        const nextMap = { ...spriteFrameRanges, [spIdx]: nextRange };
        setSpriteFrameRanges(nextMap);
        pushHistory(docTransform, layerTransforms, hiddenLayerIds, deletedSpriteIndices, {
          spriteFrameRanges: nextMap,
        });
        setLastAction(
          `تم قص شريط الطبقة #${movie.sp.length - spIdx} إلى الفريمات F${nextRange.inFrame}–F${nextRange.outFrame}`
        );
      } else if (layerId.startsWith('layer_')) {
        const nextAdded = addedLayers.map((l) => {
          if (l.id !== layerId) return l;
          return mode === 'trimIn'
            ? { ...l, inFrame: Math.min(l.outFrame, currentFrame) }
            : { ...l, outFrame: Math.max(l.inFrame, currentFrame) };
        });
        setAddedLayers(nextAdded);
        pushHistory(docTransform, layerTransforms, hiddenLayerIds, deletedSpriteIndices, {
          addedLayers: nextAdded,
        });
        setLastAction(`تم قص شريط الطبقة المضافة عند الفريم ${currentFrame}`);
      } else if (layerId.startsWith('shape_')) {
        const nextShapes = shapes.map((s) => {
          if (s.id !== layerId) return s;
          return mode === 'trimIn'
            ? { ...s, inFrame: Math.min(s.outFrame, currentFrame) }
            : { ...s, outFrame: Math.max(s.inFrame, currentFrame) };
        });
        setShapes(nextShapes);
        pushHistory(docTransform, layerTransforms, hiddenLayerIds, deletedSpriteIndices, {
          shapes: nextShapes,
        });
        setLastAction(`تم قص شريط الشكل عند الفريم ${currentFrame}`);
      }
    },
    [
      movie.sp,
      totalFrames,
      spriteFrameRanges,
      currentFrame,
      docTransform,
      layerTransforms,
      hiddenLayerIds,
      deletedSpriteIndices,
      addedLayers,
      shapes,
      pushHistory,
    ]
  );

  // Crop / Cut / Split selected layer region drawn with mouse on Canvas
  const handleApplyCropMode = useCallback(
    async (mode: 'keepSelected' | 'eraseSelected' | 'splitToNewLayer') => {
      if (!cropRect || cropRect.w < 4 || cropRect.h < 4) return;
      if (selectedTarget === 'DOCUMENT') {
        setLastAction('يرجى تحديد طبقة أولاً لقص جزء منها');
        return;
      }

      const docT = getEffectiveTransform('DOCUMENT', undefined, currentFrame);

      // Case A: Added Image Layer
      const addedIdx = addedLayers.findIndex((l) => l.id === selectedTarget);
      if (addedIdx >= 0) {
        const al = addedLayers[addedIdx];
        const lt = getEffectiveTransform(al.id, al.assetKey, currentFrame);
        const mat = computeAddedLayerFrameMatrix(al.width, al.height, canvasW, canvasH, lt, docT);
        const inv = invertAffine(mat);
        if (!inv) return;

        const pts = [
          { x: cropRect.x, y: cropRect.y },
          { x: cropRect.x + cropRect.w, y: cropRect.y },
          { x: cropRect.x + cropRect.w, y: cropRect.y + cropRect.h },
          { x: cropRect.x, y: cropRect.y + cropRect.h },
        ].map((p) => ({
          x: inv[0] * p.x + inv[2] * p.y + inv[4],
          y: inv[1] * p.x + inv[3] * p.y + inv[5],
        }));

        const minX = Math.max(0, Math.floor(Math.min(...pts.map((p) => p.x))));
        const minY = Math.max(0, Math.floor(Math.min(...pts.map((p) => p.y))));
        const maxX = Math.min(al.width, Math.ceil(Math.max(...pts.map((p) => p.x))));
        const maxY = Math.min(al.height, Math.ceil(Math.max(...pts.map((p) => p.y))));
        const cw = maxX - minX;
        const ch = maxY - minY;
        if (cw < 2 || ch < 2) {
          setLastAction('الجزء المحدد خارج حدود الطبقة المحددة');
          return;
        }

        if (mode === 'keepSelected') {
          const c = document.createElement('canvas');
          c.width = cw;
          c.height = ch;
          c.getContext('2d')?.drawImage(al.bitmap, minX, minY, cw, ch, 0, 0, cw, ch);
          const blob: Blob | null = await new Promise((r) => c.toBlob(r, 'image/png'));
          if (!blob) return;
          const pngBytes = new Uint8Array(await blob.arrayBuffer());
          const newBm = await createImageBitmap(blob);

          // Shift layer center so cropped part stays at exact same canvas position
          const oldCenterLocal = { x: al.width / 2, y: al.height / 2 };
          const newCenterLocal = { x: minX + cw / 2, y: minY + ch / 2 };
          const dxLocal = newCenterLocal.x - oldCenterLocal.x;
          const dyLocal = newCenterLocal.y - oldCenterLocal.y;
          const rad = (lt.rotation * Math.PI) / 180;
          const sx = lt.sx / 100;
          const sy = lt.sy / 100;
          const dxStage = Math.cos(rad) * sx * dxLocal - Math.sin(rad) * sy * dyLocal;
          const dyStage = Math.sin(rad) * sx * dxLocal + Math.cos(rad) * sy * dyLocal;

          const updatedLayer: AddedLayer = {
            ...al,
            bitmap: newBm,
            pngBytes,
            dataUrl: c.toDataURL('image/png'),
            width: cw,
            height: ch,
            bytes: pngBytes.byteLength,
            copiedFrames:
              al.copiedFrames && al.copiedFrames.length > 0
                ? retargetCopiedFramesDimensions(al.copiedFrames, cw, ch)
                : al.copiedFrames,
            transform: {
              ...al.transform,
              x: Number((al.transform.x + dxStage).toFixed(2)),
              y: Number((al.transform.y + dyStage).toFixed(2)),
            },
          };
          const nextAdded = addedLayers.map((item, i) => (i === addedIdx ? updatedLayer : item));
          setAddedLayers(nextAdded);
          pushHistory(docTransform, layerTransforms, hiddenLayerIds, deletedSpriteIndices, {
            addedLayers: nextAdded,
          });
          setCropRect(null);
          setActiveTool('Move');
          setLastAction(`تم قص وتحديد الجزء (${cw}×${ch}) من الطبقة ${al.name} — يمكنك تحريكه بالماوس`);
          return;
        }

        if (mode === 'eraseSelected' || mode === 'splitToNewLayer') {
          // 1. Create erased copy of original layer
          const cOrig = document.createElement('canvas');
          cOrig.width = al.width;
          cOrig.height = al.height;
          const ctxOrig = cOrig.getContext('2d');
          if (!ctxOrig) return;
          ctxOrig.drawImage(al.bitmap, 0, 0);
          ctxOrig.clearRect(minX, minY, cw, ch);
          const blobOrig: Blob | null = await new Promise((r) => cOrig.toBlob(r, 'image/png'));
          if (!blobOrig) return;
          const bytesOrig = new Uint8Array(await blobOrig.arrayBuffer());
          const bmOrig = await createImageBitmap(blobOrig);

          let nextAdded = addedLayers.map((item, i) =>
            i === addedIdx
              ? {
                  ...al,
                  bitmap: bmOrig,
                  pngBytes: bytesOrig,
                  dataUrl: cOrig.toDataURL('image/png'),
                  bytes: bytesOrig.byteLength,
                }
              : item
          );

          if (mode === 'splitToNewLayer') {
            const cCut = document.createElement('canvas');
            cCut.width = cw;
            cCut.height = ch;
            cCut.getContext('2d')?.drawImage(al.bitmap, minX, minY, cw, ch, 0, 0, cw, ch);
            const blobCut: Blob | null = await new Promise((r) => cCut.toBlob(r, 'image/png'));
            if (blobCut) {
              const bytesCut = new Uint8Array(await blobCut.arrayBuffer());
              const bmCut = await createImageBitmap(blobCut);
              const oldCenterLocal = { x: al.width / 2, y: al.height / 2 };
              const newCenterLocal = { x: minX + cw / 2, y: minY + ch / 2 };
              const dxLocal = newCenterLocal.x - oldCenterLocal.x;
              const dyLocal = newCenterLocal.y - oldCenterLocal.y;
              const rad = (lt.rotation * Math.PI) / 180;
              const sx = lt.sx / 100;
              const sy = lt.sy / 100;
              const dxStage = Math.cos(rad) * sx * dxLocal - Math.sin(rad) * sy * dyLocal;
              const dyStage = Math.sin(rad) * sx * dxLocal + Math.cos(rad) * sy * dyLocal;

              const newId = `layer_cut_${Date.now()}`;
              const splitLayer: AddedLayer = {
                id: newId,
                assetKey: `${al.assetKey}_cut_${nextAdded.length + 1}`,
                name: `${al.name} (جزء مقصوص)`,
                bitmap: bmCut,
                pngBytes: bytesCut,
                dataUrl: cCut.toDataURL('image/png'),
                width: cw,
                height: ch,
                bytes: bytesCut.byteLength,
                transform: {
                  ...al.transform,
                  x: Number((al.transform.x + dxStage).toFixed(2)),
                  y: Number((al.transform.y + dyStage).toFixed(2)),
                },
                inFrame: al.inFrame,
                outFrame: al.outFrame,
              };
              nextAdded = [...nextAdded, splitLayer];
              setSelectedTarget(newId);
              setSelectedAssetKey(null);
            }
          }

          setAddedLayers(nextAdded);
          pushHistory(docTransform, layerTransforms, hiddenLayerIds, deletedSpriteIndices, {
            addedLayers: nextAdded,
          });
          setCropRect(null);
          setActiveTool('Move');
          setLastAction(
            mode === 'splitToNewLayer'
              ? `تم فصل الجزء المحدد (${cw}×${ch}) في طبقة مستقلة قابلة للتحريك بالماوس`
              : `تم مسح الجزء المحدد (${cw}×${ch}) من الطبقة ${al.name}`
          );
          return;
        }
      }

      // Case B: Decomposed SVGA Sprite Layer (`sprite_${idx}`)
      if (selectedTarget.startsWith('sprite_')) {
        const spIdx = Number(selectedTarget.replace('sprite_', ''));
        const sp = movie.sp[spIdx];
        if (!sp || !sp.key || !bitmaps[sp.key]) return;
        const bm = bitmaps[sp.key];
        const resolved = resolveSpriteFrameAt(
          sp,
          currentFrame,
          totalFrames,
          spriteFrameRanges[spIdx]
        );
        const f = resolved.frameObj || sp.fr[currentFrame];
        if (!f) return;

        const lt = getEffectiveTransform(selectedTarget, sp.key, currentFrame);
        const mat = computeSpriteFrameMatrix(f, bm.width, bm.height, canvasW, canvasH, lt, docT);
        const inv = invertAffine(mat);
        if (!inv) return;

        const pts = [
          { x: cropRect.x, y: cropRect.y },
          { x: cropRect.x + cropRect.w, y: cropRect.y },
          { x: cropRect.x + cropRect.w, y: cropRect.y + cropRect.h },
          { x: cropRect.x, y: cropRect.y + cropRect.h },
        ].map((p) => ({
          x: inv[0] * p.x + inv[2] * p.y + inv[4],
          y: inv[1] * p.x + inv[3] * p.y + inv[5],
        }));

        const fx = f.x || 0;
        const fy = f.y || 0;
        const fw = f.w || bm.width;
        const fh = f.h || bm.height;
        const scaleBmpX = bm.width / Math.max(1, fw);
        const scaleBmpY = bm.height / Math.max(1, fh);

        const minX = Math.max(0, Math.floor((Math.min(...pts.map((p) => p.x)) - fx) * scaleBmpX));
        const minY = Math.max(0, Math.floor((Math.min(...pts.map((p) => p.y)) - fy) * scaleBmpY));
        const maxX = Math.min(
          bm.width,
          Math.ceil((Math.max(...pts.map((p) => p.x)) - fx) * scaleBmpX)
        );
        const maxY = Math.min(
          bm.height,
          Math.ceil((Math.max(...pts.map((p) => p.y)) - fy) * scaleBmpY)
        );
        const cw = maxX - minX;
        const ch = maxY - minY;
        if (cw < 2 || ch < 2) {
          setLastAction('الجزء المحدد خارج حدود هذه الطبقة');
          return;
        }

        // Modify sprite's bitmap in place ( keeping full bitmap dimensions so SVGA frame coordinates stay exact )
        const c = document.createElement('canvas');
        c.width = bm.width;
        c.height = bm.height;
        const ctx = c.getContext('2d');
        if (!ctx) return;

        if (mode === 'keepSelected') {
          ctx.drawImage(bm, minX, minY, cw, ch, minX, minY, cw, ch);
        } else {
          ctx.drawImage(bm, 0, 0);
          ctx.clearRect(minX, minY, cw, ch);
        }

        const blob: Blob | null = await new Promise((r) => c.toBlob(r, 'image/png'));
        if (!blob) return;
        const bytes = new Uint8Array(await blob.arrayBuffer());
        const newBm = await createImageBitmap(blob);
        const dataUrl = c.toDataURL('image/png');

        const newKey = `${sp.key}_crop_${movie.sp.length - spIdx}`;
        setBitmaps((prev) => ({ ...prev, [newKey]: newBm }));
        setThumbs((prev) => ({ ...prev, [newKey]: { url: dataUrl, w: bm.width, h: bm.height } }));
        setMovie((prev) => ({
          ...prev,
          im: { ...prev.im, [newKey]: bytes },
          sp: prev.sp.map((item, idx) => (idx === spIdx ? { ...item, key: newKey } : item)),
        }));
        setSelectedAssetKey(newKey);

        if (mode === 'splitToNewLayer') {
          const cCut = document.createElement('canvas');
          cCut.width = cw;
          cCut.height = ch;
          cCut.getContext('2d')?.drawImage(bm, minX, minY, cw, ch, 0, 0, cw, ch);
          const blobCut: Blob | null = await new Promise((r) => cCut.toBlob(r, 'image/png'));
          if (blobCut) {
            const bytesCut = new Uint8Array(await blobCut.arrayBuffer());
            const bmCut = await createImageBitmap(blobCut);
            const cutCenterStageX = cropRect.x + cropRect.w / 2 - canvasW / 2;
            const cutCenterStageY = cropRect.y + cropRect.h / 2 - canvasH / 2;
            const newId = `layer_cut_${Date.now()}`;
            const splitLayer: AddedLayer = {
              id: newId,
              assetKey: `${sp.key}_part_${addedLayers.length + 1}`,
              name: `${sp.key} (جزء مقصوص)`,
              bitmap: bmCut,
              pngBytes: bytesCut,
              dataUrl: cCut.toDataURL('image/png'),
              width: cw,
              height: ch,
              bytes: bytesCut.byteLength,
              transform: {
                ...DEFAULT_TRANSFORM,
                x: Number(cutCenterStageX.toFixed(1)),
                y: Number(cutCenterStageY.toFixed(1)),
              },
              inFrame: 0,
              outFrame: totalFrames - 1,
            };
            const nextAdded = [...addedLayers, splitLayer];
            setAddedLayers(nextAdded);
            setSelectedTarget(newId);
            setSelectedAssetKey(null);
          }
        }

        setCropRect(null);
        setActiveTool('Move');
        setLastAction(
          mode === 'keepSelected'
            ? `تم قص الطبقة #${movie.sp.length - spIdx} (${cw}×${ch}) — اسحب بالماوس لتحريكها`
            : mode === 'splitToNewLayer'
              ? `تم فصل الجزء المحدد (${cw}×${ch}) في طبقة مستقلة قابلة للتحريك`
              : `تم مسح الجزء المحدد (${cw}×${ch}) من الطبقة #${movie.sp.length - spIdx}`
        );
      }
    },
    [
      cropRect,
      selectedTarget,
      getEffectiveTransform,
      currentFrame,
      addedLayers,
      canvasW,
      canvasH,
      docTransform,
      layerTransforms,
      hiddenLayerIds,
      deletedSpriteIndices,
      pushHistory,
      movie.sp,
      bitmaps,
      spriteFrameRanges,
      totalFrames,
    ]
  );

  // Send layer backward / bring forward in stacking order
  const handleSendLayerBackward = useCallback(
    (targetId: string) => {
      if (targetId.startsWith('sprite_')) {
        const idx = Number(targetId.replace('sprite_', ''));
        if (idx > 0) {
          setMovie((prev) => {
            const nextSp = [...prev.sp];
            const temp = nextSp[idx - 1];
            nextSp[idx - 1] = nextSp[idx];
            nextSp[idx] = temp;
            return { ...prev, sp: nextSp };
          });
          setSelectedTarget(`sprite_${idx - 1}`);
          setLastAction('تم إرجاع الطبقة خطوة للخلف (Sent Layer Backward)');
        }
      } else if (targetId.startsWith('layer_')) {
        setAddedLayers((prev) => {
          const idx = prev.findIndex((l) => l.id === targetId);
          if (idx <= 0) return prev;
          const next = [...prev];
          const temp = next[idx - 1];
          next[idx - 1] = next[idx];
          next[idx] = temp;
          return next;
        });
        setLastAction('تم إرجاع الطبقة المضافة للخلف');
      }
    },
    []
  );

  const handleBringLayerForward = useCallback(
    (targetId: string) => {
      if (targetId.startsWith('sprite_')) {
        const idx = Number(targetId.replace('sprite_', ''));
        if (idx >= 0 && idx < movie.sp.length - 1) {
          setMovie((prev) => {
            const nextSp = [...prev.sp];
            const temp = nextSp[idx + 1];
            nextSp[idx + 1] = nextSp[idx];
            nextSp[idx] = temp;
            return { ...prev, sp: nextSp };
          });
          setSelectedTarget(`sprite_${idx + 1}`);
          setLastAction('تم تقديم الطبقة خطوة للأمام (Brought Layer Forward)');
        }
      } else if (targetId.startsWith('layer_')) {
        setAddedLayers((prev) => {
          const idx = prev.findIndex((l) => l.id === targetId);
          if (idx < 0 || idx >= prev.length - 1) return prev;
          const next = [...prev];
          const temp = next[idx + 1];
          next[idx + 1] = next[idx];
          next[idx] = temp;
          return next;
        });
        setLastAction('تم تقديم الطبقة المضافة للأمام');
      }
    },
    [movie.sp.length]
  );

  // Delete layer handler (works on SVGA sprite layers, added image layers, and shape/text layers)
  const handleDeleteLayer = useCallback(
    (targetId: string) => {
      if (targetId === 'DOCUMENT') return;
      if (targetId.startsWith('merged_group_')) {
        const mg = mergedGroups.find((g) => g.id === targetId);
        if (mg) {
          setDeletedSpriteIndices((prev) => {
            const next = new Set(prev);
            mg.spriteIds.forEach((id) => {
              const idx = Number(id.replace('sprite_', ''));
              if (Number.isFinite(idx)) next.add(idx);
            });
            for (let mi = 0; mi < movie.sp.length; mi++) {
              if (next.has(mi)) continue;
              const mkKey = movie.sp[mi]?.key ? String(movie.sp[mi].key).trim() : '';
              if (
                mkKey &&
                !movie.sp[mi].mk &&
                movie.sp.some((s, si) => next.has(si) && s?.mk === mkKey) &&
                !movie.sp.some((s, si) => !next.has(si) && s?.mk === mkKey)
              ) {
                next.add(mi);
              }
            }
            pushHistory(docTransform, layerTransforms, hiddenLayerIds, next);
            return next;
          });
          setMergedGroups((prev) => prev.filter((g) => g.id !== targetId));
          if (selectedTarget === targetId) {
            setSelectedTarget('DOCUMENT');
            setSelectedAssetKey(null);
          }
          setLastAction(`تم حذف ${mg.name}`);
        }
        return;
      }
      if (targetId.startsWith('sprite_')) {
        const idx = Number(targetId.replace('sprite_', ''));
        if (Number.isFinite(idx)) {
          const spKey = movie.sp[idx]?.key || targetId;
          const spMk = movie.sp[idx]?.mk ? String(movie.sp[idx].mk).trim() : '';
          setDeletedSpriteIndices((prev) => {
            const next = new Set(prev);
            next.add(idx);
            if (
              spMk &&
              !movie.sp.some((s, si) => !next.has(si) && s?.mk === spMk)
            ) {
              movie.sp.forEach((s, si) => {
                if (!next.has(si) && s?.key && String(s.key).trim() === spMk && !s.mk) {
                  next.add(si);
                }
              });
            }
            pushHistory(docTransform, layerTransforms, hiddenLayerIds, next);
            return next;
          });
          if (selectedTarget === targetId) {
            setSelectedTarget('DOCUMENT');
            setSelectedAssetKey(null);
          }
          setLastAction(`Deleted layer #${movie.sp.length - idx} (${spKey})`);
        }
        return;
      }
      if (addedLayers.some((l) => l.id === targetId)) {
        const name = addedLayers.find((l) => l.id === targetId)?.name || targetId;
        const nextAdded = addedLayers.filter((l) => l.id !== targetId);
        setAddedLayers(nextAdded);
        pushHistory(docTransform, layerTransforms, hiddenLayerIds, deletedSpriteIndices, {
          addedLayers: nextAdded,
        });
        if (selectedTarget === targetId) {
          setSelectedTarget('DOCUMENT');
          setSelectedAssetKey(null);
        }
        setLastAction(`Deleted added layer ${name}`);
        return;
      }
      if (shapes.some((s) => s.id === targetId)) {
        const name = shapes.find((s) => s.id === targetId)?.name || targetId;
        const nextShapes = shapes.filter((s) => s.id !== targetId);
        setShapes(nextShapes);
        pushHistory(docTransform, layerTransforms, hiddenLayerIds, deletedSpriteIndices, {
          shapes: nextShapes,
        });
        if (selectedTarget === targetId) {
          setSelectedTarget('DOCUMENT');
          setSelectedAssetKey(null);
        }
        setLastAction(`Deleted shape layer ${name}`);
      }
    },
    [
      mergedGroups,
      movie.sp,
      addedLayers,
      shapes,
      selectedTarget,
      docTransform,
      layerTransforms,
      hiddenLayerIds,
      deletedSpriteIndices,
      pushHistory,
    ]
  );

  const handleMoveLayer = useCallback(
    (
      layerId: string,
      direction: 'top' | 'bottom' | 'up' | 'down' | 'above' | 'below',
      relativeTargetId?: string
    ) => {
      const currentOrder = [...effectiveLayerOrder];
      const curIdx = currentOrder.indexOf(layerId);
      if (curIdx === -1) return;

      currentOrder.splice(curIdx, 1);

      if (direction === 'top') {
        currentOrder.push(layerId);
      } else if (direction === 'bottom') {
        currentOrder.unshift(layerId);
      } else if (direction === 'up') {
        const newIdx = Math.min(currentOrder.length, curIdx + 1);
        currentOrder.splice(newIdx, 0, layerId);
      } else if (direction === 'down') {
        const newIdx = Math.max(0, curIdx - 1);
        currentOrder.splice(newIdx, 0, layerId);
      } else if (direction === 'above' && relativeTargetId) {
        const targetIdx = currentOrder.indexOf(relativeTargetId);
        if (targetIdx !== -1) {
          currentOrder.splice(targetIdx + 1, 0, layerId);
        } else {
          currentOrder.push(layerId);
        }
      } else if (direction === 'below' && relativeTargetId) {
        const targetIdx = currentOrder.indexOf(relativeTargetId);
        if (targetIdx !== -1) {
          currentOrder.splice(targetIdx, 0, layerId);
        } else {
          currentOrder.unshift(layerId);
        }
      }

      setLayerOrder(currentOrder);
      setSelectedTarget(layerId);
      setMoveMenuLayerId(null);
      pushHistory(docTransform, layerTransforms, hiddenLayerIds, deletedSpriteIndices, {
        layerOrder: currentOrder,
      });

      setTimeout(() => {
        const cardEl = document.getElementById(`layer_card_${layerId}`);
        if (cardEl) {
          cardEl.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        }
      }, 40);

      const label =
        direction === 'top'
          ? 'أعلى الكل ⤒'
          : direction === 'bottom'
          ? 'أسفل الكل ⤓'
          : direction === 'up'
          ? 'خطوة للأعلى ↑'
          : direction === 'down'
          ? 'خطوة للأسفل ↓'
          : direction === 'above'
          ? `فوق الطبقة المستهدفة 🎯`
          : `تحت الطبقة 🎯`;

      setLastAction(`🔄 تم نقل الطبقة إلى: ${label}`);
    },
    [effectiveLayerOrder, docTransform, layerTransforms, hiddenLayerIds, deletedSpriteIndices, pushHistory, setSelectedTarget]
  );


  const handleMoveMergedGroupUp = useCallback(
    (groupId: string) => {
      const idx = mergedGroups.findIndex((g) => g.id === groupId);
      if (idx <= 0) return;
      const targetGroup = mergedGroups[idx];
      const upperNeighbor = mergedGroups[idx - 1];
      const nextGroups = [...mergedGroups];
      nextGroups[idx] = upperNeighbor;
      nextGroups[idx - 1] = targetGroup;
      setMergedGroups(nextGroups);

      // Sync visual Z-order in layerOrder (bottom-to-top, so upper in UI = higher index)
      const movingIds = new Set(targetGroup.spriteIds);
      const neighborIds = new Set(upperNeighbor.spriteIds);
      const baseOrder = [...effectiveLayerOrder];
      const extracted = baseOrder.filter((id) => movingIds.has(id));
      const remaining = baseOrder.filter((id) => !movingIds.has(id));
      let insertAt = remaining.length;
      for (let i = remaining.length - 1; i >= 0; i--) {
        if (neighborIds.has(remaining[i])) {
          insertAt = i + 1;
          break;
        }
      }
      remaining.splice(insertAt, 0, ...extracted);
      setLayerOrder(remaining);
      pushHistory(docTransform, layerTransforms, hiddenLayerIds, deletedSpriteIndices, {
        mergedGroups: nextGroups,
        layerOrder: remaining,
      });
      setLastAction('رفع المجموعة المدمجة للأعلى (Move Up)');
    },
    [mergedGroups, effectiveLayerOrder, docTransform, layerTransforms, hiddenLayerIds, deletedSpriteIndices, pushHistory]
  );

  const handleMoveMergedGroupDown = useCallback(
    (groupId: string) => {
      const idx = mergedGroups.findIndex((g) => g.id === groupId);
      if (idx < 0 || idx >= mergedGroups.length - 1) return;
      const targetGroup = mergedGroups[idx];
      const lowerNeighbor = mergedGroups[idx + 1];
      const nextGroups = [...mergedGroups];
      nextGroups[idx] = lowerNeighbor;
      nextGroups[idx + 1] = targetGroup;
      setMergedGroups(nextGroups);

      // Sync visual Z-order in layerOrder (bottom-to-top, so lower in UI = lower index)
      const movingIds = new Set(targetGroup.spriteIds);
      const neighborIds = new Set(lowerNeighbor.spriteIds);
      const baseOrder = [...effectiveLayerOrder];
      const extracted = baseOrder.filter((id) => movingIds.has(id));
      const remaining = baseOrder.filter((id) => !movingIds.has(id));
      let insertAt = 0;
      for (let i = 0; i < remaining.length; i++) {
        if (neighborIds.has(remaining[i])) {
          insertAt = i;
          break;
        }
      }
      remaining.splice(insertAt, 0, ...extracted);
      setLayerOrder(remaining);
      pushHistory(docTransform, layerTransforms, hiddenLayerIds, deletedSpriteIndices, {
        mergedGroups: nextGroups,
        layerOrder: remaining,
      });
      setLastAction('خفض المجموعة المدمجة للأسفل (Move Down)');
    },
    [mergedGroups, effectiveLayerOrder, docTransform, layerTransforms, hiddenLayerIds, deletedSpriteIndices, pushHistory]
  );

  const handleToggleGroupUngroup = useCallback((groupId: string) => {
    setMergedGroups((prev) =>
      prev.map((g) => (g.id === groupId ? { ...g, isUngrouped: !g.isUngrouped } : g))
    );
    setLastAction('تبديل حالة التجميع / فك التجميع (Group / Ungroup)');
  }, []);

  // Purge all unused assets from movie.im
  const handlePurgeUnusedAssets = useCallback(() => {
    const unusedKeys = assetStats.assets.filter((a) => a.usageCount === 0).map((a) => a.key);
    if (unusedKeys.length === 0) {
      setLastAction('No unused assets to remove');
      return;
    }
    setMovie((prev) => {
      const nextIm = { ...prev.im };
      for (const k of unusedKeys) delete nextIm[k];
      return { ...prev, im: nextIm };
    });
    setLastAction(`Removed ${unusedKeys.length} unused asset(s)`);
  }, [assetStats.assets]);

  const toggleLayerVisibility = (layerId: string) => {
    setHiddenLayerIds((prev) => {
      const next = new Set(prev);
      if (next.has(layerId)) next.delete(layerId);
      else next.add(layerId);
      return next;
    });
  };

  // 1. Copy frame-by-frame motion, relative transform deltas, alpha & frame range from an SVGA sprite onto an Added Image Layer
  // while preserving 100% of the dimensions, scale, and placement that the user fixed on the Added Image Layer
  const handleCopyMotionFromSpriteToAddedLayer = useCallback(
    (addedLayerId: string, sourceSpriteIdx: number) => {
      const sourceSprite = movie.sp[sourceSpriteIdx];
      if (!sourceSprite) return;
      const targetLayer = addedLayers.find((al) => al.id === addedLayerId);
      if (!targetLayer) return;

      const sKey = sourceSprite.key || '';
      const bm = sKey ? bitmaps[sKey] : undefined;
      const sourceAssetW = bm?.width || thumbs[sKey]?.w || canvasW;
      const sourceAssetH = bm?.height || thumbs[sKey]?.h || canvasH;

      const sourceSpriteId = `sprite_${sourceSpriteIdx}`;
      const sourceOverrideTransform =
        layerTransforms[sourceSpriteId] ||
        (sKey ? layerTransforms[sKey] : undefined) ||
        DEFAULT_TRANSFORM;
      const sourceKf =
        layerKeyframes[sourceSpriteId] || (sKey ? layerKeyframes[sKey] : undefined);

      const copied = copySpriteFramesToLayer(
        sourceSprite,
        sourceAssetW,
        sourceAssetH,
        totalFrames,
        spriteFrameRanges[sourceSpriteIdx],
        {
          targetWidth: targetLayer.width,
          targetHeight: targetLayer.height,
          canvasW,
          canvasH,
          referenceFrame: currentFrame,
          preserveTargetBounds: true,
          sourceLayerTransform: sourceOverrideTransform,
          sourceLayerKeyframes: sourceKf,
        }
      );
      const displayNum = Math.max(1, movie.sp.length - sourceSpriteIdx);

      // Keep the user's fixed transform (dimensions/scale sx, sy, position x, y, rotation, opacity) intact
      const preservedUserTransform: LayerTransform = {
        ...targetLayer.transform,
      };

      const nextAdded = addedLayers.map((al) =>
        al.id === addedLayerId
          ? {
              ...al,
              copiedFrames: copied.frames,
              copiedFromKey: `${sKey || 'Layer'} (#${displayNum})`,
              copiedFromDisplayNum: displayNum,
              inFrame: copied.inFrame,
              outFrame: copied.outFrame,
              transform: preservedUserTransform,
            }
          : al
      );
      const nextLayerMap = {
        ...layerTransforms,
        [addedLayerId]: preservedUserTransform,
      };

      setAddedLayers(nextAdded);
      setLayerTransforms(nextLayerMap);
      pushHistory(docTransform, nextLayerMap, hiddenLayerIds, deletedSpriteIndices, {
        addedLayers: nextAdded,
      });

      setCopyMotionModalLayerId(null);
      const fixedW = Math.max(
        1,
        Math.round((targetLayer.width * Math.abs(preservedUserTransform.sx)) / 100)
      );
      const fixedH = Math.max(
        1,
        Math.round((targetLayer.height * Math.abs(preservedUserTransform.sy)) / 100)
      );
      setLastAction(
        `🎬 تم نسخ نفس الحركة والفريمات (F${copied.inFrame}–${copied.outFrame}) من الطبقة #${displayNum} (${sKey}) مع الحفاظ على مقاسات وأبعاد طبقتك (${fixedW}×${fixedH}px)`
      );
    },
    [
      movie.sp,
      addedLayers,
      bitmaps,
      thumbs,
      canvasW,
      canvasH,
      totalFrames,
      currentFrame,
      spriteFrameRanges,
      layerTransforms,
      layerKeyframes,
      docTransform,
      hiddenLayerIds,
      deletedSpriteIndices,
      pushHistory,
    ]
  );

  const handleClearCopiedMotionFromAddedLayer = useCallback((addedLayerId: string) => {
    setAddedLayers((prev) =>
      prev.map((al) => {
        if (al.id !== addedLayerId) return al;
        const next = { ...al };
        delete next.copiedFrames;
        delete next.copiedFromKey;
        delete next.copiedFromDisplayNum;
        return next;
      })
    );
    setLastAction('تم إلغاء الحركة المنسوخة والعودة للتحكم الحر بطبقة الصورة مع الاحتفاظ بمقاساتها');
  }, []);

  const handleCopyMotionFromAddedLayerToAddedLayer = useCallback(
    (targetAddedLayerId: string, sourceAddedLayerId: string) => {
      const src = addedLayers.find((a) => a.id === sourceAddedLayerId);
      const targetLayer = addedLayers.find((a) => a.id === targetAddedLayerId);
      if (!src || !targetLayer || src.id === targetAddedLayerId) return;

      const preservedUserTransform: LayerTransform = { ...targetLayer.transform };
      const nextCopiedFrames =
        src.copiedFrames && src.copiedFrames.length > 0
          ? retargetCopiedFramesDimensions(src.copiedFrames, targetLayer.width, targetLayer.height)
          : undefined;

      const nextAdded = addedLayers.map((al) =>
        al.id === targetAddedLayerId
          ? {
              ...al,
              inFrame: src.inFrame,
              outFrame: src.outFrame,
              transform: preservedUserTransform,
              copiedFrames: nextCopiedFrames,
              copiedFromKey: src.copiedFromKey || src.name,
            }
          : al
      );
      const nextLayerMap = {
        ...layerTransforms,
        [targetAddedLayerId]: preservedUserTransform,
      };
      setAddedLayers(nextAdded);
      setLayerTransforms(nextLayerMap);
      pushHistory(docTransform, nextLayerMap, hiddenLayerIds, deletedSpriteIndices, {
        addedLayers: nextAdded,
      });
      setCopyMotionModalLayerId(null);
      setLastAction(
        `🎬 تم نسخ نفس الحركة والفريمات (F${src.inFrame}–${src.outFrame}) من الطبقة (${src.name}) مع الاحتفاظ بمقاسات وأبعاد الطبقة`
      );
    },
    [
      addedLayers,
      layerTransforms,
      docTransform,
      hiddenLayerIds,
      deletedSpriteIndices,
      pushHistory,
    ]
  );

  // Bake / Lock current scaled dimensions (W x H) directly into the Added Image Layer's bitmap and frames
  const handleBakeAddedLayerDimensions = useCallback(
    async (addedLayerId: string) => {
      const idx = addedLayers.findIndex((al) => al.id === addedLayerId);
      if (idx < 0) return;
      const al = addedLayers[idx];
      const effT = getEffectiveTransform(al.id, al.assetKey, currentFrame);
      const signX = effT.sx < 0 ? -1 : 1;
      const signY = effT.sy < 0 ? -1 : 1;
      const zoomFactor = (effT.zoom ?? 100) / 100;
      const bakedW = Math.max(2, Math.round((al.width * Math.abs(effT.sx) * zoomFactor) / 100));
      const bakedH = Math.max(2, Math.round((al.height * Math.abs(effT.sy) * zoomFactor) / 100));
      const sourceBm = al.originalBitmap || al.bitmap;

      const c = document.createElement('canvas');
      c.width = bakedW;
      c.height = bakedH;
      const ctx = c.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(sourceBm, 0, 0, bakedW, bakedH);
      const blob: Blob | null = await new Promise((r) => c.toBlob(r, 'image/png'));
      if (!blob) return;
      const pngBytes = new Uint8Array(await blob.arrayBuffer());
      const newBm = await createImageBitmap(blob);
      const dataUrl = c.toDataURL('image/png');

      const bakedTransform: LayerTransform = {
        ...effT,
        sx: signX * 100,
        sy: signY * 100,
        zoom: 100,
      };
      const updatedCopiedFrames =
        al.copiedFrames && al.copiedFrames.length > 0
          ? retargetCopiedFramesDimensions(al.copiedFrames, bakedW, bakedH)
          : al.copiedFrames;

      const updatedLayer: AddedLayer = {
        ...al,
        bitmap: newBm,
        originalBitmap: sourceBm,
        originalWidth: al.originalWidth || al.width,
        originalHeight: al.originalHeight || al.height,
        pngBytes,
        dataUrl,
        width: bakedW,
        height: bakedH,
        bytes: pngBytes.byteLength,
        transform: bakedTransform,
        copiedFrames: updatedCopiedFrames,
      };

      const nextAdded = addedLayers.map((item, i) => (i === idx ? updatedLayer : item));
      const nextLayerMap = { ...layerTransforms, [addedLayerId]: bakedTransform };
      setAddedLayers(nextAdded);
      setLayerTransforms(nextLayerMap);
      pushHistory(docTransform, nextLayerMap, hiddenLayerIds, deletedSpriteIndices, {
        addedLayers: nextAdded,
      });
      setLastAction(
        `📌 تم تثبيت المقاسات والأبعاد (${bakedW}×${bakedH}px) على الطبقة (${al.name}) بنجاح`
      );
    },
    [
      addedLayers,
      getEffectiveTransform,
      currentFrame,
      layerTransforms,
      docTransform,
      hiddenLayerIds,
      deletedSpriteIndices,
      pushHistory,
    ]
  );

  // 2. Duplicate any layer (SVGA sprite, Added Image Layer, or Shape/Text Layer) with optional horizontal Left-to-Right mirror
  const handleDuplicateLayer = useCallback(
    (targetId: string, mirrorMode: 'none' | 'canvas' | 'local' = 'none') => {
      if (!targetId || targetId === 'DOCUMENT' || targetId === 'GROUP_ALL') return;

      // Case A: Added Image Layer
      if (targetId.startsWith('layer_')) {
        const srcLayer = addedLayers.find((al) => al.id === targetId);
        if (!srcLayer) return;
        const newId = `layer_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        const newAssetKey = `user_img_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
        const baseTransform =
          srcLayer.transform || layerTransforms[srcLayer.id] || DEFAULT_TRANSFORM;

        let nextTransform: LayerTransform = { ...baseTransform };
        let nextCopiedFrames = srcLayer.copiedFrames
          ? srcLayer.copiedFrames.map(cloneSvgaFrame)
          : undefined;

        if (mirrorMode !== 'none') {
          if (nextCopiedFrames && nextCopiedFrames.length > 0) {
            nextCopiedFrames = mirrorSvgaFramesHorizontally(
              nextCopiedFrames,
              canvasW,
              srcLayer.width,
              srcLayer.height,
              mirrorMode
            );
            nextTransform = {
              ...baseTransform,
              x: mirrorMode === 'canvas' ? -baseTransform.x : baseTransform.x,
              rotation: -baseTransform.rotation,
            };
          } else {
            nextTransform = mirrorLayerTransformHorizontally(baseTransform, mirrorMode);
          }
        } else {
          // Slight offset when duplicating without mirror if not animated so user sees the new copy clearly
          if (!nextCopiedFrames) {
            nextTransform = {
              ...baseTransform,
              x: baseTransform.x + 12,
              y: baseTransform.y + 12,
            };
          }
        }

        const suffix = mirrorMode !== 'none' ? ' (معكوس ↔)' : ' (نسخة)';
        let newLayer: AddedLayer = {
          ...srcLayer,
          id: newId,
          assetKey: newAssetKey,
          name: `${srcLayer.name}${suffix}`,
          transform: nextTransform,
          copiedFrames: nextCopiedFrames,
        };

        const srcIdxInOrder = effectiveLayerOrder.indexOf(targetId);
        const nextLayerOrder = [...effectiveLayerOrder];
        if (srcIdxInOrder !== -1) {
          nextLayerOrder.splice(srcIdxInOrder + 1, 0, newId);
        } else {
          nextLayerOrder.push(newId);
        }

        // Special handling for Shine Layers: when duplicated/mirrored, automatically assign to opposite/2nd target layer and place right above it
        if (srcLayer.shineConfig?.enabled) {
          const candidateTargets: Array<{ id: string; name: string; cx: number; cy: number }> = [];

          movie.sp.forEach((sp, idx) => {
            if (deletedSpriteIndices.has(idx)) return;
            const lid = `sprite_${idx}`;
            const displayNum = movie.sp.length - idx;
            const key = sp.key || `vector_${displayNum}`;
            const b = getTargetLayerBoundsAndBitmapAtFrame(lid, currentFrame);
            candidateTargets.push({
              id: lid,
              name: `#${displayNum} (${key})`,
              cx: (b.minX + b.maxX) / 2,
              cy: (b.minY + b.maxY) / 2,
            });
          });

          addedLayers.forEach((al) => {
            if (al.id === srcLayer.id || al.shineConfig?.enabled) return;
            const b = getTargetLayerBoundsAndBitmapAtFrame(al.id, currentFrame);
            candidateTargets.push({
              id: al.id,
              name: al.name,
              cx: (b.minX + b.maxX) / 2,
              cy: (b.minY + b.maxY) / 2,
            });
          });

          shapes.forEach((sh) => {
            const b = getTargetLayerBoundsAndBitmapAtFrame(sh.id, currentFrame);
            candidateTargets.push({
              id: sh.id,
              name: sh.name,
              cx: (b.minX + b.maxX) / 2,
              cy: (b.minY + b.maxY) / 2,
            });
          });

          let nextTargetId = srcLayer.shineConfig.targetLayerId;
          let targetName = 'كامل المشروع';

          if (candidateTargets.length > 0) {
            const curTarget = candidateTargets.find(
              (c) => c.id === srcLayer.shineConfig?.targetLayerId
            );

            if (curTarget && mirrorMode !== 'none') {
              // Spatial symmetry matching: find layer whose center is closest to mirrored position (canvasW - curTarget.cx, curTarget.cy)
              const mirroredCx = canvasW - curTarget.cx;
              const mirroredCy = curTarget.cy;

              let bestDistSq = Infinity;
              let bestTarget = curTarget;

              candidateTargets.forEach((c) => {
                if (c.id === curTarget.id) return;
                const distSq = Math.pow(c.cx - mirroredCx, 2) + Math.pow(c.cy - mirroredCy, 2);
                if (distSq < bestDistSq) {
                  bestDistSq = distSq;
                  bestTarget = c;
                }
              });

              nextTargetId = bestTarget.id;
              targetName = bestTarget.name;
            } else {
              // Fallback: cycle to next candidate in sequence
              const curTargetIdx = candidateTargets.findIndex(
                (c) => c.id === srcLayer.shineConfig?.targetLayerId
              );
              const nextTargetObj =
                curTargetIdx !== -1
                  ? candidateTargets[(curTargetIdx + 1) % candidateTargets.length]
                  : candidateTargets[0];
              nextTargetId = nextTargetObj.id;
              targetName = nextTargetObj.name;
            }
          }

          // Mirror motion points and mask contours across stage center X if mirrored
          let nextMotionPoints = srcLayer.shineConfig.motionPoints;
          let nextMaskContours = srcLayer.shineConfig.maskContours;
          let nextBeamAngle = srcLayer.shineConfig.beamAngleDeg;

          if (mirrorMode !== 'none') {
            if (nextMotionPoints) {
              nextMotionPoints = nextMotionPoints.map((p) => ({
                x: Math.round(canvasW - p.x),
                y: p.y,
              }));
            }
            if (nextMaskContours) {
              nextMaskContours = nextMaskContours.map((contour) =>
                contour.map((p) => ({
                  x: Math.round(canvasW - p.x),
                  y: p.y,
                }))
              );
            }
            if (typeof nextBeamAngle === 'number') {
              nextBeamAngle = -nextBeamAngle;
            }
          }

          const suffixLabel = mirrorMode !== 'none' ? ' (معكوسة ↔)' : ' (نسخة)';
          const shineName = `✨ لمعة: ${targetName}${suffixLabel}`;

          newLayer = {
            ...newLayer,
            name: shineName,
            shineConfig: {
              ...srcLayer.shineConfig,
              targetLayerId: nextTargetId,
              motionPoints: nextMotionPoints,
              maskContours: nextMaskContours,
              beamAngleDeg: nextBeamAngle,
            },
          };

          const targetIdxInOrder = nextLayerOrder.indexOf(nextTargetId);
          if (targetIdxInOrder !== -1) {
            const tempIdx = nextLayerOrder.indexOf(newId);
            if (tempIdx !== -1) nextLayerOrder.splice(tempIdx, 1);
            nextLayerOrder.splice(targetIdxInOrder + 1, 0, newId);
          }
        }

        setLayerOrder(nextLayerOrder);

        let nextAddedLayers: AddedLayer[] = [];
        setAddedLayers((prev) => {
          const idx = prev.findIndex((a) => a.id === targetId);
          if (idx < 0) {
            nextAddedLayers = [...prev, newLayer];
          } else {
            const next = [...prev];
            next.splice(idx + 1, 0, newLayer);
            nextAddedLayers = next;
          }
          return nextAddedLayers;
        });
        setLayerTransforms((prev) => ({
          ...prev,
          [newId]: nextTransform,
        }));
        const clonedKf = cloneLayerPropertyKeyframes(
          layerKeyframes[srcLayer.id],
          mirrorMode,
          Boolean(nextCopiedFrames && nextCopiedFrames.length > 0)
        );
        if (clonedKf) {
          setLayerKeyframes((prev) => ({
            ...prev,
            [newId]: clonedKf,
          }));
        }
        setSelectedTarget(newId);
        setSelectedAssetKey(null);
        pushHistory(docTransform, layerTransforms, hiddenLayerIds, deletedSpriteIndices, {
          addedLayers: nextAddedLayers,
          layerOrder: nextLayerOrder,
        });
        setLastAction(
          mirrorMode !== 'none'
            ? `🪞 تم نسخ طبقة الصورة وعكسها من الشمال لليمين بنفس المقاسات (${newLayer.name})`
            : `📋 تم نسخ طبقة الصورة ووضعها فوق الطبقة الأصلية مباشرة (${newLayer.name})`
        );
        return;
      }

      // Case B: Shape / Text Layer
      if (targetId.startsWith('shape_')) {
        const srcShape = shapes.find((sh) => sh.id === targetId);
        if (!srcShape) return;
        const newId = `shape_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        const newAssetKey = `shape_asset_${Date.now().toString(36)}`;
        const baseTransform =
          srcShape.transform || layerTransforms[srcShape.id] || DEFAULT_TRANSFORM;
        const nextTransform =
          mirrorMode !== 'none'
            ? mirrorLayerTransformHorizontally(baseTransform, mirrorMode)
            : { ...baseTransform, x: baseTransform.x + 14, y: baseTransform.y + 14 };

        const suffix = mirrorMode !== 'none' ? ' (معكوس ↔)' : ' (نسخة)';
        const newShape: ShapeObject = {
          ...srcShape,
          id: newId,
          assetKey: newAssetKey,
          name: `${srcShape.name}${suffix}`,
          transform: nextTransform,
        };
        const srcIdxInOrder = effectiveLayerOrder.indexOf(targetId);
        const nextLayerOrder = [...effectiveLayerOrder];
        if (srcIdxInOrder !== -1) {
          nextLayerOrder.splice(srcIdxInOrder + 1, 0, newId);
        } else {
          nextLayerOrder.push(newId);
        }
        setLayerOrder(nextLayerOrder);
        setShapes((prev) => [...prev, newShape]);
        setLayerTransforms((prev) => ({
          ...prev,
          [newId]: nextTransform,
        }));
        setSelectedTarget(newId);
        setSelectedAssetKey(null);
        pushHistory(docTransform, layerTransforms, hiddenLayerIds, deletedSpriteIndices, {
          layerOrder: nextLayerOrder,
        });
        setLastAction(
          mirrorMode !== 'none'
            ? `🪞 تم نسخ الشكل/النص وعكسه من الشمال لليمين (${newShape.name})`
            : `📋 تم نسخ الشكل/النص ووضعه فوق الطبقة الأصلية مباشرة (${newShape.name})`
        );
        return;
      }

      // Case C: Decomposed SVGA Sprite Layer (sprite_N)
      if (targetId.startsWith('sprite_')) {
        const sIdx = Number(targetId.replace('sprite_', ''));
        if (Number.isNaN(sIdx) || !movie.sp[sIdx]) return;
        const s = movie.sp[sIdx];
        const sKey = s.key || '';
        const bm = sKey ? bitmaps[sKey] : undefined;
        const defaultW = bm?.width || thumbs[sKey]?.w || canvasW;
        const defaultH = bm?.height || thumbs[sKey]?.h || canvasH;

        const dupResult = duplicateSvgaSprite(movie, sIdx, {
          mirrorMode,
          assetW: defaultW,
          assetH: defaultH,
        });
        if (!dupResult) return;
        const newSpriteIdx = dupResult.newIndex;
        const newSpriteId = `sprite_${newSpriteIdx}`;

        const srcIdxInOrder = effectiveLayerOrder.indexOf(targetId);
        const nextLayerOrder = [...effectiveLayerOrder];
        if (srcIdxInOrder !== -1) {
          nextLayerOrder.splice(srcIdxInOrder + 1, 0, newSpriteId);
        } else {
          nextLayerOrder.push(newSpriteId);
        }
        setLayerOrder(nextLayerOrder);

        setMovie((prev) => ({
          ...prev,
          sp: [...prev.sp, dupResult.sprite],
        }));

        // Copy range & transforms to the new sprite index
        if (spriteFrameRanges[sIdx]) {
          setSpriteFrameRanges((prev) => ({
            ...prev,
            [newSpriteIdx]: { ...prev[sIdx] },
          }));
        }

        const baseTransform =
          layerTransforms[targetId] || (sKey ? layerTransforms[sKey] : undefined) || DEFAULT_TRANSFORM;
        const nextTransform: LayerTransform =
          mirrorMode !== 'none'
            ? {
                ...baseTransform,
                x: mirrorMode === 'canvas' ? -baseTransform.x : baseTransform.x,
                rotation: -baseTransform.rotation,
              }
            : { ...baseTransform };

        setLayerTransforms((prev) => ({
          ...prev,
          [newSpriteId]: nextTransform,
        }));

        const clonedKf = cloneLayerPropertyKeyframes(
          layerKeyframes[targetId],
          mirrorMode,
          true
        );
        if (clonedKf) {
          setLayerKeyframes((prev) => ({
            ...prev,
            [newSpriteId]: clonedKf,
          }));
        }

        // If the original sprite belonged to a mergedGroup, include the new sprite in that group as well
        setMergedGroups((prev) =>
          prev.map((g) =>
            g.spriteIds.includes(targetId)
              ? { ...g, spriteIds: [...g.spriteIds, newSpriteId] }
              : g
          )
        );

        setSelectedTarget(newSpriteId);
        setSelectedAssetKey(sKey || null);
        pushHistory(docTransform, layerTransforms, hiddenLayerIds, deletedSpriteIndices, {
          layerOrder: nextLayerOrder,
        });
        setLastAction(
          mirrorMode !== 'none'
            ? `🪞 تم نسخ الطبقة (${sKey}) وعكسها من الشمال لليمين بنفس الأنيميشن والفريمات`
            : `📋 تم نسخ طبقة ثانية من (${sKey}) ووضعها فوق الطبقة الأصلية مباشرة`
        );
      }
    },
    [
      addedLayers,
      shapes,
      movie,
      bitmaps,
      thumbs,
      canvasW,
      canvasH,
      effectiveLayerOrder,
      layerTransforms,
      layerKeyframes,
      spriteFrameRanges,
      docTransform,
      hiddenLayerIds,
      deletedSpriteIndices,
      pushHistory,
    ]
  );

  // 3. Flip/Mirror an existing layer, group, or whole composition horizontally or vertically
  const handleFlipLayer = useCallback(
    (
      targetId: string,
      axis: 'horizontal' | 'vertical',
      mirrorMode: 'canvas' | 'local' = 'canvas'
    ) => {
      if (!targetId) return;
      const isHoriz = axis === 'horizontal';
      const arrow = isHoriz ? '↔️' : '↕️';
      const axisAr = isHoriz ? 'أفقياً (شمال ↔ يمين)' : 'عمودياً (أعلى ↕ أسفل)';

      // A) Entire Project / Master Composition (DOCUMENT or GROUP_ALL)
      if (targetId === 'DOCUMENT' || targetId === 'GROUP_ALL') {
        const nextDocT = isHoriz
          ? mirrorLayerTransformHorizontally(docTransform, mirrorMode)
          : mirrorLayerTransformVertically(docTransform, mirrorMode);
        const clonedKfs = cloneLayerPropertyKeyframes(
          layerKeyframes['DOCUMENT'],
          mirrorMode,
          false,
          axis
        );
        const nextKfs: Record<string, LayerPropertyKeyframes> = clonedKfs
          ? { ...layerKeyframes, DOCUMENT: clonedKfs }
          : layerKeyframes;
        setDocTransform(nextDocT);
        if (clonedKfs) setLayerKeyframes(nextKfs);
        pushHistory(nextDocT, layerTransforms, hiddenLayerIds, deletedSpriteIndices, {
          layerKeyframes: nextKfs,
        });
        setLastAction(`${arrow} تم قلب المشروع بالكامل ${axisAr}`);
        return;
      }

      // B) MergedGroup Container (purple group card; persists even after Ungroup)
      if (targetId.startsWith('merged_group_')) {
        const mg = mergedGroups.find((g) => g.id === targetId);
        if (!mg) return;
        const flippedGroupT = isHoriz
          ? mirrorLayerTransformHorizontally(mg.transform, mirrorMode)
          : mirrorLayerTransformVertically(mg.transform, mirrorMode);
        const nextGroups = mergedGroups.map((g) =>
          g.id === targetId ? { ...g, transform: flippedGroupT } : g
        );
        const clonedKfs = cloneLayerPropertyKeyframes(
          layerKeyframes[targetId],
          mirrorMode,
          false,
          axis
        );
        const nextKfs: Record<string, LayerPropertyKeyframes> = clonedKfs
          ? { ...layerKeyframes, [targetId]: clonedKfs }
          : layerKeyframes;
        setMergedGroups(nextGroups);
        if (clonedKfs) setLayerKeyframes(nextKfs);
        pushHistory(docTransform, layerTransforms, hiddenLayerIds, deletedSpriteIndices, {
          mergedGroups: nextGroups,
          layerKeyframes: nextKfs,
        });
        setLastAction(`${arrow} تم قلب المجموعة (${mg.name}) ${axisAr}`);
        return;
      }

      // C) Added Image / Motion / Shine Layer
      if (targetId.startsWith('layer_')) {
        const srcLayer = addedLayers.find((al) => al.id === targetId);
        if (!srcLayer) return;
        const baseTransform =
          srcLayer.transform || layerTransforms[srcLayer.id] || DEFAULT_TRANSFORM;
        const hasCopied = Boolean(srcLayer.copiedFrames && srcLayer.copiedFrames.length > 0);

        let nextAddedLayers: AddedLayer[];
        let nextT: LayerTransform;
        if (srcLayer.copiedFrames && srcLayer.copiedFrames.length > 0) {
          const flippedFrames = isHoriz
            ? mirrorSvgaFramesHorizontally(
                srcLayer.copiedFrames,
                canvasW,
                srcLayer.width,
                srcLayer.height,
                mirrorMode
              )
            : mirrorSvgaFramesVertically(
                srcLayer.copiedFrames,
                canvasH,
                srcLayer.width,
                srcLayer.height,
                mirrorMode
              );
          nextT = isHoriz
            ? {
                ...baseTransform,
                x: mirrorMode === 'canvas' ? -baseTransform.x : baseTransform.x,
                rotation: -baseTransform.rotation,
              }
            : {
                ...baseTransform,
                y: mirrorMode === 'canvas' ? -baseTransform.y : baseTransform.y,
                rotation: -baseTransform.rotation,
              };
          nextAddedLayers = addedLayers.map((al) =>
            al.id === targetId ? { ...al, copiedFrames: flippedFrames, transform: nextT } : al
          );
        } else {
          nextT = isHoriz
            ? mirrorLayerTransformHorizontally(baseTransform, mirrorMode)
            : mirrorLayerTransformVertically(baseTransform, mirrorMode);
          nextAddedLayers = addedLayers.map((al) =>
            al.id === targetId ? { ...al, transform: nextT } : al
          );
        }
        const nextLayerT = { ...layerTransforms, [targetId]: nextT };
        const clonedKfs = cloneLayerPropertyKeyframes(
          layerKeyframes[targetId],
          mirrorMode,
          hasCopied,
          axis
        );
        const nextKfs: Record<string, LayerPropertyKeyframes> = clonedKfs
          ? { ...layerKeyframes, [targetId]: clonedKfs }
          : layerKeyframes;
        setAddedLayers(nextAddedLayers);
        setLayerTransforms(nextLayerT);
        if (clonedKfs) setLayerKeyframes(nextKfs);
        pushHistory(docTransform, nextLayerT, hiddenLayerIds, deletedSpriteIndices, {
          addedLayers: nextAddedLayers,
          layerKeyframes: nextKfs,
        });
        setLastAction(`${arrow} تم قلب الطبقة (${srcLayer.name}) ${axisAr}`);
        return;
      }

      // D) Vector Shape / Text Layer
      if (targetId.startsWith('shape_')) {
        const srcShape = shapes.find((sh) => sh.id === targetId);
        if (!srcShape) return;
        const baseTransform =
          srcShape.transform || layerTransforms[srcShape.id] || DEFAULT_TRANSFORM;
        const nextT = isHoriz
          ? mirrorLayerTransformHorizontally(baseTransform, mirrorMode)
          : mirrorLayerTransformVertically(baseTransform, mirrorMode);
        const nextShapes = shapes.map((sh) =>
          sh.id === targetId ? { ...sh, transform: nextT } : sh
        );
        const nextLayerT = { ...layerTransforms, [targetId]: nextT };
        const clonedKfs = cloneLayerPropertyKeyframes(
          layerKeyframes[targetId],
          mirrorMode,
          false,
          axis
        );
        const nextKfs: Record<string, LayerPropertyKeyframes> = clonedKfs
          ? { ...layerKeyframes, [targetId]: clonedKfs }
          : layerKeyframes;
        setShapes(nextShapes);
        setLayerTransforms(nextLayerT);
        if (clonedKfs) setLayerKeyframes(nextKfs);
        pushHistory(docTransform, nextLayerT, hiddenLayerIds, deletedSpriteIndices, {
          shapes: nextShapes,
          layerKeyframes: nextKfs,
        });
        setLastAction(`${arrow} تم قلب الشكل/النص (${srcShape.name}) ${axisAr}`);
        return;
      }

      // E) Decomposed SVGA Sprite Layer
      if (targetId.startsWith('sprite_')) {
        const sIdx = Number(targetId.replace('sprite_', ''));
        if (Number.isNaN(sIdx) || !movie.sp[sIdx]) return;
        const s = movie.sp[sIdx];
        const sKey = s.key || '';
        const bm = sKey ? bitmaps[sKey] : undefined;
        const defaultW = bm?.width || thumbs[sKey]?.w || canvasW;
        const defaultH = bm?.height || thumbs[sKey]?.h || canvasH;

        setMovie((prev) => {
          const targetSp = prev.sp[sIdx];
          if (!targetSp) return prev;
          const flippedFrames = isHoriz
            ? mirrorSvgaFramesHorizontally(
                targetSp.fr || [],
                canvasW,
                defaultW,
                defaultH,
                mirrorMode
              )
            : mirrorSvgaFramesVertically(
                targetSp.fr || [],
                canvasH,
                defaultW,
                defaultH,
                mirrorMode
              );
          const nextSp = [...prev.sp];
          nextSp[sIdx] = { ...targetSp, fr: flippedFrames };
          return { ...prev, sp: nextSp };
        });

        const baseTransform = layerTransforms[targetId] || DEFAULT_TRANSFORM;
        const nextT: LayerTransform = isHoriz
          ? {
              ...baseTransform,
              x: mirrorMode === 'canvas' ? -baseTransform.x : baseTransform.x,
              rotation: -baseTransform.rotation,
            }
          : {
              ...baseTransform,
              y: mirrorMode === 'canvas' ? -baseTransform.y : baseTransform.y,
              rotation: -baseTransform.rotation,
            };
        const nextLayerT = { ...layerTransforms, [targetId]: nextT };
        const clonedKfs = cloneLayerPropertyKeyframes(
          layerKeyframes[targetId],
          mirrorMode,
          true,
          axis
        );
        const nextKfs: Record<string, LayerPropertyKeyframes> = clonedKfs
          ? { ...layerKeyframes, [targetId]: clonedKfs }
          : layerKeyframes;
        setLayerTransforms(nextLayerT);
        if (clonedKfs) setLayerKeyframes(nextKfs);
        pushHistory(docTransform, nextLayerT, hiddenLayerIds, deletedSpriteIndices, {
          layerKeyframes: nextKfs,
        });
        setLastAction(`${arrow} تم قلب الطبقة (${sKey || targetId}) ${axisAr}`);
      }
    },
    [
      addedLayers,
      shapes,
      mergedGroups,
      movie.sp,
      bitmaps,
      thumbs,
      canvasW,
      canvasH,
      docTransform,
      layerTransforms,
      layerKeyframes,
      hiddenLayerIds,
      deletedSpriteIndices,
      pushHistory,
    ]
  );

  const handleFlipLayerHorizontally = useCallback(
    (targetId: string, mirrorMode: 'canvas' | 'local' = 'canvas') => {
      handleFlipLayer(targetId, 'horizontal', mirrorMode);
    },
    [handleFlipLayer]
  );

  const handleFlipLayerVertically = useCallback(
    (targetId: string, mirrorMode: 'canvas' | 'local' = 'canvas') => {
      handleFlipLayer(targetId, 'vertical', mirrorMode);
    },
    [handleFlipLayer]
  );

  // ============================================================================
  // SHINE / SHIMMER LAYER STUDIO HANDLERS (الطبقة اللامعة ونقاط القناع والحركة - إطار الهند)
  // ============================================================================

  const getTargetLayerBoundsAndBitmapAtFrame = useCallback(
    (
      targetId: string,
      frameIdx: number
    ): {
      bitmap: ImageBitmap | HTMLCanvasElement | null;
      width: number;
      height: number;
      fx?: number;
      fy?: number;
      worldMatrix: [number, number, number, number, number, number];
      minX: number;
      minY: number;
      maxX: number;
      maxY: number;
      cx: number;
      cy: number;
      label: string;
    } => {
      const docT = getEffectiveTransform('DOCUMENT', undefined, frameIdx);
      if (targetId.startsWith('sprite_')) {
        const sIdx = Number(targetId.replace('sprite_', ''));
        const sp = movie.sp[sIdx];
        if (sp) {
          const resolved = resolveSpriteFrameAt(sp, frameIdx, totalFrames, spriteFrameRanges[sIdx]);
          const f = resolved.frameObj || sp.fr.find((fr) => fr && fr.a > 0.001) || sp.fr[0];
          const bm = sp.key ? bitmaps[sp.key] || null : null;
          const assetW = bm?.width || thumbs[sp.key]?.w || f?.w || canvasW;
          const assetH = bm?.height || thumbs[sp.key]?.h || f?.h || canvasH;
          const lt = getEffectiveTransform(targetId, sp.key, frameIdx);
          const mat = f
            ? computeSpriteFrameMatrix(f, assetW, assetH, canvasW, canvasH, lt, docT)
            : computeAddedLayerFrameMatrix(assetW, assetH, canvasW, canvasH, lt, docT);
          const fx = f?.x || 0;
          const fy = f?.y || 0;
          const fw = f?.w || assetW;
          const fh = f?.h || assetH;
          const corners = [
            { x: fx, y: fy },
            { x: fx + fw, y: fy },
            { x: fx + fw, y: fy + fh },
            { x: fx, y: fy + fh },
          ].map((p) => ({
            x: mat[0] * p.x + mat[2] * p.y + mat[4],
            y: mat[1] * p.x + mat[3] * p.y + mat[5],
          }));
          const minX = Math.min(...corners.map((c) => c.x));
          const maxX = Math.max(...corners.map((c) => c.x));
          const minY = Math.min(...corners.map((c) => c.y));
          const maxY = Math.max(...corners.map((c) => c.y));
          return {
            bitmap: bm,
            width: fw,
            height: fh,
            fx,
            fy,
            worldMatrix: mat,
            minX,
            minY,
            maxX,
            maxY,
            cx: (minX + maxX) / 2,
            cy: (minY + maxY) / 2,
            label: `#${movie.sp.length - sIdx} · ${sp.key || 'layer'}`,
          };
        }
      }

      const targetAl = addedLayers.find((x) => x.id === targetId && !x.shineConfig?.enabled);
      if (targetAl) {
        const lt = getEffectiveTransform(targetAl.id, targetAl.assetKey, frameIdx);
        const mat = computeAddedLayerFrameMatrix(
          targetAl.width,
          targetAl.height,
          canvasW,
          canvasH,
          lt,
          docT
        );
        const corners = [
          { x: 0, y: 0 },
          { x: targetAl.width, y: 0 },
          { x: targetAl.width, y: targetAl.height },
          { x: 0, y: targetAl.height },
        ].map((p) => ({
          x: mat[0] * p.x + mat[2] * p.y + mat[4],
          y: mat[1] * p.x + mat[3] * p.y + mat[5],
        }));
        const minX = Math.min(...corners.map((c) => c.x));
        const maxX = Math.max(...corners.map((c) => c.x));
        const minY = Math.min(...corners.map((c) => c.y));
        const maxY = Math.max(...corners.map((c) => c.y));
        return {
          bitmap: targetAl.originalBitmap || targetAl.bitmap,
          width: targetAl.width,
          height: targetAl.height,
          fx: 0,
          fy: 0,
          worldMatrix: mat,
          minX,
          minY,
          maxX,
          maxY,
          cx: (minX + maxX) / 2,
          cy: (minY + maxY) / 2,
          label: targetAl.name,
        };
      }

      const targetSh = shapes.find((x) => x.id === targetId);
      if (targetSh) {
        const lt = getEffectiveTransform(targetSh.id, targetSh.assetKey, frameIdx);
        const mat = computeAddedLayerFrameMatrix(targetSh.w, targetSh.h, canvasW, canvasH, lt, docT);
        const corners = [
          { x: 0, y: 0 },
          { x: targetSh.w, y: 0 },
          { x: targetSh.w, y: targetSh.h },
          { x: 0, y: targetSh.h },
        ].map((p) => ({
          x: mat[0] * p.x + mat[2] * p.y + mat[4],
          y: mat[1] * p.x + mat[3] * p.y + mat[5],
        }));
        const minX = Math.min(...corners.map((c) => c.x));
        const maxX = Math.max(...corners.map((c) => c.x));
        const minY = Math.min(...corners.map((c) => c.y));
        const maxY = Math.max(...corners.map((c) => c.y));
        return {
          bitmap: null,
          width: targetSh.w,
          height: targetSh.h,
          fx: 0,
          fy: 0,
          worldMatrix: mat,
          minX,
          minY,
          maxX,
          maxY,
          cx: (minX + maxX) / 2,
          cy: (minY + maxY) / 2,
          label: targetSh.name,
        };
      }

      return {
        bitmap: null,
        width: canvasW,
        height: canvasH,
        fx: 0,
        fy: 0,
        worldMatrix: [1, 0, 0, 1, 0, 0],
        minX: 0,
        minY: 0,
        maxX: canvasW,
        maxY: canvasH,
        cx: canvasW / 2,
        cy: canvasH / 2,
        label: docName,
      };
    },
    [
      getEffectiveTransform,
      movie.sp,
      totalFrames,
      spriteFrameRanges,
      bitmaps,
      thumbs,
      canvasW,
      canvasH,
      addedLayers,
      shapes,
      docName,
    ]
  );

  const traceContoursFromLayerTarget = useCallback(
    (
      targetId: string,
      includeInnerHole: boolean,
      numRays = 28
    ): {
      contours: Point2D[][];
      bounds: ReturnType<typeof getTargetLayerBoundsAndBitmapAtFrame>;
    } => {
      const info = getTargetLayerBoundsAndBitmapAtFrame(targetId, currentFrame);
      if (info.bitmap) {
        try {
          const sampleW = Math.min(384, Math.max(16, info.bitmap.width));
          const sampleH = Math.min(384, Math.max(16, info.bitmap.height));
          const c = document.createElement('canvas');
          c.width = sampleW;
          c.height = sampleH;
          const ctx = c.getContext('2d');
          if (ctx) {
            ctx.drawImage(info.bitmap, 0, 0, sampleW, sampleH);
            const imgData = ctx.getImageData(0, 0, sampleW, sampleH);
            const scaleToLocalX = info.width / sampleW;
            const scaleToLocalY = info.height / sampleH;
            const fx = info.fx || 0;
            const fy = info.fy || 0;
            const adjMat: [number, number, number, number, number, number] = [
              info.worldMatrix[0] * scaleToLocalX,
              info.worldMatrix[1] * scaleToLocalX,
              info.worldMatrix[2] * scaleToLocalY,
              info.worldMatrix[3] * scaleToLocalY,
              info.worldMatrix[0] * fx + info.worldMatrix[2] * fy + info.worldMatrix[4],
              info.worldMatrix[1] * fx + info.worldMatrix[3] * fy + info.worldMatrix[5],
            ];
            const traced = traceAlphaContourFromRgba(
              imgData.data,
              sampleW,
              sampleH,
              adjMat,
              {
                alphaThreshold: 45,
                detectInnerHole: includeInnerHole,
                contourMethod: 'moore',
                rdpEpsilon: 1.0,
              }
            );
            if (traced.length > 0 && traced[0].length >= 3) {
              return { contours: traced, bounds: info };
            }
          }
        } catch {}
      }

      const rx = Math.max(24, (info.maxX - info.minX) / 2);
      const ry = Math.max(24, (info.maxY - info.minY) / 2);
      const fallbackContours = generateRingFrameMaskContours(
        info.cx,
        info.cy,
        rx,
        ry,
        includeInnerHole ? 0.28 : 1,
        24
      );
      return { contours: fallbackContours, bounds: info };
    },
    [getTargetLayerBoundsAndBitmapAtFrame, currentFrame]
  );

  const extractSourceLayerCloneInfo = useCallback(
    (targetId: string) => {
      const srcAl = addedLayers.find((l) => l.id === targetId && !l.shineConfig?.enabled);
      if (srcAl) {
        return {
          sourceBitmap: srcAl.cloneBaseBitmap || srcAl.originalBitmap || srcAl.bitmap,
          width: srcAl.width,
          height: srcAl.height,
          transform: { ...srcAl.transform, ...(layerTransforms[srcAl.id] || {}) },
          copiedFrames: srcAl.copiedFrames
            ? srcAl.copiedFrames.map((f) => ({
                ...f,
                t: [...(f.t || [1, 0, 0, 1, 0, 0])] as [number, number, number, number, number, number],
              }))
            : undefined,
          copiedFromKey: srcAl.copiedFromKey,
          copiedFromDisplayNum: srcAl.copiedFromDisplayNum,
          keyframes: layerKeyframes[srcAl.id]
            ? (JSON.parse(JSON.stringify(layerKeyframes[srcAl.id])) as LayerPropertyKeyframes)
            : undefined,
          label: srcAl.name,
        };
      }

      if (targetId.startsWith('sprite_')) {
        const sIdx = Number(targetId.replace('sprite_', ''));
        const sp = movie.sp[sIdx];
        if (sp) {
          const bm = sp.key ? bitmaps[sp.key] : undefined;
          const th = sp.key ? thumbs[sp.key] : undefined;
          const w = th?.w || bm?.width || canvasW;
          const h = th?.h || bm?.height || canvasH;
          return {
            sourceBitmap: bm,
            width: w,
            height: h,
            transform: { ...DEFAULT_TRANSFORM, ...(layerTransforms[targetId] || {}) },
            copiedFrames: sp.fr
              ? sp.fr.map((f) => ({
                  ...f,
                  t: [...(f.t || [1, 0, 0, 1, 0, 0])] as [number, number, number, number, number, number],
                }))
              : undefined,
            copiedFromKey: sp.key,
            copiedFromDisplayNum: movie.sp.length - sIdx,
            keyframes: layerKeyframes[targetId]
              ? (JSON.parse(JSON.stringify(layerKeyframes[targetId])) as LayerPropertyKeyframes)
              : undefined,
            label: sp.key || `#${movie.sp.length - sIdx}`,
          };
        }
      }

      const info = getTargetLayerBoundsAndBitmapAtFrame(targetId, currentFrame);
      return {
        sourceBitmap: info.bitmap,
        width: Math.max(32, Math.round(info.maxX - info.minX) || canvasW),
        height: Math.max(32, Math.round(info.maxY - info.minY) || canvasH),
        transform: { ...DEFAULT_TRANSFORM },
        copiedFrames: undefined,
        copiedFromKey: undefined,
        copiedFromDisplayNum: undefined,
        keyframes: undefined,
        label: info.label,
      };
    },
    [
      addedLayers,
      layerTransforms,
      layerKeyframes,
      movie.sp,
      bitmaps,
      thumbs,
      canvasW,
      canvasH,
      getTargetLayerBoundsAndBitmapAtFrame,
      currentFrame,
    ]
  );

  const handleCreateShineLayer = useCallback(
    async (
      preferredTargetId?: string,
      initialSystemMode: ShineSystemMode = 'beam_sweep'
    ): Promise<string> => {
      // Pick the best target layer: preferredTargetId -> selectedTarget (if not a shine layer) -> topmost addedLayer -> topmost sprite -> DOCUMENT
      let resolvedTargetId = preferredTargetId || selectedTarget;
      const selectedAdded = addedLayers.find((l) => l.id === resolvedTargetId);
      if (selectedAdded?.shineConfig?.enabled) {
        resolvedTargetId = selectedAdded.shineConfig.targetLayerId || 'DOCUMENT';
      }
      if (
        (!resolvedTargetId || resolvedTargetId === 'DOCUMENT' || resolvedTargetId.startsWith('merged_group_')) &&
        !preferredTargetId
      ) {
        const nonShineAdded = [...addedLayers].reverse().find((l) => !l.shineConfig?.enabled && !hiddenLayerIds.has(l.id));
        if (nonShineAdded) {
          resolvedTargetId = nonShineAdded.id;
        } else if (spriteLayers.length > 0) {
          resolvedTargetId = spriteLayers[0].id;
        } else {
          resolvedTargetId = 'DOCUMENT';
        }
      }

      const { contours, bounds } = traceContoursFromLayerTarget(resolvedTargetId, true, 28);
      const fullSweep = computeFullLayerShineSweepAndSize(bounds, 'diag_tl_br');
      const shineW = fullSweep.shineWidth;
      const shineH = fullSweep.shineHeight;
      const motionPoints: Point2D[] = fullSweep.motionPoints;

      const sweepStart = 0;
      const sweepEnd = Math.max(1, totalFrames - 1);
      const presetId: ShineLayerConfig['presetId'] = 'royal_gold';
      const beamAngleDeg = fullSweep.beamAngleDeg;
      const beamWidthRatio = initialSystemMode === 'layer_color_clone' ? 0.28 : 0.24;
      const beamSoftness = 0.92;
      const colorPrimary = '#fbbf24';
      const colorSecondary = '#ffffff';

      const seqNum = addedLayers.filter((l) => l.shineConfig?.enabled).length + 1;
      const id = `layer_shine_${Date.now()}_${seqNum}`;

      if (initialSystemMode === 'layer_color_clone') {
        const srcInfo = extractSourceLayerCloneInfo(resolvedTargetId);
        let rendered: {
          bitmap: ImageBitmap;
          pngBytes: Uint8Array;
          dataUrl: string;
          width: number;
          height: number;
        };

        if (srcInfo.sourceBitmap) {
          rendered = await renderColorAdjustedLayerBitmapAndBytes({
            sourceBitmap: srcInfo.sourceBitmap,
            width: srcInfo.width,
            height: srcInfo.height,
            adjustments: DEFAULT_CLONE_COLOR_ADJUSTMENTS,
          });
        } else {
          rendered = await renderProceduralShineBitmapAndBytes({
            presetId,
            width: shineW,
            height: shineH,
            colorPrimary,
            colorSecondary,
            beamAngleDeg,
            beamWidthRatio,
            beamSoftness,
          });
        }

        const assetKey = `shine_clone_${seqNum}`;
        const name = `🎨 لمعة طبقة ملونة ${seqNum} (${bounds.label.slice(0, 18)})`;

        const shineConfig: ShineLayerConfig = {
          enabled: true,
          shineSystemMode: 'layer_color_clone',
          cloneAnimStyle: 'sweep_reveal',
          colorAdjustments: { ...DEFAULT_CLONE_COLOR_ADJUSTMENTS },
          targetLayerId: resolvedTargetId,
          followTargetLayerTransform: true,
          exactLayerAlphaMask: true,
          metallicSurfaceRelief: false,
          edgeFeather: 8,
          shineOpacity: 100,
          blendMode: 'source-over',
          maskMode: 'auto_layer_contour',
          maskContours: contours,
          motionPoints,
          presetId,
          colorPrimary,
          colorSecondary,
          beamAngleDeg,
          beamWidthRatio,
          beamSoftness,
          shineWidth: rendered.width,
          shineHeight: rendered.height,
          startFrame: sweepStart,
          endFrame: sweepEnd,
          loopCount: 1,
          pauseFrames: 0,
          referenceFrame: currentFrame,
        };

        const newShineLayer: AddedLayer = {
          id,
          assetKey,
          name,
          bitmap: rendered.bitmap,
          originalBitmap: rendered.bitmap,
          cloneBaseBitmap: srcInfo.sourceBitmap || rendered.bitmap,
          originalWidth: rendered.width,
          originalHeight: rendered.height,
          pngBytes: rendered.pngBytes,
          dataUrl: rendered.dataUrl,
          width: rendered.width,
          height: rendered.height,
          bytes: rendered.pngBytes.byteLength,
          transform: {
            ...srcInfo.transform,
            opacity: 100,
          },
          inFrame: 0,
          outFrame: totalFrames - 1,
          copiedFrames: srcInfo.copiedFrames,
          copiedFromKey: srcInfo.copiedFromKey,
          copiedFromDisplayNum: srcInfo.copiedFromDisplayNum,
          shineConfig,
        };

        const targetIdxInOrder = effectiveLayerOrder.indexOf(resolvedTargetId);
        const nextLayerOrder = [...effectiveLayerOrder];
        if (targetIdxInOrder !== -1) {
          nextLayerOrder.splice(targetIdxInOrder + 1, 0, id);
        } else {
          nextLayerOrder.push(id);
        }
        setLayerOrder(nextLayerOrder);

        let nextAdded: AddedLayer[];
        const targetInAddedIdx = addedLayers.findIndex((l) => l.id === resolvedTargetId);
        if (targetInAddedIdx !== -1) {
          nextAdded = [...addedLayers];
          nextAdded.splice(targetInAddedIdx + 1, 0, newShineLayer);
        } else {
          nextAdded = [...addedLayers, newShineLayer];
        }

        const nextKfs = {
          ...layerKeyframes,
          ...(srcInfo.keyframes ? { [id]: srcInfo.keyframes } : {}),
        };
        setAddedLayers(nextAdded);
        setLayerKeyframes(nextKfs);
        setExpandedTimelineLayerIds((prev) => {
          const next = new Set(prev);
          next.add(id);
          return next;
        });
        setSelectedTarget(id);
        setSelectedAssetKey(null);
        setShineEditSubmode('motion_points');
        setActiveTool('Shine');
        pushHistory(docTransform, layerTransforms, hiddenLayerIds, deletedSpriteIndices, {
          addedLayers: nextAdded,
          layerKeyframes: nextKfs,
          layerOrder: nextLayerOrder,
        });
        setLastAction(
          `🎨 تم إنشاء طبقة لمعة ثانية مطابقة للطبقة الأساسية (${bounds.label}) بألوان مضيئة قابلة للتعديل والتحديد`
        );
        return id;
      }

      const rendered = await renderProceduralShineBitmapAndBytes({
        presetId,
        width: shineW,
        height: shineH,
        colorPrimary,
        colorSecondary,
        beamAngleDeg,
        beamWidthRatio,
        beamSoftness,
      });

      const assetKey = `shine_beam_${seqNum}`;
      const name = `✨ لمعة احترافية ${seqNum} (${bounds.label.slice(0, 18)})`;

      const shineConfig: ShineLayerConfig = {
        enabled: true,
        shineSystemMode: 'beam_sweep',
        targetLayerId: resolvedTargetId,
        followTargetLayerTransform: true,
        exactLayerAlphaMask: true,
        metallicSurfaceRelief: true,
        edgeFeather: 2,
        shineOpacity: 100,
        blendMode: 'screen',
        maskMode: 'auto_layer_contour',
        maskContours: contours,
        motionPoints,
        presetId,
        colorPrimary,
        colorSecondary,
        beamAngleDeg,
        beamWidthRatio,
        beamSoftness,
        shineWidth: rendered.width,
        shineHeight: rendered.height,
        startFrame: sweepStart,
        endFrame: sweepEnd,
        loopCount: 1,
        pauseFrames: 0,
        referenceFrame: currentFrame,
      };

      const kfs = buildShineKeyframesFromMotionPoints(
        shineConfig,
        totalFrames,
        canvasW,
        canvasH,
        100
      );

      const startPos = kfs.position?.[sweepStart] || {
        x: Number((motionPoints[0].x - canvasW / 2).toFixed(2)),
        y: Number((motionPoints[0].y - canvasH / 2).toFixed(2)),
      };

      const newShineLayer: AddedLayer = {
        id,
        assetKey,
        name,
        bitmap: rendered.bitmap,
        originalBitmap: rendered.bitmap,
        originalWidth: rendered.width,
        originalHeight: rendered.height,
        pngBytes: rendered.pngBytes,
        dataUrl: rendered.dataUrl,
        width: rendered.width,
        height: rendered.height,
        bytes: rendered.pngBytes.byteLength,
        transform: {
          ...DEFAULT_TRANSFORM,
          x: startPos.x,
          y: startPos.y,
          opacity: 100,
        },
        inFrame: 0,
        outFrame: totalFrames - 1,
        shineConfig,
      };

      // Position new shine layer directly above its target layer in effectiveLayerOrder
      const targetIdxInOrder = effectiveLayerOrder.indexOf(resolvedTargetId);
      const nextLayerOrder = [...effectiveLayerOrder];
      if (targetIdxInOrder !== -1) {
        nextLayerOrder.splice(targetIdxInOrder + 1, 0, id);
      } else {
        nextLayerOrder.push(id);
      }
      setLayerOrder(nextLayerOrder);

      let nextAdded: AddedLayer[];
      const targetInAddedIdx = addedLayers.findIndex((l) => l.id === resolvedTargetId);
      if (targetInAddedIdx !== -1) {
        nextAdded = [...addedLayers];
        nextAdded.splice(targetInAddedIdx + 1, 0, newShineLayer);
      } else {
        nextAdded = [...addedLayers, newShineLayer];
      }
      const nextKfs = { ...layerKeyframes, [id]: kfs };
      setAddedLayers(nextAdded);
      setLayerKeyframes(nextKfs);
      setExpandedTimelineLayerIds((prev) => {
        const next = new Set(prev);
        next.add(id);
        return next;
      });
      setSelectedTarget(id);
      setSelectedAssetKey(null);
      setShineEditSubmode('motion_points');
      setActiveTool('Shine');
      pushHistory(docTransform, layerTransforms, hiddenLayerIds, deletedSpriteIndices, {
        addedLayers: nextAdded,
        layerKeyframes: nextKfs,
        layerOrder: nextLayerOrder,
      });
      setLastAction(
        `✨ تم وضع طبقة اللمعة الاحترافية فوق الطبقة المستهدفة مباشرة (${bounds.label}) بنفس حواف وشكل الطبقة الأصلية 100% بدون أي آثار قص`
      );
      return id;
    },
    [
      selectedTarget,
      addedLayers,
      effectiveLayerOrder,
      hiddenLayerIds,
      spriteLayers,
      traceContoursFromLayerTarget,
      extractSourceLayerCloneInfo,
      totalFrames,
      canvasW,
      canvasH,
      currentFrame,
      layerKeyframes,
      pushHistory,
      docTransform,
      layerTransforms,
      deletedSpriteIndices,
    ]
  );

  const handleUpdateShineConfig = useCallback(
    (
      shineLayerId: string,
      patch: Partial<ShineLayerConfig>,
      options?: {
        regenerateBitmap?: boolean;
        regenerateKeyframes?: boolean;
        actionLabel?: string;
      }
    ) => {
      const targetLayer = addedLayers.find((l) => l.id === shineLayerId);
      if (!targetLayer || !targetLayer.shineConfig) return;

      const nextConfig: ShineLayerConfig = {
        ...targetLayer.shineConfig,
        ...patch,
      };

      let nextBitmap: ImageBitmap | HTMLCanvasElement = targetLayer.bitmap;
      const nextPngBytes = targetLayer.pngBytes;
      const nextDataUrl = targetLayer.dataUrl;
      let nextW = targetLayer.width;
      let nextH = targetLayer.height;

      const isColorClone = nextConfig.shineSystemMode === 'layer_color_clone';

      if (options?.regenerateBitmap && isColorClone) {
        const baseBm =
          targetLayer.cloneBaseBitmap || targetLayer.originalBitmap || targetLayer.bitmap;
        const syncCanvas = renderColorAdjustedLayerCanvasSync({
          sourceBitmap: baseBm,
          width: targetLayer.width,
          height: targetLayer.height,
          adjustments: nextConfig.colorAdjustments,
        });
        nextBitmap = syncCanvas;
        nextW = syncCanvas.width;
        nextH = syncCanvas.height;

        if (shineBakeTimerRef.current !== null) {
          window.clearTimeout(shineBakeTimerRef.current);
        }
        shineBakeTimerRef.current = window.setTimeout(async () => {
          shineBakeTimerRef.current = null;
          try {
            const dataUrl = syncCanvas.toDataURL('image/png');
            const blob: Blob = await new Promise((resolve) =>
              syncCanvas.toBlob((b) => resolve(b || new Blob()), 'image/png')
            );
            const pngBytes = new Uint8Array(await blob.arrayBuffer());
            const bm = await createImageBitmap(blob);
            setAddedLayers((prev) =>
              prev.map((l) =>
                l.id === shineLayerId
                  ? {
                      ...l,
                      bitmap: bm,
                      originalBitmap: bm,
                      pngBytes,
                      dataUrl,
                      bytes: pngBytes.byteLength,
                    }
                  : l
              )
            );
          } catch {}
        }, 200);
      } else {
        // If user adjusts procedural beam sliders while on custom_image, automatically switch to royal_gold procedural SVGA beam
        if (
          options?.regenerateBitmap &&
          nextConfig.presetId === 'custom_image' &&
          (patch.beamAngleDeg !== undefined ||
            patch.beamWidthRatio !== undefined ||
            patch.colorPrimary !== undefined ||
            patch.colorSecondary !== undefined)
        ) {
          nextConfig.presetId = 'royal_gold';
        }

        // Ensure procedural shine bitmap is always a well-proportioned square canvas large enough for any target layer
        if (options?.regenerateBitmap && nextConfig.presetId !== 'custom_image') {
          const curSide = Math.max(
            nextConfig.shineWidth || 0,
            nextConfig.shineHeight || 0,
            targetLayer.width,
            targetLayer.height
          );
          const procSide =
            nextConfig.shineWidth === nextConfig.shineHeight && (nextConfig.shineWidth || 0) >= 240
              ? Math.min(2200, nextConfig.shineWidth!)
              : Math.max(320, Math.min(2200, Math.round(curSide)));
          const syncCanvas = renderProceduralShineCanvasSync({
            presetId: nextConfig.presetId,
            width: procSide,
            height: procSide,
            colorPrimary: nextConfig.colorPrimary || '#fbbf24',
            colorSecondary: nextConfig.colorSecondary || '#ffffff',
            beamAngleDeg: nextConfig.beamAngleDeg ?? -30,
            beamWidthRatio: nextConfig.beamWidthRatio ?? 0.18,
            beamSoftness: nextConfig.beamSoftness ?? 0.85,
          });
          nextBitmap = syncCanvas;
          nextW = syncCanvas.width;
          nextH = syncCanvas.height;

          // Debounce PNG encoding + thumbnail update 200ms after slider drag stops
          if (shineBakeTimerRef.current !== null) {
            window.clearTimeout(shineBakeTimerRef.current);
          }
          shineBakeTimerRef.current = window.setTimeout(async () => {
            shineBakeTimerRef.current = null;
            try {
              const dataUrl = syncCanvas.toDataURL('image/png');
              const blob: Blob = await new Promise((resolve) =>
                syncCanvas.toBlob((b) => resolve(b || new Blob()), 'image/png')
              );
              const pngBytes = new Uint8Array(await blob.arrayBuffer());
              const bm = await createImageBitmap(blob);
              setAddedLayers((prev) =>
                prev.map((l) =>
                  l.id === shineLayerId
                    ? {
                        ...l,
                        bitmap: bm,
                        originalBitmap: bm,
                        pngBytes,
                        dataUrl,
                        bytes: pngBytes.byteLength,
                      }
                    : l
                )
              );
            } catch {}
          }, 200);
        }
      }

      let nextTransform = { ...targetLayer.transform };
      if (patch.shineOpacity !== undefined) {
        const clampedOpa = Math.max(0, Math.min(100, Math.round(patch.shineOpacity)));
        nextTransform = {
          ...nextTransform,
          opacity: clampedOpa,
        };
        setLayerTransforms((prev) => ({
          ...prev,
          [shineLayerId]: nextTransform,
        }));
        setLayerKeyframes((prev) => {
          const existing = prev[shineLayerId];
          if (!existing?.opacity || Object.keys(existing.opacity).length === 0) return prev;
          const updatedOpa: Record<number, number> = {};
          for (const [fKey, val] of Object.entries(existing.opacity)) {
            updatedOpa[Number(fKey)] = val > 0 ? clampedOpa : 0;
          }
          return {
            ...prev,
            [shineLayerId]: {
              ...existing,
              opacity: updatedOpa,
            },
          };
        });
      }

      if (options?.regenerateKeyframes && nextConfig.motionPoints.length >= 1 && !isColorClone) {
        const kfs = buildShineKeyframesFromMotionPoints(
          nextConfig,
          totalFrames,
          canvasW,
          canvasH,
          nextConfig.shineOpacity ?? nextTransform.opacity ?? 100
        );
        const posAtCur =
          kfs.position?.[currentFrame] ||
          kfs.position?.[nextConfig.startFrame] || {
            x: nextTransform.x,
            y: nextTransform.y,
          };
        nextTransform = {
          ...nextTransform,
          x: posAtCur.x,
          y: posAtCur.y,
        };
        setLayerKeyframes((prev) => ({
          ...prev,
          [shineLayerId]: {
            ...prev[shineLayerId],
            position: kfs.position,
            opacity: kfs.opacity,
          },
        }));
      }

      setAddedLayers((prev) =>
        prev.map((l) =>
          l.id === shineLayerId
            ? {
                ...l,
                bitmap: nextBitmap,
                originalBitmap: nextBitmap,
                pngBytes: nextPngBytes,
                dataUrl: nextDataUrl,
                width: nextW,
                height: nextH,
                bytes: nextPngBytes.byteLength,
                transform: nextTransform,
                shineConfig: {
                  ...nextConfig,
                  shineWidth: nextW,
                  shineHeight: nextH,
                },
              }
            : l
        )
      );

      if (options?.actionLabel) {
        setLastAction(options.actionLabel);
      }
    },
    [addedLayers, canvasW, canvasH, totalFrames, currentFrame]
  );

  /**
   * Core feature for ANY layer (original SVGA `sprite_*` layer inside the main `.svga` file OR uploaded `layer_*`):
   * Automatically duplicates the selected layer into a second layer directly above the original layer,
   * applies the Same-Layer Shine + Soft Feather (الفيذر / الفيزا) effect onto the new copy,
   * and opens the Shine Studio panel so the user can immediately tune feathering, colors, and motion.
   * Also supports `{ inPlace: true }` for converting an already-uploaded layer directly without duplicating.
   */
  const handleConvertAddedLayerToColorCloneShine = useCallback(
    async (
      preferredLayerId?: string,
      options?: { inPlace?: boolean }
    ): Promise<string | undefined> => {
      let resolvedTargetId = preferredLayerId || selectedTarget;
      const selectedAdded = addedLayers.find((l) => l.id === resolvedTargetId);
      if (selectedAdded?.shineConfig?.enabled) {
        resolvedTargetId = selectedAdded.shineConfig.targetLayerId || resolvedTargetId;
      }
      if (
        !resolvedTargetId ||
        resolvedTargetId === 'DOCUMENT' ||
        resolvedTargetId.startsWith('merged_group_')
      ) {
        const nonShineAdded = [...addedLayers]
          .reverse()
          .find((l) => !l.shineConfig?.enabled && !hiddenLayerIds.has(l.id));
        if (nonShineAdded) {
          resolvedTargetId = nonShineAdded.id;
        } else if (spriteLayers.length > 0) {
          resolvedTargetId = spriteLayers[0].id;
        } else {
          return undefined;
        }
      }

      if (options?.inPlace) {
        const targetLayer = addedLayers.find((l) => l.id === resolvedTargetId);
        if (targetLayer) {
          const { contours, bounds } = traceContoursFromLayerTarget(resolvedTargetId, true, 28);
          const fullSweep = computeFullLayerShineSweepAndSize(bounds, 'diag_tl_br');
          const originalCustomPreset =
            CLONE_COLOR_PRESETS.find((p) => p.id === 'original_custom')?.adjustments ||
            DEFAULT_CLONE_COLOR_ADJUSTMENTS;

          const shineConfig: ShineLayerConfig = {
            enabled: true,
            shineSystemMode: 'layer_color_clone',
            cloneAnimStyle: 'sweep_reveal',
            colorAdjustments: { ...originalCustomPreset },
            targetLayerId: resolvedTargetId,
            followTargetLayerTransform: false,
            exactLayerAlphaMask: true,
            metallicSurfaceRelief: false,
            edgeFeather: 8,
            shineOpacity: 100,
            blendMode: 'source-over',
            maskMode: 'auto_layer_contour',
            maskContours: contours,
            motionPoints: fullSweep.motionPoints,
            presetId: 'custom_image',
            colorPrimary: '#fbbf24',
            colorSecondary: '#ffffff',
            beamAngleDeg: fullSweep.beamAngleDeg,
            beamWidthRatio: 0.28,
            beamSoftness: 0.92,
            shineWidth: targetLayer.width,
            shineHeight: targetLayer.height,
            startFrame: 0,
            endFrame: Math.max(1, totalFrames - 1),
            loopCount: 1,
            pauseFrames: 0,
            referenceFrame: currentFrame,
          };

          setAddedLayers((prev) =>
            prev.map((l) =>
              l.id === resolvedTargetId
                ? {
                    ...l,
                    name: l.name.startsWith('🎨') ? l.name : `🎨 لمعة: ${l.name}`,
                    cloneBaseBitmap: l.cloneBaseBitmap || l.originalBitmap || l.bitmap,
                    shineConfig,
                  }
                : l
            )
          );
          setSelectedTarget(resolvedTargetId);
          setSelectedAssetKey(null);
          setShineEditSubmode('motion_points');
          setActiveTool('Shine');
          setLastAction(
            `🎨 تم تحويل الطبقة (${targetLayer.name}) مباشرة إلى طبقة لامعة مع تفعيل الفيذر الناعم`
          );
          return resolvedTargetId;
        }
      }

      const { contours, bounds } = traceContoursFromLayerTarget(resolvedTargetId, true, 28);
      const fullSweep = computeFullLayerShineSweepAndSize(bounds, 'diag_tl_br');
      const srcInfo = extractSourceLayerCloneInfo(resolvedTargetId);

      const seqNum = addedLayers.filter((l) => l.shineConfig?.enabled).length + 1;
      const id = `layer_shine_${Date.now()}_${seqNum}`;
      const adjustments: CloneLayerColorAdjustments = {
        ...DEFAULT_CLONE_COLOR_ADJUSTMENTS,
      };

      let rendered: {
        bitmap: ImageBitmap;
        pngBytes: Uint8Array;
        dataUrl: string;
        width: number;
        height: number;
      };

      if (srcInfo.sourceBitmap) {
        rendered = await renderColorAdjustedLayerBitmapAndBytes({
          sourceBitmap: srcInfo.sourceBitmap,
          width: srcInfo.width,
          height: srcInfo.height,
          adjustments,
        });
      } else {
        rendered = await renderProceduralShineBitmapAndBytes({
          presetId: 'royal_gold',
          width: fullSweep.shineWidth,
          height: fullSweep.shineHeight,
          colorPrimary: '#fbbf24',
          colorSecondary: '#ffffff',
          beamAngleDeg: fullSweep.beamAngleDeg,
          beamWidthRatio: 0.28,
          beamSoftness: 0.92,
        });
      }

      const assetKey = `shine_clone_${seqNum}`;
      const cleanLabel = (srcInfo.label || bounds.label || 'Layer').slice(0, 18);
      const name = `🌟 نسخة لامعة + فيذر ${seqNum} (${cleanLabel})`;

      const shineConfig: ShineLayerConfig = {
        enabled: true,
        shineSystemMode: 'layer_color_clone',
        cloneAnimStyle: 'sweep_reveal',
        colorAdjustments: adjustments,
        targetLayerId: resolvedTargetId,
        followTargetLayerTransform: true,
        exactLayerAlphaMask: true,
        metallicSurfaceRelief: false,
        edgeFeather: 8,
        shineOpacity: 100,
        blendMode: 'source-over',
        maskMode: 'auto_layer_contour',
        maskContours: contours,
        motionPoints: fullSweep.motionPoints,
        presetId: 'royal_gold',
        colorPrimary: '#fbbf24',
        colorSecondary: '#ffffff',
        beamAngleDeg: fullSweep.beamAngleDeg,
        beamWidthRatio: 0.28,
        beamSoftness: 0.92,
        shineWidth: rendered.width,
        shineHeight: rendered.height,
        startFrame: 0,
        endFrame: Math.max(1, totalFrames - 1),
        loopCount: 1,
        pauseFrames: 0,
        referenceFrame: currentFrame,
      };

      const newShineLayer: AddedLayer = {
        id,
        assetKey,
        name,
        bitmap: rendered.bitmap,
        originalBitmap: rendered.bitmap,
        cloneBaseBitmap: srcInfo.sourceBitmap || rendered.bitmap,
        originalWidth: rendered.width,
        originalHeight: rendered.height,
        pngBytes: rendered.pngBytes,
        dataUrl: rendered.dataUrl,
        width: rendered.width,
        height: rendered.height,
        bytes: rendered.pngBytes.byteLength,
        transform: {
          ...srcInfo.transform,
          opacity: 100,
        },
        inFrame: 0,
        outFrame: totalFrames - 1,
        copiedFrames: srcInfo.copiedFrames,
        copiedFromKey: srcInfo.copiedFromKey,
        copiedFromDisplayNum: srcInfo.copiedFromDisplayNum,
        shineConfig,
      };

      const targetIdxInOrder = effectiveLayerOrder.indexOf(resolvedTargetId);
      const nextLayerOrder = [...effectiveLayerOrder];
      if (targetIdxInOrder !== -1) {
        nextLayerOrder.splice(targetIdxInOrder + 1, 0, id);
      } else {
        nextLayerOrder.push(id);
      }
      setLayerOrder(nextLayerOrder);

      let nextAdded: AddedLayer[];
      const targetInAddedIdx = addedLayers.findIndex((l) => l.id === resolvedTargetId);
      if (targetInAddedIdx !== -1) {
        nextAdded = [...addedLayers];
        nextAdded.splice(targetInAddedIdx + 1, 0, newShineLayer);
      } else {
        nextAdded = [...addedLayers, newShineLayer];
      }

      const nextKfs = {
        ...layerKeyframes,
        ...(srcInfo.keyframes ? { [id]: srcInfo.keyframes } : {}),
      };
      setAddedLayers(nextAdded);
      setLayerKeyframes(nextKfs);
      setExpandedTimelineLayerIds((prev) => {
        const next = new Set(prev);
        next.add(id);
        return next;
      });
      setSelectedTarget(id);
      setSelectedAssetKey(null);
      setShineEditSubmode('motion_points');
      setActiveTool('Shine');
      pushHistory(docTransform, layerTransforms, hiddenLayerIds, deletedSpriteIndices, {
        addedLayers: nextAdded,
        layerKeyframes: nextKfs,
        layerOrder: nextLayerOrder,
      });
      setLastAction(
        `🌟 تم نسخ الطبقة (${cleanLabel}) تلقائياً وإضافة طبقة ثانية فوقها مع تطبيق تأثير اللمعة والفيذر (Feather)`
      );
      return id;
    },
    [
      selectedTarget,
      addedLayers,
      hiddenLayerIds,
      spriteLayers,
      effectiveLayerOrder,
      traceContoursFromLayerTarget,
      extractSourceLayerCloneInfo,
      totalFrames,
      currentFrame,
      layerKeyframes,
      pushHistory,
      docTransform,
      layerTransforms,
      deletedSpriteIndices,
    ]
  );

  /**
   * Switches an existing Shine Layer between System 1 ('beam_sweep') and System 2 ('layer_color_clone').
   */
  const handleSwitchShineSystemMode = useCallback(
    async (shineLayerId: string, mode: ShineSystemMode) => {
      const targetLayer = addedLayers.find((l) => l.id === shineLayerId);
      if (!targetLayer || !targetLayer.shineConfig) return;
      const sc = targetLayer.shineConfig;

      if (mode === 'layer_color_clone') {
        const srcInfo = extractSourceLayerCloneInfo(sc.targetLayerId);
        const adj = sc.colorAdjustments || DEFAULT_CLONE_COLOR_ADJUSTMENTS;
        if (srcInfo.sourceBitmap) {
          const rendered = await renderColorAdjustedLayerBitmapAndBytes({
            sourceBitmap: srcInfo.sourceBitmap,
            width: srcInfo.width,
            height: srcInfo.height,
            adjustments: adj,
          });
          setAddedLayers((prev) =>
            prev.map((l) =>
              l.id === shineLayerId
                ? {
                    ...l,
                    bitmap: rendered.bitmap,
                    originalBitmap: rendered.bitmap,
                    cloneBaseBitmap: srcInfo.sourceBitmap || rendered.bitmap,
                    pngBytes: rendered.pngBytes,
                    dataUrl: rendered.dataUrl,
                    width: rendered.width,
                    height: rendered.height,
                    bytes: rendered.pngBytes.byteLength,
                    transform: { ...srcInfo.transform, opacity: sc.shineOpacity ?? 100 },
                    copiedFrames: srcInfo.copiedFrames,
                    copiedFromKey: srcInfo.copiedFromKey,
                    copiedFromDisplayNum: srcInfo.copiedFromDisplayNum,
                    shineConfig: {
                      ...sc,
                      shineSystemMode: 'layer_color_clone',
                      cloneAnimStyle: sc.cloneAnimStyle || 'sweep_reveal',
                      colorAdjustments: adj,
                      blendMode: 'source-over',
                      shineWidth: rendered.width,
                      shineHeight: rendered.height,
                    },
                  }
                : l
            )
          );
          setLayerKeyframes((prev) => ({
            ...prev,
            [shineLayerId]: srcInfo.keyframes || {},
          }));
          setLastAction(
            `🎨 تم التبديل إلى النظام الثاني: لمعة نفس الطبقة الأساسية (${srcInfo.label}) بألوان متغيرة`
          );
          return;
        }
      } else {
        // Switch back to System 1 ('beam_sweep')
        const bounds = getTargetLayerBoundsAndBitmapAtFrame(sc.targetLayerId, currentFrame);
        const fullSweep = computeFullLayerShineSweepAndSize(bounds, 'diag_tl_br');
        const rendered = await renderProceduralShineBitmapAndBytes({
          presetId: sc.presetId === 'custom_image' ? 'royal_gold' : sc.presetId,
          width: fullSweep.shineWidth,
          height: fullSweep.shineHeight,
          colorPrimary: sc.colorPrimary || '#fbbf24',
          colorSecondary: sc.colorSecondary || '#ffffff',
          beamAngleDeg: sc.beamAngleDeg ?? fullSweep.beamAngleDeg,
          beamWidthRatio: sc.beamWidthRatio ?? 0.2,
          beamSoftness: sc.beamSoftness ?? 0.85,
        });
        const nextConfig: ShineLayerConfig = {
          ...sc,
          shineSystemMode: 'beam_sweep',
          presetId: sc.presetId === 'custom_image' ? 'royal_gold' : sc.presetId,
          blendMode: 'screen',
          shineWidth: rendered.width,
          shineHeight: rendered.height,
        };
        const kfs = buildShineKeyframesFromMotionPoints(
          nextConfig,
          totalFrames,
          canvasW,
          canvasH,
          sc.shineOpacity ?? 100
        );
        const startPos = kfs.position?.[sc.startFrame] || { x: 0, y: 0 };
        setAddedLayers((prev) =>
          prev.map((l) =>
            l.id === shineLayerId
              ? {
                  ...l,
                  bitmap: rendered.bitmap,
                  originalBitmap: rendered.bitmap,
                  pngBytes: rendered.pngBytes,
                  dataUrl: rendered.dataUrl,
                  width: rendered.width,
                  height: rendered.height,
                  bytes: rendered.pngBytes.byteLength,
                  copiedFrames: undefined,
                  transform: {
                    ...DEFAULT_TRANSFORM,
                    x: startPos.x,
                    y: startPos.y,
                    opacity: sc.shineOpacity ?? 100,
                  },
                  shineConfig: nextConfig,
                }
              : l
          )
        );
        setLayerKeyframes((prev) => ({
          ...prev,
          [shineLayerId]: kfs,
        }));
        setLastAction('✨ تم التبديل إلى النظام الأول: لمعة الشعاع الكلاسيكية');
      }
    },
    [
      addedLayers,
      extractSourceLayerCloneInfo,
      getTargetLayerBoundsAndBitmapAtFrame,
      currentFrame,
      totalFrames,
      canvasW,
      canvasH,
    ]
  );

  const handleUploadCloneColorImage = useCallback(
    async (shineLayerId: string, file: File) => {
      try {
        const rawBm = await createImageBitmap(file);
        const c = document.createElement('canvas');
        c.width = rawBm.width;
        c.height = rawBm.height;
        c.getContext('2d')?.drawImage(rawBm, 0, 0);
        const dataUrl = c.toDataURL('image/png');
        const blob: Blob = await new Promise((resolve) =>
          c.toBlob((b) => resolve(b || new Blob()), 'image/png')
        );
        const pngBytes = new Uint8Array(await blob.arrayBuffer());
        const originalCustom =
          CLONE_COLOR_PRESETS.find((p) => p.id === 'original_custom')?.adjustments ||
          DEFAULT_CLONE_COLOR_ADJUSTMENTS;

        setAddedLayers((prev) =>
          prev.map((l) =>
            l.id === shineLayerId && l.shineConfig
              ? {
                  ...l,
                  bitmap: rawBm,
                  originalBitmap: rawBm,
                  cloneBaseBitmap: rawBm,
                  originalWidth: rawBm.width,
                  originalHeight: rawBm.height,
                  pngBytes,
                  dataUrl,
                  width: rawBm.width,
                  height: rawBm.height,
                  bytes: pngBytes.byteLength,
                  shineConfig: {
                    ...l.shineConfig,
                    shineSystemMode: 'layer_color_clone',
                    colorAdjustments: { ...originalCustom },
                    shineWidth: rawBm.width,
                    shineHeight: rawBm.height,
                  },
                }
              : l
          )
        );
        setLastAction(
          `🎨 تم رفع صورة الطبقة الملونة (${file.name}) بكامل تفاصيلها وحوافها الأصلية لتعمل كطبقة لامعة`
        );
      } catch {
        setLastAction('تعذر قراءة صورة الطبقة الملونة المرفوعة');
      }
    },
    []
  );

  const handleSelectExistingLayerAsCloneSource = useCallback(
    async (shineLayerId: string, sourceLayerId: string) => {
      const srcInfo = extractSourceLayerCloneInfo(sourceLayerId);
      if (!srcInfo.sourceBitmap) return;
      const originalCustom =
        CLONE_COLOR_PRESETS.find((p) => p.id === 'original_custom')?.adjustments ||
        DEFAULT_CLONE_COLOR_ADJUSTMENTS;
      const rendered = await renderColorAdjustedLayerBitmapAndBytes({
        sourceBitmap: srcInfo.sourceBitmap,
        width: srcInfo.width,
        height: srcInfo.height,
        adjustments: originalCustom,
      });

      setAddedLayers((prev) =>
        prev.map((l) =>
          l.id === shineLayerId && l.shineConfig
            ? {
                ...l,
                bitmap: rendered.bitmap,
                originalBitmap: rendered.bitmap,
                cloneBaseBitmap: srcInfo.sourceBitmap || rendered.bitmap,
                pngBytes: rendered.pngBytes,
                dataUrl: rendered.dataUrl,
                width: rendered.width,
                height: rendered.height,
                bytes: rendered.pngBytes.byteLength,
                transform: {
                  ...srcInfo.transform,
                  opacity: l.shineConfig.shineOpacity ?? 100,
                },
                copiedFrames: srcInfo.copiedFrames,
                copiedFromKey: srcInfo.copiedFromKey,
                copiedFromDisplayNum: srcInfo.copiedFromDisplayNum,
                shineConfig: {
                  ...l.shineConfig,
                  shineSystemMode: 'layer_color_clone',
                  customCloneSourceLayerId: sourceLayerId,
                  colorAdjustments: { ...originalCustom },
                  shineWidth: rendered.width,
                  shineHeight: rendered.height,
                },
              }
            : l
        )
      );
      setLastAction(
        `🎨 تم تحديد الطبقة (${srcInfo.label}) لتعمل كطبقة لامعة ومطابقة موضعها وحركتها 100%`
      );
    },
    [extractSourceLayerCloneInfo]
  );

  const handleAutoTraceShineTarget = useCallback(
    (shineLayerId: string, overrideTargetId?: string) => {
      const targetLayer = addedLayers.find((l) => l.id === shineLayerId);
      if (!targetLayer || !targetLayer.shineConfig) return;
      const targetId = overrideTargetId || targetLayer.shineConfig.targetLayerId || 'DOCUMENT';
      const { contours, bounds } = traceContoursFromLayerTarget(targetId, true, 28);
      const fullSweep = computeFullLayerShineSweepAndSize(bounds, 'diag_tl_br');
      handleUpdateShineConfig(
        shineLayerId,
        {
          targetLayerId: targetId,
          maskContours: contours,
          maskMode: 'auto_layer_contour',
          exactLayerAlphaMask: true,
          shineWidth: fullSweep.shineWidth,
          shineHeight: fullSweep.shineHeight,
          beamAngleDeg: fullSweep.beamAngleDeg,
          motionPoints: fullSweep.motionPoints,
          referenceFrame: currentFrame,
        },
        {
          regenerateBitmap: true,
          regenerateKeyframes: true,
          actionLabel: `🎯 تم ضبط اللمعة لتغطي الطبقة (${bounds.label}) بالكامل من أولها لآخرها (${contours[0]?.length || 0} نقطة)`,
        }
      );
    },
    [addedLayers, traceContoursFromLayerTarget, handleUpdateShineConfig, currentFrame]
  );

  const handleApplyShinePresetMask = useCallback(
    (shineLayerId: string, preset: 'ring' | 'rect' | 'clear_for_free_draw') => {
      const targetLayer = addedLayers.find((l) => l.id === shineLayerId);
      if (!targetLayer || !targetLayer.shineConfig) return;
      const bounds = getTargetLayerBoundsAndBitmapAtFrame(
        targetLayer.shineConfig.targetLayerId,
        currentFrame
      );
      if (preset === 'clear_for_free_draw') {
        handleUpdateShineConfig(
          shineLayerId,
          {
            maskContours: [[]],
            maskMode: 'interactive_points',
          },
          {
            actionLabel:
              '✏️ تم تفريغ نقاط القناع — اضغط الآن بالماوس على الكانفاس لوضع نقاط القناع بحرية حول الشكل',
          }
        );
        setShineEditSubmode('mask_points');
        setActiveTool('Shine');
        return;
      }

      if (preset === 'ring') {
        const rx = Math.max(30, (bounds.maxX - bounds.minX) / 2);
        const ry = Math.max(30, (bounds.maxY - bounds.minY) / 2);
        const contours = generateRingFrameMaskContours(bounds.cx, bounds.cy, rx, ry, 0.28, 24);
        handleUpdateShineConfig(
          shineLayerId,
          {
            maskContours: contours,
            maskMode: 'ring_frame',
          },
          {
            actionLabel: '⭕ تم تطبيق قناع إطار دائري مفرغ منحني (مثل إطار الهند) قابل لتحريك النقاط',
          }
        );
        setShineEditSubmode('mask_points');
        return;
      }

      if (preset === 'rect') {
        const w = Math.max(50, bounds.maxX - bounds.minX);
        const h = Math.max(50, bounds.maxY - bounds.minY);
        const contours = generateRectMaskContours(bounds.minX, bounds.minY, w, h);
        handleUpdateShineConfig(
          shineLayerId,
          {
            maskContours: contours,
            maskMode: 'rect_box',
          },
          {
            actionLabel: '⬜ تم تطبيق قناع مستطيل حول الطبقة قابل لتحريك النقاط',
          }
        );
        setShineEditSubmode('mask_points');
      }
    },
    [addedLayers, getTargetLayerBoundsAndBitmapAtFrame, currentFrame, handleUpdateShineConfig]
  );

  const handleRemoveLastShineMaskPoint = useCallback(
    (shineLayerId: string) => {
      const targetLayer = addedLayers.find((l) => l.id === shineLayerId);
      if (!targetLayer || !targetLayer.shineConfig) return;
      const outer = targetLayer.shineConfig.maskContours[0] || [];
      if (outer.length === 0) return;
      const nextOuter = outer.slice(0, -1);
      const nextContours = [nextOuter, ...targetLayer.shineConfig.maskContours.slice(1)];
      handleUpdateShineConfig(
        shineLayerId,
        { maskContours: nextContours },
        { actionLabel: `تم حذف آخر نقطة قناع (متبقي ${nextOuter.length} نقطة)` }
      );
    },
    [addedLayers, handleUpdateShineConfig]
  );

  const handleApplyShineMotionDirection = useCallback(
    (
      shineLayerId: string,
      dir: 'diag_tl_br' | 'diag_tr_bl' | 'horiz_lr' | 'vert_tb' | 'reverse'
    ) => {
      const targetLayer = addedLayers.find((l) => l.id === shineLayerId);
      if (!targetLayer || !targetLayer.shineConfig) return;
      const sc = targetLayer.shineConfig;

      if (dir === 'reverse') {
        const rev = [...sc.motionPoints].reverse();
        handleUpdateShineConfig(
          shineLayerId,
          { motionPoints: rev },
          {
            regenerateKeyframes: true,
            actionLabel: '⇄ تم عكس اتجاه مسار حركة اللمعة',
          }
        );
        return;
      }

      const bounds = getTargetLayerBoundsAndBitmapAtFrame(sc.targetLayerId, currentFrame);
      const fullSweep = computeFullLayerShineSweepAndSize(bounds, dir);

      handleUpdateShineConfig(
        shineLayerId,
        {
          motionPoints: fullSweep.motionPoints,
          beamAngleDeg: fullSweep.beamAngleDeg,
          shineWidth: fullSweep.shineWidth,
          shineHeight: fullSweep.shineHeight,
        },
        {
          regenerateBitmap: true,
          regenerateKeyframes: true,
          actionLabel: '🧭 تم تحديث مسار حركة اللمعة لتغطي الطبقة بالكامل من أولها لآخرها',
        }
      );
      setShineEditSubmode('motion_points');
    },
    [addedLayers, getTargetLayerBoundsAndBitmapAtFrame, currentFrame, handleUpdateShineConfig]
  );

  const handleAddShineMotionMidpoint = useCallback(
    (shineLayerId: string) => {
      const targetLayer = addedLayers.find((l) => l.id === shineLayerId);
      if (!targetLayer || !targetLayer.shineConfig) return;
      const pts = targetLayer.shineConfig.motionPoints || [];
      let nextPts: ShinePoint[];
      if (pts.length === 0) {
        nextPts = [
          { x: Math.round(canvasW * 0.25), y: Math.round(canvasH * 0.25) },
          { x: Math.round(canvasW * 0.75), y: Math.round(canvasH * 0.75) },
        ];
      } else if (pts.length === 1) {
        nextPts = [
          pts[0],
          { x: Math.min(canvasW, pts[0].x + 120), y: Math.min(canvasH, pts[0].y + 120) },
        ];
      } else {
        const last = pts[pts.length - 1];
        const prev = pts[pts.length - 2];
        const mid: ShinePoint = {
          x: Number(((prev.x + last.x) / 2 + 25).toFixed(1)),
          y: Number(((prev.y + last.y) / 2 - 25).toFixed(1)),
        };
        nextPts = [...pts.slice(0, -1), mid, last];
      }
      handleUpdateShineConfig(
        shineLayerId,
        { motionPoints: nextPts },
        {
          regenerateKeyframes: true,
          actionLabel: `📍 تم إضافة نقطة مسار حركة للّمعـة (إجمالي ${nextPts.length} نقاط)`,
        }
      );
      setShineEditSubmode('motion_points');
    },
    [addedLayers, canvasW, canvasH, handleUpdateShineConfig]
  );

  const handleRemoveLastShineMotionPoint = useCallback(
    (shineLayerId: string) => {
      const targetLayer = addedLayers.find((l) => l.id === shineLayerId);
      if (!targetLayer || !targetLayer.shineConfig) return;
      const pts = targetLayer.shineConfig.motionPoints || [];
      if (pts.length <= 2) return;
      const nextPts = [...pts.slice(0, -2), pts[pts.length - 1]];
      handleUpdateShineConfig(
        shineLayerId,
        { motionPoints: nextPts },
        {
          regenerateKeyframes: true,
          actionLabel: `تم حذف النقطة الوسطى من مسار اللمعة (متبقي ${nextPts.length} نقاط)`,
        }
      );
    },
    [addedLayers, handleUpdateShineConfig]
  );

  const handleUploadCustomShineImage = useCallback(
    async (shineLayerId: string, file: File) => {
      try {
        const rawBm = await createImageBitmap(file);
        const feathered = await featherCustomShineBitmap(rawBm);

        setAddedLayers((prev) =>
          prev.map((l) =>
            l.id === shineLayerId && l.shineConfig
              ? {
                  ...l,
                  bitmap: feathered.bitmap,
                  originalBitmap: feathered.bitmap,
                  originalWidth: feathered.width,
                  originalHeight: feathered.height,
                  pngBytes: feathered.pngBytes,
                  dataUrl: feathered.dataUrl,
                  width: feathered.width,
                  height: feathered.height,
                  bytes: feathered.pngBytes.byteLength,
                  shineConfig: {
                    ...l.shineConfig,
                    presetId: 'custom_image',
                    shineWidth: feathered.width,
                    shineHeight: feathered.height,
                  },
                }
              : l
          )
        );
        setLastAction(`✨ تم رفع صورة لمعة مخصصة وتنعيم حوافها لمنع آثار القص (${file.name})`);
      } catch {
        setLastAction('تعذر قراءة صورة اللمعة المرفوعة');
      }
    },
    []
  );

  const handleSelectSvgaAssetAsShineImage = useCallback(
    async (shineLayerId: string, assetKey: string) => {
      const bm = bitmaps[assetKey];
      const th = thumbs[assetKey];
      const rawBytes = movie.im[assetKey];
      if (!bm || !th || !rawBytes) return;

      const feathered = await featherCustomShineBitmap(bm);

      setAddedLayers((prev) =>
        prev.map((l) =>
          l.id === shineLayerId && l.shineConfig
            ? {
                ...l,
                bitmap: feathered.bitmap,
                originalBitmap: feathered.bitmap,
                originalWidth: feathered.width,
                originalHeight: feathered.height,
                pngBytes: feathered.pngBytes,
                dataUrl: feathered.dataUrl,
                width: feathered.width,
                height: feathered.height,
                bytes: feathered.pngBytes.byteLength,
                shineConfig: {
                  ...l.shineConfig,
                  presetId: 'custom_image',
                  shineWidth: feathered.width,
                  shineHeight: feathered.height,
                },
              }
            : l
        )
      );
      setLastAction(`✨ تم اختيار صورة اللمعة (${assetKey}) وتنعيم حوافها لمنع آثار القص`);
    },
    [bitmaps, thumbs, movie.im]
  );

  const handleConvertExistingSpriteToShineLayer = useCallback(
    async (spriteIdx: number) => {
      const sp = movie.sp[spriteIdx];
      if (!sp) return;
      const bm = sp.key ? bitmaps[sp.key] : undefined;
      const th = sp.key ? thumbs[sp.key] : undefined;
      const rawBytes = sp.key ? movie.im[sp.key] : undefined;
      const extracted = extractShineConfigFromExistingSprite(
        sp.fr,
        th?.w || bm?.width || canvasW,
        th?.h || bm?.height || canvasH,
        canvasW,
        canvasH
      );

      let shineBm = bm;
      let shineBytes = rawBytes;
      let shineUrl = th?.url || '';
      let shineW = th?.w || bm?.width || 300;
      let shineH = th?.h || bm?.height || 300;

      if (!shineBm || !shineBytes) {
        const rendered = await renderProceduralShineBitmapAndBytes({
          presetId: 'royal_gold',
          width: 320,
          height: 320,
          colorPrimary: '#fde047',
          colorSecondary: '#ffffff',
          beamAngleDeg: -32,
          beamWidthRatio: 0.28,
          beamSoftness: 0.85,
        });
        shineBm = rendered.bitmap;
        shineBytes = rendered.pngBytes;
        shineUrl = rendered.dataUrl;
        shineW = rendered.width;
        shineH = rendered.height;
      }

      const maskContours =
        extracted?.maskContours && extracted.maskContours.length > 0
          ? extracted.maskContours
          : generateRingFrameMaskContours(
              canvasW / 2,
              canvasH / 2,
              Math.min(canvasW, canvasH) * 0.36,
              Math.min(canvasW, canvasH) * 0.36,
              0.28,
              24
            );
      const motionPoints =
        extracted?.motionPoints && extracted.motionPoints.length >= 2
          ? extracted.motionPoints
          : [
              { x: Math.round(canvasW * 0.2), y: Math.round(canvasH * 0.2) },
              { x: Math.round(canvasW * 0.5), y: Math.round(canvasH * 0.5) },
              { x: Math.round(canvasW * 0.8), y: Math.round(canvasH * 0.8) },
            ];
      const sweepStart = extracted?.startFrame ?? 0;
      const sweepEnd = extracted?.endFrame ?? Math.max(1, totalFrames - 1);

      const id = `layer_shine_sp_${spriteIdx}_${Date.now()}`;
      const newConfig: ShineLayerConfig = {
        enabled: true,
        targetLayerId: 'DOCUMENT',
        followTargetLayerTransform: false,
        exactLayerAlphaMask: true,
        blendMode: 'screen',
        maskMode: 'interactive_points',
        maskContours,
        motionPoints,
        presetId: sp.key && bm ? 'custom_image' : 'royal_gold',
        colorPrimary: '#fde047',
        colorSecondary: '#ffffff',
        beamAngleDeg: -32,
        beamWidthRatio: 0.28,
        beamSoftness: 0.85,
        shineWidth: shineW,
        shineHeight: shineH,
        startFrame: sweepStart,
        endFrame: sweepEnd,
        loopCount: 1,
        pauseFrames: 0,
        referenceFrame: currentFrame,
      };

      const kfs = buildShineKeyframesFromMotionPoints(
        newConfig,
        totalFrames,
        canvasW,
        canvasH,
        100
      );
      const startPos = kfs.position?.[sweepStart] || { x: 0, y: 0 };

      const newShineLayer: AddedLayer = {
        id,
        assetKey: `${sp.key || 'shine'}_editable`,
        name: `✨ لمعة: ${sp.key || `#${movie.sp.length - spriteIdx}`}`,
        bitmap: shineBm,
        originalBitmap: shineBm,
        originalWidth: shineW,
        originalHeight: shineH,
        pngBytes: shineBytes,
        dataUrl: shineUrl,
        width: shineW,
        height: shineH,
        bytes: shineBytes.byteLength,
        transform: { ...DEFAULT_TRANSFORM, x: startPos.x, y: startPos.y, opacity: 100 },
        inFrame: 0,
        outFrame: totalFrames - 1,
        shineConfig: newConfig,
      };

      // Hide original sprite so the new editable shine layer replaces it cleanly
      setHiddenLayerIds((prev) => {
        const next = new Set(prev);
        next.add(`sprite_${spriteIdx}`);
        return next;
      });
      setAddedLayers((prev) => [...prev, newShineLayer]);
      setLayerKeyframes((prev) => ({ ...prev, [id]: kfs }));
      setSelectedTarget(id);
      setSelectedAssetKey(null);
      setShineEditSubmode('mask_points');
      setActiveTool('Shine');
      setLastAction(
        `✨ تم استخراج قناع ومسار لمعة الطبقة (${sp.key}) لتحرير نقاطها بحرية على الكانفاس`
      );
    },
    [movie.sp, movie.im, bitmaps, thumbs, canvasW, canvasH, totalFrames, currentFrame]
  );

  // Target options list for SvgaShineStudioPanel
  const shineTargetOptions = useMemo<ShineTargetOption[]>(() => {
    const opts: ShineTargetOption[] = [
      { id: 'DOCUMENT', label: `📐 كامل إطار المشروع (${canvasW}×${canvasH})` },
    ];
    addedLayers.forEach((al) => {
      if (al.shineConfig?.enabled) return;
      opts.push({
        id: al.id,
        label: `🖼️ طبقة مضافة: ${al.name} (${al.width}×${al.height})`,
        assetKey: al.assetKey,
      });
    });
    spriteLayers.forEach((sl) => {
      opts.push({
        id: sl.id,
        label: `🎞️ طبقة #${sl.displayNum}: ${sl.key}`,
        assetKey: sl.key,
      });
    });
    shapes.forEach((sh) => {
      opts.push({
        id: sh.id,
        label: `🔷 شكل/نص: ${sh.name}`,
      });
    });
    return opts;
  }, [canvasW, canvasH, addedLayers, spriteLayers, shapes]);

  // Expose programmatic helpers on window for automated E2E verification
  useEffect(() => {
    (window as any).__svgaCopyMotionToAddedLayer = handleCopyMotionFromSpriteToAddedLayer;
    (window as any).__svgaDuplicateLayer = handleDuplicateLayer;
    (window as any).__svgaFlipLayerHorizontally = handleFlipLayerHorizontally;
    (window as any).__svgaFlipLayerVertically = handleFlipLayerVertically;
    (window as any).__svgaBakeAddedLayerDimensions = handleBakeAddedLayerDimensions;
    (window as any).__svgaUpdateLayerTransform = updateLayerTransformById;
    (window as any).__svgaCreateShineLayer = handleCreateShineLayer;
    (window as any).__svgaUpdateShineConfig = handleUpdateShineConfig;
    (window as any).__svgaSeedTestProject = async () => {
      const c1 = document.createElement('canvas');
      c1.width = 240;
      c1.height = 240;
      const ctx1 = c1.getContext('2d')!;
      ctx1.fillStyle = '#a855f7';
      ctx1.beginPath();
      ctx1.arc(120, 120, 90, 0, Math.PI * 2);
      ctx1.fill();
      const blob1: Blob = await new Promise((r) => c1.toBlob((b) => r(b!), 'image/png'));
      const bm1 = await createImageBitmap(blob1);
      const bytes1 = new Uint8Array(await blob1.arrayBuffer());

      const c2 = document.createElement('canvas');
      c2.width = 120;
      c2.height = 120;
      const ctx2 = c2.getContext('2d')!;
      ctx2.fillStyle = '#f59e0b';
      ctx2.fillRect(10, 10, 100, 100);
      ctx2.strokeStyle = '#fef08a';
      ctx2.lineWidth = 6;
      ctx2.strokeRect(10, 10, 100, 100);
      const blob2: Blob = await new Promise((r) => c2.toBlob((b) => r(b!), 'image/png'));
      const bm2 = await createImageBitmap(blob2);
      const bytes2 = new Uint8Array(await blob2.arrayBuffer());

      const frames = Array.from({ length: 30 }, (_, i) => ({
        a: 1,
        x: 0,
        y: 0,
        w: 240,
        h: 240,
        t: [1 + i * 0.01, 0, 0, 1 + i * 0.01, 130 + i * 2, 130] as [
          number,
          number,
          number,
          number,
          number,
          number,
        ],
        shapesRaw: [],
      }));

      setMovie({
        w: 500,
        h: 500,
        fps: 30,
        n: 30,
        im: { crown_glow: bytes1 },
        sp: [{ key: 'crown_glow', fr: frames }],
      });
      setBitmaps({ crown_glow: bm1 });
      setThumbs({ crown_glow: { url: c1.toDataURL('image/png'), w: 240, h: 240 } });

      const addedId = 'layer_test_1';
      const newLayer: AddedLayer = {
        id: addedId,
        assetKey: 'custom_badge_1',
        name: 'custom_badge',
        bitmap: bm2,
        pngBytes: bytes2,
        dataUrl: c2.toDataURL('image/png'),
        width: 120,
        height: 120,
        bytes: bytes2.byteLength,
        transform: { ...DEFAULT_TRANSFORM },
        inFrame: 0,
        outFrame: 29,
      };
      setAddedLayers([newLayer]);
      setSelectedTarget(addedId);
      setSelectedAssetKey(null);
      return addedId;
    };
    (window as any).__svgaEditorState = () => ({
      spriteCount: movie.sp.length,
      addedLayers: addedLayers.map((a) => ({
        id: a.id,
        name: a.name,
        width: a.width,
        height: a.height,
        transform: a.transform,
        effectivePixelWidth: Math.max(1, Math.round((a.width * Math.abs(a.transform.sx)) / 100)),
        effectivePixelHeight: Math.max(1, Math.round((a.height * Math.abs(a.transform.sy)) / 100)),
        inFrame: a.inFrame,
        outFrame: a.outFrame,
        copiedFromKey: a.copiedFromKey || null,
        copiedFramesCount: a.copiedFrames?.length || 0,
        shineConfig: a.shineConfig || null,
      })),
      selectedTarget,
      mergedGroups: mergedGroups.map((g) => ({
        id: g.id,
        name: g.name,
        isUngrouped: Boolean(g.isUngrouped),
        transform: g.transform,
        spriteCount: g.spriteIds.length,
      })),
    });
  }, [
    handleCopyMotionFromSpriteToAddedLayer,
    handleDuplicateLayer,
    handleFlipLayerHorizontally,
    handleFlipLayerVertically,
    handleBakeAddedLayerDimensions,
    updateLayerTransformById,
    handleCreateShineLayer,
    handleUpdateShineConfig,
    movie.sp.length,
    addedLayers,
    mergedGroups,
    selectedTarget,
  ]);


  // Keyboard shortcuts (Ctrl+Z Undo, Ctrl+Y Redo, Delete to delete layer, Space to play/pause)
  // Also Mouse Back / Forward buttons (button 3 / 4) for Undo / Redo!
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
        return;
      }
      if (e.key === 'Escape') {
        setCropRect(null);
        setContextMenu(null);
        return;
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedTarget !== 'DOCUMENT') {
          e.preventDefault();
          handleDeleteLayer(selectedTarget);
        }
      } else if (e.key === ' ') {
        e.preventDefault();
        setPlaying((p) => !p);
      } else if (e.key === 'Enter' && activeTool === 'Pen' && penDraftPoints.length >= 2) {
        e.preventDefault();
        finishPenDraft();
      }
    };

    const onMouseUpGlobal = (e: MouseEvent) => {
      if (e.button === 3) {
        e.preventDefault();
        handleUndo();
      } else if (e.button === 4) {
        e.preventDefault();
        handleRedo();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('mouseup', onMouseUpGlobal);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('mouseup', onMouseUpGlobal);
    };
  });

  // Hit-test topmost visible layer at canvas coordinate (cx, cy)
  const hitTestCanvasPoint = (
    cx: number,
    cy: number
  ): { target: string; assetKey: string | null } => {
    const docT = getEffectiveTransform('DOCUMENT', undefined, currentFrame);

    // 1. Check shapes in reverse order
    for (let i = shapes.length - 1; i >= 0; i--) {
      const sh = shapes[i];
      if (hiddenLayerIds.has(sh.id)) continue;
      if (currentFrame < sh.inFrame || currentFrame > sh.outFrame) continue;
      const lt = getEffectiveTransform(sh.id, sh.assetKey, currentFrame);
      const mat = computeAddedLayerFrameMatrix(sh.w, sh.h, canvasW, canvasH, lt, docT);
      const inv = invertAffine(mat);
      if (!inv) continue;
      const lx = inv[0] * cx + inv[2] * cy + inv[4];
      const ly = inv[1] * cx + inv[3] * cy + inv[5];
      if (lx >= 0 && lx <= sh.w && ly >= 0 && ly <= sh.h) {
        return { target: sh.id, assetKey: null };
      }
    }

    // 2. Check added image layers in reverse order
    for (let i = addedLayers.length - 1; i >= 0; i--) {
      const al = addedLayers[i];
      if (hiddenLayerIds.has(al.id)) continue;
      if (currentFrame < al.inFrame || currentFrame > al.outFrame) continue;
      const lt = getEffectiveTransform(al.id, al.assetKey, currentFrame);
      if (al.copiedFrames && al.copiedFrames.length > 0 && !al.shineConfig?.enabled) {
        const safeIdx = Math.max(0, Math.min(al.copiedFrames.length - 1, currentFrame));
        const cf = al.copiedFrames[safeIdx];
        if (!cf || cf.a <= 0.01) continue;
        const fw = cf.w || al.width || canvasW;
        const fh = cf.h || al.height || canvasH;
        const mat = computeSpriteFrameMatrix(cf, fw, fh, canvasW, canvasH, lt, docT);
        const inv = invertAffine(mat);
        if (!inv) continue;
        const lx = inv[0] * cx + inv[2] * cy + inv[4];
        const ly = inv[1] * cx + inv[3] * cy + inv[5];
        const fx = cf.x || 0;
        const fy = cf.y || 0;
        if (lx >= fx && lx <= fx + fw && ly >= fy && ly <= fy + fh) {
          return { target: al.id, assetKey: null };
        }
        continue;
      }
      const mat = computeAddedLayerFrameMatrix(al.width, al.height, canvasW, canvasH, lt, docT);
      const inv = invertAffine(mat);
      if (!inv) continue;
      const lx = inv[0] * cx + inv[2] * cy + inv[4];
      const ly = inv[1] * cx + inv[3] * cy + inv[5];
      if (lx >= 0 && lx <= al.width && ly >= 0 && ly <= al.height) {
        return { target: al.id, assetKey: null };
      }
    }

    // 3. Check SVGA sprites from topmost visual layer down to backmost
    const spriteToGroupMap = new Map<number, MergedGroup>();
    mergedGroups.forEach((g) => {
      g.spriteIds.forEach((sid) => {
        const sIdx = Number(sid.replace('sprite_', ''));
        spriteToGroupMap.set(sIdx, g);
      });
    });

    const orderedSpriteIndices = movie.sp.map((_, i) => i).sort((a, b) => {
      const groupA = spriteToGroupMap.get(a);
      const groupB = spriteToGroupMap.get(b);
      const orderA = groupA ? mergedGroups.indexOf(groupA) : mergedGroups.length;
      const orderB = groupB ? mergedGroups.indexOf(groupB) : mergedGroups.length;
      if (orderA !== orderB) return orderB - orderA;
      return a - b;
    });

    for (let k = orderedSpriteIndices.length - 1; k >= 0; k--) {
      const idx = orderedSpriteIndices[k];
      if (deletedSpriteIndices.has(idx)) continue;
      const spriteId = `sprite_${idx}`;
      if (hiddenLayerIds.has(spriteId)) continue;
      const parentGroup = spriteToGroupMap.get(idx);
      if (parentGroup && hiddenLayerIds.has(parentGroup.id)) continue;

      const s = movie.sp[idx];
      const resolved = resolveSpriteFrameAt(s, currentFrame, totalFrames, spriteFrameRanges[idx]);
      const f = resolved.frameObj;
      if (!f || !resolved.visible || f.a <= 0.01) continue;
      const bm = s.key ? bitmaps[s.key] : undefined;
      const assetW = bm?.width || thumbs[s.key]?.w || f.w || canvasW;
      const assetH = bm?.height || thumbs[s.key]?.h || f.h || canvasH;
      const lt = getEffectiveTransform(spriteId, s.key, currentFrame);
      const groupT = parentGroup
        ? getEffectiveTransform(parentGroup.id, undefined, currentFrame)
        : DEFAULT_TRANSFORM;

      let mat = computeSpriteFrameMatrix(f, assetW, assetH, canvasW, canvasH, lt, DEFAULT_TRANSFORM);
      if (!isIdentityLayerTransform(groupT)) {
        const mGroup = buildPivotTransformMatrix(canvasW / 2, canvasH / 2, canvasW / 2, canvasH / 2, groupT);
        mat = multiplyAffine(mGroup, mat);
      }
      if (!isIdentityLayerTransform(docT)) {
        const mDoc = buildPivotTransformMatrix(canvasW / 2, canvasH / 2, canvasW / 2, canvasH / 2, docT);
        mat = multiplyAffine(mDoc, mat);
      }

      const inv = invertAffine(mat);
      if (!inv) continue;
      const lx = inv[0] * cx + inv[2] * cy + inv[4];
      const ly = inv[1] * cx + inv[3] * cy + inv[5];
      const fx = f.x || 0;
      const fy = f.y || 0;
      const fw = f.w || assetW;
      const fh = f.h || assetH;
      if (lx >= fx && lx <= fx + fw && ly >= fy && ly <= fy + fh) {
        if (parentGroup && !parentGroup.isUngrouped) {
          return { target: parentGroup.id, assetKey: null };
        }
        return { target: spriteId, assetKey: s.key || null };
      }
    }

    return { target: selectedTarget, assetKey: selectedAssetKey };
  };

  const clientToCanvasCoords = (
    e: React.PointerEvent<HTMLCanvasElement> | React.MouseEvent<HTMLCanvasElement>
  ): { x: number; y: number } => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * canvasW;
    const y = ((e.clientY - rect.top) / Math.max(1, rect.height)) * canvasH;
    return { x: Number(x.toFixed(1)), y: Number(y.toFixed(1)) };
  };

  const finishPenDraft = () => {
    if (penDraftPoints.length < 2) {
      setPenDraftPoints([]);
      return;
    }
    const xs = penDraftPoints.map((p) => p.x);
    const ys = penDraftPoints.map((p) => p.y);
    const minX = Math.min(...xs) - 6;
    const minY = Math.min(...ys) - 6;
    const maxX = Math.max(...xs) + 6;
    const maxY = Math.max(...ys) + 6;
    const w = Math.max(24, Math.round(maxX - minX));
    const h = Math.max(24, Math.round(maxY - minY));
    const cx = minX + w / 2;
    const cy = minY + h / 2;

    const id = `shape_${Date.now()}`;
    const newShape: ShapeObject = {
      id,
      assetKey: `vec_path_${shapes.length + 1}`,
      type: 'path',
      name: `Path ${shapes.length + 1}`,
      x: minX,
      y: minY,
      w,
      h,
      color: '#7c5cff',
      strokeColor: '#c4b5fd',
      strokeWidth: 2.5,
      points: penDraftPoints,
      transform: {
        x: Number((cx - canvasW / 2).toFixed(1)),
        y: Number((cy - canvasH / 2).toFixed(1)),
        sx: 100,
        sy: 100,
        rotation: 0,
        opacity: 100,
      },
      inFrame: 0,
      outFrame: totalFrames - 1,
    };
    setShapes((prev) => [...prev, newShape]);
    setPenDraftPoints([]);
    setSelectedTarget(id);
    setSelectedAssetKey(null);
    setActiveTool('Move');
    setLastAction(`Created vector path layer ${newShape.name}`);
  };

  const dragRef = useRef<{
    mode: 'moveLayer' | 'panStage' | 'cropBox' | 'scaleLayer' | 'dragShinePoint';
    handle?: 'tl' | 'tr' | 'br' | 'bl' | 'tm' | 'mr' | 'bm' | 'ml';
    shineKind?: 'mask' | 'motion';
    shineContourIdx?: number;
    shinePointIdx?: number;
    targetId: string;
    assetKey: string | null;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    origSx?: number;
    origSy?: number;
    origZoom?: number;
    centerCanvasX?: number;
    centerCanvasY?: number;
    initialDist?: number;
    initialHandleX?: number;
    initialHandleY?: number;
    canvasStartX?: number;
    canvasStartY?: number;
  } | null>(null);

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    setContextMenu(null);
    if (e.button === 2) return; // Right-click is handled by onContextMenu

    if (activeTool === 'Zoom') {
      if (e.altKey) {
        setZoom((z) => Math.max(25, z - 25));
      } else {
        setZoom((z) => Math.min(300, z + 25));
      }
      return;
    }

    if (activeTool === 'Hand') {
      dragRef.current = {
        mode: 'panStage',
        targetId: selectedTarget,
        assetKey: selectedAssetKey,
        startX: e.clientX,
        startY: e.clientY,
        origX: pan.x,
        origY: pan.y,
      };
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }

    // 0a. Check if clicking on an interactive Shine Mask Point or Motion Waypoint handle
    const activeShineLayer = addedLayers.find(
      (l) => l.id === selectedTarget && l.shineConfig?.enabled
    );
    if (activeShineLayer && activeShineLayer.shineConfig && shineHandlesRef.current.length > 0) {
      const cv = canvasRef.current;
      if (cv) {
        const rect = cv.getBoundingClientRect();
        const scaleX = rect.width / Math.max(1, canvasW);
        const scaleY = rect.height / Math.max(1, canvasH);
        let hitShineHandle: (typeof shineHandlesRef.current)[0] | null = null;
        // Prioritize whichever submode is active, or check all handles
        const prioritizedHandles = [...shineHandlesRef.current].sort((a, b) => {
          const aMatch =
            (shineEditSubmode === 'mask_points' && a.kind === 'mask') ||
            (shineEditSubmode === 'motion_points' && a.kind === 'motion')
              ? 0
              : 1;
          const bMatch =
            (shineEditSubmode === 'mask_points' && b.kind === 'mask') ||
            (shineEditSubmode === 'motion_points' && b.kind === 'motion')
              ? 0
              : 1;
          return aMatch - bMatch;
        });

        for (const sh of prioritizedHandles) {
          const screenX = rect.left + sh.x * scaleX;
          const screenY = rect.top + sh.y * scaleY;
          if (Math.hypot(e.clientX - screenX, e.clientY - screenY) <= 13) {
            hitShineHandle = sh;
            break;
          }
        }

        if (hitShineHandle) {
          // Alt+Click deletes the mask point or motion waypoint
          if (e.altKey) {
            if (hitShineHandle.kind === 'mask') {
              const nextContours = activeShineLayer.shineConfig.maskContours.map((c, cIdx) =>
                cIdx === hitShineHandle!.contourIdx
                  ? c.filter((_, pIdx) => pIdx !== hitShineHandle!.pointIdx)
                  : c
              );
              handleUpdateShineConfig(
                activeShineLayer.id,
                { maskContours: nextContours },
                { actionLabel: `تم حذف نقطة القناع #${hitShineHandle.pointIdx + 1}` }
              );
            } else if (
              hitShineHandle.kind === 'motion' &&
              activeShineLayer.shineConfig.motionPoints.length > 2
            ) {
              const nextMotion = activeShineLayer.shineConfig.motionPoints.filter(
                (_, pIdx) => pIdx !== hitShineHandle!.pointIdx
              );
              handleUpdateShineConfig(
                activeShineLayer.id,
                { motionPoints: nextMotion },
                {
                  regenerateKeyframes: true,
                  actionLabel: `تم حذف نقطة مسار اللمعة P${hitShineHandle.pointIdx + 1}`,
                }
              );
            }
            return;
          }

          dragRef.current = {
            mode: 'dragShinePoint',
            shineKind: hitShineHandle.kind,
            shineContourIdx: hitShineHandle.contourIdx,
            shinePointIdx: hitShineHandle.pointIdx,
            targetId: activeShineLayer.id,
            assetKey: null,
            startX: e.clientX,
            startY: e.clientY,
            origX: hitShineHandle.x,
            origY: hitShineHandle.y,
          };
          e.currentTarget.setPointerCapture(e.pointerId);
          return;
        }
      }
    }

    // 0b. Handle hit-test: if clicking on a bounding box scale handle of the currently selected layer
    if ((activeTool === 'Move' || activeTool === 'Shine') && activeHandlesRef.current.length > 0) {
      const cv = canvasRef.current;
      if (cv) {
        const rect = cv.getBoundingClientRect();
        const scaleX = rect.width / Math.max(1, canvasW);
        const scaleY = rect.height / Math.max(1, canvasH);
        let hitHandle: (typeof activeHandlesRef.current)[0] | null = null;
        for (const h of activeHandlesRef.current) {
          const screenX = rect.left + h.x * scaleX;
          const screenY = rect.top + h.y * scaleY;
          if (Math.hypot(e.clientX - screenX, e.clientY - screenY) <= 12) {
            hitHandle = h;
            break;
          }
        }
        if (hitHandle) {
          const effectiveTargetId = isAllLayersGrouped ? 'GROUP_ALL' : selectedTarget;
          const effectiveAssetKey = isAllLayersGrouped ? null : selectedAssetKey;
          const curT = getEffectiveTransform(effectiveTargetId, effectiveAssetKey || undefined, currentFrame);
          const center = activeCenterRef.current || { x: canvasW / 2, y: canvasH / 2 };
          const initDist = Math.hypot(hitHandle.x - center.x, hitHandle.y - center.y);
          dragRef.current = {
            mode: 'scaleLayer',
            handle: hitHandle.handle,
            targetId: effectiveTargetId,
            assetKey: effectiveAssetKey,
            startX: e.clientX,
            startY: e.clientY,
            origX: curT.x,
            origY: curT.y,
            origSx: curT.sx,
            origSy: curT.sy,
            origZoom: curT.zoom ?? 100,
            centerCanvasX: center.x,
            centerCanvasY: center.y,
            initialDist: Math.max(4, initDist),
            initialHandleX: hitHandle.x,
            initialHandleY: hitHandle.y,
          };
          e.currentTarget.setPointerCapture(e.pointerId);
          return;
        }
      }
    }

    const pt = clientToCanvasCoords(e);

    // Shine tool: add mask contour point or motion waypoint directly by clicking on Canvas (or create Shine layer if none active)
    if (
      activeTool === 'Shine' ||
      (activeShineLayer &&
        activeShineLayer.shineConfig &&
        activeShineLayer.shineConfig.maskMode === 'interactive_points' &&
        shineEditSubmode === 'mask_points')
    ) {
      if (!activeShineLayer || !activeShineLayer.shineConfig) {
        const hit = hitTestCanvasPoint(pt.x, pt.y);
        handleCreateShineLayer(hit.target);
        return;
      }

      if (shineEditSubmode === 'motion_points') {
        const curMotion = activeShineLayer.shineConfig.motionPoints || [];
        const nextMotion = [...curMotion, { x: pt.x, y: pt.y }];
        handleUpdateShineConfig(
          activeShineLayer.id,
          { motionPoints: nextMotion },
          {
            regenerateKeyframes: true,
            actionLabel: `📍 تم وضع نقطة مسار حركة اللمعة P${nextMotion.length} عند (${pt.x}, ${pt.y})`,
          }
        );
        return;
      }

      // Default in Shine tool / mask_points submode: append point to outer mask contour
      const curOuter = activeShineLayer.shineConfig.maskContours[0] || [];
      const nextOuter = [...curOuter, { x: pt.x, y: pt.y }];
      const nextContours = [
        nextOuter,
        ...activeShineLayer.shineConfig.maskContours.slice(1),
      ];
      handleUpdateShineConfig(
        activeShineLayer.id,
        {
          maskContours: nextContours,
          maskMode: 'interactive_points',
        },
        {
          actionLabel: `🎯 تم وضع نقطة قناع اللمعة #${nextOuter.length} عند (${pt.x}, ${pt.y})`,
        }
      );
      return;
    }

    // Crop tool (or Shift+drag in Move tool): drag a rectangular selection on the layer
    if (activeTool === 'Crop' || (activeTool === 'Move' && e.shiftKey)) {
      if (selectedTarget === 'DOCUMENT') {
        const hit = hitTestCanvasPoint(pt.x, pt.y);
        if (hit.target !== 'DOCUMENT') {
          setSelectedTarget(hit.target);
          setSelectedAssetKey(hit.assetKey);
        }
      }
      setCropRect({ x: pt.x, y: pt.y, w: 1, h: 1 });
      dragRef.current = {
        mode: 'cropBox',
        targetId: selectedTarget,
        assetKey: selectedAssetKey,
        startX: e.clientX,
        startY: e.clientY,
        origX: 0,
        origY: 0,
        canvasStartX: pt.x,
        canvasStartY: pt.y,
      };
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }

    if (activeTool === 'Pen') {
      setPenDraftPoints((prev) => [...prev, pt]);
      setLastAction(`Pen point (${pt.x}, ${pt.y}) — Press Enter or click Finish Path`);
      return;
    }

    if (activeTool === 'Shape') {
      handleAddShape('rectangle', pt.x - canvasW / 2, pt.y - canvasH / 2);
      setActiveTool('Move');
      return;
    }

    if (activeTool === 'Text') {
      setNewTextModalOpen(true);
      setActiveTool('Move');
      return;
    }

    if (activeTool === 'Frame') {
      setSelectedTarget('DOCUMENT');
      setSelectedAssetKey(null);
      return;
    }

    // Move tool: hit-test if clicking a visible layer
    let targetId = selectedTarget;
    let assetKey = selectedAssetKey;
    if (isAllLayersGrouped) {
      targetId = 'GROUP_ALL';
      assetKey = null;
      setSelectedTarget('GROUP_ALL');
      setSelectedAssetKey(null);
    } else {
      const hit = hitTestCanvasPoint(pt.x, pt.y);
      if (hit.target !== 'DOCUMENT') {
        targetId = hit.target;
        assetKey = hit.assetKey;
        setSelectedTarget(targetId);
        setSelectedAssetKey(assetKey);
      }
    }

    const curT = getEffectiveTransform(targetId, assetKey || undefined, currentFrame);
    dragRef.current = {
      mode: 'moveLayer',
      targetId,
      assetKey,
      startX: e.clientX,
      startY: e.clientY,
      origX: curT.x,
      origY: curT.y,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragRef.current) {
      const cv = canvasRef.current;
      if (cv) {
        const rect = cv.getBoundingClientRect();
        const scaleX = rect.width / Math.max(1, canvasW);
        const scaleY = rect.height / Math.max(1, canvasH);
        if (shineHandlesRef.current.length > 0) {
          const hoveredShinePt = shineHandlesRef.current.find((sh) => {
            const screenX = rect.left + sh.x * scaleX;
            const screenY = rect.top + sh.y * scaleY;
            return Math.hypot(e.clientX - screenX, e.clientY - screenY) <= 13;
          });
          if (hoveredShinePt) {
            e.currentTarget.style.cursor = 'pointer';
            return;
          }
        }
        if ((activeTool === 'Move' || activeTool === 'Shine') && activeHandlesRef.current.length > 0) {
          const hoveredHandle = activeHandlesRef.current.find((h) => {
            const screenX = rect.left + h.x * scaleX;
            const screenY = rect.top + h.y * scaleY;
            return Math.hypot(e.clientX - screenX, e.clientY - screenY) <= 12;
          });
          if (hoveredHandle) {
            e.currentTarget.style.cursor = hoveredHandle.cursor;
            return;
          }
        }
        e.currentTarget.style.cursor = activeTool === 'Shine' ? 'crosshair' : 'default';
      }
      return;
    }

    if (dragRef.current.mode === 'dragShinePoint') {
      const pt = clientToCanvasCoords(e);
      const shineLayerId = dragRef.current.targetId;
      const shineKind = dragRef.current.shineKind;
      const cIdx = dragRef.current.shineContourIdx ?? 0;
      const pIdx = dragRef.current.shinePointIdx ?? 0;
      const targetLayer = addedLayers.find((l) => l.id === shineLayerId);
      if (!targetLayer || !targetLayer.shineConfig) return;

      if (shineKind === 'mask') {
        const nextContours = targetLayer.shineConfig.maskContours.map((contour, idx) =>
          idx === cIdx
            ? contour.map((oldPt, i) => (i === pIdx ? { x: pt.x, y: pt.y } : oldPt))
            : contour
        );
        handleUpdateShineConfig(shineLayerId, {
          maskContours: nextContours,
          maskMode: 'interactive_points',
        });
      } else if (shineKind === 'motion') {
        const nextMotion = targetLayer.shineConfig.motionPoints.map((oldPt, i) =>
          i === pIdx ? { x: pt.x, y: pt.y } : oldPt
        );
        handleUpdateShineConfig(
          shineLayerId,
          { motionPoints: nextMotion },
          { regenerateKeyframes: true }
        );
      }
      return;
    }

    if (dragRef.current.mode === 'panStage') {
      const dx = e.clientX - dragRef.current.startX;
      const dy = e.clientY - dragRef.current.startY;
      setPan({ x: dragRef.current.origX + dx, y: dragRef.current.origY + dy });
      return;
    }

    if (dragRef.current.mode === 'cropBox') {
      const pt = clientToCanvasCoords(e);
      const sx = dragRef.current.canvasStartX ?? pt.x;
      const sy = dragRef.current.canvasStartY ?? pt.y;
      const x = Math.max(0, Math.min(sx, pt.x));
      const y = Math.max(0, Math.min(sy, pt.y));
      const w = Math.min(canvasW - x, Math.abs(pt.x - sx));
      const h = Math.min(canvasH - y, Math.abs(pt.y - sy));
      setCropRect({ x, y, w, h });
      return;
    }

    if (dragRef.current.mode === 'scaleLayer') {
      const pt = clientToCanvasCoords(e);
      const {
        centerCanvasX = canvasW / 2,
        centerCanvasY = canvasH / 2,
        initialDist = 50,
        origSx = 100,
        origSy = 100,
        origZoom = 100,
        handle = 'br',
        initialHandleX = centerCanvasX + 50,
        initialHandleY = centerCanvasY + 50,
      } = dragRef.current;

      let newSx = origSx;
      let newSy = origSy;

      const signX = origSx < 0 ? -1 : 1;
      const signY = origSy < 0 ? -1 : 1;
      const absOrigSx = Math.max(1, Math.abs(origSx));
      const absOrigSy = Math.max(1, Math.abs(origSy));

      if (handle === 'tl' || handle === 'tr' || handle === 'br' || handle === 'bl') {
        const curDist = Math.hypot(pt.x - centerCanvasX, pt.y - centerCanvasY);
        const factor = curDist / Math.max(2, initialDist);
        const kfKey = dragRef.current.targetId === 'GROUP_ALL' ? 'DOCUMENT' : dragRef.current.targetId;
        const hasZoomKf = Boolean(
          layerKeyframes[kfKey]?.zoom && Object.keys(layerKeyframes[kfKey].zoom!).length > 0
        );
        if (hasZoomKf) {
          const newZoom = Math.max(2, Math.min(1000, Number((origZoom * factor).toFixed(1))));
          updateLayerTransformById(
            dragRef.current.targetId,
            dragRef.current.assetKey,
            { zoom: newZoom },
            `تكبير/تصغير بدون مط (${newZoom}%)`
          );
          return;
        }
        newSx = signX * Math.max(2, Math.min(1000, Number((absOrigSx * factor).toFixed(1))));
        newSy = signY * Math.max(2, Math.min(1000, Number((absOrigSy * factor).toFixed(1))));
      } else if (handle === 'mr' || handle === 'ml') {
        const curDistX = Math.abs(pt.x - centerCanvasX);
        const initDistX = Math.abs(initialHandleX - centerCanvasX);
        const factorX = curDistX / Math.max(2, initDistX);
        newSx = signX * Math.max(2, Math.min(1000, Number((absOrigSx * factorX).toFixed(1))));
      } else if (handle === 'tm' || handle === 'bm') {
        const curDistY = Math.abs(pt.y - centerCanvasY);
        const initDistY = Math.abs(initialHandleY - centerCanvasY);
        const factorY = curDistY / Math.max(2, initDistY);
        newSy = signY * Math.max(2, Math.min(1000, Number((absOrigSy * factorY).toFixed(1))));
      }

      updateLayerTransformById(
        dragRef.current.targetId,
        dragRef.current.assetKey,
        { sx: newSx, sy: newSy },
        `Scaled ${dragRef.current.assetKey || dragRef.current.targetId}`
      );
      return;
    }

    const rect = e.currentTarget.getBoundingClientRect();
    const scaleX = canvasW / Math.max(1, rect.width);
    const scaleY = canvasH / Math.max(1, rect.height);
    const dx = Number(((e.clientX - dragRef.current.startX) * scaleX).toFixed(2));
    const dy = Number(((e.clientY - dragRef.current.startY) * scaleY).toFixed(2));
    updateLayerTransformById(dragRef.current.targetId, dragRef.current.assetKey, {
      x: Number((dragRef.current.origX + dx).toFixed(2)),
      y: Number((dragRef.current.origY + dy).toFixed(2)),
    });
  };

  const handleCanvasPointerUp = () => {
    if (dragRef.current) {
      const mode = dragRef.current.mode;
      const movedTarget = dragRef.current.targetId;
      const shineKind = dragRef.current.shineKind;
      const shinePtIdx = dragRef.current.shinePointIdx ?? 0;
      dragRef.current = null;
      if (mode === 'cropBox') {
        setLastAction('تم تحديد المنطقة بالماوس — اختر قص أو فصل أو مسح من الشريط العلوي');
      } else if (mode === 'scaleLayer') {
        setLastAction(`تم تعديل مقاس الطبقة (${movedTarget}) بنجاح`);
      } else if (mode === 'dragShinePoint') {
        setLastAction(
          shineKind === 'mask'
            ? `🎯 تم تحريك نقطة قناع اللمعة #${shinePtIdx + 1}`
            : `📍 تم تحريك نقطة مسار اللمعة P${shinePtIdx + 1} وتحديث الحركة`
        );
      } else {
        setLastAction(`Moved ${selectedAssetKey || movedTarget}`);
      }
    }
  };

  const scrubFromClientX = (clientX: number) => {
    const el = rulerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    const frame = Math.min(totalFrames - 1, Math.max(0, Math.round(ratio * (totalFrames - 1))));
    setCurrentFrame(frame);
  };

  const handleOpenSvgaFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    const buf = await f.arrayBuffer();
    await loadSvgaBuffer(buf, f.name, f.size);
  };

  const handleAddImageLayer = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      try {
        const bm = await createImageBitmap(f);
        const c = document.createElement('canvas');
        c.width = bm.width;
        c.height = bm.height;
        c.getContext('2d')?.drawImage(bm, 0, 0);
        const pngBlob: Blob | null = await new Promise((r) => c.toBlob(r, 'image/png'));
        if (!pngBlob) continue;
        const pngBytes = new Uint8Array(await pngBlob.arrayBuffer());

        const seqNum = addedLayers.length + i + 1;
        const id = `layer_${Date.now()}_${seqNum}`;
        const rawBase = f.name.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9_-]/g, '_');
        const assetKey = rawBase ? `${rawBase}_${seqNum}` : `img_added_${seqNum}`;
        const name = f.name.replace(/\.[^.]+$/, '') || assetKey;

        const newLayer: AddedLayer = {
          id,
          assetKey,
          name,
          bitmap: bm,
          originalBitmap: bm,
          originalWidth: bm.width,
          originalHeight: bm.height,
          pngBytes,
          dataUrl: c.toDataURL('image/png'),
          width: bm.width,
          height: bm.height,
          bytes: pngBytes.byteLength,
          transform: { ...DEFAULT_TRANSFORM },
          inFrame: 0,
          outFrame: totalFrames - 1,
        };
        setAddedLayers((prev) => [...prev, newLayer]);
        setSelectedTarget(id);
        setSelectedAssetKey(null);
        setLastAction(`Added decomposed image layer "${name}" (${bm.width}×${bm.height})`);
      } catch {
        setLastAction(`Could not decode image ${f.name}`);
      }
    }
  };

  const handleMergeSvga = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    setLastAction(`Merging ${f.name}...`);
    try {
      const buf = await f.arrayBuffer();
      const raw = new Uint8Array(buf);
      let other: SvgaMovie;
      if (isPagBinary(raw) || /\.pag(?:\s*\[\d+\]|\s*\(\d+\)|\s+-\s*copy|\s+copy)*$/i.test(f.name.trim())) {
        const decodedPag = await decodePagWithLibpagFallback(raw);
        other = decodedPag.svgaMovie;
      } else {
        try {
          const inf = await decompressDeflate(raw);
          other = parseMovie(inf);
        } catch {
          const decoded = await decodeUniversalFileToSvgaMovie(buf, f.name);
          other = decoded.movie;
        }
      }
      const nextIm = { ...movie.im };
      const nextBm = { ...bitmaps };
      const nextTh = { ...thumbs };

      const keyMap: Record<string, string> = {};
      for (const k of Object.keys(other.im)) {
        let mergedKey = k;
        let suffix = 1;
        while (nextIm[mergedKey]) {
          mergedKey = `${k}_m${suffix++}`;
        }
        keyMap[k] = mergedKey;
        const d = other.im[k];
        nextIm[mergedKey] = d;
        try {
          const mt =
            d[0] === 0x89 && d[1] === 0x50
              ? 'image/png'
              : d[0] === 0xff && d[1] === 0xd8
                ? 'image/jpeg'
                : d[0] === 0x52 && d.length >= 12 && d[8] === 0x57 && d[9] === 0x45
                  ? 'image/webp'
                  : d[0] === 0x47 && d[1] === 0x49 && d[2] === 0x46
                    ? 'image/gif'
                    : 'image/png';
          const blob = new Blob([d as any], { type: mt });
          const bm = await createImageBitmap(blob);
          nextBm[mergedKey] = bm;
          const c = document.createElement('canvas');
          c.width = bm.width;
          c.height = bm.height;
          c.getContext('2d')?.drawImage(bm, 0, 0);
          nextTh[mergedKey] = { url: c.toDataURL('image/png'), w: bm.width, h: bm.height };
        } catch {}
      }

      const startIdx = movie.sp.length;
      const targetFrames = Math.max(movie.n || 1, other.n || 1);
      const mergedSprites = [
        ...movie.sp,
        ...other.sp.map((s) => ({
          ...s,
          key: keyMap[s.key] || s.key,
        })),
      ];

      let updatedMergedGroups = [...mergedGroups];
      let nextDocTransform = docTransform;

      // Ensure existing File 1 layers have their own separate independent group
      // and migrate any GROUP_ALL / docTransform into File 1's group so File 1 and File 2 move independently
      const hasFile1Group = updatedMergedGroups.some((g) => g.spriteIds.includes('sprite_0'));
      if (!hasFile1Group && startIdx > 0) {
        const file1GroupId = `merged_group_main_${Date.now()}`;
        const file1SpriteIds = Array.from({ length: startIdx }, (_, i) => `sprite_${i}`);
        updatedMergedGroups.push({
          id: file1GroupId,
          name: `📁 الملف الأساسي (#1): ${docName || 'الملف الأول'}`,
          spriteIds: file1SpriteIds,
          transform: { ...docTransform },
          isUngrouped: false,
        });
        nextDocTransform = { ...DEFAULT_TRANSFORM };
        setDocTransform(nextDocTransform);
      } else if (isAllLayersGrouped && !isIdentityLayerTransform(docTransform) && updatedMergedGroups.length === 1) {
        updatedMergedGroups = updatedMergedGroups.map((g, idx) =>
          idx === 0
            ? {
                ...g,
                transform: {
                  ...g.transform,
                  x: Number((g.transform.x + docTransform.x).toFixed(2)),
                  y: Number((g.transform.y + docTransform.y).toFixed(2)),
                  sx: Number(((g.transform.sx * docTransform.sx) / 100).toFixed(2)),
                  sy: Number(((g.transform.sy * docTransform.sy) / 100).toFixed(2)),
                  rotation: Number((g.transform.rotation + docTransform.rotation).toFixed(2)),
                },
              }
            : g
        );
        nextDocTransform = { ...DEFAULT_TRANSFORM };
        setDocTransform(nextDocTransform);
      }

      // Always disable global GROUP_ALL lock when multiple independent SVGA groups exist
      if (isAllLayersGrouped) {
        setIsAllLayersGrouped(false);
      }

      // Create independent group for File 2 and place it at top of list (in front on canvas)
      const newGroupId = `merged_group_${Date.now() + 1}`;
      const newSpriteIds: string[] = [];
      for (let i = 0; i < other.sp.length; i++) {
        newSpriteIds.push(`sprite_${startIdx + i}`);
      }
      const newGroup: MergedGroup = {
        id: newGroupId,
        name: `📁 ملف SVGA المدمج (#${updatedMergedGroups.length + 1}): ${f.name}`,
        spriteIds: newSpriteIds,
        transform: { ...DEFAULT_TRANSFORM },
        isUngrouped: false,
      };

      updatedMergedGroups = [newGroup, ...updatedMergedGroups];

      setBitmaps(nextBm);
      setThumbs(nextTh);
      setMovie({
        ...movie,
        w: movie.sp.length === 0 && other.w ? other.w : movie.w,
        h: movie.sp.length === 0 && other.h ? other.h : movie.h,
        fps: movie.sp.length === 0 && other.fps ? other.fps : movie.fps,
        n: targetFrames,
        im: nextIm,
        sp: mergedSprites,
      });

      setMergedGroups(updatedMergedGroups);
      pushHistory(nextDocTransform, layerTransforms, hiddenLayerIds, deletedSpriteIndices, {
        mergedGroups: updatedMergedGroups,
      });

      setSelectedTarget(newGroupId);
      setSelectedAssetKey(null);

      setLastAction(
        `دمج ملف SVGA (${f.name}) كطبقة مستقلة منفصلة (+${other.sp.length} طبقة) — يمكنك تحريكها بمفردها`
      );
    } catch (err: any) {
      setLastAction(`Merge failed: ${err?.message || 'Invalid SVGA'}`);
    }
  };

  // Helper: identify the primary file's group / sprite IDs for Z-order placement ('above' | 'below')
  const primaryGroupObj = useMemo(() => {
    return (
      mergedGroups.find((g) => g.id.startsWith('merged_group_main_')) ||
      mergedGroups.find((g) => g.spriteIds.includes('sprite_0')) ||
      null
    );
  }, [mergedGroups]);

  const getPrimaryTargetId = useCallback(() => {
    return primaryGroupObj ? primaryGroupObj.id : 'DOCUMENT';
  }, [primaryGroupObj]);

  const getPrimarySpriteIdSet = useCallback((): Set<string> => {
    if (primaryGroupObj) return new Set(primaryGroupObj.spriteIds);
    const otherGroupedIds = new Set(mergedGroups.flatMap((g) => g.spriteIds));
    const set = new Set<string>();
    for (let i = 0; i < movie.sp.length; i++) {
      const sid = `sprite_${i}`;
      if (!otherGroupedIds.has(sid) && !deletedSpriteIndices.has(i)) set.add(sid);
    }
    return set;
  }, [primaryGroupObj, mergedGroups, movie.sp.length, deletedSpriteIndices]);

  const isTargetAbovePrimary = useCallback(
    (targetIds: string[]): boolean => {
      if (targetIds.length === 0) return true;
      const pSet = getPrimarySpriteIdSet();
      const tSet = new Set(targetIds);
      const tIndices = effectiveLayerOrder
        .map((id, idx) => (tSet.has(id) ? idx : -1))
        .filter((i) => i >= 0);
      const pIndices = effectiveLayerOrder
        .map((id, idx) => (pSet.has(id) ? idx : -1))
        .filter((i) => i >= 0);
      if (tIndices.length === 0 || pIndices.length === 0) return true;
      const maxP = Math.max(...pIndices);
      const minT = Math.min(...tIndices);
      return minT > maxP;
    },
    [effectiveLayerOrder, getPrimarySpriteIdSet]
  );

  const handleSetAeTargetPositionRelativeToPrimary = useCallback(
    (targetIds: string[], pos: 'above' | 'below') => {
      if (targetIds.length === 0) return;
      const moveSet = new Set(targetIds);
      const baseOrder = [...effectiveLayerOrder];
      const extracted = baseOrder.filter((id) => moveSet.has(id));
      const remaining = baseOrder.filter((id) => !moveSet.has(id));
      const pSet = getPrimarySpriteIdSet();
      if (pos === 'below') {
        const firstPrimaryIdx = remaining.findIndex((id) => pSet.has(id));
        const insertAt = firstPrimaryIdx >= 0 ? firstPrimaryIdx : 0;
        remaining.splice(insertAt, 0, ...extracted);
      } else {
        let lastPrimaryIdx = -1;
        for (let i = remaining.length - 1; i >= 0; i--) {
          if (pSet.has(remaining[i])) {
            lastPrimaryIdx = i;
            break;
          }
        }
        const insertAt = lastPrimaryIdx >= 0 ? lastPrimaryIdx + 1 : remaining.length;
        remaining.splice(insertAt, 0, ...extracted);
      }
      setLayerOrder(remaining);
      pushHistory(docTransform, layerTransforms, hiddenLayerIds, deletedSpriteIndices, {
        layerOrder: remaining,
      });
      setLastAction(
        pos === 'below'
          ? '⬇️ تم تثبيت العنصر خلف الملف الأساسي'
          : '⬆️ تم تقديم العنصر أمام الملف الأساسي'
      );
    },
    [
      effectiveLayerOrder,
      getPrimarySpriteIdSet,
      docTransform,
      layerTransforms,
      hiddenLayerIds,
      deletedSpriteIndices,
      pushHistory,
    ]
  );

  // Add secondary file (any supported format: SVGA, PAG, VAP, YYEVA, MP4, MOV, WebM, GIF, WebP, APNG, Lottie, PNG/JPG/SVG)
  const handleAddSecondaryFileInAeComposer = useCallback(
    async (file: File, zOrder: 'above' | 'below') => {
      setAeComposerStatus(`⏳ جاري استيراد ${file.name}...`);
      try {
        const isPureStaticImage =
          /^image\/(png|jpeg|jpg|bmp|svg\+xml)$/i.test(file.type) ||
          /\.(png|jpe?g|bmp|svg)$/i.test(file.name);

        if (isPureStaticImage) {
          const bm = await createImageBitmap(file);
          const c = document.createElement('canvas');
          c.width = bm.width;
          c.height = bm.height;
          c.getContext('2d')?.drawImage(bm, 0, 0);
          const pngBlob: Blob | null = await new Promise((r) => c.toBlob(r, 'image/png'));
          if (!pngBlob) throw new Error('تعذر قراءة الصورة');
          const pngBytes = new Uint8Array(await pngBlob.arrayBuffer());
          const seqNum = addedLayers.length + 1;
          const id = `layer_${Date.now()}_${seqNum}`;
          const rawBase = file.name.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9_-]/g, '_');
          const assetKey = rawBase ? `${rawBase}_sec_${seqNum}` : `sec_img_${seqNum}`;
          const name = file.name.replace(/\.[^.]+$/, '') || assetKey;
          const newLayer: AddedLayer = {
            id,
            assetKey,
            name,
            bitmap: bm,
            originalBitmap: bm,
            originalWidth: bm.width,
            originalHeight: bm.height,
            pngBytes,
            dataUrl: c.toDataURL('image/png'),
            width: bm.width,
            height: bm.height,
            bytes: pngBytes.byteLength,
            transform: { ...DEFAULT_TRANSFORM },
            inFrame: 0,
            outFrame: Math.max(0, totalFrames - 1),
          };
          const nextAdded = [...addedLayers, newLayer];
          const nextOrder = [...effectiveLayerOrder.filter((x) => x !== id)];
          const pSet = getPrimarySpriteIdSet();
          if (zOrder === 'below') {
            const idx = nextOrder.findIndex((x) => pSet.has(x));
            nextOrder.splice(idx >= 0 ? idx : 0, 0, id);
          } else {
            let lastP = -1;
            for (let i = nextOrder.length - 1; i >= 0; i--) {
              if (pSet.has(nextOrder[i])) {
                lastP = i;
                break;
              }
            }
            nextOrder.splice(lastP >= 0 ? lastP + 1 : nextOrder.length, 0, id);
          }
          setAddedLayers(nextAdded);
          setLayerOrder(nextOrder);
          setSelectedTarget(id);
          setSelectedAssetKey(null);
          pushHistory(docTransform, layerTransforms, hiddenLayerIds, deletedSpriteIndices, {
            addedLayers: nextAdded,
            layerOrder: nextOrder,
          });
          setAeComposerStatus(`✅ تمت إضافة "${name}" (${zOrder === 'below' ? 'خلف الأساسي' : 'أمام الأساسي'})`);
          setLastAction(`✨ تم دمج "${name}" في محرر AE`);
          return;
        }

        // Animated format (SVGA, PAG, VAP, YYEVA, MP4, MOV, WebM, GIF, WebP, APNG, Lottie, ZIP)
        const buf = await file.arrayBuffer();
        const raw = new Uint8Array(buf);
        let other: SvgaMovie;
        if (isPagBinary(raw) || /\.pag(?:\s*\[\d+\]|\s*\(\d+\)|\s+-\s*copy|\s+copy)*$/i.test(file.name.trim())) {
          const decodedPag = await decodePagWithLibpagFallback(raw);
          other = decodedPag.svgaMovie;
        } else {
          try {
            const inf = await decompressDeflate(raw);
            other = parseMovie(inf);
          } catch {
            const decoded = await decodeUniversalFileToSvgaMovie(buf, file.name);
            other = decoded.movie;
          }
        }
        const nextIm = { ...movie.im };
        const nextBm = { ...bitmaps };
        const nextTh = { ...thumbs };
        const keyMap: Record<string, string> = {};
        for (const k of Object.keys(other.im)) {
          let mergedKey = k;
          let suffix = 1;
          while (nextIm[mergedKey]) mergedKey = `${k}_m${suffix++}`;
          keyMap[k] = mergedKey;
          const d = other.im[k];
          nextIm[mergedKey] = d;
          try {
            const mt =
              d[0] === 0x89 && d[1] === 0x50
                ? 'image/png'
                : d[0] === 0xff && d[1] === 0xd8
                  ? 'image/jpeg'
                  : d[0] === 0x52 && d.length >= 12 && d[8] === 0x57 && d[9] === 0x45
                    ? 'image/webp'
                    : d[0] === 0x47 && d[1] === 0x49 && d[2] === 0x46
                      ? 'image/gif'
                      : 'image/png';
            const blob = new Blob([d as any], { type: mt });
            const bm = await createImageBitmap(blob);
            nextBm[mergedKey] = bm;
            const c = document.createElement('canvas');
            c.width = bm.width;
            c.height = bm.height;
            c.getContext('2d')?.drawImage(bm, 0, 0);
            nextTh[mergedKey] = { url: c.toDataURL('image/png'), w: bm.width, h: bm.height };
          } catch {}
        }

        const startIdx = movie.sp.length;
        const targetFrames = Math.max(movie.n || 1, other.n || 1);
        const mergedSprites = [
          ...movie.sp,
          ...other.sp.map((s) => ({ ...s, key: keyMap[s.key] || s.key })),
        ];

        let updatedMergedGroups = [...mergedGroups];
        let nextDocTransform = docTransform;
        const hasFile1Group = updatedMergedGroups.some(
          (g) => g.id.startsWith('merged_group_main_') || g.spriteIds.includes('sprite_0')
        );
        if (!hasFile1Group && startIdx > 0) {
          updatedMergedGroups.push({
            id: `merged_group_main_${Date.now()}`,
            name: `📁 الملف الأساسي (#1): ${docName || 'الملف الأول'}`,
            spriteIds: Array.from({ length: startIdx }, (_, i) => `sprite_${i}`),
            transform: { ...docTransform },
            isUngrouped: false,
          });
          nextDocTransform = { ...DEFAULT_TRANSFORM };
          setDocTransform(nextDocTransform);
        }
        if (isAllLayersGrouped) setIsAllLayersGrouped(false);

        const newGroupId = `merged_group_${Date.now() + 1}`;
        const newSpriteIds = Array.from({ length: other.sp.length }, (_, i) => `sprite_${startIdx + i}`);
        const newGroup: MergedGroup = {
          id: newGroupId,
          name: `📁 ${file.name}`,
          spriteIds: newSpriteIds,
          transform: { ...DEFAULT_TRANSFORM },
          isUngrouped: false,
        };
        updatedMergedGroups =
          zOrder === 'below'
            ? [...updatedMergedGroups, newGroup]
            : [newGroup, ...updatedMergedGroups];

        const baseOrder = [...effectiveLayerOrder];
        const pSet = getPrimarySpriteIdSet();
        if (zOrder === 'below') {
          const firstP = baseOrder.findIndex((x) => pSet.has(x));
          baseOrder.splice(firstP >= 0 ? firstP : 0, 0, ...newSpriteIds);
        } else {
          let lastP = -1;
          for (let i = baseOrder.length - 1; i >= 0; i--) {
            if (pSet.has(baseOrder[i])) {
              lastP = i;
              break;
            }
          }
          baseOrder.splice(lastP >= 0 ? lastP + 1 : baseOrder.length, 0, ...newSpriteIds);
        }

        setBitmaps(nextBm);
        setThumbs(nextTh);
        setMovie({
          ...movie,
          w: movie.sp.length === 0 && other.w ? other.w : movie.w,
          h: movie.sp.length === 0 && other.h ? other.h : movie.h,
          fps: movie.sp.length === 0 && other.fps ? other.fps : movie.fps,
          n: targetFrames,
          im: nextIm,
          sp: mergedSprites,
        });
        setMergedGroups(updatedMergedGroups);
        setLayerOrder(baseOrder);
        setSelectedTarget(newGroupId);
        setSelectedAssetKey(null);
        pushHistory(nextDocTransform, layerTransforms, hiddenLayerIds, deletedSpriteIndices, {
          mergedGroups: updatedMergedGroups,
          layerOrder: baseOrder,
        });
        setAeComposerStatus(
          `✅ تم دمج ${file.name} (+${other.sp.length} طبقة · ${zOrder === 'below' ? 'خلف الأساسي' : 'أمام الأساسي'})`
        );
        setLastAction(`✨ تم دمج "${file.name}" كملف ثاني مستقل في AE`);
      } catch (err: any) {
        setAeComposerStatus(`⚠️ تعذر استيراد الملف: ${err?.message || 'Error'}`);
      }
    },
    [
      addedLayers,
      totalFrames,
      effectiveLayerOrder,
      getPrimarySpriteIdSet,
      docTransform,
      layerTransforms,
      hiddenLayerIds,
      deletedSpriteIndices,
      pushHistory,
      movie,
      bitmaps,
      thumbs,
      mergedGroups,
      docName,
      isAllLayersGrouped,
    ]
  );

  // Add & customize Mask slots directly inside After Effects Studio
  const handleAddAeMaskSlot = useCallback(
    async (kind: 'img' | 'txt') => {
      const existingMasks = addedLayers.filter((l) => l.maskConfig?.isMaskSlot);
      const num = existingMasks.length + 1;
      const defaultW = kind === 'txt' ? Math.min(Math.round(canvasW * 0.72), 360) : Math.min(Math.round(canvasW * 0.44), 240);
      const defaultH = kind === 'txt' ? 76 : defaultW;
      const cfg: AeMaskConfig = {
        isMaskSlot: true,
        srcType: kind,
        shapePreset: kind === 'txt' ? 'roundedRect' : 'circle',
        fillColor: kind === 'txt' ? '#1e1b4b' : '#ec4899',
        textContent: kind === 'txt' ? `الاسم ${num}` : undefined,
        textColor: '#fde047',
        fitMode: 'cover',
      };
      const rendered = await renderAeMaskCanvasAssets({ width: defaultW, height: defaultH, config: cfg });
      if (!rendered) return;
      const id = `layer_mask_${Date.now()}_${num}`;
      const assetKey = kind === 'txt' ? `ae_mask_txt_${num}_${Date.now()}` : `ae_mask_img_${num}_${Date.now()}`;
      const newLayer: AddedLayer = {
        id,
        assetKey,
        name: kind === 'txt' ? `قناع اسم ${num}` : `قناع صورة ${num}`,
        bitmap: rendered.bitmap,
        originalBitmap: rendered.bitmap,
        originalWidth: defaultW,
        originalHeight: defaultH,
        pngBytes: rendered.pngBytes,
        dataUrl: rendered.dataUrl,
        width: defaultW,
        height: defaultH,
        bytes: rendered.pngBytes.byteLength,
        transform: { ...DEFAULT_TRANSFORM },
        inFrame: 0,
        outFrame: Math.max(0, totalFrames - 1),
        maskConfig: cfg,
      };
      const nextAdded = [...addedLayers, newLayer];
      const baseOrder = [...effectiveLayerOrder.filter((x) => x !== id)];
      const pSet = getPrimarySpriteIdSet();
      if (aeMaskPlacement === 'below') {
        const firstP = baseOrder.findIndex((x) => pSet.has(x));
        baseOrder.splice(firstP >= 0 ? firstP : 0, 0, id);
      } else {
        let lastP = -1;
        for (let i = baseOrder.length - 1; i >= 0; i--) {
          if (pSet.has(baseOrder[i])) {
            lastP = i;
            break;
          }
        }
        baseOrder.splice(lastP >= 0 ? lastP + 1 : baseOrder.length, 0, id);
      }
      setAddedLayers(nextAdded);
      setLayerOrder(baseOrder);
      setSelectedTarget(id);
      setSelectedAssetKey(null);
      pushHistory(docTransform, layerTransforms, hiddenLayerIds, deletedSpriteIndices, {
        addedLayers: nextAdded,
        layerOrder: baseOrder,
      });
      setAeComposerStatus(`🎭 تمت إضافة ${newLayer.name} (${aeMaskPlacement === 'below' ? 'خلف الأساسي' : 'أمام الأساسي'})`);
      setLastAction(`🎭 تمت إضافة ${newLayer.name} إلى التايم لاين`);
    },
    [
      addedLayers,
      canvasW,
      totalFrames,
      effectiveLayerOrder,
      getPrimarySpriteIdSet,
      aeMaskPlacement,
      docTransform,
      layerTransforms,
      hiddenLayerIds,
      deletedSpriteIndices,
      pushHistory,
    ]
  );

  const handleUpdateAeMaskLayer = useCallback(
    async (
      layerId: string,
      patch: Partial<AeMaskConfig>,
      dims?: { width?: number; height?: number; name?: string }
    ) => {
      const target = addedLayers.find((l) => l.id === layerId);
      if (!target || !target.maskConfig) return;
      const nextCfg: AeMaskConfig = { ...target.maskConfig, ...patch };
      const nextW = dims?.width !== undefined ? Math.max(16, Math.round(dims.width)) : target.width;
      const nextH = dims?.height !== undefined ? Math.max(16, Math.round(dims.height)) : target.height;
      const rendered = await renderAeMaskCanvasAssets({ width: nextW, height: nextH, config: nextCfg });
      if (!rendered) return;
      const nextAdded = addedLayers.map((l) =>
        l.id === layerId
          ? {
              ...l,
              name: dims?.name !== undefined ? dims.name : l.name,
              width: nextW,
              height: nextH,
              originalWidth: nextW,
              originalHeight: nextH,
              bitmap: rendered.bitmap,
              originalBitmap: rendered.bitmap,
              pngBytes: rendered.pngBytes,
              dataUrl: rendered.dataUrl,
              bytes: rendered.pngBytes.byteLength,
              maskConfig: nextCfg,
            }
          : l
      );
      setAddedLayers(nextAdded);
      pushHistory(docTransform, layerTransforms, hiddenLayerIds, deletedSpriteIndices, {
        addedLayers: nextAdded,
      });
    },
    [addedLayers, docTransform, layerTransforms, hiddenLayerIds, deletedSpriteIndices, pushHistory]
  );

  const handleUploadAeMaskFile = useCallback(
    (layerId: string, mode: 'photo' | 'silhouette', file: File) => {
      const reader = new FileReader();
      reader.onload = async () => {
        const dataUrl = String(reader.result || '');
        if (!dataUrl) return;
        if (mode === 'photo') {
          await handleUpdateAeMaskLayer(layerId, { photoDataUrl: dataUrl });
          setAeComposerStatus(`✅ تم وضع الصورة داخل القناع بنجاح`);
        } else {
          await handleUpdateAeMaskLayer(layerId, {
            shapePreset: 'customImage',
            maskSilhouetteDataUrl: dataUrl,
          });
          setAeComposerStatus(`🎭 تم تحديث شكل القناع بملف PNG المخصص`);
        }
      };
      reader.readAsDataURL(file);
    },
    [handleUpdateAeMaskLayer]
  );

  const handleReplaceImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f || !selectedAssetKey) return;
    try {
      const bm = await createImageBitmap(f);
      const origThumb = thumbs[selectedAssetKey];
      const targetW = origThumb?.w || bm.width;
      const targetH = origThumb?.h || bm.height;

      const c = document.createElement('canvas');
      c.width = targetW;
      c.height = targetH;
      const rCtx = c.getContext('2d');
      if (rCtx) {
        rCtx.imageSmoothingEnabled = true;
        rCtx.imageSmoothingQuality = 'high';
        const aspectMatch =
          Math.abs(bm.width / Math.max(1, bm.height) - targetW / Math.max(1, targetH)) < 0.05;
        if (aspectMatch) {
          rCtx.drawImage(bm, 0, 0, targetW, targetH);
        } else {
          const fitRatio = Math.min(targetW / Math.max(1, bm.width), targetH / Math.max(1, bm.height));
          const dw = bm.width * fitRatio;
          const dh = bm.height * fitRatio;
          const dx = (targetW - dw) / 2;
          const dy = (targetH - dh) / 2;
          rCtx.drawImage(bm, dx, dy, dw, dh);
        }
      }
      const blob: Blob | null = await new Promise((r) => c.toBlob(r, 'image/png'));
      if (!blob) return;
      const bytes = new Uint8Array(await blob.arrayBuffer());
      const resizedBm = await createImageBitmap(blob);
      const dataUrl = c.toDataURL('image/png');

      // Check if applyScope is 'current' and multiple sprites share this asset
      const spriteIdx = selectedTarget.startsWith('sprite_')
        ? Number(selectedTarget.replace('sprite_', ''))
        : -1;
      const usageCount =
        assetStats.assets.find((a) => a.key === selectedAssetKey)?.usageCount || 1;

      if (applyScope === 'current' && spriteIdx >= 0 && usageCount > 1) {
        const newKey = `${selectedAssetKey}_L${movie.sp.length - spriteIdx}`;
        setBitmaps((prev) => ({ ...prev, [newKey]: resizedBm }));
        setThumbs((prev) => ({ ...prev, [newKey]: { url: dataUrl, w: targetW, h: targetH } }));
        setMovie((prev) => ({
          ...prev,
          im: { ...prev.im, [newKey]: bytes },
          sp: prev.sp.map((s, idx) => (idx === spriteIdx ? { ...s, key: newKey } : s)),
        }));
        setSelectedAssetKey(newKey);
        setLastAction(`Replaced image on layer #${movie.sp.length - spriteIdx} (${newKey})`);
      } else {
        setBitmaps((prev) => ({ ...prev, [selectedAssetKey]: resizedBm }));
        setThumbs((prev) => ({
          ...prev,
          [selectedAssetKey]: { url: dataUrl, w: targetW, h: targetH },
        }));
        setMovie((prev) => ({
          ...prev,
          im: { ...prev.im, [selectedAssetKey]: bytes },
        }));
        setLastAction(`Replaced asset ${selectedAssetKey} (${targetW}×${targetH})`);
      }
    } catch {
      setLastAction('Could not replace image');
    }
  };

  const handleApplyInlineImageEdit = async () => {
    if (!editModalKey) return;
    const origThumb = thumbs[editModalKey];
    const W = origThumb?.w || canvasW;
    const H = origThumb?.h || canvasH;
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const ctx = c.getContext('2d');
    if (!ctx) return;

    if (editShowImage && bitmaps[editModalKey]) {
      ctx.drawImage(bitmaps[editModalKey], 0, 0, W, H);
    }
    if (editText.trim()) {
      ctx.font = `bold ${editFontSize}px Inter, system-ui, sans-serif`;
      ctx.fillStyle = editColor;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(editText.trim(), W / 2, H / 2);
    }
    const blob: Blob | null = await new Promise((r) => c.toBlob(r, 'image/png'));
    if (!blob) return;
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const newBm = await createImageBitmap(blob);

    setBitmaps((prev) => ({ ...prev, [editModalKey]: newBm }));
    setThumbs((prev) => ({
      ...prev,
      [editModalKey]: { url: c.toDataURL('image/png'), w: W, h: H },
    }));
    setMovie((prev) => ({ ...prev, im: { ...prev.im, [editModalKey]: bytes } }));
    setLastAction(`Edited image asset ${editModalKey}`);
    setEditModalKey(null);
  };

  const handleAddShape = (
    type: 'rectangle' | 'ellipse' | 'polygon',
    offsetX = 0,
    offsetY = 0
  ) => {
    const seq = shapes.length + 1;
    const id = `shape_${Date.now()}_${seq}`;
    const colors = ['#7c5cff', '#f59e0b', '#10b981', '#ec4899'];
    const color = colors[(seq - 1) % colors.length];
    const w = Math.max(40, Math.round(canvasW * 0.35));
    const h = Math.max(40, Math.round(canvasH * 0.35));
    const newShape: ShapeObject = {
      id,
      assetKey: `shape_${type}_${seq}`,
      type,
      name: `${type.charAt(0).toUpperCase() + type.slice(1)} ${seq}`,
      x: 0,
      y: 0,
      w,
      h,
      color,
      strokeColor: color,
      strokeWidth: 2,
      transform: {
        x: Number(offsetX.toFixed(1)),
        y: Number(offsetY.toFixed(1)),
        sx: 100,
        sy: 100,
        rotation: 0,
        opacity: 100,
      },
      inFrame: 0,
      outFrame: totalFrames - 1,
    };
    setShapes((prev) => [...prev, newShape]);
    setSelectedTarget(id);
    setSelectedAssetKey(null);
    setLastAction(`Added decomposed ${newShape.name} layer`);
  };

  const handleCreateTextLayer = () => {
    const txt = newTextValue.trim() || 'Text';
    const seq = shapes.length + 1;
    const id = `shape_text_${Date.now()}_${seq}`;
    const fSize = Math.max(12, newTextSize || 36);
    const estW = Math.max(120, Math.round(txt.length * fSize * 0.68 + 32));
    const estH = Math.max(48, Math.round(fSize * 1.6));

    const newTextShape: ShapeObject = {
      id,
      assetKey: `text_layer_${seq}`,
      type: 'text',
      name: `Text: ${txt.slice(0, 14)}`,
      text: txt,
      fontSize: fSize,
      x: 0,
      y: 0,
      w: estW,
      h: estH,
      color: newTextColor,
      strokeColor: newTextStroke,
      strokeWidth: 2,
      transform: { ...DEFAULT_TRANSFORM },
      inFrame: 0,
      outFrame: totalFrames - 1,
    };
    setShapes((prev) => [...prev, newTextShape]);
    setSelectedTarget(id);
    setSelectedAssetKey(null);
    setNewTextModalOpen(false);
    setLastAction(`Added decomposed text layer "${txt}"`);
  };

  /**
   * Toggles virtual grouping of all layers ("مجموعة كل الطبقات") without baking or rasterizing.
   * Keeps all original decomposed tracks, vectors, shapes, and audio 100% intact.
   * When grouped, allows dragging, repositioning, and scaling the entire design simultaneously.
   */
  const handleToggleGroupAllLayers = () => {
    const totalCount = movie.sp.length + addedLayers.length + shapes.length;
    if (totalCount === 0) {
      setLastAction('لا توجد طبقات لتجميعها');
      return;
    }

    // If there are multiple merged groups, toggle group/ungroup on the selected group or all groups
    if (mergedGroups.length > 0) {
      setIsAllLayersGrouped(false);
      const anyGrouped = mergedGroups.some((g) => !g.isUngrouped);
      const nextGroups = mergedGroups.map((g) => ({ ...g, isUngrouped: anyGrouped }));
      setMergedGroups(nextGroups);
      if (!anyGrouped && nextGroups[0]) {
        setSelectedTarget(nextGroups[0].id);
        setSelectedAssetKey(null);
        setLastAction('تم تجميع كل ملف SVGA في طبقة مستقلة منفصلة — يمكنك تحريك كل ملف وترتيبه للأعلى أو للأسفل');
      } else {
        setSelectedTarget('DOCUMENT');
        setSelectedAssetKey(null);
        setLastAction('تم فك تجميع الملفات — يمكنك الآن التحكم في كل طبقة فرعية على حدة');
      }
      return;
    }

    // Single file loaded: create a dedicated MergedGroup for File 1 so it has MoveUp/MoveDown arrows and stays separate when File 2 is merged
    if (movie.sp.length > 0) {
      const file1GroupId = `merged_group_main_${Date.now()}`;
      const file1SpriteIds = Array.from({ length: movie.sp.length }, (_, i) => `sprite_${i}`);
      const nextGroup: MergedGroup = {
        id: file1GroupId,
        name: `📁 الملف الأساسي (#1): ${docName || 'الملف الأول'}`,
        spriteIds: file1SpriteIds,
        transform: { ...docTransform },
        isUngrouped: false,
      };
      setDocTransform({ ...DEFAULT_TRANSFORM });
      setIsAllLayersGrouped(false);
      setMergedGroups([nextGroup]);
      setSelectedTarget(file1GroupId);
      setSelectedAssetKey(null);
      setLastAction(
        `تم تجميع الملف (${movie.sp.length} طبقة) في لير مستقل — يمكنك تحريكه لوحده أو رفع ملف ثانٍ وتحريك كل ملف منفصلاً`
      );
      return;
    }

    if (isAllLayersGrouped) {
      setIsAllLayersGrouped(false);
      setSelectedTarget('DOCUMENT');
      setSelectedAssetKey(null);
      setLastAction('تم فك تجميع الطبقات — يمكنك الآن التحكم في كل طبقة على حدة');
    } else {
      setIsAllLayersGrouped(true);
      setSelectedTarget('GROUP_ALL');
      setSelectedAssetKey(null);
      setLastAction(
        `تم تجميع جميع الطبقات (${totalCount} طبقة) في لير موحد — يمكنك تحريكها وتكبيرها معاً`
      );
    }
  };

  /**
   * Builds a true Decomposed SVGA 2.0 binary Blob (never flattening/baking frames).
   * Preserves all individual assets in `movie.im`, all individual `SpriteEntity` tracks in `movie.sp`
   * with their updated 2D affine transforms, and exports all added image/shape/text layers as
   * independent decomposed SVGA assets and SpriteEntity tracks.
   */
  const buildEditedSvgaBlob = async (): Promise<Blob> => {
    const extraLayers: DecomposedExtraLayer[] = [];

    const exportSpriteToGroupMap = new Map<number, MergedGroup>();
    mergedGroups.forEach((g) => {
      g.spriteIds.forEach((sid) => {
        const idx = Number(sid.replace('sprite_', ''));
        exportSpriteToGroupMap.set(idx, g);
      });
    });

    // Helper to resolve target layer world matrix at any frame for Shine layers
    const resolveTargetMatrixAtFrame = (
      targetLayerId: string,
      frameIdx: number
    ): [number, number, number, number, number, number] | null => {
      if (!targetLayerId || targetLayerId === 'DOCUMENT') {
        const dt = getEffectiveTransform('DOCUMENT', undefined, frameIdx);
        return buildPivotTransformMatrix(canvasW / 2, canvasH / 2, canvasW / 2, canvasH / 2, dt);
      }
      if (targetLayerId.startsWith('sprite_')) {
        const sIdx = Number(targetLayerId.replace('sprite_', ''));
        const sp = movie.sp[sIdx];
        if (!sp) return null;
        const resolved = resolveSpriteFrameAt(sp, frameIdx, totalFrames, spriteFrameRanges[sIdx]);
        const f = resolved.frameObj || sp.fr.find((fr) => fr && fr.a > 0.001) || sp.fr[0];
        if (!f) return null;
        const bm = sp.key ? bitmaps[sp.key] : undefined;
        const assetW = bm?.width || thumbs[sp.key]?.w || f.w || canvasW;
        const assetH = bm?.height || thumbs[sp.key]?.h || f.h || canvasH;
        const lt = getEffectiveTransform(targetLayerId, sp.key, frameIdx);
        const dt = getEffectiveTransform('DOCUMENT', undefined, frameIdx);
        let mat = computeSpriteFrameMatrix(f, assetW, assetH, canvasW, canvasH, lt, DEFAULT_TRANSFORM);
        const parentGroup = exportSpriteToGroupMap.get(sIdx);
        const groupT = parentGroup
          ? getEffectiveTransform(parentGroup.id, undefined, frameIdx)
          : DEFAULT_TRANSFORM;
        if (!isIdentityLayerTransform(groupT)) {
          const mGroup = buildPivotTransformMatrix(
            canvasW / 2,
            canvasH / 2,
            canvasW / 2,
            canvasH / 2,
            groupT
          );
          mat = multiplyAffine(mGroup, mat);
        }
        if (!isIdentityLayerTransform(dt)) {
          const mDoc = buildPivotTransformMatrix(canvasW / 2, canvasH / 2, canvasW / 2, canvasH / 2, dt);
          mat = multiplyAffine(mDoc, mat);
        }
        return mat;
      }
      const targetAl = addedLayers.find((x) => x.id === targetLayerId);
      if (targetAl) {
        const lt = getEffectiveTransform(targetAl.id, targetAl.assetKey, frameIdx);
        const dt = getEffectiveTransform('DOCUMENT', undefined, frameIdx);
        return computeAddedLayerFrameMatrix(
          targetAl.width,
          targetAl.height,
          canvasW,
          canvasH,
          lt,
          dt
        );
      }
      const targetSh = shapes.find((x) => x.id === targetLayerId);
      if (targetSh) {
        const lt = getEffectiveTransform(targetSh.id, targetSh.assetKey, frameIdx);
        const dt = getEffectiveTransform('DOCUMENT', undefined, frameIdx);
        return computeAddedLayerFrameMatrix(targetSh.w, targetSh.h, canvasW, canvasH, lt, dt);
      }
      return null;
    };

    for (const al of addedLayers) {
      if (hiddenLayerIds.has(al.id)) continue;
      const kfForAl = layerKeyframes[al.id];
      const isShineLayer = Boolean(al.shineConfig?.enabled);
      const hasScaleKeyframes = Boolean(
        (kfForAl?.scale && Object.keys(kfForAl.scale).length > 0) ||
          (kfForAl?.zoom && Object.keys(kfForAl.zoom).length > 0)
      );
      const zoomFactor = (al.transform.zoom ?? 100) / 100;
      const absSx = Math.abs(al.transform.sx) * zoomFactor;
      const absSy = Math.abs(al.transform.sy) * zoomFactor;
      const needsDimensionBake =
        !isShineLayer &&
        !hasScaleKeyframes &&
        (Math.abs(absSx - 100) > 0.25 || Math.abs(absSy - 100) > 0.25);

      let exportPngBytes = al.pngBytes;
      let exportW = al.width;
      let exportH = al.height;
      let exportTransform: LayerTransform = { ...al.transform };
      let exportCopiedFrames = al.copiedFrames;
      const sourceBm = al.originalBitmap || al.bitmap;

      if (isShineLayer && al.shineConfig) {
        if (sourceBm instanceof HTMLCanvasElement) {
          const blob: Blob | null = await new Promise((r) => sourceBm.toBlob(r, 'image/png'));
          if (blob) {
            exportPngBytes = new Uint8Array(await blob.arrayBuffer());
          }
        }
        const refFrame = al.shineConfig.referenceFrame ?? 0;
        const refTargetMat =
          al.shineConfig.followTargetLayerTransform &&
          al.shineConfig.targetLayerId &&
          al.shineConfig.targetLayerId !== 'DOCUMENT'
            ? resolveTargetMatrixAtFrame(al.shineConfig.targetLayerId, refFrame) || undefined
            : undefined;

        const targetSpriteIdx =
          al.shineConfig.targetLayerId?.startsWith('sprite_')
            ? Number(al.shineConfig.targetLayerId.replace('sprite_', ''))
            : -1;
        const targetGroup =
          targetSpriteIdx >= 0 ? exportSpriteToGroupMap.get(targetSpriteIdx) : undefined;

        const drawTargetMaskForExport = (
          mCtx: CanvasRenderingContext2D,
          targetLayerId: string,
          fIdx: number
        ): boolean => {
          mCtx.clearRect(0, 0, canvasW, canvasH);
          const fDocT = getEffectiveTransform('DOCUMENT', undefined, fIdx);
          const fDocAlpha = hiddenLayerIds.has('DOCUMENT')
            ? 0
            : Math.max(0, Math.min(1, fDocT.opacity / 100));
          let drewAny = false;

          const drawSp = (sIdx: number) => {
            if (deletedSpriteIndices.has(sIdx)) return;
            const sid = `sprite_${sIdx}`;
            const pg = exportSpriteToGroupMap.get(sIdx);
            if (hiddenLayerIds.has(sid) || (pg && hiddenLayerIds.has(pg.id))) return;
            const s = movie.sp[sIdx];
            if (!s) return;
            const resolved = resolveSpriteFrameAt(s, fIdx, totalFrames, spriteFrameRanges[sIdx]);
            const f = resolved.frameObj;
            if (!f || !resolved.visible) return;
            const bm = s.key
              ? bitmaps[s.key] || bitmaps[String(s.key).replace(/\.matte$/i, '')]
              : undefined;
            const hasShapes = Boolean(f.shapesRaw && f.shapesRaw.length > 0);
            if (f.a <= 0.001 && !hasShapes) return;
            const slt = getEffectiveTransform(sid, s.key, fIdx);
            const gT = pg ? getEffectiveTransform(pg.id, undefined, fIdx) : DEFAULT_TRANSFORM;
            const fa = Math.min(
              1,
              Math.max(0, (f.a ?? 1) * fDocAlpha * (gT.opacity / 100) * (slt.opacity / 100))
            );
            if (fa <= 0.001) return;
            const aw = bm?.width || thumbs[s.key]?.w || f.w || canvasW;
            const ah = bm?.height || thumbs[s.key]?.h || f.h || canvasH;
            let mat = computeSpriteFrameMatrix(f, aw, ah, canvasW, canvasH, slt, DEFAULT_TRANSFORM);
            if (!isIdentityLayerTransform(gT)) {
              mat = multiplyAffine(
                buildPivotTransformMatrix(canvasW / 2, canvasH / 2, canvasW / 2, canvasH / 2, gT),
                mat
              );
            }
            if (!isIdentityLayerTransform(fDocT)) {
              mat = multiplyAffine(
                buildPivotTransformMatrix(canvasW / 2, canvasH / 2, canvasW / 2, canvasH / 2, fDocT),
                mat
              );
            }
            mCtx.save();
            mCtx.globalAlpha = fa;
            mCtx.transform(mat[0], mat[1], mat[2], mat[3], mat[4], mat[5]);
            if (f.clipPath) {
              try {
                mCtx.clip(new Path2D(f.clipPath), 'evenodd');
              } catch {}
            }
            if (bm) {
              mCtx.drawImage(bm, f.x || 0, f.y || 0, f.w || bm.width, f.h || bm.height);
              drewAny = true;
            }
            if (hasShapes && f.shapesRaw) {
              for (const rawSh of f.shapesRaw) {
                const parsed = parseSvgaShapeEntity(rawSh);
                mCtx.save();
                if (parsed.transform) {
                  const st = parsed.transform;
                  mCtx.transform(st[0], st[1], st[2], st[3], st[4], st[5]);
                }
                if (parsed.pathD) {
                  try {
                    const p2d = new Path2D(parsed.pathD);
                    if (parsed.fill) {
                      mCtx.fillStyle = parsed.fill;
                      mCtx.fill(p2d);
                      drewAny = true;
                    }
                    if (parsed.stroke && (parsed.strokeWidth ?? 0) > 0) {
                      mCtx.strokeStyle = parsed.stroke;
                      mCtx.lineWidth = parsed.strokeWidth || 1;
                      mCtx.stroke(p2d);
                      drewAny = true;
                    }
                  } catch {}
                }
                mCtx.restore();
              }
            }
            mCtx.restore();
          };

          const drawAl = (tal: AddedLayer) => {
            if (hiddenLayerIds.has(tal.id) || tal.shineConfig?.enabled) return;
            if (fIdx < tal.inFrame || fIdx > tal.outFrame) return;
            const tLt = getEffectiveTransform(tal.id, tal.assetKey, fIdx);
            const bmSrc = tal.originalBitmap || tal.bitmap;
            if (!bmSrc) return;
            if (tal.copiedFrames && tal.copiedFrames.length > 0) {
              const cf = tal.copiedFrames[Math.min(fIdx, tal.copiedFrames.length - 1)];
              if (!cf || (cf.a ?? 0) <= 0.001) return;
              const fa = Math.max(0, Math.min(1, (cf.a ?? 1) * (tLt.opacity / 100) * fDocAlpha));
              if (fa <= 0.001) return;
              const fw = cf.w > 0 ? cf.w : tal.width;
              const fh = cf.h > 0 ? cf.h : tal.height;
              const mat = computeSpriteFrameMatrix(cf, fw, fh, canvasW, canvasH, tLt, fDocT);
              mCtx.save();
              mCtx.globalAlpha = fa;
              mCtx.transform(mat[0], mat[1], mat[2], mat[3], mat[4], mat[5]);
              if (cf.clipPath) {
                try {
                  mCtx.clip(new Path2D(cf.clipPath), 'evenodd');
                } catch {}
              }
              mCtx.drawImage(bmSrc, cf.x || 0, cf.y || 0, fw, fh);
              mCtx.restore();
              drewAny = true;
            } else {
              const fa = Math.max(0, Math.min(1, (tLt.opacity / 100) * fDocAlpha));
              if (fa <= 0.001) return;
              const mat = computeAddedLayerFrameMatrix(
                tal.width,
                tal.height,
                canvasW,
                canvasH,
                tLt,
                fDocT
              );
              mCtx.save();
              mCtx.globalAlpha = fa;
              mCtx.transform(mat[0], mat[1], mat[2], mat[3], mat[4], mat[5]);
              mCtx.drawImage(bmSrc, 0, 0, tal.width, tal.height);
              mCtx.restore();
              drewAny = true;
            }
          };

          if (!targetLayerId || targetLayerId === 'DOCUMENT') {
            effectiveLayerOrder.forEach((lid) => {
              if (lid.startsWith('sprite_')) drawSp(Number(lid.replace('sprite_', '')));
            });
            addedLayers.forEach((l) => drawAl(l));
            return drewAny;
          }
          if (targetLayerId.startsWith('sprite_')) {
            drawSp(Number(targetLayerId.replace('sprite_', '')));
            return drewAny;
          }
          if (targetLayerId.startsWith('merged_group_')) {
            const mg = mergedGroups.find((g) => g.id === targetLayerId);
            mg?.spriteIds.forEach((sid) => drawSp(Number(sid.replace('sprite_', ''))));
            return drewAny;
          }
          const tAl = addedLayers.find((x) => x.id === targetLayerId);
          if (tAl) {
            drawAl(tAl);
            return drewAny;
          }
          return drewAny;
        };

        const unifiedShine = await buildUnifiedSinglePieceShineSvgaExport({
          layerAssetKey: al.assetKey,
          sourceBitmap: sourceBm || null,
          sourcePngBytes: exportPngBytes,
          totalFrames,
          shineWidth: exportW,
          shineHeight: exportH,
          canvasW,
          canvasH,
          inFrame: al.inFrame,
          outFrame: al.outFrame,
          baseTransform: exportTransform,
          keyframes: kfForAl,
          copiedFrames: al.copiedFrames,
          docTransformAtFrame: (fIdx) =>
            interpolateLayerTransform(docTransform, layerKeyframes['DOCUMENT'], fIdx),
          groupTransformAtFrame: targetGroup
            ? (fIdx) => getEffectiveTransform(targetGroup.id, undefined, fIdx)
            : undefined,
          config: {
            ...al.shineConfig,
            referenceTargetMatrix: refTargetMat,
          },
          targetMatrixAtFrame:
            al.shineConfig.followTargetLayerTransform &&
            al.shineConfig.targetLayerId &&
            al.shineConfig.targetLayerId !== 'DOCUMENT'
              ? (fIdx) => resolveTargetMatrixAtFrame(al.shineConfig!.targetLayerId, fIdx)
              : undefined,
          drawTargetAlphaMaskAtFrame: drawTargetMaskForExport,
        });

        if (
          unifiedShine.matteAssetKey &&
          unifiedShine.matteAssetBytes &&
          unifiedShine.matteCopiedFrames
        ) {
          extraLayers.push({
            id: `${al.id}__matte`,
            parentLayerId: al.id,
            assetKey: unifiedShine.matteAssetKey,
            name: `${al.name} Matte`,
            pngBytes: unifiedShine.matteAssetBytes,
            width: unifiedShine.matteAssetW || canvasW,
            height: unifiedShine.matteAssetH || canvasH,
            transform: { ...DEFAULT_TRANSFORM },
            inFrame: al.inFrame,
            outFrame: al.outFrame,
            copiedFrames: unifiedShine.matteCopiedFrames,
            ignoreLayerOpacity: true,
            framesAreWorldSpace: true,
          });
        }

        extraLayers.push({
          id: al.id,
          parentLayerId: al.id,
          assetKey: unifiedShine.shineAssetKey,
          name: al.name,
          pngBytes: unifiedShine.shineAssetBytes,
          width: unifiedShine.shineAssetW,
          height: unifiedShine.shineAssetH,
          transform: exportTransform,
          inFrame: al.inFrame,
          outFrame: al.outFrame,
          copiedFrames: unifiedShine.shineCopiedFrames,
          copiedFromKey: al.copiedFromKey,
          matteKey: unifiedShine.shineMatteKey,
          ignoreLayerOpacity: true,
          framesAreWorldSpace: true,
        });
        continue;
      }

      if (needsDimensionBake && sourceBm) {
        const bakedW = Math.max(2, Math.round((al.width * absSx) / 100));
        const bakedH = Math.max(2, Math.round((al.height * absSy) / 100));
        const c = document.createElement('canvas');
        c.width = bakedW;
        c.height = bakedH;
        const ctx = c.getContext('2d');
        if (ctx) {
          ctx.drawImage(sourceBm, 0, 0, bakedW, bakedH);
          const blob: Blob | null = await new Promise((r) => c.toBlob(r, 'image/png'));
          if (blob) {
            const rawBaked = new Uint8Array(await blob.arrayBuffer());
            exportPngBytes = compressPngBufferLikeReference(rawBaked, 100, 'png8_only').bytes;
            exportW = bakedW;
            exportH = bakedH;
            exportTransform = {
              ...al.transform,
              sx: al.transform.sx < 0 ? -100 : 100,
              sy: al.transform.sy < 0 ? -100 : 100,
              zoom: 100,
            };
            if (al.copiedFrames && al.copiedFrames.length > 0) {
              exportCopiedFrames = retargetCopiedFramesDimensions(al.copiedFrames, bakedW, bakedH);
            }
          }
        }
      } else if (!isShineLayer && exportPngBytes && exportPngBytes.byteLength > 0) {
        try {
          exportPngBytes = compressPngBufferLikeReference(exportPngBytes, 100, 'png8_only').bytes;
        } catch (err) {
          console.warn('Skipped PNG quantization for layer:', al.name, err);
        }
      }

      extraLayers.push({
        id: al.id,
        assetKey: al.assetKey,
        name: al.name,
        pngBytes: exportPngBytes,
        width: exportW,
        height: exportH,
        transform: exportTransform,
        inFrame: al.inFrame,
        outFrame: al.outFrame,
        copiedFrames: exportCopiedFrames,
        copiedFromKey: al.copiedFromKey,
      });
    }

    for (const sh of shapes) {
      if (hiddenLayerIds.has(sh.id)) continue;
      const rawShapePng = await renderShapeObjectToPngBytes(sh);
      const pngBytes =
        rawShapePng.byteLength > 0
          ? compressPngBufferLikeReference(rawShapePng, 100, 'png8_only').bytes
          : rawShapePng;
      if (pngBytes.byteLength > 0) {
        extraLayers.push({
          id: sh.id,
          assetKey: sh.assetKey,
          name: sh.name,
          pngBytes,
          width: sh.w,
          height: sh.h,
          transform: sh.transform,
          inFrame: sh.inFrame,
          outFrame: sh.outFrame,
        });
      }
    }

    const assetDimensions: Record<string, { w: number; h: number }> = {};
    for (const [k, th] of Object.entries(thumbs)) {
      assetDimensions[k] = { w: th.w, h: th.h };
    }

    const normalizedSpriteRanges: Record<string, SpriteFrameRange> = {};
    for (const [k, v] of Object.entries(spriteFrameRanges)) {
      normalizedSpriteRanges[k] = v;
      normalizedSpriteRanges[`sprite_${k}`] = v;
    }

    const rawProto = serializeDecomposedSvga(movie, {
      docTransform,
      spriteTransforms: layerTransforms,
      layerKeyframes,
      spriteFrameRanges: normalizedSpriteRanges,
      hiddenLayerIds,
      deletedSpriteIndices,
      assetDimensions,
      extraLayers,
      mergedGroups,
      layerOrder: effectiveLayerOrder,
    });

    const deflated = await compressDeflate(rawProto);
    return new Blob([deflated as any], { type: 'application/octet-stream' });
  };

  useEffect(() => {
    (window as any).__buildEditedSvgaFile = async (name = 'edited_gift.svga') => {
      const blob = await buildEditedSvgaBlob();
      return new File([blob], name, { type: 'application/octet-stream' });
    };
  });

  const handleExportSvga = async () => {
    if (typeof (window as any).__checkConversionAccess === 'function') {
      const allowed = (window as any).__checkConversionAccess('svga_editor', docName);
      if (!allowed) return;
    }
    setLastAction('Encoding decomposed SVGA 2.0 layers...');
    try {
      const blob = await buildEditedSvgaBlob();
      const outName = docName.endsWith('.svga') ? docName : `${docName}.svga`;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = outName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      const totalExportedLayers =
        spriteLayers.filter((l) => !hiddenLayerIds.has(l.id)).length +
        addedLayers.filter((l) => !hiddenLayerIds.has(l.id)).length +
        shapes.filter((s) => !hiddenLayerIds.has(s.id)).length;
      setLastAction(
        `Exported ${outName} (${totalExportedLayers} decomposed layers · ${(blob.size / 1024).toFixed(1)} KB)`
      );
      void issueAndAutoAttachGiftCertificate({
        giftFileName: outName,
        fileFormat: 'SVGA',
        fileSizeBytes: blob.size,
        dimensionsLabel: `${canvasW}x${canvasH}`,
        sourceStudio: 'محرر SVGA الاحترافي – منصة المصمم أحمد للهدايا',
      });
    } catch (e: any) {
      setLastAction(`Export failed: ${e?.message || 'Error'}`);
    }
  };

  const handleExportPag = async () => {
    if (typeof (window as any).__checkConversionAccess === 'function') {
      const allowed = (window as any).__checkConversionAccess('pag', docName);
      if (!allowed) return;
    }
    setLastAction('Encoding decomposed PAG (.pag) layers...');
    try {
      const svgaBlob = await buildEditedSvgaBlob();
      const rawDeflated = new Uint8Array(await svgaBlob.arrayBuffer());
      const inflated = await decompressDeflate(rawDeflated);
      const editedMovie = parseMovie(inflated);
      const webpFrames = await renderSvgaMovieToWebpFrames(editedMovie, 180);
      const pagBytes = encodePagFileBinary({
        width: editedMovie.w || canvasW || 500,
        height: editedMovie.h || canvasH || 500,
        fps: editedMovie.fps || fps || 30,
        svgaMovie: editedMovie,
        webpFrames,
      });
      const pagBlob = new Blob([pagBytes as any], { type: 'application/octet-stream' });
      const baseName = (docName || 'animation').replace(/\.(svga|pag)$/i, '');
      const outName = `${baseName}.pag`;
      const url = URL.createObjectURL(pagBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = outName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      setLastAction(
        `Exported ${outName} (${editedMovie.sp.length} decomposed PAG layers · ${(pagBlob.size / 1024).toFixed(1)} KB)`
      );
      void issueAndAutoAttachGiftCertificate({
        giftFileName: outName,
        fileFormat: 'PAG',
        fileSizeBytes: pagBlob.size,
        dimensionsLabel: `${canvasW}x${canvasH}`,
        sourceStudio: 'محرر SVGA & PAG الاحترافي – منصة المصمم أحمد للهدايا',
      });
    } catch (e: any) {
      setLastAction(`PAG export failed: ${e?.message || 'Error'}`);
    }
  };

  const handleSyncToMotionTools = async () => {
    setLastAction('Syncing decomposed SVGA to Motion Processing...');
    try {
      const blob = await buildEditedSvgaBlob();
      const outName = docName.endsWith('.svga') ? docName : `${docName}.svga`;
      const file = new File([blob], outName, { type: 'application/octet-stream' });
      setLastAction(`Synced ${outName} to Motion Processing`);
      if (onSyncToMotionTools) {
        onSyncToMotionTools(file);
      } else if ((window as any).MotionTools?.load) {
        (window as any).MotionTools.load(file);
      }
    } catch (e: any) {
      setLastAction(`Sync failed: ${e?.message || 'Error'}`);
    }
  };

  const handleDownloadAeScript = () => {
    if (typeof (window as any).__checkConversionAccess === 'function') {
      const allowed = (window as any).__checkConversionAccess('svga_editor', docName);
      if (!allowed) return;
    }
    const layersForAe = [
      ...addedLayers.map((l) => ({ name: l.name, ...l.transform })),
      ...shapes.map((s) => ({ name: s.name, ...s.transform })),
      ...spriteLayers.map((sl) => ({
        name: `#${sl.displayNum}_${sl.key}`,
        ...getEffectiveTransform(sl.id, sl.key, currentFrame),
      })),
    ];
    if (layersForAe.length === 0) {
      layersForAe.push({ name: docName, ...docTransform });
    }
    const jsx = generateAfterEffectsJsxScript(
      docName,
      canvasW,
      canvasH,
      fps,
      totalFrames,
      layersForAe
    );
    const blob = new Blob([jsx], { type: 'text/javascript;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'MotionTools_SVGA_AE_Plugin.jsx';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    setLastAction(`Downloaded MotionTools_SVGA_AE_Plugin.jsx (${layersForAe.length} layers)`);
    void issueAndAutoAttachGiftCertificate({
      giftFileName: docName || 'MotionTools_SVGA_AE_Plugin.jsx',
      fileFormat: 'AE JSX SCRIPT',
      fileSizeBytes: blob.size,
      dimensionsLabel: `${canvasW}x${canvasH}`,
      sourceStudio: 'محرر SVGA الاحترافي – منصة المصمم أحمد للهدايا',
    });
  };

  const handleExportUniversalFormat = async (fmt: EditorExportFormatKey) => {
    setExportMenuOpen(false);
    if (fmt === 'svga') {
      await handleExportSvga();
      return;
    }
    if (fmt === 'pag') {
      await handleExportPag();
      return;
    }
    if (fmt === 'ae_script') {
      handleDownloadAeScript();
      return;
    }
    if (typeof (window as any).__checkConversionAccess === 'function') {
      const featureMap: Record<string, string> = {
        vap: 'vap',
        yyeva: 'yyeva',
        dual: 'vap',
        mp4: 'mp4_video',
        mov: 'mp4_video',
        webm: 'webm',
        gif: 'gif',
        webp: 'webp',
        apng: 'apng',
        lottie: 'lottie',
        dotlottie: 'dotlottie',
        zip: 'png_seq',
      };
      const allowed = (window as any).__checkConversionAccess(featureMap[fmt] || 'svga_editor', docName);
      if (!allowed) return;
    }

    setIsUniversalExporting(true);
    setLastAction(`جاري تجهيز وتصدير صيغة ${fmt.toUpperCase()}...`);
    try {
      const result = await exportCompositeFramesToFormat({
        format: fmt,
        baseName: docName,
        W: canvasW,
        H: canvasH,
        fps,
        totalFrames,
        renderFrameToCanvas: (ctx, W, H, frameIdx) => {
          renderCompositeFrameToContext(ctx, W, H, frameIdx, false);
        },
        buildSvgaBlob: buildEditedSvgaBlob,
        exportPagFile: handleExportPag,
        exportAeZipFile: async () => handleDownloadAeScript(),
        onProgress: (msg) => setLastAction(msg),
      });

      if (result) {
        const url = URL.createObjectURL(result.blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = result.fileName;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 10000);
        setLastAction(
          `✅ تم تصدير ${result.fileName} (${(result.blob.size / 1024).toFixed(1)} KB)`
        );
        void issueAndAutoAttachGiftCertificate({
          giftFileName: result.fileName,
          fileFormat: fmt.toUpperCase(),
          fileSizeBytes: result.blob.size,
          dimensionsLabel: `${canvasW}x${canvasH}`,
          sourceStudio: 'محرر SVGA & الصيغ الشاملة – منصة المصمم أحمد للهدايا',
        });
      }
    } catch (err: any) {
      setLastAction(`⚠️ فشل التصدير (${fmt.toUpperCase()}): ${err?.message || 'Error'}`);
    } finally {
      setIsUniversalExporting(false);
    }
  };

  useEffect(() => {
    if (!exportMenuOpen) return;
    const syncPos = () => {
      const el = exportMenuRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const menuW = 295;
      const left = Math.max(8, Math.min(window.innerWidth - menuW - 8, rect.right - menuW));
      const top = Math.min(window.innerHeight - 160, rect.bottom + 6);
      const maxHeight = Math.max(180, window.innerHeight - top - 16);
      setExportPopoverPos({ top, left, maxHeight });
    };
    syncPos();
    const onOutside = (ev: MouseEvent) => {
      const t = ev.target as Node;
      const insideBtn = Boolean(exportMenuRef.current && exportMenuRef.current.contains(t));
      const insidePop = Boolean(exportPopoverRef.current && exportPopoverRef.current.contains(t));
      if (!insideBtn && !insidePop) {
        setExportMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', onOutside);
    window.addEventListener('resize', syncPos);
    window.addEventListener('scroll', syncPos, true);
    return () => {
      window.removeEventListener('mousedown', onOutside);
      window.removeEventListener('resize', syncPos);
      window.removeEventListener('scroll', syncPos, true);
    };
  }, [exportMenuOpen]);

  const handleUploadStageBg = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (stageBgUrl && stageBgUrl.startsWith('blob:')) {
      try {
        URL.revokeObjectURL(stageBgUrl);
      } catch {}
    }
    const url = URL.createObjectURL(file);
    const isVid =
      file.type.startsWith('video/') || /\.(mp4|webm|mov|m4v)$/i.test(file.name);
    setStageBgUrl(url);
    setStageBgName(file.name);
    setStageBgMediaType(isVid ? 'video' : 'image');
    setStageBgMode('media');
    setStageBgOpacity(100);
    setLastAction(
      `🖼️ تم رفع خلفية ${isVid ? 'فيديو متزامنة' : 'معاينة'}: ${file.name}`
    );
  };

  const handleClearStageBg = () => {
    if (stageBgUrl && stageBgUrl.startsWith('blob:')) {
      try {
        URL.revokeObjectURL(stageBgUrl);
      } catch {}
    }
    setStageBgUrl(null);
    setStageBgName('');
    setStageBgMediaType(null);
    setStageBgMode('checker');
    setStageBgControlsExpanded(false);
    setLastAction('تمت إعادة الخلفية إلى الوضع الشفاف الافتراضي');
  };

  // Sync uploaded video background time with animation currentFrame & play state
  useEffect(() => {
    if (stageBgMode !== 'media' || stageBgMediaType !== 'video' || !stageBgSyncVideo) return;
    const vid = stageBgVideoRef.current;
    if (!vid || !Number.isFinite(vid.duration) || vid.duration <= 0) return;
    const animSec = currentFrame / Math.max(1, fps);
    const targetSec = animSec % vid.duration;
    if (Math.abs(vid.currentTime - targetSec) > 0.04) {
      try {
        vid.currentTime = targetSec;
      } catch {}
    }
  }, [currentFrame, fps, stageBgMode, stageBgMediaType, stageBgSyncVideo]);

  useEffect(() => {
    if (!isTheaterMode) return;
    const onEsc = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') setIsTheaterMode(false);
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [isTheaterMode]);

  const toggleTimelineLayerExpand = (layerId: string) => {
    setExpandedTimelineLayerIds((prev) => {
      const next = new Set(prev);
      if (next.has(layerId)) next.delete(layerId);
      else next.add(layerId);
      return next;
    });
  };

  const effectiveSelectedAssetKey = useMemo(() => {
    if (selectedTarget.startsWith('sprite_')) {
      const sIdx = Number(selectedTarget.replace('sprite_', ''));
      const spKey = movie.sp[sIdx]?.key;
      if (spKey) return spKey;
    }
    return selectedAssetKey;
  }, [selectedTarget, movie.sp, selectedAssetKey]);

  const selectedAssetStat = useMemo(
    () => assetStats.assets.find((a) => a.key === effectiveSelectedAssetKey) || null,
    [assetStats.assets, effectiveSelectedAssetKey]
  );

  const selectedAddedLayer = useMemo(
    () => addedLayers.find((l) => l.id === selectedTarget) || null,
    [addedLayers, selectedTarget]
  );

  const selectedShapeLayer = useMemo(
    () => shapes.find((s) => s.id === selectedTarget) || null,
    [shapes, selectedTarget]
  );

  const selectedMergedGroup = useMemo(
    () => (selectedTarget.startsWith('merged_group_') ? mergedGroups.find((g) => g.id === selectedTarget) || null : null),
    [mergedGroups, selectedTarget]
  );

  const isEmptyStage =
    spriteLayers.length === 0 && addedLayers.length === 0 && shapes.length === 0;

  const editorCtx = {
    title,
    activeLayerTransform,
    activeTool,
    addLayerInputRef,
    addedLayers,
    aeComposerOpen,
    aeComposerStatus,
    aeComposerTab,
    aeMaskPlacement,
    aeMaskSvgaFrameInputRef,
    aeModalOpen,
    aeSecondaryFileInputRef,
    aeSecondaryZOrder,
    applyScope,
    assetFilter,
    assetSearch,
    assetStats,
    baseStageDisplayDims,
    canvasH,
    canvasRef,
    canvasW,
    contextMenu,
    copyMotionModalLayerId,
    copyMotionSearch,
    cropRect,
    currentFrame,
    customCanvasH,
    customCanvasW,
    deletedSpriteIndices,
    docName,
    docTransform,
    durationSec,
    editColor,
    editFontSize,
    editModalKey,
    editShowImage,
    editText,
    effectiveLayerOrder,
    effectiveSelectedAssetKey,
    exportMenuOpen,
    exportMenuRef,
    exportPopoverPos,
    exportPopoverRef,
    fileSize,
    filteredAssets,
    filteredShapes,
    filteredUnifiedLayers,
    finishPenDraft,
    fps,
    getEffectiveTransform,
    getPrimarySpriteIdSet,
    getPrimaryTargetId,
    handleAddAeMaskSlot,
    handleAddShape,
    handleAddShineMotionMidpoint,
    handleApplyCropMode,
    handleApplyInlineImageEdit,
    handleApplyShineMotionDirection,
    handleApplyShinePresetMask,
    handleAutoTraceShineTarget,
    handleBakeAddedLayerDimensions,
    handleBringLayerForward,
    handleCanvasPointerDown,
    handleCanvasPointerMove,
    handleCanvasPointerUp,
    handleClearCopiedMotionFromAddedLayer,
    handleClearStageBg,
    handleConvertAddedLayerToColorCloneShine,
    handleConvertExistingSpriteToShineLayer,
    handleCopyMotionFromAddedLayerToAddedLayer,
    handleCopyMotionFromSpriteToAddedLayer,
    handleCreateShineLayer,
    handleCreateTextLayer,
    handleDeleteLayer,
    handleDownloadAeScript,
    handleDuplicateLayer,
    handleExportPag,
    handleExportSvga,
    handleExportUniversalFormat,
    handleFitCanvasToCenter,
    handleFlipLayerHorizontally,
    handleFlipLayerVertically,
    handleMoveLayer,
    handleMoveMergedGroupDown,
    handleMoveMergedGroupUp,
    handlePurgeUnusedAssets,
    handleRedo,
    handleRemoveLastShineMaskPoint,
    handleRemoveLastShineMotionPoint,
    handleSelectExistingLayerAsCloneSource,
    handleSelectSvgaAssetAsShineImage,
    handleSendLayerBackward,
    handleSetAeTargetPositionRelativeToPrimary,
    handleSetCanvasToSelectedImageOriginalDimensions,
    handleSwitchShineSystemMode,
    handleSyncToMotionTools,
    handleToggleGroupAllLayers,
    handleToggleGroupUngroup,
    handleTogglePropertyKeyframe,
    handleUndo,
    handleUpdateAeMaskLayer,
    handleUpdateShineConfig,
    handleUploadAeMaskFile,
    handleUploadCloneColorImage,
    handleUploadCustomShineImage,
    hiddenLayerIds,
    history,
    historyIdx,
    isAllLayersGrouped,
    isEmptyStage,
    isGroupSublayersExpanded,
    isRenamingDoc,
    isTargetAbovePrimary,
    isTheaterMode,
    isUniversalExporting,
    lastAction,
    layerKeyframes,
    layerSearch,
    layerTransforms,
    leftTab,
    mergeSvgaInputRef,
    mergedGroups,
    moveMenuLayerId,
    moveTargetSelectId,
    movie,
    newTextColor,
    newTextModalOpen,
    newTextSize,
    newTextStroke,
    newTextValue,
    onCloseAeModal,
    openSvgaInputRef,
    pan,
    penDraftPoints,
    playing,
    projectSizeFileInputRef,
    projectSizeModalOpen,
    pushHistory,
    replaceImgInputRef,
    scaleLinked,
    selectedAddedLayer,
    selectedAssetKey,
    selectedAssetStat,
    selectedMergedGroup,
    selectedShapeLayer,
    selectedTarget,
    setActiveTool,
    setAeComposerOpen,
    setAeComposerTab,
    setAeMaskPlacement,
    setAeSecondaryZOrder,
    setApplyScope,
    setAssetFilter,
    setAssetSearch,
    setContextMenu,
    setCopyMotionModalLayerId,
    setCopyMotionSearch,
    setCropRect,
    setCurrentFrame,
    setCustomCanvasH,
    setCustomCanvasW,
    setDocName,
    setEditColor,
    setEditFontSize,
    setEditModalKey,
    setEditShowImage,
    setEditText,
    setExportMenuOpen,
    setIsGroupSublayersExpanded,
    setIsRenamingDoc,
    setIsTheaterMode,
    setLastAction,
    setLayerSearch,
    setLeftTab,
    setMergedGroups,
    setMoveMenuLayerId,
    setMoveTargetSelectId,
    setMovie,
    setNewTextColor,
    setNewTextModalOpen,
    setNewTextSize,
    setNewTextStroke,
    setNewTextValue,
    setPan,
    setPlaying,
    setProjectSizeModalOpen,
    setScaleLinked,
    setSelectedAssetKey,
    setSelectedTarget,
    setShapeSearch,
    setShapes,
    setShineEditSubmode,
    setSignals,
    setStageBgColor,
    setStageBgControlsExpanded,
    setStageBgFit,
    setStageBgIncludeInExport,
    setStageBgMode,
    setStageBgOpacity,
    setStageBgSyncVideo,
    setZoom,
    shapeSearch,
    shapes,
    shineEditSubmode,
    shineTargetOptions,
    signals,
    spriteLayers,
    stageBgColor,
    stageBgControlsExpanded,
    stageBgFit,
    stageBgImgRef,
    stageBgIncludeInExport,
    stageBgInputRef,
    stageBgMediaType,
    stageBgMode,
    stageBgName,
    stageBgOpacity,
    stageBgSyncVideo,
    stageBgUrl,
    stageBgVideoRef,
    stageContainerRef,
    thumbs,
    toggleLayerVisibility,
    totalFrames,
    updateActiveTransform,
    updateLayerTransformById,
    zoom,
  };

  return (
    <div
      className="svga-ae-root"
      onClick={() => {
        if (contextMenu) setContextMenu(null);
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        setContextMenu({
          x: e.clientX,
          y: e.clientY,
          targetId: selectedTarget,
          assetKey: selectedAssetKey,
        });
      }}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        const f = e.dataTransfer?.files?.[0];
        if (!f) return;
        f.arrayBuffer().then((buf) => loadSvgaBuffer(buf, f.name, f.size));
      }}
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        width: '100%',
        background: '#09090d',
        color: '#e8e8ee',
        fontFamily: 'Cairo, Inter, "Segoe UI", system-ui, -apple-system, sans-serif',
        fontSize: '12px',
        userSelect: 'none',
        overflow: 'hidden',
      }}
    >
      {/* Hidden file inputs */}
      <input
        ref={openSvgaInputRef}
        type="file"
        accept={EDITOR_IMPORT_ACCEPT}
        hidden
        onChange={handleOpenSvgaFile}
      />
      <input
        ref={addLayerInputRef}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={handleAddImageLayer}
      />
      <input
        ref={mergeSvgaInputRef}
        type="file"
        accept={EDITOR_IMPORT_ACCEPT}
        hidden
        onChange={handleMergeSvga}
      />
      <input
        ref={replaceImgInputRef}
        type="file"
        accept="image/*"
        hidden
        onChange={handleReplaceImage}
      />
      <input
        ref={projectSizeFileInputRef}
        type="file"
        accept="image/*"
        hidden
        onChange={handleImportImageWithOriginalDimensions}
      />

      <input
        ref={stageBgInputRef}
        type="file"
        accept="image/*,video/mp4,video/webm,video/quicktime,.gif,.webp,.svg"
        hidden
        onChange={handleUploadStageBg}
      />
      <input
        ref={aeSecondaryFileInputRef}
        type="file"
        accept={EDITOR_IMPORT_ACCEPT}
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) void handleAddSecondaryFileInAeComposer(f, aeSecondaryZOrder);
        }}
      />
      <input
        ref={aeMaskSvgaFrameInputRef}
        type="file"
        accept={EDITOR_IMPORT_ACCEPT}
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) void handleAddSecondaryFileInAeComposer(f, 'above');
        }}
      />

      {/* 1. SUB-HEADER TOOLBAR */}
      <AeSubHeaderToolbar ctx={editorCtx} />

      {/* 2. MIDDLE WORKSPACE */}
      <div className="svga-ae-workspace" style={{ display: 'flex', flex: 1, minHeight: 0, overflow: 'hidden' }}>
        {/* Far-left Icon Rail (44px) */}
        <div
          className="svga-ae-rail"
          style={{
            width: '44px',
            minWidth: '44px',
            background: '#0c0c12',
            borderRight: '1px solid #1b1b26',
            display: isTheaterMode ? 'none' : 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            padding: '8px 0',
            gap: '6px',
          }}
        >
          {(
            [
              { id: 'layers', Icon: Layers, title: 'Layers' },
              { id: 'assets', Icon: ImageIcon, title: 'Assets' },
              { id: 'shapes', Icon: Shapes, title: 'Shapes & Objects' },
              { id: 'signals', Icon: GitCommitHorizontal, title: 'AE Script & Signals' },
            ] as const
          ).map((item) => {
            const on = leftTab === item.id;
            const IconComp = item.Icon;
            return (
              <button
                key={item.id}
                type="button"
                id={`rail-${item.id}`}
                title={item.title}
                onClick={() => setLeftTab(on ? null : item.id)}
                style={{
                  width: '30px',
                  height: '30px',
                  borderRadius: '7px',
                  border: on ? '1px solid #2e2e42' : '1px solid transparent',
                  background: on ? '#191925' : 'transparent',
                  color: on ? '#f0f0f7' : '#7e7e90',
                  display: 'grid',
                  placeItems: 'center',
                  cursor: 'pointer',
                }}
              >
                <IconComp size={15} />
              </button>
            );
          })}
        </div>

        {/* Left Drawer Panel (256px) */}
      <AeLeftLayersDrawer ctx={editorCtx} />

        {/* CENTER CANVAS STAGE */}
      <AeCenterStage ctx={editorCtx} />

        {/* RIGHT INSPECTOR PANEL (290px) */}
      <AeRightInspectorPanel ctx={editorCtx} />
      </div>

      {/* 3. BOTTOM AFTER-EFFECTS TIMELINE PANEL (PER-PROPERTY KEYFRAMES + DRAGGABLE/TRIMMABLE BARS) */}
      {!isTheaterMode && (
        <SvgaTimelinePanel
          docName={docName}
          playing={playing}
          onTogglePlay={() => setPlaying((p) => !p)}
          currentFrame={currentFrame}
          totalFrames={totalFrames}
          fps={fps}
          durationSec={durationSec}
          rulerMarks={rulerMarks}
          rulerRef={rulerRef}
          onScrubFromClientX={scrubFromClientX}
          onSetCurrentFrame={setCurrentFrame}
          selectedTarget={selectedTarget}
          onSelectTarget={(id, assetKey) => {
            setSelectedTarget(id);
            setSelectedAssetKey(assetKey);
          }}
          docTrackExpanded={docTrackExpanded}
          onToggleDocTrackExpanded={() => setDocTrackExpanded((v) => !v)}
          expandedTimelineLayerIds={expandedTimelineLayerIds}
          onToggleLayerExpand={toggleTimelineLayerExpand}
          hiddenLayerIds={hiddenLayerIds}
          onToggleLayerVisibility={toggleLayerVisibility}
          onDeleteLayer={handleDeleteLayer}
          scaleLinked={scaleLinked}
          onToggleScaleLinked={() => setScaleLinked((v) => !v)}
          spriteLayers={spriteLayers}
          addedLayers={addedLayers}
          shapes={shapes}
          spriteFrameRanges={spriteFrameRanges}
          layerKeyframes={layerKeyframes}
          getEffectiveTransform={getEffectiveTransform}
          onUpdateLayerTransform={updateLayerTransformById}
          onTogglePropertyKeyframe={handleTogglePropertyKeyframe}
          onStartLayerBarDrag={handleStartLayerBarDrag}
          onSplitOrTrimLayerAtCurrentFrame={handleSplitOrTrimLayerAtCurrentFrame}
          onFlipLayerHorizontally={handleFlipLayerHorizontally}
          onFlipLayerVertically={handleFlipLayerVertically}
          collapsed={timelineCollapsed}
          onToggleCollapse={() => setTimelineCollapsed((v) => !v)}
        />
      )}

      {/* NEW TEXT LAYER MODAL */}
      <AeEditorModals ctx={editorCtx} />
    </div>
  );
}
