import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { initMotionToolsFixed } from './engine/motionTools';
import {
  isPagBinary,
  encodePagFileBinary,
  decodePagBinaryToMovie,
  decodePagWithLibpagFallback,
  renderSvgaMovieToWebpFrames,
  getBrowserLibpag,
} from './utils/pagEngine';
import type { AdminDashboardTabId } from './components/AdminDashboardModal';

const SvgaAeEditor = lazy(() => import('./components/SvgaAeEditor'));
const AdminDashboardModal = lazy(() => import('./components/AdminDashboardModal'));
const EdgeFeatherModal = lazy(() => import('./components/EdgeFeatherModal'));
const ChromaKeyModal = lazy(() => import('./components/ChromaKeyModal'));
const BatchImageModal = lazy(() => import('./components/BatchImageModal'));
const WatermarkModal = lazy(() => import('./components/WatermarkModal'));
const GiftImageCreator = lazy(() => import('./components/GiftImageCreator'));
const GoldNameDesignerStudio = lazy(() => import('./components/GoldNameDesignerStudio'));
const AiGiftFinderStudio = lazy(() =>
  import('./components/AiGiftFinderStudio').then((m) => ({ default: m.AiGiftFinderStudio }))
);
const BatchConvertStudio = lazy(() =>
  import('./components/BatchConvertStudio').then((m) => ({ default: m.BatchConvertStudio }))
);
const VideoLinksStudio = lazy(() =>
  import('./features/video-links/VideoLinksStudio').then((m) => ({ default: m.VideoLinksStudio }))
);
const VideoDownloaderStudio = lazy(() =>
  import('./features/video-downloader/VideoDownloaderStudio').then((m) => ({
    default: m.VideoDownloaderStudio,
  }))
);
const ImageSizeMatcherStudio = lazy(() =>
  import('./features/image-size-matcher/ImageSizeMatcherStudio').then((m) => ({
    default: m.ImageSizeMatcherStudio,
  }))
);
const SiteClosedScreen = lazy(() => import('./components/SiteClosedScreen'));
const ProjectComposerPanel = lazy(() => import('./components/ProjectComposerPanel'));
const GiftCertificateStudioModal = lazy(() =>
  import('./components/GiftCertificateStudioModal').then((m) => ({
    default: m.GiftCertificateStudioModal,
  }))
);
const GiftCertificateFloatingNotice = lazy(() =>
  import('./components/GiftCertificateStudioModal').then((m) => ({
    default: m.GiftCertificateFloatingNotice,
  }))
);

if (typeof window !== 'undefined') {
  (window as any).__pagEngine = {
    isPagBinary,
    encodePagFileBinary,
    decodePagBinaryToMovie,
    decodePagWithLibpagFallback,
    renderSvgaMovieToWebpFrames,
    getBrowserLibpag,
  };
}
import {
  ProjectComposerState,
  INITIAL_PROJECT_COMPOSER_STATE,
} from './utils/projectComposer';
import {
  PLATFORM_BRAND_NAME_AR,
  setGlobalAdminCertificateEnabled,
} from './utils/giftCertificateEngine';
import { BatchOperationsState } from './utils/batchImageOps';
import { AppliedWatermarkLayer } from './utils/watermark';
import {
  EdgeFeatherConfig,
  INITIAL_EDGE_FEATHER,
  applyEdgeFeatherToContext,
  applyEdgeFeatherToStageView,
} from './utils/edgeFeather';
import {
  ChromaKeyConfig,
  INITIAL_CHROMA_KEY,
  applyChromaKeyToContext,
} from './utils/chromaKey';
import { isScreenCaptureShortcut } from './utils/giftStudioUtils';
import {
  NotificationsPopover,
  ProSubscriptionModal,
  UserAuthModal,
} from './components/PlatformModals';
const PlatformGuideBook = lazy(() => import('./components/PlatformGuideBookModal'));
import { isQuickExportKeyEvent } from './utils/guideBookData';
import {
  ActivityLogEntry,
  BroadcastNotification,
  PlatformSettings,
  PlatformState,
  UserAccount,
  buildWhatsAppUrl,
  checkConversionPermission,
  loadPlatformState,
  savePlatformState,
  getDeletedUserIds,
  canAccessAdminDashboard,
  canUserCaptureScreen,
  hasAdminPermission,
  isSuperAdminUser,
  sanitizeUsersList,
  checkAndExpireUsersPro,
  sanitizeSiteLogoUrl,
  sanitizeSiteName,
  savePermanentBranding,
  loadPermanentBranding,
  mergeBrandingSettingsSafely,
  getFeatureFreeAttemptsStatus,
  consumeFeatureFreeAttempt,
  evaluatePlatformAccessBlock,
  getClientNetworkId,
  VIEW_TO_FEATURE_KEY_MAP,
  isNavbarFeatureVisibleToUser,
  getFirstVisibleNavbarView,
  canDownloadWindowsInstaller,
} from './utils/platformStore';
const WindowsInstallerModal = lazy(() => import('./components/WindowsInstallerModal'));
import { getTranslation } from './utils/i18n';
import { usePWAInstall } from './hooks/usePWAInstall';
import { initOsFileLaunchBridge } from './utils/osFileLaunch';
import {
  testFirebaseConnection,
  syncSettingsToFirestore,
  fetchFirestoreSettings,
  subscribeToFirestoreSettings,
  syncUsersToFirestore,
  saveUserToFirestore,
  subscribeToFirestoreUsers,
  fetchFirestoreUsers,
  syncNotificationsToFirestore,
  fetchFirestoreNotifications,
  subscribeToFirestoreNotifications,
  subscribeToFirestoreActivityLogs,
  fetchFirestoreActivityLogs,
  saveActivityLogToFirestore,
  purgeLegacyAdminsFromFirestore,
} from './utils/firebase';
import { AppNavbar, ConvertWorkspaceTab } from './features/layout/AppNavbar';
import { HomeView } from './features/home/HomeView';
import { ConverterStudioView } from './features/converter/ConverterStudioView';
import { GiftsStudioView } from './features/gifts/GiftsStudioView';
import { GeniusPortalView } from './features/genius/GeniusPortalView';
import { SvgaStudioProPortalView } from './features/svga-studio-pro/SvgaStudioProPortalView';
import { SmartAssetCutterStandalonePortal } from './addons/smartAssetCutterAddon';
import { OsFileLaunchToast } from './features/overlays/OsFileLaunchToast';
import { IosInstallHintModal } from './features/overlays/IosInstallHintModal';
import { PlatformBanLockdownScreen } from './features/overlays/PlatformBanLockdownScreen';
import { ScreenSecurityOverlay } from './features/overlays/ScreenSecurityOverlay';
import {
  computeNextMountedViews,
  notifyDesktopFeatureFocus,
  notifyPortalIframesFocus,
  pauseInactiveMediaElements,
  resourceFocusStore,
} from './utils/resourceFocusManager';

const isEmbedConvert =
  typeof window !== 'undefined' &&
  new URLSearchParams(window.location.search).get('embed') === 'convert';
const embedTabId =
  typeof window !== 'undefined'
    ? new URLSearchParams(window.location.search).get('tabId') || 'convert-embed'
    : 'convert-embed';

