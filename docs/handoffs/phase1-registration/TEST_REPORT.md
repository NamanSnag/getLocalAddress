# Test Report — Phase 1 Day 2–3: Website Structure, Registration Form & Firestore Backend

- **Milestone:** Phase 1 — Day 2 & Day 3 (`docs/ROADMAP.md`)
- **Feature Slug:** `phase1-registration`
- **Plan:** `docs/handoffs/phase1-registration/PLAN.md`
- **Date:** 2026-12-26
- **Environment:** macOS, `node` `v26.7.0`, `npm` `11.19.0`, OpenJDK `21.0.11`

---

## 1. Summary

| Check | Scope | Command | Result | Notes |
| :--- | :--- | :--- | :--- | :--- |
| Typecheck | `functions/` & `frontend/` | `npm run typecheck` | Pass | `tsc -p tsconfig.typecheck.json` and `tsc --noEmit` exited `0` |
| Lint | `functions/` & `frontend/` | `npm run lint` | Pass | ESLint exited `0` across both packages |
| Production Build | `functions/` & `frontend/` | `npm run build` | Pass | `functions` compiled to `lib/`; `next build` built `/`, `/register`, `/status`, `/status/[id]` |
| Unit & Handler Tests (`functions/`) | Validation, handlers, health | `npm --prefix functions test` | Pass (18/18) | 3 test files (`health`, `registrationValidation`, `registrationHandlers` with in-memory `RegistrationStore`) |
| Unit & Parity Tests (`frontend/`) | Config, validation, API, Firebase | `npm --prefix frontend test` | Pass (12/12) | 4 test files (`firebase`, `siteConfig`, `registrationValidation`, `registrationApi` with mocked `fetch`) |
| Secret & PII Boundary Check | `frontend/` vs `functions/` | `grep -rnE ...` | Pass | Zero server secrets or `statusTokenHash` in `frontend/` |
| Live Emulator Integration | Functions + Firestore Emulator | — | Not run | Emulator JARs not yet downloaded; `createRegistration` / `getRegistrationStatus` verified against injected in-memory store |

---

## 2. Detailed Test Coverage (Observed After Final Code Edit)

### `functions/` (`npm --prefix functions test` — 18/18 passed)
- `tests/health.test.ts` (2 tests): `GET` 200 payload, `POST` 405 rejection.
- `tests/registrationValidation.test.ts` (8 tests):
  - `normalizeIndianPhone`: normalizes `9876543210`, `09876543210`, `919876543210`, `+91 98765-43210` to `+919876543210`; rejects invalid numbers (`5876543210`, `98765`, `+14155550100`).
  - `validateRegistrationInput`: trims/lowercases email, converts blank notes to `null`, preserves valid notes up to 500 chars, returns `fieldErrors` on invalid inputs, rejects unexpected keys (`paymentStatus: "paid"`).
  - `validateStatusLookupInput`: uppercases `GLA-XXXXXXXX`, trims token, rejects malformed IDs, short tokens, and extra keys.
- `tests/registrationHandlers.test.ts` (8 tests):
  - `OPTIONS` CORS preflight (204 + allowlisted `Access-Control-Allow-Origin`, unconditional `Vary: Origin`) and non-`POST` rejection (`405` + `Allow: POST, OPTIONS`).
  - `createRegistrationHandler`: server-computed placeholder pricing (`99900` + `18%` = `117882`), SHA-256 `statusTokenHash` stored (never raw `statusToken`), `pending_payment`/`unpaid`/`pending_activation`, sanitized `201` response omitting raw `email`, `phone`, `notes`, `statusTokenHash`.
  - Collision retry on `RegistrationIdConflictError`, `MAX_ID_ATTEMPTS` exhaustion (`500`), and safe `500` error masking without internal details.
  - `getServerPricingConfig`: `0%` GST and invalid-env fallback coverage.
  - Tampered field rejection (`400`).
  - `getRegistrationStatusHandler`: sanitized `200` status DTO on valid `{ registrationId, statusToken }`, uniform `404` on invalid token or missing registration, `400` on malformed lookup payload.

### `frontend/` (`npm --prefix frontend test` — 12/12 passed)
- `tests/firebase.test.ts` (4 tests): public config extraction, missing/blank fallback, emulator flag, safe `getFirebaseApp({})` null return.
- `tests/siteConfig.test.ts` (2 tests): placeholder fee + GST calculation in paise matching backend (`99900 + 17982 = 117882`, `₹1,178.82`).
- `tests/registrationValidation.test.ts` (3 tests): client parity with `functions/` phone normalization, registration validation, tampered `pricing` rejection, and status lookup validation.
- `tests/registrationApi.test.ts` (3 tests): `NEXT_PUBLIC_FUNCTIONS_BASE_URL` normalization/error, `POST createRegistration` payload/response, structured `400` propagation, network failure handling, and malformed `200` response rejection (`502`).

---

## 3. Scope & Caveats
- Handler tests use an in-memory `RegistrationStore` adapter and frontend API tests mock `fetch`; running `npm run emulators` against `learner-4bc35` (`asia-south1` live Firestore or local emulator) remains a manual/online smoke check prior to Day 4–5 payment integration.
- `firestore.rules` remains fail-closed (`allow read, write: if false;`).
