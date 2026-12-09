import { useState } from 'react';
import { Menu, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export type PageRoute =
  | 'home'
  | 'services'
  | 'service-details'
  | 'search'
  | 'provider-profile'
  | 'how-it-works'
  | 'careers'
  | 'about'
  | 'contact'
  | 'login'
  | 'register-customer'
  | 'register-provider'
  | 'customer-dashboard'
  | 'provider-dashboard'
  | 'admin-dashboard';

export function TopNav({
  currentRoute,
  onNavigate,
}: {
  currentRoute: PageRoute;
  onNavigate: (route: PageRoute) => void;
}) {
  const { firebaseUser, activeRole, isAdmin, impersonatedProvider, impersonatedCustomer } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const dashboardRoute: PageRoute =
    impersonatedProvider || activeRole === 'provider'
      ? 'provider-dashboard'
      : impersonatedCustomer
        ? 'customer-dashboard'
        : isAdmin && activeRole === 'admin'
          ? 'admin-dashboard'
          : 'customer-dashboard';

  const dashboardLabel = !firebaseUser
    ? 'Sign In'
    : impersonatedProvider
      ? `Worker: ${impersonatedProvider.fullName.split(' ')[0]}`
      : impersonatedCustomer
        ? `Customer: ${impersonatedCustomer.fullName.split(' ')[0]}`
        : isAdmin && activeRole === 'admin'
          ? 'Admin Console'
          : activeRole === 'provider'
            ? 'Worker Portal'
            : 'My Dashboard';

  const navItems: { label: string; route: PageRoute }[] = [
    { label: 'Services', route: 'services' },
    { label: 'Find Pros', route: 'search' },
    { label: 'How It Works', route: 'how-it-works' },
    { label: 'Careers', route: 'careers' },
    { label: 'About', route: 'about' },
    { label: 'Contact', route: 'contact' },
  ];

  const handleLink = (route: PageRoute) => {
    setMobileOpen(false);
    onNavigate(route);
  };

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        <button
          type="button"
          onClick={() => handleLink('home')}
          className="text-lg font-display font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 hover:text-teal-700 transition-colors cursor-pointer"
        >
          TrustMate
        </button>

        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
          {navItems.map((item) => {
            const active =
              currentRoute === item.route ||
              (item.route === 'services' && currentRoute === 'service-details') ||
              (item.route === 'search' && currentRoute === 'provider-profile');
            return (
              <button
                key={item.route}
                type="button"
                onClick={() => handleLink(item.route)}
                className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                  active
                    ? 'border-teal-600 text-slate-900 font-semibold'
                    : 'border-transparent hover:text-slate-900 hover:border-slate-300'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => handleLink(firebaseUser ? dashboardRoute : 'login')}
            className="hidden sm:inline-flex items-center justify-center px-4 py-2 rounded-lg text-sm font-semibold text-white bg-orange-600 hover:bg-orange-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {dashboardLabel}
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label="Toggle navigation menu"
            className="md:hidden p-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="md:hidden bg-white border-b border-slate-200 px-4 py-4 space-y-2">
          {navItems.map((item) => (
            <button
              key={item.route}
              type="button"
              onClick={() => handleLink(item.route)}
              className="block w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-100"
            >
              {item.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => handleLink(firebaseUser ? dashboardRoute : 'login')}
            className="block w-full text-center px-4 py-2.5 rounded-lg text-sm font-semibold text-white bg-orange-600 hover:bg-orange-700"
          >
            {firebaseUser ? dashboardLabel : 'Sign In / Register'}
          </button>
        </div>
      )}
    </header>
  );
}
