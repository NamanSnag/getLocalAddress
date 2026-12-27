import type {
  AdminGetCustomerInput,
  AdminListCustomersInput,
  AdminRegistrationAction,
  AdminStatusFilter,
  AdminUpdateRegistrationStatusInput,
} from "./adminTypes";
import {
  isPlainObject,
  REGISTRATION_ID_REGEX,
  type ValidationResult,
} from "./registrationValidation";

const ALLOWED_LIST_KEYS = new Set(["limit", "cursor", "statusFilter"]);
const ALLOWED_GET_KEYS = new Set(["registrationId"]);
const ALLOWED_UPDATE_KEYS = new Set([
  "registrationId",
  "action",
  "adminAuditNote",
]);

const VALID_STATUS_FILTERS = new Set<AdminStatusFilter>([
  "all",
  "pending_payment",
  "paid",
]);

const VALID_ADMIN_ACTIONS = new Set<AdminRegistrationAction>([
  "suspend_address",
  "reactivate_address",
  "manual_mark_paid",
]);

const DEFAULT_LIST_LIMIT = 25;
const MAX_LIST_LIMIT = 100;

export function validateAdminListCustomersInput(
  payload: unknown
): ValidationResult<AdminListCustomersInput> {
  if (!isPlainObject(payload)) {
    return {
      ok: false,
      error: "Request body must be a JSON object.",
      fieldErrors: {},
    };
  }

  for (const key of Object.keys(payload)) {
    if (!ALLOWED_LIST_KEYS.has(key)) {
      return {
        ok: false,
        error: `Unexpected field "${key}" in request.`,
        fieldErrors: {},
      };
    }
  }

  let limit = DEFAULT_LIST_LIMIT;
  if (payload.limit !== undefined && payload.limit !== null) {
    if (typeof payload.limit !== "number" || !Number.isFinite(payload.limit)) {
      return {
        ok: false,
        error: "limit must be a valid number.",
        fieldErrors: {},
      };
    }
    limit = Math.min(MAX_LIST_LIMIT, Math.max(1, Math.trunc(payload.limit)));
  }

  let cursor: string | null = null;
  if (payload.cursor !== undefined && payload.cursor !== null) {
    if (typeof payload.cursor !== "string") {
      return {
        ok: false,
        error: "Invalid pagination cursor.",
        fieldErrors: {},
      };
    }
    const trimmedCursor = payload.cursor.trim().toUpperCase();
    if (trimmedCursor.length > 0) {
      if (!REGISTRATION_ID_REGEX.test(trimmedCursor)) {
        return {
          ok: false,
          error: "Invalid pagination cursor.",
          fieldErrors: {},
        };
      }
      cursor = trimmedCursor;
    }
  }

  let statusFilter: AdminStatusFilter = "all";
  if (payload.statusFilter !== undefined && payload.statusFilter !== null) {
    if (
      typeof payload.statusFilter !== "string" ||
      !VALID_STATUS_FILTERS.has(payload.statusFilter as AdminStatusFilter)
    ) {
      return {
        ok: false,
        error: "Invalid statusFilter value.",
        fieldErrors: {},
      };
    }
    statusFilter = payload.statusFilter as AdminStatusFilter;
  }

  return {
    ok: true,
    data: {
      limit,
      cursor,
      statusFilter,
    },
  };
}

export function validateAdminGetCustomerInput(
  payload: unknown
): ValidationResult<AdminGetCustomerInput> {
  if (!isPlainObject(payload)) {
    return {
      ok: false,
      error: "Request body must be a JSON object.",
      fieldErrors: {},
    };
  }

  for (const key of Object.keys(payload)) {
    if (!ALLOWED_GET_KEYS.has(key)) {
      return {
        ok: false,
        error: `Unexpected field "${key}" in request.`,
        fieldErrors: {},
      };
    }
  }

  const registrationId =
    typeof payload.registrationId === "string"
      ? payload.registrationId.trim().toUpperCase()
      : "";
  if (!REGISTRATION_ID_REGEX.test(registrationId)) {
    return {
      ok: false,
      error: "Enter a valid Registration ID (e.g. GLA-ABCD2345).",
      fieldErrors: {
        registrationId: "Enter a valid Registration ID (e.g. GLA-ABCD2345).",
      },
    };
  }

  return {
    ok: true,
    data: { registrationId },
  };
}

export function validateAdminUpdateRegistrationStatusInput(
  payload: unknown
): ValidationResult<AdminUpdateRegistrationStatusInput> {
  if (!isPlainObject(payload)) {
    return {
      ok: false,
      error: "Request body must be a JSON object.",
      fieldErrors: {},
    };
  }

  for (const key of Object.keys(payload)) {
    if (!ALLOWED_UPDATE_KEYS.has(key)) {
      return {
        ok: false,
        error: `Unexpected field "${key}" in request.`,
        fieldErrors: {},
      };
    }
  }

  const registrationId =
    typeof payload.registrationId === "string"
      ? payload.registrationId.trim().toUpperCase()
      : "";
  if (!REGISTRATION_ID_REGEX.test(registrationId)) {
    return {
      ok: false,
      error: "Enter a valid Registration ID (e.g. GLA-ABCD2345).",
      fieldErrors: {
        registrationId: "Enter a valid Registration ID (e.g. GLA-ABCD2345).",
      },
    };
  }

  if (
    typeof payload.action !== "string" ||
    !VALID_ADMIN_ACTIONS.has(payload.action as AdminRegistrationAction)
  ) {
    return {
      ok: false,
      error: "Invalid admin action.",
      fieldErrors: {},
    };
  }

  const adminAuditNote =
    typeof payload.adminAuditNote === "string"
      ? payload.adminAuditNote.trim()
      : "";
  if (adminAuditNote.length < 5 || adminAuditNote.length > 500) {
    return {
      ok: false,
      error: "Audit note must be between 5 and 500 characters.",
      fieldErrors: {},
    };
  }

  return {
    ok: true,
    data: {
      registrationId,
      action: payload.action as AdminRegistrationAction,
      adminAuditNote,
    },
  };
}
