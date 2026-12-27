# Code Review — Phase 2A: Admin Authentication & Customer Dashboard

- **Milestone:** Phase 2A (`docs/ROADMAP.md`)
- **Feature Slug:** `phase2-admin-dashboard`
- **Plan:** `docs/handoffs/phase2-admin-dashboard/PLAN.md`
- **Test Report:** `docs/handoffs/phase2-admin-dashboard/TEST_REPORT.md`
- **Reviewer:** Reviewer Agent (read-only)
- **Date:** 2026-12-27
- **Verdict:** **Approved**

---

## 1. Executive Summary

Re-verified all Phase 2A implementation, security, and test updates following the initial `Changes Requested` review. All 5 findings (1 High, 1 Medium, 3 Low) are cleanly resolved with targeted fixes and matching unit, React DOM, and live Auth + Firestore Emulator regression tests (`84/84` tests passing alongside `typecheck`, `lint`, and `build` in `TEST_REPORT.md`). Scope remains strictly within Phase 2A (`PLAN.md`), with fail-closed `firestore.rules`, zero `statusTokenHash` or PII leakage, and no regressions.

---

## 2. Verification of Previously Reported Findings

| Severity | Finding | Resolution Verified | Evidence |
| :--- | :--- | :--- | :--- |
| **High** | Suspended Mumbai address could be overwritten back to `"active"` by replaying `verifyRazorpayPayment` or via delayed Razorpay webhooks | **Resolved** | `activatePaymentFromCheckout` (`functions/src/paymentHandlers.ts:245-250`) and `processRazorpayWebhookEvent` (`functions/src/paymentHandlers.ts:371-381`) now short-circuit on `paymentStatus === "paid" || registrationStatus === "paid"`, returning `"ignored_already_paid"` when `addressStatus === "suspended"` without mutating `addressStatus`. Verified by `functions/tests/paymentHandlers.test.ts:436-472,766-814` and `functions/tests/emulator/adminFlow.emulator.test.ts:471-551`. |
| **Medium** | Revoking admin privileges via `setAdminClaim --revoke` did not invalidate active Firebase ID tokens | **Resolved** | `defaultVerifyIdToken` (`functions/src/adminAuth.ts:25-27`) now passes `checkRevoked = true` (`getAuth().verifyIdToken(token, true)`), and `applyAdminClaimForEmail` (`functions/src/setAdminClaim.ts:19-21`) calls `auth.revokeRefreshTokens(user.uid)` when `!grantAdmin`. Verified with live Auth Emulator tokens (`401` after revocation) in `functions/tests/emulator/adminFlow.emulator.test.ts:553-594`. |
| **Low** | Uncancelled async callbacks in `AdminAuthGuard` and `AdminDashboardClient` could race on unmount or rapid filter/page changes | **Resolved** | `AdminAuthGuard.tsx:48-100` guards async `onAuthStateChanged` transitions with `let active = true` and cleans up on unmount. `AdminDashboardClient.tsx:52-87` guards `loadCustomers` state updates with a monotonic `requestSeqRef` counter. |
| **Low** | Customer `/status` page rendered payment prompt copy when a paid registration's address was `"suspended"` | **Resolved** | `StatusCard.tsx:86-88,172-184,265-270` adds `isPaidAndSuspended` and renders a dedicated `"Mumbai Delivery Address Suspended"` notice and `"Suspended — please contact support"` status without a payment CTA. Verified in `frontend/tests/StatusCardAndDetail.test.tsx:293-317`. |
| **Low** | Minor CLI arg edge case (`--email --revoke`) and test coverage gaps (`InvalidCursorError`, pagination, remaining admin actions) | **Resolved** | `parseCliArgs` (`functions/src/setAdminClaim.ts:39-44`) rejects flag-like `--email` values (`functions/tests/adminValidation.test.ts:130-141`); `adminFlow.emulator.test.ts:404-428` verifies `InvalidCursorError` (`400`); `AdminDashboard.test.tsx:161-190` covers `Next`/`Previous`/page size; `AdminCustomerDetail.test.tsx:168-383` covers `manual_mark_paid`, `suspend_address`, and `reactivate_address`. |

---

## 3. Final Audit Checklist

1. **Scope Alignment (`PLAN.md`):** Phase 2A only; no Phase 2B `parcels` collection/handlers, no Phase 2C WhatsApp integrations, and no Phase 1 Day 7 deployment artifacts (`apphosting.yaml`).
2. **Admin Auth & Claim Integrity:**
   - `verifyAdminBearerToken` (`functions/src/adminAuth.ts:32-72`) enforces `401` on missing/malformed/invalid/revoked tokens and `403` unless `decoded.admin === true`.
   - `functions/src/setAdminClaim.ts` remains a local CLI script (`if (require.main === module)`) and is not exported from `functions/src/index.ts`.
   - `firestore.rules:1-10` remains `allow read, write: if false;`, verified across all 4 collections (`registrations`, `razorpay_orders`, `processed_webhooks`, `admin_audit_logs`) even for `{ admin: true }` client SDK callers.
3. **Bounded Queries & `firestore.indexes.json` Alignment:**
   - `adminListCustomers` enforces `1 <= limit <= 100`, validates `cursor` against `REGISTRATION_ID_REGEX` (`InvalidCursorError` -> `400`), uses `limit + 1` cursor pagination + `.count().get()` aggregations, and `adminGetCustomer` bounds `admin_audit_logs` to `.limit(20)`.
   - `firestore.indexes.json:1-33` matches the filtered `registrations` and `admin_audit_logs` queries.
4. **Secret / PII Protection & Karpathy Discipline:**
   - Explicit allowlist DTOs (`toAdminCustomerSummary`, `toAdminCustomerDetail`) exclude `statusTokenHash`; `admin_audit_logs` stores zero raw customer PII; handlers emit zero secret/PII logs; edits remain minimal and surgical.
5. **Consistency with `TEST_REPORT.md`:**
   - Verified test file assertions and counts match `docs/handoffs/phase2-admin-dashboard/TEST_REPORT.md` (`44` backend unit, `33` frontend unit/DOM, `7` Auth+Firestore Emulator & rules = `84/84` passing).
