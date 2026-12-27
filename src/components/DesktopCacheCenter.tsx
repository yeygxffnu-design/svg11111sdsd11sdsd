import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  FolderOpen,
  HardDrive,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import {
  CachedUploadedFileMeta,
  PersistentCacheStats,
  clearAllPersistentCaches,
  formatCacheByteSize,
  getPersistentCacheStats,
  listCachedUploadedMotionFiles,
  onPersistentCacheCleared,
  onUploadedFilesCacheChanged,
  removeCachedUploadedMotionFile,
  restoreCachedUploadedMotionFile,
} from '../utils/desktopCacheManager';

interface DesktopCacheCenterProps {
  isAr: boolean;
  variant?: 'navbar' | 'menu';
}

export const DesktopCacheCenter: React.FC<DesktopCacheCenterProps> = ({
  isAr,
  variant = 'navbar',
}) => {
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [stats, setStats] = useState<PersistentCacheStats | null>(null);
  const [cachedFiles, setCachedFiles] = useState<CachedUploadedFileMeta[]>([]);
  const [restoringId, setRestoringId] = useState<string | null>(null);
  const [loadingStats, setLoadingStats] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const refreshStats = useCallback(async () => {
    setLoadingStats(true);
    try {
      const [next, files] = await Promise.all([
        getPersistentCacheStats(),
        listCachedUploadedMotionFiles(),
      ]);
      setStats(next);
      setCachedFiles(files);
    } catch {
      // ignore stats read error
    } finally {
      setLoadingStats(false);
    }
  }, []);

  useEffect(() => {
    void refreshStats();
    const unsubClear = onPersistentCacheCleared(() => {
      void refreshStats();
    });
    const unsubFiles = onUploadedFilesCacheChanged(() => {
      void refreshStats();
    });
    return () => {
      unsubClear();
      unsubFiles();
    };
  }, [refreshStats]);

  useEffect(() => {
    if (popoverOpen) {
      void refreshStats();
    }
  }, [popoverOpen, refreshStats]);

  const handleReopenCachedFile = async (item: CachedUploadedFileMeta) => {
    if (restoringId) return;
    setRestoringId(item.id);
    setFeedback(null);
    try {
      const file = await restoreCachedUploadedMotionFile(item.id);
      if (!file) {
        setFeedback({
          type: 'err',
          text: isAr
            ? 'تعذر استرجاع هذا الملف من الكاش.'
            : 'Could not restore this cached file.',
        });
        return;
      }
      if (typeof document !== 'undefined') {
        const convertSection = document.getElementById('convert');
        if (!convertSection?.classList.contains('on')) {
          const convertNavBtn = document.querySelector('[data-v="convert"]') as HTMLElement | null;
          convertNavBtn?.click();
        }
      }
      const mt = (window as unknown as { MotionTools?: { load?: (f: File) => void } }).MotionTools;
      if (mt && typeof mt.load === 'function') {
        mt.load(file);
        setPopoverOpen(false);
      }
    } finally {
      setRestoringId(null);
    }
  };

  const handleRemoveCachedFile = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    await removeCachedUploadedMotionFile(id);
    await refreshStats();
  };

  const handleClearCache = async () => {
    if (clearing) return;
    setClearing(true);
    setFeedback(null);
    try {
      const res = await clearAllPersistentCaches();
      await refreshStats();
      if (res.ok) {
        setFeedback({
          type: 'ok',
          text: isAr
            ? `تم حذف جميع الأشياء المكيشة في النسخة بنجاح${res.freedBytes > 0 ? ` (تم تحرير ${formatCacheByteSize(res.freedBytes)})` : ''}.`
            : `Cleared all cached data${res.freedBytes > 0 ? ` (${formatCacheByteSize(res.freedBytes)} freed)` : ''}.`,
        });
      } else {
        setFeedback({
          type: 'err',
          text:
            res.error ||
            (isAr ? 'تعذر حذف بعض الملفات المكيشة.' : 'Failed to clear some cached items.'),
        });
      }
    } finally {
      setClearing(false);
    }
  };

  const totalSizeText = stats ? formatCacheByteSize(stats.totalBytes) : '—';

  if (variant === 'menu') {
    return (
      <div
        id="navQuickCacheSection"
        className="w-full rounded-[10px] border border-cyan-500/35 bg-[#101423] p-2 space-y-2"
        dir={isAr ? 'rtl' : 'ltr'}
      >
        <div className="flex items-center justify-between gap-2 px-1">
          <div className="flex items-center gap-1.5 min-w-0">
            <HardDrive className="h-3.5 w-3.5 shrink-0 text-cyan-300" />
            <span className="truncate text-[11px] font-bold text-slate-200">
              {isAr ? 'الكاش الدائم بالنسخة' : 'Persistent Cache'}
            </span>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <span
              id="navCacheSizeBadge"
              className="rounded-md bg-cyan-500/15 px-1.5 py-0.5 text-[10px] font-bold text-cyan-200 tabular-nums"
            >
              {loadingStats && !stats ? '...' : totalSizeText}
            </span>
            <button
              type="button"
              onClick={() => void refreshStats()}
              disabled={loadingStats}
              aria-label={isAr ? 'تحديث حجم الكاش' : 'Refresh cache size'}
              className="rounded p-0.5 text-slate-400 hover:bg-white/10 hover:text-white bg-transparent border-0 cursor-pointer"
            >
              <RefreshCw className={`h-3 w-3 ${loadingStats ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {cachedFiles.length > 0 && (
          <div className="space-y-1 border-t border-white/8 pt-1.5">
            <div className="flex items-center justify-between px-1 text-[10px] font-bold text-cyan-200">
              <span>{isAr ? 'الملفات المكيشة (رجوع سريع)' : 'Cached Files (Quick Open)'}</span>
              <span className="tabular-nums text-slate-400">{cachedFiles.length}</span>
            </div>
            <div className="max-h-[116px] space-y-1 overflow-y-auto">
              {cachedFiles.slice(0, 6).map((item) => (
                <div
                  key={item.id}
                  onClick={() => void handleReopenCachedFile(item)}
                  className="flex cursor-pointer items-center justify-between gap-1.5 rounded-lg border border-white/8 bg-white/[0.03] px-2 py-1 text-[10.5px] text-slate-200 transition hover:border-cyan-400/50 hover:bg-cyan-500/10"
                  title={item.name}
                >
                  <div className="flex min-w-0 items-center gap-1.5">
                    {restoringId === item.id ? (
                      <Loader2 className="h-3 w-3 shrink-0 animate-spin text-cyan-300" />
                    ) : (
                      <FolderOpen className="h-3 w-3 shrink-0 text-cyan-300" />
                    )}
                    <span className="truncate font-semibold">{item.name}</span>
                  </div>
                  <span className="shrink-0 font-mono text-[9.5px] text-slate-400 tabular-nums">
                    {formatCacheByteSize(item.size)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        <button
          type="button"
          id="navClearAllCacheBtn"
          disabled={clearing}
          onClick={() => void handleClearCache()}
          className="flex w-full items-center gap-2 rounded-[9px] border border-rose-500/45 bg-rose-500/15 px-2.5 py-2 text-start text-[11.5px] font-extrabold text-rose-200 transition hover:bg-rose-500/25 disabled:opacity-60 cursor-pointer"
        >
          {clearing ? (
            <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
          ) : (
            <Trash2 className="h-3.5 w-3.5 shrink-0 text-rose-300" />
          )}
          <span className="leading-snug">
            {isAr ? 'حذف جميع الاشياء المكيشه في النسخه' : 'Clear All Cached Data'}
          </span>
        </button>

        {feedback && (
          <div
            className={`flex items-start gap-1.5 rounded-lg border px-2 py-1.5 text-[10.5px] font-semibold leading-snug ${
              feedback.type === 'ok'
                ? 'border-emerald-500/35 bg-emerald-500/15 text-emerald-200'
                : 'border-rose-500/35 bg-rose-500/15 text-rose-200'
            }`}
          >
            <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0" />
            <span>{feedback.text}</span>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="relative inline-flex items-center" dir={isAr ? 'rtl' : 'ltr'}>
      <button
        type="button"
        id="desktopCacheNavBtn"
        onClick={() => setPopoverOpen((prev) => !prev)}
        aria-label={isAr ? 'إدارة الكاش الدائم' : 'Persistent Cache Manager'}
        title={
          isAr
            ? 'إدارة الكاش الدائم وحذف جميع الأشياء المكيشة في النسخة'
            : 'Manage persistent cache & clear cached data'
        }
        className="relative inline-flex items-center gap-1.5 rounded-full border border-[#2b2b3d] bg-[#151520] px-2.5 py-1 text-xs font-bold text-slate-200 transition hover:border-cyan-400/60 hover:text-white cursor-pointer"
      >
        <HardDrive className="h-3.5 w-3.5 text-cyan-300" />
        <span className="hidden sm:inline text-[11px] font-bold">
          {isAr ? 'الكاش' : 'Cache'}
        </span>
        {stats && stats.totalBytes > 0 && (
          <span
            id="desktopCacheSizeBadge"
            className="rounded-full bg-cyan-500/20 px-1.5 py-0 text-[10px] font-bold text-cyan-200 tabular-nums"
          >
            {totalSizeText}
          </span>
        )}
      </button>

      {popoverOpen && (
        <>
          <div
            onClick={() => setPopoverOpen(false)}
            className="fixed inset-0 z-[9990]"
          />
          <div
            id="desktopCachePopover"
            className="absolute top-[calc(100%+10px)] end-0 z-[9995] w-[360px] max-w-[calc(100vw-24px)] overflow-hidden rounded-xl border border-white/15 bg-[#111420] shadow-2xl"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/8 bg-[#161927] px-3.5 py-2.5">
              <div className="flex items-center gap-2">
                <HardDrive className="h-4 w-4 text-cyan-400" />
                <span className="text-xs font-extrabold text-white">
                  {isAr ? 'التخزين المؤقت الدائم (الكاش)' : 'Persistent Desktop Cache'}
                </span>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => void refreshStats()}
                  disabled={loadingStats}
                  title={isAr ? 'تحديث الحجم' : 'Refresh size'}
                  className="rounded-md p-1 text-slate-400 hover:bg-white/10 hover:text-white bg-transparent border-0 cursor-pointer"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${loadingStats ? 'animate-spin' : ''}`} />
                </button>
                <button
                  type="button"
                  onClick={() => setPopoverOpen(false)}
                  aria-label={isAr ? 'إغلاق' : 'Close'}
                  className="rounded-md p-1 text-slate-400 hover:bg-white/10 hover:text-white bg-transparent border-0 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Body */}
            <div className="space-y-3 p-3.5">
              <div className="rounded-xl border border-cyan-500/25 bg-[#0c101b] p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-slate-400">
                    {isAr ? 'إجمالي الكاش المحفوظ على الجهاز' : 'Total Persistent Cache'}
                  </span>
                  <span className="text-sm font-extrabold text-cyan-300 tabular-nums">
                    {loadingStats && !stats ? '...' : totalSizeText}
                  </span>
                </div>

                {stats && (
                  <div className="mt-2.5 space-y-1.5 border-t border-white/8 pt-2 text-[11px] text-slate-300">
                    {stats.isDesktopApp && (
                      <>
                        <div className="flex items-center justify-between">
                          <span className="text-slate-400">
                            {isAr ? 'ملفات الوسائط والمصغرات (Disk)' : 'Media & Thumbs (Disk)'}
                          </span>
                          <span className="font-mono tabular-nums">
                            {formatCacheByteSize(stats.desktopDiskBytes)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-slate-400">
                            {isAr ? 'كاش مشغل التطبيق (Chromium)' : 'App Chromium Disk Cache'}
                          </span>
                          <span className="font-mono tabular-nums">
                            {formatCacheByteSize(stats.chromiumDiskBytes)}
                          </span>
                        </div>
                      </>
                    )}
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400">
                        {isAr ? 'كاش المتصفح والصور (IDB / Cache)' : 'Browser IDB & CacheStorage'}
                      </span>
                      <span className="font-mono tabular-nums">
                        {formatCacheByteSize(stats.indexedDbBytes + stats.cacheStorageBytes)}
                      </span>
                    </div>
                  </div>
                )}

                {stats?.cacheDir && (
                  <div
                    className="mt-2 truncate rounded-md border border-white/6 bg-black/30 px-2 py-1 text-[10px] font-mono text-slate-400"
                    dir="ltr"
                    title={stats.cacheDir}
                  >
                    {stats.cacheDir}
                  </div>
                )}
              </div>

              {cachedFiles.length > 0 && (
                <div
                  id="desktopCachedFilesSection"
                  className="rounded-xl border border-violet-500/25 bg-[#0d1020] p-2.5 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-extrabold text-violet-200">
                      {isAr
                        ? `الملفات المرفوعة المكيشة — رجوع سريع (${cachedFiles.length})`
                        : `Cached Uploaded Files — Quick Open (${cachedFiles.length})`}
                    </span>
                  </div>
                  <div className="max-h-[175px] space-y-1.5 overflow-y-auto pe-0.5">
                    {cachedFiles.map((item) => (
                      <div
                        key={item.id}
                        onClick={() => void handleReopenCachedFile(item)}
                        title={
                          isAr
                            ? `فتح ${item.name} فوراً من الكاش`
                            : `Reopen ${item.name} from cache`
                        }
                        className="group flex cursor-pointer items-center justify-between gap-2 rounded-lg border border-white/8 bg-white/[0.03] px-2 py-1.5 transition hover:border-cyan-400/50 hover:bg-cyan-500/10"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="shrink-0 rounded bg-violet-500/25 px-1.5 py-0.5 text-[9.5px] font-extrabold text-violet-200">
                            {item.format}
                          </span>
                          <div className="min-w-0">
                            <div className="truncate text-[11px] font-bold text-slate-100">
                              {item.name}
                            </div>
                            <div className="text-[9.5px] text-slate-400 tabular-nums">
                              {formatCacheByteSize(item.size)}
                            </div>
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          {restoringId === item.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin text-cyan-300" />
                          ) : (
                            <span className="rounded bg-cyan-500/15 px-1.5 py-0.5 text-[10px] font-bold text-cyan-200 group-hover:bg-cyan-500/30">
                              {isAr ? 'فتح' : 'Open'}
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={(e) => void handleRemoveCachedFile(e, item.id)}
                            aria-label={isAr ? 'حذف الملف من الكاش' : 'Remove file from cache'}
                            title={isAr ? 'حذف من الكاش' : 'Remove from cache'}
                            className="rounded p-0.5 text-slate-500 hover:bg-rose-500/20 hover:text-rose-300 bg-transparent border-0 cursor-pointer"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex items-start gap-2 rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-2 text-[11px] leading-relaxed text-emerald-200">
                <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-300" />
                <span>
                  {isAr
                    ? 'يظل الكاش والملفات المرفوعة محفوظة حتى بعد إغلاق التطبيق أو إعادة تشغيل الويندوز، ولا تُحذف إلا عند الضغط على حذف الكاش. عند الحذف يتم مسح الكاش فقط مع الحفاظ التام على حسابك، المعرض، الروابط الدائمة، وسجل الأعمال.'
                    : 'Cached media and uploaded files persist across app closes & Windows reboots until you clear cache. Clearing removes cache only while keeping accounts, gallery, permanent links, and history safe.'}
                </span>
              </div>

              {feedback && (
                <div
                  className={`flex items-start gap-2 rounded-lg border px-2.5 py-2 text-[11px] font-semibold ${
                    feedback.type === 'ok'
                      ? 'border-emerald-500/35 bg-emerald-500/15 text-emerald-200'
                      : 'border-rose-500/35 bg-rose-500/15 text-rose-200'
                  }`}
                >
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{feedback.text}</span>
                </div>
              )}

              <button
                type="button"
                id="desktopClearAllCacheBtn"
                onClick={() => void handleClearCache()}
                disabled={clearing}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-rose-500/45 bg-rose-600/20 px-3 py-2.5 text-xs font-extrabold text-rose-100 transition hover:bg-rose-600/35 disabled:opacity-60 cursor-pointer"
              >
                {clearing ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Trash2 className="h-4 w-4 text-rose-300" />
                )}
                <span>
                  {isAr ? 'حذف جميع الاشياء المكيشه في النسخه' : 'Clear All Cached Data'}
                </span>
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
