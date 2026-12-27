import type {
  FieldErrors,
  RegistrationInput,
  StatusLookupInput,
  VerifyPaymentInput,
} from "./registrationTypes";

const ALLOWED_REGISTRATION_KEYS = new Set([
  "fullName",
  "email",
  "phone",
  "notes",
]);

const ALLOWED_STATUS_LOOKUP_KEYS = new Set(["registrationId", "statusToken"]);

const ALLOWED_VERIFY_PAYMENT_KEYS = new Set([
  "registrationId",
  "statusToken",
  "razorpay_order_id",
  "razorpay_payment_id",
  "razorpay_signature",
]);

export const REGISTRATION_ID_REGEX =
  /^GLA-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{8}$/;

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const RAZORPAY_ID_REGEX = /^[A-Za-z0-9_]{6,64}$/;
const HEX_SHA256_REGEX = /^[a-f0-9]{64}$/i;

export type ValidationResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string; fieldErrors: FieldErrors };

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/**
 * Normalizes common Indian mobile inputs (10-digit, 0XXXXXXXXXX, 91XXXXXXXXXX, +91XXXXXXXXXX)
 * into E.164 +91XXXXXXXXXX, returning null for invalid formats.
 */
export function normalizeIndianPhone(raw: string): string | null {
  const compact = raw.trim().replace(/[\s()-]+/g, "");
  const withoutPlus = compact.startsWith("+") ? compact.slice(1) : compact;

  if (/^[6-9]\d{9}$/.test(withoutPlus)) {
    return `+91${withoutPlus}`;
  }
  if (/^91[6-9]\d{9}$/.test(withoutPlus)) {
    return `+${withoutPlus}`;
  }
  if (/^0[6-9]\d{9}$/.test(withoutPlus)) {
    return `+91${withoutPlus.slice(1)}`;
  }

  return null;
}

export function validateRegistrationInput(
  payload: unknown
): ValidationResult<RegistrationInput> {
  if (!isPlainObject(payload)) {
    return {
      ok: false,
      error: "Request body must be a JSON object.",
      fieldErrors: {},
    };
  }

  for (const key of Object.keys(payload)) {
    if (!ALLOWED_REGISTRATION_KEYS.has(key)) {
      return {
        ok: false,
        error: `Unexpected field "${key}" in request.`,
        fieldErrors: {},
      };
    }
  }

  const fieldErrors: FieldErrors = {};

  const fullNameRaw =
    typeof payload.fullName === "string" ? payload.fullName.trim() : "";
  if (fullNameRaw.length < 2 || fullNameRaw.length > 100) {
    fieldErrors.fullName = "Full name must be between 2 and 100 characters.";
  }

  const emailRaw =
    typeof payload.email === "string" ? payload.email.trim().toLowerCase() : "";
  if (!emailRaw || emailRaw.length > 254 || !EMAIL_REGEX.test(emailRaw)) {
    fieldErrors.email = "Enter a valid email address.";
  }

  const phoneRaw = typeof payload.phone === "string" ? payload.phone : "";
  const normalizedPhone = normalizeIndianPhone(phoneRaw);
  if (!normalizedPhone) {
    fieldErrors.phone =
      "Enter a valid 10-digit Indian mobile number (+91).";
  }

  let normalizedNotes: string | null = null;
  if (payload.notes !== undefined && payload.notes !== null) {
    if (typeof payload.notes !== "string") {
      fieldErrors.notes = "Notes must be text.";
    } else {
      const trimmedNotes = payload.notes.trim();
      if (trimmedNotes.length > 500) {
        fieldErrors.notes = "Notes must be 500 characters or fewer.";
      } else {
        normalizedNotes = trimmedNotes.length > 0 ? trimmedNotes : null;
      }
    }
  }

  if (Object.keys(fieldErrors).length > 0 || !normalizedPhone) {
    return {
      ok: false,
      error: "Please fix the highlighted registration fields.",
      fieldErrors,
    };
  }

  return {
    ok: true,
    data: {
      fullName: fullNameRaw,
      email: emailRaw,
      phone: normalizedPhone,
      notes: normalizedNotes,
    },
  };
}

