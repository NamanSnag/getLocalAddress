# Implementation Plan — Phase 1 Day 1: Project Setup, Firebase Config & Monorepo Scaffold

- **Milestone:** Phase 1 — Day 1 (`docs/ROADMAP.md`)
- **Feature Slug:** `phase1-project-setup`
- **Status:** Awaiting Approval (Step 3 Gate)
- **Target Path:** `docs/handoffs/phase1-project-setup/PLAN.md`

---

## 1. Goal & Scope

### Goal
Establish a minimal, clean, emulator-ready monorepo foundation for **Get Local Address** with:
- `frontend/` (Next.js App Router + TypeScript + Tailwind CSS + Vitest)
- `functions/` (Firebase Cloud Functions 2nd gen + TypeScript + Node 22 engine target + Vitest)
- Root Firebase configuration (`firebase.json`, `.firebaserc`, `firestore.rules`, `firestore.indexes.json`)
- Strict secret-boundary `.env.example` templates and baseline automated checks

### In-Scope (Day 1 Only)
1. **Root Firebase & Tooling Config**
   - `.firebaserc` configured with emulator-ready placeholder project ID `demo-get-local-address`.
   - `firebase.json` configuring `functions`, `firestore` (`firestore.rules`, `firestore.indexes.json`), and `emulators` (`auth`, `functions`, `firestore`, `ui`).
   - Default-deny `firestore.rules` and empty baseline `firestore.indexes.json`.
   - Minimal root `package.json` containing `firebase-tools` as a local `devDependency` (since global `firebase` CLI is not installed) and convenience emulator/test scripts, while keeping `frontend/` and `functions/` as **independent npm packages** (no npm workspaces) to avoid dependency-hoisting issues during Firebase Cloud Functions packaging/deployment.
2. **Backend Scaffold (`functions/`)**
   - 2nd-gen TypeScript Cloud Functions setup targeting `"engines": { "node": "22" }` for Firebase deployment compatibility.
   - Single-init `firebase-admin` guard and one minimal, PII-safe `onRequest` `health` endpoint returning `{ status: "ok", service: "get-local-address-functions", timestamp }`.
   - `functions/.env.example` documenting future server-only variables (unused by Day 1 `health`).
   - Vitest unit test verifying the `health` handler.
3. **Frontend Scaffold (`frontend/`)**
   - Next.js App Router + TypeScript + Tailwind CSS setup.
   - Minimal placeholder landing page (`src/app/page.tsx`) confirming project branding and setup—no registration form or payment UI yet.
   - Minimal client Firebase initializer (`src/lib/firebase.ts`) reading only `NEXT_PUBLIC_FIREBASE_*` environment variables safely, with optional local emulator connection support.
   - `frontend/.env.example` containing only public client configuration keys.
   - Vitest unit test verifying public Firebase config parsing and safe handling when env vars are omitted.

### Explicitly Deferred (Out of Scope for Day 1)
- **Day 2:** Website layout/navigation/copy, responsive customer registration form, client/server validation schemas, registration status views.
- **Day 3:** Registration processing Cloud Function, `registrations` Firestore schema/writes, Mumbai delivery address allocation rules.
- **Day 4–5:** Razorpay order creation, Checkout modal integration, server-side HMAC-SHA256 verification, idempotent webhook handler (`processed_webhooks`), address activation.
- **Day 6–7:** Full payment/webhook integration tests, `apphosting.yaml` / Firebase App Hosting provisioning, custom domain/DNS, production `firebase deploy`.
- **Phase 2:** Firebase Auth admin login & role claims, Admin Dashboard, parcel intake/storage/dispatch, WhatsApp Business API integration & templates.

---

## 2. Client Dependencies & Assumptions

Per `docs/PRODUCT.md` Section 3:

