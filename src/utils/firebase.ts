import { initializeApp, getApps, getApp, FirebaseApp } from 'firebase/app';
import {
  getFirestore,
  initializeFirestore,
  getDocFromServer,
  Firestore,
  doc,
  getDoc,
  setDoc,
  deleteDoc,
  onSnapshot,
  collection,
  getDocs,
} from 'firebase/firestore';
import { getAuth, Auth } from 'firebase/auth';
import firebaseAppletConfig from '../../firebase-applet-config.json';
import {
  addDeletedUserId,
  isPurgedLegacyAdmin,
  PURGED_LEGACY_ADMIN_IDS,
  INITIAL_SUPER_ADMIN_ACCOUNT,
  sanitizeSiteLogoUrl,
  sanitizeSiteName,
  savePermanentBranding,
  loadPermanentBranding,
  mergeBrandingSettingsSafely,
  type PlatformSettings,
  type UserAccount,
  type BroadcastNotification,
  type ActivityLogEntry,
} from './platformStore';
import type { GalleryData, UploadHistoryItem } from './videoLinksGallery';

export const firebaseConfig = {
  apiKey: firebaseAppletConfig.apiKey,
  authDomain: firebaseAppletConfig.authDomain,
  projectId: firebaseAppletConfig.projectId,
  storageBucket: firebaseAppletConfig.storageBucket,
  messagingSenderId: firebaseAppletConfig.messagingSenderId,
  appId: firebaseAppletConfig.appId,
  firestoreDatabaseId: firebaseAppletConfig.firestoreDatabaseId,
};

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function isFirestorePermissionError(error: unknown): boolean {
  const code = (error as any)?.code;
  const msg = error instanceof Error ? error.message : String(error || '');
  return (
    code === 'permission-denied' ||
    msg.includes('Missing or insufficient permissions') ||
    msg.includes('PERMISSION_DENIED')
  );
}

export function logFirestoreErrorInfo(
  error: unknown,
  operationType: OperationType,
  path: string | null
): FirestoreErrorInfo {
  const currentAuth = auth;
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: currentAuth?.currentUser?.uid,
      email: currentAuth?.currentUser?.email,
      emailVerified: currentAuth?.currentUser?.emailVerified,
      isAnonymous: currentAuth?.currentUser?.isAnonymous,
      tenantId: currentAuth?.currentUser?.tenantId,
      providerInfo:
        currentAuth?.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.warn('Firestore notice: ', JSON.stringify(errInfo));
  return errInfo;
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo = logFirestoreErrorInfo(error, operationType, path);
  throw new Error(JSON.stringify(errInfo));
}

export interface FirebaseConnectionStatus {
  isConfigured: boolean;
  isConnected: boolean;
  isTesting: boolean;
  projectId: string;
  latencyMs?: number;
  lastCheckedAt?: string;
  message?: string;
  serverTimestamp?: string;
  error?: string;
}

let app: FirebaseApp | null = null;
let db: Firestore | null = null;
let auth: Auth | null = null;
let bootConnectionTested = false;

let currentStatus: FirebaseConnectionStatus = {
  isConfigured: true,
  isConnected: false,
  isTesting: false,
  projectId: firebaseConfig.projectId,
  message: 'جاري تهيئة الاتصال...',
};

const listeners = new Set<(status: FirebaseConnectionStatus) => void>();

export function subscribeToFirebaseStatus(callback: (status: FirebaseConnectionStatus) => void): () => void {
  listeners.add(callback);
  callback({ ...currentStatus });
  return () => {
    listeners.delete(callback);
  };
}

function updateStatus(updates: Partial<FirebaseConnectionStatus>) {
  currentStatus = { ...currentStatus, ...updates };
  listeners.forEach((cb) => {
    try {
      cb({ ...currentStatus });
    } catch (e) {
      console.error('Error notifying status listener:', e);
    }
  });
}

let bootConnectionPromise: Promise<boolean> | null = null;

export async function testConnection(): Promise<boolean> {
  if (bootConnectionPromise) {
    return bootConnectionPromise;
  }
  bootConnectionPromise = (async () => {
    const attempt = async () => {
      const firestoreDb = getFirebaseDb();
      await getDocFromServer(doc(firestoreDb, 'test', 'connection'));
      return true;
    };
    try {
      return await attempt();
    } catch (error) {
      if (isFirestorePermissionError(error)) {
        return true;
      }
      const msg = error instanceof Error ? error.message : String(error || '');
      const isTransientOffline =
        msg.includes('the client is offline') ||
        msg.includes('Could not reach Cloud Firestore backend') ||
        (error as any)?.code === 'unavailable';
      if (isTransientOffline) {
        await new Promise((r) => setTimeout(r, 1500));
        try {
          return await attempt();
        } catch (retryErr) {
          if (isFirestorePermissionError(retryErr)) {
            return true;
          }
          const retryMsg = retryErr instanceof Error ? retryErr.message : String(retryErr || '');
          if (
            retryMsg.includes('the client is offline') ||
            retryMsg.includes('Could not reach Cloud Firestore backend')
          ) {
            console.error('Please check your Firebase configuration.');
          }
          return false;
        }
      }
      return false;
    } finally {
      bootConnectionPromise = null;
    }
  })();
  return bootConnectionPromise;
}

