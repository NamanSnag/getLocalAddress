# Firebase Project Setup Guide — Get Local Address

Step-by-step guide to provision the live Firebase project, link it to this repository, configure environment files, and run local verification.

---

## 1. Free Up Quota & Create the Firebase Project

`nnag44141@gmail.com` currently has 6 active Firebase projects (`assignment-react-da474`, `customertrack-3d87a`, `htrack-19`, `learner-4bc35`, `sangh-10c44`, `wellnessexpert-32b21`) and Google Cloud returned:

> `The project cannot be created because you have exceeded your allotted project quota.`

To resolve this before creating a new project:

1. **Check all Google Cloud projects** (including non-Firebase GCP projects and projects pending deletion, which still count toward quota) in the [Google Cloud Resource Manager](https://console.cloud.google.com/cloud-resource-manager).
2. Either **delete/purge** an unused project, **request a project quota increase** in Google Cloud, or sign in with the **client's Firebase/Google account** (`npx -y firebase-tools@latest login --reauth`).
3. Create the Firebase project (the project ID must be 6–30 lowercase letters, digits, or hyphens and globally unique, e.g. `get-local-address-mumbai` if `get-local-address` is taken):
   ```sh
   npx -y firebase-tools@latest projects:create <PROJECT_ID> --display-name "Get Local Address"
   ```

---

## 2. Link the Project to This Repository

From the repository root (`/Users/apple/Desktop/get-local-address`), replace the `demo-get-local-address` placeholder in [`.firebaserc`](../.firebaserc):

```sh
npx -y firebase-tools@latest use <PROJECT_ID>
```

Verify the active project:

```sh
npx -y firebase-tools@latest use
```

---

## 3. Enable Firebase Services & Billing

In the [Firebase Console](https://console.firebase.google.com/) for `<PROJECT_ID>`:

1. **Upgrade to the Blaze (Pay-as-you-go) plan** — required before deploying 2nd-gen Firebase Cloud Functions (`functions/`) and Firebase App Hosting (`frontend/`).
2. **Create the Cloud Firestore database** — choose a close region (e.g., `asia-south1` Mumbai) and start in locked/production mode (matching [`firestore.rules`](../firestore.rules), which currently denies all client reads/writes).
3. **Enable Firebase Authentication** (needed for admin access in Phase 2 and any authenticated customer reads).
4. **Register a Firebase Web App** to obtain public `NEXT_PUBLIC_FIREBASE_*` keys:
   ```sh
   npx -y firebase-tools@latest apps:create WEB "Get Local Address Web" --project <PROJECT_ID>
   npx -y firebase-tools@latest apps:sdkconfig WEB <APP_ID> --project <PROJECT_ID>
   ```

---

## 4. Configure Local Environment Files

Never commit `.env`, `.env.local`, or service-account JSON files (already excluded by [`.gitignore`](../.gitignore)).

1. **Frontend public config (`frontend/.env.local`):**
   ```sh
   cp frontend/.env.example frontend/.env.local
   ```
   Fill in from `apps:sdkconfig WEB`:
   - `NEXT_PUBLIC_FIREBASE_API_KEY`
   - `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`
   - `NEXT_PUBLIC_FIREBASE_PROJECT_ID`
   - `NEXT_PUBLIC_FIREBASE_APP_ID`
   - Keep `NEXT_PUBLIC_USE_FIREBASE_EMULATOR=true` when testing against local emulators, or set to `false` when targeting your live project.
   - Keep `NEXT_PUBLIC_FUNCTIONS_BASE_URL` pointing to your local emulator or deployed Cloud Functions URL.

   > **Security rule:** Never place Razorpay secrets, webhook secrets, or Firebase Admin credentials in `frontend/.env.local` or any `NEXT_PUBLIC_*` variable.

2. **Cloud Functions server config (`functions/.env`):**
   ```sh
   cp functions/.env.example functions/.env
   ```
   - Set `ALLOWED_ORIGIN` (e.g., `http://localhost:3000` locally).
   - Leave `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET` empty until Day 4–5 payment implementation.

---

## 5. Run Emulators & Verify Everything Locally

1. **Run typecheck, lint, build, and unit tests:**
   ```sh
   npm run typecheck && npm run lint && npm run build && npm test
   ```
2. **Start the Firebase Emulator Suite** (downloads Firestore/Auth emulator binaries on first online run; requires Java, which is installed via OpenJDK 21):
   ```sh
   npm run emulators
   ```
   - Auth Emulator: `127.0.0.1:9099`
   - Functions Emulator: `127.0.0.1:5001`
   - Firestore Emulator: `127.0.0.1:8080`
3. **Start the Next.js dev server** in another terminal:
   ```sh
   npm --prefix frontend run dev
   ```

---

## 6. Next Steps Before Day 2–3 Implementation

1. Confirm pending client inputs in [`docs/PRODUCT.md`](PRODUCT.md) (business logo/copy, final registration form fields, registration fee/GST, Mumbai pickup address format).
2. Follow the repository workflow in [`docs/WORKFLOW.md`](WORKFLOW.md): draft and approve the Day 2–3 `PLAN.md` before writing registration UI or Firestore write logic.
3. Only deploy (`firebase deploy`) after explicit review and verification in Day 7.
