// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AdminCustomerDetailClient } from "@/components/admin/AdminCustomerDetailClient";

const replaceMock = vi.fn();
const onAuthStateChangedMock = vi.fn();
const getCustomerMock = vi.fn();
const updateStatusMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: replaceMock }),
  useParams: () => ({ id: "GLA-ABCD2345" }),
}));

vi.mock("@/lib/firebase", () => ({
  getFirebaseAuth: () => ({ app: "mock-auth" }),
}));

vi.mock("firebase/auth", () => ({
  onAuthStateChanged: (
    _auth: unknown,
    callback: (user: unknown) => void | Promise<void>
  ) => onAuthStateChangedMock(callback),
  signOut: vi.fn(),
}));

vi.mock("@/lib/adminApi", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/adminApi")>();
  return {
    ...actual,
    adminGetCustomerRequest: (...args: unknown[]) => getCustomerMock(...args),
    adminUpdateRegistrationStatusRequest: (...args: unknown[]) =>
      updateStatusMock(...args),
  };
});

describe("AdminCustomerDetailClient", () => {
  beforeEach(() => {
    replaceMock.mockReset();
    onAuthStateChangedMock.mockReset();
    getCustomerMock.mockReset();
    updateStatusMock.mockReset();

    onAuthStateChangedMock.mockImplementation(
      (cb: (user: unknown) => Promise<void>) => {
        void cb({
          email: "admin@example.com",
          getIdToken: async () => "admin_tok",
          getIdTokenResult: async () => ({
            token: "admin_tok",
            claims: { admin: true },
          }),
        });
        return () => undefined;
      }
    );
  });

  it("loads customer details, validates audit note, and executes suspend_address action", async () => {
    getCustomerMock.mockResolvedValueOnce({
      customer: {
        registrationId: "GLA-ABCD2345",
        fullName: "Aarav Sharma",
        email: "aarav@example.com",
        phone: "+919876543210",
        notes: "Fragile items",
        registrationStatus: "paid",
        paymentStatus: "paid",
        addressStatus: "active",
        mumbaiAddress: "Suite GLA-ABCD2345, Hub Plaza",
        pricing: {
          currency: "INR",
          baseAmountPaise: 49900,
          gstPercent: 18,
          gstAmountPaise: 8982,
          totalAmountPaise: 58882,
          isPlaceholder: false,
        },
        razorpayOrderId: "order_123",
        razorpayPaymentId: "pay_123",
        paymentVerifiedVia: "checkout_hmac",
        paidAt: "2026-12-26T18:00:00.000Z",
        createdAt: "2026-12-26T17:00:00.000Z",
        updatedAt: "2026-12-26T18:00:00.000Z",
      },
      recentAuditLogs: [],
    });

    updateStatusMock.mockResolvedValueOnce({
      customer: {
        registrationId: "GLA-ABCD2345",
        fullName: "Aarav Sharma",
        email: "aarav@example.com",
        phone: "+919876543210",
        notes: "Fragile items",
        registrationStatus: "paid",
        paymentStatus: "paid",
        addressStatus: "suspended",
        mumbaiAddress: "Suite GLA-ABCD2345, Hub Plaza",
        pricing: {
          currency: "INR",
          baseAmountPaise: 49900,
          gstPercent: 18,
          gstAmountPaise: 8982,
          totalAmountPaise: 58882,
          isPlaceholder: false,
        },
        razorpayOrderId: "order_123",
        razorpayPaymentId: "pay_123",
        paymentVerifiedVia: "checkout_hmac",
        paidAt: "2026-12-26T18:00:00.000Z",
        createdAt: "2026-12-26T17:00:00.000Z",
        updatedAt: "2026-12-27T01:00:00.000Z",
      },
      auditLog: {
        logId: "log_1",
        adminUid: "admin_uid_1",
        registrationId: "GLA-ABCD2345",
        action: "suspend_address",
        previousState: {
          registrationStatus: "paid",
          paymentStatus: "paid",
          addressStatus: "active",
        },
        nextState: {
          registrationStatus: "paid",
          paymentStatus: "paid",
          addressStatus: "suspended",
        },
        adminAuditNote: "Temporary parcel hold requested",
        createdAt: "2026-12-27T01:00:00.000Z",
      },
    });

    render(<AdminCustomerDetailClient />);

    expect(
      await screen.findByText(/GLA-ABCD2345 · Aarav Sharma/i)
    ).toBeInTheDocument();

    const suspendBtn = screen.getByRole("button", {
      name: /Suspend Address/i,
    });
    fireEvent.click(suspendBtn);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /Audit note must be between 5 and 500 characters/i
    );
    expect(updateStatusMock).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/Admin Audit Note/i), {
      target: { value: "Temporary parcel hold requested" },
    });
    fireEvent.click(suspendBtn);

    await waitFor(() => {
      expect(updateStatusMock).toHaveBeenCalledWith("admin_tok", {
        registrationId: "GLA-ABCD2345",
        action: "suspend_address",
        adminAuditNote: "Temporary parcel hold requested",
      });
    });

    expect(
      await screen.findByText(/Temporary parcel hold requested/i)
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Reactivate Address/i })
    ).toBeInTheDocument();
  });

  it("executes manual_mark_paid on pending_payment customer and reactivate_address on suspended customer", async () => {
    getCustomerMock.mockResolvedValueOnce({
      customer: {
        registrationId: "GLA-ABCD2345",
        fullName: "Aarav Sharma",
        email: "aarav@example.com",
        phone: "+919876543210",
        notes: null,
        registrationStatus: "pending_payment",
        paymentStatus: "unpaid",
        addressStatus: "pending_activation",
        mumbaiAddress: null,
        pricing: {
          currency: "INR",
          baseAmountPaise: 49900,
          gstPercent: 18,
          gstAmountPaise: 8982,
          totalAmountPaise: 58882,
          isPlaceholder: false,
        },
        razorpayOrderId: null,
        razorpayPaymentId: null,
        paymentVerifiedVia: null,
        paidAt: null,
        createdAt: "2026-12-26T17:00:00.000Z",
        updatedAt: "2026-12-26T17:00:00.000Z",
      },
      recentAuditLogs: [],
    });

    updateStatusMock
      .mockResolvedValueOnce({
        customer: {
          registrationId: "GLA-ABCD2345",
          fullName: "Aarav Sharma",
          email: "aarav@example.com",
          phone: "+919876543210",
          notes: null,
          registrationStatus: "paid",
          paymentStatus: "paid",
          addressStatus: "active",
          mumbaiAddress: "Suite GLA-ABCD2345, Hub Plaza",
          pricing: {
            currency: "INR",
            baseAmountPaise: 49900,
            gstPercent: 18,
            gstAmountPaise: 8982,
            totalAmountPaise: 58882,
            isPlaceholder: false,
          },
          razorpayOrderId: null,
          razorpayPaymentId: null,
          paymentVerifiedVia: "manual_admin",
          paidAt: "2026-12-27T01:05:00.000Z",
          createdAt: "2026-12-26T17:00:00.000Z",
          updatedAt: "2026-12-27T01:05:00.000Z",
        },
        auditLog: {
          logId: "log_manual_1",
          adminUid: "admin_uid_1",
          registrationId: "GLA-ABCD2345",
          action: "manual_mark_paid",
          previousState: {
            registrationStatus: "pending_payment",
            paymentStatus: "unpaid",
            addressStatus: "pending_activation",
          },
          nextState: {
            registrationStatus: "paid",
            paymentStatus: "paid",
            addressStatus: "active",
          },
          adminAuditNote: "Verified NEFT UTR 11223344",
          createdAt: "2026-12-27T01:05:00.000Z",
        },
      })
      .mockResolvedValueOnce({
        customer: {
          registrationId: "GLA-ABCD2345",
          fullName: "Aarav Sharma",
          email: "aarav@example.com",
          phone: "+919876543210",
          notes: null,
          registrationStatus: "paid",
          paymentStatus: "paid",
          addressStatus: "suspended",
          mumbaiAddress: null,
          pricing: {
            currency: "INR",
            baseAmountPaise: 49900,
            gstPercent: 18,
            gstAmountPaise: 8982,
            totalAmountPaise: 58882,
            isPlaceholder: false,
          },
          razorpayOrderId: null,
          razorpayPaymentId: null,
          paymentVerifiedVia: "manual_admin",
          paidAt: "2026-12-27T01:05:00.000Z",
          createdAt: "2026-12-26T17:00:00.000Z",
          updatedAt: "2026-12-27T01:06:00.000Z",
        },
        auditLog: {
          logId: "log_suspend_2",
          adminUid: "admin_uid_1",
          registrationId: "GLA-ABCD2345",
          action: "suspend_address",
          previousState: {
            registrationStatus: "paid",
            paymentStatus: "paid",
            addressStatus: "active",
          },
          nextState: {
            registrationStatus: "paid",
            paymentStatus: "paid",
            addressStatus: "suspended",
          },
          adminAuditNote: "Routine hold check",
          createdAt: "2026-12-27T01:06:00.000Z",
        },
      })
      .mockResolvedValueOnce({
        customer: {
          registrationId: "GLA-ABCD2345",
          fullName: "Aarav Sharma",
          email: "aarav@example.com",
          phone: "+919876543210",
          notes: null,
          registrationStatus: "paid",
          paymentStatus: "paid",
          addressStatus: "active",
          mumbaiAddress: "Suite GLA-ABCD2345, Hub Plaza",
          pricing: {
            currency: "INR",
            baseAmountPaise: 49900,
            gstPercent: 18,
            gstAmountPaise: 8982,
            totalAmountPaise: 58882,
            isPlaceholder: false,
          },
          razorpayOrderId: null,
          razorpayPaymentId: null,
          paymentVerifiedVia: "manual_admin",
          paidAt: "2026-12-27T01:05:00.000Z",
          createdAt: "2026-12-26T17:00:00.000Z",
          updatedAt: "2026-12-27T01:07:00.000Z",
        },
        auditLog: {
          logId: "log_reactivate_3",
          adminUid: "admin_uid_1",
          registrationId: "GLA-ABCD2345",
          action: "reactivate_address",
          previousState: {
            registrationStatus: "paid",
            paymentStatus: "paid",
            addressStatus: "suspended",
          },
          nextState: {
            registrationStatus: "paid",
            paymentStatus: "paid",
            addressStatus: "active",
          },
          adminAuditNote: "Cleared hold after customer verification",
          createdAt: "2026-12-27T01:07:00.000Z",
        },
      });

    render(<AdminCustomerDetailClient />);

    const noteInput = await screen.findByLabelText(/Admin Audit Note/i);
    fireEvent.change(noteInput, {
      target: { value: "Verified NEFT UTR 11223344" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: /Mark Paid & Activate Address/i })
    );

    await waitFor(() => {
      expect(updateStatusMock).toHaveBeenCalledWith("admin_tok", {
        registrationId: "GLA-ABCD2345",
        action: "manual_mark_paid",
        adminAuditNote: "Verified NEFT UTR 11223344",
      });
    });

    const suspendBtn = await screen.findByRole("button", {
      name: /Suspend Address/i,
    });
    fireEvent.change(screen.getByLabelText(/Admin Audit Note/i), {
      target: { value: "Routine hold check" },
    });
    fireEvent.click(suspendBtn);

    const reactivateBtn = await screen.findByRole("button", {
      name: /Reactivate Address/i,
    });
    fireEvent.change(screen.getByLabelText(/Admin Audit Note/i), {
      target: { value: "Cleared hold after customer verification" },
    });
    fireEvent.click(reactivateBtn);

    await waitFor(() => {
      expect(updateStatusMock).toHaveBeenLastCalledWith("admin_tok", {
        registrationId: "GLA-ABCD2345",
        action: "reactivate_address",
        adminAuditNote: "Cleared hold after customer verification",
      });
    });
    expect(
      await screen.findByText("Suite GLA-ABCD2345, Hub Plaza")
    ).toBeInTheDocument();
  });
});