export function initFirebase(options?: { skipBootTest?: boolean }): {
  app: FirebaseApp;
  db: Firestore;
  auth: Auth;
} {
  if (!app) {
    if (!getApps().length) {
      app = initializeApp(firebaseConfig);
    } else {
      app = getApp();
    }
    const databaseId = firebaseConfig.firestoreDatabaseId || undefined;
    try {
      const isBrowser = typeof window !== 'undefined';
      db = initializeFirestore(
        app,
        isBrowser
          ? { experimentalForceLongPolling: true }
          : { experimentalAutoDetectLongPolling: true },
        databaseId
      );
    } catch {
      db = databaseId ? getFirestore(app, databaseId) : getFirestore(app);
    }
    auth = getAuth(app);
    if (!options?.skipBootTest && !bootConnectionTested && typeof window !== 'undefined') {
      bootConnectionTested = true;
      void testConnection();
    }
  }
  return { app, db: db!, auth: auth! };
}

export function getFirebaseDb(): Firestore {
  if (!db) {
    initFirebase();
  }
  return db!;
}

export function getFirebaseAuth(): Auth {
  if (!auth) {
    initFirebase();
  }
  return auth!;
}

/**
 * Tests live connection to the provisioned Cloud Firestore backend
 */
export async function testFirebaseConnection(force = false): Promise<FirebaseConnectionStatus> {
  if (currentStatus.isTesting && !force) {
    return currentStatus;
  }
  updateStatus({ isTesting: true });
  const start = performance.now();

  try {
    bootConnectionTested = true;
    const { db: firestoreDb } = initFirebase({ skipBootTest: true });

    // Verify Cloud Firestore backend directly via getDocFromServer
    let firestoreReachable = false;
    let firestoreErrorMsg = '';
    const pingOnce = async () => {
      const pingDocRef = doc(firestoreDb, 'test', 'connection');
      const firestoreTimeout = new Promise((_, reject) =>
        setTimeout(() => reject(new Error('firestore-timeout')), 8000)
      );
      await Promise.race([getDocFromServer(pingDocRef), firestoreTimeout]);
    };
    try {
      await pingOnce();
      firestoreReachable = true;
    } catch (fsErr: any) {
      if (
        isFirestorePermissionError(fsErr) ||
        fsErr?.code === 'not-found'
      ) {
        firestoreReachable = true;
      } else {
        firestoreErrorMsg = fsErr?.message || '';
      }
    }

    const latency = Math.round(performance.now() - start);

    if (firestoreReachable) {
      const result: FirebaseConnectionStatus = {
        isConfigured: true,
        isConnected: true,
        isTesting: false,
        projectId: firebaseConfig.projectId,
        latencyMs: latency,
        lastCheckedAt: new Date().toISOString(),
        message: `تم التحقق بنجاح: قاعدة بيانات Firebase (${firebaseConfig.projectId}) متصلة وشغالة تماماً (زمن الاستجابة: ${latency}ms)`,
      };
      updateStatus(result);
      return result;
    }

    const result: FirebaseConnectionStatus = {
      isConfigured: true,
      isConnected: false,
      isTesting: false,
      projectId: firebaseConfig.projectId,
      latencyMs: latency,
      lastCheckedAt: new Date().toISOString(),
      error: firestoreErrorMsg || 'تعذر الوصول إلى خوادم Firestore',
      message: 'تنبيه: يرجى التحقق من اتصال الإنترنت أو إعدادات المشروع في Firebase Console.',
    };
    updateStatus(result);
    return result;
  } catch (err: any) {
    const latency = Math.round(performance.now() - start);
    const result: FirebaseConnectionStatus = {
      isConfigured: true,
      isConnected: false,
      isTesting: false,
      projectId: firebaseConfig.projectId,
      latencyMs: latency,
      lastCheckedAt: new Date().toISOString(),
      error: err?.message || 'تعذر الاتصال بـ Firebase',
      message: `تنبيه الاتصال: ${err?.message || 'تحقق من اتصال الإنترنت'}`,
    };
    updateStatus(result);
    return result;
  }
}

/**
 * Recursively strips `undefined` values from objects before passing to Firestore `setDoc`,
 * preventing `FirebaseError: Function setDoc() called with invalid data. Unsupported field value: undefined`.
 */
