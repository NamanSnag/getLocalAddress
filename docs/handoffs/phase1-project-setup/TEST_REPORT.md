# Test Report — Phase 1 Day 1: Project Setup, Firebase Config & Monorepo Scaffold

- **Milestone:** Phase 1 — Day 1 (`docs/ROADMAP.md`)
- **Feature Slug:** `phase1-project-setup`
- **Plan:** `docs/handoffs/phase1-project-setup/PLAN.md`
- **Date:** 2026-12-19
- **Environment:** macOS, `node` `v26.7.0`, `npm` `11.19.0`, OpenJDK `21.0.11`, local `firebase-tools` `13.35.1`

---

## 1. Summary

| Check | Scope | Command | Result | Notes |
| :--- | :--- | :--- | :--- | :--- |
| Typecheck | `functions/` & `frontend/` | `npm run typecheck` | Pass | `tsc -p tsconfig.typecheck.json` and `tsc --noEmit` exited `0` |
| Lint | `functions/` & `frontend/` | `npm run lint` | Pass | ESLint flat config (`functions`) & Next.js core-web-vitals/TS (`frontend`) exited `0` |
| Production Build | `functions/` & `frontend/` | `npm run build` | Pass | Emitted `functions/lib/index.js` + `index.js.map`; `next build` generated static routes with zero warnings |
| Unit Tests (`functions/`) | `healthHandler` | `npm --prefix functions test` | Pass (2/2) | `GET` 200 payload shape + `POST` 405 method guard |
| Unit Tests (`frontend/`) | `src/lib/firebase.ts` | `npm --prefix frontend test` | Pass (4/4) | Valid/missing `NEXT_PUBLIC_FIREBASE_*`, emulator flag, safe `getFirebaseApp({})` null return |
| Secret Isolation Audit | `frontend/` vs `functions/` | `grep -rnE ...` | Pass | Zero server secrets or non-`NEXT_PUBLIC_*` secret reads in `frontend/` |
| Firestore Emulator Rules Execution | `firestore.rules` | — | Not run (Environment Limitation) | `~/.cache/firebase/emulators` not cached locally; emulator JAR download requires online emulator startup (`firebase emulators:start`) outside sandbox |

---

## 2. Detailed Command Results (Observed After Final Edit)

### `npm run typecheck && npm run lint && npm run build && npm test`
- **Exit code:** `0`
- **`functions/`:**
  - `tsc -p tsconfig.typecheck.json`: exited `0`
  - `eslint .`: exited `0`
  - `tsc`: exited `0`; emitted `functions/lib/index.js` (801 bytes) and `functions/lib/index.js.map` (656 bytes)
  - `vitest run` (`tests/health.test.ts`): **2 passed (2)** in 326ms
    - `healthHandler > returns 200 with minimal service health metadata for GET`
    - `healthHandler > rejects non-GET requests with 405`
- **`frontend/`:**
  - `tsc --noEmit`: exited `0`
  - `eslint .`: exited `0`
  - `next build` (Next.js `15.5.31`): exited `0`; generated `/` (Static, 123 B) and `/_not-found` (Static, 994 B) without lockfile warnings after setting `outputFileTracingRoot` in `frontend/next.config.ts`
  - `vitest run` (`tests/firebase.test.ts`): **4 passed (4)** in 258ms
    - `getPublicFirebaseConfig > returns public Firebase config when all required NEXT_PUBLIC_* vars are present`
    - `getPublicFirebaseConfig > returns null when any required public Firebase env var is missing or blank`
    - `isFirebaseEmulatorEnabled > returns true only when NEXT_PUBLIC_USE_FIREBASE_EMULATOR is 'true'`
    - `getFirebaseApp > returns null safely when public Firebase config is missing`

### Secret & PII Boundary Verification
- Verified `frontend/src/` and `frontend/.env.example` contain only `NEXT_PUBLIC_FIREBASE_*`, `NEXT_PUBLIC_USE_FIREBASE_EMULATOR`, and `NEXT_PUBLIC_FUNCTIONS_BASE_URL`.
- Verified `RAZORPAY_KEY_SECRET` and `RAZORPAY_WEBHOOK_SECRET` placeholders appear solely in `functions/.env.example`.
- Verified `firestore.rules` enforces `rules_version = '2'` and `allow read, write: if false;` on `match /{document=**}`.

---

## 3. Edge Cases & Known Environment Caveats

1. **Firestore Emulator JARs Not Cached:**
   - Checked `~/.cache/firebase/emulators`: directory does not exist yet (`no-cached-emulators`). Running live `firebase emulators:exec --only firestore` requires downloading Firestore Emulator JARs on first run.
   - `firestore.rules` was verified by inspection (`allow read, write: if false;`), and live emulator deny tests remain to be run once emulator binaries are downloaded (or alongside Day 3 Firestore rules tests).
2. **Node.js Runtime Parity:**
   - Local checks ran on `node` `v26.7.0` while `functions/package.json` targets `"engines": { "node": "22" }` for Firebase Cloud Functions 2nd-gen deployment compatibility.
3. **Firebase CLI Update Check in Sandbox:**
   - `./node_modules/.bin/firebase --version` printed `13.35.1` and exited `2` inside the sandbox when attempting to write its update-check cache under `~/.config`.
