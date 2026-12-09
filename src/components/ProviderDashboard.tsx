import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Briefcase,
  Calendar,
  CheckCircle2,
  Clock,
  DollarSign,
  FileImage,
  LogOut,
  MessageSquare,
  Play,
  Plus,
  Send,
  Settings,
  ShieldCheck,
  Star,
  Upload,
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
import { collection, doc, getDoc, limit, onSnapshot, query, where } from 'firebase/firestore';
import { CITY_AREAS, formatPkr, SUPPORTED_CITIES, WEEK_DAYS } from '../lib/constants';
import { db } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import {
  addProviderService,
  fetchBookingMessages,
  registerOrUpdateProviderProfile,
  sendBookingMessage,
  updateBookingStatusAction,
  uploadCnicCopyImage,
  verifyBookingPayment,
} from '../lib/marketplaceService';
import {
  BookingRecord,
  ChatMessage,
  ProviderProfile,
  ProviderServiceItem,
  ProviderVerification,
  ReviewRecord,
  ServiceCategory,
} from '../lib/types';
import { PageRoute } from './TopNav';

type ProviderTab =
  | 'overview'
  | 'requests'
  | 'bookings'
  | 'calendar'
  | 'services'
  | 'earnings'
  | 'availability'
  | 'reviews'
  | 'verification';

