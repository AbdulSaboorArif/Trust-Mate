import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db } from './firebase';
import { handleFirestoreError, OperationType } from './firestoreErrors';
import { ADMIN_EMAIL, calculateCommissionSplit, DEFAULT_COMMISSION_RATE_PCT } from './constants';
import {
  AuditLogRecord,
  BookingRecord,
  BookingStatus,
  ChatMessage,
  ComplaintRecord,
  NotificationRecord,
  PaymentMethod,
  PaymentStatus,
  PlatformSettings,
  PricingMode,
  ProviderProfile,
  ProviderServiceItem,
  ProviderVerification,
  ReviewRecord,
  ServiceCategory,
  UserAccount,
  UserPrivateContact,
  UserRole,
  VerificationStatus,
} from './types';
import { SEED_CATEGORIES, SEED_PROVIDERS, SEED_REVIEWS, SEED_SERVICES } from './seedData';

export function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now()}-${rand}`;
}

const ensureUserInFlight = new Map<
  string,
  Promise<{ user: UserAccount; contact: UserPrivateContact | null }>
>();

function clampStr(val: string | undefined, fallback: string, minLen: number, maxLen: number): string {
  const cleaned = (val ?? '').trim();
  const base = cleaned.length >= minLen ? cleaned : fallback;
  return base.slice(0, maxLen);
}

export async function ensureUserAccount(params: {
  uid: string;
  email: string;
  displayName: string;
  defaultRole?: UserRole;
  city?: string;
  area?: string;
  phone?: string;
}): Promise<{ user: UserAccount; contact: UserPrivateContact | null }> {
  const existingPromise = ensureUserInFlight.get(params.uid);
  if (existingPromise) {
    return existingPromise;
  }

  const run = (async (): Promise<{ user: UserAccount; contact: UserPrivateContact | null }> => {
    const userRef = doc(db, 'users', params.uid);
    const contactRef = doc(db, 'users', params.uid, 'private', 'contact');
    const safeEmail = clampStr(params.email, `${params.uid}@trustmate.pk`, 3, 160);
    const safeName = clampStr(params.displayName, 'TrustMate Member', 2, 100);
    const safeCity = clampStr(params.city, 'Karachi', 2, 60);
    const safeArea = clampStr(params.area, 'DHA', 2, 80);
    const safePhone = clampStr(params.phone, '+923000000000', 7, 24);
    const isBootAdmin = Boolean(ADMIN_EMAIL) && safeEmail.toLowerCase() === ADMIN_EMAIL.toLowerCase();

    try {
      const snap = await getDoc(userRef);
      let user: UserAccount;

      if (!snap.exists()) {
        const assignedRole: UserRole = isBootAdmin
          ? 'admin'
          : params.defaultRole === 'provider'
            ? 'provider'
            : 'customer';
        user = {
          uid: params.uid,
          fullName: safeName,
          role: assignedRole === 'admin' ? 'customer' : assignedRole,
          city: safeCity,
          area: safeArea,
          savedProviderIds: [],
          isSuspended: false,
        };
        // Note: security rules enforce role in ['customer','provider'] on user self-create;
        // Super Admin privileges are authorized by verified ADMIN_EMAIL or /admins/{uid}.
        await setDoc(userRef, {
          ...user,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        if (isBootAdmin) {
          user.role = 'admin';
        }
      } else {
        user = snap.data() as UserAccount;
        if (isBootAdmin) {
          user = { ...user, role: 'admin' };
        }
      }

      const contactSnap = await getDoc(contactRef);
      let contact: UserPrivateContact | null = null;
      if (!contactSnap.exists()) {
        contact = {
          uid: params.uid,
          email: safeEmail,
          phone: safePhone,
          defaultAddress: '',
        };
        await setDoc(contactRef, {
          ...contact,
          updatedAt: serverTimestamp(),
        });
      } else {
        contact = contactSnap.data() as UserPrivateContact;
      }

      return { user, contact };
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${params.uid}`);
    }
  })();

  ensureUserInFlight.set(params.uid, run);
  try {
    return await run;
  } finally {
    ensureUserInFlight.delete(params.uid);
  }
}

export const FRESH_RESET_TAG = '2026-12-07-fresh-v1';

export async function fetchUserAccountByUid(uid: string): Promise<{
  user: UserAccount | null;
  contact: UserPrivateContact | null;
}> {
  try {
    const [userSnap, contactSnap] = await Promise.all([
      getDoc(doc(db, 'users', uid)),
      getDoc(doc(db, 'users', uid, 'private', 'contact')),
    ]);
    return {
      user: userSnap.exists() ? (userSnap.data() as UserAccount) : null,
      contact: contactSnap.exists() ? (contactSnap.data() as UserPrivateContact) : null,
    };
  } catch {
    return { user: null, contact: null };
  }
}

