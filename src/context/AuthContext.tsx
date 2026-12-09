import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import {
  User as FirebaseUser,
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import { auth, db, googleAuthProvider } from '../lib/firebase';
import { ADMIN_EMAIL, DEFAULT_COMMISSION_RATE_PCT } from '../lib/constants';
import {
  ensureUserAccount,
  fetchPlatformSettings,
  fetchUserAccountByUid,
  registerOrUpdateProviderProfile,
  updateUserProfile,
} from '../lib/marketplaceService';
import { WORKER_DEMO_PASSCODE } from '../lib/seedData';
import {
  NotificationRecord,
  PlatformSettings,
  ProviderProfile,
  UserAccount,
  UserPrivateContact,
  UserRole,
} from '../lib/types';

interface CredentialSignInResult {
  ok: boolean;
  error?: string;
  role?: UserRole;
  uid?: string;
  provider?: ProviderProfile;
  customer?: UserAccount;
  needsAdminGoogle?: boolean;
  needsGooglePopup?: boolean;
}

interface CredentialRegisterResult {
  ok: boolean;
  uid?: string;
  email?: string;
  error?: string;
  needsGooglePopup?: boolean;
}

function formatFirebaseAuthError(err: unknown, fallback: string): { message: string; code: string } {
  const code = (err as { code?: string })?.code || '';
  const raw = err instanceof Error ? err.message : String(err || '');

  if (code === 'auth/popup-blocked') {
    return {
      code,
      message: 'Browser blocked the Google sign-in popup. Click the Google button below to continue.',
    };
  }
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return {
      code,
      message: 'Google sign-in popup was closed before completing. Please try again.',
    };
  }
  if (code === 'auth/unauthorized-domain') {
    const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
    return {
      code,
      message: `Domain "${host}" is not authorized in Firebase Authentication yet. Add "${host}" in Firebase Console -> Authentication -> Settings -> Authorized domains.`,
    };
  }
  if (code === 'auth/network-request-failed') {
    return {
      code,
      message: 'Network error reaching Firebase. Please check your connection and try again.',
    };
  }
  if (code === 'auth/email-already-in-use') {
    return {
      code,
      message: 'An account with this email already exists. Please Sign In instead.',
    };
  }
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
    return {
      code,
      message: 'Incorrect email or password, or account not registered yet.',
    };
  }
  if (code === 'auth/operation-not-allowed' || code === 'auth/admin-restricted-operation') {
    return {
      code,
      message: 'Direct email/password login requires Google session pairing in this project.',
    };
  }
  if (raw.startsWith('{') && raw.includes('operationType')) {
    return {
      code: 'firestore/permission-denied',
      message: 'Database permissions could not be verified for this account. Please sign out and sign in again.',
    };
  }
  return { code, message: raw || fallback };
}

interface AuthContextValue {
  firebaseUser: FirebaseUser | null;
  authReady: boolean;
  userAccount: UserAccount | null;
  privateContact: UserPrivateContact | null;
  ownProviderProfile: ProviderProfile | null;
  activeRole: UserRole;
  isAdmin: boolean;
  impersonatedProvider: ProviderProfile | null;
  impersonatedCustomer: UserAccount | null;
  impersonatedCustomerContact: UserPrivateContact | null;
  effectiveProviderUid: string | null;
  effectiveCustomerUid: string | null;
  effectiveCustomerAccount: UserAccount | null;
  effectiveCustomerContact: UserPrivateContact | null;
  notifications: NotificationRecord[];
  platformSettings: PlatformSettings;
  authError: string | null;
  signInWithGoogle: (intendedRole?: UserRole, forceSelectAccount?: boolean) => Promise<UserAccount | null>;
  signInWithWorkerCredentials: (params: {
    email: string;
    passcode: string;
    providers: ProviderProfile[];
  }) => Promise<CredentialSignInResult>;
  signInWithEmailPasswordAccount: (params: {
    email: string;
    password: string;
    expectedRole?: 'customer' | 'provider';
    providers: ProviderProfile[];
  }) => Promise<CredentialSignInResult>;
  registerCustomerWithEmailPassword: (params: {
    fullName: string;
    email: string;
    password: string;
    phone: string;
    city: string;
    area: string;
    defaultAddress: string;
  }) => Promise<CredentialRegisterResult>;
  registerProviderWithEmailPassword: (params: {
    email: string;
    password: string;
    profile: Omit<
      ProviderProfile,
      'uid' | 'verificationStatus' | 'ratingAvg' | 'reviewCount' | 'completedJobs' | 'createdAt' | 'updatedAt'
    >;
    verification: {
      cnicNumber: string;
      cnicIssuanceYear: string;
      cnicFrontImageUrl?: string;
      cnicBackImageUrl?: string;
      residentialAddress: string;
      contactPhone: string;
    };
  }) => Promise<CredentialRegisterResult>;
  impersonateWorker: (provider: ProviderProfile | null) => void;
  impersonateCustomer: (customer: UserAccount | null, contact?: UserPrivateContact | null) => void;
  signOut: () => Promise<void>;
  refreshUserAccount: () => Promise<void>;
  refreshProviderProfile: (uid?: string) => Promise<ProviderProfile | null>;
  refreshPlatformSettings: () => Promise<void>;
  setActiveRole: (role: UserRole) => void;
  toggleSavedProvider: (providerId: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const LOCAL_AUTH_STORAGE_KEY = 'trustmate_local_accounts_v1';

interface LocalAuthRecord {
  uid: string;
  email: string;
  fullName: string;
  role: 'customer' | 'provider';
  salt: string;
  passwordHash: string;
  createdAt: string;
}

function readLocalAccounts(): LocalAuthRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_AUTH_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as LocalAuthRecord[]) : [];
  } catch {
    return [];
  }
}

