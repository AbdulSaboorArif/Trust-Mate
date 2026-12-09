import { useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Eye,
  EyeOff,
  FileImage,
  LogOut,
  Search,
  ShieldCheck,
  Upload,
  UserCheck,
  Wrench,
  X,
} from 'lucide-react';
import {
  ADMIN_EMAIL,
  CITY_AREAS,
  SUPPORTED_CITIES,
  WEEK_DAYS,
} from '../lib/constants';
import { useAuth } from '../context/AuthContext';
import { uploadCnicCopyImage } from '../lib/marketplaceService';
import { WORKER_DEMO_PASSCODE } from '../lib/seedData';
import { ProviderProfile, ServiceCategory } from '../lib/types';
import { PageRoute } from './TopNav';

type LoginPortalTab = 'customer' | 'provider' | 'admin';

export function LoginPage({
  providers = [],
  onRefreshCatalog,
  onNavigate,
}: {
  providers?: ProviderProfile[];
  onRefreshCatalog?: () => Promise<void>;
  onNavigate: (route: PageRoute) => void;
}) {
  const {
    firebaseUser,
    isAdmin,
    activeRole,
    impersonatedProvider,
    impersonatedCustomer,
    signInWithGoogle,
    signInWithEmailPasswordAccount,
    signOut,
    setActiveRole,
    authError,
  } = useAuth();

  const [selectedPortal, setSelectedPortal] = useState<LoginPortalTab>(
    impersonatedProvider
      ? 'provider'
      : impersonatedCustomer
        ? 'customer'
        : isAdmin
          ? 'admin'
          : activeRole === 'provider'
            ? 'provider'
            : 'customer'
  );
  const [busy, setBusy] = useState(false);
  const [copiedUid, setCopiedUid] = useState(false);

  const [custEmail, setCustEmail] = useState('');
  const [custPassword, setCustPassword] = useState('');
  const [showCustPassword, setShowCustPassword] = useState(false);
  const [custLoginError, setCustLoginError] = useState('');
  const [needsAdminGoogleForCust, setNeedsAdminGoogleForCust] = useState(false);
  const [needsGooglePopupForCust, setNeedsGooglePopupForCust] = useState(false);

  const [workerEmail, setWorkerEmail] = useState('');
  const [workerPassword, setWorkerPassword] = useState('');
  const [showWorkerPassword, setShowWorkerPassword] = useState(false);
  const [workerLoginError, setWorkerLoginError] = useState('');
  const [needsAdminGoogleForWorker, setNeedsAdminGoogleForWorker] = useState(false);
  const [needsGooglePopupForWorker, setNeedsGooglePopupForWorker] = useState(false);

  const [showDemoDir, setShowDemoDir] = useState(false);
  const [dirSearch, setDirSearch] = useState('');
  const [dirCategory, setDirCategory] = useState('All');

  const demoWorkers = useMemo(
    () => providers.filter((p) => Boolean(p.loginEmail)),
    [providers]
  );

  const tradeCategories = useMemo(
    () => ['All', ...Array.from(new Set(demoWorkers.map((w) => w.primaryCategory)))],
    [demoWorkers]
  );

  const filteredDemoWorkers = useMemo(() => {
    const q = dirSearch.trim().toLowerCase();
    return demoWorkers.filter((w) => {
      if (dirCategory !== 'All' && w.primaryCategory !== dirCategory) return false;
      if (!q) return true;
      return (
        w.fullName.toLowerCase().includes(q) ||
        w.primaryCategory.toLowerCase().includes(q) ||
        w.city.toLowerCase().includes(q) ||
        (w.loginEmail || '').toLowerCase().includes(q)
      );
    });
  }, [demoWorkers, dirCategory, dirSearch]);

  const handleGoogleSignIn = async (roleHint: LoginPortalTab, forceSelect?: boolean) => {
    setBusy(true);
    const acc = await signInWithGoogle(roleHint, forceSelect);
    if (acc && onRefreshCatalog) {
      await onRefreshCatalog().catch(() => {});
    }
    setBusy(false);
    if (acc) {
      if (acc.role === 'admin' || roleHint === 'admin') {
        if (acc.role === 'admin') {
          onNavigate('admin-dashboard');
        } else {
          setSelectedPortal('admin');
        }
      } else if (roleHint === 'provider' || acc.role === 'provider') {
        onNavigate('provider-dashboard');
      } else {
        onNavigate('customer-dashboard');
      }
    }
  };

  const handleCustomerCredentialSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCustLoginError('');
    setNeedsAdminGoogleForCust(false);
    setNeedsGooglePopupForCust(false);
    setBusy(true);
    const res = await signInWithEmailPasswordAccount({
      email: custEmail,
      password: custPassword,
      expectedRole: 'customer',
      providers,
    });
    if (res.ok && onRefreshCatalog) {
      await onRefreshCatalog().catch(() => {});
    }
    setBusy(false);
    if (res.ok) {
      onNavigate(
        res.role === 'provider'
          ? 'provider-dashboard'
          : res.role === 'admin'
            ? 'admin-dashboard'
            : 'customer-dashboard'
      );
    } else {
      setCustLoginError(res.error || 'Could not sign in with that email and password.');
      setNeedsAdminGoogleForCust(Boolean(res.needsAdminGoogle));
      setNeedsGooglePopupForCust(Boolean(res.needsGooglePopup));
    }
  };

  const handleWorkerCredentialSubmit = async (
    e?: React.FormEvent,
    overrideEmail?: string,
    overridePassword?: string
  ) => {
    e?.preventDefault();
    setWorkerLoginError('');
    setNeedsAdminGoogleForWorker(false);
    setNeedsGooglePopupForWorker(false);
    setBusy(true);
    const res = await signInWithEmailPasswordAccount({
      email: overrideEmail ?? workerEmail,
      password: overridePassword ?? workerPassword,
      expectedRole: 'provider',
      providers,
    });
    if (res.ok && onRefreshCatalog) {
      await onRefreshCatalog().catch(() => {});
    }
    setBusy(false);
    if (res.ok) {
      onNavigate(
        res.role === 'customer'
          ? 'customer-dashboard'
          : res.role === 'admin'
            ? 'admin-dashboard'
            : 'provider-dashboard'
      );
    } else {
      setWorkerLoginError(res.error || 'Could not sign in as worker.');
      setNeedsAdminGoogleForWorker(Boolean(res.needsAdminGoogle));
      setNeedsGooglePopupForWorker(Boolean(res.needsGooglePopup));
    }
  };

  const handleCopyUid = async () => {
    if (!firebaseUser?.uid) return;
    try {
      await navigator.clipboard.writeText(firebaseUser.uid);
      setCopiedUid(true);
      setTimeout(() => setCopiedUid(false), 2000);
    } catch {
      setCopiedUid(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-6">
      <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-900">Sign In</h1>
            {firebaseUser && (
              <p className="text-xs text-slate-500 mt-0.5 font-mono">{firebaseUser.email}</p>
            )}
          </div>
          {firebaseUser && (
            <div className="flex items-center gap-2">
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveRole('admin');
                    onNavigate('admin-dashboard');
                  }}
                  className="px-3.5 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold cursor-pointer"
                >
                  Admin Console
                </button>
              )}
              <button
                type="button"
                onClick={() => void signOut()}
                className="px-3.5 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </button>
            </div>
          )}
        </div>

        {authError && (
          <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
            {authError}
          </div>
        )}

        {/* Segmented Role Tabs */}
        <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-slate-100 border border-slate-200">
          {(
            [
              { id: 'customer', label: 'Customer', icon: UserCheck },
              { id: 'provider', label: 'Worker', icon: Wrench },
              { id: 'admin', label: 'Admin', icon: ShieldCheck },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = selectedPortal === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSelectedPortal(tab.id)}
                className={`py-2.5 px-3 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {selectedPortal === 'customer' && (
          <form onSubmit={handleCustomerCredentialSubmit} className="space-y-4">
            {custLoginError && (
              <div
                className={`p-3 rounded-lg border text-xs space-y-2 ${
                  needsGooglePopupForCust && !needsAdminGoogleForCust
                    ? 'bg-teal-50 border-teal-200 text-teal-900'
                    : 'bg-red-50 border-red-200 text-red-700'
                }`}
              >
                <p>{custLoginError}</p>
                {(needsAdminGoogleForCust || needsGooglePopupForCust) && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={async () => {
                      const acc = await signInWithGoogle(
                        needsAdminGoogleForCust ? 'admin' : 'customer',
                        true
                      );
                      if (acc && custEmail && custPassword) {
                        const res = await signInWithEmailPasswordAccount({
                          email: custEmail,
                          password: custPassword,
                          expectedRole: 'customer',
                          providers,
                        });
                        if (res.ok) {
                          if (onRefreshCatalog) await onRefreshCatalog().catch(() => {});
                          onNavigate(
                            res.role === 'provider'
                              ? 'provider-dashboard'
                              : res.role === 'admin'
                                ? 'admin-dashboard'
                                : 'customer-dashboard'
                          );
                          return;
                        }
                      }
                      if (acc) {
                        onNavigate(acc.role === 'admin' ? 'admin-dashboard' : 'customer-dashboard');
                      }
                    }}
                    className="px-3 py-1.5 rounded bg-slate-900 text-white text-[11px] font-semibold cursor-pointer"
                  >
                    {needsAdminGoogleForCust ? 'Switch to Admin Google Account' : 'Continue with Google'}
                  </button>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Email</label>
                <input
                  type="email"
                  required
                  value={custEmail}
                  onChange={(e) => setCustEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Password</label>
                <div className="relative">
                  <input
                    type={showCustPassword ? 'text' : 'password'}
                    required
                    value={custPassword}
                    onChange={(e) => setCustPassword(e.target.value)}
                    placeholder="Password"
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 pr-9 text-sm font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setShowCustPassword((prev) => !prev)}
                    aria-label="Toggle customer password visibility"
                    className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    {showCustPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <button
                type="submit"
                disabled={busy}
                className="flex-1 py-2.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer"
              >
                {busy ? 'Signing In...' : 'Sign In as Customer'}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleGoogleSignIn('customer', true)}
                className="px-4 py-2.5 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 text-xs font-semibold cursor-pointer"
              >
                Continue with Google
              </button>
            </div>

            <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
              <button
                type="button"
                onClick={() => onNavigate('register-customer')}
                className="font-semibold text-orange-600 hover:underline cursor-pointer"
              >
                New customer? Create account →
              </button>
              {firebaseUser && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveRole('customer');
                    onNavigate('customer-dashboard');
                  }}
                  className="font-semibold text-teal-700 hover:underline cursor-pointer"
                >
                  Open Customer Dashboard
                </button>
              )}
            </div>
          </form>
        )}

        {selectedPortal === 'provider' && (
          <form onSubmit={handleWorkerCredentialSubmit} className="space-y-4">
            {workerLoginError && (
              <div
                className={`p-3 rounded-lg border text-xs space-y-2 ${
                  needsGooglePopupForWorker && !needsAdminGoogleForWorker
                    ? 'bg-teal-50 border-teal-200 text-teal-900'
                    : 'bg-red-50 border-red-200 text-red-700'
                }`}
              >
                <p>{workerLoginError}</p>
                {(needsAdminGoogleForWorker || needsGooglePopupForWorker) && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={async () => {
                      const acc = await signInWithGoogle(
                        needsAdminGoogleForWorker ? 'admin' : 'provider',
                        true
                      );
                      if (acc && workerEmail && workerPassword) {
                        const res = await signInWithEmailPasswordAccount({
                          email: workerEmail,
                          password: workerPassword,
                          expectedRole: 'provider',
                          providers,
                        });
                        if (res.ok) {
                          if (onRefreshCatalog) await onRefreshCatalog().catch(() => {});
                          onNavigate(
                            res.role === 'customer'
                              ? 'customer-dashboard'
                              : res.role === 'admin'
                                ? 'admin-dashboard'
                                : 'provider-dashboard'
                          );
                          return;
                        }
                      }
                      if (acc) {
                        onNavigate(acc.role === 'admin' ? 'admin-dashboard' : 'provider-dashboard');
                      }
                    }}
                    className="px-3 py-1.5 rounded bg-slate-900 text-white text-[11px] font-semibold cursor-pointer"
                  >
                    {needsAdminGoogleForWorker ? 'Switch to Admin Google Account' : 'Continue with Google'}
                  </button>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Worker Email</label>
                <input
                  type="email"
                  required
                  value={workerEmail}
                  onChange={(e) => setWorkerEmail(e.target.value)}
                  placeholder="worker@example.com"
                  className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Password</label>
                <div className="relative">
                  <input
                    type={showWorkerPassword ? 'text' : 'password'}
                    required
                    value={workerPassword}
                    onChange={(e) => setWorkerPassword(e.target.value)}
                    placeholder={WORKER_DEMO_PASSCODE ? `Password (demo: ${WORKER_DEMO_PASSCODE})` : 'Password'}
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 pr-9 text-sm font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setShowWorkerPassword((prev) => !prev)}
                    aria-label="Toggle worker password visibility"
                    className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    {showWorkerPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <button
                type="submit"
                disabled={busy}
                className="flex-1 py-2.5 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold cursor-pointer"
              >
                {busy ? 'Opening Portal...' : 'Sign In as Worker'}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  if (firebaseUser) {
                    setActiveRole('provider');
                    onNavigate('provider-dashboard');
                  } else {
                    void handleGoogleSignIn('provider');
                  }
                }}
                className="px-4 py-2.5 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 text-xs font-semibold cursor-pointer"
              >
                {firebaseUser ? 'Open My Worker Profile' : 'Continue with Google'}
              </button>
            </div>

            <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
              <button
                type="button"
                onClick={() => onNavigate('register-provider')}
                className="font-semibold text-orange-600 hover:underline cursor-pointer"
              >
                New worker? Register with CNIC →
              </button>
              {demoWorkers.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowDemoDir((prev) => !prev)}
                  className="font-semibold text-slate-700 hover:text-teal-700 inline-flex items-center gap-1 cursor-pointer"
                >
                  {showDemoDir ? 'Hide Demo Accounts' : `Demo Accounts (${demoWorkers.length})`}
                  {showDemoDir ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                </button>
              )}
            </div>
          </form>
        )}

        {selectedPortal === 'admin' && (
          <div className="space-y-4">
            {firebaseUser ? (
              isAdmin ? (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-xs">
                    <p className="font-semibold text-slate-900">
                      {firebaseUser.displayName || firebaseUser.email}
                    </p>
                    <p className="text-slate-500 font-mono">{firebaseUser.email}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveRole('admin');
                      onNavigate('admin-dashboard');
                    }}
                    className="px-5 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
                  >
                    Open Admin Console
                  </button>
                </div>
              ) : (
                <div className="space-y-3 text-xs">
                  <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-900">
                    Sign in with <span className="font-mono font-semibold">{ADMIN_EMAIL || 'the configured admin email'}</span> to access Super Admin.
                  </div>
                  <div className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-slate-100 border border-slate-200">
                    <span className="font-mono text-[11px] text-slate-700 truncate">
                      UID: {firebaseUser.uid}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleCopyUid()}
                      className="px-2 py-1 rounded bg-white border border-slate-300 text-[11px] font-semibold text-slate-700 inline-flex items-center gap-1 shrink-0 cursor-pointer"
                    >
                      {copiedUid ? <Check className="w-3 h-3 text-teal-700" /> : <Copy className="w-3 h-3" />}
                      {copiedUid ? 'Copied' : 'Copy UID'}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleGoogleSignIn('admin', true)}
                    className="w-full py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
                  >
                    Switch Google Account
                  </button>
                </div>
              )
            ) : (
              <div className="space-y-2.5">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleGoogleSignIn('admin', true)}
                  className="w-full py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
                >
                  {busy ? 'Connecting...' : 'Sign In with Google (Admin)'}
                </button>
                {ADMIN_EMAIL && (
                  <p className="text-[11px] text-slate-500 text-center">
                    Owner account: <span className="font-mono">{ADMIN_EMAIL}</span>
                  </p>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Collapsible Demo Worker Directory */}
      {selectedPortal === 'provider' && showDemoDir && demoWorkers.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs font-semibold text-slate-700">
              {WORKER_DEMO_PASSCODE ? (
                <>
                  Demo Passcode: <span className="font-mono text-teal-700">{WORKER_DEMO_PASSCODE}</span>
                </>
              ) : (
                'Demo Worker Accounts'
              )}
            </p>
            <div className="flex flex-wrap gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2" />
                <input
                  type="text"
                  value={dirSearch}
                  onChange={(e) => setDirSearch(e.target.value)}
                  placeholder="Search..."
                  className="pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 text-xs w-44"
                />
              </div>
              <select
                value={dirCategory}
                onChange={(e) => setDirCategory(e.target.value)}
                className="border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs bg-white"
              >
                {tradeCategories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {filteredDemoWorkers.map((worker) => (
              <div
                key={worker.uid}
                className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900 truncate">
                    {worker.fullName} · <span className="text-teal-700">{worker.primaryCategory}</span>
                  </p>
                  <p className="font-mono text-[11px] text-slate-600 truncate">
                    {worker.loginEmail}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    const email = worker.loginEmail || '';
                    const code = worker.demoCode || WORKER_DEMO_PASSCODE;
                    setWorkerEmail(email);
                    setWorkerPassword(code);
                    void handleWorkerCredentialSubmit(undefined, email, code);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold shrink-0 cursor-pointer"
                >
                  Sign In
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function CustomerRegistrationPage({
  onComplete,
  onNavigateLogin,
}: {
  onComplete: () => void;
  onNavigateLogin?: () => void;
}) {
  const {
    firebaseUser,
    isAdmin,
    signInWithGoogle,
    registerCustomerWithEmailPassword,
  } = useAuth();
  const [fullName, setFullName] = useState(
    !isAdmin ? firebaseUser?.displayName || '' : ''
  );
  const [email, setEmail] = useState(!isAdmin ? firebaseUser?.email || '' : '');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [phone, setPhone] = useState('+92 300 ');
  const [city, setCity] = useState('Karachi');
  const [area, setArea] = useState('DHA');
  const [address, setAddress] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [needsGooglePopup, setNeedsGooglePopup] = useState(false);
  const [createdEmail, setCreatedEmail] = useState('');

  const areaList = CITY_AREAS[city] || ['Main City'];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNeedsGooglePopup(false);

    if (fullName.trim().length < 2) {
      setError('Enter your full name.');
      return;
    }
    if (!email.trim().includes('@')) {
      setError('Enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    if (phone.trim().length < 7) {
      setError('Enter a valid WhatsApp number.');
      return;
    }

    setSaving(true);
    const res = await registerCustomerWithEmailPassword({
      fullName: fullName.trim(),
      email: email.trim(),
      password,
      phone: phone.trim(),
      city,
      area,
      defaultAddress: address.trim(),
    });
    setSaving(false);

    if (!res.ok) {
      setError(res.error || 'Registration failed.');
      setNeedsGooglePopup(Boolean(res.needsGooglePopup));
      return;
    }
    setCreatedEmail(res.email || email.trim().toLowerCase());
  };

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6">
        <div className="flex items-center justify-between gap-3">
          <h1 className="font-display text-2xl font-bold text-slate-900">
            Customer Sign Up
          </h1>
          {onNavigateLogin && (
            <button
              type="button"
              onClick={onNavigateLogin}
              className="text-xs font-semibold text-teal-700 hover:underline cursor-pointer"
            >
              Sign In
            </button>
          )}
        </div>

        {createdEmail ? (
          <div className="py-6 text-center space-y-4">
            <CheckCircle2 className="w-10 h-10 text-teal-700 mx-auto" />
            <h2 className="font-display text-xl font-bold text-slate-900">Account Created</h2>
            <p className="text-xs font-mono text-slate-700">{createdEmail}</p>
            <button
              type="button"
              onClick={onComplete}
              className="px-6 py-2.5 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold cursor-pointer"
            >
              Open Dashboard
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {!firebaseUser && (
              <button
                type="button"
                onClick={async () => {
                  const acc = await signInWithGoogle('customer');
                  if (acc) setFullName(acc.fullName);
                }}
                className="w-full py-2 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-800 text-xs font-semibold cursor-pointer"
              >
                Or Continue with Google
              </button>
            )}

            {error && (
              <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-3 space-y-2">
                <p>{error}</p>
                {needsGooglePopup && !firebaseUser && (
                  <button
                    type="button"
                    onClick={async () => {
                      const acc = await signInWithGoogle('customer', true);
                      if (acc) {
                        setError('');
                        setNeedsGooglePopup(false);
                      }
                    }}
                    className="px-3 py-1.5 rounded bg-slate-900 text-white text-[11px] font-semibold cursor-pointer"
                  >
                    Connect Google Account & Retry
                  </button>
                )}
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Email *</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm font-mono"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Password (min 6) *
                </label>
                <div className="relative">
                  <input
                    type={showPass ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 pr-9 text-sm font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((prev) => !prev)}
                    aria-label="Toggle password"
                    className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Confirm Password *
                </label>
                <input
                  type={showPass ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  WhatsApp Number
                </label>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">City</label>
                <select
                  value={city}
                  onChange={(e) => {
                    const nextCity = e.target.value;
                    setCity(nextCity);
                    setArea(CITY_AREAS[nextCity]?.[0] || '');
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
                  {areaList.map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Address</label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="House #, Street, Block"
                className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full py-2.5 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold cursor-pointer"
            >
              {saving ? 'Creating Account...' : 'Create Customer Account'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

export function ProviderRegistrationPage({
  categories,
  onComplete,
  onRefreshCatalog,
  onNavigateLogin,
}: {
  categories: ServiceCategory[];
  onComplete: () => void;
  onRefreshCatalog: () => Promise<void>;
  onNavigateLogin?: () => void;
}) {
  const { firebaseUser, isAdmin, signInWithGoogle, registerProviderWithEmailPassword } = useAuth();
  const [loginEmail, setLoginEmail] = useState(!isAdmin ? firebaseUser?.email || '' : '');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPass, setShowPass] = useState(false);

  const [fullName, setFullName] = useState(!isAdmin ? firebaseUser?.displayName || '' : '');
  const [primaryCategoryId, setPrimaryCategoryId] = useState(categories[0]?.id || 'cat-plumbing');
  const [headline, setHeadline] = useState('');
  const [bio, setBio] = useState('');
  const [skillsText, setSkillsText] = useState('');
  const [experienceYears, setExperienceYears] = useState(3);
  const [city, setCity] = useState('Karachi');
  const [selectedAreas, setSelectedAreas] = useState<string[]>(['DHA', 'Clifton']);
  const [workingHours, setWorkingHours] = useState('09:00 AM - 07:00 PM');
  const [availableDays, setAvailableDays] = useState<string[]>([
    'Mon',
    'Tue',
    'Wed',
    'Thu',
    'Fri',
    'Sat',
  ]);
  const [cnicNumber, setCnicNumber] = useState('');
  const [cnicIssuanceYear, setCnicIssuanceYear] = useState('2020');
  const [cnicFrontImageUrl, setCnicFrontImageUrl] = useState('');
  const [cnicBackImageUrl, setCnicBackImageUrl] = useState('');
  const [uploadingFront, setUploadingFront] = useState(false);
  const [uploadingBack, setUploadingBack] = useState(false);
  const [residentialAddress, setResidentialAddress] = useState('');
  const [contactPhone, setContactPhone] = useState('+92 300 ');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [needsGooglePopup, setNeedsGooglePopup] = useState(false);
  const [submittedEmail, setSubmittedEmail] = useState('');

  const cityAreas = CITY_AREAS[city] || [];

  const toggleArea = (area: string) => {
    setSelectedAreas((prev) =>
      prev.includes(area) ? prev.filter((a) => a !== area) : [...prev, area].slice(0, 15)
    );
  };

  const toggleDay = (day: string) => {
    setAvailableDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
    );
  };

  const handleUploadCnic = async (side: 'front' | 'back', file: File | null) => {
    if (!file) return;
    setError('');
    if (side === 'front') setUploadingFront(true);
    else setUploadingBack(true);

    try {
      const { imageUrl } = await uploadCnicCopyImage(file);
      if (side === 'front') setCnicFrontImageUrl(imageUrl);
      else setCnicBackImageUrl(imageUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to upload CNIC copy.');
    } finally {
      if (side === 'front') setUploadingFront(false);
      else setUploadingBack(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNeedsGooglePopup(false);

    if (!loginEmail.trim().includes('@')) {
      setError('Enter a valid Worker Email.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    if (fullName.trim().length < 2) {
      setError('Enter your full name (min 2 characters).');
      return;
    }
    const cleanCnic = cnicNumber.trim();
    if (cleanCnic.length < 13 || cleanCnic.length > 20) {
      setError('Enter a valid 13-digit CNIC number (13–20 characters).');
      return;
    }
    if (cnicIssuanceYear.trim().length < 4 || cnicIssuanceYear.trim().length > 10) {
      setError('Enter a valid CNIC issuance year (e.g. 2020).');
      return;
    }
    if (!cnicFrontImageUrl) {
      setError('Upload CNIC Front Copy.');
      return;
    }
    if (contactPhone.trim().length < 7 || contactPhone.trim().length > 24) {
      setError('Enter a valid contact phone number.');
      return;
    }
    if (residentialAddress.trim().length < 5) {
      setError('Enter your complete residential address (min 5 characters).');
      return;
    }
    if (selectedAreas.length === 0) {
      setError('Select at least one service area.');
      return;
    }
    if (headline.trim().length < 4 || bio.trim().length < 10) {
      setError('Enter a headline and short bio (min 10 characters).');
      return;
    }

    setSaving(true);
    try {
      const cat = categories.find((c) => c.id === primaryCategoryId);
      const skills = skillsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 12);

      const res = await registerProviderWithEmailPassword({
        email: loginEmail.trim(),
        password,
        profile: {
          fullName: fullName.trim().slice(0, 100),
          photoUrl: !isAdmin ? (firebaseUser?.photoURL || '').slice(0, 500) : '',
          headline: headline.trim().slice(0, 140),
          bio: bio.trim().slice(0, 1200),
          primaryCategory: cat?.name || 'General Maintenance',
          categoryIds: [primaryCategoryId],
          skills: skills.length > 0 ? skills : [cat?.name || 'Home Repair'],
          experienceYears: Number(experienceYears) || 1,
          city,
          areas: selectedAreas,
          workingHours,
          availableDays:
            availableDays.length > 0 ? availableDays : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
          isAvailable: true,
          pricingType: 'fixed',
          startingPricePkr: 0,
          loginEmail: loginEmail.trim().toLowerCase(),
          phone: contactPhone.trim().slice(0, 24),
        },
        verification: {
          cnicNumber: cleanCnic.slice(0, 20),
          cnicIssuanceYear: cnicIssuanceYear.trim().slice(0, 10),
          cnicFrontImageUrl,
          cnicBackImageUrl,
          residentialAddress: residentialAddress.trim().slice(0, 300),
          contactPhone: contactPhone.trim().slice(0, 24),
        },
      });

      if (!res.ok) {
        setError(res.error || 'Failed to register worker.');
        setNeedsGooglePopup(Boolean(res.needsGooglePopup));
        return;
      }

      await onRefreshCatalog();
      setSubmittedEmail(res.email || loginEmail.trim().toLowerCase());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit application.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-900">
              Worker Registration
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Set login credentials, trade profile, and CNIC copy for verification.
            </p>
          </div>
          {onNavigateLogin && (
            <button
              type="button"
              onClick={onNavigateLogin}
              className="text-xs font-semibold text-teal-700 hover:underline shrink-0 cursor-pointer"
            >
              Sign In
            </button>
          )}
        </div>

        {submittedEmail ? (
          <div className="py-8 text-center space-y-4">
            <CheckCircle2 className="w-10 h-10 text-teal-700 mx-auto" />
            <h2 className="font-display text-xl font-bold text-slate-900">
              Request Sent to TrustMate Admin
            </h2>
            <p className="text-xs font-mono text-slate-700">{submittedEmail}</p>
            <p className="text-xs text-slate-600 max-w-md mx-auto">
              Your CNIC and trade profile are now in the Admin Verification Queue. Once Admin verifies your account, your profile will list in our public feed.
            </p>
            <button
              type="button"
              onClick={onComplete}
              className="px-6 py-2.5 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold cursor-pointer"
            >
              Open Worker Portal
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-6">
            {!firebaseUser && (
              <button
                type="button"
                onClick={async () => {
                  const acc = await signInWithGoogle('provider', true);
                  if (acc) {
                    if (!fullName) setFullName(acc.fullName);
                    setError('');
                    setNeedsGooglePopup(false);
                  }
                }}
                className="w-full py-2 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-800 text-xs font-semibold cursor-pointer"
              >
                Or Connect Google Account First
              </button>
            )}

            {error && (
              <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-3 space-y-2">
                <p>{error}</p>
                {needsGooglePopup && !firebaseUser && (
                  <button
                    type="button"
                    onClick={async () => {
                      const acc = await signInWithGoogle('provider', true);
                      if (acc) {
                        setError('');
                        setNeedsGooglePopup(false);
                      }
                    }}
                    className="px-3 py-1.5 rounded bg-slate-900 text-white text-[11px] font-semibold cursor-pointer"
                  >
                    Connect Google Account & Retry Submit
                  </button>
                )}
              </div>
            )}

            <div className="space-y-3">
              <h2 className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                1. Login Account
              </h2>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Worker Email *
                </label>
                <input
                  type="email"
                  required
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  placeholder="worker@example.com"
                  className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm font-mono"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Password (min 6) *
                  </label>
                  <div className="relative">
                    <input
                      type={showPass ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full border border-slate-200 rounded-lg px-3 py-2 pr-9 text-sm font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPass((prev) => !prev)}
                      aria-label="Toggle worker password"
                      className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Confirm Password *
                  </label>
                  <input
                    type={showPass ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm font-mono"
                  />
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-200 space-y-4">
              <h2 className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                2. Trade Details
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Trade</label>
                  <select
                    value={primaryCategoryId}
                    onChange={(e) => setPrimaryCategoryId(e.target.value)}
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Headline</label>
                  <input
                    type="text"
                    required
                    value={headline}
                    onChange={(e) => setHeadline(e.target.value)}
                    placeholder="e.g. Certified Inverter AC Technician"
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Years Exp</label>
                  <input
                    type="number"
                    min={0}
                    max={50}
                    required
                    value={experienceYears}
                    onChange={(e) => setExperienceYears(Number(e.target.value))}
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Bio</label>
                <textarea
                  rows={2}
                  required
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Tools, certifications, experience..."
                  className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Skills (comma-separated)
                </label>
                <input
                  type="text"
                  value={skillsText}
                  onChange={(e) => setSkillsText(e.target.value)}
                  placeholder="AC Servicing, Gas Refill, Wiring"
                  className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="pt-4 border-t border-slate-200 space-y-4">
              <h2 className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                3. Coverage & Hours
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">City</label>
                  <select
                    value={city}
                    onChange={(e) => {
                      const next = e.target.value;
                      setCity(next);
                      setSelectedAreas(CITY_AREAS[next]?.slice(0, 2) || []);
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
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Hours</label>
                  <input
                    type="text"
                    required
                    value={workingHours}
                    onChange={(e) => setWorkingHours(e.target.value)}
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Areas in {city}
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {cityAreas.map((area) => {
                    const active = selectedAreas.includes(area);
                    return (
                      <button
                        key={area}
                        type="button"
                        onClick={() => toggleArea(area)}
                        className={`px-2.5 py-1 rounded-md text-xs font-medium border cursor-pointer ${
                          active
                            ? 'bg-teal-700 text-white border-teal-700'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        {area}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Days</label>
                <div className="flex flex-wrap gap-1.5">
                  {WEEK_DAYS.map((day) => {
                    const active = availableDays.includes(day);
                    return (
                      <button
                        key={day}
                        type="button"
                        onClick={() => toggleDay(day)}
                        className={`px-2.5 py-1 rounded-md text-xs font-medium border cursor-pointer ${
                          active
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-700 border-slate-200'
                        }`}
                      >
                        {day}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-200 space-y-4">
              <h2 className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                4. CNIC Verification (Admin Only)
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    CNIC Number
                  </label>
                  <input
                    type="text"
                    required
                    value={cnicNumber}
                    onChange={(e) => setCnicNumber(e.target.value)}
                    placeholder="42101-1234567-1"
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Year</label>
                  <input
                    type="text"
                    required
                    value={cnicIssuanceYear}
                    onChange={(e) => setCnicIssuanceYear(e.target.value)}
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-3.5 rounded-xl border border-dashed border-slate-300 bg-slate-50 space-y-2">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-800">
                    <span className="flex items-center gap-1.5">
                      <FileImage className="w-4 h-4 text-teal-700" />
                      CNIC Front *
                    </span>
                    {cnicFrontImageUrl && (
                      <button
                        type="button"
                        onClick={() => setCnicFrontImageUrl('')}
                        className="text-slate-500 hover:text-red-600 cursor-pointer"
                        aria-label="Remove CNIC front image"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  {cnicFrontImageUrl ? (
                    <img
                      src={cnicFrontImageUrl}
                      alt="CNIC front copy preview"
                      className="w-full h-32 object-cover rounded-lg border border-slate-200 bg-white"
                    />
                  ) : (
                    <label className="flex flex-col items-center justify-center h-28 rounded-lg border border-slate-200 bg-white hover:border-teal-600 cursor-pointer px-3 text-center">
                      <Upload className="w-5 h-5 text-teal-700 mb-1" />
                      <span className="text-xs font-semibold text-slate-700">
                        {uploadingFront ? 'Uploading...' : 'Upload Front Photo'}
                      </span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        disabled={uploadingFront}
                        onChange={(e) => void handleUploadCnic('front', e.target.files?.[0] || null)}
                        className="hidden"
                      />
                    </label>
                  )}
                </div>

                <div className="p-3.5 rounded-xl border border-dashed border-slate-300 bg-slate-50 space-y-2">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-800">
                    <span className="flex items-center gap-1.5">
                      <FileImage className="w-4 h-4 text-teal-700" />
                      CNIC Back
                    </span>
                    {cnicBackImageUrl && (
                      <button
                        type="button"
                        onClick={() => setCnicBackImageUrl('')}
                        className="text-slate-500 hover:text-red-600 cursor-pointer"
                        aria-label="Remove CNIC back image"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  {cnicBackImageUrl ? (
                    <img
                      src={cnicBackImageUrl}
                      alt="CNIC back copy preview"
                      className="w-full h-32 object-cover rounded-lg border border-slate-200 bg-white"
                    />
                  ) : (
                    <label className="flex flex-col items-center justify-center h-28 rounded-lg border border-slate-200 bg-white hover:border-teal-600 cursor-pointer px-3 text-center">
                      <Upload className="w-5 h-5 text-slate-500 mb-1" />
                      <span className="text-xs font-semibold text-slate-700">
                        {uploadingBack ? 'Uploading...' : 'Upload Back Photo'}
                      </span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        disabled={uploadingBack}
                        onChange={(e) => void handleUploadCnic('back', e.target.files?.[0] || null)}
                        className="hidden"
                      />
                    </label>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Phone</label>
                  <input
                    type="tel"
                    required
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Address</label>
                  <input
                    type="text"
                    required
                    value={residentialAddress}
                    onChange={(e) => setResidentialAddress(e.target.value)}
                    placeholder="House / Street / Area"
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
                  />
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={saving || uploadingFront || uploadingBack}
              className="w-full py-2.5 rounded-lg bg-orange-600 hover:bg-orange-700 disabled:bg-slate-300 text-white text-sm font-semibold cursor-pointer"
            >
              {saving ? 'Submitting...' : 'Create Worker Account'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
