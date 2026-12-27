// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AdminLoginClient } from "@/components/admin/AdminLoginClient";

const pushMock = vi.fn();
const signInMock = vi.fn();
const signOutMock = vi.fn();
const getAuthMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock }),
}));

vi.mock("@/lib/firebase", () => ({
  getFirebaseAuth: () => getAuthMock(),
}));

vi.mock("firebase/auth", () => ({
  signInWithEmailAndPassword: (...args: unknown[]) => signInMock(...args),
  signOut: (...args: unknown[]) => signOutMock(...args),
}));

describe("AdminLoginClient", () => {
  beforeEach(() => {
    pushMock.mockReset();
    signInMock.mockReset();
    signOutMock.mockReset();
    getAuthMock.mockReset();
    getAuthMock.mockReturnValue({ app: "mock-auth" });
  });

  it("validates email/password before calling Firebase Auth", async () => {
    render(<AdminLoginClient />);

    fireEvent.click(
      screen.getByRole("button", { name: /Sign In to Admin Dashboard/i })
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /Enter a valid admin email address/i
    );
    expect(signInMock).not.toHaveBeenCalled();
  });

  it("signs out and rejects non-admin accounts lacking admin: true claim", async () => {
    signInMock.mockResolvedValueOnce({
      user: {
        getIdTokenResult: async () => ({
          token: "user_tok",
          claims: { admin: false },
        }),
      },
    });
    signOutMock.mockResolvedValueOnce(undefined);

    render(<AdminLoginClient />);

    fireEvent.change(screen.getByLabelText(/Admin Email/i), {
      target: { value: "customer@example.com" },
    });
    fireEvent.change(screen.getByLabelText(/Password/i), {
      target: { value: "StrongPassword123!" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: /Sign In to Admin Dashboard/i })
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /does not have admin permissions/i
    );
    expect(signOutMock).toHaveBeenCalledTimes(1);
    expect(pushMock).not.toHaveBeenCalled();
  });

  it("redirects to /admin when account has admin: true claim", async () => {
    signInMock.mockResolvedValueOnce({
      user: {
        getIdTokenResult: async () => ({
          token: "admin_tok",
          claims: { admin: true },
        }),
      },
    });

    render(<AdminLoginClient />);

    fireEvent.change(screen.getByLabelText(/Admin Email/i), {
      target: { value: "admin@example.com" },
    });
    fireEvent.change(screen.getByLabelText(/Password/i), {
      target: { value: "StrongPassword123!" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: /Sign In to Admin Dashboard/i })
    );

    await waitFor(() => {
      expect(pushMock).toHaveBeenCalledWith("/admin");
    });
  });
});
