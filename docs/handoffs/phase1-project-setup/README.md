# Phase 1 Day 1 Delivery Summary — `phase1-project-setup`

- **Plan:** [PLAN.md](PLAN.md)
- **Test Report:** [TEST_REPORT.md](TEST_REPORT.md)
- **Code & Security Review:** [REVIEW.md](REVIEW.md) (Verdict: **Approved**)

---

## Delivered Foundation

- **Root Firebase & Tooling:**
  - `.firebaserc` configured with emulator-ready placeholder project `demo-get-local-address`
  - `firebase.json` configured for `functions` (`source: "functions"`), `firestore`, and `emulators` (`auth`, `functions`, `firestore`, `ui`)
  - `firestore.rules` default-deny baseline (`rules_version = '2'`, `allow read, write: if false;`) and empty `firestore.indexes.json`
  - Root `package.json` with local `firebase-tools` (`13.35.1`) and monorepo scripts (`emulators`, `typecheck`, `lint`, `test`, `build`), keeping `frontend/` and `functions/` as independent npm packages
- **Backend (`functions/`):**
  - 2nd-gen TypeScript Cloud Functions targeting `"engines": { "node": "22" }`
  - Guarded `firebase-admin` initialization and PII-safe `health` `onRequest` endpoint (`GET` -> 200 `{ status: "ok", service: "get-local-address-functions", timestamp }`, non-`GET` -> 405)
  - Vitest suite (`functions/tests/health.test.ts`, 2/2 passing)
- **Frontend (`frontend/`):**
  - Next.js 15 App Router + TypeScript + Tailwind CSS v4 placeholder landing page (`src/app/page.tsx`)
  - Public-only `src/lib/firebase.ts` (`getPublicFirebaseConfig`, `isFirebaseEmulatorEnabled`, `getFirebaseApp`) with safe `null` fallback when `NEXT_PUBLIC_FIREBASE_*` vars are omitted
  - Vitest suite (`frontend/tests/firebase.test.ts`, 4/4 passing)

## Environment Variable Names (Templates Only)

- `frontend/.env.example`: `NEXT_PUBLIC_FIREBASE_API_KEY`, `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`, `NEXT_PUBLIC_FIREBASE_PROJECT_ID`, `NEXT_PUBLIC_FIREBASE_APP_ID`, `NEXT_PUBLIC_USE_FIREBASE_EMULATOR`, `NEXT_PUBLIC_FUNCTIONS_BASE_URL`
- `functions/.env.example`: `ALLOWED_ORIGIN`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` *(Razorpay values unused on Day 1)*

## Verified Checks & Remaining Follow-ups

- `npm run typecheck`, `npm run lint`, `npm run build`, and `npm test` (2/2 `functions`, 4/4 `frontend`) all exited `0` after the final code edit.
- **Pending online follow-up:** Run `npm run emulators` (or `firebase emulators:exec --only firestore`) when online to cache Firestore Emulator JARs under `~/.cache/firebase/emulators` and verify runtime `PERMISSION_DENIED` behavior before Day 3 rules updates.
- **Pending Node 22 parity check:** Local verification ran on Node `v26.7.0`; verify `functions/` under Node 22 prior to Day 7 deployment.
