# Implementation Plan — Phase 1 Day 6: Integration Testing & Bug Fixing

- **Milestone:** Phase 1 — Day 6 (`docs/ROADMAP.md`)
- **Feature Slug:** `phase1-integration-testing`
- **Status:** Awaiting Approval (Step 3 Gate)
- **Target Path:** `docs/handoffs/phase1-integration-testing/PLAN.md`

---

## 1. Goal & Scope

### Goal
Verify end-to-end integration of **Get Local Address** Phase 1 across real Cloud Firestore persistence/transactions, fail-closed `firestore.rules`, HMAC-SHA256 payment/webhook flows, and interactive Next.js client components—and fix any bugs uncovered before moving to Day 7 production deployment:
- Exercise real `createFirestoreRegistrationStore()` and `createFirestorePaymentStore()` against the **Firebase Firestore Emulator** (`FIRESTORE_EMULATOR_HOST`, `firebase emulators:exec --only firestore`) using a deterministic local Razorpay order stub and real HMAC-SHA256 signatures.
- Verify `firestore.rules` fail-closed isolation (`allow read, write: if false;`) against unauthenticated and authenticated non-admin callers on `registrations`, `razorpay_orders`, and `processed_webhooks`.
- Add a React DOM test harness (`jsdom`, `@vitejs/plugin-react`, `@testing-library/react`, `@testing-library/jest-dom`) to `frontend/` and test `RegistrationForm.tsx`, `StatusCard.tsx`, and `StatusDetailClient.tsx` interactively.
- Fix any real Firestore transaction, timestamp, error-mapping, or React UI state bugs uncovered during integration testing prior to `TEST_REPORT.md` and `REVIEW.md`.

### In-Scope (Day 6 Only)
1. **Backend Emulator & Rules Vitest Harness (`functions/`)**
   - Separate `test:emulator` Vitest configuration (`functions/vitest.emulator.config.ts`) and script (`npm run test:emulator` in `functions/package.json` and root `package.json`) so regular `npm test` remains fast, in-memory, and offline-safe.
   - Exclude `tests/**/*.emulator.test.ts` from `functions/vitest.config.ts` and include `vitest.emulator.config.ts` in `functions/tsconfig.typecheck.json`.
   - Add `@firebase/rules-unit-testing` (and `firebase` client SDK if required by peer dependencies) as `devDependencies` in `functions/package.json` for `firestore.rules` verification (or document direct Firestore Emulator REST/client SDK fallback if peer conflicts occur).
2. **Real Firestore Store & Handler Integration Suite (`functions/tests/emulator/firestoreStores.emulator.test.ts`)**
   - Test `createFirestoreRegistrationStore()` + `createRegistrationHandler` / `getRegistrationStatusHandler` against real Firestore Emulator documents and `FieldValue.serverTimestamp()` / `Timestamp` conversion.
   - Test `RegistrationIdConflictError` (`docRef.create()` `ALREADY_EXISTS` gRPC error handling in `isAlreadyExistsError`).
   - Test `createFirestorePaymentStore()` + `createRazorpayOrderHandler`, `verifyRazorpayPaymentHandler`, and `razorpayWebhookHandler` against real Firestore transactions (`razorpay_orders/{orderId}`, `registrations/{registrationId}`, `processed_webhooks/{eventId}`), including retry orders, idempotency, `order.paid` / `payment.captured` / `payment.failed`, amount/currency mismatch, and invalid HMAC rejection.
3. **Fail-Closed `firestore.rules` Isolation Suite (`functions/tests/emulator/firestoreRules.emulator.test.ts`)**
   - Confirm unauthenticated and authenticated non-admin reads, queries/lists, creates, updates, and deletes to `registrations`, `razorpay_orders`, and `processed_webhooks` (including seeded records) fail with `PERMISSION_DENIED`.
