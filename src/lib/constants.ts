export const ADMIN_EMAIL = (import.meta.env.VITE_ADMIN_EMAIL || '').trim();

export const DEFAULT_COMMISSION_RATE_PCT = 20;

export const GENERATED_ASSETS = {
  heroTechnician: '/src/assets/images/hero_home_technician_1796569556412.jpg',
  plumbingPro: '/src/assets/images/service_plumbing_pro_1796569557282.jpg',
  electricalPro: '/src/assets/images/service_electrical_pro_1796569557209.jpg',
  cleaningTeam: '/src/assets/images/service_cleaning_team_1796569557374.jpg',
  paintingPro: '/src/assets/images/service_painting_pro_1796639172381.jpg',
  carpentryPro: '/src/assets/images/service_carpentry_pro_1796639171320.jpg',
  appliancePro: '/src/assets/images/service_appliance_pro_1796639172213.jpg',
  pestPro: '/src/assets/images/service_pest_pro_1796639172417.jpg',
  cctvPro: '/src/assets/images/service_cctv_pro_1796639171016.jpg',
  movingPro: '/src/assets/images/service_moving_pro_1796639172360.jpg',
  portraitTariq: '/src/assets/images/provider_portrait_tariq_1796569557888.jpg',
  portraitUsman: '/src/assets/images/provider_portrait_usman_1796569557975.jpg',
} as const;

export const SUPPORTED_CITIES = [
  'Karachi',
  'Lahore',
  'Islamabad',
  'Rawalpindi',
  'Hyderabad',
  'Faisalabad',
] as const;

export const CITY_AREAS: Record<string, string[]> = {
  Karachi: [
    'DHA',
    'Clifton',
    'Gulshan-e-Iqbal',
    'North Nazimabad',
    'PECHS',
    'Shahrah-e-Faisal',
    'Malir',
    'Korangi',
  ],
  Lahore: ['DHA Lahore', 'Gulberg', 'Model Town', 'Johar Town', 'Bahria Town', 'Cantt'],
  Islamabad: ['F-6', 'F-7', 'F-10', 'F-11', 'G-11', 'DHA Islamabad', 'Bahria Enclave'],
  Rawalpindi: ['Bahria Town', 'Saddar', 'Chaklala Scheme III', 'Satellite Town', 'Peshawar Road'],
  Hyderabad: ['Latifabad', 'Qasimabad', 'Saddar', 'Autobhan Road'],
  Faisalabad: ['Peoples Colony', 'Madina Town', 'D Ground', 'Civil Lines', 'Jaranwala Road'],
};

export const CITY_COORDINATES: Record<string, { lat: number; lng: number }> = {
  Karachi: { lat: 24.8607, lng: 67.0011 },
  Lahore: { lat: 31.5204, lng: 74.3587 },
  Islamabad: { lat: 33.6844, lng: 73.0479 },
  Rawalpindi: { lat: 33.5651, lng: 73.0169 },
  Hyderabad: { lat: 25.396, lng: 68.3578 },
  Faisalabad: { lat: 31.4504, lng: 73.135 },
};

export const TIME_SLOTS = [
  '09:00 AM - 11:00 AM',
  '11:00 AM - 01:00 PM',
  '02:00 PM - 04:00 PM',
  '04:00 PM - 06:00 PM',
  '06:00 PM - 08:00 PM',
] as const;

export const WEEK_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;

export function formatPkr(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `Rs. ${safe.toLocaleString('en-PK')}`;
}

export function calculateCommissionSplit(grossPkr: number, commissionRatePct: number) {
  const gross = Math.max(0, Math.round(grossPkr));
  const rate = Math.min(50, Math.max(0, commissionRatePct));
  const commissionAmountPkr = Math.round((gross * rate) / 100);
  const providerEarningsPkr = gross - commissionAmountPkr;
  return {
    finalPricePkr: gross,
    commissionRatePct: rate,
    commissionAmountPkr,
    providerEarningsPkr,
  };
}
