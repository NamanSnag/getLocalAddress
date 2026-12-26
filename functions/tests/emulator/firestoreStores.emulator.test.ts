import { createHmac } from "node:crypto";
import { getApps, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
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
  RegistrationIdConflictError,
  type HttpResponseLike,
} from "../../src/registrationHandlers";

const PROJECT_ID = "demo-get-local-address";
const TEST_ENV = {
  ALLOWED_ORIGIN: "http://localhost:3000",
  REGISTRATION_BASE_FEE_PAISE: "49900",
  REGISTRATION_GST_PERCENT: "18",
  RAZORPAY_KEY_ID: "rzp_test_emulator_123",
  RAZORPAY_KEY_SECRET: "rzp_test_emulator_secret_abcdef",
  RAZORPAY_WEBHOOK_SECRET: "whsec_emulator_secret_987654",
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

function signCheckout(orderId: string, paymentId: string) {
  return createHmac("sha256", TEST_ENV.RAZORPAY_KEY_SECRET)
    .update(`${orderId}|${paymentId}`)
    .digest("hex");
}

function signWebhook(rawBody: Buffer) {
  return createHmac("sha256", TEST_ENV.RAZORPAY_WEBHOOK_SECRET)
    .update(rawBody)
    .digest("hex");
}

describe("Firestore Emulator integration: stores & handlers", () => {
  beforeAll(() => {
    if (!process.env.FIRESTORE_EMULATOR_HOST) {
      throw new Error(
        "FIRESTORE_EMULATOR_HOST is required; run via `npm run test:emulator`."
      );
    }
    if (getApps().length === 0) {
      initializeApp({ projectId: PROJECT_ID });
    }
  });

  beforeEach(async () => {
    const db = getFirestore();
    await db.recursiveDelete(db.collection("registrations"));
    await db.recursiveDelete(db.collection("razorpay_orders"));
    await db.recursiveDelete(db.collection("processed_webhooks"));
  });

  it("persists registrations with server timestamps, handles docRef.create conflicts, and returns sanitized status", async () => {
    const db = getFirestore();
    const createReg = createRegistrationHandler(
      createFirestoreRegistrationStore,
      TEST_ENV
    );
    const getStatus = getRegistrationStatusHandler(
      createFirestoreRegistrationStore,
      TEST_ENV
    );

    const createRes = createMockRes();
    await createReg(
      {
        method: "POST",
        body: {
          fullName: "Aarav Sharma",
          email: "aarav@example.com",
          phone: "9876543210",
          notes: "Call before delivery",
        },
      },
      createRes.res
    );

    expect(createRes.getStatus()).toBe(201);
    const created = createRes.getBody() as {
      registrationId: string;
      statusToken: string;
    };

    const snap = await db
      .collection("registrations")
      .doc(created.registrationId)
      .get();
    expect(snap.exists).toBe(true);
    const stored = snap.data() as Record<string, unknown>;
    expect(stored.statusTokenHash).toBeTypeOf("string");
    expect(stored.statusTokenHash).not.toBe(created.statusToken);
    expect(stored.pricing).toEqual({
      currency: "INR",
      baseAmountPaise: 49900,
      gstPercent: 18,
      gstAmountPaise: 8982,
      totalAmountPaise: 58882,
      isPlaceholder: false,
    });
    expect(stored.createdAt).toBeDefined();

    // Duplicate create on exact same ID triggers RegistrationIdConflictError from real ALREADY_EXISTS
    const directStore = createFirestoreRegistrationStore();
    await expect(
      directStore.createRegistration({
        registrationId: created.registrationId,
        fullName: "Duplicate User",
        email: "dup@example.com",
        phone: "+919812345678",
        notes: null,
        statusTokenHash: "b".repeat(64),
        registrationStatus: "pending_payment",
        paymentStatus: "unpaid",
        addressStatus: "pending_activation",
        pricing: {
          currency: "INR",
          baseAmountPaise: 49900,
          gstPercent: 18,
          gstAmountPaise: 8982,
          totalAmountPaise: 58882,
          isPlaceholder: false,
        },
        source: "web_guest",
      })
    ).rejects.toBeInstanceOf(RegistrationIdConflictError);

    const statusRes = createMockRes();
    await getStatus(
      {
        method: "POST",
        body: {
          registrationId: created.registrationId,
          statusToken: created.statusToken,
        },
      },
      statusRes.res
    );

    expect(statusRes.getStatus()).toBe(200);
    const dto = (statusRes.getBody() as { registration: Record<string, unknown> })
      .registration;
    expect(dto.maskedEmail).toBe("a***@example.com");
    expect(dto.maskedPhone).toBe("+91 ******3210");
    expect(dto.createdAt).toBeTypeOf("string");
    expect(dto).not.toHaveProperty("email");
    expect(dto).not.toHaveProperty("phone");
    expect(dto).not.toHaveProperty("notes");
    expect(dto).not.toHaveProperty("statusTokenHash");
  });

  it("executes order creation, checkout HMAC verification, idempotent webhook, and 409 guard against Firestore transactions", async () => {
    const db = getFirestore();
    const createReg = createRegistrationHandler(
      createFirestoreRegistrationStore,
      TEST_ENV
    );
    const createOrder = createRazorpayOrderHandler(
      createFirestorePaymentStore,
      async ({ receipt }) => ({ id: `order_emu_${receipt.replace(/-/g, "")}` }),
      TEST_ENV
    );
    const verifyPayment = verifyRazorpayPaymentHandler(
      createFirestorePaymentStore,
      TEST_ENV
    );
    const webhook = razorpayWebhookHandler(
      createFirestorePaymentStore,
      TEST_ENV
    );

    const regRes = createMockRes();
    await createReg(
      {
        method: "POST",
        body: {
          fullName: "Priya Nair",
          email: "priya@example.com",
          phone: "+919812345678",
        },
      },
      regRes.res
    );
    const { registrationId, statusToken } = regRes.getBody() as {
      registrationId: string;
      statusToken: string;
    };

    const orderRes = createMockRes();
    await createOrder(
      {
        method: "POST",
        body: { registrationId, statusToken },
      },
      orderRes.res
    );
    expect(orderRes.getStatus()).toBe(200);
    const { orderId } = orderRes.getBody() as { orderId: string };

    const orderDoc = await db.collection("razorpay_orders").doc(orderId).get();
    expect(orderDoc.exists).toBe(true);
    expect(orderDoc.data()?.registrationId).toBe(registrationId);

    // Bad HMAC does not mutate Firestore
    const badVerifyRes = createMockRes();
    await verifyPayment(
      {
        method: "POST",
        body: {
          registrationId,
          statusToken,
          razorpay_order_id: orderId,
          razorpay_payment_id: "pay_emu_001",
          razorpay_signature: "0".repeat(64),
        },
      },
      badVerifyRes.res
    );
    expect(badVerifyRes.getStatus()).toBe(400);

    const stillUnpaid = await db
      .collection("registrations")
      .doc(registrationId)
      .get();
    expect(stillUnpaid.data()?.paymentStatus).toBe("unpaid");

    // Valid HMAC activates address atomically
    const validSig = signCheckout(orderId, "pay_emu_001");
    const verifyRes = createMockRes();
    await verifyPayment(
      {
        method: "POST",
        body: {
          registrationId,
          statusToken,
          razorpay_order_id: orderId,
          razorpay_payment_id: "pay_emu_001",
          razorpay_signature: validSig,
        },
      },
      verifyRes.res
    );
    expect(verifyRes.getStatus()).toBe(200);
    const activeSnap = await db
      .collection("registrations")
      .doc(registrationId)
      .get();
    const firstPaidAt = activeSnap.data()?.paidAt;
    expect(activeSnap.data()?.paymentStatus).toBe("paid");
    expect(activeSnap.data()?.addressStatus).toBe("active");
    expect(activeSnap.data()?.mumbaiAddress).toBe(
      `Suite ${registrationId}, ${TEST_ENV.MUMBAI_HUB_ADDRESS}`
    );

    // Second order attempt returns 409 Conflict
    const conflictOrderRes = createMockRes();
    await createOrder(
      {
        method: "POST",
        body: { registrationId, statusToken },
      },
      conflictOrderRes.res
    );
    expect(conflictOrderRes.getStatus()).toBe(409);

    // Subsequent order.paid webhook records already_active without overwriting paidAt
    const orderPaidRaw = Buffer.from(
      JSON.stringify({
        event: "order.paid",
        payload: {
          order: {
            entity: {
              id: orderId,
              amount_paid: 58882,
              currency: "INR",
            },
          },
          payment: {
            entity: {
              id: "pay_emu_001",
              order_id: orderId,
            },
          },
        },
      }),
      "utf8"
    );
    const webhookRes = createMockRes();
    await webhook(
      {
        method: "POST",
        headers: {
          "x-razorpay-signature": signWebhook(orderPaidRaw),
          "x-razorpay-event-id": "evt_emu_order_paid_1",
        },
        rawBody: orderPaidRaw,
      },
      webhookRes.res
    );
    expect(webhookRes.getStatus()).toBe(200);
    expect(webhookRes.getBody()).toEqual({ status: "already_active" });

    const afterWebhookSnap = await db
      .collection("registrations")
      .doc(registrationId)
      .get();
    expect(afterWebhookSnap.data()?.paidAt).toEqual(firstPaidAt);
    expect(afterWebhookSnap.data()?.paymentVerifiedVia).toBe("checkout_hmac");
  });

  it("handles webhook payment.failed, retry order, capture activation, replay deduplication, and amount mismatch", async () => {
    const db = getFirestore();
    const createReg = createRegistrationHandler(
      createFirestoreRegistrationStore,
      TEST_ENV
    );
    let orderCounter = 0;
    const createOrder = createRazorpayOrderHandler(
      createFirestorePaymentStore,
      async () => {
        orderCounter += 1;
        return { id: `order_retry_${orderCounter}` };
      },
      TEST_ENV
    );
    const webhook = razorpayWebhookHandler(
      createFirestorePaymentStore,
      TEST_ENV
    );

    const regRes = createMockRes();
    await createReg(
      {
        method: "POST",
        body: {
          fullName: "Rohan Verma",
          email: "rohan@example.com",
          phone: "9820123456",
        },
      },
      regRes.res
    );
    const { registrationId, statusToken } = regRes.getBody() as {
      registrationId: string;
      statusToken: string;
    };

    const firstOrderRes = createMockRes();
    await createOrder(
      { method: "POST", body: { registrationId, statusToken } },
      firstOrderRes.res
    );
    const firstOrderId = (firstOrderRes.getBody() as { orderId: string })
      .orderId;

    // 1. payment.failed marks failed
    const failBody = Buffer.from(
      JSON.stringify({
        event: "payment.failed",
        payload: {
          payment: {
            entity: {
              id: "pay_fail_emu",
              order_id: firstOrderId,
              amount: 58882,
              currency: "INR",
            },
          },
        },
      }),
      "utf8"
    );
    const failRes = createMockRes();
    await webhook(
      {
        method: "POST",
        headers: {
          "x-razorpay-signature": signWebhook(failBody),
          "x-razorpay-event-id": "evt_emu_fail_1",
        },
        rawBody: failBody,
      },
      failRes.res
    );
    expect(failRes.getBody()).toEqual({ status: "marked_failed" });

    // 2. Retry order creation works
    const retryOrderRes = createMockRes();
    await createOrder(
      { method: "POST", body: { registrationId, statusToken } },
      retryOrderRes.res
    );
    expect(retryOrderRes.getStatus()).toBe(200);
    const retryOrderId = (retryOrderRes.getBody() as { orderId: string })
      .orderId;
    expect(retryOrderId).toBe("order_retry_2");

    // 3. Amount mismatch ignored
    const mismatchBody = Buffer.from(
      JSON.stringify({
        event: "payment.captured",
        payload: {
          payment: {
            entity: {
              id: "pay_bad_amt",
              order_id: retryOrderId,
              amount: 100,
              currency: "INR",
            },
          },
        },
      }),
      "utf8"
    );
    const mismatchRes = createMockRes();
    await webhook(
      {
        method: "POST",
        headers: {
          "x-razorpay-signature": signWebhook(mismatchBody),
          "x-razorpay-event-id": "evt_emu_mismatch_1",
        },
        rawBody: mismatchBody,
      },
      mismatchRes.res
    );
    expect(mismatchRes.getBody()).toEqual({
      status: "ignored_amount_mismatch",
    });

    // 4. Valid capture activates and replay returns already_processed
    const captureBody = Buffer.from(
      JSON.stringify({
        event: "payment.captured",
        payload: {
          payment: {
            entity: {
              id: "pay_good_emu",
              order_id: retryOrderId,
              amount: 58882,
              currency: "INR",
            },
          },
        },
      }),
      "utf8"
    );
    const capRes = createMockRes();
    await webhook(
      {
        method: "POST",
        headers: {
          "x-razorpay-signature": signWebhook(captureBody),
          "x-razorpay-event-id": "evt_emu_capture_1",
        },
        rawBody: captureBody,
      },
      capRes.res
    );
    expect(capRes.getBody()).toEqual({ status: "activated" });

    const replayRes = createMockRes();
    await webhook(
      {
        method: "POST",
        headers: {
          "x-razorpay-signature": signWebhook(captureBody),
          "x-razorpay-event-id": "evt_emu_capture_1",
        },
        rawBody: captureBody,
      },
      replayRes.res
    );
    expect(replayRes.getBody()).toEqual({ status: "already_processed" });

    // 5. Late payment.failed does not downgrade paid registration
    const lateFailBody = Buffer.from(
      JSON.stringify({
        event: "payment.failed",
        payload: {
          payment: {
            entity: {
              id: "pay_late_fail",
              order_id: firstOrderId,
              amount: 58882,
              currency: "INR",
            },
          },
        },
      }),
      "utf8"
    );
    const lateFailRes = createMockRes();
    await webhook(
      {
        method: "POST",
        headers: {
          "x-razorpay-signature": signWebhook(lateFailBody),
          "x-razorpay-event-id": "evt_emu_late_fail_1",
        },
        rawBody: lateFailBody,
      },
      lateFailRes.res
    );
    expect(lateFailRes.getBody()).toEqual({ status: "ignored_already_paid" });

    const finalSnap = await db
      .collection("registrations")
      .doc(registrationId)
      .get();
    expect(finalSnap.data()?.paymentStatus).toBe("paid");
    expect(finalSnap.data()?.addressStatus).toBe("active");
  });
});
