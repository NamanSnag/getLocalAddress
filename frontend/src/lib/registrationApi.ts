import type {
  FieldErrors,
  RegistrationInput,
  StatusLookupInput,
} from "./registrationValidation";

export interface PricingSnapshot {
  currency: "INR";
  baseAmountPaise: number;
  gstPercent: number;
  gstAmountPaise: number;
  totalAmountPaise: number;
  isPlaceholder: boolean;
}

export interface SanitizedRegistrationStatus {
  registrationId: string;
  displayName: string;
  maskedEmail: string;
  maskedPhone: string;
  registrationStatus: string;
  paymentStatus: string;
  addressStatus: string;
  pricing: PricingSnapshot;
  mumbaiAddress: string | null;
  paidAt?: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface CreateRegistrationResponse {
  registrationId: string;
  statusToken: string;
  registration: SanitizedRegistrationStatus;
}

export interface GetRegistrationStatusResponse {
  registration: SanitizedRegistrationStatus;
}

export interface CreateRazorpayOrderResponse {
  keyId: string;
  orderId: string;
  amountPaise: number;
  currency: "INR";
  registrationId: string;
}

export interface VerifyRazorpayPaymentInput {
  registrationId: string;
  statusToken: string;
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

export interface VerifyRazorpayPaymentResponse {
  registration: SanitizedRegistrationStatus;
}

export class RegistrationApiError extends Error {
  readonly status: number;
  readonly fieldErrors: FieldErrors;

  constructor(message: string, status: number, fieldErrors: FieldErrors = {}) {
    super(message);
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

export function getFunctionsBaseUrl(
  baseUrlEnv: string | undefined = process.env.NEXT_PUBLIC_FUNCTIONS_BASE_URL
): string {
  const trimmed = baseUrlEnv?.trim();
  if (!trimmed) {
    throw new RegistrationApiError(
      "Functions base URL is not configured (NEXT_PUBLIC_FUNCTIONS_BASE_URL).",
      500
    );
  }
  return trimmed.replace(/\/+$/, "");
}

async function postJson<TResponse>(
  endpointName: string,
  payload: unknown,
  fetchImpl: typeof fetch = fetch,
  baseUrl?: string
): Promise<TResponse> {
  const rootUrl = getFunctionsBaseUrl(baseUrl);

  let response: Response;
  try {
    response = await fetchImpl(`${rootUrl}/${endpointName}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });
  } catch {
    throw new RegistrationApiError(
      "Unable to reach registration service. Please check your connection and try again.",
      0
    );
  }

  let data: unknown = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    const errorObj =
      data && typeof data === "object"
        ? (data as { error?: unknown; fieldErrors?: FieldErrors })
        : {};
    const message =
      typeof errorObj.error === "string"
        ? errorObj.error
        : "Registration request failed.";
    throw new RegistrationApiError(
      message,
      response.status,
      errorObj.fieldErrors ?? {}
    );
  }

  return data as TResponse;
}

function isSanitizedStatus(value: unknown): value is SanitizedRegistrationStatus {
  if (!value || typeof value !== "object") {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.registrationId === "string" &&
    typeof candidate.registrationStatus === "string" &&
    typeof candidate.paymentStatus === "string" &&
    typeof candidate.addressStatus === "string" &&
    Boolean(candidate.pricing && typeof candidate.pricing === "object")
  );
}

export async function createRegistrationRequest(
  input: RegistrationInput,
  fetchImpl: typeof fetch = fetch,
  baseUrl?: string
): Promise<CreateRegistrationResponse> {
  const data = await postJson<unknown>(
    "createRegistration",
    input,
    fetchImpl,
    baseUrl
  );
  if (
    !data ||
    typeof data !== "object" ||
    typeof (data as Record<string, unknown>).registrationId !== "string" ||
    typeof (data as Record<string, unknown>).statusToken !== "string" ||
    !isSanitizedStatus((data as Record<string, unknown>).registration)
  ) {
    throw new RegistrationApiError(
      "Unexpected response from registration service.",
      502
    );
  }
  return data as CreateRegistrationResponse;
}

export async function getRegistrationStatusRequest(
  input: StatusLookupInput,
  fetchImpl: typeof fetch = fetch,
  baseUrl?: string
): Promise<GetRegistrationStatusResponse> {
  const data = await postJson<unknown>(
    "getRegistrationStatus",
    input,
    fetchImpl,
    baseUrl
  );
  if (
    !data ||
    typeof data !== "object" ||
    !isSanitizedStatus((data as Record<string, unknown>).registration)
  ) {
    throw new RegistrationApiError(
      "Unexpected response from registration status service.",
      502
    );
  }
  return data as GetRegistrationStatusResponse;
}

export async function createRazorpayOrderRequest(
  input: StatusLookupInput,
  fetchImpl: typeof fetch = fetch,
  baseUrl?: string
): Promise<CreateRazorpayOrderResponse> {
  const data = await postJson<unknown>(
    "createRazorpayOrder",
    input,
    fetchImpl,
    baseUrl
  );
  if (
    !data ||
    typeof data !== "object" ||
    typeof (data as Record<string, unknown>).keyId !== "string" ||
    typeof (data as Record<string, unknown>).orderId !== "string" ||
    typeof (data as Record<string, unknown>).amountPaise !== "number" ||
    typeof (data as Record<string, unknown>).currency !== "string" ||
    typeof (data as Record<string, unknown>).registrationId !== "string"
  ) {
    throw new RegistrationApiError(
      "Unexpected response from payment order service.",
      502
    );
  }
  return data as CreateRazorpayOrderResponse;
}

export async function verifyRazorpayPaymentRequest(
  input: VerifyRazorpayPaymentInput,
  fetchImpl: typeof fetch = fetch,
  baseUrl?: string
): Promise<VerifyRazorpayPaymentResponse> {
  const data = await postJson<unknown>(
    "verifyRazorpayPayment",
    input,
    fetchImpl,
    baseUrl
  );
  if (
    !data ||
    typeof data !== "object" ||
    !isSanitizedStatus((data as Record<string, unknown>).registration)
  ) {
    throw new RegistrationApiError(
      "Unexpected response from payment verification service.",
      502
    );
  }
  return data as VerifyRazorpayPaymentResponse;
}

const TOKEN_STORAGE_PREFIX = "gla_status_token:";

export function saveStatusTokenForSession(
  registrationId: string,
  statusToken: string
): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    window.sessionStorage.setItem(
      `${TOKEN_STORAGE_PREFIX}${registrationId.toUpperCase()}`,
      statusToken
    );
  } catch {
    // Ignore storage quota/privacy mode errors cleanly.
  }
}

export function readStatusTokenFromSession(
  registrationId: string
): string | null {
  if (typeof window === "undefined") {
    return null;
  }
  try {
    return window.sessionStorage.getItem(
      `${TOKEN_STORAGE_PREFIX}${registrationId.toUpperCase()}`
    );
  } catch {
    return null;
  }
}
