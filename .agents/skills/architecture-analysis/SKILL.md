---
name: architecture-analysis
description: >-
  Inspects the Get Local Address Next.js, Firebase Cloud Functions, Firestore,
  Razorpay, and WhatsApp codebase, module boundaries, data flows, and rules to
  identify dependencies and risks before planning or documenting changes.
---

# Architecture Analysis

## Execution Procedure
1. **Verify actual repository state**: List directories and read `package.json`, `firebase.json`, `firestore.rules`, `frontend/`, `functions/`, and `docs/ARCHITECTURE.md`. Never assume modules exist until observed.
2. **Map boundaries & data flow**:
   - Trace request paths: `Next.js` UI -> `Cloud Functions` HTTP/Callable API -> validation/auth -> `Cloud Firestore` / `Razorpay` / `WhatsApp Business API`.
   - Trace webhook paths: `Razorpay` -> raw-body HMAC signature verify -> transactional Firestore idempotency check -> address activation.
3. **Evaluate against guardrails**:
   - Ensure Razorpay key secrets, webhook secrets, Firebase Admin SDK ops, and WhatsApp tokens stay strictly inside `functions/`.
   - Ensure `firestore.rules` enforce least privilege and never permit client tampering of payment/address/admin fields.
4. **Identify simplest integration path**: Extend existing Cloud Functions/modules cleanly without unnecessary queues or frameworks unless justified.
5. **Verify claims**: Every file path, rule, and integration named in the analysis must be directly observed in the repo.
