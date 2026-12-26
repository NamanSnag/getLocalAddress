import { describe, expect, it, vi } from "vitest";
import {
  openRazorpayCheckout,
  type RazorpayConstructor,
  type RazorpayFailureEvent,
} from "../src/lib/razorpayCheckout";

describe("openRazorpayCheckout", () => {
  it("opens Razorpay modal with server order options and forwards success, failure, and dismiss callbacks", async () => {
    let capturedOptions: Record<string, unknown> = {};
    let failureListener: ((event: RazorpayFailureEvent) => void) | undefined;
    const openMock = vi.fn();

    class MockRazorpay {
      constructor(options: Record<string, unknown>) {
        capturedOptions = options;
      }
      on(
        eventName: "payment.failed",
        handler: (event: RazorpayFailureEvent) => void
      ) {
        if (eventName === "payment.failed") {
          failureListener = handler;
        }
      }
      open() {
        openMock();
      }
    }

    const onSuccess = vi.fn();
    const onFailure = vi.fn();
    const onDismiss = vi.fn();

    await openRazorpayCheckout(
      {
        keyId: "rzp_test_123",
        orderId: "order_test_001",
        amountPaise: 58882,
        currency: "INR",
        registrationId: "GLA-ABCD2345",
        onSuccess,
        onFailure,
        onDismiss,
      },
      {
        loadScript: async () => undefined,
        getRazorpayConstructor: () =>
          MockRazorpay as unknown as RazorpayConstructor,
      }
    );

    expect(openMock).toHaveBeenCalledTimes(1);
    expect(capturedOptions.key).toBe("rzp_test_123");
    expect(capturedOptions.order_id).toBe("order_test_001");
    expect(capturedOptions.amount).toBe(58882);
    expect(capturedOptions.notes).toEqual({ registrationId: "GLA-ABCD2345" });

    const handler = capturedOptions.handler as (res: {
      razorpay_order_id: string;
      razorpay_payment_id: string;
      razorpay_signature: string;
    }) => void;
    handler({
      razorpay_order_id: "order_test_001",
      razorpay_payment_id: "pay_test_001",
      razorpay_signature: "b".repeat(64),
    });
    expect(onSuccess).toHaveBeenCalledWith({
      razorpay_order_id: "order_test_001",
      razorpay_payment_id: "pay_test_001",
      razorpay_signature: "b".repeat(64),
    });

    failureListener?.({ error: { description: "Card declined" } });
    expect(onFailure).toHaveBeenCalledWith("Card declined");

    const modal = capturedOptions.modal as { ondismiss: () => void };
    modal.ondismiss();
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it("throws cleanly if Razorpay constructor is unavailable after script load", async () => {
    await expect(
      openRazorpayCheckout(
        {
          keyId: "rzp_test_123",
          orderId: "order_test_001",
          amountPaise: 58882,
          currency: "INR",
          registrationId: "GLA-ABCD2345",
          onSuccess: vi.fn(),
        },
        {
          loadScript: async () => undefined,
          getRazorpayConstructor: () => undefined,
        }
      )
    ).rejects.toThrowError("Razorpay Checkout is unavailable right now.");
  });
});
