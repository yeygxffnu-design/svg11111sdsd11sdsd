import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  ArrowDownToLine,
  ArrowUpRight,
  CheckCircle2,
  FolderOpen,
  Loader2,
  Trash2,
  X,
} from 'lucide-react';

export interface DesktopDownloadRecord {
  id: string;
  fileName: string;
  savePath?: string;
  blobUrl?: string;
  receivedBytes: number;
  totalBytes: number;
  state: 'progressing' | 'completed' | 'interrupted';
  timestamp: number;
}

interface DesktopAppBridge {
  isElectron?: boolean;
  getRecentDownloads?: () => Promise<DesktopDownloadRecord[]>;
  openDownloadedFile?: (savePath: string) => Promise<{ ok: boolean; error?: string }>;
  showDownloadedInFolder?: (savePath: string) => Promise<{ ok: boolean }>;
  openDownloadsFolder?: () => Promise<{ ok: boolean; error?: string }>;
  onDownloadUpdate?: (cb: (record: DesktopDownloadRecord) => void) => () => void;
}

interface DesktopDownloadsCenterProps {
  isAr: boolean;
}

function formatByteSize(bytes: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatShortTime(ts: number, isAr: boolean): string {
  try {
    return new Date(ts).toLocaleTimeString(isAr ? 'ar-EG' : 'en-US', {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export const DesktopDownloadsCenter: React.FC<DesktopDownloadsCenterProps> = ({ isAr }) => {
  const [downloads, setDownloads] = useState<DesktopDownloadRecord[]>([]);
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [activeToast, setActiveToast] = useState<DesktopDownloadRecord | null>(null);
  const [statusHint, setStatusHint] = useState<string | null>(null);
  const [unseenCount, setUnseenCount] = useState(0);

  const toastTimerRef = useRef<number | null>(null);
  const hintTimerRef = useRef<number | null>(null);
  const toastHoverRef = useRef(false);
  const popoverOpenRef = useRef(false);
  popoverOpenRef.current = popoverOpen;
  const triggerBtnRef = useRef<HTMLButtonElement | null>(null);
  const [floatingCoords, setFloatingCoords] = useState<{
    top: number;
    popoverLeft: number;
    popoverWidth: number;
    toastLeft: number;
    toastWidth: number;
  }>({
    top: 56,
    popoverLeft: 12,
    popoverWidth: 360,
    toastLeft: 12,
    toastWidth: 350,
  });

  const updateFloatingCoords = useCallback(() => {
    if (typeof window === 'undefined') return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const popoverWidth = Math.min(360, Math.max(240, vw - 24));
    const toastWidth = Math.min(350, Math.max(240, vw - 24));
    const rect = triggerBtnRef.current?.getBoundingClientRect();

    const computeLeft = (panelWidth: number) => {
      const preferredLeft = rect ? rect.right - panelWidth : vw - panelWidth - 16;
      return Math.max(12, Math.min(vw - panelWidth - 12, preferredLeft));
    };

    const top = rect ? Math.min(vh - 120, Math.max(8, rect.bottom + 10)) : 56;
    setFloatingCoords({
      top,
      popoverLeft: computeLeft(popoverWidth),
      popoverWidth,
      toastLeft: computeLeft(toastWidth),
      toastWidth,
    });
  }, []);

  useLayoutEffect(() => {
    if (!popoverOpen && !activeToast) return;
    updateFloatingCoords();
    const handleReposition = () => updateFloatingCoords();
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);
    return () => {
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [popoverOpen, activeToast, updateFloatingCoords]);

  useEffect(() => {
    if (!popoverOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPopoverOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [popoverOpen]);

  const getDesktopBridge = (): DesktopAppBridge | null => {
    if (typeof window === 'undefined') return null;
    const bridge = (window as unknown as { __DESKTOP_APP__?: DesktopAppBridge }).__DESKTOP_APP__;
    return bridge && bridge.isElectron ? bridge : null;
  };

  const showTransientHint = useCallback((msg: string) => {
    setStatusHint(msg);
    if (hintTimerRef.current) window.clearTimeout(hintTimerRef.current);
    hintTimerRef.current = window.setTimeout(() => setStatusHint(null), 3200);
  }, []);

  const scheduleToastDismiss = useCallback((delayMs = 6500) => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      if (!toastHoverRef.current) {
        setActiveToast(null);
      }
    }, delayMs);
  }, []);

  const upsertDownload = useCallback(
    (incoming: DesktopDownloadRecord) => {
      setDownloads((prev) => {
        const idx = prev.findIndex((item) => item.id === incoming.id);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = { ...next[idx], ...incoming };
          return next;
        }
        return [incoming, ...prev].slice(0, 30);
      });

      setActiveToast(incoming);
      if (incoming.state === 'completed') {
        if (!popoverOpenRef.current) {
          setUnseenCount((c) => c + 1);
        }
        scheduleToastDismiss(6800);
      } else if (incoming.state === 'interrupted') {
        scheduleToastDismiss(5000);
      } else {
        if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      }
    },
    [scheduleToastDismiss]
  );

  useEffect(() => {
    const bridge = getDesktopBridge();

    // 1. Native Windows Desktop App (Electron) real-time download events
    let unsubElectron: (() => void) | undefined;
    if (bridge) {
      bridge
        .getRecentDownloads?.()
        .then((rows) => {
          if (Array.isArray(rows) && rows.length > 0) {
            setDownloads(rows);
          }
        })
        .catch(() => {});

      if (typeof bridge.onDownloadUpdate === 'function') {
        unsubElectron = bridge.onDownloadUpdate((record) => {
          upsertDownload(record);
        });
      }
    }

    // 2. Web / Preview fallback: observe `<a download>` clicks & custom download events
    // (Skipped inside Electron so Electron's real `will-download` handler is the single source of truth)
    const handleAnchorClick = (ev: MouseEvent) => {
      if (getDesktopBridge()) return;
      const target = ev.target as HTMLElement | null;
      const anchor = target?.closest?.('a[download]') as HTMLAnchorElement | null;
      if (!anchor) return;
      const fileName =
        anchor.getAttribute('download')?.trim() ||
        anchor.href.split('/').pop()?.split('?')[0] ||
        `export_${Date.now()}`;
      const fileSize = Number(anchor.dataset.fileSize || 0) || 0;
      const record: DesktopDownloadRecord = {
        id: `web_dl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        fileName,
        blobUrl: anchor.href || undefined,
        receivedBytes: fileSize,
        totalBytes: fileSize,
        state: 'completed',
        timestamp: Date.now(),
      };
      upsertDownload(record);
    };

    const handleCustomDownloadEvent = (ev: Event) => {
      const detail = (ev as CustomEvent<Partial<DesktopDownloadRecord>>).detail;
      if (!detail || !detail.fileName) return;
      if (getDesktopBridge() && !detail.savePath) return;
      upsertDownload({
        id: detail.id || `evt_dl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        fileName: detail.fileName,
        savePath: detail.savePath,
        blobUrl: detail.blobUrl,
        receivedBytes: detail.receivedBytes || 0,
        totalBytes: detail.totalBytes || 0,
        state: detail.state || 'completed',
        timestamp: detail.timestamp || Date.now(),
      });
    };

    document.addEventListener('click', handleAnchorClick, true);
    window.addEventListener('motiontools:file-downloaded', handleCustomDownloadEvent);

    return () => {
      unsubElectron?.();
      document.removeEventListener('click', handleAnchorClick, true);
      window.removeEventListener('motiontools:file-downloaded', handleCustomDownloadEvent);
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      if (hintTimerRef.current) window.clearTimeout(hintTimerRef.current);
    };
  }, [upsertDownload]);

  const handleOpenFile = async (item: DesktopDownloadRecord) => {
    const bridge = getDesktopBridge();
    if (bridge?.openDownloadedFile && item.savePath) {
      const res = await bridge.openDownloadedFile(item.savePath);
      if (!res?.ok) {
        showTransientHint(
          isAr ? 'تعذر فتح الملف أو تم نقله من مكانه.' : 'Could not open file (may have been moved).'
        );
      }
      return;
    }
    showTransientHint(
      isAr
        ? `تم حفظ "${item.fileName}" في مجلد التنزيلات (Downloads) — ميزة الفتح المباشر تعمل تلقائياً في تطبيق الويندوز.`
        : `"${item.fileName}" saved in Downloads — direct OS launch is enabled in the Windows Desktop App.`
    );
  };

  const handleShowInFolder = async (item: DesktopDownloadRecord) => {
    const bridge = getDesktopBridge();
    if (bridge?.showDownloadedInFolder && item.savePath) {
      await bridge.showDownloadedInFolder(item.savePath);
      return;
    }
    if (bridge?.openDownloadsFolder) {
      await bridge.openDownloadsFolder();
      return;
    }
    showTransientHint(
      isAr
        ? 'تم حفظ الملف في مجلد التنزيلات (Downloads) — زر فتح المجلد يفتح Windows Explorer مباشرة في تطبيق الويندوز.'
        : 'Saved in your Downloads folder — Open Folder reveals the file in Windows Explorer inside the Windows Desktop App.'
    );
  };

  const handleOpenDownloadsRoot = async () => {
    const bridge = getDesktopBridge();
    if (bridge?.openDownloadsFolder) {
      await bridge.openDownloadsFolder();
      return;
    }
    showTransientHint(
      isAr
        ? 'افتح مجلد التنزيلات (Downloads) في جهازك أو استخدم تطبيق الويندوز للفتح المباشر.'
        : 'Open your Downloads folder on disk or use the Windows Desktop App for instant Explorer launch.'
    );
  };

  const isAnyProgressing = downloads.some((d) => d.state === 'progressing');
  const completedCount = downloads.filter((d) => d.state === 'completed').length;
  const badgeNumber = unseenCount > 0 ? unseenCount : completedCount;

  const togglePopover = () => {
    setPopoverOpen((prev) => {
      const next = !prev;
      if (next) {
        setUnseenCount(0);
        setActiveToast(null);
      }
      return next;
    });
  };

  return (
    <div className="relative inline-flex items-center" dir={isAr ? 'rtl' : 'ltr'}>
      {/* Top Navbar Download Arrow Button with Counter Badge */}
      <button
        ref={triggerBtnRef}
        type="button"
        id="desktopDownloadsNavBtn"
        onClick={togglePopover}
        aria-label={isAr ? 'التنزيلات' : 'Downloads'}
        title={isAr ? 'التنزيلات الأخيرة' : 'Recent downloads'}
        className={`relative inline-flex h-8 items-center justify-center gap-1.5 rounded-[9px] border px-2.5 text-xs font-bold transition cursor-pointer ${
          isAnyProgressing
            ? 'border-amber-400/60 bg-amber-500/15 text-amber-200'
            : badgeNumber > 0
            ? 'border-emerald-400/40 bg-white/[0.04] text-emerald-300 hover:border-emerald-400/70 hover:bg-white/[0.08]'
            : 'border-white/10 bg-white/[0.04] text-slate-300 hover:border-violet-400/45 hover:bg-white/[0.08] hover:text-white'
        }`}
      >
        <ArrowDownToLine
          className={`h-3.5 w-3.5 ${isAnyProgressing ? 'animate-bounce text-amber-300' : ''}`}
        />
        {badgeNumber > 0 && (
          <span
            id="desktopDownloadsBadge"
            className="inline-flex min-w-[16px] items-center justify-center rounded-md bg-amber-500 px-1 text-[10px] font-extrabold leading-4 text-slate-950 tabular-nums"
          >
            {badgeNumber}
          </span>
        )}
      </button>

      {/* Auto-Appearing Top Download Toast Notification (portaled to body & clamped inside viewport) */}
      {activeToast &&
        !popoverOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            id="desktopDownloadToast"
            dir={isAr ? 'rtl' : 'ltr'}
            onMouseEnter={() => {
              toastHoverRef.current = true;
              if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
            }}
            onMouseLeave={() => {
              toastHoverRef.current = false;
              if (activeToast.state !== 'progressing') scheduleToastDismiss(3500);
            }}
            style={{
              position: 'fixed',
              top: `${floatingCoords.top}px`,
              left: `${floatingCoords.toastLeft}px`,
              width: `${floatingCoords.toastWidth}px`,
              zIndex: 9999,
            }}
            className="rounded-xl border border-amber-400/40 bg-[#121521]/95 p-3 shadow-2xl backdrop-blur-md"
          >
          <div className="flex items-start justify-between gap-2.5">
            <div className="flex items-start gap-2.5 min-w-0">
              <div
                className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${
                  activeToast.state === 'completed'
                    ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
                    : activeToast.state === 'interrupted'
                    ? 'border-rose-400/40 bg-rose-500/15 text-rose-300'
                    : 'border-amber-400/40 bg-amber-500/15 text-amber-300'
                }`}
              >
                {activeToast.state === 'completed' ? (
                  <CheckCircle2 className="h-4 w-4" />
                ) : activeToast.state === 'interrupted' ? (
                  <AlertCircle className="h-4 w-4" />
                ) : (
                  <Loader2 className="h-4 w-4 animate-spin" />
                )}
              </div>

              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold text-white">
                  {activeToast.state === 'completed'
                    ? isAr
                      ? 'تم تنزيل الملف بنجاح'
                      : 'Download complete'
                    : activeToast.state === 'interrupted'
                    ? isAr
                      ? 'توقف التنزيل'
                      : 'Download interrupted'
                    : isAr
                    ? 'جارٍ تنزيل الملف...'
                    : 'Downloading file...'}
                </div>
                <div
                  className="mt-0.5 truncate text-[11px] font-semibold text-amber-200/90"
                  title={activeToast.fileName}
                >
                  {activeToast.fileName}
                </div>
                {(activeToast.totalBytes > 0 || activeToast.receivedBytes > 0) && (
                  <div className="mt-0.5 text-[10px] font-mono text-slate-400 tabular-nums">
                    {formatByteSize(activeToast.receivedBytes || activeToast.totalBytes)}
                  </div>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setActiveToast(null)}
              className="rounded-md p-1 text-slate-400 hover:bg-white/10 hover:text-white bg-transparent border-0 cursor-pointer shrink-0"
              aria-label={isAr ? 'إغلاق الإشعار' : 'Dismiss'}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          {activeToast.state === 'progressing' && activeToast.totalBytes > 0 && (
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full bg-amber-400 transition-all duration-150"
                style={{
                  width: `${Math.min(
                    100,
                    Math.round((activeToast.receivedBytes / activeToast.totalBytes) * 100)
                  )}%`,
                }}
              />
            </div>
          )}

          {activeToast.state === 'completed' && (
            <div className="mt-2.5 flex items-center gap-2 border-t border-white/8 pt-2">
              <button
                type="button"
                id="desktopDownloadToastOpenFileBtn"
                onClick={() => handleOpenFile(activeToast)}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-amber-500 px-2.5 py-1.5 text-[11px] font-extrabold text-slate-950 hover:bg-amber-400 transition cursor-pointer border-0"
                title={isAr ? 'فتح الملف مباشرة' : 'Open file directly'}
              >
                <ArrowUpRight className="h-3.5 w-3.5" />
                {isAr ? 'فتح الملف' : 'Open File'}
              </button>
              <button
                type="button"
                id="desktopDownloadToastOpenFolderBtn"
                onClick={() => handleShowInFolder(activeToast)}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-white/6 px-2.5 py-1.5 text-[11px] font-bold text-slate-100 hover:bg-white/12 transition cursor-pointer"
                title={isAr ? 'إظهار الملف في المجلد' : 'Show in folder'}
              >
                <FolderOpen className="h-3.5 w-3.5 text-amber-300" />
                {isAr ? 'فتح المجلد' : 'Open Folder'}
              </button>
            </div>
          )}

          {statusHint && (
            <div className="mt-2 rounded-md border border-amber-400/25 bg-amber-500/10 px-2 py-1 text-[10px] text-amber-200 leading-relaxed">
              {statusHint}
            </div>
          )}
          </div>,
          document.body
        )}

      {/* Downloads Popover Menu (portaled to body & clamped inside viewport) */}
      {popoverOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <>
            <div
              onClick={() => setPopoverOpen(false)}
              className="fixed inset-0 z-[9990]"
            />
            <div
              id="desktopDownloadsPopover"
              dir={isAr ? 'rtl' : 'ltr'}
              style={{
                position: 'fixed',
                top: `${floatingCoords.top}px`,
                left: `${floatingCoords.popoverLeft}px`,
                width: `${floatingCoords.popoverWidth}px`,
                zIndex: 9995,
              }}
              className="flex max-h-[calc(100vh-80px)] flex-col rounded-xl border border-white/15 bg-[#111420] shadow-2xl overflow-hidden"
            >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/8 bg-[#161927] px-3.5 py-2.5">
              <div className="flex items-center gap-2">
                <ArrowDownToLine className="h-4 w-4 text-amber-400" />
                <span className="text-xs font-extrabold text-white">
                  {isAr ? 'التنزيلات الأخيرة' : 'Recent Downloads'}
                </span>
                <span className="rounded-md bg-white/8 px-1.5 py-0.5 text-[10px] font-mono text-slate-300 tabular-nums">
                  {downloads.length}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                {downloads.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setDownloads([])}
                    className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[10px] font-semibold text-slate-400 hover:bg-white/8 hover:text-rose-300 bg-transparent border-0 cursor-pointer"
                    title={isAr ? 'مسح القائمة' : 'Clear list'}
                  >
                    <Trash2 className="h-3 w-3" />
                    {isAr ? 'مسح' : 'Clear'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setPopoverOpen(false)}
                  className="rounded-md p-1 text-slate-400 hover:bg-white/10 hover:text-white bg-transparent border-0 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Downloads List */}
            <div className="min-h-0 flex-1 max-h-[320px] overflow-y-auto divide-y divide-white/6">
              {downloads.length === 0 ? (
                <div className="px-4 py-8 text-center space-y-1.5">
                  <ArrowDownToLine className="mx-auto h-6 w-6 text-slate-600" />
                  <div className="text-xs font-semibold text-slate-400">
                    {isAr ? 'لا توجد تنزيلات في هذه الجلسة بعد' : 'No downloads in this session yet'}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {isAr
                      ? 'أي ملف تصدّره سيُنزل تلقائياً ويظهر هنا لفتحه أو فتح مجلده فوراً.'
                      : 'Exported files download automatically and appear here for 1-click open.'}
                  </div>
                </div>
              ) : (
                downloads.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2.5 px-3.5 py-2.5 hover:bg-white/[0.03] transition"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {item.state === 'completed' ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                      ) : item.state === 'interrupted' ? (
                        <AlertCircle className="h-4 w-4 text-rose-400 shrink-0" />
                      ) : (
                        <Loader2 className="h-4 w-4 animate-spin text-amber-400 shrink-0" />
                      )}
                      <div className="min-w-0">
                        <div
                          className="truncate text-xs font-bold text-slate-100"
                          title={item.fileName}
                        >
                          {item.fileName}
                        </div>
                        <div className="flex items-center gap-2 text-[10px] font-mono text-slate-400 tabular-nums">
                          {item.receivedBytes > 0 && (
                            <span>{formatByteSize(item.receivedBytes)}</span>
                          )}
                          <span>{formatShortTime(item.timestamp, isAr)}</span>
                        </div>
                      </div>
                    </div>

                    {item.state === 'completed' && (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleOpenFile(item)}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-amber-400/35 bg-amber-500/15 text-amber-300 hover:bg-amber-500 hover:text-slate-950 transition cursor-pointer"
                          title={isAr ? 'فتح الملف مباشرة' : 'Open file'}
                        >
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleShowInFolder(item)}
                          className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-white/12 bg-white/6 text-slate-200 hover:border-amber-400/50 hover:text-amber-200 transition cursor-pointer"
                          title={isAr ? 'إظهار الملف في المجلد' : 'Show in folder'}
                        >
                          <FolderOpen className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>

            {statusHint && (
              <div className="border-t border-white/8 bg-amber-500/10 px-3.5 py-2 text-[11px] text-amber-200 leading-relaxed">
                {statusHint}
              </div>
            )}

            {/* Footer */}
            <div className="border-t border-white/8 bg-[#141724] px-3.5 py-2">
              <button
                type="button"
                id="desktopOpenDownloadsFolderBtn"
                onClick={handleOpenDownloadsRoot}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-white/12 bg-white/5 px-3 py-1.5 text-[11px] font-bold text-slate-200 hover:bg-white/10 hover:text-white transition cursor-pointer"
              >
                <FolderOpen className="h-3.5 w-3.5 text-amber-400" />
                {isAr ? 'فتح مجلد التنزيلات (Downloads)' : 'Open Downloads Folder'}
              </button>
            </div>
          </div>
          </>,
          document.body
        )}
    </div>
  );
};
