---
name: testing-debugging
description: >-
  Designs and runs tests for Get Local Address across Next.js registration/UI,
  Firestore rules/records, Razorpay orders, HMAC verification, duplicate
  webhooks, and parcel/WhatsApp workflows.
---

# Testing and Debugging

## Execution Procedure
1. **Derive test cases from requirements**:
   - Read `PLAN.md` and cover happy paths, boundary conditions, invalid inputs, and failure states:
     - Registration form validation & failed submission recovery
     - Firestore record creation, Mumbai address issuance, and security rule denial for unauthorized writes
     - Razorpay order creation, payment success & failure flows
     - Server-side HMAC signature verification (valid + tampered signature rejection)
     - Webhook processing & duplicate/replayed event idempotency
     - Phase 2 admin access checks, parcel storage/status transitions, and WhatsApp notification fallback/retry behavior (mocked provider)
2. **Reproduce before fixing (for bugs)**: Write a minimal failing test isolating the defect first.
3. **Execute & verify**:
   - Run all unit/integration/emulator checks, `tsc --noEmit`, lint, and build checks after the final edit.
   - Never skip failing tests or relax assertions.
4. **Document results**: Write `docs/handoffs/<feature-slug>/TEST_REPORT.md` with exact commands, pass/fail counts, environment scope (mocked vs emulator vs staging), and edge cases tested.
