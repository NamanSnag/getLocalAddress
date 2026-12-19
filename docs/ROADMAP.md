# Get Local Address — Roadmap & Progress

## Current Phase
- **Phase 1 — Day 1: Project Setup, Firebase Config & Monorepo Scaffold** — *Done* (awaiting Step 9 final sign-off; live Firestore Emulator JAR download pending online run)
- **Next Milestone:** Plan Phase 1 Day 2–3 (`Website Structure & Registration Form` + backend registration processing) once pending client inputs in `docs/PRODUCT.md` (form fields, pricing, copy/logo) are confirmed.

## Phase 1 — Initial Product Launch (Target: 7 Working Days)

| Activity / Feature | Status | Target Day | Handoff / Notes |
| :--- | :--- | :---: | :--- |
| AI Workflow, Guardrails & Docs | Done | Day 0 | `AGENTS.md`, `GEMINI.md`, `.agents/`, `docs/` |
| Project Setup, Firebase Config & Monorepo Scaffold | Done | Day 1 | `docs/handoffs/phase1-project-setup/` — Next.js + Tailwind (`frontend/`), 2nd-gen Cloud Functions (`functions/`), `firebase.json`, default-deny `firestore.rules` |
| Website Structure & Registration Form | Not started | Day 2 | Responsive UI, validation, status views |
| Backend Functions & Firestore Integration | Not started | Day 3 | Registration processing, status updates, Firestore writes |
| Razorpay Order Creation & Checkout Integration | Not started | Day 4 | Server order creation + frontend Checkout integration |
| Payment Verification & Webhook Integration | Not started | Day 5 | Server-side HMAC verification, idempotent webhooks, Mumbai address activation |
| Integration Testing & Bug Fixing | Not started | Day 6 | Form, Firestore, payment success/fail, duplicate webhook tests |
| Production Deployment & Final Testing | Not started | Day 7 | Firebase App Hosting + Cloud Functions + production verification |

## Phase 2 — Business Operations & Automation (Indicative: 2–3 Weeks)

| Feature Domain | Status | Handoff / Notes |
| :--- | :--- | :--- |
| Admin Dashboard & Firebase Auth | Not started | Admin login/roles, customer list/details, status overview |
| Parcel Intake & Storage Management | Not started | Receive parcels, assign to users, status tracking, storage duration, pickup/delivery |
| WhatsApp Business Notifications | Not started | API setup, template approval (external dependency), automated parcel/delivery alerts |

## Status Legend
- `Not started` -> `Planning` -> `Awaiting Approval` -> `In Progress` -> `Testing` -> `In Review` -> `Done`

## Completed Milestones Log
- **2026-12-19 — Phase 0 (`workflow-setup`)**: Initialized **Get Local Address** AI workflow, domain security/payment rules, docs (`PRODUCT.md`, `ARCHITECTURE.md`, `ROADMAP.md`, `WORKFLOW.md`), and custom `.agents/` roles & skills from Technical Scope & Development Plan PDF.
- **2026-12-19 — Phase 1 Day 1 (`phase1-project-setup`)**: Scaffolded independent `frontend/` (Next.js App Router, TypeScript, Tailwind CSS, Vitest) and `functions/` (2nd-gen TypeScript Cloud Functions, Node 22 target, `health` endpoint, Vitest), root Firebase/Emulator config (`.firebaserc` placeholder `demo-get-local-address`, `firebase.json`, default-deny `firestore.rules`, `firestore.indexes.json`). Verified `typecheck`, `lint`, `build`, and 6/6 unit tests; review `Approved`.
