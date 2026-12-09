import { useEffect, useState } from 'react';
import { Calendar, CheckCircle2, Film, MessageCircle, Upload, X } from 'lucide-react';
import {
  CITY_AREAS,
  SUPPORTED_CITIES,
  TIME_SLOTS,
} from '../lib/constants';
import { useAuth } from '../context/AuthContext';
import {
  createCompanyServiceRequest,
  uploadWorkVideo,
} from '../lib/marketplaceService';
import {
  PaymentMethod,
  ServiceCategory,
} from '../lib/types';

export function BookingModal({
  initialCategoryId,
  categories,
  onClose,
  onBookingCreated,
}: {
  initialCategoryId?: string;
  categories: ServiceCategory[];
  onClose: () => void;
  onBookingCreated: (bookingId: string) => void;
}) {
  const {
    firebaseUser,
    effectiveCustomerUid,
    effectiveCustomerAccount,
    effectiveCustomerContact,
    platformSettings,
    signInWithGoogle,
  } = useAuth();

  const activeCategories = categories.filter((c) => c.isActive);
  const initialCat =
    activeCategories.find((c) => c.id === initialCategoryId) || activeCategories[0];

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [selectedCategoryId, setSelectedCategoryId] = useState(
    initialCat?.id || 'cat-plumbing'
  );
  const [serviceTitle, setServiceTitle] = useState(
    initialCat ? `${initialCat.name} Request` : 'Service Request'
  );

  const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  const [scheduledDate, setScheduledDate] = useState(tomorrow);
  const [scheduledSlot, setScheduledSlot] = useState<string>(TIME_SLOTS[0]);

  const [customerName, setCustomerName] = useState(
    effectiveCustomerAccount?.fullName || firebaseUser?.displayName || ''
  );
  const [customerPhone, setCustomerPhone] = useState(
    effectiveCustomerContact?.phone || '+92 300 '
  );
  const [customerCity, setCustomerCity] = useState(effectiveCustomerAccount?.city || 'Karachi');
  const [customerArea, setCustomerArea] = useState(
    effectiveCustomerAccount?.area ||
      CITY_AREAS[effectiveCustomerAccount?.city || 'Karachi']?.[0] ||
      'DHA'
  );
  const [customerAddress, setCustomerAddress] = useState(
    effectiveCustomerContact?.defaultAddress || ''
  );

  const [problemDescription, setProblemDescription] = useState('');
  const [photoNote, setPhotoNote] = useState('');
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoPreviewUrl, setVideoPreviewUrl] = useState<string>('');
  const [uploadedVideo, setUploadedVideo] = useState<{
    videoUrl: string;
    fileName: string;
  } | null>(null);
  const [uploadingVideo, setUploadingVideo] = useState(false);

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Cash');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [createdId, setCreatedId] = useState<string | null>(null);

  useEffect(() => {
    if (firebaseUser && !customerName) {
      setCustomerName(effectiveCustomerAccount?.fullName || firebaseUser.displayName || '');
    }
    if (effectiveCustomerContact?.phone && customerPhone === '+92 300 ') {
      setCustomerPhone(effectiveCustomerContact.phone);
    }
    if (effectiveCustomerContact?.defaultAddress && !customerAddress) {
      setCustomerAddress(effectiveCustomerContact.defaultAddress);
    }
  }, [
    firebaseUser,
    effectiveCustomerAccount,
    effectiveCustomerContact,
    customerName,
    customerPhone,
    customerAddress,
  ]);

  useEffect(() => {
    return () => {
      if (videoPreviewUrl) {
        URL.revokeObjectURL(videoPreviewUrl);
      }
    };
  }, [videoPreviewUrl]);

  const selectedCategory =
    activeCategories.find((c) => c.id === selectedCategoryId) || activeCategories[0];

  const handleCategoryChange = (catId: string) => {
    setSelectedCategoryId(catId);
    const found = activeCategories.find((c) => c.id === catId);
    if (found) {
      setServiceTitle(`${found.name} Request`);
    }
  };

  const handleVideoSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setError('');
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('video/') && !/\.(mp4|webm|mov|m4v|ogg)$/i.test(file.name)) {
      setError('Select a valid video file (MP4, WebM, MOV).');
      return;
    }
    if (file.size > 50 * 1024 * 1024) {
      setError('Max video size is 50 MB.');
      return;
    }

    if (videoPreviewUrl) {
      URL.revokeObjectURL(videoPreviewUrl);
    }
    setVideoFile(file);
    setVideoPreviewUrl(URL.createObjectURL(file));
    setUploadedVideo(null);

    setUploadingVideo(true);
    try {
      const result = await uploadWorkVideo(file);
      setUploadedVideo(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Video upload failed.');
    } finally {
      setUploadingVideo(false);
    }
  };

  const areaOptions = CITY_AREAS[customerCity] || ['DHA'];

  const handleSubmitRequest = async () => {
    setError('');
    if (serviceTitle.trim().length < 3) {
      setError('Enter a job title.');
      setStep(1);
      return;
    }
    if (
      customerName.trim().length < 2 ||
      customerPhone.trim().length < 7 ||
      customerAddress.trim().length < 5
    ) {
      setError('Enter your name, WhatsApp number, and address.');
      setStep(2);
      return;
    }
    if (problemDescription.trim().length < 5) {
      setError('Enter job details (min 5 characters).');
      setStep(3);
      return;
    }
    if (!videoFile && !uploadedVideo) {
      setError('Upload a short work video.');
      setStep(3);
      return;
    }

    setSubmitting(true);
    try {
      let activeCustomerUid = effectiveCustomerUid || firebaseUser?.uid || '';
      if (!firebaseUser) {
        const signedInAcc = await signInWithGoogle('customer');
        if (!signedInAcc) {
          setError('Sign-in was cancelled. Please sign in to submit your request.');
          return;
        }
        activeCustomerUid = signedInAcc.uid;
      }

      if (!activeCustomerUid) {
        throw new Error('Could not verify your customer session. Please try again.');
      }

      let finalVideo = uploadedVideo;
      if (!finalVideo && videoFile) {
        finalVideo = await uploadWorkVideo(videoFile);
        setUploadedVideo(finalVideo);
      }
      if (!finalVideo) {
        throw new Error('Work video required.');
      }

      const id = await createCompanyServiceRequest({
        customerId: activeCustomerUid,
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        customerCity,
        customerArea,
        customerAddress: customerAddress.trim(),
        categoryId: selectedCategory?.id || 'cat-plumbing',
        categoryName: selectedCategory?.name || 'Home Service',
        serviceTitle: serviceTitle.trim(),
        scheduledDate,
        scheduledSlot,
        problemDescription: problemDescription.trim(),
        videoUrl: finalVideo.videoUrl,
        videoFileName: finalVideo.fileName,
        photoNote: photoNote.trim(),
        paymentMethod,
        commissionRatePct: platformSettings.commissionRatePct,
      });

      setCreatedId(id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white border border-slate-200 rounded-2xl max-w-xl w-full overflow-hidden my-8">
        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
          <h2 className="font-display text-lg font-bold">Request Service</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close service request modal"
            className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-300 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {createdId ? (
            <div className="py-6 text-center space-y-4">
              <CheckCircle2 className="w-10 h-10 text-teal-700 mx-auto" />
              <h3 className="font-display text-xl font-bold text-slate-900">
                Request Submitted
              </h3>
              <p className="text-sm text-slate-600">
                ID <span className="font-mono font-semibold text-slate-900">{createdId}</span> · We will message your WhatsApp (<span className="font-mono">{customerPhone}</span>) with the rate quote.
              </p>
              <div className="flex justify-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => onBookingCreated(createdId)}
                  className="px-5 py-2.5 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold cursor-pointer"
                >
                  Open Dashboard
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-5 py-2.5 rounded-lg border border-slate-300 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-4 gap-1.5 text-xs font-semibold">
                {['1. Trade', '2. Address', '3. Video', '4. Submit'].map((label, idx) => {
                  const num = (idx + 1) as 1 | 2 | 3 | 4;
                  const active = step === num;
                  const done = step > num;
                  return (
                    <button
                      key={label}
                      type="button"
                      onClick={() => setStep(num)}
                      className={`py-2 px-2 rounded-lg text-center border transition-colors cursor-pointer ${
                        active
                          ? 'bg-slate-900 text-white border-slate-900'
                          : done
                            ? 'bg-teal-50 text-teal-800 border-teal-200'
                            : 'bg-slate-50 text-slate-500 border-slate-200'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>

              {error && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                  {error}
                </div>
              )}

              {step === 1 && (
                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Trade</label>
                    <select
                      value={selectedCategoryId}
                      onChange={(e) => handleCategoryChange(e.target.value)}
                      className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm bg-white"
                    >
                      {activeCategories.map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {cat.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Job Title
                    </label>
                    <input
                      type="text"
                      value={serviceTitle}
                      onChange={(e) => setServiceTitle(e.target.value)}
                      placeholder="e.g. Split AC cooling check"
                      className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Date</label>
                      <div className="flex items-center gap-2 border border-slate-200 rounded-lg px-3 py-2">
                        <Calendar className="w-4 h-4 text-slate-400" />
                        <input
                          type="date"
                          min={new Date().toISOString().slice(0, 10)}
                          value={scheduledDate}
                          onChange={(e) => setScheduledDate(e.target.value)}
                          className="w-full text-sm focus:outline-none"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Slot</label>
                      <select
                        value={scheduledSlot}
                        onChange={(e) => setScheduledSlot(e.target.value)}
                        className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
                      >
                        {TIME_SLOTS.map((slot) => (
                          <option key={slot} value={slot}>
                            {slot}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
              )}

              {step === 2 && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Name</label>
                      <input
                        type="text"
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        WhatsApp Number
                      </label>
                      <input
                        type="tel"
                        value={customerPhone}
                        onChange={(e) => setCustomerPhone(e.target.value)}
                        placeholder="+92 300 1234567"
                        className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm font-mono"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">City</label>
                      <select
                        value={customerCity}
                        onChange={(e) => {
                          const c = e.target.value;
                          setCustomerCity(c);
                          setCustomerArea(CITY_AREAS[c]?.[0] || '');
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
                        value={customerArea}
                        onChange={(e) => setCustomerArea(e.target.value)}
                        className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
                      >
                        {areaOptions.map((a) => (
                          <option key={a} value={a}>
                            {a}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Street Address
                    </label>
                    <input
                      type="text"
                      value={customerAddress}
                      onChange={(e) => setCustomerAddress(e.target.value)}
                      placeholder="House #, Street #, Block / Phase"
                      className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
                    />
                  </div>
                </div>
              )}

              {step === 3 && (
                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Work Details
                    </label>
                    <textarea
                      rows={3}
                      value={problemDescription}
                      onChange={(e) => setProblemDescription(e.target.value)}
                      placeholder="Describe the repair or installation needed..."
                      className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Work Video * (MP4 / WebM / MOV · max 50 MB)
                    </label>
                    <label className="flex flex-col items-center justify-center gap-1.5 border-2 border-dashed border-slate-300 hover:border-teal-600 rounded-xl p-4 bg-slate-50 cursor-pointer transition-colors">
                      <Upload className="w-5 h-5 text-teal-700" />
                      <span className="text-xs font-semibold text-slate-800">
                        {uploadingVideo
                          ? 'Uploading video...'
                          : videoFile
                            ? videoFile.name
                            : 'Select Work Video'}
                      </span>
                      <input
                        type="file"
                        accept="video/mp4,video/webm,video/quicktime,video/*"
                        onChange={(e) => void handleVideoSelected(e)}
                        className="hidden"
                      />
                    </label>

                    {uploadedVideo && (
                      <p className="text-xs text-teal-700 font-semibold mt-2 flex items-center gap-1.5">
                        <Film className="w-4 h-4 shrink-0" />
                        Uploaded: {uploadedVideo.fileName}
                      </p>
                    )}

                    {videoPreviewUrl && (
                      <div className="mt-2.5 rounded-xl overflow-hidden border border-slate-200 bg-slate-950">
                        <video
                          src={videoPreviewUrl}
                          controls
                          className="w-full max-h-48 object-contain"
                        />
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Note (Optional)
                    </label>
                    <input
                      type="text"
                      value={photoNote}
                      onChange={(e) => setPhotoNote(e.target.value)}
                      placeholder="Gate instructions or preferred call time"
                      className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
                    />
                  </div>
                </div>
              )}

              {step === 4 && (
                <div className="space-y-4">
                  {!firebaseUser && (
                    <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-between gap-3">
                      <span className="text-xs text-amber-900">Sign in to submit your request.</span>
                      <button
                        type="button"
                        onClick={() => void signInWithGoogle('customer')}
                        className="px-3.5 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold shrink-0 cursor-pointer"
                      >
                        Sign In
                      </button>
                    </div>
                  )}

                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs text-slate-700">
                    <div className="flex justify-between">
                      <span>Trade</span>
                      <span className="font-semibold text-slate-900">
                        {selectedCategory?.name} · {serviceTitle}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Schedule</span>
                      <span className="font-mono text-slate-900">
                        {scheduledDate} · {scheduledSlot}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>WhatsApp</span>
                      <span className="font-mono text-slate-900">{customerPhone}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Location</span>
                      <span className="text-slate-900">
                        {customerArea}, {customerCity}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Video</span>
                      <span className="font-semibold text-teal-700">
                        {uploadedVideo
                          ? uploadedVideo.fileName
                          : videoFile
                            ? videoFile.name
                            : 'Missing'}
                      </span>
                    </div>
                  </div>

                  <p className="text-xs text-teal-800 bg-teal-50 border border-teal-200 rounded-xl px-3.5 py-2.5 flex items-center gap-2">
                    <MessageCircle className="w-4 h-4 shrink-0 text-teal-700" />
                    <span>Video reviewed first · Quote sent on WhatsApp · Worker assigned after approval</span>
                  </p>

                  <div className="space-y-2">
                    <label className="block text-xs font-semibold text-slate-700">
                      Payment Method
                    </label>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                      {(['Cash', 'JazzCash', 'Easypaisa', 'Bank Transfer'] as PaymentMethod[]).map(
                        (method) => (
                          <button
                            key={method}
                            type="button"
                            onClick={() => setPaymentMethod(method)}
                            className={`py-2 px-3 rounded-lg border font-semibold cursor-pointer ${
                              paymentMethod === method
                                ? 'bg-slate-900 text-white border-slate-900'
                                : 'bg-white text-slate-700 border-slate-200 hover:border-teal-600'
                            }`}
                          >
                            {method}
                          </button>
                        )
                      )}
                    </div>
                  </div>
                </div>
              )}

              <div className="pt-4 border-t border-slate-200 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => (step > 1 ? setStep((s) => (s - 1) as 1 | 2 | 3 | 4) : onClose())}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  {step > 1 ? 'Back' : 'Cancel'}
                </button>

                {step < 4 ? (
                  <button
                    type="button"
                    disabled={uploadingVideo}
                    onClick={() => setStep((s) => (s + 1) as 1 | 2 | 3 | 4)}
                    className="px-5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:bg-slate-400 text-white text-xs font-semibold cursor-pointer"
                  >
                    {uploadingVideo ? 'Uploading...' : 'Next'}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={submitting || uploadingVideo}
                    onClick={() => void handleSubmitRequest()}
                    className="px-5 py-2 rounded-lg bg-orange-600 hover:bg-orange-700 disabled:bg-slate-300 text-white text-xs font-semibold cursor-pointer"
                  >
                    {submitting ? 'Submitting...' : firebaseUser ? 'Submit Request' : 'Sign In & Submit'}
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
