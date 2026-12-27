import { createHmac } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import {
  AlreadyPaidError,
  createRazorpayOrderHandler,
  defaultCreateRazorpayOrder,
  OrderMismatchError,
  RazorpayGatewayError,
  razorpayWebhookHandler,
  verifyRazorpayPaymentHandler,
  type PaymentStore,
} from "../src/paymentHandlers";
import {
  hashStatusToken,
  type HttpResponseLike,
} from "../src/registrationHandlers";
import type { RegistrationRecord } from "../src/registrationTypes";

function createMockRes() {
  let statusCode = 0;
  let jsonBody: Record<string, unknown> | undefined;
  const headers: Record<string, string> = {};

  const res: HttpResponseLike = {
    setHeader(name: string, value: string) {
      headers[name.toLowerCase()] = value;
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
    getHeaders: () => headers,
  };
}

function createMemoryPaymentStore(initial?: Partial<RegistrationRecord>) {
  const rawToken = "valid_status_token_for_payment_tests_12345";
  const record: RegistrationRecord = {
    registrationId: "GLA-ABCD2345",
    fullName: "Aarav Sharma",
    email: "aarav@example.com",
    phone: "+919876543210",
    notes: null,
    statusTokenHash: hashStatusToken(rawToken),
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
    createdAt: "2026-12-26T17:00:00.000Z",
    updatedAt: "2026-12-26T17:00:00.000Z",
    razorpayOrderId: null,
    razorpayPaymentId: null,
    paymentVerifiedVia: null,
    paidAt: null,
    mumbaiAddress: null,
    ...initial,
  };

  const registrations = new Map<string, RegistrationRecord>([
    [record.registrationId, record],
  ]);
  const orders = new Map<string, string>();
  const processedWebhooks = new Map<string, string>();

  if (record.razorpayOrderId) {
    orders.set(record.razorpayOrderId, record.registrationId);
  }

  const store: PaymentStore = {
    async getRegistration(registrationId) {
      return registrations.get(registrationId) ?? null;
    },

    async saveRazorpayOrder({ registrationId, orderId }) {
      const existing = registrations.get(registrationId);
      if (!existing) {
        throw new Error("Missing registration");
      }
      if (
        existing.paymentStatus === "paid" ||
        existing.registrationStatus === "paid"
      ) {
        throw new AlreadyPaidError();
      }
      existing.razorpayOrderId = orderId;
      orders.set(orderId, registrationId);
    },

    async activatePaymentFromCheckout({
      registrationId,
      orderId,
      paymentId,
      mumbaiAddress,
    }) {
      const existing = registrations.get(registrationId);
      if (!existing) {
        return null;
      }
      if (existing.razorpayOrderId !== orderId) {
        throw new OrderMismatchError();
      }
      if (
        existing.paymentStatus === "paid" ||
        existing.registrationStatus === "paid"
      ) {
        return existing;
      }
      existing.registrationStatus = "paid";
      existing.paymentStatus = "paid";
      existing.addressStatus = "active";
      existing.razorpayPaymentId = paymentId;
      existing.paymentVerifiedVia = "checkout_hmac";
      existing.mumbaiAddress = mumbaiAddress;
      existing.paidAt = "2026-12-26T18:00:00.000Z";
      return existing;
    },

    async processRazorpayWebhookEvent({
      eventId,
      event,
      orderId,
      paymentId,
      amountPaise,
      currency,
      resolveMumbaiAddress,
    }) {
      if (processedWebhooks.has(eventId)) {
        return { duplicate: true, outcome: "already_processed" };
      }

      if (
        event !== "payment.captured" &&
        event !== "order.paid" &&
        event !== "payment.failed"
      ) {
        processedWebhooks.set(eventId, "ignored_event");
        return { duplicate: false, outcome: "ignored_event" };
      }

      const registrationId = orderId ? orders.get(orderId) : undefined;
      const existing = registrationId
        ? registrations.get(registrationId)
        : undefined;
      if (!existing || !registrationId) {
        processedWebhooks.set(eventId, "ignored_untracked_order");
        return { duplicate: false, outcome: "ignored_untracked_order" };
      }

      if (event === "payment.failed") {
        if (
          existing.paymentStatus === "paid" ||
          existing.registrationStatus === "paid"
        ) {
          processedWebhooks.set(eventId, "ignored_already_paid");
          return { duplicate: false, outcome: "ignored_already_paid" };
        }
        existing.paymentStatus = "failed";
        processedWebhooks.set(eventId, "marked_failed");
        return { duplicate: false, outcome: "marked_failed" };
      }

      if (
        amountPaise !== existing.pricing.totalAmountPaise ||
        currency !== existing.pricing.currency
      ) {
        processedWebhooks.set(eventId, "ignored_amount_mismatch");
        return { duplicate: false, outcome: "ignored_amount_mismatch" };
      }

      if (
        existing.paymentStatus === "paid" ||
        existing.registrationStatus === "paid"
      ) {
        const outcome =
          existing.addressStatus === "suspended"
            ? "ignored_already_paid"
            : "already_active";
        processedWebhooks.set(eventId, outcome);
        return { duplicate: false, outcome };
      }

      existing.registrationStatus = "paid";
      existing.paymentStatus = "paid";
      existing.addressStatus = "active";
      existing.razorpayPaymentId = paymentId ?? existing.razorpayPaymentId;
      existing.paymentVerifiedVia = "webhook";
      existing.mumbaiAddress =
        existing.mumbaiAddress ?? resolveMumbaiAddress(registrationId);
      existing.paidAt = "2026-12-26T18:05:00.000Z";
      processedWebhooks.set(eventId, "activated");
      return { duplicate: false, outcome: "activated" };
    },
  };

  return { store, rawToken, registrations, orders, processedWebhooks };
}

const TEST_ENV = {
  ALLOWED_ORIGIN: "http://localhost:3000",
  RAZORPAY_KEY_ID: "rzp_test_123456",
  RAZORPAY_KEY_SECRET: "rzp_test_secret_abcdef",
  RAZORPAY_WEBHOOK_SECRET: "whsec_test_secret_987654",
  MUMBAI_HUB_ADDRESS: "101 Hub Plaza, Andheri West, Mumbai 400053",
};

function signCheckout(orderId: string, paymentId: string, secret: string) {
  return createHmac("sha256", secret)
    .update(`${orderId}|${paymentId}`)
    .digest("hex");
}

function signWebhook(rawBody: Buffer, secret: string) {
  return createHmac("sha256", secret).update(rawBody).digest("hex");
}

describe("createRazorpayOrderHandler", () => {
  it("creates an order using authoritative server pricing and stores lookup mapping", async () => {
    const { store, rawToken, registrations, orders } =
      createMemoryPaymentStore();
    const createOrder = vi.fn(async () => ({ id: "order_test_001" }));
    const handler = createRazorpayOrderHandler(
      () => store,
      createOrder,
      TEST_ENV
    );

    const mock = createMockRes();
    await handler(
      {
        method: "POST",
        headers: { origin: "http://localhost:3000" },
        body: { registrationId: "GLA-ABCD2345", statusToken: rawToken },
      },
      mock.res
    );

    expect(mock.getStatus()).toBe(200);
    expect(createOrder).toHaveBeenCalledWith({
      amountPaise: 58882,
      currency: "INR",
      receipt: "GLA-ABCD2345",
      keyId: TEST_ENV.RAZORPAY_KEY_ID,
      keySecret: TEST_ENV.RAZORPAY_KEY_SECRET,
    });
    expect(mock.getBody()).toEqual({
      keyId: "rzp_test_123456",
      orderId: "order_test_001",
      amountPaise: 58882,
      currency: "INR",
      registrationId: "GLA-ABCD2345",
    });
    expect(registrations.get("GLA-ABCD2345")?.razorpayOrderId).toBe(
      "order_test_001"
    );
    expect(orders.get("order_test_001")).toBe("GLA-ABCD2345");
  });

  it("rejects already-paid registrations (409), missing config (503), and gateway errors (502)", async () => {
    const paid = createMemoryPaymentStore({
      registrationStatus: "paid",
      paymentStatus: "paid",
      addressStatus: "active",
    });
    const paidHandler = createRazorpayOrderHandler(
      () => paid.store,
      async () => ({ id: "order_unused" }),
      TEST_ENV
    );
    const paidRes = createMockRes();
    await paidHandler(
      {
        method: "POST",
        body: { registrationId: "GLA-ABCD2345", statusToken: paid.rawToken },
      },
      paidRes.res
    );
    expect(paidRes.getStatus()).toBe(409);

    const unconfiguredHandler = createRazorpayOrderHandler(
      () => paid.store,
      async () => ({ id: "order_unused" }),
      {}
    );
    const unconfiguredRes = createMockRes();
    await unconfiguredHandler(
      {
        method: "POST",
        body: { registrationId: "GLA-ABCD2345", statusToken: paid.rawToken },
      },
      unconfiguredRes.res
    );
    expect(unconfiguredRes.getStatus()).toBe(503);

    const unpaid = createMemoryPaymentStore();
    const failingHandler = createRazorpayOrderHandler(
      () => unpaid.store,
      async () => {
        throw new RazorpayGatewayError("gateway down");
      },
      TEST_ENV
    );
    const failRes = createMockRes();
    await failingHandler(
      {
        method: "POST",
        body: { registrationId: "GLA-ABCD2345", statusToken: unpaid.rawToken },
      },
      failRes.res
    );
    expect(failRes.getStatus()).toBe(502);
  });
});

describe("verifyRazorpayPaymentHandler", () => {
  it("activates Mumbai address on valid HMAC signature and is idempotent on repeat calls", async () => {
    const { store, rawToken, registrations } = createMemoryPaymentStore({
      razorpayOrderId: "order_test_001",
    });
    const handler = verifyRazorpayPaymentHandler(() => store, TEST_ENV);
    const signature = signCheckout(
      "order_test_001",
      "pay_test_001",
      TEST_ENV.RAZORPAY_KEY_SECRET
    );

    const firstRes = createMockRes();
    await handler(
      {
        method: "POST",
        body: {
          registrationId: "GLA-ABCD2345",
          statusToken: rawToken,
          razorpay_order_id: "order_test_001",
          razorpay_payment_id: "pay_test_001",
          razorpay_signature: signature,
        },
      },
      firstRes.res
    );

    expect(firstRes.getStatus()).toBe(200);
    const dto = (firstRes.getBody() as { registration: Record<string, unknown> })
      .registration;
    expect(dto.registrationStatus).toBe("paid");
    expect(dto.paymentStatus).toBe("paid");
    expect(dto.addressStatus).toBe("active");
    expect(dto.mumbaiAddress).toBe(
      "Suite GLA-ABCD2345, 101 Hub Plaza, Andheri West, Mumbai 400053"
    );

    const secondRes = createMockRes();
    await handler(
      {
        method: "POST",
        body: {
          registrationId: "GLA-ABCD2345",
          statusToken: rawToken,
          razorpay_order_id: "order_test_001",
          razorpay_payment_id: "pay_test_001",
          razorpay_signature: signature,
        },
      },
      secondRes.res
    );
    expect(secondRes.getStatus()).toBe(200);
    expect(registrations.get("GLA-ABCD2345")?.paidAt).toBe(
      "2026-12-26T18:00:00.000Z"
    );
  });

  it("rejects tampered signatures and mismatched order IDs", async () => {
    const { store, rawToken } = createMemoryPaymentStore({
      razorpayOrderId: "order_test_001",
    });
    const handler = verifyRazorpayPaymentHandler(() => store, TEST_ENV);

    const badSigRes = createMockRes();
    await handler(
      {
        method: "POST",
        body: {
          registrationId: "GLA-ABCD2345",
          statusToken: rawToken,
          razorpay_order_id: "order_test_001",
          razorpay_payment_id: "pay_test_001",
          razorpay_signature: "f".repeat(64),
        },
      },
      badSigRes.res
    );
    expect(badSigRes.getStatus()).toBe(400);

    const wrongOrderRes = createMockRes();
    await handler(
      {
        method: "POST",
        body: {
          registrationId: "GLA-ABCD2345",
          statusToken: rawToken,
          razorpay_order_id: "order_other_999",
          razorpay_payment_id: "pay_test_001",
          razorpay_signature: signCheckout(
            "order_other_999",
            "pay_test_001",
            TEST_ENV.RAZORPAY_KEY_SECRET
          ),
        },
      },
      wrongOrderRes.res
    );
    expect(wrongOrderRes.getStatus()).toBe(400);
  });

  it("preserves addressStatus 'suspended' when a customer replays verifyRazorpayPayment", async () => {
    const { store, rawToken, registrations } = createMemoryPaymentStore({
      registrationStatus: "paid",
      paymentStatus: "paid",
      addressStatus: "suspended",
      razorpayOrderId: "order_test_001",
      razorpayPaymentId: "pay_test_001",
      paymentVerifiedVia: "checkout_hmac",
      paidAt: "2026-12-26T18:00:00.000Z",
      mumbaiAddress: null,
    });
    const handler = verifyRazorpayPaymentHandler(() => store, TEST_ENV);
    const res = createMockRes();

    await handler(
      {
        method: "POST",
        body: {
          registrationId: "GLA-ABCD2345",
          statusToken: rawToken,
          razorpay_order_id: "order_test_001",
          razorpay_payment_id: "pay_test_001",
          razorpay_signature: signCheckout(
            "order_test_001",
            "pay_test_001",
            TEST_ENV.RAZORPAY_KEY_SECRET
          ),
        },
      },
      res.res
    );

    expect(res.getStatus()).toBe(200);
    const dto = (res.getBody() as { registration: Record<string, unknown> })
      .registration;
    expect(dto.paymentStatus).toBe("paid");
    expect(dto.addressStatus).toBe("suspended");
    expect(dto.mumbaiAddress).toBeNull();
    expect(registrations.get("GLA-ABCD2345")?.addressStatus).toBe("suspended");
    expect(registrations.get("GLA-ABCD2345")?.mumbaiAddress).toBeNull();
  });
});

describe("razorpayWebhookHandler", () => {
  it("verifies signature strictly against rawBody bytes and rejects tampered or missing rawBody", async () => {
    const { store } = createMemoryPaymentStore({
      razorpayOrderId: "order_test_001",
    });
    const handler = razorpayWebhookHandler(() => store, TEST_ENV);

    const payload = {
      event: "payment.captured",
      payload: {
        payment: {
          entity: {
            id: "pay_test_001",
            order_id: "order_test_001",
            amount: 58882,
            currency: "INR",
          },
        },
      },
    };
    const rawBody = Buffer.from(JSON.stringify(payload, null, 2), "utf8");
    const compactSig = signWebhook(
      Buffer.from(JSON.stringify(payload), "utf8"),
      TEST_ENV.RAZORPAY_WEBHOOK_SECRET
    );

    const tamperedBodyRes = createMockRes();
    await handler(
      {
        method: "POST",
        headers: { "x-razorpay-signature": compactSig },
        body: payload,
        rawBody,
      },
      tamperedBodyRes.res
    );
    expect(tamperedBodyRes.getStatus()).toBe(401);

    const missingRawRes = createMockRes();
    await handler(
      {
        method: "POST",
        headers: { "x-razorpay-signature": compactSig },
        body: payload,
      },
      missingRawRes.res
    );
    expect(missingRawRes.getStatus()).toBe(400);
  });

  it("activates via payment.captured and ignores duplicate replayed event IDs", async () => {
    const { store, registrations, processedWebhooks } =
      createMemoryPaymentStore({
        razorpayOrderId: "order_test_001",
      });
    const handler = razorpayWebhookHandler(() => store, TEST_ENV);

    const rawBody = Buffer.from(
      JSON.stringify({
        event: "payment.captured",
        payload: {
          payment: {
            entity: {
              id: "pay_test_001",
              order_id: "order_test_001",
              amount: 58882,
              currency: "INR",
            },
          },
        },
      }),
      "utf8"
    );
    const sig = signWebhook(rawBody, TEST_ENV.RAZORPAY_WEBHOOK_SECRET);

    const firstRes = createMockRes();
    await handler(
      {
        method: "POST",
        headers: {
          "x-razorpay-signature": sig,
          "x-razorpay-event-id": "evt_capture_001",
        },
        rawBody,
      },
      firstRes.res
    );
    expect(firstRes.getStatus()).toBe(200);
    expect(firstRes.getBody()).toEqual({ status: "activated" });
    expect(registrations.get("GLA-ABCD2345")?.mumbaiAddress).toBe(
      "Suite GLA-ABCD2345, 101 Hub Plaza, Andheri West, Mumbai 400053"
    );
    expect(processedWebhooks.get("evt_capture_001")).toBe("activated");

    const replayRes = createMockRes();
    await handler(
      {
        method: "POST",
        headers: {
          "x-razorpay-signature": sig,
          "x-razorpay-event-id": "evt_capture_001",
        },
        rawBody,
      },
      replayRes.res
    );
    expect(replayRes.getStatus()).toBe(200);
    expect(replayRes.getBody()).toEqual({ status: "already_processed" });
  });

  it("handles payment.failed safely and never downgrades an already-paid registration", async () => {
    const unpaid = createMemoryPaymentStore({
      razorpayOrderId: "order_fail_001",
    });
    const handler = razorpayWebhookHandler(() => unpaid.store, TEST_ENV);

    const failBody = Buffer.from(
      JSON.stringify({
        event: "payment.failed",
        payload: {
          payment: {
            entity: {
              id: "pay_fail_001",
              order_id: "order_fail_001",
              amount: 58882,
              currency: "INR",
            },
          },
        },
      }),
      "utf8"
    );
    const failRes = createMockRes();
    await handler(
      {
        method: "POST",
        headers: {
          "x-razorpay-signature": signWebhook(
            failBody,
            TEST_ENV.RAZORPAY_WEBHOOK_SECRET
          ),
          "x-razorpay-event-id": "evt_fail_001",
        },
        rawBody: failBody,
      },
      failRes.res
    );
    expect(failRes.getStatus()).toBe(200);
    expect(failRes.getBody()).toEqual({ status: "marked_failed" });
    expect(unpaid.registrations.get("GLA-ABCD2345")?.paymentStatus).toBe(
      "failed"
    );

    const alreadyPaid = createMemoryPaymentStore({
      razorpayOrderId: "order_paid_001",
      registrationStatus: "paid",
      paymentStatus: "paid",
      addressStatus: "active",
      mumbaiAddress:
        "Suite GLA-ABCD2345, 101 Hub Plaza, Andheri West, Mumbai 400053",
    });
    const paidHandler = razorpayWebhookHandler(
      () => alreadyPaid.store,
      TEST_ENV
    );
    const lateFailBody = Buffer.from(
      JSON.stringify({
        event: "payment.failed",
        payload: {
          payment: {
            entity: {
              id: "pay_late_fail",
              order_id: "order_paid_001",
              amount: 58882,
              currency: "INR",
            },
          },
        },
      }),
      "utf8"
    );
    const lateFailRes = createMockRes();
    await paidHandler(
      {
        method: "POST",
        headers: {
          "x-razorpay-signature": signWebhook(
            lateFailBody,
            TEST_ENV.RAZORPAY_WEBHOOK_SECRET
          ),
          "x-razorpay-event-id": "evt_late_fail",
        },
        rawBody: lateFailBody,
      },
      lateFailRes.res
    );
    expect(lateFailRes.getStatus()).toBe(200);
    expect(lateFailRes.getBody()).toEqual({ status: "ignored_already_paid" });
    expect(alreadyPaid.registrations.get("GLA-ABCD2345")?.paymentStatus).toBe(
      "paid"
    );
  });

  it("ignores amount mismatches on payment.captured without activating", async () => {
    const { store, registrations } = createMemoryPaymentStore({
      razorpayOrderId: "order_mismatch_001",
    });
    const handler = razorpayWebhookHandler(() => store, TEST_ENV);

    const body = Buffer.from(
      JSON.stringify({
        event: "order.paid",
        payload: {
          order: {
            entity: {
              id: "order_mismatch_001",
              amount_paid: 100,
              currency: "INR",
            },
          },
        },
      }),
      "utf8"
    );
    const res = createMockRes();
    await handler(
      {
        method: "POST",
        headers: {
          "x-razorpay-signature": signWebhook(
            body,
            TEST_ENV.RAZORPAY_WEBHOOK_SECRET
          ),
          "x-razorpay-event-id": "evt_mismatch_001",
        },
        rawBody: body,
      },
      res.res
    );
    expect(res.getStatus()).toBe(200);
    expect(res.getBody()).toEqual({ status: "ignored_amount_mismatch" });
    expect(registrations.get("GLA-ABCD2345")?.addressStatus).toBe(
      "pending_activation"
    );
  });

  it("fails closed when webhook omits amount or currency on capture or order.paid", async () => {
    const { store, registrations } = createMemoryPaymentStore({
      razorpayOrderId: "order_missing_amt_001",
    });
    const handler = razorpayWebhookHandler(() => store, TEST_ENV);

    const body = Buffer.from(
      JSON.stringify({
        event: "payment.captured",
        payload: {
          payment: {
            entity: {
              id: "pay_missing_amt",
              order_id: "order_missing_amt_001",
            },
          },
        },
      }),
      "utf8"
    );
    const res = createMockRes();
    await handler(
      {
        method: "POST",
        headers: {
          "x-razorpay-signature": signWebhook(
            body,
            TEST_ENV.RAZORPAY_WEBHOOK_SECRET
          ),
          "x-razorpay-event-id": "evt_missing_amt",
        },
        rawBody: body,
      },
      res.res
    );
    expect(res.getStatus()).toBe(200);
    expect(res.getBody()).toEqual({ status: "ignored_amount_mismatch" });
    expect(registrations.get("GLA-ABCD2345")?.addressStatus).toBe(
      "pending_activation"
    );
  });

  it("preserves addressStatus 'suspended' when delayed order.paid webhook arrives after suspension", async () => {
    const { store, registrations } = createMemoryPaymentStore({
      registrationStatus: "paid",
      paymentStatus: "paid",
      addressStatus: "suspended",
      razorpayOrderId: "order_suspended_001",
      razorpayPaymentId: "pay_suspended_001",
      paymentVerifiedVia: "checkout_hmac",
      paidAt: "2026-12-26T18:00:00.000Z",
      mumbaiAddress: null,
    });
    const handler = razorpayWebhookHandler(() => store, TEST_ENV);

    const body = Buffer.from(
      JSON.stringify({
        event: "order.paid",
        payload: {
          order: {
            entity: {
              id: "order_suspended_001",
              amount_paid: 58882,
              currency: "INR",
            },
          },
        },
      }),
      "utf8"
    );
    const res = createMockRes();
    await handler(
      {
        method: "POST",
        headers: {
          "x-razorpay-signature": signWebhook(
            body,
            TEST_ENV.RAZORPAY_WEBHOOK_SECRET
          ),
          "x-razorpay-event-id": "evt_delayed_suspended_001",
        },
        rawBody: body,
      },
      res.res
    );

    expect(res.getStatus()).toBe(200);
    expect(res.getBody()).toEqual({ status: "ignored_already_paid" });
    expect(registrations.get("GLA-ABCD2345")?.addressStatus).toBe("suspended");
    expect(registrations.get("GLA-ABCD2345")?.mumbaiAddress).toBeNull();
  });
});

describe("defaultCreateRazorpayOrder", () => {
  it("calls Razorpay Orders API with Basic auth and converts non-JSON/error responses to RazorpayGatewayError", async () => {
    const originalFetch = globalThis.fetch;
    try {
      const fetchMock = vi.fn(async () =>
        new Response(JSON.stringify({ id: "order_live_001" }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        })
      );
      globalThis.fetch = fetchMock as unknown as typeof fetch;

      const created = await defaultCreateRazorpayOrder({
        amountPaise: 58882,
        currency: "INR",
        receipt: "GLA-ABCD2345",
        keyId: "rzp_test_id",
        keySecret: "rzp_test_secret",
      });
      expect(created).toEqual({ id: "order_live_001" });
      expect(fetchMock).toHaveBeenCalledWith(
        "https://api.razorpay.com/v1/orders",
        expect.objectContaining({
          method: "POST",
          headers: expect.objectContaining({
            Authorization: `Basic ${Buffer.from("rzp_test_id:rzp_test_secret").toString("base64")}`,
          }),
        })
      );

      globalThis.fetch = vi.fn(async () =>
        new Response("<html>Bad Gateway</html>", { status: 200 })
      ) as unknown as typeof fetch;

      await expect(
        defaultCreateRazorpayOrder({
          amountPaise: 58882,
          currency: "INR",
          receipt: "GLA-ABCD2345",
          keyId: "rzp_test_id",
          keySecret: "rzp_test_secret",
        })
      ).rejects.toBeInstanceOf(RazorpayGatewayError);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
