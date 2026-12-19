import { describe, expect, it } from "vitest";
import { healthHandler, type HealthResponse } from "../src/index";

function createMockResponse() {
  let statusCode = 0;
  let body: Record<string, unknown> | undefined;

  const res: HealthResponse = {
    status(code: number) {
      statusCode = code;
      return res;
    },
    json(payload: Record<string, unknown>) {
      body = payload;
    },
  };

  return {
    res,
    getStatus: () => statusCode,
    getBody: () => body,
  };
}

describe("healthHandler", () => {
  it("returns 200 with minimal service health metadata for GET", () => {
    const mock = createMockResponse();

    healthHandler({ method: "GET" }, mock.res);

    expect(mock.getStatus()).toBe(200);
    const body = mock.getBody();
    expect(body).toBeDefined();
    expect(Object.keys(body ?? {}).sort()).toEqual([
      "service",
      "status",
      "timestamp",
    ]);
    expect(body?.status).toBe("ok");
    expect(body?.service).toBe("get-local-address-functions");
    expect(Number.isNaN(Date.parse(String(body?.timestamp)))).toBe(false);
  });

  it("rejects non-GET requests with 405", () => {
    const mock = createMockResponse();

    healthHandler({ method: "POST" }, mock.res);

    expect(mock.getStatus()).toBe(405);
    expect(mock.getBody()).toEqual({ error: "Method Not Allowed" });
  });
});
