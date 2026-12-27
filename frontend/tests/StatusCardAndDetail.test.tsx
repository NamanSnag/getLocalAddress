// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { StatusCard } from "@/components/StatusCard";
import { StatusDetailClient } from "@/components/StatusDetailClient";
import {
  RegistrationApiError,
  type SanitizedRegistrationStatus,
} from "@/lib/registrationApi";

const getStatusMock = vi.fn();
const createOrderMock = vi.fn();
const verifyPaymentMock = vi.fn();
const openCheckoutMock = vi.fn();

vi.mock("next/navigation", () => ({
  useParams: () => ({ id: "GLA-ABCD2345" }),
}));

vi.mock("@/lib/registrationApi", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/lib/registrationApi")>();
  return {
    ...actual,
    getRegistrationStatusRequest: (...args: unknown[]) =>
      getStatusMock(...args),
    createRazorpayOrderRequest: (...args: unknown[]) => createOrderMock(...args),
    verifyRazorpayPaymentRequest: (...args: unknown[]) =>
      verifyPaymentMock(...args),
  };
});

vi.mock("@/lib/razorpayCheckout", () => ({
  openRazorpayCheckout: (...args: unknown[]) => openCheckoutMock(...args),
}));

function makeRegistration(
  overrides?: Partial<SanitizedRegistrationStatus>
): SanitizedRegistrationStatus {
  return {
    registrationId: "GLA-ABCD2345",
    displayName: "Aarav",
    maskedEmail: "a***@example.com",
    maskedPhone: "+91 ******3210",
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
    mumbaiAddress: null,
    paidAt: null,
    createdAt: "2026-12-26T17:00:00.000Z",
    updatedAt: "2026-12-26T17:00:00.000Z",
    ...overrides,
  };
}

