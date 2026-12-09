import { useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  MapPin,
  ShieldCheck,
  Star,
  Video,
  Wrench,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useAuth } from '../context/AuthContext';
import { ProviderProfile, ProviderServiceItem, ReviewRecord } from '../lib/types';
import { SafeImage } from './CategoryIcon';

type ProfileTab = 'overview' | 'capabilities' | 'coverage' | 'reviews';

export function ProviderProfilePage({
  provider,
  services,
  reviews,
  onBack,
  onRequestService,
}: {
  provider: ProviderProfile;
  services: ProviderServiceItem[];
  reviews: ReviewRecord[];
  onBack: () => void;
  onRequestService: (categoryId?: string) => void;
}) {
  const { userAccount, firebaseUser, toggleSavedProvider } = useAuth();
  const [activeTab, setActiveTab] = useState<ProfileTab>('overview');
  const [selectedArea, setSelectedArea] = useState<string>(provider.areas[0] || '');

  const providerServices = services.filter((s) => s.providerId === provider.uid && s.isActive);
  const providerReviews = reviews.filter((r) => r.providerId === provider.uid);
  const isVerified = provider.verificationStatus === 'Verified';
  const isSaved = (userAccount?.savedProviderIds || []).includes(provider.uid);

  const tabs: { id: ProfileTab; label: string }[] = [
    { id: 'overview', label: 'Overview' },
    { id: 'capabilities', label: `Tasks (${providerServices.length})` },
    { id: 'coverage', label: 'Areas & Hours' },
    { id: 'reviews', label: `Reviews (${providerReviews.length})` },
  ];

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 hover:text-slate-900 mb-6 cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        Back
      </button>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-8 space-y-6">
          {/* Header Card */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
            <div className="flex flex-col sm:flex-row gap-5 items-start">
              <SafeImage
                src={provider.photoUrl}
                alt={provider.fullName}
                fallbackLabel={provider.fullName}
                className="w-20 h-20 rounded-2xl object-cover border border-slate-200 shrink-0"
              />
              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h1 className="font-display text-2xl font-bold text-slate-900">
                      {provider.fullName}
                    </h1>
                    <p className="text-sm text-slate-600">
                      {provider.primaryCategory} · {provider.city}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 bg-teal-50 border border-teal-200 px-3 py-1.5 rounded-lg">
                      <ShieldCheck className="w-4 h-4" />
                      {isVerified ? 'CNIC Verified' : provider.verificationStatus}
                    </span>
                    {firebaseUser && (
                      <button
                        type="button"
                        onClick={() => void toggleSavedProvider(provider.uid)}
                        aria-label={isSaved ? 'Remove bookmark' : 'Bookmark worker'}
                        className={`p-2 rounded-lg border transition-colors cursor-pointer ${
                          isSaved
                            ? 'bg-teal-50 border-teal-200 text-teal-700'
                            : 'border-slate-200 text-slate-500 hover:bg-slate-50'
                        }`}
                      >
                        {isSaved ? <Check className="w-4 h-4" /> : <Bookmark className="w-4 h-4" />}
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-4 mt-3 text-xs text-slate-600 tabular-nums">
                  <span className="inline-flex items-center gap-1 font-semibold text-slate-900">
                    <Star className="w-4 h-4 text-amber-500 fill-amber-500" />
                    {provider.ratingAvg.toFixed(1)} ({provider.reviewCount})
                  </span>
                  <span>{provider.completedJobs} jobs</span>
                  <span>{provider.experienceYears} yrs exp</span>
                  <span className="font-medium text-teal-700">
                    {provider.isAvailable ? 'Available' : 'Busy'}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-2 pt-4 border-t border-slate-200">
              {tabs.map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      active
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          <AnimatePresence mode="wait">
            {activeTab === 'overview' && (
              <motion.div
                key="overview"
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.14 }}
                className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5"
              >
                <div>
                  <h2 className="font-display text-base font-bold text-slate-900 mb-1.5">About</h2>
                  <p className="text-sm text-slate-700">{provider.bio}</p>
                </div>

                <div className="pt-4 border-t border-slate-200">
                  <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-3">
                    Skills
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {provider.skills.map((skill) => (
                      <div
                        key={skill}
                        className="flex items-center gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-800"
                      >
                        <CheckCircle2 className="w-4 h-4 text-teal-700 shrink-0" />
                        <span>{skill}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </motion.div>
            )}

            {activeTab === 'capabilities' && (
              <motion.div
                key="capabilities"
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.14 }}
                className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4"
              >
                <h2 className="font-display text-lg font-bold text-slate-900">Trade Tasks</h2>

                {providerServices.length > 0 ? (
                  <div className="divide-y divide-slate-200">
                    {providerServices.map((srv) => (
                      <div
                        key={srv.id}
                        className="py-3.5 first:pt-0 last:pb-0 flex items-center justify-between gap-4"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <Wrench className="w-4 h-4 text-teal-700 shrink-0" />
                            <h3 className="text-sm font-semibold text-slate-900">{srv.title}</h3>
                          </div>
                          <p className="text-xs text-slate-600 mt-0.5">{srv.description}</p>
                        </div>
                        <span className="shrink-0 text-xs font-medium text-slate-600 tabular-nums">
                          ~{srv.durationMins} mins
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-600">
                    Full {provider.primaryCategory} diagnostics, repairs, and installations.
                  </p>
                )}
              </motion.div>
            )}

            {activeTab === 'coverage' && (
              <motion.div
                key="coverage"
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.14 }}
                className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5"
              >
                <h2 className="font-display text-lg font-bold text-slate-900">
                  {provider.city} Coverage
                </h2>

                <div className="flex flex-wrap gap-2">
                  {provider.areas.map((area) => {
                    const active = selectedArea === area;
                    return (
                      <button
                        key={area}
                        type="button"
                        onClick={() => setSelectedArea(area)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                          active
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-teal-600'
                        }`}
                      >
                        {area}
                      </button>
                    );
                  })}
                </div>

                {selectedArea && (
                  <div className="p-3.5 rounded-xl bg-teal-50/70 border border-teal-200 text-xs text-slate-700 flex items-center justify-between gap-3">
                    <span>
                      <strong className="text-slate-900">{selectedArea}</strong> covered ({provider.workingHours})
                    </span>
                    <button
                      type="button"
                      onClick={() => onRequestService(provider.categoryIds[0])}
                      className="px-3 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold shrink-0 cursor-pointer"
                    >
                      Request
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-200 text-xs">
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                    <p className="font-semibold text-slate-900">Hours</p>
                    <p className="text-slate-600 mt-0.5">{provider.workingHours}</p>
                  </div>
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                    <p className="font-semibold text-slate-900">Active Days</p>
                    <p className="text-slate-600 mt-0.5">{provider.availableDays.join(', ')}</p>
                  </div>
                </div>
              </motion.div>
            )}

            {activeTab === 'reviews' && (
              <motion.div
                key="reviews"
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.14 }}
                className="bg-white border border-slate-200 rounded-2xl p-6"
              >
                <h2 className="font-display text-lg font-bold text-slate-900 mb-4">
                  Reviews ({providerReviews.length})
                </h2>
                {providerReviews.length === 0 ? (
                  <p className="text-sm text-slate-500">No reviews yet.</p>
                ) : (
                  <div className="divide-y divide-slate-200">
                    {providerReviews.map((rev) => (
                      <div key={rev.id} className="py-3.5 first:pt-0 last:pb-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-slate-900">
                            {rev.customerName}
                          </span>
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-600 tabular-nums">
                            <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                            {rev.rating}.0
                          </span>
                        </div>
                        <p className="text-xs text-slate-500">{rev.categoryName}</p>
                        <p className="text-sm text-slate-700 mt-1.5">{rev.comment}</p>
                      </div>
                    ))}
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Sticky Request Sidebar */}
        <aside className="lg:col-span-4">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4 sticky top-24">
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">
                {provider.primaryCategory}
              </h2>
              <p className="text-xs text-slate-500">
                Upload a short video of your task to receive a WhatsApp quote before dispatch.
              </p>
            </div>

            <div className="space-y-2.5 text-xs text-slate-600 pt-3 border-t border-slate-200">
              <div className="flex items-start gap-2">
                <MapPin className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
                <span>{provider.city} · {provider.areas.slice(0, 3).join(', ')}</span>
              </div>
              <div className="flex items-start gap-2">
                <Clock className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
                <span>{provider.workingHours}</span>
              </div>
              <div className="flex items-start gap-2">
                <Calendar className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
                <span>{provider.availableDays.join(', ')}</span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onRequestService(provider.categoryIds[0])}
              className="w-full py-3 px-4 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Video className="w-4 h-4 shrink-0" />
              Request & Upload Video
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
}
