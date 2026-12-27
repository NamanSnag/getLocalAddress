import { createHash, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { FieldValue, getFirestore, Timestamp } from "firebase-admin/firestore";
import type {
  PricingSnapshot,
  RegistrationRecord,
  SanitizedRegistrationStatus,
} from "./registrationTypes";
import {
  validateRegistrationInput,
  validateStatusLookupInput,
} from "./registrationValidation";

const ID_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
const DEFAULT_BASE_FEE_PAISE = 49900;
const DEFAULT_GST_PERCENT = 18;
const MAX_ID_ATTEMPTS = 3;

export class RegistrationIdConflictError extends Error {
  constructor() {
    super("Registration ID already exists");
  }
}

export interface HttpRequestLike {
  method: string;
  headers?: Record<string, string | string[] | undefined>;
  body?: unknown;
}

export interface HttpResponseLike {
  setHeader?: (name: string, value: string) => void;
  status: (code: number) => HttpResponseLike;
  json: (body: Record<string, unknown>) => void;
  send?: (body?: unknown) => void;
}

export type NewRegistrationRecord = Omit<
  RegistrationRecord,
  "createdAt" | "updatedAt"
>;

export interface RegistrationStore {
  createRegistration(
    record: NewRegistrationRecord
  ): Promise<{ createdAt: string; updatedAt: string }>;
  getRegistration(registrationId: string): Promise<RegistrationRecord | null>;
}

export function toIsoString(value: unknown): string | null {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (typeof value === "string") {
    return value;
  }
  return null;
}

function isAlreadyExistsError(error: unknown): boolean {
  if (!error || typeof error !== "object") {
    return false;
  }
  const candidate = error as { code?: unknown };
  return candidate.code === 6 || candidate.code === "already-exists";
}

export function mapSnapshotToRegistrationRecord(
  id: string,
  data: Record<string, unknown>
): RegistrationRecord {
  return {
    registrationId: String(data.registrationId ?? id),
    fullName: String(data.fullName ?? ""),
    email: String(data.email ?? ""),
    phone: String(data.phone ?? ""),
    notes: typeof data.notes === "string" ? data.notes : null,
    statusTokenHash: String(data.statusTokenHash ?? ""),
    registrationStatus: (data.registrationStatus ??
      "pending_payment") as RegistrationRecord["registrationStatus"],
    paymentStatus: (data.paymentStatus ??
      "unpaid") as RegistrationRecord["paymentStatus"],
    addressStatus: (data.addressStatus === "active" ||
    data.addressStatus === "suspended"
      ? data.addressStatus
      : "pending_activation") as RegistrationRecord["addressStatus"],
    pricing: data.pricing as PricingSnapshot,
    source: "web_guest",
    createdAt: toIsoString(data.createdAt),
    updatedAt: toIsoString(data.updatedAt),
    razorpayOrderId:
      typeof data.razorpayOrderId === "string" ? data.razorpayOrderId : null,
    razorpayPaymentId:
      typeof data.razorpayPaymentId === "string"
        ? data.razorpayPaymentId
        : null,
    paymentVerifiedVia:
      data.paymentVerifiedVia === "checkout_hmac" ||
      data.paymentVerifiedVia === "webhook" ||
      data.paymentVerifiedVia === "manual_admin"
        ? data.paymentVerifiedVia
        : null,
    paidAt: toIsoString(data.paidAt),
    mumbaiAddress:
      typeof data.mumbaiAddress === "string" ? data.mumbaiAddress : null,
  };
}

export function createFirestoreRegistrationStore(): RegistrationStore {
  const db = getFirestore();

  return {
    async createRegistration(record) {
      const docRef = db.collection("registrations").doc(record.registrationId);
      try {
        await docRef.create({
          ...record,
          createdAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        });
      } catch (error) {
        if (isAlreadyExistsError(error)) {
          throw new RegistrationIdConflictError();
        }
        throw error;
      }

      const nowIso = new Date().toISOString();
      return { createdAt: nowIso, updatedAt: nowIso };
    },

    async getRegistration(registrationId) {
      const snap = await db
        .collection("registrations")
        .doc(registrationId)
        .get();
      if (!snap.exists) {
        return null;
      }

      const data = snap.data();
      return data ? mapSnapshotToRegistrationRecord(snap.id, data) : null;
    },
  };
}

export function generateRegistrationId(): string {
  let suffix = "";
  for (let i = 0; i < 8; i += 1) {
    suffix += ID_ALPHABET[randomInt(ID_ALPHABET.length)];
  }
  return `GLA-${suffix}`;
}

export function generateStatusToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashStatusToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

export function verifyStatusToken(
  token: string,
  expectedHashHex: string
): boolean {
  if (!/^[a-f0-9]{64}$/i.test(expectedHashHex)) {
    return false;
  }
  const actualBuf = Buffer.from(hashStatusToken(token), "hex");
  const expectedBuf = Buffer.from(expectedHashHex, "hex");
  if (actualBuf.length !== expectedBuf.length) {
    return false;
  }
  return timingSafeEqual(actualBuf, expectedBuf);
}

export function getServerPricingConfig(
  env: Record<string, string | undefined> = process.env
): PricingSnapshot {
  const rawFee = Number(env.REGISTRATION_BASE_FEE_PAISE);
  const baseAmountPaise =
    Number.isInteger(rawFee) && rawFee > 0 ? rawFee : DEFAULT_BASE_FEE_PAISE;

  const rawGst =
    env.REGISTRATION_GST_PERCENT !== undefined &&
    env.REGISTRATION_GST_PERCENT.trim() !== ""
      ? Number(env.REGISTRATION_GST_PERCENT)
      : DEFAULT_GST_PERCENT;
  const gstPercent =
    Number.isFinite(rawGst) && rawGst >= 0 && rawGst <= 100
      ? rawGst
      : DEFAULT_GST_PERCENT;

  const gstAmountPaise = Math.round((baseAmountPaise * gstPercent) / 100);

  return {
    currency: "INR",
    baseAmountPaise,
    gstPercent,
    gstAmountPaise,
    totalAmountPaise: baseAmountPaise + gstAmountPaise,
    isPlaceholder: false,
  };
}

export function maskDisplayName(fullName: string): string {
  const firstWord = fullName.trim().split(/\s+/)[0] ?? "";
  return firstWord.slice(0, 40) || "Customer";
}

export function maskEmail(email: string): string {
  const atIndex = email.indexOf("@");
  if (atIndex <= 0) {
    return "***";
  }
  const local = email.slice(0, atIndex);
  const domain = email.slice(atIndex + 1);
  if (local.length === 1) {
    return `*@${domain}`;
  }
  return `${local[0]}***@${domain}`;
}

export function maskPhone(phone: string): string {
  const trimmed = phone.trim();
  const lastFour = trimmed.slice(-4);
  if (trimmed.startsWith("+91") && lastFour.length === 4) {
    return `+91 ******${lastFour}`;
  }
  return `******${lastFour}`;
}

export function toSanitizedStatus(
  record: RegistrationRecord
): SanitizedRegistrationStatus {
  const activeAddress =
    record.addressStatus === ("active" as string) &&
    typeof record.mumbaiAddress === "string"
      ? record.mumbaiAddress
      : null;

  return {
    registrationId: record.registrationId,
    displayName: maskDisplayName(record.fullName),
    maskedEmail: maskEmail(record.email),
    maskedPhone: maskPhone(record.phone),
    registrationStatus: record.registrationStatus,
    paymentStatus: record.paymentStatus,
    addressStatus: record.addressStatus,
    pricing: record.pricing,
    mumbaiAddress: activeAddress,
    paidAt: record.paidAt ?? null,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

function getAllowedOrigins(allowedOriginEnv?: string): string[] {
  const raw = allowedOriginEnv?.trim() || "http://localhost:3000";
  return raw
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
}

export function getHeaderValue(
  headers: HttpRequestLike["headers"],
  key: string
): string | undefined {
  if (!headers) {
    return undefined;
  }
  const direct = headers[key] ?? headers[key.toLowerCase()];
  if (Array.isArray(direct)) {
    return direct[0];
  }
  return direct;
}

export function applyCors(
  req: HttpRequestLike,
  res: HttpResponseLike,
  allowedOriginEnv?: string
): boolean {
  const requestOrigin = getHeaderValue(req.headers, "origin");
  const allowedOrigins = getAllowedOrigins(allowedOriginEnv);

  res.setHeader?.("Vary", "Origin");
  if (requestOrigin && allowedOrigins.includes(requestOrigin)) {
    res.setHeader?.("Access-Control-Allow-Origin", requestOrigin);
  }
  res.setHeader?.("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader?.("Access-Control-Allow-Headers", "Content-Type, Authorization");

  if (req.method === "OPTIONS") {
    const preflightRes = res.status(204);
    if (preflightRes.send) {
      preflightRes.send();
    } else {
      preflightRes.json({});
    }
    return true;
  }

  return false;
}

export function parseRequestBody(
  body: unknown
): { ok: true; value: unknown } | { ok: false } {
  if (typeof body === "string") {
    try {
      return { ok: true, value: JSON.parse(body) };
    } catch {
      return { ok: false };
    }
  }
  return { ok: true, value: body };
}

export function createRegistrationHandler(
  getStore: () => RegistrationStore = createFirestoreRegistrationStore,
  env: Record<string, string | undefined> = process.env
) {
  return async (req: HttpRequestLike, res: HttpResponseLike): Promise<void> => {
    if (applyCors(req, res, env.ALLOWED_ORIGIN)) {
      return;
    }

    if (req.method !== "POST") {
      res.setHeader?.("Allow", "POST, OPTIONS");
      res.status(405).json({ error: "Method Not Allowed" });
      return;
    }

    const parsedBody = parseRequestBody(req.body);
    if (!parsedBody.ok) {
      res.status(400).json({ error: "Invalid JSON payload." });
      return;
    }

    const validation = validateRegistrationInput(parsedBody.value);
    if (!validation.ok) {
      res.status(400).json({
        error: validation.error,
        fieldErrors: validation.fieldErrors,
      });
      return;
    }

    const pricing = getServerPricingConfig(env);
    const statusToken = generateStatusToken();
    const statusTokenHash = hashStatusToken(statusToken);
    const store = getStore();

    for (let attempt = 0; attempt < MAX_ID_ATTEMPTS; attempt += 1) {
      const registrationId = generateRegistrationId();
      const baseRecord: NewRegistrationRecord = {
        registrationId,
        fullName: validation.data.fullName,
        email: validation.data.email,
        phone: validation.data.phone,
        notes: validation.data.notes,
        statusTokenHash,
        registrationStatus: "pending_payment",
        paymentStatus: "unpaid",
        addressStatus: "pending_activation",
        pricing,
        source: "web_guest",
      };

      try {
        const timestamps = await store.createRegistration(baseRecord);
        const fullRecord: RegistrationRecord = {
          ...baseRecord,
          createdAt: timestamps.createdAt,
          updatedAt: timestamps.updatedAt,
        };

        res.status(201).json({
          registrationId,
          statusToken,
          registration: toSanitizedStatus(fullRecord),
        });
        return;
      } catch (error) {
        if (error instanceof RegistrationIdConflictError) {
          continue;
        }
        res
          .status(500)
          .json({ error: "Unable to create registration right now." });
        return;
      }
    }

    res.status(500).json({ error: "Unable to allocate registration ID." });
  };
}

export function getRegistrationStatusHandler(
  getStore: () => RegistrationStore = createFirestoreRegistrationStore,
  env: Record<string, string | undefined> = process.env
) {
  return async (req: HttpRequestLike, res: HttpResponseLike): Promise<void> => {
    if (applyCors(req, res, env.ALLOWED_ORIGIN)) {
      return;
    }

    if (req.method !== "POST") {
      res.setHeader?.("Allow", "POST, OPTIONS");
      res.status(405).json({ error: "Method Not Allowed" });
      return;
    }

    const parsedBody = parseRequestBody(req.body);
    if (!parsedBody.ok) {
      res.status(400).json({ error: "Invalid JSON payload." });
      return;
    }

    const validation = validateStatusLookupInput(parsedBody.value);
    if (!validation.ok) {
      res.status(400).json({
        error: validation.error,
        fieldErrors: validation.fieldErrors,
      });
      return;
    }

    try {
      const store = getStore();
      const record = await store.getRegistration(validation.data.registrationId);

      if (
        !record ||
        !verifyStatusToken(validation.data.statusToken, record.statusTokenHash)
      ) {
        res.status(404).json({
          error: "Registration not found or invalid access token.",
        });
        return;
      }

      res.status(200).json({
        registration: toSanitizedStatus(record),
      });
    } catch {
      res.status(500).json({ error: "Unable to fetch registration status." });
    }
  };
}
