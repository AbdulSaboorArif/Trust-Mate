import { PageRoute } from './TopNav';

export function Footer({ onNavigate }: { onNavigate: (route: PageRoute) => void }) {
  return (
    <footer className="bg-slate-900 text-slate-300 border-t border-slate-800">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 grid grid-cols-1 md:grid-cols-4 gap-8">
        <div className="space-y-2.5">
          <p className="font-display text-lg font-bold text-white">TrustMate</p>
          <p className="text-sm text-slate-400">
            CNIC-verified home technicians across Pakistan.
          </p>
        </div>

        <div>
          <h3 className="text-sm font-semibold text-white mb-3">Services</h3>
          <ul className="space-y-2 text-sm text-slate-400">
            <li>
              <button type="button" onClick={() => onNavigate('services')} className="hover:text-white transition-colors cursor-pointer">
                All Services
              </button>
            </li>
            <li>
              <button type="button" onClick={() => onNavigate('search')} className="hover:text-white transition-colors cursor-pointer">
                Find Technicians
              </button>
            </li>
            <li>
              <button type="button" onClick={() => onNavigate('how-it-works')} className="hover:text-white transition-colors cursor-pointer">
                How It Works
              </button>
            </li>
            <li>
              <button type="button" onClick={() => onNavigate('about')} className="hover:text-white transition-colors cursor-pointer">
                About
              </button>
            </li>
          </ul>
        </div>

        <div>
          <h3 className="text-sm font-semibold text-white mb-3">Portals</h3>
          <ul className="space-y-2 text-sm text-slate-400">
            <li>
              <button type="button" onClick={() => onNavigate('login')} className="hover:text-white transition-colors cursor-pointer">
                Sign In
              </button>
            </li>
            <li>
              <button type="button" onClick={() => onNavigate('register-provider')} className="hover:text-white transition-colors cursor-pointer">
                Join as Worker
              </button>
            </li>
            <li>
              <button type="button" onClick={() => onNavigate('register-customer')} className="hover:text-white transition-colors cursor-pointer">
                Customer Sign Up
              </button>
            </li>
            <li>
              <button type="button" onClick={() => onNavigate('careers')} className="hover:text-white transition-colors cursor-pointer">
                Careers
              </button>
            </li>
            <li>
              <button type="button" onClick={() => onNavigate('contact')} className="hover:text-white transition-colors cursor-pointer">
                Contact
              </button>
            </li>
          </ul>
        </div>

        <div className="space-y-1.5 text-sm text-slate-400">
          <h3 className="text-sm font-semibold text-white mb-3">Contact</h3>
          <p className="text-xs text-slate-400">Karachi · Lahore · Islamabad · Rawalpindi</p>
          <p className="font-mono text-xs text-slate-300 pt-1">support@trustmate.pk</p>
          <p className="font-mono text-xs text-slate-300">+92 21 3580 1122</p>
        </div>
      </div>

      <div className="border-t border-slate-800 py-4 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
        <span>© {new Date().getFullYear()} TrustMate</span>
        <span>Cash · JazzCash · Easypaisa · Bank Transfer</span>
      </div>
    </footer>
  );
}
