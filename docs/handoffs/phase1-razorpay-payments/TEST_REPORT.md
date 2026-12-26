# Test Report — Phase 1 Day 4–5: Razorpay Checkout, HMAC Verification & Webhooks

- **Milestone:** Phase 1 — Day 4 & Day 5 (`docs/ROADMAP.md`)
- **Feature Slug:** `phase1-razorpay-payments`
- **Plan:** `docs/handoffs/phase1-razorpay-payments/PLAN.md`
- **Date:** 2026-12-26
- **Environment:** macOS, `node` `v26.7.0`, `npm` `11.19.0`, OpenJDK `21.0.11`

---

## 1. Summary

| Check | Scope | Command | Result | Notes |
| :--- | :--- | :--- | :--- | :--- |
| Typecheck | `functions/` & `frontend/` | `npm run typecheck` | Pass | `tsc -p tsconfig.typecheck.json` and `tsc --noEmit` exited `0` |
| Lint | `functions/` & `frontend/` | `npm run lint` | Pass | ESLint exited `0` across both packages |
| Production Build | `functions/` & `frontend/` | `npm run build` | Pass | `functions` compiled to `lib/`; `next build` generated `/`, `/register`, `/status`, `/status/[id]` |
| Unit & Handler Tests (`functions/`) | Validation, registration, Razorpay orders/HMAC/webhooks | `npm --prefix functions test` | Pass (30/30) | 4 test files (`health`, `registrationValidation`, `registrationHandlers`, `paymentHandlers`) |
| Unit Tests (`frontend/`) | Pricing, API client, checkout loader, Firebase | `npm --prefix frontend test` | Pass (15/15) | 5 test files (`firebase`, `siteConfig`, `registrationValidation`, `registrationApi`, `razorpayCheckout`) |
| Secret Isolation Audit | `frontend/` vs `functions/` | `grep -rnE ...` | Pass | `RAZORPAY_KEY_SECRET` and `RAZORPAY_WEBHOOK_SECRET` appear only in `functions/` |
| Live Emulator / Razorpay Sandbox | End-to-end Firestore + Razorpay | — | Not run | Deferred to Day 6 integration testing / once Razorpay Test keys & emulator binaries are configured |

---

## 2. Detailed Test Coverage (Observed After Final Edit)

### `functions/` (`npm --prefix functions test` — 30/30 passed)
- `tests/health.test.ts` (2 tests): `GET` 200 payload, `POST` 405 rejection.
- `tests/registrationValidation.test.ts` (10 tests): registration validation/normalization, status lookup validation, and `validateVerifyPaymentInput` (allowlist, uppercase normalization, hex signature + ID bounds).
- `tests/registrationHandlers.test.ts` (8 tests): CORS, creation, `49900` + `18%` GST (`58882` paise, `isPlaceholder: false`), collision retry, `MAX_ID_ATTEMPTS` exhaustion, `getServerPricingConfig` 0% GST/fallback, and `getRegistrationStatusHandler`.
- `tests/paymentHandlers.test.ts` (10 tests):
  - `createRazorpayOrderHandler`: creates order using authoritative stored `58882` paise, persists `razorpayOrderId` + `razorpay_orders/{orderId}`, returns `{ keyId, orderId, amountPaise, currency, registrationId }`, rejects already-paid (`409`), unconfigured (`503`), and gateway failures (`502`).
  - `defaultCreateRazorpayOrder`: calls `https://api.razorpay.com/v1/orders` with HTTP Basic auth and converts non-JSON/error gateway responses to `RazorpayGatewayError`.
  - `verifyRazorpayPaymentHandler`: verifies HMAC-SHA256 (`order_id|payment_id`), activates `paid`/`paid`/`active` + `Suite GLA-ABCD2345, ...`, guarantees idempotency without overwriting `paidAt`, and rejects tampered signatures or mismatched `order_id` (`400`).
  - `razorpayWebhookHandler`: verifies `x-razorpay-signature` strictly against `req.rawBody` `Buffer` (rejects missing `rawBody` with `400` and tampered `rawBody` vs parsed body with `401`), activates via `payment.captured` + `razorpay_orders/{orderId}`, ignores duplicate `x-razorpay-event-id` replays (`already_processed`), marks `paymentStatus: "failed"` on `payment.failed` only when unpaid (leaving already-paid records untouched), ignores `order.paid` amount mismatches, and fails closed (`ignored_amount_mismatch`) when `amount`/`currency` are missing (`null`).

### `frontend/` (`npm --prefix frontend test` — 15/15 passed)
- `tests/firebase.test.ts` (4 tests)
- `tests/siteConfig.test.ts` (2 tests): `49900` + `18%` = `58882` (`₹588.82`, `isPlaceholder: false`).
- `tests/registrationValidation.test.ts` (3 tests)
- `tests/registrationApi.test.ts` (4 tests): `createRegistrationRequest`, `getRegistrationStatusRequest`, `createRazorpayOrderRequest`, `verifyRazorpayPaymentRequest`, malformed payload (`502`), and network failure (`0`).
- `tests/razorpayCheckout.test.ts` (2 tests): modal option mapping, `handler`, `payment.failed`, `modal.ondismiss`, and unavailable `window.Razorpay` error handling.

---

## 3. Scope & Environment Caveats
- Backend payment/webhook tests run against an in-memory `PaymentStore` and mocked Razorpay order client; live Firestore transaction behavior and Razorpay Test Mode checkout/webhook verification remain part of Day 6 integration testing once Razorpay Test credentials are added to `functions/.env`.
- `firestore.rules` remains fail-closed (`allow read, write: if false;`).
