import React, { useState, useRef, useEffect } from 'react';
import {
  ActivityLogEntry,
  AdminPermissionKey,
  ALL_ADMIN_PERMISSION_KEYS,
  ALL_SUPPORTED_FORMATS,
  BroadcastNotification,
  PlatformSettings,
  PlatformState,
  ProPlanDurationKey,
  ProSubscriptionPlan,
  UserAccount,
  canAccessAdminDashboard,
  canDeleteUserAccount,
  canUserCaptureScreen,
  getEffectiveAdminPermissions,
  hasAdminPermission,
  isPurgedLegacyAdmin,
  isSuperAdminUser,
  normalizeProPlans,
  sanitizeUsersList,
  getDeletedUserIds,
  addDeletedUserId,
  revokeAdminFromUserAccount,
  setUserScreenCapturePermission,
  optimizeLogoImageFile,
  sanitizeSiteLogoUrl,
  sanitizeSiteName,
  savePermanentBranding,
  loadPermanentBranding,
  PRO_TOOLS_DEFINITIONS,
  ProFeatureRule,
  NavbarFeatureMode,
  normalizeProFeatureRules,
  applyNavbarFeatureModePatch,
  applyShowOnlySingleFeatureForUsers,
  applySetAllFeaturesVisibilityForUsers,
  resetFeatureFreeAttempts,
  applyUserBanAction,
  canBanUserAccount,
  getEffectiveUserNetworkId,
  isNetworkIdBanned,
  isUserAccountBanned,
  canDownloadWindowsInstaller,
} from '../utils/platformStore';
import { setGlobalAdminCertificateEnabled } from '../utils/giftCertificateEngine';
import { getTranslation } from '../utils/i18n';
import {
  firebaseConfig,
  testFirebaseConnection,
  syncAllToFirebase,
  syncSettingsToFirestore,
  subscribeToFirebaseStatus,
  fetchFirestoreUsers,
  saveUserToFirestore,
  deleteUserFromFirestore,
  fetchFirestoreActivityLogs,
  deleteActivityLogFromFirestore,
  clearAllActivityLogsFromFirestore,
  FirebaseConnectionStatus,
} from '../utils/firebase';

import { AdminUsersTab } from './admin/AdminUsersTab';
import { AdminSecurityTab } from './admin/AdminSecurityTab';
import { AdminActivityLogsTab } from './admin/AdminActivityLogsTab';
import { AdminProPricingTab } from './admin/AdminProPricingTab';
import { AdminBrandingTab } from './admin/AdminBrandingTab';
import { AdminNotificationsTab } from './admin/AdminNotificationsTab';
import { AdminFirebaseTab } from './admin/AdminFirebaseTab';
import { useHorizontalDragScroll } from '../hooks/useHorizontalDragScroll';
import { HorizontalScrollArrowButton } from './HorizontalScrollArrowButton';

export type AdminDashboardTabId =
  | 'users'
  | 'admins_security'
  | 'activity_logs'
  | 'pro'
  | 'branding'
  | 'notifications'
  | 'firebase';

interface AdminDashboardModalProps {
  open: boolean;
  onClose: () => void;
  state: PlatformState;
  onUpdateSettings: (next: PlatformSettings) => void;
  onUpdateUsers: (next: UserAccount[]) => void;
  onUpdateNotifications: (next: BroadcastNotification[]) => void;
  onUpdateActivityLogs?: (next: ActivityLogEntry[]) => void;
  onChangePreviewRole: (role: 'actual' | 'free_user' | 'pro_user') => void;
  onPreviewBanScreen?: (mode: 'account' | 'network') => void;
  onOpenWindowsInstaller?: () => void;
  initialTab?: AdminDashboardTabId;
}