4. **Frontend React DOM Integration Suite (`frontend/`)**
   - Install `devDependencies` only: `@testing-library/react`, `@testing-library/jest-dom`, `@vitejs/plugin-react`, `jsdom`.
   - Configure `frontend/vitest.config.ts` with `@vitejs/plugin-react`, `environmentMatchGlobs` (keeping `.test.ts` in `node` and `.test.tsx` in `jsdom`), and `tests/setupDom.ts` (with `@testing-library/jest-dom/vitest` and explicit `afterEach(cleanup)` since Vitest `globals` is off).
   - Add component integration suites for `RegistrationForm.tsx`, `StatusCard.tsx`, and `StatusDetailClient.tsx`.
5. **Bug Fixing & Verification Gate**
   - Fix only verified bugs uncovered by the emulator or React component suites (surgical edits only; no speculative refactoring).
   - Provide an optional manual Razorpay Test Mode verification checklist for when `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET` are supplied in `functions/.env`.

### Explicitly Deferred (Out of Scope for Day 6)
- **Day 7 (Production Deployment):** `apphosting.yaml`, Blaze billing upgrade, `firebase deploy`, custom domain/DNS configuration, and live production smoke checks.
- **Phase 2 (Operations & Automation):** Firebase Authentication admin login/claims, admin dashboard routes, parcel intake/storage/dispatch collections, and WhatsApp Business API integration/templates.
- **Live Razorpay API calls inside automated tests:** Automated CI/emulator tests must remain deterministic without requiring live/test Razorpay credentials in `functions/.env`.

---

## 2. Client Dependencies, Environment Assumptions & Tradeoffs

Per `docs/PRODUCT.md` Section 3 and verified repository environment state:

