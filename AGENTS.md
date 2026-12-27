# Get Local Address — Shared Project Instructions

> **Source of truth** for all AI coding agents (Antigravity, Claude Code, Codex, Cursor, etc.). Tool-specific behavior lives in tool adapters (such as `GEMINI.md`).

## 1. Project Overview

**Get Local Address** is a web platform enabling customers to register, pay a registration fee via Razorpay, receive a local delivery address in Mumbai, and manage parcel receiving, storage, pickup/delivery, and automated WhatsApp notifications.

- **Product scope & client dependencies**: [docs/PRODUCT.md](docs/PRODUCT.md)
- **System architecture & stack**: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
- **Milestones & progress**: [docs/ROADMAP.md](docs/ROADMAP.md)
- **Multi-agent workflow & handoffs**: [docs/WORKFLOW.md](docs/WORKFLOW.md)

*Current state:* Phase 1 Day 1–6 foundation and Phase 2A Admin Auth & Customer Dashboard (`frontend/` landing/register/status pages + Razorpay checkout UI + `/admin/login`, `/admin`, `/admin/customers/[id]` + React DOM tests, `functions/` `health`/`createRegistration`/`getRegistrationStatus`/`createRazorpayOrder`/`verifyRazorpayPayment`/`razorpayWebhook`/`adminListCustomers`/`adminGetCustomer`/`adminUpdateRegistrationStatus` + local `setAdminClaim` CLI + Auth/Firestore Emulator/rules tests, `firebase.json`, `firebase.test.json`, `.firebaserc` linked to `learner-4bc35`, composite `firestore.indexes.json`, fail-closed `firestore.rules`) are implemented and verified; Day 7 production deployment and Phase 2B/2C operations are not implemented yet. Never invent files, Firebase rules, environment secrets, or deployed URLs that do not exist in the repository.

## 2. Core Coding Principles (Karpathy-Inspired)

1. **Think before coding**: Do not assume or hide confusion. Surface missing client inputs (pricing, final form fields, Razorpay/WhatsApp templates), edge cases, and tradeoffs before writing code.
2. **Simplicity first**: Write the minimum code that solves the approved phase/task. Avoid speculative abstractions, single-use wrappers, and building Phase 2 operations inside Phase 1 unless approved.
3. **Surgical changes**: Touch only what the task requires. Match existing style, leave unrelated code untouched, and remove only unused imports/variables/code created by your own edits.
4. **Goal-driven execution**: Convert tasks into verifiable criteria (validation unit tests, Firestore emulator/unit checks, HMAC signature & webhook idempotency tests, `tsc --noEmit`, lint/build) and verify them before claiming completion.

## 3. Security, Payment Integrity & Privacy Rules

- **Server-side payment verification only**: Never mark a registration paid or issue a Mumbai delivery address based on client-side Razorpay checkout responses alone. Always verify Razorpay signatures and webhooks server-side in Firebase Cloud Functions using HMAC-SHA256 timing-safe comparison and idempotent event handling (reject replayed/duplicate webhook events safely).
- **Least-privilege Firestore access**: Enforce strict `firestore.rules` (block unauthenticated reads/writes to payment records, customer PII, and parcel admin operations; verify Firebase Auth admin roles/claims server-side).
- **Customer PII & secrets protection**: Treat customer contact details, phone numbers, local address assignments, parcel records, Razorpay keys/webhook secrets, and WhatsApp Business API tokens as sensitive. Never expose secret keys to `frontend/` (`NEXT_PUBLIC_*`) or log raw payment payloads, signatures, tokens, or PII.
- **Fail safely**: Handle payment gateway timeouts, webhook signature mismatches, and WhatsApp API errors gracefully without corrupting registration state or exposing internal stack traces.

## 4. Development Lifecycle & Approval Gates

All feature work follows this 9-step lifecycle:

1. **Requirement analysis** (`planner`)
2. **Planning** (`planner`) -> writes/updates plan in `docs/handoffs/`
3. **Human approval** *(required before any implementation)*
4. **Implementation** (`developer`)
5. **Automated testing** (`tester`) -> writes/runs tests and records report
6. **Code review** (`reviewer`) -> produces severity-ranked findings
7. **Fixes** (`developer` + re-verification by `tester`/`reviewer`)
8. **Documentation update** (`documenter`)
9. **Human approval for final completion** *(required before closing)*

### Hard Guardrails
- **No autonomous commits, pushes, Firebase deployments (`firebase deploy`), or destructive operations** (`rm -rf`, Firestore wipes, force resets) without explicit user approval.
- **No unverified handoffs**: Never assume another agent's output is complete or passing—verify files, diffs, and test outputs directly.
- **Scope discipline**: Only implement approved requirements.

## 5. Agent Roles & Context Continuity

| Role | Agent File | Primary Responsibility |
| :--- | :--- | :--- |
| Planner | `.agents/agents/planner.md` | Analyze requirements & Firebase/Next.js architecture; produce plan; never implement |
| Developer | `.agents/agents/developer.md` | Implement approved plan surgically; run relevant checks |
| Tester | `.agents/agents/tester.md` | Write unit/integration tests (including payment/webhook edge cases); verify fixes |
| Reviewer | `.agents/agents/reviewer.md` | Audit correctness, security, Razorpay/Firestore rules, performance, and coverage |
| Documenter | `.agents/agents/documenter.md` | Update `docs/` and progress only for verified work |

When switching agents or models, hand off state through documented files in `docs/handoffs/` (plan, test report, review findings) and keep `docs/ROADMAP.md` current so context is never trapped in chat history.
