import { describe, expect, it } from "vitest";
import {
  normalizeIndianPhone,
  validateRegistrationInput,
  validateStatusLookupInput,
} from "../src/lib/registrationValidation";

describe("frontend registrationValidation parity", () => {
  it("normalizes Indian mobile inputs consistently with backend", () => {
    expect(normalizeIndianPhone("9876543210")).toBe("+919876543210");
    expect(normalizeIndianPhone("09876543210")).toBe("+919876543210");
    expect(normalizeIndianPhone("+91 98765-43210")).toBe("+919876543210");
    expect(normalizeIndianPhone("1234567890")).toBeNull();
  });

  it("validates registration input and rejects unexpected keys", () => {
    const valid = validateRegistrationInput({
      fullName: "Aarav Sharma",
      email: "AARAV@EXAMPLE.COM",
      phone: "9876543210",
      notes: "",
    });
    expect(valid).toEqual({
      ok: true,
      data: {
        fullName: "Aarav Sharma",
        email: "aarav@example.com",
        phone: "+919876543210",
        notes: null,
      },
    });

    const tampered = validateRegistrationInput({
      fullName: "Aarav Sharma",
      email: "aarav@example.com",
      phone: "9876543210",
      pricing: { totalAmountPaise: 100 },
    });
    expect(tampered.ok).toBe(false);
  });

  it("validates status lookup inputs", () => {
    expect(
      validateStatusLookupInput({
        registrationId: "gla-abcd2345",
        statusToken: "token_value_at_least_16_chars",
      }).ok
    ).toBe(true);

    expect(
      validateStatusLookupInput({
        registrationId: "BAD",
        statusToken: "short",
      }).ok
    ).toBe(false);
  });
});
