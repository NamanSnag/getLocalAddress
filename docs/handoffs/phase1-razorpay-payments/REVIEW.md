# Code & Security Review — Phase 1 Day 4–5 (`phase1-razorpay-payments`)

- **Milestone:** Phase 1 — Day 4 & Day 5 (`docs/ROADMAP.md`)
- **Feature Slug:** `phase1-razorpay-payments`
- **Plan:** `docs/handoffs/phase1-razorpay-payments/PLAN.md`
- **Test Report:** `docs/handoffs/phase1-razorpay-payments/TEST_REPORT.md`
- **Date:** 2026-12-26
- **Verdict:** **Approved**

---

## 1. Executive Summary

All findings from the initial review (**M-1**, **M-2**, **L-1**, **L-2**, and **L-3** backend test additions) have been resolved cleanly and surgically.

The Day 4–5 implementation delivers server-authoritative Razorpay order creation (`createRazorpayOrder`), checkout HMAC-SHA256 verification (`verifyRazorpayPayment`), raw-body idempotent webhook processing (`razorpayWebhook`), confirmed `₹499 + 18% GST = ₹588.82` pricing, and Mumbai delivery address activation (`Suite <registrationId>, <MUMBAI_HUB_ADDRESS>`) while keeping `firestore.rules` fail-closed (`allow read, write: if false;`) and keeping Razorpay secrets and customer PII strictly out of `frontend/` bundles and application logs.

---

## 2. Security, Payment Integrity & Karpathy Checklist

| Audit Area | Status | Notes |
| :--- | :--- | :--- |
| Server-authoritative order amount & currency | Pass | `createRazorpayOrderHandler` reads `pricing.totalAmountPaise` and `pricing.currency` from stored `registrations/{id}` (`functions/src/paymentHandlers.ts`). |
| Timing-safe HMAC-SHA256 verification | Pass | `verifyRazorpaySignatureHex` validates strict 64-char hex and uses `crypto.timingSafeEqual` for both `${orderId}\|${paymentId}` and `req.rawBody` webhooks. |
| Raw vs parsed webhook body integrity | Pass | `razorpayWebhookHandler` requires `Buffer.isBuffer(req.rawBody)` and never falls back to `req.body`. |
| Order-swap prevention | Pass | `verifyRazorpayPaymentHandler` and `activatePaymentFromCheckout` enforce `razorpay_order_id === stored.razorpayOrderId`. |
| Webhook amount/currency verification | Pass | `processRazorpayWebhookEvent` fails closed when `amountPaise !== record.pricing.totalAmountPaise \|\| currency !== record.pricing.currency` (including `null` values), and `extractWebhookDetails` strictly reads `orderEntity.amount_paid` for `order.paid`. |
| Webhook transactional idempotency & `payment.failed` safety | Pass | `processRazorpayWebhookEvent` runs inside a single Firestore transaction, records `processed_webhooks/{eventId}`, preserves `mumbaiAddress`/`paidAt` when already active, and ignores `payment.failed` on already-paid records. |
| Frontend checkout modal state & error handling | Pass | `StatusDetailClient.tsx` tracks `paymentSucceededInModal` and `paymentFailedInModal` so `onDismiss` never overwrites `onFailure` feedback, keeps `isPaying` accurate while the modal is open, and refreshes registration state on `409`. |
| `firestore.rules` & secret/PII isolation | Pass | `firestore.rules` remains `allow read, write: if false;`; zero `RAZORPAY_*` secrets in `frontend/`; zero raw PII/secrets in logs or Razorpay order notes. |
| Code simplicity & shared helpers | Pass | `mapSnapshotToRegistrationRecord` is exported from `functions/src/registrationHandlers.ts` and reused in `functions/src/paymentHandlers.ts`. |
| Test alignment with `TEST_REPORT.md` | Pass | Matches observed test files (`functions/`: 30 tests across 4 files; `frontend/`: 15 tests across 5 files) and accurately documents Day 6 live Emulator / Razorpay Test Mode scope. |

---

## 3. Resolution Verification of Prior Findings

- **M-1 (Checkout `onFailure` / `onDismiss` race):** Resolved in `frontend/src/components/StatusDetailClient.tsx`. `onFailure` sets `paymentFailedInModal = true` without prematurely clearing `isPaying` while the modal remains open; `onDismiss` preserves failure feedback when `paymentFailedInModal` is `true`, exits early if `paymentSucceededInModal` is `true`, and clears `isPaying` cleanly.
- **M-2 (Webhook `null` amount/currency bypass):** Resolved in `functions/src/paymentHandlers.ts`, verified by unit test in `functions/tests/paymentHandlers.test.ts`.
- **L-1 (Duplicate snapshot mapper):** Resolved via shared `mapSnapshotToRegistrationRecord` in `functions/src/registrationHandlers.ts` and `functions/src/paymentHandlers.ts`.
- **L-2 (`response.json()` parse error & `409` UI refresh):** Resolved in `functions/src/paymentHandlers.ts` (`RazorpayGatewayError` on invalid JSON) and `frontend/src/components/StatusDetailClient.tsx` (refreshing status on `409`).
- **L-3 (Backend gateway test coverage):** Resolved for `defaultCreateRazorpayOrder` in `functions/tests/paymentHandlers.test.ts`; live Firestore Emulator, Razorpay Test Mode end-to-end verification, and optional React DOM component tests remain scheduled under Day 6 (`TEST_REPORT.md` Section 3).
