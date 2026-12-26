import { describe, expect, it, vi } from "vitest";
import {
  createRazorpayOrderRequest,
  createRegistrationRequest,
  getFunctionsBaseUrl,
  getRegistrationStatusRequest,
  RegistrationApiError,
  verifyRazorpayPaymentRequest,
} from "../src/lib/registrationApi";

describe("registrationApi", () => {
  it("builds base URL without trailing slash and throws when missing", () => {
    expect(getFunctionsBaseUrl("http://127.0.0.1:5001/proj/us-central1/")).toBe(
      "http://127.0.0.1:5001/proj/us-central1"
    );
    expect(() => getFunctionsBaseUrl("")).toThrowError(RegistrationApiError);
  });

  it("sends POST createRegistration and returns parsed response", async () => {
    const mockFetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          registrationId: "GLA-ABCD2345",
          statusToken: "secret_status_token_1234567890",
          registration: {
            registrationId: "GLA-ABCD2345",
            displayName: "Aarav",
            maskedEmail: "a***@example.com",
            maskedPhone: "+91 ******3210",
            registrationStatus: "pending_payment",
            paymentStatus: "unpaid",
            addressStatus: "pending_activation",
            pricing: {
              currency: "INR",
              baseAmountPaise: 99900,
              gstPercent: 18,
              gstAmountPaise: 17982,
              totalAmountPaise: 117882,
              isPlaceholder: true,
            },
            mumbaiAddress: null,
            createdAt: "2026-12-26T17:00:00.000Z",
            updatedAt: "2026-12-26T17:00:00.000Z",
          },
        }),
        { status: 201, headers: { "Content-Type": "application/json" } }
      )
    );

    const res = await createRegistrationRequest(
      {
        fullName: "Aarav Sharma",
        email: "aarav@example.com",
        phone: "+919876543210",
        notes: null,
      },
      mockFetch as unknown as typeof fetch,
      "http://127.0.0.1:5001/learner-4bc35/us-central1"
    );

    expect(mockFetch).toHaveBeenCalledWith(
      "http://127.0.0.1:5001/learner-4bc35/us-central1/createRegistration",
      expect.objectContaining({ method: "POST" })
    );
    expect(res.registrationId).toBe("GLA-ABCD2345");
  });

  it("propagates structured 400 validation errors and handles network failure safely", async () => {
    const validationFetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          error: "Please fix the highlighted registration fields.",
          fieldErrors: { email: "Enter a valid email address." },
        }),
        { status: 400, headers: { "Content-Type": "application/json" } }
      )
    );

    await expect(
      getRegistrationStatusRequest(
        { registrationId: "GLA-ABCD2345", statusToken: "token_1234567890123456" },
        validationFetch as unknown as typeof fetch,
        "http://127.0.0.1:5001/learner-4bc35/us-central1"
      )
    ).rejects.toMatchObject({
      status: 400,
      fieldErrors: { email: "Enter a valid email address." },
    });

    const networkErrorFetch = vi.fn(async () => {
      throw new Error("ECONNREFUSED");
    });

    await expect(
      getRegistrationStatusRequest(
        { registrationId: "GLA-ABCD2345", statusToken: "token_1234567890123456" },
        networkErrorFetch as unknown as typeof fetch,
        "http://127.0.0.1:5001/learner-4bc35/us-central1"
      )
    ).rejects.toMatchObject({
      status: 0,
    });

    const malformedFetch = vi.fn(async () =>
      new Response(JSON.stringify({ unexpected: true }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    );

    await expect(
      createRegistrationRequest(
        {
          fullName: "Aarav Sharma",
          email: "aarav@example.com",
          phone: "+919876543210",
          notes: null,
        },
        malformedFetch as unknown as typeof fetch,
        "http://127.0.0.1:5001/learner-4bc35/us-central1"
      )
    ).rejects.toMatchObject({
      status: 502,
    });
  });

  it("creates Razorpay orders and verifies payments with runtime shape checks", async () => {
    const orderFetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          keyId: "rzp_test_123",
          orderId: "order_test_001",
          amountPaise: 58882,
          currency: "INR",
          registrationId: "GLA-ABCD2345",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );

    const order = await createRazorpayOrderRequest(
      { registrationId: "GLA-ABCD2345", statusToken: "token_1234567890123456" },
      orderFetch as unknown as typeof fetch,
      "http://127.0.0.1:5001/learner-4bc35/us-central1"
    );
    expect(order.orderId).toBe("order_test_001");
    expect(order.amountPaise).toBe(58882);

    const verifyFetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          registration: {
            registrationId: "GLA-ABCD2345",
            displayName: "Aarav",
            maskedEmail: "a***@example.com",
            maskedPhone: "+91 ******3210",
            registrationStatus: "paid",
            paymentStatus: "paid",
            addressStatus: "active",
            pricing: {
              currency: "INR",
              baseAmountPaise: 49900,
              gstPercent: 18,
              gstAmountPaise: 8982,
              totalAmountPaise: 58882,
              isPlaceholder: false,
            },
            mumbaiAddress: "Suite GLA-ABCD2345, Hub Address",
            createdAt: "2026-12-26T17:00:00.000Z",
            updatedAt: "2026-12-26T18:00:00.000Z",
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );

    const verified = await verifyRazorpayPaymentRequest(
      {
        registrationId: "GLA-ABCD2345",
        statusToken: "token_1234567890123456",
        razorpay_order_id: "order_test_001",
        razorpay_payment_id: "pay_test_001",
        razorpay_signature: "a".repeat(64),
      },
      verifyFetch as unknown as typeof fetch,
      "http://127.0.0.1:5001/learner-4bc35/us-central1"
    );
    expect(verified.registration.addressStatus).toBe("active");
    expect(verified.registration.mumbaiAddress).toContain("GLA-ABCD2345");
  });
});
