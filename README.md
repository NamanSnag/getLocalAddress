# Get Local Address

Customer registration, Razorpay payment verification, Mumbai local address assignment, and parcel operations platform.

## Monorepo Layout

- `frontend/` — **Next.js (App Router) + TypeScript + Tailwind CSS + Vitest** web application (target host: Firebase App Hosting)
- `functions/` — **Firebase Cloud Functions (2nd gen TypeScript, Node 22 engine target) + Vitest** backend endpoints (`health`, `createRegistration`, `getRegistrationStatus`, `createRazorpayOrder`, `verifyRazorpayPayment`, `razorpayWebhook`, `adminListCustomers`, `adminGetCustomer`, `adminUpdateRegistrationStatus`) and local `set-admin-claim` CLI script
- `firebase.json`, `firebase.test.json`, `.firebaserc`, `firestore.rules`, `firestore.indexes.json` — Firebase config (linked to `learner-4bc35`), fail-closed Firestore rules, and emulator/test ports
- `docs/` — Project & AI workflow documentation:
  - [Product Scope & Dependencies](docs/PRODUCT.md)
  - [System Architecture](docs/ARCHITECTURE.md)
  - [Roadmap & Progress](docs/ROADMAP.md)
  - [AI Development Workflow & Agent Switching](docs/WORKFLOW.md)
- `AGENTS.md` — Shared, tool-agnostic AI agent instructions, coding principles, and security/payment rules
- `GEMINI.md` — Antigravity/Gemini-specific adapter
- `.agents/` — Custom agents (`.agents/agents/*.md`) and reusable skills (`.agents/skills/*/SKILL.md`)

## Local Development & Verification

1. Configure environment variables from templates (never commit `.env*` files):
   - Copy `frontend/.env.example` to `frontend/.env.local` (public `NEXT_PUBLIC_*` Firebase web config only).
   - Copy `functions/.env.example` to `functions/.env` (server-only config including `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `MUMBAI_HUB_ADDRESS`).
2. Run monorepo verification from the repository root:
   - `npm run typecheck`
   - `npm run lint`
   - `npm run build`
   - `npm test`
   - `npm run test:emulator` (runs live Auth + Firestore Emulator store, transaction, claim revocation, and `firestore.rules` integration tests; requires Java)
3. Start local Firebase Emulators:
   - `npm run emulators`
4. Confirm pending Day 7 / production inputs listed in [docs/PRODUCT.md](docs/PRODUCT.md) (Razorpay live/test keys, custom domain/DNS, Blaze billing) before deployment.
