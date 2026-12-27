import { createHmac } from "node:crypto";
import { getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  adminGetCustomerHandler,
  adminListCustomersHandler,
  adminUpdateRegistrationStatusHandler,
  createFirestoreAdminStore,
} from "../../src/adminHandlers";
import {
  createFirestorePaymentStore,
  createRazorpayOrderHandler,
  razorpayWebhookHandler,
  verifyRazorpayPaymentHandler,
} from "../../src/paymentHandlers";
import {
  createFirestoreRegistrationStore,
  createRegistrationHandler,
  getRegistrationStatusHandler,
  type HttpResponseLike,
} from "../../src/registrationHandlers";
import { applyAdminClaimForEmail } from "../../src/setAdminClaim";

const PROJECT_ID = "demo-get-local-address";
const TEST_ENV = {
  ALLOWED_ORIGIN: "http://localhost:3000",
  MUMBAI_HUB_ADDRESS: "101 Hub Plaza, Andheri West, Mumbai 400053",
};

function createMockRes() {
  let statusCode = 0;
  let jsonBody: Record<string, unknown> | undefined;

  const res: HttpResponseLike = {
    setHeader() {
      // no-op
    },
    status(code: number) {
      statusCode = code;
      return res;
    },
    json(payload: Record<string, unknown>) {
      jsonBody = payload;
    },
    send() {
      // no-op
    },
  };

  return {
    res,
    getStatus: () => statusCode,
    getBody: () => jsonBody,
  };
}

async function signInEmulatorUserForIdToken(
  email: string,
  password: string
): Promise<string> {
  const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST;
  if (!authHost) {
    throw new Error("FIREBASE_AUTH_EMULATOR_HOST is required.");
  }

  const response = await fetch(
    `http://${authHost}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fake-emulator-key`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password, returnSecureToken: true }),
    }
  );
  if (!response.ok) {
    throw new Error(`Emulator sign-in failed with ${response.status}`);
  }
  const data = (await response.json()) as { idToken: string };
  return data.idToken;
}

