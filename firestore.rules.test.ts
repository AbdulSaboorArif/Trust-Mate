/**
 * Security Rule Verification Specification (Dirty Dozen Adversarial Suite)
 * Documents expected PERMISSION_DENIED outcomes for KaamConnect Pakistan Firestore rules.
 */
export interface RuleTestCase {
  id: string;
  collection: string;
  operation: 'create' | 'update' | 'get' | 'list';
  actorRole: 'anonymous' | 'customer' | 'provider' | 'admin';
  expected: 'PERMISSION_DENIED' | 'ALLOWED';
  rationale: string;
}

export const DIRTY_DOZEN_CASES: RuleTestCase[] = [
  {
    id: 'DD-01',
    collection: 'users',
    operation: 'create',
    actorRole: 'customer',
    expected: 'PERMISSION_DENIED',
    rationale: 'Self-assigning role="admin" on /users/{uid} creation is blocked.',
  },
  {
    id: 'DD-02',
    collection: 'providers',
    operation: 'update',
    actorRole: 'provider',
    expected: 'PERMISSION_DENIED',
    rationale: 'Provider updating their own verificationStatus to Verified is blocked.',
  },
  {
    id: 'DD-03',
    collection: 'bookings',
    operation: 'create',
    actorRole: 'customer',
    expected: 'PERMISSION_DENIED',
    rationale: 'Creating a booking for a provider whose verificationStatus != Verified is blocked.',
  },
  {
    id: 'DD-04',
    collection: 'reviews',
    operation: 'create',
    actorRole: 'customer',
    expected: 'PERMISSION_DENIED',
    rationale: 'Creating a review when referenced booking status != Completed is blocked.',
  },
  {
    id: 'DD-05',
    collection: 'reviews',
    operation: 'create',
    actorRole: 'customer',
    expected: 'PERMISSION_DENIED',
    rationale: 'Submitting a review where customerId != request.auth.uid is blocked.',
  },
  {
    id: 'DD-06',
    collection: 'provider_verifications',
    operation: 'get',
    actorRole: 'customer',
    expected: 'PERMISSION_DENIED',
    rationale: 'Non-owner, non-admin reading confidential CNIC verification data is blocked.',
  },
  {
    id: 'DD-07',
    collection: 'bookings',
    operation: 'create',
    actorRole: 'customer',
    expected: 'PERMISSION_DENIED',
    rationale: 'Injecting shadow field isFreeOverride on booking create is blocked by hasOnly().',
  },
  {
    id: 'DD-08',
    collection: 'bookings',
    operation: 'create',
    actorRole: 'customer',
    expected: 'PERMISSION_DENIED',
    rationale: 'Malicious oversized or invalid characters in document ID rejected by isValidId().',
  },
  {
    id: 'DD-09',
    collection: 'providers',
    operation: 'update',
    actorRole: 'provider',
    expected: 'PERMISSION_DENIED',
    rationale: 'Provider inflating ratingAvg or completedJobs is blocked by affectedKeys().hasOnly().',
  },
  {
    id: 'DD-10',
    collection: 'bookings',
    operation: 'update',
    actorRole: 'customer',
    expected: 'PERMISSION_DENIED',
    rationale: 'Mutating terminal status Cancelled or Rejected back to Pending is blocked.',
  },
  {
    id: 'DD-11',
    collection: 'users',
    operation: 'create',
    actorRole: 'anonymous',
    expected: 'PERMISSION_DENIED',
    rationale: 'Unauthenticated writes are rejected by isSignedIn().',
  },
  {
    id: 'DD-12',
    collection: 'platform_settings',
    operation: 'update',
    actorRole: 'provider',
    expected: 'PERMISSION_DENIED',
    rationale: 'Non-admin modifying global commissionRatePct is blocked.',
  },
];