export async function updateUserProfile(
  uid: string,
  updates: Partial<Pick<UserAccount, 'fullName' | 'city' | 'area' | 'role' | 'savedProviderIds'>>,
  contactUpdates?: Partial<Pick<UserPrivateContact, 'phone' | 'defaultAddress'>> & { email?: string }
) {
  try {
    const userRef = doc(db, 'users', uid);
    const existingSnap = await getDoc(userRef);
    const payload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (updates.fullName !== undefined) {
      payload.fullName = clampStr(updates.fullName, 'TrustMate Member', 2, 100);
    }
    if (updates.city !== undefined) {
      payload.city = clampStr(updates.city, 'Karachi', 2, 60);
    }
    if (updates.area !== undefined) {
      payload.area = clampStr(updates.area, 'DHA', 2, 80);
    }
    if (updates.savedProviderIds !== undefined) {
      payload.savedProviderIds = updates.savedProviderIds.slice(0, 50);
    }
    if (updates.role === 'customer' || updates.role === 'provider') {
      payload.role = updates.role;
    }

    if (existingSnap.exists()) {
      await updateDoc(userRef, payload);
    } else {
      await setDoc(userRef, {
        uid,
        fullName: clampStr(updates.fullName, 'TrustMate Member', 2, 100),
        role: updates.role === 'provider' ? 'provider' : 'customer',
        city: clampStr(updates.city, 'Karachi', 2, 60),
        area: clampStr(updates.area, 'DHA', 2, 80),
        savedProviderIds: (updates.savedProviderIds || []).slice(0, 50),
        isSuspended: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    if (contactUpdates && Object.keys(contactUpdates).length > 0) {
      const contactRef = doc(db, 'users', uid, 'private', 'contact');
      const contactSnap = await getDoc(contactRef);
      const safeContactPayload: Record<string, unknown> = {
        updatedAt: serverTimestamp(),
      };
      if (contactUpdates.email !== undefined) {
        safeContactPayload.email = clampStr(contactUpdates.email, `${uid}@trustmate.pk`, 3, 160);
      }
      if (contactUpdates.phone !== undefined) {
        safeContactPayload.phone = clampStr(contactUpdates.phone, '+923000000000', 7, 24);
      }
      if (contactUpdates.defaultAddress !== undefined) {
        safeContactPayload.defaultAddress = contactUpdates.defaultAddress.trim().slice(0, 300);
      }

      if (contactSnap.exists()) {
        await updateDoc(contactRef, safeContactPayload);
      } else {
        await setDoc(contactRef, {
          uid,
          email: clampStr(contactUpdates.email, `${uid}@trustmate.pk`, 3, 160),
          phone: clampStr(contactUpdates.phone, '+923000000000', 7, 24),
          defaultAddress: (contactUpdates.defaultAddress || '').trim().slice(0, 300),
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function fetchPlatformSettings(): Promise<PlatformSettings> {
  try {
    const snap = await getDoc(doc(db, 'platform_settings', 'global'));
    if (snap.exists()) {
      return snap.data() as PlatformSettings;
    }
    return {
      commissionRatePct: DEFAULT_COMMISSION_RATE_PCT,
      supportEmail: 'support@trustmate.pk',
      supportPhone: '+92 21 3580 1122',
      whatsappEnabled: true,
    };
  } catch {
    return {
      commissionRatePct: DEFAULT_COMMISSION_RATE_PCT,
      supportEmail: 'support@trustmate.pk',
      supportPhone: '+92 21 3580 1122',
      whatsappEnabled: true,
    };
  }
}

export async function fetchMarketplaceCatalog(): Promise<{
  categories: ServiceCategory[];
  providers: ProviderProfile[];
  reviews: ReviewRecord[];
  services: ProviderServiceItem[];
  isFromDatabase: boolean;
  needsCatalogSync: boolean;
}> {
  try {
    const [catSnap, provSnap, revSnap, srvSnap] = await Promise.all([
      getDocs(query(collection(db, 'categories'), orderBy('sortOrder', 'asc'), limit(30))),
      getDocs(query(collection(db, 'providers'), limit(300))),
      getDocs(query(collection(db, 'reviews'), limit(120))),
      getDocs(query(collection(db, 'provider_services'), limit(180))),
    ]);

    const dbCategories = catSnap.docs.map((d) => {
      const cat = { ...d.data(), id: d.id } as ServiceCategory;
      const seedMatch = SEED_CATEGORIES.find((s) => s.id === cat.id || s.slug === cat.slug);
      return {
        ...cat,
        imageUrl: cat.imageUrl || seedMatch?.imageUrl || '',
      };
    });

    const dbProviders = provSnap.docs.map((d) => {
      const raw = { ...d.data(), uid: d.id } as ProviderProfile;
      const seedMatch = SEED_PROVIDERS.find((s) => s.uid === raw.uid);
      return seedMatch
        ? {
            ...raw,
            categoryIds: seedMatch.categoryIds,
            loginEmail: raw.loginEmail || seedMatch.loginEmail,
            phone: raw.phone || seedMatch.phone,
            demoCode: raw.demoCode || seedMatch.demoCode,
          }
        : raw;
    });

    const dbReviews = revSnap.docs.map((d) => ({ ...d.data(), id: d.id }) as ReviewRecord);
    const dbServices = srvSnap.docs.map((d) => ({ ...d.data(), id: d.id }) as ProviderServiceItem);

    const dbProviderIds = new Set(dbProviders.map((p) => p.uid));
    const missingSeedProviders = SEED_PROVIDERS.filter((s) => !dbProviderIds.has(s.uid));
    const mergedProviders =
      dbProviders.length > 0 ? [...dbProviders, ...missingSeedProviders] : SEED_PROVIDERS;

    const dbCategoryIds = new Set(dbCategories.map((c) => c.id));
    const mergedCategories =
      dbCategories.length > 0
        ? [...dbCategories, ...SEED_CATEGORIES.filter((s) => !dbCategoryIds.has(s.id))]
        : SEED_CATEGORIES;

    const dbServiceIds = new Set(dbServices.map((s) => s.id));
    const mergedServices =
      dbServices.length > 0
        ? [...dbServices, ...SEED_SERVICES.filter((s) => !dbServiceIds.has(s.id))]
        : SEED_SERVICES;

    const dbReviewIds = new Set(dbReviews.map((r) => r.id));
    const mergedReviews =
      dbReviews.length > 0
        ? [...dbReviews, ...SEED_REVIEWS.filter((s) => !dbReviewIds.has(s.id))]
        : SEED_REVIEWS;

    const hasAllSeedsInDb = SEED_PROVIDERS.every((s) => {
      const match = provSnap.docs.find((d) => d.id === s.uid)?.data() as
        | Partial<ProviderProfile>
        | undefined;
      return Boolean(match?.loginEmail && match?.phone);
    });

    const hasDbData = dbCategories.length > 0 || dbProviders.length > 0;
    return {
      categories: mergedCategories,
      providers: mergedProviders,
      reviews: mergedReviews,
      services: mergedServices,
      isFromDatabase: hasDbData,
      needsCatalogSync: !hasDbData || !hasAllSeedsInDb || dbCategories.length < SEED_CATEGORIES.length,
    };
  } catch (error) {
    console.warn('Falling back to baseline catalog read:', error);
    return {
      categories: SEED_CATEGORIES,
      providers: SEED_PROVIDERS,
      reviews: SEED_REVIEWS,
      services: SEED_SERVICES,
      isFromDatabase: false,
      needsCatalogSync: true,
    };
  }
}

async function fetchDocsMapByIds(
  collectionName: string,
  ids: string[]
): Promise<Map<string, Record<string, unknown>>> {
  const snaps = await Promise.all(ids.map((id) => getDoc(doc(db, collectionName, id))));
  const map = new Map<string, Record<string, unknown>>();
  for (const snap of snaps) {
    if (snap.exists()) {
      map.set(snap.id, snap.data() as Record<string, unknown>);
    }
  }
  return map;
}

export async function seedMarketplaceCatalog(adminUid: string): Promise<void> {
  try {
    const categoryIds = SEED_CATEGORIES.map((c) => c.id);
    const providerIds = SEED_PROVIDERS.map((p) => p.uid);
    const serviceIds = SEED_SERVICES.map((s) => s.id);
    const reviewIds = SEED_REVIEWS.map((r) => r.id);

    const [catMap, provMap, srvMap, revMap, userMap, existingSettingsSnap] = await Promise.all([
      fetchDocsMapByIds('categories', categoryIds),
      fetchDocsMapByIds('providers', providerIds),
      fetchDocsMapByIds('provider_services', serviceIds),
      fetchDocsMapByIds('reviews', reviewIds),
      fetchDocsMapByIds('users', providerIds),
      getDoc(doc(db, 'platform_settings', 'global')),
    ]);

    const existingSettings = existingSettingsSnap.exists()
      ? (existingSettingsSnap.data() as Partial<PlatformSettings>)
      : null;

    const batch = writeBatch(db);

    for (const cat of SEED_CATEGORIES) {
      const ref = doc(db, 'categories', cat.id);
      const prev = catMap.get(cat.id);
      batch.set(ref, {
        id: cat.id,
        name: cat.name,
        slug: cat.slug,
        description: cat.description,
        startingPricePkr: cat.startingPricePkr,
        iconName: cat.iconName,
        imageUrl: cat.imageUrl || '',
        isActive: cat.isActive,
        sortOrder: cat.sortOrder,
        createdAt: prev?.createdAt ?? serverTimestamp(),
      });
    }

    for (const prov of SEED_PROVIDERS) {
      const provRef = doc(db, 'providers', prov.uid);
      const prevProv = provMap.get(prov.uid);
      batch.set(provRef, {
        uid: prov.uid,
        fullName: prov.fullName,
        photoUrl: prov.photoUrl || '',
        headline: prov.headline,
        bio: prov.bio,
        primaryCategory: prov.primaryCategory,
        categoryIds: prov.categoryIds,
        skills: prov.skills,
        experienceYears: prov.experienceYears,
        city: prov.city,
        areas: prov.areas,
        workingHours: prov.workingHours,
        availableDays: prov.availableDays,
        isAvailable: prov.isAvailable,
        pricingType: prov.pricingType,
        startingPricePkr: prov.startingPricePkr,
        verificationStatus: prov.verificationStatus,
        ratingAvg: prov.ratingAvg,
        reviewCount: prov.reviewCount,
        completedJobs: prov.completedJobs,
        loginEmail: prov.loginEmail || '',
        phone: prov.phone || '',
        demoCode: prov.demoCode || '',
        createdAt: prevProv?.createdAt ?? serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const userRef = doc(db, 'users', prov.uid);
      const prevUser = userMap.get(prov.uid);
      batch.set(userRef, {
        uid: prov.uid,
        fullName: prov.fullName,
        role: 'provider' as const,
        city: prov.city,
        area: prov.areas[0] || 'DHA',
        savedProviderIds: Array.isArray(prevUser?.savedProviderIds)
          ? (prevUser.savedProviderIds as string[])
              .filter((x): x is string => typeof x === 'string')
              .slice(0, 50)
          : [],
        isSuspended: false,
        createdAt: prevUser?.createdAt ?? serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      batch.set(doc(db, 'users', prov.uid, 'private', 'contact'), {
        uid: prov.uid,
        email: prov.loginEmail || `${prov.uid}@trustmate.pk`,
        phone: prov.phone || '+92 300 0000000',
        defaultAddress: `${prov.areas[0] || 'Main Sector'}, ${prov.city}`,
        updatedAt: serverTimestamp(),
      });
    }

    for (const srv of SEED_SERVICES) {
      const { id: srvId, ...srvFields } = srv;
      const srvRef = doc(db, 'provider_services', srvId);
      const prevSrv = srvMap.get(srvId);
      batch.set(srvRef, {
        ...srvFields,
        createdAt: prevSrv?.createdAt ?? serverTimestamp(),
      });
    }

    for (const rev of SEED_REVIEWS) {
      const { id: revId, ...revFields } = rev;
      const revRef = doc(db, 'reviews', revId);
      const prevRev = revMap.get(revId);
      batch.set(revRef, {
        ...revFields,
        createdAt: prevRev?.createdAt ?? serverTimestamp(),
      });
    }

    const rawCommission = existingSettings?.commissionRatePct;
    const safeCommission =
      typeof rawCommission === 'number' && rawCommission >= 0 && rawCommission <= 50
        ? rawCommission
        : DEFAULT_COMMISSION_RATE_PCT;
    const rawEmail = existingSettings?.supportEmail;
    const safeEmail =
      typeof rawEmail === 'string' && rawEmail.length >= 3 && rawEmail.length <= 120
        ? rawEmail
        : 'support@trustmate.pk';
    const rawPhone = existingSettings?.supportPhone;
    const safePhone =
      typeof rawPhone === 'string' && rawPhone.length >= 7 && rawPhone.length <= 24
        ? rawPhone
        : '+92 21 3580 1122';

    const cleanSettingsPayload: Record<string, unknown> = {
      commissionRatePct: safeCommission,
      supportEmail: safeEmail,
      supportPhone: safePhone,
      whatsappEnabled:
        typeof existingSettings?.whatsappEnabled === 'boolean'
          ? existingSettings.whatsappEnabled
          : true,
      updatedAt: serverTimestamp(),
    };
    if (
      typeof existingSettings?.freshResetTag === 'string' &&
      existingSettings.freshResetTag.length > 0 &&
      existingSettings.freshResetTag.length <= 80
    ) {
      cleanSettingsPayload.freshResetTag = existingSettings.freshResetTag;
    }

    batch.set(doc(db, 'platform_settings', 'global'), cleanSettingsPayload);
    batch.set(doc(db, 'audit_logs', makeId('log')), {
      actorUid: adminUid,
      action: 'SYNC_MARKETPLACE_CATALOG',
      targetType: 'platform',
      targetId: 'global',
      summary: `Synchronized ${SEED_CATEGORIES.length} categories, ${SEED_PROVIDERS.length} verified workers with accounts, services, and reviews.`,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'seed_marketplace');
  }
}

async function deleteCollectionMatches(
  collectionName: string,
  shouldDelete: (id: string, data: Record<string, unknown>) => boolean = () => true
): Promise<number> {
  let deleted = 0;
  const snap = await getDocs(query(collection(db, collectionName), limit(450)));
  const targets = snap.docs.filter((d) => shouldDelete(d.id, d.data() as Record<string, unknown>));
  for (let i = 0; i < targets.length; i += 400) {
    const chunk = targets.slice(i, i + 400);
    const batch = writeBatch(db);
    chunk.forEach((d) => batch.delete(d.ref));
    await batch.commit();
    deleted += chunk.length;
  }
  return deleted;
}

export async function wipeOperationalQueuesAndTestData(
  adminUid: string,
  options: {
    fullReset?: boolean;
    idToken?: string;
    freshResetTag?: string;
  } = {}
): Promise<{ deletedCount: number }> {
  try {
    let deletedCount = 0;
    deletedCount += await deleteCollectionMatches('bookings');
    deletedCount += await deleteCollectionMatches('messages');
    deletedCount += await deleteCollectionMatches('notifications');
    deletedCount += await deleteCollectionMatches('complaints');

    if (options.fullReset) {
      const seedProviderIds = new Set(SEED_PROVIDERS.map((p) => p.uid));
      const seedReviewIds = new Set(SEED_REVIEWS.map((r) => r.id));
      const seedServiceIds = new Set(SEED_SERVICES.map((s) => s.id));

      deletedCount += await deleteCollectionMatches('provider_verifications');
      deletedCount += await deleteCollectionMatches('reviews', (id) => !seedReviewIds.has(id));
      deletedCount += await deleteCollectionMatches(
        'provider_services',
        (id) => !seedServiceIds.has(id)
      );
      deletedCount += await deleteCollectionMatches('providers', (id) => !seedProviderIds.has(id));

      const usersSnap = await getDocs(query(collection(db, 'users'), limit(450)));
      const nonSeedUsers = usersSnap.docs.filter((d) => {
        const data = d.data() as Record<string, unknown>;
        return d.id !== adminUid && data.role !== 'admin' && !seedProviderIds.has(d.id);
      });
      await Promise.all(
        nonSeedUsers.map((u) => deleteDoc(doc(db, 'users', u.id, 'private', 'contact')).catch(() => {}))
      );
      for (let i = 0; i < nonSeedUsers.length; i += 400) {
        const chunk = nonSeedUsers.slice(i, i + 400);
        const batch = writeBatch(db);
        chunk.forEach((d) => batch.delete(d.ref));
        await batch.commit();
        deletedCount += chunk.length;
      }

      if (options.idToken) {
        await fetch('/api/auth/reset-test-accounts', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${options.idToken}`,
          },
        }).catch(() => {});
      }
    }

    const existingSettingsSnap = await getDoc(doc(db, 'platform_settings', 'global')).catch(() => null);
    const existingSettings = existingSettingsSnap?.exists()
      ? (existingSettingsSnap.data() as Partial<PlatformSettings>)
      : null;

    await setDoc(doc(db, 'platform_settings', 'global'), {
      commissionRatePct:
        typeof existingSettings?.commissionRatePct === 'number'
          ? existingSettings.commissionRatePct
          : DEFAULT_COMMISSION_RATE_PCT,
      supportEmail: existingSettings?.supportEmail || 'support@trustmate.pk',
      supportPhone: existingSettings?.supportPhone || '+92 21 3580 1122',
      whatsappEnabled:
        typeof existingSettings?.whatsappEnabled === 'boolean'
          ? existingSettings.whatsappEnabled
          : true,
      freshResetTag: options.freshResetTag || FRESH_RESET_TAG,
      updatedAt: serverTimestamp(),
    });

    await setDoc(doc(db, 'audit_logs', makeId('log')), {
      actorUid: adminUid,
      action: options.fullReset ? 'FULL_FRESH_RESET' : 'CLEAR_OPERATIONAL_QUEUES',
      targetType: 'platform',
      targetId: 'global',
      summary: options.fullReset
        ? `Cleared ${deletedCount} queued bookings, messages, notifications, complaints, and custom test records for a fresh start.`
        : `Cleared ${deletedCount} queued bookings, messages, notifications, and complaints.`,
      createdAt: serverTimestamp(),
    });

    return { deletedCount };
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'wipe_operational_queues');
  }
}

export async function uploadCnicCopyImage(
  file: File
): Promise<{ imageUrl: string; fileName: string }> {
  const maxBytes = 10 * 1024 * 1024;
  if (file.size === 0) {
    throw new Error('Selected image file is empty.');
  }
  if (file.size > maxBytes) {
    throw new Error('CNIC copy image must be 10 MB or smaller.');
  }
  const rawExt = file.name.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
  const allowed = new Set(['jpg', 'jpeg', 'png', 'webp']);
  const ext = allowed.has(rawExt) ? rawExt : 'jpg';

  try {
    const resp = await fetch('/api/uploads/image', {
      method: 'POST',
      headers: {
        'Content-Type': file.type && file.type.startsWith('image/') ? file.type : 'image/jpeg',
        'X-File-Ext': ext,
      },
      body: file,
    });
    const isJson = resp.headers.get('content-type')?.includes('application/json');
    if (resp.status === 404 || resp.status === 405 || !isJson) {
      return { imageUrl: '', fileName: file.name.slice(0, 120) };
    }

    const json = (await resp.json().catch(() => ({}))) as {
      imageUrl?: string;
      fileName?: string;
      error?: string;
    };
    if (!resp.ok || !json.imageUrl || !json.fileName) {
      throw new Error(json.error || 'Unable to upload CNIC image.');
    }
    return { imageUrl: json.imageUrl, fileName: json.fileName };
  } catch (err) {
    if (err instanceof TypeError) {
      return { imageUrl: '', fileName: file.name.slice(0, 120) };
    }
    throw err;
  }
}

export async function registerOrUpdateProviderProfile(params: {
  uid: string;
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
  isExistingProvider: boolean;
}) {
  try {
    const provRef = doc(db, 'providers', params.uid);
    const verRef = doc(db, 'provider_verifications', params.uid);
    const userRef = doc(db, 'users', params.uid);

    const safeFullName = clampStr(params.profile.fullName, 'TrustMate Technician', 2, 100);
    const safePhotoUrl = (params.profile.photoUrl || '').trim().slice(0, 500);
    const safeHeadline = clampStr(params.profile.headline, 'Home Service Technician', 4, 140);
    const safeBio = clampStr(params.profile.bio, 'Verified TrustMate home services technician.', 10, 1200);
    const safePrimaryCategory = clampStr(params.profile.primaryCategory, 'General Maintenance', 2, 80);
    const safeCity = clampStr(params.profile.city, 'Karachi', 2, 60);
    const safeAreas = (params.profile.areas.length > 0 ? params.profile.areas : ['DHA'])
      .map((a) => a.trim())
      .filter((a) => a.length >= 2)
      .slice(0, 15);
    const finalAreas = safeAreas.length > 0 ? safeAreas : ['DHA'];
    const safePhone = clampStr(params.profile.phone || params.verification.contactPhone, '+923000000000', 7, 24);
    const safeLoginEmail = clampStr(params.profile.loginEmail, `${params.uid}@trustmate.pk`, 3, 160);
    const safeWorkingHours = clampStr(params.profile.workingHours, '09:00 AM - 07:00 PM', 3, 80);
    const safeCnic = clampStr(params.verification.cnicNumber, '00000-0000000-0', 13, 20);
    const safeCnicYear = clampStr(params.verification.cnicIssuanceYear, '2020', 4, 10);
    const safeAddress = clampStr(params.verification.residentialAddress, 'Main City Address', 5, 300);

    const existingProvSnap = await getDoc(provRef);
    const provExists = params.isExistingProvider || existingProvSnap.exists();

    if (!provExists) {
      await setDoc(provRef, {
        uid: params.uid,
        fullName: safeFullName,
        photoUrl: safePhotoUrl,
        headline: safeHeadline,
        bio: safeBio,
        primaryCategory: safePrimaryCategory,
        categoryIds: params.profile.categoryIds.slice(0, 5),
        skills: params.profile.skills.slice(0, 12),
        experienceYears: Math.min(60, Math.max(0, Number(params.profile.experienceYears) || 1)),
        city: safeCity,
        areas: finalAreas,
        workingHours: safeWorkingHours,
        availableDays: params.profile.availableDays.slice(0, 7),
        isAvailable: params.profile.isAvailable,
        pricingType: params.profile.pricingType,
        startingPricePkr: Math.max(0, Number(params.profile.startingPricePkr) || 0),
        loginEmail: safeLoginEmail,
        phone: safePhone,
        verificationStatus: 'Pending Verification',
        ratingAvg: 0,
        reviewCount: 0,
        completedJobs: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const safeUpdates: Record<string, unknown> = {
        fullName: safeFullName,
        photoUrl: safePhotoUrl,
        headline: safeHeadline,
        bio: safeBio,
        primaryCategory: safePrimaryCategory,
        categoryIds: params.profile.categoryIds.slice(0, 5),
        skills: params.profile.skills.slice(0, 12),
        experienceYears: Math.min(60, Math.max(0, Number(params.profile.experienceYears) || 1)),
        city: safeCity,
        areas: finalAreas,
        workingHours: safeWorkingHours,
        availableDays: params.profile.availableDays.slice(0, 7),
        isAvailable: params.profile.isAvailable,
        pricingType: params.profile.pricingType,
        startingPricePkr: Math.max(0, Number(params.profile.startingPricePkr) || 0),
        phone: safePhone,
        updatedAt: serverTimestamp(),
      };
      await updateDoc(provRef, safeUpdates);
    }

    const existingVer = await getDoc(verRef);
    if (!existingVer.exists()) {
      await setDoc(verRef, {
        providerId: params.uid,
        cnicNumber: safeCnic,
        cnicIssuanceYear: safeCnicYear,
        cnicFrontImageUrl: (params.verification.cnicFrontImageUrl || '').slice(0, 500),
        cnicBackImageUrl: (params.verification.cnicBackImageUrl || '').slice(0, 500),
        residentialAddress: safeAddress,
        contactPhone: safePhone,
        status: 'Pending Verification',
        submittedAt: serverTimestamp(),
      });
    } else {
      const currentStatus = existingVer.data().status as VerificationStatus;
      if (currentStatus === 'Pending Verification' || currentStatus === 'Rejected') {
        await updateDoc(verRef, {
          cnicNumber: safeCnic,
          cnicIssuanceYear: safeCnicYear,
          cnicFrontImageUrl: (
            params.verification.cnicFrontImageUrl ||
            existingVer.data().cnicFrontImageUrl ||
            ''
          ).slice(0, 500),
          cnicBackImageUrl: (
            params.verification.cnicBackImageUrl ||
            existingVer.data().cnicBackImageUrl ||
            ''
          ).slice(0, 500),
          residentialAddress: safeAddress,
          contactPhone: safePhone,
          status: 'Pending Verification',
        });
      }
    }

    const existingUserSnap = await getDoc(userRef);
    if (existingUserSnap.exists()) {
      await updateDoc(userRef, {
        fullName: safeFullName,
        role: 'provider',
        city: safeCity,
        area: finalAreas[0],
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(userRef, {
        uid: params.uid,
        fullName: safeFullName,
        role: 'provider',
        city: safeCity,
        area: finalAreas[0],
        savedProviderIds: [],
        isSuspended: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const contactRef = doc(db, 'users', params.uid, 'private', 'contact');
    const existingContact = await getDoc(contactRef);
    if (!existingContact.exists()) {
      await setDoc(contactRef, {
        uid: params.uid,
        email: safeLoginEmail,
        phone: safePhone,
        defaultAddress: safeAddress,
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(contactRef, {
        email: safeLoginEmail,
        phone: safePhone,
        defaultAddress: safeAddress,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `providers/${params.uid}`);
  }
}

export async function addProviderService(service: Omit<ProviderServiceItem, 'id' | 'createdAt'>) {
  const id = makeId('srv');
  try {
    await setDoc(doc(db, 'provider_services', id), {
      ...service,
      createdAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `provider_services/${id}`);
  }
}

export async function checkOverlappingBooking(
  providerId: string,
  scheduledDate: string,
  scheduledSlot: string,
  excludeBookingId?: string
): Promise<boolean> {
  try {
    const q = query(
      collection(db, 'bookings'),
      where('providerId', '==', providerId),
      where('scheduledDate', '==', scheduledDate),
      limit(25)
    );
    const snap = await getDocs(q);
    return snap.docs.some((docSnap) => {
      if (excludeBookingId && docSnap.id === excludeBookingId) return false;
      const data = docSnap.data() as BookingRecord;
      const activeStatuses: BookingStatus[] = ['Accepted', 'In Progress'];
      return data.scheduledSlot === scheduledSlot && activeStatuses.includes(data.status);
    });
  } catch {
    return false;
  }
}

export async function dispatchNotification(params: {
  recipientUid: string;
  recipientPhone?: string;
  title: string;
  message: string;
  type: NotificationRecord['type'];
  relatedBookingId?: string;
}) {
  let channel: NotificationRecord['channel'] = 'in_app';
  if (params.recipientPhone) {
    try {
      const resp = await fetch('/api/whatsapp/notify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          recipientPhone: params.recipientPhone,
          message: `[TrustMate] ${params.title}: ${params.message}`,
          bookingId: params.relatedBookingId,
        }),
      });
      if (resp.ok) {
        const json = (await resp.json()) as { mode?: NotificationRecord['channel'] };
        if (json.mode === 'whatsapp_cloud' || json.mode === 'whatsapp_simulated') {
          channel = json.mode;
        }
      }
    } catch {
      channel = 'in_app';
    }
  }

  const notifId = makeId('notif');
  try {
    await setDoc(doc(db, 'notifications', notifId), {
      recipientUid: params.recipientUid,
      title: params.title.slice(0, 120),
      message: params.message.slice(0, 400),
      type: params.type,
      relatedBookingId: params.relatedBookingId || '',
      channel,
      isRead: false,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    console.warn('Notification write warning:', error);
  }
}

export async function uploadWorkVideo(file: File): Promise<{ videoUrl: string; fileName: string }> {
  const maxBytes = 50 * 1024 * 1024;
  if (file.size === 0) {
    throw new Error('Selected video file is empty.');
  }
  if (file.size > maxBytes) {
    throw new Error('Video file exceeds the 50 MB upload limit. Please upload a shorter clip.');
  }
  const rawExt = file.name.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '') || 'mp4';
  const allowed = new Set(['mp4', 'webm', 'mov', 'm4v', 'ogg']);
  const ext = allowed.has(rawExt) ? rawExt : 'mp4';

  try {
    const resp = await fetch('/api/uploads/video', {
      method: 'POST',
      headers: {
        'Content-Type': file.type && file.type.startsWith('video/') ? file.type : 'video/mp4',
        'X-File-Ext': ext,
      },
      body: file,
    });
    const isJson = resp.headers.get('content-type')?.includes('application/json');
    if (resp.status === 404 || resp.status === 405 || !isJson) {
      return { videoUrl: '', fileName: file.name.slice(0, 180) };
    }

    const json = (await resp.json().catch(() => ({}))) as {
      videoUrl?: string;
      fileName?: string;
      error?: string;
    };
    if (!resp.ok || !json.videoUrl || !json.fileName) {
      throw new Error(json.error || 'Unable to upload work video.');
    }
    return { videoUrl: json.videoUrl, fileName: json.fileName };
  } catch (err) {
    if (err instanceof TypeError) {
      return { videoUrl: '', fileName: file.name.slice(0, 180) };
    }
    throw err;
  }
}

export function buildWhatsAppLink(phone: string, text: string): string {
  const digitsOnly = phone.replace(/[^\d]/g, '');
  let normalized = digitsOnly;
  if (digitsOnly.startsWith('0') && digitsOnly.length >= 10) {
    normalized = `92${digitsOnly.slice(1)}`;
  } else if (!digitsOnly.startsWith('92') && digitsOnly.length === 10) {
    normalized = `92${digitsOnly}`;
  }
  return `https://wa.me/${normalized}?text=${encodeURIComponent(text)}`;
}

export async function createCompanyServiceRequest(params: {
  customerId: string;
  customerName: string;
  customerPhone: string;
  customerCity: string;
  customerArea: string;
  customerAddress: string;
  categoryId: string;
  categoryName: string;
  serviceTitle: string;
  scheduledDate: string;
  scheduledSlot: string;
  problemDescription: string;
  videoUrl: string;
  videoFileName: string;
  photoNote?: string;
  paymentMethod: PaymentMethod;
  commissionRatePct: number;
}): Promise<string> {
  if (!params.videoUrl) {
    throw new Error('Please upload a short video of your work so the company can review and decide the rate.');
  }

  const bookingId = makeId('req');
  const nowIso = new Date().toISOString();

  try {
    await setDoc(doc(db, 'bookings', bookingId), {
      customerId: params.customerId,
      customerName: params.customerName.slice(0, 100),
      customerPhone: params.customerPhone.slice(0, 24),
      customerCity: params.customerCity.slice(0, 60),
      customerArea: params.customerArea.slice(0, 80),
      customerAddress: params.customerAddress.slice(0, 300),
      providerId: 'company-pending',
      providerName: 'Pending Company Assignment',
      categoryId: params.categoryId,
      categoryName: params.categoryName.slice(0, 80),
      serviceTitle: params.serviceTitle.slice(0, 120),
      scheduledDate: params.scheduledDate,
      scheduledSlot: params.scheduledSlot,
      problemDescription: params.problemDescription.slice(0, 1000),
      photoNote: (params.photoNote || '').slice(0, 300),
      videoUrl: params.videoUrl.slice(0, 500),
      videoFileName: params.videoFileName.slice(0, 200),
      requestType: 'company_managed',
      pricingMode: 'custom_quote',
      estimatedPricePkr: 0,
      quotedPricePkr: 0,
      finalPricePkr: 0,
      commissionRatePct: params.commissionRatePct,
      commissionAmountPkr: 0,
      providerEarningsPkr: 0,
      status: 'Pending Review',
      whatsappContacted: false,
      whatsappNote: '',
      assignedWorkerDetailsRevealed: false,
      assignedWorkerPhone: '',
      paymentMethod: params.paymentMethod,
      paymentStatus: 'Unpaid',
      paymentReference: '',
      statusHistory: [
        {
          status: 'Pending Review',
          changedBy: params.customerName,
          note: 'Submitted job details and work video for company rate review.',
          timestamp: nowIso,
        },
      ],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await dispatchNotification({
      recipientUid: params.customerId,
      recipientPhone: params.customerPhone,
      title: 'Work Video & Service Request Received',
      message: `TrustMate received your ${params.categoryName} request and work video. Our operations team will review the video and contact you on WhatsApp with the rate.`,
      type: 'booking',
      relatedBookingId: bookingId,
    });

    return bookingId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `bookings/${bookingId}`);
  }
}

export async function adminQuoteAndContactWhatsApp(params: {
  booking: BookingRecord;
  quotedPricePkr: number;
  whatsappNote: string;
  adminName: string;
}) {
  const split = calculateCommissionSplit(
    params.quotedPricePkr,
    bookingRate(params.booking)
  );
  const nextHistory = [
    ...params.booking.statusHistory,
    {
      status: 'Quote Sent' as BookingStatus,
      changedBy: params.adminName,
      note: `Company reviewed video and sent rate of Rs. ${split.finalPricePkr.toLocaleString('en-PK')} via WhatsApp. ${params.whatsappNote}`.trim(),
      timestamp: new Date().toISOString(),
    },
  ].slice(-20);

  try {
    await updateDoc(doc(db, 'bookings', params.booking.id), {
      quotedPricePkr: split.finalPricePkr,
      estimatedPricePkr: split.finalPricePkr,
      finalPricePkr: split.finalPricePkr,
      commissionAmountPkr: split.commissionAmountPkr,
      providerEarningsPkr: split.providerEarningsPkr,
      status: 'Quote Sent',
      whatsappContacted: true,
      whatsappNote: params.whatsappNote.slice(0, 500),
      statusHistory: nextHistory,
      updatedAt: serverTimestamp(),
    });

    await dispatchNotification({
      recipientUid: params.booking.customerId,
      recipientPhone: params.booking.customerPhone,
      title: 'Company Rate Quote Ready (WhatsApp)',
      message: `TrustMate reviewed your video for ${params.booking.serviceTitle}. Decided rate: Rs. ${split.finalPricePkr.toLocaleString('en-PK')}. ${params.whatsappNote || 'Please confirm if you are satisfied with the rate so we assign your verified worker.'}`,
      type: 'payment',
      relatedBookingId: params.booking.id,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `bookings/${params.booking.id}`);
  }
}

export async function customerApproveQuote(params: {
  booking: BookingRecord;
  customerName: string;
}) {
  const nextHistory = [
    ...params.booking.statusHistory,
    {
      status: 'Customer Approved' as BookingStatus,
      changedBy: params.customerName,
      note: `Customer approved quoted rate of Rs. ${params.booking.finalPricePkr.toLocaleString('en-PK')}. Awaiting company worker assignment.`,
      timestamp: new Date().toISOString(),
    },
  ].slice(-20);

  try {
    await updateDoc(doc(db, 'bookings', params.booking.id), {
      status: 'Customer Approved',
      statusHistory: nextHistory,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `bookings/${params.booking.id}`);
  }
}

export async function adminAssignWorkerToRequest(params: {
  adminUid: string;
  adminName: string;
  booking: BookingRecord;
  provider: ProviderProfile;
  workerPhone: string;
}) {
  if (params.provider.verificationStatus !== 'Verified') {
    throw new Error('Only CNIC-verified workers can be assigned to customer requests.');
  }
  const cleanPhone = params.workerPhone.trim() || '+92 300 0000000';
  const nextHistory = [
    ...params.booking.statusHistory,
    {
      status: 'Worker Assigned' as BookingStatus,
      changedBy: params.adminName,
      note: `Company assigned verified worker ${params.provider.fullName} and revealed complete worker details to customer.`,
      timestamp: new Date().toISOString(),
    },
  ].slice(-20);

  try {
    await updateDoc(doc(db, 'bookings', params.booking.id), {
      providerId: params.provider.uid,
      providerName: params.provider.fullName.slice(0, 100),
      assignedWorkerPhone: cleanPhone.slice(0, 24),
      assignedWorkerDetailsRevealed: true,
      status: 'Worker Assigned',
      statusHistory: nextHistory,
      updatedAt: serverTimestamp(),
    });

    await setDoc(doc(db, 'audit_logs', makeId('log')), {
      actorUid: params.adminUid,
      action: 'ASSIGN_WORKER_TO_REQUEST',
      targetType: 'booking',
      targetId: params.booking.id,
      summary: `Assigned verified worker ${params.provider.fullName} to request ${params.booking.id} at Rs. ${params.booking.finalPricePkr.toLocaleString('en-PK')}.`,
      createdAt: serverTimestamp(),
    });

    await Promise.all([
      dispatchNotification({
        recipientUid: params.booking.customerId,
        recipientPhone: params.booking.customerPhone,
        title: 'Verified Worker Assigned — Complete Details Unlocked',
        message: `${params.provider.fullName} (${params.provider.primaryCategory}, ${params.provider.experienceYears} yrs exp, Phone: ${cleanPhone}) has been assigned for ${params.booking.scheduledDate} (${params.booking.scheduledSlot}).`,
        type: 'booking',
        relatedBookingId: params.booking.id,
      }),
      dispatchNotification({
        recipientUid: params.provider.uid,
        title: 'New Company-Assigned Job',
        message: `TrustMate assigned you to ${params.booking.serviceTitle} for ${params.booking.customerName} in ${params.booking.customerArea}, ${params.booking.customerCity} (${params.booking.scheduledDate}). Payout: Rs. ${params.booking.providerEarningsPkr.toLocaleString('en-PK')}.`,
        type: 'booking',
        relatedBookingId: params.booking.id,
      }),
    ]);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `bookings/${params.booking.id}`);
  }
}

export async function createBookingRequest(params: {
  customerId: string;
  customerName: string;
  customerPhone: string;
  customerCity: string;
  customerArea: string;
  customerAddress: string;
  provider: ProviderProfile;
  categoryId: string;
  categoryName: string;
  serviceTitle: string;
  scheduledDate: string;
  scheduledSlot: string;
  problemDescription: string;
  photoNote?: string;
  pricingMode: PricingMode;
  estimatedPricePkr: number;
  paymentMethod: PaymentMethod;
  commissionRatePct: number;
}): Promise<string> {
  if (params.provider.verificationStatus !== 'Verified') {
    throw new Error('Only verified service providers can accept bookings on TrustMate.');
  }

  const hasOverlap = await checkOverlappingBooking(
    params.provider.uid,
    params.scheduledDate,
    params.scheduledSlot
  );
  if (hasOverlap) {
    throw new Error(
      `This provider already has a confirmed job on ${params.scheduledDate} during ${params.scheduledSlot}. Please pick another slot.`
    );
  }

  const split = calculateCommissionSplit(params.estimatedPricePkr, params.commissionRatePct);
  const bookingId = makeId('bk');
  const nowIso = new Date().toISOString();

  try {
    await setDoc(doc(db, 'bookings', bookingId), {
      customerId: params.customerId,
      customerName: params.customerName,
      customerPhone: params.customerPhone,
      customerCity: params.customerCity,
      customerArea: params.customerArea,
      customerAddress: params.customerAddress,
      providerId: params.provider.uid,
      providerName: params.provider.fullName,
      categoryId: params.categoryId,
      categoryName: params.categoryName,
      serviceTitle: params.serviceTitle,
      scheduledDate: params.scheduledDate,
      scheduledSlot: params.scheduledSlot,
      problemDescription: params.problemDescription,
      photoNote: params.photoNote || '',
      pricingMode: params.pricingMode,
      estimatedPricePkr: params.estimatedPricePkr,
      finalPricePkr: split.finalPricePkr,
      commissionRatePct: split.commissionRatePct,
      commissionAmountPkr: split.commissionAmountPkr,
      providerEarningsPkr: split.providerEarningsPkr,
      status: 'Pending',
      paymentMethod: params.paymentMethod,
      paymentStatus: 'Unpaid',
      paymentReference: '',
      statusHistory: [
        {
          status: 'Pending',
          changedBy: params.customerName,
          note: 'Booking request submitted by customer.',
          timestamp: nowIso,
        },
      ],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await Promise.all([
      dispatchNotification({
        recipientUid: params.customerId,
        recipientPhone: params.customerPhone,
        title: 'Booking Request Received',
        message: `Your request for ${params.serviceTitle} with ${params.provider.fullName} on ${params.scheduledDate} is pending confirmation.`,
        type: 'booking',
        relatedBookingId: bookingId,
      }),
      dispatchNotification({
        recipientUid: params.provider.uid,
        title: 'New Booking Request',
        message: `${params.customerName} in ${params.customerArea}, ${params.customerCity} requested ${params.serviceTitle} (${params.scheduledDate}).`,
        type: 'booking',
        relatedBookingId: bookingId,
      }),
    ]);

    return bookingId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `bookings/${bookingId}`);
  }
}

export async function updateBookingStatusAction(params: {
  booking: BookingRecord;
  nextStatus: BookingStatus;
  actorName: string;
  note: string;
  completionNote?: string;
  finalPricePkr?: number;
  quotedPricePkr?: number;
  cancellationReason?: string;
}) {
  const { booking, nextStatus } = params;
  if (nextStatus === 'Accepted') {
    const overlap = await checkOverlappingBooking(
      booking.providerId,
      booking.scheduledDate,
      booking.scheduledSlot,
      booking.id
    );
    if (overlap) {
      throw new Error(
        `Cannot accept overlapping booking on ${booking.scheduledDate} (${booking.scheduledSlot}).`
      );
    }
  }

  const nowIso = new Date().toISOString();
  const formattedTime = new Date(nowIso).toLocaleTimeString('en-PK', {
    hour: '2-digit',
    minute: '2-digit',
  });
  const historyNote =
    nextStatus === 'Completed'
      ? `${params.note} Completed at ${formattedTime} (Assigned slot: ${booking.scheduledDate}, ${booking.scheduledSlot}).`
      : params.note;

  const nextHistory = [
    ...booking.statusHistory,
    {
      status: nextStatus,
      changedBy: params.actorName,
      note: historyNote,
      timestamp: nowIso,
    },
  ].slice(-20);

  const updates: Record<string, unknown> = {
    status: nextStatus,
    statusHistory: nextHistory,
    updatedAt: serverTimestamp(),
  };

  if (nextStatus === 'In Progress') {
    updates.startedAt = booking.startedAt || nowIso;
  }

  if (nextStatus === 'Completed') {
    updates.startedAt = booking.startedAt || nowIso;
    updates.completedAt = nowIso;
    updates.completionNote = (
      params.completionNote ||
      params.note ||
      `Completed on ${booking.scheduledDate} at ${formattedTime}`
    ).slice(0, 300);
  }

  if (nextStatus === 'Cancelled' && params.cancellationReason) {
    updates.cancellationReason = params.cancellationReason;
  }

  if (typeof params.finalPricePkr === 'number') {
    const split = calculateCommissionSplit(params.finalPricePkr, booking.commissionRatePct);
    updates.finalPricePkr = split.finalPricePkr;
    updates.commissionAmountPkr = split.commissionAmountPkr;
    updates.providerEarningsPkr = split.providerEarningsPkr;
  }

  if (nextStatus === 'Completed' && booking.paymentMethod === 'Cash' && booking.paymentStatus === 'Unpaid') {
    updates.paymentStatus = 'Pending Verification';
  }

  try {
    await updateDoc(doc(db, 'bookings', booking.id), updates);

    if (nextStatus === 'Accepted') {
      await dispatchNotification({
        recipientUid: booking.customerId,
        recipientPhone: booking.customerPhone,
        title: 'Booking Accepted',
        message: `${booking.providerName} confirmed your ${booking.serviceTitle} booking for ${booking.scheduledDate} (${booking.scheduledSlot}).`,
        type: 'booking',
        relatedBookingId: booking.id,
      });
    } else if (nextStatus === 'In Progress') {
      await dispatchNotification({
        recipientUid: booking.customerId,
        recipientPhone: booking.customerPhone,
        title: 'Worker Started Your Job',
        message: `${booking.providerName} started ${booking.serviceTitle} at ${formattedTime}.`,
        type: 'booking',
        relatedBookingId: booking.id,
      });
    } else if (nextStatus === 'Rejected') {
      await dispatchNotification({
        recipientUid: booking.customerId,
        recipientPhone: booking.customerPhone,
        title: 'Booking Declined',
        message: `${booking.providerName} could not take your booking for ${booking.scheduledDate}. Please select another verified professional.`,
        type: 'booking',
        relatedBookingId: booking.id,
      });
    } else if (nextStatus === 'Cancelled') {
      if (booking.providerId !== 'company-pending') {
        await dispatchNotification({
          recipientUid: booking.providerId,
          title: 'Booking Cancelled',
          message: `${booking.customerName} cancelled booking ${booking.id.slice(0, 12)} (${params.cancellationReason || 'Customer request'}).`,
          type: 'booking',
          relatedBookingId: booking.id,
        });
      }
    } else if (nextStatus === 'Completed') {
      await dispatchNotification({
        recipientUid: booking.customerId,
        recipientPhone: booking.customerPhone,
        title: `Work Completed at ${formattedTime}`,
        message: `${booking.providerName} pressed Done on ${booking.serviceTitle} at ${formattedTime} (Assigned slot: ${booking.scheduledDate} · ${booking.scheduledSlot}). Confirm Cash or JazzCash payment and leave a review.`,
        type: 'review',
        relatedBookingId: booking.id,
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `bookings/${booking.id}`);
  }
}

export async function submitBookingCustomQuote(params: {
  booking: BookingRecord;
  quotedPricePkr: number;
  providerName: string;
}) {
  const split = calculateCommissionSplit(params.quotedPricePkr, bookingRate(params.booking));
  const nextHistory = [
    ...params.booking.statusHistory,
    {
      status: params.booking.status,
      changedBy: params.providerName,
      note: `Submitted custom inspection quotation of Rs. ${split.finalPricePkr.toLocaleString('en-PK')}.`,
      timestamp: new Date().toISOString(),
    },
  ].slice(-20);

  try {
    await updateDoc(doc(db, 'bookings', params.booking.id), {
      quotedPricePkr: split.finalPricePkr,
      finalPricePkr: split.finalPricePkr,
      commissionAmountPkr: split.commissionAmountPkr,
      providerEarningsPkr: split.providerEarningsPkr,
      statusHistory: nextHistory,
      updatedAt: serverTimestamp(),
    });
    await dispatchNotification({
      recipientUid: params.booking.customerId,
      recipientPhone: params.booking.customerPhone,
      title: 'Custom Quotation Received',
      message: `${params.providerName} submitted a formal quote of Rs. ${split.finalPricePkr.toLocaleString('en-PK')} for ${params.booking.serviceTitle}.`,
      type: 'payment',
      relatedBookingId: params.booking.id,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `bookings/${params.booking.id}`);
  }
}

function bookingRate(b: BookingRecord): number {
  return typeof b.commissionRatePct === 'number' ? b.commissionRatePct : DEFAULT_COMMISSION_RATE_PCT;
}

export async function submitBookingPaymentReference(params: {
  booking: BookingRecord;
  method: PaymentMethod;
  referenceNumber: string;
}) {
  if (params.method !== 'Cash' && params.referenceNumber.trim().length < 4) {
    throw new Error(
      'A valid transaction reference (minimum 4 characters) is required for digital or bank transfers.'
    );
  }

  try {
    const resp = await fetch('/api/payments/submit-reference', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        bookingId: params.booking.id,
        method: params.method,
        referenceNumber: params.referenceNumber,
        amountPkr: params.booking.finalPricePkr,
      }),
    });
    const isJson = resp.headers.get('content-type')?.includes('application/json');
    if (resp.ok || resp.status === 404 || resp.status === 405 || !isJson) {
      // Proceed with Firestore booking payment update when static host does not run Express backend
    } else {
      const body = (await resp.json().catch(() => ({}))) as { error?: string };
      throw new Error(body.error || 'Payment submission failed.');
    }
  } catch (err) {
    if (!(err instanceof TypeError)) {
      throw err;
    }
  }

  const nextHistory = [
    ...params.booking.statusHistory,
    {
      status: params.booking.status,
      changedBy: params.booking.customerName,
      note:
        params.method === 'Cash'
          ? 'Selected Cash on Service Completion.'
          : `Submitted ${params.method} reference (${params.referenceNumber}) for manual verification.`,
      timestamp: new Date().toISOString(),
    },
  ].slice(-20);

  try {
    await updateDoc(doc(db, 'bookings', params.booking.id), {
      paymentMethod: params.method,
      paymentStatus: 'Pending Verification',
      paymentReference: params.referenceNumber || 'CASH-ON-COMPLETION',
      statusHistory: nextHistory,
      updatedAt: serverTimestamp(),
    });

    if (params.booking.providerId !== 'company-pending') {
      await dispatchNotification({
        recipientUid: params.booking.providerId,
        title: 'Payment Update',
        message: `${params.booking.customerName} submitted ${params.method} payment info for ${params.booking.serviceTitle}.`,
        type: 'payment',
        relatedBookingId: params.booking.id,
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `bookings/${params.booking.id}`);
  }
}

export async function verifyBookingPayment(
  booking: BookingRecord,
  actorName: string,
  nextStatus: PaymentStatus,
  options?: {
    receivedAmountPkr?: number;
    cashNote?: string;
  }
) {
  const confirmedAmount =
    typeof options?.receivedAmountPkr === 'number' && options.receivedAmountPkr > 0
      ? Math.round(options.receivedAmountPkr)
      : booking.finalPricePkr;
  const noteSuffix = options?.cashNote?.trim() ? ` Note: ${options.cashNote.trim()}` : '';
  const historyNote =
    nextStatus === 'Verified'
      ? `${actorName} confirmed receiving ${booking.paymentMethod} payment of Rs. ${confirmedAmount.toLocaleString('en-PK')}.${noteSuffix}`
      : `Payment status updated to ${nextStatus}.${noteSuffix}`;

  const nextHistory = [
    ...booking.statusHistory,
    {
      status: booking.status,
      changedBy: actorName,
      note: historyNote,
      timestamp: new Date().toISOString(),
    },
  ].slice(-20);

  try {
    await updateDoc(doc(db, 'bookings', booking.id), {
      paymentStatus: nextStatus,
      statusHistory: nextHistory,
      updatedAt: serverTimestamp(),
    });
    await dispatchNotification({
      recipientUid: booking.customerId,
      recipientPhone: booking.customerPhone,
      title:
        booking.paymentMethod === 'Cash'
          ? 'Cash Payment Received & Confirmed'
          : 'Payment Verified',
      message: `${actorName} confirmed receiving Rs. ${confirmedAmount.toLocaleString('en-PK')} (${booking.paymentMethod}) for ${booking.serviceTitle}.${noteSuffix}`,
      type: 'payment',
      relatedBookingId: booking.id,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `bookings/${booking.id}`);
  }
}

export async function submitBookingReview(params: {
  booking: BookingRecord;
  rating: number;
  comment: string;
  photoNote?: string;
}) {
  if (params.booking.status !== 'Completed') {
    throw new Error('Reviews can only be submitted after a booking is Completed.');
  }
  const reviewId = `rev-${params.booking.id}`;
  try {
    await setDoc(doc(db, 'reviews', reviewId), {
      bookingId: params.booking.id,
      customerId: params.booking.customerId,
      customerName: params.booking.customerName,
      providerId: params.booking.providerId,
      categoryName: params.booking.categoryName,
      rating: Math.min(5, Math.max(1, Math.round(params.rating))),
      comment: params.comment.trim(),
      photoNote: params.photoNote?.trim() || '',
      createdAt: serverTimestamp(),
    });

    await dispatchNotification({
      recipientUid: params.booking.providerId,
      title: 'New Customer Review',
      message: `${params.booking.customerName} rated your ${params.booking.serviceTitle} service ${params.rating}/5 stars.`,
      type: 'review',
      relatedBookingId: params.booking.id,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `reviews/${reviewId}`);
  }
}

export async function sendBookingMessage(params: {
  booking: BookingRecord;
  senderUid: string;
  senderName: string;
  senderRole: UserRole;
  body: string;
}) {
  const msgId = makeId('msg');
  try {
    await setDoc(doc(db, 'messages', msgId), {
      bookingId: params.booking.id,
      senderUid: params.senderUid,
      senderName: params.senderName,
      senderRole: params.senderRole,
      body: params.body.trim(),
      createdAt: serverTimestamp(),
    });

    const recipientUid =
      params.senderUid === params.booking.customerId
        ? params.booking.providerId
        : params.booking.customerId;
    if (recipientUid !== 'company-pending') {
      await dispatchNotification({
        recipientUid,
        title: `Message from ${params.senderName}`,
        message: params.body.trim().slice(0, 140),
        type: 'message',
        relatedBookingId: params.booking.id,
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `messages/${msgId}`);
  }
}

export async function fileComplaintOrDispute(params: {
  booking: BookingRecord;
  reporterUid: string;
  reporterName: string;
  subject: string;
  description: string;
  category: 'Complaint' | 'Dispute';
}) {
  const complaintId = makeId('cmp');
  try {
    await setDoc(doc(db, 'complaints', complaintId), {
      bookingId: params.booking.id,
      reporterUid: params.reporterUid,
      reporterName: params.reporterName,
      targetProviderId: params.booking.providerId,
      subject: params.subject.trim(),
      description: params.description.trim(),
      category: params.category,
      status: 'Open',
      adminResolution: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (params.category === 'Dispute' && (params.booking.status === 'In Progress' || params.booking.status === 'Completed')) {
      await updateBookingStatusAction({
        booking: params.booking,
        nextStatus: 'Disputed',
        actorName: params.reporterName,
        note: `Dispute filed: ${params.subject}`,
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `complaints/${complaintId}`);
  }
}

export async function adminUpdateProviderVerification(params: {
  adminUid: string;
  providerId: string;
  nextStatus: VerificationStatus;
  adminNotes: string;
}) {
  try {
    const provRef = doc(db, 'providers', params.providerId);
    const verRef = doc(db, 'provider_verifications', params.providerId);
    await updateDoc(provRef, {
      verificationStatus: params.nextStatus,
      updatedAt: serverTimestamp(),
    });
    const verSnap = await getDoc(verRef);
    if (verSnap.exists()) {
      await updateDoc(verRef, {
        status: params.nextStatus,
        adminNotes: params.adminNotes,
        reviewedAt: serverTimestamp(),
      });
    }
    await setDoc(doc(db, 'audit_logs', makeId('log')), {
      actorUid: params.adminUid,
      action: `PROVIDER_${params.nextStatus.toUpperCase().replace(/\s+/g, '_')}`,
      targetType: 'provider',
      targetId: params.providerId,
      summary: `Verification status changed to ${params.nextStatus}. ${params.adminNotes}`,
      createdAt: serverTimestamp(),
    });
    await dispatchNotification({
      recipientUid: params.providerId,
      title: `Verification Update: ${params.nextStatus}`,
      message:
        params.nextStatus === 'Verified'
          ? 'Your TrustMate CNIC and trade profile are verified. You are now listed in the public feed and ready for dispatch.'
          : `Admin updated your verification status to ${params.nextStatus}. Note: ${params.adminNotes || 'See dashboard.'}`,
      type: 'verification',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `providers/${params.providerId}`);
  }
}

export async function adminSaveCategory(category: ServiceCategory) {
  try {
    const catRef = doc(db, 'categories', category.id);
    const snap = await getDoc(catRef);
    if (snap.exists()) {
      await updateDoc(catRef, {
        name: category.name,
        slug: category.slug,
        description: category.description,
        startingPricePkr: category.startingPricePkr,
        iconName: category.iconName,
        isActive: category.isActive,
        sortOrder: category.sortOrder,
      });
    } else {
      await setDoc(catRef, {
        ...category,
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `categories/${category.id}`);
  }
}

export async function adminUpdatePlatformSettings(adminUid: string, settings: PlatformSettings) {
  try {
    const cleanPayload: Record<string, unknown> = {
      commissionRatePct: settings.commissionRatePct,
      supportEmail: settings.supportEmail,
      supportPhone: settings.supportPhone,
      whatsappEnabled: settings.whatsappEnabled,
      updatedAt: serverTimestamp(),
    };
    if (typeof settings.freshResetTag === 'string' && settings.freshResetTag.trim()) {
      cleanPayload.freshResetTag = settings.freshResetTag.trim();
    }
    await setDoc(doc(db, 'platform_settings', 'global'), cleanPayload);
    await setDoc(doc(db, 'audit_logs', makeId('log')), {
      actorUid: adminUid,
      action: 'UPDATE_PLATFORM_SETTINGS',
      targetType: 'platform_settings',
      targetId: 'global',
      summary: `Commission updated to ${settings.commissionRatePct}%.`,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'platform_settings/global');
  }
}

export async function adminResolveComplaint(params: {
  adminUid: string;
  complaint: ComplaintRecord;
  status: ComplaintRecord['status'];
  adminResolution: string;
}) {
  try {
    await updateDoc(doc(db, 'complaints', params.complaint.id), {
      status: params.status,
      adminResolution: params.adminResolution,
      updatedAt: serverTimestamp(),
    });
    await setDoc(doc(db, 'audit_logs', makeId('log')), {
      actorUid: params.adminUid,
      action: `COMPLAINT_${params.status.toUpperCase()}`,
      targetType: 'complaint',
      targetId: params.complaint.id,
      summary: params.adminResolution || `Marked ${params.status}`,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `complaints/${params.complaint.id}`);
  }
}

export async function adminToggleUserSuspension(adminUid: string, targetUid: string, isSuspended: boolean) {
  try {
    await updateDoc(doc(db, 'users', targetUid), {
      isSuspended,
      updatedAt: serverTimestamp(),
    });
    await setDoc(doc(db, 'audit_logs', makeId('log')), {
      actorUid: adminUid,
      action: isSuspended ? 'SUSPEND_ACCOUNT' : 'REINSTATE_ACCOUNT',
      targetType: 'user',
      targetId: targetUid,
      summary: `Account ${isSuspended ? 'suspended' : 'reinstated'} by Super Admin.`,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${targetUid}`);
  }
}

export async function adminGrantOrRevokeAdmin(params: {
  actorUid: string;
  targetUid: string;
  targetEmail: string;
  grant: boolean;
}) {
  try {
    const adminRef = doc(db, 'admins', params.targetUid);
    if (params.grant) {
      await setDoc(adminRef, {
        uid: params.targetUid,
        email: params.targetEmail.trim() || 'authorized-admin@trustmate.pk',
        createdAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'users', params.targetUid), {
        role: 'admin',
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    } else {
      await deleteDoc(adminRef);
      await updateDoc(doc(db, 'users', params.targetUid), {
        role: 'customer',
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    }
    await setDoc(doc(db, 'audit_logs', makeId('log')), {
      actorUid: params.actorUid,
      action: params.grant ? 'GRANT_ADMIN_ACCESS' : 'REVOKE_ADMIN_ACCESS',
      targetType: 'admin',
      targetId: params.targetUid,
      summary: `${params.grant ? 'Granted' : 'Revoked'} Super Admin console privileges for ${params.targetEmail || params.targetUid}.`,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `admins/${params.targetUid}`);
  }
}

export async function markNotificationRead(notificationId: string) {
  try {
    await updateDoc(doc(db, 'notifications', notificationId), { isRead: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `notifications/${notificationId}`);
  }
}

export async function fetchBookingMessages(bookingId: string): Promise<ChatMessage[]> {
  try {
    const q = query(
      collection(db, 'messages'),
      where('bookingId', '==', bookingId),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ ...d.data(), id: d.id }) as ChatMessage)
      .sort((a, b) => {
        const ta = (a.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
        const tb = (b.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
        return ta - tb;
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `messages?bookingId=${bookingId}`);
  }
}
