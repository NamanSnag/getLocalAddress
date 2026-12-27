import { describe, expect, it } from "vitest";
import { AdminAuthError, verifyAdminBearerToken } from "../src/adminAuth";
import {
  adminGetCustomerHandler,
  adminListCustomersHandler,
  adminUpdateRegistrationStatusHandler,
  InvalidStateTransitionError,
  toAdminCustomerDetail,
  toAdminCustomerSummary,
  type AdminStore,
} from "../src/adminHandlers";
import type { AdminAuditLogEntry } from "../src/adminTypes";
import type { HttpResponseLike } from "../src/registrationHandlers";
import type { RegistrationRecord } from "../src/registrationTypes";

function createMockRes() {
  let statusCode = 0;
  let jsonBody: Record<string, unknown> | undefined;
  const headers: Record<string, string> = {};

  const res: HttpResponseLike = {
    setHeader(name: string, value: string) {
      headers[name.toLowerCase()] = value;
    },
    status(code: number) {
      statusCode = code;
      return res;
    },
    json(payload: Record<string, unknown>) {
      jsonBody = payload;
    },
    send() {
      // no-op
    },
  };

  return {
    res,
    getStatus: () => statusCode,
    getBody: () => jsonBody,
    getHeaders: () => headers,
  };
}

function makeRecord(overrides?: Partial<RegistrationRecord>): RegistrationRecord {
  return {
    registrationId: "GLA-ABCD2345",
    fullName: "Aarav Sharma",
    email: "aarav@example.com",
    phone: "+919876543210",
    notes: "Call on arrival",
    statusTokenHash: "secret_hash_must_never_leak_12345",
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
    source: "web_guest",
    createdAt: "2026-12-26T17:00:00.000Z",
    updatedAt: "2026-12-26T17:00:00.000Z",
    razorpayOrderId: null,
    razorpayPaymentId: null,
    paymentVerifiedVia: null,
    paidAt: null,
    mumbaiAddress: null,
    ...overrides,
  };
}

function createMemoryAdminStore(initialRecords: RegistrationRecord[]) {
  const records = new Map(
    initialRecords.map((record) => [record.registrationId, { ...record }])
  );
  const logs: AdminAuditLogEntry[] = [];

  const store: AdminStore = {
    async listCustomers({ limit, statusFilter }) {
      const all = Array.from(records.values());
      const filtered =
        statusFilter === "all"
          ? all
          : all.filter((r) => r.registrationStatus === statusFilter);
      const sliced = filtered.slice(0, limit);

      return {
        customers: sliced.map(toAdminCustomerSummary),
        nextCursor:
          filtered.length > limit && sliced.length > 0
            ? sliced[sliced.length - 1].registrationId
            : null,
        hasMore: filtered.length > limit,
        summary: {
          totalCount: all.length,
          paidCount: all.filter((r) => r.registrationStatus === "paid").length,
          pendingPaymentCount: all.filter(
            (r) => r.registrationStatus === "pending_payment"
          ).length,
          activeAddressCount: all.filter((r) => r.addressStatus === "active")
            .length,
        },
      };
    },

    async getCustomerDetail(registrationId) {
      const record = records.get(registrationId);
      if (!record) {
        return null;
      }
      return {
        customer: toAdminCustomerDetail(record),
        recentAuditLogs: logs.filter(
          (l) => l.registrationId === registrationId
        ),
      };
    },

    async updateRegistrationStatus({
      registrationId,
      action,
      adminAuditNote,
      adminUid,
      resolveMumbaiAddress,
    }) {
      const existing = records.get(registrationId);
      if (!existing) {
        return null;
      }

      const previousState = {
        registrationStatus: existing.registrationStatus,
        paymentStatus: existing.paymentStatus,
        addressStatus: existing.addressStatus,
      };

      if (action === "suspend_address") {
        if (existing.addressStatus !== "active") {
          throw new InvalidStateTransitionError("Not active");
        }
        existing.addressStatus = "suspended";
      } else if (action === "reactivate_address") {
        if (
          existing.addressStatus !== "suspended" ||
          existing.paymentStatus !== "paid"
        ) {
          throw new InvalidStateTransitionError("Not suspended paid");
        }
        existing.addressStatus = "active";
      } else {
        if (existing.paymentStatus === "paid") {
          throw new InvalidStateTransitionError("Already paid");
        }
        existing.registrationStatus = "paid";
        existing.paymentStatus = "paid";
        existing.addressStatus = "active";
        existing.paymentVerifiedVia = "manual_admin";
        existing.mumbaiAddress =
          existing.mumbaiAddress ?? resolveMumbaiAddress(registrationId);
        existing.paidAt = "2026-12-27T01:00:00.000Z";
      }

      const nextState = {
        registrationStatus: existing.registrationStatus,
        paymentStatus: existing.paymentStatus,
        addressStatus: existing.addressStatus,
      };

      const auditLog: AdminAuditLogEntry = {
        logId: `log_${logs.length + 1}`,
        adminUid,
        registrationId,
        action,
        previousState,
        nextState,
        adminAuditNote,
        createdAt: "2026-12-27T01:00:00.000Z",
      };
      logs.unshift(auditLog);

      return {
        customer: toAdminCustomerDetail(existing),
        auditLog,
      };
    },
  };

  return { store, records, logs };
}

