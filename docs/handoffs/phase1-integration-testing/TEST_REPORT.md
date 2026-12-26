# Test Report — Phase 1 Day 6: Integration Testing & Bug Fixing

- **Milestone:** Phase 1 — Day 6 (`docs/ROADMAP.md`)
- **Feature Slug:** `phase1-integration-testing`
- **Plan:** `docs/handoffs/phase1-integration-testing/PLAN.md`
- **Date:** 2026-12-26
- **Environment:** macOS, `node` `v26.7.0`, `npm` `11.19.0`, OpenJDK `21.0.11`, local `firebase-tools` `13.35.1`

---

## 1. Summary

| Check | Scope | Command | Result | Notes |
| :--- | :--- | :--- | :--- | :--- |
| Typecheck | `functions/` & `frontend/` | `npm run typecheck` | Pass | `tsc -p tsconfig.typecheck.json` & `tsc --noEmit` exited `0` |
| Lint | `functions/` & `frontend/` | `npm run lint` | Pass | ESLint exited `0` across all source & test files |
| Production Build | `functions/` & `frontend/` | `npm run build` | Pass | `functions` compiled to `lib/`; `next build` generated all 6 routes cleanly |
| Offline Unit Tests (`functions/`) | Validation, handlers, payments | `npm --prefix functions test` | Pass (30/30) | 4 test files (`health`, `registrationValidation`, `registrationHandlers`, `paymentHandlers`) |
| Unit & React DOM Tests (`frontend/`) | Config, validation, API, checkout, UI | `npm --prefix frontend test` | Pass (23/23) | 7 test files including `RegistrationForm.test.tsx` (3) and `StatusCardAndDetail.test.tsx` (5) in `jsdom` |
| Firestore Emulator & Rules (`functions/`) | Real Admin SDK transactions & `firestore.rules` | `npm run test:emulator` | Pass (5/5) | 2 test files (`firestoreStores.emulator.test.ts` + `firestoreRules.emulator.test.ts`) on `127.0.0.1:8189` |

**Total automated tests verified after final edit:** **58/58 passed** (30 backend unit + 23 frontend unit/DOM + 5 live Firestore Emulator/rules integration).

---

## 2. Integration Test Coverage

### Live Firestore Emulator & Security Rules (`npm run test:emulator` — 5/5 passed)
- **`functions/tests/emulator/firestoreStores.emulator.test.ts` (3 tests):**
  - Real `createFirestoreRegistrationStore()` persistence with `FieldValue.serverTimestamp()`, SHA-256 `statusTokenHash`, `49900 + 8982 = 58882` pricing, `ALREADY_EXISTS` collision throwing `RegistrationIdConflictError`, and `getRegistrationStatusHandler` `Timestamp` -> ISO conversion + non-PII DTO projection.
  - Real `createFirestorePaymentStore()` transactional flow: `createRazorpayOrderHandler` (with deterministic alphanumeric stub `RazorpayOrderClient`) writing `razorpay_orders/{orderId}` + `registrations/{id}.razorpayOrderId`, rejecting tampered HMAC (`400`), activating `paid`/`paid`/`active` + `Suite GLA-...` on valid HMAC, rejecting subsequent order creation with `409 Conflict`, and processing `order.paid` webhook idempotently (`already_active`) without overwriting `paidAt`.
  - Full webhook failure/retry lifecycle: `payment.failed` -> `marked_failed`, retry order creation (`order_retry_2`), `ignored_amount_mismatch`, `payment.captured` -> `activated`, replayed `x-razorpay-event-id` -> `already_processed`, and late `payment.failed` -> `ignored_already_paid` preserving `paid` / `active`.
- **`functions/tests/emulator/firestoreRules.emulator.test.ts` (2 tests, 30 assertions):**
  - Verified `firestore.rules` (`allow read, write: if false;`) via `@firebase/rules-unit-testing` across `registrations`, `razorpay_orders`, and `processed_webhooks` for both **unauthenticated** and **authenticated non-admin** (`user_123`) callers across `getDoc`, `getDocs`, `setDoc`, `updateDoc`, and `deleteDoc` (all rejected with `PERMISSION_DENIED`).

### Frontend React DOM Integration (`npm --prefix frontend test` — 23/23 passed, including 8 DOM tests)
- **`frontend/tests/RegistrationForm.test.tsx` (3 tests):**
  - Blur-after-edit validation, submit alert + focus routing to first invalid input, server `400` `fieldErrors` mapping + focus routing, normalized payload submission, `sessionStorage` token storage, and `router.push("/status/<id>")`.
- **`frontend/tests/StatusCardAndDetail.test.tsx` (5 tests):**
  - Manual token verification form when `sessionStorage` is empty, Checkout success updating UI to Active Mumbai Delivery Address, `onFailure` + `onDismiss` preserving error alert (`role="alert"`) and resetting to `"Retry Payment"`, pure `onDismiss` info status + `409` auto-refresh to active Mumbai address, and `Copy Address` clipboard write + `"Copied"` / `"Copy failed"` `role="status"` announcements.

---

## 3. Observations & Fixes During Day 6
- **Dedicated emulator test ports (`firebase.test.json`):** Port `8080` was occupied by another local process on `localhost`; added root `firebase.test.json` (`127.0.0.1:8189`, hub `4411`, logging `4511`) so `npm run test:emulator` runs deterministically without touching `firebase.json` dev ports.
- **Vitest 3.2 `environmentMatchGlobs` deprecation:** Replaced deprecated `environmentMatchGlobs` in `frontend/vitest.config.ts` with `// @vitest-environment jsdom` in `.test.tsx` files, eliminating Vitest deprecation warnings.
- **Stub order ID format:** Caught and aligned the emulator test stub order ID (`order_emu_${receipt.replace(/-/g, "")}`) with `RAZORPAY_ID_REGEX` (`^[A-Za-z0-9_]{6,64}$`).

---

## 4. Scope & Remaining Day 7 Prerequisites
- Live Razorpay Test Mode API/webhook calls require populating `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET` in `functions/.env` (optional manual smoke check prior to Day 7 deploy).
- No application source code defects were uncovered during live Firestore Emulator transactions or React DOM integration testing.
