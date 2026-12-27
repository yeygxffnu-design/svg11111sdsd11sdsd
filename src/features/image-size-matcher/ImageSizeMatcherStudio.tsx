import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Columns2,
  CopyCheck,
  Download,
  Eye,
  FolderOpen,
  Image as ImageIcon,
  Lock,
  Maximize2,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Trash2,
  Unlock,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import {
  aspectRatioLabel,
  formatBytesShort,
  type ParsedImageMetadata,
} from './metadata';
import {
  computeContentHash,
  downloadResultsAsZip,
  inspectImageFile,
  processImageToMatchReference,
  type FitMode,
  type MatcherSettings,
  type OutputFormatMode,
  type ProcessedImageResult,
} from './imageProcessor';

export interface ImageSizeMatcherStudioProps {
  active?: boolean;
  isAr: boolean;
}

type ItemStatus = 'pending' | 'processing' | 'done' | 'failed';
type StatusFilter = 'all' | 'pending' | 'done' | 'failed';

interface BatchItem {
  id: string;
  file: File;
  relativePath: string;
  previewUrl: string;
  hash: string;
  sourceMeta: ParsedImageMetadata;
  status: ItemStatus;
  selected: boolean;
  result: ProcessedImageResult | null;
  error: string | null;
}

interface ReferenceAsset {
  file: File;
  previewUrl: string;
  metadata: ParsedImageMetadata;
}

const DEFAULT_SETTINGS: MatcherSettings = {
  fitMode: 'fit',
  softBlurBackdrop: false,
  outputFormatMode: 'match-ref',
  preserveAlpha: true,
  bgColor: '#000000',
  useRefCornerBg: true,
  quality: 92,
  lockFullRefMatch: true,
};

const INITIAL_RENDER_LIMIT = 60;
const RENDER_STEP = 60;

const COPY = {
  ar: {
    title: 'مطابقة المقاسات',
    subtitle: 'PRO IMAGE SIZE MATCHER',
    tagline: 'توحيد أبعاد وصيغ الصور بالجملة تطابقاً تاماً مع صورة مرجعية واحدة — محلياً بالكامل داخل المتصفح',
    lockedBadge: 'FULL REFERENCE MATCH · LOCKED',
    unlockedBadge: 'تخصيص يدوي · القفل غير مفعّل',
    relockBtn: 'إعادة القفل للمرجع',
    clearAll: 'مسح الكل',
    langSwitch: 'EN',
    refTitle: 'الصورة المرجعية الثابتة',
    refSubtitle: 'لا تُعدَّل أبداً — جميع الصور تُطابَق معها',
    refDrop: 'اسحب الصورة المرجعية هنا أو اضغط للاختيار',
    refChange: 'تغيير المرجع',
    refChangedNotice: 'تم تغيير الصورة المرجعية — تم إلغاء نتائج المعالجة السابقة لضمان التطابق الدقيق.',
    dim: 'الأبعاد',
    ratio: 'النسبة',
    format: 'الصيغة',
    size: 'الحجم',
    alpha: 'الشفافية Alpha',
    exif: 'اتجاه EXIF',
    dpi: 'الدقة DPI',
    color: 'الألوان',
    cornerBg: 'لون الزاوية',
    yes: 'موجودة',
    no: 'غير موجودة',
    transparent: 'شفافة',
    settingsTitle: 'إعدادات المطابقة والضبط',
    fitModeLabel: 'وضع الضبط',
    fit: 'احتواء (Fit)',
    fitDesc: 'احتواء كامل دون قص',
    fill: 'ملء (Fill)',
    fillDesc: 'ملء كامل مع قص مركزي',
    stretch: 'تمديد (Stretch)',
    stretchDesc: 'تمديد للأبعاد بالضبط',
    smartFit: 'ذكي (Smart Fit)',
    smartFitDesc: 'قص الحواف الشفافة وتمركز المحتوى',
    softBlur: 'خلفية ضبابية ناعمة للهوامش',
    formatLabel: 'صيغة التصدير',
    fmtMatchRef: 'مطابقة المرجع تلقائياً',
    fmtKeep: 'الاحتفاظ بصيغة كل صورة',
    preserveAlpha: 'الحفاظ على الشفافية (Alpha)',
    bgLabel: 'لون الخلفية للهوامش',
    matchCorner: 'مطابقة زاوية المرجع',
    bgTransparent: 'شفافة',
    qualityLabel: 'جودة التصدير',
    bgLockHint: 'تعديل لون الخلفية يُبقي قفل الصيغة وDPI وملف الألوان مفعّلاً.',
    manualUnlockHint: 'تم إلغاء القفل تلقائياً بسبب تعديل الصيغة أو الشفافية يدوياً.',
    uploadTitle: 'رفع الصور بالجملة',
    uploadDrop: 'اسحب وأفلت الصور أو المجلدات هنا',
    uploadSub: 'يدعم PNG · JPG · WebP · GIF · BMP · الأسماء العربية · حتى آلاف الصور',
    pickFiles: 'إضافة صور',
    pickFolder: 'اختيار مجلد',
    startBtn: 'بدء المطابقة',
    pauseBtn: 'إيقاف مؤقت',
    resumeBtn: 'استئناف',
    retryFailedBtn: 'إعادة الفاشلة',
    downloadAllZip: 'تحميل الكل كـ ZIP',
    downloadSelectedZip: 'تحميل المحدد ZIP',
    selectAll: 'تحديد الكل',
    deselectAll: 'إلغاء التحديد',
    deleteSelected: 'حذف المحدد',
    removeDuplicates: 'إزالة المكرر',
    filterAll: 'الكل',
    filterPending: 'بالانتظار',
    filterDone: 'مكتمل',
    filterFailed: 'فاشل',
    doneLabel: 'مكتمل',
    remainingLabel: 'متبقي',
    failedLabel: 'فاشل',
    exactMatch: 'مطابق تماماً',
    mismatch: 'اختلاف جزئي',
    compare: 'مقارنة قبل / بعد',
    rerun: 'إعادة معالجة',
    downloadOne: 'تحميل',
    removeOne: 'حذف',
    moveUp: 'تحريك للأعلى',
    moveDown: 'تحريك للأسفل',
    scrollTop: 'للأعلى',
    scrollBottom: 'للأسفل',
    collapsePanels: 'طي الإعدادات',
    expandPanels: 'إظهار الإعدادات',
    loadMore: 'عرض المزيد من الصور',
    emptyQueue: 'لم تتم إضافة صور بعد — ارفع صوراً أو مجلداً كاملاً لبدء المطابقة.',
    needRefFirst: 'ارفع الصورة المرجعية أولاً قبل بدء المعالجة.',
    dupRemoved: (n: number) => (n > 0 ? `تمت إزالة ${n} صورة مكررة ببصمة المحتوى.` : 'لا توجد صور مكررة في القائمة.'),
    addedSummary: (added: number, dups: number) =>
      dups > 0 ? `تمت إضافة ${added} صورة (تخطي ${dups} مكررة).` : `تمت إضافة ${added} صورة إلى القائمة.`,
    before: 'الأصلية',
    after: 'المطابقة',
    reference: 'المرجع',
    dragHint: 'اسحب الفاصل للمقارنة',
    processingLabel: 'جارٍ المعالجة…',
    pendingLabel: 'بالانتظار',
    failedStatus: 'فشل',
    zipPreparing: 'جارٍ تجهيز ZIP…',
  },
  en: {
    title: 'Size Matcher',
    subtitle: 'PRO IMAGE SIZE MATCHER',
    tagline: 'Batch-match every image to one reference — dimensions, format, alpha, DPI & color profile, 100% locally in your browser',
    lockedBadge: 'FULL REFERENCE MATCH · LOCKED',
    unlockedBadge: 'Manual override · Lock paused',
    relockBtn: 'Re-lock to reference',
    clearAll: 'Clear All',
    langSwitch: 'عربي',
    refTitle: 'Fixed Reference Image',
    refSubtitle: 'Never modified — all output images match this exact spec',
    refDrop: 'Drop reference image here or click to choose',
    refChange: 'Replace Reference',
    refChangedNotice: 'Reference image changed — previous results were reset to guarantee exact matching.',
    dim: 'Dimensions',
    ratio: 'Aspect Ratio',
    format: 'Format',
    size: 'File Size',
    alpha: 'Alpha Channel',
    exif: 'EXIF Orientation',
    dpi: 'DPI',
    color: 'Color Profile',
    cornerBg: 'Corner Color',
    yes: 'Yes',
    no: 'No',
    transparent: 'Transparent',
    settingsTitle: 'Matching & Fit Settings',
    fitModeLabel: 'Fit Mode',
    fit: 'Fit',
    fitDesc: 'Full image, no crop',
    fill: 'Fill',
    fillDesc: 'Cover frame, center crop',
    stretch: 'Stretch',
    stretchDesc: 'Exact dimensions stretch',
    smartFit: 'Smart Fit',
    smartFitDesc: 'Trim transparent edges & center',
    softBlur: 'Soft blurred margin backdrop',
    formatLabel: 'Output Format',
    fmtMatchRef: 'Match reference format',
    fmtKeep: 'Keep original format',
    preserveAlpha: 'Preserve Alpha channel',
    bgLabel: 'Margin Background Color',
    matchCorner: 'Match ref corner',
    bgTransparent: 'Transparent',
    qualityLabel: 'Export Quality',
    bgLockHint: 'Editing background color keeps format, DPI & color profile lock active.',
    manualUnlockHint: 'Lock automatically paused because format or alpha was manually changed.',
    uploadTitle: 'Batch Image Upload',
    uploadDrop: 'Drag & drop images or entire folders here',
    uploadSub: 'Supports PNG · JPG · WebP · GIF · BMP · Arabic filenames · large batches',
    pickFiles: 'Add Images',
    pickFolder: 'Choose Folder',
    startBtn: 'Start Matching',
    pauseBtn: 'Pause',
    resumeBtn: 'Resume',
    retryFailedBtn: 'Retry Failed',
    downloadAllZip: 'DOWNLOAD ALL AS ZIP',
    downloadSelectedZip: 'Download Selected ZIP',
    selectAll: 'Select All',
    deselectAll: 'Deselect All',
    deleteSelected: 'Delete Selected',
    removeDuplicates: 'Remove Duplicates',
    filterAll: 'All',
    filterPending: 'Pending',
    filterDone: 'Done',
    filterFailed: 'Failed',
    doneLabel: 'Done',
    remainingLabel: 'Remaining',
    failedLabel: 'Failed',
    exactMatch: 'Exact match',
    mismatch: 'Partial mismatch',
    compare: 'Before / After',
    rerun: 'Re-run',
    downloadOne: 'Download',
    removeOne: 'Remove',
    moveUp: 'Move Up',
    moveDown: 'Move Down',
    scrollTop: 'Top',
    scrollBottom: 'Bottom',
    collapsePanels: 'Hide Controls',
    expandPanels: 'Show Controls',
    loadMore: 'Load more images',
    emptyQueue: 'No images yet — add images or a folder to begin matching.',
    needRefFirst: 'Please upload a reference image first.',
    dupRemoved: (n: number) => (n > 0 ? `Removed ${n} duplicate image(s) by content hash.` : 'No duplicate images found.'),
    addedSummary: (added: number, dups: number) =>
      dups > 0 ? `Added ${added} image(s) (skipped ${dups} duplicate(s)).` : `Added ${added} image(s) to queue.`,
    before: 'Original',
    after: 'Matched',
    reference: 'Reference',
    dragHint: 'Drag slider to compare',
    processingLabel: 'Processing…',
    pendingLabel: 'Pending',
    failedStatus: 'Failed',
    zipPreparing: 'Building ZIP…',
  },
} as const;