describe("Auth + Firestore Emulator integration: Phase 2A admin flows", () => {
  let adminToken = "";
  let regularUserToken = "";

  beforeAll(async () => {
    if (
      !process.env.FIRESTORE_EMULATOR_HOST ||
      !process.env.FIREBASE_AUTH_EMULATOR_HOST
    ) {
      throw new Error(
        "FIRESTORE_EMULATOR_HOST and FIREBASE_AUTH_EMULATOR_HOST are required; run via `npm run test:emulator`."
      );
    }

    if (getApps().length === 0) {
      initializeApp({ projectId: PROJECT_ID });
    }

    const auth = getAuth();
    const adminEmail = "admin-ops@example.com";
    const userEmail = "regular-user@example.com";
    const password = "StrongPassword123!";

    for (const email of [adminEmail, userEmail]) {
      try {
        const existing = await auth.getUserByEmail(email);
        await auth.deleteUser(existing.uid);
      } catch {
        // User does not exist yet
      }
      await auth.createUser({ email, password });
    }

    const claimResult = await applyAdminClaimForEmail(adminEmail, true);
    expect(claimResult.admin).toBe(true);

    adminToken = await signInEmulatorUserForIdToken(adminEmail, password);
    regularUserToken = await signInEmulatorUserForIdToken(userEmail, password);
  });

  beforeEach(async () => {
    const db = getFirestore();
    await db.recursiveDelete(db.collection("registrations"));
    await db.recursiveDelete(db.collection("razorpay_orders"));
    await db.recursiveDelete(db.collection("processed_webhooks"));
    await db.recursiveDelete(db.collection("admin_audit_logs"));
  });

  it("enforces admin custom claim via real Firebase ID tokens, paginates registrations, and audits status updates", async () => {
    const createReg = createRegistrationHandler(
      createFirestoreRegistrationStore,
      TEST_ENV
    );
    const getPublicStatus = getRegistrationStatusHandler(
      createFirestoreRegistrationStore,
      TEST_ENV
    );
    const listCustomers = adminListCustomersHandler(
      createFirestoreAdminStore,
      undefined,
      TEST_ENV
    );
    const getCustomer = adminGetCustomerHandler(
      createFirestoreAdminStore,
      undefined,
      TEST_ENV
    );
    const updateStatus = adminUpdateRegistrationStatusHandler(
      createFirestoreAdminStore,
      undefined,
      TEST_ENV
    );

    // Seed 3 registrations
    const createdRecords: Array<{ registrationId: string; statusToken: string }> =
      [];
    for (let i = 1; i <= 3; i += 1) {
      const regRes = createMockRes();
      await createReg(
        {
          method: "POST",
          body: {
            fullName: `Customer ${i}`,
            email: `customer${i}@example.com`,
            phone: `987654321${i}`,
          },
        },
        regRes.res
      );
      expect(regRes.getStatus()).toBe(201);
      createdRecords.push(
        regRes.getBody() as { registrationId: string; statusToken: string }
      );
    }

    // 1. Unauthenticated -> 401; non-admin real Firebase token -> 403
    const unauthRes = createMockRes();
    await listCustomers({ method: "POST", body: {} }, unauthRes.res);
    expect(unauthRes.getStatus()).toBe(401);

    const nonAdminRes = createMockRes();
    await listCustomers(
      {
        method: "POST",
        headers: { authorization: `Bearer ${regularUserToken}` },
        body: {},
      },
      nonAdminRes.res
    );
    expect(nonAdminRes.getStatus()).toBe(403);

    // 2. Admin paginated listing (limit 2 -> cursor -> page 2)
    const page1Res = createMockRes();
    await listCustomers(
      {
        method: "POST",
        headers: { authorization: `Bearer ${adminToken}` },
        body: { limit: 2, statusFilter: "all" },
      },
      page1Res.res
    );
    expect(page1Res.getStatus()).toBe(200);
    const page1 = page1Res.getBody() as {
      customers: Array<Record<string, unknown>>;
      hasMore: boolean;
      nextCursor: string | null;
      summary: { totalCount: number; pendingPaymentCount: number };
    };
    expect(page1.customers).toHaveLength(2);
    expect(page1.hasMore).toBe(true);
    expect(page1.nextCursor).toBeTruthy();
    expect(page1.summary.totalCount).toBe(3);
    expect(page1.summary.pendingPaymentCount).toBe(3);
    expect(page1.customers[0]).not.toHaveProperty("statusTokenHash");

    const page2Res = createMockRes();
    await listCustomers(
      {
        method: "POST",
        headers: { authorization: `Bearer ${adminToken}` },
        body: { limit: 2, cursor: page1.nextCursor, statusFilter: "all" },
      },
      page2Res.res
    );
    expect(page2Res.getStatus()).toBe(200);
    const page2 = page2Res.getBody() as {
      customers: Array<Record<string, unknown>>;
      hasMore: boolean;
    };
    expect(page2.customers).toHaveLength(1);
    expect(page2.hasMore).toBe(false);

    // 3. Manual mark paid -> suspend -> reactivate, verifying public status hides suspended address
    const target = createdRecords[0];
    const markPaidRes = createMockRes();
    await updateStatus(
      {
        method: "POST",
        headers: { authorization: `Bearer ${adminToken}` },
        body: {
          registrationId: target.registrationId,
          action: "manual_mark_paid",
          adminAuditNote: "Verified NEFT UTR 99887766",
        },
      },
      markPaidRes.res
    );
    expect(markPaidRes.getStatus()).toBe(200);

    // Composite index query check for filtered paid list
    const paidFilterRes = createMockRes();
    await listCustomers(
      {
        method: "POST",
        headers: { authorization: `Bearer ${adminToken}` },
        body: { limit: 10, statusFilter: "paid" },
      },
      paidFilterRes.res
    );
    expect(paidFilterRes.getStatus()).toBe(200);
    expect(
      (paidFilterRes.getBody() as { customers: unknown[] }).customers
    ).toHaveLength(1);

    // Suspend hides address on public getRegistrationStatus
    const suspendRes = createMockRes();
    await updateStatus(
      {
        method: "POST",
        headers: { authorization: `Bearer ${adminToken}` },
        body: {
          registrationId: target.registrationId,
          action: "suspend_address",
          adminAuditNote: "Customer requested hold",
        },
      },
      suspendRes.res
    );
    expect(suspendRes.getStatus()).toBe(200);

    const publicSuspended = createMockRes();
    await getPublicStatus(
      {
        method: "POST",
        body: {
          registrationId: target.registrationId,
          statusToken: target.statusToken,
        },
      },
      publicSuspended.res
    );
    expect(publicSuspended.getStatus()).toBe(200);
    expect(
      (publicSuspended.getBody() as { registration: Record<string, unknown> })
        .registration.mumbaiAddress
    ).toBeNull();

    // Reactivate restores address
    const reactivateRes = createMockRes();
    await updateStatus(
      {
        method: "POST",
        headers: { authorization: `Bearer ${adminToken}` },
        body: {
          registrationId: target.registrationId,
          action: "reactivate_address",
          adminAuditNote: "Customer confirmed resume",
        },
      },
      reactivateRes.res
    );
    expect(reactivateRes.getStatus()).toBe(200);

    const publicActive = createMockRes();
    await getPublicStatus(
      {
        method: "POST",
        body: {
          registrationId: target.registrationId,
          statusToken: target.statusToken,
        },
      },
      publicActive.res
    );
    expect(
      (publicActive.getBody() as { registration: Record<string, unknown> })
        .registration.mumbaiAddress
    ).toBe(`Suite ${target.registrationId}, ${TEST_ENV.MUMBAI_HUB_ADDRESS}`);

    // Detail endpoint returns all 3 audit logs (ordered desc) and omits statusTokenHash
    const detailRes = createMockRes();
    await getCustomer(
      {
        method: "POST",
        headers: { authorization: `Bearer ${adminToken}` },
        body: { registrationId: target.registrationId },
      },
      detailRes.res
    );
    expect(detailRes.getStatus()).toBe(200);
    const detail = detailRes.getBody() as {
      customer: Record<string, unknown>;
      recentAuditLogs: unknown[];
    };
    expect(detail.customer).not.toHaveProperty("statusTokenHash");
    expect(detail.recentAuditLogs).toHaveLength(3);
  });

  it("rejects invalid cursors with 400, preserves suspended addresses across payment replays/webhooks, and revokes tokens on --revoke", async () => {
    const PAYMENT_TEST_ENV = {
      ...TEST_ENV,
      RAZORPAY_KEY_ID: "rzp_test_id",
      RAZORPAY_KEY_SECRET: "rzp_test_secret_value",
      RAZORPAY_WEBHOOK_SECRET: "whsec_test_secret_value",
    };

    const createReg = createRegistrationHandler(
      createFirestoreRegistrationStore,
      TEST_ENV
    );
    const listCustomers = adminListCustomersHandler(
      createFirestoreAdminStore,
      undefined,
      TEST_ENV
    );
    const updateStatus = adminUpdateRegistrationStatusHandler(
      createFirestoreAdminStore,
      undefined,
      TEST_ENV
    );
    const createOrder = createRazorpayOrderHandler(
      createFirestorePaymentStore,
      async () => ({ id: "order_emu_suspend_001" }),
      PAYMENT_TEST_ENV
    );
    const verifyPayment = verifyRazorpayPaymentHandler(
      createFirestorePaymentStore,
      PAYMENT_TEST_ENV
    );
    const webhook = razorpayWebhookHandler(
      createFirestorePaymentStore,
      PAYMENT_TEST_ENV
    );

    const regRes = createMockRes();
    await createReg(
      {
        method: "POST",
        body: {
          fullName: "Suspended Regression Customer",
          email: "suspend-check@example.com",
          phone: "9876543219",
        },
      },
      regRes.res
    );
    expect(regRes.getStatus()).toBe(201);
    const created = regRes.getBody() as {
      registrationId: string;
      statusToken: string;
    };

    // Unknown cursor -> 400
    const missingCursorRes = createMockRes();
    await listCustomers(
      {
        method: "POST",
        headers: { authorization: `Bearer ${adminToken}` },
        body: { cursor: "GLA-ZZZZ9999", statusFilter: "all" },
      },
      missingCursorRes.res
    );
    expect(missingCursorRes.getStatus()).toBe(400);

    // Mismatched statusFilter cursor (registration is still pending_payment) -> 400
    const mismatchedCursorRes = createMockRes();
    await listCustomers(
      {
        method: "POST",
        headers: { authorization: `Bearer ${adminToken}` },
        body: { cursor: created.registrationId, statusFilter: "paid" },
      },
      mismatchedCursorRes.res
    );
    expect(mismatchedCursorRes.getStatus()).toBe(400);

    // Complete payment via real Firestore payment store, then suspend address
    const orderRes = createMockRes();
    await createOrder(
      {
        method: "POST",
        body: {
          registrationId: created.registrationId,
          statusToken: created.statusToken,
        },
      },
      orderRes.res
    );
    expect(orderRes.getStatus()).toBe(200);

    const checkoutSig = createHmac(
      "sha256",
      PAYMENT_TEST_ENV.RAZORPAY_KEY_SECRET
    )
      .update("order_emu_suspend_001|pay_emu_suspend_001")
      .digest("hex");

    const verifyRes = createMockRes();
    await verifyPayment(
      {
        method: "POST",
        body: {
          registrationId: created.registrationId,
          statusToken: created.statusToken,
          razorpay_order_id: "order_emu_suspend_001",
          razorpay_payment_id: "pay_emu_suspend_001",
          razorpay_signature: checkoutSig,
        },
      },
      verifyRes.res
    );
    expect(verifyRes.getStatus()).toBe(200);

    const suspendRes = createMockRes();
    await updateStatus(
      {
        method: "POST",
        headers: { authorization: `Bearer ${adminToken}` },
        body: {
          registrationId: created.registrationId,
          action: "suspend_address",
          adminAuditNote: "Compliance review hold",
        },
      },
      suspendRes.res
    );
    expect(suspendRes.getStatus()).toBe(200);

    // Replaying verifyRazorpayPayment must NOT reactivate suspended address
    const replayVerifyRes = createMockRes();
    await verifyPayment(
      {
        method: "POST",
        body: {
          registrationId: created.registrationId,
          statusToken: created.statusToken,
          razorpay_order_id: "order_emu_suspend_001",
          razorpay_payment_id: "pay_emu_suspend_001",
          razorpay_signature: checkoutSig,
        },
      },
      replayVerifyRes.res
    );
    expect(replayVerifyRes.getStatus()).toBe(200);
    const replayReg = (
      replayVerifyRes.getBody() as { registration: Record<string, unknown> }
    ).registration;
    expect(replayReg.addressStatus).toBe("suspended");
    expect(replayReg.mumbaiAddress).toBeNull();

    // Delayed order.paid webhook must NOT overwrite suspended address
    const delayedBody = Buffer.from(
      JSON.stringify({
        event: "order.paid",
        payload: {
          order: {
            entity: {
              id: "order_emu_suspend_001",
              amount_paid: 58882,
              currency: "INR",
            },
          },
        },
      }),
      "utf8"
    );
    const webhookSig = createHmac(
      "sha256",
      PAYMENT_TEST_ENV.RAZORPAY_WEBHOOK_SECRET
    )
      .update(delayedBody)
      .digest("hex");

    const delayedWebhookRes = createMockRes();
    await webhook(
      {
        method: "POST",
        headers: {
          "x-razorpay-signature": webhookSig,
          "x-razorpay-event-id": "evt_emu_delayed_suspend_001",
        },
        rawBody: delayedBody,
      },
      delayedWebhookRes.res
    );
    expect(delayedWebhookRes.getStatus()).toBe(200);
    expect(delayedWebhookRes.getBody()).toEqual({
      status: "ignored_already_paid",
    });

    const docAfterWebhook = await getFirestore()
      .collection("registrations")
      .doc(created.registrationId)
      .get();
    expect(docAfterWebhook.data()?.addressStatus).toBe("suspended");
    expect(docAfterWebhook.data()?.mumbaiAddress).toBe(
      `Suite ${created.registrationId}, ${TEST_ENV.MUMBAI_HUB_ADDRESS}`
    );

    // Revoking admin claim invalidates previously minted ID token immediately
    const auth = getAuth();
    const tempEmail = "temp-admin-revoke@example.com";
    const tempPassword = "StrongPassword123!";
    try {
      const existing = await auth.getUserByEmail(tempEmail);
      await auth.deleteUser(existing.uid);
    } catch {
      // User does not exist yet
    }
    await auth.createUser({ email: tempEmail, password: tempPassword });
    await applyAdminClaimForEmail(tempEmail, true);
    const tempAdminToken = await signInEmulatorUserForIdToken(
      tempEmail,
      tempPassword
    );

    const beforeRevokeRes = createMockRes();
    await listCustomers(
      {
        method: "POST",
        headers: { authorization: `Bearer ${tempAdminToken}` },
        body: {},
      },
      beforeRevokeRes.res
    );
    expect(beforeRevokeRes.getStatus()).toBe(200);

    // Ensure revocation timestamp advances at least 1 second past integer-second auth_time
    await new Promise((resolve) => setTimeout(resolve, 1100));
    await applyAdminClaimForEmail(tempEmail, false);

    const afterRevokeRes = createMockRes();
    await listCustomers(
      {
        method: "POST",
        headers: { authorization: `Bearer ${tempAdminToken}` },
        body: {},
      },
      afterRevokeRes.res
    );
    expect(afterRevokeRes.getStatus()).toBe(401);
  });
});