function writeLocalAccounts(accounts: LocalAuthRecord[]) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCAL_AUTH_STORAGE_KEY, JSON.stringify(accounts));
  } catch {
    // Ignore storage quota issues
  }
}

async function hashLocalPassword(password: string, salt: string): Promise<string> {
  const bytes = new TextEncoder().encode(`${salt}:${password}`);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function registerCredentialsLocally(params: {
  email: string;
  password: string;
  fullName: string;
  role: 'customer' | 'provider';
  uid?: string;
}): Promise<{ ok: boolean; uid?: string; email?: string; error?: string }> {
  const cleanEmail = params.email.trim().toLowerCase();
  const accounts = readLocalAccounts();
  const existing = accounts.find((a) => a.email === cleanEmail);

  if (existing) {
    const checkHash = await hashLocalPassword(params.password, existing.salt);
    if (checkHash !== existing.passwordHash) {
      return {
        ok: false,
        error: 'An account with this email already exists. Please sign in with your password.',
      };
    }
    existing.uid = params.uid || existing.uid;
    existing.fullName = params.fullName.trim().slice(0, 100);
    existing.role = params.role;
    writeLocalAccounts(accounts);
    return { ok: true, uid: existing.uid, email: existing.email };
  }

  const salt = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  const passwordHash = await hashLocalPassword(params.password, salt);
  const uid =
    params.uid ||
    `${params.role === 'provider' ? 'prov' : 'cust'}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  accounts.push({
    uid,
    email: cleanEmail,
    fullName: params.fullName.trim().slice(0, 100),
    role: params.role,
    salt,
    passwordHash,
    createdAt: new Date().toISOString(),
  });
  writeLocalAccounts(accounts);
  return { ok: true, uid, email: cleanEmail };
}

async function loginCredentialsLocally(params: {
  email: string;
  password: string;
}): Promise<{
  ok: boolean;
  account?: { uid: string; email: string; fullName: string; role: 'customer' | 'provider' };
  error?: string;
}> {
  const cleanEmail = params.email.trim().toLowerCase();
  const accounts = readLocalAccounts();
  const found = accounts.find((a) => a.email === cleanEmail);
  if (!found) {
    return { ok: false, error: 'No registered credential account found for this email.' };
  }
  const checkHash = await hashLocalPassword(params.password, found.salt);
  if (checkHash !== found.passwordHash) {
    return { ok: false, error: 'Incorrect password for this email address.' };
  }
  return {
    ok: true,
    account: {
      uid: found.uid,
      email: found.email,
      fullName: found.fullName,
      role: found.role,
    },
  };
}

async function registerCredentialsOnServer(params: {
  email: string;
  password: string;
  fullName: string;
  role: 'customer' | 'provider';
  uid?: string;
}): Promise<{ ok: boolean; uid?: string; email?: string; error?: string }> {
  try {
    const resp = await fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    const isJson = resp.headers.get('content-type')?.includes('application/json');
    if (resp.status === 404 || resp.status === 405 || !isJson) {
      return await registerCredentialsLocally(params);
    }
    const json = (await resp.json().catch(() => ({}))) as {
      account?: { uid: string; email: string; fullName: string; role: 'customer' | 'provider' };
      error?: string;
    };
    if (!resp.ok || !json.account) {
      return { ok: false, error: json.error || 'Could not register email credentials.' };
    }
    await registerCredentialsLocally({ ...params, uid: json.account.uid });
    return { ok: true, uid: json.account.uid, email: json.account.email };
  } catch {
    return await registerCredentialsLocally(params);
  }
}

async function loginCredentialsOnServer(params: {
  email: string;
  password: string;
}): Promise<{
  ok: boolean;
  account?: { uid: string; email: string; fullName: string; role: 'customer' | 'provider' };
  error?: string;
}> {
  try {
    const resp = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    const isJson = resp.headers.get('content-type')?.includes('application/json');
    if (resp.status === 404 || resp.status === 405 || !isJson) {
      return await loginCredentialsLocally(params);
    }
    const json = (await resp.json().catch(() => ({}))) as {
      account?: { uid: string; email: string; fullName: string; role: 'customer' | 'provider' };
      error?: string;
    };
    if (!resp.ok || !json.account) {
      return { ok: false, error: json.error || 'Invalid email or password.' };
    }
    return { ok: true, account: json.account };
  } catch {
    return await loginCredentialsLocally(params);
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [userAccount, setUserAccount] = useState<UserAccount | null>(null);
  const [privateContact, setPrivateContact] = useState<UserPrivateContact | null>(null);
  const [ownProviderProfile, setOwnProviderProfile] = useState<ProviderProfile | null>(null);
  const [activeRole, setActiveRoleState] = useState<UserRole>('customer');
  const [hasAdminDoc, setHasAdminDoc] = useState(false);
  const [impersonatedProvider, setImpersonatedProvider] = useState<ProviderProfile | null>(null);
  const [impersonatedCustomer, setImpersonatedCustomer] = useState<UserAccount | null>(null);
  const [impersonatedCustomerContact, setImpersonatedCustomerContact] =
    useState<UserPrivateContact | null>(null);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [authError, setAuthError] = useState<string | null>(null);
  const pendingRoleRef = useRef<UserRole | null>(null);
  const suppressAutoSyncRef = useRef(false);
  const syncInFlightRef = useRef<
    Map<string, Promise<{ user: UserAccount | null; effectiveAdmin: boolean; provider: ProviderProfile | null }>>
  >(new Map());
  const [platformSettings, setPlatformSettings] = useState<PlatformSettings>({
    commissionRatePct: DEFAULT_COMMISSION_RATE_PCT,
    supportEmail: 'support@trustmate.pk',
    supportPhone: '+92 21 3580 1122',
    whatsappEnabled: true,
  });

  const isAdmin = Boolean(
    firebaseUser?.emailVerified &&
      ((ADMIN_EMAIL && firebaseUser.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase()) ||
        hasAdminDoc)
  );

  const effectiveProviderUid = impersonatedProvider?.uid || firebaseUser?.uid || null;
  const effectiveCustomerUid = impersonatedCustomer?.uid || firebaseUser?.uid || null;
  const effectiveCustomerAccount = impersonatedCustomer || userAccount;
  const effectiveCustomerContact = impersonatedCustomer
    ? impersonatedCustomerContact
    : privateContact;

  const setActiveRole = useCallback((role: UserRole) => {
    setActiveRoleState(role);
    if (role !== 'provider') {
      setImpersonatedProvider(null);
    }
    if (role !== 'customer') {
      setImpersonatedCustomer(null);
      setImpersonatedCustomerContact(null);
    }
  }, []);

  const impersonateWorker = useCallback(
    (provider: ProviderProfile | null) => {
      setImpersonatedProvider(provider);
      setImpersonatedCustomer(null);
      setImpersonatedCustomerContact(null);
      if (provider) {
        setActiveRoleState('provider');
      } else if (isAdmin) {
        setActiveRoleState('admin');
      }
    },
    [isAdmin]
  );

  const impersonateCustomer = useCallback(
    (customer: UserAccount | null, contact?: UserPrivateContact | null) => {
      setImpersonatedCustomer(customer);
      setImpersonatedCustomerContact(contact ?? null);
      setImpersonatedProvider(null);
      if (customer) {
        setActiveRoleState('customer');
      } else if (isAdmin) {
        setActiveRoleState('admin');
      }
    },
    [isAdmin]
  );

  const refreshPlatformSettings = useCallback(async () => {
    const settings = await fetchPlatformSettings();
    setPlatformSettings(settings);
  }, []);

  const loadProviderDocByUid = useCallback(async (uid: string): Promise<ProviderProfile | null> => {
    try {
      const snap = await getDoc(doc(db, 'providers', uid));
      if (snap.exists()) {
        return { ...snap.data(), uid: snap.id } as ProviderProfile;
      }
      return null;
    } catch {
      return null;
    }
  }, []);

  const refreshProviderProfile = useCallback(
    async (uid?: string): Promise<ProviderProfile | null> => {
      const targetUid = uid || impersonatedProvider?.uid || firebaseUser?.uid;
      if (!targetUid) return null;
      const fetched = await loadProviderDocByUid(targetUid);
      if (fetched && (!impersonatedProvider || fetched.uid === firebaseUser?.uid)) {
        setOwnProviderProfile(fetched);
      }
      return fetched;
    },
    [firebaseUser?.uid, impersonatedProvider, loadProviderDocByUid]
  );

  const syncUserDoc = useCallback(
    async (
      fbUser: FirebaseUser,
      preferredRole?: UserRole
    ): Promise<{ user: UserAccount | null; effectiveAdmin: boolean; provider: ProviderProfile | null }> => {
      const existingSync = syncInFlightRef.current.get(fbUser.uid);
      if (existingSync && !preferredRole) {
        return existingSync;
      }

      const effectivePreferred = preferredRole || pendingRoleRef.current || undefined;
      const run = (async () => {
        try {
          setAuthError(null);
          const [{ user, contact }, adminSnap, provDoc] = await Promise.all([
            ensureUserAccount({
              uid: fbUser.uid,
              email: fbUser.email || '',
              displayName: fbUser.displayName || 'TrustMate Member',
              defaultRole: effectivePreferred,
            }),
            getDoc(doc(db, 'admins', fbUser.uid)).catch(() => null),
            loadProviderDocByUid(fbUser.uid),
          ]);
          const grantedAdmin = Boolean(adminSnap && adminSnap.exists());
          setHasAdminDoc(grantedAdmin);
          setOwnProviderProfile(provDoc);

          const isBootEmail = Boolean(
            ADMIN_EMAIL && fbUser.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase()
          );
          const effectiveAdmin = Boolean(fbUser.emailVerified && (isBootEmail || grantedAdmin));

          let finalRole = user.role;
          if (!effectiveAdmin && provDoc && finalRole !== 'provider' && effectivePreferred !== 'customer') {
            finalRole = 'provider';
          }
          if (effectivePreferred === 'provider' && !effectiveAdmin) {
            finalRole = 'provider';
          } else if (effectiveAdmin) {
            finalRole = 'admin';
          }

          const resolvedUser = { ...user, role: finalRole };
          setUserAccount(resolvedUser);
          setPrivateContact(contact);
          setActiveRoleState(finalRole);
          return { user: resolvedUser, effectiveAdmin, provider: provDoc };
        } catch (err) {
          console.error('Failed to sync user profile:', err);
          const formatted = formatFirebaseAuthError(
            err,
            'Signed in, but could not load profile permissions.'
          );
          setAuthError(formatted.message);
          return { user: null, effectiveAdmin: false, provider: null };
        }
      })();

      syncInFlightRef.current.set(fbUser.uid, run);
      try {
        return await run;
      } finally {
        syncInFlightRef.current.delete(fbUser.uid);
      }
    },
    [loadProviderDocByUid]
  );

  useEffect(() => {
    void refreshPlatformSettings();
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      setFirebaseUser(fbUser);
      if (fbUser) {
        if (!suppressAutoSyncRef.current) {
          await syncUserDoc(fbUser);
        }
      } else {
        setUserAccount(null);
        setPrivateContact(null);
        setOwnProviderProfile(null);
        setHasAdminDoc(false);
        setImpersonatedProvider(null);
        setImpersonatedCustomer(null);
        setImpersonatedCustomerContact(null);
        setNotifications([]);
        setActiveRoleState('customer');
      }
      setAuthReady(true);
    });
    return unsub;
  }, [refreshPlatformSettings, syncUserDoc]);

  useEffect(() => {
    const targetUid = impersonatedProvider?.uid || impersonatedCustomer?.uid || firebaseUser?.uid;
    if (!authReady || !firebaseUser?.uid || !targetUid) {
      setNotifications([]);
      return;
    }
    if (!isAdmin && targetUid !== firebaseUser.uid) {
      setNotifications([]);
      return;
    }
    const q = query(
      collection(db, 'notifications'),
      where('recipientUid', '==', targetUid),
      limit(30)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ ...d.data(), id: d.id }) as NotificationRecord)
          .sort((a, b) => {
            const ta = (a.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
            const tb = (b.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
            return tb - ta;
          });
        setNotifications(list);
      },
      (err) => {
        console.warn('Notification listener error:', err.message);
      }
    );
    return unsub;
  }, [authReady, firebaseUser?.uid, isAdmin, impersonatedProvider?.uid, impersonatedCustomer?.uid]);

  const signInWithGoogle = async (intendedRole?: UserRole, forceSelectAccount?: boolean) => {
    setAuthError(null);
    setImpersonatedProvider(null);
    setImpersonatedCustomer(null);
    setImpersonatedCustomerContact(null);
    suppressAutoSyncRef.current = true;
    try {
      if (forceSelectAccount) {
        googleAuthProvider.setCustomParameters({ prompt: 'select_account' });
      } else {
        googleAuthProvider.setCustomParameters({});
      }
      const result = await signInWithPopup(auth, googleAuthProvider);
      const { user } = await syncUserDoc(result.user, intendedRole);
      return user;
    } catch (err) {
      const formatted = formatFirebaseAuthError(err, 'Google Sign-In failed.');
      setAuthError(formatted.message);
      return null;
    } finally {
      suppressAutoSyncRef.current = false;
    }
  };

  const registerCustomerWithEmailPassword = async (params: {
    fullName: string;
    email: string;
    password: string;
    phone: string;
    city: string;
    area: string;
    defaultAddress: string;
  }): Promise<CredentialRegisterResult> => {
    setAuthError(null);
    const cleanEmail = params.email.trim().toLowerCase();
    const cleanName = params.fullName.trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      return { ok: false, error: 'Please enter a valid email address.' };
    }
    if (params.password.length < 6) {
      return { ok: false, error: 'Password must be at least 6 characters.' };
    }

    suppressAutoSyncRef.current = true;
    try {
      // Scenario 1: Admin testing multiple customer accounts without losing Admin console session
      if (isAdmin && firebaseUser) {
        const reg = await registerCredentialsOnServer({
          email: cleanEmail,
          password: params.password,
          fullName: cleanName,
          role: 'customer',
        });
        if (!reg.ok || !reg.uid) {
          return { ok: false, error: reg.error || 'Could not create customer credentials.' };
        }
        await updateUserProfile(
          reg.uid,
          {
            fullName: cleanName,
            city: params.city,
            area: params.area,
            role: 'customer',
          },
          {
            email: cleanEmail,
            phone: params.phone.trim(),
            defaultAddress: params.defaultAddress.trim(),
          }
        );
        const createdUser: UserAccount = {
          uid: reg.uid,
          fullName: cleanName,
          role: 'customer',
          city: params.city,
          area: params.area,
          savedProviderIds: [],
          isSuspended: false,
        };
        const createdContact: UserPrivateContact = {
          uid: reg.uid,
          email: cleanEmail,
          phone: params.phone.trim(),
          defaultAddress: params.defaultAddress.trim(),
        };
        impersonateCustomer(createdUser, createdContact);
        return { ok: true, uid: reg.uid, email: cleanEmail };
      }

      // Scenario 2: Signed out — initiate Google Auth synchronously BEFORE any await so browser never blocks popup
      let activeFb = auth.currentUser || firebaseUser;
      let effectiveAdmin = isAdmin;
      if (!activeFb) {
        try {
          googleAuthProvider.setCustomParameters({ prompt: 'select_account' });
          const popupRes = await signInWithPopup(auth, googleAuthProvider);
          activeFb = popupRes.user;
          const synced = await syncUserDoc(popupRes.user, 'customer');
          effectiveAdmin = synced.effectiveAdmin;
        } catch (popErr) {
          const formatted = formatFirebaseAuthError(popErr, 'Google verification is required to complete signup.');
          return {
            ok: false,
            needsGooglePopup: true,
            error: formatted.message,
          };
        }
      }

      const reg = await registerCredentialsOnServer({
        email: cleanEmail,
        password: params.password,
        fullName: cleanName,
        role: 'customer',
        uid: effectiveAdmin ? undefined : activeFb.uid,
      });
      if (!reg.ok || !reg.uid) {
        return { ok: false, error: reg.error || 'Unable to register customer credentials.' };
      }
      await updateUserProfile(
        reg.uid,
        { fullName: cleanName, city: params.city, area: params.area, role: 'customer' },
        { email: cleanEmail, phone: params.phone.trim(), defaultAddress: params.defaultAddress.trim() }
      );
      if (effectiveAdmin && reg.uid !== activeFb.uid) {
        impersonateCustomer(
          {
            uid: reg.uid,
            fullName: cleanName,
            role: 'customer',
            city: params.city,
            area: params.area,
            savedProviderIds: [],
            isSuspended: false,
          },
          {
            uid: reg.uid,
            email: cleanEmail,
            phone: params.phone.trim(),
            defaultAddress: params.defaultAddress.trim(),
          }
        );
      } else {
        await syncUserDoc(activeFb, 'customer');
      }
      return { ok: true, uid: reg.uid, email: cleanEmail };
    } catch (err) {
      const formatted = formatFirebaseAuthError(err, 'Customer registration failed.');
      return {
        ok: false,
        error: formatted.message,
      };
    } finally {
      suppressAutoSyncRef.current = false;
    }
  };

  const registerProviderWithEmailPassword = async (params: {
    email: string;
    password: string;
    profile: Omit<
      ProviderProfile,
      'uid' | 'verificationStatus' | 'ratingAvg' | 'reviewCount' | 'completedJobs' | 'createdAt' | 'updatedAt'
    >;
    verification: {
      cnicNumber: string;
      cnicIssuanceYear: string;
      cnicFrontImageUrl?: string;
      cnicBackImageUrl?: string;
      residentialAddress: string;
      contactPhone: string;
    };
  }): Promise<CredentialRegisterResult> => {
    setAuthError(null);
    const cleanEmail = params.email.trim().toLowerCase();
    const cleanName = params.profile.fullName.trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      return { ok: false, error: 'Please enter a valid worker login email address.' };
    }
    if (params.password.length < 6) {
      return { ok: false, error: 'Worker password must be at least 6 characters.' };
    }

    const saveWorkerProfileAndImpersonate = async (uid: string, shouldImpersonate: boolean) => {
      const profileWithEmail = {
        ...params.profile,
        loginEmail: cleanEmail,
      };
      await registerOrUpdateProviderProfile({
        uid,
        isExistingProvider: false,
        profile: profileWithEmail,
        verification: params.verification,
      });
      const builtProfile: ProviderProfile = {
        uid,
        ...profileWithEmail,
        verificationStatus: 'Pending Verification',
        ratingAvg: 0,
        reviewCount: 0,
        completedJobs: 0,
      };
      if (shouldImpersonate) {
        impersonateWorker(builtProfile);
      } else {
        setOwnProviderProfile(builtProfile);
        setActiveRoleState('provider');
      }
    };

    pendingRoleRef.current = 'provider';
    suppressAutoSyncRef.current = true;
    try {
      // Scenario 1: Admin testing worker onboarding without losing Admin session
      if (isAdmin && firebaseUser) {
        const reg = await registerCredentialsOnServer({
          email: cleanEmail,
          password: params.password,
          fullName: cleanName,
          role: 'provider',
        });
        if (!reg.ok || !reg.uid) {
          return { ok: false, error: reg.error || 'Could not register worker credentials.' };
        }
        await saveWorkerProfileAndImpersonate(reg.uid, true);
        return { ok: true, uid: reg.uid, email: cleanEmail };
      }

      // Scenario 2: Signed out — initiate Google Auth synchronously BEFORE any await so browser never blocks popup
      let activeFb = auth.currentUser || firebaseUser;
      let effectiveAdmin = isAdmin;
      if (!activeFb) {
        try {
          googleAuthProvider.setCustomParameters({ prompt: 'select_account' });
          const popupRes = await signInWithPopup(auth, googleAuthProvider);
          activeFb = popupRes.user;
          const synced = await syncUserDoc(popupRes.user, 'provider');
          effectiveAdmin = synced.effectiveAdmin;
        } catch (popErr) {
          const formatted = formatFirebaseAuthError(popErr, 'Google verification is required to submit worker registration.');
          return {
            ok: false,
            needsGooglePopup: true,
            error: formatted.message,
          };
        }
      }

      const reg = await registerCredentialsOnServer({
        email: cleanEmail,
        password: params.password,
        fullName: cleanName,
        role: 'provider',
        uid: effectiveAdmin ? undefined : activeFb.uid,
      });
      if (!reg.ok || !reg.uid) {
        return { ok: false, error: reg.error || 'Unable to register worker credentials.' };
      }
      await saveWorkerProfileAndImpersonate(reg.uid, effectiveAdmin && reg.uid !== activeFb.uid);
      if (!effectiveAdmin) {
        await syncUserDoc(activeFb, 'provider');
      }
      return { ok: true, uid: reg.uid, email: cleanEmail };
    } catch (err) {
      const formatted = formatFirebaseAuthError(err, 'Worker registration failed.');
      return {
        ok: false,
        error: formatted.message,
      };
    } finally {
      pendingRoleRef.current = null;
      suppressAutoSyncRef.current = false;
    }
  };

  const signInWithEmailPasswordAccount = async (params: {
    email: string;
    password: string;
    expectedRole?: 'customer' | 'provider';
    providers: ProviderProfile[];
  }): Promise<CredentialSignInResult> => {
    setAuthError(null);
    const cleanEmail = params.email.trim().toLowerCase();
    const cleanPassword = params.password;

    if (!cleanEmail || !cleanPassword) {
      return { ok: false, error: 'Please enter both email and password.' };
    }

    // 1. Verify against registered accounts in our server credential store
    const serverAuth = await loginCredentialsOnServer({
      email: cleanEmail,
      password: cleanPassword,
    });

    if (serverAuth.ok && serverAuth.account) {
      const acc = serverAuth.account;
      let signedInFbUid = auth.currentUser?.uid || firebaseUser?.uid || null;
      let signedInIsAdmin = isAdmin;

      pendingRoleRef.current = acc.role;
      suppressAutoSyncRef.current = true;
      try {
        if (!signedInFbUid) {
          try {
            googleAuthProvider.setCustomParameters({ prompt: 'select_account' });
            const popupRes = await signInWithPopup(auth, googleAuthProvider);
            signedInFbUid = popupRes.user.uid;
            const synced = await syncUserDoc(popupRes.user, acc.role);
            signedInIsAdmin = synced.effectiveAdmin;
          } catch (err) {
            const formatted = formatFirebaseAuthError(
              err,
              'Click Continue with Google to open your portal.'
            );
            return {
              ok: false,
              needsGooglePopup: true,
              error:
                formatted.code === 'auth/popup-blocked'
                  ? `Credentials verified for ${acc.email}. Click Continue with Google below to open your portal.`
                  : formatted.message,
            };
          }
        }

        if (!signedInIsAdmin && signedInFbUid !== acc.uid) {
          return {
            ok: false,
            needsAdminGoogle: true,
            error: `Signed in as ${auth.currentUser?.email || firebaseUser?.email || 'another account'}. To switch into ${acc.email} during testing, connect the Admin Google session${ADMIN_EMAIL ? ` (${ADMIN_EMAIL})` : ''}.`,
          };
        }
      } finally {
        pendingRoleRef.current = null;
        suppressAutoSyncRef.current = false;
      }

      if (acc.role === 'provider') {
        let prov = await loadProviderDocByUid(acc.uid);
        if (!prov) {
          prov =
            params.providers.find(
              (p) => p.uid === acc.uid || (p.loginEmail || '').toLowerCase() === cleanEmail
            ) || null;
        }
        if (!prov) {
          return {
            ok: false,
            error: 'Worker credentials verified, but provider profile was not found in Firestore. Please complete Worker Registration.',
          };
        }
        if (signedInFbUid === prov.uid && !signedInIsAdmin) {
          setImpersonatedProvider(null);
          setImpersonatedCustomer(null);
          setOwnProviderProfile(prov);
          setActiveRoleState('provider');
        } else {
          impersonateWorker(prov);
        }
        return { ok: true, role: 'provider', uid: prov.uid, provider: prov };
      }

      // Customer account
      if (signedInFbUid === acc.uid && !signedInIsAdmin) {
        setImpersonatedCustomer(null);
        setImpersonatedProvider(null);
        setActiveRoleState('customer');
        return { ok: true, role: 'customer', uid: acc.uid };
      }
      const { user, contact } = await fetchUserAccountByUid(acc.uid);
      const resolvedCustomer: UserAccount = user || {
        uid: acc.uid,
        fullName: acc.fullName,
        role: 'customer',
        city: 'Karachi',
        area: 'DHA',
        savedProviderIds: [],
        isSuspended: false,
      };
      impersonateCustomer(resolvedCustomer, contact);
      return { ok: true, role: 'customer', uid: acc.uid, customer: resolvedCustomer };
    }

    // 2. Fallback check against demo workers when configured via VITE_WORKER_DEMO_PASSCODE
    const matchedDemo = params.providers.find(
      (p) => (p.loginEmail || '').toLowerCase() === cleanEmail
    );
    if (matchedDemo) {
      const expectedCode = matchedDemo.demoCode || WORKER_DEMO_PASSCODE;
      if (!expectedCode || cleanPassword.trim() !== expectedCode) {
        return {
          ok: false,
          error: expectedCode
            ? `Incorrect password for ${matchedDemo.fullName}. Use the demo worker passcode: ${expectedCode}`
            : `No credential session stored in this browser for ${matchedDemo.fullName}. Please register or sign in with Google.`,
        };
      }

      let currentFbUser = auth.currentUser || firebaseUser;
      let currentAdmin = isAdmin;

      if (!currentFbUser) {
        suppressAutoSyncRef.current = true;
        try {
          googleAuthProvider.setCustomParameters({ prompt: 'select_account' });
          const result = await signInWithPopup(auth, googleAuthProvider);
          currentFbUser = result.user;
          const synced = await syncUserDoc(result.user, 'provider');
          currentAdmin = synced.effectiveAdmin;
        } catch (err) {
          const formatted = formatFirebaseAuthError(
            err,
            'Google session verification is required to test demo worker portals.'
          );
          return {
            ok: false,
            needsGooglePopup: true,
            error:
              formatted.code === 'auth/popup-blocked'
                ? `Passcode verified for ${matchedDemo.fullName}. Click Continue with Google below to open their portal.`
                : formatted.message,
          };
        } finally {
          suppressAutoSyncRef.current = false;
        }
      }

      if (!currentAdmin) {
        return {
          ok: false,
          needsAdminGoogle: true,
          error: `Signed in as ${currentFbUser.email || 'a standard user'}. To test live Firebase actions for ${matchedDemo.fullName} (${matchedDemo.loginEmail}), switch to the Admin Google session${ADMIN_EMAIL ? ` (${ADMIN_EMAIL})` : ''}, or register your own Worker Email & Password.`,
        };
      }

      impersonateWorker(matchedDemo);
      return { ok: true, role: 'provider', uid: matchedDemo.uid, provider: matchedDemo };
    }

    return {
      ok: false,
      error:
        'No matching account found with that email and password. Please register first or verify your password.',
    };
  };

  const signInWithWorkerCredentials = async (params: {
    email: string;
    passcode: string;
    providers: ProviderProfile[];
  }): Promise<CredentialSignInResult> => {
    return signInWithEmailPasswordAccount({
      email: params.email,
      password: params.passcode,
      expectedRole: 'provider',
      providers: params.providers,
    });
  };

  const signOut = async () => {
    await firebaseSignOut(auth);
    setUserAccount(null);
    setPrivateContact(null);
    setOwnProviderProfile(null);
    setImpersonatedProvider(null);
    setImpersonatedCustomer(null);
    setImpersonatedCustomerContact(null);
    setNotifications([]);
    setActiveRoleState('customer');
  };

  const refreshUserAccount = async () => {
    if (impersonatedCustomer?.uid) {
      const { user, contact } = await fetchUserAccountByUid(impersonatedCustomer.uid);
      if (user) setImpersonatedCustomer(user);
      if (contact) setImpersonatedCustomerContact(contact);
      return;
    }
    if (firebaseUser) {
      await syncUserDoc(firebaseUser);
    }
  };

  const toggleSavedProvider = async (providerId: string) => {
    if (!firebaseUser || !effectiveCustomerUid || !effectiveCustomerAccount) return;
    const current = effectiveCustomerAccount.savedProviderIds || [];
    const exists = current.includes(providerId);
    const next = exists
      ? current.filter((id) => id !== providerId)
      : [...current, providerId].slice(0, 50);
    if (impersonatedCustomer) {
      setImpersonatedCustomer({ ...impersonatedCustomer, savedProviderIds: next });
    } else if (userAccount) {
      setUserAccount({ ...userAccount, savedProviderIds: next });
    }
    await updateUserProfile(effectiveCustomerUid, { savedProviderIds: next });
  };

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        authReady,
        userAccount,
        privateContact,
        ownProviderProfile,
        activeRole,
        isAdmin,
        impersonatedProvider,
        impersonatedCustomer,
        impersonatedCustomerContact,
        effectiveProviderUid,
        effectiveCustomerUid,
        effectiveCustomerAccount,
        effectiveCustomerContact,
        notifications,
        platformSettings,
        authError,
        signInWithGoogle,
        signInWithWorkerCredentials,
        signInWithEmailPasswordAccount,
        registerCustomerWithEmailPassword,
        registerProviderWithEmailPassword,
        impersonateWorker,
        impersonateCustomer,
        signOut,
        refreshUserAccount,
        refreshProviderProfile,
        refreshPlatformSettings,
        setActiveRole,
        toggleSavedProvider,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