function isImageFile(file: File): boolean {
  if (file.type && file.type.startsWith('image/')) return true;
  return /\.(png|jpe?g|webp|gif|bmp)$/i.test(file.name);
}

interface WebkitEntryLike {
  isFile: boolean;
  isDirectory: boolean;
  name: string;
  fullPath?: string;
  file?: (cb: (f: File) => void, err?: () => void) => void;
  createReader?: () => {
    readEntries: (cb: (entries: WebkitEntryLike[]) => void, err?: () => void) => void;
  };
}

async function readEntryFiles(entry: WebkitEntryLike, parentPath = ''): Promise<Array<{ file: File; path: string }>> {
  if (entry.isFile && entry.file) {
    return new Promise((resolve) => {
      entry.file!(
        (f) => {
          if (isImageFile(f)) resolve([{ file: f, path: parentPath ? `${parentPath}/${f.name}` : f.name }]);
          else resolve([]);
        },
        () => resolve([])
      );
    });
  }
  if (entry.isDirectory && entry.createReader) {
    const reader = entry.createReader();
    const collected: WebkitEntryLike[] = [];
    const readBatch = (): Promise<void> =>
      new Promise((resolve) => {
        reader.readEntries(
          (entries) => {
            if (!entries || entries.length === 0) {
              resolve();
            } else {
              collected.push(...entries);
              void readBatch().then(resolve);
            }
          },
          () => resolve()
        );
      });
    await readBatch();
    const nextPath = parentPath ? `${parentPath}/${entry.name}` : entry.name;
    const nested = await Promise.all(collected.map((child) => readEntryFiles(child, nextPath)));
    return nested.flat();
  }
  return [];
}

async function extractDroppedImages(dt: DataTransfer): Promise<Array<{ file: File; path: string }>> {
  const items = Array.from(dt.items || []);
  const entries: WebkitEntryLike[] = [];
  for (const item of items) {
    const entry = (item as DataTransferItem & { webkitGetAsEntry?: () => unknown }).webkitGetAsEntry?.();
    if (entry && typeof entry === 'object' && 'isFile' in entry && 'isDirectory' in entry) {
      entries.push(entry as WebkitEntryLike);
    }
  }

  if (entries.length > 0) {
    const results = await Promise.all(entries.map((entry) => readEntryFiles(entry)));
    return results.flat();
  }

  return Array.from(dt.files || [])
    .filter(isImageFile)
    .map((file) => ({ file, path: file.name }));
}

