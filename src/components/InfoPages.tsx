import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  Mail,
  MapPin,
  MessageSquare,
  Phone,
  Search,
  ShieldCheck,
  Star,
  Users,
  Video,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { SUPPORTED_CITIES } from '../lib/constants';
import { ProviderProfile, ServiceCategory } from '../lib/types';
import { CategoryIcon, SafeImage } from './CategoryIcon';
import { PageRoute } from './TopNav';

export function ServicesCatalogPage({
  categories,
  providers,
  onSelectCategory,
  onExploreCategory,
}: {
  categories: ServiceCategory[];
  providers: ProviderProfile[];
  onSelectCategory: (cat: ServiceCategory) => void;
  onExploreCategory: (cat: ServiceCategory) => void;
}) {
  const [filterText, setFilterText] = useState('');
  const [cityFilter, setCityFilter] = useState('ALL');

  const activeCategories = useMemo(
    () => categories.filter((c) => c.isActive),
    [categories]
  );

  const filteredCategories = useMemo(() => {
    const kw = filterText.trim().toLowerCase();
    return activeCategories.filter((c) => {
      if (kw && !c.name.toLowerCase().includes(kw) && !c.description.toLowerCase().includes(kw)) {
        return false;
      }
      if (cityFilter !== 'ALL') {
        const hasCityWorker = providers.some(
          (p) =>
            p.verificationStatus === 'Verified' &&
            p.city === cityFilter &&
            (p.categoryIds.includes(c.id) || p.primaryCategory === c.name)
        );
        return hasCityWorker;
      }
      return true;
    });
  }, [activeCategories, filterText, cityFilter, providers]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <h1 className="font-display text-3xl font-bold text-slate-900">Services</h1>

        <div className="flex items-center gap-2 border border-slate-200 bg-white rounded-xl px-3.5 py-2 w-full md:w-72">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            type="text"
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            placeholder="Search trades..."
            className="w-full text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none bg-transparent"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {['ALL', ...SUPPORTED_CITIES].map((city) => {
          const active = cityFilter === city;
          return (
            <button
              key={city}
              type="button"
              onClick={() => setCityFilter(city)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                active
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-700 border-slate-200 hover:border-teal-600'
              }`}
            >
              {city === 'ALL' ? 'All Cities' : city}
            </button>
          );
        })}
      </div>

      {filteredCategories.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-3">
          <p className="text-sm text-slate-600">No service matches "{filterText || cityFilter}".</p>
          <button
            type="button"
            onClick={() => {
              setFilterText('');
              setCityFilter('ALL');
            }}
            className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold cursor-pointer"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredCategories.map((cat) => {
            const matchingPros = providers.filter(
              (p) =>
                p.verificationStatus === 'Verified' &&
                (cityFilter === 'ALL' || p.city === cityFilter) &&
                (p.categoryIds.includes(cat.id) || p.primaryCategory === cat.name)
            );

            return (
              <article
                key={cat.id}
                className="group bg-white border border-slate-200 hover:border-teal-600 rounded-2xl overflow-hidden flex flex-col justify-between transition-colors"
              >
                {cat.imageUrl && (
                  <div className="h-44 w-full bg-slate-100 overflow-hidden">
                    <SafeImage
                      src={cat.imageUrl}
                      alt={cat.name}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                    />
                  </div>
                )}
                <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-slate-900 font-display font-bold text-base">
                        <CategoryIcon name={cat.iconName} className="w-4 h-4 text-teal-700 shrink-0" />
                        <h2>{cat.name}</h2>
                      </div>
                      <span className="text-xs font-semibold text-teal-700 tabular-nums shrink-0 inline-flex items-center gap-1">
                        <Users className="w-3.5 h-3.5" />
                        {matchingPros.length}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 mt-1.5 line-clamp-2">{cat.description}</p>
                  </div>

                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onSelectCategory(cat)}
                      className="px-3.5 py-2 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-800 cursor-pointer"
                    >
                      Details
                    </button>
                    <button
                      type="button"
                      onClick={() => onExploreCategory(cat)}
                      className="px-3.5 py-2 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      Explore <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function ServiceDetailsPage({
  category,
  providers,
  onBack,
  onFindPros,
  onViewProvider,
  onRequestService,
}: {
  category: ServiceCategory;
  providers: ProviderProfile[];
  onBack: () => void;
  onFindPros: (catId: string) => void;
  onViewProvider: (provider: ProviderProfile) => void;
  onRequestService: (catId?: string) => void;
}) {
  const [cityFilter, setCityFilter] = useState('ALL');

  const categoryMatchingAll = useMemo(
    () =>
      providers.filter(
        (p) =>
          p.verificationStatus === 'Verified' &&
          (p.categoryIds.includes(category.id) || p.primaryCategory === category.name)
      ),
    [providers, category]
  );

  const matching = useMemo(
    () =>
      categoryMatchingAll.filter(
        (p) => cityFilter === 'ALL' || p.city === cityFilter
      ),
    [categoryMatchingAll, cityFilter]
  );

  const coveredCities = useMemo(
    () => Array.from(new Set(categoryMatchingAll.map((p) => p.city))),
    [categoryMatchingAll]
  );

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to Services
      </button>

      <div className="bg-slate-900 text-white rounded-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12">
        <div className="lg:col-span-7 p-8 space-y-4 flex flex-col justify-center">
          <div className="flex items-center gap-2 text-teal-400 text-xs font-semibold">
            <CategoryIcon name={category.iconName} className="w-4 h-4" />
            <span>{categoryMatchingAll.length} Verified Technicians</span>
          </div>
          <h1 className="font-display text-3xl font-bold text-white">{category.name}</h1>
          <p className="text-sm text-slate-300 max-w-xl">{category.description}</p>
          <div className="flex flex-wrap gap-3 pt-1">
            <button
              type="button"
              onClick={() => onRequestService(category.id)}
              className="px-5 py-2.5 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <Video className="w-4 h-4" />
              Request & Upload Video
            </button>
            <button
              type="button"
              onClick={() => onFindPros(category.id)}
              className="px-4 py-2.5 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              Filter Directory
            </button>
          </div>
        </div>
        {category.imageUrl && (
          <div className="lg:col-span-5 h-56 lg:h-auto bg-slate-800">
            <SafeImage
              src={category.imageUrl}
              alt={category.name}
              className="w-full h-full object-cover"
            />
          </div>
        )}
      </div>

      <div className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="font-display text-xl font-bold text-slate-900">
            {category.name} Team ({matching.length})
          </h2>

          {coveredCities.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {['ALL', ...coveredCities].map((c) => {
                const active = cityFilter === c;
                return (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setCityFilter(c)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                      active
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-700 border-slate-200 hover:border-teal-600'
                    }`}
                  >
                    {c === 'ALL' ? 'All Cities' : c}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {matching.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-600">
            No specialists matched this city filter. Upload your work video to request dispatch.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {matching.map((prov) => (
              <article
                key={prov.uid}
                className="bg-white border border-slate-200 hover:border-teal-600 rounded-xl p-5 flex flex-col justify-between gap-4 transition-colors"
              >
                <div className="flex items-center gap-3">
                  <SafeImage
                    src={prov.photoUrl}
                    alt={prov.fullName}
                    fallbackLabel={prov.fullName}
                    className="w-12 h-12 rounded-xl object-cover shrink-0 border border-slate-200"
                  />
                  <div className="min-w-0">
                    <h3 className="font-semibold text-sm text-slate-900 truncate">
                      {prov.fullName}
                    </h3>
                    <p className="text-xs text-slate-500 truncate">
                      {prov.city} · {prov.areas.slice(0, 2).join(', ')}
                    </p>
                    <div className="flex items-center gap-2 text-xs text-slate-600 mt-1 tabular-nums">
                      <span className="inline-flex items-center gap-1 text-teal-700 font-medium">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        Verified
                      </span>
                      <span className="inline-flex items-center gap-0.5 font-semibold text-slate-900">
                        <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                        {prov.ratingAvg.toFixed(1)}
                      </span>
                      <span>{prov.completedJobs} jobs</span>
                    </div>
                  </div>
                </div>
                <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                  <span className="text-xs text-slate-500 inline-flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-teal-700" />
                    {prov.isAvailable ? 'Available' : 'Scheduled'}
                  </span>
                  <button
                    type="button"
                    onClick={() => onViewProvider(prov)}
                    className="px-3.5 py-1.5 rounded-md border border-slate-300 bg-white hover:bg-slate-900 hover:text-white hover:border-slate-900 text-xs font-semibold text-slate-800 transition-colors cursor-pointer"
                  >
                    View Profile
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

const WORKFLOW_STEPS = [
  {
    step: '01',
    title: 'Inspect Workers',
    headline: 'Browse Verified Profiles',
    desc: 'Check CNIC-verified trades, experience, and reviews before you request a visit.',
    cta: 'Find Technicians',
  },
  {
    step: '02',
    title: 'Upload Video',
    headline: 'Share Job Details & Clip',
    desc: 'Upload a short video of the task with your address and WhatsApp number.',
    cta: 'Request Service',
  },
  {
    step: '03',
    title: 'WhatsApp Quote',
    headline: 'Confirm Rate on WhatsApp',
    desc: 'TrustMate reviews your clip and messages you a custom rate before anyone visits.',
    cta: 'Request Service',
  },
  {
    step: '04',
    title: 'Done & Pay',
    headline: 'Track Completion & Pay',
    desc: 'Worker logs Start and Done timestamps; settle via Cash or JazzCash.',
    cta: 'My Dashboard',
  },
] as const;

export function HowItWorksPage({
  onNavigate,
  onRequestService,
}: {
  onNavigate: (route: PageRoute) => void;
  onRequestService?: (catId?: string) => void;
}) {
  const [roleTab, setRoleTab] = useState<'customer' | 'provider'>('customer');
  const [activeStepIdx, setActiveStepIdx] = useState<number>(1);
  const activeStep = WORKFLOW_STEPS[activeStepIdx] || WORKFLOW_STEPS[0];

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <h1 className="font-display text-3xl font-bold text-slate-900">How It Works</h1>

        <div className="inline-flex p-1 rounded-xl bg-slate-200/70 border border-slate-200 shrink-0 self-start">
          <button
            type="button"
            onClick={() => setRoleTab('customer')}
            className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              roleTab === 'customer' ? 'bg-slate-900 text-white' : 'text-slate-700 hover:text-slate-900'
            }`}
          >
            Customer
          </button>
          <button
            type="button"
            onClick={() => setRoleTab('provider')}
            className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              roleTab === 'provider' ? 'bg-slate-900 text-white' : 'text-slate-700 hover:text-slate-900'
            }`}
          >
            Worker
          </button>
        </div>
      </div>

      <AnimatePresence mode="wait">
        {roleTab === 'customer' ? (
          <motion.div
            key="customer"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.14 }}
            className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4"
          >
            {[
              { num: '01', title: 'Inspect Workers', desc: 'Browse CNIC-verified profiles and ratings.' },
              { num: '02', title: 'Upload Work Video', desc: 'Share a short job clip with your address and WhatsApp.' },
              { num: '03', title: 'WhatsApp Quote', desc: 'Company reviews your video and sends a custom rate on WhatsApp.' },
              { num: '04', title: 'Approve & Assign', desc: 'Confirm the quote to unlock your assigned worker details.' },
              { num: '05', title: 'Track Completion', desc: 'Worker marks Start and Done with exact timestamps.' },
              { num: '06', title: 'Pay Cash or JazzCash', desc: 'Settle after completion and leave a rating.' },
            ].map((step) => (
              <div key={step.num} className="bg-white border border-slate-200 rounded-2xl p-5 space-y-1.5">
                <p className="font-mono text-xs font-bold text-teal-700">{step.num}</p>
                <h2 className="font-display font-bold text-base text-slate-900">{step.title}</h2>
                <p className="text-xs text-slate-600">{step.desc}</p>
              </div>
            ))}
          </motion.div>
        ) : (
          <motion.div
            key="provider"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.14 }}
            className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4"
          >
            {[
              { num: '01', title: 'Register & Upload CNIC', desc: 'Create your account with email, password, and CNIC photos.' },
              { num: '02', title: 'Admin Verification', desc: 'Admin reviews your CNIC copies and grants Verified status.' },
              { num: '03', title: 'Receive Dispatches', desc: 'View assigned jobs, address, and customer work video.' },
              { num: '04', title: 'Start & Tap Done', desc: 'Mark work started on arrival and Done on completion.' },
              { num: '05', title: 'Confirm Payment', desc: 'Confirm Cash or JazzCash payment inside your portal.' },
              { num: '06', title: 'Build Rating', desc: 'Grow your verified job history and customer reviews.' },
            ].map((step) => (
              <div key={step.num} className="bg-white border border-slate-200 rounded-2xl p-5 space-y-1.5">
                <p className="font-mono text-xs font-bold text-teal-700">{step.num}</p>
                <h2 className="font-display font-bold text-base text-slate-900">{step.title}</h2>
                <p className="text-xs text-slate-600">{step.desc}</p>
              </div>
            ))}
          </motion.div>
        )}
      </AnimatePresence>

      <section className="bg-slate-900 text-white rounded-2xl p-6 sm:p-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <h2 className="font-display text-2xl font-bold text-white">How It Works</h2>
          <button
            type="button"
            onClick={() => (onRequestService ? onRequestService() : onNavigate('search'))}
            className="px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 self-start cursor-pointer"
          >
            <MessageSquare className="w-3.5 h-3.5" />
            Request & Upload Video
          </button>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
          {WORKFLOW_STEPS.map((st, idx) => {
            const active = activeStepIdx === idx;
            return (
              <button
                key={st.step}
                type="button"
                onClick={() => setActiveStepIdx(idx)}
                className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
                  active
                    ? 'bg-teal-700 border-teal-500 text-white'
                    : 'bg-slate-800/70 border-slate-700 text-slate-300 hover:border-slate-500'
                }`}
              >
                <p className="font-mono text-xs font-semibold text-teal-300">{st.step}</p>
                <p className="text-sm font-semibold mt-1">{st.title}</p>
              </button>
            );
          })}
        </div>

        <AnimatePresence mode="wait">
          <motion.div
            key={activeStep.step}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.14 }}
            className="p-5 rounded-xl bg-slate-950/70 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          >
            <div>
              <h3 className="font-display text-lg font-bold text-white">{activeStep.headline}</h3>
              <p className="text-sm text-slate-300 mt-1">{activeStep.desc}</p>
            </div>
            <button
              type="button"
              onClick={() => {
                if (activeStepIdx === 0) onNavigate('search');
                else if (activeStepIdx === 3) onNavigate('customer-dashboard');
                else if (onRequestService) onRequestService();
                else onNavigate('search');
              }}
              className="px-4 py-2 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {activeStep.cta} <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </motion.div>
        </AnimatePresence>
      </section>

      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => (onRequestService ? onRequestService() : onNavigate('search'))}
          className="px-5 py-2.5 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
        >
          <Video className="w-4 h-4" />
          Upload Work Video
        </button>
        <button
          type="button"
          onClick={() => onNavigate('search')}
          className="px-5 py-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-sm font-semibold cursor-pointer"
        >
          Find Technicians
        </button>
      </div>
    </div>
  );
}

export function AboutUsPage({
  onNavigate,
  onRequestService,
}: {
  onNavigate: (route: PageRoute) => void;
  onRequestService?: (catId?: string) => void;
}) {
  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
      <div className="space-y-2">
        <h1 className="font-display text-3xl font-bold text-slate-900">
          About TrustMate
        </h1>
        <p className="text-sm text-slate-600 max-w-2xl">
          Managed home and commercial services across {SUPPORTED_CITIES.join(', ')}.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {[
          {
            title: 'CNIC Verification',
            body: 'Front and back CNIC copies reviewed by Admin before dispatch.',
          },
          {
            title: 'Video & WhatsApp Quotes',
            body: 'Custom rates shared on WhatsApp after inspecting your job clip.',
          },
          {
            title: 'Tracked Completion',
            body: 'Timestamped Start/Done logs with Cash or JazzCash settlement.',
          },
        ].map((card) => (
          <div key={card.title} className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
            <ShieldCheck className="w-5 h-5 text-teal-700" />
            <h2 className="font-semibold text-sm text-slate-900">{card.title}</h2>
            <p className="text-xs text-slate-600">{card.body}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => (onRequestService ? onRequestService() : onNavigate('search'))}
          className="px-5 py-2.5 rounded-lg bg-orange-600 text-white text-sm font-semibold hover:bg-orange-700 inline-flex items-center gap-2 cursor-pointer"
        >
          <MessageSquare className="w-4 h-4" />
          Request Service
        </button>
        <button
          type="button"
          onClick={() => onNavigate('contact')}
          className="px-5 py-2.5 rounded-lg bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 cursor-pointer"
        >
          Contact Support
        </button>
      </div>
    </div>
  );
}

export function ContactPage() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [city, setCity] = useState('Karachi');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2 || !email.includes('@') || message.trim().length < 10) {
      setError('Enter your name, valid email, and message (min 10 characters).');
      return;
    }
    setError('');
    setSubmitted(true);
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 grid grid-cols-1 md:grid-cols-12 gap-10">
      <div className="md:col-span-5 space-y-4">
        <h1 className="font-display text-3xl font-bold text-slate-900">Contact</h1>
        <p className="text-sm text-slate-600">Operations & support desk.</p>
        <div className="space-y-3 text-sm text-slate-700 pt-2">
          <p className="flex items-center gap-2.5">
            <Phone className="w-4 h-4 text-teal-700" />
            <span className="font-mono">+92 21 3580 1122</span>
          </p>
          <p className="flex items-center gap-2.5">
            <Mail className="w-4 h-4 text-teal-700" />
            <span>support@trustmate.pk</span>
          </p>
          <p className="flex items-center gap-2.5">
            <MapPin className="w-4 h-4 text-teal-700" />
            <span>DHA Phase 6, Karachi</span>
          </p>
        </div>
      </div>

      <div className="md:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 sm:p-8">
        {submitted ? (
          <div className="py-8 text-center space-y-3">
            <CheckCircle2 className="w-10 h-10 text-teal-700 mx-auto" />
            <h2 className="font-display text-xl font-bold text-slate-900">Message Sent</h2>
            <p className="text-sm text-slate-600">We will reply to {email} shortly.</p>
            <button
              type="button"
              onClick={() => {
                setSubmitted(false);
                setMessage('');
              }}
              className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
            >
              Send Another
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <h2 className="font-display text-lg font-bold text-slate-900">Send Inquiry</h2>
            {error && (
              <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
                {error}
              </p>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-teal-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Email</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-teal-600"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">City</label>
              <select
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-teal-600"
              >
                {SUPPORTED_CITIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Message</label>
              <textarea
                rows={4}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                required
                className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-teal-600"
                placeholder="Write your message..."
              />
            </div>
            <button
              type="submit"
              className="px-6 py-2.5 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold cursor-pointer"
            >
              Submit
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
