import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import JSZip from 'jszip';
import {
  AlertTriangle,
  Archive,
  ArrowUpCircle,
  Check,
  Copy,
  Download,
  ExternalLink,
  Film,
  Folder,
  FolderPlus,
  Globe,
  History,
  Image as ImageIcon,
  Link2,
  Play,
  Plus,
  RefreshCw,
  Search,
  Settings2,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  GalleryCategory,
  GalleryData,
  GalleryVideo,
  UploadHistoryItem,
  buildGalleryWhatsAppHref,
  computeGalleryContentSignature,
  getMediaFormatKind,
  getSafeAssetMimeType,
  isArchiveFilename,
  isDirectUploadAssetFilename,
  isLegacyPlainTextGalleryUrl,
  isPermanentHostedUrl,
  isSafeHttpUrl,
  isTemporaryExpiringUrl,
  needsGalleryRepublish,
  normalizePermanentBaseUrl,
} from '../../utils/videoLinksGallery';
import {
  fetchVideoGalleryFromFirestore,
  fetchVideoLinksHistoryFromFirestore,
  syncVideoGalleryToFirestore,
  syncVideoLinksHistoryToFirestore,
} from '../../utils/firebase';
import {
  PersistentCacheStats,
  clearAllPersistentCaches,
  formatCacheByteSize,
  getCachedThumb,
  getPersistentCacheStats,
  onPersistentCacheCleared,
  setCachedThumb,
} from '../../utils/desktopCacheManager';
import { GiftAssetPlayer } from './GiftAssetPlayer';
import { useViewResourceFocus } from '../../utils/resourceFocusManager';

interface VideoLinksStudioProps {
  isAr: boolean;
  active?: boolean;
}

type StudioTab = 'upload' | 'gallery' | 'history' | 'settings';
type ProcessMode = 'compress-upload' | 'upload-only' | 'compress-only';

interface QueueJob {
  id: string;
  file: File;
  name: string;
  originalSize: number;
  compressedSize?: number;
  progressPct?: number;
  stageLabel?: string;
  provider?: 'catbox' | 'pomf' | 'buzzheavier' | 'gofile' | 'server';
  backupUrl?: string;
  isPermanent?: boolean;
  status: 'queued' | 'compressing' | 'uploading' | 'done' | 'error';
  link?: string;
  thumb?: string;
  downloadBlobUrl?: string;
  addedToGallery?: boolean;
  error?: string;
}

const USERHASH_STORAGE_KEY = 'mt_catbox_userhash_v1';

const ACCENT_PRESETS = ['#22d3a7', '#7c5cff', '#38bdf8', '#f59e0b', '#ec4899', '#10b981'];

function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function formatDateShort(iso?: string): string {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString('ar-EG', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso.slice(0, 16);
  }
}

const STUDIO_THUMB_CACHE = new Map<string, string>();
const STUDIO_THUMB_QUEUE: Array<() => void> = [];
let studioThumbInFlight = 0;
let studioThumbPaused = false;
const MAX_STUDIO_TH_CONCURRENT = 2;

function pumpStudioThumbQueue() {
  if (studioThumbPaused) return;
  while (studioThumbInFlight < MAX_STUDIO_TH_CONCURRENT && STUDIO_THUMB_QUEUE.length && !studioThumbPaused) {
    const startFn = STUDIO_THUMB_QUEUE.shift();
    if (startFn) startFn();
  }
}

interface GiftCardOuterPreviewProps {
  video: GalleryVideo;
  isDesktopApp: boolean;
  isAr: boolean;
  cacheEpoch: number;
  onPlay: () => void;
}

