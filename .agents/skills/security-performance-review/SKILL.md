---
name: security-performance-review
description: >-
  Audits Get Local Address changes for Razorpay HMAC/webhook integrity,
  Firestore Security Rules isolation, Firebase Auth admin gating, secret/PII
  protection, and query/function performance bottlenecks.
---

# Security, Payment Integrity & Performance Review

## Execution Procedure
1. **Razorpay Payment & Webhook Security**:
   - Verify order amount and currency are computed/enforced server-side in `functions/` (never trust client-submitted price amounts).
   - Verify Razorpay payment signatures (`order_id|payment_id`) and webhook headers (`x-razorpay-signature` over raw request body) use timing-safe comparison (`crypto.timingSafeEqual`).
   - Verify webhook idempotency (Firestore transaction checking processed event/payment IDs) so duplicate events cannot double-issue or corrupt state.
2. **Firestore Security Rules & Firebase Auth**:
   - Verify `firestore.rules` blocks unauthenticated or cross-user reads/writes on registrations, payments, Mumbai addresses, and parcel logs.
   - Verify admin dashboard operations enforce server-side Firebase Auth tokens + admin role/custom claims.
3. **Secrets & Customer PII Privacy**:
   - Verify `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, WhatsApp API tokens, and service-account keys never enter `NEXT_PUBLIC_*` client code or logs.
   - Verify customer phones, emails, addresses, and payment payloads are omitted from structured logs and client error responses.
4. **Performance & Reliability**:
   - Check bounded Firestore queries (`limit()`, cursor pagination for admin customer/parcel lists), Cloud Function cold-start/timeout bounds, and external API error handling.
5. **Report findings**: Record severity-ranked findings (`Critical`, `High`, `Medium`, `Low`) and concrete fixes in `REVIEW.md`.
