import React from 'react';
import {
  Bell,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clapperboard,
  CopyPlus,
  Crown,
  Download,
  FilePlus2,
  Globe,
  Home,
  ImagePlus,
  KeyRound,
  Layers,
  Link2,
  Loader2,
  Maximize2,
  Menu,
  MessageCircle,
  MonitorDown,
  Pin,
  PinOff,
  RefreshCw,
  Scissors,
  Search,
  Settings,
  Shield,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Type,
  User,
  Wand2,
  X,
  Zap,
} from 'lucide-react';
import { DesktopDownloadsCenter } from '../../components/DesktopDownloadsCenter';
import { DesktopCacheCenter } from '../../components/DesktopCacheCenter';
import { AdminDashboardTabId } from '../../components/AdminDashboardModal';
import {
  BroadcastNotification,
  PlatformSettings,
  PlatformState,
  UserAccount,
  getEffectiveAdminPermissions,
  getFeatureFreeAttemptsStatus,
  getUserProSubscriptionInfo,
  isNavbarFeatureVisibleToUser,
} from '../../utils/platformStore';
import { getTranslation } from '../../utils/i18n';
import { usePWAInstall } from '../../hooks/usePWAInstall';
import { useHorizontalDragScroll } from '../../hooks/useHorizontalDragScroll';

type AttemptStatus = ReturnType<typeof getFeatureFreeAttemptsStatus>;

const TOPBAR_PINNED_KEY = 'motiontools_topbar_pinned_v1';
const LEGACY_SIDEBAR_PINNED_KEY = 'motiontools_sidebar_pinned_v1';

interface TopBarToolItem {
  key: string;
  id: string;
  dataV: string;
  label: string;
  title: string;
  icon: React.ReactNode;
  visible: boolean;
  isActive: boolean;
  attemptStatus: AttemptStatus;
  onClick?: () => void;
}

export interface ConvertWorkspaceTab {
  id: string;
  number: number;
  isPrimary: boolean;
  fileName: string | null;
}

export interface AppNavbarProps {
  platformState: PlatformState;
  settings: PlatformSettings;
  users: UserAccount[];
  currentUser: UserAccount | null;
  adminPreviewRole: PlatformState['adminPreviewRole'];
  isAr: boolean;
  t: ReturnType<typeof getTranslation>;
  safeNavbarLogoUrl: string;
  safeNavbarSiteName: string;
  hasAdminAccess: boolean;
  isSuperAdmin: boolean;
  effectiveIsPro: boolean;
  canDownloadWindowsApp: boolean;
  navMenuOpen: boolean;
  setNavMenuOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setAdminInitialTab: React.Dispatch<React.SetStateAction<AdminDashboardTabId>>;
  setAdminOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setWindowsInstallerOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setIosInstallHintOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setProModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setCertModalInitialId: React.Dispatch<React.SetStateAction<string | undefined>>;
  setCertModalOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setNotifOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setAuthOpen: React.Dispatch<React.SetStateAction<boolean>>;
  handleToggleLanguage: () => void;
  handleHardRefreshApp: () => void;
  handleMarkAllNotificationsRead: () => void;
  isRefreshingApp: boolean;
  whatsappUrl: string;
  pwaInstall: ReturnType<typeof usePWAInstall>;
  unreadNotifications: BroadcastNotification[];
  latestUnreadImportant: BroadcastNotification | undefined;
  bannerDismissed: boolean;
  homeAttemptStatus: AttemptStatus;
  convertStudioAttemptStatus: AttemptStatus;
  batchConvertAttemptStatus: AttemptStatus;
  svgaEditorAttemptStatus: AttemptStatus;
  giftStudioAttemptStatus: AttemptStatus;
  giftImageAttemptStatus: AttemptStatus;
  goldDesignerAttemptStatus: AttemptStatus;
  giftFinderAttemptStatus: AttemptStatus;
  geniusAttemptStatus: AttemptStatus;
  svgaStudioProAttemptStatus: AttemptStatus;
  smartAssetCutterAttemptStatus: AttemptStatus;
  imageSizeMatcherAttemptStatus: AttemptStatus;
  videoLinksAttemptStatus: AttemptStatus;
  videoDownloaderAttemptStatus: AttemptStatus;
  renderAdminHiddenBadge: (viewId: string) => React.ReactNode;
  renderNavProBadge: (status: AttemptStatus) => React.ReactNode;
  activeView: string;
  convertTabs: ConvertWorkspaceTab[];
  activeConvertTabId: string;
  isCloningConvertTab: boolean;
  onSelectConvertTab: (tabId: string) => void;
  onDuplicateConvertTab: (mode: 'blank' | 'with-project') => void;
  onCloseConvertTab: (tabId: string) => void;
}

function loadPinnedKeys(): string[] {
  try {
    const raw =
      localStorage.getItem(TOPBAR_PINNED_KEY) ||
      localStorage.getItem(LEGACY_SIDEBAR_PINNED_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter((x): x is string => typeof x === 'string' && x.trim().length > 0);
    }
  } catch {
    // Ignore storage errors
  }
  return [];
}