describe("verifyAdminBearerToken", () => {
  it("throws 401 for missing, malformed, or invalid bearer tokens", async () => {
    await expect(verifyAdminBearerToken({ method: "POST" })).rejects.toMatchObject({
      statusCode: 401,
    });

    await expect(
      verifyAdminBearerToken({
        method: "POST",
        headers: { authorization: "Basic abc" },
      })
    ).rejects.toMatchObject({ statusCode: 401 });

    await expect(
      verifyAdminBearerToken(
        { method: "POST", headers: { authorization: "Bearer bad.jwt" } },
        async () => {
          throw new Error("expired");
        }
      )
    ).rejects.toMatchObject({ statusCode: 401 });
  });

  it("throws 403 when token is valid but admin claim is not strictly true", async () => {
    await expect(
      verifyAdminBearerToken(
        { method: "POST", headers: { authorization: "Bearer valid.jwt" } },
        async () => ({ uid: "u1", email: "user@example.com", admin: "true" })
      )
    ).rejects.toMatchObject({ statusCode: 403 });
  });

  it("returns AdminIdentity when decoded.admin === true", async () => {
    const identity = await verifyAdminBearerToken(
      { method: "POST", headers: { authorization: "Bearer admin.jwt" } },
      async () => ({ uid: "admin_1", email: "admin@example.com", admin: true })
    );
    expect(identity).toEqual({ uid: "admin_1", email: "admin@example.com" });
  });
});

