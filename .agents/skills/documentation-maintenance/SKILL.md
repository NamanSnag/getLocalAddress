---
name: documentation-maintenance
description: >-
  Updates Get Local Address docs (ARCHITECTURE.md, ROADMAP.md, PRODUCT.md,
  README.md, and docs/handoffs READMEs) strictly from verified code, tests,
  and review artifacts.
---

# Documentation Maintenance

## Execution Procedure
1. **Verify ground truth first**: Read implemented files (`frontend/`, `functions/`, `firestore.rules`), `PLAN.md`, `TEST_REPORT.md`, and `REVIEW.md`. Never document planned features as live.
2. **Update documents cleanly**:
   - `docs/ARCHITECTURE.md`: Record verified Next.js routes, Cloud Functions endpoints, Firestore collections, security rules boundaries, Razorpay/WhatsApp integrations, and Architecture Change Log.
   - `docs/ROADMAP.md`: Update Phase 1/Phase 2 activity statuses and completed milestone log.
   - `docs/PRODUCT.md` / `README.md`: Update if client dependencies, environment variable names, or setup commands change.
   - `docs/handoffs/<feature-slug>/README.md`: Concise verified delivery summary (env var names only, never secret values).
3. **Preserve integrity**: Keep unrelated sections intact and confirm every documented path, command, and status matches verified repo files.
