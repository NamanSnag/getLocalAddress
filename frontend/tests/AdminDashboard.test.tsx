// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AdminDashboardClient } from "@/components/admin/AdminDashboardClient";

const replaceMock = vi.fn();
const pushMock = vi.fn();
const onAuthStateChangedMock = vi.fn();
const signOutMock = vi.fn();
const listCustomersMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: replaceMock, push: pushMock }),
}));

vi.mock("@/lib/firebase", () => ({
  getFirebaseAuth: () => ({ app: "mock-auth" }),
}));

vi.mock("firebase/auth", () => ({
  onAuthStateChanged: (
    _auth: unknown,
    callback: (user: unknown) => void | Promise<void>
  ) => onAuthStateChangedMock(callback),
  signOut: (...args: unknown[]) => signOutMock(...args),
}));

vi.mock("@/lib/adminApi", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/adminApi")>();
  return {
    ...actual,
    adminListCustomersRequest: (...args: unknown[]) =>
      listCustomersMock(...args),
  };
});

describe("AdminDashboardClient", () => {
  beforeEach(() => {
    replaceMock.mockReset();
    pushMock.mockReset();
    onAuthStateChangedMock.mockReset();
    signOutMock.mockReset();
    listCustomersMock.mockReset();
  });

  it("redirects unauthenticated users to /admin/login and blocks non-admin users", async () => {
    onAuthStateChangedMock.mockImplementationOnce(
      (cb: (user: unknown) => void) => {
        cb(null);
        return () => undefined;
      }
    );

    const { unmount } = render(<AdminDashboardClient />);
    await waitFor(() => {
      expect(replaceMock).toHaveBeenCalledWith("/admin/login");
    });
    unmount();

    onAuthStateChangedMock.mockImplementationOnce(
      (cb: (user: unknown) => Promise<void>) => {
        void cb({
          email: "user@example.com",
          getIdTokenResult: async () => ({
            token: "u_tok",
            claims: { admin: false },
          }),
        });
        return () => undefined;
      }
    );

    render(<AdminDashboardClient />);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /Admin privileges are required/i
    );
    expect(signOutMock).toHaveBeenCalledTimes(1);
    expect(listCustomersMock).not.toHaveBeenCalled();
  });

  it("renders summary cards, paginated table, status filter, and quick ID jump for admins", async () => {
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

    listCustomersMock
      .mockResolvedValueOnce({
        customers: [
          {
            registrationId: "GLA-ABCD2345",
            fullName: "Aarav Sharma",
            email: "aarav@example.com",
            phone: "+919876543210",
            registrationStatus: "paid",
            paymentStatus: "paid",
            addressStatus: "active",
            mumbaiAddress: "Suite GLA-ABCD2345, Hub",
            createdAt: "2026-12-26T17:00:00.000Z",
            updatedAt: "2026-12-26T18:00:00.000Z",
          },
        ],
        nextCursor: "GLA-ABCD2345",
        hasMore: true,
        summary: {
          totalCount: 12,
          paidCount: 7,
          pendingPaymentCount: 5,
          activeAddressCount: 6,
        },
      })
      .mockResolvedValueOnce({
        customers: [
          {
            registrationId: "GLA-EFGH6789",
            fullName: "Meera Nair",
            email: "meera@example.com",
            phone: "+919876543211",
            registrationStatus: "paid",
            paymentStatus: "paid",
            addressStatus: "active",
            mumbaiAddress: "Suite GLA-EFGH6789, Hub",
            createdAt: "2026-12-26T16:00:00.000Z",
            updatedAt: "2026-12-26T16:30:00.000Z",
          },
        ],
        nextCursor: null,
        hasMore: false,
        summary: {
          totalCount: 12,
          paidCount: 7,
          pendingPaymentCount: 5,
          activeAddressCount: 6,
        },
      })
      .mockResolvedValue({
        customers: [],
        nextCursor: null,
        hasMore: false,
        summary: {
          totalCount: 12,
          paidCount: 7,
          pendingPaymentCount: 5,
          activeAddressCount: 6,
        },
      });

    render(<AdminDashboardClient />);

    expect(await screen.findByText("GLA-ABCD2345")).toBeInTheDocument();
    expect(screen.getByText("12")).toBeInTheDocument();
    expect(screen.getByText("Aarav Sharma")).toBeInTheDocument();

    // Pagination Next -> Page 2 -> Previous -> Page 1
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    await waitFor(() => {
      expect(listCustomersMock).toHaveBeenLastCalledWith("admin_tok", {
        limit: 25,
        cursor: "GLA-ABCD2345",
        statusFilter: "all",
      });
    });
    expect(await screen.findByText("Page 2")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Previous" }));
    await waitFor(() => {
      expect(listCustomersMock).toHaveBeenLastCalledWith("admin_tok", {
        limit: 25,
        cursor: null,
        statusFilter: "all",
      });
    });
    expect(await screen.findByText("Page 1")).toBeInTheDocument();

    // Page size change resets cursor and requests new limit
    fireEvent.change(screen.getByLabelText(/Page Size/i), {
      target: { value: "10" },
    });
    await waitFor(() => {
      expect(listCustomersMock).toHaveBeenLastCalledWith("admin_tok", {
        limit: 10,
        cursor: null,
        statusFilter: "all",
      });
    });

    // Filter change triggers new API request
    fireEvent.change(screen.getByLabelText(/Status Filter/i), {
      target: { value: "paid" },
    });
    await waitFor(() => {
      expect(listCustomersMock).toHaveBeenLastCalledWith("admin_tok", {
        limit: 10,
        cursor: null,
        statusFilter: "paid",
      });
    });

    // Quick jump validates and navigates
    fireEvent.change(screen.getByLabelText(/Open by Registration ID/i), {
      target: { value: "gla-zzzz9999" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Open" }));
    expect(pushMock).toHaveBeenCalledWith("/admin/customers/GLA-ZZZZ9999");
  });
});
