# Phase 1 Day 4–5 Delivery Summary — `phase1-razorpay-payments`

- **Plan:** [PLAN.md](PLAN.md)
- **Test Report:** [TEST_REPORT.md](TEST_REPORT.md)
- **Code & Security Review:** [REVIEW.md](REVIEW.md) (Verdict: **Approved**)

---

## Delivered Functionality

### Backend (`functions/`)
- **Confirmed Pricing (`₹499 + 18% GST = ₹588.82`):** Updated `DEFAULT_BASE_FEE_PAISE` (`49900`, `18%` GST, `58882` total, `isPlaceholder: false`) in `functions/src/registrationHandlers.ts`.
- **`createRazorpayOrder` (`functions/src/paymentHandlers.ts`):** `POST` endpoint verifying `statusToken` via `timingSafeEqual`, rejecting already-paid registrations (`409`), reading authoritative `pricing.totalAmountPaise` from Firestore, creating orders via Razorpay Orders REST API (Basic auth), and atomically saving `razorpayOrderId` + `razorpay_orders/{orderId}`.
- **`verifyRazorpayPayment` (`functions/src/paymentHandlers.ts`):** `POST` endpoint verifying `statusToken`, confirming `razorpay_order_id === stored.razorpayOrderId`, verifying HMAC-SHA256 of `${razorpay_order_id}|${razorpay_payment_id}` with `RAZORPAY_KEY_SECRET` via `crypto.timingSafeEqual`, and atomically activating `paid` / `paid` / `active` with `mumbaiAddress: "Suite <registrationId>, <MUMBAI_HUB_ADDRESS>"`.
- **`razorpayWebhook` (`functions/src/paymentHandlers.ts`):** `POST` endpoint verifying `x-razorpay-signature` over `req.rawBody` `Buffer` bytes with `RAZORPAY_WEBHOOK_SECRET` via `crypto.timingSafeEqual`, enforcing transactional idempotency in `processed_webhooks/{eventId}`, validating exact `amountPaise` + `currency` on `payment.captured` / `order.paid`, and marking `paymentStatus: "failed"` on `payment.failed` only when not already paid.

### Frontend (`frontend/`)
- Updated `frontend/src/lib/siteConfig.ts`, `frontend/src/app/page.tsx`, `frontend/src/app/register/page.tsx`, and `frontend/src/components/RegistrationForm.tsx` for confirmed `₹499 + 18% GST = ₹588.82` pricing and live checkout flow.
- Added `createRazorpayOrderRequest` & `verifyRazorpayPaymentRequest` in `frontend/src/lib/registrationApi.ts` and Razorpay Checkout script loader (`frontend/src/lib/razorpayCheckout.ts`).
- Updated `frontend/src/components/StatusCard.tsx` and `frontend/src/components/StatusDetailClient.tsx` with Pay / Retry Payment modal flow, safe `onFailure`/`onDismiss`/`409` handling, and an Active Mumbai Delivery Address card with accessible `Copy Address` feedback.

## Environment Variable Names (No Values)

- `functions/.env.example`: `ALLOWED_ORIGIN`, `REGISTRATION_BASE_FEE_PAISE` (`49900`), `REGISTRATION_GST_PERCENT` (`18`), `MUMBAI_HUB_ADDRESS`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`
- `frontend/.env.example`: unchanged (`NEXT_PUBLIC_FIREBASE_*`, `NEXT_PUBLIC_USE_FIREBASE_EMULATOR`, `NEXT_PUBLIC_FUNCTIONS_BASE_URL`)

## Verified Checks & Remaining Day 6 Scope

- `npm run typecheck`, `npm run lint`, `npm run build`, and `npm test` (`functions`: 30/30, `frontend`: 15/15) all exited `0` after the final code edit.
- `firestore.rules` remains fail-closed (`allow read, write: if false;`).
- **Day 6 scope:** Run live Firebase Emulator Suite + Razorpay Test Mode integration tests once Razorpay test credentials are placed in `functions/.env`.
