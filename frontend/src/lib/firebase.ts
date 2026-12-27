import { getApp, getApps, initializeApp, type FirebaseApp } from "firebase/app";
import {
  connectAuthEmulator,
  getAuth,
  type Auth,
} from "firebase/auth";

export interface PublicFirebaseConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  appId: string;
}

export interface PublicFirebaseEnv {
  NEXT_PUBLIC_FIREBASE_API_KEY?: string;
  NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN?: string;
  NEXT_PUBLIC_FIREBASE_PROJECT_ID?: string;
  NEXT_PUBLIC_FIREBASE_APP_ID?: string;
  NEXT_PUBLIC_USE_FIREBASE_EMULATOR?: string;
}

const connectedAuthEmulators = new WeakSet<Auth>();

function readPublicFirebaseEnv(): PublicFirebaseEnv {
  return {
    NEXT_PUBLIC_FIREBASE_API_KEY: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
    NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN:
      process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
    NEXT_PUBLIC_FIREBASE_PROJECT_ID:
      process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
    NEXT_PUBLIC_FIREBASE_APP_ID: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
    NEXT_PUBLIC_USE_FIREBASE_EMULATOR:
      process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATOR,
  };
}

function nonEmpty(value: string | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

/**
 * Extracts required public Firebase Web SDK configuration from NEXT_PUBLIC_* variables.
 * Returns null when required values are missing so builds and tests fail safely.
 */
export function getPublicFirebaseConfig(
  env: PublicFirebaseEnv = readPublicFirebaseEnv()
): PublicFirebaseConfig | null {
  const apiKey = nonEmpty(env.NEXT_PUBLIC_FIREBASE_API_KEY);
  const authDomain = nonEmpty(env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN);
  const projectId = nonEmpty(env.NEXT_PUBLIC_FIREBASE_PROJECT_ID);
  const appId = nonEmpty(env.NEXT_PUBLIC_FIREBASE_APP_ID);

  if (!apiKey || !authDomain || !projectId || !appId) {
    return null;
  }

  return {
    apiKey,
    authDomain,
    projectId,
    appId,
  };
}

export function isFirebaseEmulatorEnabled(
  env: PublicFirebaseEnv = readPublicFirebaseEnv()
): boolean {
  return env.NEXT_PUBLIC_USE_FIREBASE_EMULATOR?.trim() === "true";
}

/**
 * Lazily initializes and returns the singleton client FirebaseApp, or null if unconfigured.
 */
export function getFirebaseApp(
  env: PublicFirebaseEnv = readPublicFirebaseEnv()
): FirebaseApp | null {
  if (getApps().length > 0) {
    return getApp();
  }

  const config = getPublicFirebaseConfig(env);
  if (!config) {
    return null;
  }

  return initializeApp(config);
}

/**
 * Returns the Firebase Auth client, connecting to the local Auth Emulator once when enabled.
 */
export function getFirebaseAuth(
  env: PublicFirebaseEnv = readPublicFirebaseEnv()
): Auth | null {
  const app = getFirebaseApp(env);
  if (!app) {
    return null;
  }

  const auth = getAuth(app);
  if (isFirebaseEmulatorEnabled(env) && !connectedAuthEmulators.has(auth)) {
    connectedAuthEmulators.add(auth);
    connectAuthEmulator(auth, "http://127.0.0.1:9099", {
      disableWarnings: true,
    });
  }

  return auth;
}
