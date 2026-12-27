import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Eye,
  EyeOff,
  RefreshCw,
  Upload,
  Sparkles,
  Sun,
  Film,
  ChevronUp,
  ChevronDown,
  Copy,
  ClipboardPaste,
  RotateCcw,
  FlipHorizontal2,
  FlipVertical2,
  Trash2,
  Wand2,
  Loader2,
  GripVertical,
  ImagePlus,
  Image as ImageIcon,
  Link2,
  Unlink,
  Zap,
} from 'lucide-react';
import type { ActivityLogEntry, CopiedEffectBundle, EditorLayer, Locale } from '../types/svga';
import { formatLayerSubtitle, wouldCreateParentCycle } from '../utils/math';
import { UI_STRINGS } from '../utils/i18n';

interface LayerSidebarProps {
  locale: Locale;
  layers: EditorLayer[];
  selectedLayerId: string | null;
  copiedBundle: CopiedEffectBundle | null;
  logs: ActivityLogEntry[];
  isAiAnimating: boolean;
  aiError: string | null;
  onAiAutoAnimate: () => void;
  onDismissAiError: () => void;
  onSelectLayer: (id: string) => void;
  onToggleVisible: (id: string) => void;
  onMoveLayer: (id: string, dir: 'up' | 'down') => void;
  onReorderLayer: (sourceId: string, targetId: string, position: 'before' | 'after') => void;
  onResetLayer: (id: string) => void;
  onDeleteLayer: (id: string) => void;
  onClearAllLayers: () => void;
  onCopyEffects: (id: string) => void;
  onPasteEffects: (id: string) => void;
  onDuplicateLayer: (id: string) => void;
  onMirrorLayer: (id: string, axis?: 'x' | 'y') => void;
  onFlipLayer?: (id: string, axis: 'x' | 'y') => void;
  onSetLayerParent: (childId: string, parentId: string | null) => void;
  onOpenSyncModal: () => void;
  onImportImageFiles: (files: FileList) => void;
  onImportImageExactSize?: (files: FileList) => void;
  onReplaceLayerImage?: (layerId: string, file: File) => void;
}

interface ActiveLayerDrag {
  sourceId: string;
  sourceName: string;
  clientX: number;
  clientY: number;
  targetId: string | null;
  position: 'before' | 'after';
}

