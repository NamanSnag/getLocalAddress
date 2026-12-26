# Code Review — Phase 1 Day 2–3: Website Structure, Registration Form & Firestore Backend

- **Milestone:** Phase 1 — Day 2 & Day 3 (`docs/ROADMAP.md`)
- **Feature Slug:** `phase1-registration`
- **Plan:** `docs/handoffs/phase1-registration/PLAN.md`
- **Test Report:** `docs/handoffs/phase1-registration/TEST_REPORT.md`
- **Date:** 2026-12-26
- **Verdict:** **Approved** *(0 Critical, 0 High, 0 Medium, 0 Open Actionable Low; emulator smoke check remains an environment-gated pre-Day 4–5 item)*

---

## 1. Executive Summary

The Phase 1 Day 2–3 implementation (`phase1-registration`) is complete, clean, and aligned with `PLAN.md` and `AGENTS.md`:
- **Scope discipline:** Implements only Day 2–3 website pages (`/`, `/register`, `/status`, `/status/[id]`), mirrored validation, and `createRegistration` / `getRegistrationStatus` Cloud Functions, with no Day 4–5 Razorpay checkout/webhooks or Phase 2 admin/parcel/WhatsApp scope creep.
- **Security & privacy:** `firestore.rules` remains fail-closed (`allow read, write: if false;`), inputs use strict allowlists, pricing and initial statuses are server-authoritative, `statusToken` is stored as a SHA-256 hex digest and verified via `crypto.timingSafeEqual` with uniform `404` errors, `statusToken` is no longer exposed in redirect query parameters, `toSanitizedStatus` omits raw PII (`email`, `phone`, `notes`, `statusTokenHash`), and Cloud Functions contain zero PII/secret logs.
- **Verification:** Re-verified `TEST_REPORT.md` and test files independently—test counts match (`18/18` in `functions/`, `12/12` in `frontend/`), and all previously reported findings (`M1`, `M2`, `L1`, `L2`, and `L3` unit test coverage) are resolved.

---

## 2. Resolution Verification of Prior Findings

| ID | Finding | Resolution Verified In | Status |
| :--- | :--- | :--- | :--- |
| **M1** | Client vs. server placeholder pricing mismatch (`₹1,179` vs. `₹1,178.82`) | `frontend/src/lib/siteConfig.ts`, `frontend/src/app/page.tsx`, `frontend/src/app/register/page.tsx`, `frontend/tests/siteConfig.test.ts` | **Resolved** — `getPlaceholderPricing` now computes GST in paise (`99900 + 17982 = 117882`) matching `getServerPricingConfig`, formatted via `formatInrFromPaise` (`₹1,178.82`). |
| **M2** | Bearer `statusToken` passed in `?token=` redirect query string | `frontend/src/components/RegistrationForm.tsx`, `frontend/src/components/StatusDetailClient.tsx`, `frontend/src/app/status/[id]/page.tsx` | **Resolved** — Redirects cleanly to `/status/${created.registrationId}` using `sessionStorage` with manual token verification fallback; `useSearchParams` token exposure removed. |
| **L1** | Submit re-entrancy guards & token-form focus/error handling | `frontend/src/components/RegistrationForm.tsx`, `frontend/src/app/status/page.tsx`, `frontend/src/components/StatusDetailClient.tsx` | **Resolved** — Added early submit guards, split `isInitialLoading` vs `isVerifying` so the token form remains mounted with `disabled={isVerifying}`, and surfaced specific field validation errors. |
| **L2** | Unconditional `Vary: Origin` & API response shape check | `functions/src/registrationHandlers.ts`, `frontend/src/lib/registrationApi.ts`, `frontend/tests/registrationApi.test.ts` | **Resolved** — `Vary: Origin` set unconditionally in `applyCors`; `createRegistrationRequest` and `getRegistrationStatusRequest` validate response shapes and throw `502 RegistrationApiError` on malformed payloads. |
| **L3** | Unit test gaps (`MAX_ID_ATTEMPTS`, `getServerPricingConfig`, malformed API response) | `functions/tests/registrationHandlers.test.ts`, `frontend/tests/registrationApi.test.ts`, `docs/handoffs/phase1-registration/TEST_REPORT.md` | **Resolved (unit)** — Added unit tests for `MAX_ID_ATTEMPTS` exhaustion, `0%` GST / invalid-env pricing fallbacks, and `502` malformed API payloads. |

---

## 3. Scope, Security & Karpathy Principles Checklist

| Check | Status | Notes |
| :--- | :--- | :--- |
| Scope aligned with `PLAN.md` (Day 2–3 only) | Pass | No Razorpay checkout/webhooks, no Phase 2 admin/parcel/WhatsApp code |
| `firestore.rules` fail-closed | Pass | Unchanged `allow read, write: if false;` |
| Server-authoritative fields & anti-tampering | Pass | Strict key allowlists; server computes status & pricing |
| Constant-time `statusToken` verification & URL hygiene | Pass | SHA-256 + `crypto.timingSafeEqual`; uniform `404`; token kept out of URLs |
| Sanitized DTO & PII/secret boundaries | Pass | Raw `email`, `phone`, `notes`, `statusTokenHash` omitted from responses & logs; zero secrets in `frontend/` |
| Simplicity & surgical changes (Karpathy) | Pass | Minimal dependencies, single-purpose helpers, clean client/server validation & pricing parity |
| Test report verification (`TEST_REPORT.md`) | Pass | `typecheck`, `lint`, `build`, `functions` (`18/18`), and `frontend` (`12/12`) verified; live emulator smoke check documented as a pre-Day 4–5 online step |

---

## 4. Non-Blocking Pre-Day 4–5 Note
- Run the Firebase Emulator Suite smoke check (`createRegistration` -> direct unauthenticated Firestore read/write denied by `firestore.rules` -> `getRegistrationStatus`) in an online environment once emulator JARs are available, prior to implementing Day 4–5 Razorpay checkout & webhooks.
