import { getFunctionsBaseUrl, type PricingSnapshot } from "./registrationApi";
import type { FieldErrors } from "./registrationValidation";

export type AdminStatusFilter = "all" | "pending_payment" | "paid";

export type AdminRegistrationAction =
  | "suspend_address"
  | "reactivate_address"
  | "manual_mark_paid";

export interface AdminCustomerSummary {
  registrationId: string;
  fullName: string;
  email: string;
  phone: string;
  registrationStatus: string;
  paymentStatus: string;
  addressStatus: string;
  mumbaiAddress: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface AdminCustomerDetail extends AdminCustomerSummary {
  notes: string | null;
  pricing: PricingSnapshot;
  razorpayOrderId: string | null;
  razorpayPaymentId: string | null;
  paymentVerifiedVia: string | null;
  paidAt: string | null;
}

export interface AdminAuditLogEntry {
  logId: string;
  adminUid: string;
  registrationId: string;
  action: AdminRegistrationAction;
  previousState: {
    registrationStatus: string;
    paymentStatus: string;
    addressStatus: string;
  };
  nextState: {
    registrationStatus: string;
    paymentStatus: string;
    addressStatus: string;
  };
  adminAuditNote: string;
  createdAt: string | null;
}

export interface AdminSummaryCounts {
  totalCount: number;
  paidCount: number;
  pendingPaymentCount: number;
  activeAddressCount: number;
}

export interface AdminListCustomersResponse {
  customers: AdminCustomerSummary[];
  nextCursor: string | null;
  hasMore: boolean;
  summary: AdminSummaryCounts;
}

export interface AdminGetCustomerResponse {
  customer: AdminCustomerDetail;
  recentAuditLogs: AdminAuditLogEntry[];
}

export interface AdminUpdateRegistrationStatusResponse {
  customer: AdminCustomerDetail;
  auditLog: AdminAuditLogEntry;
}

export class AdminApiError extends Error {
  readonly status: number;
  readonly fieldErrors: FieldErrors;

  constructor(message: string, status: number, fieldErrors: FieldErrors = {}) {
    super(message);
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

async function postAdminJson<TResponse>(
  endpointName: string,
  idToken: string,
  payload: unknown,
  fetchImpl: typeof fetch = fetch,
  baseUrl?: string
): Promise<TResponse> {
  let rootUrl: string;
  try {
    rootUrl = getFunctionsBaseUrl(baseUrl);
  } catch (err) {
    throw new AdminApiError(
      err instanceof Error ? err.message : "Functions base URL is missing.",
      500
    );
  }

  let response: Response;
  try {
    response = await fetchImpl(`${rootUrl}/${endpointName}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify(payload),
    });
  } catch {
    throw new AdminApiError(
      "Unable to reach admin service. Check your connection and try again.",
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
        : "Admin request failed.";
    throw new AdminApiError(
      message,
      response.status,
      errorObj.fieldErrors ?? {}
    );
  }

  return data as TResponse;
}

export async function adminListCustomersRequest(
  idToken: string,
  input: {
    limit?: number;
    cursor?: string | null;
    statusFilter?: AdminStatusFilter;
  },
  fetchImpl: typeof fetch = fetch,
  baseUrl?: string
): Promise<AdminListCustomersResponse> {
  const data = await postAdminJson<unknown>(
    "adminListCustomers",
    idToken,
    input,
    fetchImpl,
    baseUrl
  );

  if (
    !data ||
    typeof data !== "object" ||
    !Array.isArray((data as Record<string, unknown>).customers) ||
    typeof (data as Record<string, unknown>).hasMore !== "boolean" ||
    !(
      (data as Record<string, unknown>).summary &&
      typeof (data as Record<string, unknown>).summary === "object"
    )
  ) {
    throw new AdminApiError(
      "Unexpected response from admin customer list service.",
      502
    );
  }

  return data as AdminListCustomersResponse;
}

export async function adminGetCustomerRequest(
  idToken: string,
  registrationId: string,
  fetchImpl: typeof fetch = fetch,
  baseUrl?: string
): Promise<AdminGetCustomerResponse> {
  const data = await postAdminJson<unknown>(
    "adminGetCustomer",
    idToken,
    { registrationId },
    fetchImpl,
    baseUrl
  );

  if (
    !data ||
    typeof data !== "object" ||
    !(
      (data as Record<string, unknown>).customer &&
      typeof (data as Record<string, unknown>).customer === "object"
    ) ||
    !Array.isArray((data as Record<string, unknown>).recentAuditLogs)
  ) {
    throw new AdminApiError(
      "Unexpected response from admin customer detail service.",
      502
    );
  }

  return data as AdminGetCustomerResponse;
}

export async function adminUpdateRegistrationStatusRequest(
  idToken: string,
  input: {
    registrationId: string;
    action: AdminRegistrationAction;
    adminAuditNote: string;
  },
  fetchImpl: typeof fetch = fetch,
  baseUrl?: string
): Promise<AdminUpdateRegistrationStatusResponse> {
  const data = await postAdminJson<unknown>(
    "adminUpdateRegistrationStatus",
    idToken,
    input,
    fetchImpl,
    baseUrl
  );

  if (
    !data ||
    typeof data !== "object" ||
    !(
      (data as Record<string, unknown>).customer &&
      typeof (data as Record<string, unknown>).customer === "object"
    ) ||
    !(
      (data as Record<string, unknown>).auditLog &&
      typeof (data as Record<string, unknown>).auditLog === "object"
    )
  ) {
    throw new AdminApiError(
      "Unexpected response from admin status update service.",
      502
    );
  }

  return data as AdminUpdateRegistrationStatusResponse;
}
