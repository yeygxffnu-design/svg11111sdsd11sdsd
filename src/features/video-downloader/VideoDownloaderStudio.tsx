import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardPaste,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Film,
  Loader2,
  Music,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  Settings,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
  X,
  XCircle,
  Zap,
} from 'lucide-react';
import {
  AnalyzedVideoInfo,
  DownloaderAudioFormat,
  DownloaderBrowserCookies,
  DownloaderMode,
  VideoDownloadJob,
  VideoDownloaderStatusResponse,
  extractFirstHttpUrlFromText,
  formatDownloaderBytes,
  formatDownloaderDuration,
  sanitizeDownloaderUrlForDisplay,
} from '../../utils/videoDownloaderUtils';
import { useViewResourceFocus } from '../../utils/resourceFocusManager';

interface VideoDownloaderStudioProps {
  isAr: boolean;
  active?: boolean;
}

const BROWSER_COOKIE_OPTIONS: Array<{ value: DownloaderBrowserCookies; labelAr: string; labelEn: string }> = [
  {
    value: '',
    labelAr: 'تلقائي ذكي (يكتشف المتصفح والمنصة تلقائياً)',
    labelEn: 'Smart Auto (auto-detects browser & platform)',
  },
  { value: 'chrome', labelAr: 'Google Chrome', labelEn: 'Google Chrome' },
  { value: 'edge', labelAr: 'Microsoft Edge', labelEn: 'Microsoft Edge' },
  { value: 'firefox', labelAr: 'Mozilla Firefox', labelEn: 'Mozilla Firefox' },
  { value: 'brave', labelAr: 'Brave Browser', labelEn: 'Brave Browser' },
  { value: 'opera', labelAr: 'Opera', labelEn: 'Opera' },
  { value: 'safari', labelAr: 'Safari', labelEn: 'Safari' },
];

function triggerImmediateBrowserDownload(downloadUrl: string, fileName?: string): void {
  if (typeof document === 'undefined' || !downloadUrl) return;
  const link = document.createElement('a');
  link.href = downloadUrl;
  link.download = fileName || 'video.mp4';
  link.rel = 'noopener';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  window.setTimeout(() => {
    try {
      link.remove();
    } catch {
      // ignore cleanup error
    }
  }, 1500);
}

