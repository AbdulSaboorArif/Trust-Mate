import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { TopNav, PageRoute } from './components/TopNav';
import { Footer } from './components/Footer';
import { HomePage } from './components/HomePage';
import { ProviderSearchPage, SearchFiltersState } from './components/ProviderSearchPage';
import { ProviderProfilePage } from './components/ProviderProfilePage';
import {
  AboutUsPage,
  ContactPage,
  HowItWorksPage,
  ServiceDetailsPage,
  ServicesCatalogPage,
} from './components/InfoPages';
import { CareersPage } from './components/CareersPage';
import {
  CustomerRegistrationPage,
  LoginPage,
  ProviderRegistrationPage,
} from './components/AuthViews';
import { CustomerDashboard } from './components/CustomerDashboard';
import { ProviderDashboard } from './components/ProviderDashboard';
import { AdminDashboard } from './components/AdminDashboard';
import { BookingModal } from './components/BookingModal';
import {
  fetchMarketplaceCatalog,
  seedMarketplaceCatalog,
} from './lib/marketplaceService';
import {
  ProviderProfile,
  ProviderServiceItem,
  ReviewRecord,
  ServiceCategory,
} from './lib/types';

const DEFAULT_FILTERS: SearchFiltersState = {
  keyword: '',
  city: '',
  area: '',
  categoryId: '',
  minRating: 0,
  onlyAvailable: false,
  onlyVerified: false,
  sortBy: 'rating',
};