| Client Dependency | Day 1 Handling (Placeholder / Deferred) | Needed Before |
| :--- | :--- | :--- |
| Firebase project access & web SDK config (#6) | Placeholder project ID `demo-get-local-address` in `.firebaserc`; placeholder values in `frontend/.env.example` for local/emulator use | Day 7 staging/production deploy (also requires Firebase Blaze plan for 2nd-gen Functions & App Hosting) |
| Business logo & website copy (#1) | Simple text placeholder shell on `frontend/src/app/page.tsx` | Day 2 website & registration UI |
| Final registration form fields & validation (#2) | Deferred (no form in Day 1) | Day 2 registration form & Day 3 Firestore schema |
| Registration fee & pricing/GST rules (#3) | Deferred | Day 4 Razorpay order creation |
| Razorpay merchant keys & webhook secret (#4) | Documented as placeholders in `functions/.env.example` only; unused on Day 1 | Day 4–5 payment & webhook implementation |
| Custom domain & DNS access (#5) | Deferred | Day 7 production launch |
| Mumbai pickup/receiving address & support info (#7) | Deferred | Day 2–3 copy & address issuance format |
| WhatsApp Business API credentials & templates (#8) | Deferred (external Meta/provider approval lead time) | Phase 2 |

### Environment & Tooling Assumptions
- Verified local tools: `node` v26.7.0, `npm` 11.19.0, OpenJDK 21.0.11 (compatible with Firestore Emulator Java requirement), and no global `firebase` CLI installed.
- `functions/package.json` specifies `"engines": { "node": "22" }` for Firebase Cloud Functions 2nd-gen deploy compatibility; local `tsc` and `vitest` run on the developer machine's Node runtime (`v26.7.0`), while noting that any Node-22-specific runtime differences should be checked against Node 22 before Day 7 deploy.
- Existing `.gitignore` already excludes `.env`, `.env.*` (except `!.env.example`), `.env.local`, `.runtimeconfig.json`, `node_modules/`, `.next/`, `lib/`, `.firebase/`, `*-debug.log*`, and `*service-account*.json`; no `.gitignore` edits are needed.

---

## 3. Security, Secret Isolation & Firestore Rules Baseline

1. **Default-Deny `firestore.rules`:**
   - Start with `rules_version = '2';` and deny all reads/writes (`allow read, write: if false;`) across `match /{document=**}`.
   - No client Firestore reads or writes are opened on Day 1. Least-privilege collection rules and admin custom-claim checks will be introduced strictly when collections are added in Day 3+ and Phase 2.
2. **Client / Server Secret Boundary:**
   - `frontend/.env.example` and `frontend/src/lib/firebase.ts` may **only** reference `NEXT_PUBLIC_*` public Firebase web config (`NEXT_PUBLIC_FIREBASE_API_KEY`, `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`, `NEXT_PUBLIC_FIREBASE_PROJECT_ID`, `NEXT_PUBLIC_FIREBASE_APP_ID`, plus optional `NEXT_PUBLIC_USE_FIREBASE_EMULATOR`, `NEXT_PUBLIC_FUNCTIONS_BASE_URL`).
   - Server secrets (`RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, Firebase Admin credentials, future WhatsApp tokens) stay strictly in `functions/` server configuration and are never prefixed with `NEXT_PUBLIC_`.
3. **PII-Safe `health` Endpoint:**
   - `functions/src/index.ts` `health` endpoint responds only to safe read checks (e.g., `GET` returning HTTP 200 `{ status: "ok", service: "get-local-address-functions", timestamp }`, and HTTP 405 for unsupported methods) without logging or echoing request headers, env vars, secrets, or PII.
   - No internal stack traces are exposed in HTTP responses.

---

## 4. Impacted Files (Files to Create)

No existing files need modification unless `docs/ROADMAP.md` status is updated after completion (handled by `documenter` at Step 8).

### Root
- `package.json` — minimal root scripts (`emulators`, `test:all`, `typecheck:all`) + `firebase-tools` `devDependency`
- `.firebaserc` — default project `demo-get-local-address`
- `firebase.json` — `functions`, `firestore`, and `emulators` configuration
- `firestore.rules` — default-deny `rules_version = '2'` baseline
- `firestore.indexes.json` — empty baseline (`{"indexes": [], "fieldOverrides": []}`)

### `functions/`
- `functions/package.json` — `"engines": { "node": "22" }`, `firebase-functions`, `firebase-admin`, `typescript`, `vitest`, ESLint/scripts
- `functions/tsconfig.json` — strict TypeScript compilation targeting `lib/`
- `functions/vitest.config.ts` — Vitest Node environment config
- `functions/.env.example` — server-only placeholder keys (`ALLOWED_ORIGIN`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`)
- `functions/src/index.ts` — `firebase-admin` init guard + 2nd-gen `health` `onRequest` handler
- `functions/tests/health.test.ts` — Vitest unit tests for `health`

### `frontend/`
- `frontend/package.json` — `next`, `react`, `react-dom`, `firebase`, `tailwindcss`, TypeScript, ESLint, `vitest`, `@vitejs/plugin-react` / test deps
- `frontend/tsconfig.json` — Next.js strict TypeScript config
- `frontend/next.config.ts` — minimal Next.js config
- `frontend/postcss.config.mjs` — Tailwind CSS PostCSS config
- `frontend/eslint.config.mjs` — Next.js ESLint config
- `frontend/vitest.config.ts` — Vitest config for frontend unit tests
- `frontend/.env.example` — `NEXT_PUBLIC_FIREBASE_*` and emulator toggle placeholders only
- `frontend/src/app/layout.tsx` — root App Router layout with metadata
- `frontend/src/app/globals.css` — Tailwind CSS entrypoint
- `frontend/src/app/page.tsx` — minimal Day 1 Get Local Address placeholder page
- `frontend/src/lib/firebase.ts` — safe `NEXT_PUBLIC_FIREBASE_*` config reader + lazy Firebase app getter + optional emulator hookup
- `frontend/tests/firebase.test.ts` — Vitest unit tests for public-only config parsing & safe fallback when env vars are missing

---

## 5. Ordered Implementation Tasks

### Task 1: Root Firebase & Emulator Baseline
- Create `.firebaserc` with `{"projects": {"default": "demo-get-local-address"}}`.
- Create `firestore.rules` (default-deny) and `firestore.indexes.json` (`{"indexes": [], "fieldOverrides": []}`).
- Create `firebase.json` pointing `firestore` to `firestore.rules` and `firestore.indexes.json`, `functions` to `source: "functions"` (with `predeploy: ["npm --prefix \"$RESOURCE_DIR\" run build"]`), and `emulators` for `auth` (9099), `functions` (5001), `firestore` (8080), and `ui` (enabled).
- Create root `package.json` (`private: true`) with `firebase-tools` in `devDependencies` and minimal convenience scripts (`emulators`, `typecheck`, `test`, `build`) delegating to `frontend/` and `functions/`.

### Task 2: `functions/` 2nd-Gen Cloud Functions Scaffold
- Create `functions/package.json` with `"engines": { "node": "22" }`, `main: "lib/index.js"`, `firebase-functions` (v2 import path `firebase-functions/v2/https`), `firebase-admin`, `typescript`, `vitest`, and scripts (`build`, `typecheck`, `lint`, `test`).
- Create `functions/tsconfig.json` (`strict: true`, `outDir: "lib"`, `rootDir: "src"`, NodeNext/CommonJS compatible with Firebase Functions).
- Create `functions/vitest.config.ts` and `functions/.env.example`.
- Implement `functions/src/index.ts` exporting `healthHandler` (pure testable handler) wrapped by `onRequest` `health`, plus guarded `initializeApp()` (`if (getApps().length === 0) initializeApp()`). Return HTTP 200 `{ status: "ok", service: "get-local-address-functions", timestamp }` for `GET` and HTTP 405 for other methods.
- Write `functions/tests/health.test.ts` asserting `GET` 200 payload shape, `POST` 405 rejection, and zero secret/env exposure.

### Task 3: `frontend/` Next.js + Tailwind + Vitest Scaffold
- Create `frontend/package.json` (`next`, `react`, `react-dom`, `firebase`, `tailwindcss`, `@tailwindcss/postcss` or standard Tailwind setup, `typescript`, `eslint`, `eslint-config-next`, `vitest`, `jsdom` / React testing support if rendering components), `frontend/tsconfig.json`, `frontend/next.config.ts`, `frontend/postcss.config.mjs`, `frontend/eslint.config.mjs`, `frontend/vitest.config.ts`.
- Create `frontend/.env.example` with only `NEXT_PUBLIC_*` keys.
- Create `frontend/src/app/globals.css`, `frontend/src/app/layout.tsx`, and minimal `frontend/src/app/page.tsx` (clean placeholder page stating Get Local Address setup status—no Day 2 registration fields).
- Create `frontend/src/lib/firebase.ts` exposing pure `getPublicFirebaseConfig()` and safe `getFirebaseApp()` (returns `null` or throws a clear non-secret configuration error when required `NEXT_PUBLIC_FIREBASE_*` values are absent, without hardcoding keys) plus optional emulator connection helper when `NEXT_PUBLIC_USE_FIREBASE_EMULATOR === "true"`.
- Write `frontend/tests/firebase.test.ts` verifying config extraction, missing-env behavior, and that no server secret keys are read or exposed.

### Task 4: Dependency Installation & Baseline Build/Test Sanity
- Install dependencies in root, `functions/`, and `frontend/`.
- Verify `typecheck`, `lint`, `build`, and `vitest` pass in both packages before handing off to `tester` (Step 5).

---

## 6. Test & Verification Plan (for `tester` — Step 5)

`tester` will verify the implemented scaffold and record results in `docs/handoffs/phase1-project-setup/TEST_REPORT.md`:

1. **TypeScript, Lint & Production Build Checks**
   - `cd functions && npm run typecheck && npm run lint && npm run build` (`functions/lib/index.js` emitted cleanly).
   - `cd frontend && npm run typecheck && npm run lint && npm run build` (Next.js production build succeeds cleanly without live Firebase secrets).
2. **Vitest Unit Tests**
   - `cd functions && npm test` — `health` returns 200 `{ status: "ok", service: "get-local-address-functions", timestamp }`, rejects non-`GET` with 405, and leaks no env vars/PII.
   - `cd frontend && npm test` — `getPublicFirebaseConfig` / `getFirebaseApp` handle configured vs missing `NEXT_PUBLIC_FIREBASE_*` env vars safely.
3. **Security & Secret Boundary Verification**
   - Inspect `frontend/` and `frontend/.env.example` to confirm zero server secrets (`RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, service account keys) and zero non-`NEXT_PUBLIC_*` secret reads in client code.
   - Verify `.gitignore` continues to exclude `.env*` (except `.env.example`) and service-account JSONs.
4. **Firestore Rules & Emulator Verification**
   - Validate `firestore.rules` default-deny syntax and behavior. If local `firebase-tools` + OpenJDK 21 can launch the Firestore Emulator (or `firebase emulators:exec --only firestore`), verify unauthenticated `get`/`set` operations are denied (`PERMISSION_DENIED`); if offline/sandbox restrictions prevent downloading emulator JARs, document the exact environment limitation rather than skipping silently.

---

## 7. Approval Gate

> **Human Approval Required (Step 3 of 9-Step Lifecycle):**
> Do **not** implement code, scaffold files, install packages, or run `firebase deploy` until the user explicitly approves this `PLAN.md`.
