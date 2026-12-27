# Get Local Address — System Architecture

## Current Repository State

- **Phase:** Phase 1 Day 1–6 (`docs/handoffs/phase1-project-setup/`, `docs/handoffs/phase1-registration/`, `docs/handoffs/phase1-razorpay-payments/`, `docs/handoffs/phase1-integration-testing/`) and **Phase 2A** (`docs/handoffs/phase2-admin-dashboard/`) complete; Day 7 production deployment (`apphosting.yaml`, `firebase deploy`, custom domain/DNS) and Phase 2B/2C operations not yet implemented.
- **Configured Setup:** Root Firebase config (`firebase.json`, `firebase.test.json`, `.firebaserc` linked to `learner-4bc35`, fail-closed `firestore.rules`, `firestore.indexes.json`, root `package.json`), `frontend/` (Next.js App Router `/`, `/register`, `/status`, `/status/[id]`, `/admin/login`, `/admin`, `/admin/customers/[id]`, Razorpay Checkout UI, Admin Portal UI, Tailwind CSS, Vitest), `functions/` (2nd-gen TypeScript Cloud Functions `health`, `createRegistration`, `getRegistrationStatus`, `createRazorpayOrder`, `verifyRazorpayPayment`, `razorpayWebhook`, `adminListCustomers`, `adminGetCustomer`, `adminUpdateRegistrationStatus`, plus local CLI `setAdminClaim`, Vitest), `AGENTS.md`, `GEMINI.md`, `.agents/`, `docs/`, `.gitignore`.

## Technology Stack

| Component | Technology | Deployment / Host |
| :--- | :--- | :--- |
| Frontend | Next.js (TypeScript, Tailwind CSS) | Firebase App Hosting |
| Backend | Firebase Cloud Functions (TypeScript / Node.js) | Cloud Functions |
| Database | Cloud Firestore | Google Cloud / Firebase |
| Authentication | Firebase Authentication (Admin & customer access as needed) | Firebase Auth |
| Payment Gateway | Razorpay (Orders, Checkout, HMAC Signature & Webhooks) | External API |
| Messaging (Phase 2) | WhatsApp Business API / Provider | External API |
| Source Control | GitHub Single Repository (Monorepo) | GitHub |

## Monorepo Architecture Boundaries

```text
get-local-address/
├── frontend/                   # Next.js App Router + TypeScript + Tailwind CSS + Vitest
│   ├── src/app/                # Layout, Tailwind CSS, landing (`/`), `/register`, `/status`, `/status/[id]`, `/admin/login`, `/admin`, `/admin/customers/[id]`
│   ├── src/components/         # SiteHeader, SiteFooter, RegistrationForm, StatusCard, StatusDetailClient, admin/* (`AdminAuthGuard`, `AdminLoginClient`, `AdminDashboardClient`, `AdminCustomerDetailClient`)
│   ├── src/lib/                # firebase.ts (Auth + Emulator connection), siteConfig.ts, registrationValidation.ts, registrationApi.ts, razorpayCheckout.ts, adminApi.ts
│   └── tests/                  # Vitest + Testing Library DOM tests (firebase, siteConfig, registration*, razorpayCheckout, adminApi, Admin*)
├── functions/                  # Firebase Cloud Functions 2nd gen (TypeScript, Node 22 engine target) + Vitest
│   ├── src/                    # index.ts (public & admin HTTPS endpoints), adminAuth.ts, setAdminClaim.ts (CLI only), handlers, validation, types
│   └── tests/                  # Vitest unit suites + `emulator/` (Auth+Firestore Emulator & `firestore.rules` suites)
├── firebase.json               # Functions, Firestore rules/indexes, and Emulator Suite config
├── firebase.test.json          # Isolated Auth (`127.0.0.1:9199`) + Firestore (`127.0.0.1:8189`) test emulator ports for `npm run test:emulator`
├── .firebaserc                 # Linked Firebase project (`learner-4bc35`)
├── firestore.rules             # Fail-closed baseline (`allow read, write: if false;`) across all 4 collections
├── firestore.indexes.json      # Composite indexes (`registrations` status/createdAt, `admin_audit_logs` registrationId/createdAt)
├── package.json                # Local `firebase-tools` devDependency & monorepo check scripts
├── docs/                       # Product, Architecture, Roadmap, Setup Guide, Workflow & Handoffs (`docs/handoffs/`)
└── .agents/                    # Antigravity custom agents & skills
```

### Architectural Invariants
1. **Strict Client/Server Split for Payments & State:**
   - `frontend/` submits validated registration input to backend Cloud Functions/endpoints and opens Razorpay Checkout with a server-created `order_id`.
   - `functions/` owns all privileged writes: registration status updates, Razorpay order creation, HMAC-SHA256 payment verification, idempotent webhook ingestion, Mumbai address assignment, and Phase 2 parcel/WhatsApp triggers.