function MarketplaceApp() {
  const { firebaseUser, isAdmin, platformSettings, refreshPlatformSettings } = useAuth();

  const [route, setRoute] = useState<PageRoute>('home');
  const [profileReturnRoute, setProfileReturnRoute] = useState<PageRoute>('search');
  const [categories, setCategories] = useState<ServiceCategory[]>([]);
  const [providers, setProviders] = useState<ProviderProfile[]>([]);
  const [reviews, setReviews] = useState<ReviewRecord[]>([]);
  const [services, setServices] = useState<ProviderServiceItem[]>([]);
  const [isFromDatabase, setIsFromDatabase] = useState(true);
  const [needsCatalogSync, setNeedsCatalogSync] = useState(false);
  const [loadingCatalog, setLoadingCatalog] = useState(true);

  const [searchFilters, setSearchFilters] = useState<SearchFiltersState>(DEFAULT_FILTERS);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('');
  const [selectedProviderUid, setSelectedProviderUid] = useState<string>('');

  const [serviceRequestModal, setServiceRequestModal] = useState<{
    open: boolean;
    initialCategoryId?: string;
  }>({ open: false });

  const autoInitRunningRef = useRef(false);
  const autoSyncedRef = useRef(false);

  const openServiceRequest = (initialCategoryId?: string) => {
    setServiceRequestModal({ open: true, initialCategoryId });
  };

  const loadCatalog = useCallback(async () => {
    setLoadingCatalog(true);
    try {
      const data = await fetchMarketplaceCatalog();
      setCategories(data.categories);
      setProviders(data.providers);
      setReviews(data.reviews);
      setServices(data.services);
      setIsFromDatabase(data.isFromDatabase);
      setNeedsCatalogSync(data.needsCatalogSync);
    } finally {
      setLoadingCatalog(false);
    }
  }, []);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  // Additive-only catalog sync when verified Admin is active and baseline categories/providers need sync
  useEffect(() => {
    if (!isAdmin || !firebaseUser?.uid || loadingCatalog || autoInitRunningRef.current) {
      return;
    }

    if (!needsCatalogSync || autoSyncedRef.current) {
      return;
    }

    autoInitRunningRef.current = true;
    autoSyncedRef.current = true;
    void (async () => {
      try {
        await seedMarketplaceCatalog(firebaseUser.uid);
        await loadCatalog();
        await refreshPlatformSettings();
      } catch (err) {
        console.warn('Admin marketplace initialization warning:', err);
      } finally {
        autoInitRunningRef.current = false;
      }
    })();
  }, [
    isAdmin,
    firebaseUser,
    loadingCatalog,
    needsCatalogSync,
    loadCatalog,
    refreshPlatformSettings,
  ]);

  const navigate = (next: PageRoute) => {
    setRoute(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const selectedCategory = useMemo(
    () => categories.find((c) => c.id === selectedCategoryId) || categories[0],
    [categories, selectedCategoryId]
  );

  const selectedProvider = useMemo(
    () => providers.find((p) => p.uid === selectedProviderUid) || providers[0],
    [providers, selectedProviderUid]
  );

  const openProviderProfile = (prov: ProviderProfile, fromRoute: PageRoute) => {
    setSelectedProviderUid(prov.uid);
    setProfileReturnRoute(fromRoute);
    navigate('provider-profile');
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <TopNav currentRoute={route} onNavigate={navigate} />

      <main className="flex-1">
        {loadingCatalog && categories.length === 0 ? (
          <div className="max-w-7xl mx-auto px-4 py-20 text-center text-sm text-slate-500">
            Loading TrustMate marketplace...
          </div>
        ) : (
          <>
            {route === 'home' && (
              <HomePage
                categories={categories}
                providers={providers}
                reviews={reviews}
                onSearchSubmit={(kw, city, categoryId) => {
                  setSearchFilters({
                    ...DEFAULT_FILTERS,
                    keyword: kw,
                    city,
                    categoryId: categoryId || '',
                  });
                  navigate('search');
                }}
                onSelectCategory={(cat) => {
                  setSelectedCategoryId(cat.id);
                  navigate('service-details');
                }}
                onViewProvider={(prov) => openProviderProfile(prov, 'home')}
                onRequestService={openServiceRequest}
                onNavigate={navigate}
              />
            )}

            {route === 'services' && (
              <ServicesCatalogPage
                categories={categories}
                providers={providers}
                onSelectCategory={(cat) => {
                  setSelectedCategoryId(cat.id);
                  navigate('service-details');
                }}
                onExploreCategory={(cat) => {
                  setSearchFilters({
                    ...DEFAULT_FILTERS,
                    categoryId: cat.id,
                  });
                  navigate('search');
                }}
              />
            )}

            {route === 'service-details' && selectedCategory && (
              <ServiceDetailsPage
                category={selectedCategory}
                providers={providers}
                onBack={() => navigate('services')}
                onFindPros={(catId) => {
                  setSearchFilters({
                    ...DEFAULT_FILTERS,
                    categoryId: catId,
                  });
                  navigate('search');
                }}
                onViewProvider={(prov) => openProviderProfile(prov, 'service-details')}
                onRequestService={openServiceRequest}
              />
            )}

            {route === 'search' && (
              <ProviderSearchPage
                categories={categories}
                providers={providers}
                filters={searchFilters}
                onChangeFilters={setSearchFilters}
                onResetFilters={() => setSearchFilters(DEFAULT_FILTERS)}
                onViewProvider={(prov) => openProviderProfile(prov, 'search')}
                onRequestService={openServiceRequest}
              />
            )}

            {route === 'provider-profile' && selectedProvider && (
              <ProviderProfilePage
                provider={selectedProvider}
                services={services}
                reviews={reviews}
                onBack={() => navigate(profileReturnRoute)}
                onRequestService={openServiceRequest}
              />
            )}

            {route === 'how-it-works' && (
              <HowItWorksPage
                onNavigate={navigate}
                onRequestService={openServiceRequest}
              />
            )}
            {route === 'careers' && (
              <CareersPage
                categories={categories}
                providers={providers}
                onNavigate={navigate}
              />
            )}
            {route === 'about' && (
              <AboutUsPage
                onNavigate={navigate}
                onRequestService={openServiceRequest}
              />
            )}
            {route === 'contact' && <ContactPage />}

            {route === 'login' && (
              <LoginPage
                providers={providers}
                onRefreshCatalog={loadCatalog}
                onNavigate={navigate}
              />
            )}

            {route === 'register-customer' && (
              <CustomerRegistrationPage
                onComplete={() => navigate('customer-dashboard')}
                onNavigateLogin={() => navigate('login')}
              />
            )}

            {route === 'register-provider' && (
              <ProviderRegistrationPage
                categories={categories}
                onRefreshCatalog={loadCatalog}
                onComplete={() => navigate('provider-dashboard')}
                onNavigateLogin={() => navigate('login')}
              />
            )}

            {route === 'customer-dashboard' && (
              <CustomerDashboard
                providers={providers}
                reviews={reviews}
                onViewProvider={(prov) => openProviderProfile(prov, 'customer-dashboard')}
                onRequestService={openServiceRequest}
                onNavigate={navigate}
                onRefreshCatalog={loadCatalog}
              />
            )}

            {route === 'provider-dashboard' && (
              <ProviderDashboard
                categories={categories}
                providers={providers}
                services={services}
                reviews={reviews}
                onNavigate={navigate}
                onRefreshCatalog={loadCatalog}
              />
            )}

            {route === 'admin-dashboard' && (
              <AdminDashboard
                categories={categories}
                providers={providers}
                reviews={reviews}
                isFromDatabase={isFromDatabase}
                onNavigate={navigate}
                onRefreshCatalog={loadCatalog}
              />
            )}
          </>
        )}
      </main>

      <Footer onNavigate={navigate} />

      {serviceRequestModal.open && (
        <BookingModal
          initialCategoryId={serviceRequestModal.initialCategoryId}
          categories={categories}
          onClose={() => setServiceRequestModal({ open: false })}
          onBookingCreated={() => {
            setServiceRequestModal({ open: false });
            navigate('customer-dashboard');
          }}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <MarketplaceApp />
      </AuthProvider>
    </ErrorBoundary>
  );
}
