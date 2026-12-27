# Get Local Address — Roadmap & Progress

## Current Phase
- **Phase 2A — Admin Authentication & Customer Dashboard** — *Done* (awaiting Step 9 final sign-off)
- **Next Milestones:** Plan Phase 1 Day 7 (`Production Deployment & Final Testing` — Blaze billing check, `apphosting.yaml`, Cloud Functions + App Hosting deploy, Razorpay Test/Live credentials, custom domain/DNS) and/or Phase 2B (`Parcel Intake & Storage Management`).

## Phase 1 — Initial Product Launch (Target: 7 Working Days)

| Activity / Feature | Status | Target Day | Handoff / Notes |
| :--- | :--- | :---: | :--- |
| AI Workflow, Guardrails & Docs | Done | Day 0 | `AGENTS.md`, `GEMINI.md`, `.agents/`, `docs/` |
| Project Setup, Firebase Config & Monorepo Scaffold | Done | Day 1 | `docs/handoffs/phase1-project-setup/` — Next.js + Tailwind (`frontend/`), 2nd-gen Cloud Functions (`functions/`), `firebase.json`, default-deny `firestore.rules` |
| Website Structure & Registration Form | Done | Day 2 | `docs/handoffs/phase1-registration/` — Responsive `/`, `/register`, `/status`, `/status/[id]` + mirrored validation |
| Backend Functions & Firestore Integration | Done | Day 3 | `docs/handoffs/phase1-registration/` — `createRegistration` & `getRegistrationStatus` (`registrations/{id}`), SHA-256 `statusTokenHash`, sanitized DTO |
| Razorpay Order Creation & Checkout Integration | Done | Day 4 | `docs/handoffs/phase1-razorpay-payments/` — `createRazorpayOrder`, `₹499 + 18% GST` (`₹588.82`), `checkout.js` modal integration |
| Payment Verification & Webhook Integration | Done | Day 5 | `docs/handoffs/phase1-razorpay-payments/` — `verifyRazorpayPayment`, raw-body `razorpayWebhook`, `processed_webhooks` idempotency, `Suite GLA-XXXXXXXX` activation |
| Integration Testing & Bug Fixing | Done | Day 6 | `docs/handoffs/phase1-integration-testing/` — 30 backend unit + 23 frontend unit/DOM + 5 live Firestore Emulator & `firestore.rules` tests (`58/58` passing) |
| Production Deployment & Final Testing | Not started | Day 7 | Firebase App Hosting + Cloud Functions + production verification |

## Phase 2 — Business Operations & Automation (Indicative: 2–3 Weeks)

| Feature Domain | Status | Handoff / Notes |
| :--- | :--- | :--- |
| Admin Dashboard & Firebase Auth | Done | `docs/handoffs/phase2-admin-dashboard/` — Firebase Auth (`admin: true` claim + `verifyIdToken(..., true)`), `setAdminClaim` CLI (`revokeRefreshTokens`), `/admin/login`, `/admin`, `/admin/customers/[id]`, `adminListCustomers`/`adminGetCustomer`/`adminUpdateRegistrationStatus`, `admin_audit_logs`, suspended-address immunity (`84/84` tests passing) |
| Parcel Intake & Storage Management | Not started | Receive parcels, assign to users, status tracking, storage duration, pickup/delivery |
| WhatsApp Business Notifications | Not started | API setup, template approval (external dependency), automated parcel/delivery alerts |

## Status Legend
- `Not started` -> `Planning` -> `Awaiting Approval` -> `In Progress` -> `Testing` -> `In Review` -> `Done`

## Completed Milestones Log
- **2026-12-19 — Phase 0 (`workflow-setup`)**: Initialized **Get Local Address** AI workflow, domain security/payment rules, docs (`PRODUCT.md`, `ARCHITECTURE.md`, `ROADMAP.md`, `WORKFLOW.md`), and custom `.agents/` roles & skills from Technical Scope & Development Plan PDF.
- **2026-12-19 — Phase 1 Day 1 (`phase1-project-setup`)**: Scaffolded independent `frontend/` (Next.js App Router, TypeScript, Tailwind CSS, Vitest) and `functions/` (2nd-gen TypeScript Cloud Functions, Node 22 target, `health` endpoint, Vitest), root Firebase/Emulator config (`.firebaserc` placeholder `demo-get-local-address`, `firebase.json`, default-deny `firestore.rules`, `firestore.indexes.json`). Verified `typecheck`, `lint`, `build`, and 6/6 unit tests; review `Approved`.
- **2026-12-26 — Phase 1 Day 2–3 (`phase1-registration`)**: Linked Firebase project `learner-4bc35` + Web App (`Get Local Address Web`) and wrote [FIREBASE_SETUP.md](FIREBASE_SETUP.md); implemented responsive Next.js routes (`/`, `/register`, `/status`, `/status/[id]`), mirrored validation, and `createRegistration` / `getRegistrationStatus` Cloud Functions with SHA-256 `statusTokenHash` + `timingSafeEqual` and sanitized responses. Verified `typecheck`, `lint`, `build`, and 30/30 unit tests; review `Approved`.
- **2026-12-26 — Phase 1 Day 4–5 (`phase1-razorpay-payments`)**: Updated pricing to `₹499 + 18% GST = ₹588.82`; implemented `createRazorpayOrder`, `verifyRazorpayPayment`, raw-body idempotent `razorpayWebhook` (`processed_webhooks`, `razorpay_orders`), Mumbai address activation (`Suite GLA-XXXXXXXX`), and frontend Checkout/Copy UI. Verified `typecheck`, `lint`, `build`, and 45/45 unit tests; review `Approved`.
- **2026-12-26 — Phase 1 Day 6 (`phase1-integration-testing`)**: Added `npm run test:emulator` (`firebase.test.json` on `127.0.0.1:8189`, `@firebase/rules-unit-testing` fail-closed `firestore.rules` checks, real Admin SDK store/transaction tests) and React DOM integration tests (`RegistrationForm.test.tsx`, `StatusCardAndDetail.test.tsx`). Verified `typecheck`, `lint`, `build`, and `58/58` automated tests passing; review `Approved`.
- **2026-12-27 — Phase 2A (`phase2-admin-dashboard`)**: Implemented server-verified Firebase Auth admin gating (`admin: true` custom claim + `verifyIdToken(token, true)`), local `setAdminClaim` CLI (with `revokeRefreshTokens` on `--revoke`), `adminListCustomers`/`adminGetCustomer`/`adminUpdateRegistrationStatus`, `admin_audit_logs`, composite `firestore.indexes.json`, checkout-replay/webhook suspension immunity, Auth Emulator (`9199`) test suite, and Next.js `/admin/login`, `/admin`, `/admin/customers/[id]` + suspended `StatusCard` UI. Verified `typecheck`, `lint`, `build`, and `84/84` automated tests passing (`44` backend unit, `33` frontend unit/DOM, `7` Auth+Firestore Emulator & rules); review `Approved`.