2. **Idempotent Webhook Processing & Suspended Address Immunity:**
   - Razorpay webhook handlers verify `x-razorpay-signature` using raw request body bytes + `RAZORPAY_WEBHOOK_SECRET` and record processed event/payment IDs transactionally in `processed_webhooks/{eventId}` so retries/duplicates never double-process or corrupt status.
   - `activatePaymentFromCheckout` and `processRazorpayWebhookEvent` short-circuit on `paymentStatus === "paid" || registrationStatus === "paid"` (`"ignored_already_paid"` on delayed webhook when `addressStatus === "suspended"`) so checkout replays and delayed webhooks cannot reactivate an admin-suspended address.
3. **Firebase Security Rules & Admin Auth:**
   - `firestore.rules` remains strictly fail-closed (`allow read, write: if false;`) across `registrations`, `razorpay_orders`, `processed_webhooks`, and `admin_audit_logs`, even for callers carrying `{ admin: true }` custom claims. All admin data access flows through Cloud Functions (`adminListCustomers`, `adminGetCustomer`, `adminUpdateRegistrationStatus`).
   - Admin endpoints verify `Authorization: Bearer <Firebase ID Token>` via `getAuth().verifyIdToken(token, true)` (`checkRevoked = true`, returning `401` on missing/invalid/revoked tokens) and enforce strict `decoded.admin === true` (`403` otherwise), omitting `statusTokenHash` from DTOs and writing immutable `admin_audit_logs/{logId}` entries with zero raw customer PII. Local `setAdminClaim` CLI revokes refresh tokens when `--revoke` is supplied.

## Testing & Quality Assurance Scope

Per specification Section 8:
- Registration form validation (client + server parity)
- Successful & unsuccessful submissions
- Firestore record creation & status transitions
- Razorpay order creation, payment success & failure paths
- Server-side HMAC signature verification
- Webhook processing & duplicate/replayed event idempotency
- Post-deploy production/staging smoke checks

## Architecture Change Log

| Date | Change | Approved Plan | Notes |
| :--- | :--- | :--- | :--- |
| 2026-12-19 | Initialized Get Local Address AI workflow & baseline architecture from Technical Scope PDF | Setup | Monorepo template (`frontend/` and `functions/` not yet created) |
| 2026-12-19 | Scaffolded Phase 1 Day 1 monorepo (`frontend/`, `functions/`, `firebase.json`, `.firebaserc`, default-deny `firestore.rules`, `health` endpoint) | `docs/handoffs/phase1-project-setup/PLAN.md` | Verified via `typecheck`, `lint`, `build`, Vitest (6/6), and read-only review (`Approved`); live emulator JAR download pending online run |
| 2026-12-26 | Linked Firebase project `learner-4bc35` + Web App; implemented Phase 1 Day 2–3 website (`/`, `/register`, `/status`, `/status/[id]`), mirrored validation, and `createRegistration` / `getRegistrationStatus` writing to `registrations/{registrationId}` | `docs/handoffs/phase1-registration/PLAN.md` | Verified via `typecheck`, `lint`, `build`, Vitest (`18/18` functions, `12/12` frontend), and review (`Approved`); live emulator smoke check pending online run |
| 2026-12-26 | Implemented Phase 1 Day 4–5 Razorpay workflow (`createRazorpayOrder`, `verifyRazorpayPayment`, raw-body `razorpayWebhook` with `processed_webhooks` + `razorpay_orders` lookup), confirmed `₹499 + 18% GST = ₹588.82` pricing, and Mumbai address activation (`Suite GLA-XXXXXXXX`) | `docs/handoffs/phase1-razorpay-payments/PLAN.md` | Verified via `typecheck`, `lint`, `build`, Vitest (`30/30` functions, `15/15` frontend), and review (`Approved`); Day 6 live emulator & Razorpay Test Mode check pending |
| 2026-12-26 | Added Phase 1 Day 6 integration suites (`functions/tests/emulator/` via `firebase.test.json` + `@firebase/rules-unit-testing`, and `frontend/tests/` React DOM tests via `@testing-library/react` + `jsdom`) | `docs/handoffs/phase1-integration-testing/PLAN.md` | Verified `58/58` tests passing (`30` backend unit, `23` frontend unit/DOM, `5` live Firestore Emulator/rules) and review (`Approved`) |
| 2026-12-27 | Implemented Phase 2A (`adminAuth`, `setAdminClaim` CLI with token revocation, `adminListCustomers`, `adminGetCustomer`, `adminUpdateRegistrationStatus`, `admin_audit_logs`, composite `firestore.indexes.json`, suspended-address payment/webhook immunity, Auth Emulator `9199`, and `/admin/*` UI + suspended `StatusCard`) | `docs/handoffs/phase2-admin-dashboard/PLAN.md` | Verified `typecheck`, `lint`, `build`, `84/84` passing (`44` backend unit, `33` frontend unit/DOM, `7` Auth+Firestore Emulator & rules), and read-only review (`Approved`) |
