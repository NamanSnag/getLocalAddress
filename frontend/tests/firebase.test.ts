import { describe, expect, it } from "vitest";
import {
  getFirebaseApp,
  getFirebaseAuth,
  getPublicFirebaseConfig,
  isFirebaseEmulatorEnabled,
} from "../src/lib/firebase";

describe("getPublicFirebaseConfig", () => {
  it("returns public Firebase config when all required NEXT_PUBLIC_* vars are present", () => {
    const config = getPublicFirebaseConfig({
      NEXT_PUBLIC_FIREBASE_API_KEY: "test-api-key",
      NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: "demo-get-local-address.firebaseapp.com",
      NEXT_PUBLIC_FIREBASE_PROJECT_ID: "demo-get-local-address",
      NEXT_PUBLIC_FIREBASE_APP_ID: "1:123456789:web:abcdef",
    });

    expect(config).toEqual({
      apiKey: "test-api-key",
      authDomain: "demo-get-local-address.firebaseapp.com",
      projectId: "demo-get-local-address",
      appId: "1:123456789:web:abcdef",
    });
  });

  it("returns null when any required public Firebase env var is missing or blank", () => {
    expect(
      getPublicFirebaseConfig({
        NEXT_PUBLIC_FIREBASE_API_KEY: "test-api-key",
        NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: " ",
        NEXT_PUBLIC_FIREBASE_PROJECT_ID: "demo-get-local-address",
        NEXT_PUBLIC_FIREBASE_APP_ID: "1:123456789:web:abcdef",
      })
    ).toBeNull();

    expect(getPublicFirebaseConfig({})).toBeNull();
  });
});

describe("isFirebaseEmulatorEnabled", () => {
  it("returns true only when NEXT_PUBLIC_USE_FIREBASE_EMULATOR is 'true'", () => {
    expect(
      isFirebaseEmulatorEnabled({ NEXT_PUBLIC_USE_FIREBASE_EMULATOR: "true" })
    ).toBe(true);
    expect(
      isFirebaseEmulatorEnabled({ NEXT_PUBLIC_USE_FIREBASE_EMULATOR: "false" })
    ).toBe(false);
    expect(isFirebaseEmulatorEnabled({})).toBe(false);
  });
});

describe("getFirebaseApp & getFirebaseAuth", () => {
  it("returns null safely when public Firebase config is missing", () => {
    expect(getFirebaseApp({})).toBeNull();
    expect(getFirebaseAuth({})).toBeNull();
  });
});
