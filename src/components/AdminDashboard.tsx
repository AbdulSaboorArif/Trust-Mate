import { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  CheckCircle2,
  CreditCard,
  Database,
  Eye,
  FolderKanban,
  LogOut,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Star,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { collection, limit, onSnapshot, query } from 'firebase/firestore';
import { ADMIN_EMAIL, formatPkr } from '../lib/constants';
import { db } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import {
  adminAssignWorkerToRequest,
  adminGrantOrRevokeAdmin,
  adminQuoteAndContactWhatsApp,
  adminResolveComplaint,
  adminSaveCategory,
  adminToggleUserSuspension,
  adminUpdatePlatformSettings,
  adminUpdateProviderVerification,
  buildWhatsAppLink,
  fetchUserAccountByUid,
  FRESH_RESET_TAG,
  seedMarketplaceCatalog,
  verifyBookingPayment,
  wipeOperationalQueuesAndTestData,
} from '../lib/marketplaceService';
import {
  AdminRecord,
  AuditLogRecord,
  BookingRecord,
  ComplaintRecord,
  ProviderProfile,
  ProviderVerification,
  ReviewRecord,
  ServiceCategory,
  UserAccount,
  VerificationStatus,
} from '../lib/types';
import { WORKER_DEMO_PASSCODE } from '../lib/seedData';
import { PageRoute } from './TopNav';

type AdminTab =
  | 'analytics'
  | 'verifications'
  | 'providers'
  | 'customers'
  | 'bookings'
  | 'categories'
  | 'complaints'
  | 'reviews'
  | 'admins'
  | 'settings';

export function AdminDashboard({
  categories,
  providers,
  reviews,
  isFromDatabase,
  onNavigate,
  onRefreshCatalog,
}: {
  categories: ServiceCategory[];
  providers: ProviderProfile[];
  reviews: ReviewRecord[];
  isFromDatabase: boolean;
  onNavigate?: (route: PageRoute) => void;
  onRefreshCatalog: () => Promise<void>;
}) {
  const {
    firebaseUser,
    authReady,
    isAdmin,
    platformSettings,
    refreshPlatformSettings,
    impersonateWorker,
    impersonateCustomer,
    signOut,
  } = useAuth();

  const [tab, setTab] = useState<AdminTab>('analytics');
  const [liveProviders, setLiveProviders] = useState<ProviderProfile[] | null>(null);
  const [users, setUsers] = useState<UserAccount[]>([]);
  const [verifications, setVerifications] = useState<ProviderVerification[]>([]);
  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [complaints, setComplaints] = useState<ComplaintRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);
  const [adminsList, setAdminsList] = useState<AdminRecord[]>([]);
  const [cnicLightbox, setCnicLightbox] = useState<{
    providerName: string;
    frontUrl?: string;
    backUrl?: string;
    cnicNumber: string;
  } | null>(null);
  const [newAdminUid, setNewAdminUid] = useState('');
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [whatsappStatus, setWhatsappStatus] = useState<{
    whatsappConfigured: boolean;
    gatewayVerificationMode: string;
  } | null>(null);

  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [adminNote, setAdminNote] = useState('');
  const [confirmResetMode, setConfirmResetMode] = useState<'queues' | 'full' | null>(null);

  const [selectedReqId, setSelectedReqId] = useState<string>('');
  const [quoteRateInput, setQuoteRateInput] = useState<string>('2500');
  const [whatsappNoteInput, setWhatsappNoteInput] = useState<string>('');
  const [assignProviderId, setAssignProviderId] = useState<string>('');
  const [assignWorkerPhone, setAssignWorkerPhone] = useState<string>('+92 300 4112201');

  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');

  const [commissionRatePct, setCommissionRatePct] = useState(
    platformSettings.commissionRatePct
  );
  const [supportEmail, setSupportEmail] = useState(platformSettings.supportEmail);
  const [supportPhone, setSupportPhone] = useState(platformSettings.supportPhone);
  const [whatsappEnabled, setWhatsappEnabled] = useState(platformSettings.whatsappEnabled);

  useEffect(() => {
    setCommissionRatePct(platformSettings.commissionRatePct);
    setSupportEmail(platformSettings.supportEmail);
    setSupportPhone(platformSettings.supportPhone);
    setWhatsappEnabled(platformSettings.whatsappEnabled);
  }, [platformSettings]);

  useEffect(() => {
    fetch('/api/integrations/status')
      .then((r) => r.json())
      .then((d) => setWhatsappStatus(d))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!authReady || !firebaseUser?.uid || !isAdmin) return;
    const getSeconds = (ts: unknown, fallbackIso?: string): number => {
      if (ts && typeof ts === 'object' && 'seconds' in ts && typeof (ts as { seconds?: unknown }).seconds === 'number') {
        return (ts as { seconds: number }).seconds;
      }
      if (fallbackIso) {
        const parsed = Date.parse(fallbackIso);
        if (!Number.isNaN(parsed)) return Math.floor(parsed / 1000);
      }
      return 0;
    };
    const onErr = (label: string) => (err: Error) => {
      setFeedback(`Firestore ${label} listener error: ${err.message}`);
    };
    const unsubs = [
      onSnapshot(
        query(collection(db, 'providers'), limit(300)),
        (s) => {
          const list = s.docs.map((d) => ({ ...d.data(), uid: d.id }) as ProviderProfile);
          setLiveProviders(list);
        },
        onErr('providers')
      ),
      onSnapshot(
        query(collection(db, 'users'), limit(200)),
        (s) => setUsers(s.docs.map((d) => d.data() as UserAccount)),
        onErr('users')
      ),
      onSnapshot(
        query(collection(db, 'provider_verifications'), limit(200)),
        (s) =>
          setVerifications(
            s.docs.map((d) => ({ ...d.data(), providerId: d.id }) as ProviderVerification)
          ),
        onErr('verifications')
      ),
      onSnapshot(
        query(collection(db, 'bookings'), limit(150)),
        (s) => {
          const list = s.docs
            .map((d) => ({ ...d.data(), id: d.id }) as BookingRecord)
            .sort((a, b) => {
              const ta = getSeconds(a.createdAt, a.statusHistory?.[0]?.timestamp);
              const tb = getSeconds(b.createdAt, b.statusHistory?.[0]?.timestamp);
              return tb - ta;
            });
          setBookings(list);
        },
        onErr('bookings')
      ),
      onSnapshot(
        query(collection(db, 'complaints'), limit(100)),
        (s) => setComplaints(s.docs.map((d) => ({ ...d.data(), id: d.id }) as ComplaintRecord)),
        onErr('complaints')
      ),
      onSnapshot(
        query(collection(db, 'audit_logs'), limit(80)),
        (s) => {
          const logs = s.docs
            .map((d) => ({ ...d.data(), id: d.id }) as AuditLogRecord)
            .sort((a, b) => getSeconds(b.createdAt) - getSeconds(a.createdAt));
          setAuditLogs(logs);
        },
        onErr('audit_logs')
      ),
      onSnapshot(
        query(collection(db, 'admins'), limit(50)),
        (s) => setAdminsList(s.docs.map((d) => d.data() as AdminRecord)),
        onErr('admins')
      ),
    ];
    return () => unsubs.forEach((u) => u());
  }, [authReady, firebaseUser?.uid, isAdmin]);

  const allProviders = useMemo(() => {
    const map = new Map<string, ProviderProfile>();
    for (const p of providers) {
      map.set(p.uid, p);
    }
    if (liveProviders) {
      for (const p of liveProviders) {
        const prev = map.get(p.uid);
        map.set(p.uid, prev ? { ...prev, ...p } : p);
      }
    }
    // Ensure any pending verification doc always surfaces in Admin even if providers catalog is stale
    for (const ver of verifications) {
      if (!map.has(ver.providerId)) {
        const userMatch = users.find((u) => u.uid === ver.providerId);
        map.set(ver.providerId, {
          uid: ver.providerId,
          fullName: userMatch?.fullName || `Worker ${ver.providerId.slice(0, 6)}`,
          photoUrl: '',
          headline: 'Pending CNIC Review',
          bio: ver.residentialAddress || 'Verification submitted.',
          primaryCategory: 'Pending Review',
          categoryIds: [],
          skills: [],
          experienceYears: 1,
          city: userMatch?.city || 'Karachi',
          areas: userMatch?.area ? [userMatch.area] : ['Main City'],
          workingHours: '09:00 AM - 07:00 PM',
          availableDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
          isAvailable: true,
          pricingType: 'fixed',
          startingPricePkr: 0,
          verificationStatus: ver.status,
          ratingAvg: 0,
          reviewCount: 0,
          completedJobs: 0,
          phone: ver.contactPhone,
        });
      }
    }
    const statusRank: Record<VerificationStatus, number> = {
      'Pending Verification': 0,
      Rejected: 1,
      Verified: 2,
      Suspended: 3,
    };
    return Array.from(map.values()).sort(
      (a, b) => statusRank[a.verificationStatus] - statusRank[b.verificationStatus]
    );
  }, [providers, liveProviders, verifications, users]);

  const customers = users.filter((u) => u.role === 'customer');
  const verifiedProviders = allProviders.filter((p) => p.verificationStatus === 'Verified');
  const pendingVerifications = allProviders.filter(
    (p) => p.verificationStatus === 'Pending Verification'
  );
  const pendingVideoRequests = bookings.filter((b) =>
    ['Pending Review', 'Quote Sent', 'Customer Approved'].includes(b.status)
  );
  const selectedRequest = useMemo(() => {
    if (selectedReqId) {
      const found = bookings.find((b) => b.id === selectedReqId);
      if (found) return found;
    }
    return pendingVideoRequests[0] || bookings[0] || null;
  }, [bookings, pendingVideoRequests, selectedReqId]);

  useEffect(() => {
    if (!assignProviderId && verifiedProviders.length > 0) {
      setAssignProviderId(verifiedProviders[0].uid);
      if (verifiedProviders[0].phone) {
        setAssignWorkerPhone(verifiedProviders[0].phone);
      }
    }
  }, [assignProviderId, verifiedProviders]);

  const completedBookings = bookings.filter((b) => b.status === 'Completed');
  const totalRevenue = completedBookings.reduce((s, b) => s + b.finalPricePkr, 0);
  const totalCommission = completedBookings.reduce((s, b) => s + b.commissionAmountPkr, 0);

  const categoryChartData = useMemo(() => {
    const map = new Map<string, { category: string; bookings: number; revenue: number }>();
    for (const b of bookings) {
      const entry = map.get(b.categoryName) || {
        category: b.categoryName,
        bookings: 0,
        revenue: 0,
      };
      entry.bookings += 1;
      if (b.status === 'Completed') entry.revenue += b.finalPricePkr;
      map.set(b.categoryName, entry);
    }
    const list = Array.from(map.values());
    return list.length > 0 ? list : [{ category: 'None', bookings: 0, revenue: 0 }];
  }, [bookings]);

  if (!isAdmin || !firebaseUser) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16">
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center">
          <h1 className="font-display text-xl font-bold text-slate-900">Admin Access Required</h1>
          <p className="text-sm text-slate-600 mt-1">
            Sign in with the Super Admin account.
          </p>
        </div>
      </div>
    );
  }

  const handleSeedDatabase = async () => {
    setBusy(true);
    try {
      await seedMarketplaceCatalog(firebaseUser.uid);
      await onRefreshCatalog();
      await refreshPlatformSettings();
      setFeedback('Catalog & demo data synced.');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Sync failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleFreshReset = async (fullReset: boolean) => {
    setBusy(true);
    setFeedback('');
    try {
      const idToken = fullReset ? await firebaseUser.getIdToken().catch(() => undefined) : undefined;
      const res = await wipeOperationalQueuesAndTestData(firebaseUser.uid, {
        fullReset,
        idToken,
        freshResetTag: FRESH_RESET_TAG,
      });
      await onRefreshCatalog();
      await refreshPlatformSettings();
      setConfirmResetMode(null);
      setSelectedReqId('');
      setFeedback(`Cleared ${res.deletedCount} records.`);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Reset failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyProvider = async (providerId: string, nextStatus: VerificationStatus) => {
    setBusy(true);
    setFeedback('');
    try {
      await adminUpdateProviderVerification({
        adminUid: firebaseUser.uid,
        providerId,
        nextStatus,
        adminNotes: adminNote.trim() || `Updated to ${nextStatus}.`,
      });
      setAdminNote('');
      await onRefreshCatalog();
      setFeedback(
        nextStatus === 'Verified'
          ? 'Worker verified and now listed in the TrustMate public feed.'
          : `Worker status updated to ${nextStatus}.`
      );
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to update verification.');
    } finally {
      setBusy(false);
    }
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catName.trim()) return;
    setBusy(true);
    try {
      const slug = catName.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-');
      await adminSaveCategory({
        id: `cat-${slug}`,
        name: catName.trim(),
        slug,
        description: catDesc.trim() || `${catName.trim()} services across Pakistan.`,
        startingPricePkr: 0,
        iconName: 'Wrench',
        isActive: true,
        sortOrder: categories.length + 1,
      });
      setCatName('');
      setCatDesc('');
      await onRefreshCatalog();
      setFeedback('Trade saved.');
    } finally {
      setBusy(false);
    }
  };

  const handleSendCompanyQuote = async (booking: BookingRecord) => {
    const rate = Number(quoteRateInput);
    if (!Number.isFinite(rate) || rate <= 0) {
      setFeedback('Enter a valid PKR rate.');
      return;
    }
    setBusy(true);
    setFeedback('');
    try {
      await adminQuoteAndContactWhatsApp({
        booking,
        quotedPricePkr: rate,
        whatsappNote: whatsappNoteInput.trim(),
        adminName: 'TrustMate Operations',
      });
      setFeedback(`Quote ${formatPkr(rate)} saved for ${booking.customerName}.`);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Quote failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleAssignVerifiedWorker = async (booking: BookingRecord) => {
    const prov = verifiedProviders.find((p) => p.uid === assignProviderId);
    if (!prov) {
      setFeedback('Select a verified worker.');
      return;
    }
    setBusy(true);
    setFeedback('');
    try {
      await adminAssignWorkerToRequest({
        adminUid: firebaseUser.uid,
        adminName: 'TrustMate Operations',
        booking,
        provider: prov,
        workerPhone: assignWorkerPhone,
      });
      setFeedback(`Assigned ${prov.fullName}.`);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Assignment failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleGrantAdminForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !newAdminUid.trim() || !newAdminEmail.includes('@')) {
      setFeedback('Enter UID and email.');
      return;
    }
    setBusy(true);
    try {
      await adminGrantOrRevokeAdmin({
        actorUid: firebaseUser.uid,
        targetUid: newAdminUid.trim(),
        targetEmail: newAdminEmail.trim(),
        grant: true,
      });
      setNewAdminUid('');
      setNewAdminEmail('');
      setFeedback('Admin granted.');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleAdmin = async (targetUid: string, targetEmail: string, grant: boolean) => {
    if (!firebaseUser) return;
    setBusy(true);
    try {
      await adminGrantOrRevokeAdmin({
        actorUid: firebaseUser.uid,
        targetUid,
        targetEmail,
        grant,
      });
      setFeedback(grant ? 'Admin granted.' : 'Admin revoked.');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await adminUpdatePlatformSettings(firebaseUser.uid, {
        commissionRatePct: Number(commissionRatePct),
        supportEmail: supportEmail.trim(),
        supportPhone: supportPhone.trim(),
        whatsappEnabled,
      });
      await refreshPlatformSettings();
      setFeedback('Settings saved.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <aside className="lg:col-span-3 bg-white border border-slate-200 rounded-2xl p-5 h-fit space-y-5">
          <div>
            <p className="text-xs text-slate-500">Super Admin</p>
            <h1 className="font-display text-lg font-bold text-slate-900">
              TrustMate Console
            </h1>
            <p className="text-xs text-slate-500 truncate">{firebaseUser.email}</p>
          </div>

          <nav className="space-y-1 text-xs font-semibold">
            {(
              [
                { id: 'analytics', label: 'Overview', icon: BarChart3 },
                {
                  id: 'verifications',
                  label: `CNIC Queue (${pendingVerifications.length})`,
                  icon: ShieldCheck,
                },
                { id: 'providers', label: `Workers (${allProviders.length})`, icon: Users },
                { id: 'customers', label: `Customers (${customers.length})`, icon: Users },
                {
                  id: 'bookings',
                  label: `Requests (${pendingVideoRequests.length}/${bookings.length})`,
                  icon: CreditCard,
                },
                { id: 'categories', label: 'Trades', icon: FolderKanban },
                {
                  id: 'complaints',
                  label: `Disputes (${complaints.filter((c) => c.status === 'Open').length})`,
                  icon: ShieldAlert,
                },
                { id: 'reviews', label: 'Reviews & Logs', icon: Star },
                { id: 'admins', label: `Admins (${adminsList.length + 1})`, icon: UserPlus },
                { id: 'settings', label: 'Settings', icon: Settings },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-left transition-colors cursor-pointer ${
                    tab === item.id
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={() => void signOut()}
            className="w-full py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </aside>

        <div className="lg:col-span-9 space-y-6">
          {feedback && (
            <div className="p-3.5 rounded-xl bg-teal-50 border border-teal-200 text-xs text-teal-900 flex justify-between">
              <span>{feedback}</span>
              <button type="button" onClick={() => setFeedback('')} className="font-semibold cursor-pointer">
                Dismiss
              </button>
            </div>
          )}

          {tab === 'analytics' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                {[
                  { label: 'Customers', val: String(customers.length) },
                  { label: 'Verified Workers', val: String(verifiedProviders.length) },
                  { label: 'Total Requests', val: String(bookings.length) },
                  { label: 'Completed', val: String(completedBookings.length) },
                  { label: 'Pending CNIC', val: String(pendingVerifications.length) },
                  { label: 'Pending Quotes', val: String(pendingVideoRequests.length) },
                  { label: 'Completed GMV', val: formatPkr(totalRevenue) },
                  { label: 'Commission', val: formatPkr(totalCommission) },
                ].map((kpi) => (
                  <div key={kpi.label} className="bg-white border border-slate-200 rounded-xl p-4">
                    <p className="text-xs text-slate-500">{kpi.label}</p>
                    <p className="font-mono text-lg font-bold text-slate-900 mt-1 tabular-nums">
                      {kpi.val}
                    </p>
                  </div>
                ))}
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl p-6">
                <h2 className="font-display text-base font-bold text-slate-900 mb-4">
                  Bookings & Revenue by Trade
                </h2>
                <div className="h-60 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={categoryChartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="category" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 12 }} />
                      <Tooltip />
                      <Bar dataKey="bookings" name="Bookings" fill="#0f172a" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="revenue" name="PKR" fill="#0d9488" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display text-base font-bold text-slate-900">
                    Pending Worker Approvals ({pendingVerifications.length})
                  </h2>
                  <button
                    type="button"
                    onClick={() => setTab('verifications')}
                    className="text-xs font-semibold text-teal-700 hover:underline cursor-pointer"
                  >
                    Open CNIC Queue
                  </button>
                </div>
                {pendingVerifications.length === 0 ? (
                  <p className="text-xs text-slate-500">No pending worker CNIC requests right now.</p>
                ) : (
                  <div className="divide-y divide-slate-100 text-xs">
                    {pendingVerifications.map((p) => {
                      const ver = verifications.find((v) => v.providerId === p.uid);
                      return (
                        <div
                          key={p.uid}
                          className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="min-w-0 space-y-0.5">
                            <p className="font-bold text-slate-900 truncate">
                              {p.fullName} ·{' '}
                              <span className="text-amber-700">{p.primaryCategory}</span> ({p.city})
                            </p>
                            <p className="text-slate-600 font-mono truncate">
                              {p.loginEmail || ver?.contactPhone || p.phone || p.uid}
                              {ver ? ` · CNIC: ${ver.cnicNumber}` : ''}
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            {(ver?.cnicFrontImageUrl || ver?.cnicBackImageUrl) && (
                              <button
                                type="button"
                                onClick={() =>
                                  setCnicLightbox({
                                    providerName: p.fullName,
                                    frontUrl: ver?.cnicFrontImageUrl,
                                    backUrl: ver?.cnicBackImageUrl,
                                    cnicNumber: ver?.cnicNumber || 'Pending',
                                  })
                                }
                                className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-slate-700 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Eye className="w-3 h-3" />
                                View CNIC
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleVerifyProvider(p.uid, 'Verified')}
                              className="px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-[11px] font-semibold cursor-pointer"
                            >
                              Approve & List
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleVerifyProvider(p.uid, 'Rejected')}
                              className="px-3 py-1.5 rounded-lg border border-amber-300 text-amber-800 text-[11px] font-semibold cursor-pointer"
                            >
                              Reject
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display text-base font-bold text-slate-900">
                    Incoming Customer Requests ({bookings.length})
                  </h2>
                  <button
                    type="button"
                    onClick={() => setTab('bookings')}
                    className="text-xs font-semibold text-teal-700 hover:underline cursor-pointer"
                  >
                    Open Requests Queue
                  </button>
                </div>
                {bookings.length === 0 ? (
                  <p className="text-xs text-slate-500">No customer requests submitted yet.</p>
                ) : (
                  <div className="divide-y divide-slate-100 text-xs">
                    {bookings.slice(0, 6).map((b) => (
                      <div
                        key={b.id}
                        className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900 truncate">
                            {b.serviceTitle} ·{' '}
                            <span className="text-teal-700">{b.status}</span>
                          </p>
                          <p className="text-slate-500 truncate">
                            {b.customerName} ({b.customerPhone}) · {b.customerArea}, {b.customerCity} ·{' '}
                            {b.scheduledDate}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedReqId(b.id);
                            setQuoteRateInput(b.finalPricePkr > 0 ? String(b.finalPricePkr) : '2500');
                            setWhatsappNoteInput(b.whatsappNote || '');
                            setTab('bookings');
                          }}
                          className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-semibold shrink-0 cursor-pointer"
                        >
                          Review & Assign
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-white border border-slate-200 rounded-2xl p-6">
                  <h2 className="font-display text-base font-bold text-slate-900 mb-3">
                    Top Workers
                  </h2>
                  <div className="divide-y divide-slate-100 text-xs">
                    {verifiedProviders
                      .slice()
                      .sort((a, b) => b.completedJobs - a.completedJobs)
                      .slice(0, 5)
                      .map((p) => (
                        <div key={p.uid} className="py-2 flex items-center justify-between gap-2">
                          <span className="font-semibold text-slate-900 truncate">
                            {p.fullName} · {p.primaryCategory}
                          </span>
                          <span className="font-mono tabular-nums text-slate-600 shrink-0">
                            {p.completedJobs} jobs · {p.ratingAvg.toFixed(1)}★
                          </span>
                        </div>
                      ))}
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-2xl p-6">
                  <h2 className="font-display text-base font-bold text-slate-900 mb-3">
                    Recent Completions
                  </h2>
                  {completedBookings.length === 0 ? (
                    <p className="text-xs text-slate-500">No completions yet.</p>
                  ) : (
                    <div className="divide-y divide-slate-100 text-xs">
                      {completedBookings.slice(0, 5).map((b) => (
                        <div key={b.id} className="py-2 flex justify-between gap-2">
                          <span className="font-semibold text-slate-900 truncate">
                            {b.providerName} · {b.serviceTitle}
                          </span>
                          <span className="font-mono text-teal-700 shrink-0">
                            {formatPkr(b.finalPricePkr)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {tab === 'verifications' && (
            <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
              <h2 className="font-display text-lg font-bold text-slate-900">CNIC Verification</h2>

              <input
                type="text"
                value={adminNote}
                onChange={(e) => setAdminNote(e.target.value)}
                placeholder="Decision note (optional)..."
                className="w-full border border-slate-200 rounded-lg px-3 py-2 text-xs"
              />

              {allProviders.length === 0 ? (
                <p className="text-sm text-slate-500">No providers found.</p>
              ) : (
                <div className="divide-y divide-slate-200">
                  {allProviders.map((p) => {
                    const ver = verifications.find((v) => v.providerId === p.uid);
                    const isPending = p.verificationStatus === 'Pending Verification';
                    return (
                      <div
                        key={p.uid}
                        className={`py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                          isPending ? 'bg-amber-50/70 -mx-3 px-3 rounded-xl border border-amber-200 my-2' : ''
                        }`}
                      >
                        <div className="space-y-1.5 text-xs">
                          <p className="text-sm font-bold text-slate-900">
                            {p.fullName} ·{' '}
                            <span className={isPending ? 'text-amber-700' : 'text-teal-700'}>
                              {p.verificationStatus}
                            </span>
                          </p>
                          <p className="text-slate-600">
                            {p.primaryCategory} · {p.city}
                            {p.loginEmail ? ` · ${p.loginEmail}` : ''}
                          </p>
                          {ver && (
                            <div className="space-y-2">
                              <p className="font-mono text-slate-700">
                                CNIC: {ver.cnicNumber} · {ver.contactPhone}
                              </p>
                              {(ver.cnicFrontImageUrl || ver.cnicBackImageUrl) && (
                                <div className="flex flex-wrap gap-2">
                                  {ver.cnicFrontImageUrl && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setCnicLightbox({
                                          providerName: p.fullName,
                                          frontUrl: ver.cnicFrontImageUrl,
                                          backUrl: ver.cnicBackImageUrl,
                                          cnicNumber: ver.cnicNumber,
                                        })
                                      }
                                      className="relative rounded-lg overflow-hidden border border-slate-200 hover:border-teal-600 cursor-pointer"
                                    >
                                      <img
                                        src={ver.cnicFrontImageUrl}
                                        alt="CNIC Front"
                                        className="w-20 h-14 object-cover"
                                      />
                                      <span className="absolute inset-x-0 bottom-0 bg-slate-900/75 text-white text-[10px] px-1 py-0.5 flex items-center justify-center gap-1">
                                        <Eye className="w-2.5 h-2.5" /> Front
                                      </span>
                                    </button>
                                  )}
                                  {ver.cnicBackImageUrl && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setCnicLightbox({
                                          providerName: p.fullName,
                                          frontUrl: ver.cnicFrontImageUrl,
                                          backUrl: ver.cnicBackImageUrl,
                                          cnicNumber: ver.cnicNumber,
                                        })
                                      }
                                      className="relative rounded-lg overflow-hidden border border-slate-200 hover:border-teal-600 cursor-pointer"
                                    >
                                      <img
                                        src={ver.cnicBackImageUrl}
                                        alt="CNIC Back"
                                        className="w-20 h-14 object-cover"
                                      />
                                      <span className="absolute inset-x-0 bottom-0 bg-slate-900/75 text-white text-[10px] px-1 py-0.5 flex items-center justify-center gap-1">
                                        <Eye className="w-2.5 h-2.5" /> Back
                                      </span>
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                        <div className="flex flex-wrap gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleVerifyProvider(p.uid, 'Verified')}
                            className="px-3 py-1.5 rounded-lg bg-teal-700 text-white text-xs font-semibold cursor-pointer"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleVerifyProvider(p.uid, 'Rejected')}
                            className="px-3 py-1.5 rounded-lg border border-amber-300 text-amber-800 text-xs font-semibold cursor-pointer"
                          >
                            Reject
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleVerifyProvider(p.uid, 'Suspended')}
                            className="px-3 py-1.5 rounded-lg border border-red-200 text-red-700 text-xs font-semibold cursor-pointer"
                          >
                            Suspend
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {tab === 'providers' && (
            <div className="bg-white border border-slate-200 rounded-2xl p-6 overflow-x-auto space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-lg font-bold text-slate-900">
                  Workers ({allProviders.length})
                </h2>
                {WORKER_DEMO_PASSCODE && (
                  <span className="text-xs text-slate-500 font-mono">
                    Demo Passcode: {WORKER_DEMO_PASSCODE}
                  </span>
                )}
              </div>
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="py-2 pr-4">Name</th>
                    <th className="py-2 pr-4">Trade</th>
                    <th className="py-2 pr-4">City</th>
                    <th className="py-2 pr-4">Login Email</th>
                    <th className="py-2 pr-4">Status</th>
                    <th className="py-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {allProviders.map((p) => (
                    <tr key={p.uid}>
                      <td className="py-2.5 pr-4 font-semibold text-slate-900">{p.fullName}</td>
                      <td className="py-2.5 pr-4">{p.primaryCategory}</td>
                      <td className="py-2.5 pr-4">{p.city}</td>
                      <td className="py-2.5 pr-4 font-mono text-[11px] text-slate-700">
                        {p.loginEmail || 'Google'}
                      </td>
                      <td className="py-2.5 pr-4">
                        <span
                          className={
                            p.verificationStatus === 'Pending Verification'
                              ? 'font-semibold text-amber-700'
                              : p.verificationStatus === 'Verified'
                                ? 'font-semibold text-teal-700'
                                : 'text-slate-600'
                          }
                        >
                          {p.verificationStatus}
                        </span>
                      </td>
                      <td className="py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            impersonateWorker(p);
                            onNavigate?.('provider-dashboard');
                          }}
                          className="px-3 py-1 rounded bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-semibold whitespace-nowrap cursor-pointer"
                        >
                          Open Portal
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'customers' && (
            <div className="bg-white border border-slate-200 rounded-2xl p-6 overflow-x-auto">
              <h2 className="font-display text-lg font-bold text-slate-900 mb-4">
                Customers ({customers.length})
              </h2>
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="py-2 pr-4">Name</th>
                    <th className="py-2 pr-4">Location</th>
                    <th className="py-2 pr-4">Status</th>
                    <th className="py-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {customers.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-6 text-center text-slate-500">
                        No customers registered yet.
                      </td>
                    </tr>
                  ) : (
                    customers.map((u) => (
                      <tr key={u.uid}>
                        <td className="py-2.5 pr-4 font-semibold text-slate-900">{u.fullName}</td>
                        <td className="py-2.5 pr-4">
                          {u.area}, {u.city}
                        </td>
                        <td className="py-2.5 pr-4">{u.isSuspended ? 'Suspended' : 'Active'}</td>
                        <td className="py-2.5 text-right space-x-2 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={async () => {
                              const { contact } = await fetchUserAccountByUid(u.uid);
                              impersonateCustomer(u, contact);
                              onNavigate?.('customer-dashboard');
                            }}
                            className="px-3 py-1 rounded bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-semibold cursor-pointer"
                          >
                            Open Portal
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void adminToggleUserSuspension(
                                firebaseUser.uid,
                                u.uid,
                                !u.isSuspended
                              )
                            }
                            className="px-3 py-1 rounded border border-slate-200 text-xs font-semibold hover:bg-slate-50 cursor-pointer"
                          >
                            {u.isSuspended ? 'Reinstate' : 'Suspend'}
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'bookings' && (
            <div className="space-y-6">
              <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <h2 className="font-display text-lg font-bold text-slate-900">
                    Requests & WhatsApp Dispatch
                  </h2>
                  {bookings.length > 0 && (
                    <div className="flex items-center gap-2 shrink-0">
                      {confirmResetMode === 'queues' ? (
                        <div className="flex items-center gap-2 bg-red-50 border border-red-200 px-3 py-1.5 rounded-lg text-xs">
                          <span className="font-semibold text-red-800">
                            Clear {bookings.length} items?
                          </span>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleFreshReset(false)}
                            className="px-2.5 py-1 rounded bg-red-700 text-white font-semibold cursor-pointer"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmResetMode(null)}
                            className="px-2 py-1 rounded border border-slate-300 bg-white text-slate-700 font-semibold cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmResetMode('queues')}
                          className="px-3.5 py-1.5 rounded-lg border border-red-200 text-red-700 hover:bg-red-50 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Clear Queues ({bookings.length})
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] font-semibold">
                  {[
                    '1. Watch Video & Send Quote',
                    '2. Customer Approves Rate',
                    '3. Assign Verified Worker',
                    '4. Worker Starts & Marks Done',
                  ].map((stepLabel) => (
                    <div
                      key={stepLabel}
                      className="px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-slate-700 text-center"
                    >
                      {stepLabel}
                    </div>
                  ))}
                </div>

                {bookings.length === 0 ? (
                  <p className="text-sm text-slate-500 py-4">No requests in queue.</p>
                ) : (
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                    <div className="lg:col-span-5 space-y-2 max-h-[540px] overflow-y-auto pr-1">
                      {bookings.map((b) => {
                        const active = selectedRequest?.id === b.id;
                        return (
                          <button
                            key={b.id}
                            type="button"
                            onClick={() => {
                              setSelectedReqId(b.id);
                              setQuoteRateInput(b.finalPricePkr > 0 ? String(b.finalPricePkr) : '2500');
                              setWhatsappNoteInput(b.whatsappNote || '');
                            }}
                            className={`w-full text-left p-3.5 rounded-xl border transition-colors cursor-pointer ${
                              active
                                ? 'bg-slate-900 text-white border-slate-900'
                                : 'bg-slate-50 text-slate-900 border-slate-200 hover:border-teal-600'
                            }`}
                          >
                            <div className="flex justify-between gap-2 text-xs font-bold">
                              <span className="truncate">{b.serviceTitle}</span>
                              <span className="font-mono shrink-0">
                                {b.finalPricePkr > 0 ? formatPkr(b.finalPricePkr) : 'Unquoted'}
                              </span>
                            </div>
                            <p
                              className={`text-xs mt-1 ${
                                active ? 'text-slate-300' : 'text-slate-600'
                              }`}
                            >
                              {b.customerName} · {b.customerArea}, {b.customerCity}
                            </p>
                            <p
                              className={`text-[11px] mt-0.5 font-semibold ${
                                active ? 'text-teal-300' : 'text-teal-700'
                              }`}
                            >
                              {b.status}
                            </p>
                          </button>
                        );
                      })}
                    </div>

                    <div className="lg:col-span-7">
                      {selectedRequest && (
                        <div className="border border-slate-200 rounded-xl p-5 space-y-4">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <h3 className="font-display text-base font-bold text-slate-900">
                                {selectedRequest.serviceTitle} ({selectedRequest.categoryName})
                              </h3>
                              <p className="text-xs text-slate-600 mt-0.5">
                                {selectedRequest.customerName} ·{' '}
                                <span className="font-mono">{selectedRequest.customerPhone}</span>
                              </p>
                              <p className="text-xs text-slate-500">
                                {selectedRequest.customerAddress}, {selectedRequest.customerArea},{' '}
                                {selectedRequest.customerCity} · {selectedRequest.scheduledDate} (
                                {selectedRequest.scheduledSlot})
                              </p>
                            </div>
                            <span className="text-xs font-bold text-teal-700 shrink-0">
                              {selectedRequest.status}
                            </span>
                          </div>

                          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700">
                            {selectedRequest.problemDescription}
                            {selectedRequest.photoNote && (
                              <p className="mt-1 text-slate-500">Note: {selectedRequest.photoNote}</p>
                            )}
                          </div>

                          {selectedRequest.videoUrl && (
                            <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-950">
                              <video
                                src={selectedRequest.videoUrl}
                                controls
                                className="w-full max-h-56 object-contain"
                              />
                            </div>
                          )}

                          <div className="pt-3 border-t border-slate-200 space-y-2.5">
                            <p className="text-xs font-bold text-slate-900">1. Quote & WhatsApp</p>
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                              <input
                                type="number"
                                min={100}
                                value={quoteRateInput}
                                onChange={(e) => setQuoteRateInput(e.target.value)}
                                placeholder="Rate (PKR)"
                                className="border border-slate-200 rounded-lg px-2.5 py-2 text-xs font-mono"
                              />
                              <input
                                type="text"
                                value={whatsappNoteInput}
                                onChange={(e) => setWhatsappNoteInput(e.target.value)}
                                placeholder="Quote note..."
                                className="sm:col-span-2 border border-slate-200 rounded-lg px-2.5 py-2 text-xs"
                              />
                            </div>
                            <div className="flex flex-wrap gap-2">
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleSendCompanyQuote(selectedRequest)}
                                className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
                              >
                                Send Quote
                              </button>
                              <a
                                href={buildWhatsAppLink(
                                  selectedRequest.customerPhone,
                                  `Assalam-o-Alaikum ${selectedRequest.customerName}, TrustMate reviewed your video for "${selectedRequest.serviceTitle}". Rate: Rs. ${Number(quoteRateInput || selectedRequest.finalPricePkr || 0).toLocaleString('en-PK')}. ${whatsappNoteInput ? whatsappNoteInput + ' ' : ''}Reply to confirm.`
                                )}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                              >
                                WhatsApp ({selectedRequest.customerPhone})
                              </a>
                            </div>
                          </div>

                          <div className="pt-3 border-t border-slate-200 space-y-2.5">
                            <div className="flex items-center justify-between gap-2">
                              <p className="text-xs font-bold text-slate-900">2. Assign Verified Worker</p>
                              {pendingVerifications.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() => setTab('verifications')}
                                  className="text-[11px] font-semibold text-orange-600 hover:underline cursor-pointer"
                                >
                                  Approve {pendingVerifications.length} pending in CNIC Queue →
                                </button>
                              )}
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              <select
                                value={assignProviderId}
                                onChange={(e) => {
                                  const nextId = e.target.value;
                                  setAssignProviderId(nextId);
                                  const found = verifiedProviders.find((x) => x.uid === nextId);
                                  if (found?.phone) setAssignWorkerPhone(found.phone);
                                }}
                                className="border border-slate-200 rounded-lg px-2.5 py-2 text-xs bg-white"
                              >
                                {verifiedProviders.map((p) => (
                                  <option key={p.uid} value={p.uid}>
                                    {p.fullName} — {p.primaryCategory} ({p.city})
                                  </option>
                                ))}
                              </select>
                              <input
                                type="tel"
                                value={assignWorkerPhone}
                                onChange={(e) => setAssignWorkerPhone(e.target.value)}
                                placeholder="+92 300 4112201"
                                className="border border-slate-200 rounded-lg px-2.5 py-2 text-xs font-mono"
                              />
                            </div>
                            <button
                              type="button"
                              disabled={busy || verifiedProviders.length === 0}
                              onClick={() => void handleAssignVerifiedWorker(selectedRequest)}
                              className="px-4 py-2 rounded-lg bg-orange-600 hover:bg-orange-700 disabled:bg-slate-300 text-white text-xs font-semibold cursor-pointer"
                            >
                              Assign Worker & Reveal Details
                            </button>

                            {selectedRequest.providerId !== 'company-pending' && (() => {
                              const assignedWorker = allProviders.find(
                                (p) => p.uid === selectedRequest.providerId
                              );
                              if (!assignedWorker) return null;
                              return (
                                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2 text-xs">
                                  <div>
                                    <p className="font-bold text-slate-900">
                                      {assignedWorker.fullName}
                                    </p>
                                    {selectedRequest.completedAt && (
                                      <p className="font-mono text-[11px] text-teal-700">
                                        Done: {new Date(selectedRequest.completedAt).toLocaleString('en-PK')}
                                      </p>
                                    )}
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      impersonateWorker(assignedWorker);
                                      onNavigate?.('provider-dashboard');
                                    }}
                                    className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold shrink-0 cursor-pointer"
                                  >
                                    Worker Portal
                                  </button>
                                </div>
                              );
                            })()}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl p-6 overflow-x-auto">
                <h2 className="font-display text-lg font-bold text-slate-900 mb-3">
                  All Bookings ({bookings.length})
                </h2>
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 text-slate-500">
                    <tr>
                      <th className="py-2 pr-3">Service</th>
                      <th className="py-2 pr-3">Customer</th>
                      <th className="py-2 pr-3">Worker</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2 pr-3 text-right">Quote</th>
                      <th className="py-2">Payment</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 tabular-nums">
                    {bookings.map((b) => (
                      <tr key={b.id}>
                        <td className="py-2.5 pr-3 font-medium text-slate-900">{b.serviceTitle}</td>
                        <td className="py-2.5 pr-3">{b.customerName}</td>
                        <td className="py-2.5 pr-3">{b.providerName}</td>
                        <td className="py-2.5 pr-3 font-semibold">{b.status}</td>
                        <td className="py-2.5 pr-3 text-right font-mono">
                          {b.finalPricePkr > 0 ? formatPkr(b.finalPricePkr) : 'Pending'}
                        </td>
                        <td className="py-2.5">
                          <div className="flex items-center gap-2">
                            <span>
                              {b.paymentMethod} ({b.paymentStatus})
                            </span>
                            {b.paymentStatus === 'Pending Verification' && (
                              <button
                                type="button"
                                onClick={() =>
                                  void verifyBookingPayment(b, 'Super Admin', 'Verified')
                                }
                                className="px-2 py-1 rounded bg-teal-700 text-white text-[11px] font-semibold cursor-pointer"
                              >
                                Verify
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'categories' && (
            <div className="space-y-6">
              <form
                onSubmit={handleAddCategory}
                className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3"
              >
                <h2 className="font-display text-lg font-bold text-slate-900">Add Trade</h2>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="text"
                    required
                    value={catName}
                    onChange={(e) => setCatName(e.target.value)}
                    placeholder="Trade Name"
                    className="sm:col-span-2 border border-slate-200 rounded-lg px-3 py-2 text-xs"
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="px-4 py-2 rounded-lg bg-orange-600 text-white text-xs font-semibold cursor-pointer"
                  >
                    Save
                  </button>
                </div>
                <input
                  type="text"
                  required
                  minLength={10}
                  value={catDesc}
                  onChange={(e) => setCatDesc(e.target.value)}
                  placeholder="Short description..."
                  className="w-full border border-slate-200 rounded-lg px-3 py-2 text-xs"
                />
              </form>

              <div className="bg-white border border-slate-200 rounded-2xl p-6">
                <h3 className="font-display text-base font-bold text-slate-900 mb-3">
                  Trades ({categories.length})
                </h3>
                <div className="divide-y divide-slate-100 text-xs">
                  {categories.map((c) => (
                    <div key={c.id} className="py-2.5 flex items-center justify-between gap-4">
                      <span className="font-semibold text-slate-900">{c.name}</span>
                      <span className="text-slate-500 truncate">{c.description}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'complaints' && (
            <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
              <h2 className="font-display text-lg font-bold text-slate-900">
                Disputes ({complaints.length})
              </h2>
              {complaints.length === 0 ? (
                <p className="text-sm text-slate-500">No disputes filed.</p>
              ) : (
                <div className="divide-y divide-slate-200">
                  {complaints.map((c) => (
                    <div key={c.id} className="py-3.5 space-y-1.5 text-xs">
                      <div className="flex justify-between">
                        <strong className="text-slate-900">
                          [{c.category}] {c.subject}
                        </strong>
                        <span className="font-semibold text-teal-700">{c.status}</span>
                      </div>
                      <p className="text-slate-600">{c.description}</p>
                      <div className="flex gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() =>
                            void adminResolveComplaint({
                              adminUid: firebaseUser.uid,
                              complaint: c,
                              status: 'Resolved',
                              adminResolution: 'Resolved by Admin.',
                            })
                          }
                          className="px-3 py-1 rounded bg-teal-700 text-white font-semibold cursor-pointer"
                        >
                          Resolve
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void adminResolveComplaint({
                              adminUid: firebaseUser.uid,
                              complaint: c,
                              status: 'Dismissed',
                              adminResolution: 'Dismissed.',
                            })
                          }
                          className="px-3 py-1 rounded border border-slate-300 text-slate-700 font-semibold cursor-pointer"
                        >
                          Dismiss
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'reviews' && (
            <div className="space-y-6">
              <div className="bg-white border border-slate-200 rounded-2xl p-6">
                <h2 className="font-display text-lg font-bold text-slate-900 mb-3">
                  Reviews ({reviews.length})
                </h2>
                <div className="divide-y divide-slate-100 text-xs">
                  {reviews.map((r) => (
                    <div key={r.id} className="py-2.5">
                      <span className="font-semibold text-slate-900">{r.customerName}</span> ·{' '}
                      <span>{r.categoryName}</span> ·{' '}
                      <span className="text-amber-600 font-semibold">{r.rating}/5</span>
                      <p className="text-slate-600 mt-0.5">{r.comment}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl p-6">
                <h3 className="font-display text-base font-bold text-slate-900 mb-3">
                  Audit Logs ({auditLogs.length})
                </h3>
                <div className="divide-y divide-slate-100 text-xs font-mono">
                  {auditLogs.map((log) => (
                    <div key={log.id} className="py-2 flex justify-between gap-4">
                      <span>
                        [{log.action}] {log.summary}
                      </span>
                      <span className="text-slate-400 shrink-0">{log.targetId}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'admins' && (
            <div className="space-y-6">
              <form
                onSubmit={handleGrantAdminForm}
                className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3"
              >
                <h2 className="font-display text-lg font-bold text-slate-900">Add Admin</h2>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="text"
                    required
                    value={newAdminUid}
                    onChange={(e) => setNewAdminUid(e.target.value)}
                    placeholder="User UID"
                    className="border border-slate-200 rounded-lg px-3 py-2 text-xs font-mono"
                  />
                  <input
                    type="email"
                    required
                    value={newAdminEmail}
                    onChange={(e) => setNewAdminEmail(e.target.value)}
                    placeholder="Email"
                    className="border border-slate-200 rounded-lg px-3 py-2 text-xs"
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    Grant Admin
                  </button>
                </div>
              </form>

              <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
                <h3 className="font-display text-base font-bold text-slate-900">Admins</h3>
                <div className="divide-y divide-slate-100 text-xs">
                  <div className="py-2.5 flex items-center justify-between gap-4">
                    <span className="font-semibold text-slate-900">
                      {ADMIN_EMAIL || 'Configured Super Admin'}
                    </span>
                    <span className="font-mono text-teal-700 font-semibold">Owner</span>
                  </div>
                  {adminsList.map((adm) => (
                    <div key={adm.uid} className="py-2.5 flex items-center justify-between gap-4">
                      <div>
                        <p className="font-semibold text-slate-900">{adm.email}</p>
                        <p className="font-mono text-[11px] text-slate-500">{adm.uid}</p>
                      </div>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleToggleAdmin(adm.uid, adm.email, false)}
                        className="px-3 py-1 rounded-lg border border-red-200 text-red-700 text-xs font-semibold cursor-pointer"
                      >
                        Revoke
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3 overflow-x-auto">
                <h3 className="font-display text-base font-bold text-slate-900">Users</h3>
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 text-slate-500">
                    <tr>
                      <th className="py-2 pr-4">Name</th>
                      <th className="py-2 pr-4">UID</th>
                      <th className="py-2 pr-4">Role</th>
                      <th className="py-2 text-right">Access</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {users.map((u) => {
                      const hasDoc = adminsList.some((a) => a.uid === u.uid);
                      return (
                        <tr key={u.uid}>
                          <td className="py-2.5 pr-4 font-semibold text-slate-900">{u.fullName}</td>
                          <td className="py-2.5 pr-4 font-mono text-[11px] text-slate-500">{u.uid}</td>
                          <td className="py-2.5 pr-4">{u.role}</td>
                          <td className="py-2.5 text-right">
                            <button
                              type="button"
                              disabled={busy || u.uid === firebaseUser.uid}
                              onClick={() =>
                                void handleToggleAdmin(
                                  u.uid,
                                  `${u.fullName.toLowerCase().replace(/\s+/g, '.')}@trustmate.pk`,
                                  !hasDoc
                                )
                              }
                              className={`px-3 py-1 rounded text-xs font-semibold cursor-pointer ${
                                hasDoc
                                  ? 'border border-red-200 text-red-700'
                                  : 'bg-slate-900 text-white disabled:opacity-40'
                              }`}
                            >
                              {hasDoc ? 'Revoke' : 'Grant'}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'settings' && (
            <form
              onSubmit={handleSaveSettings}
              className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5"
            >
              <h2 className="font-display text-lg font-bold text-slate-900">Platform Settings</h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Commission (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={50}
                    value={commissionRatePct}
                    onChange={(e) => setCommissionRatePct(Number(e.target.value))}
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Support Email
                  </label>
                  <input
                    type="email"
                    value={supportEmail}
                    onChange={(e) => setSupportEmail(e.target.value)}
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Support Phone
                  </label>
                  <input
                    type="text"
                    value={supportPhone}
                    onChange={(e) => setSupportPhone(e.target.value)}
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm font-mono"
                  />
                </div>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-2.5">
                <p className="text-slate-600">
                  Firestore: <strong>{isFromDatabase ? 'Connected' : 'Preview'}</strong> ({categories.length} Trades · {allProviders.length} Workers) · WhatsApp:{' '}
                  <strong>{whatsappStatus?.whatsappConfigured ? 'Cloud API' : 'Direct Link'}</strong>
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleSeedDatabase()}
                    className="px-3.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Database className="w-3.5 h-3.5 text-teal-700" />
                    {busy ? 'Syncing...' : 'Sync Demo Catalog'}
                  </button>

                  {confirmResetMode === 'full' ? (
                    <div className="flex items-center gap-2 bg-red-50 border border-red-200 px-3 py-1.5 rounded-lg">
                      <span className="font-semibold text-red-800">Wipe queues & test users?</span>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleFreshReset(true)}
                        className="px-2.5 py-1 rounded bg-red-700 text-white font-semibold cursor-pointer"
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmResetMode(null)}
                        className="px-2 py-1 rounded border border-slate-300 bg-white text-slate-700 font-semibold cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setConfirmResetMode('full')}
                      className="px-3.5 py-1.5 rounded-lg border border-red-200 bg-white hover:bg-red-50 text-red-700 font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Fresh Start Reset
                    </button>
                  )}
                </div>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="px-5 py-2 rounded-lg bg-orange-600 text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                Save Settings
              </button>
            </form>
          )}
        </div>
      </div>

      {cnicLightbox && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-3xl w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900">
                  {cnicLightbox.providerName}
                </h3>
                <p className="font-mono text-xs text-slate-500">CNIC: {cnicLightbox.cnicNumber}</p>
              </div>
              <button
                type="button"
                onClick={() => setCnicLightbox(null)}
                className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 cursor-pointer"
                aria-label="Close CNIC lightbox"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {cnicLightbox.frontUrl && (
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-slate-700">Front</p>
                  <img
                    src={cnicLightbox.frontUrl}
                    alt="CNIC Front"
                    className="w-full max-h-80 object-contain rounded-xl border border-slate-200 bg-slate-100"
                  />
                </div>
              )}
              {cnicLightbox.backUrl && (
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-slate-700">Back</p>
                  <img
                    src={cnicLightbox.backUrl}
                    alt="CNIC Back"
                    className="w-full max-h-80 object-contain rounded-xl border border-slate-200 bg-slate-100"
                  />
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