export function ProviderDashboard({
  categories,
  providers,
  services,
  reviews,
  onNavigate,
  onRefreshCatalog,
}: {
  categories: ServiceCategory[];
  providers: ProviderProfile[];
  services: ProviderServiceItem[];
  reviews: ReviewRecord[];
  onNavigate: (route: PageRoute) => void;
  onRefreshCatalog: () => Promise<void>;
}) {
  const {
    firebaseUser,
    authReady,
    isAdmin,
    ownProviderProfile,
    impersonatedProvider,
    effectiveProviderUid,
    impersonateWorker,
    refreshProviderProfile,
    signOut,
  } = useAuth();

  const [tab, setTab] = useState<ProviderTab>('overview');
  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [verification, setVerification] = useState<ProviderVerification | null>(null);
  const [selectedBooking, setSelectedBooking] = useState<BookingRecord | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [completionNotes, setCompletionNotes] = useState<Record<string, string>>({});
  const [cashAmounts, setCashAmounts] = useState<Record<string, string>>({});
  const [cashNotes, setCashNotes] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState('');
  const [busy, setBusy] = useState(false);
  const [resolvingProfile, setResolvingProfile] = useState(false);

  const [srvTitle, setSrvTitle] = useState('');
  const [srvDesc, setSrvDesc] = useState('');
  const [srvCategory, setSrvCategory] = useState(categories[0]?.id || 'cat-plumbing');
  const [srvDuration, setSrvDuration] = useState(90);

  const myProvider = useMemo(
    () =>
      impersonatedProvider ||
      ownProviderProfile ||
      providers.find((p) => p.uid === effectiveProviderUid) ||
      null,
    [providers, effectiveProviderUid, impersonatedProvider, ownProviderProfile]
  );

  useEffect(() => {
    if (!authReady || !effectiveProviderUid || myProvider) return;
    let active = true;
    setResolvingProfile(true);
    void refreshProviderProfile(effectiveProviderUid)
      .then((found) => {
        if (active && found) {
          void onRefreshCatalog();
        }
      })
      .finally(() => {
        if (active) setResolvingProfile(false);
      });
    return () => {
      active = false;
    };
  }, [authReady, effectiveProviderUid, myProvider, refreshProviderProfile, onRefreshCatalog]);

  const [isAvailable, setIsAvailable] = useState(myProvider?.isAvailable ?? true);
  const [workingHours, setWorkingHours] = useState(
    myProvider?.workingHours || '09:00 AM - 07:00 PM'
  );
  const [availableDays, setAvailableDays] = useState<string[]>(
    myProvider?.availableDays || ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
  );
  const [city, setCity] = useState(myProvider?.city || 'Karachi');
  const [areas, setAreas] = useState<string[]>(myProvider?.areas || ['DHA']);

  const [cnicFrontInput, setCnicFrontInput] = useState('');
  const [cnicBackInput, setCnicBackInput] = useState('');
  const [uploadingFront, setUploadingFront] = useState(false);
  const [uploadingBack, setUploadingBack] = useState(false);

  useEffect(() => {
    if (myProvider) {
      setIsAvailable(myProvider.isAvailable);
      setWorkingHours(myProvider.workingHours);
      setAvailableDays(myProvider.availableDays);
      setCity(myProvider.city);
      setAreas(myProvider.areas);
    }
  }, [myProvider]);

  useEffect(() => {
    if (!authReady || !firebaseUser?.uid || !effectiveProviderUid) return;
    if (!isAdmin && effectiveProviderUid !== firebaseUser.uid) return;
    getDoc(doc(db, 'provider_verifications', effectiveProviderUid))
      .then((snap) => {
        if (snap.exists()) {
          const data = snap.data() as ProviderVerification;
          setVerification(data);
          setCnicFrontInput(data.cnicFrontImageUrl || '');
          setCnicBackInput(data.cnicBackImageUrl || '');
        } else {
          setVerification(null);
        }
      })
      .catch(() => {});

    const q = query(
      collection(db, 'bookings'),
      where('providerId', '==', effectiveProviderUid),
      limit(100)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ ...d.data(), id: d.id }) as BookingRecord)
          .sort((a, b) => {
            const ta = (a.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
            const tb = (b.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
            return tb - ta;
          });
        setBookings(list);
        if (selectedBooking) {
          const refreshed = list.find((b) => b.id === selectedBooking.id);
          if (refreshed) setSelectedBooking(refreshed);
        } else if (list.length > 0) {
          setSelectedBooking(list[0]);
        }
      },
      (err) => console.warn('Provider bookings listener:', err.message)
    );
    return unsub;
  }, [authReady, firebaseUser?.uid, isAdmin, effectiveProviderUid, selectedBooking?.id]);

  useEffect(() => {
    if (!selectedBooking) {
      setMessages([]);
      return;
    }
    fetchBookingMessages(selectedBooking.id).then(setMessages).catch(() => setMessages([]));
  }, [selectedBooking?.id]);

  const myServices = services.filter((s) => s.providerId === effectiveProviderUid);
  const myReviews = reviews.filter((r) => r.providerId === effectiveProviderUid);

  const activeJobs = bookings.filter((b) =>
    ['Worker Assigned', 'Accepted', 'In Progress'].includes(b.status)
  );
  const completedJobs = bookings.filter((b) => b.status === 'Completed');
  const awaitingPaymentJobs = completedJobs.filter((b) => b.paymentStatus !== 'Verified');

  const netEarnings = completedJobs.reduce((sum, b) => sum + b.providerEarningsPkr, 0);

  const avgRating =
    myReviews.length > 0
      ? myReviews.reduce((s, r) => s + r.rating, 0) / myReviews.length
      : myProvider?.ratingAvg || 0;

  const monthlyChartData = useMemo(() => {
    const map = new Map<string, { month: string; earnings: number; commission: number }>();
    for (const b of completedJobs) {
      const month = b.scheduledDate.slice(0, 7) || 'Current';
      const entry = map.get(month) || { month, earnings: 0, commission: 0 };
      entry.earnings += b.providerEarningsPkr;
      entry.commission += b.commissionAmountPkr;
      map.set(month, entry);
    }
    const arr = Array.from(map.values()).sort((a, b) => a.month.localeCompare(b.month));
    return arr.length > 0 ? arr : [{ month: 'No Data', earnings: 0, commission: 0 }];
  }, [completedJobs]);

  const calendarGroups = useMemo(() => {
    const groups = new Map<string, BookingRecord[]>();
    for (const b of bookings.filter((x) =>
      ['Worker Assigned', 'Pending', 'Accepted', 'In Progress'].includes(x.status)
    )) {
      const arr = groups.get(b.scheduledDate) || [];
      arr.push(b);
      groups.set(b.scheduledDate, arr);
    }
    return Array.from(groups.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [bookings]);

  if (!authReady || resolvingProfile) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16">
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-600">
          Loading Worker Portal...
        </div>
      </div>
    );
  }

  if (!myProvider || !effectiveProviderUid) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16">
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-4">
          <h1 className="font-display text-2xl font-bold text-slate-900">
            {firebaseUser ? 'Complete Worker Registration' : 'Worker Sign In Needed'}
          </h1>
          <p className="text-xs text-slate-500">
            {firebaseUser
              ? `Signed in as ${firebaseUser.email || 'account'}. Submit your trade & CNIC profile to activate your Worker Portal.`
              : 'Sign in with your Worker Email & Password or register a new worker profile.'}
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('login')}
              className="px-5 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold cursor-pointer"
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => onNavigate('register-provider')}
              className="px-5 py-2.5 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold cursor-pointer"
            >
              Register as Worker
            </button>
          </div>
        </div>
      </div>
    );
  }

  const handleBookingAction = async (
    booking: BookingRecord,
    nextStatus: BookingRecord['status'],
    note: string,
    completionNoteText?: string
  ) => {
    setBusy(true);
    setFeedback('');
    try {
      await updateBookingStatusAction({
        booking,
        nextStatus,
        actorName: myProvider.fullName,
        note,
        completionNote: completionNoteText,
      });
      await onRefreshCatalog();
      if (nextStatus === 'Completed') {
        const doneTime = new Date().toLocaleTimeString('en-PK', {
          hour: '2-digit',
          minute: '2-digit',
        });
        setFeedback(`Done logged at ${doneTime}. You can now confirm Cash or payment received below.`);
      } else {
        setFeedback(`Updated to ${nextStatus}.`);
      }
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to update job.');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmPaymentReceived = async (booking: BookingRecord) => {
    const rawVal = cashAmounts[booking.id];
    const parsedAmount = rawVal !== undefined && rawVal.trim() !== ''
      ? Number(rawVal)
      : booking.finalPricePkr;
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setFeedback('Enter the received PKR amount to confirm payment.');
      return;
    }
    setBusy(true);
    setFeedback('');
    try {
      await verifyBookingPayment(booking, myProvider.fullName, 'Verified', {
        receivedAmountPkr: parsedAmount,
        cashNote: cashNotes[booking.id],
      });
      await onRefreshCatalog();
      setFeedback(
        `Confirmed receiving ${formatPkr(parsedAmount)} (${booking.paymentMethod}) from ${booking.customerName}.`
      );
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to confirm payment.');
    } finally {
      setBusy(false);
    }
  };

  const handleDoneAndCashReceived = async (booking: BookingRecord) => {
    const rawVal = cashAmounts[booking.id];
    const parsedAmount = rawVal !== undefined && rawVal.trim() !== ''
      ? Number(rawVal)
      : booking.finalPricePkr;
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setFeedback('Enter the cash amount received or mark Done first.');
      return;
    }
    setBusy(true);
    setFeedback('');
    try {
      await updateBookingStatusAction({
        booking,
        nextStatus: 'Completed',
        actorName: myProvider.fullName,
        note: 'Worker pressed Done & Cash Received.',
        completionNote: completionNotes[booking.id],
      });
      const completedBooking: BookingRecord = {
        ...booking,
        status: 'Completed',
        paymentStatus:
          booking.paymentMethod === 'Cash' && booking.paymentStatus === 'Unpaid'
            ? 'Pending Verification'
            : booking.paymentStatus,
      };
      await verifyBookingPayment(completedBooking, myProvider.fullName, 'Verified', {
        receivedAmountPkr: parsedAmount,
        cashNote: cashNotes[booking.id] || 'Cash received on completion.',
      });
      await onRefreshCatalog();
      setFeedback(
        `Job marked Done and confirmed receiving ${formatPkr(parsedAmount)} (${booking.paymentMethod}).`
      );
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to complete and confirm cash.');
    } finally {
      setBusy(false);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBooking || !firebaseUser || !newMessage.trim()) return;
    setBusy(true);
    try {
      await sendBookingMessage({
        booking: selectedBooking,
        senderUid: effectiveProviderUid,
        senderName: myProvider.fullName,
        senderRole: 'provider',
        body: newMessage,
      });
      setNewMessage('');
      setMessages(await fetchBookingMessages(selectedBooking.id));
    } finally {
      setBusy(false);
    }
  };

  const handleAddService = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveProviderUid) return;
    setBusy(true);
    try {
      await addProviderService({
        providerId: effectiveProviderUid,
        categoryId: srvCategory,
        title: srvTitle.trim(),
        description: srvDesc.trim(),
        pricingMode: 'custom_quote',
        pricePkr: 0,
        durationMins: Number(srvDuration),
        isActive: true,
      });
      setSrvTitle('');
      setSrvDesc('');
      await onRefreshCatalog();
      setFeedback('Task added.');
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateAvailability = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveProviderUid) return;
    setBusy(true);
    try {
      await registerOrUpdateProviderProfile({
        uid: effectiveProviderUid,
        isExistingProvider: true,
        profile: {
          fullName: myProvider.fullName,
          photoUrl: myProvider.photoUrl || '',
          headline: myProvider.headline,
          bio: myProvider.bio,
          primaryCategory: myProvider.primaryCategory,
          categoryIds: myProvider.categoryIds,
          skills: myProvider.skills,
          experienceYears: myProvider.experienceYears,
          city,
          areas: areas.length > 0 ? areas : ['DHA'],
          workingHours,
          availableDays: availableDays.length > 0 ? availableDays : ['Mon'],
          isAvailable,
          pricingType: 'fixed',
          startingPricePkr: 0,
          loginEmail: myProvider.loginEmail,
          phone: myProvider.phone,
          demoCode: myProvider.demoCode,
        },
        verification: {
          cnicNumber: verification?.cnicNumber || '00000-0000000-0',
          cnicIssuanceYear: verification?.cnicIssuanceYear || '2020',
          cnicFrontImageUrl: verification?.cnicFrontImageUrl || cnicFrontInput || '',
          cnicBackImageUrl: verification?.cnicBackImageUrl || cnicBackInput || '',
          residentialAddress: verification?.residentialAddress || myProvider.city,
          contactPhone: verification?.contactPhone || myProvider.phone || '+923000000000',
        },
      });
      await onRefreshCatalog();
      setFeedback('Availability saved.');
    } finally {
      setBusy(false);
    }
  };

  const handleUploadCnicCopy = async (side: 'front' | 'back', file: File | null) => {
    if (!file) return;
    setFeedback('');
    if (side === 'front') setUploadingFront(true);
    else setUploadingBack(true);
    try {
      const { imageUrl } = await uploadCnicCopyImage(file);
      if (side === 'front') setCnicFrontInput(imageUrl);
      else setCnicBackInput(imageUrl);
      setFeedback(`CNIC ${side} uploaded.`);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      if (side === 'front') setUploadingFront(false);
      else setUploadingBack(false);
    }
  };

  const handleResubmitCnicDocs = async () => {
    if (!effectiveProviderUid || !verification) return;
    setBusy(true);
    setFeedback('');
    try {
      await registerOrUpdateProviderProfile({
        uid: effectiveProviderUid,
        isExistingProvider: true,
        profile: {
          fullName: myProvider.fullName,
          photoUrl: myProvider.photoUrl || '',
          headline: myProvider.headline,
          bio: myProvider.bio,
          primaryCategory: myProvider.primaryCategory,
          categoryIds: myProvider.categoryIds,
          skills: myProvider.skills,
          experienceYears: myProvider.experienceYears,
          city: myProvider.city,
          areas: myProvider.areas,
          workingHours: myProvider.workingHours,
          availableDays: myProvider.availableDays,
          isAvailable: myProvider.isAvailable,
          pricingType: 'fixed',
          startingPricePkr: 0,
        },
        verification: {
          cnicNumber: verification.cnicNumber,
          cnicIssuanceYear: verification.cnicIssuanceYear,
          cnicFrontImageUrl: cnicFrontInput || verification.cnicFrontImageUrl || '',
          cnicBackImageUrl: cnicBackInput || verification.cnicBackImageUrl || '',
          residentialAddress: verification.residentialAddress,
          contactPhone: verification.contactPhone,
        },
      });
      const freshSnap = await getDoc(doc(db, 'provider_verifications', effectiveProviderUid));
      if (freshSnap.exists()) setVerification(freshSnap.data() as ProviderVerification);
      setFeedback('CNIC updated.');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Could not update CNIC.');
    } finally {
      setBusy(false);
    }
  };

  const formatTimestamp = (iso?: string) => {
    if (!iso) return '';
    try {
      return new Date(iso).toLocaleString('en-PK', {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return iso;
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {impersonatedProvider && (
        <div className="bg-slate-900 text-white rounded-xl px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-xs font-semibold text-teal-300">
            Worker Mode: {myProvider.fullName} · {myProvider.primaryCategory}
          </p>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('login')}
              className="px-3 py-1.5 rounded-lg border border-slate-700 hover:bg-slate-800 text-xs font-semibold cursor-pointer"
            >
              Switch Worker
            </button>
            <button
              type="button"
              onClick={() => {
                impersonateWorker(null);
                onNavigate('admin-dashboard');
              }}
              className="px-3 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Admin
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <aside className="lg:col-span-3 bg-white border border-slate-200 rounded-2xl p-5 h-fit space-y-5">
          <div>
            <p className="text-xs text-slate-500">Worker Portal</p>
            <h1 className="font-display text-lg font-bold text-slate-900 truncate">
              {myProvider.fullName}
            </h1>
            <p className="text-xs text-slate-500 truncate">
              {myProvider.primaryCategory} · {myProvider.city}
            </p>
            <p className="text-xs font-semibold text-teal-700 mt-1">
              {myProvider.verificationStatus}
            </p>
          </div>

          <nav className="space-y-1 text-xs font-semibold">
            {(
              [
                { id: 'overview', label: `Work Desk (${activeJobs.length})`, icon: Briefcase },
                { id: 'bookings', label: `Jobs (${bookings.length})`, icon: MessageSquare },
                { id: 'calendar', label: 'Schedule', icon: Calendar },
                { id: 'services', label: 'Tasks', icon: Plus },
                { id: 'earnings', label: 'Payouts', icon: DollarSign },
                { id: 'availability', label: 'Coverage', icon: Settings },
                { id: 'reviews', label: `Reviews (${myReviews.length})`, icon: Star },
                { id: 'verification', label: 'CNIC', icon: ShieldCheck },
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
          {myProvider.verificationStatus !== 'Verified' && (
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
              Status: <strong>{myProvider.verificationStatus}</strong> — Your request has been sent to TrustMate Admin. Once Admin verifies your CNIC, your profile will list in our public feed.
            </div>
          )}

          {feedback && (
            <div className="p-3.5 rounded-xl bg-teal-50 border border-teal-200 text-xs text-teal-900 flex justify-between items-center gap-3">
              <span>{feedback}</span>
              <button
                type="button"
                onClick={() => setFeedback('')}
                className="font-semibold shrink-0 cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          {tab === 'overview' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                {[
                  { label: 'Active Jobs', val: String(activeJobs.length) },
                  { label: 'Completed', val: String(completedJobs.length) },
                  { label: 'Rating', val: `${avgRating.toFixed(1)}★` },
                  { label: 'Net Earnings', val: formatPkr(netEarnings) },
                ].map((kpi) => (
                  <div key={kpi.label} className="bg-white border border-slate-200 rounded-xl p-4">
                    <p className="text-xs text-slate-500">{kpi.label}</p>
                    <p className="font-mono text-xl font-bold text-slate-900 mt-1 tabular-nums">
                      {kpi.val}
                    </p>
                  </div>
                ))}
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display text-lg font-bold text-slate-900">
                    Active Assigned Jobs ({activeJobs.length})
                  </h2>
                  <button
                    type="button"
                    onClick={() => setTab('bookings')}
                    className="text-xs font-semibold text-teal-700 hover:underline cursor-pointer"
                  >
                    All Jobs
                  </button>
                </div>

                {activeJobs.length === 0 ? (
                  <p className="text-xs text-slate-500 py-4 text-center">
                    No active jobs assigned right now.
                  </p>
                ) : (
                  <div className="space-y-4">
                    {activeJobs.map((job) => (
                      <div
                        key={job.id}
                        className="p-5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-3"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                          <div>
                            <h3 className="font-display text-base font-bold text-slate-900">
                              {job.serviceTitle} · <span className="text-teal-700 text-xs">{job.status}</span>
                            </h3>
                            <p className="text-xs text-slate-600 mt-0.5">
                              {job.customerName} ({job.customerPhone}) · {job.customerAddress},{' '}
                              {job.customerArea}, {job.customerCity}
                            </p>
                            <p className="text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5 mt-1">
                              <Clock className="w-3.5 h-3.5 text-orange-600" />
                              {job.scheduledDate} · {job.scheduledSlot}
                            </p>
                          </div>
                          {job.providerEarningsPkr > 0 && (
                            <span className="font-mono text-sm font-bold text-teal-700 tabular-nums shrink-0">
                              {formatPkr(job.providerEarningsPkr)}
                            </span>
                          )}
                        </div>

                        <p className="text-xs text-slate-600 bg-white border border-slate-200 rounded-lg p-3">
                          {job.problemDescription}
                        </p>

                        <input
                          type="text"
                          value={completionNotes[job.id] || ''}
                          onChange={(e) =>
                            setCompletionNotes((prev) => ({ ...prev, [job.id]: e.target.value }))
                          }
                          placeholder="Completion note (optional)..."
                          className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs"
                        />
                        <div className="flex flex-wrap items-center gap-2">
                          {(job.status === 'Worker Assigned' || job.status === 'Accepted') && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                void handleBookingAction(
                                  job,
                                  'In Progress',
                                  'Worker started work.'
                                )
                              }
                              className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <Play className="w-3.5 h-3.5" />
                              Start Work
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              void handleBookingAction(
                                job,
                                'Completed',
                                'Worker pressed Done.',
                                completionNotes[job.id]
                              )
                            }
                            className="px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Done
                          </button>
                          {job.finalPricePkr > 0 && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleDoneAndCashReceived(job)}
                              className="px-4 py-2 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <DollarSign className="w-3.5 h-3.5" />
                              Done & Cash Received
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedBooking(job);
                              setTab('bookings');
                            }}
                            className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
                          >
                            Video & Chat
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {awaitingPaymentJobs.length > 0 && (
                <div className="bg-white border border-amber-200 rounded-2xl p-6 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-display text-lg font-bold text-slate-900">
                      Confirm Cash / Payment Received ({awaitingPaymentJobs.length})
                    </h2>
                    <span className="text-xs font-semibold text-amber-700">
                      Action Needed
                    </span>
                  </div>
                  <div className="space-y-3">
                    {awaitingPaymentJobs.map((job) => (
                      <div
                        key={job.id}
                        className="p-4 rounded-xl border border-amber-200 bg-amber-50/60 space-y-3"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                          <div>
                            <p className="font-bold text-slate-900">
                              {job.serviceTitle} · {job.customerName}
                            </p>
                            <p className="text-slate-600">
                              {job.paymentMethod} · {job.paymentStatus} · {job.scheduledDate}
                            </p>
                          </div>
                          {job.finalPricePkr > 0 && (
                            <span className="font-mono font-bold text-teal-800">
                              Expected: {formatPkr(job.finalPricePkr)}
                            </span>
                          )}
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                          <input
                            type="number"
                            min={1}
                            value={
                              cashAmounts[job.id] ??
                              (job.finalPricePkr > 0 ? String(job.finalPricePkr) : '')
                            }
                            onChange={(e) =>
                              setCashAmounts((prev) => ({ ...prev, [job.id]: e.target.value }))
                            }
                            placeholder="Amount (Rs.)"
                            className="sm:col-span-3 bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs font-mono"
                          />
                          <input
                            type="text"
                            value={cashNotes[job.id] || ''}
                            onChange={(e) =>
                              setCashNotes((prev) => ({ ...prev, [job.id]: e.target.value }))
                            }
                            placeholder="Optional note (e.g. Received full cash from customer)"
                            className="sm:col-span-6 bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs"
                          />
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleConfirmPaymentReceived(job)}
                            className="sm:col-span-3 px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer"
                          >
                            Confirm {job.paymentMethod === 'Cash' ? 'Cash ' : ''}Received
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="bg-white border border-slate-200 rounded-2xl p-6">
                <h2 className="font-display text-base font-bold text-slate-900 mb-4">
                  Monthly Earnings
                </h2>
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={monthlyChartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                      <YAxis tick={{ fontSize: 12 }} />
                      <Tooltip />
                      <Bar dataKey="earnings" name="Payout (Rs.)" fill="#0f766e" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="commission" name="Fee (Rs.)" fill="#ea580c" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          )}

          {(tab === 'requests' || tab === 'bookings') && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-5 space-y-2.5">
                {bookings.length === 0 ? (
                  <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
                    No jobs assigned yet.
                  </div>
                ) : (
                  bookings.map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => setSelectedBooking(b)}
                      className={`w-full text-left p-4 rounded-xl border transition-colors cursor-pointer ${
                        selectedBooking?.id === b.id
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-900 border-slate-200 hover:border-teal-600'
                      }`}
                    >
                      <div className="flex justify-between gap-2">
                        <span className="text-sm font-bold truncate">{b.serviceTitle}</span>
                        <span className="font-mono text-xs font-semibold tabular-nums shrink-0">
                          {b.providerEarningsPkr > 0 ? formatPkr(b.providerEarningsPkr) : b.status}
                        </span>
                      </div>
                      <p
                        className={`text-xs mt-1 ${
                          selectedBooking?.id === b.id ? 'text-slate-300' : 'text-slate-600'
                        }`}
                      >
                        {b.customerName} · {b.customerArea}, {b.customerCity}
                      </p>
                      <p
                        className={`text-xs mt-0.5 font-semibold ${
                          selectedBooking?.id === b.id ? 'text-teal-300' : 'text-teal-700'
                        }`}
                      >
                        {b.scheduledDate} · {b.status}
                      </p>
                    </button>
                  ))
                )}
              </div>

              <div className="lg:col-span-7">
                {selectedBooking ? (
                  <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
                    <div>
                      <h3 className="font-display text-lg font-bold text-slate-900">
                        {selectedBooking.serviceTitle}
                      </h3>
                      <p className="text-xs text-slate-600 mt-0.5">
                        {selectedBooking.customerName} ({selectedBooking.customerPhone}) ·{' '}
                        {selectedBooking.customerAddress}, {selectedBooking.customerArea}
                      </p>
                      <p className="text-xs font-semibold text-teal-700 mt-1">
                        {selectedBooking.scheduledDate} · {selectedBooking.scheduledSlot}
                      </p>
                    </div>

                    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
                      <p>{selectedBooking.problemDescription}</p>
                      {selectedBooking.finalPricePkr > 0 && (
                        <p className="font-mono pt-1 font-semibold text-teal-700 tabular-nums">
                          Net Payout: {formatPkr(selectedBooking.providerEarningsPkr)}
                        </p>
                      )}
                      {selectedBooking.startedAt && (
                        <p className="font-mono text-slate-600">
                          Started: {formatTimestamp(selectedBooking.startedAt)}
                        </p>
                      )}
                      {selectedBooking.completedAt && (
                        <p className="font-mono text-teal-700 font-semibold">
                          Done: {formatTimestamp(selectedBooking.completedAt)}
                          {selectedBooking.completionNote
                            ? ` — ${selectedBooking.completionNote}`
                            : ''}
                        </p>
                      )}
                    </div>

                    {selectedBooking.videoUrl && (
                      <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-950">
                        <video
                          src={selectedBooking.videoUrl}
                          controls
                          className="w-full max-h-52 object-contain"
                        />
                      </div>
                    )}

                    {['Pending', 'Worker Assigned', 'Accepted', 'In Progress'].includes(
                      selectedBooking.status
                    ) && (
                      <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                        <input
                          type="text"
                          value={completionNotes[selectedBooking.id] || ''}
                          onChange={(e) =>
                            setCompletionNotes((prev) => ({
                              ...prev,
                              [selectedBooking.id]: e.target.value,
                            }))
                          }
                          placeholder="Completion note (optional)..."
                          className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs"
                        />
                        <div className="flex flex-wrap gap-2">
                          {selectedBooking.status === 'Pending' && (
                            <>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  void handleBookingAction(
                                    selectedBooking,
                                    'Accepted',
                                    'Accepted.'
                                  )
                                }
                                className="px-4 py-2 rounded-lg bg-teal-700 text-white text-xs font-semibold cursor-pointer"
                              >
                                Accept
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  void handleBookingAction(
                                    selectedBooking,
                                    'Rejected',
                                    'Declined.'
                                  )
                                }
                                className="px-4 py-2 rounded-lg border border-red-200 text-red-700 text-xs font-semibold cursor-pointer"
                              >
                                Decline
                              </button>
                            </>
                          )}

                          {(selectedBooking.status === 'Accepted' ||
                            selectedBooking.status === 'Worker Assigned') && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                void handleBookingAction(
                                  selectedBooking,
                                  'In Progress',
                                  'Started work.'
                                )
                              }
                              className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <Play className="w-3.5 h-3.5" />
                              Start Work
                            </button>
                          )}

                          {['Accepted', 'Worker Assigned', 'In Progress'].includes(
                            selectedBooking.status
                          ) && (
                            <>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  void handleBookingAction(
                                    selectedBooking,
                                    'Completed',
                                    'Done.',
                                    completionNotes[selectedBooking.id]
                                  )
                                }
                                className="px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Done
                              </button>
                              {selectedBooking.finalPricePkr > 0 && (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void handleDoneAndCashReceived(selectedBooking)}
                                  className="px-4 py-2 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                                >
                                  <DollarSign className="w-3.5 h-3.5" />
                                  Done & Cash Received
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </div>
                    )}

                    {selectedBooking.status === 'Completed' && (
                      <div className="p-4 rounded-xl bg-teal-50 border border-teal-200 space-y-2.5 text-xs">
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-teal-900 font-bold">
                            {selectedBooking.paymentMethod} · {selectedBooking.paymentStatus}
                          </span>
                          {selectedBooking.finalPricePkr > 0 && (
                            <span className="font-mono font-bold text-teal-900">
                              {formatPkr(selectedBooking.finalPricePkr)}
                            </span>
                          )}
                        </div>

                        {selectedBooking.paymentStatus === 'Verified' ? (
                          <p className="text-teal-800">
                            {[...selectedBooking.statusHistory]
                              .reverse()
                              .find((h) => h.note.toLowerCase().includes('confirmed receiving'))
                              ?.note || 'Payment receipt confirmed.'}
                          </p>
                        ) : (
                          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                            <input
                              type="number"
                              min={1}
                              value={
                                cashAmounts[selectedBooking.id] ??
                                (selectedBooking.finalPricePkr > 0
                                  ? String(selectedBooking.finalPricePkr)
                                  : '')
                              }
                              onChange={(e) =>
                                setCashAmounts((prev) => ({
                                  ...prev,
                                  [selectedBooking.id]: e.target.value,
                                }))
                              }
                              placeholder="Amount (Rs.)"
                              className="sm:col-span-3 bg-white border border-teal-200 rounded-lg px-2.5 py-1.5 text-xs font-mono"
                            />
                            <input
                              type="text"
                              value={cashNotes[selectedBooking.id] || ''}
                              onChange={(e) =>
                                setCashNotes((prev) => ({
                                  ...prev,
                                  [selectedBooking.id]: e.target.value,
                                }))
                              }
                              placeholder="Note (e.g. Received cash in full)"
                              className="sm:col-span-5 bg-white border border-teal-200 rounded-lg px-2.5 py-1.5 text-xs"
                            />
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleConfirmPaymentReceived(selectedBooking)}
                              className="sm:col-span-4 px-3.5 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold shrink-0 cursor-pointer"
                            >
                              Confirm {selectedBooking.paymentMethod === 'Cash' ? 'Cash ' : ''}Received
                            </button>
                          </div>
                        )}
                      </div>
                    )}

                    <div className="pt-3 border-t border-slate-200 space-y-2.5">
                      <h4 className="text-xs font-bold text-slate-900">Messages</h4>
                      <div className="max-h-36 overflow-y-auto space-y-1.5 bg-slate-50 p-3 rounded-xl border border-slate-200">
                        {messages.length === 0 ? (
                          <p className="text-xs text-slate-500">No messages yet.</p>
                        ) : (
                          messages.map((m) => (
                            <div key={m.id} className="text-xs">
                              <span className="font-semibold text-slate-900">{m.senderName}: </span>
                              <span className="text-slate-700">{m.body}</span>
                            </div>
                          ))
                        )}
                      </div>
                      <form onSubmit={handleSendMessage} className="flex gap-2">
                        <input
                          type="text"
                          value={newMessage}
                          onChange={(e) => setNewMessage(e.target.value)}
                          placeholder="Reply..."
                          className="flex-1 border border-slate-200 rounded-lg px-3 py-2 text-xs"
                        />
                        <button
                          type="submit"
                          disabled={busy}
                          className="px-3.5 py-2 rounded-lg bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Send className="w-3.5 h-3.5" />
                          Send
                        </button>
                      </form>
                    </div>
                  </div>
                ) : (
                  <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-xs text-slate-500">
                    Select a job to view details.
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'calendar' && (
            <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
              <h2 className="font-display text-lg font-bold text-slate-900">Schedule</h2>
              {calendarGroups.length === 0 ? (
                <p className="text-sm text-slate-500">No upcoming jobs.</p>
              ) : (
                <div className="space-y-3">
                  {calendarGroups.map(([date, items]) => (
                    <div key={date} className="border border-slate-200 rounded-xl p-4">
                      <p className="font-mono text-xs font-bold text-slate-900 mb-2">{date}</p>
                      <div className="divide-y divide-slate-100">
                        {items.map((item) => (
                          <div key={item.id} className="py-2 flex justify-between text-xs">
                            <span>
                              <strong className="font-mono text-teal-700">{item.scheduledSlot}</strong>{' '}
                              · {item.serviceTitle} ({item.customerArea})
                            </span>
                            <span className="font-semibold text-slate-700">{item.status}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'services' && (
            <div className="space-y-6">
              <form
                onSubmit={handleAddService}
                className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4"
              >
                <h2 className="font-display text-lg font-bold text-slate-900">Add Task</h2>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Title</label>
                    <input
                      type="text"
                      required
                      minLength={3}
                      value={srvTitle}
                      onChange={(e) => setSrvTitle(e.target.value)}
                      placeholder="e.g. Split AC Gas Refill"
                      className="w-full border border-slate-200 rounded-lg px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Trade</label>
                    <select
                      value={srvCategory}
                      onChange={(e) => setSrvCategory(e.target.value)}
                      className="w-full border border-slate-200 rounded-lg px-3 py-2 text-xs"
                    >
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Duration (mins)
                    </label>
                    <input
                      type="number"
                      min={15}
                      max={720}
                      value={srvDuration}
                      onChange={(e) => setSrvDuration(Number(e.target.value))}
                      className="w-full border border-slate-200 rounded-lg px-3 py-2 text-xs font-mono"
                    />
                  </div>
                </div>
                <input
                  type="text"
                  required
                  minLength={5}
                  value={srvDesc}
                  onChange={(e) => setSrvDesc(e.target.value)}
                  placeholder="Scope description..."
                  className="w-full border border-slate-200 rounded-lg px-3 py-2 text-xs"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="px-5 py-2 rounded-lg bg-orange-600 text-white text-xs font-semibold cursor-pointer"
                >
                  Save Task
                </button>
              </form>

              <div className="bg-white border border-slate-200 rounded-2xl p-6">
                <h3 className="font-display text-base font-bold text-slate-900 mb-3">
                  Tasks ({myServices.length})
                </h3>
                <div className="divide-y divide-slate-200">
                  {myServices.map((s) => (
                    <div key={s.id} className="py-3 flex items-center justify-between text-xs gap-4">
                      <div>
                        <p className="font-semibold text-slate-900">{s.title}</p>
                        <p className="text-slate-500">{s.description}</p>
                      </div>
                      <span className="font-mono text-slate-600 shrink-0">~{s.durationMins}m</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'earnings' && (
            <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4 overflow-x-auto">
              <h2 className="font-display text-lg font-bold text-slate-900">Payouts</h2>
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="py-2 pr-4">Date</th>
                    <th className="py-2 pr-4">Job</th>
                    <th className="py-2 pr-4 text-right">Total</th>
                    <th className="py-2 pr-4 text-right">Fee</th>
                    <th className="py-2 pr-4 text-right">Payout</th>
                    <th className="py-2 pr-4">Payment</th>
                    <th className="py-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {completedJobs.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-6 text-center text-slate-500">
                        No completed payouts yet.
                      </td>
                    </tr>
                  ) : (
                    completedJobs.map((b) => (
                      <tr key={b.id}>
                        <td className="py-2.5 pr-4 font-mono">{b.scheduledDate}</td>
                        <td className="py-2.5 pr-4 font-medium text-slate-900">{b.serviceTitle}</td>
                        <td className="py-2.5 pr-4 text-right font-mono">
                          {formatPkr(b.finalPricePkr)}
                        </td>
                        <td className="py-2.5 pr-4 text-right font-mono text-amber-700">
                          -{formatPkr(b.commissionAmountPkr)}
                        </td>
                        <td className="py-2.5 pr-4 text-right font-mono font-bold text-teal-700">
                          {formatPkr(b.providerEarningsPkr)}
                        </td>
                        <td className="py-2.5 pr-4">
                          {b.paymentMethod} ({b.paymentStatus})
                        </td>
                        <td className="py-2.5 text-right">
                          {b.paymentStatus !== 'Verified' ? (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleConfirmPaymentReceived(b)}
                              className="px-3 py-1 rounded bg-teal-700 hover:bg-teal-800 text-white text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                            >
                              Confirm Received
                            </button>
                          ) : (
                            <span className="text-teal-700 font-semibold">Confirmed</span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'availability' && (
            <form
              onSubmit={handleUpdateAvailability}
              className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4"
            >
              <h2 className="font-display text-lg font-bold text-slate-900">Coverage & Hours</h2>

              <label className="flex items-center gap-2 text-sm font-medium text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isAvailable}
                  onChange={(e) => setIsAvailable(e.target.checked)}
                  className="accent-teal-700"
                />
                <span>Available Today</span>
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">City</label>
                  <select
                    value={city}
                    onChange={(e) => {
                      const c = e.target.value;
                      setCity(c);
                      setAreas(CITY_AREAS[c]?.slice(0, 2) || []);
                    }}
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-xs"
                  >
                    {SUPPORTED_CITIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Hours</label>
                  <input
                    type="text"
                    value={workingHours}
                    onChange={(e) => setWorkingHours(e.target.value)}
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Areas</label>
                <div className="flex flex-wrap gap-1.5">
                  {(CITY_AREAS[city] || []).map((area) => (
                    <button
                      key={area}
                      type="button"
                      onClick={() =>
                        setAreas((prev) =>
                          prev.includes(area) ? prev.filter((a) => a !== area) : [...prev, area]
                        )
                      }
                      className={`px-2.5 py-1 rounded-md text-xs border cursor-pointer ${
                        areas.includes(area)
                          ? 'bg-teal-700 text-white border-teal-700'
                          : 'bg-white text-slate-700 border-slate-200'
                      }`}
                    >
                      {area}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Days</label>
                <div className="flex flex-wrap gap-1.5">
                  {WEEK_DAYS.map((day) => (
                    <button
                      key={day}
                      type="button"
                      onClick={() =>
                        setAvailableDays((prev) =>
                          prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
                        )
                      }
                      className={`px-2.5 py-1 rounded-md text-xs border cursor-pointer ${
                        availableDays.includes(day)
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-700 border-slate-200'
                      }`}
                    >
                      {day}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="px-5 py-2 rounded-lg bg-orange-600 text-white text-xs font-semibold cursor-pointer"
              >
                Save Changes
              </button>
            </form>
          )}

          {tab === 'reviews' && (
            <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
              <h2 className="font-display text-lg font-bold text-slate-900">
                Reviews ({myReviews.length})
              </h2>
              {myReviews.length === 0 ? (
                <p className="text-sm text-slate-500">No reviews yet.</p>
              ) : (
                <div className="divide-y divide-slate-200">
                  {myReviews.map((r) => (
                    <div key={r.id} className="py-3 first:pt-0 last:pb-0">
                      <div className="flex justify-between text-xs">
                        <strong className="text-slate-900">{r.customerName}</strong>
                        <span className="font-semibold text-amber-600">{r.rating}.0 / 5</span>
                      </div>
                      <p className="text-xs text-slate-600 mt-1">{r.comment}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'verification' && (
            <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
              <h2 className="font-display text-lg font-bold text-slate-900">CNIC Verification</h2>
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
                <p>
                  Status: <strong className="text-teal-700">{myProvider.verificationStatus}</strong>
                </p>
                {verification && (
                  <p className="font-mono text-slate-700">
                    CNIC: {verification.cnicNumber.slice(0, 6)}*****{verification.cnicNumber.slice(-2)}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 space-y-2">
                  <span className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                    <FileImage className="w-4 h-4 text-teal-700" />
                    CNIC Front
                  </span>
                  {cnicFrontInput ? (
                    <img
                      src={cnicFrontInput}
                      alt="CNIC front"
                      className="w-full h-36 object-cover rounded-lg border border-slate-200 bg-white"
                    />
                  ) : (
                    <div className="h-28 rounded-lg border border-dashed border-slate-300 bg-white flex items-center justify-center text-xs text-slate-400">
                      {myProvider.verificationStatus === 'Verified' ? 'Verified' : 'Not uploaded'}
                    </div>
                  )}
                  {(myProvider.verificationStatus === 'Pending Verification' ||
                    myProvider.verificationStatus === 'Rejected') && (
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 cursor-pointer">
                      <Upload className="w-3.5 h-3.5 text-teal-700" />
                      <span>{uploadingFront ? 'Uploading...' : 'Upload Front'}</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        disabled={uploadingFront}
                        onChange={(e) => void handleUploadCnicCopy('front', e.target.files?.[0] || null)}
                        className="hidden"
                      />
                    </label>
                  )}
                </div>

                <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 space-y-2">
                  <span className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                    <FileImage className="w-4 h-4 text-teal-700" />
                    CNIC Back
                  </span>
                  {cnicBackInput ? (
                    <img
                      src={cnicBackInput}
                      alt="CNIC back"
                      className="w-full h-36 object-cover rounded-lg border border-slate-200 bg-white"
                    />
                  ) : (
                    <div className="h-28 rounded-lg border border-dashed border-slate-300 bg-white flex items-center justify-center text-xs text-slate-400">
                      {myProvider.verificationStatus === 'Verified' ? 'Verified' : 'Not uploaded'}
                    </div>
                  )}
                  {(myProvider.verificationStatus === 'Pending Verification' ||
                    myProvider.verificationStatus === 'Rejected') && (
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 cursor-pointer">
                      <Upload className="w-3.5 h-3.5 text-teal-700" />
                      <span>{uploadingBack ? 'Uploading...' : 'Upload Back'}</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        disabled={uploadingBack}
                        onChange={(e) => void handleUploadCnicCopy('back', e.target.files?.[0] || null)}
                        className="hidden"
                      />
                    </label>
                  )}
                </div>
              </div>

              {(myProvider.verificationStatus === 'Pending Verification' ||
                myProvider.verificationStatus === 'Rejected') && (
                <button
                  type="button"
                  disabled={busy || uploadingFront || uploadingBack}
                  onClick={() => void handleResubmitCnicDocs()}
                  className="px-5 py-2 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold cursor-pointer"
                >
                  Save CNIC Documents
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