export function stripUndefinedForFirestore<T>(input: T): T {
  if (input === null || input === undefined || typeof input !== 'object') {
    return input;
  }
  if (Array.isArray(input)) {
    return input
      .filter((item) => item !== undefined)
      .map((item) => stripUndefinedForFirestore(item)) as unknown as T;
  }
  const clean: Record<string, any> = {};
  for (const [k, v] of Object.entries(input as Record<string, any>)) {
    if (v !== undefined) {
      clean[k] = stripUndefinedForFirestore(v);
    }
  }
  return clean as T;
}

/**
 * Sync platform settings and permanent branding (Site Name + Site Logo) to Firestore server
 */
export async function syncSettingsToFirestore(settings: PlatformSettings): Promise<boolean> {
  try {
    const db = getFirebaseDb();
    const localVault = loadPermanentBranding();
    const safeSiteName = sanitizeSiteName(settings.siteName, localVault?.siteName || 'MotionTools');
    const candidateLogo = sanitizeSiteLogoUrl(settings.siteLogoUrl);
    const explicitlyRemoved = Boolean(settings.logoExplicitlyRemoved);

    // Never allow an accidental empty logo to overwrite a saved logo unless explicitly removed
    const finalLogoUrl = candidateLogo
      ? candidateLogo
      : explicitlyRemoved
        ? ''
        : localVault?.siteLogoUrl || '';

    const brandingUpdatedAt = settings.brandingUpdatedAt || new Date().toISOString();
    const nowIso = new Date().toISOString();

    const cleanSettings: PlatformSettings = stripUndefinedForFirestore({
      ...settings,
      siteName: safeSiteName,
      siteLogoUrl: finalLogoUrl,
      brandingUpdatedAt,
      logoExplicitlyRemoved: finalLogoUrl ? false : explicitlyRemoved,
      bannedNetworkIds: Array.isArray(settings.bannedNetworkIds) ? settings.bannedNetworkIds : [],
      bannedUserIds: Array.isArray(settings.bannedUserIds) ? settings.bannedUserIds : [],
      bannedEmails: Array.isArray(settings.bannedEmails) ? settings.bannedEmails : [],
    });

    // Pin in local permanent branding vault
    savePermanentBranding({
      siteName: cleanSettings.siteName,
      siteLogoUrl: cleanSettings.siteLogoUrl,
      brandingUpdatedAt: cleanSettings.brandingUpdatedAt,
      logoExplicitlyRemoved: cleanSettings.logoExplicitlyRemoved,
    });

    // 1. Save full config to platform_settings/config
    await setDoc(
      doc(db, 'platform_settings', 'config'),
      stripUndefinedForFirestore({
        ...cleanSettings,
        updatedAt: nowIso,
      }),
      { merge: true }
    );

    // 2. Also pin branding in dedicated server document platform_settings/branding so logo is permanently stored
    await setDoc(
      doc(db, 'platform_settings', 'branding'),
      stripUndefinedForFirestore({
        siteName: cleanSettings.siteName,
        siteLogoUrl: cleanSettings.siteLogoUrl,
        brandingUpdatedAt: cleanSettings.brandingUpdatedAt,
        logoExplicitlyRemoved: cleanSettings.logoExplicitlyRemoved,
        updatedAt: nowIso,
      }),
      { merge: true }
    );

    return true;
  } catch (err) {
    if (isFirestorePermissionError(err)) {
      logFirestoreErrorInfo(err, OperationType.WRITE, 'platform_settings/config');
    } else {
      console.warn('Firestore syncSettings notice:', err);
    }
    return false;
  }
}

/**
 * Fetch platform settings & permanent branding from Firestore server
 */
export async function fetchFirestoreSettings(): Promise<PlatformSettings | null> {
  try {
    const db = getFirebaseDb();
    const [configSnap, brandingSnap] = await Promise.all([
      getDoc(doc(db, 'platform_settings', 'config')),
      getDoc(doc(db, 'platform_settings', 'branding')).catch(() => null),
    ]);

    const configData = configSnap.exists() ? (configSnap.data() as PlatformSettings) : null;
    const brandingData =
      brandingSnap && brandingSnap.exists() ? (brandingSnap.data() as Partial<PlatformSettings>) : null;

    if (!configData && !brandingData) {
      return null;
    }

    const base = (configData || {}) as PlatformSettings;
    if (brandingData) {
      return mergeBrandingSettingsSafely(base, brandingData);
    }
    return base;
  } catch (err) {
    if (isFirestorePermissionError(err)) {
      logFirestoreErrorInfo(err, OperationType.GET, 'platform_settings/config');
    } else {
      console.warn('Firestore fetchSettings notice:', err);
    }
    return null;
  }
}

/**
 * Real-time listener for Firestore platform settings and permanent branding
 */
