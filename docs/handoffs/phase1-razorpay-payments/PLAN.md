# Implementation Plan — Phase 1 Day 4–5: Razorpay Order Creation, Checkout Integration, HMAC Verification, Idempotent Webhooks & Mumbai Address Activation

- **Milestone:** Phase 1 — Day 4 & Day 5 (`docs/ROADMAP.md`)
- **Feature Slug:** `phase1-razorpay-payments`
- **Status:** Awaiting Approval (Step 3 Gate)
- **Target Path:** `docs/handoffs/phase1-razorpay-payments/PLAN.md`

---

## 1. Goal & Scope

### Goal
Complete the server-authoritative Razorpay payment workflow and automated Mumbai delivery address activation for **Get Local Address**:
- Update registration fee pricing from placeholder `₹999` (`99900` paise) to the confirmed **₹499 + 18% GST** (`49900` paise base + `8982` paise GST = `58882` paise = `₹588.82`), configurable via `REGISTRATION_BASE_FEE_PAISE` and `REGISTRATION_GST_PERCENT`.
- Implement three 2nd-gen Cloud Functions in `functions/`:
  - `createRazorpayOrder` (`POST`)
  - `verifyRazorpayPayment` (`POST`)
  - `razorpayWebhook` (`POST`)
- Integrate Razorpay Standard Checkout (`https://checkout.razorpay.com/v1/checkout.js`) into the Next.js status view (`StatusDetailClient.tsx` / `StatusCard.tsx`) so customers pay the server-enforced amount, verify payment server-side via HMAC-SHA256, and see their active Mumbai delivery address (`Suite <registrationId>, <MUMBAI_HUB_ADDRESS>`) upon verified payment.
- Keep `firestore.rules` strictly fail-closed (`allow read, write: if false;`).

### In-Scope (Day 4–5 Only)
1. **Confirmed Pricing Update (`functions/` & `frontend/`)**
   - Update backend default pricing (`DEFAULT_BASE_FEE_PAISE = 49900`, `DEFAULT_GST_PERCENT = 18`, `gstAmountPaise = 8982`, `totalAmountPaise = 58882`) in `functions/src/registrationHandlers.ts`, `functions/src/registrationTypes.ts` (`PricingSnapshot.isPlaceholder: boolean`, defaulting to `false`), and `functions/.env.example`.
   - Update frontend pricing in `frontend/src/lib/siteConfig.ts` (`49900` base + `18%` GST = `₹588.82`, `isPlaceholder: false`) and update copy on `frontend/src/app/page.tsx`, `frontend/src/app/register/page.tsx`, and `frontend/src/components/StatusCard.tsx`.
2. **Server-Side Razorpay Order Creation (`createRazorpayOrder`)**
   - `POST` endpoint validating `{ registrationId, statusToken }` (`validateStatusLookupInput`), verifying `statusToken` via `verifyStatusToken` (`timingSafeEqual`), rejecting already-paid registrations with `409 Conflict`, reading authoritative `pricing.totalAmountPaise` and `pricing.currency` from `registrations/{registrationId}`, calling Razorpay Orders REST API (`https://api.razorpay.com/v1/orders` with HTTP Basic auth; dependency-injected for unit testing), persisting `razorpayOrderId` on `registrations/{registrationId}` and creating `razorpay_orders/{orderId}` lookup doc in Firestore, and returning `{ keyId, orderId, amountPaise, currency, registrationId }`.
3. **Server-Side Checkout HMAC Verification & Atomic Activation (`verifyRazorpayPayment`)**
   - `POST` endpoint validating `{ registrationId, statusToken, razorpay_order_id, razorpay_payment_id, razorpay_signature }`, verifying `statusToken` via `timingSafeEqual`, confirming `razorpay_order_id === stored.razorpayOrderId`, verifying HMAC-SHA256 of `${razorpay_order_id}|${razorpay_payment_id}` with `RAZORPAY_KEY_SECRET` using `crypto.timingSafeEqual`, and atomically updating `registrations/{registrationId}` inside a Firestore transaction (`registrationStatus: "paid"`, `paymentStatus: "paid"`, `addressStatus: "active"`, `mumbaiAddress: "Suite <registrationId>, <MUMBAI_HUB_ADDRESS>"`) without overwriting if already active.
