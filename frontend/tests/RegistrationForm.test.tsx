// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { RegistrationForm } from "@/components/RegistrationForm";
import { RegistrationApiError } from "@/lib/registrationApi";

const pushMock = vi.fn();
const createRegistrationMock = vi.fn();
const saveTokenMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: pushMock,
  }),
}));

vi.mock("@/lib/registrationApi", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/lib/registrationApi")>();
  return {
    ...actual,
    createRegistrationRequest: (...args: unknown[]) =>
      createRegistrationMock(...args),
    saveStatusTokenForSession: (...args: unknown[]) => saveTokenMock(...args),
  };
});

describe("RegistrationForm", () => {
  beforeEach(() => {
    pushMock.mockReset();
    createRegistrationMock.mockReset();
    saveTokenMock.mockReset();
  });

  it("validates on blur after edit and focuses first invalid field on submit", async () => {
    render(<RegistrationForm />);

    const nameInput = screen.getByLabelText(/Full Name/i);
    const emailInput = screen.getByLabelText(/Email Address/i);
    const phoneInput = screen.getByLabelText(/Mobile \/ WhatsApp Number/i);

    expect(nameInput).toHaveAttribute("aria-invalid", "false");

    // Blur without editing does not scold prematurely
    fireEvent.blur(nameInput);
    expect(screen.queryByText(/Error:/i)).not.toBeInTheDocument();

    // Edit with invalid email and blur triggers field error
    fireEvent.change(emailInput, { target: { value: "bad-email" } });
    fireEvent.blur(emailInput);
    expect(emailInput).toHaveAttribute("aria-invalid", "true");
    expect(
      screen.getByText(/Error: Enter a valid email address\./i)
    ).toBeInTheDocument();

    // Submitting with invalid fields shows alert and moves focus to first invalid field (Full Name)
    fireEvent.click(
      screen.getByRole("button", { name: /Continue to Payment/i })
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /Please fix the highlighted registration fields/i
    );
    expect(document.activeElement).toBe(nameInput);
    expect(phoneInput).toHaveAttribute("aria-invalid", "true");
    expect(createRegistrationMock).not.toHaveBeenCalled();
  });

  it("maps server 400 fieldErrors back to inputs and focuses first errored field", async () => {
    createRegistrationMock.mockRejectedValueOnce(
      new RegistrationApiError("Please check your phone number.", 400, {
        phone: "Enter a valid 10-digit Indian mobile number (+91).",
      })
    );

    render(<RegistrationForm />);

    fireEvent.change(screen.getByLabelText(/Full Name/i), {
      target: { value: "Aarav Sharma" },
    });
    fireEvent.change(screen.getByLabelText(/Email Address/i), {
      target: { value: "aarav@example.com" },
    });
    fireEvent.change(screen.getByLabelText(/Mobile \/ WhatsApp Number/i), {
      target: { value: "9876543210" },
    });

    fireEvent.click(
      screen.getByRole("button", { name: /Continue to Payment/i })
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /Please check your phone number\./i
    );
    const phoneInput = screen.getByLabelText(/Mobile \/ WhatsApp Number/i);
    expect(phoneInput).toHaveAttribute("aria-invalid", "true");
    expect(document.activeElement).toBe(phoneInput);
  });

  it("submits normalized input, saves session token, and redirects to /status/[id]", async () => {
    createRegistrationMock.mockResolvedValueOnce({
      registrationId: "GLA-ABCD2345",
      statusToken: "status_token_secret_1234567890",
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
          baseAmountPaise: 49900,
          gstPercent: 18,
          gstAmountPaise: 8982,
          totalAmountPaise: 58882,
          isPlaceholder: false,
        },
        mumbaiAddress: null,
        createdAt: "2026-12-26T17:00:00.000Z",
        updatedAt: "2026-12-26T17:00:00.000Z",
      },
    });

    render(<RegistrationForm />);

    fireEvent.change(screen.getByLabelText(/Full Name/i), {
      target: { value: "  Aarav Sharma " },
    });
    fireEvent.change(screen.getByLabelText(/Email Address/i), {
      target: { value: "AARAV@EXAMPLE.COM" },
    });
    fireEvent.change(screen.getByLabelText(/Mobile \/ WhatsApp Number/i), {
      target: { value: "98765 43210" },
    });
    fireEvent.change(screen.getByLabelText(/Delivery \/ Parcel Notes/i), {
      target: { value: "Call on arrival" },
    });

    fireEvent.click(
      screen.getByRole("button", { name: /Continue to Payment/i })
    );

    await waitFor(() => {
      expect(createRegistrationMock).toHaveBeenCalledWith({
        fullName: "Aarav Sharma",
        email: "aarav@example.com",
        phone: "+919876543210",
        notes: "Call on arrival",
      });
    });

    expect(saveTokenMock).toHaveBeenCalledWith(
      "GLA-ABCD2345",
      "status_token_secret_1234567890"
    );
    expect(pushMock).toHaveBeenCalledWith("/status/GLA-ABCD2345");
  });
});
