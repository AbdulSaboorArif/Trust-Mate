# KaamConnect Pakistan — Firestore Security Specification (Phase 0 TDD)

## 1. Core Data Invariants
1. **Verified Provider Booking Gate**: A booking cannot be created against a provider whose `verificationStatus` in `/providers/{providerId}` is not `'Verified'`.
2. **Completed Booking Review Gate**: A review in `/reviews/{reviewId}` cannot be created unless the referenced `/bookings/{bookingId}` exists, belongs to `request.auth.uid` as `customerId`, matches `providerId`, and has `status == 'Completed'`.
3. **Self-Assigned Role Prevention**: Users registering in `/users/{userId}` may only choose `'customer'` or `'provider'` and `isSuspended: false`. Only an authenticated Super Admin can assign admin privileges or alter `verificationStatus` / `isSuspended`.
4. **CNIC PII Isolation**: Confidential CNIC records in `/provider_verifications/{providerId}` are strictly readable only by the owning provider or Super Admin—never exposed in `/providers/{providerId}` or customer queries.
5. **Terminal Booking Locking**: Once a booking reaches `'Cancelled'` or `'Rejected'`, non-admin clients cannot mutate it; `'Completed'` bookings only permit payment verification by provider or dispute filing by customer.
6. **Temporal Integrity**: Server timestamps (`request.time`) are enforced on all `createdAt`, `updatedAt`, and `submittedAt` fields.

## 2. Adversarial "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Shadow Admin Escalation**: `POST /users/u1` with `{ role: "admin", isSuspended: false, ... }` by non-admin user -> Rejected.
2. **Self-Verification Bypass**: `PATCH /providers/p1` with `{ verificationStatus: "Verified" }` by provider owner -> Rejected.
3. **Booking Unverified Provider**: `POST /bookings/b1` targeting provider `p_pending` (`verificationStatus: "Pending Verification"`) -> Rejected.
4. **Review Without Completed Job**: `POST /reviews/r1` referencing a booking with `status: "Pending"` -> Rejected.
5. **Review Hijacking**: `POST /reviews/r1` where `customerId != request.auth.uid` -> Rejected.
6. **CNIC Scraping**: `GET /provider_verifications/p1` by an authenticated customer who is not `p1` or admin -> Rejected.
7. **Shadow Field Injection**: `POST /bookings/b1` including extra ghost field `isFreeOverride: true` -> Rejected by `hasOnly(...)`.
8. **ID Poisoning**: `POST /bookings/` with a 500-character document ID containing special characters -> Rejected by `isValidId()`.
9. **Rating Inflation**: `PATCH /providers/p1` by provider owner attempting to set `ratingAvg: 5.0` or `completedJobs: 999` -> Rejected by `affectedKeys().hasOnly(...)`.
10. **Terminal State Revert**: `PATCH /bookings/b_cancelled` by customer attempting to change `status: "Cancelled"` back to `"Pending"` -> Rejected.
11. **Unauthenticated Write**: Any `create`/`update`/`delete` without `request.auth != null && request.auth.token.email_verified == true` -> Rejected.
12. **Commission Tampering**: `PATCH /platform_settings/global` by non-admin user setting `commissionRatePct: 0` -> Rejected.