4. **Idempotent Razorpay Webhook Handler (`razorpayWebhook`)**
   - `POST` endpoint verifying `x-razorpay-signature` over `req.rawBody` bytes (`Buffer`) with `RAZORPAY_WEBHOOK_SECRET` using `crypto.timingSafeEqual` (never over parsed `req.body`), enforcing transactional idempotency in `processed_webhooks/{eventId}`, resolving `registrationId` via `razorpay_orders/{orderId}`, handling `payment.captured` / `order.paid` (idempotent activation without overwriting an already-active address or `paidAt`), and handling `payment.failed` (marking `paymentStatus: "failed"` only if not already paid).
5. **Frontend Razorpay Checkout & Active Address Display (`frontend/`)**
   - Extend `frontend/src/lib/registrationApi.ts` with `createRazorpayOrderRequest` and `verifyRazorpayPaymentRequest`.
   - Add a lightweight, testable Razorpay Checkout loader (`frontend/src/lib/razorpayCheckout.ts`) to load `checkout.js` and open the payment modal.
   - Update `StatusCard.tsx` and `StatusDetailClient.tsx` to render the Pay / Retry Payment flow for unpaid/failed registrations, call `verifyRazorpayPaymentRequest` on Razorpay `handler`, display non-destructive failure/dismissal feedback, and render the activated Mumbai delivery address with a copy-to-clipboard control once `addressStatus === "active"`.
   - Update `RegistrationForm.tsx` / `/register` / `/` copy to reflect live Razorpay payment flow.

### Explicitly Deferred (Out of Scope for Day 4–5)
- **Day 6–7 (Hardening & Launch):** Full end-to-end integration test suite & bug bash, `apphosting.yaml` / Firebase App Hosting setup, `firebase deploy`, custom domain/DNS, and production smoke verification.
- **Phase 2 (Operations & Automation):** Firebase Authentication & Admin Dashboard, parcel intake/storage/dispatch endpoints, and WhatsApp Business API notifications/templates.

---

## 2. Client Dependencies, Confirmed Decisions & Assumptions

Per `docs/PRODUCT.md` Section 3 and confirmed Day 4–5 product decisions:

