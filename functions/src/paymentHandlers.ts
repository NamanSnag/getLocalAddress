import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { FieldValue, getFirestore } from "firebase-admin/firestore";
import {
  applyCors,
  getHeaderValue,
  mapSnapshotToRegistrationRecord,
  parseRequestBody,
  toSanitizedStatus,
  verifyStatusToken,
  type HttpRequestLike,
  type HttpResponseLike,
} from "./registrationHandlers";
import type { RegistrationRecord } from "./registrationTypes";
import {
  validateStatusLookupInput,
  validateVerifyPaymentInput,
} from "./registrationValidation";

const DEFAULT_MUMBAI_HUB_ADDRESS =
  "Get Local Address Receiving Hub, Andheri West, Mumbai, Maharashtra 400053 (Placeholder Street Address)";

export class AlreadyPaidError extends Error {
  constructor() {
    super("Registration has already been paid.");
  }
}

export class OrderMismatchError extends Error {
  constructor() {
    super("Razorpay order ID does not match this registration.");
  }
}

export class RazorpayGatewayError extends Error {
  constructor(message = "Payment gateway request failed.") {
    super(message);
  }
}

export interface WebhookRequestLike extends HttpRequestLike {
  rawBody?: Buffer;
}

export interface RazorpayOrderCreateParams {
  amountPaise: number;
  currency: "INR";
  receipt: string;
  keyId: string;
  keySecret: string;
}

export type RazorpayOrderClient = (
  params: RazorpayOrderCreateParams
) => Promise<{ id: string }>;

export interface WebhookProcessInput {
  eventId: string;
  event: string;
  orderId: string | null;
  paymentId: string | null;
  amountPaise: number | null;
  currency: string | null;
  resolveMumbaiAddress: (registrationId: string) => string;
}

export type WebhookOutcome =
  | "activated"
  | "already_active"
  | "marked_failed"
  | "ignored_already_paid"
  | "ignored_untracked_order"
  | "ignored_amount_mismatch"
  | "ignored_event";

export interface PaymentStore {
  getRegistration(registrationId: string): Promise<RegistrationRecord | null>;
  saveRazorpayOrder(params: {
    registrationId: string;
    orderId: string;
    amountPaise: number;
    currency: "INR";
  }): Promise<void>;
  activatePaymentFromCheckout(params: {
    registrationId: string;
    orderId: string;
    paymentId: string;
    mumbaiAddress: string;
  }): Promise<RegistrationRecord | null>;
  processRazorpayWebhookEvent(
    params: WebhookProcessInput
  ): Promise<{ duplicate: boolean; outcome: WebhookOutcome | "already_processed" }>;
}

export function formatMumbaiAddress(
  registrationId: string,
  env: Record<string, string | undefined> = process.env
): string {
  const hubAddress =
    env.MUMBAI_HUB_ADDRESS?.trim() || DEFAULT_MUMBAI_HUB_ADDRESS;
  return `Suite ${registrationId}, ${hubAddress}`;
}

export function verifyRazorpaySignatureHex(
  payload: string | Buffer,
  signatureHex: string,
  secret: string
): boolean {
  const trimmedSecret = secret.trim();
  const trimmedSig = signatureHex.trim();
  if (!trimmedSecret || !/^[a-f0-9]{64}$/i.test(trimmedSig)) {
    return false;
  }

  const expectedDigest = createHmac("sha256", trimmedSecret)
    .update(payload)
    .digest();
  const providedDigest = Buffer.from(trimmedSig, "hex");

  if (expectedDigest.length !== providedDigest.length) {
    return false;
  }

  return timingSafeEqual(expectedDigest, providedDigest);
}

