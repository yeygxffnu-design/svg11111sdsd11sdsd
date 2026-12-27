import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  CloudUpload,
  Copy,
  Download,
  Eye,
  FileArchive,
  FolderOpen,
  HelpCircle,
  Pause,
  Play,
  RotateCcw,
  Square,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  BATCH_FORMAT_INFO_MAP,
  BATCH_OUTPUT_FORMATS,
  BatchAlphaLayout,
  BatchMirrorMode,
  BatchOutputFormat,
  BatchOutputVariant,
  BatchSourceItem,
  BatchVariantConfig,
  BatchVariantStatus,
  buildVariantOutputFileName,
  createDefaultVariantConfig,
  executeBatchVariant,
  formatBytesCompact,
  formatVariantConfigSummary,
  getCommonOutputFormats,
  getCommonParameterCapabilities,
  getSupportedOutputFormats,
  packageBatchResultsAsZip,
  probeBatchSourceFile,
  resolveDualChannelRects,
  resolveEffectiveOutputFormat,
} from '../utils/batchConvertEngine';
import { FeatureFreeAttemptsStatus } from '../utils/platformStore';
import { BatchComparisonModal } from './BatchComparisonModal';
import { useViewResourceFocus } from '../utils/resourceFocusManager';

export interface BatchConvertStudioProps {
  active?: boolean;
  isAr: boolean;
  isPro: boolean;
  attemptStatus: FeatureFreeAttemptsStatus;
  onRequirePro: (featureKey?: string) => void;
  onConsumeAttempt: () => {
    allowed?: boolean;
    success?: boolean;
    remainingAttempts?: number;
  } | boolean | undefined;
  onBack?: () => void;
}

type StatusFilterValue = 'all' | BatchVariantStatus;

