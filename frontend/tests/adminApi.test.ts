import { describe, expect, it, vi } from "vitest";
import {
  AdminApiError,
  adminGetCustomerRequest,
  adminListCustomersRequest,
  adminUpdateRegistrationStatusRequest,
} from "../src/lib/adminApi";

describe("adminApi", () => {
  const baseUrl = "http://127.0.0.1:5001/learner-4bc35/us-central1";

  it("sends Bearer Authorization header and parses adminListCustomers response", async () => {
    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify({
          customers: [],
          nextCursor: null,
          hasMore: false,
          summary: {
            totalCount: 0,
            paidCount: 0,
            pendingPaymentCount: 0,
            activeAddressCount: 0,
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );

    const res = await adminListCustomersRequest(
      "admin_jwt_token",
      { limit: 25, statusFilter: "all" },
      fetchMock as unknown as typeof fetch,
      baseUrl
    );

    expect(fetchMock).toHaveBeenCalledWith(
      `${baseUrl}/adminListCustomers`,
      expect.objectContaining({
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer admin_jwt_token",
        },
      })
    );
    expect(res.summary.totalCount).toBe(0);
  });

  it("propagates 401/403 errors and rejects malformed 200 payloads with 502", async () => {
    const forbiddenFetch = vi.fn(async () =>
      new Response(JSON.stringify({ error: "Admin access required." }), {
        status: 403,
        headers: { "Content-Type": "application/json" },
      })
    );

    await expect(
      adminGetCustomerRequest(
        "user_jwt",
        "GLA-ABCD2345",
        forbiddenFetch as unknown as typeof fetch,
        baseUrl
      )
    ).rejects.toMatchObject({
      status: 403,
      message: "Admin access required.",
    });

    const malformedFetch = vi.fn(async () =>
      new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    );

    await expect(
      adminUpdateRegistrationStatusRequest(
        "admin_jwt",
        {
          registrationId: "GLA-ABCD2345",
          action: "suspend_address",
          adminAuditNote: "Valid audit note",
        },
        malformedFetch as unknown as typeof fetch,
        baseUrl
      )
    ).rejects.toBeInstanceOf(AdminApiError);
  });
});
