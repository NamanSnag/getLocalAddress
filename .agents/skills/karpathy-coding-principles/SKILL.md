---
name: karpathy-coding-principles
description: >-
  Enforces Andrej Karpathy-inspired behavioral coding discipline for Get Local
  Address: thinking before coding, simplicity first, surgical edits, and
  goal-driven verification. Use whenever planning, writing, reviewing, or
  refactoring code.
---

# Karpathy-Inspired Coding Principles

Adapted from `multica-ai/andrej-karpathy-skills` for **Get Local Address**.

## Core Principles

### 1. Think Before Coding
- **Do not assume or hide confusion.** Surface ambiguities (registration fees, required KYC fields, Mumbai address allocation rules, GST/receipt format, WhatsApp templates) before coding.
- Propose simpler alternatives when appropriate.

### 2. Simplicity First
- Write the minimum code that solves the approved requirement—avoid speculative abstractions or premature Phase 2 plumbing during Phase 1.
- Validate strictly at system boundaries (form inputs, Cloud Function HTTP/callable requests, Razorpay HMAC/webhooks, Firebase Auth claims).

### 3. Surgical Changes
- Every changed line must trace directly to the approved task.
- Match existing project style and leave unrelated code untouched.
- Remove only imports, variables, or helpers orphaned by **your** edits.

### 4. Goal-Driven Execution
- Convert tasks into verifiable criteria before editing:
  - *Feature* -> schema/validation assertions + integration tests + `tsc`/`lint`.
  - *Bug fix* -> failing reproduction test first, then make it pass.
  - *Refactor* -> existing tests pass before and after.

## Execution Procedure
1. Read `AGENTS.md` and the target files before proposing edits.
2. List assumptions, affected files, and verifiable checks.
3. Apply the smallest clean diff satisfying the requirement.
4. Execute tests/checks after the final edit and inspect diff scope.
