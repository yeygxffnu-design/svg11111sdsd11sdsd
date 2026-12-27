import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Copy, Download, RotateCcw, X } from 'lucide-react';
import {
  BATCH_FORMAT_INFO_MAP,
  BatchOutputVariant,
  BatchSourceItem,
  decodeBatchSourceToSequence,
  formatBytesCompact,
  formatVariantConfigSummary,
  probeBatchSourceFile,
  resolveEffectiveOutputFormat,
} from '../utils/batchConvertEngine';

interface BatchComparisonModalProps {
  open: boolean;
  isAr: boolean;
  sourceItem: BatchSourceItem | null;
  initialRightVariantId: string | null;
  onClose: () => void;
  onDownloadVariant: (variant: BatchOutputVariant) => void;
  onCloneAndAdjust: (variant: BatchOutputVariant) => void;
}

type SideKey = 'original' | string;

interface SideDescriptor {
  key: SideKey;
  shortLabel: string;
  optionLabel: string;
  formatLabel: string;
  summaryLine: string;
  width: number;
  height: number;
  sizeBytes: number;
  fps: number;
  durationSec: number;
  hasAudio: boolean;
  previewType: 'image' | 'video' | 'canvas-source' | 'placeholder';
  url?: string;
  variant?: BatchOutputVariant;
}