function GiftCardOuterPreview({
  video,
  isDesktopApp,
  isAr,
  cacheEpoch,
  onPlay,
}: GiftCardOuterPreviewProps) {
  const hostRef = useRef<HTMLButtonElement | null>(null);
  const [inView, setInView] = useState(false);
  const [capturedThumb, setCapturedThumb] = useState<string | null>(
    () => STUDIO_THUMB_CACHE.get(video.id) || null
  );
  const [extractAllowed, setExtractAllowed] = useState(false);
  const [thumbFailed, setThumbFailed] = useState(false);
  const [retriedNoCors, setRetriedNoCors] = useState(false);
  const finishSlotRef = useRef<(() => void) | null>(null);

  const mediaKind = useMemo(() => {
    const kName = getMediaFormatKind(video.name);
    return kName !== 'video' ? kName : getMediaFormatKind(video.link);
  }, [video.name, video.link]);

  useEffect(() => {
    setThumbFailed(false);
    setRetriedNoCors(false);
    setExtractAllowed(false);
    const memThumb = STUDIO_THUMB_CACHE.get(video.id) || null;
    setCapturedThumb(memThumb);
    if (finishSlotRef.current) {
      finishSlotRef.current();
      finishSlotRef.current = null;
    }
    let active = true;
    if (!memThumb && !video.thumb && mediaKind === 'video') {
      void getCachedThumb(video.id).then((persisted) => {
        if (active && persisted) {
          STUDIO_THUMB_CACHE.set(video.id, persisted);
          setCapturedThumb(persisted);
        }
      });
    }
    return () => {
      active = false;
    };
  }, [video.id, video.link, video.thumb, mediaKind, cacheEpoch]);

  useEffect(() => {
    if (mediaKind !== 'video' || video.thumb || capturedThumb) return;
    const el = hostRef.current;
    if (!el) return;
    if (typeof IntersectionObserver === 'undefined') {
      setInView(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setInView(true);
          io.disconnect();
        }
      },
      { rootMargin: '140px' }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [mediaKind, video.thumb, capturedThumb]);

  useEffect(() => {
    if (mediaKind !== 'video' || !inView || video.thumb || capturedThumb || isDesktopApp || extractAllowed) return;
    let cancelled = false;
    let released = false;
    let failSafeTimer: number | null = null;

    const releaseSlot = () => {
      if (released) return;
      released = true;
      if (failSafeTimer !== null) {
        window.clearTimeout(failSafeTimer);
        failSafeTimer = null;
      }
      studioThumbInFlight = Math.max(0, studioThumbInFlight - 1);
      finishSlotRef.current = null;
      pumpStudioThumbQueue();
    };

    const runSlot = () => {
      if (cancelled) {
        pumpStudioThumbQueue();
        return;
      }
      studioThumbInFlight++;
      finishSlotRef.current = releaseSlot;
      failSafeTimer = window.setTimeout(releaseSlot, 4000);
      setExtractAllowed(true);
    };

    STUDIO_THUMB_QUEUE.push(runSlot);
    pumpStudioThumbQueue();

    return () => {
      cancelled = true;
      if (finishSlotRef.current) {
        finishSlotRef.current();
      }
    };
  }, [mediaKind, inView, video.thumb, capturedThumb, isDesktopApp, extractAllowed]);

  const resolvedImgSrc =
    video.thumb && !thumbFailed
      ? video.thumb
      : mediaKind === 'image' && !thumbFailed
        ? isDesktopApp && /^https?:\/\//i.test(video.link)
          ? `/api/video-links/desktop-cache-asset?url=${encodeURIComponent(video.link)}${cacheEpoch > 0 ? `&v=${cacheEpoch}` : ''}`
          : video.link
        : capturedThumb
          ? capturedThumb
          : isDesktopApp && mediaKind === 'video' && inView && !thumbFailed
            ? `/api/video-links/desktop-thumb?url=${encodeURIComponent(video.link)}${cacheEpoch > 0 ? `&v=${cacheEpoch}` : ''}`
            : null;

  const previewSrc = `${video.link}${video.link.includes('#') ? '' : '#t=0.4'}`;

  return (
    <button
      ref={hostRef}
      type="button"
      onClick={onPlay}
      className="group relative flex h-full w-full items-end justify-start overflow-hidden bg-[radial-gradient(circle_at_center,#14172a_0%,#05060b_100%)] p-3 text-start cursor-pointer"
    >
      {resolvedImgSrc ? (
        <img
          src={resolvedImgSrc}
          alt={video.name}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setThumbFailed(true)}
          className="absolute inset-0 h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
        />
      ) : (mediaKind === 'svga' || mediaKind === 'pag') ? (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 text-[#9ef7df]">
          <Sparkles className="h-9 w-9 opacity-85" />
          <span className="rounded-lg border border-[#22d3a7]/35 bg-[#22d3a7]/15 px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wider">
            {mediaKind}
          </span>
        </div>
      ) : extractAllowed ? (
        <video
          key={`${video.id}_${retriedNoCors ? 'nocors' : 'cors'}`}
          src={previewSrc}
          muted
          playsInline
          preload="metadata"
          crossOrigin={retriedNoCors ? undefined : 'anonymous'}
          ref={(el) => {
            if (el) el.setAttribute('referrerpolicy', 'no-referrer');
          }}
          onLoadedData={(e) => {
            const pv = e.currentTarget;
            try {
              if (pv.videoWidth > 0 && pv.videoHeight > 0) {
                const cw = Math.min(300, pv.videoWidth);
                const ch = Math.max(1, Math.round(cw * (pv.videoHeight / pv.videoWidth)));
                const cvs = document.createElement('canvas');
                cvs.width = cw;
                cvs.height = ch;
                const ctx = cvs.getContext('2d');
                if (ctx) {
                  ctx.drawImage(pv, 0, 0, cw, ch);
                  const du = cvs.toDataURL('image/jpeg', 0.68);
                  if (du && du.startsWith('data:image/')) {
                    STUDIO_THUMB_CACHE.set(video.id, du);
                    setCapturedThumb(du);
                    void setCachedThumb(video.id, du);
                    try {
                      pv.removeAttribute('src');
                      pv.load();
                    } catch {}
                  }
                }
              }
            } catch {}
            if (finishSlotRef.current) finishSlotRef.current();
          }}
          onError={() => {
            if (!retriedNoCors) {
              setRetriedNoCors(true);
              return;
            }
            if (finishSlotRef.current) finishSlotRef.current();
          }}
          className="absolute inset-0 h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
        />
      ) : null}

      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/30" />

      <div className="relative z-10 flex items-center gap-2">
        <span className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-[#22d3a7] bg-[#070a0f]/80 text-white shadow-lg transition-transform group-hover:scale-110 group-hover:bg-[#22d3a7] group-hover:text-[#041410]">
          <Play className="h-4 w-4 fill-current" />
        </span>
        <span className="rounded-lg border border-white/10 bg-black/70 px-2 py-0.5 text-[11px] font-bold text-[#e2e8f0] backdrop-blur-sm">
          {mediaKind === 'image' ? (isAr ? 'معاينة' : 'Preview') : isAr ? 'تشغيل' : 'Play'}
        </span>
      </div>
    </button>
  );
}

export function VideoLinksStudio({ isAr, active = true }: VideoLinksStudioProps) {
  const [activeTab, setActiveTab] = useState<StudioTab>('upload');
  const [gallery, setGallery] = useState<GalleryData>({
    title: 'موقع ديزاين أحمد',
    subtitle: 'معرض أعمالي — فيديوهات ومونتاج',
    whatsapp: '',
    accent: '#22d3a7',
    categories: [{ id: 'all', name: 'الكل' }],
    videos: [],
  });
  const [history, setHistory] = useState<UploadHistoryItem[]>([]);
  const [loadingInitial, setLoadingInitial] = useState(true);
  const [statusNotice, setStatusNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );
  const [copiedValue, setCopiedValue] = useState<string | null>(null);

  // Upload & Compression controls
  const [processMode, setProcessMode] = useState<ProcessMode>('compress-upload');
  const [maxWidth, setMaxWidth] = useState<number>(720);
  const [crf, setCrf] = useState<number>(29);
  const [hostMode, setHostMode] = useState<'auto' | 'server'>(() => {
    try {
      return window.localStorage.getItem('mt_vl_host_mode_v2') === 'server' ? 'server' : 'auto';
    } catch {
      return 'auto';
    }
  });
  const [autoAddGallery, setAutoAddGallery] = useState<boolean>(true);
  const [targetUploadCategory, setTargetUploadCategory] = useState<string>('all');
  const [jobs, setJobs] = useState<QueueJob[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [zippingFolder, setZippingFolder] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);

  // Gallery browsing & CRUD
  const [selectedCat, setSelectedCat] = useState<string>('all');
  const [gallerySearch, setGallerySearch] = useState('');
  const [studioVisibleLimit, setStudioVisibleLimit] = useState<number>(24);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [manualName, setManualName] = useState('');
  const [manualUrl, setManualUrl] = useState('');
  const [manualThumb, setManualThumb] = useState('');
  const [manualCategory, setManualCategory] = useState('all');
  const [generatingThumbs, setGeneratingThumbs] = useState(false);
  const [thumbGenProgress, setThumbGenProgress] = useState<string | null>(null);
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const [confirmClearGallery, setConfirmClearGallery] = useState(false);
  const [clearingGallery, setClearingGallery] = useState(false);
  const [previewVideo, setPreviewVideo] = useState<{ name: string; link: string } | null>(null);
  const [activeGalleryVideoId, setActiveGalleryVideoId] = useState<string | null>(null);
  const [cardVideoErrorMap, setCardVideoErrorMap] = useState<Record<string, boolean>>({});
  const [cardDesktopStreamMap, setCardDesktopStreamMap] = useState<Record<string, boolean>>({});
  const [previewVideoError, setPreviewVideoError] = useState(false);
  const [previewUseDesktopStream, setPreviewUseDesktopStream] = useState(false);
  const [copiedBulkTag, setCopiedBulkTag] = useState<string | null>(null);

  // History controls
  const [historySearch, setHistorySearch] = useState('');
  const [confirmClearHistory, setConfirmClearHistory] = useState(false);

  // Gallery & Upload Settings form
  const [settingsTitle, setSettingsTitle] = useState('');
  const [settingsSubtitle, setSettingsSubtitle] = useState('');
  const [settingsWhatsapp, setSettingsWhatsapp] = useState('');
  const [settingsAccent, setSettingsAccent] = useState('#22d3a7');
  const [settingsPermanentBaseUrl, setSettingsPermanentBaseUrl] = useState('');
  const [upgradingUrl, setUpgradingUrl] = useState<string | null>(null);
  const [catboxUserhash, setCatboxUserhash] = useState(() => {
    try {
      return window.localStorage.getItem(USERHASH_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });
  const [savingSettings, setSavingSettings] = useState(false);
  const [cacheEpoch, setCacheEpoch] = useState(0);
  const [studioCacheStats, setStudioCacheStats] = useState<PersistentCacheStats | null>(null);
  const [loadingStudioCacheStats, setLoadingStudioCacheStats] = useState(false);
  const [clearingStudioCache, setClearingStudioCache] = useState(false);
  const [showDesktopGalleryModal, setShowDesktopGalleryModal] = useState(false);
  const [publishingGallery, setPublishingGallery] = useState(false);
  const publishingRef = useRef(false);
  const lastAutoSigRef = useRef<string | null>(null);
  const userhashRef = useRef(catboxUserhash);

  useEffect(() => {
    userhashRef.current = catboxUserhash;
  }, [catboxUserhash]);

  const isDesktopApp = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return Boolean(
      (window as unknown as { __DESKTOP_APP__?: { isElectron?: boolean } }).__DESKTOP_APP__
        ?.isElectron
    );
  }, []);

  const refreshStudioCacheStats = useCallback(async () => {
    setLoadingStudioCacheStats(true);
    try {
      const next = await getPersistentCacheStats();
      setStudioCacheStats(next);
    } catch {
      // ignore stats read error
    } finally {
      setLoadingStudioCacheStats(false);
    }
  }, []);

  useEffect(() => {
    return onPersistentCacheCleared(() => {
      STUDIO_THUMB_CACHE.clear();
      setCacheEpoch((prev) => prev + 1);
      void refreshStudioCacheStats();
    });
  }, [refreshStudioCacheStats]);

  useEffect(() => {
    if (activeTab === 'settings') {
      void refreshStudioCacheStats();
    }
  }, [activeTab, refreshStudioCacheStats]);

  useEffect(() => {
    try {
      window.localStorage.setItem('mt_vl_host_mode_v2', hostMode);
    } catch {}
  }, [hostMode]);

  const activeLinkJobsCount = useMemo(
    () =>
      jobs.filter(
        (j) => j.status === 'queued' || j.status === 'uploading' || j.status === 'compressing'
      ).length +
      (zippingFolder ? 1 : 0) +
      (generatingThumbs ? 1 : 0) +
      (publishingGallery ? 1 : 0),
    [jobs, zippingFolder, generatingThumbs, publishingGallery]
  );

  useViewResourceFocus(
    'video-links',
    activeLinkJobsCount,
    jobs.length > 0 || Boolean(previewVideo) || Boolean(activeGalleryVideoId)
  );

  useEffect(() => {
    studioThumbPaused = !active || Boolean(activeGalleryVideoId || previewVideo);
    if (!studioThumbPaused) {
      pumpStudioThumbQueue();
    }
  }, [active, activeGalleryVideoId, previewVideo]);

  useEffect(() => {
    setStudioVisibleLimit(24);
  }, [selectedCat, gallerySearch]);

  const currentGallerySignature = useMemo(
    () => computeGalleryContentSignature(gallery),
    [gallery]
  );

  const shareableGalleryUrl = useMemo(() => {
    if (
      gallery.publicUrl &&
      isSafeHttpUrl(gallery.publicUrl) &&
      !isLegacyPlainTextGalleryUrl(gallery.publicUrl) &&
      !isTemporaryExpiringUrl(gallery.publicUrl)
    ) {
      return gallery.publicUrl;
    }
    const configuredOrigin = normalizePermanentBaseUrl(gallery.permanentBaseUrl);
    if (configuredOrigin) {
      return gallery.publicId
        ? `${configuredOrigin}/g/${gallery.publicId}`
        : `${configuredOrigin}/g`;
    }
    if (
      !isDesktopApp &&
      typeof window !== 'undefined' &&
      /^https?:/i.test(window.location.origin)
    ) {
      return gallery.publicId
        ? `${window.location.origin}/g/${gallery.publicId}`
        : `${window.location.origin}/g`;
    }
    return '';
  }, [gallery.permanentBaseUrl, gallery.publicId, gallery.publicUrl, isDesktopApp]);

  const showNotice = useCallback((type: 'ok' | 'err', text: string) => {
    setStatusNotice({ type, text });
  }, []);

  useEffect(() => {
    if (!statusNotice) return;
    const t = window.setTimeout(() => setStatusNotice(null), 4000);
    return () => window.clearTimeout(t);
  }, [statusNotice]);

  const copyText = useCallback(
    async (text: string) => {
      try {
        await navigator.clipboard.writeText(text);
        setCopiedValue(text);
        window.setTimeout(() => setCopiedValue((prev) => (prev === text ? null : prev)), 1600);
        showNotice('ok', isAr ? 'تم نسخ الرابط بنجاح' : 'Link copied to clipboard');
      } catch {
        showNotice('err', isAr ? 'تعذر النسخ التلقائي، انسخ الرابط يدوياً' : 'Copy failed');
      }
    },
    [isAr, showNotice]
  );

  const copyAllLinks = useCallback(
    async (items: Array<{ name: string; link: string }>, tag: string, withNames = false) => {
      const valid = items.filter((item) => item && item.link);
      if (!valid.length) return;
      const payload = withNames
        ? valid.map((item) => `${item.name}\n${item.link}`).join('\n\n')
        : valid.map((item) => item.link).join('\n');
      try {
        await navigator.clipboard.writeText(payload);
        setCopiedBulkTag(tag);
        window.setTimeout(() => setCopiedBulkTag((prev) => (prev === tag ? null : prev)), 2000);
        showNotice(
          'ok',
          isAr
            ? `تم نسخ ${valid.length} رابط تحت بعض بنجاح`
            : `Copied ${valid.length} links to clipboard`
        );
      } catch {
        showNotice('err', isAr ? 'تعذر النسخ التلقائي' : 'Copy failed');
      }
    },
    [isAr, showNotice]
  );

  const fetchData = useCallback(async () => {
    setLoadingInitial(true);
    try {
      const [gRes, hRes] = await Promise.all([
        fetch('/api/video-links/gallery', { cache: 'no-store' }),
        fetch('/api/video-links/history', { cache: 'no-store' }),
      ]);
      if (gRes.ok) {
        let gData = (await gRes.json()) as GalleryData;
        if ((!gData.videos || gData.videos.length === 0)) {
          const fsGallery = await fetchVideoGalleryFromFirestore('main');
          if (fsGallery && Array.isArray(fsGallery.videos) && fsGallery.videos.length > 0) {
            gData = fsGallery;
          }
        }
        setGallery(gData);
        setSettingsTitle(gData.title || '');
        setSettingsSubtitle(gData.subtitle || '');
        setSettingsWhatsapp(gData.whatsapp || '');
        setSettingsAccent(gData.accent || '#22d3a7');
        setSettingsPermanentBaseUrl(gData.permanentBaseUrl || '');
        if (gData.videos?.length) {
          void syncVideoGalleryToFirestore(gData);
        }
      }
      if (hRes.ok) {
        let hData = (await hRes.json()) as UploadHistoryItem[];
        if (!Array.isArray(hData) || hData.length === 0) {
          const fsHist = await fetchVideoLinksHistoryFromFirestore();
          if (fsHist.length > 0) hData = fsHist;
        }
        if (Array.isArray(hData)) {
          setHistory(hData);
          if (hData.length > 0) void syncVideoLinksHistoryToFirestore(hData);
        }
      }
    } catch {
      showNotice(
        'err',
        isAr ? 'تعذر تحميل بيانات الروابط والمعرض من الخادم' : 'Failed to load data from server'
      );
    } finally {
      setLoadingInitial(false);
    }
  }, [isAr, showNotice]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const publishPublicGalleryLink = useCallback(
    async (manual = false): Promise<string | null> => {
      if (publishingRef.current) return null;
      publishingRef.current = true;
      setPublishingGallery(true);
      try {
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        const trimmedHash = userhashRef.current.trim();
        if (trimmedHash) {
          headers['x-catbox-userhash'] = trimmedHash;
        }
        const res = await fetch('/api/video-links/gallery/publish', {
          method: 'POST',
          headers,
          body: JSON.stringify({}),
        });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data?.publicUrl || !isSafeHttpUrl(data.publicUrl)) {
          if (manual) {
            showNotice(
              'err',
              data?.error ||
                (isAr
                  ? 'تعذر إنشاء رابط المعرض المباشر، تأكد من الاتصال بالإنترنت'
                  : 'Failed to publish direct gallery link')
            );
          }
          return null;
        }
        if (data.gallery) {
          const nextGallery = data.gallery as GalleryData;
          setGallery(nextGallery);
          void syncVideoGalleryToFirestore(nextGallery);
        } else {
          setGallery((prev) => {
            const next: GalleryData = {
              ...prev,
              publicId: data.publicId || prev.publicId,
              publicUrl: data.publicUrl,
              publicSignature: computeGalleryContentSignature(prev),
              publicUpdatedAt: new Date().toISOString(),
            };
            delete next.publicExpiresAt;
            void syncVideoGalleryToFirestore(next);
            return next;
          });
        }
        if (manual) {
          showNotice(
            'ok',
            isAr
              ? 'تم تثبيت رابط المعرض الدائم مدى الحياة ومزامنته مع السحابة بنجاح'
              : 'Permanent lifetime gallery link updated and synced'
          );
        }
        return String(data.publicUrl);
      } catch {
        if (manual) {
          showNotice(
            'err',
            isAr ? 'تعذر الاتصال لإنشاء الرابط الدائم' : 'Network error publishing permanent link'
          );
        }
        return null;
      } finally {
        publishingRef.current = false;
        setPublishingGallery(false);
      }
    },
    [isAr, showNotice]
  );

  const hasActiveUploadJobs = useMemo(
    () =>
      jobs.some(
        (j) => j.status === 'queued' || j.status === 'uploading' || j.status === 'compressing'
      ),
    [jobs]
  );

  useEffect(() => {
    if (loadingInitial || clearingGallery || zippingFolder || hasActiveUploadJobs) return;
    const isTemporaryGallery =
      isLegacyPlainTextGalleryUrl(gallery.publicUrl) ||
      isTemporaryExpiringUrl(gallery.publicUrl) ||
      Boolean(gallery.publicExpiresAt);
    if (!needsGalleryRepublish(gallery, currentGallerySignature) && !isTemporaryGallery) return;
    if (
      !isTemporaryGallery &&
      lastAutoSigRef.current === currentGallerySignature &&
      gallery.publicUrl
    ) {
      return;
    }

    const timer = window.setTimeout(() => {
      if (publishingRef.current) return;
      lastAutoSigRef.current = currentGallerySignature;
      void publishPublicGalleryLink(false);
    }, 600);

    return () => window.clearTimeout(timer);
  }, [
    loadingInitial,
    clearingGallery,
    zippingFolder,
    hasActiveUploadJobs,
    gallery,
    currentGallerySignature,
    publishPublicGalleryLink,
  ]);

  // Add video URL to Gallery helper
  const addVideoToGallery = useCallback(
    async (payload: {
      name: string;
      link: string;
      thumb?: string;
      size?: number;
      category?: string;
    }) => {
      const res = await fetch('/api/video-links/gallery/add', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || (isAr ? 'فشل الإضافة للمعرض' : 'Failed to add video'));
      }
      setGallery((prev) => {
        const next = {
          ...prev,
          videos: [data as GalleryVideo, ...prev.videos],
        };
        void syncVideoGalleryToFirestore(next);
        return next;
      });
      return data as GalleryVideo;
    },
    [isAr]
  );

  // Process a single queued file job via chunked streaming pipeline (unlimited file size)
  const runJob = useCallback(
    async (
      jobId: string,
      file: File,
      mode: ProcessMode,
      opts: {
        maxw: number;
        crf: number;
        hostMode: 'auto' | 'server';
        serverBaseUrl?: string;
        userhash: string;
        autoGallery: boolean;
        category: string;
      }
    ) => {
      const readErrorText = async (res: Response, fallbackMsg: string): Promise<string> => {
        const text = await res.text().catch(() => '');
        if (!text) return `${fallbackMsg} (HTTP ${res.status})`;
        try {
          const parsed = JSON.parse(text);
          if (parsed && typeof parsed.error === 'string' && parsed.error.trim()) {
            return parsed.error;
          }
        } catch {}
        return `${fallbackMsg} (HTTP ${res.status})`;
      };

      const providerDisplayName = (raw?: string): string => {
        if (raw === 'catbox') return 'Catbox';
        if (raw === 'pomf') return 'Pomf2';
        if (raw === 'buzzheavier') return 'Buzzheavier';
        if (raw === 'gofile') return 'Gofile';
        if (raw === 'server') return isAr ? 'الخادم' : 'Server';
        return '';
      };

      try {
        const isArchive = isArchiveFilename(file.name);
        const isDirectAsset = isDirectUploadAssetFilename(file.name);
        const effectiveMode: ProcessMode = isArchive || isDirectAsset ? 'upload-only' : mode;
        const uploadId = `u_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
        const CHUNK_SIZE = isDesktopApp ? 16 * 1024 * 1024 : 8 * 1024 * 1024;
        const totalChunks = Math.max(1, Math.ceil(file.size / CHUNK_SIZE));

        setJobs((prev) =>
          prev.map((j) =>
            j.id === jobId
              ? {
                  ...j,
                  status: 'uploading',
                  progressPct: 0,
                  stageLabel: isAr ? 'جاري تجهيز الملف...' : 'Preparing file...',
                  error: undefined,
                }
              : j
          )
        );

        for (let idx = 0; idx < totalChunks; idx++) {
          const start = idx * CHUNK_SIZE;
          const end = Math.min(file.size, start + CHUNK_SIZE);
          const slice = file.slice(start, end);
          const chunkPayload = await slice.arrayBuffer();
          const chunkRes = await fetch(
            `/api/video-links/chunk?uploadId=${encodeURIComponent(uploadId)}&index=${idx}`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/octet-stream' },
              body: chunkPayload,
            }
          );
          if (!chunkRes.ok) {
            throw new Error(
              await readErrorText(chunkRes, isAr ? 'فشل إرسال جزء من الملف' : 'Chunk upload failed')
            );
          }
          const pct = Math.min(99, Math.round(((idx + 1) / totalChunks) * 100));
          setJobs((prev) =>
            prev.map((j) =>
              j.id === jobId
                ? {
                    ...j,
                    progressPct: pct,
                    stageLabel: isAr ? 'جاري تجهيز وإرسال الملف...' : 'Preparing file...',
                  }
                : j
            )
          );
        }

        if (effectiveMode === 'compress-upload' || effectiveMode === 'compress-only') {
          setJobs((prev) =>
            prev.map((j) =>
              j.id === jobId
                ? {
                    ...j,
                    status: 'compressing',
                    progressPct: 100,
                    stageLabel: isAr ? 'جاري الضغط بـ FFmpeg...' : 'Compressing...',
                  }
                : j
            )
          );
        } else {
          setJobs((prev) =>
            prev.map((j) =>
              j.id === jobId
                ? {
                    ...j,
                    status: 'uploading',
                    progressPct: 0,
                    stageLabel: isAr ? 'جاري الرفع إلى الرابط المباشر...' : 'Uploading to direct link...',
                  }
                : j
            )
          );
        }

        const procHeaders: Record<string, string> = {
          'Content-Type': 'application/json',
        };
        if (opts.userhash.trim()) {
          procHeaders['x-catbox-userhash'] = opts.userhash.trim();
        }

        let pollStopped = false;
        const pollTimer = window.setInterval(async () => {
          if (pollStopped) return;
          try {
            const pRes = await fetch(
              `/api/video-links/progress?uploadId=${encodeURIComponent(uploadId)}`,
              { cache: 'no-store' }
            );
            if (!pRes.ok || pollStopped) return;
            const st = (await pRes.json()) as {
              stage?: string;
              provider?: string;
              pct?: number;
            };
            if (pollStopped) return;
            if (st.stage === 'compressing') {
              setJobs((prev) =>
                prev.map((j) =>
                  j.id === jobId
                    ? {
                        ...j,
                        status: 'compressing',
                        progressPct: 100,
                        stageLabel: isAr ? 'جاري الضغط بـ FFmpeg...' : 'Compressing...',
                      }
                    : j
                )
              );
            } else if (st.stage === 'uploading') {
              const pName = providerDisplayName(st.provider);
              const nextPct = Math.min(99, Math.max(0, Number(st.pct) || 0));
              setJobs((prev) =>
                prev.map((j) =>
                  j.id === jobId
                    ? {
                        ...j,
                        status: 'uploading',
                        progressPct: nextPct,
                        stageLabel: pName
                          ? isAr
                            ? `جاري الرفع إلى ${pName}...`
                            : `Uploading to ${pName}...`
                          : isAr
                            ? 'جاري الرفع إلى الرابط المباشر...'
                            : 'Uploading...',
                      }
                    : j
                )
              );
            }
          } catch {}
        }, 650);

        let procRes: Response;
        try {
          procRes = await fetch('/api/video-links/process', {
            method: 'POST',
            headers: procHeaders,
            body: JSON.stringify({
              uploadId,
              name: file.name,
              mime: file.type || getSafeAssetMimeType(file.name, isArchive ? 'application/zip' : 'video/mp4'),
              mode: effectiveMode,
              maxw: opts.maxw,
              crf: opts.crf,
              hostMode: opts.hostMode,
              ...(opts.serverBaseUrl ? { serverBaseUrl: opts.serverBaseUrl } : {}),
            }),
          });
        } finally {
          pollStopped = true;
          window.clearInterval(pollTimer);
        }

        if (!procRes.ok) {
          throw new Error(
            await readErrorText(procRes, isAr ? 'فشل معالجة أو رفع الملف' : 'Processing failed')
          );
        }

        const result = await procRes.json();

        if (effectiveMode === 'compress-only') {
          setJobs((prev) =>
            prev.map((j) =>
              j.id === jobId
                ? {
                    ...j,
                    status: 'done',
                    stageLabel: undefined,
                    compressedSize: result.finalSize,
                    downloadBlobUrl: result.downloadUrl,
                  }
                : j
            )
          );
          return;
        }

        const entry = result?.entry as UploadHistoryItem | undefined;
        if (!entry?.link) {
          throw new Error(isAr ? 'لم يتم استلام الرابط من الخادم' : 'Missing link URL');
        }

        const uploadedThumb =
          typeof entry.thumb === 'string' && isSafeHttpUrl(entry.thumb)
            ? entry.thumb
            : typeof result.thumb === 'string' && isSafeHttpUrl(result.thumb)
              ? result.thumb
              : undefined;

        setHistory((prev) => {
          const next = [entry, ...prev];
          void syncVideoLinksHistoryToFirestore(next);
          return next;
        });

        let added = false;
        if (opts.autoGallery && !isArchive) {
          try {
            await addVideoToGallery({
              name: entry.name || file.name,
              link: entry.link,
              ...(uploadedThumb ? { thumb: uploadedThumb } : {}),
              size: entry.size || result.finalSize || file.size,
              category: opts.category,
            });
            added = true;
          } catch {}
        }

        const mappedProvider: QueueJob['provider'] =
          result.provider === 'catbox' ||
          result.provider === 'pomf' ||
          result.provider === 'buzzheavier' ||
          result.provider === 'gofile'
            ? result.provider
            : 'server';
        const isPerm =
          typeof result.isPermanent === 'boolean'
            ? result.isPermanent
            : mappedProvider === 'catbox' || mappedProvider === 'pomf';

        setJobs((prev) =>
          prev.map((j) =>
            j.id === jobId
              ? {
                  ...j,
                  status: 'done',
                  progressPct: 100,
                  stageLabel: undefined,
                  name: entry.name || j.name,
                  compressedSize:
                    effectiveMode === 'compress-upload' ? result.finalSize : undefined,
                  provider: mappedProvider,
                  backupUrl: typeof result.backupUrl === 'string' ? result.backupUrl : undefined,
                  isPermanent: isPerm,
                  link: entry.link,
                  ...(uploadedThumb ? { thumb: uploadedThumb } : {}),
                  addedToGallery: added,
                }
              : j
          )
        );
      } catch (err: unknown) {
        const msg =
          err instanceof Error ? err.message : isAr ? 'حدث خطأ غير متوقع' : 'Unexpected error';
        setJobs((prev) =>
          prev.map((j) =>
            j.id === jobId ? { ...j, status: 'error', stageLabel: undefined, error: msg } : j
          )
        );
      }
    },
    [addVideoToGallery, isAr, isDesktopApp]
  );

  const handleFilesSelected = useCallback(
    async (fileList: FileList | File[]) => {
      const files = Array.from(fileList).filter((f) => f && f.size > 0);
      if (!files.length) return;

      const created: QueueJob[] = files.map((file) => ({
        id: `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
        file,
        name: file.name,
        originalSize: file.size,
        status: 'queued',
      }));

      setJobs((prev) => [...created, ...prev]);

      const resolvedServerBaseUrl =
        normalizePermanentBaseUrl(gallery.permanentBaseUrl) ||
        normalizePermanentBaseUrl(settingsPermanentBaseUrl) ||
        '';

      // Process sequentially so ffmpeg doesn't spike CPU across concurrent spawns
      for (const job of created) {
        await runJob(job.id, job.file, processMode, {
          maxw: maxWidth,
          crf,
          hostMode,
          serverBaseUrl: resolvedServerBaseUrl,
          userhash: catboxUserhash,
          autoGallery: autoAddGallery,
          category: targetUploadCategory,
        });
      }
    },
    [
      autoAddGallery,
      catboxUserhash,
      crf,
      gallery.permanentBaseUrl,
      hostMode,
      maxWidth,
      processMode,
      runJob,
      settingsPermanentBaseUrl,
      targetUploadCategory,
    ]
  );

  const zipAndEnqueueFolder = useCallback(
    async (folderName: string, entries: Array<{ file: File; relPath: string }>) => {
      const valid = entries.filter((e) => e.file && e.file.size >= 0);
      if (!valid.length) {
        showNotice('err', isAr ? 'المجلد المحدد فارغ' : 'Selected folder is empty');
        return;
      }
      const cleanFolder = folderName.replace(/[\\/:*?"<>|]/g, '_').trim() || 'folder';
      setZippingFolder(cleanFolder);
      try {
        const zip = new JSZip();
        for (const item of valid) {
          const cleanRel = item.relPath.replace(/^[/\\]+/, '') || item.file.name;
          zip.file(cleanRel, item.file);
        }
        const blob = await zip.generateAsync({
          type: 'blob',
          compression: 'DEFLATE',
          compressionOptions: { level: 6 },
        });
        const zipFile = new File([blob], `${cleanFolder}.zip`, { type: 'application/zip' });
        await handleFilesSelected([zipFile]);
      } catch (err: unknown) {
        showNotice(
          'err',
          err instanceof Error
            ? err.message
            : isAr
              ? 'فشل ضغط المجلد قبل الرفع'
              : 'Failed to zip folder'
        );
      } finally {
        setZippingFolder(null);
      }
    },
    [handleFilesSelected, isAr, showNotice]
  );

  const handleFolderPickerSelected = useCallback(
    async (fileList: FileList) => {
      const files = Array.from(fileList);
      if (!files.length) return;
      const firstRel = (files[0] as File & { webkitRelativePath?: string }).webkitRelativePath || '';
      const rootName = firstRel.split('/')[0] || 'folder';
      const items = files.map((file) => {
        const rel = (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
        return { file, relPath: rel };
      });
      await zipAndEnqueueFolder(rootName, items);
    },
    [zipAndEnqueueFolder]
  );

  const handleDropItems = useCallback(
    async (dataTransfer: DataTransfer) => {
      const items = dataTransfer.items ? Array.from(dataTransfer.items) : [];
      const entries = items
        .map((it) =>
          (it as DataTransferItem & { webkitGetAsEntry?: () => FileSystemEntry | null })
            .webkitGetAsEntry?.()
        )
        .filter((entry): entry is FileSystemEntry => Boolean(entry));

      const hasDir = entries.some((entry) => entry.isDirectory);
      if (!hasDir) {
        if (dataTransfer.files?.length) {
          await handleFilesSelected(dataTransfer.files);
        }
        return;
      }

      const readFileFromEntry = (fe: FileSystemFileEntry): Promise<File> =>
        new Promise((resolve, reject) => fe.file(resolve, reject));

      const collectDirFiles = async (
        dirEntry: FileSystemDirectoryEntry,
        prefix: string
      ): Promise<Array<{ file: File; relPath: string }>> => {
        const reader = dirEntry.createReader();
        const allEntries: FileSystemEntry[] = [];
        while (true) {
          const batch = await new Promise<FileSystemEntry[]>((resolve, reject) =>
            reader.readEntries(resolve, reject)
          );
          if (!batch.length) break;
          allEntries.push(...batch);
        }
        const collected: Array<{ file: File; relPath: string }> = [];
        for (const child of allEntries) {
          const childRel = prefix ? `${prefix}/${child.name}` : child.name;
          if (child.isFile) {
            const file = await readFileFromEntry(child as FileSystemFileEntry);
            collected.push({ file, relPath: childRel });
          } else if (child.isDirectory) {
            const nested = await collectDirFiles(child as FileSystemDirectoryEntry, childRel);
            collected.push(...nested);
          }
        }
        return collected;
      };

      const standaloneFiles: File[] = [];
      for (const entry of entries) {
        if (entry.isDirectory) {
          const dirFiles = await collectDirFiles(
            entry as FileSystemDirectoryEntry,
            entry.name
          );
          await zipAndEnqueueFolder(entry.name, dirFiles);
        } else if (entry.isFile) {
          const f = await readFileFromEntry(entry as FileSystemFileEntry);
          if (f.size > 0) standaloneFiles.push(f);
        }
      }
      if (standaloneFiles.length) {
        await handleFilesSelected(standaloneFiles);
      }
    },
    [handleFilesSelected, zipAndEnqueueFolder]
  );

  const handleManualAddToGallery = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedUrl = manualUrl.trim();
    const trimmedThumb = manualThumb.trim();
    if (!isSafeHttpUrl(trimmedUrl)) {
      showNotice(
        'err',
        isAr ? 'أدخل رابط فيديو صحيح يبدأ بـ http أو https' : 'Enter a valid http/https video URL'
      );
      return;
    }
    if (trimmedThumb && !isSafeHttpUrl(trimmedThumb)) {
      showNotice(
        'err',
        isAr
          ? 'رابط صورة الغلاف غير صحيح (يجب أن يبدأ بـ http أو https)'
          : 'Cover image URL must start with http or https'
      );
      return;
    }
    try {
      await addVideoToGallery({
        name: manualName.trim() || trimmedUrl.split('/').pop() || 'فيديو',
        link: trimmedUrl,
        ...(trimmedThumb ? { thumb: trimmedThumb } : {}),
        size: 0,
        category: manualCategory,
      });
      setManualName('');
      setManualUrl('');
      setManualThumb('');
      showNotice('ok', isAr ? 'تمت إضافة الفيديو إلى المعرض' : 'Video added to gallery');
    } catch (err: unknown) {
      showNotice('err', err instanceof Error ? err.message : 'Failed');
    }
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newCategoryName.trim();
    if (!cleanName) return;
    const newCat: GalleryCategory = {
      id: `cat_${Date.now().toString(36)}`,
      name: cleanName.slice(0, 60),
    };
    const nextCats = [...gallery.categories, newCat];
    const res = await fetch('/api/video-links/gallery', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ categories: nextCats }),
    });
    if (res.ok) {
      const updated = (await res.json()) as GalleryData;
      setGallery(updated);
      setNewCategoryName('');
      showNotice('ok', isAr ? 'تمت إضافة التصنيف بنجاح' : 'Category added');
    }
  };

  const handleDeleteCategory = async (catId: string) => {
    if (catId === 'all') return;
    const nextCats = gallery.categories.filter((c) => c.id !== catId);
    const res = await fetch('/api/video-links/gallery', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ categories: nextCats }),
    });
    if (res.ok) {
      const updated = (await res.json()) as GalleryData;
      setGallery(updated);
      if (selectedCat === catId) setSelectedCat('all');
      if (targetUploadCategory === catId) setTargetUploadCategory('all');
      showNotice('ok', isAr ? 'تم حذف التصنيف' : 'Category deleted');
    }
  };

  const handleRemoveVideo = async (id: string) => {
    const res = await fetch('/api/video-links/gallery/remove', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id }),
    });
    if (res.ok) {
      setGallery((prev) => ({
        ...prev,
        videos: prev.videos.filter((v) => v.id !== id),
      }));
      setConfirmRemoveId(null);
      showNotice('ok', isAr ? 'تم حذف الفيديو من المعرض' : 'Video removed');
    }
  };

  const handleClearAllGalleryVideos = async () => {
    setClearingGallery(true);
    try {
      const res = await fetch('/api/video-links/gallery/clear', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ category: 'all' }),
      });
      if (res.ok) {
        const data = await res.json().catch(() => null);
        if (data?.gallery) {
          setGallery(data.gallery as GalleryData);
        } else {
          setGallery((prev) => ({ ...prev, videos: [] }));
        }
        setConfirmClearGallery(false);
        showNotice('ok', isAr ? 'تم حذف وتنظيف جميع الفيديوهات من المعرض بنجاح' : 'All gallery videos cleared');
      } else {
        showNotice('err', isAr ? 'تعذر حذف فيديوهات المعرض' : 'Failed to clear gallery');
      }
    } finally {
      setClearingGallery(false);
    }
  };

  const handleMoveVideoCategory = async (id: string, category: string) => {
    const res = await fetch('/api/video-links/gallery/move', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, category }),
    });
    if (res.ok) {
      setGallery((prev) => ({
        ...prev,
        videos: prev.videos.map((v) => (v.id === id ? { ...v, category } : v)),
      }));
    }
  };

  const handleClearHistory = async () => {
    const res = await fetch('/api/video-links/history/clear', { method: 'POST' });
    if (res.ok) {
      setHistory([]);
      setConfirmClearHistory(false);
      showNotice('ok', isAr ? 'تم مسح سجل الروابط' : 'Upload history cleared');
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      try {
        window.localStorage.setItem(USERHASH_STORAGE_KEY, catboxUserhash.trim());
      } catch {}

      const cleanPermanentBase = settingsPermanentBaseUrl.trim();
      if (cleanPermanentBase && !normalizePermanentBaseUrl(cleanPermanentBase)) {
        showNotice(
          'err',
          isAr
            ? 'الدومين الدائم غير صالح (أدخل رابط يبدأ بـ https:// مثل https://yourdomain.com)'
            : 'Invalid permanent domain URL (must start with https://)'
        );
        return;
      }

      const res = await fetch('/api/video-links/gallery', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: settingsTitle.trim() || 'موقع ديزاين أحمد',
          subtitle: settingsSubtitle.trim(),
          whatsapp: settingsWhatsapp.trim(),
          accent: settingsAccent,
          permanentBaseUrl: cleanPermanentBase,
        }),
      });
      if (res.ok) {
        const updated = (await res.json()) as GalleryData;
        setGallery(updated);
        setSettingsPermanentBaseUrl(updated.permanentBaseUrl || '');
        void syncVideoGalleryToFirestore(updated);
        showNotice('ok', isAr ? 'تم حفظ إعدادات المعرض والرفع الدائم بنجاح' : 'Settings saved');
      } else {
        showNotice('err', isAr ? 'فشل حفظ الإعدادات' : 'Failed to save settings');
      }
    } finally {
      setSavingSettings(false);
    }
  };

  const handleUpgradePermanentUrl = useCallback(
    async (oldUrl: string, itemName?: string) => {
      if (!oldUrl || upgradingUrl) return;
      setUpgradingUrl(oldUrl);
      try {
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        const hash = userhashRef.current.trim();
        if (hash) headers['x-catbox-userhash'] = hash;

        const res = await fetch('/api/video-links/upgrade-permanent', {
          method: 'POST',
          headers,
          body: JSON.stringify({ url: oldUrl, name: itemName || '' }),
        });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data?.newUrl) {
          throw new Error(data?.error || (isAr ? 'تعذر ترقية الرابط لرابط دائم' : 'Failed to upgrade link'));
        }
        const newUrl = String(data.newUrl);
        setGallery((prev) => {
          const next = {
            ...prev,
            videos: prev.videos.map((v) => (v.link === oldUrl ? { ...v, link: newUrl } : v)),
          };
          void syncVideoGalleryToFirestore(next);
          return next;
        });
        setHistory((prev) => {
          const next = prev.map((h) => (h.link === oldUrl ? { ...h, link: newUrl } : h));
          void syncVideoLinksHistoryToFirestore(next);
          return next;
        });
        showNotice('ok', isAr ? 'تمت ترقية الرابط إلى رابط دائم مدى الحياة (Catbox)' : 'Link upgraded to permanent CDN');
      } catch (err: unknown) {
        showNotice(
          'err',
          err instanceof Error ? err.message : isAr ? 'فشل ترقية الرابط' : 'Upgrade failed'
        );
      } finally {
        setUpgradingUrl(null);
      }
    },
    [isAr, showNotice, upgradingUrl]
  );

  const filteredGalleryVideos = useMemo(() => {
    const q = gallerySearch.trim().toLowerCase();
    return gallery.videos.filter((v) => {
      if (selectedCat !== 'all' && v.category !== selectedCat) return false;
      if (q && !v.name.toLowerCase().includes(q) && !v.link.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [gallery.videos, gallerySearch, selectedCat]);

  const filteredHistory = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    if (!q) return history;
    return history.filter(
      (h) => h.name.toLowerCase().includes(q) || h.link.toLowerCase().includes(q)
    );
  }, [history, historySearch]);

  const missingThumbCount = useMemo(
    () =>
      gallery.videos.filter(
        (v) =>
          !v.thumb &&
          !(isArchiveFilename(v.name) || isArchiveFilename(v.link)) &&
          !(isDirectUploadAssetFilename(v.name) || isDirectUploadAssetFilename(v.link))
      ).length,
    [gallery.videos]
  );

  const handleGenerateMissingThumbs = useCallback(async () => {
    if (generatingThumbs) return;
    setGeneratingThumbs(true);
    let totalUpdated = 0;
    let remaining = missingThumbCount;
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      const hash = userhashRef.current.trim();
      if (hash) headers['x-catbox-userhash'] = hash;

      for (let round = 0; round < 30; round++) {
        setThumbGenProgress(
          isAr ? `جاري استخراج صور الغلاف (متبقي ${remaining})...` : `Extracting covers (${remaining} left)...`
        );
        const res = await fetch('/api/video-links/gallery/generate-thumbs', {
          method: 'POST',
          headers,
          body: JSON.stringify({ limit: 12 }),
        });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data?.ok) {
          throw new Error(data?.error || (isAr ? 'تعذر توليد صور الغلاف' : 'Failed to generate covers'));
        }
        if (data.gallery) {
          setGallery(data.gallery as GalleryData);
        }
        totalUpdated += Number(data.updatedCount) || 0;
        remaining = Number(data.remainingCount) || 0;
        if (remaining <= 0 || !data.updatedCount) break;
      }
      showNotice(
        'ok',
        totalUpdated > 0
          ? isAr
            ? `تم تجهيز ${totalUpdated} صورة غلاف للهدايا وحفظها بالمعرض`
            : `Generated ${totalUpdated} gift cover images`
          : isAr
            ? 'جميع الهدايا تمتلك صور غلاف بالفعل'
            : 'All gifts already have covers'
      );
    } catch (err: unknown) {
      showNotice(
        'err',
        err instanceof Error
          ? err.message
          : isAr
            ? 'حدث خطأ أثناء توليد صور الغلاف'
            : 'Failed generating covers'
      );
    } finally {
      setGeneratingThumbs(false);
      setThumbGenProgress(null);
    }
  }, [generatingThumbs, isAr, missingThumbCount, showNotice]);

  const galleryLinksSet = useMemo(() => new Set(gallery.videos.map((v) => v.link)), [gallery.videos]);
  const completedQueueLinks = useMemo(
    () =>
      jobs
        .filter((j): j is QueueJob & { link: string } => Boolean(j.link))
        .map((j) => ({ name: j.name, link: j.link })),
    [jobs]
  );
  const waHrefPreview = useMemo(() => buildGalleryWhatsAppHref(settingsWhatsapp), [settingsWhatsapp]);

  useEffect(() => {
    setPreviewVideoError(false);
    setPreviewUseDesktopStream(false);
  }, [previewVideo]);

  return (
    <div
      dir={isAr ? 'rtl' : 'ltr'}
      className="h-full w-full overflow-y-auto overflow-x-hidden max-[900px]:h-auto max-[900px]:overflow-visible bg-[#09090f] text-[#f3f4f8] px-4 py-5 pb-16 md:px-7"
    >
      <div className="mx-auto max-w-[1380px] space-y-5 pb-8">
        {/* Studio Header & Client Gallery Sharing Bar */}
        <header className="rounded-2xl border border-[#232338] bg-[#11111b] p-4 md:p-5">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-1">
              <div className="flex items-center gap-2.5">
                <div
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10"
                  style={{ backgroundColor: `${gallery.accent || '#22d3a7'}22` }}
                >
                  <Link2 className="h-5 w-5" style={{ color: gallery.accent || '#22d3a7' }} />
                </div>
                <div>
                  <h1 className="text-lg font-extrabold tracking-tight text-white md:text-xl">
                    {isAr ? 'أداة روابط الفيديو ومعرض الأعمال' : 'Video Links & Portfolio Studio'}
                  </h1>
                  <p className="text-xs text-[#9ca3af]">
                    {gallery.title} —{' '}
                    <span className="tabular-nums font-semibold text-[#d1d5db]">
                      {gallery.videos.length} {isAr ? 'فيديو بالمعرض' : 'gallery videos'}
                    </span>{' '}
                    ·{' '}
                    <span className="tabular-nums font-semibold text-[#d1d5db]">
                      {history.length} {isAr ? 'بالسجل' : 'uploaded links'}
                    </span>
                  </p>
                </div>
              </div>
            </div>

            <div className="flex w-full flex-wrap items-center gap-2 lg:w-auto">
              <div className="flex w-full flex-wrap items-center gap-2 rounded-xl border border-[#22d3a7]/35 bg-[#0a0a12] px-3 py-1.5 text-xs sm:w-auto sm:flex-nowrap">
                <ShieldCheck className="h-3.5 w-3.5 text-[#22d3a7] shrink-0" />
                <span className="text-[#9ef7df] font-bold whitespace-nowrap">
                  {isAr ? 'رابط المعرض الدائم:' : 'Lifetime Gallery Link:'}
                </span>
                {publishingGallery && !shareableGalleryUrl ? (
                  <span className="text-[11px] font-bold text-[#9ef7df] whitespace-nowrap">
                    {isAr ? 'جاري تثبيت الرابط الدائم...' : 'Generating lifetime link...'}
                  </span>
                ) : shareableGalleryUrl ? (
                  <>
                    <span className="rounded-md border border-emerald-500/40 bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-extrabold text-emerald-300 whitespace-nowrap shrink-0">
                      {isAr ? 'مدى الحياة' : 'Lifetime'}
                    </span>
                    {isDesktopApp ? (
                      <code className="min-w-0 flex-1 truncate text-[#22d3a7] sm:max-w-[235px]" dir="ltr">
                        {shareableGalleryUrl}
                      </code>
                    ) : (
                      <a
                        href={shareableGalleryUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-w-0 flex-1 truncate font-mono text-[#22d3a7] hover:underline sm:max-w-[235px]"
                        dir="ltr"
                        title={shareableGalleryUrl}
                      >
                        {shareableGalleryUrl}
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => copyText(shareableGalleryUrl)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#2f2f4a] bg-[#181828] px-2 py-1 text-[11px] font-bold text-white hover:border-[#22d3a7] cursor-pointer whitespace-nowrap shrink-0"
                    >
                      {copiedValue === shareableGalleryUrl ? (
                        <Check className="h-3.5 w-3.5 text-[#22d3a7]" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      <span>{isAr ? 'نسخ' : 'Copy'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={publishingGallery}
                      onClick={() => void publishPublicGalleryLink(true)}
                      title={
                        isAr
                          ? 'تحديث ومزامنة رابط المعرض الدائم مع السحابة'
                          : 'Sync permanent gallery link'
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-[#2f2f4a] bg-[#141422] px-2 py-1 text-[11px] font-bold text-[#9ef7df] hover:border-[#22d3a7] disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <RefreshCw
                        className={`h-3 w-3 ${publishingGallery ? 'animate-spin' : ''}`}
                      />
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    disabled={publishingGallery}
                    onClick={() => void publishPublicGalleryLink(true)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#22d3a7]/45 bg-[#22d3a7]/15 px-2.5 py-1 text-[11px] font-bold text-[#9ef7df] hover:bg-[#22d3a7]/25 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Globe className="h-3 w-3" />
                    <span>{isAr ? 'إنشاء رابط دائم الآن' : 'Generate Lifetime Link'}</span>
                  </button>
                )}
              </div>

              {isDesktopApp ? (
                <button
                  type="button"
                  onClick={() => setShowDesktopGalleryModal(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#22d3a7]/45 bg-[#22d3a7]/15 px-3.5 py-2 text-xs font-bold text-[#9ef7df] hover:bg-[#22d3a7]/25 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>{isAr ? 'فتح معرض العملاء' : 'Open Client Gallery'}</span>
                </button>
              ) : (
                <a
                  href={shareableGalleryUrl || '/g'}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#22d3a7]/45 bg-[#22d3a7]/15 px-3.5 py-2 text-xs font-bold text-[#9ef7df] hover:bg-[#22d3a7]/25 whitespace-nowrap shrink-0"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>{isAr ? 'فتح معرض العملاء' : 'Open Client Gallery'}</span>
                </a>
              )}

              <a
                href="/api/video-links/gallery/export"
                download="gallery.html"
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#2f2f4a] bg-[#171726] px-3.5 py-2 text-xs font-bold text-[#e5e7eb] hover:border-[#7c5cff] whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" />
                <span>{isAr ? 'تصدير HTML مستقل' : 'Export gallery.html'}</span>
              </a>

              <button
                type="button"
                onClick={fetchData}
                title={isAr ? 'تحديث البيانات' : 'Refresh'}
                className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-[#2a2a42] bg-[#161624] text-[#b4bad0] hover:text-white cursor-pointer shrink-0"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loadingInitial ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>

          {/* Segmented Navigation Tabs */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#202033] pt-3.5">
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  {
                    id: 'upload',
                    label: isAr ? 'الرفع والضغط السريع' : 'Compress & Upload',
                    icon: Upload,
                    badge: jobs.length || undefined,
                  },
                  {
                    id: 'gallery',
                    label: isAr ? 'معرض الأعمال' : 'Portfolio Gallery',
                    icon: Film,
                    badge: gallery.videos.length,
                  },
                  {
                    id: 'history',
                    label: isAr ? 'سجل الروابط' : 'Upload History',
                    icon: History,
                    badge: history.length,
                  },
                  {
                    id: 'settings',
                    label: isAr ? 'إعدادات المعرض والرفع' : 'Settings',
                    icon: Settings2,
                    badge: undefined,
                  },
                ] satisfies Array<{
                  id: StudioTab;
                  label: string;
                  icon: React.ComponentType<{ className?: string }>;
                  badge?: number;
                }>
              ).map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      active
                        ? 'border-[#7c5cff] bg-[#7c5cff]/20 text-white'
                        : 'border-[#25253a] bg-[#0b0b13] text-[#a0a7bf] hover:border-[#3c3c5c] hover:text-white'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{tab.label}</span>
                    {typeof tab.badge === 'number' && (
                      <span className="tabular-nums rounded-md bg-white/10 px-1.5 py-0.5 text-[11px] font-bold">
                        {tab.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {statusNotice && (
              <div
                className={`rounded-xl border px-3 py-1.5 text-xs font-bold ${
                  statusNotice.type === 'ok'
                    ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200'
                    : 'border-rose-500/40 bg-rose-500/15 text-rose-200'
                }`}
              >
                {statusNotice.text}
              </div>
            )}
          </div>
        </header>

        {/* TAB 1: UPLOAD & COMPRESS */}
        {activeTab === 'upload' && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Left Settings Panel */}
            <aside className="space-y-4 rounded-2xl border border-[#232338] bg-[#11111b] p-4 lg:col-span-4">
              <div className="flex items-center gap-2 border-b border-[#202033] pb-3">
                <Sparkles className="h-4 w-4 text-[#22d3a7]" />
                <h2 className="text-sm font-extrabold text-white">
                  {isAr ? 'إعدادات المعالجة والضغط' : 'Processing & Compression'}
                </h2>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-bold text-[#b8bfd6]">
                  {isAr ? 'وضع التشغيل' : 'Workflow Mode'}
                </label>
                <div className="grid grid-cols-1 gap-2">
                  {(
                    [
                      {
                        id: 'compress-upload',
                        title: isAr ? 'ضغط ذكي + رفع كرابط مباشر' : 'Smart Compress + Upload Link',
                        desc: isAr
                          ? 'يضغط الفيديو بـ FFmpeg أولاً ثم يرفعه ويعطيك الرابط'
                          : 'Compress via FFmpeg then upload to Catbox',
                      },
                      {
                        id: 'upload-only',
                        title: isAr ? 'رفع مباشر بدون ضغط' : 'Direct Upload (No Compression)',
                        desc: isAr
                          ? 'رفع الفيديو بجودته الأصلية فوراً إلى رابط مباشر'
                          : 'Upload original video directly',
                      },
                      {
                        id: 'compress-only',
                        title: isAr ? 'ضغط وتنزيل على الجهاز فقط' : 'Compress & Download Only',
                        desc: isAr
                          ? 'يضغط الفيديو ويعطيك زر تنزيل بدون رفعه للإنترنت'
                          : 'Offline compression without upload',
                      },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setProcessMode(item.id)}
                      className={`rounded-xl border p-3 text-start transition-colors cursor-pointer ${
                        processMode === item.id
                          ? 'border-[#22d3a7] bg-[#22d3a7]/10'
                          : 'border-[#24243a] bg-[#0b0b13] hover:border-[#37375a]'
                      }`}
                    >
                      <div className="text-xs font-extrabold text-white">{item.title}</div>
                      <div className="mt-0.5 text-[11px] text-[#98a0b8]">{item.desc}</div>
                    </button>
                  ))}
                </div>
              </div>

              {processMode !== 'upload-only' && (
                <div className="space-y-3 rounded-xl border border-[#222238] bg-[#0b0b13] p-3.5">
                  <div>
                    <label className="mb-1.5 block text-xs font-bold text-[#c7cde0]">
                      {isAr ? 'قالب الحجم والسرعة الجاهز' : 'Quick Lightness Preset'}
                    </label>
                    <div className="grid grid-cols-2 gap-1.5">
                      {[
                        { label: isAr ? 'فائق الخفة' : 'Ultra Light', maxw: 540, c: 31 },
                        { label: isAr ? 'خفيف وسريع ★' : 'Fast Light ★', maxw: 720, c: 29 },
                        { label: isAr ? 'متوازن' : 'Balanced', maxw: 1080, c: 26 },
                        { label: isAr ? 'جودة عالية' : 'High HD', maxw: 1280, c: 23 },
                      ].map((p) => {
                        const active = maxWidth === p.maxw && crf === p.c;
                        return (
                          <button
                            key={p.label}
                            type="button"
                            onClick={() => {
                              setMaxWidth(p.maxw);
                              setCrf(p.c);
                            }}
                            className={`rounded-lg border px-2 py-1.5 text-[11px] font-bold cursor-pointer ${
                              active
                                ? 'border-[#22d3a7] bg-[#22d3a7]/20 text-white'
                                : 'border-[#272742] bg-[#131320] text-[#b4bad0] hover:text-white'
                            }`}
                          >
                            {p.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <div className="mb-1.5 flex items-center justify-between text-xs">
                      <span className="font-bold text-[#c7cde0]">
                        {isAr ? 'أقصى عرض للدقة (Max Width)' : 'Max Width'}
                      </span>
                      <span className="tabular-nums font-extrabold text-[#22d3a7]">
                        {maxWidth}px
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {[540, 640, 720, 1080, 1280, 1920].map((w) => (
                        <button
                          key={w}
                          type="button"
                          onClick={() => setMaxWidth(w)}
                          className={`tabular-nums rounded-lg border px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                            maxWidth === w
                              ? 'border-[#22d3a7] bg-[#22d3a7]/20 text-white'
                              : 'border-[#272742] bg-[#131320] text-[#9ca3af]'
                          }`}
                        >
                          {w}p
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="mb-1 flex items-center justify-between text-xs">
                      <span className="font-bold text-[#c7cde0]">
                        {isAr ? 'جودة الضغط (CRF)' : 'Quality (CRF)'}
                      </span>
                      <span className="tabular-nums font-extrabold text-[#7c5cff]">CRF {crf}</span>
                    </div>
                    <input
                      type="range"
                      min={18}
                      max={35}
                      step={1}
                      value={crf}
                      onChange={(e) => setCrf(Number(e.target.value))}
                      className="w-full accent-[#7c5cff] cursor-pointer"
                    />
                    <div className="flex justify-between text-[10px] text-[#8088a2]">
                      <span>{isAr ? '18 جودة أعلى' : '18 Higher quality'}</span>
                      <span>{isAr ? '29 خفيف جداً' : '29 Fast light'}</span>
                      <span>{isAr ? '35 أصغر حجماً' : '35 Tiny'}</span>
                    </div>
                  </div>
                </div>
              )}

              {processMode !== 'compress-only' && (
                <div className="space-y-1.5 rounded-xl border border-[#222238] bg-[#0b0b13] p-3.5">
                  <label className="block text-xs font-bold text-[#c7cde0]">
                    {isAr ? 'خادم استضافة الرابط' : 'Link Hosting Provider'}
                  </label>
                  <div className="grid grid-cols-1 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setHostMode('auto')}
                      className={`rounded-lg border px-2.5 py-2 text-start text-[11px] cursor-pointer ${
                        hostMode === 'auto'
                          ? 'border-[#22d3a7] bg-[#22d3a7]/15 text-white'
                          : 'border-[#272742] bg-[#131320] text-[#a5acc4]'
                      }`}
                    >
                      <div className="font-extrabold">
                        {isAr ? '🌐 روابط دائمة مدى الحياة — Catbox CDN ★' : '🌐 Lifetime Permanent Links — Catbox CDN ★'}
                      </div>
                      <div className="mt-0.5 text-[10px] opacity-80">
                        {isAr
                          ? 'روابط خارجية لا تنتهي صلاحيتها (حتى 200MB مع ضغط تلقائي ذكي + حفظ بسحابة Firestore)'
                          : 'Non-expiring permanent CDN links (up to 200MB with auto-compression & Firestore backup)'}
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setHostMode('server')}
                      className={`rounded-lg border px-2.5 py-2 text-start text-[11px] cursor-pointer ${
                        hostMode === 'server'
                          ? 'border-[#7c5cff] bg-[#7c5cff]/15 text-white'
                          : 'border-[#272742] bg-[#131320] text-[#a5acc4]'
                      }`}
                    >
                      <div className="font-extrabold">
                        {isAr ? '⚡ خادم التطبيق (/v/) + نسخ احتياطي دائم' : '⚡ App Server (/v/) + Permanent Cloud Mirror'}
                      </div>
                      <div className="mt-0.5 text-[10px] opacity-80">
                        {isAr
                          ? 'بث فوري Range 206 مع نسخ احتياطي تلقائي لـ Catbox وسحابة Firestore'
                          : 'Fast Range 206 streaming with automatic Catbox + Firestore failover mirror'}
                      </div>
                    </button>
                  </div>
                </div>
              )}

              {processMode !== 'compress-only' && (
                <div className="space-y-2.5 rounded-xl border border-[#222238] bg-[#0b0b13] p-3.5">
                  <label className="flex items-center gap-2 text-xs font-bold text-[#e5e7eb] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoAddGallery}
                      onChange={(e) => setAutoAddGallery(e.target.checked)}
                      className="h-4 w-4 rounded accent-[#22d3a7]"
                    />
                    <span>
                      {isAr ? 'إضافة كل فيديو مرفوع للمعرض تلقائياً' : 'Auto-add uploaded videos to Gallery'}
                    </span>
                  </label>

                  {autoAddGallery && (
                    <div>
                      <label className="mb-1 block text-[11px] font-bold text-[#9ca3af]">
                        {isAr ? 'التصنيف المستهدف في المعرض:' : 'Target Gallery Category:'}
                      </label>
                      <select
                        value={targetUploadCategory}
                        onChange={(e) => setTargetUploadCategory(e.target.value)}
                        className="w-full rounded-lg border border-[#2a2a44] bg-[#141422] px-2.5 py-2 text-xs font-bold text-white outline-none focus:border-[#22d3a7]"
                      >
                        {gallery.categories.map((cat) => (
                          <option key={cat.id} value={cat.id}>
                            {cat.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              )}
            </aside>

            {/* Right Dropzone & Active Queue */}
            <section className="space-y-4 lg:col-span-8">
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  void handleDropItems(e.dataTransfer);
                }}
                onClick={() => fileInputRef.current?.click()}
                className={`flex min-h-[195px] cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed p-6 text-center transition-colors ${
                  isDragging
                    ? 'border-[#22d3a7] bg-[#22d3a7]/10'
                    : 'border-[#2d2d48] bg-[#11111b] hover:border-[#7c5cff]'
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept="video/*,image/gif,image/webp,image/apng,image/png,.mp4,.mov,.webm,.mkv,.avi,.m4v,.gif,.webp,.apng,.png,.pag,.svga,.zip,.rar,.7z,.tar,.gz,.tgz,.bz2,.xz"
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files?.length) {
                      handleFilesSelected(e.target.files);
                      e.target.value = '';
                    }
                  }}
                />
                <input
                  ref={folderInputRef}
                  type="file"
                  multiple
                  {...({ webkitdirectory: '', directory: '' } as Record<string, string>)}
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files?.length) {
                      void handleFolderPickerSelected(e.target.files);
                      e.target.value = '';
                    }
                  }}
                />
                <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#7c5cff]/20 text-[#c4b5fd]">
                  <Upload className="h-6 w-6" />
                </div>
                <p className="text-sm font-extrabold text-white">
                  {zippingFolder
                    ? isAr
                      ? `جاري ضغط المجلد (${zippingFolder}) إلى ZIP...`
                      : `Zipping folder (${zippingFolder})...`
                    : isAr
                      ? 'اسحب الفيديوهات أو ملفات الهدايا (GIF, WebP, APNG, PAG, SVGA) أو الملفات المضغوطة هنا'
                      : 'Drag & drop videos, gifts (GIF, WebP, APNG, PAG, SVGA), folders, or archives here'}
                </p>
                <p className="mt-1 text-xs text-[#98a0b8]">
                  {isAr
                    ? 'يدعم الفيديوهات (MP4, MOV, WebM, MKV) والهدايا (GIF, WebP, APNG, PAG, SVGA) والملفات المضغوطة (ZIP, RAR, 7Z) بدون حد للحجم (مفتوح)'
                    : 'Supports videos (MP4, MOV, WebM, MKV), animated assets (GIF, WebP, APNG, PAG, SVGA) and archives (ZIP, RAR, 7Z) with unlimited file size'}
                </p>

                <div
                  className="mt-4 flex flex-wrap items-center justify-center gap-2"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#7c5cff]/50 bg-[#7c5cff]/15 px-3.5 py-2 text-xs font-bold text-[#e4dcff] hover:bg-[#7c5cff]/25 cursor-pointer"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>{isAr ? 'اختيار فيديوهات / GIF / WebP / PAG / SVGA' : 'Select Videos / Gifts / Archives'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(zippingFolder)}
                    onClick={() => folderInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#22d3a7]/50 bg-[#22d3a7]/15 px-3.5 py-2 text-xs font-bold text-[#9ef7df] hover:bg-[#22d3a7]/25 disabled:opacity-60 cursor-pointer"
                  >
                    <Folder className="h-3.5 w-3.5" />
                    <span>{isAr ? 'رفع مجلد كامل (ضغط ZIP تلقائي)' : 'Upload Folder (Auto-ZIP)'}</span>
                  </button>
                </div>
              </div>

              {/* Active Processing Queue */}
              <div className="rounded-2xl border border-[#232338] bg-[#11111b] p-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-extrabold text-white">
                    {isAr ? 'قائمة المعالجة والروابط الناتجة' : 'Processing Queue & Direct Links'}
                  </h3>
                  <div className="flex flex-wrap items-center gap-2">
                    {completedQueueLinks.length > 0 && (
                      <>
                        <button
                          type="button"
                          onClick={() => copyAllLinks(completedQueueLinks, 'queue', false)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-[#22d3a7]/60 bg-[#22d3a7] px-3 py-1.5 text-xs font-extrabold text-[#05231b] hover:bg-[#19be95] cursor-pointer whitespace-nowrap"
                        >
                          {copiedBulkTag === 'queue' ? (
                            <Check className="h-3.5 w-3.5" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                          <span>
                            {copiedBulkTag === 'queue'
                              ? isAr
                                ? `تم نسخ ${completedQueueLinks.length} رابط!`
                                : `Copied ${completedQueueLinks.length} links!`
                              : isAr
                                ? `نسخ كل الروابط (${completedQueueLinks.length})`
                                : `Copy All Links (${completedQueueLinks.length})`}
                          </span>
                        </button>
                        {completedQueueLinks.length > 1 && (
                          <button
                            type="button"
                            onClick={() => copyAllLinks(completedQueueLinks, 'queue-names', true)}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-[#2f2f4a] bg-[#171726] px-3 py-1.5 text-xs font-bold text-[#d1d5db] hover:border-[#7c5cff] cursor-pointer whitespace-nowrap"
                          >
                            {copiedBulkTag === 'queue-names' ? (
                              <Check className="h-3.5 w-3.5 text-[#22d3a7]" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                            <span>{isAr ? 'نسخ مع الأسماء' : 'Copy w/ Names'}</span>
                          </button>
                        )}
                      </>
                    )}
                    {jobs.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setJobs([])}
                        className="rounded-xl border border-[#2a2a42] bg-[#161624] px-3 py-1.5 text-xs font-bold text-[#9ca3af] hover:text-white cursor-pointer"
                      >
                        {isAr ? 'تنظيف القائمة' : 'Clear list'}
                      </button>
                    )}
                  </div>
                </div>

                {jobs.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[#24243a] bg-[#0b0b13] p-8 text-center text-xs text-[#8c93ab]">
                    {isAr
                      ? 'لم تقم برفع أي فيديو في هذه الجلسة بعد — ارفع فيديو للحصول على رابطه المباشر فوراً.'
                      : 'No active uploads yet — drop a video above to compress and get its direct link.'}
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {jobs.map((job) => {
                      const savedPct =
                        job.compressedSize && job.originalSize > 0
                          ? Math.round((1 - job.compressedSize / job.originalSize) * 100)
                          : null;
                      return (
                        <div
                          key={job.id}
                          className="flex flex-col gap-3 rounded-xl border border-[#24243c] bg-[#0b0b13] p-3.5 md:flex-row md:items-center md:justify-between"
                        >
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex items-center gap-2">
                              <span className="truncate text-xs font-extrabold text-white">
                                {job.name}
                              </span>
                              {job.status === 'compressing' && (
                                <span className="rounded-md bg-[#7c5cff]/20 px-2 py-0.5 text-[11px] font-bold text-[#d8b4fe]">
                                  {job.stageLabel || (isAr ? 'جاري الضغط...' : 'Compressing...')}
                                </span>
                              )}
                              {job.status === 'uploading' && (
                                <span className="tabular-nums rounded-md bg-[#38bdf8]/20 px-2 py-0.5 text-[11px] font-bold text-[#bae6fd]">
                                  {job.stageLabel
                                    ? `${job.stageLabel} ${job.progressPct ?? 0}%`
                                    : isAr
                                      ? `جاري الرفع ${job.progressPct ?? 0}%`
                                      : `Uploading ${job.progressPct ?? 0}%`}
                                </span>
                              )}
                              {job.status === 'queued' && (
                                <span className="rounded-md bg-white/10 px-2 py-0.5 text-[11px] font-bold text-[#cbd5e1]">
                                  {isAr ? 'في الانتظار' : 'Queued'}
                                </span>
                              )}
                              {job.status === 'done' && (
                                <span className="rounded-md bg-emerald-500/20 px-2 py-0.5 text-[11px] font-bold text-emerald-300">
                                  {isAr ? 'مكتمل' : 'Done'}
                                </span>
                              )}
                              {job.status === 'error' && (
                                <span className="rounded-md bg-rose-500/20 px-2 py-0.5 text-[11px] font-bold text-rose-300">
                                  {isAr ? 'فشل' : 'Failed'}
                                </span>
                              )}
                            </div>

                            {(job.status === 'uploading' || job.status === 'compressing') && (
                              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#1e1e30]">
                                <div
                                  className="h-full rounded-full bg-[#22d3a7] transition-all duration-200"
                                  style={{
                                    width: `${job.status === 'compressing' ? 100 : job.progressPct ?? 10}%`,
                                  }}
                                />
                              </div>
                            )}

                            <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#98a0b8] tabular-nums">
                              <span>
                                {isAr ? 'الحجم الأصلي:' : 'Original:'} {formatBytes(job.originalSize)}
                              </span>
                              {typeof job.compressedSize === 'number' && (
                                <span className="text-[#22d3a7] font-bold">
                                  {isAr ? 'بعد الضغط:' : 'Compressed:'}{' '}
                                  {formatBytes(job.compressedSize)}
                                  {savedPct !== null && savedPct > 0 ? ` (-${savedPct}%)` : ''}
                                </span>
                              )}
                              {job.provider && (
                                <span className="inline-flex items-center gap-1 text-[#a5b4fc]">
                                  <span>
                                    {job.provider === 'catbox'
                                      ? 'Catbox CDN'
                                      : job.provider === 'pomf'
                                        ? 'Pomf2 CDN'
                                        : job.provider === 'buzzheavier'
                                          ? 'Buzzheavier CDN'
                                          : job.provider === 'gofile'
                                            ? 'Gofile CDN'
                                            : isAr
                                              ? 'رابط مباشر على خادم التطبيق'
                                              : 'Direct App Server Link'}
                                  </span>
                                  {(job.isPermanent || isPermanentHostedUrl(job.link)) && (
                                    <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-extrabold text-emerald-300">
                                      {isAr ? 'دائم مدى الحياة' : 'Lifetime'}
                                    </span>
                                  )}
                                </span>
                              )}
                            </div>

                            {job.error && (
                              <div className="text-[11px] font-bold text-rose-400">{job.error}</div>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            {job.downloadBlobUrl && (
                              <a
                                href={job.downloadBlobUrl}
                                download={job.name}
                                className="inline-flex items-center gap-1 rounded-lg border border-[#22d3a7]/50 bg-[#22d3a7]/15 px-3 py-1.5 text-xs font-bold text-[#9ef7df] hover:bg-[#22d3a7]/25 whitespace-nowrap"
                              >
                                <Download className="h-3.5 w-3.5" />
                                <span>{isAr ? 'تنزيل المضغوط' : 'Download'}</span>
                              </a>
                            )}

                            {job.link && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => copyText(job.link!)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-[#22d3a7]/45 bg-[#22d3a7]/15 px-3 py-1.5 text-xs font-bold text-[#9ef7df] hover:bg-[#22d3a7]/25 cursor-pointer whitespace-nowrap"
                                >
                                  <Copy className="h-3.5 w-3.5" />
                                  <span>{isAr ? 'نسخ الرابط' : 'Copy Link'}</span>
                                </button>
                                {!isArchiveFilename(job.name) && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPreviewVideo({ name: job.name, link: job.link! })
                                    }
                                    className="inline-flex items-center gap-1 rounded-lg border border-[#2d2d48] bg-[#161626] px-3 py-1.5 text-xs font-bold text-white hover:border-[#7c5cff] cursor-pointer whitespace-nowrap"
                                  >
                                    <Play className="h-3.5 w-3.5" />
                                    <span>{isAr ? 'معاينة' : 'Preview'}</span>
                                  </button>
                                )}
                                {!job.addedToGallery && !galleryLinksSet.has(job.link) ? (
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      try {
                                        await addVideoToGallery({
                                          name: job.name,
                                          link: job.link!,
                                          ...(job.thumb ? { thumb: job.thumb } : {}),
                                          size: job.compressedSize || job.originalSize,
                                          category: targetUploadCategory,
                                        });
                                        setJobs((prev) =>
                                          prev.map((x) =>
                                            x.id === job.id ? { ...x, addedToGallery: true } : x
                                          )
                                        );
                                        showNotice(
                                          'ok',
                                          isAr ? 'تمت الإضافة للمعرض' : 'Added to gallery'
                                        );
                                      } catch {}
                                    }}
                                    className="inline-flex items-center gap-1 rounded-lg border border-[#7c5cff]/50 bg-[#7c5cff]/15 px-3 py-1.5 text-xs font-bold text-[#dcd2ff] hover:bg-[#7c5cff]/25 cursor-pointer whitespace-nowrap"
                                  >
                                    <Plus className="h-3.5 w-3.5" />
                                    <span>{isAr ? 'أضف للمعرض' : 'Add to Gallery'}</span>
                                  </button>
                                ) : (
                                  <span className="text-[11px] font-bold text-emerald-300 px-2">
                                    {isAr ? 'بالفعل في المعرض' : 'In Gallery'}
                                  </span>
                                )}
                              </>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </section>
          </div>
        )}

        {/* TAB 2: CLIENT PORTFOLIO GALLERY */}
        {activeTab === 'gallery' && (
          <div className="space-y-4">
            {/* Quick Add Existing URL + Category Management */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              <form
                onSubmit={handleManualAddToGallery}
                className="flex flex-wrap items-end gap-2.5 rounded-2xl border border-[#232338] bg-[#11111b] p-4 lg:col-span-8"
              >
                <div className="min-w-[160px] flex-1">
                  <label className="mb-1 block text-[11px] font-bold text-[#9ca3af]">
                    {isAr ? 'اسم الفيديو' : 'Video Title'}
                  </label>
                  <input
                    type="text"
                    value={manualName}
                    onChange={(e) => setManualName(e.target.value)}
                    placeholder={isAr ? 'مثال: تصميم هدية الأسد الذهبية' : 'e.g. Golden Lion Gift'}
                    className="w-full rounded-xl border border-[#272740] bg-[#0b0b13] px-3 py-2 text-xs text-white outline-none focus:border-[#7c5cff]"
                  />
                </div>
                <div className="min-w-[200px] flex-[1.3]">
                  <label className="mb-1 block text-[11px] font-bold text-[#9ca3af]">
                    {isAr ? 'الرابط المباشر (MP4, GIF, WebP, APNG, PAG, SVGA)' : 'Direct Media URL'}
                  </label>
                  <input
                    type="url"
                    required
                    dir="ltr"
                    value={manualUrl}
                    onChange={(e) => setManualUrl(e.target.value)}
                    placeholder="https://files.catbox.moe/example.svga"
                    className="w-full rounded-xl border border-[#272740] bg-[#0b0b13] px-3 py-2 text-xs text-white outline-none focus:border-[#7c5cff]"
                  />
                </div>
                <div className="min-w-[165px] flex-1">
                  <label className="mb-1 block text-[11px] font-bold text-[#9ca3af]">
                    {isAr ? 'صورة الغلاف من الخارج (اختياري)' : 'Outer Cover Image (Optional)'}
                  </label>
                  <input
                    type="url"
                    dir="ltr"
                    value={manualThumb}
                    onChange={(e) => setManualThumb(e.target.value)}
                    placeholder="https://.../cover.jpg"
                    className="w-full rounded-xl border border-[#272740] bg-[#0b0b13] px-3 py-2 text-xs text-white outline-none focus:border-[#22d3a7]"
                  />
                </div>
                <div className="w-full sm:w-[130px]">
                  <label className="mb-1 block text-[11px] font-bold text-[#9ca3af]">
                    {isAr ? 'التصنيف' : 'Category'}
                  </label>
                  <select
                    value={manualCategory}
                    onChange={(e) => setManualCategory(e.target.value)}
                    className="w-full rounded-xl border border-[#272740] bg-[#0b0b13] px-2.5 py-2 text-xs text-white outline-none focus:border-[#7c5cff]"
                  >
                    {gallery.categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#7c5cff] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#6d4aff] cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Plus className="h-4 w-4" />
                  <span>{isAr ? 'إضافة للمعرض' : 'Add Video'}</span>
                </button>
              </form>

              <form
                onSubmit={handleAddCategory}
                className="flex items-end gap-2 rounded-2xl border border-[#232338] bg-[#11111b] p-4 lg:col-span-4"
              >
                <div className="flex-1">
                  <label className="mb-1 block text-[11px] font-bold text-[#9ca3af]">
                    {isAr ? 'إضافة تصنيف جديد للمعرض' : 'New Gallery Category'}
                  </label>
                  <input
                    type="text"
                    value={newCategoryName}
                    onChange={(e) => setNewCategoryName(e.target.value)}
                    placeholder={isAr ? 'مثال: إطارات / هدايا VIP' : 'Category name...'}
                    className="w-full rounded-xl border border-[#272740] bg-[#0b0b13] px-3 py-2 text-xs text-white outline-none focus:border-[#22d3a7]"
                  />
                </div>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 rounded-xl border border-[#22d3a7]/50 bg-[#22d3a7]/15 px-3.5 py-2 text-xs font-extrabold text-[#9ef7df] hover:bg-[#22d3a7]/25 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <FolderPlus className="h-4 w-4" />
                  <span>{isAr ? 'إضافة' : 'Add'}</span>
                </button>
              </form>
            </div>

            {/* Filter Categories & Search */}
            <div className="flex flex-col gap-3 rounded-2xl border border-[#232338] bg-[#11111b] p-4 md:flex-row md:items-center md:justify-between">
              <div className="flex flex-wrap items-center gap-2">
                {gallery.categories.map((cat) => {
                  const isActive = selectedCat === cat.id;
                  const count =
                    cat.id === 'all'
                      ? gallery.videos.length
                      : gallery.videos.filter((v) => v.category === cat.id).length;
                  return (
                    <div key={cat.id} className="inline-flex items-center">
                      <button
                        type="button"
                        onClick={() => setSelectedCat(cat.id)}
                        className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold cursor-pointer whitespace-nowrap ${
                          isActive
                            ? 'border-[#22d3a7] bg-[#22d3a7]/20 text-white'
                            : 'border-[#25253a] bg-[#0b0b13] text-[#a0a7bf] hover:text-white'
                        }`}
                      >
                        <span>{cat.name}</span>
                        <span className="tabular-nums text-[11px] opacity-80">({count})</span>
                      </button>
                      {cat.id !== 'all' && (
                        <button
                          type="button"
                          onClick={() => handleDeleteCategory(cat.id)}
                          title={isAr ? 'حذف التصنيف' : 'Delete category'}
                          className="ms-1 rounded-md p-1 text-[#8b92ab] hover:bg-rose-500/20 hover:text-rose-300 cursor-pointer"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative w-full md:w-[240px]">
                  <Search className="pointer-events-none absolute top-1/2 start-3 h-3.5 w-3.5 -translate-y-1/2 text-[#7f87a2]" />
                  <input
                    type="search"
                    value={gallerySearch}
                    onChange={(e) => setGallerySearch(e.target.value)}
                    placeholder={isAr ? 'ابحث باسم الفيديو أو الرابط...' : 'Search videos...'}
                    className="w-full rounded-xl border border-[#272740] bg-[#0b0b13] py-2 ps-9 pe-3 text-xs text-white outline-none focus:border-[#7c5cff]"
                  />
                </div>

                {missingThumbCount > 0 && (
                  <button
                    type="button"
                    disabled={generatingThumbs}
                    onClick={handleGenerateMissingThumbs}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#7c5cff]/50 bg-[#7c5cff]/15 px-3 py-2 text-xs font-bold text-[#dcd2ff] hover:bg-[#7c5cff]/25 disabled:opacity-60 cursor-pointer whitespace-nowrap"
                  >
                    <ImageIcon className="h-3.5 w-3.5" />
                    <span>
                      {generatingThumbs
                        ? thumbGenProgress || (isAr ? 'جاري التجهيز...' : 'Generating...')
                        : isAr
                          ? `تثبيت صور الغلاف (${missingThumbCount})`
                          : `Generate Covers (${missingThumbCount})`}
                    </span>
                  </button>
                )}

                {filteredGalleryVideos.length > 0 && (
                  <button
                    type="button"
                    onClick={() => copyAllLinks(filteredGalleryVideos, 'gallery', false)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#22d3a7]/45 bg-[#22d3a7]/15 px-3 py-2 text-xs font-bold text-[#9ef7df] hover:bg-[#22d3a7]/25 cursor-pointer whitespace-nowrap"
                  >
                    {copiedBulkTag === 'gallery' ? (
                      <Check className="h-3.5 w-3.5" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    <span>
                      {copiedBulkTag === 'gallery'
                        ? isAr
                          ? 'تم النسخ'
                          : 'Copied'
                        : isAr
                          ? `نسخ كل الروابط (${filteredGalleryVideos.length})`
                          : `Copy All (${filteredGalleryVideos.length})`}
                    </span>
                  </button>
                )}

                {gallery.videos.length > 0 &&
                  (confirmClearGallery ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={clearingGallery}
                        onClick={handleClearAllGalleryVideos}
                        className="rounded-xl bg-rose-600 px-3 py-2 text-xs font-extrabold text-white hover:bg-rose-500 disabled:opacity-60 cursor-pointer whitespace-nowrap"
                      >
                        {clearingGallery
                          ? isAr
                            ? 'جاري الحذف...'
                            : 'Clearing...'
                          : isAr
                            ? `تأكيد حذف الكل (${gallery.videos.length})`
                            : `Confirm Delete All (${gallery.videos.length})`}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmClearGallery(false)}
                        className="rounded-xl border border-[#2a2a42] bg-[#181828] px-3 py-2 text-xs font-bold text-[#d1d5db] cursor-pointer"
                      >
                        {isAr ? 'إلغاء' : 'Cancel'}
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmClearGallery(true)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/45 bg-rose-500/15 px-3 py-2 text-xs font-bold text-rose-200 hover:bg-rose-500/25 cursor-pointer whitespace-nowrap"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>{isAr ? `حذف الكل (${gallery.videos.length})` : `Delete All (${gallery.videos.length})`}</span>
                    </button>
                  ))}
              </div>
            </div>

            {/* Videos Grid */}
            {filteredGalleryVideos.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#272740] bg-[#11111b] p-12 text-center text-sm text-[#8e95ae]">
                {isAr
                  ? 'لا توجد فيديوهات مطابقة في هذا التصنيف حالياً.'
                  : 'No videos found matching this filter.'}
              </div>
            ) : (
              <>
              <div className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4">
                {filteredGalleryVideos.slice(0, studioVisibleLimit).map((vid) => (
                  <article
                    key={vid.id}
                    className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-[#232338] bg-[#11111b] transition-colors hover:border-[#39395d]"
                  >
                    <div className="relative aspect-[4/4.4] bg-[#040509] flex items-center justify-center overflow-hidden">
                      {isArchiveFilename(vid.name) || isArchiveFilename(vid.link) ? (
                        <div className="flex flex-col items-center justify-center gap-2 text-[#9ef7df]">
                          <Archive className="h-10 w-10 opacity-85" />
                          <span className="text-[11px] font-bold text-[#cbd5e1]">
                            {isAr ? 'مجلد / ملف مضغوط' : 'Compressed Archive'}
                          </span>
                        </div>
                      ) : activeGalleryVideoId === vid.id ? (
                        cardVideoErrorMap[vid.id] ? (
                          <div className="flex flex-col items-center justify-center gap-2 p-3 text-center">
                            <span className="text-[11px] font-bold text-rose-300">
                              {isAr
                                ? 'تعذر تشغيل الفيديو مباشرة هنا'
                                : 'Could not play video directly'}
                            </span>
                            <div className="flex flex-wrap items-center justify-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setCardVideoErrorMap((prev) => ({ ...prev, [vid.id]: false }));
                                  setCardDesktopStreamMap((prev) => ({ ...prev, [vid.id]: false }));
                                }}
                                className="rounded-lg border border-[#2d2d48] bg-[#161626] px-2.5 py-1 text-[11px] font-bold text-white hover:border-[#22d3a7] cursor-pointer"
                              >
                                {isAr ? 'إعادة المحاولة' : 'Retry'}
                              </button>
                              <button
                                type="button"
                                onClick={() => copyText(vid.link)}
                                className="rounded-lg border border-[#22d3a7]/45 bg-[#22d3a7]/15 px-2.5 py-1 text-[11px] font-bold text-[#9ef7df] cursor-pointer"
                              >
                                {isAr ? 'نسخ الرابط' : 'Copy'}
                              </button>
                            </div>
                          </div>
                        ) : (
                          <GiftAssetPlayer
                            key={`${vid.id}_${cardDesktopStreamMap[vid.id] ? 'retry' : 'init'}`}
                            name={vid.name}
                            link={vid.link}
                            isAr={isAr}
                            isDesktopApp={isDesktopApp}
                            onErrorFallback={() =>
                              setCardVideoErrorMap((prev) => ({ ...prev, [vid.id]: true }))
                            }
                          />
                        )
                      ) : (
                        <GiftCardOuterPreview
                          video={vid}
                          isDesktopApp={isDesktopApp}
                          isAr={isAr}
                          cacheEpoch={cacheEpoch}
                          onPlay={() => {
                            setCardVideoErrorMap((prev) => ({ ...prev, [vid.id]: false }));
                            setActiveGalleryVideoId(vid.id);
                          }}
                        />
                      )}
                    </div>

                    <div className="flex flex-1 flex-col gap-2 p-2.5 sm:gap-2.5 sm:p-3.5">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="line-clamp-2 text-xs font-extrabold text-white" title={vid.name}>
                          {vid.name}
                        </h3>
                        {!(isArchiveFilename(vid.name) || isArchiveFilename(vid.link)) && (
                          <button
                            type="button"
                            onClick={() => setPreviewVideo({ name: vid.name, link: vid.link })}
                            title={isAr ? 'تكبير الفيديو' : 'Expand'}
                            className="rounded-lg border border-[#292942] bg-[#171726] p-1.5 text-[#b5bcd3] hover:text-white cursor-pointer shrink-0"
                          >
                            <Play className="h-3 w-3" />
                          </button>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-1 text-[11px] text-[#8d94ad] tabular-nums">
                        <span>{formatBytes(vid.size)}</span>
                        {isTemporaryExpiringUrl(vid.link) ? (
                          <span className="inline-flex items-center gap-1 rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                            <AlertTriangle className="h-2.5 w-2.5" />
                            <span>{isAr ? 'رابط مؤقت' : 'Temporary'}</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
                            <ShieldCheck className="h-2.5 w-2.5" />
                            <span>{isAr ? 'دائم مدى الحياة' : 'Lifetime'}</span>
                          </span>
                        )}
                        <span>{formatDateShort(vid.date)}</span>
                      </div>

                      <select
                        value={vid.category}
                        onChange={(e) => handleMoveVideoCategory(vid.id, e.target.value)}
                        className="w-full rounded-lg border border-[#26263d] bg-[#0b0b13] px-2.5 py-1.5 text-[11px] font-bold text-[#d1d5db] outline-none focus:border-[#7c5cff]"
                      >
                        {gallery.categories.map((cat) => (
                          <option key={cat.id} value={cat.id}>
                            {isAr ? `التصنيف: ${cat.name}` : `Category: ${cat.name}`}
                          </option>
                        ))}
                      </select>

                      <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-1">
                        <button
                          type="button"
                          onClick={() => copyText(vid.link)}
                          className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-[#2a2a44] bg-[#161626] px-2.5 py-1.5 text-[11px] font-bold text-white hover:border-[#22d3a7] cursor-pointer"
                        >
                          <Copy className="h-3 w-3" />
                          <span>{isAr ? 'نسخ' : 'Copy'}</span>
                        </button>

                        {isTemporaryExpiringUrl(vid.link) && (
                          <button
                            type="button"
                            disabled={upgradingUrl === vid.link}
                            onClick={() => void handleUpgradePermanentUrl(vid.link, vid.name)}
                            title={isAr ? 'ترقية إلى رابط دائم مدى الحياة' : 'Upgrade to permanent CDN'}
                            className="inline-flex items-center justify-center gap-1 rounded-lg border border-amber-500/50 bg-amber-500/15 px-2 py-1.5 text-[11px] font-bold text-amber-200 hover:bg-amber-500/25 disabled:opacity-60 cursor-pointer"
                          >
                            <ArrowUpCircle className="h-3 w-3" />
                            <span>
                              {upgradingUrl === vid.link
                                ? isAr
                                  ? 'جاري...'
                                  : '...'
                                : isAr
                                  ? 'ترقية لدائم'
                                  : 'Make Permanent'}
                            </span>
                          </button>
                        )}

                        <a
                          href={vid.link}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center justify-center gap-1 rounded-lg border border-[#2a2a44] bg-[#161626] px-2.5 py-1.5 text-[11px] font-bold text-[#d1d5db] hover:border-[#7c5cff]"
                        >
                          <ExternalLink className="h-3 w-3" />
                        </a>

                        {confirmRemoveId === vid.id ? (
                          <button
                            type="button"
                            onClick={() => handleRemoveVideo(vid.id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-500 bg-rose-600 px-2.5 py-1.5 text-[11px] font-extrabold text-white cursor-pointer"
                          >
                            {isAr ? 'تأكيد الحذف' : 'Confirm'}
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmRemoveId(vid.id)}
                            title={isAr ? 'حذف من المعرض' : 'Remove'}
                            className="inline-flex items-center justify-center rounded-lg border border-rose-500/30 bg-rose-500/10 p-1.5 text-rose-300 hover:bg-rose-500/20 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                ))}
              </div>
              {filteredGalleryVideos.length > studioVisibleLimit && (
                <div className="flex justify-center pt-2">
                  <button
                    type="button"
                    onClick={() => setStudioVisibleLimit((prev) => prev + 24)}
                    className="rounded-xl border border-[#2d2d48] bg-[#141422] px-5 py-2.5 text-xs font-extrabold text-[#9ef7df] hover:border-[#22d3a7] cursor-pointer"
                  >
                    {isAr
                      ? `عرض المزيد (${filteredGalleryVideos.length - studioVisibleLimit} متبقي)`
                      : `Load More (${filteredGalleryVideos.length - studioVisibleLimit} remaining)`}
                  </button>
                </div>
              )}
              </>
            )}
          </div>
        )}

        {/* TAB 3: UPLOAD HISTORY */}
        {activeTab === 'history' && (
          <div className="space-y-4 rounded-2xl border border-[#232338] bg-[#11111b] p-4 md:p-5">
            <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <div>
                <h2 className="text-sm font-extrabold text-white">
                  {isAr ? 'سجل الروابط المرفوعة' : 'Uploaded Video Links History'}
                </h2>
                <p className="text-xs text-[#9ca3af]">
                  {isAr
                    ? 'جميع الروابط المباشرة التي تم إنشاؤها عبر الأداة مع إمكانية إضافتها للمعرض بضغطة واحدة.'
                    : 'All uploaded direct video links with instant copy and gallery actions.'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative w-full md:w-[250px]">
                  <Search className="pointer-events-none absolute top-1/2 start-3 h-3.5 w-3.5 -translate-y-1/2 text-[#7f87a2]" />
                  <input
                    type="search"
                    value={historySearch}
                    onChange={(e) => setHistorySearch(e.target.value)}
                    placeholder={isAr ? 'ابحث في السجل...' : 'Search history...'}
                    className="w-full rounded-xl border border-[#272740] bg-[#0b0b13] py-2 ps-9 pe-3 text-xs text-white outline-none focus:border-[#7c5cff]"
                  />
                </div>

                {filteredHistory.length > 0 && (
                  <button
                    type="button"
                    onClick={() => copyAllLinks(filteredHistory, 'history', false)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#22d3a7]/45 bg-[#22d3a7]/15 px-3 py-2 text-xs font-bold text-[#9ef7df] hover:bg-[#22d3a7]/25 cursor-pointer whitespace-nowrap"
                  >
                    {copiedBulkTag === 'history' ? (
                      <Check className="h-3.5 w-3.5" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    <span>
                      {copiedBulkTag === 'history'
                        ? isAr
                          ? 'تم النسخ'
                          : 'Copied'
                        : isAr
                          ? `نسخ كل الروابط (${filteredHistory.length})`
                          : `Copy All (${filteredHistory.length})`}
                    </span>
                  </button>
                )}

                {history.length > 0 &&
                  (confirmClearHistory ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={handleClearHistory}
                        className="rounded-xl bg-rose-600 px-3 py-2 text-xs font-extrabold text-white cursor-pointer"
                      >
                        {isAr ? 'تأكيد مسح السجل' : 'Confirm Clear'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmClearHistory(false)}
                        className="rounded-xl border border-[#2a2a42] bg-[#181828] px-3 py-2 text-xs font-bold text-[#d1d5db] cursor-pointer"
                      >
                        {isAr ? 'إلغاء' : 'Cancel'}
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmClearHistory(true)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs font-bold text-rose-200 hover:bg-rose-500/20 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>{isAr ? 'مسح السجل' : 'Clear History'}</span>
                    </button>
                  ))}
              </div>
            </div>

            {filteredHistory.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#26263d] bg-[#0b0b13] p-10 text-center text-xs text-[#8f96ae]">
                {isAr ? 'سجل الروابط فارغ حالياً.' : 'Upload history is empty.'}
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-[#232338]">
                <table className="w-full border-collapse text-start text-xs">
                  <thead className="bg-[#0b0b13] text-[#98a0b8]">
                    <tr>
                      <th className="p-3 font-bold text-start">{isAr ? 'الاسم' : 'Name'}</th>
                      <th className="p-3 font-bold text-start">{isAr ? 'الرابط' : 'Direct Link'}</th>
                      <th className="p-3 font-bold text-start">{isAr ? 'الحجم' : 'Size'}</th>
                      <th className="p-3 font-bold text-start">{isAr ? 'التاريخ' : 'Date'}</th>
                      <th className="p-3 font-bold text-end">{isAr ? 'إجراءات' : 'Actions'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1e1e30] bg-[#0f0f19]">
                    {filteredHistory.map((item) => {
                      const alreadyInGallery = galleryLinksSet.has(item.link);
                      const isTemp = isTemporaryExpiringUrl(item.link);
                      return (
                        <tr key={item.id} className="hover:bg-[#151525]">
                          <td className="p-3 font-bold text-white">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span>{item.name}</span>
                              {isTemp ? (
                                <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                                  {isAr ? 'مؤقت' : 'Temp'}
                                </span>
                              ) : (
                                <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
                                  {isAr ? 'دائم مدى الحياة' : 'Lifetime'}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="p-3" dir="ltr">
                            <a
                              href={item.link}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[#22d3a7] hover:underline"
                            >
                              {item.link}
                            </a>
                          </td>
                          <td className="p-3 tabular-nums text-[#b5bcd3]">
                            {formatBytes(item.size)}
                          </td>
                          <td className="p-3 tabular-nums text-[#98a0b8]">
                            {formatDateShort(item.date)}
                          </td>
                          <td className="p-3">
                            <div className="flex items-center justify-end gap-1.5">
                              {isTemp && (
                                <button
                                  type="button"
                                  disabled={upgradingUrl === item.link}
                                  onClick={() => void handleUpgradePermanentUrl(item.link, item.name)}
                                  className="rounded-lg border border-amber-500/50 bg-amber-500/15 px-2.5 py-1 text-[11px] font-bold text-amber-200 hover:bg-amber-500/25 disabled:opacity-60 cursor-pointer"
                                >
                                  {upgradingUrl === item.link
                                    ? isAr
                                      ? 'جاري الترقية...'
                                      : 'Upgrading...'
                                    : isAr
                                      ? 'ترقية لدائم'
                                      : 'Upgrade'}
                                </button>
                              )}
                              {!(isArchiveFilename(item.name) || isArchiveFilename(item.link)) && (
                                <button
                                  type="button"
                                  onClick={() => setPreviewVideo({ name: item.name, link: item.link })}
                                  className="rounded-lg border border-[#2a2a44] bg-[#161626] px-2.5 py-1 text-[11px] font-bold text-white hover:border-[#7c5cff] cursor-pointer"
                                >
                                  {isAr ? 'تشغيل' : 'Play'}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => copyText(item.link)}
                                className="rounded-lg border border-[#2a2a44] bg-[#161626] px-2.5 py-1 text-[11px] font-bold text-[#9ef7df] hover:border-[#22d3a7] cursor-pointer"
                              >
                                {isAr ? 'نسخ' : 'Copy'}
                              </button>
                              {!alreadyInGallery ? (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    try {
                                      await addVideoToGallery({
                                        name: item.name,
                                        link: item.link,
                                        ...(item.thumb ? { thumb: item.thumb } : {}),
                                        size: item.size,
                                        category: 'all',
                                      });
                                      showNotice(
                                        'ok',
                                        isAr ? 'تمت الإضافة للمعرض' : 'Added to gallery'
                                      );
                                    } catch {}
                                  }}
                                  className="rounded-lg border border-[#7c5cff]/50 bg-[#7c5cff]/15 px-2.5 py-1 text-[11px] font-bold text-[#dcd2ff] hover:bg-[#7c5cff]/25 cursor-pointer"
                                >
                                  {isAr ? '+ للمعرض' : '+ Gallery'}
                                </button>
                              ) : (
                                <span className="text-[11px] font-bold text-emerald-300 px-1.5">
                                  {isAr ? 'بالمعرض' : 'In Gallery'}
                                </span>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* TAB 4: SETTINGS */}
        {activeTab === 'settings' && (
          <form
            onSubmit={handleSaveSettings}
            className="mx-auto max-w-2xl space-y-5 rounded-2xl border border-[#232338] bg-[#11111b] p-5"
          >
            <div>
              <h2 className="text-base font-extrabold text-white">
                {isAr ? 'إعدادات صفحة المعرض والرفع' : 'Gallery & Upload Settings'}
              </h2>
              <p className="mt-0.5 text-xs text-[#9ca3af]">
                {isAr
                  ? 'تتحكم هذه الإعدادات في مظهر صفحة المعرض العامة (/g) وملف gallery.html المصدّر للعملاء.'
                  : 'Customize the public client gallery page (/g) and exported gallery.html.'}
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-bold text-[#cbd5e1]">
                  {isAr ? 'عنوان المعرض' : 'Gallery Title'}
                </label>
                <input
                  type="text"
                  required
                  value={settingsTitle}
                  onChange={(e) => setSettingsTitle(e.target.value)}
                  className="w-full rounded-xl border border-[#272740] bg-[#0b0b13] px-3 py-2.5 text-xs text-white outline-none focus:border-[#22d3a7]"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold text-[#cbd5e1]">
                  {isAr ? 'الوصف الفرعي للمعرض' : 'Gallery Subtitle'}
                </label>
                <input
                  type="text"
                  value={settingsSubtitle}
                  onChange={(e) => setSettingsSubtitle(e.target.value)}
                  className="w-full rounded-xl border border-[#272740] bg-[#0b0b13] px-3 py-2.5 text-xs text-white outline-none focus:border-[#22d3a7]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-bold text-[#cbd5e1]">
                  {isAr ? 'رقم واتساب للتواصل (داخل المعرض)' : 'WhatsApp Contact Number'}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={settingsWhatsapp}
                  onChange={(e) => setSettingsWhatsapp(e.target.value)}
                  placeholder="00201027633072"
                  className="w-full rounded-xl border border-[#272740] bg-[#0b0b13] px-3 py-2.5 text-xs text-white outline-none focus:border-[#22d3a7]"
                />
                {waHrefPreview && (
                  <p className="mt-1 text-[11px] text-[#22d3a7]" dir="ltr">
                    {waHrefPreview}
                  </p>
                )}
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold text-[#cbd5e1]">
                  {isAr ? 'لون التمييز الأساسي للمعرض' : 'Gallery Accent Color'}
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={settingsAccent}
                    onChange={(e) => setSettingsAccent(e.target.value)}
                    className="h-10 w-12 cursor-pointer rounded-lg border border-[#272740] bg-[#0b0b13] p-1"
                  />
                  <div className="flex flex-wrap gap-1.5">
                    {ACCENT_PRESETS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setSettingsAccent(c)}
                        className={`h-6 w-6 rounded-md border cursor-pointer ${
                          settingsAccent.toLowerCase() === c ? 'border-white scale-110' : 'border-white/20'
                        }`}
                        style={{ backgroundColor: c }}
                        aria-label={c}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-[#cbd5e1]">
                {isAr
                  ? 'الدومين الدائم للمعرض والروابط (اختياري — يُثبّت رابط المعرض للأبد)'
                  : 'Permanent Gallery Base Domain (Optional)'}
              </label>
              <div className="flex flex-wrap gap-2">
                <input
                  type="url"
                  dir="ltr"
                  value={settingsPermanentBaseUrl}
                  onChange={(e) => setSettingsPermanentBaseUrl(e.target.value)}
                  placeholder="https://ais-pre-...run.app"
                  className="min-w-[220px] flex-1 rounded-xl border border-[#272740] bg-[#0b0b13] px-3 py-2.5 text-xs text-white outline-none focus:border-[#22d3a7]"
                />
                {typeof window !== 'undefined' &&
                  window.location.hostname.startsWith('ais-dev-') && (
                    <button
                      type="button"
                      onClick={() =>
                        setSettingsPermanentBaseUrl(
                          `${window.location.protocol}//${window.location.host.replace(/^ais-dev-/, 'ais-pre-')}`
                        )
                      }
                      className="rounded-xl border border-[#22d3a7]/45 bg-[#22d3a7]/15 px-3 py-2 text-[11px] font-bold text-[#9ef7df] hover:bg-[#22d3a7]/25 cursor-pointer whitespace-nowrap"
                    >
                      {isAr ? 'تعبئة رابط المشاركة الدائم' : 'Fill Shared Domain'}
                    </button>
                  )}
              </div>
              <p className="mt-1 text-[11px] text-[#8f96ae]">
                {isAr
                  ? 'اتركه فارغاً لاستخدام رابط التطبيق الدائم الحالي (/g/) والمزامنة التلقائية مع Firestore، أو أدخل دومينك الدائم المخصص.'
                  : 'Leave blank to use the active permanent /g/ gallery link backed by Firestore, or enter a custom permanent origin.'}
              </p>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-[#cbd5e1]">
                {isAr
                  ? 'كود حساب Catbox (userhash) — اختياري'
                  : 'Catbox Account Userhash (Optional)'}
              </label>
              <input
                type="text"
                dir="ltr"
                value={catboxUserhash}
                onChange={(e) => setCatboxUserhash(e.target.value)}
                placeholder={isAr ? 'اتركه فارغاً للرفع العام التلقائي' : 'Leave blank for anonymous upload'}
                className="w-full rounded-xl border border-[#272740] bg-[#0b0b13] px-3 py-2.5 text-xs text-white outline-none focus:border-[#7c5cff]"
              />
              <p className="mt-1 text-[11px] text-[#8f96ae]">
                {isAr
                  ? 'يُحفظ محلياً في متصفحك فقط لإدارة ملفاتك على حسابك الخاص في Catbox إن وجد.'
                  : 'Stored locally in your browser only.'}
              </p>
            </div>

            <div className="flex justify-end border-t border-[#202033] pt-4">
              <button
                type="submit"
                disabled={savingSettings}
                className="rounded-xl bg-[#22d3a7] px-5 py-2.5 text-xs font-extrabold text-[#062019] hover:bg-[#19be95] disabled:opacity-60 cursor-pointer"
              >
                {savingSettings
                  ? isAr
                    ? 'جاري الحفظ...'
                    : 'Saving...'
                  : isAr
                    ? 'حفظ الإعدادات'
                    : 'Save Settings'}
              </button>
            </div>
          </form>
        )}

        {activeTab === 'settings' && (
          <section className="mx-auto max-w-2xl space-y-4 rounded-2xl border border-[#232338] bg-[#11111b] p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-extrabold text-white">
                  {isAr ? 'التخزين المؤقت الدائم على الجهاز (الكاش)' : 'Persistent Desktop & Browser Cache'}
                </h3>
                <p className="mt-0.5 text-xs text-[#9ca3af]">
                  {isAr
                    ? 'كل الملفات والهدايا والصور المصغرة تبقى مكيشة على الهارد حتى لو أغلقت التطبيق أو أعدت تشغيل الويندوز.'
                    : 'Media assets, thumbnails, and cached files remain saved on disk across app closes and Windows reboots.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void refreshStudioCacheStats()}
                disabled={loadingStudioCacheStats}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#2a2a44] bg-[#161626] px-3 py-1.5 text-xs font-bold text-[#cbd5e1] hover:border-[#22d3a7] hover:text-white cursor-pointer"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loadingStudioCacheStats ? 'animate-spin' : ''}`} />
                <span>{isAr ? 'فحص الحجم' : 'Check Size'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-[#25253d] bg-[#0b0b13] p-3">
                <div className="text-[11px] font-semibold text-[#94a3b8]">
                  {isAr ? 'إجمالي الكاش المحفوظ' : 'Total Cached'}
                </div>
                <div className="mt-1 text-base font-extrabold text-[#22d3a7] tabular-nums">
                  {studioCacheStats ? formatCacheByteSize(studioCacheStats.totalBytes) : '—'}
                </div>
              </div>
              <div className="rounded-xl border border-[#25253d] bg-[#0b0b13] p-3">
                <div className="text-[11px] font-semibold text-[#94a3b8]">
                  {isAr ? 'وسائط النسخة على القرص' : 'Disk Media Cache'}
                </div>
                <div className="mt-1 text-base font-extrabold text-white tabular-nums">
                  {studioCacheStats
                    ? formatCacheByteSize(studioCacheStats.desktopDiskBytes + studioCacheStats.chromiumDiskBytes)
                    : '—'}
                </div>
              </div>
              <div className="rounded-xl border border-[#25253d] bg-[#0b0b13] p-3">
                <div className="text-[11px] font-semibold text-[#94a3b8]">
                  {isAr ? 'كاش المتصفح والمصغرات' : 'Browser & Thumb Cache'}
                </div>
                <div className="mt-1 text-base font-extrabold text-[#dcd2ff] tabular-nums">
                  {studioCacheStats
                    ? formatCacheByteSize(studioCacheStats.indexedDbBytes + studioCacheStats.cacheStorageBytes)
                    : '—'}
                </div>
              </div>
            </div>

            {studioCacheStats?.cacheDir && (
              <div
                className="truncate rounded-xl border border-[#232338] bg-[#090910] px-3 py-2 font-mono text-[11px] text-[#94a3b8]"
                dir="ltr"
                title={studioCacheStats.cacheDir}
              >
                {studioCacheStats.cacheDir}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#202033] pt-4">
              <p className="text-[11px] text-[#94a3b8]">
                {isAr
                  ? 'ملاحظة: حذف الكاش يمسح الملفات المكيشة فقط ولن يحذف حسابك أو معرضك أو الروابط الدائمة.'
                  : 'Accounts, gallery, permanent links, and upload history remain untouched.'}
              </p>
              <button
                type="button"
                id="studioSettingsClearCacheBtn"
                disabled={clearingStudioCache}
                onClick={async () => {
                  if (clearingStudioCache) return;
                  setClearingStudioCache(true);
                  try {
                    const res = await clearAllPersistentCaches();
                    await refreshStudioCacheStats();
                    showNotice(
                      res.ok ? 'ok' : 'err',
                      res.ok
                        ? isAr
                          ? `تم حذف جميع الأشياء المكيشة في النسخة بنجاح${res.freedBytes > 0 ? ` (تم تحرير ${formatCacheByteSize(res.freedBytes)})` : ''}`
                          : `Cleared all cached data (${formatCacheByteSize(res.freedBytes)} freed)`
                        : res.error || (isAr ? 'تعذر حذف الكاش' : 'Cache clear failed')
                    );
                  } finally {
                    setClearingStudioCache(false);
                  }
                }}
                className="inline-flex items-center gap-2 rounded-xl border border-rose-500/45 bg-rose-600/20 px-4 py-2.5 text-xs font-extrabold text-rose-100 hover:bg-rose-600/35 disabled:opacity-60 cursor-pointer"
              >
                {clearingStudioCache ? (
                  <RefreshCw className="h-4 w-4 animate-spin" />
                ) : (
                  <Trash2 className="h-4 w-4 text-rose-300" />
                )}
                <span>
                  {isAr ? 'حذف جميع الاشياء المكيشه في النسخه' : 'Clear All Cached Data'}
                </span>
              </button>
            </div>
          </section>
        )}
      </div>

      {/* In-App Video Preview Modal */}
      {previewVideo && (
        <div
          className="fixed inset-0 z-[500] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          onClick={() => setPreviewVideo(null)}
        >
          <div
            className="w-full max-w-3xl overflow-hidden rounded-2xl border border-[#2d2d48] bg-[#11111b] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#222238] px-4 py-3">
              <span className="truncate text-sm font-extrabold text-white">{previewVideo.name}</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => copyText(previewVideo.link)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#2a2a44] bg-[#161626] px-2.5 py-1 text-xs font-bold text-[#9ef7df] cursor-pointer"
                >
                  <Copy className="h-3.5 w-3.5" />
                  <span>{isAr ? 'نسخ الرابط' : 'Copy'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewVideo(null)}
                  className="rounded-lg border border-[#2a2a44] bg-[#161626] p-1.5 text-[#cbd5e1] hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="relative flex aspect-video items-center justify-center bg-black">
              {previewVideoError ? (
                <div className="flex flex-col items-center justify-center gap-3 p-6 text-center">
                  <p className="text-xs font-bold text-rose-300">
                    {isAr
                      ? 'تعذر تشغيل الفيديو مباشرة هنا (قد يكون ترميز H.264 يحتاج تشغيله عبر جوجل كروم أو تثبيت FFmpeg في ويندوز)'
                      : 'Video could not play directly inside this player'}
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setPreviewVideoError(false);
                        setPreviewUseDesktopStream(false);
                      }}
                      className="rounded-lg border border-[#2d2d48] bg-[#161626] px-3 py-1.5 text-xs font-bold text-white hover:border-[#22d3a7] cursor-pointer"
                    >
                      {isAr ? 'إعادة المحاولة' : 'Retry'}
                    </button>
                    <button
                      type="button"
                      onClick={() => copyText(previewVideo.link)}
                      className="rounded-lg border border-[#22d3a7]/50 bg-[#22d3a7]/15 px-3 py-1.5 text-xs font-bold text-[#9ef7df] cursor-pointer"
                    >
                      {isAr ? 'نسخ رابط الفيديو' : 'Copy Video Link'}
                    </button>
                    {!isDesktopApp && (
                      <a
                        href={previewVideo.link}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded-lg border border-[#7c5cff]/50 bg-[#7c5cff]/15 px-3 py-1.5 text-xs font-bold text-[#dcd2ff]"
                      >
                        {isAr ? 'فتح في تبويب جديد' : 'Open in New Tab'}
                      </a>
                    )}
                  </div>
                </div>
              ) : (
                <GiftAssetPlayer
                  key={`${previewVideo.link}_${previewUseDesktopStream ? 'retry' : 'init'}`}
                  name={previewVideo.name}
                  link={previewVideo.link}
                  isAr={isAr}
                  isDesktopApp={isDesktopApp}
                  onErrorFallback={() => setPreviewVideoError(true)}
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* Desktop App In-App Client Gallery Preview Modal */}
      {showDesktopGalleryModal && (
        <div
          className="fixed inset-0 z-[500] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          onClick={() => setShowDesktopGalleryModal(false)}
        >
          <div
            className="w-full max-w-6xl overflow-hidden rounded-2xl border border-[#2d2d48] bg-[#11111b] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#222238] px-4 py-3">
              <div className="flex items-center gap-2">
                <span className="text-sm font-extrabold text-white">
                  {isAr ? 'معاينة معرض العملاء' : 'Client Gallery Preview'}
                </span>
                <span className="rounded-lg border border-[#22d3a7]/30 bg-[#22d3a7]/10 px-2 py-0.5 text-[11px] font-bold text-[#9ef7df]">
                  {isAr ? 'تشغيل محلي داخل التطبيق' : 'In-App Preview'}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href="/api/video-links/gallery/export"
                  download="gallery.html"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#2f2f4a] bg-[#171726] px-3 py-1.5 text-xs font-bold text-white hover:border-[#22d3a7]"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>{isAr ? 'تصدير gallery.html للمشاركة' : 'Export gallery.html'}</span>
                </a>
                <button
                  type="button"
                  onClick={() => setShowDesktopGalleryModal(false)}
                  className="rounded-lg border border-[#2a2a44] bg-[#161626] p-1.5 text-[#cbd5e1] hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <iframe
              src="/g"
              title={isAr ? 'معرض العملاء' : 'Client Gallery'}
              className="h-[78vh] w-full border-0 bg-[#08090e]"
            />
          </div>
        </div>
      )}
    </div>
  );
}

export default VideoLinksStudio;