export function subscribeToFirestoreSettings(callback: (settings: PlatformSettings) => void): () => void {
  try {
    const db = getFirebaseDb();
    let latestConfig: PlatformSettings | null = null;
    let latestBranding: Partial<PlatformSettings> | null = null;

    const emitMerged = () => {
      if (!latestConfig) return;
      const combined = latestBranding
        ? mergeBrandingSettingsSafely(latestConfig, latestBranding)
        : latestConfig;
      if (combined && combined.siteName) {
        callback(combined);
      }
    };

    const unsubConfig = onSnapshot(
      doc(db, 'platform_settings', 'config'),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as PlatformSettings;
          if (data && data.siteName) {
            latestConfig = data;
            emitMerged();
          }
        }
      },
      (err) => {
        if (isFirestorePermissionError(err)) {
          logFirestoreErrorInfo(err, OperationType.GET, 'platform_settings/config');
        } else {
          console.warn('Firestore settings snapshot notice:', err);
        }
      }
    );

    const unsubBranding = onSnapshot(
      doc(db, 'platform_settings', 'branding'),
      (snap) => {
        if (snap.exists()) {
          latestBranding = snap.data() as Partial<PlatformSettings>;
          emitMerged();
        }
      },
      (err) => {
        if (isFirestorePermissionError(err)) {
          logFirestoreErrorInfo(err, OperationType.GET, 'platform_settings/branding');
        }
      }
    );

    return () => {
      unsubConfig();
      unsubBranding();
    };
  } catch (e) {
    console.warn('Could not initialize Firestore settings listener:', e);
    return () => {};
  }
}

/**
 * Permanently deletes all legacy admin accounts from Firestore and ensures the new Super Admin account exists.
 */
