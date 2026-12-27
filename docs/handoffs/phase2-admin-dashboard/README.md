# Phase 2A Delivery Summary — `phase2-admin-dashboard`

- **Plan:** [PLAN.md](PLAN.md)
- **Test Report:** [TEST_REPORT.md](TEST_REPORT.md)
- **Code & Test Quality Review:** [REVIEW.md](REVIEW.md) (Verdict: **Approved**)

---

## Delivered Scope (Phase 2A Only)

- **Server-Side Admin Auth & Local Claim CLI (`functions/`):**
  - `functions/src/adminAuth.ts`: `verifyAdminBearerToken` validates `Authorization: Bearer <Firebase ID Token>` via `getAuth().verifyIdToken(token, true)` (checking revocation -> `401` on missing/invalid/expired/revoked tokens) and enforces strict `decoded.admin === true` (`403` otherwise).
  - `functions/src/setAdminClaim.ts` (`npm --prefix functions run set-admin-claim -- --email <admin-email> [--revoke]`): local-only CLI script (not exported as an HTTP endpoint) that merges `{ admin: true | false }` via `setCustomUserClaims` and calls `auth.revokeRefreshTokens(user.uid)` when `--revoke` is passed.
  - Updated `applyCors` in `functions/src/registrationHandlers.ts` to allow `Content-Type, Authorization`.
- **Admin Cloud Functions, Audit Logging & Payment Immunity (`functions/` + `firestore.indexes.json`):**
  - Exported `adminListCustomers`, `adminGetCustomer`, and `adminUpdateRegistrationStatus` from `functions/src/index.ts`.
  - Bounded `adminListCustomers` pagination (`limit` clamped `1..100`, cursor validation via `InvalidCursorError` -> `400`), `.count().get()` summary metrics, explicit allowlist DTOs (`toAdminCustomerSummary`, `toAdminCustomerDetail`) that never expose `statusTokenHash`, and transactional `admin_audit_logs/{logId}` writes (no raw customer PII).
  - Added composite indexes in `firestore.indexes.json` for `registrations` (`registrationStatus ASC`, `createdAt DESC`) and `admin_audit_logs` (`registrationId ASC`, `createdAt DESC`).
  - Hardened `activatePaymentFromCheckout` and `processRazorpayWebhookEvent` in `functions/src/paymentHandlers.ts` to short-circuit on `paymentStatus === "paid" || registrationStatus === "paid"`, preserving `addressStatus: "suspended"` (`"ignored_already_paid"`) across checkout replays and delayed `order.paid` webhooks.
- **Admin Web UI & Auth Guard (`frontend/`):**
  - Updated `frontend/src/lib/firebase.ts` (`getFirebaseAuth()`) to connect once to the local Auth Emulator (`http://127.0.0.1:9099`) when `NEXT_PUBLIC_USE_FIREBASE_EMULATOR=true`.
  - Added `frontend/src/lib/adminApi.ts` and routes `/admin/login`, `/admin`, and `/admin/customers/[id]` (`AdminAuthGuard`, `AdminLoginClient`, `AdminDashboardClient`, `AdminCustomerDetailClient`), subtle `Admin` link in `SiteFooter.tsx`, and dedicated suspended-address notice in `StatusCard.tsx`.
- **Emulator Test Isolation:**
  - Updated `firebase.test.json` with Auth Emulator on `127.0.0.1:9199` alongside Firestore Emulator on `127.0.0.1:8189`, and updated `functions/package.json` `test:emulator` to `--only auth,firestore`.

## Environment Variables (Names Only)

- `frontend/.env.local`: `NEXT_PUBLIC_FIREBASE_API_KEY`, `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`, `NEXT_PUBLIC_FIREBASE_PROJECT_ID`, `NEXT_PUBLIC_FIREBASE_APP_ID`, `NEXT_PUBLIC_USE_FIREBASE_EMULATOR`, `NEXT_PUBLIC_FUNCTIONS_BASE_URL`
- `functions/.env`: `ALLOWED_ORIGIN`, `REGISTRATION_BASE_FEE_PAISE`, `REGISTRATION_GST_PERCENT`, `MUMBAI_HUB_ADDRESS`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`

## Verified Results & Pending Work

- `npm run typecheck`, `npm run lint`, `npm run build` (`next build` built all 8 routes cleanly), `npm test`, and `npm run test:emulator` all exited `0` (**84/84 total automated tests passing**: `44/44` functions unit, `33/33` frontend unit/DOM, `7/7` live Auth + Firestore Emulator & `firestore.rules` tests).
- `firestore.rules` remains fail-closed (`allow read, write: if false;`) across `registrations`, `razorpay_orders`, `processed_webhooks`, and `admin_audit_logs`, verified even for `{ admin: true }` client SDK callers.
- **Still pending:** Phase 1 Day 7 production deployment (`apphosting.yaml`, Blaze billing, `firebase deploy`, custom domain/DNS, enabling Email/Password provider in live Firebase Console and bootstrapping the first admin via `setAdminClaim`), Phase 2B (Parcel Intake & Storage), and Phase 2C (WhatsApp Business Notifications).
