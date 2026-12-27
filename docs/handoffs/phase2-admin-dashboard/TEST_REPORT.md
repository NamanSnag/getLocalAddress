# Test Report — Phase 2A: Admin Authentication & Customer Dashboard

- **Milestone:** Phase 2A (`docs/ROADMAP.md`)
- **Feature Slug:** `phase2-admin-dashboard`
- **Plan:** `docs/handoffs/phase2-admin-dashboard/PLAN.md`
- **Review Fix Pass:** Re-verified after Step 7 code-review fixes
- **Date:** 2026-12-27
- **Environment:** macOS, `node` `v26.7.0`, `npm` `11.19.0`, OpenJDK `21.0.11`, local `firebase-tools` `13.35.1`

---

## 1. Summary

| Check | Scope | Command | Result | Notes |
| :--- | :--- | :--- | :--- | :--- |
| Typecheck | `functions/` & `frontend/` | `npm run typecheck` | Pass | `tsc -p tsconfig.typecheck.json` & `tsc --noEmit` exited `0` |
| Lint | `functions/` & `frontend/` | `npm run lint` | Pass | ESLint exited `0` across all source & test files |
| Production Build | `functions/` & `frontend/` | `npm run build` | Pass | Emitted `functions/lib/`; `next build` built all 8 routes cleanly |
| Unit Tests (`functions/`) | Admin auth, validation, handlers, CLI args + Phase 1 | `npm --prefix functions test` | Pass (44/44) | 6 test files (`adminValidation` 6, `adminHandlers` 6, `health` 2, `registrationValidation` 10, `registrationHandlers` 8, `paymentHandlers` 12) |
| Unit & DOM Tests (`frontend/`) | Firebase Auth, admin API, admin UI, suspended StatusCard + Phase 1 | `npm --prefix frontend test` | Pass (33/33) | 11 test files (`adminApi` 2, `AdminLogin` 3, `AdminDashboard` 2, `AdminCustomerDetail` 2, `StatusCardAndDetail` 6, `firebase` 4, `RegistrationForm` 3, `registrationApi` 4, `registrationValidation` 3, `razorpayCheckout` 2, `siteConfig` 2) |
| Auth + Firestore Emulator & Rules | Real Firebase ID tokens, revocation, claims, cursors, suspension immunity, rules | `npm --prefix functions run test:emulator` | Pass (7/7) | 3 test files on Auth `9199` & Firestore `8189` (`adminFlow` 2, `firestoreStores` 3, `firestoreRules` 2) |

**Total automated tests passing after final edits:** **84/84** (44 backend unit + 33 frontend unit/DOM + 7 live Auth/Firestore Emulator & rules).

---

## 2. Phase 2A & Post-Review Regression Coverage Highlights

- **Backend Unit Tests:**
  - `functions/tests/adminValidation.test.ts` (6 tests): `limit` clamping (`0 -> 1`, `500 -> 100`), cursor normalization, `statusFilter`, `action`, `adminAuditNote` (`5..500`), extra-field rejection, and `parseCliArgs` flag validation (`--email --revoke` throws).
  - `functions/tests/adminHandlers.test.ts` (6 tests): `verifyAdminBearerToken` (`401` missing/bad/expired, `403` non-true `admin` claim), `Authorization` CORS preflight header, `statusTokenHash` omission on `adminListCustomers` & `adminGetCustomer`, `manual_mark_paid`, `suspend_address`, `reactivate_address`, and `409` invalid transition guards.
  - `functions/tests/paymentHandlers.test.ts` (12 tests): includes regression tests confirming both `verifyRazorpayPaymentHandler` replay and delayed `order.paid` webhook preserve `addressStatus: "suspended"` (`"ignored_already_paid"`).
- **Auth + Firestore Emulator & Rules (`npm --prefix functions run test:emulator` — 7/7 passed):**
  - `functions/tests/emulator/adminFlow.emulator.test.ts` (2 tests):
    1. Creates real Auth Emulator users, assigns `{ admin: true }` via `applyAdminClaimForEmail`, verifies `401`/`403` gating, composite-indexed pagination, `manual_mark_paid` -> `suspend_address` -> `reactivate_address`, public `mumbaiAddress` redaction while suspended, and `statusTokenHash` omission.
    2. Verifies `InvalidCursorError` (`400` on missing cursor and `statusFilter` mismatch), exercises real `createFirestorePaymentStore` across `suspend_address` + `verifyRazorpayPaymentHandler` replay + delayed `order.paid` webhook (`addressStatus` remains `"suspended"`), and verifies `applyAdminClaimForEmail(..., false)` revokes refresh tokens so previously minted ID tokens immediately return `401` under `verifyIdToken(token, true)`.
  - `functions/tests/emulator/firestoreRules.emulator.test.ts` (2 tests, 40 assertions): verifies fail-closed `firestore.rules` (`allow read, write: if false;`) across `registrations`, `razorpay_orders`, `processed_webhooks`, and `admin_audit_logs` for unauthenticated, regular authenticated, and `{ admin: true }` client SDK callers.
- **Frontend Unit & React DOM Tests:**
  - `frontend/tests/firebase.test.ts` (4 tests): confirms `getFirebaseAuth({}) === null`.
  - `frontend/tests/adminApi.test.ts` (2 tests): `Authorization: Bearer` header, `403` error propagation, and `502` malformed payload check.
  - `frontend/tests/AdminLogin.test.tsx` (3 tests): form validation, non-admin claim sign-out + error alert, and admin redirect to `/admin`.
  - `frontend/tests/AdminDashboard.test.tsx` (2 tests): auth guard redirect/non-admin denial, summary cards, `Next`/`Previous` cursor pagination, page size changes, filtered listing, and quick ID jump.
  - `frontend/tests/AdminCustomerDetail.test.tsx` (2 tests): audit note validation, `suspend_address`, `manual_mark_paid`, and `reactivate_address` transitions.
  - `frontend/tests/StatusCardAndDetail.test.tsx` (6 tests): includes dedicated suspended notice rendering (`"Mumbai Delivery Address Suspended"` / `"Suspended — please contact support"`) instead of payment prompts for paid + suspended registrations.

---

## 3. Review Findings Resolved
- **[High]** Updated `activatePaymentFromCheckout` and `processRazorpayWebhookEvent` in `functions/src/paymentHandlers.ts` to short-circuit on `paymentStatus === "paid" || registrationStatus === "paid"` regardless of `addressStatus`, preventing customer checkout replay or delayed webhooks from reactivating suspended addresses.
- **[Medium]** Enabled `checkRevoked = true` in `functions/src/adminAuth.ts` (`verifyIdToken(token, true)`) and added `auth.revokeRefreshTokens(user.uid)` on `--revoke` in `functions/src/setAdminClaim.ts`.
- **[Low]** Added `active` unmount cleanup guard in `AdminAuthGuard.tsx`, monotonic `requestSeqRef` stale-response guard in `AdminDashboardClient.tsx`, dedicated suspended notice in `StatusCard.tsx`, `--email` flag-value check in `parseCliArgs`, and missing regression tests (`InvalidCursorError`, token revocation, suspension immunity, pagination, and `manual_mark_paid`/`reactivate_address` UI actions).
