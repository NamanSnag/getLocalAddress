import { describe, expect, it } from "vitest";
import {
  createRegistrationHandler,
  getRegistrationStatusHandler,
  getServerPricingConfig,
  hashStatusToken,
  RegistrationIdConflictError,
  type HttpResponseLike,
  type NewRegistrationRecord,
  type RegistrationStore,
} from "../src/registrationHandlers";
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
      // no-op for 204 preflight
    },
  };

  return {
    res,
    getStatus: () => statusCode,
    getBody: () => jsonBody,
    getHeaders: () => headers,
  };
}

function createMemoryStore(options?: {
  failAttemptsBeforeSuccess?: number;
  throwUnexpectedError?: boolean;
}) {
  const records = new Map<string, RegistrationRecord>();
  let remainingConflicts = options?.failAttemptsBeforeSuccess ?? 0;

  const store: RegistrationStore = {
    async createRegistration(record: NewRegistrationRecord) {
      if (options?.throwUnexpectedError) {
        throw new Error("Simulated Firestore internal outage");
      }
      if (remainingConflicts > 0) {
        remainingConflicts -= 1;
        throw new RegistrationIdConflictError();
      }
      const now = "2026-12-26T17:00:00.000Z";
      records.set(record.registrationId, {
        ...record,
        createdAt: now,
        updatedAt: now,
      });
      return { createdAt: now, updatedAt: now };
    },
    async getRegistration(registrationId: string) {
      return records.get(registrationId) ?? null;
    },
  };

  return { store, records };
}

describe("createRegistrationHandler", () => {
  it("handles CORS preflight OPTIONS and rejects non-POST methods", async () => {
    const { store } = createMemoryStore();
    const handler = createRegistrationHandler(() => store, {
      ALLOWED_ORIGIN: "http://localhost:3000",
    });

    const preflight = createMockRes();
    await handler(
      { method: "OPTIONS", headers: { origin: "http://localhost:3000" } },
      preflight.res
    );
    expect(preflight.getStatus()).toBe(204);
    expect(preflight.getHeaders()["access-control-allow-origin"]).toBe(
      "http://localhost:3000"
    );

    const getAttempt = createMockRes();
    await handler({ method: "GET" }, getAttempt.res);
    expect(getAttempt.getStatus()).toBe(405);
    expect(getAttempt.getHeaders().allow).toBe("POST, OPTIONS");
  });

  it("creates registration with server pricing, hashed token, and sanitized response", async () => {
    const { store, records } = createMemoryStore();
    const handler = createRegistrationHandler(() => store, {
      ALLOWED_ORIGIN: "http://localhost:3000",
      REGISTRATION_BASE_FEE_PAISE: "99900",
      REGISTRATION_GST_PERCENT: "18",
    });

    const mock = createMockRes();
    await handler(
      {
        method: "POST",
        headers: { origin: "http://localhost:3000" },
        body: {
          fullName: "Aarav Sharma",
          email: "aarav@example.com",
          phone: "9876543210",
          notes: "Leave parcel at reception",
        },
      },
      mock.res
    );

    expect(mock.getStatus()).toBe(201);
    const body = mock.getBody() as Record<string, unknown>;
    const registrationId = String(body.registrationId);
    const statusToken = String(body.statusToken);

    expect(registrationId).toMatch(/^GLA-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{8}$/);
    expect(statusToken.length).toBeGreaterThanOrEqual(32);

    const stored = records.get(registrationId);
    expect(stored).toBeDefined();
    expect(stored?.statusTokenHash).toBe(hashStatusToken(statusToken));
    expect(stored?.statusTokenHash).not.toBe(statusToken);
    expect(stored?.registrationStatus).toBe("pending_payment");
    expect(stored?.paymentStatus).toBe("unpaid");
    expect(stored?.addressStatus).toBe("pending_activation");
    expect(stored?.pricing).toEqual({
      currency: "INR",
      baseAmountPaise: 99900,
      gstPercent: 18,
      gstAmountPaise: 17982,
      totalAmountPaise: 117882,
      isPlaceholder: true,
    });

    const sanitized = body.registration as Record<string, unknown>;
    expect(sanitized.displayName).toBe("Aarav");
    expect(sanitized.maskedEmail).toBe("a***@example.com");
    expect(sanitized.maskedPhone).toBe("+91 ******3210");
    expect(sanitized.mumbaiAddress).toBeNull();
    expect(sanitized).not.toHaveProperty("email");
    expect(sanitized).not.toHaveProperty("phone");
    expect(sanitized).not.toHaveProperty("notes");
    expect(sanitized).not.toHaveProperty("statusTokenHash");
  });

  it("retries registration ID generation on collision and masks unexpected errors", async () => {
    const retrying = createMemoryStore({ failAttemptsBeforeSuccess: 2 });
    const retryHandler = createRegistrationHandler(() => retrying.store);
    const retryRes = createMockRes();
    await retryHandler(
      {
        method: "POST",
        body: {
          fullName: "Priya Nair",
          email: "priya@example.com",
          phone: "+919812345678",
        },
      },
      retryRes.res
    );
    expect(retryRes.getStatus()).toBe(201);

    const failing = createMemoryStore({ throwUnexpectedError: true });
    const failHandler = createRegistrationHandler(() => failing.store);
    const failRes = createMockRes();
    await failHandler(
      {
        method: "POST",
        body: {
          fullName: "Priya Nair",
          email: "priya@example.com",
          phone: "+919812345678",
        },
      },
      failRes.res
    );
    expect(failRes.getStatus()).toBe(500);
    expect(failRes.getBody()).toEqual({
      error: "Unable to create registration right now.",
    });

    const exhausted = createMemoryStore({ failAttemptsBeforeSuccess: 5 });
    const exhaustedHandler = createRegistrationHandler(() => exhausted.store);
    const exhaustedRes = createMockRes();
    await exhaustedHandler(
      {
        method: "POST",
        body: {
          fullName: "Priya Nair",
          email: "priya@example.com",
          phone: "+919812345678",
        },
      },
      exhaustedRes.res
    );
    expect(exhaustedRes.getStatus()).toBe(500);
    expect(exhaustedRes.getBody()).toEqual({
      error: "Unable to allocate registration ID.",
    });
  });

  it("computes getServerPricingConfig with 0% GST and safe invalid-env fallbacks", () => {
    expect(
      getServerPricingConfig({
        REGISTRATION_BASE_FEE_PAISE: "50000",
        REGISTRATION_GST_PERCENT: "0",
      })
    ).toEqual({
      currency: "INR",
      baseAmountPaise: 50000,
      gstPercent: 0,
      gstAmountPaise: 0,
      totalAmountPaise: 50000,
      isPlaceholder: true,
    });

    expect(
      getServerPricingConfig({
        REGISTRATION_BASE_FEE_PAISE: "-100",
        REGISTRATION_GST_PERCENT: "not-a-number",
      })
    ).toEqual({
      currency: "INR",
      baseAmountPaise: 99900,
      gstPercent: 18,
      gstAmountPaise: 17982,
      totalAmountPaise: 117882,
      isPlaceholder: true,
    });
  });

  it("rejects tampered fields on creation with 400", async () => {
    const { store } = createMemoryStore();
    const handler = createRegistrationHandler(() => store);
    const mock = createMockRes();

    await handler(
      {
        method: "POST",
        body: {
          fullName: "Aarav Sharma",
          email: "aarav@example.com",
          phone: "9876543210",
          registrationStatus: "paid",
        },
      },
      mock.res
    );

    expect(mock.getStatus()).toBe(400);
  });
});