describe("StatusDetailClient & StatusCard", () => {
  const validToken = "valid_status_token_1234567890";

  beforeEach(() => {
    window.sessionStorage.clear();
    getStatusMock.mockReset();
    createOrderMock.mockReset();
    verifyPaymentMock.mockReset();
    openCheckoutMock.mockReset();
  });

  it("prompts for access token when missing from sessionStorage and verifies cleanly", async () => {
    getStatusMock.mockResolvedValueOnce({ registration: makeRegistration() });

    render(<StatusDetailClient />);

    expect(
      await screen.findByText(/Verify Status Access for GLA-ABCD2345/i)
    ).toBeInTheDocument();

    // Short token rejected inline
    fireEvent.change(screen.getByLabelText(/Status Access Token/i), {
      target: { value: "short" },
    });
    fireEvent.click(screen.getByRole("button", { name: /View Status/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /Enter a valid status access token/i
    );

    // Valid token submits and renders StatusCard
    fireEvent.change(screen.getByLabelText(/Status Access Token/i), {
      target: { value: validToken },
    });
    fireEvent.click(screen.getByRole("button", { name: /View Status/i }));

    expect(await screen.findByText("GLA-ABCD2345")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Pay ₹588\.82 & Activate Address/i })
    ).toBeInTheDocument();
    expect(
      window.sessionStorage.getItem("gla_status_token:GLA-ABCD2345")
    ).toBe(validToken);
  });

  it("completes checkout and activates Mumbai delivery address", async () => {
    window.sessionStorage.setItem("gla_status_token:GLA-ABCD2345", validToken);
    getStatusMock.mockResolvedValueOnce({ registration: makeRegistration() });
    createOrderMock.mockResolvedValueOnce({
      keyId: "rzp_test_123",
      orderId: "order_test_001",
      amountPaise: 58882,
      currency: "INR",
      registrationId: "GLA-ABCD2345",
    });
    verifyPaymentMock.mockResolvedValueOnce({
      registration: makeRegistration({
        registrationStatus: "paid",
        paymentStatus: "paid",
        addressStatus: "active",
        mumbaiAddress: "Suite GLA-ABCD2345, Andheri West, Mumbai 400053",
      }),
    });
    openCheckoutMock.mockImplementationOnce(
      async (params: {
        onSuccess: (p: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => Promise<void>;
      }) => {
        await params.onSuccess({
          razorpay_order_id: "order_test_001",
          razorpay_payment_id: "pay_test_001",
          razorpay_signature: "a".repeat(64),
        });
      }
    );

    render(<StatusDetailClient />);

    const payBtn = await screen.findByRole("button", {
      name: /Pay ₹588\.82 & Activate Address/i,
    });
    fireEvent.click(payBtn);

    expect(
      await screen.findByText(/Active Mumbai Delivery Address/i)
    ).toBeInTheDocument();
    expect(
      screen.getAllByText(/Suite GLA-ABCD2345, Andheri West, Mumbai 400053/i)
        .length
    ).toBeGreaterThanOrEqual(1);
    expect(verifyPaymentMock).toHaveBeenCalledWith({
      registrationId: "GLA-ABCD2345",
      statusToken: validToken,
      razorpay_order_id: "order_test_001",
      razorpay_payment_id: "pay_test_001",
      razorpay_signature: "a".repeat(64),
    });
  });

  it("preserves onFailure error message when modal subsequently dismisses and allows retry", async () => {
    window.sessionStorage.setItem("gla_status_token:GLA-ABCD2345", validToken);
    getStatusMock
      .mockResolvedValueOnce({ registration: makeRegistration() })
      .mockResolvedValueOnce({
        registration: makeRegistration({ paymentStatus: "failed" }),
      });
    createOrderMock.mockResolvedValueOnce({
      keyId: "rzp_test_123",
      orderId: "order_test_002",
      amountPaise: 58882,
      currency: "INR",
      registrationId: "GLA-ABCD2345",
    });
    openCheckoutMock.mockImplementationOnce(
      async (params: {
        onFailure: (reason: string) => Promise<void>;
        onDismiss: () => void;
      }) => {
        await params.onFailure("Card declined by issuer");
        params.onDismiss();
      }
    );

    render(<StatusDetailClient />);

    fireEvent.click(
      await screen.findByRole("button", {
        name: /Pay ₹588\.82 & Activate Address/i,
      })
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Card declined by issuer"
    );
    expect(
      await screen.findByRole("button", { name: /Retry Payment \(₹588\.82\)/i })
    ).toBeEnabled();
  });

  it("shows dismissal info when modal is closed without failure and refreshes on 409", async () => {
    window.sessionStorage.setItem("gla_status_token:GLA-ABCD2345", validToken);
    getStatusMock
      .mockResolvedValueOnce({ registration: makeRegistration() })
      .mockResolvedValueOnce({
        registration: makeRegistration({
          registrationStatus: "paid",
          paymentStatus: "paid",
          addressStatus: "active",
          mumbaiAddress: "Suite GLA-ABCD2345, Hub Address",
        }),
      });
    createOrderMock
      .mockResolvedValueOnce({
        keyId: "rzp_test_123",
        orderId: "order_test_003",
        amountPaise: 58882,
        currency: "INR",
        registrationId: "GLA-ABCD2345",
      })
      .mockRejectedValueOnce(
        new RegistrationApiError("Already paid", 409)
      );
    openCheckoutMock.mockImplementationOnce(
      async (params: { onDismiss: () => void }) => {
        params.onDismiss();
      }
    );

    render(<StatusDetailClient />);

    const payBtn = await screen.findByRole("button", {
      name: /Pay ₹588\.82 & Activate Address/i,
    });
    fireEvent.click(payBtn);

    expect(await screen.findByRole("status")).toHaveTextContent(
      /Payment checkout was closed before completion/i
    );

    // Second click hits 409 and auto-refreshes to active Mumbai address
    fireEvent.click(
      screen.getByRole("button", { name: /Pay ₹588\.82 & Activate Address/i })
    );
    expect(
      await screen.findByText(/Active Mumbai Delivery Address/i)
    ).toBeInTheDocument();
  });

  it("copies active Mumbai address to clipboard and announces status feedback", async () => {
    const writeTextMock = vi
      .fn()
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error("Denied"));
    Object.assign(navigator, {
      clipboard: { writeText: writeTextMock },
    });

    render(
      <StatusCard
        registration={makeRegistration({
          registrationStatus: "paid",
          paymentStatus: "paid",
          addressStatus: "active",
          mumbaiAddress: "Suite GLA-ABCD2345, Hub Street",
        })}
      />
    );

    const copyBtn = screen.getByRole("button", { name: /Copy Address/i });
    fireEvent.click(copyBtn);

    await waitFor(() => {
      expect(writeTextMock).toHaveBeenCalledWith(
        "Suite GLA-ABCD2345, Hub Street"
      );
    });
    expect(screen.getByRole("status")).toHaveTextContent("Copied");
    expect(copyBtn).toBeEnabled();

    fireEvent.click(copyBtn);
    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent("Copy failed");
    });
  });

  it("renders dedicated suspended notice instead of payment prompt when paid registration is suspended", () => {
    render(
      <StatusCard
        registration={makeRegistration({
          registrationStatus: "paid",
          paymentStatus: "paid",
          addressStatus: "suspended",
          mumbaiAddress: null,
        })}
        statusToken="tok_1234567890"
        onStartPayment={vi.fn()}
      />
    );

    expect(
      screen.getByText(/Mumbai Delivery Address Suspended/i)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Suspended — please contact support/i)
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/Complete Payment to Activate Mumbai Address/i)
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Pay ₹/i })
    ).not.toBeInTheDocument();
  });
});
