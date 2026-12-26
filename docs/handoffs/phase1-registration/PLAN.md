# Implementation Plan — Phase 1 Day 2–3: Website Structure, Customer Registration Form & Firestore Registration Backend

- **Milestone:** Phase 1 — Day 2 & Day 3 (`docs/ROADMAP.md`)
- **Feature Slug:** `phase1-registration`
- **Status:** Awaiting Approval (Step 3 Gate)
- **Target Path:** `docs/handoffs/phase1-registration/PLAN.md`

---

## 1. Goal & Scope

### Goal
Build the responsive **Get Local Address** customer-facing website, minimal guest registration form, and fail-closed Cloud Functions + Firestore registration backend:
- Responsive landing page (`/`), customer registration page (`/register`), and guest registration status lookup/detail pages (`/status` and `/status/[id]`) in `frontend/` (Next.js App Router + Tailwind CSS).
- Server-authoritative `createRegistration` and `getRegistrationStatus` 2nd-gen Cloud Functions in `functions/` writing to and reading from `registrations/{registrationId}` in Cloud Firestore via Admin SDK.
- Mirrored strict client + server input validation, unguessable `statusToken` verification (`timingSafeEqual` against SHA-256 hash), sanitized non-PII status responses, and unchanged fail-closed `firestore.rules`.

### In-Scope (Day 2–3 Only)
1. **Website Structure & Navigation (`frontend/`)**
   - Shared site header (brand mark text, navigation links to `/`, `/register`, `/status`) and footer (configurable placeholder Mumbai hub & support details, placeholder pricing notice) in `frontend/src/app/layout.tsx` + lightweight shared layout components.
   - Landing page (`frontend/src/app/page.tsx`) presenting service overview, 3-step onboarding flow, configurable placeholder pricing/GST summary, and CTAs to `/register` and `/status`.
   - Centralized placeholder website/pricing copy config (`frontend/src/lib/siteConfig.ts`).
2. **Guest Registration Form & Status Views (`frontend/`)**
   - Registration page (`frontend/src/app/register/page.tsx`) + accessible form component (`frontend/src/components/RegistrationForm.tsx`) using the `modern-web-guidance` skill during Step 4 implementation.
   - Confirmed minimal registration fields:
     - `fullName` (required, trimmed, 2–100 chars)
     - `email` (required, trimmed, lowercased, valid email, max 254 chars)
     - `phone` (required, Indian `+91` 10-digit mobile starting with `6–9`, normalized to `+91XXXXXXXXXX`)
     - `notes` (optional, trimmed, max 500 chars)
   - Guest status lookup page (`frontend/src/app/status/page.tsx`) and status detail page (`frontend/src/app/status/[id]/page.tsx`) requiring no Firebase Auth sign-in in Phase 1.
   - Typed Cloud Functions HTTP client (`frontend/src/lib/registrationApi.ts`) reading `NEXT_PUBLIC_FUNCTIONS_BASE_URL` safely.
3. **Mirrored Client & Server Validation**
   - `frontend/src/lib/registrationValidation.ts` and `functions/src/registrationValidation.ts` (independent npm packages; no cross-package imports that break standalone Cloud Functions deployment) enforcing identical rules, normalization, bounded lengths, and explicit rejection of unexpected fields or status/pricing overrides.
4. **Cloud Functions Registration Backend & Firestore (`functions/`)**
   - `createRegistration` (`onRequest` POST): validates strict payload allowlist, computes authoritative placeholder pricing snapshot on the server, generates unique `registrationId` (`GLA-XXXXXXXX`) and random 32-byte `statusToken`, stores `statusTokenHash` (SHA-256) and `pending_payment` / `unpaid` / `pending_activation` status in `registrations/{registrationId}` via atomic `docRef.create(...)`, and returns `{ registrationId, statusToken, statusSummary }` once.
   - `getRegistrationStatus` (`onRequest` POST): validates `{ registrationId, statusToken }`, reads `registrations/{registrationId}` via Admin SDK, verifies `statusToken` against `statusTokenHash` using `crypto.timingSafeEqual`, and returns **strictly sanitized status fields** (never raw `email`, `phone`, `notes`, or `statusTokenHash`).
   - Explicit CORS handling (`ALLOWED_ORIGIN` from `functions/.env`, supporting comma-separated origins, defaulting safely to `http://localhost:3000` when unset) and method enforcement (`405` for unsupported methods).