export async function defaultCreateRazorpayOrder({
  amountPaise,
  currency,
  receipt,
  keyId,
  keySecret,
}: RazorpayOrderCreateParams): Promise<{ id: string }> {
  const basicAuth = Buffer.from(`${keyId}:${keySecret}`, "utf8").toString(
    "base64"
  );

  let response: Response;
  try {
    response = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: {
        Authorization: `Basic ${basicAuth}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        amount: amountPaise,
        currency,
        receipt,
        notes: { registrationId: receipt },
      }),
      signal: AbortSignal.timeout(10000),
    });
  } catch {
    throw new RazorpayGatewayError("Unable to reach Razorpay Orders API.");
  }

  if (!response.ok) {
    throw new RazorpayGatewayError("Razorpay rejected order creation.");
  }

  let body: { id?: unknown };
  try {
    body = (await response.json()) as { id?: unknown };
  } catch {
    throw new RazorpayGatewayError("Invalid response from Razorpay Orders API.");
  }
  if (typeof body?.id !== "string" || !body.id.trim()) {
    throw new RazorpayGatewayError("Invalid response from Razorpay Orders API.");
  }

  return { id: body.id.trim() };
}

export function createFirestorePaymentStore(): PaymentStore {
  const db = getFirestore();

  return {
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

    async saveRazorpayOrder({ registrationId, orderId, amountPaise, currency }) {
      const regRef = db.collection("registrations").doc(registrationId);
      const orderRef = db.collection("razorpay_orders").doc(orderId);

      await db.runTransaction(async (tx) => {
        const regSnap = await tx.get(regRef);
        if (!regSnap.exists) {
          throw new Error("Registration not found during order save.");
        }
        const data = regSnap.data() ?? {};
        if (
          data.paymentStatus === "paid" ||
          data.registrationStatus === "paid"
        ) {
          throw new AlreadyPaidError();
        }

        tx.update(regRef, {
          razorpayOrderId: orderId,
          updatedAt: FieldValue.serverTimestamp(),
        });
        tx.set(orderRef, {
          orderId,
          registrationId,
          amountPaise,
          currency,
          createdAt: FieldValue.serverTimestamp(),
        });
      });
    },

    async activatePaymentFromCheckout({
      registrationId,
      orderId,
      paymentId,
      mumbaiAddress,
    }) {
      const regRef = db.collection("registrations").doc(registrationId);

      return db.runTransaction(async (tx) => {
        const regSnap = await tx.get(regRef);
        if (!regSnap.exists) {
          return null;
        }
        const data = regSnap.data();
        if (!data) {
          return null;
        }

        const existing = mapSnapshotToRegistrationRecord(regSnap.id, data);
        if (existing.razorpayOrderId !== orderId) {
          throw new OrderMismatchError();
        }

        if (
          existing.paymentStatus === "paid" ||
          existing.registrationStatus === "paid"
        ) {
          return existing;
        }

        tx.update(regRef, {
          registrationStatus: "paid",
          paymentStatus: "paid",
          addressStatus: "active",
          razorpayPaymentId: paymentId,
          paymentVerifiedVia: "checkout_hmac",
          mumbaiAddress,
          paidAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        });

        const nowIso = new Date().toISOString();
        return {
          ...existing,
          registrationStatus: "paid",
          paymentStatus: "paid",
          addressStatus: "active",
          razorpayPaymentId: paymentId,
          paymentVerifiedVia: "checkout_hmac",
          mumbaiAddress,
          paidAt: existing.paidAt ?? nowIso,
          updatedAt: nowIso,
        };
      });
    },

    async processRazorpayWebhookEvent({
      eventId,
      event,
      orderId,
      paymentId,
      amountPaise,
      currency,
      resolveMumbaiAddress,
    }) {
      const webhookRef = db.collection("processed_webhooks").doc(eventId);

      return db.runTransaction(async (tx) => {
        const processedSnap = await tx.get(webhookRef);
        if (processedSnap.exists) {
          return { duplicate: true, outcome: "already_processed" };
        }

        const writeLedger = (
          outcome: WebhookOutcome,
          registrationId: string | null
        ) => {
          tx.set(webhookRef, {
            eventId,
            event,
            orderId,
            paymentId,
            registrationId,
            outcome,
            processedAt: FieldValue.serverTimestamp(),
          });
        };

        if (
          event !== "payment.captured" &&
          event !== "order.paid" &&
          event !== "payment.failed"
        ) {
          writeLedger("ignored_event", null);
          return { duplicate: false, outcome: "ignored_event" };
        }

        if (!orderId) {
          writeLedger("ignored_untracked_order", null);
          return { duplicate: false, outcome: "ignored_untracked_order" };
        }

        const orderSnap = await tx.get(
          db.collection("razorpay_orders").doc(orderId)
        );
        if (!orderSnap.exists) {
          writeLedger("ignored_untracked_order", null);
          return { duplicate: false, outcome: "ignored_untracked_order" };
        }

        const registrationId = String(orderSnap.data()?.registrationId ?? "");
        if (!registrationId) {
          writeLedger("ignored_untracked_order", null);
          return { duplicate: false, outcome: "ignored_untracked_order" };
        }

        const regRef = db.collection("registrations").doc(registrationId);
        const regSnap = await tx.get(regRef);
        if (!regSnap.exists || !regSnap.data()) {
          writeLedger("ignored_untracked_order", registrationId);
          return { duplicate: false, outcome: "ignored_untracked_order" };
        }

        const record = mapSnapshotToRegistrationRecord(
          regSnap.id,
          regSnap.data() ?? {}
        );

        if (event === "payment.failed") {
          if (
            record.paymentStatus === "paid" ||
            record.registrationStatus === "paid"
          ) {
            writeLedger("ignored_already_paid", registrationId);
            return { duplicate: false, outcome: "ignored_already_paid" };
          }

          tx.update(regRef, {
            paymentStatus: "failed",
            updatedAt: FieldValue.serverTimestamp(),
          });
          writeLedger("marked_failed", registrationId);
          return { duplicate: false, outcome: "marked_failed" };
        }

        if (
          amountPaise !== record.pricing.totalAmountPaise ||
          currency !== record.pricing.currency
        ) {
          writeLedger("ignored_amount_mismatch", registrationId);
          return { duplicate: false, outcome: "ignored_amount_mismatch" };
        }

        if (
          record.paymentStatus === "paid" ||
          record.registrationStatus === "paid"
        ) {
          const outcome =
            record.addressStatus === "suspended"
              ? "ignored_already_paid"
              : "already_active";
          writeLedger(outcome, registrationId);
          return { duplicate: false, outcome };
        }

        tx.update(regRef, {
          registrationStatus: "paid",
          paymentStatus: "paid",
          addressStatus: "active",
          razorpayOrderId: record.razorpayOrderId ?? orderId,
          razorpayPaymentId: paymentId ?? record.razorpayPaymentId ?? null,
          paymentVerifiedVia: "webhook",
          mumbaiAddress:
            record.mumbaiAddress ?? resolveMumbaiAddress(registrationId),
          paidAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        });
        writeLedger("activated", registrationId);
        return { duplicate: false, outcome: "activated" };
      });
    },
  };
}

export function createRazorpayOrderHandler(
  getStore: () => PaymentStore = createFirestorePaymentStore,
  createOrder: RazorpayOrderClient = defaultCreateRazorpayOrder,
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

    const keyId = env.RAZORPAY_KEY_ID?.trim();
    const keySecret = env.RAZORPAY_KEY_SECRET?.trim();
    if (!keyId || !keySecret) {
      res.status(503).json({
        error: "Online payment is not configured yet. Please check back soon.",
      });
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

      if (
        record.paymentStatus === "paid" ||
        record.registrationStatus === "paid"
      ) {
        res.status(409).json({
          error: "Registration payment has already been completed.",
        });
        return;
      }

      const order = await createOrder({
        amountPaise: record.pricing.totalAmountPaise,
        currency: record.pricing.currency,
        receipt: record.registrationId,
        keyId,
        keySecret,
      });

      await store.saveRazorpayOrder({
        registrationId: record.registrationId,
        orderId: order.id,
        amountPaise: record.pricing.totalAmountPaise,
        currency: record.pricing.currency,
      });

      res.status(200).json({
        keyId,
        orderId: order.id,
        amountPaise: record.pricing.totalAmountPaise,
        currency: record.pricing.currency,
        registrationId: record.registrationId,
      });
    } catch (error) {
      if (error instanceof AlreadyPaidError) {
        res.status(409).json({
          error: "Registration payment has already been completed.",
        });
        return;
      }
      if (error instanceof RazorpayGatewayError) {
        res.status(502).json({
          error: "Unable to initiate Razorpay checkout right now.",
        });
        return;
      }
      res.status(500).json({ error: "Unable to create payment order." });
    }
  };
}

export function verifyRazorpayPaymentHandler(
  getStore: () => PaymentStore = createFirestorePaymentStore,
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

    const keySecret = env.RAZORPAY_KEY_SECRET?.trim();
    if (!keySecret) {
      res.status(503).json({
        error: "Payment verification is not configured yet.",
      });
      return;
    }

    const parsedBody = parseRequestBody(req.body);
    if (!parsedBody.ok) {
      res.status(400).json({ error: "Invalid JSON payload." });
      return;
    }

    const validation = validateVerifyPaymentInput(parsedBody.value);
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

      if (record.razorpayOrderId !== validation.data.razorpay_order_id) {
        res.status(400).json({
          error: "Order ID does not match the active registration order.",
        });
        return;
      }

      const signedPayload = `${validation.data.razorpay_order_id}|${validation.data.razorpay_payment_id}`;
      if (
        !verifyRazorpaySignatureHex(
          signedPayload,
          validation.data.razorpay_signature,
          keySecret
        )
      ) {
        res.status(400).json({
          error: "Invalid payment signature.",
        });
        return;
      }

      const updated = await store.activatePaymentFromCheckout({
        registrationId: record.registrationId,
        orderId: validation.data.razorpay_order_id,
        paymentId: validation.data.razorpay_payment_id,
        mumbaiAddress:
          record.mumbaiAddress ??
          formatMumbaiAddress(record.registrationId, env),
      });

      if (!updated) {
        res.status(404).json({
          error: "Registration not found or invalid access token.",
        });
        return;
      }

      res.status(200).json({
        registration: toSanitizedStatus(updated),
      });
    } catch (error) {
      if (error instanceof OrderMismatchError) {
        res.status(400).json({
          error: "Order ID does not match the active registration order.",
        });
        return;
      }
      res.status(500).json({ error: "Unable to verify payment right now." });
    }
  };
}

interface ParsedWebhookEvent {
  event: string;
  orderId: string | null;
  paymentId: string | null;
  amountPaise: number | null;
  currency: string | null;
}

function extractWebhookDetails(rawPayload: unknown): ParsedWebhookEvent | null {
  if (!rawPayload || typeof rawPayload !== "object" || Array.isArray(rawPayload)) {
    return null;
  }

  const root = rawPayload as Record<string, unknown>;
  const event = typeof root.event === "string" ? root.event.trim() : "";
  if (!event) {
    return null;
  }

  const payload =
    root.payload && typeof root.payload === "object"
      ? (root.payload as Record<string, unknown>)
      : {};
  const paymentWrapper =
    payload.payment && typeof payload.payment === "object"
      ? (payload.payment as Record<string, unknown>)
      : {};
  const paymentEntity =
    paymentWrapper.entity && typeof paymentWrapper.entity === "object"
      ? (paymentWrapper.entity as Record<string, unknown>)
      : {};
  const orderWrapper =
    payload.order && typeof payload.order === "object"
      ? (payload.order as Record<string, unknown>)
      : {};
  const orderEntity =
    orderWrapper.entity && typeof orderWrapper.entity === "object"
      ? (orderWrapper.entity as Record<string, unknown>)
      : {};

  const orderId =
    typeof orderEntity.id === "string"
      ? orderEntity.id
      : typeof paymentEntity.order_id === "string"
        ? paymentEntity.order_id
        : null;

  const paymentId =
    typeof paymentEntity.id === "string" ? paymentEntity.id : null;

  let amountPaise: number | null = null;
  if (event === "order.paid") {
    amountPaise =
      typeof orderEntity.amount_paid === "number"
        ? orderEntity.amount_paid
        : null;
  } else if (typeof paymentEntity.amount === "number") {
    amountPaise = paymentEntity.amount;
  }

  const currency =
    typeof orderEntity.currency === "string"
      ? orderEntity.currency
      : typeof paymentEntity.currency === "string"
        ? paymentEntity.currency
        : null;

  return {
    event,
    orderId,
    paymentId,
    amountPaise,
    currency,
  };
}

function resolveWebhookEventId(
  rawBody: Buffer,
  headerValue: string | undefined
): string {
  const sanitized = headerValue
    ?.trim()
    .replace(/[^A-Za-z0-9_-]/g, "_")
    .slice(0, 128);
  if (sanitized) {
    return sanitized;
  }
  return createHash("sha256").update(rawBody).digest("hex");
}

export function razorpayWebhookHandler(
  getStore: () => PaymentStore = createFirestorePaymentStore,
  env: Record<string, string | undefined> = process.env
) {
  return async (
    req: WebhookRequestLike,
    res: HttpResponseLike
  ): Promise<void> => {
    if (req.method !== "POST") {
      res.setHeader?.("Allow", "POST");
      res.status(405).json({ error: "Method Not Allowed" });
      return;
    }

    const webhookSecret = env.RAZORPAY_WEBHOOK_SECRET?.trim();
    if (!webhookSecret) {
      res.status(503).json({ error: "Webhook processing is not configured." });
      return;
    }

    const signature = getHeaderValue(req.headers, "x-razorpay-signature");
    if (!signature) {
      res.status(401).json({ error: "Missing webhook signature." });
      return;
    }

    if (!Buffer.isBuffer(req.rawBody)) {
      res.status(400).json({ error: "Raw request body is required." });
      return;
    }

    if (!verifyRazorpaySignatureHex(req.rawBody, signature, webhookSecret)) {
      res.status(401).json({ error: "Invalid webhook signature." });
      return;
    }

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(req.rawBody.toString("utf8"));
    } catch {
      res.status(400).json({ error: "Invalid JSON webhook payload." });
      return;
    }

    const details = extractWebhookDetails(parsedJson);
    if (!details) {
      res.status(400).json({ error: "Malformed webhook payload." });
      return;
    }

    const eventId = resolveWebhookEventId(
      req.rawBody,
      getHeaderValue(req.headers, "x-razorpay-event-id")
    );

    try {
      const store = getStore();
      const result = await store.processRazorpayWebhookEvent({
        eventId,
        event: details.event,
        orderId: details.orderId,
        paymentId: details.paymentId,
        amountPaise: details.amountPaise,
        currency: details.currency,
        resolveMumbaiAddress: (registrationId) =>
          formatMumbaiAddress(registrationId, env),
      });

      res.status(200).json({
        status: result.duplicate ? "already_processed" : result.outcome,
      });
    } catch {
      res.status(500).json({ error: "Unable to process webhook event." });
    }
  };
}
