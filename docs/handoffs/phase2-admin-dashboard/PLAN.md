# Implementation Plan — Phase 2A: Admin Authentication & Customer Dashboard

- **Milestone:** Phase 2A — Admin Auth & Customer Dashboard (`docs/ROADMAP.md`)
- **Feature Slug:** `phase2-admin-dashboard`
- **Status:** Awaiting Approval (Step 3 Gate)
- **Target Path:** `docs/handoffs/phase2-admin-dashboard/PLAN.md`

---

## 1. Goal & Scope

### Goal
Deliver secure, role-gated **Admin Authentication & Customer Dashboard** capabilities for **Get Local Address** while keeping `firestore.rules` strictly fail-closed (`allow read, write: if false;`):
- Authenticate admins via **Firebase Authentication** (email/password sign-in) gated by an **`admin: true` custom claim** verified server-side via `getAuth().verifyIdToken(...)` in Firebase Cloud Functions.
- Provide server-side admin Cloud Functions (`adminListCustomers`, `adminGetCustomer`, `adminUpdateRegistrationStatus`) with bounded pagination, Firestore `count()` operational summary metrics, strict `statusTokenHash` omission, and transactional audit logging in `admin_audit_logs/{logId}`.
- Provide a local-only Firebase Admin SDK CLI script (`functions/src/setAdminClaim.ts`) to grant or revoke `{ admin: true }` by email.
- Build the Next.js admin UI (`/admin/login`, `/admin`, `/admin/customers/[id]`) backed by `getFirebaseAuth()` (with optional Auth Emulator connection) and a typed `adminApi.ts` client.

### In-Scope (Phase 2A Only)
1. **CORS & Shared Types Extension (`functions/`)**
   - Update `applyCors` in `functions/src/registrationHandlers.ts` to allow `Authorization`:
     `Access-Control-Allow-Headers: Content-Type, Authorization`.
   - Extend `AddressStatus` in `functions/src/registrationTypes.ts` to `"pending_activation" | "active" | "suspended"` and `PaymentVerificationSource` to `"checkout_hmac" | "webhook" | "manual_admin"`, and update `mapSnapshotToRegistrationRecord` in `functions/src/registrationHandlers.ts` to preserve those values.
2. **Server-Side Admin Auth & Local Claim Bootstrap (`functions/`)**
   - Create `functions/src/adminAuth.ts` with `verifyAdminBearerToken(req, verifyIdToken?)`:
     - Extracts `Authorization: Bearer <idToken>` via `getHeaderValue`.
     - Verifies token using `getAuth().verifyIdToken(token)` (`401` on missing, malformed, expired, or invalid token).
     - Enforces strict `decoded.admin === true` (`403` on missing or non-true `admin` claim).
     - Returns `{ uid, email }` for audit logging without logging raw tokens or headers.
   - Create `functions/src/setAdminClaim.ts` and add a `functions/package.json` script (`set-admin-claim`) to look up a user by email via `getAuth().getUserByEmail(email)` and merge `{ admin: true }` (or `--revoke` to set `admin: false`) via `getAuth().setCustomUserClaims(...)`. Never expose claim mutation as an HTTP endpoint.
3. **Admin Cloud Functions & Firestore Indexes (`functions/` + `firestore.indexes.json`)**
   - `adminListCustomers` (`POST`):
     - Validates `{ limit?, cursor?, statusFilter? }` (`statusFilter`: `"all" | "pending_payment" | "paid"`, default `"all"`; `limit` finite number clamped to `1..100`, default `25`; `cursor` optional valid `GLA-XXXXXXXX` ID).
     - Queries `registrations` ordered by `createdAt` desc (filtered by `registrationStatus == statusFilter` when `statusFilter !== "all"`), using `startAfter(cursorDocSnapshot)` and `limit + 1` fetch for `nextCursor` / `hasMore`.
     - Computes summary counts (`totalCount`, `paidCount`, `pendingPaymentCount`, `activeAddressCount`) via Firestore `.count().get()` aggregations.
     - Returns sanitized `AdminCustomerSummary[]` via an explicit field allowlist (never exposing `statusTokenHash`).
   - `adminGetCustomer` (`POST`):
     - Validates `{ registrationId }` against `REGISTRATION_ID_REGEX`.
     - Returns `404` if missing, or `{ customer: AdminCustomerDetail, recentAuditLogs: AdminAuditLogEntry[] }` (never exposing `statusTokenHash`).
   - `adminUpdateRegistrationStatus` (`POST`):
     - Validates `{ registrationId, action, adminAuditNote }` where `action` is `"suspend_address" | "reactivate_address" | "manual_mark_paid"` and `adminAuditNote` is a trimmed string (`5..500` chars).
     - Runs inside `db.runTransaction(...)`:
       - Enforces valid state transitions (`404` if missing; `409` if `suspend_address` on non-active address, `reactivate_address` when not `suspended`+`paid`, or `manual_mark_paid` when already `paid`).
       - Updates `registrations/{registrationId}` (on `manual_mark_paid`, assigns `mumbaiAddress` if unset using `formatMumbaiAddress(registrationId, env)` and sets `paymentVerifiedVia: "manual_admin"`).
       - Writes `admin_audit_logs/{logId}` with `{ logId, adminUid, registrationId, action, previousState, nextState, adminAuditNote, createdAt }` (no raw customer PII in audit logs or console logs).
   - Update `firestore.indexes.json` with composite indexes for:
     - `registrations`: `(registrationStatus ASC, createdAt DESC)`
     - `admin_audit_logs`: `(registrationId ASC, createdAt DESC)`
