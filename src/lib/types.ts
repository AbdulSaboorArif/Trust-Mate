export type UserRole = 'customer' | 'provider' | 'admin';

export type VerificationStatus =
  | 'Pending Verification'
  | 'Verified'
  | 'Rejected'
  | 'Suspended';

export type BookingStatus =
  | 'Pending Review'
  | 'Quote Sent'
  | 'Customer Approved'
  | 'Worker Assigned'
  | 'Pending'
  | 'Accepted'
  | 'Rejected'
  | 'In Progress'
  | 'Completed'
  | 'Cancelled'
  | 'Disputed';

export type PricingMode = 'fixed' | 'hourly' | 'inspection' | 'custom_quote';

export type PaymentMethod = 'Cash' | 'Bank Transfer' | 'Easypaisa' | 'JazzCash';

export type PaymentStatus = 'Unpaid' | 'Pending Verification' | 'Verified';

export interface UserAccount {
  uid: string;
  fullName: string;
  role: UserRole;
  city: string;
  area: string;
  savedProviderIds?: string[];
  isSuspended: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserPrivateContact {
  uid: string;
  email: string;
  phone: string;
  defaultAddress?: string;
  updatedAt?: unknown;
}

export interface ServiceCategory {
  id: string;
  name: string;
  slug: string;
  description: string;
  startingPricePkr: number;
  iconName: string;
  imageUrl?: string;
  isActive: boolean;
  sortOrder: number;
  createdAt?: unknown;
}

export interface ProviderProfile {
  uid: string;
  fullName: string;
  photoUrl?: string;
  headline: string;
  bio: string;
  primaryCategory: string;
  categoryIds: string[];
  skills: string[];
  experienceYears: number;
  city: string;
  areas: string[];
  workingHours: string;
  availableDays: string[];
  isAvailable: boolean;
  pricingType: 'fixed' | 'hourly' | 'inspection';
  fixedPricePkr?: number;
  hourlyRatePkr?: number;
  inspectionFeePkr?: number;
  startingPricePkr: number;
  verificationStatus: VerificationStatus;
  ratingAvg: number;
  reviewCount: number;
  completedJobs: number;
  loginEmail?: string;
  phone?: string;
  demoCode?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ProviderVerification {
  providerId: string;
  cnicNumber: string;
  cnicIssuanceYear: string;
  cnicFrontImageUrl?: string;
  cnicBackImageUrl?: string;
  residentialAddress: string;
  contactPhone: string;
  status: VerificationStatus;
  adminNotes?: string;
  submittedAt?: unknown;
  reviewedAt?: unknown;
}

export interface AdminRecord {
  uid: string;
  email: string;
  createdAt?: unknown;
}

export interface ProviderServiceItem {
  id: string;
  providerId: string;
  categoryId: string;
  title: string;
  description: string;
  pricingMode: PricingMode;
  pricePkr: number;
  durationMins: number;
  isActive: boolean;
  createdAt?: unknown;
}

export interface StatusHistoryEntry {
  status: BookingStatus;
  changedBy: string;
  note: string;
  timestamp: string;
}

export interface BookingRecord {
  id: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  customerCity: string;
  customerArea: string;
  customerAddress: string;
  providerId: string;
  providerName: string;
  categoryId: string;
  categoryName: string;
  serviceTitle: string;
  scheduledDate: string;
  scheduledSlot: string;
  problemDescription: string;
  photoNote?: string;
  videoUrl?: string;
  videoFileName?: string;
  requestType?: 'company_managed' | 'direct';
  pricingMode: PricingMode;
  estimatedPricePkr: number;
  quotedPricePkr?: number;
  finalPricePkr: number;
  commissionRatePct: number;
  commissionAmountPkr: number;
  providerEarningsPkr: number;
  status: BookingStatus;
  whatsappContacted?: boolean;
  whatsappNote?: string;
  assignedWorkerDetailsRevealed?: boolean;
  assignedWorkerPhone?: string;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  paymentReference?: string;
  cancellationReason?: string;
  startedAt?: string;
  completedAt?: string;
  completionNote?: string;
  statusHistory: StatusHistoryEntry[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ReviewRecord {
  id: string;
  bookingId: string;
  customerId: string;
  customerName: string;
  providerId: string;
  categoryName: string;
  rating: number;
  comment: string;
  photoNote?: string;
  createdAt?: unknown;
}

export interface NotificationRecord {
  id: string;
  recipientUid: string;
  title: string;
  message: string;
  type: 'booking' | 'payment' | 'verification' | 'review' | 'message' | 'dispute';
  relatedBookingId?: string;
  channel: 'in_app' | 'whatsapp_simulated' | 'whatsapp_cloud';
  isRead: boolean;
  createdAt?: unknown;
}

export interface ChatMessage {
  id: string;
  bookingId: string;
  senderUid: string;
  senderName: string;
  senderRole: UserRole;
  body: string;
  createdAt?: unknown;
}

export interface ComplaintRecord {
  id: string;
  bookingId: string;
  reporterUid: string;
  reporterName: string;
  targetProviderId: string;
  subject: string;
  description: string;
  category: 'Complaint' | 'Dispute';
  status: 'Open' | 'Investigating' | 'Resolved' | 'Dismissed';
  adminResolution?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PlatformSettings {
  commissionRatePct: number;
  supportEmail: string;
  supportPhone: string;
  whatsappEnabled: boolean;
  freshResetTag?: string;
  updatedAt?: unknown;
}

export interface AuditLogRecord {
  id: string;
  actorUid: string;
  action: string;
  targetType: string;
  targetId: string;
  summary: string;
  createdAt?: unknown;
}
