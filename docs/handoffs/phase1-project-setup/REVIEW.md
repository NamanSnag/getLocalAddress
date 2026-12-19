# Code & Security Review — Phase 1 Day 1: Project Setup, Firebase Config & Monorepo Scaffold

- **Milestone:** Phase 1 — Day 1 (`docs/ROADMAP.md`)
- **Feature Slug:** `phase1-project-setup`
- **Plan:** `docs/handoffs/phase1-project-setup/PLAN.md`
- **Test Report:** `docs/handoffs/phase1-project-setup/TEST_REPORT.md`
- **Reviewer:** Reviewer Agent (read-only inspection)
- **Date:** 2026-12-19
- **Verdict:** **Approved**

---

## 1. Verdict Summary

The Phase 1 Day 1 scaffold matches the approved `PLAN.md` scope cleanly with zero Day 2+ or Phase 2 scope creep, strict `NEXT_PUBLIC_*` vs server-secret isolation, a default-deny `firestore.rules` baseline, minimal Karpathy-compliant code, and passing typecheck/lint/build/unit-test checks documented in `TEST_REPORT.md`.

- **Critical:** 0
- **High:** 0
- **Medium:** 1 (offline Firestore Emulator execution caveat, anticipated by `PLAN.md` Section 6)
- **Low:** 3 (non-blocking test coverage, HTTP header, and Node runtime parity notes)

---

## 2. Audit Checklist

1. **Scope Alignment (`PLAN.md`):** **Pass.**
   - Root (`package.json`, `.firebaserc`, `firebase.json`, `firestore.rules`, `firestore.indexes.json`), `functions/`, and `frontend/` implement only the Day 1 foundation.
   - Added config files (`functions/tsconfig.typecheck.json`, `functions/eslint.config.mjs`) are strictly required to support the Day 1 `typecheck` and `lint` scripts without emitting `tests/` into `functions/lib/`.
   - `frontend/next.config.ts` sets `outputFileTracingRoot` to `frontend/` to eliminate Next.js 15 monorepo lockfile root-inference warnings.
   - No Day 2 registration forms, Day 3 Firestore schemas, Day 4–5 Razorpay SDK/webhook handlers, or Phase 2 admin/parcel/WhatsApp plumbing exist.
2. **Secret Isolation & Rules Baseline:** **Pass.**
   - `firestore.rules` (`rules_version = '2'`) denies all reads and writes (`allow read, write: if false;` on `match /{document=**}`).
   - `frontend/src/lib/firebase.ts` statically reads only `NEXT_PUBLIC_FIREBASE_*` and `NEXT_PUBLIC_USE_FIREBASE_EMULATOR`.
   - `frontend/.env.example` includes only `NEXT_PUBLIC_*` keys (`NEXT_PUBLIC_FIREBASE_*`, `NEXT_PUBLIC_USE_FIREBASE_EMULATOR`, `NEXT_PUBLIC_FUNCTIONS_BASE_URL`).
   - `functions/.env.example` contains `ALLOWED_ORIGIN` and empty Razorpay placeholders (`RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`), with zero live credentials committed.
   - `.gitignore` excludes `.env`, `.env.*` (except `!.env.example`), `.env.local`, `.runtimeconfig.json`, `*service-account*.json`, and `serviceAccountKey.json`.
   - `functions/src/index.ts` `healthHandler` logs no headers, env vars, or PII and returns only `{ status, service, timestamp }` on `GET` or `{ error: "Method Not Allowed" }` on non-`GET`.
3. **Simplicity & Karpathy Principles:** **Pass.**
   - `functions/src/index.ts` uses minimal structural interfaces (`HealthRequest`, `HealthResponse`) so `healthHandler` is unit-testable without `any` casts or heavy Express mocks.
   - `frontend/src/lib/firebase.ts` avoids premature `firebase/firestore` or `firebase/auth` imports before Day 2/3 while providing safe `null` fallback on missing env vars.
   - `frontend/` and `functions/` remain independent npm packages (no workspace hoisting) as required by `PLAN.md` for Cloud Functions deployment packaging.
4. **Correctness & Test Verification (`TEST_REPORT.md`):** **Pass with documented caveats.**
   - `TEST_REPORT.md` reports `npm run typecheck`, `npm run lint`, `npm run build`, `functions/` Vitest (2/2), and `frontend/` Vitest (4/4) all passing after final edits.
   - Live Firestore Emulator execution was not run due to missing local emulator JARs (`~/.cache/firebase/emulators`) inside the sandbox and is tracked below.

---

## 3. Findings

### Medium

1. **Firestore Emulator runtime deny check not yet executed (`firestore.rules:1-10`, `TEST_REPORT.md:21,55-57`)**
   - **Impact:** `firestore.rules` (`allow read, write: if false;`) was verified by static inspection only because `~/.cache/firebase/emulators` was absent in the offline sandbox environment. While the 1-line fail-closed rule has negligible syntax risk, live emulator verification (`PLAN.md` Section 6 item 4) remains unexecuted.
   - **Condition:** Explicitly permitted by `PLAN.md` Section 6 item 4 if documented rather than silently skipped (which `TEST_REPORT.md` did).
   - **Fix / Next Step:** Run `firebase emulators:exec --only firestore "..."` (or `npm run emulators`) once online to populate `~/.cache/firebase/emulators` and verify `PERMISSION_DENIED` before expanding `firestore.rules` in Day 3.

### Low

2. **`getFirebaseApp` happy-path & singleton initialization are untested (`frontend/tests/firebase.test.ts:51-55`, `frontend/src/lib/firebase.ts:69-82`)**
   - **Impact:** `frontend/tests/firebase.test.ts` only tests `getFirebaseApp({})` returning `null` when required `NEXT_PUBLIC_FIREBASE_*` vars are missing. It does not exercise `initializeApp(config)` with valid config or verify the `getApps().length > 0` singleton branch (`getApp()`). Note also that calling `getFirebaseApp({})` after an app is already initialized in the same process returns `getApp()` due to the early `getApps().length > 0` check at `frontend/src/lib/firebase.ts:72-74`.
   - **Fix:** When expanding `frontend/` Firebase tests in Day 2–3, add unit tests (mocking `firebase/app` or cleaning up via `deleteApp`) covering `getFirebaseApp(validEnv)` and singleton reuse.

3. **405 response in `healthHandler` omits `Allow: GET` header (`functions/src/index.ts:20-24`)**
   - **Impact:** Minor HTTP RFC 9110 detail; `healthHandler` returns status `405` with `{ error: "Method Not Allowed" }` for non-`GET` methods without setting an `Allow: GET` header.
   - **Fix (optional):** If desired in a future touch to `functions/src/index.ts`, include `setHeader("Allow", "GET")` on `HealthResponse` before sending `405`.

4. **Local Node runtime vs Cloud Functions engine target (`functions/package.json:5-7`, `TEST_REPORT.md:7,58-59`)**
   - **Impact:** `functions/package.json` targets `"engines": { "node": "22" }` for 2nd-gen Cloud Functions deployment, whereas local verification ran under Node `v26.7.0`. No impact on Day 1 `healthHandler`, which uses standard `Date.prototype.toISOString()`.
   - **Fix / Next Step:** Verify `functions/` tests and build under Node 22 before Day 7 staging/production deploy.

---

## 4. Handoff

- **Next Step:** Proceed to Step 8 (`documenter` updates `docs/ROADMAP.md` / `docs/ARCHITECTURE.md` status for Day 1 completion) and Step 9 (human completion approval) per `AGENTS.md`.
