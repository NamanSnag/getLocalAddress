# Get Local Address

Customer registration, Razorpay payment verification, Mumbai local address assignment, and parcel operations platform.

## Monorepo Layout

- `frontend/` — **Next.js (App Router) + TypeScript + Tailwind CSS + Vitest** web application (target host: Firebase App Hosting)
- `functions/` — **Firebase Cloud Functions (2nd gen TypeScript, Node 22 engine target) + Vitest** backend endpoints (`health` liveness endpoint initialized)
- `firebase.json`, `.firebaserc`, `firestore.rules`, `firestore.indexes.json` — Firebase Emulator Suite & default-deny Firestore rules baseline (`demo-get-local-address` placeholder)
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
   - Copy `functions/.env.example` to `functions/.env` (server-only config; Razorpay keys are unused until Day 4–5).
2. Run monorepo verification from the repository root:
   - `npm run typecheck`
   - `npm run lint`
   - `npm run build`
   - `npm test`
3. Start local Firebase Emulators (downloads emulator binaries on first online run; requires Java):
   - `npm run emulators`
4. Confirm pending Day 2+ inputs listed in [docs/PRODUCT.md](docs/PRODUCT.md) before planning Day 2–3 registration features.
