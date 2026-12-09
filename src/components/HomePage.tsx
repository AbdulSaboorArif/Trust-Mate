import { useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  MapPin,
  Search,
  ShieldCheck,
  Star,
  Users,
  Video,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { GENERATED_ASSETS, SUPPORTED_CITIES } from '../lib/constants';
import { ProviderProfile, ReviewRecord, ServiceCategory } from '../lib/types';
import { CategoryIcon, SafeImage } from './CategoryIcon';
import { PageRoute } from './TopNav';

const FAQS = [
  {
    q: 'How are workers verified?',
    a: 'Every worker submits CNIC details and front/back copy photos for Admin approval before appearing as Verified.',
  },
  {
    q: 'Why upload a video instead of booking directly?',
    a: 'You browse workers for trust, upload a short job clip, and TrustMate quotes a fair rate on WhatsApp before dispatch.',
  },
  {
    q: 'When do I get the assigned worker’s contact details?',
    a: 'Once you approve the WhatsApp rate, our desk assigns a specialist and unlocks their contact and live tracking.',
  },
  {
    q: 'How do I pay after completion?',
    a: 'When the worker clicks Done, pay directly via Cash or JazzCash (Easypaisa and Bank Transfer are also supported).',
  },
];

export function HomePage({
  categories,
  providers,
  reviews,
  onSearchSubmit,
  onSelectCategory,
  onViewProvider,
  onRequestService,
  onNavigate,
}: {
  categories: ServiceCategory[];
  providers: ProviderProfile[];
  reviews: ReviewRecord[];
  onSearchSubmit: (keyword: string, city: string, categoryId?: string) => void;
  onSelectCategory: (category: ServiceCategory) => void;
  onViewProvider: (provider: ProviderProfile) => void;
  onRequestService: (categoryId?: string) => void;
  onNavigate: (route: PageRoute) => void;
}) {
  const [searchText, setSearchText] = useState('');
  const [selectedCity, setSelectedCity] = useState<string>('');
  const [teamCityFilter, setTeamCityFilter] = useState<string>('ALL');
  const [teamCategoryFilter, setTeamCategoryFilter] = useState<string>('ALL');
  const [spotlightCatId, setSpotlightCatId] = useState<string>(
    categories[0]?.id || 'cat-plumbing'
  );
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const activeCategories = useMemo(
    () => categories.filter((c) => c.isActive),
    [categories]
  );

  const spotlightCategory = useMemo(
    () => activeCategories.find((c) => c.id === spotlightCatId) || activeCategories[0],
    [activeCategories, spotlightCatId]
  );

  const spotlightSpecialists = useMemo(() => {
    if (!spotlightCategory) return [];
    return providers.filter(
      (p) =>
        p.verificationStatus === 'Verified' &&
        (p.categoryIds.includes(spotlightCategory.id) ||
          p.primaryCategory === spotlightCategory.name)
    );
  }, [providers, spotlightCategory]);

  const verifiedCount = useMemo(
    () => providers.filter((p) => p.verificationStatus === 'Verified').length,
    [providers]
  );

  const verifiedProviders = useMemo(
    () =>
      providers
        .filter((p) => {
          if (p.verificationStatus !== 'Verified') return false;
          if (teamCityFilter !== 'ALL' && p.city !== teamCityFilter) return false;
          if (teamCategoryFilter !== 'ALL') {
            const matchesCat =
              p.categoryIds.includes(teamCategoryFilter) ||
              p.primaryCategory ===
                activeCategories.find((c) => c.id === teamCategoryFilter)?.name;
            if (!matchesCat) return false;
          }
          return true;
        })
        .sort((a, b) => b.ratingAvg - a.ratingAvg || b.completedJobs - a.completedJobs)
        .slice(0, 6),
    [providers, teamCityFilter, teamCategoryFilter, activeCategories]
  );

  const handleHeroSearch = (e: React.FormEvent) => {
    e.preventDefault();
    onSearchSubmit(searchText.trim(), selectedCity);
  };

  return (
    <div>
      {/* Clean Hero Section */}
      <section className="bg-slate-900 text-white border-b border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-7 space-y-6">
            <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-white text-balance leading-[1.1]">
              Verified Home Technicians Across Pakistan
            </h1>
            <p className="text-base text-slate-300 max-w-xl">
              Inspect CNIC-verified workers, upload a short video of your job, and confirm your rate on WhatsApp before dispatch.
            </p>

            <form
              onSubmit={handleHeroSearch}
              className="bg-white rounded-xl p-2 flex flex-col sm:flex-row gap-2 shadow-sm max-w-2xl"
            >
              <div className="flex-1 flex items-center gap-2.5 px-3 py-2">
                <Search className="w-4 h-4 text-slate-400 shrink-0" />
                <input
                  type="text"
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  placeholder="Search skill or area..."
                  className="w-full text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none bg-transparent"
                />
              </div>

              <div className="flex items-center gap-2 px-3 py-2 border-t sm:border-t-0 sm:border-l border-slate-200">
                <MapPin className="w-4 h-4 text-teal-700 shrink-0" />
                <select
                  value={selectedCity}
                  onChange={(e) => setSelectedCity(e.target.value)}
                  aria-label="Select City"
                  className="text-sm font-medium text-slate-800 bg-transparent focus:outline-none cursor-pointer"
                >
                  <option value="">All Cities</option>
                  {SUPPORTED_CITIES.map((city) => (
                    <option key={city} value={city}>
                      {city}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="submit"
                className="px-5 py-2.5 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Explore Pros
              </button>
            </form>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onRequestService()}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-sm font-semibold text-white transition-colors cursor-pointer"
              >
                <Video className="w-4 h-4" />
                Request Service & Upload Video
              </button>
              <button
                type="button"
                onClick={() => onNavigate('register-provider')}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-700 bg-slate-800/70 hover:bg-slate-800 text-sm font-medium text-white transition-colors cursor-pointer"
              >
                Join as Worker
              </button>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="relative h-72 sm:h-80 lg:h-96 rounded-2xl overflow-hidden border border-slate-700/80">
              <SafeImage
                src={GENERATED_ASSETS.heroTechnician}
                alt="Verified TrustMate technician"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-transparent to-transparent" />
              <div className="absolute bottom-4 left-5 right-5 text-white">
                <p className="text-xs font-medium text-teal-300">
                  {verifiedCount} Verified Specialists · Video + WhatsApp Dispatch
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Summary Strip */}
        <div className="border-t border-slate-800 bg-slate-950/60">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 grid grid-cols-2 lg:grid-cols-4 gap-6">
            <div>
              <p className="font-mono text-xl font-semibold text-white tabular-nums">
                {activeCategories.length} Trades
              </p>
              <p className="text-xs text-slate-400">Home & office services</p>
            </div>
            <div>
              <p className="font-mono text-xl font-semibold text-white tabular-nums">
                {verifiedCount} Technicians
              </p>
              <p className="text-xs text-slate-400">CNIC-screened team</p>
            </div>
            <div>
              <p className="font-mono text-xl font-semibold text-teal-400 tabular-nums">
                WhatsApp Quote
              </p>
              <p className="text-xs text-slate-400">Reviewed from your video</p>
            </div>
            <div>
              <p className="font-mono text-xl font-semibold text-white tabular-nums">
                Cash & JazzCash
              </p>
              <p className="text-xs text-slate-400">Pay after completion</p>
            </div>
          </div>
        </div>
      </section>

      {/* Services Spotlight + 10-Trade Grid */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
        <div className="flex items-end justify-between gap-4">
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
            Services
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('services')}
            className="text-sm font-semibold text-teal-700 hover:text-teal-800 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            All Services <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        {spotlightCategory && (
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12">
            <div className="lg:col-span-5 h-56 lg:h-auto min-h-[240px] bg-slate-100 relative overflow-hidden">
              <AnimatePresence mode="wait">
                <motion.div
                  key={spotlightCategory.id}
                  initial={{ opacity: 0.4 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0.4 }}
                  transition={{ duration: 0.16 }}
                  className="w-full h-full"
                >
                  <SafeImage
                    src={spotlightCategory.imageUrl}
                    alt={spotlightCategory.name}
                    className="w-full h-full object-cover"
                  />
                </motion.div>
              </AnimatePresence>
            </div>

            <div className="lg:col-span-7 p-6 flex flex-col justify-between gap-5">
              <div className="space-y-4">
                <div className="flex flex-wrap gap-1.5">
                  {activeCategories.map((c) => {
                    const active = c.id === spotlightCategory.id;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setSpotlightCatId(c.id)}
                        className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                          active
                            ? 'bg-slate-900 text-white'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                      >
                        {c.name}
                      </button>
                    );
                  })}
                </div>

                <div>
                  <h3 className="font-display text-2xl font-bold text-slate-900">
                    {spotlightCategory.name}
                  </h3>
                  <p className="text-sm text-slate-600 mt-1">{spotlightCategory.description}</p>
                </div>

                {spotlightSpecialists.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {spotlightSpecialists.slice(0, 2).map((spec) => (
                      <button
                        key={spec.uid}
                        type="button"
                        onClick={() => onViewProvider(spec)}
                        className="flex items-center gap-3 p-2.5 rounded-xl border border-slate-200 hover:border-teal-600 bg-slate-50 text-left transition-colors cursor-pointer"
                      >
                        <SafeImage
                          src={spec.photoUrl}
                          alt={spec.fullName}
                          fallbackLabel={spec.fullName}
                          className="w-10 h-10 rounded-lg object-cover shrink-0 border border-slate-200"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold text-slate-900 truncate">
                            {spec.fullName}
                          </p>
                          <p className="text-xs text-slate-500 truncate">
                            {spec.city} · {spec.ratingAvg.toFixed(1)}★
                          </p>
                        </div>
                        <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="pt-4 border-t border-slate-100 flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() => onSelectCategory(spotlightCategory)}
                  className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold cursor-pointer"
                >
                  Details
                </button>
                <button
                  type="button"
                  onClick={() => onSearchSubmit('', '', spotlightCategory.id)}
                  className="px-4 py-2 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-800 text-xs font-semibold cursor-pointer"
                >
                  Explore Workers
                </button>
                <button
                  type="button"
                  onClick={() => onRequestService(spotlightCategory.id)}
                  className="px-4 py-2 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Video className="w-3.5 h-3.5" />
                  Upload Video
                </button>
              </div>
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
          {activeCategories.map((cat) => {
            const catProCount = providers.filter(
              (p) =>
                p.verificationStatus === 'Verified' &&
                (p.categoryIds.includes(cat.id) || p.primaryCategory === cat.name)
            ).length;
            return (
              <motion.button
                key={cat.id}
                type="button"
                whileHover={{ y: -2 }}
                transition={{ duration: 0.15 }}
                onClick={() => onSelectCategory(cat)}
                className="group text-left bg-white border border-slate-200 rounded-xl overflow-hidden hover:border-teal-600 transition-colors flex flex-col cursor-pointer"
              >
                <div className="h-28 w-full overflow-hidden bg-slate-100">
                  {cat.imageUrl ? (
                    <SafeImage
                      src={cat.imageUrl}
                      alt={cat.name}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center">
                      <CategoryIcon name={cat.iconName} className="w-7 h-7 text-teal-700" />
                    </div>
                  )}
                </div>
                <div className="p-3.5 space-y-2">
                  <div className="flex items-center gap-2 text-slate-900 font-semibold text-sm">
                    <CategoryIcon name={cat.iconName} className="w-4 h-4 text-teal-700 shrink-0" />
                    <span className="truncate">{cat.name}</span>
                  </div>
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span className="tabular-nums inline-flex items-center gap-1">
                      <Users className="w-3.5 h-3.5 text-teal-700" />
                      {catProCount} Verified
                    </span>
                    <span className="text-teal-700 font-semibold">Explore</span>
                  </div>
                </div>
              </motion.button>
            );
          })}
        </div>
      </section>

      {/* Verified Specialists Directory Preview */}
      <section className="bg-white border-y border-slate-200 py-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
          <div className="flex items-end justify-between gap-4">
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
              Verified Technicians
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('search')}
              className="text-sm font-semibold text-teal-700 hover:text-teal-800 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              View All ({verifiedCount}) <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              {['ALL', ...SUPPORTED_CITIES].map((city) => {
                const count = providers.filter(
                  (p) =>
                    p.verificationStatus === 'Verified' && (city === 'ALL' || p.city === city)
                ).length;
                const active = teamCityFilter === city;
                return (
                  <button
                    key={city}
                    type="button"
                    onClick={() => setTeamCityFilter(city)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                      active
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-teal-600'
                    }`}
                  >
                    {city === 'ALL' ? 'All Cities' : city} ({count})
                  </button>
                );
              })}
            </div>

            <select
              value={teamCategoryFilter}
              onChange={(e) => setTeamCategoryFilter(e.target.value)}
              aria-label="Filter team by trade"
              className="px-3.5 py-2 rounded-lg border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-800 focus:outline-none focus:border-teal-600 cursor-pointer"
            >
              <option value="ALL">All Trades</option>
              {activeCategories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          {verifiedProviders.length === 0 ? (
            <div className="p-8 rounded-2xl bg-slate-50 border border-slate-200 text-center space-y-3">
              <p className="text-sm text-slate-600">No technicians match this filter.</p>
              <div className="flex justify-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setTeamCityFilter('ALL');
                    setTeamCategoryFilter('ALL');
                  }}
                  className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-slate-800 text-xs font-semibold cursor-pointer"
                >
                  Reset Filters
                </button>
                <button
                  type="button"
                  onClick={() => onRequestService()}
                  className="px-4 py-2 rounded-lg bg-orange-600 text-white text-xs font-semibold cursor-pointer"
                >
                  Upload Video
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {verifiedProviders.map((prov) => (
                <article
                  key={prov.uid}
                  className="bg-slate-50/70 border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-4 hover:border-teal-600 transition-colors"
                >
                  <div className="flex items-start gap-4">
                    <SafeImage
                      src={prov.photoUrl}
                      alt={prov.fullName}
                      fallbackLabel={prov.fullName}
                      className="w-14 h-14 rounded-xl object-cover shrink-0 border border-slate-200"
                    />
                    <div className="min-w-0 flex-1">
                      <h3 className="font-display font-bold text-base text-slate-900 truncate">
                        {prov.fullName}
                      </h3>
                      <p className="text-xs text-slate-600 truncate">
                        {prov.primaryCategory} · {prov.city}
                      </p>
                      <div className="flex items-center gap-3 text-xs text-slate-600 mt-2 tabular-nums">
                        <span className="inline-flex items-center gap-1 text-teal-700 font-medium">
                          <ShieldCheck className="w-3.5 h-3.5" />
                          Verified
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                          {prov.ratingAvg.toFixed(1)}
                        </span>
                        <span>{prov.completedJobs} jobs</span>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onViewProvider(prov)}
                    className="w-full px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-900 hover:text-white hover:border-slate-900 text-slate-800 text-xs font-semibold transition-colors cursor-pointer"
                  >
                    View Profile
                  </button>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Customer Reviews */}
      <section className="bg-white border-y border-slate-200 py-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
          <h2 className="font-display text-2xl font-bold text-slate-900">Customer Reviews</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
            {reviews.slice(0, 4).map((rev) => (
              <div
                key={rev.id}
                className="p-5 bg-slate-50 border border-slate-200 rounded-xl flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-center gap-1 text-amber-500 mb-2.5">
                    {Array.from({ length: rev.rating }).map((_, idx) => (
                      <Star key={idx} className="w-3.5 h-3.5 fill-amber-500" />
                    ))}
                  </div>
                  <p className="text-sm text-slate-700">“{rev.comment}”</p>
                </div>
                <div className="pt-3 border-t border-slate-200 flex items-center justify-between">
                  <div>
                    <p className="text-xs font-semibold text-slate-900">{rev.customerName}</p>
                    <p className="text-xs text-slate-500">{rev.categoryName}</p>
                  </div>
                  <CheckCircle2 className="w-4 h-4 text-teal-700 shrink-0" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-12 pb-16">
        <h2 className="font-display text-2xl font-bold text-slate-900 text-center mb-6">
          FAQ
        </h2>
        <div className="divide-y divide-slate-200 border border-slate-200 rounded-2xl bg-white overflow-hidden">
          {FAQS.map((item, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div key={item.q}>
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  className="w-full px-5 py-4 text-left flex items-center justify-between gap-4 hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  <span className="text-sm font-semibold text-slate-900">{item.q}</span>
                  <ChevronDown
                    className={`w-4 h-4 text-slate-500 shrink-0 transition-transform duration-150 ${
                      isOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.14 }}
                      className="overflow-hidden"
                    >
                      <div className="px-5 pb-4 text-sm text-slate-600">{item.a}</div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