describe("getRegistrationStatusHandler", () => {
  it("returns sanitized status when registrationId and statusToken match", async () => {
    const { store } = createMemoryStore();
    const createHandler = createRegistrationHandler(() => store);
    const statusHandler = getRegistrationStatusHandler(() => store);

    const createRes = createMockRes();
    await createHandler(
      {
        method: "POST",
        body: {
          fullName: "Aarav Sharma",
          email: "aarav@example.com",
          phone: "9876543210",
          notes: "Sensitive note should stay hidden",
        },
      },
      createRes.res
    );

    const created = createRes.getBody() as Record<string, unknown>;
    const statusRes = createMockRes();
    await statusHandler(
      {
        method: "POST",
        body: {
          registrationId: created.registrationId,
          statusToken: created.statusToken,
        },
      },
      statusRes.res
    );

    expect(statusRes.getStatus()).toBe(200);
    const payload = statusRes.getBody() as {
      registration: Record<string, unknown>;
    };
    expect(payload.registration.registrationId).toBe(created.registrationId);
    expect(payload.registration.maskedEmail).toBe("a***@example.com");
    expect(payload.registration.maskedPhone).toBe("+91 ******3210");
    expect(payload.registration).not.toHaveProperty("email");
    expect(payload.registration).not.toHaveProperty("phone");
    expect(payload.registration).not.toHaveProperty("notes");
    expect(payload.registration).not.toHaveProperty("statusTokenHash");
  });

  it("returns uniform 404 for invalid token or missing registration", async () => {
    const { store } = createMemoryStore();
    const createHandler = createRegistrationHandler(() => store);
    const statusHandler = getRegistrationStatusHandler(() => store);

    const createRes = createMockRes();
    await createHandler(
      {
        method: "POST",
        body: {
          fullName: "Aarav Sharma",
          email: "aarav@example.com",
          phone: "9876543210",
        },
      },
      createRes.res
    );
    const created = createRes.getBody() as Record<string, unknown>;

    const badTokenRes = createMockRes();
    await statusHandler(
      {
        method: "POST",
        body: {
          registrationId: created.registrationId,
          statusToken: "wrong_token_value_1234567890",
        },
      },
      badTokenRes.res
    );

    const missingIdRes = createMockRes();
    await statusHandler(
      {
        method: "POST",
        body: {
          registrationId: "GLA-ZZZZ9999",
          statusToken: "wrong_token_value_1234567890",
        },
      },
      missingIdRes.res
    );

    expect(badTokenRes.getStatus()).toBe(404);
    expect(missingIdRes.getStatus()).toBe(404);
    expect(badTokenRes.getBody()).toEqual(missingIdRes.getBody());
  });

  it("rejects malformed lookup payloads with 400", async () => {
    const { store } = createMemoryStore();
    const statusHandler = getRegistrationStatusHandler(() => store);
    const res = createMockRes();

    await statusHandler(
      {
        method: "POST",
        body: { registrationId: "INVALID", statusToken: "short" },
      },
      res.res
    );

    expect(res.getStatus()).toBe(400);
  });
});
