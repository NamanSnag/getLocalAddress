# Get Local Address — Product Scope & Functional Requirements

> **Source specification:** *Get Local Address – Technical Scope & Development Plan*

## 1. Product Overview

**Get Local Address** enables customers to register online, complete payment via Razorpay, receive a local delivery address in Mumbai, and manage their parcel receiving, storage, pickup, and delivery requirements.

Delivery follows two phases:
1. **Phase 1 — Customer Registration & Payment Workflow** (Target: 7 working days): Fast launch of essential registration, Razorpay checkout/verification, and active address record creation.
2. **Phase 2 — Parcel Operations & Automation** (Indicative: 2–3 additional weeks): Admin dashboard, parcel intake/storage/dispatch management, and automated WhatsApp Business alerts.

---

## 2. Core Feature Scope

### Phase 1: Initial Product Launch
1. **Website & Registration Form (`Next.js` + `Tailwind CSS`)**
   - Responsive website pages and layouts
   - Customer registration form with client & server validation
   - Registration and payment status screens
2. **Payment & Address Issuance (`Firebase Cloud Functions` + `Cloud Firestore` + `Razorpay`)**
   - Registration processing & validation
   - Server-side Razorpay order creation & client checkout modal integration
   - Server-side payment HMAC signature verification & webhook handling (including duplicate/replay protection)
   - Registration & payment status transitions leading to an active Mumbai local delivery address record in Cloud Firestore
3. **Phase 1 Hosting & Rules**
   - Deploy `Next.js` via Firebase App Hosting and backend endpoints via Firebase Cloud Functions
   - Configure Firestore Security Rules & merchant/environment secrets

### Phase 2: Business Operations & Automation
1. **Admin Dashboard (`Firebase Authentication` + `Next.js`)**
   - Admin login and role-gated access control
   - Customer listing, details view, registration & payment status management, and operational overview
2. **Parcel Intake, Storage & Dispatch (`Cloud Firestore` + `Cloud Functions`)**
   - Register received parcels and assign parcels to active customers
   - Update parcel status (`received`, `in_storage`, `dispatched`, `delivered` / `picked_up`, etc.)
   - Track storage duration and record pickup & delivery details
3. **WhatsApp Notifications (`WhatsApp Business API`)**
   - Provider/API configuration and approved message templates
   - Automated parcel-received, delivery, and pickup alerts
   - *External dependency note:* Template submission and approval timelines depend on WhatsApp/Meta and the provider.

---

## 3. Client Dependencies (Required Inputs)

Confirm with client/user before final production configuration:
1. Business logo and website copy/content
2. Final registration form fields & validation rules
3. Registration fee amount and pricing/GST rules
4. Razorpay merchant account and test/production credentials (`RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`)
5. Custom domain and DNS access
6. Firebase project access (or authorization to provision)
7. Business contact details (Mumbai pickup/receiving address & support info)
8. WhatsApp Business API/provider credentials & templates (Phase 2)

---

## 4. Privacy, Payment Security & Reliability Boundaries

- **Authoritative payment state:** Only server-verified Razorpay signatures and authenticated webhooks may mark a payment as verified or activate a customer's Mumbai address. Webhooks must handle duplicate deliveries idempotently.
- **No secret leakage:** Razorpay secret keys, webhook secrets, Firebase Admin credentials, and WhatsApp API tokens must stay exclusively inside server-side Cloud Functions secret/env configuration—never in `Next.js` client bundles.
- **PII & security rules:** Customer details, assigned addresses, payment status, and parcel records require strict Firestore rules and admin auth verification; exclude raw PII and secrets from application logs.