export const VideoDownloaderStudio: React.FC<VideoDownloaderStudioProps> = ({ isAr, active = true }) => {
  const [urlInput, setUrlInput] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [startingDownload, setStartingDownload] = useState(false);
  const [analyzeError, setAnalyzeError] = useState('');
  const [info, setInfo] = useState<AnalyzedVideoInfo | null>(null);

  const [mode, setMode] = useState<DownloaderMode>('video');
  const [selectedQualityId, setSelectedQualityId] = useState<string>('best');
  const [selectedAudioFormat, setSelectedAudioFormat] = useState<DownloaderAudioFormat>('mp3');

  const [statusInfo, setStatusInfo] = useState<VideoDownloaderStatusResponse | null>(null);
  const [jobs, setJobs] = useState<VideoDownloadJob[]>([]);
  const [history, setHistory] = useState<VideoDownloadJob[]>([]);

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [browserCookies, setBrowserCookies] = useState<DownloaderBrowserCookies>('');
  const [maxConcurrent, setMaxConcurrent] = useState<number>(2);
  const [cookiesText, setCookiesText] = useState<string>('');
  const [savingConfig, setSavingConfig] = useState(false);
  const [updatingEngine, setUpdatingEngine] = useState(false);

  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [previewJob, setPreviewJob] = useState<VideoDownloadJob | null>(null);
  const [sendingToConverterId, setSendingToConverterId] = useState<string | null>(null);
  const [extractingAudioId, setExtractingAudioId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const toastTimerRef = useRef<number | null>(null);
  const autoDownloadIdsRef = useRef<Set<string>>(new Set());
  const alreadyAutoDownloadedRef = useRef<Set<string>>(new Set());
  const lastAutoAnalyzedUrlRef = useRef<string>('');
  const activeQueueCountRef = useRef<number>(0);

  const showToast = useCallback((type: 'ok' | 'err', text: string) => {
    setToast({ type, text });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 4500);
  }, []);

  const processIncomingSnapshot = useCallback(
    (nextJobs: VideoDownloadJob[], nextHistory: VideoDownloadJob[]) => {
      setJobs(nextJobs);
      setHistory(nextHistory);

      const runningCount = nextJobs.filter(
        (j) => j.status === 'queued' || j.status === 'downloading' || j.status === 'merging'
      ).length;
      activeQueueCountRef.current = runningCount;

      if (autoDownloadIdsRef.current.size > 0) {
        const combined = [...nextHistory, ...nextJobs];
        for (const jobId of Array.from(autoDownloadIdsRef.current)) {
          const match = combined.find((item) => item.id === jobId);
          if (!match) continue;
          if (match.status === 'completed' && match.downloadUrl) {
            autoDownloadIdsRef.current.delete(jobId);
            if (!alreadyAutoDownloadedRef.current.has(jobId)) {
              alreadyAutoDownloadedRef.current.add(jobId);
              triggerImmediateBrowserDownload(match.downloadUrl, match.fileName || match.title);
              showToast(
                'ok',
                isAr
                  ? `بدأ حفظ "${match.fileName || match.title}" على جهازك فوراً!`
                  : `Saving "${match.fileName || match.title}" to your device now!`
              );
            }
          } else if (match.status === 'error' || match.status === 'canceled') {
            autoDownloadIdsRef.current.delete(jobId);
            if (match.status === 'error' && match.error) {
              showToast('err', match.error);
            }
          }
        }
      }
    },
    [isAr, showToast]
  );

  const fetchStatusAndState = useCallback(async () => {
    try {
      const [statusRes, stateRes] = await Promise.all([
        fetch('/api/video-downloader/status', { cache: 'no-store' }),
        fetch('/api/video-downloader/state', { cache: 'no-store' }),
      ]);
      if (statusRes.ok) {
        const st = (await statusRes.json()) as VideoDownloaderStatusResponse;
        if (st?.ok) {
          setStatusInfo(st);
          setBrowserCookies(st.browser || '');
          setMaxConcurrent(st.maxConcurrent || 2);
        }
      }
      if (stateRes.ok) {
        const snap = await stateRes.json();
        if (snap?.ok) {
          processIncomingSnapshot(
            Array.isArray(snap.jobs) ? snap.jobs : [],
            Array.isArray(snap.history) ? snap.history : []
          );
        }
      }
    } catch {
      // ignore transient network errors
    }
  }, [processIncomingSnapshot]);

  const didInitialFetchRef = useRef(false);

  const activeQueueJobs = useMemo(
    () =>
      jobs.filter(
        (j) => j.status === 'queued' || j.status === 'downloading' || j.status === 'merging'
      ),
    [jobs]
  );

  const activeDownloaderJobs =
    activeQueueJobs.length +
    (analyzing ? 1 : 0) +
    (startingDownload ? 1 : 0) +
    (updatingEngine ? 1 : 0) +
    (extractingAudioId ? 1 : 0);

  useViewResourceFocus(
    'video-downloader',
    activeDownloaderJobs,
    Boolean(info || urlInput.trim() || jobs.length > 0 || history.length > 0)
  );

  const shouldMonitorLive = active || activeDownloaderJobs > 0 || autoDownloadIdsRef.current.size > 0;

  useEffect(() => {
    if (!didInitialFetchRef.current || active) {
      didInitialFetchRef.current = true;
      void fetchStatusAndState();
    }
    if (!shouldMonitorLive) {
      return;
    }

    let es: EventSource | null = null;
    if (typeof EventSource !== 'undefined') {
      try {
        es = new EventSource('/api/video-downloader/events');
        es.addEventListener('state', (ev) => {
          try {
            const parsed = JSON.parse((ev as MessageEvent).data);
            if (parsed?.ok) {
              processIncomingSnapshot(
                Array.isArray(parsed.jobs) ? parsed.jobs : [],
                Array.isArray(parsed.history) ? parsed.history : []
              );
            }
          } catch {
            // ignore parse error
          }
        });
      } catch {
        // fall back to polling
      }
    }

    const fastPollTimer = window.setInterval(() => {
      if (
        activeQueueCountRef.current > 0 ||
        autoDownloadIdsRef.current.size > 0 ||
        !es ||
        es.readyState === EventSource.CLOSED
      ) {
        void fetch('/api/video-downloader/state', { cache: 'no-store' })
          .then((r) => (r.ok ? r.json() : null))
          .then((snap) => {
            if (snap?.ok) {
              processIncomingSnapshot(
                Array.isArray(snap.jobs) ? snap.jobs : [],
                Array.isArray(snap.history) ? snap.history : []
              );
            }
          })
          .catch(() => {});
      }
    }, 800);

    return () => {
      if (es) es.close();
      window.clearInterval(fastPollTimer);
    };
  }, [active, shouldMonitorLive, fetchStatusAndState, processIncomingSnapshot]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const selectedQualityObj = useMemo(() => {
    if (!info || !info.videoQualities.length) return null;
    return (
      info.videoQualities.find((q) => q.id === selectedQualityId) || info.videoQualities[0]
    );
  }, [info, selectedQualityId]);

  const analyzeUrlNow = useCallback(
    async (rawUrl: string) => {
      const cleaned = extractFirstHttpUrlFromText(rawUrl);
      if (!cleaned) {
        setAnalyzeError(isAr ? 'يرجى لصق رابط فيديو صالح أولاً.' : 'Please paste a video URL first.');
        return;
      }

      lastAutoAnalyzedUrlRef.current = cleaned;
      setUrlInput(cleaned);
      setAnalyzing(true);
      setAnalyzeError('');
      try {
        const res = await fetch('/api/video-downloader/analyze', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: cleaned, browser: browserCookies }),
        });
        const data = await res.json();
        if (!data?.ok || !data?.info) {
          setInfo(null);
          setAnalyzeError(
            data?.error || (isAr ? 'تعذّر فحص الرابط.' : 'Failed to analyze this link.')
          );
          return;
        }
        const nextInfo = data.info as AnalyzedVideoInfo;
        setInfo(nextInfo);
        setSelectedQualityId(nextInfo.videoQualities[0]?.id || 'best');
        void fetchStatusAndState();
      } catch {
        setAnalyzeError(
          isAr
            ? 'حدث خطأ في الاتصال بالخادم أثناء فحص الرابط.'
            : 'Network error while analyzing the URL.'
        );
      } finally {
        setAnalyzing(false);
      }
    },
    [browserCookies, fetchStatusAndState, isAr]
  );

  const handlePasteFromClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      const extracted = extractFirstHttpUrlFromText(text);
      if (extracted) {
        setUrlInput(extracted);
        setAnalyzeError('');
        if (/^https?:\/\//i.test(extracted)) {
          void analyzeUrlNow(extracted);
        }
      }
    } catch {
      showToast(
        'err',
        isAr
          ? 'تعذّر قراءة الحافظة تلقائياً، الصق الرابط يدوياً بـ Ctrl+V.'
          : 'Could not read clipboard automatically; paste manually with Ctrl+V.'
      );
    }
  };

  const handleAnalyzeSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    await analyzeUrlNow(urlInput);
  };

  const handleStartDownload = async (
    directUrlOverride?: string,
    modeOverride?: DownloaderMode,
    audioFmtOverride?: DownloaderAudioFormat
  ) => {
    const rawTarget = directUrlOverride || info?.url || urlInput;
    const targetUrl = extractFirstHttpUrlFromText(rawTarget);
    if (!targetUrl) {
      setAnalyzeError(isAr ? 'الصق رابط فيديو أولاً.' : 'Paste a video URL first.');
      return;
    }

    const effectiveMode: DownloaderMode = modeOverride || mode;
    const effectiveAudioFmt: DownloaderAudioFormat = audioFmtOverride || selectedAudioFormat;

    setStartingDownload(true);
    setAnalyzeError('');
    try {
      const isMatchingAnalyzedInfo =
        info &&
        (info.url === targetUrl || extractFirstHttpUrlFromText(urlInput) === targetUrl);
      const qualityObj = isMatchingAnalyzedInfo ? selectedQualityObj : null;
      const payload = {
        url: targetUrl,
        mode: effectiveMode,
        formatSelector:
          qualityObj?.formatSelector ||
          'bestvideo[ext=mp4]+bestaudio[ext=m4a]/bestvideo+bestaudio/best[ext=mp4]/best',
        qualityLabel:
          effectiveMode === 'audio'
            ? effectiveAudioFmt.toUpperCase()
            : qualityObj?.label || (isAr ? 'أفضل جودة متاحة (تلقائي)' : 'Best Available Quality'),
        audioFormat: effectiveAudioFmt,
        title: isMatchingAnalyzedInfo && info?.title ? info.title : 'Video',
        thumbnail: isMatchingAnalyzedInfo && info?.thumbnail ? info.thumbnail : '',
        extractor: isMatchingAnalyzedInfo && info?.extractor ? info.extractor : '',
        browser: browserCookies,
      };
      const res = await fetch('/api/video-downloader/download', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!data?.ok || !data?.job?.id) {
        setAnalyzeError(
          data?.error || (isAr ? 'تعذّر بدء التنزيل.' : 'Failed to start download.')
        );
        return;
      }
      autoDownloadIdsRef.current.add(data.job.id);
      activeQueueCountRef.current += 1;
      showToast(
        'ok',
        data.deduplicated
          ? isAr
            ? 'هذا الملف قيد التنزيل بالفعل الآن — انتظر لحظة وسيُحفظ تلقائياً.'
            : 'This file is already downloading — it will save automatically once ready.'
          : effectiveMode === 'audio'
            ? isAr
              ? `جارٍ استخراج الصوت (${effectiveAudioFmt.toUpperCase()}) وحفظه تلقائياً على جهازك...`
              : `Extracting audio (${effectiveAudioFmt.toUpperCase()}) — saving automatically...`
            : isAr
              ? 'جارٍ تنزيل الفيديو بأعلى توافق (MP4 H.264) وحفظه تلقائياً على جهازك...'
              : 'Downloading universal H.264 MP4 — saving automatically to your device...'
      );
      void fetchStatusAndState();
    } catch {
      setAnalyzeError(isAr ? 'تعذّر الاتصال بالخادم.' : 'Failed to reach server.');
    } finally {
      setStartingDownload(false);
    }
  };

  const handleExtractAudioFromHistory = async (item: VideoDownloadJob, fmt: DownloaderAudioFormat = 'mp3') => {
    if (extractingAudioId) return;
    setExtractingAudioId(item.id);
    try {
      const res = await fetch(`/api/video-downloader/history/${encodeURIComponent(item.id)}/extract-audio`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ audioFormat: fmt }),
      });
      const data = await res.json();
      if (!data?.ok || !data?.job?.downloadUrl) {
        showToast('err', data?.error || (isAr ? 'تعذّر استخراج الصوت من هذا الفيديو.' : 'Failed to extract audio.'));
        return;
      }
      triggerImmediateBrowserDownload(data.job.downloadUrl, data.job.fileName || `${item.title}.${fmt}`);
      showToast(
        'ok',
        isAr
          ? `تم استخراج الصوت (${fmt.toUpperCase()}) وبدأ حفظه على جهازك فوراً!`
          : `Audio (${fmt.toUpperCase()}) extracted and downloading now!`
      );
      void fetchStatusAndState();
    } catch {
      showToast('err', isAr ? 'تعذّر الاتصال بالخادم أثناء استخراج الصوت.' : 'Network error extracting audio.');
    } finally {
      setExtractingAudioId(null);
    }
  };

  const handleCancelJob = async (id: string) => {
    autoDownloadIdsRef.current.delete(id);
    try {
      await fetch(`/api/video-downloader/jobs/${encodeURIComponent(id)}/cancel`, {
        method: 'POST',
      });
      void fetchStatusAndState();
    } catch {
      // ignore
    }
  };

  const handleRetryJob = async (item: VideoDownloadJob) => {
    try {
      const res = await fetch('/api/video-downloader/download', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: item.url,
          mode: item.mode,
          formatSelector: item.formatSelector,
          qualityLabel: item.qualityLabel,
          audioFormat: item.audioFormat,
          title: item.title,
          thumbnail: item.thumbnail,
          extractor: item.extractor,
          browser: browserCookies,
        }),
      });
      const data = await res.json();
      if (data?.ok && data?.job?.id) {
        autoDownloadIdsRef.current.add(data.job.id);
        activeQueueCountRef.current += 1;
        showToast(
          'ok',
          isAr
            ? 'تمت إعادة المحاولة وسيُحفظ الملف تلقائياً فور الاكتمال.'
            : 'Retrying — file will save automatically once complete.'
        );
        void fetchStatusAndState();
      }
    } catch {
      showToast('err', isAr ? 'تعذّرت إعادة المحاولة.' : 'Retry failed.');
    }
  };

  const handleDeleteHistoryItem = async (id: string) => {
    try {
      await fetch(`/api/video-downloader/history/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      if (previewJob?.id === id) setPreviewJob(null);
      void fetchStatusAndState();
    } catch {
      // ignore
    }
  };

  const handleClearHistory = async () => {
    try {
      await fetch('/api/video-downloader/history/clear', { method: 'POST' });
      setPreviewJob(null);
      showToast('ok', isAr ? 'تم مسح سجل التنزيلات بنجاح.' : 'Download history cleared.');
      void fetchStatusAndState();
    } catch {
      showToast('err', isAr ? 'تعذّر مسح السجل.' : 'Failed to clear history.');
    }
  };

  const handleCopyUrl = async (job: VideoDownloadJob) => {
    try {
      await navigator.clipboard.writeText(job.url);
      setCopiedId(job.id);
      setTimeout(() => setCopiedId((prev) => (prev === job.id ? null : prev)), 1800);
    } catch {
      // ignore
    }
  };

  const handleSendToConverter = async (job: VideoDownloadJob) => {
    if (!job.downloadUrl || sendingToConverterId) return;
    setSendingToConverterId(job.id);
    try {
      const res = await fetch(job.downloadUrl);
      if (!res.ok) throw new Error('Failed to load downloaded file');
      const blob = await res.blob();
      const fileName = job.fileName || `${job.title || 'video'}.mp4`;
      const file = new File([blob], fileName, {
        type: job.mimeType || blob.type || 'video/mp4',
        lastModified: Date.now(),
      });
      const convertNavBtn = document.querySelector('[data-v="convert"]') as HTMLElement | null;
      convertNavBtn?.click();
      const mt = (window as unknown as { MotionTools?: { load?: (f: File) => void } }).MotionTools;
      if (mt && typeof mt.load === 'function') {
        mt.load(file);
        showToast(
          'ok',
          isAr
            ? `تم فتح "${fileName}" في محوّل ومعالجة الهدايا.`
            : `Opened "${fileName}" in Motion Converter.`
        );
      }
    } catch {
      showToast(
        'err',
        isAr
          ? 'تعذّر إرسال الملف إلى المحوّل.'
          : 'Could not send file to Motion Converter.'
      );
    } finally {
      setSendingToConverterId(null);
    }
  };

  const handleSaveConfig = async (clearCookies = false) => {
    setSavingConfig(true);
    try {
      const res = await fetch('/api/video-downloader/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          browser: browserCookies,
          maxConcurrent,
          ...(clearCookies
            ? { clearCookies: true }
            : cookiesText.trim()
              ? { cookiesText: cookiesText.trim() }
              : {}),
        }),
      });
      const data = await res.json();
      if (data?.ok) {
        if (clearCookies || cookiesText.trim()) setCookiesText('');
        showToast(
          'ok',
          clearCookies
            ? isAr
              ? 'تم حذف ملف الكوكيز وحفظ الإعدادات.'
              : 'Cookies cleared and settings saved.'
            : isAr
              ? 'تم حفظ إعدادات منزّل بنجاح.'
              : 'Settings saved.'
        );
        void fetchStatusAndState();
      }
    } catch {
      showToast('err', isAr ? 'تعذّر حفظ الإعدادات.' : 'Failed to save settings.');
    } finally {
      setSavingConfig(false);
    }
  };

  const handleCookiesFileUpload = async (file: File | null | undefined) => {
    if (!file) return;
    if (file.size > 512 * 1024) {
      showToast(
        'err',
        isAr ? 'حجم ملف cookies.txt كبير جداً (الحد الأقصى 512 كيلوبايت).' : 'cookies.txt file is too large (max 512 KB).'
      );
      return;
    }
    setSavingConfig(true);
    try {
      const text = (await file.text()).trim();
      if (!text) {
        showToast('err', isAr ? 'الملف المختار فارغ.' : 'The selected file is empty.');
        return;
      }
      const res = await fetch('/api/video-downloader/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          browser: browserCookies,
          maxConcurrent,
          cookiesText: text,
        }),
      });
      const data = await res.json();
      if (data?.ok) {
        setCookiesText('');
        setAnalyzeError('');
        setSettingsOpen(false);
        void fetchStatusAndState();
        showToast(
          'ok',
          urlInput.trim()
            ? isAr
              ? 'تم حفظ cookies.txt بنجاح — جارٍ إعادة فحص الرابط تلقائياً...'
              : 'Saved cookies.txt — re-analyzing link automatically...'
            : isAr
              ? 'تم رفع وحفظ ملف cookies.txt بنجاح.'
              : 'Uploaded and saved cookies.txt.'
        );
        if (urlInput.trim()) {
          lastAutoAnalyzedUrlRef.current = '';
          void analyzeUrlNow(urlInput);
        }
      } else {
        showToast('err', data?.error || (isAr ? 'تعذّر حفظ ملف الكوكيز.' : 'Failed to save cookies file.'));
      }
    } catch {
      showToast('err', isAr ? 'تعذّر قراءة أو حفظ ملف cookies.txt.' : 'Could not read or save cookies.txt.');
    } finally {
      setSavingConfig(false);
    }
  };

  const handleUpdateEngine = async () => {
    setUpdatingEngine(true);
    try {
      const res = await fetch('/api/video-downloader/engine/update', { method: 'POST' });
      const data = await res.json();
      if (data?.ok) {
        showToast(
          'ok',
          isAr
            ? `تم تحديث محرك yt-dlp بنجاح (${data.ytdlpVersion || ''}).`
            : `Updated yt-dlp successfully (${data.ytdlpVersion || ''}).`
        );
        void fetchStatusAndState();
      } else {
        showToast('err', data?.error || (isAr ? 'فشل تحديث المحرك.' : 'Engine update failed.'));
      }
    } catch {
      showToast('err', isAr ? 'فشل الاتصال بالخادم.' : 'Network error updating engine.');
    } finally {
      setUpdatingEngine(false);
    }
  };

  const safePreviewThumb = info?.thumbnail ? sanitizeDownloaderUrlForDisplay(info.thumbnail) : '';

  return (
    <div
      id="videoDownloaderStudioRoot"
      dir={isAr ? 'rtl' : 'ltr'}
      className="h-full w-full overflow-y-auto overflow-x-hidden scroll-smooth bg-[#090b12] text-slate-100"
    >
      <div className="mx-auto max-w-5xl space-y-5 px-4 pt-5 pb-24 sm:px-6 lg:px-8">
        {/* Header Bar — Munazzil Classic */}
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/10 bg-[#101423] p-5 shadow-xl">
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-cyan-400/35 bg-gradient-to-br from-cyan-500/25 via-indigo-500/25 to-violet-600/25 text-cyan-300 shadow-lg shadow-cyan-500/10">
              <Download className="h-6 w-6" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg font-extrabold tracking-tight text-white sm:text-xl">
                  {isAr ? 'منزّل — Video Downloader' : 'Munazzil — Video Downloader'}
                </h1>
                <span className="rounded-md border border-cyan-400/30 bg-cyan-500/15 px-2 py-0.5 text-[11px] font-bold text-cyan-200">
                  yt-dlp + FFmpeg
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-400 sm:text-[13px]">
                {isAr
                  ? 'الصق أي رابط فيديو وسيتعرّف عليه فوراً — اضغط «تنزيل الآن» ليبدأ التحميل وحفظ الملف مباشرة على جهازك.'
                  : 'Paste any video link to auto-detect qualities — click Download Now to immediately download & save directly to your device.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void fetchStatusAndState()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs font-bold text-slate-200 transition hover:border-white/25 hover:bg-white/10 cursor-pointer"
              title={isAr ? 'تحديث الحالة' : 'Refresh status'}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{isAr ? 'تحديث' : 'Refresh'}</span>
            </button>
            <button
              type="button"
              id="videoDownloaderSettingsBtn"
              onClick={() => setSettingsOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-violet-400/35 bg-violet-500/15 px-3.5 py-2 text-xs font-extrabold text-violet-100 transition hover:bg-violet-500/25 cursor-pointer"
            >
              <Settings className="h-3.5 w-3.5" />
              <span>{isAr ? 'الإعدادات' : 'Settings'}</span>
            </button>
          </div>
        </div>

        {/* Toast Notification */}
        {toast && (
          <div
            className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs font-bold shadow-lg ${
              toast.type === 'ok'
                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-100'
                : 'border-rose-500/40 bg-rose-500/15 text-rose-100'
            }`}
          >
            <div className="flex items-center gap-2">
              {toast.type === 'ok' ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-300" />
              ) : (
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-300" />
              )}
              <span>{toast.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="rounded p-1 text-current opacity-70 hover:opacity-100 bg-transparent border-0 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* URL Input, Auto-Analyze on Paste & Instant Download Bar */}
        <form
          onSubmit={(e) => void handleAnalyzeSubmit(e)}
          className="rounded-2xl border border-white/10 bg-[#101423] p-5 shadow-xl space-y-4"
        >
          <div className="flex flex-col gap-2.5 lg:flex-row">
            <div className="relative flex-1">
              <input
                id="videoDownloaderUrlInput"
                type="text"
                dir="ltr"
                value={urlInput}
                onChange={(e) => {
                  setUrlInput(e.target.value);
                  if (analyzeError) setAnalyzeError('');
                }}
                onPaste={(e) => {
                  const pasted = e.clipboardData?.getData('text') || '';
                  const extracted = extractFirstHttpUrlFromText(pasted);
                  if (
                    extracted &&
                    /^https?:\/\//i.test(extracted) &&
                    extracted !== lastAutoAnalyzedUrlRef.current
                  ) {
                    e.preventDefault();
                    setUrlInput(extracted);
                    setAnalyzeError('');
                    void analyzeUrlNow(extracted);
                  }
                }}
                placeholder={
                  isAr
                    ? 'الصق أي رابط هنا (YouTube, Pinterest, TikTok, Instagram, Facebook, X, Vimeo, MP4...)'
                    : 'Paste any video link here (YouTube, Pinterest, TikTok, Instagram, Facebook, X, MP4...)'
                }
                className="w-full rounded-xl border border-white/15 bg-[#090c17] py-3.5 ps-4 pe-24 text-sm font-medium text-white placeholder-slate-500 outline-none transition focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/20"
              />
              <div className="absolute inset-y-0 end-2 flex items-center gap-1">
                {urlInput && (
                  <button
                    type="button"
                    onClick={() => {
                      setUrlInput('');
                      setInfo(null);
                      setAnalyzeError('');
                      lastAutoAnalyzedUrlRef.current = '';
                    }}
                    title={isAr ? 'مسح الرابط' : 'Clear URL'}
                    className="rounded-lg p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-white bg-transparent border-0 cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void handlePasteFromClipboard()}
                  title={isAr ? 'لصق وفحص فوري من الحافظة' : 'Paste & analyze from clipboard'}
                  className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-[11px] font-bold text-slate-200 transition hover:border-cyan-400/50 hover:bg-cyan-500/15 cursor-pointer"
                >
                  <ClipboardPaste className="h-3.5 w-3.5 text-cyan-300" />
                  <span>{isAr ? 'لصق' : 'Paste'}</span>
                </button>
              </div>
            </div>

            <div className="flex flex-wrap shrink-0 gap-2">
              <button
                type="submit"
                id="videoDownloaderAnalyzeBtn"
                disabled={analyzing}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-indigo-600 px-4 py-3.5 text-sm font-extrabold text-white shadow-lg shadow-cyan-500/20 transition hover:brightness-110 disabled:opacity-60 cursor-pointer border-0 lg:flex-initial"
              >
                {analyzing ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>{isAr ? 'جارٍ الفحص...' : 'Analyzing...'}</span>
                  </>
                ) : (
                  <>
                    <Search className="h-4 w-4" />
                    <span>{isAr ? 'فحص الرابط' : 'Analyze'}</span>
                  </>
                )}
              </button>

              <button
                type="button"
                id="videoDownloaderQuickDirectBtn"
                disabled={startingDownload || !urlInput.trim()}
                onClick={() => void handleStartDownload(urlInput, 'video')}
                title={
                  isAr
                    ? 'تنزيل الفيديو بصيغة MP4 متوافقة وحفظه على جهازك فوراً'
                    : 'Download & save universal MP4 video immediately'
                }
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 px-4 py-3.5 text-sm font-extrabold text-slate-950 shadow-lg shadow-emerald-500/20 transition hover:brightness-110 disabled:opacity-50 cursor-pointer border-0 lg:flex-initial"
              >
                {startingDownload ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Zap className="h-4 w-4" />
                )}
                <span>{isAr ? 'تنزيل فيديو' : 'Download Video'}</span>
              </button>

              <button
                type="button"
                id="videoDownloaderQuickAudioBtn"
                disabled={startingDownload || !urlInput.trim()}
                onClick={() => void handleStartDownload(urlInput, 'audio', 'mp3')}
                title={
                  isAr
                    ? 'تنزيل الصوت فقط بصيغة MP3 عالية الجودة وحفظه على جهازك فوراً'
                    : 'Extract & save MP3 audio immediately'
                }
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-500 to-fuchsia-600 px-4 py-3.5 text-sm font-extrabold text-white shadow-lg shadow-violet-500/20 transition hover:brightness-110 disabled:opacity-50 cursor-pointer border-0 lg:flex-initial"
              >
                {startingDownload ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Music className="h-4 w-4" />
                )}
                <span>{isAr ? 'تنزيل صوت MP3' : 'Download MP3'}</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-slate-400">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-semibold text-slate-300">
                {isAr ? 'يتعرف تلقائياً على:' : 'Auto-detects:'}
              </span>
              {[
                'YouTube',
                'Pinterest',
                'TikTok',
                'Instagram',
                'Facebook',
                'X / Twitter',
                'Vimeo',
                'Direct MP4',
                '+1000',
              ].map((plat) => (
                <span
                  key={plat}
                  className="rounded-md border border-white/8 bg-white/[0.04] px-2 py-0.5 text-[11px] text-slate-300"
                >
                  {plat}
                </span>
              ))}
            </div>
            {statusInfo && (
              <div className="flex items-center gap-2 text-[11px]">
                <span
                  className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-semibold ${
                    statusInfo.ffmpegFound
                      ? 'bg-emerald-500/15 text-emerald-300'
                      : 'bg-amber-500/15 text-amber-300'
                  }`}
                >
                  FFmpeg: {statusInfo.ffmpegFound ? (isAr ? 'جاهز' : 'Ready') : (isAr ? 'غير متوفر' : 'Missing')}
                </span>
                <span className="rounded-md bg-white/5 px-2 py-0.5 font-mono text-slate-300">
                  yt-dlp: {statusInfo.ytdlpFound ? statusInfo.ytdlpVersion : isAr ? 'تلقائي' : 'Auto'}
                </span>
              </div>
            )}
          </div>

          {analyzeError && (
            <div className="flex flex-col gap-2.5 rounded-xl border border-rose-500/40 bg-rose-500/12 px-4 py-3 text-xs font-semibold text-rose-200 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" />
                <span>{analyzeError}</span>
              </div>
              {/cookies|كوكيز|تسجيل الدخول|sign in|login/i.test(analyzeError) && (
                <label className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-cyan-400/40 bg-cyan-500/20 px-3 py-1.5 text-[11px] font-extrabold text-cyan-100 transition hover:bg-cyan-500/30">
                  {savingConfig ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Upload className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {isAr ? 'رفع cookies.txt وإعادة المحاولة' : 'Upload cookies.txt & Retry'}
                  </span>
                  <input
                    type="file"
                    accept=".txt,text/plain"
                    disabled={savingConfig}
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.currentTarget.value = '';
                      void handleCookiesFileUpload(f);
                    }}
                  />
                </label>
              )}
            </div>
          )}
        </form>

        {/* Active Live Queue — Placed ABOVE History & Always Immediately Visible */}
        {activeQueueJobs.length > 0 && (
          <div
            id="videoDownloaderActiveQueue"
            className="rounded-2xl border border-emerald-500/35 bg-[#0f1726] p-4 shadow-xl space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-sm font-extrabold text-emerald-200">
                <Loader2 className="h-4 w-4 animate-spin text-emerald-400" />
                <span>
                  {isAr
                    ? `التنزيل الحالي (${activeQueueJobs.length}) — سيُحفظ الملف تلقائياً على جهازك فور الاكتمال`
                    : `Active Downloads (${activeQueueJobs.length}) — Auto-saving once complete`}
                </span>
              </h3>
            </div>

            <div className="space-y-2.5">
              {activeQueueJobs.map((job) => (
                <div
                  key={job.id}
                  className="rounded-xl border border-white/10 bg-[#090d18] p-3.5 space-y-2"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded bg-cyan-500/20 px-1.5 py-0.5 text-[10px] font-extrabold text-cyan-200">
                          {job.mode === 'audio' ? job.audioFormat.toUpperCase() : job.qualityLabel}
                        </span>
                        <span className="truncate text-xs font-extrabold text-white">
                          {job.title}
                        </span>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-3 text-[11px] text-slate-300 tabular-nums">
                        <span className="font-bold text-emerald-300">
                          {job.status === 'queued'
                            ? isAr
                              ? 'في قائمة الانتظار...'
                              : 'Queued...'
                            : job.status === 'merging'
                              ? isAr
                                ? 'جارٍ الدمج والتجهيز النهائي (99%)...'
                                : 'Merging & finalizing (99%)...'
                              : `${job.percent.toFixed(1)}%`}
                        </span>
                        {job.speedText && <span>• {job.speedText}</span>}
                        {job.etaText && (
                          <span className="inline-flex items-center gap-1">
                            • <Clock className="h-3 w-3" /> {job.etaText}
                          </span>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => void handleCancelJob(job.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/15 px-2.5 py-1.5 text-[11px] font-bold text-rose-200 transition hover:bg-rose-500/25 cursor-pointer"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      <span>{isAr ? 'إلغاء' : 'Cancel'}</span>
                    </button>
                  </div>

                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-emerald-400 via-cyan-400 to-indigo-400 transition-all duration-300"
                      style={{ width: `${Math.max(6, Math.min(100, job.percent))}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Analyzed Video Result & Quality Picker */}
        {info && (
          <div
            id="videoDownloaderAnalyzedCard"
            className="overflow-hidden rounded-2xl border border-cyan-500/30 bg-[#101423] shadow-2xl"
          >
            <div className="grid grid-cols-1 gap-5 p-5 lg:grid-cols-12">
              {/* Thumbnail & Meta */}
              <div className="space-y-3 lg:col-span-5">
                <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-white/10 bg-[#080b14]">
                  {safePreviewThumb ? (
                    <img
                      src={safePreviewThumb}
                      alt={info.title}
                      className="h-full w-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-slate-500">
                      <Film className="h-10 w-10" />
                      <span className="text-xs font-semibold">{info.extractor}</span>
                    </div>
                  )}
                  {info.durationSec > 0 && (
                    <span className="absolute bottom-2 end-2 rounded-md bg-black/80 px-2 py-0.5 font-mono text-xs font-bold text-white">
                      {formatDownloaderDuration(info.durationSec)}
                    </span>
                  )}
                  <span className="absolute top-2 start-2 rounded-md bg-cyan-600/90 px-2 py-0.5 text-[11px] font-extrabold text-white">
                    {info.extractor}
                  </span>
                </div>

                <div className="space-y-1.5">
                  <h2 className="text-sm font-extrabold leading-snug text-white sm:text-base">
                    {info.title}
                  </h2>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400">
                    <span>{info.uploader}</span>
                    {typeof info.viewCount === 'number' && info.viewCount > 0 && (
                      <span>
                        • {info.viewCount.toLocaleString()} {isAr ? 'مشاهدة' : 'views'}
                      </span>
                    )}
                    {sanitizeDownloaderUrlForDisplay(info.url) && (
                      <a
                        href={sanitizeDownloaderUrlForDisplay(info.url)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-cyan-300 hover:underline"
                      >
                        <span>{isAr ? 'فتح المصدر' : 'Source'}</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                </div>
              </div>

              {/* Mode + Quality Selector + Download CTA */}
              <div className="flex flex-col justify-between space-y-4 lg:col-span-7">
                <div className="space-y-4">
                  {/* Video vs Audio Toggle */}
                  <div className="grid grid-cols-2 gap-2 rounded-xl border border-white/10 bg-[#090c17] p-1.5">
                    <button
                      type="button"
                      onClick={() => setMode('video')}
                      className={`flex items-center justify-center gap-2 rounded-lg py-2.5 text-xs font-extrabold transition cursor-pointer border-0 ${
                        mode === 'video'
                          ? 'bg-gradient-to-r from-cyan-500 to-indigo-600 text-white shadow'
                          : 'bg-transparent text-slate-400 hover:text-white'
                      }`}
                    >
                      <Film className="h-4 w-4" />
                      <span>{isAr ? 'فيديو (MP4)' : 'Video (MP4)'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setMode('audio')}
                      className={`flex items-center justify-center gap-2 rounded-lg py-2.5 text-xs font-extrabold transition cursor-pointer border-0 ${
                        mode === 'audio'
                          ? 'bg-gradient-to-r from-violet-500 to-fuchsia-600 text-white shadow'
                          : 'bg-transparent text-slate-400 hover:text-white'
                      }`}
                    >
                      <Music className="h-4 w-4" />
                      <span>{isAr ? 'صوت فقط (MP3 / M4A)' : 'Audio Only (MP3 / M4A)'}</span>
                    </button>
                  </div>

                  {/* Quality Options Grid */}
                  {mode === 'video' ? (
                    <div className="space-y-2">
                      <div className="text-xs font-bold text-slate-300">
                        {isAr ? 'اختر جودة الفيديو:' : 'Select video quality:'}
                      </div>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {info.videoQualities.map((q) => {
                          const active = (selectedQualityObj?.id || 'best') === q.id;
                          return (
                            <button
                              key={q.id}
                              type="button"
                              onClick={() => setSelectedQualityId(q.id)}
                              className={`flex flex-col items-start rounded-xl border p-3 text-start transition cursor-pointer ${
                                active
                                  ? 'border-cyan-400 bg-cyan-500/15 text-white shadow-md shadow-cyan-500/10'
                                  : 'border-white/10 bg-[#0b0f1c] text-slate-300 hover:border-white/25'
                              }`}
                            >
                              <span className="text-xs font-extrabold">{q.label}</span>
                              {q.sublabel && (
                                <span className="mt-0.5 text-[11px] text-slate-400">
                                  {q.sublabel}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <div className="text-xs font-bold text-slate-300">
                        {isAr ? 'اختر صيغة الصوت:' : 'Select audio format:'}
                      </div>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {info.audioOptions.map((a) => {
                          const active = selectedAudioFormat === a.id;
                          return (
                            <button
                              key={a.id}
                              type="button"
                              onClick={() => setSelectedAudioFormat(a.id)}
                              className={`flex flex-col items-start rounded-xl border p-3 text-start transition cursor-pointer ${
                                active
                                  ? 'border-violet-400 bg-violet-500/15 text-white shadow-md shadow-violet-500/10'
                                  : 'border-white/10 bg-[#0b0f1c] text-slate-300 hover:border-white/25'
                              }`}
                            >
                              <span className="text-xs font-extrabold">{a.label}</span>
                              <span className="mt-0.5 text-[11px] text-slate-400">
                                {a.sublabel}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {/* Primary Instant Download CTAs (Video + 1-click Audio MP3) */}
                <div className="flex flex-col gap-2 sm:flex-row">
                  <button
                    type="button"
                    id="videoDownloaderStartBtn"
                    disabled={startingDownload}
                    onClick={() => void handleStartDownload()}
                    className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 via-teal-500 to-cyan-500 px-5 py-3.5 text-sm font-extrabold text-slate-950 shadow-lg shadow-emerald-500/25 transition hover:brightness-110 disabled:opacity-60 cursor-pointer border-0"
                  >
                    {startingDownload ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Download className="h-4 w-4" />
                    )}
                    <span>
                      {isAr
                        ? mode === 'audio'
                          ? `تنزيل الصوت الآن (${selectedAudioFormat.toUpperCase()})`
                          : `تنزيل الفيديو الآن (${selectedQualityObj?.label || 'أفضل جودة'})`
                        : mode === 'audio'
                          ? `Download Audio Now (${selectedAudioFormat.toUpperCase()})`
                          : `Download Video Now (${selectedQualityObj?.label || 'Best'})`}
                    </span>
                  </button>

                  {mode === 'video' && (
                    <button
                      type="button"
                      disabled={startingDownload}
                      onClick={() => void handleStartDownload(undefined, 'audio', selectedAudioFormat)}
                      className="inline-flex items-center justify-center gap-2 rounded-xl border border-violet-400/40 bg-violet-500/20 px-4 py-3.5 text-xs font-extrabold text-violet-100 transition hover:bg-violet-500/30 disabled:opacity-60 cursor-pointer"
                    >
                      <Music className="h-4 w-4 text-violet-300" />
                      <span>{isAr ? `صوت فقط (${selectedAudioFormat.toUpperCase()})` : `Audio (${selectedAudioFormat.toUpperCase()})`}</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Download History */}
        <div className="rounded-2xl border border-white/10 bg-[#101423] p-5 shadow-xl space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-extrabold text-white">
              <Sparkles className="h-4 w-4 text-violet-400" />
              <span>
                {isAr
                  ? `سجل التنزيلات (${history.length})`
                  : `Download History (${history.length})`}
              </span>
            </h3>
            {history.length > 0 && (
              <button
                type="button"
                onClick={() => void handleClearHistory()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/35 bg-rose-500/10 px-3 py-1.5 text-xs font-bold text-rose-200 transition hover:bg-rose-500/20 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>{isAr ? 'مسح السجل' : 'Clear History'}</span>
              </button>
            )}
          </div>

          {history.length === 0 ? (
            <div className="rounded-xl border border-dashed border-white/10 bg-[#0b0f1c] px-4 py-10 text-center">
              <Download className="mx-auto h-8 w-8 text-slate-600" />
              <p className="mt-2 text-xs font-semibold text-slate-400">
                {isAr
                  ? 'لا توجد تنزيلات مكتملة بعد — الصق أي رابط فيديو بالأعلى واضغط «فحص الرابط» أو «تنزيل فوري».'
                  : 'No downloads yet — paste any video URL above and click Analyze or Instant Download.'}
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {history.map((item) => {
                const isDone = item.status === 'completed' && Boolean(item.downloadUrl);
                const isErr = item.status === 'error';
                const safeThumb = item.thumbnail ? sanitizeDownloaderUrlForDisplay(item.thumbnail) : '';

                return (
                  <div
                    key={item.id}
                    className="flex flex-col justify-between gap-3 rounded-xl border border-white/8 bg-[#0b0f1c] p-3.5 sm:flex-row sm:items-center"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="h-12 w-20 shrink-0 overflow-hidden rounded-lg border border-white/10 bg-[#06080f]">
                        {safeThumb ? (
                          <img
                            src={safeThumb}
                            alt={item.title}
                            className="h-full w-full object-cover"
                            referrerPolicy="no-referrer"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-slate-500">
                            {item.mode === 'audio' ? (
                              <Music className="h-5 w-5" />
                            ) : (
                              <Film className="h-5 w-5" />
                            )}
                          </div>
                        )}
                      </div>

                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-extrabold ${
                              isDone
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : isErr
                                  ? 'bg-rose-500/20 text-rose-300'
                                  : 'bg-slate-600/30 text-slate-300'
                            }`}
                          >
                            {isDone
                              ? isAr
                                ? 'مكتمل'
                                : 'Done'
                              : isErr
                                ? isAr
                                  ? 'فشل'
                                  : 'Failed'
                                : isAr
                                  ? 'ملغى'
                                  : 'Canceled'}
                          </span>
                          <span className="rounded bg-white/8 px-1.5 py-0.5 text-[10px] font-bold text-slate-300">
                            {item.mode === 'audio'
                              ? item.audioFormat.toUpperCase()
                              : item.qualityLabel}
                          </span>
                          {item.fileSize ? (
                            <span className="text-[10.5px] text-slate-400 tabular-nums">
                              {formatDownloaderBytes(item.fileSize)}
                            </span>
                          ) : null}
                        </div>
                        <div
                          className="mt-1 truncate text-xs font-extrabold text-white"
                          title={item.fileName || item.title}
                        >
                          {item.fileName || item.title}
                        </div>
                        {isErr && item.error && (
                          <div className="mt-0.5 text-[11px] text-rose-300">{item.error}</div>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {isDone && item.downloadUrl && (
                        <>
                          <a
                            href={item.downloadUrl}
                            download={item.fileName || undefined}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-extrabold text-slate-950 no-underline transition hover:brightness-110"
                          >
                            <Download className="h-3.5 w-3.5" />
                            <span>{isAr ? 'تنزيل الملف' : 'Save File'}</span>
                          </a>

                          {item.previewUrl && (
                            <button
                              type="button"
                              onClick={() => setPreviewJob(item)}
                              className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/35 bg-cyan-500/15 px-2.5 py-1.5 text-xs font-bold text-cyan-200 transition hover:bg-cyan-500/25 cursor-pointer"
                            >
                              <Play className="h-3.5 w-3.5" />
                              <span>{isAr ? 'معاينة' : 'Preview'}</span>
                            </button>
                          )}

                          {item.mode === 'video' && (
                            <button
                              type="button"
                              disabled={extractingAudioId === item.id}
                              onClick={() => void handleExtractAudioFromHistory(item, 'mp3')}
                              title={
                                isAr
                                  ? 'استخراج وتنزيل الصوت MP3 مباشرة من هذا الفيديو'
                                  : 'Extract & save MP3 audio directly from this video'
                              }
                              className="inline-flex items-center gap-1 rounded-lg border border-fuchsia-400/35 bg-fuchsia-500/15 px-2.5 py-1.5 text-xs font-bold text-fuchsia-200 transition hover:bg-fuchsia-500/25 disabled:opacity-60 cursor-pointer"
                            >
                              {extractingAudioId === item.id ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Music className="h-3.5 w-3.5" />
                              )}
                              <span>{isAr ? 'صوت MP3' : 'MP3 Audio'}</span>
                            </button>
                          )}

                          <button
                            type="button"
                            disabled={sendingToConverterId === item.id}
                            onClick={() => void handleSendToConverter(item)}
                            title={
                              isAr
                                ? 'إرسال الملف مباشرة إلى محوّل ومعالجة الهدايا'
                                : 'Open directly in Motion Converter'
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-violet-400/35 bg-violet-500/15 px-2.5 py-1.5 text-xs font-bold text-violet-200 transition hover:bg-violet-500/25 disabled:opacity-60 cursor-pointer"
                          >
                            {sendingToConverterId === item.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Wand2 className="h-3.5 w-3.5" />
                            )}
                            <span>{isAr ? 'فتح بالمحوّل' : 'To Converter'}</span>
                          </button>
                        </>
                      )}

                      {!isDone && (
                        <button
                          type="button"
                          onClick={() => void handleRetryJob(item)}
                          className="inline-flex items-center gap-1 rounded-lg border border-amber-400/35 bg-amber-500/15 px-2.5 py-1.5 text-xs font-bold text-amber-200 transition hover:bg-amber-500/25 cursor-pointer"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          <span>{isAr ? 'إعادة المحاولة' : 'Retry'}</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => void handleCopyUrl(item)}
                        title={isAr ? 'نسخ الرابط الأصلي' : 'Copy original URL'}
                        className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs font-bold text-slate-300 transition hover:bg-white/10 cursor-pointer"
                      >
                        <Copy className="h-3.5 w-3.5" />
                        <span>
                          {copiedId === item.id
                            ? isAr
                              ? 'تم النسخ'
                              : 'Copied'
                            : isAr
                              ? 'نسخ الرابط'
                              : 'Copy Link'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleDeleteHistoryItem(item.id)}
                        title={isAr ? 'حذف من السجل' : 'Delete from history'}
                        className="rounded-lg border border-white/10 bg-white/5 p-1.5 text-slate-400 transition hover:border-rose-500/40 hover:bg-rose-500/15 hover:text-rose-300 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Inline Media Preview Modal */}
      {previewJob && previewJob.previewUrl && (
        <div
          onClick={() => setPreviewJob(null)}
          className="fixed inset-0 z-[9995] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl overflow-hidden rounded-2xl border border-white/15 bg-[#101423] shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
              <span className="truncate text-xs font-extrabold text-white">
                {previewJob.fileName || previewJob.title}
              </span>
              <button
                type="button"
                onClick={() => setPreviewJob(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white bg-transparent border-0 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="bg-black p-4">
              {previewJob.mode === 'audio' ? (
                <audio src={previewJob.previewUrl} controls autoPlay className="w-full" />
              ) : (
                <video
                  src={previewJob.previewUrl}
                  controls
                  autoPlay
                  className="mx-auto max-h-[65vh] w-full rounded-lg"
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* Settings Modal */}
      {settingsOpen && (
        <div
          onClick={() => setSettingsOpen(false)}
          className="fixed inset-0 z-[9995] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            dir={isAr ? 'rtl' : 'ltr'}
            className="w-full max-w-lg overflow-hidden rounded-2xl border border-white/15 bg-[#111627] shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
              <div className="flex items-center gap-2">
                <Settings className="h-4 w-4 text-violet-400" />
                <h3 className="text-sm font-extrabold text-white">
                  {isAr ? 'إعدادات منزّل الفيديوهات' : 'Video Downloader Settings'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSettingsOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white bg-transparent border-0 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4 p-5">
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-300">
                  {isAr
                    ? 'كوكيز المتصفح (للمحتوى الخاص أو المقيد بتسجيل الدخول)'
                    : 'Browser Cookies (for private/login-required links)'}
                </label>
                <select
                  value={browserCookies}
                  onChange={(e) => setBrowserCookies(e.target.value as DownloaderBrowserCookies)}
                  className="w-full rounded-xl border border-white/15 bg-[#090c17] px-3 py-2.5 text-xs font-semibold text-white outline-none focus:border-cyan-400"
                >
                  {BROWSER_COOKIE_OPTIONS.map((opt) => (
                    <option key={opt.value || 'none'} value={opt.value}>
                      {isAr ? opt.labelAr : opt.labelEn}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-300">
                  {isAr ? 'أقصى عدد تنزيلات متزامنة' : 'Max Concurrent Downloads'}
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[1, 2, 3].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setMaxConcurrent(n)}
                      className={`rounded-xl border py-2 text-xs font-extrabold transition cursor-pointer ${
                        maxConcurrent === n
                          ? 'border-cyan-400 bg-cyan-500/20 text-white'
                          : 'border-white/10 bg-[#090c17] text-slate-400 hover:text-white'
                      }`}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="block text-xs font-bold text-slate-300">
                    {isAr
                      ? 'ملف Netscape cookies.txt (لروابط YouTube أو المحتوى المقيّد)'
                      : 'Netscape cookies.txt (for YouTube / login-protected links)'}
                  </label>
                  <div className="flex items-center gap-1.5">
                    <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-cyan-400/35 bg-cyan-500/15 px-2.5 py-1 text-[11px] font-bold text-cyan-100 transition hover:bg-cyan-500/25">
                      <Upload className="h-3 w-3" />
                      <span>{isAr ? 'اختيار ملف .txt' : 'Upload .txt'}</span>
                      <input
                        type="file"
                        accept=".txt,text/plain"
                        disabled={savingConfig}
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          e.currentTarget.value = '';
                          void handleCookiesFileUpload(f);
                        }}
                      />
                    </label>
                    {statusInfo?.hasCookiesFile && (
                      <button
                        type="button"
                        disabled={savingConfig}
                        onClick={() => void handleSaveConfig(true)}
                        className="rounded-lg border border-rose-500/35 bg-rose-500/15 px-2 py-1 text-[11px] font-bold text-rose-200 hover:bg-rose-500/25 cursor-pointer"
                      >
                        {isAr ? 'حذف الكوكيز المحفوظة' : 'Clear Saved Cookies'}
                      </button>
                    )}
                  </div>
                </div>
                <textarea
                  rows={3}
                  dir="ltr"
                  value={cookiesText}
                  onChange={(e) => setCookiesText(e.target.value)}
                  placeholder={
                    statusInfo?.hasCookiesFile
                      ? isAr
                        ? 'يوجد ملف cookies.txt محفوظ ومُفعّل حالياً — الصق محتوى جديداً هنا لتحديثه.'
                        : 'A cookies.txt file is active — paste new Netscape cookies here to replace it.'
                      : '# Netscape HTTP Cookie File ...'
                  }
                  className="w-full rounded-xl border border-white/15 bg-[#090c17] px-3 py-2 font-mono text-[11px] text-slate-200 placeholder-slate-500 outline-none focus:border-cyan-400"
                />
              </div>

              <div className="rounded-xl border border-white/10 bg-[#090c17] p-3.5 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-300">
                    {isAr ? 'محرك yt-dlp' : 'yt-dlp Engine'}
                  </span>
                  <span className="font-mono text-[11px] text-cyan-300">
                    {statusInfo?.ytdlpVersion || '—'}
                  </span>
                </div>
                <button
                  type="button"
                  disabled={updatingEngine}
                  onClick={() => void handleUpdateEngine()}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-cyan-500/35 bg-cyan-500/15 py-2 text-xs font-extrabold text-cyan-100 transition hover:bg-cyan-500/25 disabled:opacity-60 cursor-pointer"
                >
                  {updatingEngine ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {isAr ? 'تثبيت / تحديث محرك yt-dlp لأحدث إصدار' : 'Install / Update yt-dlp Engine'}
                  </span>
                </button>
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setSettingsOpen(false)}
                  className="rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-xs font-bold text-slate-300 hover:bg-white/10 cursor-pointer"
                >
                  {isAr ? 'إغلاق' : 'Close'}
                </button>
                <button
                  type="button"
                  disabled={savingConfig}
                  onClick={() => void handleSaveConfig(false)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-500 to-indigo-600 px-5 py-2 text-xs font-extrabold text-white hover:brightness-110 disabled:opacity-60 cursor-pointer border-0"
                >
                  {savingConfig && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>{isAr ? 'حفظ الإعدادات' : 'Save Settings'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
