import { describe, expect, it } from "vitest";
import {
  normalizeIndianPhone,
  validateRegistrationInput,
  validateStatusLookupInput,
  validateVerifyPaymentInput,
} from "../src/registrationValidation";

describe("normalizeIndianPhone", () => {
  it("normalizes valid Indian mobile variants to +91XXXXXXXXXX", () => {
    expect(normalizeIndianPhone("9876543210")).toBe("+919876543210");
    expect(normalizeIndianPhone("09876543210")).toBe("+919876543210");
    expect(normalizeIndianPhone("919876543210")).toBe("+919876543210");
    expect(normalizeIndianPhone(" +91 98765-43210 ")).toBe("+919876543210");
  });

  it("rejects non-Indian or invalid mobile numbers", () => {
    expect(normalizeIndianPhone("5876543210")).toBeNull();
    expect(normalizeIndianPhone("98765")).toBeNull();
    expect(normalizeIndianPhone("+14155550100")).toBeNull();
  });
});

describe("validateRegistrationInput", () => {
  it("normalizes valid minimal registration input", () => {
    const result = validateRegistrationInput({
      fullName: "  Aarav Sharma  ",
      email: "  AARAV@Example.COM ",
      phone: "98765 43210",
      notes: "   ",
    });

    expect(result).toEqual({
      ok: true,
      data: {
        fullName: "Aarav Sharma",
        email: "aarav@example.com",
        phone: "+919876543210",
        notes: null,
      },
    });
  });

  it("preserves optional trimmed notes within bounds", () => {
    const result = validateRegistrationInput({
      fullName: "Priya Nair",
      email: "priya@example.in",
      phone: "+919812345678",
      notes: "  Prefer weekend pickup  ",
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.notes).toBe("Prefer weekend pickup");
    }
  });

  it("rejects invalid fields with structured fieldErrors", () => {
    const result = validateRegistrationInput({
      fullName: "A",
      email: "not-an-email",
      phone: "12345",
      notes: "x".repeat(501),
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.fieldErrors.fullName).toBeDefined();
      expect(result.fieldErrors.email).toBeDefined();
      expect(result.fieldErrors.phone).toBeDefined();
      expect(result.fieldErrors.notes).toBeDefined();
    }
  });

  it("rejects unexpected fields to prevent status or pricing tampering", () => {
    const result = validateRegistrationInput({
      fullName: "Aarav Sharma",
      email: "aarav@example.com",
      phone: "9876543210",
      paymentStatus: "paid",
    });

    expect(result).toEqual({
      ok: false,
      error: 'Unexpected field "paymentStatus" in request.',
      fieldErrors: {},
    });
  });
});

describe("validateStatusLookupInput", () => {
  it("normalizes registrationId to uppercase and trims token", () => {
    const result = validateStatusLookupInput({
      registrationId: " gla-abcd2345 ",
      statusToken: "  valid_token_with_enough_length_12345  ",
    });

    expect(result).toEqual({
      ok: true,
      data: {
        registrationId: "GLA-ABCD2345",
        statusToken: "valid_token_with_enough_length_12345",
      },
    });
  });

  it("rejects malformed registration IDs, short tokens, and extra fields", () => {
    const malformed = validateStatusLookupInput({
      registrationId: "BAD-123",
      statusToken: "short",
    });
    expect(malformed.ok).toBe(false);

    const extraField = validateStatusLookupInput({
      registrationId: "GLA-ABCD2345",
      statusToken: "valid_token_with_enough_length_12345",
      admin: true,
    });
    expect(extraField.ok).toBe(false);
  });
});

describe("validateVerifyPaymentInput", () => {
  const validSig = "a".repeat(64);

  it("validates and normalizes a valid checkout verification payload", () => {
    const result = validateVerifyPaymentInput({
      registrationId: " gla-abcd2345 ",
      statusToken: "valid_token_with_enough_length_12345",
      razorpay_order_id: "order_12345678",
      razorpay_payment_id: "pay_12345678",
      razorpay_signature: validSig.toUpperCase(),
    });

    expect(result).toEqual({
      ok: true,
      data: {
        registrationId: "GLA-ABCD2345",
        statusToken: "valid_token_with_enough_length_12345",
        razorpay_order_id: "order_12345678",
        razorpay_payment_id: "pay_12345678",
        razorpay_signature: validSig,
      },
    });
  });

  it("rejects extra fields and malformed signature/IDs", () => {
    expect(
      validateVerifyPaymentInput({
        registrationId: "GLA-ABCD2345",
        statusToken: "valid_token_with_enough_length_12345",
        razorpay_order_id: "order_12345678",
        razorpay_payment_id: "pay_12345678",
        razorpay_signature: validSig,
        paymentStatus: "paid",
      }).ok
    ).toBe(false);

    expect(
      validateVerifyPaymentInput({
        registrationId: "GLA-ABCD2345",
        statusToken: "valid_token_with_enough_length_12345",
        razorpay_order_id: "bad",
        razorpay_payment_id: "pay_12345678",
        razorpay_signature: "not-hex",
      }).ok
    ).toBe(false);
  });
});