describe("adminHandlers", () => {
  const allowAdmin = async () => ({
    uid: "admin_1",
    email: "admin@example.com",
  });

  it("enforces 401/403 and Authorization CORS header across admin endpoints", async () => {
    const { store } = createMemoryAdminStore([makeRecord()]);
    const listHandler = adminListCustomersHandler(
      () => store,
      async () => {
        throw new AdminAuthError("Admin access required.", 403);
      },
      { ALLOWED_ORIGIN: "http://localhost:3000" }
    );

    const preflight = createMockRes();
    await listHandler(
      { method: "OPTIONS", headers: { origin: "http://localhost:3000" } },
      preflight.res
    );
    expect(preflight.getStatus()).toBe(204);
    expect(preflight.getHeaders()["access-control-allow-headers"]).toBe(
      "Content-Type, Authorization"
    );

    const forbidden = createMockRes();
    await listHandler({ method: "POST", body: {} }, forbidden.res);
    expect(forbidden.getStatus()).toBe(403);
  });

  it("lists and fetches customers while omitting statusTokenHash", async () => {
    const { store } = createMemoryAdminStore([
      makeRecord(),
      makeRecord({
        registrationId: "GLA-ZZZZ9999",
        registrationStatus: "paid",
        paymentStatus: "paid",
        addressStatus: "active",
        mumbaiAddress: "Suite GLA-ZZZZ9999, Hub",
      }),
    ]);

    const listHandler = adminListCustomersHandler(() => store, allowAdmin);
    const listRes = createMockRes();
    await listHandler(
      { method: "POST", body: { limit: 10, statusFilter: "all" } },
      listRes.res
    );
    expect(listRes.getStatus()).toBe(200);
    const listBody = listRes.getBody() as {
      customers: Array<Record<string, unknown>>;
      summary: Record<string, number>;
    };
    expect(listBody.customers).toHaveLength(2);
    expect(listBody.customers[0]).not.toHaveProperty("statusTokenHash");
    expect(listBody.summary).toEqual({
      totalCount: 2,
      paidCount: 1,
      pendingPaymentCount: 1,
      activeAddressCount: 1,
    });

    const getHandler = adminGetCustomerHandler(() => store, allowAdmin);
    const detailRes = createMockRes();
    await getHandler(
      { method: "POST", body: { registrationId: "GLA-ABCD2345" } },
      detailRes.res
    );
    expect(detailRes.getStatus()).toBe(200);
    const detailBody = detailRes.getBody() as {
      customer: Record<string, unknown>;
    };
    expect(detailBody.customer).not.toHaveProperty("statusTokenHash");
  });

  it("performs manual_mark_paid, suspend_address, reactivate_address and blocks invalid transitions with 409", async () => {
    const { store, logs } = createMemoryAdminStore([makeRecord()]);
    const updateHandler = adminUpdateRegistrationStatusHandler(
      () => store,
      allowAdmin,
      { MUMBAI_HUB_ADDRESS: "101 Hub Plaza, Mumbai" }
    );

    // Cannot suspend before active
    const badSuspend = createMockRes();
    await updateHandler(
      {
        method: "POST",
        body: {
          registrationId: "GLA-ABCD2345",
          action: "suspend_address",
          adminAuditNote: "Cannot suspend unpaid",
        },
      },
      badSuspend.res
    );
    expect(badSuspend.getStatus()).toBe(409);

    // Manual mark paid activates address
    const markPaid = createMockRes();
    await updateHandler(
      {
        method: "POST",
        body: {
          registrationId: "GLA-ABCD2345",
          action: "manual_mark_paid",
          adminAuditNote: "Verified bank transfer ref 12345",
        },
      },
      markPaid.res
    );
    expect(markPaid.getStatus()).toBe(200);
    const paidCustomer = (
      markPaid.getBody() as { customer: Record<string, unknown> }
    ).customer;
    expect(paidCustomer.paymentVerifiedVia).toBe("manual_admin");
    expect(paidCustomer.addressStatus).toBe("active");
    expect(paidCustomer.mumbaiAddress).toBe(
      "Suite GLA-ABCD2345, 101 Hub Plaza, Mumbai"
    );

    // Suspend then reactivate
    const suspend = createMockRes();
    await updateHandler(
      {
        method: "POST",
        body: {
          registrationId: "GLA-ABCD2345",
          action: "suspend_address",
          adminAuditNote: "Hold parcels temporarily",
        },
      },
      suspend.res
    );
    expect(suspend.getStatus()).toBe(200);

    const reactivate = createMockRes();
    await updateHandler(
      {
        method: "POST",
        body: {
          registrationId: "GLA-ABCD2345",
          action: "reactivate_address",
          adminAuditNote: "Customer resumed service",
        },
      },
      reactivate.res
    );
    expect(reactivate.getStatus()).toBe(200);
    expect(logs).toHaveLength(3);
  });
});