function BatchSidePreviewPlayer({
  side,
  sourceItem,
  replayTick,
  isAr,
}: {
  side: SideDescriptor;
  sourceItem: BatchSourceItem;
  replayTick: number;
  isAr: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [imgSrc, setImgSrc] = useState<string | undefined>(side.url);

  // Restart image/video playback when replayTick changes
  useEffect(() => {
    if (side.previewType === 'image' && side.url) {
      setImgSrc('');
      const timer = setTimeout(() => setImgSrc(side.url), 20);
      return () => clearTimeout(timer);
    }
    if (side.previewType === 'video' && videoRef.current) {
      try {
        videoRef.current.currentTime = 0;
        videoRef.current.play().catch(() => {});
      } catch {}
    }
  }, [replayTick, side.url, side.previewType]);

  // Decode non-browser-native animation formats (SVGA/PAG/Lottie/ZIP/VAP/YYEVA) onto live Canvas
  useEffect(() => {
    if (side.previewType !== 'canvas-source') return;
    let cancelled = false;
    let rafId = 0;
    let timerId = 0;

    (async () => {
      try {
        let itemToDecode: BatchSourceItem = sourceItem;
        let effectiveAlphaLayout =
          side.variant?.config.alphaLayout || sourceItem.meta.detectedLayout || 'auto';
        let dualW = side.variant?.config.dualContentWidth;
        let dualH = side.variant?.config.dualContentHeight;

        if (side.variant?.result?.blob) {
          const outMime =
            side.variant.result.blob.type ||
            (side.variant.result.format === 'mp4' ||
            side.variant.result.format === 'vap' ||
            side.variant.result.format === 'yyeva' ||
            side.variant.result.format === 'dual'
              ? 'video/mp4'
              : '');
          const outFile = new File(
            [side.variant.result.blob],
            side.variant.result.fileName || side.variant.outputFileName,
            outMime ? { type: outMime } : undefined
          );
          const probed = await probeBatchSourceFile(outFile, 0).catch(() => null);
          if (probed && probed.ok) {
            itemToDecode = probed.item;
          } else {
            itemToDecode = {
              ...sourceItem,
              file: outFile,
              meta: {
                ...sourceItem.meta,
                format: resolveEffectiveOutputFormat(
                  side.variant.config.targetFormat,
                  sourceItem.meta.format
                ) as any,
                vapMeta: undefined,
                rawVideoWidth: undefined,
                rawVideoHeight: undefined,
                detectedLayout: 'auto',
                width: side.width,
                height: side.height,
                fps: side.fps,
                durationSec: side.durationSec,
              },
            };
          }
          // Converted outputs already re-packed RGB + Alpha cleanly; auto-detect from their own metadata
          effectiveAlphaLayout = itemToDecode.meta.detectedLayout || 'auto';
          dualW = undefined;
          dualH = undefined;
        }

        const seq = await decodeBatchSourceToSequence(
          itemToDecode,
          effectiveAlphaLayout,
          dualW,
          dualH
        );
        if (cancelled || !seq.frames.length) return;

        const cvs = canvasRef.current;
        if (!cvs) return;
        cvs.width = seq.width;
        cvs.height = seq.height;
        const ctx = cvs.getContext('2d');
        if (!ctx) return;

        const frameMs = 1000 / Math.max(1, seq.fps || 24);
        const startTime = performance.now();
        let lastIdx = -1;

        const loop = (now: number) => {
          if (cancelled) return;
          if (document.hidden) {
            timerId = window.setTimeout(() => {
              if (!cancelled) rafId = requestAnimationFrame(loop);
            }, 250);
            return;
          }
          const elapsed = now - startTime;
          const idx = Math.floor(elapsed / frameMs) % seq.frames.length;
          if (idx !== lastIdx) {
            lastIdx = idx;
            ctx.clearRect(0, 0, cvs.width, cvs.height);
            ctx.drawImage(seq.frames[idx], 0, 0, cvs.width, cvs.height);
          }
          rafId = requestAnimationFrame(loop);
        };
        rafId = requestAnimationFrame(loop);
      } catch {}
    })();

    return () => {
      cancelled = true;
      if (rafId) cancelAnimationFrame(rafId);
      if (timerId) clearTimeout(timerId);
    };
  }, [side.key, side.previewType, replayTick, sourceItem, side.width, side.height, side.fps, side.durationSec, side.variant]);

  const checkerboardBg =
    'repeating-conic-gradient(#1b1b22 0 25%, #121218 0 50%) 0 0 / 16px 16px';

  return (
    <div
      className="relative flex items-center justify-center rounded-xl border border-[#242430] overflow-hidden"
      style={{ height: '240px', background: checkerboardBg }}
    >
      {side.previewType === 'image' && imgSrc ? (
        <img
          src={imgSrc}
          alt={side.shortLabel}
          className="max-w-[90%] max-h-[90%] object-contain select-none"
        />
      ) : side.previewType === 'video' && side.url ? (
        <video
          ref={videoRef}
          src={side.url}
          autoPlay
          loop
          muted
          playsInline
          className="max-w-[90%] max-h-[90%] object-contain"
        />
      ) : side.previewType === 'canvas-source' ? (
        <canvas
          ref={canvasRef}
          className="max-w-[90%] max-h-[90%] object-contain"
        />
      ) : (
        <div className="text-xs text-zinc-400">
          {isAr ? 'معاينة غير متاحة' : 'Preview unavailable'}
        </div>
      )}
    </div>
  );
}

export const BatchComparisonModal: React.FC<BatchComparisonModalProps> = ({
  open,
  isAr,
  sourceItem,
  initialRightVariantId,
  onClose,
  onDownloadVariant,
  onCloneAndAdjust,
}) => {
  const [leftKey, setLeftKey] = useState<SideKey>('original');
  const [rightKey, setRightKey] = useState<SideKey>('original');
  const [replayTick, setReplayTick] = useState(0);
  const [showAllInfo, setShowAllInfo] = useState(false);

  const originalObjectUrl = useMemo(() => {
    if (!open || !sourceItem) return undefined;
    if (['webp', 'gif', 'apng', 'mp4', 'mov', 'webm', 'vap', 'yyeva', 'dual'].includes(sourceItem.meta.format)) {
      return URL.createObjectURL(sourceItem.file);
    }
    return undefined;
  }, [open, sourceItem]);

  useEffect(() => {
    return () => {
      if (originalObjectUrl) URL.revokeObjectURL(originalObjectUrl);
    };
  }, [originalObjectUrl]);

  const completedVariants = useMemo(() => {
    if (!sourceItem) return [];
    return sourceItem.variants.filter((v) => v.status === 'done' && v.result);
  }, [sourceItem]);

  useEffect(() => {
    if (!open || !sourceItem) return;
    const doneList = sourceItem.variants.filter((v) => v.status === 'done' && v.result);
    const targetRight =
      (initialRightVariantId && doneList.find((v) => v.id === initialRightVariantId)?.id) ||
      doneList[doneList.length - 1]?.id ||
      'original';

    // Match screenshot: if multiple variants exist, default left to first variant or original
    const defaultLeft =
      doneList.length >= 2 && doneList[0].id !== targetRight
        ? doneList[0].id
        : 'original';

    setLeftKey(defaultLeft);
    setRightKey(targetRight);
    setReplayTick((t) => t + 1);
  }, [open, sourceItem, initialRightVariantId]);

  const descriptors = useMemo<Record<string, SideDescriptor>>(() => {
    if (!sourceItem) return {};
    const map: Record<string, SideDescriptor> = {};
    const m = sourceItem.meta;
    const origIsImg = ['webp', 'gif', 'apng'].includes(m.format);
    const origIsVid = ['mp4', 'mov', 'webm'].includes(m.format);

    map.original = {
      key: 'original',
      shortLabel: isAr ? 'الأصل' : 'Original',
      optionLabel: `${isAr ? 'الأصل' : 'Original'} · ${sourceItem.fileName}`,
      formatLabel: m.format.toUpperCase(),
      summaryLine: `${m.width}×${m.height} · ${m.fps} FPS · ${formatBytesCompact(m.sizeBytes)}`,
      width: m.width,
      height: m.height,
      sizeBytes: m.sizeBytes,
      fps: m.fps,
      durationSec: m.durationSec,
      hasAudio: m.hasAudio,
      previewType: origIsImg ? 'image' : origIsVid ? 'video' : 'canvas-source',
      url: originalObjectUrl,
    };

    for (const v of completedVariants) {
      const r = v.result!;
      const resolvedFmt = resolveEffectiveOutputFormat(v.config.targetFormat, m.format);
      const info = BATCH_FORMAT_INFO_MAP[v.config.targetFormat];
      const resolvedInfo = BATCH_FORMAT_INFO_MAP[resolvedFmt];
      const vLabel =
        v.config.targetFormat === 'orig'
          ? `${isAr ? 'الأصلية' : 'ORIG'} (${resolvedInfo?.label || resolvedFmt.toUpperCase()}) ${String(v.variantIndex).padStart(2, '0')}`
          : `${info?.label || resolvedFmt.toUpperCase()} ${String(v.variantIndex).padStart(2, '0')}`;
      const isImg = ['webp', 'gif', 'apng'].includes(r.format);
      const isVid = ['mp4', 'mov', 'webm'].includes(r.actualExt || r.format) && !['vap', 'yyeva', 'dual'].includes(r.format);
      map[v.id] = {
        key: v.id,
        shortLabel: vLabel,
        optionLabel: `${vLabel} · ${v.outputFileName}`,
        formatLabel: resolvedInfo?.label || r.format.toUpperCase(),
        summaryLine: formatVariantConfigSummary(v.config, m, isAr),
        width: r.width,
        height: r.height,
        sizeBytes: r.sizeBytes,
        fps: r.fps,
        durationSec: r.durationSec,
        hasAudio: r.hasAudio,
        previewType: isImg ? 'image' : isVid ? 'video' : 'canvas-source',
        url: r.url,
        variant: v,
      };
    }

    return map;
  }, [sourceItem, completedVariants, originalObjectUrl, isAr]);

  if (!open || !sourceItem) return null;

  const leftSide = descriptors[leftKey] || descriptors.original;
  const rightSide = descriptors[rightKey] || descriptors[completedVariants[0]?.id] || descriptors.original;
  if (!leftSide || !rightSide) return null;

  const leftAspect = leftSide.width / Math.max(1, leftSide.height);
  const rightAspect = rightSide.width / Math.max(1, rightSide.height);
  const dimChanged = leftSide.width !== rightSide.width || leftSide.height !== rightSide.height;
  const aspectChanged = Math.abs(leftAspect - rightAspect) > 0.005;
  const sizeDiffPct =
    leftSide.sizeBytes > 0
      ? ((rightSide.sizeBytes - leftSide.sizeBytes) / leftSide.sizeBytes) * 100
      : 0;
  const sizeChanged = leftSide.sizeBytes !== rightSide.sizeBytes;
  const fpsChanged = leftSide.fps !== rightSide.fps;
  const durChanged = Math.abs(leftSide.durationSec - rightSide.durationSec) > 0.05;
  const audioChanged = leftSide.hasAudio !== rightSide.hasAudio;
  const formatChanged = leftSide.formatLabel !== rightSide.formatLabel;

  const changeCount = [
    dimChanged,
    aspectChanged,
    sizeChanged,
    fpsChanged,
    durChanged,
    audioChanged,
    formatChanged,
  ].filter(Boolean).length;

  const primaryVariant = rightSide.variant || leftSide.variant || completedVariants[0] || null;
  const headerName = rightSide.variant?.outputFileName || primaryVariant?.outputFileName || sourceItem.fileName;
  const headerFmt = rightSide.variant
    ? BATCH_FORMAT_INFO_MAP[rightSide.variant.config.targetFormat]?.label
    : rightSide.formatLabel;

  return (
    <div
      className="fixed inset-0 z-[1200] flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      dir={isAr ? 'rtl' : 'ltr'}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-[940px] max-h-[92vh] overflow-y-auto rounded-2xl border border-[#282834] bg-[#13141a] text-zinc-100 shadow-2xl">
        {/* Top Modal Bar */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#22232d]">
          <div className="flex items-center gap-2.5 min-w-0">
            <span dir="ltr" className="text-[15px] font-bold text-zinc-100 truncate text-start">
              {headerName}
            </span>
            <span className="text-[11px] font-semibold text-sky-400 px-1.5 py-0.5 rounded bg-sky-500/10">
              {headerFmt}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
            aria-label={isAr ? 'إغلاق' : 'Close'}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Comparison Selectors & Previews */}
        <div className="p-5 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[
              { side: leftSide, selectedKey: leftKey, setKey: setLeftKey },
              { side: rightSide, selectedKey: rightKey, setKey: setRightKey },
            ].map((col, idx) => (
              <div key={idx} className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-zinc-200">{col.side.shortLabel}</span>
                  <span className="text-zinc-400 tabular-nums">
                    {col.side.formatLabel} · {col.side.width} × {col.side.height}
                  </span>
                </div>
                <select
                  value={col.selectedKey}
                  onChange={(e) => col.setKey(e.target.value)}
                  className="w-full rounded-lg border border-[#323444] bg-[#171820] px-3 py-2 text-xs text-zinc-100 focus:border-sky-500 focus:outline-none"
                >
                  {Object.values(descriptors).map((d) => (
                    <option key={d.key} value={d.key}>
                      {d.optionLabel}
                    </option>
                  ))}
                </select>
                <div className="text-[11px] text-sky-400 truncate">
                  {col.side.summaryLine}
                </div>
                <BatchSidePreviewPlayer
                  side={col.side}
                  sourceItem={sourceItem}
                  replayTick={replayTick}
                  isAr={isAr}
                />
              </div>
            ))}
          </div>

          {/* Parameter Comparison Section */}
          <div className="pt-1 space-y-2.5">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-[13px] font-bold text-zinc-100">
                  {isAr ? 'مقارنة المعاملات' : 'Parameter Comparison'}
                </h3>
                <p className="text-xs font-semibold text-amber-400 mt-0.5">
                  {changeCount === 0
                    ? isAr
                      ? 'لا توجد تغييرات'
                      : 'No changes'
                    : isAr
                      ? `${changeCount} تغييرات`
                      : `${changeCount} changes`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReplayTick((t) => t + 1)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#2f313e] bg-[#1b1c24] px-3 py-1.5 text-xs font-semibold text-zinc-200 hover:bg-[#232530] transition cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{isAr ? 'إعادة التشغيل معاً' : 'Replay Both'}</span>
              </button>
            </div>

            {/* Table */}
            <div className="rounded-xl border border-[#242530] overflow-hidden text-xs">
              <div className="grid grid-cols-12 px-3.5 py-2 bg-[#16171f] text-zinc-400 font-medium border-b border-[#242530]">
                <div className="col-span-3">{isAr ? 'البند' : 'Item'}</div>
                <div className="col-span-3">{leftSide.shortLabel}</div>
                <div className="col-span-3">{rightSide.shortLabel}</div>
                <div className="col-span-3 text-end">{isAr ? 'التغيير' : 'Change'}</div>
              </div>

              {/* Dimensions Row */}
              <div className="grid grid-cols-12 px-3.5 py-2.5 border-b border-[#1f202a] items-center bg-[#14151c]">
                <div className="col-span-3 font-medium text-zinc-300">{isAr ? 'الأبعاد' : 'Dimensions'}</div>
                <div className="col-span-3 tabular-nums text-zinc-300">
                  {leftSide.width} PX × {leftSide.height} PX
                </div>
                <div className="col-span-3 tabular-nums text-zinc-100 font-medium">
                  {rightSide.width} PX × {rightSide.height} PX
                </div>
                <div className="col-span-3 text-end text-zinc-300">
                  {dimChanged ? (isAr ? 'تم التعديل' : 'Adjusted') : isAr ? 'مطابق' : 'Same'}
                </div>
              </div>

              {/* Aspect Ratio Row */}
              <div
                className={`grid grid-cols-12 px-3.5 py-2.5 border-b border-[#1f202a] items-center ${
                  aspectChanged ? 'bg-amber-950/35' : 'bg-[#14151c]'
                }`}
              >
                <div className="col-span-3 font-medium text-zinc-300">
                  {isAr ? 'نسبة العرض للارتفاع' : 'Aspect Ratio'}
                </div>
                <div className="col-span-3 tabular-nums text-zinc-300">{leftAspect.toFixed(3)}</div>
                <div className="col-span-3 tabular-nums text-zinc-100 font-medium">
                  {rightAspect.toFixed(3)}
                </div>
                <div
                  className={`col-span-3 text-end font-semibold ${
                    aspectChanged ? 'text-amber-300' : 'text-zinc-400'
                  }`}
                >
                  {aspectChanged ? (isAr ? 'يرجى الانتباه' : 'Changed') : isAr ? 'مطابق' : 'Same'}
                </div>
              </div>

              {/* File Size Row */}
              <div
                className={`grid grid-cols-12 px-3.5 py-2.5 border-b border-[#1f202a] items-center ${
                  sizeChanged
                    ? sizeDiffPct > 0
                      ? 'bg-amber-950/30'
                      : 'bg-emerald-950/30'
                    : 'bg-[#14151c]'
                }`}
              >
                <div className="col-span-3 font-medium text-zinc-300">
                  {isAr ? 'حجم الملف' : 'Size'}
                </div>
                <div className="col-span-3 tabular-nums text-zinc-300">
                  {formatBytesCompact(leftSide.sizeBytes)}
                </div>
                <div className="col-span-3 tabular-nums text-zinc-100 font-medium">
                  {formatBytesCompact(rightSide.sizeBytes)}
                </div>
                <div
                  className={`col-span-3 text-end tabular-nums font-semibold ${
                    !sizeChanged
                      ? 'text-zinc-400'
                      : sizeDiffPct > 0
                        ? 'text-amber-300'
                        : 'text-emerald-400'
                  }`}
                >
                  {!sizeChanged
                    ? '0%'
                    : `${sizeDiffPct > 0 ? '+' : ''}${sizeDiffPct.toFixed(1)}%`}
                </div>
              </div>

              {/* Expandable Additional Details */}
              {showAllInfo && (
                <>
                  <div className="grid grid-cols-12 px-3.5 py-2.5 border-b border-[#1f202a] items-center bg-[#14151c]">
                    <div className="col-span-3 font-medium text-zinc-300">{isAr ? 'الصيغة' : 'Format'}</div>
                    <div className="col-span-3 text-zinc-300">{leftSide.formatLabel}</div>
                    <div className="col-span-3 text-zinc-100">{rightSide.formatLabel}</div>
                    <div className="col-span-3 text-end text-zinc-400">
                      {formatChanged ? (isAr ? 'تم التحويل' : 'Converted') : isAr ? 'نفس الصيغة' : 'Same'}
                    </div>
                  </div>
                  <div className="grid grid-cols-12 px-3.5 py-2.5 border-b border-[#1f202a] items-center bg-[#14151c]">
                    <div className="col-span-3 font-medium text-zinc-300">{isAr ? 'معدل الإطارات' : 'FPS'}</div>
                    <div className="col-span-3 tabular-nums text-zinc-300">{leftSide.fps} FPS</div>
                    <div className="col-span-3 tabular-nums text-zinc-100">{rightSide.fps} FPS</div>
                    <div className="col-span-3 text-end text-zinc-400">
                      {fpsChanged ? `${rightSide.fps - leftSide.fps > 0 ? '+' : ''}${rightSide.fps - leftSide.fps}` : 'Same'}
                    </div>
                  </div>
                  <div className="grid grid-cols-12 px-3.5 py-2.5 border-b border-[#1f202a] items-center bg-[#14151c]">
                    <div className="col-span-3 font-medium text-zinc-300">{isAr ? 'المدة' : 'Duration'}</div>
                    <div className="col-span-3 tabular-nums text-zinc-300">{leftSide.durationSec.toFixed(2)}s</div>
                    <div className="col-span-3 tabular-nums text-zinc-100">{rightSide.durationSec.toFixed(2)}s</div>
                    <div className="col-span-3 text-end text-zinc-400">
                      {durChanged ? (isAr ? 'معدلة' : 'Adjusted') : 'Same'}
                    </div>
                  </div>
                  <div className="grid grid-cols-12 px-3.5 py-2.5 items-center bg-[#14151c]">
                    <div className="col-span-3 font-medium text-zinc-300">{isAr ? 'الصوت' : 'Audio'}</div>
                    <div className="col-span-3 text-zinc-300">
                      {leftSide.hasAudio ? (isAr ? 'متضمن' : 'Yes') : isAr ? 'بدون' : 'None'}
                    </div>
                    <div className="col-span-3 text-zinc-100">
                      {rightSide.hasAudio ? (isAr ? 'متضمن' : 'Yes') : isAr ? 'بدون' : 'None'}
                    </div>
                    <div className="col-span-3 text-end text-zinc-400">
                      {audioChanged ? (isAr ? 'تغير' : 'Changed') : 'Same'}
                    </div>
                  </div>
                </>
              )}
            </div>

            <div>
              <button
                type="button"
                onClick={() => setShowAllInfo((s) => !s)}
                className="text-xs font-medium text-sky-400 hover:text-sky-300 cursor-pointer"
              >
                {showAllInfo
                  ? isAr
                    ? 'إخفاء التفاصيل الإضافية'
                    : 'Hide full info'
                  : isAr
                    ? 'عرض جميع المعلومات'
                    : 'View all info'}
              </button>
            </div>
          </div>

          {/* Modal Bottom Actions */}
          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[#22232d]">
            {primaryVariant && (
              <>
                <button
                  type="button"
                  onClick={() => onDownloadVariant(primaryVariant)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#303240] bg-[#1a1b24] px-4 py-2 text-xs font-semibold text-zinc-100 hover:bg-[#232531] transition cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{isAr ? 'تحميل النتيجة' : 'Download Result'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onCloneAndAdjust(primaryVariant);
                    onClose();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#363a4c] bg-[#222533] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2a2e3f] transition cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>{isAr ? 'نسخ وتعديل' : 'Clone & Adjust'}</span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
