import { describe, expect, it } from "vitest";
import {
  validateAdminGetCustomerInput,
  validateAdminListCustomersInput,
  validateAdminUpdateRegistrationStatusInput,
} from "../src/adminValidation";
import { parseCliArgs } from "../src/setAdminClaim";

describe("validateAdminListCustomersInput", () => {
  it("applies defaults and clamps limit cleanly", () => {
    expect(validateAdminListCustomersInput({})).toEqual({
      ok: true,
      data: {
        limit: 25,
        cursor: null,
        statusFilter: "all",
      },
    });

    expect(
      validateAdminListCustomersInput({
        limit: 0,
        cursor: " gla-abcd2345 ",
        statusFilter: "paid",
      })
    ).toEqual({
      ok: true,
      data: {
        limit: 1,
        cursor: "GLA-ABCD2345",
        statusFilter: "paid",
      },
    });

    expect(validateAdminListCustomersInput({ limit: 500 })).toEqual({
      ok: true,
      data: {
        limit: 100,
        cursor: null,
        statusFilter: "all",
      },
    });
  });

  it("rejects invalid types, cursors, statusFilter, and unexpected keys", () => {
    expect(validateAdminListCustomersInput({ limit: "10" }).ok).toBe(false);
    expect(validateAdminListCustomersInput({ cursor: "BAD" }).ok).toBe(false);
    expect(
      validateAdminListCustomersInput({ statusFilter: "hacked" }).ok
    ).toBe(false);
    expect(validateAdminListCustomersInput({ admin: true }).ok).toBe(false);
  });
});

describe("validateAdminGetCustomerInput", () => {
  it("normalizes valid registrationId and rejects malformed or extra fields", () => {
    expect(
      validateAdminGetCustomerInput({ registrationId: " gla-abcd2345 " })
    ).toEqual({
      ok: true,
      data: { registrationId: "GLA-ABCD2345" },
    });

    expect(
      validateAdminGetCustomerInput({ registrationId: "INVALID" }).ok
    ).toBe(false);
    expect(
      validateAdminGetCustomerInput({
        registrationId: "GLA-ABCD2345",
        extra: 1,
      }).ok
    ).toBe(false);
  });
});

describe("validateAdminUpdateRegistrationStatusInput", () => {
  it("accepts valid actions and bounded audit notes", () => {
    expect(
      validateAdminUpdateRegistrationStatusInput({
        registrationId: "gla-abcd2345",
        action: "suspend_address",
        adminAuditNote: "  Customer requested temporary hold  ",
      })
    ).toEqual({
      ok: true,
      data: {
        registrationId: "GLA-ABCD2345",
        action: "suspend_address",
        adminAuditNote: "Customer requested temporary hold",
      },
    });
  });

  it("rejects invalid actions, short/long notes, and unexpected fields", () => {
    expect(
      validateAdminUpdateRegistrationStatusInput({
        registrationId: "GLA-ABCD2345",
        action: "delete_all",
        adminAuditNote: "Valid note length",
      }).ok
    ).toBe(false);

    expect(
      validateAdminUpdateRegistrationStatusInput({
        registrationId: "GLA-ABCD2345",
        action: "suspend_address",
        adminAuditNote: "tiny",
      }).ok
    ).toBe(false);

    expect(
      validateAdminUpdateRegistrationStatusInput({
        registrationId: "GLA-ABCD2345",
        action: "suspend_address",
        adminAuditNote: "x".repeat(501),
      }).ok
    ).toBe(false);

    expect(
      validateAdminUpdateRegistrationStatusInput({
        registrationId: "GLA-ABCD2345",
        action: "suspend_address",
        adminAuditNote: "Valid note length",
        paymentStatus: "paid",
      }).ok
    ).toBe(false);
  });
});

describe("parseCliArgs", () => {
  it("parses valid email/--revoke flags and rejects flag-like --email values", () => {
    expect(
      parseCliArgs(["--email", "ops@example.com", "--revoke"])
    ).toEqual({
      email: "ops@example.com",
      revoke: true,
    });

    expect(() => parseCliArgs(["--email", "--revoke"])).toThrow(/Usage:/);
  });
});