| Dependency / Environment Item | Day 6 Status | Plan Handling |
| :--- | :--- | :--- |
| Razorpay Test Mode keys (`RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`) | **Not yet populated in `functions/.env`** | Automated `test:emulator` suite injects synthetic test secrets into handler `env` and uses a deterministic `RazorpayOrderClient` stub with real HMAC-SHA256 signing (`node:crypto`). Live Test Mode checkout is covered by an optional manual checklist once keys are added. |
| Java & Firebase CLI | **Available** (OpenJDK `21.0.11`, local `firebase-tools` `13.35.1`) | `firebase emulators:exec --only firestore` runs locally; first online execution populates `~/.cache/firebase/emulators` (~Firestore emulator JAR). |
| Firebase project mode for emulators | **`.firebaserc` has `learner-4bc35`** | Use an explicit offline-safe project ID (e.g. `demo-get-local-address` or `learner-4bc35` with `FIRESTORE_EMULATOR_HOST` enforced) and `--config` pointing to root `firebase.json` so `npm --prefix functions run test:emulator` works from either repo root or `functions/`. |
| Mumbai hub street address & copy (`docs/PRODUCT.md` #1, #7) | **Placeholder default active** | Keep existing `DEFAULT_MUMBAI_HUB_ADDRESS` behavior; no product copy changes unless a bug is found. |

### Key Technical Risks & Edge Cases to Verify
1. **Firestore Transaction Read-Before-Write & Error Codes:** In-memory test doubles in Day 1–5 do not enforce Firestore's strict "all `tx.get()` calls before any `tx.set()`/`tx.update()`" rule or gRPC `ALREADY_EXISTS` error shape (`code === 6`). Running `createFirestoreRegistrationStore` and `createFirestorePaymentStore` against the real Firestore Emulator validates both `docRef.create` collision retries and `processRazorpayWebhookEvent` / `activatePaymentFromCheckout` / `saveRazorpayOrder` transactions.
2. **Emulator Parallel File Isolation:** Running multiple Vitest emulator test files concurrently against a single Firestore Emulator instance causes cross-file `clearFirestore()` races. Configure `fileParallelism: false` in `functions/vitest.emulator.config.ts` and clear collections deterministically in `beforeEach`.
3. **Vitest `globals: false` Cleanup in React Testing Library:** `frontend/vitest.config.ts` does not enable `globals: true`, so `@testing-library/react` automatic `cleanup()` will not self-register. `frontend/tests/setupDom.ts` must explicitly call `afterEach(() => cleanup())` to prevent DOM state leaking across tests.
4. **React 19 Compatibility:** `frontend/package.json` uses `react@^19.0.0` and `react-dom@^19.0.0`; install `@testing-library/react@^16.2.0` (React 19 compatible) and keep `npm --prefix frontend run typecheck`, `lint`, and `build` passing cleanly.

---

## 3. Security, Payment Integrity & Privacy Checks

- **Zero weakening of `firestore.rules`:** `firestore.rules` stays strictly `allow read, write: if false;`. Rules tests verify denial (`PERMISSION_DENIED`) for both unauthenticated callers and authenticated non-admin UIDs across `registrations`, `razorpay_orders`, and `processed_webhooks`.
- **Real HMAC-SHA256 & Raw-Body Checks:** Emulator webhook tests sign raw `Buffer` payloads (`req.rawBody`) with `createHmac("sha256", webhookSecret)` and verify both timing-safe rejection on modified bytes/signatures and idempotent replay handling via `processed_webhooks/{eventId}`.
- **No Secret/PII Leakage in Frontend:** Keep all Razorpay secrets strictly inside `functions/` tests; `frontend/` component tests mock `registrationApi` / `razorpayCheckout` (or `fetch` / `window.Razorpay`) without introducing any `NEXT_PUBLIC_*` secrets.

---

## 4. Ordered Tasks & Impacted Files

### Task 1: Backend Emulator & Rules Test Harness (`functions/` + root `package.json`)
- **Modify:** `functions/package.json`
  - Add `"test:emulator"` script invoking `firebase emulators:exec --only firestore --config ../firebase.json --project demo-get-local-address "npx vitest run --config vitest.emulator.config.ts"` (adjusting flags if needed when invoked via `npx` / root `package.json` so both `npm --prefix functions run test:emulator` and `npm run test:emulator` resolve `firebase.json` cleanly).
  - Add `devDependencies`: `@firebase/rules-unit-testing` (and `firebase` if peer dependency check requires it).
- **Modify:** `package.json`
  - Add `"test:emulator": "npm --prefix functions run test:emulator"`.
- **Modify:** `functions/vitest.config.ts`
  - Add `exclude: ["tests/**/*.emulator.test.ts"]` so `npm test` remains fast and offline-safe.
- **Create:** `functions/vitest.emulator.config.ts`
  - Configure `environment: "node"`, `include: ["tests/**/*.emulator.test.ts"]`, `fileParallelism: false`, and an emulator-friendly `testTimeout` (e.g. `20000`).
- **Modify:** `functions/tsconfig.typecheck.json`
  - Include `"vitest.emulator.config.ts"` so `npm --prefix functions run typecheck` checks the new config.

### Task 2: Real Firestore Store & Handler Integration Suite (`functions/`)
- **Create:** `functions/tests/emulator/firestoreStores.emulator.test.ts`
  - Initialize Firebase Admin (`initializeApp({ projectId })` guarded by `getApps()`) connected via `FIRESTORE_EMULATOR_HOST`, clearing `registrations`, `razorpay_orders`, and `processed_webhooks` before each test.
  - **Registration cases (`createFirestoreRegistrationStore`):**
    1. `createRegistrationHandler` persists `registrations/{id}` with real `FieldValue.serverTimestamp()` fields (`createdAt`, `updatedAt`), SHA-256 `statusTokenHash`, and confirmed `49900 + 8982 = 58882` pricing (`isPlaceholder: false`).
    2. Direct duplicate `createRegistration` call on the same `registrationId` throws `RegistrationIdConflictError` against real Firestore `ALREADY_EXISTS`.
    3. `getRegistrationStatusHandler` reads Firestore `Timestamp` values back through `mapSnapshotToRegistrationRecord` + `toIsoString`, verifies `statusToken`, and omits `statusTokenHash` and raw PII.
  - **Payment & Webhook cases (`createFirestorePaymentStore`):**
    4. `createRazorpayOrderHandler` (with deterministic stub `RazorpayOrderClient`) atomically updates `registrations/{id}.razorpayOrderId` and writes `razorpay_orders/{orderId}`.
    5. `verifyRazorpayPaymentHandler` with valid HMAC-SHA256 atomically transitions to `paid` / `active`, sets `paymentVerifiedVia: "checkout_hmac"`, `paidAt` (`Timestamp`), and `mumbaiAddress`; second verification call is idempotent and preserves original `paidAt` and `mumbaiAddress`.
    6. `verifyRazorpayPaymentHandler` rejects mismatched `razorpay_order_id` or bad HMAC signature with `400` and leaves Firestore unpaid/pending.
    7. `createRazorpayOrderHandler` rejects an already-paid registration with `409 Conflict` (`AlreadyPaidError`).
    8. `razorpayWebhookHandler` with raw `Buffer` `rawBody` and valid `x-razorpay-signature`:
       - `payment.captured` activates an unpaid registration (`paymentVerifiedVia: "webhook"`, `mumbaiAddress` set) and writes `processed_webhooks/{eventId}` (`outcome: "activated"`).
       - Replaying the same `x-razorpay-event-id` returns `200 { status: "already_processed" }` without modifying Firestore state.
       - `order.paid` with a new `eventId` after `checkout_hmac` activation records `outcome: "already_active"` and preserves `paymentVerifiedVia: "checkout_hmac"`, `paidAt`, and `mumbaiAddress`.
       - `payment.failed` marks an unpaid registration `paymentStatus: "failed"` (`outcome: "marked_failed"`), allows creating a retry order (`razorpay_orders/{orderId2}`) and later activating via `payment.captured`, and ignores `payment.failed` on an already-paid registration (`outcome: "ignored_already_paid"`).
       - `payment.captured` with tampered amount/currency records `outcome: "ignored_amount_mismatch"` and keeps registration unpaid.

### Task 3: Fail-Closed `firestore.rules` Isolation Suite (`functions/`)
- **Create:** `functions/tests/emulator/firestoreRules.emulator.test.ts`
  - Load `firestore.rules` via `@firebase/rules-unit-testing` (`initializeTestEnvironment`) against the running Firestore Emulator (`FIRESTORE_EMULATOR_HOST`).
  - Seed sample documents in `registrations`, `razorpay_orders`, and `processed_webhooks` using `withSecurityRulesDisabled`.
  - Assert `assertFails(...)` (`PERMISSION_DENIED`) for **unauthenticated** (`unauthenticatedContext()`) and **authenticated non-admin** (`authenticatedContext("user_123")`) contexts across:
    - `getDoc` / `getDocs` (read & list) on all three collections
    - `setDoc` (create), `updateDoc` (update), and `deleteDoc` (delete) on all three collections

### Task 4: Frontend React DOM Test Harness (`frontend/`)
- **Modify:** `frontend/package.json`
  - Add `devDependencies`: `@testing-library/react`, `@testing-library/jest-dom`, `@vitejs/plugin-react`, `jsdom`.
- **Modify:** `frontend/vitest.config.ts`
  - Register `react()` plugin from `@vitejs/plugin-react`.
  - Set `include: ["tests/**/*.test.{ts,tsx}"]`, `environment: "node"`, `environmentMatchGlobs: [["tests/**/*.test.tsx", "jsdom"]]`, and `setupFiles: ["./tests/setupDom.ts"]`.
- **Create:** `frontend/tests/setupDom.ts`
  - Import `@testing-library/jest-dom/vitest` and register `afterEach(() => { if (typeof document !== "undefined") cleanup(); })`.

### Task 5: Frontend Component Integration Suite (`frontend/`)
- **Create:** `frontend/tests/RegistrationForm.test.tsx`
  - Mock `next/navigation` (`useRouter`) and `@/lib/registrationApi` (`createRegistrationRequest`, `saveStatusTokenForSession`, preserving real `RegistrationApiError`).
  - Verify:
    1. Field validation on blur (only after dirty/non-empty) and on submit (`aria-invalid="true"`, inline `Error:` messages, `role="alert"` summary).
    2. Focus management moves focus to the first invalid field (`fullName`, `email`, `phone`, or `notes`).
    3. Server `400` `RegistrationApiError` maps `fieldErrors` back onto fields and focuses the first server-errored field; generic errors show a safe alert without losing inputs.
    4. Valid submission calls `createRegistrationRequest`, stores `{ registrationId, statusToken }` via `saveStatusTokenForSession` (or verifies `sessionStorage`), and calls `router.push("/status/<registrationId>")`.
- **Create:** `frontend/tests/StatusCardAndDetail.test.tsx`
  - Mock `next/navigation` (`useParams`), `@/lib/registrationApi` functions (preserving real `RegistrationApiError` and sessionStorage helpers or mocking cleanly), and `@/lib/razorpayCheckout` (`openRazorpayCheckout`), plus `navigator.clipboard.writeText` for copy tests.
  - Verify:
    1. `StatusDetailClient` without a session token renders the `Verify Status Access` form, validates invalid input, submits valid token to `getRegistrationStatusRequest`, persists token to `sessionStorage`, and reveals `StatusCard`.
    2. `StatusCard` + `StatusDetailClient` Pay / Retry flow: clicking Pay calls `createRazorpayOrderRequest` -> `openRazorpayCheckout` -> `onSuccess` -> `verifyRazorpayPaymentRequest` -> updates view to active Mumbai address.
    3. `onFailure` followed by `onDismiss` preserves the error alert (`role="alert"`) instead of overwriting it with the dismissal info banner, resets button from `"Processing Payment..."` back to `"Retry Payment (...)"`, and refreshes registration status.
    4. Pure `onDismiss` without failure shows the dismissal `role="status"` message and re-enables payment.
    5. `createRazorpayOrderRequest` `409 Conflict` automatically refreshes status via `getRegistrationStatusRequest`, renders the active Mumbai address, and clears `paymentFeedback`.
    6. `Copy Address` writes `registration.mumbaiAddress` to `navigator.clipboard.writeText` and announces `"Copied"` (and `"Copy failed"` on clipboard rejection) inside `role="status"`.

### Task 6: Bug-Fix Pass & Full Verification Gate
- Run all automated suites (`typecheck`, `lint`, `build`, `npm test`, and `npm run test:emulator`).
- Fix any confirmed defects uncovered by real Firestore Emulator transactions or React DOM tests before `tester` records `docs/handoffs/phase1-integration-testing/TEST_REPORT.md` and `reviewer` records `REVIEW.md`.

---

## 5. Verification & Acceptance Criteria

1. **Offline Unit & Component Suites (`npm test`, `typecheck`, `lint`, `build`):**
   - `npm run typecheck && npm run lint && npm run build && npm test` passes with zero errors, preserving all existing `functions/` (30) and `frontend/` (15) unit tests plus the new React component tests.
2. **Firestore Emulator & Rules Suite (`npm run test:emulator`):**
   - `npm run test:emulator` boots the Firestore Emulator via `firebase emulators:exec --only firestore`, runs all `functions/tests/emulator/*.emulator.test.ts` tests against `FIRESTORE_EMULATOR_HOST`, and exits `0` cleanly (requires local Java 21 and cached/online Firestore emulator JAR).
3. **Optional Manual Razorpay Test Mode Checklist (if client/test keys are placed in `functions/.env`):**
   - Start `npm run emulators` + `npm --prefix frontend run dev`.
   - Submit `/register`, pay with Razorpay Test Mode UPI/card on `/status/[id]`, confirm `verifyRazorpayPayment` activates `Suite GLA-XXXXXXXX`, and send a duplicate test webhook payload to confirm `already_processed` idempotency.
4. **Handoff Gate:**
   - Stop after saving `PLAN.md` for **Step 3 human approval** before installing packages, writing tests, or editing any code.
