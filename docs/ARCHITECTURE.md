# Get Local Address — System Architecture

## Current Repository State

- **Phase:** Phase 1 Day 1–3 complete (`docs/handoffs/phase1-project-setup/`, `docs/handoffs/phase1-registration/`); Day 4–5 Razorpay checkout/webhooks, Day 7 deployment, and Phase 2 operations not yet implemented.
- **Configured Setup:** Root Firebase config (`firebase.json`, `.firebaserc` linked to `learner-4bc35`, fail-closed `firestore.rules`, `firestore.indexes.json`, root `package.json`), `frontend/` (Next.js App Router `/`, `/register`, `/status`, `/status/[id]`, Tailwind CSS, Vitest), `functions/` (2nd-gen TypeScript Cloud Functions `health`, `createRegistration`, `getRegistrationStatus`, Vitest), `AGENTS.md`, `GEMINI.md`, `.agents/`, `docs/`, `.gitignore`.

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
│   ├── src/app/                # Layout, Tailwind CSS, landing (`/`), `/register`, `/status`, `/status/[id]`
│   ├── src/components/         # SiteHeader, SiteFooter, RegistrationForm, StatusCard, StatusDetailClient
│   ├── src/lib/                # firebase.ts, siteConfig.ts, mirrored registrationValidation.ts, registrationApi.ts
│   └── tests/                  # Vitest tests (firebase, siteConfig, registrationValidation, registrationApi)
├── functions/                  # Firebase Cloud Functions 2nd gen (TypeScript, Node 22 engine target) + Vitest
│   ├── src/                    # index.ts (`health`, `createRegistration`, `getRegistrationStatus`), handlers, validation, types
│   └── tests/                  # Vitest tests (health, registrationValidation, registrationHandlers)
├── firebase.json               # Functions, Firestore rules/indexes, and Emulator Suite config
├── .firebaserc                 # Linked Firebase project (`learner-4bc35`)
├── firestore.rules             # Default-deny baseline (`allow read, write: if false;`)
├── firestore.indexes.json      # Empty baseline index configuration
├── package.json                # Local `firebase-tools` devDependency & monorepo check scripts
├── docs/                       # Product, Architecture, Roadmap, Setup Guide, Workflow & Handoffs (`docs/handoffs/`)
└── .agents/                    # Antigravity custom agents & skills
```

### Architectural Invariants
1. **Strict Client/Server Split for Payments & State:**
   - `frontend/` submits validated registration input to backend Cloud Functions/endpoints and opens Razorpay Checkout with a server-created `order_id`.
   - `functions/` owns all privileged writes: registration status updates, Razorpay order creation, HMAC-SHA256 payment verification, idempotent webhook ingestion, Mumbai address assignment, and Phase 2 parcel/WhatsApp triggers.
2. **Idempotent Webhook Processing:**
   - Razorpay webhook handlers verify `x-razorpay-signature` using raw request body bytes + `RAZORPAY_WEBHOOK_SECRET` and record processed event/payment IDs transactionally in Firestore so retries/duplicates never double-process or corrupt status.
3. **Firebase Security Rules & Admin Auth:**
   - Client Firestore access (if any direct reads are used) must strictly isolate user-owned records and forbid client writes to `payment_status`, `address_status`, or admin collections. Phase 2 admin operations require verified Firebase Auth + admin custom claim/role checks.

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
