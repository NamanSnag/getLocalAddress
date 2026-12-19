---
name: feature-planning
description: >-
  Turns a Get Local Address feature or milestone request into a structured,
  testable implementation plan with task breakdown, client dependencies,
  payment/Firestore risks, and human approval gates.
---

# Feature Planning

## Execution Procedure
1. **Gather context**: Read `AGENTS.md`, `docs/PRODUCT.md`, `docs/ARCHITECTURE.md`, `docs/ROADMAP.md`, and inspect actual files in `frontend/`, `functions/`, and `firestore.rules`.
2. **Clarify ambiguities & client dependencies**: Surface missing product details (pricing, exact registration fields, Mumbai address format, Firebase project config, Razorpay test/live keys, WhatsApp Business templates) before locking assumptions.
3. **Assess security & payment boundaries**:
   - Specify server-side validation, Firebase Auth / admin claims, Firestore security rules, Razorpay HMAC + webhook idempotency, and PII log redaction.
4. **Decompose into ordered tasks**:
   - Explicitly list files expected to be created or modified across `frontend/`, `functions/`, and config, plus out-of-scope items (e.g., Phase 2 deferral during Phase 1).
5. **Define test & verification criteria**:
   - List required unit/integration tests (`tester`) covering form validation, Firestore state transitions, payment verification, duplicate webhooks, and failure handling.
6. **Save plan & pause**:
   - Save to `docs/handoffs/<feature-slug>/PLAN.md`.
   - Stop and request **human approval (Step 3)** before any implementation.
