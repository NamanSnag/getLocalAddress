---
name: code-review
description: >-
  Performs structured, read-only code reviews of Get Local Address diffs and
  files for correctness, simplicity, maintainability, payment state transitions,
  and test coverage, reporting severity-ranked findings.
---

# Code Review

## Execution Procedure
1. **Inspect context & diff**: Read `AGENTS.md`, `PLAN.md`, `TEST_REPORT.md`, `firestore.rules`, and all modified/created files in `frontend/` and `functions/`.
2. **Audit correctness & scope**:
   - Confirm changes match approved `PLAN.md` without unrequested features or Phase 2 scope creep.
   - Check registration validation, state machine transitions (`pending_payment` -> `paid` -> `address_issued`), parcel duration/pickup date logic, and error paths.
3. **Audit simplicity & Karpathy compliance**: Flag over-engineered abstractions, duplicated logic, or non-surgical edits.
4. **Audit test coverage**: Independently confirm tests exist for happy paths, validation errors, failed payments, and duplicate webhooks.
5. **Report findings**:
   - Classify by severity (`Critical`, `High`, `Medium`, `Low`) with exact `file:line`, impact, and minimal remediation steps.
   - Write to `docs/handoffs/<feature-slug>/REVIEW.md` with verdict (`Approved`, `Changes Requested`, or `Blocked`) without altering application code.
