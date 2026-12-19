# Get Local Address — AI Development Workflow & Agent Switching Guide

Designed for a **solo developer** using Antigravity (IDE, Desktop App, or `agy` CLI) and portable to other coding agents via `AGENTS.md`.

---

## 1. The 9-Step Development Lifecycle

| Step | Owner | Deliverable / Gate |
| :--- | :--- | :--- |
| 1. Requirement analysis | `planner` | Clarified scope, client dependencies, and constraints |
| 2. Planning | `planner` | `docs/handoffs/<feature>/PLAN.md` |
| **3. Human approval** | **You** | Explicit approval before any implementation |
| 4. Implementation | `developer` | Minimal, surgical code changes + sanity checks |
| 5. Automated testing | `tester` | Unit/integration tests + `docs/handoffs/<feature>/TEST_REPORT.md` |
| 6. Code review | `reviewer` | Severity-ranked findings in `docs/handoffs/<feature>/REVIEW.md` |
| 7. Fixes | `developer` + `tester`/`reviewer` | Resolved issues + re-verified tests/review |
| 8. Documentation update | `documenter` | Updated `docs/ARCHITECTURE.md`, `docs/ROADMAP.md`, feature docs |
| **9. Human approval** | **You** | Final sign-off (and optional manual approval for `git commit` / deploy) |

### Non-Negotiable Rules
- No automatic Firebase deployment (`firebase deploy`), destructive commands, or Git commits without your approval.
- No agent may assume a prior step passed without reading the code/tests/report and verifying it.

---

## 2. Lightweight Handoff Protocol (`docs/handoffs/`)

For any milestone or feature (e.g., `phase1-registration`, `razorpay-payments`, `phase2-parcel-ops`), keep a folder `docs/handoffs/<feature-slug>/`:
- `PLAN.md` (written by `planner`): goal, client dependencies/assumptions, impacted files, ordered tasks, test plan, security/payment checks.
- `TEST_REPORT.md` (written by `tester`): tests added, commands run, pass/fail output, edge cases covered.
- `REVIEW.md` (written by `reviewer`): findings grouped by `Critical` / `High` / `Medium` / `Low`, payment/Firestore security check, verdict.
- `README.md` (written by `documenter`): verified summary once complete.

---

## 3. How to Select and Switch Agents in Antigravity

All 5 custom agents live in `.agents/agents/` with `mainAgent: true`, `subagent: true`, and `model: inherit`:

- **Antigravity CLI (`agy`)**: Run `/agents` to switch among `planner`, `developer`, `tester`, `reviewer`, and `documenter`, or ask the main conversation to delegate with `invoke_subagent`.
- **Antigravity IDE / Desktop App**: Select agents via the agent picker or `@planner`, `@developer`, `@tester`, `@reviewer`, `@documenter`, and load skills with `/<skill-name>`.
- **Model switching**: Changing your active model updates all custom agents automatically (`model: inherit`).

---

## 4. Example Prompts for Get Local Address

- **Planner (`planner`)**
  > "Plan Phase 1 Day 1–3 (Firebase setup, Next.js + Tailwind monorepo scaffold, Firestore security rules, and customer registration form) using `docs/PRODUCT.md` and `docs/ARCHITECTURE.md`. Clarify pricing/form field dependencies first, and save the plan to `docs/handoffs/phase1-registration/PLAN.md` without writing code."

- **Developer (`developer`)**
  > "Implement the approved plan in `docs/handoffs/razorpay-payments/PLAN.md`. Keep HMAC verification and webhook secrets strictly in `functions/`, follow `karpathy-coding-principles`, and run unit tests/typecheck."

- **Tester (`tester`)**
  > "Write tests for Razorpay order creation, signature mismatch rejection, valid payment activation, and duplicate webhook idempotency under `docs/handoffs/razorpay-payments/PLAN.md`. Run the suite and save results to `docs/handoffs/razorpay-payments/TEST_REPORT.md`."

- **Reviewer (`reviewer`)**
  > "Review the Razorpay checkout & webhook changes against `AGENTS.md`, `firestore.rules`, and `docs/handoffs/razorpay-payments/PLAN.md`. Write severity-ranked findings to `docs/handoffs/razorpay-payments/REVIEW.md` without modifying code."

- **Documenter (`documenter`)**
  > "Update `docs/ARCHITECTURE.md`, `docs/ROADMAP.md`, and `docs/handoffs/razorpay-payments/README.md` based on verified test and review artifacts."