export async function purgeLegacyAdminsFromFirestore(): Promise<void> {
  try {
    const db = getFirebaseDb();
    for (const legacyId of PURGED_LEGACY_ADMIN_IDS) {
      addDeletedUserId(legacyId);
      await deleteDoc(doc(db, 'users', legacyId)).catch(() => {});
    }
    const snap = await getDocs(collection(db, 'users'));
    let hasSuperAdminInRemote = false;
    const deletePromises: Promise<any>[] = [];
    snap.forEach((d) => {
      const data = d.data() as UserAccount;
      if (isPurgedLegacyAdmin(data) || PURGED_LEGACY_ADMIN_IDS.includes(d.id)) {
        addDeletedUserId(d.id);
        deletePromises.push(deleteDoc(doc(db, 'users', d.id)).catch(() => {}));
      } else if (
        data &&
        (data.id === INITIAL_SUPER_ADMIN_ACCOUNT.id || data.isSuperAdmin === true)
      ) {
        hasSuperAdminInRemote = true;
      }
    });
    if (deletePromises.length > 0) {
      await Promise.all(deletePromises);
    }
    if (!hasSuperAdminInRemote) {
      await setDoc(
        doc(db, 'users', INITIAL_SUPER_ADMIN_ACCOUNT.id),
        {
          ...INITIAL_SUPER_ADMIN_ACCOUNT,
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      ).catch(() => {});
    }
  } catch (err) {
    console.warn('Firestore legacy admin purge notice:', err);
  }
}

/**
 * Save single user account directly to Firestore (and attempt Firebase Auth registration)
 */
export async function saveUserToFirestore(user: UserAccount): Promise<boolean> {
  if (!user || isPurgedLegacyAdmin(user)) return false;
  try {
    const db = getFirebaseDb();
    const uRef = doc(db, 'users', user.id);
    const payload = stripUndefinedForFirestore({
      ...user,
      isBanned: Boolean(user.isBanned),
      networkBanned: Boolean(user.networkBanned),
      banReason: user.banReason || '',
      bannedAt: user.bannedAt || '',
      updatedAt: new Date().toISOString(),
    });
    await setDoc(uRef, payload, { merge: true });

    // Also attempt registering the account in Firebase Auth Identity Toolkit in background
    if (user.email && user.password) {
      try {
        fetch(
          `https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${firebaseConfig.apiKey}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              email: user.email,
              password: user.password,
              returnSecureToken: true,
            }),
          }
        ).catch(() => {});
      } catch {}
    }

    return true;
  } catch (err) {
    if (isFirestorePermissionError(err)) {
      logFirestoreErrorInfo(err, OperationType.WRITE, `users/${user.id}`);
    } else {
      console.warn('Firestore saveUser notice:', err);
    }
    return false;
  }
}

/**
 * Delete a user from Firestore
 */
export async function deleteUserFromFirestore(userId: string): Promise<boolean> {
  addDeletedUserId(userId);
  try {
    const db = getFirebaseDb();
    await deleteDoc(doc(db, 'users', userId));
    return true;
  } catch (err) {
    if (isFirestorePermissionError(err)) {
      logFirestoreErrorInfo(err, OperationType.DELETE, `users/${userId}`);
    } else {
      console.warn('Firestore deleteUser notice:', err);
    }
    return false;
  }
}

/**
 * Fetch all users from Firestore
 */
export async function fetchFirestoreUsers(): Promise<UserAccount[]> {
  try {
    const db = getFirebaseDb();
    const snap = await getDocs(collection(db, 'users'));
    const list: UserAccount[] = [];
    snap.forEach((d) => {
      const data = d.data() as UserAccount;
      if (data && data.id && data.email && !isPurgedLegacyAdmin(data)) {
        list.push(data);
      } else if (isPurgedLegacyAdmin(data)) {
        deleteDoc(doc(db, 'users', d.id)).catch(() => {});
      }
    });
    return list;
  } catch (err) {
    if (isFirestorePermissionError(err)) {
      logFirestoreErrorInfo(err, OperationType.LIST, 'users');
    } else {
      console.warn('Firestore fetchUsers notice:', err);
    }
    return [];
  }
}

/**
 * Real-time listener for Firestore users collection
 */
export function subscribeToFirestoreUsers(callback: (users: UserAccount[]) => void): () => void {
  try {
    const db = getFirebaseDb();
    const unsub = onSnapshot(
      collection(db, 'users'),
      (snapshot) => {
        const list: UserAccount[] = [];
        snapshot.forEach((d) => {
          const data = d.data() as UserAccount;
          if (data && data.id && data.email && !isPurgedLegacyAdmin(data)) {
            list.push(data);
          } else if (isPurgedLegacyAdmin(data)) {
            deleteDoc(doc(db, 'users', d.id)).catch(() => {});
          }
        });
        if (list.length > 0) {
          callback(list);
        }
      },
      (err) => {
        if (isFirestorePermissionError(err)) {
          logFirestoreErrorInfo(err, OperationType.LIST, 'users');
        } else {
          console.warn('Firestore users snapshot warning:', err);
        }
      }
    );
    return unsub;
  } catch (e) {
    console.warn('Could not initialize Firestore users listener:', e);
    return () => {};
  }
}

/**
 * Sync accounts to Firestore concurrently with undefined-field sanitization
 */
export async function syncUsersToFirestore(users: UserAccount[]): Promise<boolean> {
  try {
    const db = getFirebaseDb();
    const nowIso = new Date().toISOString();
    const validUsers = (Array.isArray(users) ? users : []).filter(
      (u) => u && u.id && !isPurgedLegacyAdmin(u)
    );
    await Promise.all(
      validUsers.map((u) => {
        const uRef = doc(db, 'users', u.id);
        const payload = stripUndefinedForFirestore({
          ...u,
          isBanned: Boolean(u.isBanned),
          networkBanned: Boolean(u.networkBanned),
          banReason: u.banReason || '',
          bannedAt: u.bannedAt || '',
          updatedAt: nowIso,
        });
        return setDoc(uRef, payload, { merge: true }).catch((e) => {
          if (isFirestorePermissionError(e)) {
            logFirestoreErrorInfo(e, OperationType.WRITE, `users/${u.id}`);
          } else {
            console.warn('Firestore sync user item notice:', e);
          }
        });
      })
    );
    return true;
  } catch (err) {
    if (isFirestorePermissionError(err)) {
      logFirestoreErrorInfo(err, OperationType.WRITE, 'users');
    } else {
      console.warn('Firestore syncUsers notice:', err);
    }
    return false;
  }
}

/**
 * Fetch broadcast notifications from Firestore
 */
export async function fetchFirestoreNotifications(): Promise<BroadcastNotification[]> {
  try {
    const db = getFirebaseDb();
    const snap = await getDocs(collection(db, 'broadcast_notifications'));
    const list: BroadcastNotification[] = [];
    snap.forEach((d) => {
      const data = d.data() as BroadcastNotification;
      if (data && data.id && data.title) {
        list.push(data);
      }
    });
    return list;
  } catch (err) {
    if (isFirestorePermissionError(err)) {
      logFirestoreErrorInfo(err, OperationType.LIST, 'broadcast_notifications');
    } else {
      console.warn('Firestore fetchNotifications notice:', err);
    }
    return [];
  }
}

/**
 * Real-time listener for Firestore broadcast notifications
 */
export function subscribeToFirestoreNotifications(
  callback: (notifs: BroadcastNotification[]) => void
): () => void {
  try {
    const db = getFirebaseDb();
    const unsub = onSnapshot(
      collection(db, 'broadcast_notifications'),
      (snapshot) => {
        const list: BroadcastNotification[] = [];
        snapshot.forEach((d) => {
          const data = d.data() as BroadcastNotification;
          if (data && data.id && data.title) {
            list.push(data);
          }
        });
        if (list.length > 0) {
          callback(list);
        }
      },
      (err) => {
        if (isFirestorePermissionError(err)) {
          logFirestoreErrorInfo(err, OperationType.LIST, 'broadcast_notifications');
        } else {
          console.warn('Firestore notifications snapshot warning:', err);
        }
      }
    );
    return unsub;
  } catch (e) {
    console.warn('Could not initialize Firestore notifications listener:', e);
    return () => {};
  }
}

/**
 * Save single notification to Firestore
 */
export async function saveNotificationToFirestore(notif: BroadcastNotification): Promise<boolean> {
  try {
    const db = getFirebaseDb();
    await setDoc(
      doc(db, 'broadcast_notifications', notif.id),
      stripUndefinedForFirestore({
        ...notif,
        updatedAt: new Date().toISOString(),
      }),
      { merge: true }
    );
    return true;
  } catch (err) {
    if (isFirestorePermissionError(err)) {
      logFirestoreErrorInfo(err, OperationType.WRITE, `broadcast_notifications/${notif.id}`);
    } else {
      console.warn('Firestore saveNotification notice:', err);
    }
    return false;
  }
}

/**
 * Delete single notification from Firestore
 */
export async function deleteNotificationFromFirestore(notifId: string): Promise<boolean> {
  try {
    const db = getFirebaseDb();
    await deleteDoc(doc(db, 'broadcast_notifications', notifId));
    return true;
  } catch (err) {
    if (isFirestorePermissionError(err)) {
      logFirestoreErrorInfo(err, OperationType.DELETE, `broadcast_notifications/${notifId}`);
    } else {
      console.warn('Firestore deleteNotification notice:', err);
    }
    return false;
  }
}

/**
 * Sync notifications to Firestore
 */
export async function syncNotificationsToFirestore(notifications: BroadcastNotification[]): Promise<boolean> {
  try {
    const db = getFirebaseDb();
    for (const n of notifications) {
      const nRef = doc(db, 'broadcast_notifications', n.id);
      await setDoc(
        nRef,
        stripUndefinedForFirestore({ ...n, updatedAt: new Date().toISOString() }),
        { merge: true }
      );
    }
    return true;
  } catch (err) {
    if (isFirestorePermissionError(err)) {
      logFirestoreErrorInfo(err, OperationType.WRITE, 'broadcast_notifications');
    } else {
      console.warn('Firestore syncNotifications notice:', err);
    }
    return false;
  }
}

/**
 * Full sync helper for Admin
 */
export async function syncAllToFirebase(data: {
  settings: PlatformSettings;
  users: UserAccount[];
  notifications: BroadcastNotification[];
}): Promise<{ success: boolean; message: string }> {
  try {
    const { db } = initFirebase();
    const nowIso = new Date().toISOString();
    // 1. Settings
    await setDoc(
      doc(db, 'platform_settings', 'config'),
      stripUndefinedForFirestore({
        ...data.settings,
        syncedAt: nowIso,
      }),
      { merge: true }
    );

    // 2. Users
    for (const u of data.users) {
      await setDoc(
        doc(db, 'users', u.id),
        stripUndefinedForFirestore({
          ...u,
          syncedAt: nowIso,
        }),
        { merge: true }
      );
    }

    // 3. Notifications
    for (const n of data.notifications) {
      await setDoc(
        doc(db, 'broadcast_notifications', n.id),
        stripUndefinedForFirestore({
          ...n,
          syncedAt: nowIso,
        }),
        { merge: true }
      );
    }

    updateStatus({
      isConnected: true,
      lastCheckedAt: new Date().toISOString(),
      message: 'تمت مزامنة جميع الإعدادات والحسابات والإشعارات مع قاعدة بيانات Firebase بنجاح!',
    });

    return {
      success: true,
      message: 'تمت المزامنة وحفظ البيانات في Firebase بنجاح.',
    };
  } catch (err: any) {
    if (isFirestorePermissionError(err)) {
      logFirestoreErrorInfo(err, OperationType.WRITE, 'syncAllToFirebase');
    }
    return {
      success: false,
      message: `خطأ أثناء المزامنة: ${err?.message || 'تحقق من قواعد الأمان وقاعدة البيانات'}`,
    };
  }
}

/**
 * Save single ActivityLogEntry to Firestore
 */
export async function saveActivityLogToFirestore(log: ActivityLogEntry): Promise<boolean> {
  try {
    const db = getFirebaseDb();
    await setDoc(
      doc(db, 'activity_logs', log.id),
      stripUndefinedForFirestore({
        ...log,
        updatedAt: new Date().toISOString(),
      }),
      { merge: true }
    );
    return true;
  } catch (err) {
    if (isFirestorePermissionError(err)) {
      logFirestoreErrorInfo(err, OperationType.WRITE, `activity_logs/${log.id}`);
    } else {
      console.warn('Firestore saveActivityLog notice:', err);
    }
    return false;
  }
}

/**
 * Delete single ActivityLogEntry from Firestore
 */
export async function deleteActivityLogFromFirestore(logId: string): Promise<boolean> {
  try {
    const db = getFirebaseDb();
    await deleteDoc(doc(db, 'activity_logs', logId));
    return true;
  } catch (err) {
    if (isFirestorePermissionError(err)) {
      logFirestoreErrorInfo(err, OperationType.DELETE, `activity_logs/${logId}`);
    } else {
      console.warn('Firestore deleteActivityLog notice:', err);
    }
    return false;
  }
}

/**
 * Clear all ActivityLogs from Firestore
 */
export async function clearAllActivityLogsFromFirestore(logIds: string[]): Promise<boolean> {
  try {
    const db = getFirebaseDb();
    for (const id of logIds) {
      await deleteDoc(doc(db, 'activity_logs', id));
    }
    return true;
  } catch (err) {
    if (isFirestorePermissionError(err)) {
      logFirestoreErrorInfo(err, OperationType.DELETE, 'activity_logs');
    } else {
      console.warn('Firestore clearAllActivityLogs notice:', err);
    }
    return false;
  }
}

/**
 * Fetch all ActivityLogs from Firestore
 */
export async function fetchFirestoreActivityLogs(): Promise<ActivityLogEntry[]> {
  try {
    const db = getFirebaseDb();
    const snap = await getDocs(collection(db, 'activity_logs'));
    const list: ActivityLogEntry[] = [];
    snap.forEach((d) => {
      const data = d.data() as ActivityLogEntry;
      if (data && data.id && data.fileName) {
        list.push(data);
      }
    });
    return list;
  } catch (err) {
    if (isFirestorePermissionError(err)) {
      logFirestoreErrorInfo(err, OperationType.LIST, 'activity_logs');
    } else {
      console.warn('Firestore fetchActivityLogs notice:', err);
    }
    return [];
  }
}

/**
 * Real-time listener for Firestore activity_logs collection
 */
export function subscribeToFirestoreActivityLogs(
  callback: (logs: ActivityLogEntry[]) => void
): () => void {
  try {
    const db = getFirebaseDb();
    const unsub = onSnapshot(
      collection(db, 'activity_logs'),
      (snapshot) => {
        const list: ActivityLogEntry[] = [];
        snapshot.forEach((d) => {
          const data = d.data() as ActivityLogEntry;
          if (data && data.id && data.fileName) {
            list.push(data);
          }
        });
        if (list.length > 0) {
          callback(list);
        }
      },
      (err) => {
        if (isFirestorePermissionError(err)) {
          logFirestoreErrorInfo(err, OperationType.LIST, 'activity_logs');
        } else {
          console.warn('Firestore activity_logs snapshot warning:', err);
        }
      }
    );
    return unsub;
  } catch (e) {
    console.warn('Could not initialize Firestore activity_logs listener:', e);
    return () => {};
  }
}

export interface PermanentMediaLinkRecord {
  id: string;
  filename: string;
  originalName?: string;
  primaryUrl: string;
  backupUrl?: string;
  provider: string;
  mime?: string;
  size?: number;
  isPermanent?: boolean;
  createdAt: string;
}

/**
 * Sync Video Portfolio Gallery to Firestore (main + publicId) for permanent cross-restart persistence
 */
export async function syncVideoGalleryToFirestore(gallery: GalleryData): Promise<boolean> {
  try {
    const db = getFirebaseDb();
    const publicId =
      gallery.publicId && /^[a-zA-Z0-9_-]{4,64}$/.test(gallery.publicId)
        ? gallery.publicId
        : 'mt_main';
    const payload = stripUndefinedForFirestore({
      publicId,
      title: String(gallery.title || 'موقع ديزاين أحمد').slice(0, 120),
      ...(gallery.subtitle !== undefined ? { subtitle: String(gallery.subtitle).slice(0, 240) } : {}),
      ...(gallery.whatsapp !== undefined ? { whatsapp: String(gallery.whatsapp).slice(0, 32) } : {}),
      accent: String(gallery.accent || '#22d3a7').slice(0, 16),
      ...(gallery.permanentBaseUrl ? { permanentBaseUrl: String(gallery.permanentBaseUrl).slice(0, 300) } : {}),
      categories: Array.isArray(gallery.categories) ? gallery.categories.slice(0, 100) : [],
      videos: Array.isArray(gallery.videos) ? gallery.videos.slice(0, 2000) : [],
      ...(gallery.publicUrl ? { publicUrl: String(gallery.publicUrl).slice(0, 500) } : {}),
      ...(gallery.publicSignature ? { publicSignature: String(gallery.publicSignature).slice(0, 150000) } : {}),
      ...(gallery.publicUpdatedAt ? { publicUpdatedAt: String(gallery.publicUpdatedAt).slice(0, 64) } : {}),
      updatedAt: new Date().toISOString(),
    });
    await setDoc(doc(db, 'video_galleries', 'main'), payload);
    if (publicId && publicId !== 'main') {
      await setDoc(doc(db, 'video_galleries', publicId), payload);
    }
    return true;
  } catch (err) {
    if (isFirestorePermissionError(err)) {
      logFirestoreErrorInfo(err, OperationType.WRITE, 'video_galleries/main');
    } else {
      console.warn('Firestore syncVideoGallery notice:', err);
    }
    return false;
  }
}

/**
 * Fetch Video Portfolio Gallery from Firestore
 */
export async function fetchVideoGalleryFromFirestore(galleryId = 'main'): Promise<GalleryData | null> {
  try {
    const db = getFirebaseDb();
    const snap = await getDoc(doc(db, 'video_galleries', galleryId));
    if (!snap.exists()) return null;
    return snap.data() as GalleryData;
  } catch (err) {
    if (isFirestorePermissionError(err)) {
      logFirestoreErrorInfo(err, OperationType.GET, `video_galleries/${galleryId}`);
    } else {
      console.warn('Firestore fetchVideoGallery notice:', err);
    }
    return null;
  }
}

/**
 * Sync Video Links upload history to Firestore (video_links_state/history)
 */
export async function syncVideoLinksHistoryToFirestore(items: UploadHistoryItem[]): Promise<boolean> {
  try {
    const db = getFirebaseDb();
    const cleanItems = (Array.isArray(items) ? items : []).slice(0, 500).map((it) =>
      stripUndefinedForFirestore({
        id: String(it.id || ''),
        name: String(it.name || ''),
        size: Number(it.size) || 0,
        link: String(it.link || ''),
        ...(it.thumb ? { thumb: String(it.thumb) } : {}),
        date: String(it.date || new Date().toISOString()),
      })
    );
    await setDoc(doc(db, 'video_links_state', 'history'), {
      id: 'history',
      items: cleanItems,
      updatedAt: new Date().toISOString(),
    });
    return true;
  } catch (err) {
    if (isFirestorePermissionError(err)) {
      logFirestoreErrorInfo(err, OperationType.WRITE, 'video_links_state/history');
    } else {
      console.warn('Firestore syncVideoLinksHistory notice:', err);
    }
    return false;
  }
}

/**
 * Fetch Video Links upload history from Firestore
 */
export async function fetchVideoLinksHistoryFromFirestore(): Promise<UploadHistoryItem[]> {
  try {
    const db = getFirebaseDb();
    const snap = await getDoc(doc(db, 'video_links_state', 'history'));
    if (!snap.exists()) return [];
    const data = snap.data() as { items?: UploadHistoryItem[] } | undefined;
    return Array.isArray(data?.items) ? data.items : [];
  } catch (err) {
    if (isFirestorePermissionError(err)) {
      logFirestoreErrorInfo(err, OperationType.GET, 'video_links_state/history');
    } else {
      console.warn('Firestore fetchVideoLinksHistory notice:', err);
    }
    return [];
  }
}

/**
 * Save a permanent hosted media link mapping to Firestore
 */
export async function savePermanentMediaLinkToFirestore(
  record: PermanentMediaLinkRecord
): Promise<boolean> {
  try {
    const db = getFirebaseDb();
    const cleanId = String(record.id || record.filename || '').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
    if (!cleanId) return false;
    const payload = stripUndefinedForFirestore({
      id: cleanId,
      filename: String(record.filename).slice(0, 160),
      ...(record.originalName ? { originalName: String(record.originalName).slice(0, 200) } : {}),
      primaryUrl: String(record.primaryUrl).slice(0, 500),
      ...(record.backupUrl ? { backupUrl: String(record.backupUrl).slice(0, 500) } : {}),
      provider: String(record.provider || 'catbox').slice(0, 40),
      ...(record.mime ? { mime: String(record.mime).slice(0, 120) } : {}),
      ...(typeof record.size === 'number' ? { size: record.size } : {}),
      ...(typeof record.isPermanent === 'boolean' ? { isPermanent: record.isPermanent } : {}),
      createdAt: String(record.createdAt || new Date().toISOString()).slice(0, 64),
    });
    await setDoc(doc(db, 'permanent_media_links', cleanId), payload);
    return true;
  } catch (err) {
    if (isFirestorePermissionError(err)) {
      logFirestoreErrorInfo(err, OperationType.WRITE, `permanent_media_links/${record.id}`);
    } else {
      console.warn('Firestore savePermanentMediaLink notice:', err);
    }
    return false;
  }
}

