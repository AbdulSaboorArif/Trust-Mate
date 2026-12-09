import { useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Briefcase,
  Check,
  CheckCircle2,
  MapPin,
  Search,
  ShieldCheck,
  Users,
  Wrench,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { SUPPORTED_CITIES } from '../lib/constants';
import { ProviderProfile, ServiceCategory } from '../lib/types';
import { CategoryIcon } from './CategoryIcon';
import { PageRoute } from './TopNav';

interface OperationsRole {
  id: string;
  title: string;
  department: string;
  city: string;
  schedule: string;
  summary: string;
  responsibilities: string[];
  requirements: string[];
}

const OPERATIONS_ROLES: OperationsRole[] = [
  {
    id: 'role-dispatch',
    title: 'Dispatch Coordinator',
    department: 'City Operations',
    city: 'Karachi',
    schedule: 'Full-Time',
    summary:
      'Match incoming customer job videos with verified technicians and monitor Start/Done arrival logs.',
    responsibilities: [
      'Assign verified technicians based on city zone and trade availability.',
      'Coordinate job arrival windows with customers and workers.',
      'Escalate delayed visits and keep live queues clear.',
    ],
    requirements: [
      '1+ year in fleet, logistics, or home-service dispatch.',
      'Clear communication in Urdu and English.',
      'Comfort with real-time dashboards and phone coordination.',
    ],
  },
  {
    id: 'role-quote',
    title: 'WhatsApp Quote Specialist',
    department: 'Customer Desk',
    city: 'Lahore',
    schedule: 'Full-Time',
    summary:
      'Inspect short customer job videos and confirm fair, transparent repair estimates on WhatsApp.',
    responsibilities: [
      'Review uploaded job clips for scope, parts, and labor requirements.',
      'Send clear WhatsApp quotes and answer customer scope questions.',
      'Confirm approved estimates before technician dispatch.',
    ],
    requirements: [
      'Practical familiarity with residential plumbing, electrical, or AC work.',
      'Strong written customer-service skills on WhatsApp.',
      'Attention to scope accuracy and turnaround speed.',
    ],
  },
  {
    id: 'role-cnic',
    title: 'CNIC Verification Officer',
    department: 'Trust & Safety',
    city: 'Islamabad',
    schedule: 'Full-Time',
    summary:
      'Verify worker identity documents, trade credentials, and phone numbers prior to feed listing.',
    responsibilities: [
      'Audit front and back CNIC uploads for legibility and authenticity.',
      'Conduct quick verification calls with registering technicians.',
      'Approve or request resubmission of incomplete worker profiles.',
    ],
    requirements: [
      'Experience in KYC, onboarding, or document compliance.',
      'High accuracy reviewing identity records.',
      'Organized recordkeeping and audit discipline.',
    ],
  },
  {
    id: 'role-quality',
    title: 'Field Quality Lead',
    department: 'Technician Success',
    city: 'Rawalpindi',
    schedule: 'Full-Time',
    summary:
      'Support newly verified workers, review job feedback, and uphold safety and workmanship standards.',
    responsibilities: [
      'Onboard newly approved tradespeople onto portal workflows.',
      'Follow up on completed work reviews and tool readiness.',
      'Coach workers on punctual Start/Done and cash confirmation logs.',
    ],
    requirements: [
      '2+ years managing field technicians or contractor teams.',
      'Strong interpersonal and coaching skills.',
      'Willingness to support multi-trade teams across city zones.',
    ],
  },
];

const AVAILABILITY_OPTIONS = [
  { id: 'part', label: 'Part-Time', detail: '10–15 hrs / week' },
  { id: 'standard', label: 'Standard', detail: '25–35 hrs / week' },
  { id: 'full', label: 'Full-Time', detail: '40+ hrs / week' },
] as const;

const READINESS_ITEMS = [
  { id: 'cnic', label: 'Valid CNIC (Front & Back photos for verification)' },
  { id: 'tools', label: 'Own trade tools for your primary skill' },
  { id: 'whatsapp', label: 'Active smartphone with WhatsApp for dispatch' },
] as const;

const HIRING_STEPS = [
  {
    num: '01',
    title: 'Submit Profile',
    detail: 'Choose your trade or operations role and submit your contact and city details.',
  },
  {
    num: '02',
    title: 'Verification Call',
    detail: 'TrustMate checks CNIC copies for workers or schedules a short desk screen for staff.',
  },
  {
    num: '03',
    title: 'Start Working',
    detail: 'Receive verified status and start accepting dispatched jobs or supporting city teams.',
  },
] as const;

export function CareersPage({
  categories,
  providers,
  onNavigate,
}: {
  categories: ServiceCategory[];
  providers: ProviderProfile[];
  onNavigate: (route: PageRoute) => void;
}) {
  const explorerRef = useRef<HTMLDivElement | null>(null);

  const activeCategories = useMemo(
    () => categories.filter((c) => c.isActive),
    [categories]
  );

  const [track, setTrack] = useState<'technicians' | 'operations'>('technicians');
  const [cityFilter, setCityFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Technician explorer interactive state
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>(
    activeCategories[0]?.id || ''
  );
  const [selectedSchedule, setSelectedSchedule] = useState<string>('full');
  const [readinessChecked, setReadinessChecked] = useState<Record<string, boolean>>({
    cnic: true,
    tools: true,
    whatsapp: true,
  });

  // Operations role explorer & interactive application state
  const [selectedRoleId, setSelectedRoleId] = useState<string>(OPERATIONS_ROLES[0].id);
  const [showApplyForm, setShowApplyForm] = useState(false);
  const [applicantName, setApplicantName] = useState('');
  const [applicantEmail, setApplicantEmail] = useState('');
  const [applicantPhone, setApplicantPhone] = useState('');
  const [applicantCity, setApplicantCity] = useState<string>('Karachi');
  const [applicantExperience, setApplicantExperience] = useState('2');
  const [applicantNote, setApplicantNote] = useState('');
  const [formError, setFormError] = useState('');
  const [submittedApplication, setSubmittedApplication] = useState<{
    refId: string;
    roleTitle: string;
    name: string;
    city: string;
  } | null>(null);

  // Recruitment flow stepper
  const [activeHiringStep, setActiveHiringStep] = useState(0);

  const filteredTrades = useMemo(() => {
    const kw = searchQuery.trim().toLowerCase();
    return activeCategories.filter((cat) => {
      if (
        kw &&
        !cat.name.toLowerCase().includes(kw) &&
        !cat.description.toLowerCase().includes(kw)
      ) {
        return false;
      }
      return true;
    });
  }, [activeCategories, searchQuery]);

  const selectedTrade = useMemo(() => {
    return (
      filteredTrades.find((c) => c.id === selectedCategoryId) ||
      filteredTrades[0] ||
      activeCategories[0]
    );
  }, [filteredTrades, selectedCategoryId, activeCategories]);

  const selectedTradeVerifiedCount = useMemo(() => {
    if (!selectedTrade) return 0;
    return providers.filter(
      (p) =>
        p.verificationStatus === 'Verified' &&
        (cityFilter === 'ALL' || p.city === cityFilter) &&
        (p.categoryIds.includes(selectedTrade.id) || p.primaryCategory === selectedTrade.name)
    ).length;
  }, [providers, selectedTrade, cityFilter]);

  const filteredOperationsRoles = useMemo(() => {
    const kw = searchQuery.trim().toLowerCase();
    return OPERATIONS_ROLES.filter((role) => {
      if (cityFilter !== 'ALL' && role.city !== cityFilter) return false;
      if (
        kw &&
        !role.title.toLowerCase().includes(kw) &&
        !role.department.toLowerCase().includes(kw) &&
        !role.summary.toLowerCase().includes(kw)
      ) {
        return false;
      }
      return true;
    });
  }, [cityFilter, searchQuery]);

  const selectedRole = useMemo(() => {
    return (
      filteredOperationsRoles.find((r) => r.id === selectedRoleId) ||
      filteredOperationsRoles[0] ||
      null
    );
  }, [filteredOperationsRoles, selectedRoleId]);

  const readinessCount = useMemo(
    () => READINESS_ITEMS.filter((item) => readinessChecked[item.id]).length,
    [readinessChecked]
  );

  const toggleReadiness = (id: string) => {
    setReadinessChecked((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleOperationSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRole) return;

    if (
      applicantName.trim().length < 2 ||
      !applicantEmail.includes('@') ||
      applicantPhone.trim().length < 7
    ) {
      setFormError('Enter your full name, a valid email address, and your WhatsApp/phone number.');
      return;
    }

    setFormError('');
    const refId = `TM-${Math.floor(100000 + Math.random() * 900000)}`;
    setSubmittedApplication({
      refId,
      roleTitle: selectedRole.title,
      name: applicantName.trim(),
      city: applicantCity,
    });
    setShowApplyForm(false);
    setApplicantNote('');
  };

  const scrollToExplorer = (targetTrack: 'technicians' | 'operations') => {
    setTrack(targetTrack);
    explorerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-10">
      {/* Moved Worker Registration / Career Banner from Home Page */}
      <section className="bg-teal-900 text-white rounded-2xl p-8 sm:p-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <p className="text-xs font-semibold text-teal-200">
            TrustMate Careers · {SUPPORTED_CITIES.join(' · ')}
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-white text-balance">
            Join TrustMate as a Technician
          </h1>
          <p className="text-sm sm:text-base text-teal-100">
            Verify your CNIC once and receive dispatched jobs in your city, or apply for open operations roles.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('register-provider')}
            className="px-6 py-3 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Register as Worker
          </button>
          <button
            type="button"
            onClick={() => scrollToExplorer('operations')}
            className="px-5 py-3 rounded-lg border border-teal-700 bg-teal-950/60 hover:bg-teal-950 text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Explore Staff Roles
          </button>
        </div>
      </section>

      {/* Interactive Role & Trade Explorer */}
      <section ref={explorerRef} className="space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-slate-900">
              Open Trades & Team Roles
            </h2>
            <p className="text-sm text-slate-600 mt-0.5">
              Select a trade or staff role below to review requirements and start your application.
            </p>
          </div>

          <div className="inline-flex p-1 rounded-xl bg-slate-200/70 border border-slate-200 self-start">
            <button
              type="button"
              onClick={() => {
                setTrack('technicians');
                setSubmittedApplication(null);
              }}
              className={`px-4 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                track === 'technicians'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              <Wrench className="w-3.5 h-3.5" />
              Field Technicians ({activeCategories.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setTrack('operations');
                setSubmittedApplication(null);
              }}
              className={`px-4 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                track === 'operations'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              <Briefcase className="w-3.5 h-3.5" />
              Operations Team ({OPERATIONS_ROLES.length})
            </button>
          </div>
        </div>

        {/* City Filter & Search Bar */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {['ALL', ...SUPPORTED_CITIES].map((city) => {
              const active = cityFilter === city;
              return (
                <button
                  key={city}
                  type="button"
                  onClick={() => setCityFilter(city)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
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

          <div className="flex items-center gap-2 border border-slate-200 bg-white rounded-xl px-3.5 py-2 w-full lg:w-72">
            <Search className="w-4 h-4 text-slate-400 shrink-0" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                track === 'technicians' ? 'Search technician trade...' : 'Search operations role...'
              }
              className="w-full text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none bg-transparent"
            />
          </div>
        </div>

        {/* Interactive Split Panel */}
        <AnimatePresence mode="wait">
          {track === 'technicians' ? (
            <motion.div
              key="technicians-panel"
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.14 }}
              className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
            >
              {/* Left Trade Selector List */}
              <div className="lg:col-span-5 space-y-2.5">
                {filteredTrades.length === 0 ? (
                  <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-3">
                    <p className="text-sm text-slate-600">No trade matched "{searchQuery}".</p>
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        setCityFilter('ALL');
                      }}
                      className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold cursor-pointer"
                    >
                      Reset Filters
                    </button>
                  </div>
                ) : (
                  filteredTrades.map((cat) => {
                    const isSelected = selectedTrade?.id === cat.id;
                    const verifiedInTrade = providers.filter(
                      (p) =>
                        p.verificationStatus === 'Verified' &&
                        (cityFilter === 'ALL' || p.city === cityFilter) &&
                        (p.categoryIds.includes(cat.id) || p.primaryCategory === cat.name)
                    ).length;

                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setSelectedCategoryId(cat.id)}
                        className={`w-full text-left p-4 rounded-xl border transition-colors flex items-center justify-between gap-4 cursor-pointer ${
                          isSelected
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-900 border-slate-200 hover:border-teal-600'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${
                              isSelected ? 'bg-teal-700 text-white' : 'bg-slate-100 text-teal-700'
                            }`}
                          >
                            <CategoryIcon name={cat.iconName} className="w-5 h-5" />
                          </div>
                          <div className="min-w-0">
                            <p className="font-display font-bold text-sm truncate">{cat.name}</p>
                            <p
                              className={`text-xs truncate ${
                                isSelected ? 'text-slate-300' : 'text-slate-500'
                              }`}
                            >
                              {cityFilter === 'ALL' ? 'All 4 Cities' : cityFilter} ·{' '}
                              <span className="font-mono tabular-nums">{verifiedInTrade}</span>{' '}
                              active pros
                            </p>
                          </div>
                        </div>
                        <ArrowRight
                          className={`w-4 h-4 shrink-0 ${
                            isSelected ? 'text-teal-300' : 'text-slate-400'
                          }`}
                        />
                      </button>
                    );
                  })
                )}
              </div>

              {/* Right Interactive Onboarding & Readiness Workspace */}
              <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6">
                {selectedTrade && (
                  <>
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-slate-100">
                      <div className="space-y-1">
                        <p className="text-xs font-semibold text-teal-700">
                          Field Technician Track · {cityFilter === 'ALL' ? 'Nationwide' : cityFilter}
                        </p>
                        <h3 className="font-display text-2xl font-bold text-slate-900">
                          {selectedTrade.name} Specialist
                        </h3>
                        <p className="text-sm text-slate-600">{selectedTrade.description}</p>
                      </div>
                      <div className="text-left sm:text-right shrink-0">
                        <p className="font-mono text-xl font-bold text-slate-900 tabular-nums">
                          {selectedTradeVerifiedCount}
                        </p>
                        <p className="text-xs text-slate-500">
                          Verified in {cityFilter === 'ALL' ? 'network' : cityFilter}
                        </p>
                      </div>
                    </div>

                    {/* Interactive Schedule Preference */}
                    <div className="space-y-2.5">
                      <p className="text-xs font-semibold text-slate-700">
                        1. Select Preferred Dispatch Schedule
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        {AVAILABILITY_OPTIONS.map((opt) => {
                          const active = selectedSchedule === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => setSelectedSchedule(opt.id)}
                              className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                                active
                                  ? 'bg-teal-900 text-white border-teal-900'
                                  : 'bg-slate-50 text-slate-800 border-slate-200 hover:border-teal-600'
                              }`}
                            >
                              <p className="text-xs font-bold">{opt.label}</p>
                              <p
                                className={`text-xs mt-0.5 font-mono tabular-nums ${
                                  active ? 'text-teal-200' : 'text-slate-500'
                                }`}
                              >
                                {opt.detail}
                              </p>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Interactive CNIC & Tool Readiness Check */}
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between">
                        <p className="text-xs font-semibold text-slate-700">
                          2. Verify Worker Readiness Requirements
                        </p>
                        <span className="font-mono text-xs font-semibold text-teal-700 tabular-nums">
                          {readinessCount}/{READINESS_ITEMS.length} Ready
                        </span>
                      </div>

                      <div className="space-y-2">
                        {READINESS_ITEMS.map((item) => {
                          const checked = Boolean(readinessChecked[item.id]);
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => toggleReadiness(item.id)}
                              className={`w-full p-3.5 rounded-xl border text-left flex items-center gap-3 transition-colors cursor-pointer ${
                                checked
                                  ? 'bg-teal-50/60 border-teal-600 text-slate-900'
                                  : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                              }`}
                            >
                              <span
                                className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 border ${
                                  checked
                                    ? 'bg-teal-700 border-teal-700 text-white'
                                    : 'bg-white border-slate-300'
                                }`}
                              >
                                {checked && <Check className="w-3.5 h-3.5" />}
                              </span>
                              <span className="text-xs font-medium">{item.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                      <p className="text-xs text-slate-500 flex items-center gap-1.5">
                        <ShieldCheck className="w-4 h-4 text-teal-700 shrink-0" />
                        {readinessCount === READINESS_ITEMS.length
                          ? 'Ready to register and submit CNIC for Admin approval.'
                          : 'Check all items above before submitting your worker profile.'}
                      </p>

                      <button
                        type="button"
                        onClick={() => onNavigate('register-provider')}
                        className="px-5 py-2.5 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Apply as {selectedTrade.name} <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>
                  </>
                )}
              </div>
            </motion.div>
          ) : (
            <motion.div
              key="operations-panel"
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.14 }}
              className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
            >
              {/* Left Operations Roles List */}
              <div className="lg:col-span-5 space-y-2.5">
                {filteredOperationsRoles.length === 0 ? (
                  <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-3">
                    <p className="text-sm text-slate-600">
                      No staff openings match your city or search filter.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setCityFilter('ALL');
                        setSearchQuery('');
                      }}
                      className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold cursor-pointer"
                    >
                      Show All Openings
                    </button>
                  </div>
                ) : (
                  filteredOperationsRoles.map((role) => {
                    const isSelected = selectedRole?.id === role.id;
                    return (
                      <button
                        key={role.id}
                        type="button"
                        onClick={() => {
                          setSelectedRoleId(role.id);
                          setApplicantCity(role.city);
                          setSubmittedApplication(null);
                        }}
                        className={`w-full text-left p-4 rounded-xl border transition-colors flex items-center justify-between gap-4 cursor-pointer ${
                          isSelected
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-900 border-slate-200 hover:border-teal-600'
                        }`}
                      >
                        <div className="min-w-0 space-y-1">
                          <p className="font-display font-bold text-sm truncate">{role.title}</p>
                          <p
                            className={`text-xs truncate ${
                              isSelected ? 'text-slate-300' : 'text-slate-500'
                            }`}
                          >
                            {role.department} · {role.city} · {role.schedule}
                          </p>
                        </div>
                        <ArrowRight
                          className={`w-4 h-4 shrink-0 ${
                            isSelected ? 'text-teal-300' : 'text-slate-400'
                          }`}
                        />
                      </button>
                    );
                  })
                )}
              </div>

              {/* Right Interactive Operations Role Detail & Application Form */}
              <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6">
                {submittedApplication ? (
                  <div className="py-8 text-center space-y-4">
                    <CheckCircle2 className="w-11 h-11 text-teal-700 mx-auto" />
                    <div className="space-y-1">
                      <p className="font-mono text-xs font-semibold text-teal-700">
                        Reference {submittedApplication.refId}
                      </p>
                      <h3 className="font-display text-2xl font-bold text-slate-900">
                        Application Recorded
                      </h3>
                      <p className="text-sm text-slate-600 max-w-md mx-auto">
                        Thank you, {submittedApplication.name}. Your application for{' '}
                        <span className="font-semibold text-slate-900">
                          {submittedApplication.roleTitle}
                        </span>{' '}
                        ({submittedApplication.city}) has been queued for our hiring desk.
                      </p>
                    </div>
                    <div className="flex justify-center gap-3 pt-2">
                      <button
                        type="button"
                        onClick={() => setSubmittedApplication(null)}
                        className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 cursor-pointer"
                      >
                        Back to Role Details
                      </button>
                    </div>
                  </div>
                ) : selectedRole ? (
                  <>
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-slate-100">
                      <div className="space-y-1">
                        <p className="text-xs font-semibold text-teal-700">
                          {selectedRole.department} · {selectedRole.city} · {selectedRole.schedule}
                        </p>
                        <h3 className="font-display text-2xl font-bold text-slate-900">
                          {selectedRole.title}
                        </h3>
                        <p className="text-sm text-slate-600">{selectedRole.summary}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowApplyForm((prev) => !prev)}
                        className="px-4 py-2 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {showApplyForm ? 'View Role Brief' : 'Apply Now'}
                      </button>
                    </div>

                    {showApplyForm ? (
                      <form onSubmit={handleOperationSubmit} className="space-y-4">
                        {formError && (
                          <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
                            {formError}
                          </p>
                        )}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                              Full Name
                            </label>
                            <input
                              type="text"
                              value={applicantName}
                              onChange={(e) => setApplicantName(e.target.value)}
                              required
                              placeholder="Enter full name"
                              className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-teal-600"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                              Email Address
                            </label>
                            <input
                              type="email"
                              value={applicantEmail}
                              onChange={(e) => setApplicantEmail(e.target.value)}
                              required
                              placeholder="name@example.com"
                              className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-teal-600"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                          <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                              WhatsApp Number
                            </label>
                            <input
                              type="tel"
                              value={applicantPhone}
                              onChange={(e) => setApplicantPhone(e.target.value)}
                              required
                              placeholder="0300 0000000"
                              className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-teal-600"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                              City
                            </label>
                            <select
                              value={applicantCity}
                              onChange={(e) => setApplicantCity(e.target.value)}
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
                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                              Experience (Years)
                            </label>
                            <input
                              type="number"
                              min={0}
                              max={40}
                              value={applicantExperience}
                              onChange={(e) => setApplicantExperience(e.target.value)}
                              className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm font-mono tabular-nums focus:outline-none focus:border-teal-600"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Relevant Background
                          </label>
                          <textarea
                            rows={3}
                            value={applicantNote}
                            onChange={(e) => setApplicantNote(e.target.value)}
                            placeholder="Share previous dispatch, customer desk, or verification experience..."
                            className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-teal-600"
                          />
                        </div>

                        <div className="flex items-center justify-end gap-2.5 pt-2">
                          <button
                            type="button"
                            onClick={() => setShowApplyForm(false)}
                            className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50 cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            className="px-5 py-2.5 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold cursor-pointer"
                          >
                            Submit Application
                          </button>
                        </div>
                      </form>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div className="space-y-2.5">
                          <h4 className="text-xs font-bold text-slate-900">Responsibilities</h4>
                          <ul className="space-y-2 text-xs text-slate-600">
                            {selectedRole.responsibilities.map((item) => (
                              <li key={item} className="flex items-start gap-2">
                                <CheckCircle2 className="w-3.5 h-3.5 text-teal-700 shrink-0 mt-0.5" />
                                <span>{item}</span>
                              </li>
                            ))}
                          </ul>
                        </div>

                        <div className="space-y-2.5">
                          <h4 className="text-xs font-bold text-slate-900">Requirements</h4>
                          <ul className="space-y-2 text-xs text-slate-600">
                            {selectedRole.requirements.map((item) => (
                              <li key={item} className="flex items-start gap-2">
                                <Users className="w-3.5 h-3.5 text-teal-700 shrink-0 mt-0.5" />
                                <span>{item}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      </div>
                    )}
                  </>
                ) : (
                  <p className="text-sm text-slate-600 py-8 text-center">
                    Select an open role on the left to view details.
                  </p>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </section>

      {/* Interactive Onboarding Stepper */}
      <section className="bg-slate-900 text-white rounded-2xl p-6 sm:p-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-bold text-white">Hiring & Onboarding</h2>
            <p className="text-xs text-slate-300 mt-1">
              Click a stage below to inspect how TrustMate verifies and onboards new team members.
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs text-teal-300">
            <MapPin className="w-4 h-4 shrink-0" />
            <span>{SUPPORTED_CITIES.join(' · ')}</span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {HIRING_STEPS.map((step, idx) => {
            const active = activeHiringStep === idx;
            return (
              <button
                key={step.num}
                type="button"
                onClick={() => setActiveHiringStep(idx)}
                className={`p-4 rounded-xl border text-left transition-colors cursor-pointer ${
                  active
                    ? 'bg-teal-700 border-teal-500 text-white'
                    : 'bg-slate-800/70 border-slate-700 text-slate-300 hover:border-slate-500'
                }`}
              >
                <p className="font-mono text-xs font-bold text-teal-300">{step.num}</p>
                <p className="font-display font-bold text-sm mt-1">{step.title}</p>
                <p className={`text-xs mt-1 ${active ? 'text-teal-50' : 'text-slate-400'}`}>
                  {step.detail}
                </p>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
