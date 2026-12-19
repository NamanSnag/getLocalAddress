---
name: feature-implementation
description: >-
  Executes an approved Get Local Address plan surgically across Next.js,
  Tailwind CSS, Firebase Cloud Functions, Firestore, Razorpay, and WhatsApp
  integrations. Use only after human approval of PLAN.md.
---

# Feature Implementation

## Execution Procedure
1. **Confirm approval & context**: Read approved `PLAN.md`, `AGENTS.md`, `docs/ARCHITECTURE.md`, and target source/rule files before editing.
2. **Implement task by task**:
   - Follow `PLAN.md` order and `karpathy-coding-principles`.
   - Enforce server-side Razorpay signature/webhook verification, transactional idempotency (`webhookEvents` / `payment_id` dedupe), strict `firestore.rules`, and Firebase Auth admin role checks.
   - Keep external gateway failures safe without leaking stack traces, secrets, or PII.
3. **Stay strictly in scope**: Surface blocking missing client dependencies (pricing, keys, fields) instead of guessing hardcoded production behavior.
4. **Run local verification**: Execute unit/integration tests, `tsc --noEmit`, lint, and build checks after the final edit.
5. **Prepare handoff**: Summarize modified files and exact observed command outputs for `tester` and `reviewer`.