| Dependency / Decision | Status for Day 4–5 | Details |
| :--- | :--- | :--- |
| Registration fee & GST (#3) | **Confirmed** | **₹499 + 18% GST** (`49900` paise base + `8982` paise GST = `58882` paise = `₹588.82`), configurable via `REGISTRATION_BASE_FEE_PAISE` and `REGISTRATION_GST_PERCENT`. |
| Razorpay credentials (#4) | **Env-configured** | `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET` configured in `functions/.env` (documented in `functions/.env.example`) so test/live keys can be dropped in directly. Endpoints return `503` cleanly if required Razorpay credentials are not configured. |
| Mumbai delivery address format (#7) | **Confirmed format + configurable hub** | `Suite <registrationId>, <MUMBAI_HUB_ADDRESS>`, configurable via `MUMBAI_HUB_ADDRESS` env var with safe placeholder default (`"Get Local Address Receiving Hub, Andheri West, Mumbai, Maharashtra 400053 (Placeholder Street Address)"`) until exact street address is provided. |
| Custom domain & DNS (#5) | **Deferred (Day 7)** | Excluded from Day 4–5. |
| WhatsApp Business API (#8) | **Deferred (Phase 2)** | Excluded from Day 4–5. |

### Architectural Assumptions & Edge-Case Decisions
1. **Authoritative amount per registration:** `createRazorpayOrder` always reads `pricing.totalAmountPaise` and `pricing.currency` directly from the stored `registrations/{registrationId}` document—never from the client request and never recomputed at checkout if a registration was created prior to a fee change.
2. **Public `keyId` delivery:** `frontend/` never reads `RAZORPAY_KEY_ID` via `NEXT_PUBLIC_*` or any secret env var; `createRazorpayOrder` returns `keyId` (`RAZORPAY_KEY_ID`) alongside `orderId` and `amountPaise` so `frontend/` continues to rely solely on `NEXT_PUBLIC_FUNCTIONS_BASE_URL`.
3. **No raw PII in Razorpay order notes or API responses:** `createRazorpayOrder` sends only `receipt: registrationId` and `notes: { registrationId }` to Razorpay (no raw `email`, `phone`, or `fullName`) and returns only `{ keyId, orderId, amountPaise, currency, registrationId }`.
4. **Retry / multiple orders per unpaid registration:** If a user cancels or fails checkout and clicks Pay again, `createRazorpayOrder` creates a fresh Razorpay order, updates `registrations/{registrationId}.razorpayOrderId` to the latest `orderId`, and writes a new `razorpay_orders/{orderId}` lookup document without deleting prior `razorpay_orders/{oldOrderId}` documents so delayed webhooks for an earlier order still resolve safely and never double-activate.
5. **Dual confirmation (`verifyRazorpayPayment` + `razorpayWebhook`):** Whichever arrives first atomically transitions the registration to `paid` / `active` and assigns `mumbaiAddress`. The second arrival detects the already-active state inside the Firestore transaction and succeeds idempotently without regenerating or overwriting `mumbaiAddress` or `paidAt`.
6. **Legacy `isPlaceholder` compatibility:** `getRegistrationStatus` and `StatusCard.tsx` continue accepting `pricing.isPlaceholder: boolean` cleanly so any pre-Day-4 test records remain readable while new Day 4–5 records set `isPlaceholder: false`.

---

## 3. Firestore Data Model Extensions

All collections remain strictly inaccessible to clients under `firestore.rules` (`allow read, write: if false;`) and are read/written exclusively via Firebase Admin SDK inside `functions/`.

### 3.1 `registrations/{registrationId}` (Extended Fields)
Existing Day 2–3 fields remain unchanged; status unions and payment fields expand to:
- `registrationStatus`: `"pending_payment" | "paid"`
- `paymentStatus`: `"unpaid" | "failed" | "paid"`
- `addressStatus`: `"pending_activation" | "active"`
- `pricing`: `{ currency: "INR", baseAmountPaise, gstPercent, gstAmountPaise, totalAmountPaise, isPlaceholder: boolean }`
- `razorpayOrderId?: string | null` — latest server-created Razorpay order ID (`order_...`)
- `razorpayPaymentId?: string | null` — verified Razorpay payment ID (`pay_...`)
- `paymentVerifiedVia?: "checkout_hmac" | "webhook" | null` — source of first verified activation
- `paidAt?: Timestamp | string | null` — server timestamp when first marked paid
- `mumbaiAddress?: string | null` — `"Suite <registrationId>, <MUMBAI_HUB_ADDRESS>"` set only upon verified payment activation

### 3.2 `razorpay_orders/{orderId}` (Lookup Collection)
Created atomically alongside updating `registrations/{registrationId}.razorpayOrderId` so `razorpayWebhook` can resolve `orderId -> registrationId` via direct document lookup without requiring composite indexes:
- `orderId`: `string` (Document ID, e.g. `order_...`)
- `registrationId`: `string` (`GLA-XXXXXXXX`)
- `amountPaise`: `number` (authoritative integer paise)
- `currency`: `"INR"`
- `createdAt`: `Timestamp` (`FieldValue.serverTimestamp()`)

### 3.3 `processed_webhooks/{eventId}` (Transactional Idempotency Ledger)
Created inside the same `db.runTransaction(...)` that applies or skips the registration state transition:
- `eventId`: `string` (Document ID; derived from `x-razorpay-event-id` header, sanitized for Firestore doc ID safety, or SHA-256 hex of `req.rawBody` if header is absent)
- `event`: `string` (e.g. `"payment.captured"`, `"order.paid"`, `"payment.failed"`)
- `orderId`: `string | null`
- `paymentId`: `string | null`
- `registrationId`: `string | null`
- `outcome`: `"activated" | "already_active" | "marked_failed" | "ignored_already_paid" | "ignored_untracked_order" | "ignored_amount_mismatch" | "ignored_event"`
- `processedAt`: `Timestamp` (`FieldValue.serverTimestamp()`)

*Note:* `firestore.indexes.json` requires no additions because all lookups (`registrations/{id}`, `razorpay_orders/{orderId}`, `processed_webhooks/{eventId}`) are direct document reads by ID.

---

## 4. Security, Payment Integrity & Privacy Boundaries

1. **Fail-Closed `firestore.rules`:** Keep `allow read, write: if false;` unchanged across `{document=**}`.
2. **Secret Isolation:** `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, and `RAZORPAY_KEY_ID` live strictly in `functions/` environment variables (`functions/.env`). `frontend/` never holds Razorpay secrets or `NEXT_PUBLIC_RAZORPAY_*` keys.
3. **Timing-Safe Signature & Token Verification:**
   - Both `createRazorpayOrder` and `verifyRazorpayPayment` verify `statusToken` against `statusTokenHash` using existing `verifyStatusToken` (`crypto.timingSafeEqual`).
   - `verifyRazorpayPayment` computes `createHmac("sha256", keySecret).update(`${razorpay_order_id}|${razorpay_payment_id}`).digest()` (32 bytes), validates `razorpay_signature` as strict 64-char hex (`Buffer.from(sig, "hex")`, 32 bytes), and compares with `crypto.timingSafeEqual`.
   - `razorpayWebhook` computes `createHmac("sha256", webhookSecret).update(req.rawBody).digest()` using raw `Buffer` bytes (`req.rawBody`)—**never** `JSON.stringify(req.body)`—and compares against `x-razorpay-signature` (64-char hex) via `crypto.timingSafeEqual`.
4. **Input Allowlists & Tamper Prevention:**
   - `createRazorpayOrder` rejects unexpected fields (e.g., `amount`, `amountPaise`, `currency`, `registrationStatus`) with `400`.
   - `verifyRazorpayPayment` allows only `["registrationId", "statusToken", "razorpay_order_id", "razorpay_payment_id", "razorpay_signature"]` and requires `razorpay_order_id === stored.razorpayOrderId`.
5. **Webhook Amount/Currency & State-Transition Guards:**
   - On `payment.captured` / `order.paid`, if webhook payload includes `amount` / `currency`, verify `amount === registration.pricing.totalAmountPaise` (or `amount_paid === totalAmountPaise` for `order.paid`) and `currency === registration.pricing.currency` before activating.
   - `payment.failed` only sets `paymentStatus: "failed"` when `paymentStatus !== "paid"` and `registrationStatus !== "paid"` (never downgrades a paid registration).
6. **PII & Secret-Safe Logging:**
   - Never log `req.body`, `req.rawBody`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `x-razorpay-signature`, `razorpay_signature`, `statusToken`, `email`, `phone`, `fullName`, or `mumbaiAddress`.
   - Return generic, safe error messages (`400`, `401`, `404`, `409`, `500`, `503`) without internal stack traces or Razorpay secret details.

---

## 5. Impacted Files

### `functions/`
- **Modify:** `functions/src/registrationTypes.ts` — expand `RegistrationStatus`, `PaymentStatus`, `AddressStatus`, `PricingSnapshot` (`isPlaceholder: boolean`), `RegistrationRecord` (optional Razorpay & payment fields), `SanitizedRegistrationStatus` (optional safe `razorpayOrderId` if helpful, or keep DTO stable + `mumbaiAddress`), plus payment payload/order/webhook types.
- **Modify:** `functions/src/registrationValidation.ts` — add `validateVerifyPaymentInput` (strict allowlist + format validation for `registrationId`, `statusToken`, `razorpay_order_id`, `razorpay_payment_id`, `razorpay_signature`).
- **Modify:** `functions/src/registrationHandlers.ts` — update default pricing (`49900`, `18%`, `isPlaceholder: false`) and export shared helpers (`applyCors`, `parseRequestBody`, `getHeaderValue`, `verifyStatusToken`, `toSanitizedStatus`, `toIsoString`) needed by payment handlers without duplicating logic.
- **Create:** `functions/src/paymentHandlers.ts` — implement:
  - `formatMumbaiAddress(registrationId, env)`
  - `RazorpayOrderClient` interface + default `fetch` adapter (`https://api.razorpay.com/v1/orders`, Basic auth)
  - `PaymentStore` interface + `createFirestorePaymentStore()` (Admin SDK transactional operations for order persistence, payment verification activation, and webhook idempotency)
  - `verifyRazorpaySignatureHex(payload: string | Buffer, signatureHex: string, secret: string): boolean` (`timingSafeEqual`)
  - `createRazorpayOrderHandler(getStore, createOrder, env)`
  - `verifyRazorpayPaymentHandler(getStore, env)`
  - `razorpayWebhookHandler(getStore, env)`
- **Modify:** `functions/src/index.ts` — export `createRazorpayOrder`, `verifyRazorpayPayment`, and `razorpayWebhook` via `onRequest`.
- **Modify:** `functions/.env.example` — update `REGISTRATION_BASE_FEE_PAISE=49900`, add `MUMBAI_HUB_ADDRESS` placeholder, and document `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`.
- **Modify:** `functions/tests/registrationValidation.test.ts` — add tests for `validateVerifyPaymentInput`.
- **Modify:** `functions/tests/registrationHandlers.test.ts` — update default pricing assertions (`49900` / `8982` / `58882` / `isPlaceholder: false`).
- **Create:** `functions/tests/paymentHandlers.test.ts` — comprehensive unit tests covering order creation, 409 already-paid guard, missing credentials (`503`), HMAC verification success/failure/tampered orderId, raw-body webhook signature verification, duplicate webhook idempotency, `order.paid` + `payment.captured` race without overwriting `mumbaiAddress`, and `payment.failed` guard on already-paid registrations.

### `frontend/`
- **Modify:** `frontend/src/lib/siteConfig.ts` — update pricing helper to default `49900` paise + `18%` GST (`58882` total, `isPlaceholder: false`) and update copy for active payment/hub wording.
- **Modify:** `frontend/src/lib/registrationValidation.ts` — add `VerifyPaymentInput` / `validateVerifyPaymentInput` if needed or keep payment request types cleanly typed in `registrationApi.ts`.
- **Modify:** `frontend/src/lib/registrationApi.ts` — add `CreateRazorpayOrderResponse`, `VerifyRazorpayPaymentInput`, `createRazorpayOrderRequest`, and `verifyRazorpayPaymentRequest`.
- **Create:** `frontend/src/lib/razorpayCheckout.ts` — minimal client script loader for `https://checkout.razorpay.com/v1/checkout.js` and typed `openRazorpayCheckout` wrapper (dependency-injectable for unit testing).
- **Modify:** `frontend/src/app/page.tsx` & `frontend/src/app/register/page.tsx` — display confirmed **₹499 + 18% GST = ₹588.82** pricing (remove "Provisional Placeholder" / "coming next in Phase 1" copy; keep Mumbai hub address clearly noted as issued after payment).
- **Modify:** `frontend/src/components/RegistrationForm.tsx` — update submit CTA text (`"Continue to Payment"`).
- **Modify:** `frontend/src/components/StatusCard.tsx` & `frontend/src/components/StatusDetailClient.tsx` — integrate Pay / Retry Payment button, Razorpay Checkout modal launch, server-side `verifyRazorpayPaymentRequest` handoff, loading/failure/dismissal states, and active Mumbai Delivery Address card with copy-to-clipboard button.
- **Modify:** `frontend/tests/siteConfig.test.ts` — update assertions for `49900` + `18%` = `58882` (`₹588.82`) and `isPlaceholder: false`.
- **Modify:** `frontend/tests/registrationApi.test.ts` — add tests for `createRazorpayOrderRequest` and `verifyRazorpayPaymentRequest` (including `409` / `400` / `502` / network failure handling).
- **Create:** `frontend/tests/razorpayCheckout.test.ts` — unit tests for checkout option mapping and script-load/dismiss/payment-handler wiring using mocked `window.Razorpay`.

### Unchanged by Design
- `firestore.rules` (strictly `allow read, write: if false;`)
- `firestore.indexes.json`
- `firebase.json` & `.firebaserc`
- `frontend/.env.example` (no new `NEXT_PUBLIC_*` vars needed; `NEXT_PUBLIC_FUNCTIONS_BASE_URL` covers the new Cloud Functions endpoints)

---

## 6. Ordered Implementation Tasks (for `developer` — Step 4)

### Task 1: Confirmed Pricing & Extended Payment Types/Validation (`functions/`)
- Update `functions/src/registrationTypes.ts` with `"paid"`, `"failed"`, `"active"`, `PricingSnapshot.isPlaceholder: boolean`, optional Razorpay/payment/address fields on `RegistrationRecord`, and request/response/webhook types.
- Update `functions/src/registrationHandlers.ts` to use `DEFAULT_BASE_FEE_PAISE = 49900`, `isPlaceholder: false`, and export shared HTTP/token/status helpers (`applyCors`, `parseRequestBody`, `getHeaderValue`, `verifyStatusToken`, `toSanitizedStatus`, `toIsoString`).
- Add `validateVerifyPaymentInput` to `functions/src/registrationValidation.ts` enforcing exact keys and non-empty string bounds.
- Update `functions/.env.example` with `REGISTRATION_BASE_FEE_PAISE=49900`, `MUMBAI_HUB_ADDRESS`, and Razorpay key placeholders.

### Task 2: Razorpay Order Creation, HMAC Verification & Idempotent Webhook Handlers (`functions/`)
- Create `functions/src/paymentHandlers.ts`:
  - Implement `verifyRazorpaySignatureHex` using `crypto.createHmac("sha256", secret)` and `crypto.timingSafeEqual` with strict 64-char hex validation.
  - Implement `formatMumbaiAddress(registrationId, env)` producing `Suite ${registrationId}, ${hubAddress}` with safe fallback hub string when `MUMBAI_HUB_ADDRESS` is unset.
  - Implement `createFirestorePaymentStore()` with transactional methods:
    - `saveRazorpayOrder({ registrationId, orderId, amountPaise, currency })` -> updates `registrations/{registrationId}` (`razorpayOrderId`, `updatedAt`) and writes `razorpay_orders/{orderId}` inside a transaction/batch.
    - `activatePaymentFromCheckout({ registrationId, orderId, paymentId, mumbaiAddress })` -> transactionally reads `registrations/{registrationId}`, verifies `razorpayOrderId === orderId`, returns existing record if already `paid`/`active`, otherwise sets `paid` / `paid` / `active` + `mumbaiAddress` + `razorpayPaymentId` + `paymentVerifiedVia: "checkout_hmac"` + `paidAt`.
    - `processRazorpayWebhookEvent({ eventId, event, orderId, paymentId, amountPaise, currency, mumbaiAddress })` -> transactionally checks `processed_webhooks/{eventId}` first (returning duplicate immediately if present), looks up `razorpay_orders/{orderId}` -> `registrations/{registrationId}`, validates amount/currency on capture/order.paid, activates idempotently if not already active (or marks `paymentStatus: "failed"` on `payment.failed` only if not paid), and writes `processed_webhooks/{eventId}` atomically.
  - Implement `createRazorpayOrderHandler`, `verifyRazorpayPaymentHandler`, and `razorpayWebhookHandler` (note: `razorpayWebhookHandler` requires `Buffer.isBuffer(req.rawBody)` and never falls back to `req.body` for signature computation).
- Export `createRazorpayOrder`, `verifyRazorpayPayment`, and `razorpayWebhook` in `functions/src/index.ts`.

### Task 3: Frontend Pricing, API Client & Checkout Helper (`frontend/`)
- Update `frontend/src/lib/siteConfig.ts` to default `49900` + `18%` GST (`58882` paise, `isPlaceholder: false`).
- Update `frontend/src/lib/registrationApi.ts` with `createRazorpayOrderRequest` and `verifyRazorpayPaymentRequest`.
- Create `frontend/src/lib/razorpayCheckout.ts` to load Razorpay `checkout.js` safely in browser environments and invoke `new window.Razorpay(...)` with injected `loadScript` / `RazorpayCtor` support for unit tests.

### Task 4: Frontend Pages & Status Payment UI (`frontend/`)
> **Mandatory for Step 4 (`developer`):** Consult and follow the `modern-web-guidance` skill before editing UI/HTML/CSS components (accessible button states, `aria-live` payment feedback, copy-to-clipboard feedback, keyboard/mobile usability).
- Update `frontend/src/app/page.tsx`, `frontend/src/app/register/page.tsx`, and `frontend/src/components/RegistrationForm.tsx` for confirmed `₹499 + 18% GST = ₹588.82` copy and live Razorpay payment flow.
- Update `frontend/src/components/StatusCard.tsx` and `frontend/src/components/StatusDetailClient.tsx`:
  - Show status badges cleanly (`pending_payment`, `paid`, `failed`, `active`).
  - When `paymentStatus !== "paid"` and `statusToken` is loaded: provide a **Pay & Activate Address** button (or **Retry Payment** when `paymentStatus === "failed"`), invoke `createRazorpayOrderRequest` -> Razorpay Checkout modal -> `verifyRazorpayPaymentRequest`, and update UI exclusively from the server response.
  - When `addressStatus === "active"` and `mumbaiAddress` is present: display the Mumbai delivery address clearly with a one-click Copy Address button.

### Task 5: Baseline Static & Unit Checks Prior to Step 5 (`tester`)
- Run `typecheck`, `lint`, `build`, and Vitest suites across both `functions/` and `frontend/`.

---

## 7. Test & Verification Plan (for `tester` — Step 5)

`tester` will write/run tests and record observed outputs in `docs/handoffs/phase1-razorpay-payments/TEST_REPORT.md`:

1. **Static & Build Verification**
   - `cd functions && npm run typecheck && npm run lint && npm run build`
   - `cd frontend && npm run typecheck && npm run lint && npm run build`
2. **Backend Payment & Webhook Unit Tests (`functions/tests/`)**
   - Pricing & validation: `getServerPricingConfig()` defaults to `49900` + `18%` (`8982` GST, `58882` total, `isPlaceholder: false`); `validateVerifyPaymentInput()` rejects extra keys, malformed IDs, and missing signature fields (`400`).
   - `createRazorpayOrderHandler`:
     - Rejects invalid `statusToken` / missing registration (`404`), non-`POST` (`405`), missing Razorpay env config (`503`), and already-paid registrations (`409`).
     - Reads authoritative `pricing.totalAmountPaise` from Firestore (even if record has custom/legacy pricing), invokes injected Razorpay order client with Basic auth, stores `razorpayOrderId` + `razorpay_orders/{orderId}`, and returns `{ keyId, orderId, amountPaise, currency, registrationId }` without secrets or raw PII.
   - `verifyRazorpayPaymentHandler`:
     - Rejects invalid `statusToken` (`404`), mismatched `razorpay_order_id` (`400`/`409`), and bad/tampered HMAC signature (`400`).
     - Valid HMAC-SHA256 signature atomically sets `registrationStatus: "paid"`, `paymentStatus: "paid"`, `addressStatus: "active"`, and `mumbaiAddress: "Suite <registrationId>, <MUMBAI_HUB_ADDRESS>"`.
     - Re-verifying an already-paid registration succeeds idempotently without overwriting `mumbaiAddress` or `paidAt`.
   - `razorpayWebhookHandler`:
     - Verifies `x-razorpay-signature` strictly against `req.rawBody` `Buffer` (tests explicitly verify signature mismatch fails if `rawBody` differs from parsed `req.body` or is missing).
     - `payment.captured` and `order.paid` activate registration via `razorpay_orders/{orderId}` lookup and write `processed_webhooks/{eventId}`.
     - Duplicate/replayed `eventId` returns `200` without mutating registration or overwriting `mumbaiAddress`.
     - Amount/currency mismatch in webhook payload does not activate registration.
     - `payment.failed` sets `paymentStatus: "failed"` for unpaid registrations, and leaves already-paid registrations untouched (`paid` / `active`).
3. **Frontend Unit Tests (`frontend/tests/`)**
   - `siteConfig.test.ts`: verifies `49900` + `18%` = `58882` (`₹588.82`) and `isPlaceholder: false`.
   - `registrationApi.test.ts`: verifies `createRazorpayOrderRequest` and `verifyRazorpayPaymentRequest` request URLs/bodies and structured `400`/`409`/`502`/`0` error handling.
   - `razorpayCheckout.test.ts`: verifies checkout modal invocation options, `handler` forwarding, and dismissal/failure callbacks with mocked `window.Razorpay`.
4. **Firestore Rules & Emulator Verification**
   - Confirm `firestore.rules` remains `allow read, write: if false;`.
   - If Java + Firebase Emulator Suite is runnable in the test environment, run an end-to-end emulator smoke check across `createRegistration` -> `createRazorpayOrder` (mocked/test Razorpay) -> `verifyRazorpayPayment` / `razorpayWebhook` -> `getRegistrationStatus` + denied direct Firestore access; otherwise document the exact emulator runtime blocker in `TEST_REPORT.md`.

---

## 8. Approval Gate

> **Human Approval Required (Step 3 of 9-Step Lifecycle):**
> Do **not** implement code, modify source files, or run `firebase deploy` until the user explicitly approves this `PLAN.md`.