export const LayerSidebar: React.FC<LayerSidebarProps> = ({
  locale,
  layers,
  selectedLayerId,
  copiedBundle,
  logs,
  isAiAnimating,
  aiError,
  onAiAutoAnimate,
  onDismissAiError,
  onSelectLayer,
  onToggleVisible,
  onMoveLayer,
  onReorderLayer,
  onResetLayer,
  onDeleteLayer,
  onClearAllLayers,
  onCopyEffects,
  onPasteEffects,
  onDuplicateLayer,
  onMirrorLayer,
  onFlipLayer,
  onSetLayerParent,
  onOpenSyncModal,
  onImportImageFiles,
  onImportImageExactSize,
  onReplaceLayerImage,
}) => {
  const t = UI_STRINGS[locale];
  const imageSrcCounts = React.useMemo(() => {
    const counts = new Map<string, number>();
    for (const l of layers) {
      if (l.type === 'image' && l.imageSrc) {
        counts.set(l.imageSrc, (counts.get(l.imageSrc) ?? 0) + 1);
      }
    }
    return counts;
  }, [layers]);
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; layerId: string } | null>(null);
  const [contextMenuPos, setContextMenuPos] = useState<{ left: number; top: number } | null>(null);
  const contextMenuRef = useRef<HTMLDivElement | null>(null);
  const [parentPickerLayerId, setParentPickerLayerId] = useState<string | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [activeDrag, setActiveDrag] = useState<ActiveLayerDrag | null>(null);
  const replaceInputRef = useRef<HTMLInputElement | null>(null);
  const replaceTargetIdRef = useRef<string | null>(null);

  const listRef = useRef<HTMLDivElement | null>(null);
  const holdTimerRef = useRef<number | null>(null);
  const suppressClickUntilRef = useRef(0);
  const pendingDragRef = useRef<{
    sourceId: string;
    sourceName: string;
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    active: boolean;
    targetId: string | null;
    position: 'before' | 'after';
  } | null>(null);

  const onReorderRef = useRef(onReorderLayer);
  const onSelectRef = useRef(onSelectLayer);
  onReorderRef.current = onReorderLayer;
  onSelectRef.current = onSelectLayer;

  useEffect(() => {
    const close = () => {
      setContextMenu(null);
      setParentPickerLayerId(null);
    };
    window.addEventListener('click', close);
    window.addEventListener('keydown', close);
    window.addEventListener('resize', close);
    return () => {
      window.removeEventListener('click', close);
      window.removeEventListener('keydown', close);
      window.removeEventListener('resize', close);
    };
  }, []);

  useLayoutEffect(() => {
    if (!contextMenu || !contextMenuRef.current) {
      setContextMenuPos(null);
      return;
    }
    const pad = 8;
    const rect = contextMenuRef.current.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    // Flip horizontally if menu would overflow right edge; always clamp within viewport.
    let left = contextMenu.x;
    if (left + rect.width > vw - pad) {
      left = vw - rect.width - pad;
    }
    left = Math.max(pad, left);

    // Flip upward if menu would overflow bottom edge; otherwise clamp strictly inside viewport.
    let top = contextMenu.y;
    if (top + rect.height > vh - pad) {
      const flippedTop = contextMenu.y - rect.height;
      top = flippedTop >= pad ? flippedTop : Math.max(pad, vh - rect.height - pad);
    }
    top = Math.max(pad, top);

    setContextMenuPos({ left, top });
  }, [contextMenu, layers, locale, copiedBundle]);

  const computeDropSlot = (clientY: number): { targetId: string | null; position: 'before' | 'after' } => {
    const container = listRef.current;
    if (!container) return { targetId: null, position: 'after' };
    const rows = Array.from(container.querySelectorAll<HTMLElement>('[data-layer-id]'));
    if (rows.length === 0) return { targetId: null, position: 'after' };

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const rect = row.getBoundingClientRect();
      const id = row.dataset.layerId || null;
      if (!id) continue;

      if (i === 0 && clientY < rect.top) {
        return { targetId: id, position: 'before' };
      }
      if (clientY >= rect.top && clientY <= rect.bottom) {
        const mid = rect.top + rect.height / 2;
        return { targetId: id, position: clientY < mid ? 'before' : 'after' };
      }
      if (i < rows.length - 1) {
        const nextRect = rows[i + 1].getBoundingClientRect();
        if (clientY > rect.bottom && clientY < nextRect.top) {
          return { targetId: id, position: 'after' };
        }
      }
    }

    const lastId = rows[rows.length - 1].dataset.layerId || null;
    return { targetId: lastId, position: 'after' };
  };

  useEffect(() => {
    const clearPending = () => {
      if (holdTimerRef.current !== null) {
        window.clearTimeout(holdTimerRef.current);
        holdTimerRef.current = null;
      }
      pendingDragRef.current = null;
      setActiveDrag(null);
    };

    const handleWindowMove = (e: PointerEvent) => {
      const pending = pendingDragRef.current;
      if (!pending) return;

      pending.lastX = e.clientX;
      pending.lastY = e.clientY;

      if (!pending.active) {
        const dist = Math.hypot(e.clientX - pending.startX, e.clientY - pending.startY);
        if (dist < 5) return;
        if (holdTimerRef.current !== null) {
          window.clearTimeout(holdTimerRef.current);
          holdTimerRef.current = null;
        }
        pending.active = true;
        setContextMenu(null);
      }

      // Auto-scroll layer list smoothly when dragging near top or bottom edges
      const container = listRef.current;
      if (container) {
        const cRect = container.getBoundingClientRect();
        if (e.clientY < cRect.top + 36) {
          container.scrollTop -= 10;
        } else if (e.clientY > cRect.bottom - 36) {
          container.scrollTop += 10;
        }
      }

      const slot = computeDropSlot(e.clientY);
      pending.targetId = slot.targetId;
      pending.position = slot.position;

      setActiveDrag({
        sourceId: pending.sourceId,
        sourceName: pending.sourceName,
        clientX: e.clientX,
        clientY: e.clientY,
        targetId: slot.targetId,
        position: slot.position,
      });
    };

    const handleWindowUp = () => {
      const pending = pendingDragRef.current;
      if (!pending) return;

      if (pending.active) {
        suppressClickUntilRef.current = performance.now() + 260;
        if (pending.targetId && pending.targetId !== pending.sourceId) {
          onReorderRef.current(pending.sourceId, pending.targetId, pending.position);
        }
        onSelectRef.current(pending.sourceId);
      }
      clearPending();
    };

    window.addEventListener('pointermove', handleWindowMove);
    window.addEventListener('pointerup', handleWindowUp);
    window.addEventListener('pointercancel', handleWindowUp);
    return () => {
      window.removeEventListener('pointermove', handleWindowMove);
      window.removeEventListener('pointerup', handleWindowUp);
      window.removeEventListener('pointercancel', handleWindowUp);
      clearPending();
    };
  }, []);

  const handleRowPointerDown = (e: React.PointerEvent<HTMLDivElement>, layer: EditorLayer) => {
    if (e.button !== 0 || layers.length < 2) return;
    const targetEl = e.target as HTMLElement | null;
    if (targetEl?.closest('[data-no-drag="true"]')) return;

    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
    }

    pendingDragRef.current = {
      sourceId: layer.id,
      sourceName: layer.name,
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      lastY: e.clientY,
      active: false,
      targetId: layer.id,
      position: 'after',
    };

    // Long-press activation (~140ms) gives instant lifted visual feedback before moving mouse
    holdTimerRef.current = window.setTimeout(() => {
      const pending = pendingDragRef.current;
      if (!pending || pending.sourceId !== layer.id || pending.active) return;
      pending.active = true;
      setContextMenu(null);
      const slot = computeDropSlot(pending.lastY);
      pending.targetId = slot.targetId;
      pending.position = slot.position;
      setActiveDrag({
        sourceId: pending.sourceId,
        sourceName: pending.sourceName,
        clientX: pending.lastX,
        clientY: pending.lastY,
        targetId: slot.targetId,
        position: slot.position,
      });
    }, 140);
  };

  const renderThumb = (layer: EditorLayer) => {
    if (layer.type === 'particle') {
      return (
        <div className="w-9 h-9 rounded-md bg-[#1e2130] border border-[#2d3247] flex items-center justify-center shrink-0">
          <Sparkles className="w-4 h-4 text-purple-400" aria-hidden="true" />
        </div>
      );
    }
    if (layer.type === 'light') {
      return (
        <div className="w-9 h-9 rounded-md bg-[#26221a] border border-amber-500/30 flex items-center justify-center shrink-0">
          <Sun className="w-4 h-4 text-amber-300" aria-hidden="true" />
        </div>
      );
    }
    if (layer.type === 'sequence') {
      return (
        <div className="w-9 h-9 rounded-md bg-[#1a2230] border border-sky-500/30 flex items-center justify-center shrink-0">
          <Film className="w-4 h-4 text-sky-300" aria-hidden="true" />
        </div>
      );
    }
    if (layer.type === 'lightning') {
      return (
        <div className="w-9 h-9 rounded-md bg-[#142238] border border-cyan-500/40 flex items-center justify-center shrink-0">
          <Zap className="w-4 h-4 text-cyan-300" aria-hidden="true" />
        </div>
      );
    }
    return (
      <div className="w-9 h-9 rounded-md checkerboard-bg-sm border border-[#2a2d3a] overflow-hidden flex items-center justify-center shrink-0">
        {layer.imageSrc ? (
          <img
            src={layer.imageSrc}
            alt={layer.name}
            draggable={false}
            referrerPolicy="no-referrer"
            className="w-full h-full object-contain p-0.5 pointer-events-none"
          />
        ) : (
          <span className="text-[10px] text-slate-500">IMG</span>
        )}
      </div>
    );
  };

  const hasImageLayers = layers.some((l) => l.type === 'image');

  return (
    <aside className="w-[256px] xl:w-[286px] shrink-0 bg-[#121318] border-r border-[#222530] flex flex-col h-full select-none">
      {/* Header row matching video: 图层素材 + 导入图层 + 重新同步 */}
      <div className="px-3 py-2.5 border-b border-[#1f222d] flex items-center justify-between gap-1.5 overflow-hidden">
        <span className="text-[13px] font-semibold text-slate-100 whitespace-nowrap truncate">
          {t.layerAssets}
        </span>
        <div className="flex items-center gap-1.5 shrink-0">
          <label
            title={t.importImg}
            className="h-7 px-2 rounded bg-[#1b1d26] hover:bg-[#242736] border border-[#2b2e3d] text-[11px] text-slate-300 hover:text-white flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap"
          >
            <Upload className="w-3 h-3 shrink-0" aria-hidden="true" />
            <span>{t.importImg}</span>
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp,image/svg+xml,.svga"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files && e.target.files.length > 0) {
                  onImportImageFiles(e.target.files);
                  e.target.value = '';
                }
              }}
            />
          </label>
          <button
            type="button"
            onClick={onOpenSyncModal}
            className="h-7 px-2 rounded bg-[#1b1d26] hover:bg-[#242736] border border-[#2b2e3d] text-[11px] text-slate-200 flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap"
          >
            <RefreshCw className="w-3 h-3 shrink-0" aria-hidden="true" />
            <span>{t.resync}</span>
          </button>
        </div>
      </div>

      {/* AI Auto-Animate + Clear All Layers Action Strip */}
      <div className="px-2.5 pt-2.5 pb-2 border-b border-[#1c1f29] space-y-1.5">
        <button
          type="button"
          onClick={onAiAutoAnimate}
          disabled={isAiAnimating || !hasImageLayers}
          className="w-full h-8 px-3 rounded-lg bg-gradient-to-r from-[#5b4ce8] to-[#3b82f6] hover:from-[#6759f5] hover:to-[#4f8ef7] active:scale-[0.99] disabled:opacity-55 text-white text-[12px] font-semibold flex items-center justify-center gap-1.5 shadow-sm shadow-indigo-950/60 cursor-pointer transition-all whitespace-nowrap"
        >
          {isAiAnimating ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden="true" />
          ) : (
            <Wand2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          )}
          <span>{isAiAnimating ? t.aiAnalyzing : t.aiAnimate}</span>
        </button>

        {onImportImageExactSize && (
          <label
            title={t.importExactSizeHint}
            data-testid="import-exact-size-btn"
            className="w-full h-8 px-3 rounded-lg bg-[#161426] hover:bg-[#1f1b38] border border-[#7c5cff]/55 hover:border-[#7c5cff] text-slate-100 hover:text-white text-[11.5px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-all whitespace-nowrap"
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
                }
              }}
            />
          </label>
        )}

        {/* Dedicated Layer Count + Professional Clear All Layers Strip */}
        <div className="flex items-center justify-between gap-2 pt-0.5">
          <span className="text-[11px] text-slate-400 font-mono tabular-nums px-1">
            {t.layerCount}: {layers.length}
          </span>
          <button
            type="button"
            disabled={layers.length === 0}
            onClick={() => setConfirmClearAll((prev) => !prev)}
            title={t.clearAllLayers}
            data-testid="clear-all-layers-btn"
            className={`h-6.5 px-2.5 rounded-md border text-[11px] font-medium flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-35 whitespace-nowrap ${
              confirmClearAll
                ? 'bg-red-600/25 border-red-500/70 text-red-200'
                : 'bg-[#1a1820] hover:bg-red-950/55 border-[#2c2533] hover:border-red-500/50 text-slate-300 hover:text-red-200'
            }`}
          >
            <Trash2 className="w-3 h-3 shrink-0" aria-hidden="true" />
            <span>{t.clearAllLayers}</span>
          </button>
        </div>

        {/* Inline Two-Step Confirmation Bar (no browser alert/confirm) */}
        {confirmClearAll && layers.length > 0 && (
          <div className="px-2.5 py-2 rounded-lg bg-red-950/65 border border-red-700/55 flex items-center justify-between gap-2">
            <span className="text-[11px] text-red-100 leading-tight">{t.confirmClearAll}</span>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                data-testid="confirm-clear-all-btn"
                onClick={() => {
                  onClearAllLayers();
                  setConfirmClearAll(false);
                }}
                className="h-6 px-2 rounded bg-red-600 hover:bg-red-500 text-white text-[10.5px] font-semibold cursor-pointer transition-colors whitespace-nowrap"
              >
                {t.confirmYes}
              </button>
              <button
                type="button"
                onClick={() => setConfirmClearAll(false)}
                className="h-6 px-2 rounded bg-[#232633] hover:bg-[#2d3142] text-slate-200 text-[10.5px] cursor-pointer transition-colors whitespace-nowrap"
              >
                {t.cancel}
              </button>
            </div>
          </div>
        )}

        {aiError && (
          <div
            role="alert"
            className="mt-1 px-2.5 py-1.5 rounded-md bg-red-950/75 border border-red-700/60 text-[11px] text-red-200 flex items-start justify-between gap-2"
          >
            <span className="leading-snug">{aiError}</span>
            <button
              type="button"
              onClick={onDismissAiError}
              aria-label="Dismiss error"
              className="text-red-300 hover:text-white shrink-0 cursor-pointer"
            >
              ×
            </button>
          </div>
        )}
      </div>

      {/* Layer List (Press & Hold or Drag vertically to reorder above/below any layer) */}
      <div
        ref={listRef}
        className={`flex-1 overflow-y-auto px-2.5 py-2 space-y-1.5 ${activeDrag ? 'cursor-grabbing' : ''}`}
        data-testid="layer-list"
      >
        {layers.length === 0 && (
          <div className="h-full min-h-[140px] flex flex-col items-center justify-center text-center px-4 py-8 rounded-lg border border-dashed border-[#262a38] bg-[#14161e]/60 gap-3">
            <Upload className="w-5 h-5 text-slate-500" aria-hidden="true" />
            <p className="text-[11.5px] text-slate-400 leading-relaxed">{t.emptyLayersHint}</p>
            {onImportImageExactSize && (
              <label
                title={t.importExactSizeHint}
                className="h-8 px-3 rounded-md bg-[#7c5cff]/20 hover:bg-[#7c5cff]/35 border border-[#7c5cff]/60 text-[11.5px] font-semibold text-white flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <ImagePlus className="w-3.5 h-3.5 text-[#a855f7] shrink-0" aria-hidden="true" />
                <span>{t.importExactSize}</span>
                <input
                  type="file"
                  accept="image/*,.svga"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files && e.target.files.length > 0) {
                      onImportImageExactSize(e.target.files);
                      e.target.value = '';
                    }
                  }}
                />
              </label>
            )}
          </div>
        )}
        {layers.map((layer, index) => {
          const isSelected = layer.id === selectedLayerId;
          const isSpecial = layer.type !== 'image';
          const subtitle = formatLayerSubtitle(layer);
          const isDraggingThis = activeDrag?.sourceId === layer.id;
          const showDropBefore =
            activeDrag !== null &&
            activeDrag.sourceId !== layer.id &&
            activeDrag.targetId === layer.id &&
            activeDrag.position === 'before';
          const showDropAfter =
            activeDrag !== null &&
            activeDrag.sourceId !== layer.id &&
            activeDrag.targetId === layer.id &&
            activeDrag.position === 'after';

          const parentLayer = layer.parentId
            ? layers.find((l) => l.id === layer.parentId) ?? null
            : null;
          const isParentPickerOpen = parentPickerLayerId === layer.id;
          const validParents = layers.filter(
            (candidate) =>
              candidate.id !== layer.id &&
              (candidate.type === 'image' || candidate.type === 'sequence') &&
              !wouldCreateParentCycle(layers, layer.id, candidate.id)
          );

          return (
            <div
              key={layer.id}
              data-layer-id={layer.id}
              data-testid={`layer-row-${layer.id}`}
              onPointerDown={(e) => handleRowPointerDown(e, layer)}
              onContextMenu={(e) => {
                e.preventDefault();
                onSelectLayer(layer.id);
                setContextMenu({ x: e.clientX, y: e.clientY, layerId: layer.id });
              }}
              className={`relative group rounded-lg border touch-none transition-all ${
                parentLayer ? 'ml-2 border-l-2 border-l-cyan-400/75' : ''
              } ${
                isDraggingThis
                  ? 'opacity-45 scale-[0.98] bg-[#1a223b] border-blue-400/80 ring-1 ring-blue-500/40 cursor-grabbing'
                  : isSelected
                  ? 'bg-[#1a1f33] border-[#3b82f6]/80 shadow-[0_0_0_1px_rgba(59,130,246,0.2)]'
                  : 'bg-[#171921] border-[#222532] hover:bg-[#1c1f29] hover:border-[#2e3242]'
              }`}
            >
              {/* Crisp glowing insertion guide line BEFORE this row */}
              {showDropBefore && (
                <div className="pointer-events-none absolute -top-[4px] left-1 right-1 z-20 flex items-center">
                  <span className="w-2 h-2 rounded-full bg-blue-400 shadow-[0_0_8px_rgba(96,165,250,0.95)] -ml-0.5 shrink-0" />
                  <div className="h-[2.5px] flex-1 bg-blue-400 rounded-full shadow-[0_0_8px_rgba(96,165,250,0.95)]" />
                </div>
              )}

              {/* Crisp glowing insertion guide line AFTER (under) this row */}
              {showDropAfter && (
                <div className="pointer-events-none absolute -bottom-[4px] left-1 right-1 z-20 flex items-center">
                  <span className="w-2 h-2 rounded-full bg-blue-400 shadow-[0_0_8px_rgba(96,165,250,0.95)] -ml-0.5 shrink-0" />
                  <div className="h-[2.5px] flex-1 bg-blue-400 rounded-full shadow-[0_0_8px_rgba(96,165,250,0.95)]" />
                </div>
              )}

              <div className="p-2 flex items-center gap-1.5">
                {/* Tactile drag grip handle */}
                <span
                  title={t.dragReorderTip}
                  aria-hidden="true"
                  className="text-slate-600 group-hover:text-slate-400 cursor-grab active:cursor-grabbing shrink-0 -ml-0.5 flex items-center"
                >
                  <GripVertical className="w-3.5 h-3.5" />
                </span>

                <button
                  type="button"
                  onClick={() => {
                    if (performance.now() < suppressClickUntilRef.current) return;
                    onSelectLayer(layer.id);
                  }}
                  aria-label={`Select layer ${layer.name}`}
                  title={t.dragReorderTip}
                  className="flex-1 min-w-0 flex items-center gap-2 text-left cursor-grab active:cursor-grabbing focus:outline-none"
                >
                  {renderThumb(layer)}
                  <div className="min-w-0 flex-1">
                    <div className="text-[12.5px] font-medium text-slate-100 truncate leading-tight flex items-center gap-1">
                      <span className="truncate">{layer.name}</span>
                      {layer.type === 'image' &&
                        layer.imageSrc &&
                        (imageSrcCounts.get(layer.imageSrc) ?? 0) > 1 && (
                          <span
                            title={
                              locale === 'ar'
                                ? 'هذه الطبقات تتشارك نفس الصورة الواحدة داخل ملف SVGA لتقليل الحجم'
                                : locale === 'en'
                                ? 'Shares 1 single image asset inside exported SVGA'
                                : '导出 SVGA 时仅保留 1 份图片素材'
                            }
                            className="shrink-0 px-1 py-0.2 rounded bg-emerald-500/15 border border-emerald-500/35 text-[9px] text-emerald-300 font-medium"
                          >
                            {t.sharedAssetBadge}
                          </span>
                        )}
                    </div>
                    <div className="text-[10.5px] text-slate-400 truncate mt-0.5 leading-tight">
                      {subtitle}
                    </div>
                    {parentLayer && (
                      <div className="text-[9.5px] text-cyan-300/90 truncate mt-0.5 leading-tight flex items-center gap-1">
                        <Link2 className="w-2.5 h-2.5 shrink-0" />
                        <span className="truncate">{parentLayer.name}</span>
                      </div>
                    )}
                  </div>
                </button>

                {/* Inline controls: Parent bind, Reset + Delete for effect layers, Mirror, Eye toggle */}
                <div className="flex items-center gap-0.5 shrink-0" data-no-drag="true">
                  {isSpecial && (
                    <>
                      <button
                        type="button"
                        onClick={() => onResetLayer(layer.id)}
                        aria-label={`Reset ${layer.name}`}
                        className="h-5.5 px-1.5 rounded bg-[#252836] hover:bg-[#323648] text-[10px] text-slate-200 cursor-pointer transition-colors"
                      >
                        {t.reset}
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteLayer(layer.id)}
                        aria-label={`Delete ${layer.name}`}
                        className="h-5.5 px-1.5 rounded bg-[#7f1d1d]/85 hover:bg-[#b91c1c] text-[10px] text-red-100 cursor-pointer transition-colors"
                      >
                        {t.delete}
                      </button>
                    </>
                  )}

                  {/* Reorder arrows on hover */}
                  <div className="hidden group-hover:flex flex-col -my-1">
                    <button
                      type="button"
                      disabled={index === 0}
                      onClick={() => onMoveLayer(layer.id, 'up')}
                      aria-label={`Move ${layer.name} up`}
                      className="p-0.5 text-slate-400 hover:text-white disabled:opacity-25 cursor-pointer"
                    >
                      <ChevronUp className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      disabled={index === layers.length - 1}
                      onClick={() => onMoveLayer(layer.id, 'down')}
                      aria-label={`Move ${layer.name} down`}
                      className="p-0.5 text-slate-400 hover:text-white disabled:opacity-25 cursor-pointer"
                    >
                      <ChevronDown className="w-3 h-3" />
                    </button>
                  </div>

                  {/* Parent-Child Layer Binding button */}
                  {(layer.type === 'image' || layer.type === 'sequence') && (
                    <button
                      type="button"
                      data-testid={`bind-parent-btn-${layer.id}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        setParentPickerLayerId((prev) => (prev === layer.id ? null : layer.id));
                      }}
                      aria-label={`${t.bindParent} ${layer.name}`}
                      title={parentLayer ? `${t.parentLayerLabel}: ${parentLayer.name}` : t.bindParent}
                      className={`w-6 h-6 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                        parentLayer
                          ? 'bg-cyan-500/20 text-cyan-300 hover:bg-cyan-500/35'
                          : 'text-slate-400 hover:bg-cyan-500/20 hover:text-cyan-300'
                      }`}
                    >
                      <Link2 className="w-3.5 h-3.5" />
                    </button>
                  )}

                  {/* Replace Layer Image button (keeps exact size, center, anchor & ALL effects!) */}
                  {layer.type === 'image' && onReplaceLayerImage && (
                    <button
                      type="button"
                      data-testid={`replace-layer-img-${layer.id}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        replaceTargetIdRef.current = layer.id;
                        replaceInputRef.current?.click();
                      }}
                      aria-label={
                        locale === 'ar'
                          ? `تبديل صورة ${layer.name}`
                          : `Replace image ${layer.name}`
                      }
                      title={
                        locale === 'ar'
                          ? 'تبديل الصورة (بنفس المقاس والمركز وجميع التأثيرات)'
                          : locale === 'en'
                          ? 'Replace Image (keeps exact size, center & all effects)'
                          : '替换图片（保持尺寸、中心点与全部动效）'
                      }
                      className="w-6 h-6 rounded-full flex items-center justify-center text-emerald-400/90 hover:bg-emerald-500/20 hover:text-emerald-200 transition-colors cursor-pointer"
                    >
                      <ImageIcon className="w-3.5 h-3.5" />
                    </button>
                  )}

                  {/* One-click Horizontal & Vertical Mirror Copy buttons */}
                  <button
                    type="button"
                    onClick={() => onMirrorLayer(layer.id, 'x')}
                    aria-label={`Horizontal mirror copy ${layer.name}`}
                    title={t.mirrorCopyTip}
                    className="w-6 h-6 rounded-full flex items-center justify-center text-slate-400 hover:bg-indigo-500/25 hover:text-indigo-300 transition-colors cursor-pointer"
                  >
                    <FlipHorizontal2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onMirrorLayer(layer.id, 'y')}
                    aria-label={`Vertical mirror copy ${layer.name}`}
                    title={t.mirrorVerticalCopyTip}
                    className="w-6 h-6 rounded-full flex items-center justify-center text-slate-400 hover:bg-violet-500/25 hover:text-violet-300 transition-colors cursor-pointer"
                  >
                    <FlipVertical2 className="w-3.5 h-3.5" />
                  </button>

                  {/* Visibility eye button */}
                  <button
                    type="button"
                    onClick={() => onToggleVisible(layer.id)}
                    aria-label={layer.visible ? `Hide ${layer.name}` : `Show ${layer.name}`}
                    className={`w-6 h-6 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                      layer.visible
                        ? 'text-slate-300 hover:bg-[#2a2e3d] hover:text-white'
                        : 'text-slate-600 hover:bg-[#2a2e3d] hover:text-slate-300'
                    }`}
                  >
                    {layer.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              {/* Inline Parent Selector Dropdown */}
              {isParentPickerOpen && (
                <div
                  data-no-drag="true"
                  onClick={(e) => e.stopPropagation()}
                  className="mx-2 mb-2 p-2 rounded-md bg-[#111420] border border-cyan-500/40 space-y-1 text-[11px]"
                >
                  <div className="text-[10px] text-cyan-300 font-medium flex items-center justify-between">
                    <span>{t.parentLayerLabel}</span>
                    {parentLayer && (
                      <button
                        type="button"
                        onClick={() => {
                          onSetLayerParent(layer.id, null);
                          setParentPickerLayerId(null);
                        }}
                        className="text-rose-300 hover:text-rose-200 flex items-center gap-0.5 cursor-pointer"
                      >
                        <Unlink className="w-2.5 h-2.5" />
                        <span>{t.unbindParent}</span>
                      </button>
                    )}
                  </div>
                  <div className="max-h-28 overflow-y-auto space-y-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        onSetLayerParent(layer.id, null);
                        setParentPickerLayerId(null);
                      }}
                      className={`w-full text-left px-2 py-1 rounded cursor-pointer ${
                        !parentLayer
                          ? 'bg-cyan-600/25 text-white'
                          : 'text-slate-400 hover:bg-[#1e2232] hover:text-slate-200'
                      }`}
                    >
                      {t.noParent}
                    </button>
                    {validParents.map((cand) => (
                      <button
                        key={cand.id}
                        type="button"
                        onClick={() => {
                          onSetLayerParent(layer.id, cand.id);
                          setParentPickerLayerId(null);
                        }}
                        className={`w-full text-left px-2 py-1 rounded truncate cursor-pointer ${
                          layer.parentId === cand.id
                            ? 'bg-cyan-600/30 text-cyan-100 font-medium'
                            : 'text-slate-300 hover:bg-[#1e2232]'
                        }`}
                      >
                        {cand.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Floating dragged layer preview badge following cursor */}
      {activeDrag && (
        <div
          style={{
            left: Math.min(activeDrag.clientX + 14, window.innerWidth - 200),
            top: Math.max(12, activeDrag.clientY - 18),
          }}
          className="fixed z-50 pointer-events-none px-3 py-1.5 rounded-lg bg-[#1d2540]/95 border border-blue-400/80 shadow-[0_12px_30px_rgba(0,0,0,0.65)] flex items-center gap-2 text-[12px] font-medium text-white backdrop-blur-sm"
        >
          <GripVertical className="w-3.5 h-3.5 text-blue-300 shrink-0" />
          <span className="truncate max-w-[160px]">{activeDrag.sourceName}</span>
        </div>
      )}

      {/* Bottom Activity Log matching video 0:07-1:32 */}
      <div className="h-[104px] shrink-0 border-t border-[#1f222d] bg-[#0e0f14] px-3 py-2 overflow-y-auto font-mono text-[10.5px] leading-relaxed text-slate-400 space-y-0.5">
        {logs.map((entry) => (
          <div key={entry.id} className="truncate" title={`${entry.time} ${entry.message}`}>
            <span className="text-slate-500 mr-1">{entry.time}</span>
            <span className="text-slate-300">{entry.message}</span>
          </div>
        ))}
      </div>

      {/* Right-click Layer Context Menu matching video 0:19 (portaled & viewport-clamped so never clipped) */}
      {contextMenu &&
        createPortal(
          <div
            ref={contextMenuRef}
            style={{
              left: contextMenuPos ? contextMenuPos.left : contextMenu.x,
              top: contextMenuPos ? contextMenuPos.top : contextMenu.y,
              visibility: contextMenuPos ? 'visible' : 'hidden',
            }}
            className="fixed z-[9999] min-w-[210px] w-max max-w-[min(280px,calc(100vw-16px))] max-h-[calc(100vh-16px)] overflow-y-auto rounded-lg bg-[#1b1d26] border border-[#2f3344] shadow-2xl py-1.5 text-[12px] text-slate-200"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => {
                onCopyEffects(contextMenu.layerId);
                setContextMenu(null);
              }}
              className="w-full px-3 py-1.5 hover:bg-[#2a2f42] flex items-center gap-2 text-start whitespace-nowrap cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span>{t.copyEffect}</span>
            </button>
            <button
              type="button"
              disabled={!copiedBundle}
              onClick={() => {
                onPasteEffects(contextMenu.layerId);
                setContextMenu(null);
              }}
              className="w-full px-3 py-1.5 hover:bg-[#2a2f42] disabled:opacity-40 flex items-center gap-2 text-start whitespace-nowrap cursor-pointer"
            >
              <ClipboardPaste className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span>{t.pasteEffect}</span>
            </button>
            {onReplaceLayerImage &&
              layers.find((l) => l.id === contextMenu.layerId)?.type === 'image' && (
                <button
                  type="button"
                  onClick={() => {
                    replaceTargetIdRef.current = contextMenu.layerId;
                    setContextMenu(null);
                    replaceInputRef.current?.click();
                  }}
                  className="w-full px-3 py-1.5 hover:bg-[#2a2f42] text-emerald-300 flex items-center gap-2 text-start whitespace-nowrap cursor-pointer"
                >
                  <ImageIcon className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span>
                    {locale === 'ar'
                      ? 'تبديل الصورة (نفس المقاس والحركة)'
                      : locale === 'en'
                      ? 'Replace Image (Keep Size & FX)'
                      : '替换图片（保持尺寸与动画）'}
                  </span>
                </button>
              )}
            <button
              type="button"
              onClick={() => {
                onResetLayer(contextMenu.layerId);
                setContextMenu(null);
              }}
              className="w-full px-3 py-1.5 hover:bg-[#2a2f42] flex items-center gap-2 text-start whitespace-nowrap cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span>{t.resetEffect}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onDuplicateLayer(contextMenu.layerId);
                setContextMenu(null);
              }}
              className="w-full px-3 py-1.5 hover:bg-[#2a2f42] flex items-center gap-2 text-start whitespace-nowrap cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span>{t.duplicateLayer}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onMirrorLayer(contextMenu.layerId, 'x');
                setContextMenu(null);
              }}
              className="w-full px-3 py-1.5 hover:bg-[#2a2f42] flex items-center gap-2 text-start whitespace-nowrap cursor-pointer"
            >
              <FlipHorizontal2 className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
              <span>{t.createMirror}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onMirrorLayer(contextMenu.layerId, 'y');
                setContextMenu(null);
              }}
              className="w-full px-3 py-1.5 hover:bg-[#2a2f42] flex items-center gap-2 text-start whitespace-nowrap cursor-pointer"
            >
              <FlipVertical2 className="w-3.5 h-3.5 text-violet-400 shrink-0" />
              <span>{t.createMirrorVertical}</span>
            </button>
            {onFlipLayer && (() => {
              const ctxLayer = layers.find((l) => l.id === contextMenu.layerId);
              return (
                <>
                  <div className="my-1 border-t border-[#2b2e3d]" />
                  <button
                    type="button"
                    onClick={() => {
                      onFlipLayer(contextMenu.layerId, 'x');
                      setContextMenu(null);
                    }}
                    className={`w-full px-3 py-1.5 hover:bg-[#2a2f42] flex items-center justify-between gap-2 text-start whitespace-nowrap cursor-pointer ${
                      ctxLayer?.flipX ? 'text-sky-300' : ''
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <FlipHorizontal2 className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                      <span>{t.flipHorizontal}</span>
                    </span>
                    {ctxLayer?.flipX && (
                      <span className="w-1.5 h-1.5 rounded-full bg-sky-400 shrink-0" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onFlipLayer(contextMenu.layerId, 'y');
                      setContextMenu(null);
                    }}
                    className={`w-full px-3 py-1.5 hover:bg-[#2a2f42] flex items-center justify-between gap-2 text-start whitespace-nowrap cursor-pointer ${
                      ctxLayer?.flipY ? 'text-violet-300' : ''
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <FlipVertical2 className="w-3.5 h-3.5 text-violet-400 shrink-0" />
                      <span>{t.flipVertical}</span>
                    </span>
                    {ctxLayer?.flipY && (
                      <span className="w-1.5 h-1.5 rounded-full bg-violet-400 shrink-0" />
                    )}
                  </button>
                </>
              );
            })()}
            <button
              type="button"
              onClick={() => {
                setParentPickerLayerId(contextMenu.layerId);
                setContextMenu(null);
              }}
              className="w-full px-3 py-1.5 hover:bg-[#2a2f42] flex items-center gap-2 text-start whitespace-nowrap cursor-pointer"
            >
              <Link2 className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
              <span>{t.bindParent}</span>
            </button>
            <div className="my-1 border-t border-[#2b2e3d]" />
            <button
              type="button"
              onClick={() => {
                onDeleteLayer(contextMenu.layerId);
                setContextMenu(null);
              }}
              className="w-full px-3 py-1.5 hover:bg-red-950/60 text-red-300 flex items-center gap-2 text-start whitespace-nowrap cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5 shrink-0" />
              <span>{t.deleteLayer}</span>
            </button>
          </div>,
          document.body
        )}
      <input
        ref={replaceInputRef}
        type="file"
        accept="image/*,.svga"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          const targetId = replaceTargetIdRef.current;
          replaceTargetIdRef.current = null;
          e.target.value = '';
          if (file && targetId && onReplaceLayerImage) {
            onReplaceLayerImage(targetId, file);
          }
        }}
      />
    </aside>
  );
};