4. **Frontend Firebase Auth, Admin API Client & Admin Pages (`frontend/`)**
   - Update `frontend/src/lib/firebase.ts` to export `getFirebaseAuth()` using `getAuth(app)`, connecting to `http://127.0.0.1:9099` once via `connectAuthEmulator` when `NEXT_PUBLIC_USE_FIREBASE_EMULATOR === "true"`.
   - Create `frontend/src/lib/adminApi.ts` with typed requests (`adminListCustomersRequest`, `adminGetCustomerRequest`, `adminUpdateRegistrationStatusRequest`) sending `Authorization: Bearer <idToken>` and defensive response validation.
   - Add `frontend/src/components/admin/AdminAuthGuard.tsx`, `/admin/login`, `/admin`, and `/admin/customers/[id]`.
   - Keep `SiteHeader.tsx` clean for customers; add a subtle `Admin` link in `SiteFooter.tsx`.
5. **Security, Emulator & Frontend DOM Tests**
   - Unit tests for `adminAuth`, `adminValidation`, `adminHandlers`, and `adminApi`.
   - Auth + Firestore Emulator integration tests (`firebase.test.json` updated with isolated Auth Emulator port `9199`, `test:emulator` updated to `--only auth,firestore`), plus `firestore.rules` test verifying `admin_audit_logs` and all collections remain denied even for `{ admin: true }` client contexts.
   - React DOM tests (`jsdom`) for `/admin/login`, `/admin`, and `/admin/customers/[id]`.

### Explicitly Deferred (Out of Scope for Phase 2A)
- **Phase 2B — Parcel Intake, Storage & Dispatch:** `parcels` collection, parcel assignment, storage duration tracking, pickup/delivery state transitions.
- **Phase 2C — WhatsApp Business API Notifications:** Meta/provider webhook/template configuration and automated parcel/payment WhatsApp alerts.
- **Phase 1 Day 7 — Production Deployment:** `apphosting.yaml`, Blaze billing upgrade, `firebase deploy`, live domain/DNS, and production smoke checks.

---

## 2. Client Dependencies, Environment Assumptions & Tradeoffs

Per `docs/PRODUCT.md` Section 3 and verified repository state:

| Dependency / Environment Item | Phase 2A Status | Plan Handling |
| :--- | :--- | :--- |
| Firebase Authentication (`Email/Password` provider) | **Must be enabled in Firebase Console (`learner-4bc35`) for live project** | Works out-of-the-box in local Auth Emulator (`9099` / `9199`); document enabling Email/Password sign-in in Firebase Console and bootstrapping the first admin via `setAdminClaim` before live use. |
| First Admin Account Email / UID | **Client/operator specific** | Admin accounts are never hardcoded or self-registered via HTTP; operator provisions/claims via local CLI (`npm --prefix functions run set-admin-claim -- --email <admin-email>`). |
| `NEXT_PUBLIC_FIREBASE_*` in `frontend/.env.local` | **Web App registered (`docs/ROADMAP.md`)** | `getFirebaseAuth()` returns `null` safely if env vars are absent, rendering a clear configuration state on `/admin/login` without breaking builds/tests. |
| Mumbai Hub Address & Copy (`docs/PRODUCT.md` #1, #7) | **Placeholder default active** | `manual_mark_paid` reuses `formatMumbaiAddress(registrationId, env)` from `paymentHandlers.ts` so there is a single source of truth for address generation. |

### Key Technical Decisions & Edge Cases
1. **Fail-Closed `firestore.rules` + Server-Side Endpoints:**
   - Keeping `firestore.rules` at `allow read, write: if false;` prevents any client SDK read/query bypass on `registrations` or `admin_audit_logs`, while reusing the existing `NEXT_PUBLIC_FUNCTIONS_BASE_URL` HTTP transport pattern.
2. **Cursor Pagination When Filtering by Status (`adminListCustomers`):**
   - When `cursor` (`registrationId`) is passed, fetch `db.collection("registrations").doc(cursor).get()`. If the cursor document does not exist (or if `statusFilter !== "all"` and the cursor's `registrationStatus !== statusFilter`), return `400` (`"Invalid pagination cursor."`) instead of returning silent misordered results.
   - Fetch `limit + 1` documents so `hasMore = docs.length > limit` and `nextCursor = hasMore ? pageDocs[pageDocs.length - 1].registrationId : null`.
3. **Auth Emulator Port Isolation in `firebase.test.json`:**
   - `firebase.json` uses port `9099` (Auth) and `8080` (Firestore) for interactive `npm run emulators`. `firebase.test.json` uses `8189` (Firestore) and will add `9199` (Auth) so `npm run test:emulator` never collides with a running local dev session.
4. **Claim Freshness on Login & Token Revocation:**
   - `/admin/login` calls `user.getIdTokenResult(true)` after sign-in so newly granted `{ admin: true }` claims are immediately present; if `claims.admin !== true`, the UI immediately calls `signOut(auth)` and rejects sign-in.

---

## 3. Security, Privacy & Firestore Rules Checks

- **`firestore.rules` Integrity:** Remains unchanged (`allow read, write: if false;` across `{document=**}`), blocking all client reads/writes to `registrations`, `razorpay_orders`, `processed_webhooks`, and `admin_audit_logs`—even for authenticated users carrying `{ admin: true }`.
- **Server-Side Auth Enforcement (`401` vs `403`):**
  - Missing/malformed `Authorization` header or invalid/expired/tampered JWT -> `401 Unauthorized`.
  - Valid Firebase ID token without `decoded.admin === true` (e.g., `undefined`, `false`, `"true"`) -> `403 Forbidden`.
- **Secret & Token Omission (`statusTokenHash`):**
  - `toAdminCustomerSummary` and `toAdminCustomerDetail` construct return objects via explicit property allowlists—never `{ ...record }` object spreads—guaranteeing `statusTokenHash` is never serialized in any admin API response.
- **PII-Safe Audit Logs & Server Logs:**
  - `admin_audit_logs/{logId}` stores only `logId`, `adminUid`, `registrationId`, `action`, `previousState`, `nextState`, `adminAuditNote`, and `createdAt` (no customer `fullName`, `email`, `phone`, or `mumbaiAddress`, and no admin email).
  - Handlers never `console.log` Bearer tokens, `statusTokenHash`, or raw customer records.
- **No Unauthenticated Claim Escalation:**
  - `setAdminClaim.ts` is strictly a local CLI script executed with Firebase Admin credentials (`GOOGLE_APPLICATION_CREDENTIALS` or `FIREBASE_AUTH_EMULATOR_HOST`) and is **not** exported from `functions/src/index.ts`.

---

## 4. Architecture & Data Contracts

### New Cloud Functions (`functions/src/index.ts`)
- `adminListCustomers` (`POST` + `OPTIONS`):
  - Request: `{ limit?: number; cursor?: string | null; statusFilter?: "all" | "pending_payment" | "paid" }`
  - Response `200`: `{ customers: AdminCustomerSummary[], nextCursor: string | null, hasMore: boolean, summary: { totalCount: number; paidCount: number; pendingPaymentCount: number; activeAddressCount: number } }`
- `adminGetCustomer` (`POST` + `OPTIONS`):
  - Request: `{ registrationId: string }`
  - Response `200`: `{ customer: AdminCustomerDetail, recentAuditLogs: AdminAuditLogEntry[] }`
- `adminUpdateRegistrationStatus` (`POST` + `OPTIONS`):
  - Request: `{ registrationId: string; action: "suspend_address" | "reactivate_address" | "manual_mark_paid"; adminAuditNote: string }`
  - Response `200`: `{ customer: AdminCustomerDetail, auditLog: AdminAuditLogEntry }`

### Firestore Collections & Indexes
- Existing `registrations/{registrationId}`:
  - `addressStatus`: `"pending_activation" | "active" | "suspended"`
  - `paymentVerifiedVia`: `"checkout_hmac" | "webhook" | "manual_admin" | null`
- New `admin_audit_logs/{logId}`:
  - `{ logId, adminUid, registrationId, action, previousState, nextState, adminAuditNote, createdAt }`
- `firestore.indexes.json` composite indexes:
  1. `registrations`: `registrationStatus` (`ASCENDING`), `createdAt` (`DESCENDING`)
  2. `admin_audit_logs`: `registrationId` (`ASCENDING`), `createdAt` (`DESCENDING`)

---

## 5. Ordered Tasks & Impacted Files

### Task 1: CORS, Shared Types & Firestore Indexes
- **Modify:** `functions/src/registrationTypes.ts` — add `"suspended"` to `AddressStatus` and `"manual_admin"` to `PaymentVerificationSource`.
- **Modify:** `functions/src/registrationHandlers.ts` — update `applyCors` `Access-Control-Allow-Headers` to `"Content-Type, Authorization"` and update `mapSnapshotToRegistrationRecord` to recognize `"suspended"` and `"manual_admin"`.
- **Modify:** `firestore.indexes.json` — add composite indexes for `registrations` (`registrationStatus` + `createdAt`) and `admin_audit_logs` (`registrationId` + `createdAt`).

### Task 2: Admin Auth Helper & Local Claim CLI (`functions/`)
- **Create:** `functions/src/adminAuth.ts` — `AdminAuthError` (`401` / `403`), `AdminIdentity`, `verifyAdminBearerToken(req, verifyIdToken?)`.
- **Create:** `functions/src/setAdminClaim.ts` — CLI script parsing `--email <email>` and optional `--revoke` flag to set/revoke `{ admin: true }` via `firebase-admin/auth`, printing only UID and boolean claim state (no secrets).
- **Modify:** `functions/package.json` — add `"set-admin-claim": "npm run build && node lib/setAdminClaim.js"` and update `"test:emulator"` to `--only auth,firestore`.
- **Modify:** `firebase.test.json` — add `"auth": { "host": "127.0.0.1", "port": 9199 }`.

### Task 3: Admin Validation, Store, Handlers & Exports (`functions/`)
- **Create:** `functions/src/adminTypes.ts` — `AdminStatusFilter`, `AdminRegistrationAction`, `AdminCustomerSummary`, `AdminCustomerDetail`, `AdminAuditLogEntry`, `AdminSummaryCounts`, `AdminListCustomersInput`, `AdminGetCustomerInput`, `AdminUpdateRegistrationStatusInput`.
- **Create:** `functions/src/adminValidation.ts` — strict payload validation (`validateAdminListCustomersInput` with `limit` clamping `1..100`, `validateAdminGetCustomerInput`, `validateAdminUpdateRegistrationStatusInput`).
- **Create:** `functions/src/adminHandlers.ts` — `createFirestoreAdminStore()`, explicit allowlist DTO mappers (`toAdminCustomerSummary`, `toAdminCustomerDetail`), `adminListCustomersHandler`, `adminGetCustomerHandler`, and `adminUpdateRegistrationStatusHandler`.
- **Modify:** `functions/src/index.ts` — export `adminListCustomers`, `adminGetCustomer`, and `adminUpdateRegistrationStatus` via `onRequest`.

### Task 4: Frontend Auth & Admin API Client (`frontend/`)
- **Modify:** `frontend/src/lib/firebase.ts` — add `getFirebaseAuth()` with one-time `connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true })` when `isFirebaseEmulatorEnabled(env)` is `true`.
- **Create:** `frontend/src/lib/adminApi.ts` — `AdminApiError`, typed DTOs, and `adminListCustomersRequest`, `adminGetCustomerRequest`, `adminUpdateRegistrationStatusRequest` sending `Authorization: Bearer <idToken>`.
- **Modify:** `frontend/src/components/SiteFooter.tsx` — add subtle `<Link href="/admin">Admin</Link>` link alongside `Register` and `Check Status` (keep `SiteHeader.tsx` focused on customer navigation).

### Task 5: Frontend Admin Pages & Components (`frontend/`)
- **Create:** `frontend/src/components/admin/AdminAuthGuard.tsx` — listens to `onAuthStateChanged`, validates `getIdTokenResult().claims.admin === true`, redirects unauthenticated users to `/admin/login`, and blocks/signs out non-admin users cleanly.
- **Create:** `frontend/src/components/admin/AdminLoginClient.tsx` & `frontend/src/app/admin/login/page.tsx` — email/password Firebase Auth sign-in, claim verification (`claims.admin === true`), accessible `role="alert"` error messaging, and redirect to `/admin`.
- **Create:** `frontend/src/components/admin/AdminDashboardClient.tsx` & `frontend/src/app/admin/page.tsx` — overview summary cards, quick `GLA-XXXXXXXX` jump input, `statusFilter` (`all` / `pending_payment` / `paid`), bounded page-size selector (`10`/`25`/`50`), cursor pagination (`Previous`/`Next`), and customer table linking to `/admin/customers/[id]`.
- **Create:** `frontend/src/components/admin/AdminCustomerDetailClient.tsx` & `frontend/src/app/admin/customers/[id]/page.tsx` — full customer/payment/address details, recent audit logs, required `adminAuditNote` textarea, and state-gated `Suspend Address`, `Reactivate Address`, and `Mark Paid & Activate Address` controls.

### Task 6: Automated Tests (`functions/` & `frontend/`)
- **Create:** `functions/tests/adminValidation.test.ts` — tests `limit` clamping (`0 -> 1`, `500 -> 100`, invalid type -> `400`), `cursor`, `statusFilter`, `registrationId`, `action`, and `adminAuditNote` validation.
- **Create:** `functions/tests/adminHandlers.test.ts` — unit tests for `verifyAdminBearerToken` (`401` missing/bad/expired, `403` missing/non-true `admin` claim), all 3 admin handlers (`401`/`403` enforcement, `statusTokenHash` omission, state transitions, `409` invalid transition guards, CORS `Authorization` header).
- **Create:** `functions/tests/emulator/adminFlow.emulator.test.ts` — integration tests against real Auth Emulator (`9199`) + Firestore Emulator (`8189`): mints real ID tokens for a non-admin user (`403`) and an `{ admin: true }` user (`200`), tests `setCustomUserClaims`, paginated `adminListCustomers` with `statusFilter` + `cursor` + `.count()` summary, `adminGetCustomer`, and transactional `adminUpdateRegistrationStatus` writing `admin_audit_logs` + hiding/restoring `mumbaiAddress` on public `getRegistrationStatus`.
- **Modify:** `functions/tests/emulator/firestoreRules.emulator.test.ts` — add `admin_audit_logs` and verify `{ admin: true }` authenticated client contexts still fail (`PERMISSION_DENIED`) on all collections.
- **Modify:** `frontend/tests/firebase.test.ts` — test `getFirebaseAuth({}) === null`.
- **Create:** `frontend/tests/adminApi.test.ts` — verify `Authorization: Bearer <idToken>` header, `401`/`403` error propagation, and malformed payload handling.
- **Create:** `frontend/tests/AdminLogin.test.tsx` — React DOM tests for invalid form input, non-admin claim sign-out + error alert, and admin login redirect to `/admin`.
- **Create:** `frontend/tests/AdminDashboard.test.tsx` — React DOM tests for auth guard redirect/non-admin denial, summary cards, status filter + pagination requests, and quick ID jump.
- **Create:** `frontend/tests/AdminCustomerDetail.test.tsx` — React DOM tests for customer detail + audit log display, audit note validation, and status action updates.

---

## 6. Verification & Acceptance Criteria

1. **Static & Build Checks:**
   - `npm run typecheck && npm run lint && npm run build` passes with zero errors across `functions/` and `frontend/`.
2. **Offline Unit & React DOM Suites (`npm test`):**
   - All existing Phase 1 tests (`30` backend, `23` frontend) plus all new Phase 2A unit and React DOM tests pass without requiring network or live Firebase credentials.
3. **Auth + Firestore Emulator & Rules Suite (`npm run test:emulator`):**
   - Boots Auth (`9199`) and Firestore (`8189`) emulators via `firebase.test.json`, verifies real Firebase ID tokens + `admin: true` claims, composite-indexed pagination, `admin_audit_logs` transactions, and fail-closed `firestore.rules` across all 4 collections (`registrations`, `razorpay_orders`, `processed_webhooks`, `admin_audit_logs`).
4. **Security & Privacy Invariants:**
   - Every admin endpoint returns `401` when unauthenticated/invalid token and `403` when authenticated without `admin: true`.
   - `statusTokenHash` never appears in any `adminListCustomers` or `adminGetCustomer` or `adminUpdateRegistrationStatus` payload.
   - `firestore.rules` remains `allow read, write: if false;`.
5. **Approval Gate (Step 3):**
   - Stop after saving `docs/handoffs/phase2-admin-dashboard/PLAN.md` and obtain human approval before writing any implementation code.