export default function App() {
  const [aeModalOpen, setAeModalOpen] = useState(false);
  const [externalSvgaFile, setExternalSvgaFile] = useState<File | null>(null);
  const [edgeFeather, setEdgeFeather] = useState<EdgeFeatherConfig>(INITIAL_EDGE_FEATHER);
  const [edgeFeatherModalOpen, setEdgeFeatherModalOpen] = useState(false);
  const [chromaKey, setChromaKey] = useState<ChromaKeyConfig>(INITIAL_CHROMA_KEY);
  const [chromaKeyModalOpen, setChromaKeyModalOpen] = useState(false);
  const [batchModalOpen, setBatchModalOpen] = useState(false);
  const [watermarkModalOpen, setWatermarkModalOpen] = useState(false);
  const [activeWatermarkCount, setActiveWatermarkCount] = useState(0);
  const [motionAssetsMap, setMotionAssetsMap] = useState<Record<string, string>>({});
  const [composerPanelOpen, setComposerPanelOpen] = useState(false);
  const [composerState, setComposerState] = useState<ProjectComposerState>(
    INITIAL_PROJECT_COMPOSER_STATE
  );
  const [isUploadingSecondary, setIsUploadingSecondary] = useState(false);
  const [projectBaseDims, setProjectBaseDims] = useState<{ w: number; h: number }>({
    w: 750,
    h: 1334,
  });
  const edgeFeatherRef = useRef<EdgeFeatherConfig>(edgeFeather);
  edgeFeatherRef.current = edgeFeather;
  const chromaKeyRef = useRef<ChromaKeyConfig>(chromaKey);
  chromaKeyRef.current = chromaKey;

  const [platformState, setPlatformState] = useState<PlatformState>(() => loadPlatformState());
  const { settings, users, currentUserId, notifications, readNotificationIds, adminPreviewRole } =
    platformState;
  const currentUser = users.find((u) => u.id === currentUserId) || null;
  const hasAdminAccess = canAccessAdminDashboard(currentUser);
  const isSuperAdmin = isSuperAdminUser(currentUser);
  const canCaptureScreen = canUserCaptureScreen(currentUser, adminPreviewRole);
  const canDownloadWindowsApp = canDownloadWindowsInstaller(currentUser, adminPreviewRole);

  const [adminOpen, setAdminOpen] = useState(false);
  const [adminInitialTab, setAdminInitialTab] = useState<AdminDashboardTabId>('users');
  const [authOpen, setAuthOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [proModalOpen, setProModalOpen] = useState(false);
  const [windowsInstallerOpen, setWindowsInstallerOpen] = useState(false);
  const [blockedFormatKey, setBlockedFormatKey] = useState('svga');
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [screenShieldActive, setScreenShieldActive] = useState(false);
  const [, setGuestAttemptTrigger] = useState(0);
  const [activeView, setActiveView] = useState<string>('convert');
  const [mountedViews, setMountedViews] = useState<Set<string>>(() => new Set(['home', 'convert']));
  const mountedViewsRef = useRef<Set<string>>(mountedViews);
  const [leftClickExportEnabled] = useState<boolean>(false);
  const [navMenuOpen, setNavMenuOpen] = useState<boolean>(false);
  const [isRefreshingApp, setIsRefreshingApp] = useState<boolean>(false);
  const [certModalOpen, setCertModalOpen] = useState<boolean>(false);
  const [certModalInitialId, setCertModalInitialId] = useState<string | undefined>(undefined);
  const [osOpenedFileToast, setOsOpenedFileToast] = useState<string | null>(null);
  const [iosInstallHintOpen, setIosInstallHintOpen] = useState<boolean>(false);
  const [giftsBgExport, setGiftsBgExport] = useState<{
    active: boolean;
    progress: number;
    doneCount: number;
    totalCount: number;
    label: string;
  }>({ active: false, progress: 0, doneCount: 0, totalCount: 0, label: '' });
  const [giftsBgDoneBanner, setGiftsBgDoneBanner] = useState<{
    doneCount: number;
    totalCount: number;
  } | null>(null);
  const activeViewRef = useRef(activeView);
  activeViewRef.current = activeView;
  const [convertTabs, setConvertTabs] = useState<ConvertWorkspaceTab[]>([
    { id: 'convert-main', number: 1, isPrimary: true, fileName: null },
  ]);
  const [activeConvertTabId, setActiveConvertTabId] = useState<string>('convert-main');
  const [isCloningConvertTab, setIsCloningConvertTab] = useState<boolean>(false);
  const [embedVisible, setEmbedVisible] = useState<boolean>(true);
  const convertIframeRefs = useRef<Record<string, HTMLIFrameElement | null>>({});
  const nextConvertTabNumRef = useRef<number>(2);
  const activeConvertTabIdRef = useRef(activeConvertTabId);
  activeConvertTabIdRef.current = activeConvertTabId;
  const convertTabsRef = useRef(convertTabs);
  convertTabsRef.current = convertTabs;
  const pendingArchivesRef = useRef<Record<string, { buffer: ArrayBuffer; fileName: string }>>({});
  const pendingSnapshotResolversRef = useRef<
    Record<
      string,
      {
        resolve: (
          val: { buffer: ArrayBuffer; fileName: string; sourceName: string } | null
        ) => void;
        timer: number;
      }
    >
  >({});
  const pwaInstall = usePWAInstall();
  const [previewBlockMode, setPreviewBlockMode] = useState<'account' | 'network' | null>(null);
  const clientNetworkId = getClientNetworkId();
  const accessBlock = evaluatePlatformAccessBlock({
    currentUser,
    settings,
    users,
    clientNetworkId,
    previewBlockMode,
  });

  const stateRef = useRef(platformState);
  stateRef.current = platformState;
  const lastLocalSettingsEditAtRef = useRef<number>(0);
  const lastLocalUsersEditAtRef = useRef<number>(0);

  const updatePlatformState = (updater: (prev: PlatformState) => PlatformState) => {
    setPlatformState((prev) => {
      const next = updater(prev);
      if (!isEmbedConvert) {
        savePlatformState(next);
      }
      return next;
    });
  };

  useEffect(() => {
    const desktopBranding =
      typeof window !== 'undefined' ? (window as any).__MOTIONTOOLS_DESKTOP_BRANDING__ : null;
    const cleanTitle =
      desktopBranding?.appName || sanitizeSiteName(platformState.settings.siteName, 'MotionTools');
    const baseDocTitle = desktopBranding?.version
      ? `${cleanTitle} v${desktopBranding.version} — ${desktopBranding.brandTitle || PLATFORM_BRAND_NAME_AR}`
      : `${cleanTitle} — SVGA, VAP, YYEVA & Motion Converter`;
    if (giftsBgExport.active) {
      const pct = Math.max(0, Math.min(100, Math.round((giftsBgExport.progress || 0) * 100)));
      document.title = `⏳ ${pct}% (${giftsBgExport.doneCount}/${giftsBgExport.totalCount}) — ${cleanTitle}`;
    } else {
      document.title = baseDocTitle;
    }
    const cleanLogo =
      desktopBranding?.hasCustomAppLogo && desktopBranding?.appLogoPath
        ? desktopBranding.appLogoPath
        : sanitizeSiteLogoUrl(platformState.settings.siteLogoUrl);
    if (cleanLogo && typeof document !== 'undefined') {
      let link = document.querySelector("link[rel~='icon']") as HTMLLinkElement | null;
      if (!link) {
        link = document.createElement('link');
        link.rel = 'icon';
        document.head.appendChild(link);
      }
      link.href = cleanLogo;
    }
    (window as any).__activeDesignerName = currentUser?.name || PLATFORM_BRAND_NAME_AR;
    setGlobalAdminCertificateEnabled(Boolean(platformState.settings.giftCertificateEnabled));
    (window as any).__openGiftCertificateModal = (certId?: string) => {
      if (!platformState.settings.giftCertificateEnabled) return;
      setCertModalInitialId(certId);
      setCertModalOpen(true);
    };
  }, [
    platformState.settings.siteName,
    platformState.settings.siteLogoUrl,
    platformState.settings.giftCertificateEnabled,
    currentUser?.name,
    giftsBgExport.active,
    giftsBgExport.progress,
    giftsBgExport.doneCount,
    giftsBgExport.totalCount,
  ]);

  useEffect(() => {
    if (!isEmbedConvert) {
      // Automatic ping, live connection verification, and legacy admin purge on boot
      testFirebaseConnection();
      purgeLegacyAdminsFromFirestore();
    }
    (window as any).__openAeScriptModal = () => setAeModalOpen(true);

    const onComposerChange = (e: Event) => {
      const customEv = e as CustomEvent<ProjectComposerState>;
      if (customEv.detail) {
        setComposerState({ ...customEv.detail });
      }
      const dims = (window as any).__getProjectBaseDims?.();
      if (dims && dims.w && dims.h) {
        setProjectBaseDims({ w: dims.w, h: dims.h });
      }
    };
    window.addEventListener('projectcomposerchange', onComposerChange);
    return () => {
      window.removeEventListener('projectcomposerchange', onComposerChange);
    };
  }, []);

  useEffect(() => {
    (window as any).__projectComposerPanelOpen = composerPanelOpen;
    if (composerPanelOpen) {
      const dims = (window as any).__getProjectBaseDims?.();
      if (dims && dims.w && dims.h) {
        setProjectBaseDims({ w: dims.w, h: dims.h });
      }
    }
  }, [composerPanelOpen]);

  useEffect(() => {
    (window as any).__openComposerMenu = () => setComposerPanelOpen(true);
    const onOpenMasksTab = () => setComposerPanelOpen(true);
    window.addEventListener('opencomposermaskstab', onOpenMasksTab);
    return () => {
      window.removeEventListener('opencomposermaskstab', onOpenMasksTab);
      if ((window as any).__openComposerMenu) delete (window as any).__openComposerMenu;
    };
  }, []);

  // OS File-Association & PWA Launch Bridge (Windows & Android):
  // Automatically switches to primary preview (#convert) and plays any clicked/shared file.
  useEffect(() => {
    if (isEmbedConvert) return;
    let toastTimer: number | null = null;
    const cleanup = initOsFileLaunchBridge({
      onActivatePrimaryView: () => {
        (window as any).__convertPrimaryHidden = false;
        setActiveConvertTabId('convert-main');
        setActiveView('convert');
        setAdminOpen(false);
        setAuthOpen(false);
        setNotifOpen(false);
        setNavMenuOpen(false);
      },
      onFileOpened: (fileName) => {
        setOsOpenedFileToast(fileName);
        if (toastTimer) window.clearTimeout(toastTimer);
        toastTimer = window.setTimeout(() => {
          setOsOpenedFileToast(null);
        }, 4200);
      },
    });
    return () => {
      cleanup();
      if (toastTimer) window.clearTimeout(toastTimer);
    };
  }, []);

  // Sync active language to Gift Studio embedded iframe
  useEffect(() => {
    const frame = document.getElementById('giftsStudioFrame') as HTMLIFrameElement | null;
    if (frame && frame.contentWindow) {
      try {
        frame.contentWindow.postMessage(
          {
            type: 'MOTIONTOOLS_LANGUAGE_CHANGE',
            language: platformState.language,
          },
          '*'
        );
      } catch (e) {}
    }
  }, [platformState.language]);

  // Full real-time synchronization with Firebase Firestore (Settings, Users, Notifications)
  useEffect(() => {
    if (isEmbedConvert) return;
    // 1. Settings Real-Time Listener (Logo, Site Name, Pro Pricing, Formats, WhatsApp, Bans)
    const unsubSettings = subscribeToFirestoreSettings((liveSettings) => {
      if (!liveSettings || !liveSettings.siteName) return;
      // Avoid overwriting active local branding or ban/unban edits with in-flight stale snapshots
      const msSinceLocalEdit = Date.now() - lastLocalSettingsEditAtRef.current;
      updatePlatformState((prev) => {
        const merged = mergeBrandingSettingsSafely(prev.settings, liveSettings);
        if (msSinceLocalEdit < 5000) {
          merged.siteName = prev.settings.siteName;
          merged.siteLogoUrl = prev.settings.siteLogoUrl;
          merged.brandingUpdatedAt = prev.settings.brandingUpdatedAt;
          merged.logoExplicitlyRemoved = prev.settings.logoExplicitlyRemoved;
          merged.giftCertificateEnabled = prev.settings.giftCertificateEnabled;
          merged.bannedNetworkIds = prev.settings.bannedNetworkIds;
          merged.bannedUserIds = prev.settings.bannedUserIds;
          merged.bannedEmails = prev.settings.bannedEmails;
        }
        return {
          ...prev,
          settings: merged,
        };
      });
    });

    // Initial fetch of settings from Firestore
    fetchFirestoreSettings().then((remoteSettings) => {
      if (remoteSettings && remoteSettings.siteName) {
        const msSinceLocalEdit = Date.now() - lastLocalSettingsEditAtRef.current;
        updatePlatformState((prev) => {
          const merged = mergeBrandingSettingsSafely(prev.settings, remoteSettings);
          if (msSinceLocalEdit < 5000) {
            merged.siteName = prev.settings.siteName;
            merged.siteLogoUrl = prev.settings.siteLogoUrl;
            merged.brandingUpdatedAt = prev.settings.brandingUpdatedAt;
            merged.logoExplicitlyRemoved = prev.settings.logoExplicitlyRemoved;
            merged.giftCertificateEnabled = prev.settings.giftCertificateEnabled;
            merged.bannedNetworkIds = prev.settings.bannedNetworkIds;
            merged.bannedUserIds = prev.settings.bannedUserIds;
            merged.bannedEmails = prev.settings.bannedEmails;
          }
          // If local had a saved logo that remote lacked, push it to Firestore so server is in sync
          if (merged.siteLogoUrl && !remoteSettings.siteLogoUrl && !merged.logoExplicitlyRemoved) {
            syncSettingsToFirestore(merged);
          }
          return {
            ...prev,
            settings: merged,
          };
        });
      } else {
        // Bootstrap initial platform settings to Firestore
        syncSettingsToFirestore(stateRef.current.settings);
      }
    });

    // 2. Users Real-Time Listener (with automatic legacy admin purging, Super Admin & local ban edit preservation)
    const unsubUsers = subscribeToFirestoreUsers((liveUsers) => {
      if (!liveUsers) return;
      const deletedIds = getDeletedUserIds();
      const msSinceLocalUsersEdit = Date.now() - lastLocalUsersEditAtRef.current;
      updatePlatformState((prev) => {
        const currentSuperAdmin = prev.users.find((u) => isSuperAdminUser(u));
        let mergedInput = [...liveUsers];
        if (msSinceLocalUsersEdit < 5000) {
          const localMap = new Map(prev.users.map((u) => [u.id, u]));
          mergedInput = mergedInput.map((remoteU) => {
            const localU = localMap.get(remoteU.id);
            if (!localU) return remoteU;
            return {
              ...remoteU,
              isBanned: localU.isBanned,
              networkBanned: localU.networkBanned,
              banReason: localU.banReason,
              bannedAt: localU.bannedAt,
              networkId: localU.networkId || remoteU.networkId,
            };
          });
        }
        if (currentSuperAdmin && !mergedInput.some((u) => u.id === currentSuperAdmin.id)) {
          mergedInput.unshift(currentSuperAdmin);
        }
        const cleanLive = sanitizeUsersList(mergedInput, deletedIds);
        let nextCurrentUserId = prev.currentUserId;
        if (nextCurrentUserId && !cleanLive.some((u) => u.id === nextCurrentUserId)) {
          nextCurrentUserId = null;
        }
        return {
          ...prev,
          users: cleanLive.length > 0 ? cleanLive : sanitizeUsersList(prev.users, deletedIds),
          currentUserId: nextCurrentUserId,
        };
      });
    });

    // Initial fetch of users from Firestore
    fetchFirestoreUsers().then((fetched) => {
      if (fetched && fetched.length > 0) {
        const deletedIds = getDeletedUserIds();
        const msSinceLocalUsersEdit = Date.now() - lastLocalUsersEditAtRef.current;
        updatePlatformState((prev) => {
          const currentSuperAdmin = prev.users.find((u) => isSuperAdminUser(u));
          let mergedInput = [...fetched];
          if (msSinceLocalUsersEdit < 5000) {
            const localMap = new Map(prev.users.map((u) => [u.id, u]));
            mergedInput = mergedInput.map((remoteU) => {
              const localU = localMap.get(remoteU.id);
              if (!localU) return remoteU;
              return {
                ...remoteU,
                isBanned: localU.isBanned,
                networkBanned: localU.networkBanned,
                banReason: localU.banReason,
                bannedAt: localU.bannedAt,
                networkId: localU.networkId || remoteU.networkId,
              };
            });
          }
          if (currentSuperAdmin && !mergedInput.some((u) => u.id === currentSuperAdmin.id)) {
            mergedInput.unshift(currentSuperAdmin);
          }
          const cleanUsers = sanitizeUsersList(mergedInput, deletedIds);
          let nextCurrentUserId = prev.currentUserId;
          if (nextCurrentUserId && !cleanUsers.some((u) => u.id === nextCurrentUserId)) {
            nextCurrentUserId = null;
          }
          return {
            ...prev,
            users: cleanUsers.length > 0 ? cleanUsers : sanitizeUsersList(prev.users, deletedIds),
            currentUserId: nextCurrentUserId,
          };
        });
      }
    });

    // 3. Notifications Real-Time Listener
    const unsubNotifs = subscribeToFirestoreNotifications((liveNotifs) => {
      if (!liveNotifs || liveNotifs.length === 0) return;
      updatePlatformState((prev) => ({
        ...prev,
        notifications: liveNotifs,
      }));
    });

    // Initial fetch of notifications from Firestore
    fetchFirestoreNotifications().then((remoteNotifs) => {
      if (remoteNotifs && remoteNotifs.length > 0) {
        updatePlatformState((prev) => ({
          ...prev,
          notifications: remoteNotifs,
        }));
      }
    });

    // 4. Activity Logs Real-Time Listener
    const unsubLogs = subscribeToFirestoreActivityLogs((liveLogs) => {
      if (!liveLogs || liveLogs.length === 0) return;
      updatePlatformState((prev) => ({
        ...prev,
        activityLogs: liveLogs,
      }));
    });

    fetchFirestoreActivityLogs().then((remoteLogs) => {
      if (remoteLogs && remoteLogs.length > 0) {
        updatePlatformState((prev) => ({
          ...prev,
          activityLogs: remoteLogs,
        }));
      }
    });

    return () => {
      unsubSettings();
      unsubUsers();
      unsubNotifs();
      unsubLogs();
    };
  }, []);

  // Automatic Pro Subscription Duration & Expiration Enforcer:
  // Checks from activation date until expiration date; when a user's Pro plan ends, disconnects Pro and reverts to regular user.
  useEffect(() => {
    if (isEmbedConvert) return;
    const enforceProExpirations = () => {
      const current = stateRef.current;
      const { updatedUsers, expiredUsers } = checkAndExpireUsersPro(
        current.users,
        current.settings,
        Date.now()
      );
      if (expiredUsers.length > 0) {
        updatePlatformState((prev) => ({
          ...prev,
          users: updatedUsers,
        }));
        expiredUsers.forEach((expiredAcc) => {
          saveUserToFirestore(expiredAcc);
        });
      }
    };

    enforceProExpirations();
    const timer = window.setInterval(enforceProExpirations, 15000);
    return () => window.clearInterval(timer);
  }, [platformState.users.length]);

  const isTestMode =
    typeof window !== 'undefined' && window.location.search.includes('test=1');
  const isSecurityEnforced = !isTestMode && !canCaptureScreen;

  // Expose live helper & sync screen capture permission state with embedded Gifts Studio iframe
  useEffect(() => {
    (window as any).__canUserCaptureScreen = () => {
      const st = stateRef.current;
      const u = st.users.find((acc) => acc.id === st.currentUserId) || null;
      return canUserCaptureScreen(u, st.adminPreviewRole);
    };
    document.body.setAttribute('data-allow-screen-capture', canCaptureScreen ? 'true' : 'false');
    if (canCaptureScreen && screenShieldActive) {
      setScreenShieldActive(false);
    }
    const giftsFrame = document.getElementById('giftsStudioFrame') as HTMLIFrameElement | null;
    if (giftsFrame && giftsFrame.contentWindow) {
      try {
        giftsFrame.contentWindow.postMessage(
          { type: 'MOTIONTOOLS_SCREEN_CAPTURE_PERMISSION', allowed: canCaptureScreen },
          '*'
        );
      } catch {}
    }
  }, [canCaptureScreen, screenShieldActive]);

  // Sync language with embedded Gifts Studio iframe whenever user toggles language
  useEffect(() => {
    const giftsFrame = document.getElementById('giftsStudioFrame') as HTMLIFrameElement | null;
    if (giftsFrame && giftsFrame.contentWindow) {
      try {
        giftsFrame.contentWindow.postMessage(
          {
            type: 'MOTIONTOOLS_LANGUAGE_CHANGE',
            language: platformState.language,
          },
          '*'
        );
        const win = giftsFrame.contentWindow as any;
        if (typeof win.__setGiftStudioLanguage === 'function') {
          win.__setGiftStudioLanguage(platformState.language);
        }
      } catch {}
    }
  }, [platformState.language]);

  // Toggle Admin / Screen-Capture Attribute and Style on Body for Unrestricted Selection vs Enforced Protection
  useEffect(() => {
    if (!isSecurityEnforced) {
      document.body.setAttribute('data-role', 'admin');
      document.body.classList.add('is-admin');
      document.body.style.userSelect = 'text';
      document.body.style.webkitUserSelect = 'text';
    } else {
      document.body.removeAttribute('data-role');
      document.body.classList.remove('is-admin');
      document.body.style.userSelect = 'none';
      document.body.style.webkitUserSelect = 'none';
    }
  }, [isSecurityEnforced]);

  // Screen Shield Active Class on Body + Automatic Non-Intrusive Recovery Timer
  useEffect(() => {
    if (screenShieldActive && isSecurityEnforced) {
      document.body.classList.add('screen-shield-active');
      const timer = window.setTimeout(() => {
        setScreenShieldActive(false);
      }, 3200);
      return () => window.clearTimeout(timer);
    } else {
      document.body.classList.remove('screen-shield-active');
    }
  }, [screenShieldActive, isSecurityEnforced]);

  // Programmatic Security, Anti-Reverse-Engineering, Anti-Inspection & Anti-Screenshot Protection
  useEffect(() => {
    if (!isSecurityEnforced) {
      return;
    }

    const triggerShield = () => {
      setScreenShieldActive(true);
      if (navigator.clipboard && navigator.clipboard.writeText) {
        try {
          navigator.clipboard.writeText('');
        } catch {}
      }
    };

    const handleContextMenu = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        return;
      }
      e.preventDefault();
      return false;
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setScreenShieldActive(false);
        return;
      }

      // Block DevTools, Console, Network Inspector & Save/Source/Print shortcuts
      if (
        e.key === 'F12' ||
        e.keyCode === 123 ||
        ((e.ctrlKey || e.metaKey) &&
          e.shiftKey &&
          ['I', 'i', 'J', 'j', 'C', 'c', 'K', 'k', 'E', 'e'].includes(e.key)) ||
        (e.metaKey && e.altKey && ['I', 'i', 'J', 'j', 'C', 'c', 'U', 'u'].includes(e.key)) ||
        ((e.ctrlKey || e.metaKey) && ['u', 'U', 's', 'S', 'p', 'P'].includes(e.key))
      ) {
        e.preventDefault();
        e.stopPropagation();
        return false;
      }

      // PrintScreen & Screen Recording / Screenshot shortcuts (Win+Shift+S/R, Win+Alt+R, Win+G, Cmd+Shift+3/4/5)
      if (isScreenCaptureShortcut(e)) {
        e.preventDefault();
        e.stopPropagation();
        triggerShield();
        return false;
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (isScreenCaptureShortcut(e)) {
        e.preventDefault();
        e.stopPropagation();
        triggerShield();
      }
    };

    const handleDragStart = (e: DragEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'IMG' ||
          target.tagName === 'CANVAS' ||
          target.id === 'view' ||
          target.closest('#view'))
      ) {
        e.preventDefault();
      }
    };

    const handleCopy = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        return;
      }
      e.preventDefault();
    };

    const handleIframeSecurityMsg = (e: MessageEvent) => {
      if (e.data && e.data.type === 'MOTIONTOOLS_SCREEN_CAPTURE_DETECTED') {
        triggerShield();
      }
    };

    window.addEventListener('contextmenu', handleContextMenu, { capture: true });
    window.addEventListener('keydown', handleKeyDown, { capture: true });
    window.addEventListener('keyup', handleKeyUp, { capture: true });
    window.addEventListener('dragstart', handleDragStart, { capture: true });
    window.addEventListener('copy', handleCopy, { capture: true });
    window.addEventListener('message', handleIframeSecurityMsg);

    return () => {
      window.removeEventListener('contextmenu', handleContextMenu, { capture: true });
      window.removeEventListener('keydown', handleKeyDown, { capture: true });
      window.removeEventListener('keyup', handleKeyUp, { capture: true });
      window.removeEventListener('dragstart', handleDragStart, { capture: true });
      window.removeEventListener('copy', handleCopy, { capture: true });
      window.removeEventListener('message', handleIframeSecurityMsg);
    };
  }, [isSecurityEnforced]);

  // Anti-Screen-Recording Interception (Display Media Capture API, Desktop Capture & Screen Recorder Streams)
  useEffect(() => {
    if (!isSecurityEnforced) return;

    // 1. Intercept getDisplayMedia (Browser/Extension Screen & Tab Recording)
    const originalGetDisplayMedia = navigator.mediaDevices?.getDisplayMedia?.bind(
      navigator.mediaDevices
    );
    if (navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia) {
      navigator.mediaDevices.getDisplayMedia = async () => {
        setScreenShieldActive(true);
        throw new Error('🚫 يمنع تصوير الشاشة أو تسجيل الفيديو داخل المنصة.');
      };
    }

    // 2. Intercept getUserMedia when used for desktop/tab/window screen capture by recording extensions
    const originalGetUserMedia = navigator.mediaDevices?.getUserMedia?.bind(
      navigator.mediaDevices
    );
    if (navigator.mediaDevices && originalGetUserMedia) {
      navigator.mediaDevices.getUserMedia = async (constraints?: MediaStreamConstraints) => {
        const v = constraints?.video as any;
        const isScreenCapture =
          v &&
          (v.displaySurface ||
            v.chromeMediaSource === 'desktop' ||
            v.chromeMediaSource === 'screen' ||
            v.chromeMediaSource === 'tab' ||
            v.mandatory?.chromeMediaSource === 'desktop' ||
            v.mandatory?.chromeMediaSource === 'screen' ||
            v.mandatory?.chromeMediaSource === 'tab' ||
            v.mediaSource === 'screen' ||
            v.mediaSource === 'window' ||
            v.mediaSource === 'tab');
        if (isScreenCapture) {
          setScreenShieldActive(true);
          throw new Error('🚫 يمنع تصوير الشاشة أو تسجيل الفيديو داخل المنصة.');
        }
        return originalGetUserMedia(constraints);
      };
    }

    // 3. Intercept MediaRecorder only when recording a display/screen/tab capture stream
    const OriginalMediaRecorder = window.MediaRecorder;
    if (OriginalMediaRecorder) {
      const CustomMediaRecorder = function (this: any, stream: MediaStream, options?: any) {
        if ((stream as any)?.__internalExport) {
          return new OriginalMediaRecorder(stream, options);
        }
        const tracks = stream?.getTracks?.() || [];
        const isDisplayStream = tracks.some((t) => {
          const s = (t.getSettings?.() || {}) as any;
          const label = (t.label || '').toLowerCase();
          return (
            !!s.displaySurface ||
            !!s.logicalSurface ||
            label.includes('screen') ||
            label.includes('window') ||
            label.includes('tab') ||
            label.includes('display')
          );
        });
        if (isDisplayStream) {
          tracks.forEach((t) => {
            try {
              t.stop();
            } catch {}
          });
          setScreenShieldActive(true);
          throw new Error('🚫 تسجيل الشاشة والفيديو غير مسموح به في الموقع.');
        }
        return new OriginalMediaRecorder(stream, options);
      } as any;

      CustomMediaRecorder.isTypeSupported = OriginalMediaRecorder.isTypeSupported.bind(
        OriginalMediaRecorder
      );
      (window as any).MediaRecorder = CustomMediaRecorder;
    }

    return () => {
      if (navigator.mediaDevices && originalGetDisplayMedia) {
        navigator.mediaDevices.getDisplayMedia = originalGetDisplayMedia;
      }
      if (navigator.mediaDevices && originalGetUserMedia) {
        navigator.mediaDevices.getUserMedia = originalGetUserMedia;
      }
      if (OriginalMediaRecorder) {
        (window as any).MediaRecorder = OriginalMediaRecorder;
      }
    };
  }, [isSecurityEnforced]);

  useEffect(() => {
    initMotionToolsFixed();
    (window as any).__openInSvgaEditor = (file: File) => {
      setExternalSvgaFile(file);
      if (file && typeof (window as any).__recordUploadActivity === 'function') {
        const ext = file.name.split('.').pop()?.toUpperCase() || 'SVGA';
        const sz = (file.size / (1024 * 1024)).toFixed(1) + ' MB';
        (window as any).__recordUploadActivity(file.name, sz, ext);
      }
      document.querySelectorAll('.view').forEach((el) => {
        el.classList.toggle('on', el.id === 'editor');
      });
      document.querySelectorAll('nav a[data-v]').forEach((a) => {
        a.classList.toggle('on', (a as HTMLElement).dataset.v === 'editor');
      });
      setActiveView('editor');
    };

    const onMessageFromStudio = (e: MessageEvent) => {
      if (e.data && e.data.type === 'MOTIONTOOLS_OPEN_IN_SVGA_EDITOR' && e.data.fileBuffer) {
        const f = new File([e.data.fileBuffer], e.data.fileName || 'gift.svga', {
          type: 'application/octet-stream',
        });
        (window as any).__openInSvgaEditor?.(f);
      }
    };
    window.addEventListener('message', onMessageFromStudio);

    (window as any).__checkConversionAccess = (targetFmt: string, sourceFileName?: string) => {
      if ((window as any).__silentBatchMode) {
        return true;
      }
      const st = stateRef.current;
      const currentUser = st.users.find((u) => u.id === st.currentUserId) || null;
      const currentOnView = document.querySelector('.view.on')?.id || '';
      const featureKey =
        targetFmt === 'svga_editor' || currentOnView === 'editor'
          ? 'svga_editor'
          : 'convert_studio';
      const featureRule = st.settings.proFeatureRules?.[featureKey];

      if (featureRule && featureRule.isPro) {
        const status = getFeatureFreeAttemptsStatus(
          featureKey,
          currentUser,
          st.settings,
          st.adminPreviewRole
        );
        if (status.effectiveIsPro) {
          return true;
        }
        if (status.rule.allowFreeAttempts && status.remainingAttempts > 0) {
          (window as any).__consumeFeatureAttempt?.(featureKey);
          return true;
        }
        setBlockedFormatKey(featureKey);
        setProModalOpen(true);
        return false;
      }

      if (targetFmt === 'svga_editor' && featureRule && !featureRule.isPro) {
        return true;
      }

      const res = checkConversionPermission(
        currentUser,
        st.settings,
        targetFmt,
        sourceFileName,
        st.adminPreviewRole
      );
      if (!res.allowed) {
        setBlockedFormatKey(res.effectiveFormatKey);
        setProModalOpen(true);
        return false;
      }
      return true;
    };

    (window as any).__checkNavViewAccess = (viewKey: string) => {
      const st = stateRef.current;
      const curr = st.users.find((u) => u.id === st.currentUserId) || null;
      if (!isNavbarFeatureVisibleToUser(viewKey, curr, st.settings, st.adminPreviewRole)) {
        const firstVisible = getFirstVisibleNavbarView(
          curr,
          st.settings,
          st.adminPreviewRole,
          'home'
        );
        if (firstVisible && typeof (window as any).__showNavView === 'function') {
          (window as any).__showNavView(firstVisible);
        }
        return false;
      }

      const targetKey = VIEW_TO_FEATURE_KEY_MAP[viewKey] || null;
      if (
        targetKey &&
        targetKey !== 'svga_genius' &&
        targetKey !== 'svga_studio_pro' &&
        targetKey !== 'smart_asset_cutter' &&
        targetKey !== 'image_size_matcher'
      ) {
        const status = getFeatureFreeAttemptsStatus(
          targetKey,
          curr,
          st.settings,
          st.adminPreviewRole
        );
        if (status.rule.isPro && status.rule.scope === 'access') {
          if (!status.effectiveIsPro && status.remainingAttempts <= 0) {
            setBlockedFormatKey(targetKey);
            setProModalOpen(true);
            return false;
          }
          if (
            !status.effectiveIsPro &&
            status.rule.allowFreeAttempts &&
            status.remainingAttempts > 0 &&
            viewKey === 'home'
          ) {
            (window as any).__consumeFeatureAttempt?.(targetKey);
          }
        }
      }
      return true;
    };

    (window as any).__checkFeatureProAccess = (
      featureKey: string,
      action: 'access' | 'export' = 'access'
    ) => {
      const st = stateRef.current;
      const curr = st.users.find((u) => u.id === st.currentUserId) || null;
      const status = getFeatureFreeAttemptsStatus(
        featureKey,
        curr,
        st.settings,
        st.adminPreviewRole
      );
      if (!status.rule.isPro) {
        return {
          allowed: true,
          effectiveIsPro: status.effectiveIsPro,
          remainingAttempts: Infinity,
          usesFreeAttempt: false,
        };
      }
      if (status.effectiveIsPro) {
        return {
          allowed: true,
          effectiveIsPro: true,
          remainingAttempts: Infinity,
          usesFreeAttempt: false,
        };
      }
      if (status.rule.scope === 'export' && action === 'access') {
        return {
          allowed: true,
          effectiveIsPro: false,
          remainingAttempts: status.remainingAttempts,
          usesFreeAttempt: false,
        };
      }
      if (status.remainingAttempts > 0) {
        return {
          allowed: true,
          effectiveIsPro: false,
          remainingAttempts: status.remainingAttempts,
          usesFreeAttempt: true,
        };
      }
      return {
        allowed: false,
        effectiveIsPro: false,
        remainingAttempts: 0,
        usesFreeAttempt: false,
      };
    };

    (window as any).__consumeFeatureAttempt = (featureKey: string) => {
      if (isEmbedConvert && window.parent && window.parent !== window) {
        try {
          window.parent.postMessage(
            { type: 'MOTIONTOOLS_EMBED_CONSUME_ATTEMPT', featureKey },
            '*'
          );
        } catch (_) {}
      }
      const st = stateRef.current;
      const curr = st.users.find((u) => u.id === st.currentUserId) || null;
      const res = consumeFeatureFreeAttempt(
        featureKey,
        curr,
        st.settings,
        st.adminPreviewRole
      );
      if (res.success) {
        if (curr) {
          updatePlatformState((prev) => ({
            ...prev,
            users: prev.users.map((u) => {
              if (u.id !== curr.id) return u;
              const used = { ...(u.freeAttemptsUsed || {}) };
              used[featureKey] = (used[featureKey] || 0) + 1;
              return { ...u, freeAttemptsUsed: used };
            }),
          }));
        } else {
          setGuestAttemptTrigger((v) => v + 1);
        }
      }
      return res;
    };

    (window as any).__openProModal = (toolOrFormatKey?: string) => {
      if (isEmbedConvert && window.parent && window.parent !== window) {
        try {
          window.parent.postMessage(
            { type: 'MOTIONTOOLS_EMBED_OPEN_PRO_MODAL', key: toolOrFormatKey || 'pro' },
            '*'
          );
          return;
        } catch (_) {}
      }
      setBlockedFormatKey(toolOrFormatKey || 'pro');
      setProModalOpen(true);
    };

    (window as any).__getFeatureFreeAttemptsStatus = (featureKey: string) => {
      const st = stateRef.current;
      const curr = st.users.find((u) => u.id === st.currentUserId) || null;
      return getFeatureFreeAttemptsStatus(
        featureKey,
        curr,
        st.settings,
        st.adminPreviewRole
      );
    };

    (window as any).__recordUploadActivity = (fileName: string, fileSizeStr?: string, formatStr?: string) => {
      if (isEmbedConvert && window.parent && window.parent !== window) {
        try {
          window.parent.postMessage(
            {
              type: 'MOTIONTOOLS_EMBED_UPLOAD_ACTIVITY',
              fileName,
              fileSizeStr,
              formatStr,
            },
            '*'
          );
        } catch (_) {}
        return;
      }
      setTimeout(() => {
        const st = stateRef.current;
        const currUser = st.users.find((u) => u.id === st.currentUserId) || null;
        const userName = currUser ? currUser.name : 'زائر مجاني (Guest)';
        const userEmail = currUser ? currUser.email : 'زائر غير مسجل';

        const newLog: ActivityLogEntry = {
          id: 'log_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6),
          userName,
          userEmail,
          fileName,
          fileSize: fileSizeStr || '—',
          format: (formatStr || fileName.split('.').pop() || 'SVGA').toUpperCase(),
          createdAt: new Date().toISOString(),
        };

        updatePlatformState((prev) => ({
          ...prev,
          activityLogs: [newLog, ...(prev.activityLogs || [])],
        }));

        saveActivityLogToFirestore(newLog);
      }, 0);
    };

    const handleAssetsChange = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (detail && typeof detail === 'object') {
        setMotionAssetsMap({ ...detail });
      }
    };
    const handleViewChange = (e: Event) => {
      if (isEmbedConvert) return;
      const nextView = (e as CustomEvent).detail;
      if (typeof nextView === 'string' && nextView) {
        setActiveView(nextView);
      }
    };
    const handlePrimaryProjectChange = () => {
      const currentName = (window as any).__getCurrentFileName?.() || null;
      if (isEmbedConvert) {
        if (window.parent && window.parent !== window) {
          try {
            window.parent.postMessage(
              {
                type: 'MOTIONTOOLS_EMBED_FILE_LOADED',
                tabId: embedTabId,
                fileName: currentName,
              },
              '*'
            );
          } catch (_) {}
        }
        return;
      }
      setConvertTabs((prev) =>
        prev.map((tab) =>
          tab.isPrimary && tab.fileName !== currentName
            ? { ...tab, fileName: currentName }
            : tab
        )
      );
    };
    window.addEventListener('motionassetschange', handleAssetsChange);
    window.addEventListener('motionviewchange', handleViewChange);
    window.addEventListener('primaryprojectchange', handlePrimaryProjectChange);
    if (isEmbedConvert && window.parent && window.parent !== window) {
      try {
        window.parent.postMessage(
          { type: 'MOTIONTOOLS_EMBED_READY', tabId: embedTabId },
          '*'
        );
      } catch (_) {}
    }
    return () => {
      window.removeEventListener('motionassetschange', handleAssetsChange);
      window.removeEventListener('motionviewchange', handleViewChange);
      window.removeEventListener('primaryprojectchange', handlePrimaryProjectChange);
    };
  }, []);

  // Multi-page converter workspace message bridge (embed child & parent coordinator)
  useEffect(() => {
    if (isEmbedConvert) {
      const onParentMessage = async (e: MessageEvent) => {
        const d = e.data;
        if (!d || typeof d.type !== 'string') return;
        if (d.type === 'MOTIONTOOLS_SYNC_PLATFORM_STATE' && d.payload) {
          setPlatformState((prev) => ({ ...prev, ...d.payload }));
        } else if (d.type === 'MOTIONTOOLS_EMBED_VISIBILITY') {
          const vis = Boolean(d.visible);
          setEmbedVisible(vis);
          const convertEl = document.getElementById('convert');
          if (convertEl) {
            convertEl.classList.toggle('on', vis);
          }
          if (vis) {
            window.dispatchEvent(new Event('resize'));
          }
        } else if (d.type === 'MOTIONTOOLS_EMBED_RESTORE_ARCHIVE' && d.buffer) {
          const tryRestore = () => {
            const fn = (window as any).__restoreProjectFromArchiveBlob;
            if (typeof fn === 'function') {
              fn(d.buffer, d.fileName).catch((err: unknown) => {
                console.warn('Error restoring cloned archive in tab:', err);
              });
              return true;
            }
            return false;
          };
          if (!tryRestore()) {
            let tries = 0;
            const iv = window.setInterval(() => {
              tries += 1;
              if (tryRestore() || tries > 50) {
                window.clearInterval(iv);
              }
            }, 80);
          }
        } else if (d.type === 'MOTIONTOOLS_EMBED_REQUEST_SNAPSHOT' && d.requestId) {
          try {
            const res = await (window as any).__exportProjectSnapshotBlob?.();
            if (res?.blob) {
              const buffer = await res.blob.arrayBuffer();
              window.parent.postMessage(
                {
                  type: 'MOTIONTOOLS_EMBED_SNAPSHOT_REPLY',
                  requestId: d.requestId,
                  buffer,
                  fileName: res.fileName || 'cloned_project.motiontools',
                  sourceName: res.sourceName || '',
                },
                '*',
                [buffer]
              );
              return;
            }
          } catch (err) {
            console.warn('Failed creating snapshot reply from embed tab:', err);
          }
          window.parent.postMessage(
            {
              type: 'MOTIONTOOLS_EMBED_SNAPSHOT_REPLY',
              requestId: d.requestId,
              buffer: null,
            },
            '*'
          );
        } else if (d.type === 'MOTIONTOOLS_TRIGGER_QUICK_EXPORT') {
          const startBtn = document.getElementById('start') as HTMLButtonElement | null;
          if (startBtn && !startBtn.disabled) {
            startBtn.click();
          }
        }
      };
      window.addEventListener('message', onParentMessage);
      return () => window.removeEventListener('message', onParentMessage);
    }

    const onEmbedMessage = (e: MessageEvent) => {
      const d = e.data;
      if (!d || typeof d.type !== 'string') return;
      if (d.type === 'MOTIONTOOLS_EMBED_READY' && d.tabId) {
        const frame = convertIframeRefs.current[d.tabId];
        if (frame?.contentWindow) {
          const st = stateRef.current;
          try {
            frame.contentWindow.postMessage(
              {
                type: 'MOTIONTOOLS_SYNC_PLATFORM_STATE',
                payload: {
                  language: st.language,
                  settings: st.settings,
                  users: st.users,
                  currentUserId: st.currentUserId,
                  adminPreviewRole: st.adminPreviewRole,
                },
              },
              '*'
            );
            frame.contentWindow.postMessage(
              {
                type: 'MOTIONTOOLS_EMBED_VISIBILITY',
                visible:
                  activeViewRef.current === 'convert' &&
                  activeConvertTabIdRef.current === d.tabId,
              },
              '*'
            );
            const pending = pendingArchivesRef.current[d.tabId];
            if (pending) {
              delete pendingArchivesRef.current[d.tabId];
              frame.contentWindow.postMessage(
                {
                  type: 'MOTIONTOOLS_EMBED_RESTORE_ARCHIVE',
                  buffer: pending.buffer,
                  fileName: pending.fileName,
                },
                '*',
                [pending.buffer]
              );
            }
          } catch (_) {}
        }
      } else if (d.type === 'MOTIONTOOLS_EMBED_FILE_LOADED' && d.tabId) {
        setConvertTabs((prev) =>
          prev.map((tab) =>
            tab.id === d.tabId ? { ...tab, fileName: d.fileName || null } : tab
          )
        );
      } else if (d.type === 'MOTIONTOOLS_EMBED_OPEN_PRO_MODAL') {
        setBlockedFormatKey(d.key || 'pro');
        setProModalOpen(true);
      } else if (d.type === 'MOTIONTOOLS_EMBED_CONSUME_ATTEMPT' && d.featureKey) {
        (window as any).__consumeFeatureAttempt?.(d.featureKey);
      } else if (d.type === 'MOTIONTOOLS_EMBED_UPLOAD_ACTIVITY' && d.fileName) {
        (window as any).__recordUploadActivity?.(d.fileName, d.fileSizeStr, d.formatStr);
      } else if (d.type === 'MOTIONTOOLS_EMBED_SNAPSHOT_REPLY' && d.requestId) {
        const resolver = pendingSnapshotResolversRef.current[d.requestId];
        if (resolver) {
          window.clearTimeout(resolver.timer);
          delete pendingSnapshotResolversRef.current[d.requestId];
          resolver.resolve(
            d.buffer
              ? {
                  buffer: d.buffer,
                  fileName: d.fileName || 'cloned_project.motiontools',
                  sourceName: d.sourceName || '',
                }
              : null
          );
        }
      }
    };
    window.addEventListener('message', onEmbedMessage);
    return () => window.removeEventListener('message', onEmbedMessage);
  }, []);

  // Sync converter tab visibility & navbar highlight whenever activeView or activeConvertTabId changes
  useEffect(() => {
    if (isEmbedConvert) return;
    const primaryActive = activeView === 'convert' && activeConvertTabId === 'convert-main';
    (window as any).__convertPrimaryHidden = activeView === 'convert' && !primaryActive;
    const convertEl = document.getElementById('convert');
    if (convertEl) {
      convertEl.classList.toggle('on', primaryActive);
    }
    const convertNavEl = document.getElementById('convertNavTab');
    if (convertNavEl) {
      convertNavEl.classList.toggle('on', primaryActive);
    }
    const convertNavGroupEl = document.getElementById('convertNavGroup');
    if (convertNavGroupEl && convertNavGroupEl.classList.contains('nav-split-group')) {
      convertNavGroupEl.classList.toggle('is-active', primaryActive);
    }
    Object.entries(convertIframeRefs.current).forEach(([tabId, frame]) => {
      if (!frame?.contentWindow) return;
      const isVis = activeView === 'convert' && activeConvertTabId === tabId;
      try {
        frame.contentWindow.postMessage(
          { type: 'MOTIONTOOLS_EMBED_VISIBILITY', visible: isVis },
          '*'
        );
      } catch (_) {}
    });
  }, [activeView, activeConvertTabId]);

  // Sync platform state changes (language, settings, user/pro status) to all cloned converter iframes
  useEffect(() => {
    if (isEmbedConvert) return;
    Object.values(convertIframeRefs.current).forEach((frame) => {
      if (!frame?.contentWindow) return;
      try {
        frame.contentWindow.postMessage(
          {
            type: 'MOTIONTOOLS_SYNC_PLATFORM_STATE',
            payload: {
              language: platformState.language,
              settings: platformState.settings,
              users: platformState.users,
              currentUserId: platformState.currentUserId,
              adminPreviewRole: platformState.adminPreviewRole,
            },
          },
          '*'
        );
      } catch (_) {}
    });
  }, [
    platformState.language,
    platformState.settings,
    platformState.users,
    platformState.currentUserId,
    platformState.adminPreviewRole,
  ]);

  useEffect(() => {
    (window as any).__leftClickExportEnabled = leftClickExportEnabled;
  }, [leftClickExportEnabled]);

  // Global Tab & Left-Arrow ("تريك شمال / زر Tab") Quick Export Shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const anyModalOpen =
        adminOpen ||
        authOpen ||
        notifOpen ||
        proModalOpen ||
        edgeFeatherModalOpen ||
        chromaKeyModalOpen ||
        batchModalOpen ||
        watermarkModalOpen ||
        aeModalOpen ||
        !!document.getElementById('platformGuideBookModal') ||
        (document.getElementById('mo') && !(document.getElementById('mo') as HTMLElement).hidden);

      const targetEl = e.target as HTMLElement | null;
      const triggerRes = isQuickExportKeyEvent({
        key: e.key,
        code: e.code,
        targetTagName: targetEl?.tagName,
        targetType: (targetEl as HTMLInputElement | null)?.type,
        isContentEditable: targetEl?.isContentEditable,
        ctrlKey: e.ctrlKey,
        altKey: e.altKey,
        metaKey: e.metaKey,
        shiftKey: e.shiftKey,
        repeat: e.repeat,
        hasOpenModal: Boolean(anyModalOpen),
      });

      if (!triggerRes.shouldExport) return;

      const currentOnView =
        isEmbedConvert ? 'convert' : activeView || document.querySelector('.view.on')?.id;
      if (currentOnView === 'convert') {
        if (!isEmbedConvert && activeConvertTabIdRef.current !== 'convert-main') {
          const cloneFrame = convertIframeRefs.current[activeConvertTabIdRef.current];
          if (cloneFrame?.contentWindow) {
            e.preventDefault();
            cloneFrame.contentWindow.postMessage({ type: 'MOTIONTOOLS_TRIGGER_QUICK_EXPORT' }, '*');
          }
          return;
        }
        const startBtn = document.getElementById('start') as HTMLButtonElement | null;
        if (startBtn && !startBtn.disabled) {
          e.preventDefault();
          startBtn.click();
        }
      } else if (currentOnView === 'gift-image') {
        const exportBtn = document.getElementById(
          'giftCreatorExportAllZipBtn'
        ) as HTMLButtonElement | null;
        if (exportBtn && !exportBtn.disabled) {
          e.preventDefault();
          exportBtn.click();
        }
      } else if (currentOnView === 'gifts') {
        const frame = document.getElementById('giftsStudioFrame') as HTMLIFrameElement | null;
        if (frame?.contentWindow) {
          e.preventDefault();
          frame.contentWindow.postMessage({ type: 'MOTIONTOOLS_TRIGGER_QUICK_EXPORT' }, '*');
        }
      } else if (currentOnView === 'editor') {
        const svgaExportBtn = document.querySelector(
          '#editor button[id*="Export"], #editor button[data-export-svga]'
        ) as HTMLButtonElement | null;
        if (svgaExportBtn && !svgaExportBtn.disabled) {
          e.preventDefault();
          svgaExportBtn.click();
        }
      } else if (currentOnView === 'gold-designer') {
        const goldExportBtn = document.getElementById(
          'exportGoldPngWhiteBtn'
        ) as HTMLButtonElement | null;
        if (goldExportBtn && !goldExportBtn.disabled) {
          e.preventDefault();
          goldExportBtn.click();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeView,
    adminOpen,
    authOpen,
    notifOpen,
    proModalOpen,
    edgeFeatherModalOpen,
    chromaKeyModalOpen,
    batchModalOpen,
    watermarkModalOpen,
    aeModalOpen,
  ]);

  useEffect(() => {
    (window as any).__currentUserEmail = currentUser?.email || '';
  }, [currentUser?.email]);

  const switchToEditor = async () => {
    try {
      let targetFile: File | null = null;
      if (typeof (window as any).__exportCurrentMotionToSvgaEditorFile === 'function') {
        targetFile = await (window as any).__exportCurrentMotionToSvgaEditorFile();
      } else {
        const raw = (window as any).__getCurrentFile?.() || (window as any).__currentMotionFile;
        if (raw) {
          const buf = await raw.arrayBuffer();
          targetFile = new File([buf], raw.name, {
            type: raw.type || 'application/octet-stream',
            lastModified: Date.now(),
          });
        }
      }
      if (isEmbedConvert && window.parent && window.parent !== window && targetFile) {
        const fileBuffer = await targetFile.arrayBuffer();
        window.parent.postMessage(
          {
            type: 'MOTIONTOOLS_OPEN_IN_SVGA_EDITOR',
            fileBuffer,
            fileName: targetFile.name || 'gift.svga',
          },
          '*',
          [fileBuffer]
        );
        return;
      }
      if (targetFile) {
        setExternalSvgaFile(targetFile);
      }
    } catch (err) {
      console.warn('Error preparing file for SVGA Editor:', err);
    }
    if (isEmbedConvert) return;
    document.querySelectorAll('.view').forEach((el) => {
      el.classList.toggle('on', el.id === 'editor');
    });
    document.querySelectorAll('nav a[data-v]').forEach((a) => {
      a.classList.toggle('on', (a as HTMLElement).dataset.v === 'editor');
    });
    setActiveView('editor');
  };

  const handleApplyEdgeFeather = (nextCfg: EdgeFeatherConfig) => {
    setEdgeFeather(nextCfg);
    edgeFeatherRef.current = nextCfg;
    (window as any).__edgeFeather = nextCfg;
    applyEdgeFeatherToStageView(nextCfg);

    if (typeof (window as any).__applyStageTrimBounds === 'function') {
      (window as any).__applyStageTrimBounds(nextCfg);
    } else {
      // Fallback sync trim settings to #trim, #trimStart, #trimEnd in #convert panel
      const trimCheck = document.getElementById('trim') as HTMLInputElement | null;
      const trimStart = document.getElementById('trimStart') as HTMLInputElement | null;
      const trimEnd = document.getElementById('trimEnd') as HTMLInputElement | null;
      const trimRange = document.getElementById('trimRange') as HTMLElement | null;

      if (nextCfg.trimEnabled) {
        if (trimCheck) trimCheck.checked = true;
        if (trimRange) trimRange.hidden = false;
        if (trimStart && nextCfg.trimStartTime !== undefined) trimStart.value = String(nextCfg.trimStartTime);
        if (trimEnd && nextCfg.trimEndTime !== undefined) trimEnd.value = String(nextCfg.trimEndTime);
        if (typeof (window as any).__seekMotionFrameOrTime === 'function') {
          (window as any).__seekMotionFrameOrTime(nextCfg.trimStartTime || 0);
        }
      } else if (nextCfg.trimEnabled === false && trimCheck) {
        trimCheck.checked = false;
        if (trimRange) trimRange.hidden = true;
      }
    }
  };

  const handleApplyChromaKey = async (nextCfg: ChromaKeyConfig) => {
    setChromaKey(nextCfg);
    chromaKeyRef.current = nextCfg;
    (window as any).__chromaKey = nextCfg;
    if (typeof (window as any).__applyChromaKeyToStageAndAssets === 'function') {
      await (window as any).__applyChromaKeyToStageAndAssets(nextCfg);
      const updated = (window as any).__getMotionAssets?.() || {};
      setMotionAssetsMap({ ...updated });
    }
  };

  useEffect(() => {
    (window as any).__edgeFeather = edgeFeatherRef.current;
    (window as any).__chromaKey = chromaKeyRef.current;
    (window as any).__applyEdgeFeatherToContext = (
      ctx: CanvasRenderingContext2D,
      W: number,
      H: number
    ) => {
      applyEdgeFeatherToContext(ctx, W, H, edgeFeatherRef.current);
    };
    (window as any).__applyChromaKeyToContext = (
      ctx: CanvasRenderingContext2D,
      W: number,
      H: number
    ) => {
      applyChromaKeyToContext(ctx, W, H, chromaKeyRef.current);
    };
    (window as any).__reapplyStageEdgeFeather = () => {
      applyEdgeFeatherToStageView(edgeFeatherRef.current);
    };
    const syncWmCount = () => {
      const layers = (window as any).__WATERMARK_LAYERS || [];
      setActiveWatermarkCount(Array.isArray(layers) ? layers.length : 0);
    };
    const onEdgeFeatherRestore = (e: Event) => {
      const cfg = (e as CustomEvent<EdgeFeatherConfig>).detail || INITIAL_EDGE_FEATHER;
      setEdgeFeather(cfg);
      edgeFeatherRef.current = cfg;
      (window as any).__edgeFeather = cfg;
      applyEdgeFeatherToStageView(cfg);
    };
    const onChromaKeyRestore = (e: Event) => {
      const cfg = (e as CustomEvent<ChromaKeyConfig>).detail || INITIAL_CHROMA_KEY;
      setChromaKey(cfg);
      chromaKeyRef.current = cfg;
      (window as any).__chromaKey = cfg;
    };
    const onMotionAssetsChange = (e: Event) => {
      const detail = (e as CustomEvent<Record<string, string>>).detail;
      if (detail && typeof detail === 'object') {
        setMotionAssetsMap({ ...detail });
      }
    };
    syncWmCount();
    window.addEventListener('watermarklayerschange', syncWmCount);
    window.addEventListener('edgefeatherrestore', onEdgeFeatherRestore);
    window.addEventListener('chromakeyrestore', onChromaKeyRestore);
    window.addEventListener('motionassetschange', onMotionAssetsChange);
    return () => {
      window.removeEventListener('watermarklayerschange', syncWmCount);
      window.removeEventListener('edgefeatherrestore', onEdgeFeatherRestore);
      window.removeEventListener('chromakeyrestore', onChromaKeyRestore);
      window.removeEventListener('motionassetschange', onMotionAssetsChange);
    };
  }, []);

  const handleOpenWatermarkModal = () => {
    const latest = (window as any).__getMotionAssets?.() || {};
    setMotionAssetsMap({ ...latest });
    const layers = (window as any).__WATERMARK_LAYERS || [];
    setActiveWatermarkCount(Array.isArray(layers) ? layers.length : 0);
    setWatermarkModalOpen(true);
  };

  const handleApplyWatermark = async (layer: AppliedWatermarkLayer) => {
    if (typeof (window as any).__applyWatermarkLayer === 'function') {
      await (window as any).__applyWatermarkLayer(layer);
    }
    const latest = (window as any).__getMotionAssets?.() || {};
    setMotionAssetsMap({ ...latest });
    const layers = (window as any).__WATERMARK_LAYERS || [];
    setActiveWatermarkCount(Array.isArray(layers) ? layers.length : 0);
  };

  const handleClearWatermarks = () => {
    if (typeof (window as any).__clearWatermarkLayers === 'function') {
      (window as any).__clearWatermarkLayers();
    }
    const latest = (window as any).__getMotionAssets?.() || {};
    setMotionAssetsMap({ ...latest });
    setActiveWatermarkCount(0);
  };

  const handleUpdateSettings = (nextSettings: PlatformSettings) => {
    const activeUser =
      stateRef.current.users.find((u) => u.id === stateRef.current.currentUserId) || null;
    if (!canAccessAdminDashboard(activeUser)) return;

    lastLocalSettingsEditAtRef.current = Date.now();
    const nowIso = new Date().toISOString();
    const prevSettings = stateRef.current.settings;
    const vault = loadPermanentBranding();

    const safeName = sanitizeSiteName(
      nextSettings.siteName,
      prevSettings.siteName || vault?.siteName || 'MotionTools'
    );
    const candidateLogo = sanitizeSiteLogoUrl(nextSettings.siteLogoUrl);
    const explicitlyRemoved = Boolean(nextSettings.logoExplicitlyRemoved);

    // Guarantee: changing siteName or other settings NEVER deletes siteLogoUrl unless explicitlyRemoved is true
    const finalLogoUrl = candidateLogo
      ? candidateLogo
      : explicitlyRemoved
        ? ''
        : sanitizeSiteLogoUrl(prevSettings.siteLogoUrl) || vault?.siteLogoUrl || '';

    const stampedSettings: PlatformSettings = {
      ...prevSettings,
      ...nextSettings,
      siteName: safeName,
      siteLogoUrl: finalLogoUrl,
      brandingUpdatedAt: nowIso,
      logoExplicitlyRemoved: finalLogoUrl ? false : explicitlyRemoved,
    };

    savePermanentBranding({
      siteName: stampedSettings.siteName,
      siteLogoUrl: stampedSettings.siteLogoUrl,
      brandingUpdatedAt: stampedSettings.brandingUpdatedAt,
      logoExplicitlyRemoved: stampedSettings.logoExplicitlyRemoved,
    });

    updatePlatformState((prev) => ({ ...prev, settings: stampedSettings }));
    syncSettingsToFirestore(stampedSettings);
  };

  const handleUpdateUsers = (nextUsers: UserAccount[]) => {
    const activeUser =
      stateRef.current.users.find((u) => u.id === stateRef.current.currentUserId) || null;
    if (!canAccessAdminDashboard(activeUser)) return;
    lastLocalUsersEditAtRef.current = Date.now();
    const clean = sanitizeUsersList(nextUsers, getDeletedUserIds());
    updatePlatformState((prev) => ({ ...prev, users: clean }));
    syncUsersToFirestore(clean);
  };

  const handleUpdateNotifications = (nextNotifs: BroadcastNotification[]) => {
    const activeUser =
      stateRef.current.users.find((u) => u.id === stateRef.current.currentUserId) || null;
    if (!hasAdminPermission(activeUser, 'manage_notifications')) return;
    setBannerDismissed(false);
    updatePlatformState((prev) => ({ ...prev, notifications: nextNotifs }));
    syncNotificationsToFirestore(nextNotifs);
  };

  const handleUpdateActivityLogs = (nextLogs: ActivityLogEntry[]) => {
    const activeUser =
      stateRef.current.users.find((u) => u.id === stateRef.current.currentUserId) || null;
    if (!hasAdminPermission(activeUser, 'view_logs')) return;
    updatePlatformState((prev) => ({ ...prev, activityLogs: nextLogs }));
  };

  const handleToggleLanguage = () => {
    updatePlatformState((prev) => ({
      ...prev,
      language: prev.language === 'ar' ? 'en' : 'ar',
    }));
  };

  const handleMarkAllNotificationsRead = () => {
    updatePlatformState((prev) => ({
      ...prev,
      readNotificationIds: prev.notifications.map((n) => n.id),
    }));
    setBannerDismissed(true);
  };

  const isAr = platformState.language === 'ar';
  const t = getTranslation(platformState.language);

  const effectiveIsPro =
    adminPreviewRole === 'free_user'
      ? false
      : adminPreviewRole === 'pro_user'
        ? true
        : !!(currentUser && (hasAdminAccess || currentUser.isPro));

  const homeAttemptStatus = getFeatureFreeAttemptsStatus(
    'home',
    currentUser,
    settings,
    adminPreviewRole
  );
  const convertStudioAttemptStatus = getFeatureFreeAttemptsStatus(
    'convert_studio',
    currentUser,
    settings,
    adminPreviewRole
  );
  const batchConvertAttemptStatus = getFeatureFreeAttemptsStatus(
    'batch_convert',
    currentUser,
    settings,
    adminPreviewRole
  );
  const svgaEditorAttemptStatus = getFeatureFreeAttemptsStatus(
    'svga_editor',
    currentUser,
    settings,
    adminPreviewRole
  );
  const giftStudioAttemptStatus = getFeatureFreeAttemptsStatus(
    'gifts_studio',
    currentUser,
    settings,
    adminPreviewRole
  );
  const giftImageAttemptStatus = getFeatureFreeAttemptsStatus(
    'gift_image',
    currentUser,
    settings,
    adminPreviewRole
  );
  const goldDesignerAttemptStatus = getFeatureFreeAttemptsStatus(
    'gold_designer',
    currentUser,
    settings,
    adminPreviewRole
  );
  const giftFinderAttemptStatus = getFeatureFreeAttemptsStatus(
    'gift_finder',
    currentUser,
    settings,
    adminPreviewRole
  );
  const geniusAttemptStatus = getFeatureFreeAttemptsStatus(
    'svga_genius',
    currentUser,
    settings,
    adminPreviewRole
  );
  const svgaStudioProAttemptStatus = getFeatureFreeAttemptsStatus(
    'svga_studio_pro',
    currentUser,
    settings,
    adminPreviewRole
  );
  const smartAssetCutterAttemptStatus = getFeatureFreeAttemptsStatus(
    'smart_asset_cutter',
    currentUser,
    settings,
    adminPreviewRole
  );
  const imageSizeMatcherAttemptStatus = getFeatureFreeAttemptsStatus(
    'image_size_matcher',
    currentUser,
    settings,
    adminPreviewRole
  );
  const videoLinksAttemptStatus = getFeatureFreeAttemptsStatus(
    'video_links',
    currentUser,
    settings,
    adminPreviewRole
  );
  const videoDownloaderAttemptStatus = getFeatureFreeAttemptsStatus(
    'video_downloader',
    currentUser,
    settings,
    adminPreviewRole
  );

  // Automatically redirect regular users away from hidden views to the first open feature
  useEffect(() => {
    if (isEmbedConvert) return;
    if (!isNavbarFeatureVisibleToUser(activeView, currentUser, settings, adminPreviewRole)) {
      const fallbackView = getFirstVisibleNavbarView(
        currentUser,
        settings,
        adminPreviewRole,
        'home'
      );
      if (fallbackView && fallbackView !== activeView) {
        if (typeof (window as any).__showNavView === 'function') {
          (window as any).__showNavView(fallbackView);
        } else {
          document.querySelectorAll('.view').forEach((el) => {
            el.classList.toggle('on', el.id === fallbackView);
          });
          document.querySelectorAll('nav a[data-v]').forEach((a) => {
            a.classList.toggle('on', (a as HTMLElement).dataset.v === fallbackView);
          });
          setActiveView(fallbackView);
        }
      }
    }
  }, [activeView, currentUser, settings, adminPreviewRole]);

  const [focusStoreTick, setFocusStoreTick] = useState(0);

  useEffect(() => {
    return resourceFocusStore.subscribe(() => {
      setFocusStoreTick((n) => n + 1);
    });
  }, []);

  // Active-Feature Resource Focus: dedicate CPU/GPU/RAM to the open view,
  // keep views with loaded projects paused up to the cap, and never evict views running active jobs.
  useEffect(() => {
    if (isEmbedConvert) return;
    resourceFocusStore.setActiveView(activeView);
  }, [activeView]);

  useEffect(() => {
    if (isEmbedConvert) return;
    const prev = mountedViewsRef.current;
    const plan = computeNextMountedViews({
      currentMounted: prev,
      activeView,
      extraProtectedViews: [
        aeModalOpen ? 'editor' : '',
        giftsBgExport.active ? 'gifts' : '',
      ],
      statesByView: resourceFocusStore.getStatesSnapshot(),
    });
    const evictedCount = plan.evictedViews.length;
    const changed =
      plan.nextMounted.size !== prev.size ||
      Array.from(plan.nextMounted).some((v) => !prev.has(v));
    if (changed) {
      mountedViewsRef.current = plan.nextMounted;
      setMountedViews(plan.nextMounted);
    }

    notifyPortalIframesFocus(activeView, giftsBgExport.active);
    const rafId = window.requestAnimationFrame(() => {
      pauseInactiveMediaElements();
    });
    notifyDesktopFeatureFocus({
      featureId: activeView,
      activeJobs: resourceFocusStore.getTotalActiveJobs(),
      evictedCount,
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [activeView, aeModalOpen, giftsBgExport.active, focusStoreTick]);

  // Sync Pro Feature Attempt status to Gift Studio iframe
  useEffect(() => {
    const frame = document.getElementById('giftsStudioFrame') as HTMLIFrameElement | null;
    if (frame && frame.contentWindow) {
      try {
        frame.contentWindow.postMessage(
          {
            type: 'MOTIONTOOLS_PRO_ATTEMPTS_UPDATE',
            featureKey: 'gifts_studio',
            status: giftStudioAttemptStatus,
            effectiveIsPro,
          },
          '*'
        );
      } catch (e) {}
    }
  }, [giftStudioAttemptStatus, effectiveIsPro]);

  // Background export progress bridge from Gifts Studio iframe
  useEffect(() => {
    const onGiftsMsg = (ev: MessageEvent) => {
      const d = ev.data;
      if (!d || d.type !== 'MOTIONTOOLS_GIFTS_BG_EXPORT_STATUS') return;
      const isAct = Boolean(d.active);
      setGiftsBgExport({
        active: isAct,
        progress: Number(d.progress) || 0,
        doneCount: Number(d.doneCount) || 0,
        totalCount: Number(d.totalCount) || 0,
        label: typeof d.label === 'string' ? d.label : '',
      });
      if (isAct) {
        setGiftsBgDoneBanner(null);
      } else if (d.finished && activeViewRef.current !== 'gifts') {
        setGiftsBgDoneBanner({
          doneCount: Number(d.doneCount) || 0,
          totalCount: Number(d.totalCount) || 0,
        });
      }
    };
    window.addEventListener('message', onGiftsMsg);
    return () => window.removeEventListener('message', onGiftsMsg);
  }, []);

  useEffect(() => {
    if (!giftsBgDoneBanner) return;
    if (activeView === 'gifts') {
      setGiftsBgDoneBanner(null);
      return;
    }
    const timer = window.setTimeout(() => setGiftsBgDoneBanner(null), 9000);
    return () => window.clearTimeout(timer);
  }, [giftsBgDoneBanner, activeView]);

  const renderAdminHiddenBadge = (_viewId: string) => null;

  const renderNavProBadge = (status: ReturnType<typeof getFeatureFreeAttemptsStatus>) => {
    if (!status.rule.isPro) return null;
    if (status.effectiveIsPro) {
      return (
        <span
          style={{
            fontSize: '8.5px',
            fontWeight: 800,
            letterSpacing: '0.04em',
            padding: '1px 4px',
            borderRadius: '4px',
            background: 'rgba(139, 92, 246, 0.16)',
            color: '#c4b5fd',
            lineHeight: 1.25,
            whiteSpace: 'nowrap',
          }}
        >
          PRO
        </span>
      );
    }
    if (status.rule.allowFreeAttempts && status.remainingAttempts > 0) {
      return (
        <span
          style={{
            fontSize: '8.5px',
            fontWeight: 800,
            padding: '1px 5px',
            borderRadius: '4px',
            background: 'rgba(124, 92, 255, 0.22)',
            color: '#e9d5ff',
            lineHeight: 1.25,
            whiteSpace: 'nowrap',
          }}
          title={
            isAr
              ? `يوجد ${status.remainingAttempts} محاولة مجانية متاحة`
              : `${status.remainingAttempts} free trial attempts remaining`
          }
        >
          {isAr ? `${status.remainingAttempts} مجاناً` : `${status.remainingAttempts} Free`}
        </span>
      );
    }
    return (
      <span
        style={{
          fontSize: '8.5px',
          fontWeight: 800,
          letterSpacing: '0.03em',
          padding: '1px 4px',
          borderRadius: '4px',
          background: 'rgba(245, 158, 11, 0.14)',
          color: '#fbbf24',
          lineHeight: 1.25,
          whiteSpace: 'nowrap',
        }}
        title={
          isAr
            ? 'ميزة برو (استنفدت المحاولات المجانية)'
            : 'Pro Feature (Trial exhausted)'
        }
      >
        PRO
      </span>
    );
  };

  const unreadNotifications = notifications.filter((n) => !readNotificationIds.includes(n.id));
  const latestUnreadImportant = unreadNotifications.find((n) => n.important) || unreadNotifications[0];

  const isFmtPro = (key: string) =>
    settings.requireProForAllConversions || settings.proFormats.includes(key);

  const fmtTag = (key: string) => (isFmtPro(key) ? ' 👑 PRO' : '');

  const handleHardRefreshApp = async () => {
    if (isRefreshingApp) return;
    setIsRefreshingApp(true);
    try {
      (window as any).__busy = 0;
      (window as any).__silentBatchMode = false;
      try {
        (window as any).PA?.stop?.();
      } catch (_) {}
      try {
        (window as any).SVP?.pauseAnimation?.();
      } catch (_) {}
      const desktopBridge = (window as any).__DESKTOP_APP__;
      if (desktopBridge && typeof desktopBridge.reloadApp === 'function') {
        await desktopBridge.reloadApp();
        return;
      }
      window.location.reload();
    } catch (_) {
      window.location.reload();
    }
  };

  const whatsappUrl = buildWhatsAppUrl(
    settings.whatsappNumber,
    isAr ? settings.whatsappDefaultMsgAr : settings.whatsappDefaultMsgEn
  );

  const desktopBranding =
    typeof window !== 'undefined' ? (window as any).__MOTIONTOOLS_DESKTOP_BRANDING__ : null;
  const safeNavbarLogoUrl =
    desktopBranding?.hasCustomAppLogo && desktopBranding?.appLogoPath
      ? desktopBranding.appLogoPath
      : sanitizeSiteLogoUrl(settings.siteLogoUrl);
  const safeNavbarSiteName = desktopBranding?.appName
    ? sanitizeSiteName(desktopBranding.appName, 'MotionTools')
    : sanitizeSiteName(settings.siteName, 'MotionTools');

  const handleSelectConvertTab = (tabId: string) => {
    if (isEmbedConvert) return;
    const isPrimary = tabId === 'convert-main';
    (window as any).__convertPrimaryHidden = !isPrimary;
    setActiveConvertTabId(tabId);
    setActiveView('convert');
    if (isPrimary) {
      if (typeof (window as any).__showNavView === 'function') {
        (window as any).__showNavView('convert');
      }
    } else {
      document.querySelectorAll('.view').forEach((el) => {
        el.classList.remove('on');
      });
      document.querySelectorAll('nav a[data-v]').forEach((a) => {
        a.classList.remove('on');
      });
    }
  };

  const handleCloseConvertTab = (tabId: string) => {
    if (isEmbedConvert || tabId === 'convert-main') return;
    delete pendingArchivesRef.current[tabId];
    delete convertIframeRefs.current[tabId];
    setConvertTabs((prev) => {
      const idx = prev.findIndex((tab) => tab.id === tabId);
      const next = prev.filter((tab) => tab.id !== tabId);
      if (next.length <= 1) {
        nextConvertTabNumRef.current = 2;
      }
      if (activeConvertTabIdRef.current === tabId) {
        const fallback = next[Math.max(0, idx - 1)] || next[0];
        const nextId = fallback?.id || 'convert-main';
        window.setTimeout(() => handleSelectConvertTab(nextId), 0);
      }
      return next;
    });
  };

  const handleDuplicateConvertTab = async (mode: 'blank' | 'with-project') => {
    if (isEmbedConvert || isCloningConvertTab) return;
    if (typeof (window as any).__checkNavViewAccess === 'function') {
      const allowed = (window as any).__checkNavViewAccess('convert');
      if (!allowed) return;
    }

    const num = nextConvertTabNumRef.current++;
    const newId = `convert-${Date.now()}-${num}`;
    const sourceTabId = activeConvertTabIdRef.current;
    const sourceTab = convertTabsRef.current.find((tab) => tab.id === sourceTabId);
    let snapshotData: { buffer: ArrayBuffer; fileName: string; sourceName: string } | null = null;

    if (mode === 'with-project') {
      setIsCloningConvertTab(true);
      try {
        if (sourceTabId === 'convert-main') {
          const res = await (window as any).__exportProjectSnapshotBlob?.();
          if (res?.blob) {
            const buffer = await res.blob.arrayBuffer();
            snapshotData = {
              buffer,
              fileName: res.fileName || 'cloned_project.motiontools',
              sourceName: res.sourceName || sourceTab?.fileName || '',
            };
          }
        } else {
          const sourceWin = convertIframeRefs.current[sourceTabId]?.contentWindow;
          if (sourceWin) {
            const requestId = `snap_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
            snapshotData = await new Promise((resolve) => {
              const timer = window.setTimeout(() => {
                delete pendingSnapshotResolversRef.current[requestId];
                resolve(null);
              }, 25000);
              pendingSnapshotResolversRef.current[requestId] = { resolve, timer };
              sourceWin.postMessage(
                { type: 'MOTIONTOOLS_EMBED_REQUEST_SNAPSHOT', requestId },
                '*'
              );
            });
          }
        }
      } catch (err) {
        console.warn('Could not snapshot current project for cloned tab:', err);
      } finally {
        setIsCloningConvertTab(false);
      }
    }

    if (snapshotData) {
      pendingArchivesRef.current[newId] = {
        buffer: snapshotData.buffer,
        fileName: snapshotData.fileName,
      };
    }

    setConvertTabs((prev) => [
      ...prev,
      {
        id: newId,
        number: num,
        isPrimary: false,
        fileName: snapshotData?.sourceName || null,
      },
    ]);
    handleSelectConvertTab(newId);
  };

  if (isEmbedConvert) {
    return (
      <>
        <main>
          <input
            type="file"
            id="file"
            hidden
            accept=".motiontools,.vap,.yyeva,.svga,.json,.lottie,.gif,.webp,.png,.apng,.jpg,.jpeg,.mp4,.mov,.webm,.pag,.svg,.zip"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f && typeof (window as any).__recordUploadActivity === 'function') {
                const ext = f.name.split('.').pop()?.toUpperCase() || 'SVGA';
                const sz = (f.size / (1024 * 1024)).toFixed(1) + ' MB';
                (window as any).__recordUploadActivity(f.name, sz, ext);
              }
            }}
          />
          <ConverterStudioView
            t={t}
            isAr={isAr}
            edgeFeather={edgeFeather}
            chromaKey={chromaKey}
            composerState={composerState}
            composerPanelOpen={composerPanelOpen}
            activeWatermarkCount={activeWatermarkCount}
            currentUser={currentUser}
            settings={settings}
            adminPreviewRole={adminPreviewRole}
            fmtTag={fmtTag}
            setEdgeFeatherModalOpen={setEdgeFeatherModalOpen}
            setChromaKeyModalOpen={setChromaKeyModalOpen}
            setComposerPanelOpen={setComposerPanelOpen}
            setComposerState={setComposerState}
            setBatchModalOpen={setBatchModalOpen}
            setMotionAssetsMap={setMotionAssetsMap}
            handleApplyEdgeFeather={handleApplyEdgeFeather}
            handleApplyChromaKey={handleApplyChromaKey}
            handleOpenWatermarkModal={handleOpenWatermarkModal}
            switchToEditor={switchToEditor}
            isTabActive={embedVisible}
          />
        </main>

        {edgeFeatherModalOpen && (
          <Suspense fallback={null}>
            <EdgeFeatherModal
              open={edgeFeatherModalOpen}
              config={edgeFeather}
              isAr={isAr}
              onClose={() => setEdgeFeatherModalOpen(false)}
              onApply={handleApplyEdgeFeather}
            />
          </Suspense>
        )}

        <Suspense fallback={null}>
          <ProjectComposerPanel
            open={composerPanelOpen}
            language={isAr ? 'ar' : 'en'}
            composerState={composerState}
            baseWidth={projectBaseDims.w}
            baseHeight={projectBaseDims.h}
            isUploadingOverlay={isUploadingSecondary}
            onClose={() => setComposerPanelOpen(false)}
            onChangeState={(nextState) => {
              setComposerState(nextState);
              (window as any).__setProjectComposerState?.(nextState);
            }}
            onUploadSecondaryFile={async (file, replaceLayerId) => {
              setIsUploadingSecondary(true);
              try {
                await (window as any).__loadSecondaryOverlayFile?.(file, replaceLayerId);
              } finally {
                setIsUploadingSecondary(false);
              }
            }}
            onRemoveSecondaryFile={(layerId) => {
              (window as any).__removeSecondaryOverlayFile?.(layerId);
            }}
            onOpenEdgeFeather={() => setEdgeFeatherModalOpen(true)}
            onOpenChromaKey={() => setChromaKeyModalOpen(true)}
            onOpenWatermark={handleOpenWatermarkModal}
            onOpenBatchOps={() => {
              const latest = (window as any).__getMotionAssets?.() || {};
              setMotionAssetsMap({ ...latest });
              setBatchModalOpen(true);
            }}
          />
        </Suspense>

        {chromaKeyModalOpen && (
          <Suspense fallback={null}>
            <ChromaKeyModal
              open={chromaKeyModalOpen}
              config={chromaKey}
              isAr={isAr}
              onClose={() => setChromaKeyModalOpen(false)}
              onApply={handleApplyChromaKey}
            />
          </Suspense>
        )}

        {batchModalOpen && (
          <Suspense fallback={null}>
            <BatchImageModal
              open={batchModalOpen}
              isAr={isAr}
              assetsMap={motionAssetsMap}
              onClose={() => setBatchModalOpen(false)}
              onExecute={async (batchState: BatchOperationsState) => {
                if (typeof (window as any).__executeBatchImageOps === 'function') {
                  await (window as any).__executeBatchImageOps(batchState);
                  const updated = (window as any).__getMotionAssets?.() || {};
                  setMotionAssetsMap({ ...updated });
                  const layers = (window as any).__WATERMARK_LAYERS || [];
                  setActiveWatermarkCount(Array.isArray(layers) ? layers.length : 0);
                }
              }}
            />
          </Suspense>
        )}

        {watermarkModalOpen && (
          <Suspense fallback={null}>
            <WatermarkModal
              open={watermarkModalOpen}
              existingAssets={motionAssetsMap}
              hasActiveWatermarks={activeWatermarkCount > 0}
              isAr={isAr}
              onClose={() => setWatermarkModalOpen(false)}
              onApply={handleApplyWatermark}
              onClearWatermarks={handleClearWatermarks}
            />
          </Suspense>
        )}

        <ScreenSecurityOverlay
          open={screenShieldActive && isSecurityEnforced}
          onDismiss={() => setScreenShieldActive(false)}
        />

        <div id="toast" role="status"></div>
      </>
    );
  }

  return (
    <>
      <AppNavbar
        platformState={platformState}
        settings={settings}
        users={users}
        currentUser={currentUser}
        adminPreviewRole={adminPreviewRole}
        isAr={isAr}
        t={t}
        safeNavbarLogoUrl={safeNavbarLogoUrl}
        safeNavbarSiteName={safeNavbarSiteName}
        hasAdminAccess={hasAdminAccess}
        isSuperAdmin={isSuperAdmin}
        effectiveIsPro={effectiveIsPro}
        canDownloadWindowsApp={canDownloadWindowsApp}
        navMenuOpen={navMenuOpen}
        setNavMenuOpen={setNavMenuOpen}
        setAdminInitialTab={setAdminInitialTab}
        setAdminOpen={setAdminOpen}
        setWindowsInstallerOpen={setWindowsInstallerOpen}
        setIosInstallHintOpen={setIosInstallHintOpen}
        setProModalOpen={setProModalOpen}
        setCertModalInitialId={setCertModalInitialId}
        setCertModalOpen={setCertModalOpen}
        setNotifOpen={setNotifOpen}
        setAuthOpen={setAuthOpen}
        handleToggleLanguage={handleToggleLanguage}
        handleHardRefreshApp={handleHardRefreshApp}
        handleMarkAllNotificationsRead={handleMarkAllNotificationsRead}
        isRefreshingApp={isRefreshingApp}
        whatsappUrl={whatsappUrl}
        pwaInstall={pwaInstall}
        unreadNotifications={unreadNotifications}
        latestUnreadImportant={latestUnreadImportant}
        bannerDismissed={bannerDismissed}
        homeAttemptStatus={homeAttemptStatus}
        convertStudioAttemptStatus={convertStudioAttemptStatus}
        batchConvertAttemptStatus={batchConvertAttemptStatus}
        svgaEditorAttemptStatus={svgaEditorAttemptStatus}
        giftStudioAttemptStatus={giftStudioAttemptStatus}
        giftImageAttemptStatus={giftImageAttemptStatus}
        goldDesignerAttemptStatus={goldDesignerAttemptStatus}
        giftFinderAttemptStatus={giftFinderAttemptStatus}
        geniusAttemptStatus={geniusAttemptStatus}
        svgaStudioProAttemptStatus={svgaStudioProAttemptStatus}
        smartAssetCutterAttemptStatus={smartAssetCutterAttemptStatus}
        imageSizeMatcherAttemptStatus={imageSizeMatcherAttemptStatus}
        videoLinksAttemptStatus={videoLinksAttemptStatus}
        videoDownloaderAttemptStatus={videoDownloaderAttemptStatus}
        renderAdminHiddenBadge={renderAdminHiddenBadge}
        renderNavProBadge={renderNavProBadge}
        activeView={activeView}
        convertTabs={convertTabs}
        activeConvertTabId={activeConvertTabId}
        isCloningConvertTab={isCloningConvertTab}
        onSelectConvertTab={handleSelectConvertTab}
        onDuplicateConvertTab={handleDuplicateConvertTab}
        onCloseConvertTab={handleCloseConvertTab}
      />

      <main>
        <HomeView t={t} />

        <ConverterStudioView
          t={t}
          isAr={isAr}
          edgeFeather={edgeFeather}
          chromaKey={chromaKey}
          composerState={composerState}
          composerPanelOpen={composerPanelOpen}
          activeWatermarkCount={activeWatermarkCount}
          currentUser={currentUser}
          settings={settings}
          adminPreviewRole={adminPreviewRole}
          fmtTag={fmtTag}
          setEdgeFeatherModalOpen={setEdgeFeatherModalOpen}
          setChromaKeyModalOpen={setChromaKeyModalOpen}
          setComposerPanelOpen={setComposerPanelOpen}
          setComposerState={setComposerState}
          setBatchModalOpen={setBatchModalOpen}
          setMotionAssetsMap={setMotionAssetsMap}
          handleApplyEdgeFeather={handleApplyEdgeFeather}
          handleApplyChromaKey={handleApplyChromaKey}
          handleOpenWatermarkModal={handleOpenWatermarkModal}
          switchToEditor={switchToEditor}
          isTabActive={activeView === 'convert' && activeConvertTabId === 'convert-main'}
        />

        {convertTabs
          .filter((tab) => !tab.isPrimary)
          .map((tab) => {
            const isTabVisible =
              activeView === 'convert' && activeConvertTabId === tab.id;
            return (
              <div
                key={tab.id}
                data-convert-clone-id={tab.id}
                style={{
                  display: isTabVisible ? 'block' : 'none',
                  width: '100%',
                  height: '100%',
                }}
              >
                <iframe
                  ref={(el) => {
                    convertIframeRefs.current[tab.id] = el;
                  }}
                  src={`./?embed=convert&tabId=${encodeURIComponent(tab.id)}`}
                  title={`${t.navMotionProcessing} ${tab.number}`}
                  onLoad={(ev) => {
                    const frameWin = ev.currentTarget.contentWindow;
                    if (!frameWin) return;
                    const st = stateRef.current;
                    try {
                      frameWin.postMessage(
                        {
                          type: 'MOTIONTOOLS_SYNC_PLATFORM_STATE',
                          payload: {
                            language: st.language,
                            settings: st.settings,
                            users: st.users,
                            currentUserId: st.currentUserId,
                            adminPreviewRole: st.adminPreviewRole,
                          },
                        },
                        '*'
                      );
                      frameWin.postMessage(
                        {
                          type: 'MOTIONTOOLS_EMBED_VISIBILITY',
                          visible:
                            activeViewRef.current === 'convert' &&
                            activeConvertTabIdRef.current === tab.id,
                        },
                        '*'
                      );
                    } catch (_) {}
                  }}
                  style={{
                    width: '100%',
                    height: '100%',
                    border: 'none',
                    display: 'block',
                    background: 'var(--bg)',
                  }}
                />
              </div>
            );
          })}

        <section className="view view-full" id="batch-convert">
          {(mountedViews.has('batch-convert') || activeView === 'batch-convert') && (
            <Suspense fallback={null}>
              <BatchConvertStudio
                active={activeView === 'batch-convert'}
                isAr={isAr}
                isPro={effectiveIsPro}
                attemptStatus={batchConvertAttemptStatus}
                onRequirePro={(key) => {
                  setBlockedFormatKey(key || 'batch_convert');
                  setProModalOpen(true);
                }}
                onConsumeAttempt={() => {
                  return (window as any).__consumeFeatureAttempt?.('batch_convert');
                }}
                onBack={() => {
                  if (typeof (window as any).__showNavView === 'function') {
                    (window as any).__showNavView('convert');
                  }
                }}
              />
            </Suspense>
          )}
        </section>

        <section className="view" id="editor">
          {(mountedViews.has('editor') || activeView === 'editor' || aeModalOpen) && (
            <Suspense fallback={null}>
              <SvgaAeEditor
                active={activeView === 'editor' || aeModalOpen}
                externalSvgaFile={externalSvgaFile}
                aeModalOpen={aeModalOpen}
                onCloseAeModal={() => setAeModalOpen(false)}
                onSyncToMotionTools={(file) => {
                  if ((window as any).MotionTools?.load) {
                    (window as any).MotionTools.load(file);
                  }
                }}
              />
            </Suspense>
          )}
        </section>

        <GiftsStudioView
          mounted={mountedViews.has('gifts') || activeView === 'gifts'}
          active={activeView === 'gifts'}
          bgExportActive={giftsBgExport.active}
          language={platformState.language}
          isAr={isAr}
          giftStudioAttemptStatus={giftStudioAttemptStatus}
          effectiveIsPro={effectiveIsPro}
        />

        <GeniusPortalView
          mounted={mountedViews.has('genius') || activeView === 'genius'}
          active={activeView === 'genius'}
          isAr={isAr}
          onClose={() => {
            if (typeof (window as any).__showNavView === 'function') {
              (window as any).__showNavView('convert');
            } else {
              setActiveView('convert');
            }
          }}
        />

        <SvgaStudioProPortalView
          mounted={mountedViews.has('svga-studio-pro') || activeView === 'svga-studio-pro'}
          active={activeView === 'svga-studio-pro'}
          isAr={isAr}
          onClose={() => {
            if (typeof (window as any).__showNavView === 'function') {
              (window as any).__showNavView('convert');
            } else {
              setActiveView('convert');
            }
          }}
        />

        <SmartAssetCutterStandalonePortal
          mounted={mountedViews.has('smart-asset-cutter') || activeView === 'smart-asset-cutter'}
          active={activeView === 'smart-asset-cutter'}
          isAr={isAr}
          onClose={() => {
            if (typeof (window as any).__showNavView === 'function') {
              (window as any).__showNavView('convert');
            } else {
              setActiveView('convert');
            }
          }}
        />

        <section className="view view-full" id="image-size-matcher">
          {(mountedViews.has('image-size-matcher') || activeView === 'image-size-matcher') && (
            <Suspense fallback={null}>
              <ImageSizeMatcherStudio
                active={activeView === 'image-size-matcher'}
                isAr={isAr}
              />
            </Suspense>
          )}
        </section>

        <section className="view view-full" id="gift-image">
          {(mountedViews.has('gift-image') || activeView === 'gift-image') && (
            <Suspense fallback={null}>
              <GiftImageCreator
                active={activeView === 'gift-image'}
                isAr={isAr}
                attemptStatus={giftImageAttemptStatus}
                isPro={effectiveIsPro}
                onRequirePro={(key) => {
                  setBlockedFormatKey(key || 'gift_image');
                  setProModalOpen(true);
                }}
                onConsumeAttempt={() => {
                  return (window as any).__consumeFeatureAttempt?.('gift_image');
                }}
              />
            </Suspense>
          )}
        </section>

        <section className="view view-full" id="gold-designer">
          {(mountedViews.has('gold-designer') || activeView === 'gold-designer') && (
            <Suspense fallback={null}>
              <GoldNameDesignerStudio
                active={activeView === 'gold-designer'}
                isAr={isAr}
                attemptStatus={goldDesignerAttemptStatus}
                isPro={effectiveIsPro}
                onRequirePro={(key) => {
                  setBlockedFormatKey(key || 'gold_designer');
                  setProModalOpen(true);
                }}
                onConsumeAttempt={() => {
                  return (window as any).__consumeFeatureAttempt?.('gold_designer');
                }}
              />
            </Suspense>
          )}
        </section>

        <section className="view view-full" id="gift-finder">
          {(mountedViews.has('gift-finder') || activeView === 'gift-finder') && (
            <Suspense fallback={null}>
              <AiGiftFinderStudio active={activeView === 'gift-finder'} isAr={isAr} />
            </Suspense>
          )}
        </section>

        <section className="view view-full" id="video-links">
          {(mountedViews.has('video-links') || activeView === 'video-links') && (
            <Suspense fallback={null}>
              <VideoLinksStudio active={activeView === 'video-links'} isAr={isAr} />
            </Suspense>
          )}
        </section>

        <section className="view view-full" id="video-downloader">
          {(mountedViews.has('video-downloader') || activeView === 'video-downloader') && (
            <Suspense fallback={null}>
              <VideoDownloaderStudio active={activeView === 'video-downloader'} isAr={isAr} />
            </Suspense>
          )}
        </section>
      </main>

      {/* Edge Feather Modal */}
      {edgeFeatherModalOpen && (
        <Suspense fallback={null}>
          <EdgeFeatherModal
            open={edgeFeatherModalOpen}
            config={edgeFeather}
            isAr={isAr}
            onClose={() => setEdgeFeatherModalOpen(false)}
            onApply={handleApplyEdgeFeather}
          />
        </Suspense>
      )}

      {/* Interactive Project Mover & Second File Overlay Composer Panel */}
      <Suspense fallback={null}>
        <ProjectComposerPanel
          open={composerPanelOpen}
          language={isAr ? 'ar' : 'en'}
          composerState={composerState}
          baseWidth={projectBaseDims.w}
          baseHeight={projectBaseDims.h}
          isUploadingOverlay={isUploadingSecondary}
          onClose={() => setComposerPanelOpen(false)}
          onChangeState={(nextState) => {
            setComposerState(nextState);
            (window as any).__setProjectComposerState?.(nextState);
          }}
          onUploadSecondaryFile={async (file, replaceLayerId) => {
            setIsUploadingSecondary(true);
            try {
              await (window as any).__loadSecondaryOverlayFile?.(file, replaceLayerId);
            } finally {
              setIsUploadingSecondary(false);
            }
          }}
          onRemoveSecondaryFile={(layerId) => {
            (window as any).__removeSecondaryOverlayFile?.(layerId);
          }}
          onOpenEdgeFeather={() => setEdgeFeatherModalOpen(true)}
          onOpenChromaKey={() => setChromaKeyModalOpen(true)}
          onOpenWatermark={handleOpenWatermarkModal}
          onOpenBatchOps={() => {
            const latest = (window as any).__getMotionAssets?.() || {};
            setMotionAssetsMap({ ...latest });
            setBatchModalOpen(true);
          }}
        />
      </Suspense>

      {/* Chroma Key (Green Screen) Studio Modal */}
      {chromaKeyModalOpen && (
        <Suspense fallback={null}>
          <ChromaKeyModal
            open={chromaKeyModalOpen}
            config={chromaKey}
            isAr={isAr}
            onClose={() => setChromaKeyModalOpen(false)}
            onApply={handleApplyChromaKey}
          />
        </Suspense>
      )}

      {/* Batch Image Operations Modal */}
      {batchModalOpen && (
        <Suspense fallback={null}>
          <BatchImageModal
            open={batchModalOpen}
            isAr={isAr}
            assetsMap={motionAssetsMap}
            onClose={() => setBatchModalOpen(false)}
            onExecute={async (batchState: BatchOperationsState) => {
              if (typeof (window as any).__executeBatchImageOps === 'function') {
                await (window as any).__executeBatchImageOps(batchState);
                const updated = (window as any).__getMotionAssets?.() || {};
                setMotionAssetsMap({ ...updated });
                const layers = (window as any).__WATERMARK_LAYERS || [];
                setActiveWatermarkCount(Array.isArray(layers) ? layers.length : 0);
              }
            }}
          />
        </Suspense>
      )}

      {/* Add Watermark Modal */}
      {watermarkModalOpen && (
        <Suspense fallback={null}>
          <WatermarkModal
            open={watermarkModalOpen}
            existingAssets={motionAssetsMap}
            hasActiveWatermarks={activeWatermarkCount > 0}
            isAr={isAr}
            onClose={() => setWatermarkModalOpen(false)}
            onApply={handleApplyWatermark}
            onClearWatermarks={handleClearWatermarks}
          />
        </Suspense>
      )}

      {/* Notifications Bell Popover */}
      <NotificationsPopover
        open={notifOpen}
        onClose={() => setNotifOpen(false)}
        state={platformState}
        onMarkAllRead={handleMarkAllNotificationsRead}
      />

      {/* User Auth / Account Modal */}
      <UserAuthModal
        open={authOpen}
        onClose={() => setAuthOpen(false)}
        state={platformState}
        onLoginSuccess={(userId) =>
          updatePlatformState((prev) => ({
            ...prev,
            currentUserId: userId,
            adminPreviewRole: 'actual',
          }))
        }
        onRegisterUser={(newUser) => {
          updatePlatformState((prev) => ({
            ...prev,
            users: [newUser, ...prev.users.filter((u) => u.id !== newUser.id)],
            currentUserId: newUser.id,
            adminPreviewRole: 'actual',
          }));
          // Immediately save to Firebase Firestore so it appears in Admin Dashboard
          saveUserToFirestore(newUser);
        }}
        onLogout={() =>
          updatePlatformState((prev) => ({
            ...prev,
            currentUserId: null,
            adminPreviewRole: 'free_user',
          }))
        }
        onOpenAdminDashboard={() => setAdminOpen(true)}
        onOpenProModal={() => setProModalOpen(true)}
      />

      {/* Pro Subscription Gate Modal */}
      <ProSubscriptionModal
        open={proModalOpen}
        blockedFormatKey={blockedFormatKey}
        onClose={() => setProModalOpen(false)}
        onOpenAuth={() => setAuthOpen(true)}
        state={platformState}
      />

      {/* Admin Control Dashboard Modal */}
      {adminOpen && (
        <Suspense fallback={null}>
          <AdminDashboardModal
            open={adminOpen}
            onClose={() => setAdminOpen(false)}
            state={platformState}
            initialTab={adminInitialTab}
            onUpdateSettings={handleUpdateSettings}
            onUpdateUsers={handleUpdateUsers}
            onUpdateNotifications={handleUpdateNotifications}
            onUpdateActivityLogs={handleUpdateActivityLogs}
            onChangePreviewRole={(role) =>
              updatePlatformState((prev) => ({ ...prev, adminPreviewRole: role }))
            }
            onPreviewBanScreen={(mode) => {
              setAdminOpen(false);
              setPreviewBlockMode(mode);
            }}
            onOpenWindowsInstaller={
              canDownloadWindowsApp
                ? () => {
                    setAdminOpen(false);
                    setWindowsInstallerOpen(true);
                  }
                : undefined
            }
          />
        </Suspense>
      )}

      {/* Admin-Only Windows Offline Installer Modal */}
      {canDownloadWindowsApp && windowsInstallerOpen && (
        <Suspense fallback={null}>
          <WindowsInstallerModal
            open={windowsInstallerOpen}
            onClose={() => setWindowsInstallerOpen(false)}
            currentUser={currentUser}
            adminPreviewRole={adminPreviewRole}
            settings={settings}
            isAr={isAr}
          />
        </Suspense>
      )}

      <OsFileLaunchToast
        fileName={osOpenedFileToast}
        isAr={isAr}
        onClose={() => setOsOpenedFileToast(null)}
      />

      <IosInstallHintModal
        open={iosInstallHintOpen}
        isAr={isAr}
        onClose={() => setIosInstallHintOpen(false)}
      />

      {/* Site Closed Full-Screen Overlay for Non-Admin Users & Visitors */}
      {settings.isSiteClosed && !hasAdminAccess && !accessBlock.blocked && (
        <Suspense fallback={null}>
          <SiteClosedScreen
            settings={settings}
            isAr={isAr}
            onOpenAdminAuth={() => setAuthOpen(true)}
            onRecheckStatus={async () => {
              const remoteSettings = await fetchFirestoreSettings().catch(() => null);
              if (remoteSettings) {
                updatePlatformState((prev) => ({
                  ...prev,
                  settings: mergeBrandingSettingsSafely(prev.settings, remoteSettings),
                }));
              }
            }}
          />
        </Suspense>
      )}

      <PlatformBanLockdownScreen
        accessBlock={accessBlock}
        isAr={isAr}
        whatsappUrl={whatsappUrl}
        currentUser={currentUser}
        onExitPreview={() => {
          setPreviewBlockMode(null);
          setAdminOpen(true);
        }}
        onSignOut={() =>
          updatePlatformState((prev) => ({
            ...prev,
            currentUserId: null,
            adminPreviewRole: 'free_user',
          }))
        }
        onRecheckStatus={async () => {
          const [remoteSettings, remoteUsers] = await Promise.all([
            fetchFirestoreSettings().catch(() => null),
            fetchFirestoreUsers().catch(() => []),
          ]);
          updatePlatformState((prev) => {
            const deletedIds = getDeletedUserIds();
            const nextSettings = remoteSettings
              ? mergeBrandingSettingsSafely(prev.settings, remoteSettings)
              : prev.settings;
            const nextUsers =
              remoteUsers && remoteUsers.length > 0
                ? sanitizeUsersList(remoteUsers, deletedIds)
                : prev.users;
            return {
              ...prev,
              settings: nextSettings,
              users: nextUsers,
            };
          });
        }}
        onOpenAdminLogin={() => setAuthOpen(true)}
      />

      <ScreenSecurityOverlay
        open={screenShieldActive && isSecurityEnforced}
        onDismiss={() => setScreenShieldActive(false)}
      />

      {/* Interactive Platform Guide Book (Only visible on Home landing screen) */}
      {activeView === 'home' && (
        <Suspense fallback={null}>
          <PlatformGuideBook
            activeView={activeView}
            isAr={isAr}
            onNavigateToView={(viewKey) => {
              if (typeof (window as any).__checkNavViewAccess === 'function') {
                const allowed = (window as any).__checkNavViewAccess(viewKey);
                if (!allowed) return;
              }
              if (typeof (window as any).__showNavView === 'function') {
                (window as any).__showNavView(viewKey);
              } else {
                setActiveView(viewKey);
              }
            }}
          />
        </Suspense>
      )}

      {/* Gift Authentication Certificate Studio & Verification Modal (Only active when opened in Admin Dashboard) */}
      {Boolean(platformState.settings.giftCertificateEnabled) && (
        <Suspense fallback={null}>
          <GiftCertificateStudioModal
            open={certModalOpen}
            onClose={() => setCertModalOpen(false)}
            initialCertificateId={certModalInitialId}
            defaultDesignerName={currentUser?.name || PLATFORM_BRAND_NAME_AR}
          />

          {/* Automatic Certificate Issuance Floating Notice */}
          <GiftCertificateFloatingNotice
            onOpenCertificateModal={(certId) => {
              setCertModalInitialId(certId);
              setCertModalOpen(true);
            }}
          />
        </Suspense>
      )}

      {giftsBgExport.active && activeView !== 'gifts' && (
        <div
          dir={isAr ? 'rtl' : 'ltr'}
          className="fixed bottom-4 end-4 z-[90] w-[320px] max-w-[calc(100vw-24px)] rounded-2xl border border-[#7c5cff]/55 bg-[#0d0d14]/95 p-3 shadow-2xl backdrop-blur-md"
        >
          <div className="flex items-center justify-between gap-2 text-xs font-bold text-[#f3efff]">
            <span className="truncate">
              {isAr ? '⚡ جاري تصدير الهدايا في الخلفية' : '⚡ Exporting Gifts in Background'}
            </span>
            <span className="shrink-0 text-[#b79cff] tabular-nums">
              {Math.max(0, Math.min(100, Math.round((giftsBgExport.progress || 0) * 100)))}%
              {giftsBgExport.totalCount > 0 ? ` (${giftsBgExport.doneCount}/${giftsBgExport.totalCount})` : ''}
            </span>
          </div>
          <div className="my-2 h-2 w-full overflow-hidden rounded-full bg-[#1e1e2c]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#7c5cff] to-[#22c55e] transition-all duration-200"
              style={{ width: `${Math.max(0, Math.min(100, Math.round((giftsBgExport.progress || 0) * 100)))}%` }}
            />
          </div>
          {giftsBgExport.label && (
            <div className="mb-2 truncate text-[11px] text-[#9ca3af]">{giftsBgExport.label}</div>
          )}
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                if (typeof (window as any).__showNavView === 'function') {
                  (window as any).__showNavView('gifts');
                } else {
                  setActiveView('gifts');
                }
              }}
              className="rounded-lg border border-[#7c5cff]/50 bg-[#7c5cff]/20 px-2.5 py-1 text-[11px] font-bold text-[#ece3ff] hover:bg-[#7c5cff]/35 cursor-pointer"
            >
              {isAr ? '🎁 فتح الاستوديو' : '🎁 Open Studio'}
            </button>
            <button
              type="button"
              onClick={() => {
                const frame = document.getElementById('giftsStudioFrame') as HTMLIFrameElement | null;
                frame?.contentWindow?.postMessage({ type: 'MOTIONTOOLS_GIFTS_CANCEL_BG_EXPORT' }, '*');
              }}
              className="rounded-lg border border-red-500/40 bg-red-500/15 px-2.5 py-1 text-[11px] font-bold text-red-200 hover:bg-red-500/30 cursor-pointer"
            >
              {isAr ? 'إلغاء' : 'Cancel'}
            </button>
          </div>
        </div>
      )}

      {!giftsBgExport.active && giftsBgDoneBanner && activeView !== 'gifts' && (
        <div
          dir={isAr ? 'rtl' : 'ltr'}
          className="fixed bottom-4 end-4 z-[90] flex items-center gap-3 rounded-2xl border border-emerald-500/50 bg-[#0d1412]/95 px-3.5 py-2.5 text-xs font-bold text-emerald-100 shadow-2xl backdrop-blur-md"
        >
          <span>
            {isAr
              ? `✅ اكتمل تصدير الخلفية (${giftsBgDoneBanner.doneCount}/${giftsBgDoneBanner.totalCount || giftsBgDoneBanner.doneCount})`
              : `✅ Background export finished (${giftsBgDoneBanner.doneCount}/${giftsBgDoneBanner.totalCount || giftsBgDoneBanner.doneCount})`}
          </span>
          <button
            type="button"
            onClick={() => setGiftsBgDoneBanner(null)}
            className="rounded-md px-1.5 py-0.5 text-emerald-300 hover:bg-emerald-500/20 cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      <div id="toast" role="status"></div>
    </>
  );
}
