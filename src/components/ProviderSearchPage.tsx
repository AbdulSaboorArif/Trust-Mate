import { Dispatch, SetStateAction, useMemo, useState } from 'react';
import {
  Bookmark,
  Check,
  Clock,
  MapPin,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Star,
  Video,
  X,
} from 'lucide-react';
import { CITY_AREAS, SUPPORTED_CITIES } from '../lib/constants';
import { ProviderProfile, ServiceCategory } from '../lib/types';
import { useAuth } from '../context/AuthContext';
import { SafeImage } from './CategoryIcon';

export interface SearchFiltersState {
  keyword: string;
  city: string;
  area: string;
  categoryId: string;
  minRating: number;
  onlyAvailable: boolean;
  onlyVerified: boolean;
  sortBy: 'rating' | 'jobs';
}

export function ProviderSearchPage({
  categories,
  providers,
  filters,
  onChangeFilters,
  onResetFilters,
  onViewProvider,
  onRequestService,
}: {
  categories: ServiceCategory[];
  providers: ProviderProfile[];
  filters: SearchFiltersState;
  onChangeFilters: Dispatch<SetStateAction<SearchFiltersState>>;
  onResetFilters: () => void;
  onViewProvider: (provider: ProviderProfile) => void;
  onRequestService: (categoryId?: string) => void;
}) {
  const { userAccount, firebaseUser, toggleSavedProvider } = useAuth();
  const [showMap, setShowMap] = useState(true);

  const areaOptions = useMemo(() => {
    if (!filters.city) return [];
    return CITY_AREAS[filters.city] || [];
  }, [filters.city]);

  const selectedCategoryObj = useMemo(
    () => categories.find((c) => c.id === filters.categoryId),
    [categories, filters.categoryId]
  );

  const filteredProviders = useMemo(() => {
    const kw = filters.keyword.trim().toLowerCase();
    return providers
      .filter((p) => {
        if (p.verificationStatus !== 'Verified') return false;
        if (filters.onlyAvailable && !p.isAvailable) return false;
        if (filters.categoryId) {
          const matchesCat =
            p.categoryIds.includes(filters.categoryId) ||
            (selectedCategoryObj
              ? p.primaryCategory.toLowerCase() === selectedCategoryObj.name.toLowerCase()
              : false);
          if (!matchesCat) return false;
        }
        if (filters.city && p.city !== filters.city) return false;
        if (filters.area && !p.areas.includes(filters.area)) return false;
        if (p.ratingAvg < filters.minRating) return false;
        if (kw) {
          const hay = `${p.fullName} ${p.primaryCategory} ${p.headline} ${p.skills.join(' ')} ${p.city} ${p.areas.join(' ')}`.toLowerCase();
          if (!hay.includes(kw)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (filters.sortBy === 'jobs') {
          return b.completedJobs - a.completedJobs || b.ratingAvg - a.ratingAvg;
        }
        return b.ratingAvg - a.ratingAvg || b.completedJobs - a.completedJobs;
      });
  }, [providers, filters, selectedCategoryObj]);

  const savedSet = new Set(userAccount?.savedProviderIds || []);

  const hasActiveFilter = Boolean(
    filters.keyword ||
      filters.city ||
      filters.area ||
      filters.categoryId ||
      filters.minRating > 0 ||
      filters.onlyAvailable
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-slate-900">
            Find Technicians
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Inspect verified profiles, then upload a work video for a WhatsApp quote.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => onRequestService(filters.categoryId || undefined)}
            className="px-4 py-2 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Video className="w-3.5 h-3.5" />
            Upload Video
          </button>
          <button
            type="button"
            onClick={() => setShowMap((v) => !v)}
            className="px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            {showMap ? 'Hide City Map' : 'Show City Map'}
          </button>
          <select
            value={filters.sortBy}
            onChange={(e) =>
              onChangeFilters((prev) => ({
                ...prev,
                sortBy: e.target.value as 'rating' | 'jobs',
              }))
            }
            aria-label="Sort providers"
            className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-800 focus:outline-none cursor-pointer"
          >
            <option value="rating">Top Rated</option>
            <option value="jobs">Most Jobs</option>
          </select>
        </div>
      </div>

      {/* Trade Tabs */}
      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => onChangeFilters((prev) => ({ ...prev, categoryId: '' }))}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
            !filters.categoryId
              ? 'bg-slate-900 text-white border-slate-900'
              : 'bg-white text-slate-700 border-slate-200 hover:border-teal-600'
          }`}
        >
          All Trades
        </button>
        {categories.map((cat) => {
          const active = filters.categoryId === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() =>
                onChangeFilters((prev) => ({
                  ...prev,
                  categoryId: active ? '' : cat.id,
                }))
              }
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                active
                  ? 'bg-teal-700 text-white border-teal-700'
                  : 'bg-white text-slate-700 border-slate-200 hover:border-teal-600'
              }`}
            >
              {cat.name}
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Filter Sidebar */}
        <aside className="lg:col-span-3 space-y-4 bg-white border border-slate-200 rounded-2xl p-5 h-fit">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <SlidersHorizontal className="w-4 h-4 text-teal-700" />
              <span>Filters</span>
            </div>
            <button
              type="button"
              onClick={onResetFilters}
              className="text-xs font-medium text-teal-700 hover:underline cursor-pointer"
            >
              Reset
            </button>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Keyword</label>
            <div className="flex items-center gap-2 border border-slate-200 rounded-lg px-3 py-2 bg-slate-50">
              <Search className="w-4 h-4 text-slate-400 shrink-0" />
              <input
                type="text"
                value={filters.keyword}
                onChange={(e) =>
                  onChangeFilters((prev) => ({ ...prev, keyword: e.target.value }))
                }
                placeholder="Name, skill, area..."
                className="w-full text-xs text-slate-900 bg-transparent focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Trade</label>
            <select
              value={filters.categoryId}
              onChange={(e) =>
                onChangeFilters((prev) => ({ ...prev, categoryId: e.target.value }))
              }
              className="w-full border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-800 bg-white focus:outline-none"
            >
              <option value="">All Trades</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">City</label>
            <select
              value={filters.city}
              onChange={(e) =>
                onChangeFilters((prev) => ({
                  ...prev,
                  city: e.target.value,
                  area: '',
                }))
              }
              className="w-full border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-800 bg-white focus:outline-none"
            >
              <option value="">All Cities</option>
              {SUPPORTED_CITIES.map((city) => (
                <option key={city} value={city}>
                  {city}
                </option>
              ))}
            </select>
          </div>

          {areaOptions.length > 0 && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Area</label>
              <select
                value={filters.area}
                onChange={(e) =>
                  onChangeFilters((prev) => ({ ...prev, area: e.target.value }))
                }
                className="w-full border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-800 bg-white focus:outline-none"
              >
                <option value="">All Areas</option>
                {areaOptions.map((area) => (
                  <option key={area} value={area}>
                    {area}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Rating</label>
            <select
              value={filters.minRating}
              onChange={(e) =>
                onChangeFilters((prev) => ({ ...prev, minRating: Number(e.target.value) }))
              }
              className="w-full border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-800 bg-white focus:outline-none"
            >
              <option value={0}>Any</option>
              <option value={4}>4.0+</option>
              <option value={4.5}>4.5+</option>
              <option value={4.8}>4.8+</option>
            </select>
          </div>

          <div className="space-y-2 pt-2 border-t border-slate-200">
            <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={filters.onlyAvailable}
                onChange={(e) =>
                  onChangeFilters((prev) => ({ ...prev, onlyAvailable: e.target.checked }))
                }
                className="rounded accent-teal-700"
              />
              <span>Available Today</span>
            </label>
            <p className="text-[11px] text-teal-800 bg-teal-50 border border-teal-200 rounded-lg px-2.5 py-1.5 flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0 text-teal-700" />
              CNIC Verified Technicians Only
            </p>
          </div>
        </aside>

        {/* Results */}
        <div className="lg:col-span-9 space-y-5">
          {showMap && (
            <div className="bg-white border border-slate-200 rounded-2xl p-4">
              <div className="flex items-center justify-between gap-2 mb-3">
                <h2 className="text-xs font-bold text-slate-900">Cities</h2>
                <span className="text-xs font-mono text-slate-500 tabular-nums">
                  {filteredProviders.length} technicians
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
                {SUPPORTED_CITIES.map((city) => {
                  const count = providers.filter(
                    (p) =>
                      p.city === city &&
                      p.verificationStatus === 'Verified' &&
                      (!filters.categoryId ||
                        p.categoryIds.includes(filters.categoryId) ||
                        p.primaryCategory === selectedCategoryObj?.name)
                  ).length;
                  const active = filters.city === city;
                  return (
                    <button
                      key={city}
                      type="button"
                      onClick={() =>
                        onChangeFilters((prev) => ({
                          ...prev,
                          city: active ? '' : city,
                          area: '',
                        }))
                      }
                      className={`p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                        active
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-slate-50 text-slate-800 border-slate-200 hover:border-teal-600'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <MapPin
                          className={`w-3.5 h-3.5 ${active ? 'text-teal-400' : 'text-teal-700'}`}
                        />
                        <span className="font-mono text-xs tabular-nums opacity-80">{count}</span>
                      </div>
                      <p className="text-xs font-semibold mt-1">{city}</p>
                    </button>
                  );
                })}
              </div>

              {filters.city && areaOptions.length > 0 && (
                <div className="mt-3 pt-3 border-t border-slate-100 flex flex-wrap gap-1.5">
                  {areaOptions.map((area) => {
                    const active = filters.area === area;
                    return (
                      <button
                        key={area}
                        type="button"
                        onClick={() =>
                          onChangeFilters((prev) => ({
                            ...prev,
                            area: active ? '' : area,
                          }))
                        }
                        className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                          active
                            ? 'bg-teal-700 text-white'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        {area}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {hasActiveFilter && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              {selectedCategoryObj && (
                <button
                  type="button"
                  onClick={() => onChangeFilters((prev) => ({ ...prev, categoryId: '' }))}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-teal-50 border border-teal-200 text-teal-800 font-medium cursor-pointer"
                >
                  {selectedCategoryObj.name}
                  <X className="w-3 h-3" />
                </button>
              )}
              {filters.city && (
                <button
                  type="button"
                  onClick={() =>
                    onChangeFilters((prev) => ({ ...prev, city: '', area: '' }))
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-100 border border-slate-200 text-slate-800 font-medium cursor-pointer"
                >
                  {filters.city}
                  <X className="w-3 h-3" />
                </button>
              )}
              {filters.area && (
                <button
                  type="button"
                  onClick={() => onChangeFilters((prev) => ({ ...prev, area: '' }))}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-100 border border-slate-200 text-slate-800 font-medium cursor-pointer"
                >
                  {filters.area}
                  <X className="w-3 h-3" />
                </button>
              )}
              {filters.keyword && (
                <button
                  type="button"
                  onClick={() => onChangeFilters((prev) => ({ ...prev, keyword: '' }))}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-slate-100 border border-slate-200 text-slate-800 font-medium cursor-pointer"
                >
                  “{filters.keyword}”
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          )}

          {filteredProviders.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-3">
              <p className="font-display text-base font-bold text-slate-900">
                No Matching Technicians
              </p>
              <button
                type="button"
                onClick={onResetFilters}
                className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer"
              >
                Reset Filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredProviders.map((prov) => {
                const isSaved = savedSet.has(prov.uid);
                const isVerified = prov.verificationStatus === 'Verified';
                return (
                  <article
                    key={prov.uid}
                    className="bg-white border border-slate-200 hover:border-teal-600 rounded-2xl p-5 flex flex-col justify-between gap-4 transition-colors"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3.5 min-w-0">
                        <SafeImage
                          src={prov.photoUrl}
                          alt={prov.fullName}
                          fallbackLabel={prov.fullName}
                          className="w-14 h-14 rounded-xl object-cover shrink-0 border border-slate-200"
                        />
                        <div className="min-w-0">
                          <h3 className="font-display font-bold text-base text-slate-900 truncate">
                            {prov.fullName}
                          </h3>
                          <p className="text-xs text-slate-600 truncate">
                            {prov.primaryCategory} · {prov.city}
                          </p>
                          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 mt-1.5 tabular-nums">
                            <span className={`inline-flex items-center gap-1 font-medium ${isVerified ? 'text-teal-700' : 'text-amber-700'}`}>
                              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                              {isVerified ? 'Verified' : prov.verificationStatus}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                              {prov.ratingAvg.toFixed(1)}
                            </span>
                            <span>{prov.completedJobs} jobs</span>
                            <span className="inline-flex items-center gap-1">
                              <Clock className="w-3.5 h-3.5 text-teal-700" />
                              {prov.isAvailable ? 'Available' : 'Busy'}
                            </span>
                          </div>
                        </div>
                      </div>

                      {firebaseUser && (
                        <button
                          type="button"
                          onClick={() => void toggleSavedProvider(prov.uid)}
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

                    <button
                      type="button"
                      onClick={() => onViewProvider(prov)}
                      className="w-full px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-900 hover:text-white hover:border-slate-900 text-slate-800 text-xs font-semibold transition-colors cursor-pointer"
                    >
                      View Profile
                    </button>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
