import { getAuth } from "firebase-admin/auth";
import { getHeaderValue, type HttpRequestLike } from "./registrationHandlers";

export interface AdminIdentity {
  uid: string;
  email: string | null;
}

export interface DecodedAdminToken {
  uid: string;
  email?: string;
  admin?: unknown;
}

export type VerifyIdTokenFn = (token: string) => Promise<DecodedAdminToken>;

export class AdminAuthError extends Error {
  readonly statusCode: 401 | 403;

  constructor(message: string, statusCode: 401 | 403) {
    super(message);
    this.statusCode = statusCode;
  }
}

async function defaultVerifyIdToken(token: string): Promise<DecodedAdminToken> {
  return getAuth().verifyIdToken(token, true);
}

/**
 * Verifies a Firebase Auth Bearer ID token and requires an explicit `admin: true` custom claim.
 */
export async function verifyAdminBearerToken(
  req: HttpRequestLike,
  verifyIdToken: VerifyIdTokenFn = defaultVerifyIdToken
): Promise<AdminIdentity> {
  const authHeader = getHeaderValue(req.headers, "authorization");
  if (!authHeader) {
    throw new AdminAuthError("Authentication required.", 401);
  }

  const match = /^Bearer\s+(\S+)$/i.exec(authHeader.trim());
  if (!match) {
    throw new AdminAuthError("Authentication required.", 401);
  }

  let decoded: DecodedAdminToken;
  try {
    decoded = await verifyIdToken(match[1]);
  } catch {
    throw new AdminAuthError(
      "Invalid or expired authentication token.",
      401
    );
  }

  if (!decoded || typeof decoded.uid !== "string" || !decoded.uid) {
    throw new AdminAuthError(
      "Invalid or expired authentication token.",
      401
    );
  }

  if (decoded.admin !== true) {
    throw new AdminAuthError("Admin access required.", 403);
  }

  return {
    uid: decoded.uid,
    email: typeof decoded.email === "string" ? decoded.email : null,
  };
}
