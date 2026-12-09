import { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  Bookmark,
  Calendar,
  CheckCircle2,
  LogOut,
  MessageSquare,
  Send,
  Settings,
  ShieldAlert,
  Star,
} from 'lucide-react';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import { CITY_AREAS, formatPkr, SUPPORTED_CITIES } from '../lib/constants';
import { db } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import {
  customerApproveQuote,
  fetchBookingMessages,
  fileComplaintOrDispute,
  markNotificationRead,
  sendBookingMessage,
  submitBookingPaymentReference,
  submitBookingReview,
  updateBookingStatusAction,
  updateUserProfile,
} from '../lib/marketplaceService';
import {
  BookingRecord,
  ChatMessage,
  PaymentMethod,
  ProviderProfile,
  ReviewRecord,
} from '../lib/types';
import { SafeImage } from './CategoryIcon';
import { PageRoute } from './TopNav';

type CustomerTab =
  | 'overview'
  | 'bookings'
  | 'saved'
  | 'reviews'
  | 'notifications'
  | 'settings';

export function CustomerDashboard({
  providers,
  reviews,
  onViewProvider,
  onRequestService,
  onNavigate,
  onRefreshCatalog,
}: {
  providers: ProviderProfile[];
  reviews: ReviewRecord[];
  onViewProvider: (provider: ProviderProfile) => void;
  onRequestService: (categoryId?: string) => void;
  onNavigate: (route: PageRoute) => void;
  onRefreshCatalog: () => Promise<void>;
}) {
  const {
    firebaseUser,
    authReady,
    isAdmin,
    impersonatedCustomer,
    effectiveCustomerUid,
    effectiveCustomerAccount,
    effectiveCustomerContact,
    impersonateCustomer,
    notifications,
    refreshUserAccount,
    toggleSavedProvider,
    signOut,
  } = useAuth();

  const [tab, setTab] = useState<CustomerTab>('overview');
  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [loadingBookings, setLoadingBookings] = useState(true);
  const [bookingFilter, setBookingFilter] = useState<string>('ALL');
  const [selectedBooking, setSelectedBooking] = useState<BookingRecord | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [newMessage, setNewMessage] = useState('');

  const [payMethod, setPayMethod] = useState<PaymentMethod>('Cash');
  const [payRef, setPayRef] = useState('');
  const [actionBusy, setActionBusy] = useState(false);
  const [actionFeedback, setActionFeedback] = useState('');

  const [reviewBookingId, setReviewBookingId] = useState('');
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [reviewPhotoNote, setReviewPhotoNote] = useState('');

  const [disputeBooking, setDisputeBooking] = useState<BookingRecord | null>(null);
  const [disputeSubject, setDisputeSubject] = useState('');
  const [disputeDesc, setDisputeDesc] = useState('');
  const [disputeCategory, setDisputeCategory] = useState<'Complaint' | 'Dispute'>('Complaint');

  const [fullName, setFullName] = useState(effectiveCustomerAccount?.fullName || '');
  const [phone, setPhone] = useState(effectiveCustomerContact?.phone || '');
  const [city, setCity] = useState(effectiveCustomerAccount?.city || 'Karachi');
  const [area, setArea] = useState(effectiveCustomerAccount?.area || 'DHA');
  const [address, setAddress] = useState(effectiveCustomerContact?.defaultAddress || '');

  useEffect(() => {
    if (effectiveCustomerAccount) {
      setFullName(effectiveCustomerAccount.fullName);
      setCity(effectiveCustomerAccount.city);
      setArea(effectiveCustomerAccount.area);
    }
    if (effectiveCustomerContact) {
      setPhone(effectiveCustomerContact.phone);
      setAddress(effectiveCustomerContact.defaultAddress || '');
    }
  }, [effectiveCustomerAccount, effectiveCustomerContact]);

  useEffect(() => {
    if (!authReady || !firebaseUser?.uid || !effectiveCustomerUid) {
      setLoadingBookings(false);
      return;
    }
    if (!isAdmin && effectiveCustomerUid !== firebaseUser.uid) {
      setLoadingBookings(false);
      return;
    }
    setLoadingBookings(true);
    const q = query(
      collection(db, 'bookings'),
      where('customerId', '==', effectiveCustomerUid),
      limit(50)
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
        setLoadingBookings(false);
        if (selectedBooking) {
          const updated = list.find((b) => b.id === selectedBooking.id);
          if (updated) setSelectedBooking(updated);
        }
      },
      (err) => {
        console.warn('Bookings listener error:', err.message);
        setLoadingBookings(false);
      }
    );
    return unsub;
  }, [authReady, firebaseUser?.uid, isAdmin, effectiveCustomerUid, selectedBooking?.id]);

  useEffect(() => {
    if (!selectedBooking) {
      setMessages([]);
      return;
    }
    fetchBookingMessages(selectedBooking.id).then(setMessages).catch(() => setMessages([]));
  }, [selectedBooking?.id]);

  const myReviews = useMemo(
    () => reviews.filter((r) => r.customerId === effectiveCustomerUid),
    [reviews, effectiveCustomerUid]
  );

  const reviewedBookingIds = useMemo(
    () => new Set(myReviews.map((r) => r.bookingId)),
    [myReviews]
  );

  const reviewEligibleBookings = useMemo(
    () => bookings.filter((b) => b.status === 'Completed' && !reviewedBookingIds.has(b.id)),
    [bookings, reviewedBookingIds]
  );

  const upcomingBookings = bookings.filter((b) =>
    [
      'Pending Review',
      'Quote Sent',
      'Customer Approved',
      'Worker Assigned',
      'Pending',
      'Accepted',
      'In Progress',
    ].includes(b.status)
  );
  const completedBookings = bookings.filter((b) => b.status === 'Completed');
  const cancelledBookings = bookings.filter((b) =>
    ['Cancelled', 'Rejected'].includes(b.status)
  );
  const savedProviders = providers.filter((p) =>
    (effectiveCustomerAccount?.savedProviderIds || []).includes(p.uid)
  );

  const filteredBookings = bookings.filter((b) =>
    bookingFilter === 'ALL' ? true : b.status === bookingFilter
  );

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const handleApproveCompanyQuote = async (booking: BookingRecord) => {
    setActionBusy(true);
    setActionFeedback('');
    try {
      await customerApproveQuote({
        booking,
        customerName: effectiveCustomerAccount?.fullName || 'Customer',
      });
      setActionFeedback('Rate approved. Worker assignment will appear shortly.');
    } catch (err) {
      setActionFeedback(err instanceof Error ? err.message : 'Unable to approve quote.');
    } finally {
      setActionBusy(false);
    }
  };

  const handleCancelBooking = async (booking: BookingRecord) => {
    setActionBusy(true);
    setActionFeedback('');
    try {
      await updateBookingStatusAction({
        booking,
        nextStatus: 'Cancelled',
        actorName: effectiveCustomerAccount?.fullName || 'Customer',
        note: 'Cancelled by customer.',
        cancellationReason: 'Customer schedule changed',
      });
      setActionFeedback('Request cancelled.');
    } catch (err) {
      setActionFeedback(err instanceof Error ? err.message : 'Unable to cancel.');
    } finally {
      setActionBusy(false);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBooking || !effectiveCustomerUid || !newMessage.trim()) return;
    setActionBusy(true);
    try {
      await sendBookingMessage({
        booking: selectedBooking,
        senderUid: effectiveCustomerUid,
        senderName: effectiveCustomerAccount?.fullName || firebaseUser?.displayName || 'Customer',
        senderRole: 'customer',
        body: newMessage,
      });
      setNewMessage('');
      const msgs = await fetchBookingMessages(selectedBooking.id);
      setMessages(msgs);
    } finally {
      setActionBusy(false);
    }
  };

  const handleSubmitPaymentRef = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBooking) return;
    setActionBusy(true);
    setActionFeedback('');
    try {
      await submitBookingPaymentReference({
        booking: selectedBooking,
        method: payMethod,
        referenceNumber: payRef,
      });
      setPayRef('');
      setActionFeedback(
        payMethod === 'Cash'
          ? 'Cash payment selected.'
          : `${payMethod} reference submitted.`
      );
    } catch (err) {
      setActionFeedback(err instanceof Error ? err.message : 'Payment submission failed.');
    } finally {
      setActionBusy(false);
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetBooking = bookings.find((b) => b.id === reviewBookingId);
    if (!targetBooking) return;
    setActionBusy(true);
    setActionFeedback('');
    try {
      await submitBookingReview({
        booking: targetBooking,
        rating: reviewRating,
        comment: reviewComment,
        photoNote: reviewPhotoNote,
      });
      setReviewBookingId('');
      setReviewComment('');
      setReviewPhotoNote('');
      await onRefreshCatalog();
      setActionFeedback('Review published.');
    } catch (err) {
      setActionFeedback(err instanceof Error ? err.message : 'Failed to submit review.');
    } finally {
      setActionBusy(false);
    }
  };

  const handleFileDispute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!disputeBooking || !effectiveCustomerUid) return;
    setActionBusy(true);
    try {
      await fileComplaintOrDispute({
        booking: disputeBooking,
        reporterUid: effectiveCustomerUid,
        reporterName: effectiveCustomerAccount?.fullName || 'Customer',
        subject: disputeSubject,
        description: disputeDesc,
        category: disputeCategory,
      });
      setDisputeBooking(null);
      setDisputeSubject('');
      setDisputeDesc('');
      setActionFeedback('Submitted to Admin.');
    } finally {
      setActionBusy(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveCustomerUid) return;
    setActionBusy(true);
    try {
      await updateUserProfile(
        effectiveCustomerUid,
        { fullName: fullName.trim(), city, area },
        { phone: phone.trim(), defaultAddress: address.trim() }
      );
      await refreshUserAccount();
      setActionFeedback('Settings saved.');
    } finally {
      setActionBusy(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {isAdmin && impersonatedCustomer && (
        <div className="bg-slate-900 text-white rounded-xl px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-xs font-semibold text-teal-400">
            Customer Mode: {impersonatedCustomer.fullName} ({impersonatedCustomer.area}, {impersonatedCustomer.city})
          </p>
          <button
            type="button"
            onClick={() => {
              impersonateCustomer(null);
              onNavigate('admin-dashboard');
            }}
            className="px-3.5 py-1.5 rounded-lg bg-white text-slate-900 hover:bg-slate-100 text-xs font-semibold shrink-0 cursor-pointer"
          >
            Back to Admin
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <aside className="lg:col-span-3 bg-white border border-slate-200 rounded-2xl p-5 h-fit space-y-5">
          <div>
            <p className="text-xs text-slate-500">Customer</p>
            <h1 className="font-display text-lg font-bold text-slate-900 truncate">
              {effectiveCustomerAccount?.fullName || firebaseUser?.displayName}
            </h1>
            <p className="text-xs text-slate-500">
              {effectiveCustomerAccount?.area}, {effectiveCustomerAccount?.city}
            </p>
          </div>

          <nav className="space-y-1 text-xs font-semibold">
            {(
              [
                { id: 'overview', label: 'Overview', icon: Calendar },
                { id: 'bookings', label: `Requests (${bookings.length})`, icon: CheckCircle2 },
                { id: 'saved', label: `Saved (${savedProviders.length})`, icon: Bookmark },
                { id: 'reviews', label: 'Reviews', icon: Star },
                { id: 'notifications', label: `Alerts (${unreadCount})`, icon: Bell },
                { id: 'settings', label: 'Settings', icon: Settings },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-left transition-colors cursor-pointer ${
                    active ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="pt-4 border-t border-slate-200 space-y-2">
            <button
              type="button"
              onClick={() => onRequestService()}
              className="w-full py-2 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold cursor-pointer"
            >
              Request Service
            </button>
            <button
              type="button"
              onClick={() => void signOut()}
              className="w-full py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          </div>
        </aside>

        <div className="lg:col-span-9 space-y-6">
          {actionFeedback && (
            <div className="p-3.5 rounded-xl bg-teal-50 border border-teal-200 text-xs text-teal-900 flex items-center justify-between">
              <span>{actionFeedback}</span>
              <button
                type="button"
                onClick={() => setActionFeedback('')}
                className="font-semibold hover:underline cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          {tab === 'overview' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                {[
                  { label: 'Active', val: upcomingBookings.length },
                  { label: 'Completed', val: completedBookings.length },
                  { label: 'Cancelled', val: cancelledBookings.length },
                  { label: 'Saved Pros', val: savedProviders.length },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="bg-white border border-slate-200 rounded-xl p-4"
                  >
                    <p className="text-xs text-slate-500">{stat.label}</p>
                    <p className="font-mono text-2xl font-bold text-slate-900 mt-1 tabular-nums">
                      {stat.val}
                    </p>
                  </div>
                ))}
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl p-6">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="font-display text-lg font-bold text-slate-900">
                    Active Requests
                  </h2>
                  <button
                    type="button"
                    onClick={() => setTab('bookings')}
                    className="text-xs font-semibold text-teal-700 hover:underline cursor-pointer"
                  >
                    View All
                  </button>
                </div>

                {loadingBookings ? (
                  <p className="text-sm text-slate-500 py-4">Loading...</p>
                ) : upcomingBookings.length === 0 ? (
                  <div className="py-6 text-center space-y-3">
                    <p className="text-sm text-slate-500">No active requests.</p>
                    <button
                      type="button"
                      onClick={() => onRequestService()}
                      className="px-4 py-2 rounded-lg bg-orange-600 text-white text-xs font-semibold cursor-pointer"
                    >
                      Request Service & Upload Video
                    </button>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-200">
                    {upcomingBookings.slice(0, 5).map((b) => (
                      <div
                        key={b.id}
                        className="py-3.5 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div>
                          <p className="text-sm font-semibold text-slate-900">{b.serviceTitle}</p>
                          <p className="text-xs text-slate-500">
                            {b.providerName} · {b.scheduledDate} · {b.scheduledSlot}
                          </p>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="text-xs font-semibold text-teal-700">{b.status}</span>
                          {b.finalPricePkr > 0 && (
                            <span className="font-mono text-xs font-bold text-slate-900 tabular-nums">
                              {formatPkr(b.finalPricePkr)}
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedBooking(b);
                              setTab('bookings');
                            }}
                            className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                          >
                            Open
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'bookings' && (
            <div className="space-y-5">
              <div className="flex flex-wrap gap-1.5 bg-white border border-slate-200 rounded-xl p-3">
                {[
                  'ALL',
                  'Pending Review',
                  'Quote Sent',
                  'Customer Approved',
                  'Worker Assigned',
                  'In Progress',
                  'Completed',
                  'Cancelled',
                ].map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setBookingFilter(st)}
                    className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                      bookingFilter === st
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {st === 'ALL' ? 'All' : st}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-6 space-y-2.5">
                  {filteredBookings.length === 0 ? (
                    <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
                      No requests found.
                    </div>
                  ) : (
                    filteredBookings.map((b) => (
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
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-bold truncate">{b.serviceTitle}</span>
                          {b.finalPricePkr > 0 && (
                            <span className="font-mono text-xs font-semibold tabular-nums">
                              {formatPkr(b.finalPricePkr)}
                            </span>
                          )}
                        </div>
                        <p
                          className={`text-xs mt-1 ${
                            selectedBooking?.id === b.id ? 'text-slate-300' : 'text-slate-600'
                          }`}
                        >
                          {b.providerName} · {b.scheduledDate} · {b.status}
                        </p>
                      </button>
                    ))
                  )}
                </div>

                <div className="lg:col-span-6">
                  {selectedBooking ? (
                    (() => {
                      const workerRevealed =
                        selectedBooking.providerId !== 'company-pending' &&
                        (Boolean(selectedBooking.assignedWorkerDetailsRevealed) ||
                          ['Worker Assigned', 'Accepted', 'In Progress', 'Completed'].includes(
                            selectedBooking.status
                          ));
                      const assignedWorker = workerRevealed
                        ? providers.find((p) => p.uid === selectedBooking.providerId) || null
                        : null;

                      return (
                        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
                          <div className="grid grid-cols-5 gap-1 text-[10px] font-semibold">
                            {[
                              { label: '1. Video', active: true },
                              {
                                label: '2. Quote',
                                active: [
                                  'Quote Sent',
                                  'Customer Approved',
                                  'Worker Assigned',
                                  'In Progress',
                                  'Completed',
                                ].includes(selectedBooking.status),
                              },
                              {
                                label: '3. Approved',
                                active: [
                                  'Customer Approved',
                                  'Worker Assigned',
                                  'In Progress',
                                  'Completed',
                                ].includes(selectedBooking.status),
                              },
                              {
                                label: '4. Worker',
                                active: ['Worker Assigned', 'In Progress', 'Completed'].includes(
                                  selectedBooking.status
                                ),
                              },
                              {
                                label: '5. Done',
                                active: selectedBooking.status === 'Completed',
                              },
                            ].map((st) => (
                              <div
                                key={st.label}
                                className={`py-1.5 px-1 rounded-md text-center truncate ${
                                  st.active
                                    ? 'bg-teal-700 text-white'
                                    : 'bg-slate-100 text-slate-500'
                                }`}
                              >
                                {st.label}
                              </div>
                            ))}
                          </div>

                          <div>
                            <h3 className="font-display text-lg font-bold text-slate-900">
                              {selectedBooking.serviceTitle}
                            </h3>
                            <p className="text-xs text-slate-600">
                              {selectedBooking.status} · {selectedBooking.scheduledDate} (
                              {selectedBooking.scheduledSlot})
                            </p>
                          </div>

                          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
                            <p>
                              <span className="text-slate-500">WhatsApp:</span>{' '}
                              <span className="font-mono text-slate-900">
                                {selectedBooking.customerPhone}
                              </span>
                            </p>
                            <p>
                              <span className="text-slate-500">Address:</span>{' '}
                              {selectedBooking.customerAddress}, {selectedBooking.customerArea},{' '}
                              {selectedBooking.customerCity}
                            </p>
                            <p>
                              <span className="text-slate-500">Details:</span>{' '}
                              {selectedBooking.problemDescription}
                            </p>
                            <p className="pt-1 font-mono font-bold text-slate-900 tabular-nums">
                              {selectedBooking.finalPricePkr > 0
                                ? `Quoted Rate: ${formatPkr(selectedBooking.finalPricePkr)}`
                                : 'Rate: Pending Video Review'}
                            </p>
                            {selectedBooking.completedAt && (
                              <p className="font-mono text-teal-700 font-semibold">
                                Completed:{' '}
                                {new Date(selectedBooking.completedAt).toLocaleString('en-PK', {
                                  month: 'short',
                                  day: 'numeric',
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                                {selectedBooking.completionNote
                                  ? ` · ${selectedBooking.completionNote}`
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

                          {selectedBooking.status === 'Pending Review' && (
                            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                              Reviewing your video — rate will be sent on WhatsApp (
                              <span className="font-mono">{selectedBooking.customerPhone}</span>).
                            </div>
                          )}

                          {selectedBooking.status === 'Quote Sent' && (
                            <div className="p-4 rounded-xl bg-teal-50 border border-teal-200 text-xs space-y-2.5">
                              <p className="font-bold text-slate-900">
                                Quoted Rate: {formatPkr(selectedBooking.finalPricePkr)}
                              </p>
                              {selectedBooking.whatsappNote && (
                                <p className="text-slate-700">{selectedBooking.whatsappNote}</p>
                              )}
                              <button
                                type="button"
                                disabled={actionBusy}
                                onClick={() => void handleApproveCompanyQuote(selectedBooking)}
                                className="px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer"
                              >
                                Approve Rate
                              </button>
                            </div>
                          )}

                          {selectedBooking.status === 'Customer Approved' && (
                            <div className="p-3 rounded-xl bg-slate-100 border border-slate-200 text-xs text-slate-800">
                              Rate approved — assigning your verified technician.
                            </div>
                          )}

                          {workerRevealed && (
                            <div className="p-4 rounded-xl bg-slate-900 text-white space-y-3">
                              <div className="flex items-center gap-3">
                                {assignedWorker && (
                                  <SafeImage
                                    src={assignedWorker.photoUrl}
                                    alt={assignedWorker.fullName}
                                    fallbackLabel={assignedWorker.fullName}
                                    className="w-12 h-12 rounded-xl object-cover border border-slate-700 shrink-0"
                                  />
                                )}
                                <div className="text-xs min-w-0 flex-1">
                                  <p className="text-sm font-bold text-white truncate">
                                    {assignedWorker?.fullName || selectedBooking.providerName}
                                  </p>
                                  <p className="text-slate-300 truncate">
                                    {assignedWorker?.primaryCategory || selectedBooking.categoryName} ·{' '}
                                    {assignedWorker ? `${assignedWorker.ratingAvg.toFixed(1)}★` : 'Verified'}
                                  </p>
                                  {selectedBooking.assignedWorkerPhone && (
                                    <p className="font-mono text-teal-300 mt-0.5">
                                      {selectedBooking.assignedWorkerPhone}
                                    </p>
                                  )}
                                </div>
                                {assignedWorker && (
                                  <button
                                    type="button"
                                    onClick={() => onViewProvider(assignedWorker)}
                                    className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold shrink-0 cursor-pointer"
                                  >
                                    Profile
                                  </button>
                                )}
                              </div>
                            </div>
                          )}

                          {selectedBooking.paymentStatus === 'Verified' && (() => {
                            const confirmEntry = [...selectedBooking.statusHistory]
                              .reverse()
                              .find((h) => h.note.toLowerCase().includes('confirmed receiving'));
                            return (
                              <div className="p-4 rounded-xl bg-teal-50 border border-teal-200 text-xs space-y-1">
                                <p className="font-bold text-teal-900 flex items-center justify-between gap-2">
                                  <span>
                                    {selectedBooking.paymentMethod} Payment Received & Verified
                                  </span>
                                  {selectedBooking.finalPricePkr > 0 && (
                                    <span className="font-mono">
                                      {formatPkr(selectedBooking.finalPricePkr)}
                                    </span>
                                  )}
                                </p>
                                <p className="text-teal-800">
                                  {confirmEntry?.note ||
                                    `${selectedBooking.providerName} confirmed receiving your payment.`}
                                </p>
                              </div>
                            );
                          })()}

                          {[
                            'Customer Approved',
                            'Worker Assigned',
                            'Accepted',
                            'In Progress',
                            'Completed',
                          ].includes(selectedBooking.status) &&
                            selectedBooking.paymentStatus !== 'Verified' && (
                              <form
                                onSubmit={handleSubmitPaymentRef}
                                className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-3"
                              >
                                <div className="flex items-center justify-between text-xs font-bold text-slate-900">
                                  <span>Payment ({selectedBooking.paymentStatus})</span>
                                  {selectedBooking.finalPricePkr > 0 && (
                                    <span className="font-mono text-teal-700">
                                      {formatPkr(selectedBooking.finalPricePkr)}
                                    </span>
                                  )}
                                </div>

                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                                  {(['Cash', 'JazzCash', 'Easypaisa', 'Bank Transfer'] as PaymentMethod[]).map(
                                    (m) => (
                                      <button
                                        key={m}
                                        type="button"
                                        onClick={() => setPayMethod(m)}
                                        className={`py-2 px-2 rounded-lg border text-xs font-semibold cursor-pointer ${
                                          payMethod === m
                                            ? 'bg-slate-900 text-white border-slate-900'
                                            : 'bg-white text-slate-700 border-slate-200'
                                        }`}
                                      >
                                        {m}
                                      </button>
                                    )
                                  )}
                                </div>

                                {payMethod === 'Cash' ? (
                                  <button
                                    type="submit"
                                    disabled={actionBusy}
                                    className="w-full py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer"
                                  >
                                    {actionBusy ? 'Saving...' : 'Confirm Cash to Worker'}
                                  </button>
                                ) : (
                                  <div className="space-y-2 text-xs">
                                    <p className="font-mono text-slate-700">
                                      {payMethod === 'Bank Transfer'
                                        ? 'IBAN: PK82 MEZN 0002 1001 4455 8899'
                                        : `${payMethod}: 0300-1234567`}
                                    </p>
                                    <div className="flex gap-2">
                                      <input
                                        type="text"
                                        required
                                        minLength={4}
                                        value={payRef}
                                        onChange={(e) => setPayRef(e.target.value)}
                                        placeholder="Transaction Ref #"
                                        className="flex-1 border border-slate-200 rounded-lg px-3 py-2 text-xs font-mono bg-white"
                                      />
                                      <button
                                        type="submit"
                                        disabled={actionBusy}
                                        className="px-4 py-2 rounded-lg bg-orange-600 text-white text-xs font-semibold cursor-pointer"
                                      >
                                        Submit
                                      </button>
                                    </div>
                                  </div>
                                )}
                              </form>
                            )}

                          <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-200">
                            {[
                              'Pending Review',
                              'Quote Sent',
                              'Customer Approved',
                              'Worker Assigned',
                              'Pending',
                              'Accepted',
                            ].includes(selectedBooking.status) && (
                              <button
                                type="button"
                                disabled={actionBusy}
                                onClick={() => void handleCancelBooking(selectedBooking)}
                                className="px-3.5 py-1.5 rounded-lg border border-red-200 text-red-700 hover:bg-red-50 text-xs font-semibold cursor-pointer"
                              >
                                Cancel Request
                              </button>
                            )}
                            {['In Progress', 'Completed'].includes(selectedBooking.status) && (
                              <button
                                type="button"
                                onClick={() => setDisputeBooking(selectedBooking)}
                                className="px-3.5 py-1.5 rounded-lg border border-amber-200 text-amber-800 hover:bg-amber-50 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                              >
                                <ShieldAlert className="w-3.5 h-3.5" />
                                Report Issue
                              </button>
                            )}
                          </div>

                          {workerRevealed && (
                            <div className="pt-3 border-t border-slate-200 space-y-2.5">
                              <h4 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                                <MessageSquare className="w-3.5 h-3.5 text-teal-700" />
                                Chat with {selectedBooking.providerName}
                              </h4>
                              <div className="max-h-36 overflow-y-auto space-y-1.5 bg-slate-50 p-3 rounded-xl border border-slate-200">
                                {messages.length === 0 ? (
                                  <p className="text-xs text-slate-500">No messages yet.</p>
                                ) : (
                                  messages.map((m) => (
                                    <div key={m.id} className="text-xs">
                                      <span className="font-semibold text-slate-900">
                                        {m.senderName}:{' '}
                                      </span>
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
                                  placeholder="Message..."
                                  className="flex-1 border border-slate-200 rounded-lg px-3 py-2 text-xs"
                                />
                                <button
                                  type="submit"
                                  disabled={actionBusy}
                                  className="px-3.5 py-2 rounded-lg bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Send className="w-3.5 h-3.5" />
                                  Send
                                </button>
                              </form>
                            </div>
                          )}
                        </div>
                      );
                    })()
                  ) : (
                    <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-xs text-slate-500">
                      Select a request to view video, rate quote, and status.
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {tab === 'saved' && (
            <div className="bg-white border border-slate-200 rounded-2xl p-6">
              <h2 className="font-display text-lg font-bold text-slate-900 mb-4">
                Saved Technicians
              </h2>
              {savedProviders.length === 0 ? (
                <p className="text-sm text-slate-500">No saved technicians yet.</p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {savedProviders.map((prov) => (
                    <div
                      key={prov.uid}
                      className="p-4 border border-slate-200 rounded-xl flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <SafeImage
                          src={prov.photoUrl}
                          alt={prov.fullName}
                          fallbackLabel={prov.fullName}
                          className="w-11 h-11 rounded-xl object-cover"
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-slate-900 truncate">
                            {prov.fullName}
                          </p>
                          <p className="text-xs text-slate-500 truncate">
                            {prov.primaryCategory} · {prov.city}
                          </p>
                        </div>
                      </div>
                      <div className="flex gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => onViewProvider(prov)}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold cursor-pointer"
                        >
                          View
                        </button>
                        <button
                          type="button"
                          onClick={() => onRequestService(prov.categoryIds[0])}
                          className="px-2.5 py-1.5 rounded-lg bg-orange-600 text-white text-xs font-semibold cursor-pointer"
                        >
                          Request
                        </button>
                        <button
                          type="button"
                          onClick={() => void toggleSavedProvider(prov.uid)}
                          className="px-2 py-1.5 rounded-lg text-xs text-slate-500 hover:bg-slate-100 cursor-pointer"
                        >
                          Remove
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
              <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
                <h2 className="font-display text-lg font-bold text-slate-900">
                  Leave a Review
                </h2>

                {reviewEligibleBookings.length === 0 ? (
                  <p className="text-xs text-slate-500">No completed jobs awaiting review.</p>
                ) : (
                  <form onSubmit={handleSubmitReview} className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Job
                        </label>
                        <select
                          required
                          value={reviewBookingId}
                          onChange={(e) => setReviewBookingId(e.target.value)}
                          className="w-full border border-slate-200 rounded-lg px-3 py-2 text-xs"
                        >
                          <option value="">Select job...</option>
                          {reviewEligibleBookings.map((b) => (
                            <option key={b.id} value={b.id}>
                              {b.serviceTitle} — {b.providerName}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Rating
                        </label>
                        <select
                          value={reviewRating}
                          onChange={(e) => setReviewRating(Number(e.target.value))}
                          className="w-full border border-slate-200 rounded-lg px-3 py-2 text-xs"
                        >
                          {[5, 4, 3, 2, 1].map((n) => (
                            <option key={n} value={n}>
                              {n} Stars
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <textarea
                      rows={3}
                      required
                      minLength={5}
                      value={reviewComment}
                      onChange={(e) => setReviewComment(e.target.value)}
                      placeholder="Write your feedback..."
                      className="w-full border border-slate-200 rounded-lg px-3 py-2 text-xs"
                    />
                    <button
                      type="submit"
                      disabled={actionBusy || !reviewBookingId}
                      className="px-5 py-2 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold cursor-pointer"
                    >
                      Submit Review
                    </button>
                  </form>
                )}
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl p-6">
                <h3 className="font-display text-base font-bold text-slate-900 mb-3">
                  My Reviews ({myReviews.length})
                </h3>
                {myReviews.length === 0 ? (
                  <p className="text-xs text-slate-500">No reviews submitted yet.</p>
                ) : (
                  <div className="divide-y divide-slate-200">
                    {myReviews.map((r) => (
                      <div key={r.id} className="py-3 first:pt-0 last:pb-0 text-xs">
                        <p className="font-semibold text-slate-900">
                          {r.categoryName} · {r.rating}/5 Stars
                        </p>
                        <p className="text-slate-600 mt-1">{r.comment}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'notifications' && (
            <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
              <h2 className="font-display text-lg font-bold text-slate-900">Alerts</h2>
              {notifications.length === 0 ? (
                <p className="text-sm text-slate-500">No alerts yet.</p>
              ) : (
                <div className="divide-y divide-slate-200">
                  {notifications.map((n) => (
                    <div
                      key={n.id}
                      className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-4"
                    >
                      <div>
                        <p className="text-sm font-semibold text-slate-900">{n.title}</p>
                        <p className="text-xs text-slate-600 mt-0.5">{n.message}</p>
                      </div>
                      {!n.isRead && (
                        <button
                          type="button"
                          onClick={() => void markNotificationRead(n.id)}
                          className="text-xs font-semibold text-teal-700 hover:underline shrink-0 cursor-pointer"
                        >
                          Mark Read
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'settings' && (
            <form
              onSubmit={handleSaveSettings}
              className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4"
            >
              <h2 className="font-display text-lg font-bold text-slate-900">Settings</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Phone</label>
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">City</label>
                  <select
                    value={city}
                    onChange={(e) => {
                      const c = e.target.value;
                      setCity(c);
                      setArea(CITY_AREAS[c]?.[0] || '');
                    }}
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
                  >
                    {SUPPORTED_CITIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Area</label>
                  <select
                    value={area}
                    onChange={(e) => setArea(e.target.value)}
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
                  >
                    {(CITY_AREAS[city] || []).map((a) => (
                      <option key={a} value={a}>
                        {a}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Address
                </label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={actionBusy}
                className="px-5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
              >
                Save Changes
              </button>
            </form>
          )}
        </div>
      </div>

      {disputeBooking && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleFileDispute}
            className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 space-y-4"
          >
            <h3 className="font-display text-lg font-bold text-slate-900">Report Issue</h3>
            <p className="text-xs text-slate-600">{disputeBooking.serviceTitle}</p>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Type</label>
              <select
                value={disputeCategory}
                onChange={(e) => setDisputeCategory(e.target.value as 'Complaint' | 'Dispute')}
                className="w-full border border-slate-200 rounded-lg px-3 py-2 text-xs"
              >
                <option value="Complaint">Complaint</option>
                <option value="Dispute">Billing / Quality Dispute</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Subject</label>
              <input
                type="text"
                required
                minLength={3}
                value={disputeSubject}
                onChange={(e) => setDisputeSubject(e.target.value)}
                className="w-full border border-slate-200 rounded-lg px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Details</label>
              <textarea
                rows={3}
                required
                minLength={10}
                value={disputeDesc}
                onChange={(e) => setDisputeDesc(e.target.value)}
                className="w-full border border-slate-200 rounded-lg px-3 py-2 text-xs"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDisputeBooking(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={actionBusy}
                className="px-4 py-2 rounded-lg bg-orange-600 text-white text-xs font-semibold cursor-pointer"
              >
                Submit
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