5. **Fail-Closed Firestore Rules**
   - Keep `firestore.rules` strictly `allow read, write: if false;` so unauthenticated/client SDK code cannot read or mutate `registrations` directly.

### Explicitly Deferred (Out of Scope for Day 2–3)
- **Day 4–5 (Payments & Activation):** Razorpay order creation (`createRazorpayOrder`), Razorpay Checkout modal integration, server-side HMAC-SHA256 payment verification, idempotent webhook ingestion (`processed_webhooks`), payment state transitions to `paid`, and active Mumbai delivery address issuance/allocation (`addressStatus: "active"`).
- **Day 6–7 (Hardening & Launch):** Full end-to-end payment/webhook integration tests, rate-limiting/App Check hardening, `apphosting.yaml` / Firebase App Hosting deployment, custom domain/DNS, production `firebase deploy`.
- **Phase 2 (Operations & Automation):** Firebase Auth admin login & custom claims, Admin Dashboard, parcel intake/storage/dispatch management, WhatsApp Business API integration & templates.

---

## 2. Client Dependencies, Confirmed Decisions & Assumptions

Per `docs/PRODUCT.md` Section 3 and verified workspace setup:

| Dependency / Decision | Status for Day 2–3 | Notes |
| :--- | :--- | :--- |
| Firebase project & web SDK config (#6) | **Resolved (dev)** | Linked project `learner-4bc35` (`777525876234`), Firestore `(default)` (`FIRESTORE_NATIVE`) active in `asia-south1`, local gitignored `frontend/.env.local` and `functions/.env` present. |
| Registration form fields (#2) | **Confirmed (minimal set)** | Full Name, Email, Mobile/WhatsApp (`+91`), Optional Notes. |
| Customer access model | **Confirmed (guest)** | Guest registration + status view by Registration ID + `statusToken` (`/status/[id]`); no customer Firebase Auth sign-in in Phase 1. |
| Pricing & GST rules (#3) | **Placeholder** | Configurable placeholder registration fee (e.g., `₹999` base + `18% GST`) marked clearly in UI as provisional until client confirms final pricing. |
| Business logo & Mumbai hub copy (#1, #7) | **Placeholder** | Clean typography/wordmark and configurable placeholder Mumbai hub/support copy until final client branding and exact receiving address are provided. |
| Razorpay keys & webhook secret (#4) | **Deferred (Day 4–5)** | Unused in Day 2–3. |
| Custom domain & DNS (#5) | **Deferred (Day 7)** | Unused in Day 2–3. |
| WhatsApp Business templates (#8) | **Deferred (Phase 2)** | Unused in Day 2–3 (phone normalized to `+91XXXXXXXXXX` now for Phase 2 readiness). |

### Architectural Assumptions & Tradeoffs
- **Mirrored validation over shared package:** `frontend/` and `functions/` are intentionally independent npm packages (`firebase.json` deploys `source: "functions"` directly). Mirroring `registrationValidation.ts` in both packages with parity unit tests avoids symlink/workspace deployment failures while keeping validation identical.
- **Functions region vs Firestore region:** `frontend/.env.example` configures `NEXT_PUBLIC_FUNCTIONS_BASE_URL=http://127.0.0.1:5001/learner-4bc35/us-central1` (matching Cloud Functions v2 default `us-central1`), while Firestore `(default)` is provisioned in `asia-south1`. Day 2–3 functions remain standard 2nd-gen `onRequest` handlers (matching `health` in `functions/src/index.ts`). If production latency optimization to `asia-south1` is desired later, region config and `NEXT_PUBLIC_FUNCTIONS_BASE_URL` must be updated together.
- **Duplicate email/phone submissions in Day 2–3:** Because Day 2–3 registrations start in `pending_payment` and guests may abandon before paying, duplicate email/phone submissions are permitted to create new `pending_payment` records rather than locking out returning guests. Active-account deduplication (if needed) belongs with paid activation in Day 5+.
- **`POST` for `getRegistrationStatus`:** Sending `{ registrationId, statusToken }` in a `POST` JSON body (rather than URL query parameters on the Cloud Function endpoint) prevents bearer `statusToken` values from appearing in backend HTTP access logs. On the frontend, `/status/[id]?token=...` reads the token (and/or tab `sessionStorage`) and transmits it via `POST` to `getRegistrationStatus`.

---

## 3. Firestore Data Model (`registrations/{registrationId}`)

Collection: `registrations` (Document ID = `registrationId`, format `GLA-XXXXXXXX` using unambiguous uppercase alphanumeric characters `23456789ABCDEFGHJKLMNPQRSTUVWXYZ` via `crypto.randomInt`, created atomically with Firestore `docRef.create()` so collisions retry and never overwrite existing records).

| Field | Type | Set By | Day 2–3 Value / Rules |
| :--- | :--- | :--- | :--- |
| `registrationId` | `string` | Server | Same as document ID (`GLA-XXXXXXXX`) |
| `fullName` | `string` | Server (validated) | Trimmed, 2–100 chars |
| `email` | `string` | Server (validated) | Trimmed, lowercased, valid email, max 254 chars |
| `phone` | `string` | Server (validated) | Normalized E.164 `+91XXXXXXXXXX` (`[6-9]\d{9}`) |
| `notes` | `string \| null` | Server (validated) | Trimmed optional notes, max 500 chars, or `null` |
| `statusTokenHash` | `string` | Server | SHA-256 hex digest of 32-byte random `statusToken` (never returned) |
| `registrationStatus` | `string` | Server | `"pending_payment"` |
| `paymentStatus` | `string` | Server | `"unpaid"` |
| `addressStatus` | `string` | Server | `"pending_activation"` |
| `pricing` | `map` | Server | `{ currency: "INR", baseAmountPaise, gstPercent, gstAmountPaise, totalAmountPaise, isPlaceholder: true }` |
| `source` | `string` | Server | `"web_guest"` |
| `createdAt` | `Timestamp` | Server | `FieldValue.serverTimestamp()` |
| `updatedAt` | `Timestamp` | Server | `FieldValue.serverTimestamp()` |

*Note:* `firestore.indexes.json` requires no changes because `getRegistrationStatus` performs direct document reads by `registrationId`.

---

## 4. Security, Privacy & Validation Boundaries

1. **Fail-Closed `firestore.rules`:**
   - `firestore.rules` remains `allow read, write: if false;` across `{document=**}`. Client code never imports Firestore client writes/reads for `registrations`.
2. **Input Allowlist & Anti-Tampering:**
   - Both client and server validate `fullName`, `email`, `phone`, `notes`, and explicitly reject unknown keys (`registrationStatus`, `paymentStatus`, `addressStatus`, `pricing`, `statusTokenHash`, `mumbaiAddress`, etc.) with HTTP `400`.
   - `pricing` and status fields are always derived server-side.
3. **Unguessable `statusToken` & Constant-Time Check:**
   - `createRegistration` generates 32 random bytes (`base64url`), stores only its SHA-256 hash (`statusTokenHash`), and returns the raw `statusToken` once in the creation response.
   - `getRegistrationStatus` normalizes input `{ registrationId, statusToken }`, hashes the provided token, and compares against `statusTokenHash` via `crypto.timingSafeEqual`. Missing/invalid IDs and invalid tokens return a uniform `404` / `403` non-enumerable error message (`"Registration not found or invalid access token."`).
4. **Sanitized Status Projection (No Raw PII Leakage):**
   - `getRegistrationStatus` returns only:
     - `registrationId`
     - `displayName` (e.g., first name or masked name)
     - `maskedEmail` (e.g., `j***@example.com`)
     - `maskedPhone` (e.g., `+91 ******3210`)
     - `registrationStatus`, `paymentStatus`, `addressStatus`
     - `pricing` (`currency`, `baseAmountPaise`, `gstPercent`, `gstAmountPaise`, `totalAmountPaise`, `isPlaceholder`)
     - `createdAt`, `updatedAt` (ISO strings)
     - `mumbaiAddress: null` (populated only in Day 5+ when `addressStatus === "active"`)
   - Raw `email`, `phone`, `notes`, and `statusTokenHash` are **never** returned by `getRegistrationStatus`.
5. **PII-Safe Logging & Error Handling:**
   - Cloud Functions never log `req.body`, `email`, `phone`, `fullName`, `notes`, `statusToken`, or `statusTokenHash`, and never return stack traces or raw Firestore internals in HTTP responses.
6. **Strict Client/Server Secret Isolation:**
   - `frontend/` uses only `NEXT_PUBLIC_FUNCTIONS_BASE_URL` (plus existing `NEXT_PUBLIC_FIREBASE_*` and `NEXT_PUBLIC_USE_FIREBASE_EMULATOR`). No secrets are added to `frontend/`.

---

## 5. Impacted Files

### `functions/`
- **Create:** `functions/src/registrationValidation.ts` — pure validation, phone/email normalization, unexpected-field rejection, and `getRegistrationStatus` input validation.
- **Create:** `functions/src/registrationTypes.ts` — TypeScript types for registration records, pricing snapshot, and sanitized status DTO.
- **Create:** `functions/src/registrationHandlers.ts` — CORS helper, server pricing config reader, `createRegistrationHandler` and `getRegistrationStatusHandler` (dependency-injected for unit tests + Admin SDK Firestore adapter), PII masking helpers, token generation/hashing/`timingSafeEqual`.
- **Modify:** `functions/src/index.ts` — export `createRegistration` and `getRegistrationStatus` (`onRequest` 2nd-gen handlers) alongside existing `health`.
- **Modify:** `functions/.env.example` — document optional `REGISTRATION_BASE_FEE_PAISE` and `REGISTRATION_GST_PERCENT` placeholders (with safe defaults in code).
- **Create:** `functions/tests/registrationValidation.test.ts` — validation, normalization, bounds, and extra-field rejection tests.
- **Create:** `functions/tests/registrationHandlers.test.ts` — handler tests for creation, collision retry, token verification, timing-safe mismatch rejection, PII masking/non-exposure, CORS/method checks, and error safety.

### `frontend/`
- **Modify:** `frontend/src/app/layout.tsx` — update metadata and wrap pages in shared responsive Header/Footer shell.
- **Modify:** `frontend/src/app/globals.css` — base styles/focus-visible accessibility tokens if needed with Tailwind CSS v4.
- **Modify:** `frontend/src/app/page.tsx` — landing page (hero, 3-step How It Works, placeholder pricing/GST section, placeholder Mumbai hub copy, CTAs to `/register` and `/status`).
- **Create:** `frontend/src/lib/siteConfig.ts` — centralized placeholder branding, pricing/GST display calculation, and Mumbai hub placeholder copy.
- **Create:** `frontend/src/lib/registrationValidation.ts` — client mirror of server validation & normalization rules.
- **Create:** `frontend/src/lib/registrationApi.ts` — `fetch` wrapper for `createRegistration` and `getRegistrationStatus` using `NEXT_PUBLIC_FUNCTIONS_BASE_URL` + safe `sessionStorage` status-token helper.
- **Create:** `frontend/src/components/SiteHeader.tsx` & `frontend/src/components/SiteFooter.tsx` — responsive navigation and footer.
- **Create:** `frontend/src/components/RegistrationForm.tsx` — accessible client registration form (`modern-web-guidance` aligned), field-level & submit validation, loading/error states, redirect to `/status/[id]?token=...`.
- **Create:** `frontend/src/components/StatusCard.tsx` — sanitized registration status display + Day 4–5 payment placeholder notice + token-entry prompt when token is missing.
- **Create:** `frontend/src/app/register/page.tsx` — registration page hosting `RegistrationForm` and provisional pricing summary.
- **Create:** `frontend/src/app/status/page.tsx` — guest status lookup page (Registration ID + Status Access Token).
- **Create:** `frontend/src/app/status/[id]/page.tsx` — status view page reading ID/token and calling `getRegistrationStatus`.
- **Modify:** `frontend/.env.example` — keep existing `NEXT_PUBLIC_*` keys; document optional `NEXT_PUBLIC_REGISTRATION_BASE_FEE_INR` / `NEXT_PUBLIC_REGISTRATION_GST_PERCENT` only if needed for display parity (or keep purely in `siteConfig.ts`).
- **Create:** `frontend/tests/registrationValidation.test.ts` — validation parity tests matching `functions/` rules.
- **Create:** `frontend/tests/registrationApi.test.ts` — API client request/error/URL-building tests (mocked `fetch`, zero secret access).
- **Create:** `frontend/tests/siteConfig.test.ts` — placeholder pricing formatting & config tests.

### Unchanged by Design
- `firestore.rules` (kept fail-closed: `allow read, write: if false;`)
- `firestore.indexes.json`
- `firebase.json` & `.firebaserc`

---

## 6. Ordered Implementation Tasks (for `developer` — Step 4)

### Task 1: Backend Types, Validation & Pricing Helpers (`functions/`)
- Create `functions/src/registrationTypes.ts` and `functions/src/registrationValidation.ts`.
- Implement strict input parsing:
  - Reject non-object JSON payloads and unexpected keys.
  - Validate `fullName` (trimmed, 2–100 chars), `email` (trimmed, lowercased, valid email regex, <= 254 chars), `phone` (Indian 10-digit mobile starting `6–9`, allowing common `+91`/`91`/`0`/space/hyphen inputs and normalizing to `+91XXXXXXXXXX`), and optional `notes` (trimmed, <= 500 chars, normalized to `null` if blank).
  - Validate `getRegistrationStatus` input (`registrationId` matching `^GLA-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{8}$` and non-empty `statusToken`).

### Task 2: Cloud Functions Registration & Status Handlers (`functions/`)
- Create `functions/src/registrationHandlers.ts`:
  - Implement CORS handling using `ALLOWED_ORIGIN` (comma-separated allowlist, default `http://localhost:3000`, `OPTIONS` 204 preflight, `POST` only).
  - Implement server pricing calculation (`REGISTRATION_BASE_FEE_PAISE` default `99900`, `REGISTRATION_GST_PERCENT` default `18`, `isPlaceholder: true`).
  - Implement `createRegistrationHandler`: generate `GLA-XXXXXXXX` ID + 32-byte `statusToken`, hash with SHA-256 (`statusTokenHash`), atomically write via Firestore `docRef.create()` (retrying ID generation up to 3 times on `ALREADY_EXISTS`), and return HTTP `201` with `{ registrationId, statusToken, statusSummary }` (sanitized).
  - Implement `getRegistrationStatusHandler`: fetch doc by `registrationId`, verify `statusToken` via SHA-256 + `crypto.timingSafeEqual` (constant-length digest comparison), return HTTP `200` with sanitized DTO (masked email/phone, first/display name, statuses, pricing snapshot, timestamps, `mumbaiAddress: null`), or uniform `404`/`403` error when missing or invalid.
  - Ensure zero PII or secrets are logged on success or error paths.
- Update `functions/src/index.ts` to export `createRegistration` and `getRegistrationStatus`, and update `functions/.env.example`.

### Task 3: Frontend Site Config, Mirrored Validation & API Client (`frontend/`)
- Create `frontend/src/lib/siteConfig.ts` with configurable placeholder pricing (`₹999` + `18% GST`), placeholder Mumbai hub copy, and placeholder branding labels.
- Create `frontend/src/lib/registrationValidation.ts` mirroring `functions/src/registrationValidation.ts` rules exactly.
- Create `frontend/src/lib/registrationApi.ts` to call `${NEXT_PUBLIC_FUNCTIONS_BASE_URL}/createRegistration` and `${NEXT_PUBLIC_FUNCTIONS_BASE_URL}/getRegistrationStatus` via `POST`, parse structured validation errors safely, and provide a `sessionStorage` helper for the active tab's `{ registrationId, statusToken }`.

### Task 4: Website Shell, Landing Page, Registration Form & Status Screens (`frontend/`)
> **Mandatory for Step 4 (`developer`):** Consult and follow the `modern-web-guidance` skill before writing HTML/CSS/form components (semantic landmarks, label-input associations, `autoComplete`, `inputMode`, accessible validation errors, `aria-live` status updates, mobile responsiveness).
- Update `frontend/src/app/layout.tsx`, `frontend/src/app/globals.css`, and create `SiteHeader.tsx` & `SiteFooter.tsx`.
- Update `frontend/src/app/page.tsx` with responsive landing page sections (hero, 3-step How It Works, placeholder pricing/GST card, Mumbai hub placeholder notice, CTAs).
- Create `frontend/src/components/RegistrationForm.tsx` and `frontend/src/app/register/page.tsx`:
  - Minimal 4-field form (`Full Name`, `Email`, `Mobile / WhatsApp (+91)`, `Optional Notes`).
  - Client-side validation + server validation error mapping + double-submit lock + redirect to `/status/${registrationId}?token=${encodeURIComponent(statusToken)}`.
- Create `frontend/src/components/StatusCard.tsx`, `frontend/src/app/status/page.tsx`, and `frontend/src/app/status/[id]/page.tsx`:
  - Lookup form by Registration ID + Status Access Token.
  - Detail view displaying sanitized registration status, placeholder pricing summary, and clear Day 4–5 Razorpay checkout coming-next banner (or token input prompt if opened without a token).

### Task 5: Baseline Verification Prior to Step 5 (`tester`)
- Run `typecheck`, `lint`, `build`, and existing + new Vitest suites in both `functions/` and `frontend/`.

---

## 7. Test & Verification Plan (for `tester` — Step 5)

`tester` will write/verify tests and record outputs in `docs/handoffs/phase1-registration/TEST_REPORT.md`:

1. **Static & Build Verification**
   - `cd functions && npm run typecheck && npm run lint && npm run build`
   - `cd frontend && npm run typecheck && npm run lint && npm run build`
2. **Backend Unit Tests (`functions/tests/`)**
   - Validation & normalization: valid minimal payload, optional notes omitted/blank, Indian `+91` phone variants normalized to `+91XXXXXXXXXX`, invalid phones/emails/short names/oversized notes rejected, unexpected fields (`paymentStatus: "paid"`, `pricing`, unknown keys) rejected with `400`.
   - `createRegistrationHandler`: creates record with `pending_payment` / `unpaid` / `pending_activation`, stores `statusTokenHash` (never raw `statusToken`), computes server pricing regardless of client input, retries ID collision cleanly, returns `201` with sanitized summary + raw `statusToken` once, rejects non-`POST` (`405`), handles `OPTIONS` CORS preflight, logs no PII.
   - `getRegistrationStatusHandler`: returns `200` with sanitized DTO (masked email/phone, no raw `email`/`phone`/`notes`/`statusTokenHash`) when `registrationId` + `statusToken` match; returns uniform error on missing registration or invalid token; rejects malformed IDs (`400`).
3. **Frontend Unit Tests (`frontend/tests/`)**
   - Validation parity with `functions/` rules (`registrationValidation.test.ts`).
   - API client tests (`registrationApi.test.ts`) verifying `POST` requests to `NEXT_PUBLIC_FUNCTIONS_BASE_URL`, graceful network/400/404 handling, and zero non-`NEXT_PUBLIC_*` reads.
   - `siteConfig.test.ts` verifying placeholder fee + GST calculation and formatting.
4. **Firestore Rules & Emulator Integration Check**
   - Verify `firestore.rules` remains fail-closed (`allow read, write: if false;`).
   - If Java + Firestore/Functions Emulators are available in the test environment, run an end-to-end smoke check (`createRegistration` -> Firestore emulator doc created -> direct unauthenticated Firestore read/write denied with `PERMISSION_DENIED` -> `getRegistrationStatus` returns sanitized status). If emulator runtime is unavailable offline, document the exact environment restriction clearly.

---

## 8. Approval Gate

> **Human Approval Required (Step 3 of 9-Step Lifecycle):**
> Do **not** implement code, modify source files, or run `firebase deploy` until the user explicitly approves this `PLAN.md`.