function triggerSingleDownload(url: string, fileName: string): void {
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export function ImageSizeMatcherStudio({ isAr }: ImageSizeMatcherStudioProps) {
  const [lang, setLang] = useState<'ar' | 'en'>(isAr ? 'ar' : 'en');
  useEffect(() => {
    setLang(isAr ? 'ar' : 'en');
  }, [isAr]);

  const tx = COPY[lang];
  const isRtl = lang === 'ar';

  const [reference, setReference] = useState<ReferenceAsset | null>(null);
  const [items, setItems] = useState<BatchItem[]>([]);
  const [settings, setSettings] = useState<MatcherSettings>(DEFAULT_SETTINGS);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [renderLimit, setRenderLimit] = useState(INITIAL_RENDER_LIMIT);
  const [notice, setNotice] = useState<{ tone: 'info' | 'warn' | 'ok' | 'err'; text: string } | null>(null);
  const [isDraggingRef, setIsDraggingRef] = useState(false);
  const [isDraggingBatch, setIsDraggingBatch] = useState(false);
  const [isRunning, setIsRunning] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [isZipping, setIsZipping] = useState(false);
  const [isAdding, setIsAdding] = useState(false);
  const [compareId, setCompareId] = useState<string | null>(null);
  const [splitPos, setSplitPos] = useState(50);
  const [panelsCollapsed, setPanelsCollapsed] = useState(false);

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const refInputRef = useRef<HTMLInputElement>(null);
  const filesInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);

  const itemsRef = useRef<BatchItem[]>([]);
  const referenceRef = useRef<ReferenceAsset | null>(null);
  const settingsRef = useRef<MatcherSettings>(DEFAULT_SETTINGS);
  const pausedRef = useRef(false);
  const cancelRunRef = useRef(0);

  useEffect(() => {
    itemsRef.current = items;
  }, [items]);
  useEffect(() => {
    referenceRef.current = reference;
  }, [reference]);
  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  // Revoke all object URLs on unmount
  useEffect(() => {
    return () => {
      cancelRunRef.current += 1;
      if (referenceRef.current) URL.revokeObjectURL(referenceRef.current.previewUrl);
      for (const item of itemsRef.current) {
        URL.revokeObjectURL(item.previewUrl);
        if (item.result?.url) URL.revokeObjectURL(item.result.url);
      }
    };
  }, []);

  const flashNotice = useCallback((tone: 'info' | 'warn' | 'ok' | 'err', text: string) => {
    setNotice({ tone, text });
  }, []);

  const invalidateCompletedResults = useCallback(() => {
    setItems((prev) =>
      prev.map((item) => {
        if (item.result?.url) URL.revokeObjectURL(item.result.url);
        return {
          ...item,
          status: 'pending',
          result: null,
          error: null,
        };
      })
    );
  }, []);

  const handleLoadReference = useCallback(
    async (file: File) => {
      if (!isImageFile(file)) return;
      try {
        const hadRef = Boolean(referenceRef.current);
        const hadDone = itemsRef.current.some((i) => i.status === 'done' || i.status === 'failed');
        const { metadata, previewUrl } = await inspectImageFile(file);
        if (referenceRef.current) {
          URL.revokeObjectURL(referenceRef.current.previewUrl);
        }
        setReference({ file, previewUrl, metadata });
        setSettings((prev) => {
          if (prev.lockFullRefMatch) {
            return {
              ...prev,
              outputFormatMode: 'match-ref',
              preserveAlpha: metadata.hasAlpha,
              useRefCornerBg: true,
              bgColor: metadata.cornerColorHex || prev.bgColor,
            };
          }
          return prev;
        });
        if (hadRef && hadDone) {
          cancelRunRef.current += 1;
          setIsRunning(false);
          setIsPaused(false);
          pausedRef.current = false;
          invalidateCompletedResults();
          flashNotice('warn', tx.refChangedNotice);
        } else {
          setNotice(null);
        }
      } catch (err) {
        flashNotice('err', err instanceof Error ? err.message : 'Failed to inspect reference image');
      }
    },
    [flashNotice, invalidateCompletedResults, tx.refChangedNotice]
  );

  const handleAddFiles = useCallback(
    async (incoming: Array<{ file: File; path: string }>) => {
      const valid = incoming.filter((entry) => isImageFile(entry.file));
      if (valid.length === 0) return;
      setIsAdding(true);
      try {
        const existingHashes = new Set(itemsRef.current.map((i) => i.hash));
        const newItems: BatchItem[] = [];
        let skippedDups = 0;

        for (let idx = 0; idx < valid.length; idx++) {
          const { file, path } = valid[idx];
          const hash = await computeContentHash(file);
          if (existingHashes.has(hash)) {
            skippedDups++;
            continue;
          }
          existingHashes.add(hash);
          const { metadata, previewUrl } = await inspectImageFile(file);
          newItems.push({
            id: `${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 8)}`,
            file,
            relativePath: path || file.name,
            previewUrl,
            hash,
            sourceMeta: metadata,
            status: 'pending',
            selected: true,
            result: null,
            error: null,
          });
        }

        if (newItems.length > 0) {
          setItems((prev) => [...prev, ...newItems]);
        }
        flashNotice(skippedDups > 0 ? 'warn' : 'ok', tx.addedSummary(newItems.length, skippedDups));
      } finally {
        setIsAdding(false);
      }
    },
    [flashNotice, tx]
  );

  const processQueue = useCallback(
    async (targetIds?: string[]) => {
      const activeRef = referenceRef.current;
      if (!activeRef) {
        flashNotice('warn', tx.needRefFirst);
        return;
      }

      const runId = ++cancelRunRef.current;
      pausedRef.current = false;
      setIsPaused(false);
      setIsRunning(true);

      const snapshotSettings = { ...settingsRef.current };
      const queue = targetIds
        ? itemsRef.current.filter((i) => targetIds.includes(i.id))
        : itemsRef.current.filter((i) => i.status === 'pending' || i.status === 'failed');

      if (queue.length === 0) {
        setIsRunning(false);
        return;
      }

      const concurrency = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2)));
      let cursor = 0;

      const workerLoop = async () => {
        while (cursor < queue.length) {
          if (cancelRunRef.current !== runId) return;
          while (pausedRef.current) {
            if (cancelRunRef.current !== runId) return;
            await new Promise((r) => setTimeout(r, 120));
          }
          const idx = cursor++;
          if (idx >= queue.length) break;
          const target = queue[idx];

          setItems((prev) =>
            prev.map((item) =>
              item.id === target.id
                ? { ...item, status: 'processing', error: null }
                : item
            )
          );

          try {
            const res = await processImageToMatchReference(
              target.file,
              target.sourceMeta,
              activeRef.metadata,
              snapshotSettings
            );
            if (cancelRunRef.current !== runId) {
              URL.revokeObjectURL(res.url);
              return;
            }
            setItems((prev) =>
              prev.map((item) => {
                if (item.id !== target.id) return item;
                if (item.result?.url) URL.revokeObjectURL(item.result.url);
                return { ...item, status: 'done', result: res, error: null };
              })
            );
          } catch (err) {
            if (cancelRunRef.current !== runId) return;
            setItems((prev) =>
              prev.map((item) =>
                item.id === target.id
                  ? {
                      ...item,
                      status: 'failed',
                      error: err instanceof Error ? err.message : 'Processing failed',
                    }
                  : item
              )
            );
          }
        }
      };

      await Promise.all(Array.from({ length: Math.min(concurrency, queue.length) }, () => workerLoop()));
      if (cancelRunRef.current === runId) {
        setIsRunning(false);
        setIsPaused(false);
      }
    },
    [flashNotice, tx.needRefFirst]
  );

  const handleTogglePause = useCallback(() => {
    const next = !pausedRef.current;
    pausedRef.current = next;
    setIsPaused(next);
  }, []);

  const handleToggleLock = useCallback(() => {
    setSettings((prev) => {
      if (prev.lockFullRefMatch) {
        return { ...prev, lockFullRefMatch: false };
      }
      const refMeta = referenceRef.current?.metadata;
      return {
        ...prev,
        lockFullRefMatch: true,
        outputFormatMode: 'match-ref',
        preserveAlpha: refMeta ? refMeta.hasAlpha : true,
        useRefCornerBg: true,
        bgColor: refMeta?.cornerColorHex || prev.bgColor,
      };
    });
  }, []);

  const handleFormatChange = useCallback((mode: OutputFormatMode) => {
    setSettings((prev) => ({
      ...prev,
      outputFormatMode: mode,
      // Auto-unlock if manually overriding away from reference match
      lockFullRefMatch: mode === 'match-ref' ? prev.lockFullRefMatch : false,
    }));
  }, []);

  const handleAlphaToggle = useCallback((val: boolean) => {
    setSettings((prev) => ({
      ...prev,
      preserveAlpha: val,
      // Auto-unlock if manually overriding alpha channel
      lockFullRefMatch: false,
    }));
  }, []);

  const handleBgColorChange = useCallback((color: string) => {
    // Editing background color manually KEEPS the full reference lock ON!
    setSettings((prev) => ({
      ...prev,
      bgColor: color,
      useRefCornerBg: false,
    }));
  }, []);

  const handleMatchRefCorner = useCallback(() => {
    const refColor = referenceRef.current?.metadata.cornerColorHex;
    setSettings((prev) => ({
      ...prev,
      useRefCornerBg: true,
      bgColor: refColor || prev.bgColor,
    }));
  }, []);

  const handleRemoveDuplicates = useCallback(() => {
    const seen = new Set<string>();
    let removed = 0;
    setItems((prev) =>
      prev.filter((item) => {
        if (seen.has(item.hash)) {
          removed++;
          URL.revokeObjectURL(item.previewUrl);
          if (item.result?.url) URL.revokeObjectURL(item.result.url);
          return false;
        }
        seen.add(item.hash);
        return true;
      })
    );
    flashNotice(removed > 0 ? 'ok' : 'info', tx.dupRemoved(removed));
  }, [flashNotice, tx]);

  const handleClearAll = useCallback(() => {
    cancelRunRef.current += 1;
    setIsRunning(false);
    setIsPaused(false);
    pausedRef.current = false;
    if (referenceRef.current) {
      URL.revokeObjectURL(referenceRef.current.previewUrl);
    }
    for (const item of itemsRef.current) {
      URL.revokeObjectURL(item.previewUrl);
      if (item.result?.url) URL.revokeObjectURL(item.result.url);
    }
    setReference(null);
    setItems([]);
    setSettings(DEFAULT_SETTINGS);
    setStatusFilter('all');
    setRenderLimit(INITIAL_RENDER_LIMIT);
    setCompareId(null);
    setNotice(null);
  }, []);

  const handleSelectAll = useCallback((checked: boolean) => {
    setItems((prev) => prev.map((item) => ({ ...item, selected: checked })));
  }, []);

  const handleDeleteSelected = useCallback(() => {
    setItems((prev) => {
      const keep: BatchItem[] = [];
      for (const item of prev) {
        if (item.selected) {
          URL.revokeObjectURL(item.previewUrl);
          if (item.result?.url) URL.revokeObjectURL(item.result.url);
        } else {
          keep.push(item);
        }
      }
      return keep;
    });
  }, []);

  const handleRemoveOne = useCallback((id: string) => {
    setItems((prev) => {
      const target = prev.find((i) => i.id === id);
      if (target) {
        URL.revokeObjectURL(target.previewUrl);
        if (target.result?.url) URL.revokeObjectURL(target.result.url);
      }
      return prev.filter((i) => i.id !== id);
    });
    setCompareId((prev) => (prev === id ? null : prev));
  }, []);

  const handleMoveItem = useCallback((id: string, delta: -1 | 1) => {
    setItems((prev) => {
      const idx = prev.findIndex((i) => i.id === id);
      if (idx < 0) return prev;
      const nextIdx = idx + delta;
      if (nextIdx < 0 || nextIdx >= prev.length) return prev;
      const copy = prev.slice();
      const [moved] = copy.splice(idx, 1);
      copy.splice(nextIdx, 0, moved);
      return copy;
    });
  }, []);

  const scrollToTop = useCallback(() => {
    const el = scrollContainerRef.current;
    if (el && el.scrollHeight > el.clientHeight + 2) {
      el.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  const scrollToBottom = useCallback(() => {
    const el = scrollContainerRef.current;
    if (el && el.scrollHeight > el.clientHeight + 2) {
      el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    } else {
      window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'smooth' });
    }
  }, []);

  const handleDownloadZip = useCallback(async (onlySelected: boolean) => {
    const ready = itemsRef.current.filter(
      (i) => i.status === 'done' && i.result && (!onlySelected || i.selected)
    );
    if (ready.length === 0) return;
    setIsZipping(true);
    try {
      await downloadResultsAsZip(
        ready.map((i) => ({ fileName: i.result!.fileName, blob: i.result!.blob })),
        onlySelected ? 'matched-selected-images.zip' : 'matched-images-all.zip'
      );
    } finally {
      setIsZipping(false);
    }
  }, []);

  const stats = useMemo(() => {
    let done = 0;
    let failed = 0;
    let processing = 0;
    let selectedDone = 0;
    let selectedCount = 0;
    for (const i of items) {
      if (i.selected) selectedCount++;
      if (i.status === 'done') {
        done++;
        if (i.selected) selectedDone++;
      } else if (i.status === 'failed') {
        failed++;
      } else if (i.status === 'processing') {
        processing++;
      }
    }
    const remaining = Math.max(0, items.length - done - failed);
    const pct = items.length > 0 ? Math.round(((done + failed) / items.length) * 100) : 0;
    return { total: items.length, done, failed, processing, remaining, pct, selectedDone, selectedCount };
  }, [items]);

  const filteredItems = useMemo(() => {
    if (statusFilter === 'all') return items;
    if (statusFilter === 'pending') return items.filter((i) => i.status === 'pending' || i.status === 'processing');
    return items.filter((i) => i.status === statusFilter);
  }, [items, statusFilter]);

  const visibleItems = useMemo(
    () => filteredItems.slice(0, renderLimit),
    [filteredItems, renderLimit]
  );

  const doneItems = useMemo(
    () => items.filter((i) => i.status === 'done' && i.result),
    [items]
  );

  const compareItem = useMemo(
    () => (compareId ? doneItems.find((i) => i.id === compareId) || null : null),
    [compareId, doneItems]
  );

  const compareIdx = compareItem ? doneItems.findIndex((i) => i.id === compareItem.id) : -1;

  // Escape & Arrow navigation in comparison modal
  useEffect(() => {
    if (!compareItem) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCompareId(null);
      else if (e.key === 'ArrowRight' && doneItems.length > 1) {
        const next = (compareIdx + 1) % doneItems.length;
        setCompareId(doneItems[next].id);
      } else if (e.key === 'ArrowLeft' && doneItems.length > 1) {
        const prev = (compareIdx - 1 + doneItems.length) % doneItems.length;
        setCompareId(doneItems[prev].id);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [compareIdx, compareItem, doneItems]);

  const refMeta = reference?.metadata || null;
  const checkerboardBg =
    'bg-[linear-gradient(45deg,#1b2030_25%,transparent_25%),linear-gradient(-45deg,#1b2030_25%,transparent_25%),linear-gradient(45deg,transparent_75%,#1b2030_75%),linear-gradient(-45deg,transparent_75%,#1b2030_75%)] bg-[length:16px_16px] bg-[position:0_0,0_8px,8px_-8px,-8px_0] bg-[#10131d]';

  const fitOptions: Array<{ id: FitMode; label: string; desc: string }> = [
    { id: 'fit', label: tx.fit, desc: tx.fitDesc },
    { id: 'fill', label: tx.fill, desc: tx.fillDesc },
    { id: 'stretch', label: tx.stretch, desc: tx.stretchDesc },
    { id: 'smart-fit', label: tx.smartFit, desc: tx.smartFitDesc },
  ];

  return (
    <div
      ref={scrollContainerRef}
      dir={isRtl ? 'rtl' : 'ltr'}
      className="ism-scroll h-full w-full overflow-y-auto overflow-x-hidden scroll-smooth max-[1024px]:h-auto max-[1024px]:overflow-visible bg-[#07070a] text-[#e8e8ee] px-4 py-4 pb-28 md:px-6 lg:px-8"
      style={{ scrollbarWidth: 'thin', scrollbarColor: '#7c5cff #12121a' }}
    >
      <style>{`
        .ism-scroll::-webkit-scrollbar { width: 10px; height: 10px; }
        .ism-scroll::-webkit-scrollbar-track { background: #101018; }
        .ism-scroll::-webkit-scrollbar-thumb {
          background: linear-gradient(180deg, #7c5cff, #5b3fd6);
          border-radius: 999px;
          border: 2px solid #101018;
        }
        .ism-scroll::-webkit-scrollbar-thumb:hover {
          background: linear-gradient(180deg, #9a80ff, #7c5cff);
        }
      `}</style>
      <div className="mx-auto max-w-[1440px] space-y-5">
        {/* Sticky Header Bar */}
        <header className="sticky top-0 z-30 flex flex-col gap-3 rounded-2xl border border-[#1e1e28] bg-[#0d0d12]/95 p-4 shadow-2xl backdrop-blur-xl md:flex-row md:items-center md:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#7c5cff]/45 bg-[#7c5cff]/18 text-[#b79cff]">
              <Maximize2 className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                <h1 className="text-lg font-bold tracking-tight text-white">{tx.title}</h1>
                <span className="text-[11px] font-semibold tracking-wider text-[#80808f]">
                  {tx.subtitle}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-[#9aa3ba]">{tx.tagline}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleToggleLock}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-[11px] font-bold tracking-wide transition ${
                settings.lockFullRefMatch
                  ? 'border-[#10b981]/50 bg-[#10b981]/15 text-[#6ee7b7] hover:bg-[#10b981]/25'
                  : 'border-[#f59e0b]/45 bg-[#f59e0b]/12 text-[#fcd34d] hover:bg-[#f59e0b]/20'
              }`}
            >
              {settings.lockFullRefMatch ? (
                <Lock className="h-3.5 w-3.5" />
              ) : (
                <Unlock className="h-3.5 w-3.5" />
              )}
              <span>
                {settings.lockFullRefMatch ? tx.lockedBadge : tx.unlockedBadge}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setPanelsCollapsed((v) => !v)}
              className="inline-flex items-center gap-1 rounded-xl border border-[#1e1e28] bg-[#14141c] px-2.5 py-2 text-xs font-semibold text-[#d6dbeb] transition hover:border-[#7c5cff]/60 hover:text-white"
              title={panelsCollapsed ? tx.expandPanels : tx.collapsePanels}
            >
              {panelsCollapsed ? (
                <ChevronDown className="h-3.5 w-3.5 text-[#b79cff]" />
              ) : (
                <ChevronUp className="h-3.5 w-3.5 text-[#b79cff]" />
              )}
              <span>{panelsCollapsed ? tx.expandPanels : tx.collapsePanels}</span>
            </button>

            <button
              type="button"
              onClick={scrollToTop}
              className="inline-flex items-center justify-center rounded-xl border border-[#1e1e28] bg-[#14141c] p-2 text-[#d6dbeb] transition hover:border-[#7c5cff]/60 hover:text-white"
              title={tx.scrollTop}
              aria-label={tx.scrollTop}
            >
              <ArrowUp className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={scrollToBottom}
              className="inline-flex items-center justify-center rounded-xl border border-[#1e1e28] bg-[#14141c] p-2 text-[#d6dbeb] transition hover:border-[#7c5cff]/60 hover:text-white"
              title={tx.scrollBottom}
              aria-label={tx.scrollBottom}
            >
              <ArrowDown className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={() => setLang((prev) => (prev === 'ar' ? 'en' : 'ar'))}
              className="rounded-xl border border-[#1e1e28] bg-[#14141c] px-3 py-2 text-xs font-semibold text-[#d6dbeb] transition hover:border-[#7c5cff]/50 hover:text-white"
            >
              {tx.langSwitch}
            </button>

            <button
              type="button"
              onClick={handleClearAll}
              disabled={!reference && items.length === 0}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-300 transition hover:bg-rose-500/20 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>{tx.clearAll}</span>
            </button>
          </div>
        </header>

        {/* Notice Banner */}
        {notice && (
          <div
            className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-sm ${
              notice.tone === 'warn'
                ? 'border-[#f59e0b]/40 bg-[#f59e0b]/10 text-[#fde68a]'
                : notice.tone === 'err'
                ? 'border-rose-500/40 bg-rose-500/10 text-rose-200'
                : notice.tone === 'ok'
                ? 'border-[#10b981]/35 bg-[#10b981]/10 text-[#a7f3d0]'
                : 'border-white/15 bg-[#141826] text-[#d6dbeb]'
            }`}
          >
            <div className="flex items-center gap-2">
              {notice.tone === 'warn' ? (
                <AlertTriangle className="h-4 w-4 shrink-0" />
              ) : notice.tone === 'err' ? (
                <XCircle className="h-4 w-4 shrink-0" />
              ) : (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              )}
              <span>{notice.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="rounded-lg p-1 opacity-70 transition hover:opacity-100"
              aria-label="Close notice"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Main Top Grid: Reference Card + Settings Card */}
        {!panelsCollapsed && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Reference Image Card */}
          <section className="rounded-2xl border border-white/10 bg-[#0e111a] p-5 lg:col-span-5">
            <div className="mb-3.5 flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-white">{tx.refTitle}</h2>
                <p className="text-xs text-[#8c95ad]">{tx.refSubtitle}</p>
              </div>
              {reference && (
                <button
                  type="button"
                  onClick={() => refInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#141826] px-2.5 py-1.5 text-xs font-medium text-[#d6dbeb] transition hover:border-[#7c5cff]/60 hover:text-white"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>{tx.refChange}</span>
                </button>
              )}
            </div>

            <input
              ref={refInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleLoadReference(file);
                e.target.value = '';
              }}
            />

            {!reference ? (
              <div
                onClick={() => refInputRef.current?.click()}
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDraggingRef(true);
                }}
                onDragLeave={() => setIsDraggingRef(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDraggingRef(false);
                  const file = e.dataTransfer.files?.[0];
                  if (file) void handleLoadReference(file);
                }}
                className={`flex min-h-[210px] cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed p-6 text-center transition ${
                  isDraggingRef
                    ? 'border-[#7c5cff] bg-[#7c5cff]/10'
                    : 'border-white/15 bg-[#141826]/60 hover:border-[#7c5cff]/60 hover:bg-[#141826]'
                }`}
              >
                <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#7c5cff]/15 text-[#b7a6ff]">
                  <ImageIcon className="h-6 w-6" />
                </div>
                <p className="text-sm font-semibold text-white">{tx.refDrop}</p>
                <p className="mt-1 text-xs text-[#8c95ad]">PNG · JPG · WebP · GIF · BMP</p>
              </div>
            ) : (
              <div className="space-y-4">
                <div className={`relative flex h-[176px] items-center justify-center overflow-hidden rounded-xl border border-white/10 ${checkerboardBg}`}>
                  <img
                    src={reference.previewUrl}
                    alt={reference.file.name}
                    className="max-h-full max-w-full object-contain"
                  />
                </div>

                <div className="truncate text-xs font-medium text-[#d6dbeb]" title={reference.file.name}>
                  {reference.file.name}
                </div>

                {refMeta && (
                  <dl className="grid grid-cols-2 gap-x-4 gap-y-2 border-t border-white/10 pt-3 text-xs sm:grid-cols-3">
                    <div>
                      <dt className="text-[#7c869f]">{tx.dim}</dt>
                      <dd className="font-semibold text-white">
                        {refMeta.width} × {refMeta.height}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#7c869f]">{tx.ratio}</dt>
                      <dd className="font-semibold text-white">
                        {aspectRatioLabel(refMeta.width, refMeta.height)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#7c869f]">{tx.format}</dt>
                      <dd className="font-semibold uppercase text-[#b7a6ff]">
                        {refMeta.format}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#7c869f]">{tx.size}</dt>
                      <dd className="font-semibold text-white">
                        {formatBytesShort(refMeta.fileSize)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#7c869f]">{tx.alpha}</dt>
                      <dd className="font-semibold text-white">
                        {refMeta.hasAlpha ? tx.yes : tx.no}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#7c869f]">{tx.exif}</dt>
                      <dd className="font-semibold text-white">{refMeta.orientation}</dd>
                    </div>
                    <div>
                      <dt className="text-[#7c869f]">{tx.dpi}</dt>
                      <dd className="font-semibold text-white">
                        {refMeta.dpiX ? `${refMeta.dpiX} × ${refMeta.dpiY || refMeta.dpiX}` : '72 (std)'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#7c869f]">{tx.color}</dt>
                      <dd className="font-semibold text-white">{refMeta.colorSpace}</dd>
                    </div>
                    <div>
                      <dt className="text-[#7c869f]">{tx.cornerBg}</dt>
                      <dd className="flex items-center gap-1.5 font-semibold text-white">
                        {refMeta.cornerColorHex ? (
                          <>
                            <span
                              className="inline-block h-3.5 w-3.5 rounded border border-white/25"
                              style={{ backgroundColor: refMeta.cornerColorHex }}
                            />
                            <span className="font-mono text-[11px]">{refMeta.cornerColorHex}</span>
                          </>
                        ) : (
                          <span>{tx.transparent}</span>
                        )}
                      </dd>
                    </div>
                  </dl>
                )}
              </div>
            )}
          </section>

          {/* Settings Card */}
          <section className="rounded-2xl border border-white/10 bg-[#0e111a] p-5 lg:col-span-7">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-white">{tx.settingsTitle}</h2>
              {!settings.lockFullRefMatch && (
                <button
                  type="button"
                  onClick={handleToggleLock}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#10b981]/45 bg-[#10b981]/12 px-2.5 py-1 text-xs font-semibold text-[#6ee7b7] transition hover:bg-[#10b981]/20"
                >
                  <Lock className="h-3.5 w-3.5" />
                  <span>{tx.relockBtn}</span>
                </button>
              )}
            </div>

            <div className="space-y-4">
              {/* Fit Mode Grid */}
              <div>
                <div className="mb-2 text-xs font-semibold text-[#9aa3ba]">{tx.fitModeLabel}</div>
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  {fitOptions.map((opt) => {
                    const active = settings.fitMode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setSettings((prev) => ({ ...prev, fitMode: opt.id }))}
                        className={`rounded-xl border p-3 text-start transition ${
                          active
                            ? 'border-[#7c5cff] bg-[#7c5cff]/18 text-white shadow-[0_0_0_1px_rgba(124,92,255,0.25)]'
                            : 'border-white/10 bg-[#141826] text-[#c8d0e4] hover:border-white/25'
                        }`}
                      >
                        <div className="flex items-center justify-between text-xs font-bold">
                          <span>{opt.label}</span>
                          {active && <Check className="h-3.5 w-3.5 text-[#b7a6ff]" />}
                        </div>
                        <div className="mt-1 text-[11px] leading-snug text-[#8c95ad]">
                          {opt.desc}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Format + Quality + Alpha Row */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#9aa3ba]">
                    {tx.formatLabel}
                  </label>
                  <select
                    value={settings.outputFormatMode}
                    onChange={(e) => handleFormatChange(e.target.value as OutputFormatMode)}
                    className="w-full rounded-xl border border-white/15 bg-[#141826] px-3 py-2 text-sm text-white outline-none transition focus:border-[#7c5cff]"
                  >
                    <option value="match-ref">{tx.fmtMatchRef}</option>
                    <option value="keep">{tx.fmtKeep}</option>
                    <option value="png">PNG</option>
                    <option value="jpeg">JPEG</option>
                    <option value="webp">WebP</option>
                  </select>
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between text-xs font-semibold text-[#9aa3ba]">
                    <span>{tx.qualityLabel}</span>
                    <span className="font-mono text-white">{settings.quality}%</span>
                  </div>
                  <input
                    type="range"
                    min={50}
                    max={100}
                    step={1}
                    value={settings.quality}
                    onChange={(e) =>
                      setSettings((prev) => ({ ...prev, quality: Number(e.target.value) }))
                    }
                    className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-[#1d2235] accent-[#7c5cff]"
                  />
                </div>
              </div>

              {/* Toggles & Background Color */}
              <div className="grid grid-cols-1 gap-4 border-t border-white/10 pt-3.5 sm:grid-cols-2">
                <div className="space-y-2.5">
                  <label className="flex cursor-pointer items-center gap-2.5 text-xs font-medium text-[#d6dbeb]">
                    <input
                      type="checkbox"
                      checked={settings.preserveAlpha}
                      onChange={(e) => handleAlphaToggle(e.target.checked)}
                      className="h-4 w-4 rounded border-white/20 accent-[#7c5cff]"
                    />
                    <span>{tx.preserveAlpha}</span>
                  </label>

                  <label className="flex cursor-pointer items-center gap-2.5 text-xs font-medium text-[#d6dbeb]">
                    <input
                      type="checkbox"
                      checked={settings.softBlurBackdrop}
                      onChange={(e) =>
                        setSettings((prev) => ({ ...prev, softBlurBackdrop: e.target.checked }))
                      }
                      className="h-4 w-4 rounded border-white/20 accent-[#7c5cff]"
                    />
                    <span>{tx.softBlur}</span>
                  </label>
                </div>

                <div>
                  <div className="mb-1.5 text-xs font-semibold text-[#9aa3ba]">{tx.bgLabel}</div>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/15 bg-[#141826] px-2 py-1 text-xs">
                      <input
                        type="color"
                        value={
                          settings.bgColor === 'transparent' ? '#000000' : settings.bgColor
                        }
                        onChange={(e) => handleBgColorChange(e.target.value)}
                        className="h-5 w-6 cursor-pointer border-0 bg-transparent p-0"
                      />
                      <span className="font-mono text-[11px] text-[#d6dbeb]">
                        {settings.useRefCornerBg && refMeta?.cornerColorHex
                          ? refMeta.cornerColorHex
                          : settings.bgColor}
                      </span>
                    </label>

                    <button
                      type="button"
                      onClick={handleMatchRefCorner}
                      className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                        settings.useRefCornerBg
                          ? 'border-[#10b981]/50 bg-[#10b981]/15 text-[#6ee7b7]'
                          : 'border-white/12 bg-[#141826] text-[#c8d0e4] hover:border-white/25'
                      }`}
                    >
                      {tx.matchCorner}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleBgColorChange('transparent')}
                      className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                        !settings.useRefCornerBg && settings.bgColor === 'transparent'
                          ? 'border-[#7c5cff] bg-[#7c5cff]/20 text-white'
                          : 'border-white/12 bg-[#141826] text-[#c8d0e4] hover:border-white/25'
                      }`}
                    >
                      {tx.bgTransparent}
                    </button>
                  </div>
                </div>
              </div>

              <p className="text-[11px] text-[#8c95ad]">
                {settings.lockFullRefMatch ? tx.bgLockHint : tx.manualUnlockHint}
              </p>
            </div>
          </section>
        </div>
        )}

        {/* Batch Upload Dropzone & Actions */}
        <section className="rounded-2xl border border-white/10 bg-[#0e111a] p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-bold text-white">{tx.uploadTitle}</h2>
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={filesInputRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={(e) => {
                  const files = Array.from(e.target.files || []).map((file) => ({
                    file,
                    path: file.name,
                  }));
                  void handleAddFiles(files);
                  e.target.value = '';
                }}
              />
              <input
                ref={folderInputRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                {...({ webkitdirectory: '', directory: '' } as React.InputHTMLAttributes<HTMLInputElement>)}
                onChange={(e) => {
                  const files = Array.from(e.target.files || []).map((file) => ({
                    file,
                    path: (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name,
                  }));
                  void handleAddFiles(files);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => filesInputRef.current?.click()}
                disabled={isAdding}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#141826] px-3 py-2 text-xs font-semibold text-white transition hover:border-[#7c5cff]/60"
              >
                <Upload className="h-3.5 w-3.5 text-[#b7a6ff]" />
                <span>{tx.pickFiles}</span>
              </button>
              <button
                type="button"
                onClick={() => folderInputRef.current?.click()}
                disabled={isAdding}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#141826] px-3 py-2 text-xs font-semibold text-white transition hover:border-[#7c5cff]/60"
              >
                <FolderOpen className="h-3.5 w-3.5 text-[#38bdf8]" />
                <span>{tx.pickFolder}</span>
              </button>
            </div>
          </div>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDraggingBatch(true);
            }}
            onDragLeave={() => setIsDraggingBatch(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDraggingBatch(false);
              void extractDroppedImages(e.dataTransfer).then(handleAddFiles);
            }}
            onClick={() => filesInputRef.current?.click()}
            className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-6 text-center transition ${
              isDraggingBatch
                ? 'border-[#7c5cff] bg-[#7c5cff]/10'
                : 'border-white/15 bg-[#141826]/45 hover:border-[#7c5cff]/55 hover:bg-[#141826]/80'
            }`}
          >
            <Upload className="mb-2 h-6 w-6 text-[#b7a6ff]" />
            <p className="text-sm font-semibold text-white">{tx.uploadDrop}</p>
            <p className="mt-1 text-xs text-[#8c95ad]">{tx.uploadSub}</p>
          </div>

          {/* Primary Action & Progress Bar */}
          {items.length > 0 && (
            <div className="mt-5 space-y-4 border-t border-white/10 pt-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  {!isRunning ? (
                    <button
                      type="button"
                      onClick={() => void processQueue()}
                      disabled={!reference || (stats.remaining === 0 && stats.failed === 0)}
                      className="inline-flex items-center gap-2 rounded-xl bg-[#7c5cff] px-4 py-2.5 text-sm font-bold text-white shadow-lg shadow-[#7c5cff]/25 transition hover:bg-[#6d4aff] disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      <Play className="h-4 w-4" />
                      <span>{tx.startBtn}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleTogglePause}
                      className="inline-flex items-center gap-2 rounded-xl bg-[#f59e0b] px-4 py-2.5 text-sm font-bold text-[#0b0d14] transition hover:bg-[#fbbf24]"
                    >
                      {isPaused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
                      <span>{isPaused ? tx.resumeBtn : tx.pauseBtn}</span>
                    </button>
                  )}

                  {stats.failed > 0 && !isRunning && (
                    <button
                      type="button"
                      onClick={() =>
                        void processQueue(items.filter((i) => i.status === 'failed').map((i) => i.id))
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#f59e0b]/40 bg-[#f59e0b]/12 px-3 py-2 text-xs font-semibold text-[#fcd34d] transition hover:bg-[#f59e0b]/20"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>{tx.retryFailedBtn}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={handleRemoveDuplicates}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#141826] px-3 py-2 text-xs font-medium text-[#d6dbeb] transition hover:border-white/30"
                  >
                    <CopyCheck className="h-3.5 w-3.5" />
                    <span>{tx.removeDuplicates}</span>
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleDownloadZip(true)}
                    disabled={stats.selectedDone === 0 || isZipping}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#141826] px-3 py-2 text-xs font-semibold text-white transition hover:border-white/30 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>
                      {tx.downloadSelectedZip} ({stats.selectedDone})
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleDownloadZip(false)}
                    disabled={stats.done === 0 || isZipping}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#10b981] px-4 py-2 text-xs font-bold text-[#051a13] transition hover:bg-[#34d399] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>{isZipping ? tx.zipPreparing : tx.downloadAllZip}</span>
                  </button>
                </div>
              </div>

              {/* Clean unboxed progress stats */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap items-center gap-x-2 text-[#9aa3ba]">
                    <span className="font-semibold text-[#6ee7b7]">
                      {tx.doneLabel}: {stats.done}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {tx.remainingLabel}: {stats.remaining}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className={stats.failed > 0 ? 'font-semibold text-rose-300' : ''}>
                      {tx.failedLabel}: {stats.failed}
                    </span>
                  </div>
                  <span className="font-mono font-semibold text-white">{stats.pct}%</span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-[#1a2033]">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#7c5cff] to-[#10b981] transition-all duration-300"
                    style={{ width: `${stats.pct}%` }}
                  />
                </div>
              </div>

              {/* Filter + Selection Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: 'all', label: `${tx.filterAll} (${stats.total})` },
                      { id: 'pending', label: `${tx.filterPending} (${stats.remaining})` },
                      { id: 'done', label: `${tx.filterDone} (${stats.done})` },
                      { id: 'failed', label: `${tx.filterFailed} (${stats.failed})` },
                    ] as Array<{ id: StatusFilter; label: string }>
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setStatusFilter(tab.id)}
                      className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                        statusFilter === tab.id
                          ? 'bg-[#7c5cff]/25 text-white'
                          : 'text-[#8c95ad] hover:bg-white/5 hover:text-white'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => handleSelectAll(stats.selectedCount < stats.total)}
                    className="rounded-lg border border-white/12 bg-[#141826] px-2.5 py-1.5 font-medium text-[#d6dbeb] hover:border-white/25"
                  >
                    {stats.selectedCount < stats.total ? tx.selectAll : tx.deselectAll}
                  </button>
                  <button
                    type="button"
                    onClick={handleDeleteSelected}
                    disabled={stats.selectedCount === 0}
                    className="rounded-lg border border-rose-500/25 bg-rose-500/10 px-2.5 py-1.5 font-medium text-rose-300 hover:bg-rose-500/20 disabled:opacity-40"
                  >
                    {tx.deleteSelected} ({stats.selectedCount})
                  </button>
                </div>
              </div>
            </div>
          )}
        </section>

        {/* Results Grid */}
        {items.length === 0 ? (
          <div className="rounded-2xl border border-white/8 bg-[#0e111a]/60 px-6 py-12 text-center text-sm text-[#8c95ad]">
            {tx.emptyQueue}
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {visibleItems.map((item) => {
                const displayUrl = item.result?.url || item.previewUrl;
                const displayMeta = item.result?.metadata || item.sourceMeta;
                return (
                  <article
                    key={item.id}
                    className={`flex flex-col overflow-hidden rounded-2xl border bg-[#0e111a] transition ${
                      item.status === 'done' && item.result?.exactMatch
                        ? 'border-[#10b981]/35'
                        : item.status === 'failed'
                        ? 'border-rose-500/40'
                        : item.status === 'processing'
                        ? 'border-[#7c5cff]/60'
                        : 'border-white/10'
                    }`}
                  >
                    <div className={`relative flex h-44 items-center justify-center overflow-hidden ${checkerboardBg}`}>
                      <img
                        src={displayUrl}
                        alt={item.file.name}
                        loading="lazy"
                        decoding="async"
                        className="max-h-full max-w-full object-contain"
                      />

                      <label className="absolute top-2.5 start-2.5 flex h-6 w-6 cursor-pointer items-center justify-center rounded-md border border-white/25 bg-black/65">
                        <input
                          type="checkbox"
                          checked={item.selected}
                          onChange={(e) =>
                            setItems((prev) =>
                              prev.map((x) =>
                                x.id === item.id ? { ...x, selected: e.target.checked } : x
                              )
                            )
                          }
                          className="h-3.5 w-3.5 accent-[#7c5cff]"
                        />
                      </label>

                      <div className="absolute top-2.5 end-2.5 rounded-md bg-black/75 px-2 py-0.5 text-[11px] font-semibold backdrop-blur-sm">
                        {item.status === 'done' && item.result?.exactMatch ? (
                          <span className="inline-flex items-center gap-1 text-[#6ee7b7]">
                            <Sparkles className="h-3 w-3" />
                            {tx.exactMatch}
                          </span>
                        ) : item.status === 'done' ? (
                          <span className="text-[#fcd34d]">{tx.mismatch}</span>
                        ) : item.status === 'processing' ? (
                          <span className="text-[#b7a6ff]">{tx.processingLabel}</span>
                        ) : item.status === 'failed' ? (
                          <span className="text-rose-300">{tx.failedStatus}</span>
                        ) : (
                          <span className="text-[#c8d0e4]">{tx.pendingLabel}</span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-1 flex-col gap-2 p-3.5">
                      <div className="truncate text-xs font-semibold text-white" title={item.relativePath}>
                        {item.result?.fileName || item.file.name}
                      </div>

                      <div className="text-[11px] text-[#9aa3ba]">
                        {displayMeta.width}×{displayMeta.height}
                        <span className="mx-1.5">·</span>
                        <span className="uppercase">{displayMeta.format}</span>
                        <span className="mx-1.5">·</span>
                        {formatBytesShort(item.result ? item.result.blob.size : item.file.size)}
                        {displayMeta.dpiX ? (
                          <>
                            <span className="mx-1.5">·</span>
                            {displayMeta.dpiX} DPI
                          </>
                        ) : null}
                      </div>

                      {item.error && (
                        <p className="text-[11px] text-rose-300">{item.error}</p>
                      )}

                      <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-2">
                        {item.status === 'done' && item.result && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setSplitPos(50);
                                setCompareId(item.id);
                              }}
                              className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-white/15 bg-[#141826] px-2 py-1.5 text-[11px] font-semibold text-white hover:border-[#7c5cff]/60"
                            >
                              <Columns2 className="h-3.5 w-3.5" />
                              <span>{tx.compare}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => triggerSingleDownload(item.result!.url, item.result!.fileName)}
                              className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#10b981]/18 px-2.5 py-1.5 text-[11px] font-semibold text-[#6ee7b7] hover:bg-[#10b981]/30"
                              title={tx.downloadOne}
                            >
                              <Download className="h-3.5 w-3.5" />
                            </button>
                          </>
                        )}

                        <button
                          type="button"
                          onClick={() => handleMoveItem(item.id, -1)}
                          className="inline-flex items-center justify-center rounded-lg border border-white/12 bg-[#141826] p-1.5 text-[#d6dbeb] hover:border-[#7c5cff]/60 hover:text-white"
                          title={tx.moveUp}
                          aria-label={tx.moveUp}
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => handleMoveItem(item.id, 1)}
                          className="inline-flex items-center justify-center rounded-lg border border-white/12 bg-[#141826] p-1.5 text-[#d6dbeb] hover:border-[#7c5cff]/60 hover:text-white"
                          title={tx.moveDown}
                          aria-label={tx.moveDown}
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => void processQueue([item.id])}
                          disabled={!reference || isRunning}
                          className="inline-flex items-center justify-center rounded-lg border border-white/12 bg-[#141826] p-1.5 text-[#d6dbeb] hover:border-white/30 disabled:opacity-40"
                          title={tx.rerun}
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => handleRemoveOne(item.id)}
                          className="inline-flex items-center justify-center rounded-lg border border-rose-500/20 bg-rose-500/10 p-1.5 text-rose-300 hover:bg-rose-500/20"
                          title={tx.removeOne}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>

            {filteredItems.length > renderLimit && (
              <div className="flex justify-center pt-2">
                <button
                  type="button"
                  onClick={() => setRenderLimit((prev) => prev + RENDER_STEP)}
                  className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-[#141826] px-5 py-2.5 text-xs font-semibold text-white transition hover:border-[#7c5cff]/60"
                >
                  <Eye className="h-4 w-4 text-[#b7a6ff]" />
                  <span>
                    {tx.loadMore} ({filteredItems.length - renderLimit})
                  </span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Before / After Comparison Modal */}
      {compareItem && compareItem.result && (
        <div
          className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          onClick={() => setCompareId(null)}
        >
          <div
            className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#0e111a] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 border-b border-white/10 px-5 py-3.5">
              <div className="min-w-0">
                <h3 className="truncate text-sm font-bold text-white">
                  {compareItem.result.fileName}
                </h3>
                <p className="text-xs text-[#8c95ad]">{tx.dragHint}</p>
              </div>
              <div className="flex items-center gap-2">
                {doneItems.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        setCompareId(
                          doneItems[(compareIdx - 1 + doneItems.length) % doneItems.length].id
                        )
                      }
                      className="rounded-lg border border-white/12 bg-[#141826] p-1.5 text-white hover:border-white/30"
                      aria-label="Previous"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setCompareId(doneItems[(compareIdx + 1) % doneItems.length].id)
                      }
                      className="rounded-lg border border-white/12 bg-[#141826] p-1.5 text-white hover:border-white/30"
                      aria-label="Next"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => setCompareId(null)}
                  className="rounded-lg border border-white/12 bg-[#141826] p-1.5 text-white hover:border-rose-400/50"
                  aria-label="Close"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="p-5">
              <div
                className={`relative mx-auto flex aspect-[16/10] max-h-[56vh] w-full select-none items-center justify-center overflow-hidden rounded-xl border border-white/10 ${checkerboardBg}`}
              >
                {/* Matched (Right / Full Base) */}
                <img
                  src={compareItem.result.url}
                  alt={tx.after}
                  className="absolute inset-0 h-full w-full object-contain pointer-events-none"
                />
                {/* Original (Clipped Left) */}
                <div
                  className="absolute inset-0 overflow-hidden pointer-events-none"
                  style={{ clipPath: `inset(0 ${100 - splitPos}% 0 0)` }}
                >
                  <img
                    src={compareItem.previewUrl}
                    alt={tx.before}
                    className="h-full w-full object-contain"
                  />
                </div>
                {/* Divider line */}
                <div
                  className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-white shadow-[0_0_12px_rgba(255,255,255,0.85)]"
                  style={{ left: `${splitPos}%` }}
                />
                {/* Range input overlay */}
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={splitPos}
                  onChange={(e) => setSplitPos(Number(e.target.value))}
                  aria-label={tx.dragHint}
                  className="absolute inset-0 h-full w-full cursor-ew-resize opacity-0"
                />
                <span className="pointer-events-none absolute top-3 left-3 rounded-md bg-black/75 px-2 py-0.5 text-[11px] font-semibold text-white">
                  {tx.before}
                </span>
                <span className="pointer-events-none absolute top-3 right-3 rounded-md bg-[#10b981]/85 px-2 py-0.5 text-[11px] font-bold text-[#041811]">
                  {tx.after}
                </span>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-3 border-t border-white/10 pt-3.5 text-xs sm:grid-cols-3">
                <div>
                  <div className="font-semibold text-[#9aa3ba]">{tx.before}</div>
                  <div className="mt-0.5 text-white">
                    {compareItem.sourceMeta.width}×{compareItem.sourceMeta.height} ·{' '}
                    <span className="uppercase">{compareItem.sourceMeta.format}</span> ·{' '}
                    {formatBytesShort(compareItem.file.size)}
                  </div>
                </div>
                <div>
                  <div className="font-semibold text-[#6ee7b7]">{tx.after}</div>
                  <div className="mt-0.5 text-white">
                    {compareItem.result.metadata.width}×{compareItem.result.metadata.height} ·{' '}
                    <span className="uppercase">{compareItem.result.metadata.format}</span> ·{' '}
                    {formatBytesShort(compareItem.result.blob.size)}
                    {compareItem.result.metadata.dpiX
                      ? ` · ${compareItem.result.metadata.dpiX} DPI`
                      : ''}
                  </div>
                </div>
                {refMeta && (
                  <div>
                    <div className="font-semibold text-[#b7a6ff]">{tx.reference}</div>
                    <div className="mt-0.5 text-white">
                      {refMeta.width}×{refMeta.height} ·{' '}
                      <span className="uppercase">{refMeta.format}</span> · {refMeta.colorSpace}
                      {refMeta.dpiX ? ` · ${refMeta.dpiX} DPI` : ''}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Floating Quick Up / Down Scroll Controls */}
      <div className="fixed bottom-5 end-5 z-40 flex flex-col gap-2">
        <button
          type="button"
          onClick={scrollToTop}
          title={tx.scrollTop}
          aria-label={tx.scrollTop}
          className="flex h-10 w-10 items-center justify-center rounded-full border border-[#7c5cff]/50 bg-[#0d0d12]/90 text-[#b79cff] shadow-xl backdrop-blur-md transition hover:bg-[#7c5cff] hover:text-white"
        >
          <ArrowUp className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={scrollToBottom}
          title={tx.scrollBottom}
          aria-label={tx.scrollBottom}
          className="flex h-10 w-10 items-center justify-center rounded-full border border-[#7c5cff]/50 bg-[#0d0d12]/90 text-[#b79cff] shadow-xl backdrop-blur-md transition hover:bg-[#7c5cff] hover:text-white"
        >
          <ArrowDown className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

export default ImageSizeMatcherStudio;
