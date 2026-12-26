# Phase 1 Day 2–3 Delivery Summary — `phase1-registration`

- **Plan:** [PLAN.md](PLAN.md)
- **Test Report:** [TEST_REPORT.md](TEST_REPORT.md)
- **Code & Security Review:** [REVIEW.md](REVIEW.md) (Verdict: **Approved**)

---

## Delivered Functionality

### Backend (`functions/`)
- `functions/src/registrationTypes.ts` & `functions/src/registrationValidation.ts`: strict payload allowlists, Indian `+91` phone normalization (`+91XXXXXXXXXX`), email normalization, notes bounds (`<= 500`), and `GLA-XXXXXXXX` ID + token validation.
- `functions/src/registrationHandlers.ts` & `functions/src/index.ts`:
  - `createRegistration` (`onRequest` `POST`): generates `GLA-XXXXXXXX` ID + 32-byte `statusToken`, stores SHA-256 `statusTokenHash`, computes server-side provisional pricing (`99900` paise + `18%` GST = `117882` paise), writes `pending_payment` / `unpaid` / `pending_activation` atomically via `docRef.create()` with collision retry, and returns sanitized status + one-time `statusToken`.
  - `getRegistrationStatus` (`onRequest` `POST`): verifies `statusToken` against `statusTokenHash` with `crypto.timingSafeEqual`, returns uniform `404` on missing/invalid lookups, and exposes only sanitized fields (`displayName`, `maskedEmail`, `maskedPhone`, `registrationStatus`, `paymentStatus`, `addressStatus`, `pricing`, `mumbaiAddress: null`, timestamps).

### Frontend (`frontend/`)
- `frontend/src/components/SiteHeader.tsx`, `SiteFooter.tsx`, `frontend/src/app/layout.tsx`, `frontend/src/app/page.tsx`: responsive site layout, landing page, 3-step How It Works, placeholder pricing/GST summary (`₹1,178.82`), and Mumbai hub placeholder notice.
- `frontend/src/components/RegistrationForm.tsx` & `frontend/src/app/register/page.tsx`: accessible 4-field guest registration form (`fullName`, `email`, `+91` `phone`, optional `notes`), mirrored validation, `sessionStorage` token handoff, and redirect to `/status/[id]`.
- `frontend/src/app/status/page.tsx`, `frontend/src/components/StatusDetailClient.tsx`, `frontend/src/app/status/[id]/page.tsx`, `frontend/src/components/StatusCard.tsx`: guest status lookup and detail views with fallback token verification and Day 4–5 Razorpay checkout banner.

## Environment Variable Names (No Values)

- `frontend/.env.example`: `NEXT_PUBLIC_FIREBASE_API_KEY`, `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`, `NEXT_PUBLIC_FIREBASE_PROJECT_ID`, `NEXT_PUBLIC_FIREBASE_APP_ID`, `NEXT_PUBLIC_USE_FIREBASE_EMULATOR`, `NEXT_PUBLIC_FUNCTIONS_BASE_URL`
- `functions/.env.example`: `ALLOWED_ORIGIN`, `REGISTRATION_BASE_FEE_PAISE`, `REGISTRATION_GST_PERCENT`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` *(Razorpay values unused on Day 2–3)*

## Verified Checks

- `npm run typecheck`, `npm run lint`, `npm run build`, and `npm test` (`functions`: 18/18, `frontend`: 12/12) all exited `0` after the final code edit.
- `firestore.rules` remains fail-closed (`allow read, write: if false;`).
- **Pre-Day 4–5 note:** Run a live Firebase Emulator Suite smoke test (`createRegistration` -> Firestore rules deny check -> `getRegistrationStatus`) when online before implementing Razorpay payments.