export const BatchConvertStudio: React.FC<BatchConvertStudioProps> = ({
  active = true,
  isAr,
  isPro,
  attemptStatus,
  onRequirePro,
  onConsumeAttempt,
  onBack,
}) => {
  const [sources, setSources] = useState<BatchSourceItem[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [statusFilter, setStatusFilter] = useState<StatusFilterValue>('all');
  const [isDragging, setIsDragging] = useState(false);
  const [isProbing, setIsProbing] = useState(false);
  const [probeProgress, setProbeProgress] = useState<{ done: number; total: number } | null>(null);
  const [bannerNotice, setBannerNotice] = useState<{ type: 'error' | 'warn' | 'info'; text: string } | null>(null);

  // Batch Execution State
  const [runState, setRunState] = useState<'idle' | 'running' | 'paused'>('idle');
  useViewResourceFocus(
    'batch-convert',
    runState === 'running' || isProbing ? 1 : 0,
    sources.length > 0 || runState !== 'idle'
  );
  const [sessionDeductedCount, setSessionDeductedCount] = useState(0);
  const pausedRef = useRef(false);
  const cancelledRef = useRef(false);
  const resumeResolverRef = useRef<(() => void) | null>(null);
  const decodedCacheRef = useRef<Map<string, any>>(new Map());
  const sourcesRef = useRef<BatchSourceItem[]>(sources);
  const attemptStatusRef = useRef(attemptStatus);

  useEffect(() => {
    sourcesRef.current = sources;
  }, [sources]);

  useEffect(() => {
    attemptStatusRef.current = attemptStatus;
  }, [attemptStatus]);

  const releaseDecodedSequence = useCallback((seq: any) => {
    if (!seq || !Array.isArray(seq.frames)) return;
    for (const cvs of seq.frames) {
      if (cvs && typeof cvs === 'object' && 'width' in cvs && 'height' in cvs) {
        try {
          cvs.width = 0;
          cvs.height = 0;
        } catch {}
      }
    }
    seq.frames = [];
  }, []);

  const storeDecodedCacheEntry = useCallback(
    (cacheKey: string, seq: any) => {
      const cache = decodedCacheRef.current;
      if (cache.has(cacheKey)) {
        cache.delete(cacheKey);
      }
      cache.set(cacheKey, seq);
      while (cache.size > 2) {
        const oldestKey = cache.keys().next().value;
        if (!oldestKey) break;
        const oldSeq = cache.get(oldestKey);
        cache.delete(oldestKey);
        if (oldSeq && oldSeq !== seq) {
          releaseDecodedSequence(oldSeq);
        }
      }
    },
    [releaseDecodedSequence]
  );

  useEffect(() => {
    return () => {
      decodedCacheRef.current.forEach((seq) => releaseDecodedSequence(seq));
      decodedCacheRef.current.clear();
    };
  }, [releaseDecodedSequence]);

  // Dropdowns / Modals / Tooltips
  const [formatMenuOpen, setFormatMenuOpen] = useState(false);
  const [formatSearch, setFormatSearch] = useState('');
  const [showRestrictionsHelp, setShowRestrictionsHelp] = useState(false);
  const [showQuotaHelp, setShowQuotaHelp] = useState(false);
  const [comparisonTarget, setComparisonTarget] = useState<{
    sourceId: string;
    variantId: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const formatDropdownRef = useRef<HTMLDivElement | null>(null);

  // Apply webkitdirectory attribute cleanly to folder input
  useEffect(() => {
    if (folderInputRef.current) {
      folderInputRef.current.setAttribute('webkitdirectory', '');
      folderInputRef.current.setAttribute('directory', '');
    }
  }, []);

  // Close format multi-select dropdown when clicking outside
  useEffect(() => {
    if (!formatMenuOpen) return;
    const handler = (e: MouseEvent) => {
      if (formatDropdownRef.current && !formatDropdownRef.current.contains(e.target as Node)) {
        setFormatMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [formatMenuOpen]);

  // Flat list helpers
  const allVariants = useMemo(
    () => sources.flatMap((s) => s.variants),
    [sources]
  );

  const stats = useMemo(() => {
    const filesCount = sources.length;
    const outputsCount = allVariants.length;
    const doneCount = allVariants.filter((v) => v.status === 'done').length;
    const failedCount = allVariants.filter((v) => v.status === 'failed').length;
    const pendingCount = allVariants.filter((v) => v.status === 'pending').length;
    const processingCount = allVariants.filter((v) => v.status === 'processing').length;
    const totalInputBytes = sources.reduce((acc, s) => acc + s.meta.sizeBytes, 0);
    const totalOutputBytes = allVariants.reduce(
      (acc, v) => acc + (v.result?.sizeBytes || 0),
      0
    );
    const finishedCount = allVariants.filter(
      (v) => v.status === 'done' || v.status === 'failed' || v.status === 'cancelled'
    ).length;
    const progressPct =
      outputsCount > 0 ? Math.round((doneCount / outputsCount) * 100) : 0;

    return {
      filesCount,
      outputsCount,
      doneCount,
      failedCount,
      pendingCount,
      processingCount,
      finishedCount,
      totalInputBytes,
      totalOutputBytes,
      progressPct,
    };
  }, [sources, allVariants]);

  const remainingQuotaDisplay = useMemo(() => {
    if (isPro || attemptStatus.isUnlimited) return '∞';
    return String(Math.max(0, attemptStatus.remainingAttempts));
  }, [isPro, attemptStatus]);

  // Selected editable tasks
  const selectedPendingTasks = useMemo(() => {
    const list: Array<{ source: BatchSourceItem; variant: BatchOutputVariant }> = [];
    for (const s of sources) {
      for (const v of s.variants) {
        if (selectedIds.has(v.id) && v.status === 'pending') {
          list.push({ source: s, variant: v });
        }
      }
    }
    return list;
  }, [sources, selectedIds]);

  const commonFormats = useMemo(() => {
    if (!selectedPendingTasks.length) {
      if (!sources.length) return [];
      return getCommonOutputFormats(sources.map((s) => s.meta.format));
    }
    return getCommonOutputFormats(selectedPendingTasks.map((t) => t.source.meta.format));
  }, [selectedPendingTasks, sources]);

  const selectedTargetFormats = useMemo(() => {
    const set = new Set<BatchOutputFormat>();
    for (const t of selectedPendingTasks) {
      set.add(t.variant.config.targetFormat);
    }
    return Array.from(set);
  }, [selectedPendingTasks]);

  const capabilities = useMemo(
    () =>
      getCommonParameterCapabilities(
        selectedPendingTasks.map((t) => ({ source: t.source.meta, variant: t.variant }))
      ),
    [selectedPendingTasks]
  );

  const activeConfigSample = useMemo(() => {
    return selectedPendingTasks[0]?.variant.config || null;
  }, [selectedPendingTasks]);

  const isKeepAudioChecked = useMemo(() => {
    const audioTasks = selectedPendingTasks.filter((t) => t.source.meta.hasAudio);
    if (!audioTasks.length) return false;
    return audioTasks.some((t) => t.variant.config.keepAudio);
  }, [selectedPendingTasks]);

  const resizeDisplayState = useMemo(() => {
    if (!selectedPendingTasks.length) {
      return {
        customWidthValue: '',
        customHeightValue: '',
        hasAnyCustom: false,
        isMixedWidth: false,
        isMixedHeight: false,
      };
    }
    const customWVals = selectedPendingTasks.map((t) =>
      t.variant.config.customWidth != null
        ? t.variant.config.customWidth
        : t.variant.config.width !== t.source.meta.width
          ? t.variant.config.width
          : null
    );
    const customHVals = selectedPendingTasks.map((t) =>
      t.variant.config.customHeight != null
        ? t.variant.config.customHeight
        : t.variant.config.height !== t.source.meta.height
          ? t.variant.config.height
          : null
    );
    const firstW = customWVals[0];
    const firstH = customHVals[0];
    const allSameW = customWVals.every((w) => w === firstW);
    const allSameH = customHVals.every((h) => h === firstH);
    const hasAnyCustom =
      customWVals.some((w) => w != null) || customHVals.some((h) => h != null);
    return {
      customWidthValue: allSameW && firstW != null ? String(firstW) : '',
      customHeightValue: allSameH && firstH != null ? String(firstH) : '',
      hasAnyCustom,
      isMixedWidth: !allSameW,
      isMixedHeight: !allSameH,
    };
  }, [selectedPendingTasks]);

  const applyCustomResizeToConfig = useCallback(
    (
      cfg: BatchVariantConfig,
      src: BatchSourceItem,
      nextCustomW: number | null,
      nextCustomH: number | null
    ): BatchVariantConfig => {
      const baseW = Math.max(2, src.meta.width || 300);
      const baseH = Math.max(2, src.meta.height || 300);
      if (nextCustomW == null && nextCustomH == null) {
        return {
          ...cfg,
          customWidth: null,
          customHeight: null,
          width: baseW,
          height: baseH,
        };
      }
      if (nextCustomW != null && nextCustomH != null) {
        return {
          ...cfg,
          customWidth: nextCustomW,
          customHeight: nextCustomH,
          width: nextCustomW,
          height: nextCustomH,
        };
      }
      if (nextCustomW != null) {
        const scaledH = Math.max(2, Math.round((nextCustomW * baseH) / baseW));
        return {
          ...cfg,
          customWidth: nextCustomW,
          customHeight: null,
          width: nextCustomW,
          height: scaledH,
        };
      }
      const scaledW = Math.max(2, Math.round((nextCustomH! * baseW) / baseH));
      return {
        ...cfg,
        customWidth: null,
        customHeight: nextCustomH,
        width: scaledW,
        height: nextCustomH!,
      };
    },
    []
  );

  // File Import Handler (High-concurrency parallel probing + progressive streaming)
  const handleImportFiles = useCallback(
    async (rawFiles: FileList | File[]) => {
      const filesArr = Array.from(rawFiles || []);
      if (!filesArr.length) return;

      setIsProbing(true);
      setProbeProgress({ done: 0, total: filesArr.length });
      setBannerNotice(null);

      try {
        const total = filesArr.length;
        const resultsBySlot: Array<
          Awaited<ReturnType<typeof probeBatchSourceFile>> | undefined
        > = new Array(total);
        const skippedReasons: string[] = [];
        let nextIndex = 0;
        let flushedCursor = 0;
        let completedCount = 0;
        let lastUiTick = typeof performance !== 'undefined' ? performance.now() : Date.now();
        let autoSelectedFirst = selectedIds.size > 0;

        const flushContiguous = (force: boolean) => {
          const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
          if (!force && now - lastUiTick < 75 && completedCount < total) {
            return;
          }
          lastUiTick = now;

          const readyItems: BatchSourceItem[] = [];
          while (flushedCursor < total && resultsBySlot[flushedCursor]) {
            const res = resultsBySlot[flushedCursor]!;
            const fileObj = filesArr[flushedCursor];
            flushedCursor++;
            if (res.ok === true) {
              readyItems.push(res.item);
            } else {
              skippedReasons.push(`${fileObj.name}: ${isAr ? res.reasonAr : res.reason}`);
            }
          }

          setProbeProgress({ done: completedCount, total });

          if (readyItems.length > 0) {
            setSources((prev) => {
              const baseIdx = prev.length;
              const appended = readyItems.map((item, offset) => ({
                ...item,
                index: baseIdx + offset + 1,
              }));
              return [...prev, ...appended];
            });
            if (!autoSelectedFirst && readyItems[0]?.variants[0]) {
              autoSelectedFirst = true;
              const firstVarId = readyItems[0].variants[0].id;
              setSelectedIds((prev) => {
                if (prev.size > 0) return prev;
                const next = new Set(prev);
                next.add(firstVarId);
                return next;
              });
            }
          }
        };

        const workerCount = Math.min(20, Math.max(1, total));
        const runWorker = async () => {
          let step = 0;
          while (true) {
            const idx = nextIndex++;
            if (idx >= total) break;
            const f = filesArr[idx];
            try {
              resultsBySlot[idx] = await probeBatchSourceFile(f, idx + 1);
            } catch (err: any) {
              resultsBySlot[idx] = {
                ok: false,
                fileName: f.name,
                reason: err?.message || 'Failed to inspect file.',
                reasonAr: err?.message || 'تعذر قراءة الملف وتحديد صيغته.',
              };
            }
            completedCount++;
            step++;
            flushContiguous(false);
            // Yield periodically on very large batches so UI counter renders smoothly
            if (step % 6 === 0) {
              await new Promise<void>((resolve) => setTimeout(resolve, 0));
            }
          }
        };

        await Promise.all(Array.from({ length: workerCount }, () => runWorker()));
        flushContiguous(true);

        if (skippedReasons.length > 0) {
          const acceptedCount = total - skippedReasons.length;
          setBannerNotice({
            type: acceptedCount > 0 ? 'warn' : 'error',
            text:
              skippedReasons.slice(0, 3).join(' · ') +
              (skippedReasons.length > 3 ? ` (+${skippedReasons.length - 3})` : ''),
          });
        }
      } finally {
        setIsProbing(false);
        setProbeProgress(null);
      }
    },
    [isAr, selectedIds.size]
  );

  // Select all pending toggle
  const allPendingIds = useMemo(
    () => allVariants.filter((v) => v.status === 'pending').map((v) => v.id),
    [allVariants]
  );

  const isAllPendingSelected =
    allPendingIds.length > 0 && allPendingIds.every((id) => selectedIds.has(id));

  const toggleSelectAllPending = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (isAllPendingSelected) {
        allPendingIds.forEach((id) => next.delete(id));
      } else {
        allPendingIds.forEach((id) => next.add(id));
      }
      return next;
    });
  };

  const toggleVariantSelection = (variantId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(variantId)) next.delete(variantId);
      else next.add(variantId);
      return next;
    });
  };

  // Clone variant (for creating multiple plans of the same format!)
  const handleCloneVariant = useCallback((variant: BatchOutputVariant) => {
    setSources((prev) =>
      prev.map((src) => {
        if (src.id !== variant.sourceId) return src;
        const sameFmtCount = src.variants.filter(
          (v) => v.config.targetFormat === variant.config.targetFormat
        ).length;
        const nextIdx = Math.max(
          sameFmtCount + 1,
          ...src.variants
            .filter((v) => v.config.targetFormat === variant.config.targetFormat)
            .map((v) => v.variantIndex + 1)
        );
        const clonedId = `var_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        const cloned: BatchOutputVariant = {
          id: clonedId,
          sourceId: src.id,
          variantIndex: nextIdx,
          outputFileName: buildVariantOutputFileName(
            src.fileName,
            variant.config.targetFormat,
            nextIdx,
            src.meta.format
          ),
          config: { ...variant.config },
          status: 'pending',
          progressPct: 0,
          createdAt: Date.now(),
        };
        setSelectedIds((sel) => new Set([clonedId]));
        return {
          ...src,
          variants: [...src.variants, cloned],
        };
      })
    );
  }, []);

  // Delete single variant
  const handleDeleteVariant = useCallback((sourceId: string, variantId: string) => {
    setSources((prev) =>
      prev.map((src) => {
        if (src.id !== sourceId) return src;
        const target = src.variants.find((v) => v.id === variantId);
        if (target?.result?.url) {
          try {
            URL.revokeObjectURL(target.result.url);
          } catch {}
        }
        return {
          ...src,
          variants: src.variants.filter((v) => v.id !== variantId),
        };
      })
    );
    setSelectedIds((prev) => {
      const next = new Set(prev);
      next.delete(variantId);
      return next;
    });
  }, []);

  // Remove whole source file
  const handleRemoveSource = useCallback((sourceId: string) => {
    const removedIds = new Set(
      (sourcesRef.current.find((s) => s.id === sourceId)?.variants || []).map((v) => v.id)
    );
    setSources((prev) => {
      const target = prev.find((s) => s.id === sourceId);
      if (target) {
        if (target.meta.thumbnailUrl) {
          try {
            URL.revokeObjectURL(target.meta.thumbnailUrl);
          } catch {}
        }
        target.variants.forEach((v) => {
          if (v.result?.url) {
            try {
              URL.revokeObjectURL(v.result.url);
            } catch {}
          }
        });
      }
      for (const k of Array.from(decodedCacheRef.current.keys())) {
        if (k === sourceId || k.startsWith(`${sourceId}_`)) {
          releaseDecodedSequence(decodedCacheRef.current.get(k));
          decodedCacheRef.current.delete(k);
        }
      }
      return prev
        .filter((s) => s.id !== sourceId)
        .map((s, idx) => ({ ...s, index: idx + 1 }));
    });
    if (removedIds.size > 0) {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        removedIds.forEach((id) => next.delete(id));
        return next;
      });
    }
  }, []);

  // Multi-select format toggle for selected sources
  const handleToggleOutputFormat = useCallback(
    (fmt: BatchOutputFormat) => {
      if (!selectedPendingTasks.length && !sources.length) return;
      const targetSourceIds = new Set(
        selectedPendingTasks.length
          ? selectedPendingTasks.map((t) => t.source.id)
          : sources.map((s) => s.id)
      );

      const isCurrentlyActive = selectedTargetFormats.includes(fmt);

      setSources((prev) =>
        prev.map((src) => {
          if (!targetSourceIds.has(src.id)) return src;
          const supported = getSupportedOutputFormats(src.meta.format);
          if (!supported.includes(fmt)) return src;

          if (isCurrentlyActive) {
            // Unchecking format ONLY removes editable pending variants of that format (keeps done/processing intact!)
            return {
              ...src,
              variants: src.variants.filter(
                (v) => !(v.config.targetFormat === fmt && v.status === 'pending')
              ),
            };
          } else {
            // Check if a pending variant already exists for this format
            const existingPending = src.variants.find(
              (v) => v.config.targetFormat === fmt && v.status === 'pending'
            );
            if (existingPending) {
              if (!selectedPendingTasks.length) {
                setSelectedIds((sel) => {
                  const nextSel = new Set(sel);
                  nextSel.add(existingPending.id);
                  return nextSel;
                });
              }
              return src;
            }

            const existingIndices = src.variants
              .filter((v) => v.config.targetFormat === fmt)
              .map((v) => v.variantIndex);
            const nextIdx = existingIndices.length ? Math.max(...existingIndices) + 1 : 1;
            const newId = `var_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
            const defaultForSrc = createDefaultVariantConfig(src.meta, fmt);
            let baseCfg: BatchVariantConfig = defaultForSrc;
            if (activeConfigSample) {
              baseCfg = {
                ...defaultForSrc,
                fpsMode: activeConfigSample.fpsMode,
                customFps:
                  activeConfigSample.fpsMode === 'custom'
                    ? activeConfigSample.customFps
                    : defaultForSrc.customFps,
                trimEnabled: activeConfigSample.trimEnabled,
                trimStartSec: activeConfigSample.trimStartSec,
                trimEndSec: activeConfigSample.trimEnabled
                  ? activeConfigSample.trimEndSec
                  : defaultForSrc.trimEndSec,
                mirrorMode: activeConfigSample.mirrorMode,
                backgroundColor: activeConfigSample.backgroundColor,
                quality: activeConfigSample.quality,
              };
              if (
                activeConfigSample.customWidth != null ||
                activeConfigSample.customHeight != null
              ) {
                baseCfg = applyCustomResizeToConfig(
                  baseCfg,
                  src,
                  activeConfigSample.customWidth ?? null,
                  activeConfigSample.customHeight ?? null
                );
              }
            }

            const added: BatchOutputVariant = {
              id: newId,
              sourceId: src.id,
              variantIndex: nextIdx,
              outputFileName: buildVariantOutputFileName(src.fileName, fmt, nextIdx, src.meta.format),
              config: baseCfg,
              status: 'pending',
              progressPct: 0,
              createdAt: Date.now(),
            };
            setSelectedIds((sel) => {
              const nextSel = new Set(sel);
              nextSel.add(newId);
              return nextSel;
            });
            return {
              ...src,
              variants: [...src.variants, added],
            };
          }
        })
      );
    },
    [selectedPendingTasks, sources, selectedTargetFormats, activeConfigSample, applyCustomResizeToConfig]
  );

  // Batch-update config property across all selected pending tasks
  const updateSelectedConfig = useCallback(
    (updater: (cfg: BatchVariantConfig, source: BatchSourceItem) => BatchVariantConfig) => {
      setSources((prev) =>
        prev.map((src) => ({
          ...src,
          variants: src.variants.map((v) => {
            if (!selectedIds.has(v.id) || v.status !== 'pending') return v;
            return {
              ...v,
              config: updater(v.config, src),
            };
          }),
        }))
      );
    },
    [selectedIds]
  );

  const handleResetSelectedConfig = () => {
    updateSelectedConfig((cfg, src) => createDefaultVariantConfig(src.meta, cfg.targetFormat));
  };

  // Clear Completed / Cancelled / Failed
  const handleClearCompleted = () => {
    const clearedIds = new Set<string>();
    setSources((prev) =>
      prev.map((src) => ({
        ...src,
        variants: src.variants.filter((v) => {
          if (v.status === 'done' || v.status === 'cancelled') {
            clearedIds.add(v.id);
            if (v.result?.url) {
              try {
                URL.revokeObjectURL(v.result.url);
              } catch {}
            }
            return false;
          }
          return true;
        }),
      }))
    );
    if (clearedIds.size > 0) {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        clearedIds.forEach((id) => next.delete(id));
        return next;
      });
    }
  };

  // Retry failed variant
  const handleRetryVariant = (sourceId: string, variantId: string) => {
    setSources((prev) =>
      prev.map((src) =>
        src.id !== sourceId
          ? src
          : {
              ...src,
              variants: src.variants.map((v) =>
                v.id === variantId
                  ? { ...v, status: 'pending', progressPct: 0, errorMessage: undefined }
                  : v
              ),
            }
      )
    );
  };

  // Confirm deduction for retained cancelled output
  const handleConfirmDeduction = (sourceId: string, variantId: string) => {
    if (!isPro && !attemptStatus.isUnlimited) {
      if (!attemptStatus.hasAccess || attemptStatus.remainingAttempts <= 0) {
        onRequirePro('batch_convert');
        return;
      }
      const res = onConsumeAttempt();
      const allowed = typeof res === 'boolean' ? res : res?.allowed !== false && res?.success !== false;
      if (!allowed) {
        onRequirePro('batch_convert');
        return;
      }
    }
    setSessionDeductedCount((c) => c + 1);
    setSources((prev) =>
      prev.map((src) =>
        src.id !== sourceId
          ? src
          : {
              ...src,
              variants: src.variants.map((v) =>
                v.id === variantId ? { ...v, status: 'done', quotaCharged: true } : v
              ),
            }
      )
    );
  };

  // Execute batch queue (captures ONLY pending tasks at start time so newly added tasks wait for next Start!)
  const handleStartBatch = async () => {
    if (runState !== 'idle') return;
    const snapshotIds = allVariants
      .filter((v) => v.status === 'pending')
      .map((v) => v.id);

    if (!snapshotIds.length) {
      setBannerNotice({
        type: 'info',
        text: isAr
          ? 'لا توجد مهام قيد الانتظار للبدء.'
          : 'No pending output tasks to convert.',
      });
      return;
    }

    // Gate check before starting if user is free with 0 remaining attempts or PRO-locked
    if (!isPro && !attemptStatus.isUnlimited && (!attemptStatus.hasAccess || attemptStatus.remainingAttempts <= 0)) {
      onRequirePro('batch_convert');
      return;
    }

    const yieldToBrowserPaint = () => new Promise<void>((r) => setTimeout(r, 0));

    pausedRef.current = false;
    cancelledRef.current = false;
    setRunState('running');
    setBannerNotice(null);

    for (let taskPos = 0; taskPos < snapshotIds.length; taskPos++) {
      const targetVarId = snapshotIds[taskPos];
      if (cancelledRef.current) break;

      // Pause barrier
      if (pausedRef.current) {
        setRunState('paused');
        await new Promise<void>((resolve) => {
          resumeResolverRef.current = resolve;
        });
        resumeResolverRef.current = null;
        if (cancelledRef.current) break;
        setRunState('running');
      }

      // Check remaining quota right before converting this variant
      const curAttemptStatus = attemptStatusRef.current;
      if (!isPro && !curAttemptStatus.isUnlimited && !curAttemptStatus.hasAccess) {
        onRequirePro('batch_convert');
        break;
      }

      // Locate latest variant & source snapshot synchronously via ref
      let currentSrc: BatchSourceItem | undefined;
      let currentVar: BatchOutputVariant | undefined;
      for (const s of sourcesRef.current) {
        const found = s.variants.find((v) => v.id === targetVarId);
        if (found) {
          currentSrc = s;
          currentVar = found;
          break;
        }
      }

      if (!currentSrc || !currentVar || currentVar.status !== 'pending') continue;

      // Mark Processing
      setSources((prev) =>
        prev.map((s) => ({
          ...s,
          variants: s.variants.map((v) =>
            v.id === targetVarId ? { ...v, status: 'processing', progressPct: 5 } : v
          ),
        }))
      );
      await yieldToBrowserPaint();
      if (cancelledRef.current) break;

      try {
        const cacheKey = `${currentSrc.id}_${currentVar.config.alphaLayout}_${currentVar.config.dualContentWidth}x${currentVar.config.dualContentHeight}`;
        const cachedSeq = decodedCacheRef.current.get(cacheKey) || null;

        let lastPctEmitAt = 0;
        let lastPctVal = 5;
        const { result, decoded } = await executeBatchVariant(
          currentSrc,
          currentVar,
          cachedSeq,
          (pct) => {
            const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
            if (pct < 100 && now - lastPctEmitAt < 95 && pct - lastPctVal < 10) {
              return;
            }
            lastPctEmitAt = now;
            lastPctVal = pct;
            setSources((prev) =>
              prev.map((s) => ({
                ...s,
                variants: s.variants.map((v) =>
                  v.id === targetVarId ? { ...v, progressPct: pct } : v
                ),
              }))
            );
          }
        );

        const hasMoreFromSameCache = snapshotIds.slice(taskPos + 1).some((laterId) => {
          for (const s of sourcesRef.current) {
            if (s.id !== currentSrc!.id) continue;
            const laterVar = s.variants.find((v) => v.id === laterId);
            if (laterVar && laterVar.status === 'pending') {
              const laterKey = `${s.id}_${laterVar.config.alphaLayout}_${laterVar.config.dualContentWidth}x${laterVar.config.dualContentHeight}`;
              if (laterKey === cacheKey) return true;
            }
          }
          return false;
        });
        if (hasMoreFromSameCache || decodedCacheRef.current.size < 2) {
          storeDecodedCacheEntry(cacheKey, decoded);
        } else {
          releaseDecodedSequence(decoded);
        }

        const deselectFinished = () => {
          setSelectedIds((prev) => {
            if (!prev.has(targetVarId)) return prev;
            const next = new Set(prev);
            next.delete(targetVarId);
            return next;
          });
        };

        // If user clicked Cancel while output was finalizing, preserve output as confirm_deduction!
        if (cancelledRef.current) {
          setSources((prev) =>
            prev.map((s) => ({
              ...s,
              variants: s.variants.map((v) =>
                v.id === targetVarId
                  ? {
                      ...v,
                      status: 'confirm_deduction',
                      progressPct: 100,
                      result,
                    }
                  : v
              ),
            }))
          );
          deselectFinished();
          break;
        }

        // Charge 1 quota / attempt for successful output
        let quotaOk = true;
        if (!isPro && !attemptStatus.isUnlimited) {
          const cons = onConsumeAttempt();
          quotaOk =
            typeof cons === 'boolean'
              ? cons
              : cons?.allowed !== false && cons?.success !== false;
        }

        if (!quotaOk) {
          setSources((prev) =>
            prev.map((s) => ({
              ...s,
              variants: s.variants.map((v) =>
                v.id === targetVarId
                  ? {
                      ...v,
                      status: 'confirm_deduction',
                      progressPct: 100,
                      result,
                    }
                  : v
              ),
            }))
          );
          deselectFinished();
          onRequirePro('batch_convert');
          break;
        }

        setSessionDeductedCount((c) => c + 1);
        setSources((prev) =>
          prev.map((s) => ({
            ...s,
            variants: s.variants.map((v) =>
              v.id === targetVarId
                ? {
                    ...v,
                    status: 'done',
                    progressPct: 100,
                    result,
                    quotaCharged: true,
                  }
                : v
            ),
          }))
        );
        deselectFinished();
      } catch (err: any) {
        setSources((prev) =>
          prev.map((s) => ({
            ...s,
            variants: s.variants.map((v) =>
              v.id === targetVarId
                ? {
                    ...v,
                    status: cancelledRef.current ? 'cancelled' : 'failed',
                    progressPct: 0,
                    errorMessage: String(err?.message || 'Conversion failed'),
                  }
                : v
            ),
          }))
        );
        setSelectedIds((prev) => {
          if (!prev.has(targetVarId)) return prev;
          const next = new Set(prev);
          next.delete(targetVarId);
          return next;
        });
      }

      // Let the UI paint this completed card and handle user input before starting the next item
      await yieldToBrowserPaint();
    }

    pausedRef.current = false;
    cancelledRef.current = false;
    setRunState('idle');
  };

  const handlePauseBatch = () => {
    if (runState !== 'running') return;
    pausedRef.current = true;
    setRunState('paused');
  };

  const handleResumeBatch = () => {
    if (runState !== 'paused') return;
    pausedRef.current = false;
    setRunState('running');
    if (resumeResolverRef.current) {
      resumeResolverRef.current();
    }
  };

  const handleCancelBatch = () => {
    if (runState === 'idle') return;
    cancelledRef.current = true;
    pausedRef.current = false;
    if (resumeResolverRef.current) {
      resumeResolverRef.current();
    }
    setRunState('idle');
  };

  // Single Download & Batch ZIP Download (never consume quota on download!)
  const handleDownloadVariant = (variant: BatchOutputVariant) => {
    if (!variant.result?.blob) return;
    const a = document.createElement('a');
    a.href = variant.result.url;
    a.download = variant.result.fileName || variant.outputFileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const handleDownloadAllZip = async () => {
    const doneVariants = allVariants.filter((v) => v.status === 'done' && v.result?.blob);
    if (!doneVariants.length) return;
    const { blob, fileName } = await packageBatchResultsAsZip(doneVariants);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  // Filtered Sources for Status Filter dropdown
  const filteredSources = useMemo(() => {
    if (statusFilter === 'all') return sources;
    return sources
      .map((s) => ({
        ...s,
        variants: s.variants.filter((v) => v.status === statusFilter),
      }))
      .filter((s) => s.variants.length > 0);
  }, [sources, statusFilter]);

  const activeComparisonSource = comparisonTarget
    ? sources.find((s) => s.id === comparisonTarget.sourceId) || null
    : null;

  const formatLabelStatus = (v: BatchOutputVariant) => {
    switch (v.status) {
      case 'pending':
        return isAr ? 'قيد الانتظار' : 'Pending';
      case 'processing':
        return `${v.progressPct}%`;
      case 'done':
        return `${isAr ? 'مكتمل' : 'Done'} · ${formatBytesCompact(v.result?.sizeBytes || 0)}`;
      case 'failed':
        return isAr ? 'فشل' : 'Failed';
      case 'cancelled':
        return isAr ? 'ملغي' : 'Cancelled';
      case 'confirm_deduction':
        return isAr ? 'تأكيد الخصم' : 'Confirm Deduction';
    }
  };

  return (
    <div
      className="h-full w-full flex flex-col lg:flex-row bg-[#0c0d11] text-zinc-100 overflow-hidden"
      dir={isAr ? 'rtl' : 'ltr'}
    >
      {/* Hidden File & Folder Inputs */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept=".svga,.pag,.vap,.yyeva,.mp4,.mov,.webm,.json,.lottie,.gif,.webp,.apng,.zip"
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) handleImportFiles(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={folderInputRef}
        type="file"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) handleImportFiles(e.target.files);
          e.target.value = '';
        }}
      />

      {/* LEFT / MAIN QUEUE WORKSPACE */}
      <div className="flex-1 min-w-0 flex flex-col p-4 md:p-5 gap-3.5 overflow-hidden">
        {/* Top Bar: Back + Title + 4 Counters */}
        <div className="flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBack}
              className="w-8 h-8 rounded-lg border border-[#242530] bg-[#14151c] hover:bg-[#1c1e28] flex items-center justify-center text-zinc-300 hover:text-white transition cursor-pointer"
              title={isAr ? 'عودة' : 'Back'}
            >
              {isAr ? <ArrowRight className="w-4 h-4" /> : <ArrowLeft className="w-4 h-4" />}
            </button>
            <h1
              className="!text-[18px] !font-bold !m-0 !p-0 !bg-none !text-zinc-100 tracking-tight"
              style={{ WebkitTextFillColor: '#f4f4f5' }}
            >
              {isAr ? 'التحويل الجماعي' : 'Batch Convert'}
            </h1>
          </div>

          {/* 4 Right Stat Columns matching screenshot */}
          <div className="flex items-center gap-5 md:gap-7 text-center">
            <div>
              <div className="text-[15px] font-bold tabular-nums text-zinc-100">
                {stats.filesCount}
              </div>
              <div className="text-[11px] text-zinc-400">{isAr ? 'ملفات' : 'Files'}</div>
            </div>
            <div>
              <div className="text-[15px] font-bold tabular-nums text-zinc-100">
                {stats.outputsCount}
              </div>
              <div className="text-[11px] text-zinc-400">{isAr ? 'مخرجات' : 'Outputs'}</div>
            </div>
            <div>
              <div className="text-[15px] font-bold tabular-nums text-emerald-400">
                {stats.doneCount}
              </div>
              <div className="text-[11px] text-zinc-400">{isAr ? 'مكتمل' : 'Done'}</div>
            </div>
            <div>
              <div className="text-[15px] font-bold tabular-nums text-rose-400">
                {stats.failedCount}
              </div>
              <div className="text-[11px] text-zinc-400">{isAr ? 'فشل' : 'Failed'}</div>
            </div>
          </div>
        </div>

        {/* Dropzone Bar */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            if (e.dataTransfer.files?.length) handleImportFiles(e.dataTransfer.files);
          }}
          className={`shrink-0 rounded-xl border px-4 py-3 flex flex-wrap items-center justify-between gap-3 transition ${
            isDragging
              ? 'border-sky-500 bg-sky-500/10'
              : 'border-[#242530] bg-[#13141a] hover:border-[#323444]'
          }`}
        >
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="w-9 h-9 rounded-full bg-[#1d1e28] border border-[#2d2e3d] flex items-center justify-center text-zinc-300 hover:text-white cursor-pointer shrink-0"
          >
            <CloudUpload className="w-4 h-4" />
          </button>

          <div className="flex-1 min-w-[200px] text-center">
            <div className="text-[13px] font-semibold text-zinc-100">
              {isProbing
                ? isAr
                  ? `جاري فحص الملفات وتحديد الصيغ بسرعة فائقة... ${probeProgress ? `(${probeProgress.done} / ${probeProgress.total})` : ''}`
                  : `Fast probing files & detecting formats... ${probeProgress ? `(${probeProgress.done} / ${probeProgress.total})` : ''}`
                : sources.length > 0
                  ? isAr
                    ? 'إضافة المزيد من الملفات المتحركة أو تسلسل صور ZIP'
                    : 'Continue adding motion files or PNG sequence ZIP'
                  : isAr
                    ? 'اسحب الملفات هنا أو استورد مجلداً كاملاً'
                    : 'Drop motion files, animations, videos, or sequence ZIPs here'}
            </div>
            {isProbing && probeProgress && probeProgress.total > 0 ? (
              <div className="mt-1.5 mx-auto max-w-xs h-1.5 rounded-full bg-zinc-800 overflow-hidden">
                <div
                  className="h-full bg-sky-400 transition-all duration-100"
                  style={{
                    width: `${Math.min(100, Math.round((probeProgress.done / probeProgress.total) * 100))}%`,
                  }}
                />
              </div>
            ) : (
              <div className="text-[11px] text-zinc-400 mt-0.5">
                {isAr
                  ? 'يدعم رفع أي حجم للملفات بدون قيود · يدعم SVGA 2.0 القياسية الرسمية وكل الصيغ'
                  : 'Unlimited file sizes supported · Includes official SVGA 2.0 & Keep Original export'}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#2f313e] bg-[#1c1d26] hover:bg-[#252734] px-3 py-1.5 text-xs font-semibold text-zinc-100 transition cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>{isAr ? 'اختيار ملفات' : 'Select Files'}</span>
            </button>
            <button
              type="button"
              onClick={() => folderInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#2f313e] bg-[#1c1d26] hover:bg-[#252734] px-3 py-1.5 text-xs font-semibold text-zinc-100 transition cursor-pointer"
            >
              <FolderOpen className="w-3.5 h-3.5" />
              <span>{isAr ? 'اختيار مجلد' : 'Select Folder'}</span>
            </button>
          </div>
        </div>

        {/* Warning / Rejection Notice Banner */}
        {bannerNotice && (
          <div
            className={`shrink-0 flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs ${
              bannerNotice.type === 'error'
                ? 'border-rose-500/40 bg-rose-950/30 text-rose-200'
                : bannerNotice.type === 'warn'
                  ? 'border-amber-500/40 bg-amber-950/30 text-amber-200'
                  : 'border-sky-500/40 bg-sky-950/30 text-sky-200'
            }`}
          >
            <span className="truncate">{bannerNotice.text}</span>
            <button
              type="button"
              onClick={() => setBannerNotice(null)}
              className="text-current opacity-70 hover:opacity-100 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Thin Progress Bar */}
        <div className="shrink-0 space-y-1">
          <div className="h-1 w-full rounded-full bg-[#1e2029] overflow-hidden">
            <div
              className="h-full bg-sky-400 transition-all duration-300"
              style={{ width: `${stats.progressPct}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-[11px] text-zinc-400 tabular-nums">
            <span>{stats.progressPct}%</span>
            <span>
              {stats.doneCount} / {stats.outputsCount} {isAr ? 'مكتمل' : 'completed'}
            </span>
          </div>
        </div>

        {/* Selection & Queue Control Bar */}
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleSelectAllPending}
              disabled={!allPendingIds.length}
              className="inline-flex items-center gap-2 rounded-lg border border-[#2a2b36] bg-[#171820] hover:bg-[#1e202b] disabled:opacity-40 px-3 py-1.5 text-xs font-medium text-zinc-200 cursor-pointer"
            >
              <span
                className={`w-3.5 h-3.5 rounded border flex items-center justify-center ${
                  isAllPendingSelected
                    ? 'border-sky-400 bg-sky-500 text-black'
                    : 'border-zinc-500 bg-transparent'
                }`}
              >
                {isAllPendingSelected && <Check className="w-2.5 h-2.5 stroke-[3]" />}
              </span>
              <span>{isAr ? 'تحديد كل قيد الانتظار' : 'Select all pending'}</span>
            </button>

            <span className="rounded-lg border border-[#262732] bg-[#14151c] px-3 py-1.5 text-xs text-zinc-300 tabular-nums">
              {isAr ? `محدد ${selectedPendingTasks.length} عنصر` : `Selected ${selectedPendingTasks.length}`}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handlePauseBatch}
              disabled={runState !== 'running'}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#2a2b36] bg-[#16171e] hover:bg-[#1f202a] disabled:opacity-40 px-2.5 py-1.5 text-xs text-zinc-200 cursor-pointer"
            >
              <Pause className="w-3 h-3" />
              <span>{isAr ? 'إيقاف مؤقت' : 'Pause'}</span>
            </button>
            <button
              type="button"
              onClick={handleResumeBatch}
              disabled={runState !== 'paused'}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#2a2b36] bg-[#16171e] hover:bg-[#1f202a] disabled:opacity-40 px-2.5 py-1.5 text-xs text-zinc-200 cursor-pointer"
            >
              <Play className="w-3 h-3" />
              <span>{isAr ? 'استئناف' : 'Resume'}</span>
            </button>
            <button
              type="button"
              onClick={handleCancelBatch}
              disabled={runState === 'idle'}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/35 bg-rose-950/25 hover:bg-rose-950/45 disabled:opacity-40 px-2.5 py-1.5 text-xs text-rose-300 cursor-pointer"
            >
              <X className="w-3 h-3" />
              <span>{isAr ? 'إلغاء' : 'Cancel'}</span>
            </button>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as StatusFilterValue)}
              className="w-auto min-w-[115px] rounded-lg border border-[#2a2b36] bg-[#16171e] px-2.5 py-1.5 text-xs text-zinc-200 focus:outline-none focus:border-sky-500"
            >
              <option value="all">{isAr ? 'جميع الحالات' : 'All Statuses'}</option>
              <option value="pending">{isAr ? 'قيد الانتظار' : 'Pending'}</option>
              <option value="processing">{isAr ? 'قيد التحويل' : 'Processing'}</option>
              <option value="done">{isAr ? 'مكتمل' : 'Done'}</option>
              <option value="failed">{isAr ? 'فشل' : 'Failed'}</option>
              <option value="cancelled">{isAr ? 'ملغي' : 'Cancelled'}</option>
              <option value="confirm_deduction">{isAr ? 'تأكيد الخصم' : 'Confirm Deduction'}</option>
            </select>

            <button
              type="button"
              onClick={handleClearCompleted}
              disabled={!allVariants.some((v) => v.status === 'done' || v.status === 'cancelled')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#2a2b36] bg-[#16171e] hover:bg-[#1f202a] disabled:opacity-40 px-2.5 py-1.5 text-xs text-zinc-300 cursor-pointer"
            >
              <Trash2 className="w-3 h-3" />
              <span>{isAr ? 'مسح المكتمل' : 'Clear Completed'}</span>
            </button>
          </div>
        </div>

        {/* File & Grouped Output Variant Cards */}
        <div className="flex-1 min-h-0 overflow-y-auto space-y-3 pe-1">
          {filteredSources.length === 0 ? (
            <div className="h-full min-h-[240px] flex flex-col items-center justify-center text-center rounded-xl border border-dashed border-[#242530] bg-[#111218] p-8 text-zinc-400">
              <FileArchive className="w-10 h-10 mb-3 opacity-45" />
              <div className="text-sm font-semibold text-zinc-200">
                {sources.length === 0
                  ? isAr
                    ? 'قائمة التحويل فارغة'
                    : 'Batch Queue is Empty'
                  : isAr
                    ? 'لا توجد نتائج تطابق عامل التصفية'
                    : 'No outputs match this status filter'}
              </div>
              <p className="text-xs text-zinc-500 mt-1 max-w-md">
                {isAr
                  ? 'يدعم SVGA و Lottie JSON و DotLottie و PAG و WebP و GIF و APNG و متسلسلة PNG ZIP و MP4 / MOV / WebM / VAP / YYEVA.'
                  : 'Supports SVGA, Lottie JSON, DotLottie, PAG, WebP, GIF, APNG, PNG Sequence ZIP, MP4, MOV, WebM, VAP, and YYEVA.'}
              </p>
            </div>
          ) : (
            filteredSources.map((src) => {
              const srcPendingIds = src.variants
                .filter((v) => v.status === 'pending')
                .map((v) => v.id);
              const allSrcSelected =
                srcPendingIds.length > 0 && srcPendingIds.every((id) => selectedIds.has(id));

              // Group variants by targetFormat in appearance order to replicate screenshot nesting!
              const formatGroups: Array<{
                format: BatchOutputFormat;
                variants: BatchOutputVariant[];
              }> = [];
              for (const v of src.variants) {
                let grp = formatGroups.find((g) => g.format === v.config.targetFormat);
                if (!grp) {
                  grp = { format: v.config.targetFormat, variants: [] };
                  formatGroups.push(grp);
                }
                grp.variants.push(v);
              }

              return (
                <div
                  key={src.id}
                  className="rounded-xl border border-[#242530] bg-[#13141b] p-3.5 space-y-3"
                >
                  {/* Source File Header Row */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <button
                        type="button"
                        disabled={!srcPendingIds.length}
                        onClick={() => {
                          setSelectedIds((prev) => {
                            const next = new Set(prev);
                            if (allSrcSelected) srcPendingIds.forEach((id) => next.delete(id));
                            else srcPendingIds.forEach((id) => next.add(id));
                            return next;
                          });
                        }}
                        className="w-4 h-4 rounded border border-zinc-600 flex items-center justify-center disabled:opacity-40 cursor-pointer shrink-0"
                      >
                        {allSrcSelected && <Check className="w-3 h-3 text-sky-400 stroke-[3]" />}
                      </button>

                      <span className="text-xs font-mono text-zinc-500 tabular-nums w-5 shrink-0">
                        {String(src.index).padStart(2, '0')}
                      </span>

                      {/* Thumbnail badge matching dark square + corner play dot */}
                      <div className="relative w-11 h-11 rounded-lg border border-[#282936] bg-[#1b1c24] flex items-center justify-center shrink-0 overflow-hidden">
                        {src.meta.thumbnailUrl ? (
                          <img
                            src={src.meta.thumbnailUrl}
                            alt={src.fileName}
                            className="w-full h-full object-contain opacity-90"
                          />
                        ) : (
                          <span className="text-[10px] font-bold text-zinc-300">
                            {src.meta.format.toUpperCase()}
                          </span>
                        )}
                        <span className="absolute bottom-1 end-1 w-3.5 h-3.5 rounded-full bg-black/75 flex items-center justify-center">
                          <Play className="w-2 h-2 fill-zinc-200 text-zinc-200" />
                        </span>
                      </div>

                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span dir="ltr" className="text-[13px] font-semibold text-zinc-100 truncate text-start">
                            {src.fileName}
                          </span>
                          {src.meta.correctedFromExtension && (
                            <span
                              className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30"
                              title={
                                isAr
                                  ? `تم تصحيح الصيغة تلقائياً حسب المحتوى من ${src.meta.correctedFromExtension}`
                                  : `Format detected from content (overriding .${src.meta.correctedFromExtension})`
                              }
                            >
                              {isAr ? 'مصحّح' : `Detected ${src.meta.format.toUpperCase()}`}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-zinc-400 tabular-nums mt-0.5">
                          {src.meta.format.toUpperCase()} · {src.meta.width} × {src.meta.height} ·{' '}
                          {src.meta.durationSec.toFixed(2)} s · {src.meta.fps} FPS ·{' '}
                          {formatBytesCompact(src.meta.sizeBytes)}
                          {src.meta.hasAudio ? ' · Audio' : ''}
                        </div>
                        <div className="text-[11px] text-zinc-500 mt-0.5">
                          {src.variants.length} {isAr ? 'مخرجات' : 'outputs'}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleRemoveSource(src.id)}
                      className="p-1 rounded-md text-zinc-500 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                      title={isAr ? 'إزالة الملف' : 'Remove source file'}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Nested Same-Format Variant Groups */}
                  <div className="space-y-2">
                    {formatGroups.map((group) => {
                      const fmtInfo = BATCH_FORMAT_INFO_MAP[group.format];
                      const hasSelectedInGroup = group.variants.some((v) =>
                        selectedIds.has(v.id)
                      );

                      return (
                        <div
                          key={group.format}
                          className={`rounded-xl border transition p-2.5 space-y-2 ${
                            hasSelectedInGroup
                              ? 'border-sky-500/35 bg-[#151a22]'
                              : 'border-[#22232f] bg-[#16171f]'
                          }`}
                        >
                          {group.variants.map((variant, vIdx) => {
                            const isSelected = selectedIds.has(variant.id);
                            const isNested = vIdx > 0;
                            const resolvedFmtKey = resolveEffectiveOutputFormat(
                              variant.config.targetFormat,
                              src.meta.format
                            );
                            const badgeDisplay =
                              variant.config.targetFormat === 'orig'
                                ? `${isAr ? 'الأصلية' : 'ORIG'} (${BATCH_FORMAT_INFO_MAP[resolvedFmtKey]?.label || resolvedFmtKey.toUpperCase()}) ${String(variant.variantIndex).padStart(2, '0')}`
                                : `${fmtInfo.label} ${String(variant.variantIndex).padStart(2, '0')}`;
                            const badgeText = badgeDisplay;

                            return (
                              <div
                                key={variant.id}
                                className={`flex flex-wrap items-center justify-between gap-2 ${
                                  isNested
                                    ? 'ps-6 pt-2 border-t border-[#222430]/80'
                                    : ''
                                }`}
                              >
                                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                  <button
                                    type="button"
                                    disabled={variant.status !== 'pending'}
                                    onClick={() => toggleVariantSelection(variant.id)}
                                    className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-40 ${
                                      isSelected
                                        ? 'border-sky-400 bg-sky-500 text-black'
                                        : 'border-zinc-600 bg-transparent'
                                    }`}
                                  >
                                    {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                                  </button>

                                  <div className="min-w-0 flex-1">
                                    <div className="flex items-center gap-2 min-w-0">
                                      <span
                                        className="text-[11px] font-semibold px-2 py-0.5 rounded-md shrink-0"
                                        style={{
                                          color: fmtInfo.badgeColor,
                                          backgroundColor: fmtInfo.badgeBg,
                                        }}
                                      >
                                        {badgeText}
                                      </span>
                                      <span dir="ltr" className="text-xs font-medium text-zinc-200 truncate text-start">
                                        {variant.outputFileName}
                                      </span>
                                    </div>
                                    <div className="text-[11px] text-zinc-400 mt-1 truncate">
                                      {variant.status === 'failed' && variant.errorMessage ? (
                                        <span className="text-rose-400">
                                          {variant.errorMessage}
                                        </span>
                                      ) : (
                                        formatVariantConfigSummary(
                                          variant.config,
                                          src.meta,
                                          isAr
                                        )
                                      )}
                                    </div>
                                  </div>
                                </div>

                                {/* Variant Status + Action Icons */}
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <span
                                    className={`text-[11px] font-medium px-1.5 tabular-nums ${
                                      variant.status === 'done'
                                        ? 'text-emerald-400'
                                        : variant.status === 'failed'
                                          ? 'text-rose-400'
                                          : variant.status === 'processing'
                                            ? 'text-sky-400'
                                            : variant.status === 'confirm_deduction'
                                              ? 'text-amber-400'
                                              : 'text-zinc-400'
                                    }`}
                                  >
                                    {formatLabelStatus(variant)}
                                  </span>

                                  {variant.status === 'confirm_deduction' && (
                                    <button
                                      type="button"
                                      onClick={() => handleConfirmDeduction(src.id, variant.id)}
                                      className="rounded-md bg-amber-500/20 border border-amber-500/50 px-2 py-1 text-[11px] font-semibold text-amber-300 hover:bg-amber-500/30 cursor-pointer"
                                    >
                                      {isAr ? 'تأكيد الخصم' : 'Confirm'}
                                    </button>
                                  )}

                                  {variant.status === 'done' && (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setComparisonTarget({
                                            sourceId: src.id,
                                            variantId: variant.id,
                                          })
                                        }
                                        className="w-7 h-7 rounded-lg border border-[#2b2d3b] bg-[#1c1d27] hover:border-sky-500/60 hover:text-sky-300 flex items-center justify-center text-zinc-300 cursor-pointer"
                                        title={isAr ? 'معاينة ومقارنة' : 'Compare & Preview'}
                                      >
                                        <Eye className="w-3.5 h-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleDownloadVariant(variant)}
                                        className="w-7 h-7 rounded-lg border border-[#2b2d3b] bg-[#1c1d27] hover:border-emerald-500/60 hover:text-emerald-300 flex items-center justify-center text-zinc-300 cursor-pointer"
                                        title={isAr ? 'تحميل النتيجة' : 'Download Result'}
                                      >
                                        <Download className="w-3.5 h-3.5" />
                                      </button>
                                    </>
                                  )}

                                  {variant.status === 'failed' && (
                                    <button
                                      type="button"
                                      onClick={() => handleRetryVariant(src.id, variant.id)}
                                      className="w-7 h-7 rounded-lg border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 flex items-center justify-center text-amber-300 cursor-pointer"
                                      title={isAr ? 'إعادة المحاولة' : 'Retry'}
                                    >
                                      <RotateCcw className="w-3.5 h-3.5" />
                                    </button>
                                  )}

                                  <button
                                    type="button"
                                    onClick={() => handleCloneVariant(variant)}
                                    className="w-7 h-7 rounded-lg border border-[#2b2d3b] bg-[#1b1c26] hover:border-zinc-500 hover:text-white flex items-center justify-center text-zinc-400 cursor-pointer"
                                    title={isAr ? 'نسخ الخطة' : 'Clone Variant'}
                                  >
                                    <Copy className="w-3.5 h-3.5" />
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => handleDeleteVariant(src.id, variant.id)}
                                    className="w-7 h-7 rounded-lg border border-[#2b2d3b] bg-[#1b1c26] hover:border-rose-500/50 hover:text-rose-400 flex items-center justify-center text-zinc-400 cursor-pointer"
                                    title={isAr ? 'حذف الخطة' : 'Delete Variant'}
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* RIGHT CONFIGURATION SIDEBAR */}
      <aside className="w-full lg:w-[325px] shrink-0 border-t lg:border-t-0 lg:border-s border-[#22232c] bg-[#111218] flex flex-col max-h-[45vh] lg:max-h-full">
        {/* Sidebar Header */}
        <div className="px-4 py-3.5 border-b border-[#1f202a] flex items-center justify-between">
          <div>
            <div className="flex items-center gap-1.5">
              <h2 className="text-[13px] font-bold text-zinc-100">
                {selectedPendingTasks.length > 1
                  ? isAr
                    ? 'إعداد جماعي'
                    : 'Batch Config'
                  : isAr
                    ? 'إعداد مفرد'
                    : 'Single Config'}
              </h2>
              <button
                type="button"
                onClick={() => setShowRestrictionsHelp((v) => !v)}
                className="text-zinc-400 hover:text-sky-400 cursor-pointer"
                title={isAr ? 'شرح قيود الإعداد' : 'Configuration restriction details'}
              >
                <HelpCircle className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="text-[11px] text-zinc-400 mt-0.5 tabular-nums">
              {isAr
                ? `تم تحديد ${selectedPendingTasks.length} عنصر`
                : `Selected ${selectedPendingTasks.length} items`}
            </div>
          </div>
        </div>

        {/* Restrictions Explanation Panel (when toggled) */}
        {showRestrictionsHelp && (
          <div className="mx-4 mt-3 rounded-lg border border-sky-500/30 bg-sky-950/25 p-2.5 text-[11px] text-sky-200 space-y-1">
            <div className="font-semibold">
              {isAr ? 'شرح قيود الإعداد المشتركة' : 'Configuration Restriction Notes'}
            </div>
            {capabilities.restrictions.length === 0 ? (
              <p className="text-sky-200/80">
                {isAr
                  ? 'جميع المعاملات الأساسية متاحة للتحديد الحالي. عند تحديد صيغ متعددة تختلف قيودها، تظهر فقط الخيارات المدعومة لجميع العناصر المحددة.'
                  : 'All parameters supported by your current selection are active. Mixed selections automatically intersect mutually supported options.'}
              </p>
            ) : (
              capabilities.restrictions.map((r) => (
                <p key={r.key} className="text-sky-200/85">
                  • {isAr ? r.reasonAr : r.reasonEn}
                </p>
              ))
            )}
          </div>
        )}

        {/* Scrollable Form Fields */}
        <div className="flex-1 overflow-y-auto px-4 py-3.5 space-y-3.5 text-xs">
          {/* Output Formats Multi-Select */}
          <div className="space-y-1.5" ref={formatDropdownRef}>
            <div className="flex items-center justify-between">
              <label className="font-medium text-zinc-300">
                {isAr ? 'صيغة الإخراج' : 'Output Format'}
              </label>
            </div>
            <div className="relative">
              <div
                onClick={() => setFormatMenuOpen((o) => !o)}
                className="min-h-[34px] rounded-lg border border-[#2d2f3c] bg-[#171820] px-2.5 py-1.5 flex items-center justify-between gap-2 cursor-pointer hover:border-[#3d4052]"
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  {selectedTargetFormats.length === 0 ? (
                    <span className="text-zinc-500">
                      {isAr ? 'اختر صيغ الإخراج...' : 'Select output formats...'}
                    </span>
                  ) : (
                    selectedTargetFormats.map((fmt) => (
                      <span
                        key={fmt}
                        className="inline-flex items-center gap-1 rounded-md bg-[#232532] border border-[#35384a] px-2 py-0.5 text-[11px] font-semibold text-zinc-100"
                      >
                        {BATCH_FORMAT_INFO_MAP[fmt]?.label}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleToggleOutputFormat(fmt);
                          }}
                          className="text-zinc-400 hover:text-white cursor-pointer"
                        >
                          <X className="w-2.5 h-2.5" />
                        </button>
                      </span>
                    ))
                  )}
                </div>
                <ChevronDown className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
              </div>

              {formatMenuOpen && (
                <div className="absolute z-30 mt-1.5 w-full rounded-xl border border-[#2f3240] bg-[#16171f] shadow-2xl p-2 space-y-1.5 max-h-72 overflow-y-auto">
                  <input
                    type="text"
                    value={formatSearch}
                    onChange={(e) => setFormatSearch(e.target.value)}
                    placeholder={isAr ? 'بحث عن صيغة...' : 'Filter formats...'}
                    className="w-full rounded-lg border border-[#2a2c38] bg-[#111218] px-2.5 py-1 text-xs text-zinc-200 focus:outline-none focus:border-sky-500"
                  />
                  {BATCH_OUTPUT_FORMATS.filter((f) =>
                    `${f.label} ${f.labelAr} ${f.key}`
                      .toLowerCase()
                      .includes(formatSearch.toLowerCase())
                  ).map((fmtOpt) => {
                    const isAllowed = commonFormats.includes(fmtOpt.key);
                    const isChecked = selectedTargetFormats.includes(fmtOpt.key);
                    return (
                      <button
                        key={fmtOpt.key}
                        type="button"
                        disabled={!isAllowed}
                        onClick={() => handleToggleOutputFormat(fmtOpt.key)}
                        className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition ${
                          !isAllowed
                            ? 'opacity-35 cursor-not-allowed text-zinc-500'
                            : isChecked
                              ? 'bg-sky-500/15 text-sky-300 font-semibold cursor-pointer'
                              : 'hover:bg-white/5 text-zinc-200 cursor-pointer'
                        }`}
                      >
                        <span>{isAr ? fmtOpt.labelAr : fmtOpt.label}</span>
                        {isChecked && <Check className="w-3.5 h-3.5 text-sky-400" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {!activeConfigSample ? (
            <div className="rounded-xl border border-dashed border-[#262834] bg-[#14151c] p-4 text-center text-zinc-400">
              {isAr
                ? 'حدد مخرجاً واحداً أو أكثر من القائمة لتعديل معاملاته.'
                : 'Select one or more pending outputs from the queue to edit parameters.'}
            </div>
          ) : (
            <>
              {/* Single Unified Resize Control */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-zinc-300">
                    {isAr ? 'تعديل المقاس' : 'Resize'}
                  </span>
                  {resizeDisplayState.hasAnyCustom ? (
                    <button
                      type="button"
                      onClick={() =>
                        updateSelectedConfig((cfg, src) =>
                          applyCustomResizeToConfig(cfg, src, null, null)
                        )
                      }
                      className="text-[11px] font-semibold text-sky-400 hover:text-sky-300 cursor-pointer"
                    >
                      {isAr ? 'إرجاع للأصلي' : 'Reset to Original'}
                    </button>
                  ) : (
                    <span className="text-[11px] font-semibold text-emerald-400/90">
                      {isAr ? 'المقاس الأصلي لكل ملف' : 'Original per file'}
                    </span>
                  )}
                </div>

                <div
                  className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-1.5"
                  dir="ltr"
                >
                  <input
                    type="number"
                    min={2}
                    max={4096}
                    value={resizeDisplayState.customWidthValue}
                    placeholder={
                      resizeDisplayState.isMixedWidth
                        ? isAr
                          ? 'مختلط'
                          : 'Mixed'
                        : isAr
                          ? 'العرض (الأصلي)'
                          : 'W (Original)'
                    }
                    onChange={(e) => {
                      const raw = e.target.value.trim();
                      const nextW =
                        raw === ''
                          ? null
                          : Math.max(2, Math.min(4096, Math.round(Number(raw) || 2)));
                      updateSelectedConfig((cfg, src) =>
                        applyCustomResizeToConfig(cfg, src, nextW, cfg.customHeight ?? null)
                      );
                    }}
                    className="min-w-0 w-full rounded-lg border border-[#2d2f3c] bg-[#171820] px-2 py-1.5 text-center text-xs text-zinc-100 placeholder:text-zinc-500 tabular-nums focus:outline-none focus:border-sky-500"
                  />
                  <span className="text-zinc-500 text-xs font-semibold px-0.5 select-none">×</span>
                  <input
                    type="number"
                    min={2}
                    max={4096}
                    value={resizeDisplayState.customHeightValue}
                    placeholder={
                      resizeDisplayState.isMixedHeight
                        ? isAr
                          ? 'مختلط'
                          : 'Mixed'
                        : isAr
                          ? 'الارتفاع (الأصلي)'
                          : 'H (Original)'
                    }
                    onChange={(e) => {
                      const raw = e.target.value.trim();
                      const nextH =
                        raw === ''
                          ? null
                          : Math.max(2, Math.min(4096, Math.round(Number(raw) || 2)));
                      updateSelectedConfig((cfg, src) =>
                        applyCustomResizeToConfig(cfg, src, cfg.customWidth ?? null, nextH)
                      );
                    }}
                    className="min-w-0 w-full rounded-lg border border-[#2d2f3c] bg-[#171820] px-2 py-1.5 text-center text-xs text-zinc-100 placeholder:text-zinc-500 tabular-nums focus:outline-none focus:border-sky-500"
                  />
                </div>

                <div className="text-[10.5px] leading-snug text-zinc-500">
                  {isAr
                    ? 'بدون تعديل يتم تصدير كل ملف بمقاسه الأساسي لأي صيغة؛ وعند التعديل يطبَّق على الكل.'
                    : 'Leave empty to export each file at its original size for any format; editing applies to all selected.'}
                </div>
              </div>

              {/* FPS */}
              <div className="grid grid-cols-12 items-center gap-2">
                <div className="col-span-4 text-zinc-300">
                  {isAr ? 'معدل الإطارات' : 'FPS'}
                </div>
                <div className="col-span-8 space-y-1.5">
                  <select
                    value={
                      activeConfigSample.fpsMode === 'original'
                        ? 'original'
                        : String(activeConfigSample.customFps)
                    }
                    onChange={(e) => {
                      const v = e.target.value;
                      if (v === 'original') {
                        updateSelectedConfig((cfg) => ({ ...cfg, fpsMode: 'original' }));
                      } else {
                        updateSelectedConfig((cfg) => ({
                          ...cfg,
                          fpsMode: 'custom',
                          customFps: Number(v) || 24,
                        }));
                      }
                    }}
                    className="!w-full !bg-[#171820] !border-[#2d2f3c] !rounded-lg !px-2.5 !py-1.5"
                  >
                    <option value="original">{isAr ? 'الاحتفاظ بالأصلي' : 'Keep Original'}</option>
                    <option value="12">12 FPS</option>
                    <option value="15">15 FPS</option>
                    <option value="20">20 FPS</option>
                    <option value="24">24 FPS</option>
                    <option value="25">25 FPS</option>
                    <option value="30">30 FPS</option>
                    <option value="45">45 FPS</option>
                    <option value="60">60 FPS</option>
                  </select>
                </div>
              </div>

              {/* Format Note Banner */}
              <div className="text-[11px] leading-relaxed text-zinc-400">
                {isAr
                  ? 'يتم إعادة أخذ العينات وفق معدل الإطارات المستهدف؛ صيغة GIF تدعم شفافية محدودة.'
                  : 'Re-encoding samples frames at target FPS and loops; GIF supports binary transparency.'}
              </div>

              {/* Trim Duration */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-zinc-300">{isAr ? 'قص المدة الزمنية' : 'Trim Duration'}</span>
                  <input
                    type="checkbox"
                    checked={activeConfigSample.trimEnabled}
                    disabled={!capabilities.trim}
                    onChange={(e) =>
                      updateSelectedConfig((cfg) => ({
                        ...cfg,
                        trimEnabled: e.target.checked,
                      }))
                    }
                    className="w-4 h-4 accent-sky-500 cursor-pointer"
                  />
                </div>
                {activeConfigSample.trimEnabled && (
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <span className="text-[10px] text-zinc-500 block mb-0.5">
                        {isAr ? 'من (ثانية)' : 'Start (s)'}
                      </span>
                      <input
                        type="number"
                        step={0.1}
                        min={0}
                        value={activeConfigSample.trimStartSec}
                        onChange={(e) => {
                          const v = Math.max(0, Number(e.target.value) || 0);
                          updateSelectedConfig((cfg) => ({ ...cfg, trimStartSec: v }));
                        }}
                        className="!w-full !bg-[#171820] !border-[#2d2f3c] !rounded-lg !px-2 !py-1 tabular-nums"
                      />
                    </div>
                    <div>
                      <span className="text-[10px] text-zinc-500 block mb-0.5">
                        {isAr ? 'إلى (ثانية)' : 'End (s)'}
                      </span>
                      <input
                        type="number"
                        step={0.1}
                        min={0.1}
                        value={activeConfigSample.trimEndSec}
                        onChange={(e) => {
                          const v = Math.max(0.1, Number(e.target.value) || 0.1);
                          updateSelectedConfig((cfg) => ({ ...cfg, trimEndSec: v }));
                        }}
                        className="!w-full !bg-[#171820] !border-[#2d2f3c] !rounded-lg !px-2 !py-1 tabular-nums"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Mirror Mode */}
              <div className="grid grid-cols-12 items-center gap-2">
                <div className="col-span-4 text-zinc-300">
                  {isAr ? 'عكس الاتجاه' : 'Mirror Mode'}
                </div>
                <div className="col-span-8">
                  <select
                    value={activeConfigSample.mirrorMode}
                    onChange={(e) =>
                      updateSelectedConfig((cfg) => ({
                        ...cfg,
                        mirrorMode: e.target.value as BatchMirrorMode,
                      }))
                    }
                    className="!w-full !bg-[#171820] !border-[#2d2f3c] !rounded-lg !px-2.5 !py-1.5"
                  >
                    <option value="none">{isAr ? 'بدون عكس' : 'No Mirror'}</option>
                    <option value="horizontal">{isAr ? 'عكس أفقي' : 'Mirror Horizontal'}</option>
                    <option value="vertical">{isAr ? 'عكس عمودي' : 'Mirror Vertical'}</option>
                  </select>
                </div>
              </div>

              {/* Dual-Channel Alpha Layout (when applicable) */}
              {capabilities.alphaLayout && (
                <div className="space-y-2 pt-1 border-t border-[#1e1f29]">
                  <div className="grid grid-cols-12 items-center gap-2">
                    <div className="col-span-4 text-zinc-300">
                      {isAr ? 'قناة الشفافية' : 'Alpha Layout'}
                    </div>
                    <div className="col-span-8">
                      <select
                        value={activeConfigSample.alphaLayout}
                        onChange={(e) => {
                          const nextLayout = e.target.value as BatchAlphaLayout;
                          updateSelectedConfig((cfg, src) => {
                            const rawW = src.meta.rawVideoWidth || src.meta.width;
                            const rawH = src.meta.rawVideoHeight || src.meta.height;
                            const plan = resolveDualChannelRects(
                              rawW,
                              rawH,
                              src.meta.format,
                              nextLayout,
                              src.meta.vapMeta,
                              src.meta.detectedLayout
                            );
                            const prevPlan = resolveDualChannelRects(
                              rawW,
                              rawH,
                              src.meta.format,
                              cfg.alphaLayout,
                              src.meta.vapMeta,
                              src.meta.detectedLayout,
                              cfg.dualContentWidth,
                              cfg.dualContentHeight
                            );
                            const hasCustomResize =
                              cfg.customWidth != null || cfg.customHeight != null;
                            const matchedPrevDims =
                              !hasCustomResize &&
                              cfg.width === prevPlan.outW &&
                              cfg.height === prevPlan.outH;
                            return {
                              ...cfg,
                              alphaLayout: nextLayout,
                              dualContentWidth: plan.outW,
                              dualContentHeight: plan.outH,
                              width: matchedPrevDims ? plan.outW : cfg.width,
                              height: matchedPrevDims ? plan.outH : cfg.height,
                            };
                          });
                        }}
                        className="!w-full !bg-[#171820] !border-[#2d2f3c] !rounded-lg !px-2.5 !py-1.5"
                      >
                        <option value="auto">{isAr ? 'تلقائي' : 'Auto Detect'}</option>
                        <option value="none">{isAr ? 'عادي بدون قناع' : 'Standard (No Split)'}</option>
                        <option value="alpha-right">{isAr ? 'ألفا يمين' : 'Alpha on Right'}</option>
                        <option value="alpha-left">{isAr ? 'ألفا يسار' : 'Alpha on Left'}</option>
                        <option value="alpha-top">{isAr ? 'ألفا أعلى' : 'Alpha on Top'}</option>
                        <option value="alpha-bottom">{isAr ? 'ألفا أسفل' : 'Alpha on Bottom'}</option>
                      </select>
                    </div>
                  </div>
                </div>
              )}

              {/* Background Color (when opaque MP4/MOV) */}
              {capabilities.backgroundColor && (
                <div className="grid grid-cols-12 items-center gap-2">
                  <div className="col-span-4 text-zinc-300">
                    {isAr ? 'لون الخلفية' : 'Background'}
                  </div>
                  <div className="col-span-8 flex items-center gap-2">
                    <input
                      type="color"
                      value={activeConfigSample.backgroundColor}
                      onChange={(e) =>
                        updateSelectedConfig((cfg) => ({
                          ...cfg,
                          backgroundColor: e.target.value,
                        }))
                      }
                      className="w-8 h-7 rounded border border-[#2d2f3c] bg-transparent cursor-pointer"
                    />
                    <input
                      type="text"
                      value={activeConfigSample.backgroundColor}
                      onChange={(e) =>
                        updateSelectedConfig((cfg) => ({
                          ...cfg,
                          backgroundColor: e.target.value,
                        }))
                      }
                      className="!w-full !bg-[#171820] !border-[#2d2f3c] !rounded-lg !px-2.5 !py-1 font-mono"
                    />
                  </div>
                </div>
              )}

              {/* Keep Audio */}
              {capabilities.keepAudio && (
                <div className="flex items-center justify-between">
                  <span className="text-zinc-300">{isAr ? 'الاحتفاظ بالصوت' : 'Keep Audio'}</span>
                  <input
                    type="checkbox"
                    checked={isKeepAudioChecked}
                    onChange={(e) =>
                      updateSelectedConfig((cfg, src) => ({
                        ...cfg,
                        keepAudio: e.target.checked && Boolean(src.meta.hasAudio),
                      }))
                    }
                    className="w-4 h-4 accent-sky-500 cursor-pointer"
                  />
                </div>
              )}

              {/* Compression Quality */}
              {capabilities.quality && (
                <div className="grid grid-cols-12 items-center gap-2">
                  <div className="col-span-4 text-zinc-300">
                    {isAr ? 'جودة الضغط' : 'Quality'}
                  </div>
                  <div className="col-span-8">
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={activeConfigSample.quality}
                      onChange={(e) => {
                        const q = Math.max(1, Math.min(100, Math.round(Number(e.target.value) || 85)));
                        updateSelectedConfig((cfg) => ({ ...cfg, quality: q }));
                      }}
                      className="!w-full !bg-[#171820] !border-[#2d2f3c] !rounded-lg !px-2.5 !py-1.5 tabular-nums"
                    />
                  </div>
                </div>
              )}

              {/* Reset Selected Config Button */}
              <button
                type="button"
                onClick={handleResetSelectedConfig}
                className="w-full rounded-lg border border-[#2a2c38] bg-[#181922] hover:bg-[#20222d] py-2 text-xs font-semibold text-zinc-200 transition cursor-pointer"
              >
                {isAr ? 'إعادة ضبط الإعدادات المحددة' : 'Reset Selected Config'}
              </button>
            </>
          )}
        </div>

        {/* Sticky Sidebar Bottom Footer: Quota + Start + Download All */}
        <div className="px-4 py-3.5 border-t border-[#1f202a] bg-[#111218] space-y-2.5">
          <div className="flex items-center justify-between text-[11px] text-zinc-400">
            <div className="flex items-center gap-1.5">
              <span>
                {isAr
                  ? `تم خصم ${sessionDeductedCount} مرة · المتبقي ${remainingQuotaDisplay}`
                  : `Deducted ${sessionDeductedCount} · Remaining ${remainingQuotaDisplay}`}
              </span>
              <button
                type="button"
                onClick={() => setShowQuotaHelp((v) => !v)}
                className="text-zinc-500 hover:text-zinc-200 cursor-pointer"
                title={isAr ? 'شرح حساب الرصيد' : 'Quota details'}
              >
                <HelpCircle className="w-3.5 h-3.5" />
              </button>
            </div>
            {(isPro || attemptStatus.isUnlimited) && (
              <span className="text-[10px] font-bold text-amber-300 bg-amber-500/15 border border-amber-500/35 px-1.5 py-0.5 rounded">
                PRO
              </span>
            )}
          </div>

          {showQuotaHelp && (
            <div className="rounded-lg border border-[#2a2c38] bg-[#171820] p-2 text-[11px] text-zinc-300">
              {isAr
                ? 'يُخصم رصيد واحد لكل مخرج ناجح. المخرجات الفاشلة والملغاة قبل التسوية وإعادة التحميل لا تستهلك رصيداً إضافياً.'
                : 'Each successful output variant consumes 1 attempt/quota. Failed items, cancelled runs, and re-downloads never consume extra quota.'}
            </div>
          )}

          <button
            type="button"
            disabled={stats.pendingCount === 0 || runState !== 'idle'}
            onClick={handleStartBatch}
            className="w-full rounded-lg border border-[#303344] bg-[#20222d] hover:bg-[#2a2d3c] disabled:opacity-40 py-2.5 text-xs font-bold text-white flex items-center justify-center gap-2 transition cursor-pointer"
          >
            {runState === 'running' ? (
              <>
                <Square className="w-3.5 h-3.5 fill-current animate-pulse" />
                <span>{isAr ? 'جاري التحويل...' : 'Converting...'}</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>{isAr ? 'بدء التحويل' : 'Start'}</span>
              </>
            )}
          </button>

          <button
            type="button"
            disabled={stats.doneCount === 0}
            onClick={handleDownloadAllZip}
            className="w-full rounded-lg border border-[#262834] bg-[#16171f] hover:bg-[#1e202b] disabled:opacity-40 py-2 text-xs font-semibold text-zinc-200 flex items-center justify-center gap-2 transition cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>
              {isAr ? 'تحميل الكل (ZIP)' : 'Download All'}
              {stats.doneCount > 0 ? ` (${stats.doneCount})` : ''}
            </span>
          </button>
        </div>
      </aside>

      {/* Result Comparison Modal */}
      <BatchComparisonModal
        open={Boolean(comparisonTarget && activeComparisonSource)}
        isAr={isAr}
        sourceItem={activeComparisonSource}
        initialRightVariantId={comparisonTarget?.variantId || null}
        onClose={() => setComparisonTarget(null)}
        onDownloadVariant={handleDownloadVariant}
        onCloneAndAdjust={(variant) => {
          handleCloneVariant(variant);
        }}
      />
    </div>
  );
};