export function AppNavbar(props: AppNavbarProps) {
  const {
    platformState,
    settings,
    currentUser,
    adminPreviewRole,
    isAr,
    t,
    safeNavbarLogoUrl,
    safeNavbarSiteName,
    hasAdminAccess,
    isSuperAdmin,
    effectiveIsPro,
    canDownloadWindowsApp,
    navMenuOpen,
    setNavMenuOpen,
    setAdminInitialTab,
    setAdminOpen,
    setWindowsInstallerOpen,
    setIosInstallHintOpen,
    setProModalOpen,
    setCertModalInitialId,
    setCertModalOpen,
    setNotifOpen,
    setAuthOpen,
    handleToggleLanguage,
    handleHardRefreshApp,
    handleMarkAllNotificationsRead,
    isRefreshingApp,
    whatsappUrl,
    pwaInstall,
    unreadNotifications,
    latestUnreadImportant,
    bannerDismissed,
    homeAttemptStatus,
    convertStudioAttemptStatus,
    batchConvertAttemptStatus,
    svgaEditorAttemptStatus,
    giftStudioAttemptStatus,
    giftImageAttemptStatus,
    goldDesignerAttemptStatus,
    giftFinderAttemptStatus,
    geniusAttemptStatus,
    svgaStudioProAttemptStatus,
    smartAssetCutterAttemptStatus,
    imageSizeMatcherAttemptStatus,
    videoLinksAttemptStatus,
    videoDownloaderAttemptStatus,
    renderAdminHiddenBadge,
    renderNavProBadge,
    activeView,
    convertTabs,
    activeConvertTabId,
    isCloningConvertTab,
    onSelectConvertTab,
    onDuplicateConvertTab,
    onCloseConvertTab,
  } = props;

  const [pinnedKeys, setPinnedKeys] = React.useState<string[]>(loadPinnedKeys);
  const [pinMode, setPinMode] = React.useState<boolean>(false);
  const [dupPopoverPos, setDupPopoverPos] = React.useState<{ top: number; left: number } | null>(null);
  const dupBtnRef = React.useRef<HTMLButtonElement | null>(null);

  const linksScroll = useHorizontalDragScroll([
    isAr,
    currentUser?.id,
    currentUser?.role,
    adminPreviewRole,
    settings,
    convertTabs.length,
    activeConvertTabId,
    pinnedKeys.length,
    pinMode,
  ]);

  React.useEffect(() => {
    try {
      localStorage.setItem(TOPBAR_PINNED_KEY, JSON.stringify(pinnedKeys));
    } catch {
      // Ignore quota errors
    }
  }, [pinnedKeys]);

  React.useEffect(() => {
    if (!dupPopoverPos && !pinMode) return;
    const closeDup = () => setDupPopoverPos(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDupPopoverPos(null);
        setPinMode(false);
      }
    };
    window.addEventListener('resize', closeDup);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('resize', closeDup);
      window.removeEventListener('keydown', onKey);
    };
  }, [dupPopoverPos, pinMode]);

  const togglePin = (key: string) => {
    setPinnedKeys((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key]
    );
  };

  const activeConvertTab =
    convertTabs.find((tab) => tab.id === activeConvertTabId) || convertTabs[0];

  const handleDuplicateBtnClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (isCloningConvertTab) return;
    if (typeof (window as any).__checkNavViewAccess === 'function') {
      const allowed = (window as any).__checkNavViewAccess('convert');
      if (!allowed) return;
    }

    const activeHasFile = Boolean(activeConvertTab?.fileName);
    if (!activeHasFile) {
      setDupPopoverPos(null);
      onDuplicateConvertTab('blank');
      return;
    }

    if (dupPopoverPos) {
      setDupPopoverPos(null);
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const menuWidth = 246;
    const clampedLeft = Math.max(
      8,
      Math.min(window.innerWidth - menuWidth - 8, rect.left + rect.width / 2 - menuWidth / 2)
    );
    setDupPopoverPos({
      top: rect.bottom + 8,
      left: clampedLeft,
    });
  };

  const allItems: TopBarToolItem[] = [
    {
      key: 'home',
      id: 'homeNavTab',
      dataV: 'home',
      label: isAr ? 'الرئيسية' : 'Home',
      title: isAr ? 'الصفحة الرئيسية' : 'Home',
      icon: <Home size={12.5} style={{ color: '#cbd5e1', flexShrink: 0 }} />,
      visible: isNavbarFeatureVisibleToUser('home', currentUser, settings, adminPreviewRole),
      isActive: activeView === 'home',
      attemptStatus: homeAttemptStatus,
    },
    {
      key: 'convert',
      id: 'convertNavTab',
      dataV: 'convert',
      label: isAr ? 'معالجة' : 'Convert',
      title: activeConvertTab?.fileName
        ? `${t.navMotionProcessing} — ${activeConvertTab.fileName}`
        : t.navMotionProcessing,
      icon: <Wand2 size={12.5} style={{ color: '#c4b5fd', flexShrink: 0 }} />,
      visible: isNavbarFeatureVisibleToUser('convert', currentUser, settings, adminPreviewRole),
      isActive: activeView === 'convert',
      attemptStatus: convertStudioAttemptStatus,
      onClick: () => {
        const primary = convertTabs[0];
        if (primary) onSelectConvertTab(primary.id);
      },
    },
    {
      key: 'batch-convert',
      id: 'batchConvertNavTab',
      dataV: 'batch-convert',
      label: isAr ? 'جماعي' : 'Batch',
      title: t.navBatchConvert,
      icon: <Layers size={12.5} style={{ color: '#a5b4fc', flexShrink: 0 }} />,
      visible: isNavbarFeatureVisibleToUser('batch-convert', currentUser, settings, adminPreviewRole),
      isActive: activeView === 'batch-convert',
      attemptStatus: batchConvertAttemptStatus,
    },
    {
      key: 'editor',
      id: 'editorNavTab',
      dataV: 'editor',
      label: isAr ? 'محرر SVGA' : 'Editor',
      title: t.navSvgaEditor,
      icon: <SlidersHorizontal size={12.5} style={{ color: '#93c5fd', flexShrink: 0 }} />,
      visible: isNavbarFeatureVisibleToUser('editor', currentUser, settings, adminPreviewRole),
      isActive: activeView === 'editor',
      attemptStatus: svgaEditorAttemptStatus,
    },
    {
      key: 'gifts',
      id: 'giftsStudioNavBtn',
      dataV: 'gifts',
      label: isAr ? 'الهدايا' : 'Gifts',
      title: t.navGiftsStudio,
      icon: <Clapperboard size={12.5} style={{ color: '#fbbf24', flexShrink: 0 }} />,
      visible: isNavbarFeatureVisibleToUser('gifts', currentUser, settings, adminPreviewRole),
      isActive: activeView === 'gifts',
      attemptStatus: giftStudioAttemptStatus,
    },
    {
      key: 'gift-image',
      id: 'giftImageCreatorNavBtn',
      dataV: 'gift-image',
      label: isAr ? 'صورة هدية' : 'Gift Img',
      title: t.navGiftImageCreator,
      icon: <ImagePlus size={12.5} style={{ color: '#c084fc', flexShrink: 0 }} />,
      visible: isNavbarFeatureVisibleToUser('gift-image', currentUser, settings, adminPreviewRole),
      isActive: activeView === 'gift-image',
      attemptStatus: giftImageAttemptStatus,
    },
    {
      key: 'gold-designer',
      id: 'goldDesignerNavBtn',
      dataV: 'gold-designer',
      label: isAr ? 'أسماء 3D' : '3D Names',
      title: isAr ? 'مصمم الأسماء 3D' : '3D Name Designer',
      icon: <Type size={12.5} style={{ color: '#fde68a', flexShrink: 0 }} />,
      visible: isNavbarFeatureVisibleToUser('gold-designer', currentUser, settings, adminPreviewRole),
      isActive: activeView === 'gold-designer',
      attemptStatus: goldDesignerAttemptStatus,
    },
    {
      key: 'gift-finder',
      id: 'aiGiftFinderNavBtn',
      dataV: 'gift-finder',
      label: isAr ? 'باحث AI' : 'AI Finder',
      title: isAr ? 'باحث الهدايا AI' : 'AI Gift Finder',
      icon: <Search size={12.5} style={{ color: '#38bdf8', flexShrink: 0 }} />,
      visible: isNavbarFeatureVisibleToUser('gift-finder', currentUser, settings, adminPreviewRole),
      isActive: activeView === 'gift-finder',
      attemptStatus: giftFinderAttemptStatus,
    },
    {
      key: 'genius',
      id: 'geniusPortalNavBtn',
      dataV: 'genius',
      label: 'Genius',
      title: isAr
        ? 'فتح منصة SVGA Genius المدمجة في نافذة واحدة داخل الموقع'
        : 'Open Integrated SVGA Genius Platform in One Window',
      icon: <Zap size={12.5} style={{ color: '#a78bfa', flexShrink: 0 }} />,
      visible: isNavbarFeatureVisibleToUser('genius', currentUser, settings, adminPreviewRole),
      isActive: activeView === 'genius',
      attemptStatus: geniusAttemptStatus,
    },
    {
      key: 'svga-studio-pro',
      id: 'svgaStudioProNavBtn',
      dataV: 'svga-studio-pro',
      label: isAr ? 'مؤثرات' : 'VFX Pro',
      title: isAr
        ? 'فتح استوديو مؤثرات وطبقات SVGA Pro بالذكاء الاصطناعي'
        : 'Open SVGA Studio Pro AI VFX & Layer Editor',
      icon: <Sparkles size={12.5} style={{ color: '#d8b4fe', flexShrink: 0 }} />,
      visible: isNavbarFeatureVisibleToUser('svga-studio-pro', currentUser, settings, adminPreviewRole),
      isActive: activeView === 'svga-studio-pro',
      attemptStatus: svgaStudioProAttemptStatus,
    },
    {
      key: 'smart-asset-cutter',
      id: 'smartAssetCutterNavBtn',
      dataV: 'smart-asset-cutter',
      label: isAr ? 'القص' : 'Cutter',
      title: isAr
        ? 'فتح Smart Asset Cutter — القص الذكي للعناصر'
        : 'Open Smart Asset Cutter',
      icon: <Scissors size={12.5} style={{ color: '#e6cf9c', flexShrink: 0 }} />,
      visible: isNavbarFeatureVisibleToUser('smart-asset-cutter', currentUser, settings, adminPreviewRole),
      isActive: activeView === 'smart-asset-cutter',
      attemptStatus: smartAssetCutterAttemptStatus,
    },
    {
      key: 'image-size-matcher',
      id: 'imageSizeMatcherNavBtn',
      dataV: 'image-size-matcher',
      label: isAr ? 'مطابقة المقاسات' : 'Size Matcher',
      title: isAr
        ? 'مطابقة مقاسات وصيغ الصور بالجملة مع صورة مرجعية واحدة (PRO IMAGE SIZE MATCHER)'
        : 'PRO Image Size Matcher — Match batch image dimensions to a reference image',
      icon: <Maximize2 size={12.5} style={{ color: '#a78bfa', flexShrink: 0 }} />,
      visible: isNavbarFeatureVisibleToUser('image-size-matcher', currentUser, settings, adminPreviewRole),
      isActive: activeView === 'image-size-matcher',
      attemptStatus: imageSizeMatcherAttemptStatus,
    },
    {
      key: 'video-links',
      id: 'videoLinksNavBtn',
      dataV: 'video-links',
      label: isAr ? 'الروابط' : 'Links',
      title: isAr
        ? 'أداة روابط الفيديو المباشرة وضغط الفيديو ومعرض الأعمال'
        : 'Video Links Generator, Compression & Portfolio Gallery',
      icon: <Link2 size={12.5} style={{ color: '#34d399', flexShrink: 0 }} />,
      visible: isNavbarFeatureVisibleToUser('video-links', currentUser, settings, adminPreviewRole),
      isActive: activeView === 'video-links',
      attemptStatus: videoLinksAttemptStatus,
    },
    {
      key: 'video-downloader',
      id: 'videoDownloaderNavBtn',
      dataV: 'video-downloader',
      label: isAr ? 'التنزيل' : 'Download',
      title: isAr
        ? 'منزّل الفيديوهات والصوتيات من الروابط بجودات متعددة (yt-dlp + FFmpeg)'
        : 'Video & Audio Downloader from URLs (yt-dlp + FFmpeg)',
      icon: <Download size={12.5} style={{ color: '#38bdf8', flexShrink: 0 }} />,
      visible: isNavbarFeatureVisibleToUser('video-downloader', currentUser, settings, adminPreviewRole),
      isActive: activeView === 'video-downloader',
      attemptStatus: videoDownloaderAttemptStatus,
    },
  ];

  const visibleItems = allItems.filter((item) => item.visible);
  const pinnedSet = new Set(pinnedKeys);
  const pinnedItems = pinnedKeys
    .map((key) => visibleItems.find((item) => item.key === key))
    .filter((item): item is TopBarToolItem => Boolean(item));
  const unpinnedItems = visibleItems.filter((item) => !pinnedSet.has(item.key));

  const renderTopTab = (item: TopBarToolItem, isPinned: boolean) => {
    const isConvertItem = item.key === 'convert';

    if (pinMode) {
      return (
        <button
          key={item.key}
          type="button"
          onClick={() => togglePin(item.key)}
          className={`nav-tab nav-pin-pick${isPinned ? ' is-pinned' : ''}`}
          title={
            isPinned
              ? isAr
                ? `إلغاء تثبيت "${item.title}" من الأول`
                : `Unpin "${item.title}"`
              : isAr
                ? `تثبيت "${item.title}" في أول الشريط`
                : `Pin "${item.title}" to start`
          }
        >
          {isPinned ? (
            <PinOff size={11} style={{ color: '#fbbf24', flexShrink: 0 }} />
          ) : (
            <Pin size={11} style={{ color: '#94a3b8', flexShrink: 0 }} />
          )}
          <span dir={isAr ? 'rtl' : 'ltr'}>{item.label}</span>
        </button>
      );
    }

    if (isConvertItem) {
      if (convertTabs.length <= 1) {
        return (
          <div
            key={item.key}
            id="convertNavGroup"
            className={`nav-split-group${item.isActive ? ' is-active' : ''}${isPinned ? ' is-pinned-item' : ''}`}
            style={{
              flex: '0 0 auto',
              flexShrink: 0,
              minWidth: 'max-content',
              whiteSpace: 'nowrap',
              colorScheme: 'dark',
              forcedColorAdjust: 'none',
            }}
          >
            <a
              id={item.id}
              data-v={item.dataV}
              className={`nav-split-main${item.isActive ? ' on' : ''}`}
              onClick={item.onClick}
              title={item.title}
              draggable={false}
              style={{
                flexShrink: 0,
                whiteSpace: 'nowrap',
                height: '100%',
                padding: '0 6px',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '3.5px',
                fontSize: '10px',
                lineHeight: 1,
                fontWeight: item.isActive ? 700 : 600,
                color: item.isActive ? '#ffffff' : '#cbd5e1',
                background: 'transparent',
                backgroundColor: 'transparent',
                border: 'none',
                textDecoration: 'none',
                WebkitAppearance: 'none',
                appearance: 'none',
                WebkitTapHighlightColor: 'transparent',
                userSelect: 'none',
                forcedColorAdjust: 'none',
                colorScheme: 'dark',
              }}
            >
              {isPinned && <span className="nav-pin-dot" aria-hidden="true" />}
              {item.icon}
              <span dir={isAr ? 'rtl' : 'ltr'}>{item.label}</span>
              {renderNavProBadge(item.attemptStatus)}
              {renderAdminHiddenBadge(item.dataV)}
            </a>
            <span
              className="nav-split-sep"
              aria-hidden="true"
              style={{
                width: '1px',
                height: '14px',
                background: item.isActive
                  ? 'rgba(196, 181, 253, 0.36)'
                  : 'rgba(255, 255, 255, 0.12)',
                flexShrink: 0,
              }}
            />
            <button
              ref={dupBtnRef}
              type="button"
              id="duplicateConvertPageBtn"
              className="nav-split-action"
              onClick={handleDuplicateBtnClick}
              disabled={isCloningConvertTab}
              title={
                isAr
                  ? 'نسخ صفحة جديدة من معالجة وتحويل الهدايا'
                  : 'Duplicate converter page'
              }
              aria-label={isAr ? 'نسخ صفحة معالجة وتحويل الهدايا' : 'Duplicate converter page'}
              style={{
                flexShrink: 0,
                whiteSpace: 'nowrap',
                padding: '0 5px',
                height: '100%',
                border: 'none',
                background: dupPopoverPos ? 'rgba(124, 92, 255, 0.34)' : 'transparent',
                backgroundColor: dupPopoverPos ? 'rgba(124, 92, 255, 0.34)' : 'transparent',
                color: item.isActive ? '#e9d5ff' : '#94a3b8',
                cursor: isCloningConvertTab ? 'wait' : 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                WebkitAppearance: 'none',
                appearance: 'none',
                WebkitTapHighlightColor: 'transparent',
                forcedColorAdjust: 'none',
                colorScheme: 'dark',
              }}
            >
              {isCloningConvertTab ? (
                <Loader2 size={11.5} className="animate-spin" />
              ) : (
                <CopyPlus size={11.5} />
              )}
            </button>
          </div>
        );
      }

      return (
        <div
          key={item.key}
          id="convertNavGroup"
          style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', flexShrink: 0 }}
        >
          {convertTabs.map((tab) => {
            const isTabActive = activeView === 'convert' && activeConvertTabId === tab.id;
            if (tab.isPrimary) {
              return (
                <a
                  key={tab.id}
                  id="convertNavTab"
                  data-v="convert"
                  className={`nav-tab${isTabActive ? ' on' : ''}${isPinned ? ' is-pinned-item' : ''}`}
                  onClick={() => onSelectConvertTab(tab.id)}
                  title={
                    tab.fileName
                      ? `${t.navMotionProcessing} ${tab.number} — ${tab.fileName}`
                      : `${t.navMotionProcessing} ${tab.number}`
                  }
                >
                  {isPinned && <span className="nav-pin-dot" aria-hidden="true" />}
                  {item.icon}
                  <span dir={isAr ? 'rtl' : 'ltr'}>{item.label}</span>
                  <span style={{ fontSize: '9.5px', fontWeight: 800, color: isTabActive ? '#d8b4fe' : '#80808f' }}>
                    {tab.number}
                  </span>
                </a>
              );
            }
            return (
              <div
                key={tab.id}
                className={`nav-split-group${isTabActive ? ' is-active' : ''}`}
              >
                <button
                  type="button"
                  id={`convertNavTab-${tab.id}`}
                  onClick={() => onSelectConvertTab(tab.id)}
                  title={
                    tab.fileName
                      ? `${t.navMotionProcessing} ${tab.number} — ${tab.fileName}`
                      : `${t.navMotionProcessing} ${tab.number}`
                  }
                  style={{
                    border: 'none',
                    background: 'transparent',
                    height: '100%',
                    padding: '0 6px',
                    fontSize: '10.5px',
                    fontWeight: isTabActive ? 700 : 600,
                    color: isTabActive ? '#f5f3ff' : '#9ca3b8',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                  }}
                >
                  {tab.number}
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onCloseConvertTab(tab.id);
                  }}
                  title={isAr ? 'إغلاق هذه الصفحة' : 'Close this page'}
                  style={{
                    border: 'none',
                    borderInlineStart: '1px solid rgba(255,255,255,0.08)',
                    background: 'transparent',
                    color: '#80808f',
                    width: '18px',
                    height: '100%',
                    padding: 0,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <X size={10} />
                </button>
              </div>
            );
          })}
          <button
            ref={dupBtnRef}
            type="button"
            id="duplicateConvertPageBtn"
            onClick={handleDuplicateBtnClick}
            disabled={isCloningConvertTab}
            className="nav-action-btn"
            style={{ width: '24px', height: '28px', padding: 0, color: '#d8b4fe' }}
            title={isAr ? 'نسخ صفحة إضافية' : 'Duplicate converter page'}
          >
            {isCloningConvertTab ? (
              <Loader2 size={11.5} className="animate-spin" />
            ) : (
              <CopyPlus size={11.5} />
            )}
          </button>
        </div>
      );
    }

    return (
      <a
        key={item.key}
        id={item.id}
        data-v={item.dataV}
        className={`nav-tab${item.isActive ? ' on' : ''}${isPinned ? ' is-pinned-item' : ''}`}
        title={item.title}
        onClick={item.onClick}
      >
        {isPinned && <span className="nav-pin-dot" aria-hidden="true" />}
        {item.icon}
        <span dir={isAr ? 'rtl' : 'ltr'}>{item.label}</span>
        {renderNavProBadge(item.attemptStatus)}
        {renderAdminHiddenBadge(item.dataV)}
      </a>
    );
  };

  return (
    <>
      <nav dir="ltr" className="mt-topbar">
        {/* Brand Logo (anchored at start) */}
        <div
          className="logo"
          style={{ cursor: 'pointer' }}
          data-v="home"
          title={isAr ? 'الصفحة الرئيسية' : 'Home'}
          dir="ltr"
        >
          {safeNavbarLogoUrl ? (
            <img
              id="siteBrandLogoImg"
              src={safeNavbarLogoUrl}
              alt={safeNavbarSiteName}
              style={{
                width: '22px',
                height: '22px',
                borderRadius: '6px',
                objectFit: 'contain',
                flexShrink: 0,
              }}
            />
          ) : (
            <i></i>
          )}
          <span id="siteBrandName">{safeNavbarSiteName}</span>
        </div>

        <span className="nav-brand-sep" aria-hidden="true" />

        {/* ALL tools in one single sleek horizontal bar — pinned tools always appear FIRST */}
        <div className="links-shell">
          {linksScroll.canScrollLeft && (
            <button
              type="button"
              className="nav-scroll-btn left"
              onClick={() => linksScroll.scrollByStep('left')}
              aria-label={isAr ? 'تمرير الشريط لليسار' : 'Scroll toolbar left'}
              title={isAr ? 'عرض المزيد لليسار' : 'Scroll left'}
            >
              <ChevronLeft size={13} />
            </button>
          )}
          <div
            ref={linksScroll.containerRef}
            className={`links${linksScroll.isOverflowing ? ' is-overflowing' : ''}${pinMode ? ' is-pin-mode' : ''}`}
            {...linksScroll.containerProps}
          >
            {pinnedItems.length > 0 && (
              <>
                {pinnedItems.map((item) => renderTopTab(item, true))}
                <span className="nav-pin-sep" aria-hidden="true" />
              </>
            )}
            {unpinnedItems.map((item) => renderTopTab(item, false))}
          </div>
          {linksScroll.canScrollRight && (
            <button
              type="button"
              className="nav-scroll-btn right"
              onClick={() => linksScroll.scrollByStep('right')}
              aria-label={isAr ? 'تمرير الشريط لليمين' : 'Scroll toolbar right'}
              title={isAr ? 'عرض المزيد لليمين' : 'Scroll right'}
            >
              <ChevronRight size={13} />
            </button>
          )}
        </div>

        <span className="nav-brand-sep" aria-hidden="true" />

        {/* Utility Actions Cluster */}
        <div className="nav-actions" style={{ display: 'flex', alignItems: 'center', gap: '4px', flexShrink: 0 }}>
          {/* Explicit «تثبيت» button to pin favorite buttons to the front of the top bar */}
          <button
            type="button"
            id="topBarPinModeBtn"
            onClick={() => setPinMode((prev) => !prev)}
            className={`nav-pin-toggle-btn${pinMode ? ' active' : ''}${pinnedItems.length > 0 ? ' has-pins' : ''}`}
            title={
              pinMode
                ? isAr
                  ? 'اضغط هنا بعد الانتهاء من تثبيت الأزرار في الأول'
                  : 'Click when done pinning buttons'
                : isAr
                  ? 'تثبيت: اضغط ثم اختر الأزرار التي تريد تثبيتها في أول الشريط'
                  : 'Pin: click any button to pin it to the start of the bar'
            }
          >
            <Pin size={12} />
            <span>{pinMode ? (isAr ? 'تم' : 'Done') : isAr ? 'تثبيت' : 'Pin'}</span>
            {pinnedItems.length > 0 && (
              <span className="nav-pin-count">{pinnedItems.length}</span>
            )}
          </button>

          {/* Consolidated Quick-Actions Menu Button */}
          <div
            id="navQuickActionsContainer"
            style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}
          >
            <button
              type="button"
              id="navQuickActionsMenuBtn"
              className="nav-action-btn"
              onClick={() => setNavMenuOpen((prev) => !prev)}
              aria-expanded={navMenuOpen}
              style={{
                padding: '0 8px',
                border: navMenuOpen
                  ? '1px solid rgba(167, 139, 250, 0.72)'
                  : '1px solid rgba(255, 255, 255, 0.1)',
                background: navMenuOpen
                  ? 'rgba(124, 92, 255, 0.22)'
                  : 'rgba(255, 255, 255, 0.04)',
                color: navMenuOpen ? '#f5f3ff' : '#e2e8f0',
                fontSize: '11px',
                fontWeight: 700,
                gap: '4px',
                whiteSpace: 'nowrap',
              }}
            >
              <Menu size={12.5} style={{ color: '#c4b5fd', flexShrink: 0 }} />
              <span>{isAr ? 'القائمة' : 'Menu'}</span>
              <ChevronDown
                size={11.5}
                style={{
                  opacity: 0.75,
                  transform: navMenuOpen ? 'rotate(180deg)' : 'none',
                  transition: 'transform 0.18s ease',
                }}
              />
            </button>

            {navMenuOpen && (
              <>
                <div
                  onClick={() => setNavMenuOpen(false)}
                  style={{ position: 'fixed', inset: 0, zIndex: 98 }}
                />
                <div
                  id="navQuickActionsDropdown"
                  dir={isAr ? 'rtl' : 'ltr'}
                  style={{
                    position: 'absolute',
                    top: 'calc(100% + 8px)',
                    insetInlineEnd: 0,
                    minWidth: '255px',
                    background: 'rgba(15, 16, 26, 0.98)',
                    border: '1px solid rgba(154, 124, 255, 0.4)',
                    borderRadius: '12px',
                    padding: '8px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '6px',
                    boxShadow:
                      '0 16px 40px rgba(0, 0, 0, 0.75), 0 0 24px rgba(124, 92, 255, 0.18)',
                    backdropFilter: 'blur(16px)',
                    zIndex: 99,
                  }}
                >
                  {hasAdminAccess && (
                    <button
                      type="button"
                      id="adminDashBtn"
                      onClick={() => {
                        setNavMenuOpen(false);
                        setAdminInitialTab('users');
                        setAdminOpen(true);
                      }}
                      style={{
                        width: '100%',
                        padding: '8px 12px',
                        borderRadius: '9px',
                        border: isSuperAdmin
                          ? '1px solid rgba(124, 92, 255, 0.5)'
                          : '1px solid rgba(16, 185, 129, 0.5)',
                        background: isSuperAdmin
                          ? 'rgba(124, 92, 255, 0.15)'
                          : 'rgba(16, 185, 129, 0.13)',
                        color: isSuperAdmin ? '#e0d4ff' : '#6ee7b7',
                        fontSize: '12px',
                        fontWeight: 700,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        textAlign: 'start',
                      }}
                    >
                      {isSuperAdmin ? <Settings size={14} /> : <Shield size={14} />}
                      <span>{t.navAdminDashboard}</span>
                    </button>
                  )}

                  {canDownloadWindowsApp && (
                    <button
                      type="button"
                      id="windowsInstallerMenuBtn"
                      onClick={() => {
                        setNavMenuOpen(false);
                        setWindowsInstallerOpen(true);
                      }}
                      style={{
                        width: '100%',
                        padding: '8px 12px',
                        borderRadius: '9px',
                        border: '1px solid rgba(124, 92, 255, 0.45)',
                        background: 'rgba(124, 92, 255, 0.12)',
                        color: '#ddd6fe',
                        fontSize: '12px',
                        fontWeight: 700,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        textAlign: 'start',
                      }}
                    >
                      <MonitorDown size={14} />
                      <span>{isAr ? 'تنزيل مثبت ويندوز (أوفلاين)' : 'Windows Offline Installer'}</span>
                    </button>
                  )}

                  {(pwaInstall.isInstallable || pwaInstall.isIOS) && !pwaInstall.isInstalled && (
                    <button
                      type="button"
                      id="pwaInstallMenuBtn"
                      onClick={async () => {
                        setNavMenuOpen(false);
                        if (pwaInstall.isInstallable) {
                          await pwaInstall.install();
                        } else if (pwaInstall.isIOS) {
                          setIosInstallHintOpen(true);
                        }
                      }}
                      style={{
                        width: '100%',
                        padding: '8px 12px',
                        borderRadius: '9px',
                        border: '1px solid rgba(56, 189, 248, 0.45)',
                        background:
                          'linear-gradient(135deg, rgba(14, 165, 233, 0.16), rgba(59, 130, 246, 0.1))',
                        color: '#bae6fd',
                        fontSize: '12px',
                        fontWeight: 800,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        textAlign: 'start',
                      }}
                    >
                      <Download size={14} />
                      <span>
                        {isAr ? 'تثبيت التطبيق على الجهاز' : 'Install App (Windows / Mobile)'}
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    id="proSubscribeNavBtn"
                    onClick={() => {
                      setNavMenuOpen(false);
                      setProModalOpen(true);
                    }}
                    style={{
                      width: '100%',
                      padding: '8px 12px',
                      borderRadius: '9px',
                      border: '1px solid rgba(245, 158, 11, 0.55)',
                      background:
                        'linear-gradient(135deg, rgba(245, 158, 11, 0.18), rgba(217, 119, 6, 0.12))',
                      color: '#fde047',
                      fontSize: '12px',
                      fontWeight: 800,
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      textAlign: 'start',
                    }}
                  >
                    <Crown size={14} />
                    <span>{isAr ? 'اشتراك برو (Pro)' : 'Subscribe Pro'}</span>
                  </button>

                  {Boolean(platformState.settings.giftCertificateEnabled) && (
                    <button
                      type="button"
                      id="giftCertMenuBtn"
                      onClick={() => {
                        setNavMenuOpen(false);
                        setCertModalInitialId(undefined);
                        setCertModalOpen(true);
                      }}
                      style={{
                        width: '100%',
                        padding: '8px 12px',
                        borderRadius: '9px',
                        border: '1px solid rgba(245, 158, 11, 0.45)',
                        background: 'rgba(15, 23, 42, 0.92)',
                        color: '#fde047',
                        fontSize: '12px',
                        fontWeight: 800,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        textAlign: 'start',
                      }}
                    >
                      <ShieldCheck size={14} />
                      <span>
                        {isAr
                          ? 'شهادة توثيق الهدايا والتحقق'
                          : 'Gift Authentication & Verify'}
                      </span>
                    </button>
                  )}

                  {whatsappUrl && (
                    <a
                      id="whatsappNavBtn"
                      href={whatsappUrl}
                      target="_blank"
                      rel="noreferrer"
                      onClick={() => setNavMenuOpen(false)}
                      style={{
                        width: '100%',
                        padding: '8px 12px',
                        borderRadius: '9px',
                        border: '1px solid rgba(37, 211, 102, 0.4)',
                        background: 'rgba(37, 211, 102, 0.1)',
                        color: '#4ade80',
                        fontSize: '12px',
                        fontWeight: 700,
                        textDecoration: 'none',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                      }}
                    >
                      <MessageCircle size={14} />
                      <span>{isAr ? 'تواصل عبر WhatsApp' : 'Contact on WhatsApp'}</span>
                    </a>
                  )}

                  <button
                    type="button"
                    id="langToggleBtn"
                    onClick={() => {
                      setNavMenuOpen(false);
                      handleToggleLanguage();
                    }}
                    style={{
                      width: '100%',
                      padding: '8px 12px',
                      borderRadius: '9px',
                      border: '1px solid #2b2b3d',
                      background: '#161622',
                      color: '#cbd5e1',
                      fontSize: '12px',
                      fontWeight: 700,
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      textAlign: 'start',
                    }}
                  >
                    <Globe size={14} />
                    <span>
                      {isAr ? `تغيير اللغة (${t.navLangToggle})` : `Language (${t.navLangToggle})`}
                    </span>
                  </button>

                  <DesktopCacheCenter isAr={isAr} variant="menu" />
                </div>
              </>
            )}
          </div>

          <button
            type="button"
            id="globalAppRefreshBtn"
            className="nav-action-btn"
            onClick={handleHardRefreshApp}
            aria-label={isAr ? 'إعادة تحديث الموقع' : 'Refresh App'}
            title={
              isAr
                ? 'إعادة تحديث الموقع وتنشيط الذاكرة فوراً'
                : 'Refresh & reset application immediately'
            }
            style={{ width: '28px', padding: 0 }}
          >
            <RefreshCw
              className={isRefreshingApp ? 'animate-spin' : ''}
              style={{ width: '13px', height: '13px' }}
            />
          </button>

          <DesktopDownloadsCenter isAr={isAr} />

          <button
            type="button"
            id="bellBtn"
            className="nav-action-btn"
            aria-label={t.navNotifications}
            onClick={() => setNotifOpen((p) => !p)}
            style={{
              position: 'relative',
              padding: unreadNotifications.length > 0 ? '0 7px' : '0',
              width: unreadNotifications.length > 0 ? 'auto' : '28px',
              gap: '4px',
            }}
          >
            <Bell size={13.5} />
            {unreadNotifications.length > 0 && (
              <span
                id="bellUnreadBadge"
                style={{
                  background: '#ef4444',
                  color: '#fff',
                  fontSize: '9.5px',
                  fontWeight: 800,
                  padding: '0 4px',
                  borderRadius: '6px',
                  lineHeight: '15px',
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                {unreadNotifications.length}
              </span>
            )}
          </button>

          <button
            type="button"
            id="userAccountBtn"
            onClick={() => setAuthOpen(true)}
            className="av nav-user-btn"
            style={{
              width: 'auto',
              height: '28px',
              padding: '0 8px',
              borderRadius: '8px',
              border: currentUser
                ? isSuperAdmin
                  ? '1px solid rgba(139, 92, 246, 0.55)'
                  : hasAdminAccess
                    ? '1px solid rgba(16, 185, 129, 0.55)'
                    : effectiveIsPro
                      ? '1px solid rgba(245, 158, 11, 0.55)'
                      : '1px solid rgba(255, 255, 255, 0.12)'
                : '1px solid rgba(139, 92, 246, 0.45)',
              background: currentUser
                ? isSuperAdmin
                  ? 'rgba(124, 92, 255, 0.15)'
                  : hasAdminAccess
                    ? 'rgba(16, 185, 129, 0.14)'
                    : effectiveIsPro
                      ? 'rgba(245, 158, 11, 0.14)'
                      : 'rgba(255, 255, 255, 0.04)'
                : 'rgba(124, 92, 255, 0.18)',
              color: currentUser
                ? isSuperAdmin
                  ? '#ede9fe'
                  : hasAdminAccess
                    ? '#6ee7b7'
                    : effectiveIsPro
                      ? '#fde047'
                      : '#e2e8f0'
                : '#ede9fe',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
              cursor: 'pointer',
              fontWeight: 700,
              fontSize: '10.5px',
              transition: 'background 0.15s ease, border-color 0.15s ease',
            }}
          >
            {currentUser ? (
              isSuperAdmin ? (
                <Crown size={12.5} style={{ color: '#fbbf24', flexShrink: 0 }} />
              ) : hasAdminAccess ? (
                <Shield size={12.5} style={{ color: '#34d399', flexShrink: 0 }} />
              ) : effectiveIsPro ? (
                <Zap size={12.5} style={{ color: '#fbbf24', flexShrink: 0 }} />
              ) : (
                <User size={12.5} style={{ color: '#94a3b8', flexShrink: 0 }} />
              )
            ) : (
              <KeyRound size={12.5} style={{ color: '#c4b5fd', flexShrink: 0 }} />
            )}
            <span style={{ maxWidth: '88px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {currentUser
                ? isSuperAdmin && (!currentUser.name || currentUser.name.includes('المدير العام'))
                  ? isAr
                    ? 'المدير العام'
                    : 'Admin'
                  : currentUser.name || currentUser.email.split('@')[0]
                : isAr
                  ? 'دخول'
                  : 'Sign In'}
            </span>
            {currentUser && (() => {
              const navSubInfo = getUserProSubscriptionInfo(currentUser, settings);
              return (
                <span
                  id="navbarUserRoleBadge"
                  style={{
                    fontSize: '8.5px',
                    padding: '1.5px 5px',
                    borderRadius: '5px',
                    background: isSuperAdmin
                      ? 'linear-gradient(135deg, #7c5cff, #6366f1)'
                      : hasAdminAccess
                        ? 'linear-gradient(135deg, #10b981, #059669)'
                        : effectiveIsPro
                          ? '#f59e0b'
                          : 'rgba(255, 255, 255, 0.1)',
                    color: hasAdminAccess || effectiveIsPro ? '#fff' : '#cbd5e1',
                    fontWeight: 800,
                    letterSpacing: '0.02em',
                    lineHeight: 1.2,
                    whiteSpace: 'nowrap',
                  }}
                >
                  {isSuperAdmin
                    ? 'SUPER'
                    : hasAdminAccess
                      ? `${currentUser.adminBadgeTitle || (isAr ? 'مشرف' : 'Mod')} (${getEffectiveAdminPermissions(currentUser).length})`
                      : effectiveIsPro
                        ? `${t.navProBadge}${navSubInfo.isActive && !navSubInfo.isPermanentAdmin ? (isAr ? ` • ${navSubInfo.remainingDays}ي` : ` • ${navSubInfo.remainingDays}d`) : ''}`
                        : t.navFreeBadge}
                </span>
              );
            })()}
          </button>
        </div>
      </nav>

      {/* Subtle thin helper bar only while Pin Mode is active */}
      {pinMode && (
        <div
          id="topBarPinBanner"
          dir={isAr ? 'rtl' : 'ltr'}
          style={{
            background: 'linear-gradient(90deg, rgba(245,158,11,0.16), rgba(124,92,255,0.14), rgba(245,158,11,0.16))',
            borderBottom: '1px solid rgba(251,191,36,0.38)',
            color: '#fde68a',
            padding: '4px 14px',
            fontSize: '11px',
            fontWeight: 700,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '8px',
            flexShrink: 0,
            zIndex: 190,
          }}
        >
          <Pin size={12} />
          <span>
            {isAr
              ? 'وضع التثبيت: اضغط على أي زر في الشريط العلوي لتثبيته في الأول (أو لإلغاء تثبيته)، ثم اضغط «تم»'
              : 'Pin mode: click any button in the top bar to pin/unpin it at the start, then click Done'}
          </span>
        </div>
      )}

      {/* Fixed-position Duplicate Mode Popover */}
      {dupPopoverPos && (
        <>
          <div
            onClick={() => setDupPopoverPos(null)}
            style={{ position: 'fixed', inset: 0, zIndex: 9998 }}
          />
          <div
            id="convertDuplicateModePopover"
            dir={isAr ? 'rtl' : 'ltr'}
            style={{
              position: 'fixed',
              top: `${dupPopoverPos.top}px`,
              left: `${dupPopoverPos.left}px`,
              width: '246px',
              background: 'rgba(15, 16, 26, 0.98)',
              border: '1px solid rgba(154, 124, 255, 0.48)',
              borderRadius: '12px',
              padding: '8px',
              display: 'flex',
              flexDirection: 'column',
              gap: '6px',
              boxShadow: '0 16px 38px rgba(0, 0, 0, 0.78), 0 0 22px rgba(124, 92, 255, 0.22)',
              backdropFilter: 'blur(16px)',
              zIndex: 9999,
            }}
          >
            <div
              style={{
                fontSize: '11px',
                fontWeight: 700,
                color: '#cbd5e1',
                padding: '2px 4px 4px',
                borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
              }}
            >
              {isAr ? 'نسخ صفحة معالجة الهدايا' : 'Duplicate Converter Page'}
            </div>
            <button
              type="button"
              onClick={() => {
                setDupPopoverPos(null);
                onDuplicateConvertTab('blank');
              }}
              style={{
                width: '100%',
                padding: '8px 10px',
                borderRadius: '9px',
                border: '1px solid rgba(124, 92, 255, 0.5)',
                background: 'rgba(124, 92, 255, 0.16)',
                color: '#f3e8ff',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'flex-start',
                gap: '8px',
                textAlign: 'start',
              }}
            >
              <FilePlus2 size={15} style={{ marginTop: '2px', flexShrink: 0, color: '#c4b5fd' }} />
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: '12px', fontWeight: 700 }}>
                  {isAr ? 'صفحة جديدة لمشروع آخر' : 'Blank Page (New Project)'}
                </div>
                <div style={{ fontSize: '10px', color: '#a5b4fc', marginTop: '1px' }}>
                  {isAr ? 'مساحة عمل مستقلة لرفع مشروع جديد' : 'Independent clean workspace'}
                </div>
              </div>
            </button>
            <button
              type="button"
              onClick={() => {
                setDupPopoverPos(null);
                onDuplicateConvertTab('with-project');
              }}
              style={{
                width: '100%',
                padding: '8px 10px',
                borderRadius: '9px',
                border: '1px solid #2b2b3d',
                background: '#151522',
                color: '#e2e8f0',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'flex-start',
                gap: '8px',
                textAlign: 'start',
              }}
            >
              <CopyPlus size={15} style={{ marginTop: '2px', flexShrink: 0, color: '#94a3b8' }} />
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ fontSize: '12px', fontWeight: 700 }}>
                  {isAr ? 'نسخ مع المشروع الحالي' : 'Clone With Current Project'}
                </div>
                {activeConvertTab?.fileName && (
                  <div
                    style={{
                      fontSize: '10px',
                      color: '#94a3b8',
                      marginTop: '1px',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {activeConvertTab.fileName}
                  </div>
                )}
              </div>
            </button>
          </div>
        </>
      )}

      {/* Top Broadcast Announcement Banner when unread notification exists */}
      {latestUnreadImportant && !bannerDismissed && (
        <div
          id="broadcastBanner"
          dir={isAr ? 'rtl' : 'ltr'}
          style={{
            background: 'linear-gradient(90deg, #4c1d95, #6d28d9, #4c1d95)',
            borderBottom: '1px solid rgba(255,255,255,0.18)',
            color: '#fff',
            padding: '6px 16px',
            fontSize: '12px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px',
            zIndex: 20,
            position: 'relative',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <span
              style={{
                background: '#fde047',
                color: '#000',
                fontWeight: 800,
                padding: '1px 7px',
                borderRadius: '99px',
                fontSize: '10px',
              }}
            >
              🔔 {t.notifNewBanner}
            </span>
            <b>{latestUnreadImportant.title}:</b>
            <span style={{ color: '#e9d5ff' }}>{latestUnreadImportant.message}</span>
          </div>
          <button
            type="button"
            onClick={handleMarkAllNotificationsRead}
            style={{
              background: 'rgba(0,0,0,0.3)',
              border: '1px solid rgba(255,255,255,0.25)',
              color: '#fff',
              borderRadius: '6px',
              padding: '2px 8px',
              fontSize: '11px',
              cursor: 'pointer',
              whiteSpace: 'nowrap',
            }}
          >
            ×
          </button>
        </div>
      )}
    </>
  );
}