export default function AdminDashboardModal({
  open,
  onClose,
  state,
  onUpdateSettings,
  onUpdateUsers,
  onUpdateNotifications,
  onUpdateActivityLogs,
  onChangePreviewRole,
  onPreviewBanScreen,
  onOpenWindowsInstaller,
  initialTab = 'users',
}: AdminDashboardModalProps) {
  const [activeTab, setActiveTab] = useState<AdminDashboardTabId>(initialTab);
  const adminTabsScroll = useHorizontalDragScroll([open, activeTab, state.language]);
  const [fbStatus, setFbStatus] = useState<FirebaseConnectionStatus>({
    isConfigured: true,
    isConnected: false,
    isTesting: false,
    projectId: firebaseConfig.projectId,
  });
  const [fbSyncing, setFbSyncing] = useState(false);
  const [fbLog, setFbLog] = useState<string>('');
  const [userSearch, setUserSearch] = useState('');
  const [userFilterRole, setUserFilterRole] = useState<
    'all' | 'admin' | 'pro' | 'free' | 'screen_capture' | 'banned'
  >('all');
  const [customBanTargetInput, setCustomBanTargetInput] = useState('');
  const [customBanReasonInput, setCustomBanReasonInput] = useState('');
  const [logSearch, setLogSearch] = useState('');
  const [isRefreshingLogs, setIsRefreshingLogs] = useState(false);
  const [newUserName, setNewUserName] = useState('');
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserPhone, setNewUserPhone] = useState('');
  const [newUserPassword] = useState('123456');
  const [newUserPlanChoice, setNewUserPlanChoice] = useState<'free' | ProPlanDurationKey>('month');
  const [newUserAllowScreenCapture, setNewUserAllowScreenCapture] = useState<boolean>(false);

  // Moderator & Granular Permissions Editor state
  const [selectedModUserId, setSelectedModUserId] = useState<string>('');
  const [modIsAdmin, setModIsAdmin] = useState<boolean>(false);
  const [modAllowScreenCapture, setModAllowScreenCapture] = useState<boolean>(false);
  const [modBadgeTitle, setModBadgeTitle] = useState<string>('مشرف معتمد 🛡️');
  const [modPermissions, setModPermissions] = useState<AdminPermissionKey[]>([
    'manage_users',
    'view_logs',
  ]);

  // Super Admin Account Security state
  const [superAdminNameInput, setSuperAdminNameInput] = useState<string>('');
  const [superAdminEmailInput, setSuperAdminEmailInput] = useState<string>('');
  const [superAdminPasswordInput, setSuperAdminPasswordInput] = useState<string>('');
  const [showSuperAdminPassword, setShowSuperAdminPassword] = useState<boolean>(false);

  const [notifTitle, setNotifTitle] = useState('');
  const [notifMessage, setNotifMessage] = useState('');
  const [notifImportant, setNotifImportant] = useState(true);
  const [saveFeedback, setSaveFeedback] = useState('');

  // Branding local draft & server-pinning states so siteName and siteLogoUrl never overwrite each other
  const [brandNameDraft, setBrandNameDraft] = useState<string>(state.settings.siteName || 'MotionTools');
  const [externalLogoUrlDraft, setExternalLogoUrlDraft] = useState<string>(
    state.settings.siteLogoUrl && !state.settings.siteLogoUrl.startsWith('data:image/')
      ? state.settings.siteLogoUrl
      : ''
  );
  const [isSavingBranding, setIsSavingBranding] = useState<boolean>(false);
  const [brandingSyncNotice, setBrandingSyncNotice] = useState<string>('');

  const latestSettingsRef = useRef<PlatformSettings>(state.settings);
  latestSettingsRef.current = state.settings;

  const logoFileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (state.settings.siteName) {
      setBrandNameDraft(state.settings.siteName);
    }
    if (state.settings.siteLogoUrl && !state.settings.siteLogoUrl.startsWith('data:image/')) {
      setExternalLogoUrlDraft(state.settings.siteLogoUrl);
    } else if (!state.settings.siteLogoUrl) {
      setExternalLogoUrlDraft('');
    }
  }, [open, state.settings.siteName, state.settings.siteLogoUrl]);

  const currentUser = state.users.find((u) => u.id === state.currentUserId) || null;
  const isCurrentSuperAdmin = isSuperAdminUser(currentUser);
  const hasDashboardAccess = canAccessAdminDashboard(currentUser);

  const tabPermissionMap: Record<AdminDashboardTabId, AdminPermissionKey> = {
    users: 'manage_users',
    admins_security: 'manage_admins',
    activity_logs: 'view_logs',
    pro: 'manage_pro',
    branding: 'manage_branding',
    notifications: 'manage_notifications',
    firebase: 'manage_firebase',
  };

  useEffect(() => {
    const unsub = subscribeToFirebaseStatus((status) => {
      setFbStatus(status);
    });
    return unsub;
  }, []);

  useEffect(() => {
    if (open && initialTab) {
      setActiveTab(initialTab);
    }
  }, [open, initialTab]);

  // Ensure activeTab is always a permitted tab for the logged-in admin/moderator
  useEffect(() => {
    if (!open || !currentUser) return;
    const reqPerm = tabPermissionMap[activeTab];
    if (reqPerm && !hasAdminPermission(currentUser, reqPerm)) {
      const firstAllowed = (Object.keys(tabPermissionMap) as AdminDashboardTabId[]).find((tId) =>
        hasAdminPermission(currentUser, tabPermissionMap[tId])
      );
      if (firstAllowed) {
        setActiveTab(firstAllowed);
      }
    }
  }, [open, activeTab, currentUser]);

  // Populate Super Admin credential inputs when opening admins_security tab
  useEffect(() => {
    const superAdminAcc = state.users.find((u) => isSuperAdminUser(u));
    if (superAdminAcc) {
      setSuperAdminNameInput(superAdminAcc.name || '');
      setSuperAdminEmailInput(superAdminAcc.email || '');
      setSuperAdminPasswordInput(superAdminAcc.password || '');
    }
  }, [open, state.users]);

  // Sync selected user into the Moderator Permissions editor
  useEffect(() => {
    const nonSuperUsers = state.users.filter((u) => !isSuperAdminUser(u) && !isPurgedLegacyAdmin(u));
    if (!selectedModUserId && nonSuperUsers.length > 0) {
      setSelectedModUserId(nonSuperUsers[0].id);
      return;
    }
    const target = state.users.find((u) => u.id === selectedModUserId);
    if (target) {
      const isTargetMod = canAccessAdminDashboard(target);
      setModIsAdmin(isTargetMod);
      setModAllowScreenCapture(Boolean(target.allowScreenCapture));
      setModBadgeTitle(target.adminBadgeTitle || 'مشرف معتمد 🛡️');
      const existingPerms = getEffectiveAdminPermissions(target);
      setModPermissions(existingPerms.length > 0 ? existingPerms : ['manage_users', 'view_logs']);
    }
  }, [selectedModUserId, state.users]);

  useEffect(() => {
    if (open && activeTab === 'firebase') {
      testFirebaseConnection();
    }
    if (open && (activeTab === 'users' || activeTab === 'admins_security')) {
      fetchFirestoreUsers().then((fetched) => {
        if (fetched && fetched.length > 0) {
          const deletedIds = getDeletedUserIds();
          const userMap = new Map<string, UserAccount>();
          state.users.forEach((u) => {
            if (!isPurgedLegacyAdmin(u) && !deletedIds.includes(u.id)) userMap.set(u.id, u);
          });
          fetched.forEach((u) => {
            if (!isPurgedLegacyAdmin(u) && !deletedIds.includes(u.id)) userMap.set(u.id, u);
          });
          onUpdateUsers(sanitizeUsersList(Array.from(userMap.values()), deletedIds));
        }
      }).catch(() => {});
    }
    if (open && activeTab === 'activity_logs') {
      fetchFirestoreActivityLogs().then((fetched) => {
        if (fetched && onUpdateActivityLogs) {
          onUpdateActivityLogs(fetched);
        }
      }).catch(() => {});
    }
  }, [open, activeTab]);

  const [isRefreshingUsers, setIsRefreshingUsers] = useState(false);

  // Strict security gate: never render Admin Dashboard if closed or user lacks admin/moderator permissions
  if (!open || !hasDashboardAccess) return null;

  const isAr = state.language === 'ar';
  const t = getTranslation(state.language);
  const { settings, users, notifications } = state;

  const showSavedFeedback = (msgAr: string, msgEn: string) => {
    setSaveFeedback(isAr ? msgAr : msgEn);
    setTimeout(() => setSaveFeedback(''), 2800);
  };

  const handleToggleSiteClosed = async () => {
    const curSettings = latestSettingsRef.current;
    const nextClosed = !curSettings.isSiteClosed;
    const nextSettings: PlatformSettings = {
      ...curSettings,
      isSiteClosed: nextClosed,
    };
    latestSettingsRef.current = nextSettings;
    onUpdateSettings(nextSettings);
    await syncSettingsToFirestore(nextSettings);
    showSavedFeedback(
      nextClosed
        ? '🔒 تم إغلاق الموقع وإظهار صفحة (الموقع مغلق الآن) لجميع الزوار والمستخدمين ✓'
        : '🟢 تم إعادة فتح الموقع لجميع الزوار والمستخدمين بنجاح ✓',
      nextClosed
        ? 'Site closed for all visitors (Maintenance screen active) ✓'
        : 'Site re-opened for all users ✓'
    );
  };

  const handleSelectUserForPermissions = (userId: string) => {
    setSelectedModUserId(userId);
    setActiveTab('admins_security');
  };

  const handleToggleModPermissionKey = (permKey: AdminPermissionKey) => {
    setModPermissions((prev) =>
      prev.includes(permKey) ? prev.filter((k) => k !== permKey) : [...prev, permKey]
    );
  };

  const handleSaveModeratorPermissions = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!hasAdminPermission(currentUser, 'manage_admins')) return;
    const candidateUsers = sortedUsers.filter((u) => !isSuperAdminUser(u));
    const target =
      candidateUsers.find((u) => u.id === selectedModUserId) || candidateUsers[0] || null;
    if (!target || isSuperAdminUser(target)) return;

    const cleanPerms = modIsAdmin ? modPermissions : [];
    const effectiveRole: 'admin' | 'user' = modIsAdmin && cleanPerms.length > 0 ? 'admin' : 'user';
    const nowIso = new Date().toISOString();

    const baseUpdated: UserAccount =
      effectiveRole === 'admin'
        ? {
            ...target,
            role: 'admin',
            isSuperAdmin: false,
            adminPermissions: cleanPerms,
            adminBadgeTitle: modBadgeTitle.trim() || 'مشرف معتمد 🛡️',
            adminGrantedAt: target.adminGrantedAt || nowIso,
            isPro: true,
          }
        : revokeAdminFromUserAccount(target);

    const updatedUser: UserAccount = setUserScreenCapturePermission(
      baseUpdated,
      modAllowScreenCapture,
      nowIso
    );

    if (effectiveRole === 'user') {
      setModIsAdmin(false);
      setModPermissions([]);
      setModBadgeTitle('');
    }

    const nextUsers = users.map((u) => (u.id === updatedUser.id ? updatedUser : u));
    onUpdateUsers(nextUsers);
    await saveUserToFirestore(updatedUser);

    showSavedFeedback(
      effectiveRole === 'admin'
        ? `🛡️ تم حفظ صلاحيات الحساب (${updatedUser.email}) كمشرف${updatedUser.allowScreenCapture ? ' + السماح بتصوير الشاشة والفيديو 📸' : ''} ✓`
        : updatedUser.allowScreenCapture
          ? `📸 تم منح الحساب (${updatedUser.email}) صلاحية تصوير الشاشة وتسجيل فيديو الشاشة بحرية ✓`
          : `✅ تم تحديث صلاحيات الحساب (${updatedUser.email}) كمستخدم عادي ✓`,
      effectiveRole === 'admin'
        ? `🛡️ Moderator permissions${updatedUser.allowScreenCapture ? ' + Screen Capture 📸' : ''} saved for ${updatedUser.email} ✓`
        : updatedUser.allowScreenCapture
          ? `📸 Screen capture & video recording permission granted to ${updatedUser.email} ✓`
          : `✅ Updated permissions for ${updatedUser.email} ✓`
    );
  };

  const handleToggleUserScreenCapture = async (userId: string) => {
    if (
      !hasAdminPermission(currentUser, 'manage_users') &&
      !hasAdminPermission(currentUser, 'manage_admins')
    ) {
      return;
    }
    const target = users.find((u) => u.id === userId);
    if (!target || isSuperAdminUser(target)) return;

    const nextAllowed = !target.allowScreenCapture;
    const updatedUser = setUserScreenCapturePermission(target, nextAllowed);

    if (selectedModUserId === userId) {
      setModAllowScreenCapture(nextAllowed);
    }

    const nextUsers = users.map((u) => (u.id === updatedUser.id ? updatedUser : u));
    onUpdateUsers(nextUsers);
    await saveUserToFirestore(updatedUser);

    showSavedFeedback(
      nextAllowed
        ? `📸 تم منح الحساب (${updatedUser.email}) صلاحية تصوير الشاشة وتسجيل فيديو الشاشة من أي موقع أو أداة بحرية ✓`
        : `🚫 تم إلغاء صلاحية تصوير الشاشة وتسجيل الفيديو من الحساب (${updatedUser.email}) وتفعيل الحماية عليه ✓`,
      nextAllowed
        ? `📸 Granted screenshot & screen video recording permission to ${updatedUser.email} ✓`
        : `🚫 Revoked screenshot & screen video recording permission from ${updatedUser.email} ✓`
    );
  };

  const handleQuickRevokeModerator = async (userId: string) => {
    if (!hasAdminPermission(currentUser, 'manage_admins')) return;
    const target = users.find((u) => u.id === userId);
    if (!target || isSuperAdminUser(target)) return;

    const updatedUser = revokeAdminFromUserAccount(target);
    if (selectedModUserId === userId) {
      setModIsAdmin(false);
      setModPermissions([]);
      setModBadgeTitle('');
    }
    const nextUsers = users.map((u) => (u.id === updatedUser.id ? updatedUser : u));
    onUpdateUsers(nextUsers);
    await saveUserToFirestore(updatedUser);
    showSavedFeedback(
      `🚫 تم حذف صلاحية الأدمن من الحساب (${updatedUser.email}) نهائياً وإعادته كمستخدم عادي ✓`,
      `🚫 Admin role removed permanently from ${updatedUser.email} ✓`
    );
  };

  const handleUpdateSuperAdminCredentials = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isCurrentSuperAdmin) return;
    const emailClean = superAdminEmailInput.trim().toLowerCase();
    const pwdClean = superAdminPasswordInput.trim();
    const nameClean = superAdminNameInput.trim() || 'المدير العام (Super Admin)';

    if (!emailClean || !pwdClean || pwdClean.length < 6) {
      showSavedFeedback(
        '⚠️ يرجى إدخال بريد إلكتروني صحيح وكلمة مرور قوية (6 أحرف على الأقل)',
        '⚠️ Please enter a valid email and strong password (min 6 chars)'
      );
      return;
    }
    if (isPurgedLegacyAdmin({ email: emailClean })) {
      showSavedFeedback(
        '⛔ لا يمكن استخدام بريد المدير القديم المحذوف نهائياً، اختر بريداً جديداً.',
        '⛔ Cannot use a purged legacy admin email.'
      );
      return;
    }

    const superAcc = users.find((u) => isSuperAdminUser(u));
    if (!superAcc) return;

    const updatedSuper: UserAccount = {
      ...superAcc,
      name: nameClean,
      email: emailClean,
      password: pwdClean,
      role: 'admin',
      isSuperAdmin: true,
      adminPermissions: [...ALL_ADMIN_PERMISSION_KEYS],
      isPro: true,
    };

    const nextUsers = users.map((u) => (u.id === superAcc.id ? updatedSuper : u));
    onUpdateUsers(nextUsers);
    await saveUserToFirestore(updatedSuper);
    showSavedFeedback(
      '🔐 تم تحديث وتأمين بيانات حساب المدير العام ومزامنتها مع الخادم بنجاح ✓',
      '🔐 Super Admin credentials updated and secured in Firebase ✓'
    );
  };

  const handleRefreshUsersFromFirebase = async () => {
    setIsRefreshingUsers(true);
    try {
      const fetched = await fetchFirestoreUsers();
      if (fetched && fetched.length > 0) {
        const deletedIds = getDeletedUserIds();
        const userMap = new Map<string, UserAccount>();
        users.forEach((u) => {
          if (!isPurgedLegacyAdmin(u) && !deletedIds.includes(u.id)) userMap.set(u.id, u);
        });
        fetched.forEach((u) => {
          if (!isPurgedLegacyAdmin(u) && !deletedIds.includes(u.id)) userMap.set(u.id, u);
        });
        onUpdateUsers(sanitizeUsersList(Array.from(userMap.values()), deletedIds));
        showSavedFeedback(
          `تم جلب وتحديث الحسابات من Firebase بنجاح (${fetched.length} مستخدم) ✓`,
          `Users refreshed from Firebase (${fetched.length} users) ✓`
        );
      } else {
        showSavedFeedback(
          'قائمة الحسابات متزامنة تماماً مع Firebase ✓',
          'Users list is up-to-date with Firebase ✓'
        );
      }
    } catch {
      showSavedFeedback('تعذر جلب البيانات من خادم Firebase', 'Could not refresh from Firebase');
    } finally {
      setIsRefreshingUsers(false);
    }
  };

  const handleTestFirebase = async () => {
    if (!hasAdminPermission(currentUser, 'manage_firebase')) return;
    setFbLog(isAr ? 'جاري فحص الاتصال بقاعدة بيانات Firebase...' : 'Testing connection to Firebase...');
    const res = await testFirebaseConnection();
    setFbLog(res.message || (res.isConnected ? 'متصل بنجاح' : 'خطأ في الاتصال'));
    if (res.isConnected) {
      showSavedFeedback('تم التحقق من الاتصال بـ Firebase بنجاح ✓', 'Firebase connection verified ✓');
    }
  };

  const handleSyncFirebase = async () => {
    if (!hasAdminPermission(currentUser, 'manage_firebase')) return;
    setFbSyncing(true);
    setFbLog(
      isAr
        ? 'جاري رفع ومزامنة الإعدادات والحسابات والإشعارات إلى Firestore...'
        : 'Syncing settings, accounts, and notifications with Firestore...'
    );
    const res = await syncAllToFirebase({ settings, users, notifications });
    setFbSyncing(false);
    setFbLog(res.message);
    if (res.success) {
      showSavedFeedback('تمت المزامنة وحفظ البيانات سحابياً بنجاح ✓', 'Data synced to Firebase successfully ✓');
    }
  };

  const normalizedPlans = normalizeProPlans(settings.proPlans, settings.proPrice);

  const handleSetUserProPlan = async (userId: string, planChoice: 'free' | ProPlanDurationKey) => {
    if (!hasAdminPermission(currentUser, 'manage_users')) return;
    let updatedUser: UserAccount | undefined;
    const chosenPlan =
      planChoice === 'free'
        ? null
        : normalizedPlans.find((p) => p.id === planChoice) || normalizedPlans[1] || normalizedPlans[0];

    const next = users.map((u) => {
      if (u.id !== userId) return u;
      if (!chosenPlan) {
        updatedUser = {
          ...u,
          isPro: false,
          proPlanId: undefined,
          proPlanName: '',
          proExpiresAt: '',
          proActivatedAt: '',
        };
      } else {
        const now = new Date();
        const expires = new Date(now.getTime() + chosenPlan.durationDays * 24 * 60 * 60 * 1000);
        updatedUser = {
          ...u,
          isPro: true,
          proPlanId: chosenPlan.id,
          proPlanName: isAr ? chosenPlan.nameAr : chosenPlan.nameEn,
          proActivatedAt: now.toISOString(),
          proExpiresAt: expires.toISOString(),
        };
      }
      return updatedUser;
    });
    onUpdateUsers(next);
    if (updatedUser) {
      await saveUserToFirestore(updatedUser);
      showSavedFeedback(
        updatedUser.isPro
          ? `تم تفعيل (${updatedUser.proPlanName}) للحساب (${updatedUser.name}) وحفظه في Firebase ⚡`
          : `تم إزالة باقة برو من الحساب (${updatedUser.name}) وإعادته مستخدم عادي ❌`,
        updatedUser.isPro
          ? `Pro plan (${updatedUser.proPlanName}) activated for ${updatedUser.name} ⚡`
          : 'Pro removed and saved to Firebase ❌'
      );
    }
  };

  const handleToggleUserPro = async (userId: string) => {
    const target = users.find((u) => u.id === userId);
    if (!target) return;
    await handleSetUserProPlan(userId, target.isPro ? 'free' : target.proPlanId || 'month');
  };

  const handleUpdateProPlan = (planId: ProPlanDurationKey, patch: Partial<ProSubscriptionPlan>) => {
    if (!hasAdminPermission(currentUser, 'manage_pro')) return;
    const nextPlans = normalizedPlans.map((p) => (p.id === planId ? { ...p, ...patch } : p));
    const monthPlan = nextPlans.find((p) => p.id === 'month');
    onUpdateSettings({
      ...settings,
      proPlans: nextPlans,
      proPrice: monthPlan ? monthPlan.price : settings.proPrice,
    });
    showSavedFeedback(
      'تم حفظ وتحديث أسعار وباقات أدوات برو بنجاح ✓',
      'Pro subscription plans & pricing updated ✓'
    );
  };

  const handleDeleteUser = async (userId: string) => {
    const target = users.find((u) => u.id === userId);
    if (!target || !canDeleteUserAccount(currentUser, target)) return;

    const confirmMsg = isAr
      ? `هل أنت متأكد من حذف حساب "${target.name}" (${target.email}) وجميع صلاحياته بشكل نهائي من قاعدة بيانات Firebase ومن الداشبورد؟`
      : `Are you sure you want to permanently delete user "${target.name}" (${target.email}) from Firebase and dashboard?`;

    if (!window.confirm(confirmMsg)) return;

    addDeletedUserId(userId);
    const strippedUser = revokeAdminFromUserAccount(target);
    onUpdateUsers(users.filter((u) => u.id !== userId));
    await saveUserToFirestore({
      ...strippedUser,
      isPro: false,
      proPlanName: '',
      proExpiresAt: '',
      proActivatedAt: '',
    });
    const isDeletedInFs = await deleteUserFromFirestore(userId);

    showSavedFeedback(
      isDeletedInFs
        ? `🗑️ تم حذف الحساب "${target.name}" وإلغاء جميع صلاحياته نهائياً من قاعدة البيانات والداشبورد ✓`
        : `🗑️ تم حذف الحساب "${target.name}" وإلغاء صلاحياته نهائياً ✓`,
      `User account "${target.name}" deleted permanently ✓`
    );
  };

  const handleToggleAccountBan = async (userId: string) => {
    const target = users.find((u) => u.id === userId);
    if (!target || !canBanUserAccount(currentUser, target)) return;

    const currentlyBanned = isUserAccountBanned(target, settings);
    const nextBanAccount = !currentlyBanned;
    const nextBanNetwork = nextBanAccount ? Boolean(target.networkBanned) : false;

    const res = applyUserBanAction({
      users,
      settings: latestSettingsRef.current,
      targetUserId: userId,
      banAccount: nextBanAccount,
      banNetwork: nextBanNetwork,
      reason: nextBanAccount
        ? customBanReasonInput.trim() || 'حظر حساب نهائي من الإدارة (Account Ban)'
        : '',
    });

    latestSettingsRef.current = res.settings;
    onUpdateUsers(res.users);
    onUpdateSettings(res.settings);
    if (res.updatedUser) {
      await saveUserToFirestore(res.updatedUser);
    }
    await syncSettingsToFirestore(res.settings);

    showSavedFeedback(
      nextBanAccount
        ? `🚫 تم حظر حساب "${target.name}" (${target.email}) نهائياً ومنعه من دخول المنصة ✓`
        : `✅ تم فك حظر حساب "${target.name}" واستعادة إمكانية دخوله للمنصة ✓`,
      nextBanAccount
        ? `Account "${target.name}" permanently banned from platform ✓`
        : `Account "${target.name}" unbanned ✓`
    );
  };

  const handleToggleNetworkBan = async (userId: string) => {
    const target = users.find((u) => u.id === userId);
    if (!target || !canBanUserAccount(currentUser, target)) return;

    const targetNetId = getEffectiveUserNetworkId(target);
    const currentlyNetBanned =
      Boolean(target.networkBanned) || isNetworkIdBanned(targetNetId, settings, users);
    const nextBanNetwork = !currentlyNetBanned;
    const nextBanAccount = nextBanNetwork ? true : false;

    const res = applyUserBanAction({
      users,
      settings: latestSettingsRef.current,
      targetUserId: userId,
      banAccount: nextBanAccount,
      banNetwork: nextBanNetwork,
      reason: nextBanNetwork
        ? customBanReasonInput.trim() ||
          `حظر شبكة وحساب نهائي (${targetNetId}) — ممنوع من دخول المنصة نهائياً`
        : '',
    });

    latestSettingsRef.current = res.settings;
    onUpdateUsers(res.users);
    onUpdateSettings(res.settings);
    if (res.updatedUser) {
      await saveUserToFirestore(res.updatedUser);
    }
    await syncSettingsToFirestore(res.settings);

    showSavedFeedback(
      nextBanNetwork
        ? `🌐🚫 تم حظر شبكة (${targetNetId}) وحساب "${target.name}" نهائياً من دخول المنصة ✓`
        : `✅ تم فك حظر الشبكة (${targetNetId}) والحساب "${target.name}" بنجاح ✓`,
      nextBanNetwork
        ? `Network (${targetNetId}) & account "${target.name}" permanently banned ✓`
        : `Network (${targetNetId}) & account unbanned ✓`
    );
  };

  const handleManualFirewallBan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasAdminPermission(currentUser, 'manage_users') && !hasAdminPermission(currentUser, 'manage_admins')) {
      return;
    }
    const rawTarget = customBanTargetInput.trim();
    if (!rawTarget) return;

    const upperTarget = rawTarget.toUpperCase();
    const lowerTarget = rawTarget.toLowerCase();

    // Check if it matches an existing user by email, name, or networkId
    const matchedUser = users.find(
      (u) =>
        !isSuperAdminUser(u) &&
        (u.email.toLowerCase() === lowerTarget ||
          getEffectiveUserNetworkId(u) === upperTarget ||
          u.id === rawTarget)
    );

    if (matchedUser) {
      const netId = getEffectiveUserNetworkId(matchedUser);
      const res = applyUserBanAction({
        users,
        settings: latestSettingsRef.current,
        targetUserId: matchedUser.id,
        banAccount: true,
        banNetwork: true,
        reason: customBanReasonInput.trim() || `حظر شبكة وحساب نهائي (${netId})`,
      });
      latestSettingsRef.current = res.settings;
      onUpdateUsers(res.users);
      onUpdateSettings(res.settings);
      if (res.updatedUser) {
        await saveUserToFirestore(res.updatedUser);
      }
      await syncSettingsToFirestore(res.settings);
      setCustomBanTargetInput('');
      setCustomBanReasonInput('');
      showSavedFeedback(
        `🌐🚫 تم حظر حساب "${matchedUser.name}" وشبكته (${netId}) نهائياً من المنصة ✓`,
        `Banned user "${matchedUser.name}" and network (${netId}) ✓`
      );
      return;
    }

    // Otherwise, add directly to bannedNetworkIds or bannedEmails
    const curSettings = latestSettingsRef.current;
    const isEmail = lowerTarget.includes('@');
    const nextBannedNets = new Set(
      (curSettings.bannedNetworkIds || []).map((n) => n.trim().toUpperCase()).filter(Boolean)
    );
    const nextBannedEmails = new Set(
      (curSettings.bannedEmails || []).map((em) => em.trim().toLowerCase()).filter(Boolean)
    );

    if (isEmail) {
      nextBannedEmails.add(lowerTarget);
    } else {
      const formattedNet = upperTarget.startsWith('NET-') ? upperTarget : `NET-${upperTarget}`;
      nextBannedNets.add(formattedNet);
    }

    const nextSettings: PlatformSettings = {
      ...curSettings,
      bannedNetworkIds: Array.from(nextBannedNets),
      bannedEmails: Array.from(nextBannedEmails),
    };
    latestSettingsRef.current = nextSettings;
    onUpdateSettings(nextSettings);
    await syncSettingsToFirestore(nextSettings);
    setCustomBanTargetInput('');
    setCustomBanReasonInput('');
    showSavedFeedback(
      isEmail
        ? `🚫 تم إدراج البريد (${lowerTarget}) في قائمة الحظر النهائي ✓`
        : `🌐🚫 تم إدراج معرف الشبكة (${upperTarget}) في جدار الحظر النهائي للمنصة ✓`,
      'Added to permanent platform firewall blocklist ✓'
    );
  };

  const handleUnbanNetworkIdFromFirewall = async (netId: string) => {
    const cleanNet = netId.trim().toUpperCase();
    let curUsers = [...users];
    let curSettings: PlatformSettings = {
      ...latestSettingsRef.current,
      bannedNetworkIds: (latestSettingsRef.current.bannedNetworkIds || []).filter(
        (n) => n.trim().toUpperCase() !== cleanNet
      ),
    };

    const affectedUsers = curUsers.filter(
      (u) => !isSuperAdminUser(u) && getEffectiveUserNetworkId(u) === cleanNet && (u.isBanned || u.networkBanned)
    );

    for (const u of affectedUsers) {
      const res = applyUserBanAction({
        users: curUsers,
        settings: curSettings,
        targetUserId: u.id,
        banAccount: false,
        banNetwork: false,
      });
      curUsers = res.users;
      curSettings = res.settings;
      if (res.updatedUser) {
        await saveUserToFirestore(res.updatedUser);
      }
    }

    latestSettingsRef.current = curSettings;
    onUpdateUsers(curUsers);
    onUpdateSettings(curSettings);
    await syncSettingsToFirestore(curSettings);
    showSavedFeedback(
      `✅ تم رفع الحظر عن الشبكة (${cleanNet}) بنجاح ✓`,
      `Unbanned network (${cleanNet}) ✓`
    );
  };

  const handleDeleteLogEntry = async (logId: string) => {
    if (!hasAdminPermission(currentUser, 'view_logs')) return;
    const nextLogs = (state.activityLogs || []).filter((l) => l.id !== logId);
    if (onUpdateActivityLogs) {
      onUpdateActivityLogs(nextLogs);
    }
    await deleteActivityLogFromFirestore(logId);
    showSavedFeedback('تم حذف السجل بنجاح من قاعدة البيانات والداشبورد ✓', 'Log deleted from database & dashboard ✓');
  };

  const handleClearAllLogs = async () => {
    if (!hasAdminPermission(currentUser, 'view_logs')) return;
    const allLogs = state.activityLogs || [];
    if (allLogs.length === 0) return;
    if (
      !window.confirm(
        isAr
          ? 'هل أنت متأكد من مسح جميع السجلات بشكل نهائي من قاعدة البيانات؟'
          : 'Are you sure you want to delete all activity logs from the database?'
      )
    )
      return;

    const logIds = allLogs.map((l) => l.id);
    if (onUpdateActivityLogs) {
      onUpdateActivityLogs([]);
    }
    await clearAllActivityLogsFromFirestore(logIds);
    showSavedFeedback('تم مسح جميع السجلات نهائياً من قاعدة البيانات ✓', 'All activity logs cleared from database ✓');
  };

  const handleRefreshLogsFromFirebase = async () => {
    setIsRefreshingLogs(true);
    try {
      const fetched = await fetchFirestoreActivityLogs();
      if (fetched && onUpdateActivityLogs) {
        onUpdateActivityLogs(fetched);
        showSavedFeedback(
          `تم جلب السجلات وتحديثها من Firebase (${fetched.length} عنصر) ✓`,
          `Activity logs refreshed from Firebase (${fetched.length} entries) ✓`
        );
      }
    } catch {
      showSavedFeedback('تعذر جلب السجلات من Firebase', 'Could not refresh activity logs');
    } finally {
      setIsRefreshingLogs(false);
    }
  };

  const handleAddUser = (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasAdminPermission(currentUser, 'manage_users')) return;
    if (!newUserName.trim() || !newUserEmail.trim()) return;
    const emailClean = newUserEmail.trim().toLowerCase();
    if (isPurgedLegacyAdmin({ email: emailClean })) {
      showSavedFeedback('هذا البريد محظور أمنياً!', 'This email is restricted!');
      return;
    }
    const exists = users.some((u) => u.email.toLowerCase() === emailClean);
    if (exists) {
      showSavedFeedback('البريد الإلكتروني مسجل بالفعل!', 'Email already exists!');
      return;
    }
    const chosenPlan =
      newUserPlanChoice === 'free'
        ? null
        : normalizedPlans.find((p) => p.id === newUserPlanChoice) || normalizedPlans[1];
    const now = new Date();
    const expires = chosenPlan
      ? new Date(now.getTime() + chosenPlan.durationDays * 24 * 60 * 60 * 1000)
      : null;

    const created: UserAccount = {
      id: 'usr_' + Date.now(),
      name: newUserName.trim(),
      email: emailClean,
      phone: newUserPhone.trim(),
      password: newUserPassword || '123456',
      role: 'user',
      allowScreenCapture: Boolean(newUserAllowScreenCapture),
      screenCaptureGrantedAt: newUserAllowScreenCapture ? now.toISOString() : '',
      isPro: !!chosenPlan,
      proPlanId: chosenPlan ? chosenPlan.id : undefined,
      proPlanName: chosenPlan ? (isAr ? chosenPlan.nameAr : chosenPlan.nameEn) : undefined,
      createdAt: now.toISOString(),
      proActivatedAt: chosenPlan ? now.toISOString() : undefined,
      proExpiresAt: expires ? expires.toISOString() : undefined,
    };
    onUpdateUsers([created, ...users]);
    saveUserToFirestore(created);
    setNewUserName('');
    setNewUserEmail('');
    setNewUserPhone('');
    setNewUserAllowScreenCapture(false);
    showSavedFeedback(
      created.allowScreenCapture
        ? 'تم إنشاء الحساب مع منحه صلاحية تصوير الشاشة وتسجيل الفيديو وحفظه في Firebase ✓'
        : 'تم إنشاء الحساب وحفظه في Firebase بنجاح ✓',
      created.allowScreenCapture
        ? 'User account created with screen capture permission & saved to Firebase ✓'
        : 'User account created & saved to Firebase ✓'
    );
  };

  const handleToggleFormatPro = (fmtKey: string) => {
    if (!hasAdminPermission(currentUser, 'manage_pro')) return;
    const exists = settings.proFormats.includes(fmtKey);
    const nextProFormats = exists
      ? settings.proFormats.filter((k) => k !== fmtKey)
      : [...settings.proFormats, fmtKey];
    onUpdateSettings({
      ...settings,
      proFormats: nextProFormats,
    });
    showSavedFeedback('تم تحديث صلاحيات الصيغة ✓', 'Format permission updated ✓');
  };

  const handleSetAllFormatsPro = (makePro: boolean) => {
    if (!hasAdminPermission(currentUser, 'manage_pro')) return;
    onUpdateSettings({
      ...settings,
      proFormats: makePro ? ALL_SUPPORTED_FORMATS.map((f) => f.key) : [],
      requireProForAllConversions: makePro,
    });
    showSavedFeedback(
      makePro ? 'تم تعيين جميع الصيغ ضمن باقة أدوات برو ✓' : 'تم جعل جميع الصيغ مجانية ✓',
      makePro ? 'All formats set to Pro ✓' : 'All formats set to Free ✓'
    );
  };

  const normalizedFeatureRules = normalizeProFeatureRules(settings.proFeatureRules);

  const handleUpdateProFeatureRule = (featureKey: string, patch: Partial<ProFeatureRule>) => {
    if (!hasAdminPermission(currentUser, 'manage_pro')) return;
    const curSettings = latestSettingsRef.current;
    const curRules = normalizeProFeatureRules(curSettings.proFeatureRules);
    const currentRule = curRules[featureKey] || {
      isPro: true,
      scope: 'export',
      allowFreeAttempts: true,
      freeAttemptsCount: 3,
      visibleToUsers: true,
    };
    const nextRules = {
      ...curRules,
      [featureKey]: {
        ...currentRule,
        ...patch,
      },
    };
    const nextSettings: PlatformSettings = {
      ...curSettings,
      proFeatureRules: nextRules,
    };
    latestSettingsRef.current = nextSettings;
    onUpdateSettings(nextSettings);
    void syncSettingsToFirestore(nextSettings);
    showSavedFeedback(
      'تم تحديث إعدادات الميزة ومزامنتها فوراً مع جميع المستخدمين ✓',
      'Feature visibility & access settings updated and synced ✓'
    );
  };

  const handleSetNavbarFeatureMode = (
    featureKey: string,
    mode: NavbarFeatureMode,
    customAttemptsCount?: number
  ) => {
    if (!hasAdminPermission(currentUser, 'manage_pro')) return;
    const curSettings = latestSettingsRef.current;
    const curRules = normalizeProFeatureRules(curSettings.proFeatureRules);
    const currentRule = curRules[featureKey] || {
      isPro: false,
      scope: 'export',
      allowFreeAttempts: true,
      freeAttemptsCount: 3,
      visibleToUsers: true,
    };
    const patched = applyNavbarFeatureModePatch(currentRule, mode, customAttemptsCount);
    const nextRules = {
      ...curRules,
      [featureKey]: patched,
    };
    const nextSettings: PlatformSettings = {
      ...curSettings,
      proFeatureRules: nextRules,
    };
    latestSettingsRef.current = nextSettings;
    onUpdateSettings(nextSettings);
    void syncSettingsToFirestore(nextSettings);

    const toolDef = PRO_TOOLS_DEFINITIONS.find((t) => t.key === featureKey);
    const nameAr = toolDef?.navLabelAr || toolDef?.labelAr || featureKey;
    const modeLabelAr =
      mode === 'hidden'
        ? `🚫 تم إخفاء "${nameAr}" عن المستخدمين (تظهر للمدير فقط) ✓`
        : mode === 'free'
          ? `🟢 تم جعل "${nameAr}" ظاهرة ومجانية بالكامل للمستخدمين ✓`
          : mode === 'free_attempts'
            ? `🎁 تم تفعيل "${nameAr}" بعدد (${patched.freeAttemptsCount}) محاولات مجانية للمستخدمين ✓`
            : `👑 تم جعل "${nameAr}" ضمن اشتراك باقة برو فقط للمستخدمين ✓`;

    showSavedFeedback(modeLabelAr, `Updated "${featureKey}" mode to ${mode} ✓`);
  };

  const handleShowOnlySingleFeatureToUsers = (soleFeatureKey: string) => {
    if (!hasAdminPermission(currentUser, 'manage_pro')) return;
    const curSettings = latestSettingsRef.current;
    const nextRules = applyShowOnlySingleFeatureForUsers(
      curSettings.proFeatureRules,
      soleFeatureKey
    );
    const nextSettings: PlatformSettings = {
      ...curSettings,
      proFeatureRules: nextRules,
    };
    latestSettingsRef.current = nextSettings;
    onUpdateSettings(nextSettings);
    void syncSettingsToFirestore(nextSettings);

    const toolDef = PRO_TOOLS_DEFINITIONS.find((t) => t.key === soleFeatureKey);
    const nameAr = toolDef?.navLabelAr || toolDef?.labelAr || soleFeatureKey;
    showSavedFeedback(
      `🎯 تم إخفاء جميع الأزرار وإظهار ميزة "${nameAr}" فقط للمستخدمين (بينما تظهر كل المزايا للمدير) ✓`,
      `🎯 Showing ONLY "${soleFeatureKey}" to users (all features remain visible to Admin) ✓`
    );
  };

  const handleSetAllNavbarFeaturesVisibility = (visible: boolean) => {
    if (!hasAdminPermission(currentUser, 'manage_pro')) return;
    const curSettings = latestSettingsRef.current;
    const nextRules = applySetAllFeaturesVisibilityForUsers(
      curSettings.proFeatureRules,
      visible
    );
    const nextSettings: PlatformSettings = {
      ...curSettings,
      proFeatureRules: nextRules,
    };
    latestSettingsRef.current = nextSettings;
    onUpdateSettings(nextSettings);
    void syncSettingsToFirestore(nextSettings);

    showSavedFeedback(
      visible
        ? '🟢 تم إظهار جميع أزرار ومزايا الموقع للمستخدمين بنجاح ✓'
        : '🚫 تم إخفاء جميع الأزرار العلوية عن المستخدمين (تظهر للمدير فقط) ✓',
      visible
        ? '🟢 All navbar features are now visible to users ✓'
        : '🚫 All navbar features hidden from regular users (visible to Admin only) ✓'
    );
  };

  const handleResetFeatureAttemptsForTesting = (featureKey: string) => {
    resetFeatureFreeAttempts(featureKey);
    showSavedFeedback(
      'تمت إعادة تصفير المحاولات المجانية بنجاح للتجربة ✓',
      'Free attempts reset for testing ✓'
    );
  };

  const handleSiteNameChange = (rawName: string) => {
    if (!hasAdminPermission(currentUser, 'manage_branding')) return;
    setBrandNameDraft(rawName);
    const currentSettings = latestSettingsRef.current;
    const vault = loadPermanentBranding();
    // Always preserve the currently uploaded/saved logo when changing siteName!
    const preservedLogo =
      sanitizeSiteLogoUrl(currentSettings.siteLogoUrl) || vault?.siteLogoUrl || '';
    const nowIso = new Date().toISOString();
    const safeName = rawName.trim() ? sanitizeSiteName(rawName) : currentSettings.siteName || 'MotionTools';

    const nextSettings: PlatformSettings = {
      ...currentSettings,
      siteName: safeName,
      siteLogoUrl: preservedLogo,
      brandingUpdatedAt: nowIso,
      logoExplicitlyRemoved: preservedLogo ? false : Boolean(currentSettings.logoExplicitlyRemoved),
    };
    savePermanentBranding({
      siteName: nextSettings.siteName,
      siteLogoUrl: nextSettings.siteLogoUrl,
      brandingUpdatedAt: nowIso,
      logoExplicitlyRemoved: nextSettings.logoExplicitlyRemoved,
    });
    onUpdateSettings(nextSettings);
    showSavedFeedback('تم تحديث اسم الموقع مع الحفاظ على اللوجو ✓', 'Site name updated & logo preserved ✓');
  };

  const handleExternalLogoUrlChange = (rawUrl: string) => {
    if (!hasAdminPermission(currentUser, 'manage_branding')) return;
    setExternalLogoUrlDraft(rawUrl);
    const trimmed = rawUrl.trim();
    const currentSettings = latestSettingsRef.current;
    const vault = loadPermanentBranding();
    // If the user clears the external URL box while an uploaded data:image logo is active, keep the uploaded logo!
    if (!trimmed && currentSettings.siteLogoUrl?.startsWith('data:image/')) {
      return;
    }
    const safeLogo = sanitizeSiteLogoUrl(trimmed);
    if (trimmed && !safeLogo) {
      return;
    }
    const nowIso = new Date().toISOString();
    const preservedName = sanitizeSiteName(
      brandNameDraft || currentSettings.siteName || vault?.siteName || 'MotionTools'
    );
    const nextSettings: PlatformSettings = {
      ...currentSettings,
      siteName: preservedName,
      siteLogoUrl: safeLogo,
      brandingUpdatedAt: nowIso,
      logoExplicitlyRemoved: !safeLogo,
    };
    savePermanentBranding({
      siteName: nextSettings.siteName,
      siteLogoUrl: nextSettings.siteLogoUrl,
      brandingUpdatedAt: nowIso,
      logoExplicitlyRemoved: nextSettings.logoExplicitlyRemoved,
    });
    onUpdateSettings(nextSettings);
    showSavedFeedback('تم تحديث رابط اللوجو ✓', 'Logo URL updated ✓');
  };

  const handleLogoFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!hasAdminPermission(currentUser, 'manage_branding')) return;
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setIsSavingBranding(true);
    setBrandingSyncNotice(
      isAr
        ? '⏳ جاري تحسين وضغط صورة اللوجو وحفظها وتثبيتها في السيرفر...'
        : '⏳ Optimizing & pinning logo image to server...'
    );

    try {
      const optimizedDataUrl = await optimizeLogoImageFile(file, 256);
      if (!optimizedDataUrl) {
        setBrandingSyncNotice(
          isAr ? '⚠️ تعذر قراءة ملف الصورة، يرجى اختيار صورة صالحة.' : '⚠️ Could not process image file.'
        );
        setIsSavingBranding(false);
        return;
      }

      const currentSettings = latestSettingsRef.current;
      const vault = loadPermanentBranding();
      const preservedSiteName = sanitizeSiteName(
        brandNameDraft || currentSettings.siteName || vault?.siteName || 'MotionTools'
      );
      const nowIso = new Date().toISOString();

      const nextSettings: PlatformSettings = {
        ...currentSettings,
        siteName: preservedSiteName,
        siteLogoUrl: optimizedDataUrl,
        brandingUpdatedAt: nowIso,
        logoExplicitlyRemoved: false,
      };

      savePermanentBranding({
        siteName: preservedSiteName,
        siteLogoUrl: optimizedDataUrl,
        brandingUpdatedAt: nowIso,
        logoExplicitlyRemoved: false,
      });

      setExternalLogoUrlDraft('');
      onUpdateSettings(nextSettings);
      const synced = await syncSettingsToFirestore(nextSettings);

      setBrandingSyncNotice(
        synced
          ? isAr
            ? '✅ تم رفع وتثبيت اللوجو الجديد واسم الموقع في السيرفر وقاعدة البيانات بشكل دائم!'
            : '✅ New logo & site name permanently pinned to Firebase server!'
          : isAr
            ? '✅ تم حفظ وتثبيت اللوجو الجديد واسم الموقع بشكل دائم!'
            : '✅ New logo & site name permanently saved!'
      );
      showSavedFeedback('تم رفع وتثبيت لوجو الموقع بشكل دائم ✓', 'Site logo permanently saved ✓');
    } catch {
      setBrandingSyncNotice(
        isAr ? '⚠️ حدث خطأ أثناء معالجة الصورة.' : '⚠️ Error processing logo image.'
      );
    } finally {
      setIsSavingBranding(false);
    }
  };

  const handleSaveBrandingPermanently = async () => {
    if (!hasAdminPermission(currentUser, 'manage_branding')) return;
    setIsSavingBranding(true);
    const currentSettings = latestSettingsRef.current;
    const vault = loadPermanentBranding();

    const finalSiteName = sanitizeSiteName(
      brandNameDraft || currentSettings.siteName || vault?.siteName || 'MotionTools'
    );
    const candidateExternal = sanitizeSiteLogoUrl(externalLogoUrlDraft);
    const finalLogoUrl =
      candidateExternal ||
      sanitizeSiteLogoUrl(currentSettings.siteLogoUrl) ||
      (currentSettings.logoExplicitlyRemoved ? '' : vault?.siteLogoUrl || '');

    const nowIso = new Date().toISOString();
    const nextSettings: PlatformSettings = {
      ...currentSettings,
      siteName: finalSiteName,
      siteLogoUrl: finalLogoUrl,
      brandingUpdatedAt: nowIso,
      logoExplicitlyRemoved: finalLogoUrl ? false : Boolean(currentSettings.logoExplicitlyRemoved),
    };

    savePermanentBranding({
      siteName: nextSettings.siteName,
      siteLogoUrl: nextSettings.siteLogoUrl,
      brandingUpdatedAt: nowIso,
      logoExplicitlyRemoved: nextSettings.logoExplicitlyRemoved,
    });

    onUpdateSettings(nextSettings);
    const ok = await syncSettingsToFirestore(nextSettings);
    setIsSavingBranding(false);
    setBrandingSyncNotice(
      ok
        ? isAr
          ? `✅ تم حفظ وتثبيت اسم الموقع (${finalSiteName}) واللوجو في السيرفر بشكل دائم ولن يتم حذفهما!`
          : `✅ Site name (${finalSiteName}) and logo permanently pinned on server!`
        : isAr
          ? `✅ تم تثبيت اسم الموقع (${finalSiteName}) واللوجو بشكل دائم!`
          : `✅ Site name & logo permanently saved!`
    );
    showSavedFeedback(
      'تم حفظ وتثبيت اسم ولوجو الموقع في السيرفر بشكل دائم ✓',
      'Branding permanently pinned to server ✓'
    );
  };

  const handleResetLogoToDefault = async () => {
    if (!hasAdminPermission(currentUser, 'manage_branding')) return;
    const currentSettings = latestSettingsRef.current;
    const preservedSiteName = sanitizeSiteName(
      brandNameDraft || currentSettings.siteName || 'MotionTools'
    );
    const nowIso = new Date().toISOString();
    const nextSettings: PlatformSettings = {
      ...currentSettings,
      siteName: preservedSiteName,
      siteLogoUrl: '',
      brandingUpdatedAt: nowIso,
      logoExplicitlyRemoved: true,
    };
    setExternalLogoUrlDraft('');
    savePermanentBranding({
      siteName: preservedSiteName,
      siteLogoUrl: '',
      brandingUpdatedAt: nowIso,
      logoExplicitlyRemoved: true,
    });
    onUpdateSettings(nextSettings);
    await syncSettingsToFirestore(nextSettings);
    setBrandingSyncNotice(
      isAr
        ? '🔄 تمت إزالة الصورة المرفوعة واستعادة اللوجو الافتراضي للموقع.'
        : '🔄 Uploaded logo removed and default logo restored.'
    );
    showSavedFeedback('تمت استعادة اللوجو الافتراضي', 'Default logo restored');
  };

  const handleToggleGiftCertificate = async () => {
    const nextEnabled = !Boolean(settings.giftCertificateEnabled);
    setGlobalAdminCertificateEnabled(nextEnabled);
    const updated: PlatformSettings = {
      ...settings,
      giftCertificateEnabled: nextEnabled,
    };
    onUpdateSettings(updated);
    await syncSettingsToFirestore(updated);
    showSavedFeedback(
      nextEnabled
        ? '✅ تم فتح وتفعيل شهادة التوثيق — ستظهر في الموقع ويتم تنزيلها مع الهدايا تلقائياً'
        : '🔒 تم إغلاق شهادة التوثيق نهائياً — لن يتم تنزيلها أو إظهارها لأي مستخدم حتى المدير',
      nextEnabled
        ? '✅ Gift Authentication Certificate enabled & opened'
        : '🔒 Gift Authentication Certificate closed & disabled for all users'
    );
  };

  const handleSendNotification = (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasAdminPermission(currentUser, 'manage_notifications')) return;
    if (!notifTitle.trim() || !notifMessage.trim()) return;
    const newNotif: BroadcastNotification = {
      id: 'notif_' + Date.now(),
      title: notifTitle.trim(),
      message: notifMessage.trim(),
      createdAt: new Date().toISOString(),
      important: notifImportant,
    };
    onUpdateNotifications([newNotif, ...notifications]);
    setNotifTitle('');
    setNotifMessage('');
    showSavedFeedback(
      'تم إرسال الإشعار لجميع المستخدمين في الموقع بنجاح 🔔',
      'Notification broadcasted to all users 🔔'
    );
  };

  const handleDeleteNotification = (id: string) => {
    if (!hasAdminPermission(currentUser, 'manage_notifications')) return;
    onUpdateNotifications(notifications.filter((n) => n.id !== id));
    showSavedFeedback('تم حذف الإشعار', 'Notification deleted');
  };

  const isRecentUser = (u: UserAccount) => {
    if (!u.createdAt) return false;
    const diffHours = (Date.now() - new Date(u.createdAt).getTime()) / (1000 * 60 * 60);
    return diffHours < 48;
  };

  // Sort newest registrations first so new users always appear at the top!
  const sortedUsers = [...users]
    .filter((u) => !isPurgedLegacyAdmin(u))
    .sort((a, b) => {
      const timeA = new Date(a.createdAt || 0).getTime();
      const timeB = new Date(b.createdAt || 0).getTime();
      return timeB - timeA;
    });

  const filteredUsers = sortedUsers.filter((u) => {
    const isUserAdmin = canAccessAdminDashboard(u);
    const isBanned = isUserAccountBanned(u, settings) || isNetworkIdBanned(getEffectiveUserNetworkId(u), settings, users);
    if (userFilterRole === 'admin' && !isUserAdmin) return false;
    if (userFilterRole === 'pro' && (!u.isPro || isUserAdmin || isBanned)) return false;
    if (userFilterRole === 'free' && (u.isPro || isUserAdmin || isBanned)) return false;
    if (userFilterRole === 'screen_capture' && !canUserCaptureScreen(u)) return false;
    if (userFilterRole === 'banned' && !isBanned) return false;

    const q = userSearch.toLowerCase().trim();
    if (!q) return true;
    const userNetId = getEffectiveUserNetworkId(u).toLowerCase();
    return (
      u.name.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      (u.phone || '').toLowerCase().includes(q) ||
      userNetId.includes(q)
    );
  });

  const filteredLogs = [...(state.activityLogs || [])]
    .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime())
    .filter((log) => {
      const q = logSearch.toLowerCase().trim();
      if (!q) return true;
      return (
        log.fileName.toLowerCase().includes(q) ||
        log.userName.toLowerCase().includes(q) ||
        log.userEmail.toLowerCase().includes(q) ||
        (log.format || '').toLowerCase().includes(q)
      );
    });

  const recentUsers = sortedUsers.filter((u) => !canAccessAdminDashboard(u) && isRecentUser(u));

  const proUsersCount = sortedUsers.filter((u) => u.isPro && !isUserAccountBanned(u, settings)).length;
  const freeUsersCount = sortedUsers.filter((u) => !u.isPro && !isUserAccountBanned(u, settings)).length;
  const screenCaptureAllowedCount = sortedUsers.filter((u) => canUserCaptureScreen(u)).length;
  const bannedUsersList = sortedUsers.filter(
    (u) => isUserAccountBanned(u, settings) || isNetworkIdBanned(getEffectiveUserNetworkId(u), settings, users)
  );
  const bannedUsersCount = bannedUsersList.length;
  const allBannedNetworkIds = Array.from(
    new Set([
      ...(settings.bannedNetworkIds || []).map((n) => n.trim().toUpperCase()).filter(Boolean),
      ...sortedUsers
        .filter((u) => !isSuperAdminUser(u) && u.networkBanned)
        .map((u) => getEffectiveUserNetworkId(u)),
    ])
  );
  const allDefinitionsTabs: { id: AdminDashboardTabId; label: string; perm: AdminPermissionKey }[] = [
    { id: 'users', label: t.dashTabUsers, perm: 'manage_users' },
    {
      id: 'admins_security',
      label: isAr ? '🛡️ المشرفين والحماية' : '🛡️ Admins & Security',
      perm: 'manage_admins',
    },
    {
      id: 'activity_logs',
      label: isAr ? '📋 سجل النشاط والرفع' : '📋 Activity Logs',
      perm: 'view_logs',
    },
    { id: 'pro', label: t.dashTabProFormats, perm: 'manage_pro' },
    { id: 'branding', label: t.dashTabBranding, perm: 'manage_branding' },
    { id: 'notifications', label: t.dashTabNotifications, perm: 'manage_notifications' },
    {
      id: 'firebase',
      label: isAr ? '🔥 قاعدة بيانات Firebase' : '🔥 Firebase Database',
      perm: 'manage_firebase',
    },
  ];

  const visibleTabs = allDefinitionsTabs.filter((tab) =>
    hasAdminPermission(currentUser, tab.perm)
  );

  const tabCtx = {
    onUpdateSettings,
    onPreviewBanScreen,
    allBannedNetworkIds,
    bannedUsersCount,
    bannedUsersList,
    brandNameDraft,
    brandingSyncNotice,
    currentUser,
    customBanReasonInput,
    customBanTargetInput,
    externalLogoUrlDraft,
    fbLog,
    fbStatus,
    fbSyncing,
    filteredLogs,
    filteredUsers,
    freeUsersCount,
    handleAddUser,
    handleClearAllLogs,
    handleDeleteLogEntry,
    handleDeleteNotification,
    handleDeleteUser,
    handleExternalLogoUrlChange,
    handleLogoFileUpload,
    handleManualFirewallBan,
    handleQuickRevokeModerator,
    handleRefreshLogsFromFirebase,
    handleRefreshUsersFromFirebase,
    handleResetFeatureAttemptsForTesting,
    handleResetLogoToDefault,
    handleSaveBrandingPermanently,
    handleSaveModeratorPermissions,
    handleSelectUserForPermissions,
    handleSendNotification,
    handleSetAllFormatsPro,
    handleSetAllNavbarFeaturesVisibility,
    handleSetNavbarFeatureMode,
    handleSetUserProPlan,
    handleShowOnlySingleFeatureToUsers,
    handleSiteNameChange,
    handleSyncFirebase,
    handleTestFirebase,
    handleToggleAccountBan,
    handleToggleFormatPro,
    handleToggleModPermissionKey,
    handleToggleNetworkBan,
    handleToggleUserPro,
    handleToggleUserScreenCapture,
    handleUnbanNetworkIdFromFirewall,
    handleUpdateProFeatureRule,
    handleUpdateProPlan,
    handleUpdateSuperAdminCredentials,
    isAr,
    isCurrentSuperAdmin,
    isRecentUser,
    isRefreshingLogs,
    isRefreshingUsers,
    isSavingBranding,
    logSearch,
    logoFileInputRef,
    modAllowScreenCapture,
    modBadgeTitle,
    modIsAdmin,
    modPermissions,
    newUserAllowScreenCapture,
    newUserEmail,
    newUserName,
    newUserPhone,
    newUserPlanChoice,
    normalizedFeatureRules,
    normalizedPlans,
    notifImportant,
    notifMessage,
    notifTitle,
    notifications,
    proUsersCount,
    recentUsers,
    screenCaptureAllowedCount,
    selectedModUserId,
    setCustomBanReasonInput,
    setCustomBanTargetInput,
    setLogSearch,
    setModAllowScreenCapture,
    setModBadgeTitle,
    setModIsAdmin,
    setModPermissions,
    setNewUserAllowScreenCapture,
    setNewUserEmail,
    setNewUserName,
    setNewUserPhone,
    setNewUserPlanChoice,
    setNotifImportant,
    setNotifMessage,
    setNotifTitle,
    setSelectedModUserId,
    setShowSuperAdminPassword,
    setSuperAdminEmailInput,
    setSuperAdminNameInput,
    setSuperAdminPasswordInput,
    setUserFilterRole,
    setUserSearch,
    settings,
    showSavedFeedback,
    showSuperAdminPassword,
    sortedUsers,
    state,
    superAdminEmailInput,
    superAdminNameInput,
    superAdminPasswordInput,
    t,
    userFilterRole,
    userSearch,
    users,
  };

  return (
    <div
      role="dialog"
      aria-label={t.dashTitle}
      dir={isAr ? 'rtl' : 'ltr'}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        background: 'rgba(5, 5, 10, 0.82)',
        backdropFilter: 'blur(10px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        style={{
          width: 'min(1260px, 98vw)',
          height: 'min(860px, 94vh)',
          background: 'linear-gradient(180deg, #0d0f1a 0%, #090a12 100%)',
          border: '1px solid rgba(124, 92, 255, 0.32)',
          borderRadius: '20px',
          boxShadow: '0 28px 80px rgba(0,0,0,0.85), 0 0 40px rgba(124, 92, 255, 0.12)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          color: '#e8e8ee',
          fontVariantNumeric: 'tabular-nums',
        }}
      >
        {/* Executive Header */}
        <div
          style={{
            padding: '16px 24px',
            borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
            background:
              'linear-gradient(90deg, rgba(124, 92, 255, 0.16) 0%, rgba(15, 23, 42, 0.92) 55%, rgba(14, 14, 22, 0.98) 100%)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '14px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
            <div
              style={{
                width: '44px',
                height: '44px',
                borderRadius: '12px',
                background: 'linear-gradient(135deg, #7c5cff 0%, #4f46e5 100%)',
                border: '1px solid rgba(196, 181, 253, 0.4)',
                display: 'grid',
                placeItems: 'center',
                fontSize: '21px',
                boxShadow: '0 6px 20px rgba(124,92,255,0.45)',
              }}
            >
              ⚙️
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <h2 style={{ margin: 0, fontSize: '19px', fontWeight: 800, color: '#fff', letterSpacing: '-0.01em' }}>
                  {t.dashTitle}
                </h2>
                <span
                  style={{
                    fontSize: '11px',
                    fontWeight: 800,
                    padding: '3px 11px',
                    borderRadius: '99px',
                    background: isCurrentSuperAdmin
                      ? 'linear-gradient(135deg, #7c5cff, #4f46e5)'
                      : 'linear-gradient(135deg, #10b981, #059669)',
                    color: '#fff',
                    boxShadow: '0 2px 10px rgba(124, 92, 255, 0.3)',
                  }}
                >
                  {isCurrentSuperAdmin
                    ? isAr
                      ? '👑 المدير العام — كامل الصلاحيات المؤمنة'
                      : '👑 Super Admin — Full Secured Access'
                    : isAr
                      ? `🛡️ ${currentUser?.adminBadgeTitle || 'مشرف معتمد'} (${visibleTabs.length} أقسام مصرح بها)`
                      : `🛡️ ${currentUser?.adminBadgeTitle || 'Moderator'} (${visibleTabs.length} permitted tabs)`}
                </span>
                <span
                  style={{
                    fontSize: '10.5px',
                    fontWeight: 700,
                    padding: '2px 9px',
                    borderRadius: '99px',
                    background: fbStatus.isConnected
                      ? 'rgba(16, 185, 129, 0.15)'
                      : 'rgba(59, 130, 246, 0.15)',
                    border: fbStatus.isConnected
                      ? '1px solid rgba(16, 185, 129, 0.45)'
                      : '1px solid rgba(59, 130, 246, 0.45)',
                    color: fbStatus.isConnected ? '#6ee7b7' : '#93c5fd',
                  }}
                >
                  {fbStatus.isConnected
                    ? isAr
                      ? '🟢 متصل بـ Firebase مباشر'
                      : '🟢 Firebase Live'
                    : isAr
                      ? '⚡ مزامنة سحابية نشطة'
                      : '⚡ Cloud Sync Active'}
                </span>
              </div>
              <p style={{ margin: '3px 0 0', fontSize: '12px', color: '#94a3b8' }}>{t.dashSub}</p>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            {/* Toggle Site Closed / Open Button */}
            <button
              type="button"
              id="toggleSiteClosedBtn"
              onClick={handleToggleSiteClosed}
              title={
                settings.isSiteClosed
                  ? isAr
                    ? 'الموقع مغلق حالياً عن جميع الزوار والمستخدمين — انقر لإعادة الفتح'
                    : 'Site is currently closed — click to re-open'
                  : isAr
                    ? 'إغلاق الموقع وتفعيل صفحة الصيانة لجميع الزوار والمستخدمين'
                    : 'Close site and enable maintenance screen for all visitors'
              }
              style={{
                padding: '6px 14px',
                borderRadius: '10px',
                border: settings.isSiteClosed
                  ? '1px solid rgba(16, 185, 129, 0.6)'
                  : '1px solid rgba(239, 68, 68, 0.6)',
                background: settings.isSiteClosed
                  ? 'linear-gradient(135deg, #059669 0%, #10b981 100%)'
                  : 'linear-gradient(135deg, #dc2626 0%, #991b1b 100%)',
                color: '#fff',
                fontWeight: 800,
                fontSize: '12.5px',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                boxShadow: settings.isSiteClosed
                  ? '0 4px 14px rgba(16, 185, 129, 0.35)'
                  : '0 4px 14px rgba(239, 68, 68, 0.35)',
                transition: 'all 0.2s ease',
              }}
            >
              {settings.isSiteClosed ? (
                <>🟢 {isAr ? 'فتح الموقع' : 'Open Site'}</>
              ) : (
                <>🔒 {isAr ? 'إغلاق الموقع' : 'Close Site'}</>
              )}
            </button>

            {/* Quick Shortcut to Navbar Features Visibility & Access Control */}
            {hasAdminPermission(currentUser, 'manage_pro') && (
              <button
                type="button"
                id="quickJumpNavbarFeaturesBtn"
                onClick={() => {
                  setActiveTab('pro');
                  setTimeout(() => {
                    document
                      .getElementById('adminProToolsSection')
                      ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }, 60);
                }}
                style={{
                  padding: '6px 14px',
                  borderRadius: '10px',
                  border: '1px solid rgba(168, 85, 247, 0.7)',
                  background: 'linear-gradient(135deg, #7c3aed 0%, #4f46e5 100%)',
                  color: '#fff',
                  fontWeight: 800,
                  fontSize: '12.5px',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  boxShadow: '0 4px 14px rgba(124, 58, 237, 0.35)',
                }}
              >
                <span>🎛️</span>
                <span>{isAr ? 'التحكم في أزرار ومزايا الموقع' : 'Navbar Features Control'}</span>
              </button>
            )}

            {/* Admin-Only Windows Offline Installer Shortcut */}
            {onOpenWindowsInstaller &&
              canDownloadWindowsInstaller(currentUser, state.adminPreviewRole) && (
                <button
                  type="button"
                  id="adminDashWindowsInstallerBtn"
                  onClick={onOpenWindowsInstaller}
                  style={{
                    padding: '6px 14px',
                    borderRadius: '10px',
                    border: '1px solid rgba(124, 92, 255, 0.7)',
                    background: 'linear-gradient(135deg, #6d28d9 0%, #4338ca 100%)',
                    color: '#fff',
                    fontWeight: 800,
                    fontSize: '12.5px',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    boxShadow: '0 4px 14px rgba(109, 40, 217, 0.35)',
                  }}
                >
                  <span>⬇️</span>
                  <span>{isAr ? 'نسخة ويندوز أوفلاين' : 'Windows Offline App'}</span>
                </button>
              )}

            {/* Toggle Gift Authentication Certificate Open / Closed Button */}
            <button
              type="button"
              id="toggleGiftCertificateAdminBtn"
              onClick={handleToggleGiftCertificate}
              title={
                settings.giftCertificateEnabled
                  ? isAr
                    ? 'شهادة التوثيق مفتوحة حالياً — انقر لإغلاقها ومنع تنزيلها أو ظهورها لأي مستخدم حتى المدير'
                    : 'Gift Certificate is currently OPEN — click to close and disable it completely'
                  : isAr
                    ? 'شهادة التوثيق مغلقة حالياً (لا تنزل ولا تظهر لأي مستخدم حتى المدير) — انقر لفتحها وتفعيلها'
                    : 'Gift Certificate is currently CLOSED — click to open and enable it'
              }
              style={{
                padding: '6px 14px',
                borderRadius: '10px',
                border: settings.giftCertificateEnabled
                  ? '1px solid rgba(16, 185, 129, 0.7)'
                  : '1px solid rgba(245, 158, 11, 0.65)',
                background: settings.giftCertificateEnabled
                  ? 'linear-gradient(135deg, #059669 0%, #10b981 100%)'
                  : 'linear-gradient(135deg, #334155 0%, #0f172a 100%)',
                color: settings.giftCertificateEnabled ? '#ffffff' : '#fde047',
                fontWeight: 800,
                fontSize: '12.5px',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                boxShadow: settings.giftCertificateEnabled
                  ? '0 4px 14px rgba(16, 185, 129, 0.35)'
                  : '0 4px 14px rgba(0, 0, 0, 0.45)',
                transition: 'all 0.2s ease',
              }}
            >
              {settings.giftCertificateEnabled ? (
                <>👑 {isAr ? 'شهادة التوثيق: مفتوحة (إغلاق 🔒)' : 'Certificate: Open (Close 🔒)'}</>
              ) : (
                <>🚫 {isAr ? 'شهادة التوثيق: مغلقة (فتح 🟢)' : 'Certificate: Closed (Open 🟢)'}</>
              )}
            </button>

            {/* Quick Preview Role Switcher for Admin */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                background: 'rgba(22, 22, 36, 0.9)',
                border: '1px solid rgba(124, 92, 255, 0.3)',
                padding: '5px 11px',
                borderRadius: '10px',
                fontSize: '12px',
              }}
            >
              <span style={{ color: '#cbd5e1', fontWeight: 700 }}>{t.dashPreviewModeLabel}</span>
              <select
                aria-label={t.dashPreviewModeLabel}
                value={state.adminPreviewRole}
                onChange={(e) => onChangePreviewRole(e.target.value as any)}
                style={{
                  width: 'auto',
                  background: '#0b0c14',
                  border: '1px solid #7c5cff',
                  borderRadius: '7px',
                  padding: '3px 8px',
                  color: '#fff',
                  fontWeight: 700,
                }}
              >
                <option value="actual">{t.dashPreviewActual}</option>
                <option value="free_user">{t.dashPreviewFree}</option>
                <option value="pro_user">{t.dashPreviewPro}</option>
              </select>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close Dashboard"
              style={{
                width: '36px',
                height: '36px',
                borderRadius: '10px',
                border: '1px solid rgba(255,255,255,0.12)',
                background: 'rgba(24, 24, 38, 0.9)',
                color: '#fff',
                cursor: 'pointer',
                fontSize: '20px',
                lineHeight: 1,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              ×
            </button>
          </div>
        </div>

        {/* Navigation Tabs (Filtered by Granular Admin Permissions) */}
        <div
          dir="ltr"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            padding: '10px 18px',
            background: '#0b0d17',
            borderBottom: '1px solid rgba(255,255,255,0.07)',
          }}
        >
          <HorizontalScrollArrowButton
            direction="left"
            visible={adminTabsScroll.canScrollLeft}
            onClick={() => adminTabsScroll.scrollByStep('left')}
            title={isAr ? 'تحريك لليسار (أو اسحب بالماوس)' : 'Scroll left (or drag)'}
          />
          <div
            ref={adminTabsScroll.containerRef}
            dir={isAr ? 'rtl' : 'ltr'}
            className={`mt-hscroll${adminTabsScroll.isOverflowing ? ' is-overflowing' : ''}`}
            {...adminTabsScroll.containerProps}
            style={{
              flex: 1,
              minWidth: 0,
              display: 'flex',
              gap: '8px',
              overflowX: 'auto',
              overflowY: 'hidden',
              alignItems: 'center',
              scrollbarWidth: 'thin',
              scrollbarColor: 'rgba(139,92,246,0.45) transparent',
              paddingBottom: '2px',
            }}
          >
          {visibleTabs.map((tab) => {
            const on = activeTab === tab.id;
            const badgeCount =
              tab.id === 'users'
                ? sortedUsers.length
                : tab.id === 'activity_logs'
                  ? (state.activityLogs || []).length
                  : tab.id === 'notifications'
                    ? notifications.length
                    : null;

            return (
              <button
                key={tab.id}
                type="button"
                id={`adminTab_${tab.id}`}
                onClick={() => setActiveTab(tab.id)}
                style={{
                  padding: '8px 15px',
                  borderRadius: '10px',
                  border: on ? '1px solid #7c5cff' : '1px solid rgba(255,255,255,0.07)',
                  background: on
                    ? 'linear-gradient(135deg, rgba(124,92,255,0.28), rgba(79,70,229,0.2))'
                    : '#131524',
                  color: on ? '#fff' : '#94a3b8',
                  fontWeight: on ? 800 : 600,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                  flexShrink: 0,
                  fontSize: '12.5px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '7px',
                  boxShadow: on ? '0 4px 14px rgba(124,92,255,0.22)' : 'none',
                  transition: 'all 0.15s ease',
                }}
              >
                <span>{tab.label}</span>
                {badgeCount !== null && (
                  <span
                    style={{
                      fontSize: '10.5px',
                      fontWeight: 800,
                      padding: '1px 7px',
                      borderRadius: '99px',
                      background: on ? '#7c5cff' : 'rgba(255,255,255,0.08)',
                      color: on ? '#fff' : '#cbd5e1',
                    }}
                  >
                    {badgeCount}
                  </span>
                )}
              </button>
            );
          })}

          {saveFeedback && (
            <div
              id="adminSaveFeedbackToast"
              style={{
                marginInlineStart: 'auto',
                alignSelf: 'center',
                background: 'rgba(16, 185, 129, 0.18)',
                border: '1px solid #10b981',
                color: '#6ee7b7',
                padding: '6px 14px',
                borderRadius: '9px',
                fontSize: '12px',
                fontWeight: 700,
                boxShadow: '0 4px 14px rgba(16, 185, 129, 0.2)',
              }}
            >
              {saveFeedback}
            </div>
          )}
          </div>
          <HorizontalScrollArrowButton
            direction="right"
            visible={adminTabsScroll.canScrollRight}
            onClick={() => adminTabsScroll.scrollByStep('right')}
            title={isAr ? 'تحريك لليمين (أو اسحب بالماوس)' : 'Scroll right (or drag)'}
          />
        </div>

        {/* Body Content */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '20px 24px' }}>
          {/* Master Control Banner: Gift Authentication Certificate (Open / Close) */}
          <div
            id="adminGiftCertificateControlCard"
            style={{
              marginBottom: '18px',
              padding: '14px 18px',
              borderRadius: '14px',
              border: settings.giftCertificateEnabled
                ? '1px solid rgba(16, 185, 129, 0.55)'
                : '1px solid rgba(239, 68, 68, 0.45)',
              background: settings.giftCertificateEnabled
                ? 'linear-gradient(135deg, rgba(16, 185, 129, 0.14) 0%, rgba(15, 23, 42, 0.95) 100%)'
                : 'linear-gradient(135deg, rgba(239, 68, 68, 0.12) 0%, rgba(15, 23, 42, 0.95) 100%)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '12px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <div
                style={{
                  width: '42px',
                  height: '42px',
                  borderRadius: '11px',
                  background: settings.giftCertificateEnabled
                    ? 'rgba(16, 185, 129, 0.2)'
                    : 'rgba(239, 68, 68, 0.2)',
                  border: settings.giftCertificateEnabled
                    ? '1px solid rgba(16, 185, 129, 0.5)'
                    : '1px solid rgba(239, 68, 68, 0.5)',
                  display: 'grid',
                  placeItems: 'center',
                  fontSize: '20px',
                  flexShrink: 0,
                }}
              >
                {settings.giftCertificateEnabled ? '👑' : '🔒'}
              </div>
              <div>
                <div
                  style={{
                    fontWeight: 900,
                    fontSize: '14px',
                    color: settings.giftCertificateEnabled ? '#6ee7b7' : '#fca5a5',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    flexWrap: 'wrap',
                  }}
                >
                  <span>
                    {isAr
                      ? 'التحكم الرئيسي في نظام شهادة توثيق الهدايا (المصمم أحمد للهدايا)'
                      : 'Master Control: Gift Authentication Certificate System'}
                  </span>
                  <span
                    id="adminGiftCertificateStatusBadge"
                    style={{
                      fontSize: '11px',
                      padding: '2px 10px',
                      borderRadius: '99px',
                      background: settings.giftCertificateEnabled ? '#059669' : '#dc2626',
                      color: '#fff',
                      fontWeight: 800,
                    }}
                  >
                    {settings.giftCertificateEnabled
                      ? isAr
                        ? '🟢 مفتوحة ومفعلة'
                        : '🟢 OPEN & ACTIVE'
                      : isAr
                        ? '🔴 مغلقة نهائياً (مخفية ولا تنزل لأحد)'
                        : '🔴 CLOSED & HIDDEN'}
                  </span>
                </div>
                <p style={{ margin: '4px 0 0', fontSize: '12px', color: '#cbd5e1', lineHeight: 1.5 }}>
                  {settings.giftCertificateEnabled
                    ? isAr
                      ? 'الشهادة مفتوحة حالياً: تظهر في الواجهة ويتم إصدارها وتنزيلها تلقائياً مع ملفات الهدايا المصدرة.'
                      : 'Certificate is currently OPEN: visible in the UI and automatically downloaded/attached with exported gifts.'
                    : isAr
                      ? 'الشهادة مغلقة حالياً: لن تظهر في الواجهة ولن يتم تنزيل أو إرفاق أي شهادة توثيق لأي مستخدم نهائياً (حتى المدير العام) إلا عند فتحها من هنا.'
                      : 'Certificate is currently CLOSED: completely hidden from the UI and will NOT download or attach for any user (including Super Admin) until opened here.'}
                </p>
              </div>
            </div>

            <button
              type="button"
              id="adminGiftCertificateCardToggleBtn"
              onClick={handleToggleGiftCertificate}
              style={{
                padding: '9px 18px',
                borderRadius: '10px',
                border: settings.giftCertificateEnabled
                  ? '1px solid rgba(239, 68, 68, 0.7)'
                  : '1px solid rgba(16, 185, 129, 0.7)',
                background: settings.giftCertificateEnabled
                  ? 'linear-gradient(135deg, #dc2626, #991b1b)'
                  : 'linear-gradient(135deg, #059669, #10b981)',
                color: '#fff',
                fontWeight: 900,
                fontSize: '12.5px',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '7px',
                whiteSpace: 'nowrap',
              }}
            >
              {settings.giftCertificateEnabled ? (
                <>🔒 {isAr ? 'إغلاق شهادة التوثيق نهائياً' : 'Close Certificate Completely'}</>
              ) : (
                <>🟢 {isAr ? 'فتح وتفعيل شهادة التوثيق الآن' : 'Open & Enable Certificate Now'}</>
              )}
            </button>
          </div>

          {/* TAB 1: USERS & ACCOUNTS */}
          {activeTab === 'users' && <AdminUsersTab ctx={tabCtx} />}

          {activeTab === 'admins_security' && <AdminSecurityTab ctx={tabCtx} />}

          {activeTab === 'activity_logs' && <AdminActivityLogsTab ctx={tabCtx} />}

          {activeTab === 'pro' && <AdminProPricingTab ctx={tabCtx} />}

          {activeTab === 'branding' && <AdminBrandingTab ctx={tabCtx} />}

          {activeTab === 'notifications' && <AdminNotificationsTab ctx={tabCtx} />}

          {activeTab === 'firebase' && <AdminFirebaseTab ctx={tabCtx} />}
        </div>
      </div>
    </div>
  );
}