export function validateStatusLookupInput(
  payload: unknown
): ValidationResult<StatusLookupInput> {
  if (!isPlainObject(payload)) {
    return {
      ok: false,
      error: "Request body must be a JSON object.",
      fieldErrors: {},
    };
  }

  for (const key of Object.keys(payload)) {
    if (!ALLOWED_STATUS_LOOKUP_KEYS.has(key)) {
      return {
        ok: false,
        error: `Unexpected field "${key}" in request.`,
        fieldErrors: {},
      };
    }
  }

  const fieldErrors: FieldErrors = {};

  const registrationId =
    typeof payload.registrationId === "string"
      ? payload.registrationId.trim().toUpperCase()
      : "";
  if (!REGISTRATION_ID_REGEX.test(registrationId)) {
    fieldErrors.registrationId =
      "Enter a valid Registration ID (e.g. GLA-ABCD2345).";
  }

  const statusToken =
    typeof payload.statusToken === "string" ? payload.statusToken.trim() : "";
  if (statusToken.length < 16 || statusToken.length > 256) {
    fieldErrors.statusToken = "Enter a valid status access token.";
  }

  if (Object.keys(fieldErrors).length > 0) {
    return {
      ok: false,
      error: "Invalid registration lookup credentials.",
      fieldErrors,
    };
  }

  return {
    ok: true,
    data: {
      registrationId,
      statusToken,
    },
  };
}

export function validateVerifyPaymentInput(
  payload: unknown
): ValidationResult<VerifyPaymentInput> {
  if (!isPlainObject(payload)) {
    return {
      ok: false,
      error: "Request body must be a JSON object.",
      fieldErrors: {},
    };
  }

  for (const key of Object.keys(payload)) {
    if (!ALLOWED_VERIFY_PAYMENT_KEYS.has(key)) {
      return {
        ok: false,
        error: `Unexpected field "${key}" in request.`,
        fieldErrors: {},
      };
    }
  }

  const fieldErrors: FieldErrors = {};

  const registrationId =
    typeof payload.registrationId === "string"
      ? payload.registrationId.trim().toUpperCase()
      : "";
  if (!REGISTRATION_ID_REGEX.test(registrationId)) {
    fieldErrors.registrationId =
      "Enter a valid Registration ID (e.g. GLA-ABCD2345).";
  }

  const statusToken =
    typeof payload.statusToken === "string" ? payload.statusToken.trim() : "";
  if (statusToken.length < 16 || statusToken.length > 256) {
    fieldErrors.statusToken = "Enter a valid status access token.";
  }

  const razorpayOrderId =
    typeof payload.razorpay_order_id === "string"
      ? payload.razorpay_order_id.trim()
      : "";
  if (!RAZORPAY_ID_REGEX.test(razorpayOrderId)) {
    fieldErrors.razorpay_order_id = "Invalid Razorpay order ID.";
  }

  const razorpayPaymentId =
    typeof payload.razorpay_payment_id === "string"
      ? payload.razorpay_payment_id.trim()
      : "";
  if (!RAZORPAY_ID_REGEX.test(razorpayPaymentId)) {
    fieldErrors.razorpay_payment_id = "Invalid Razorpay payment ID.";
  }

  const razorpaySignature =
    typeof payload.razorpay_signature === "string"
      ? payload.razorpay_signature.trim()
      : "";
  if (!HEX_SHA256_REGEX.test(razorpaySignature)) {
    fieldErrors.razorpay_signature = "Invalid Razorpay signature.";
  }

  if (Object.keys(fieldErrors).length > 0) {
    return {
      ok: false,
      error: "Invalid payment verification payload.",
      fieldErrors,
    };
  }

  return {
    ok: true,
    data: {
      registrationId,
      statusToken,
      razorpay_order_id: razorpayOrderId,
      razorpay_payment_id: razorpayPaymentId,
      razorpay_signature: razorpaySignature.toLowerCase(),
    },
  };
}
