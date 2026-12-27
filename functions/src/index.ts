import { getApps, initializeApp } from "firebase-admin/app";
import { onRequest } from "firebase-functions/v2/https";
import {
  adminGetCustomerHandler,
  adminListCustomersHandler,
  adminUpdateRegistrationStatusHandler,
} from "./adminHandlers";
import {
  createRazorpayOrderHandler,
  razorpayWebhookHandler,
  verifyRazorpayPaymentHandler,
} from "./paymentHandlers";
import {
  createRegistrationHandler,
  getRegistrationStatusHandler,
} from "./registrationHandlers";

if (getApps().length === 0) {
  initializeApp();
}

export interface HealthRequest {
  method: string;
}

export interface HealthResponse {
  status: (code: number) => HealthResponse;
  json: (body: Record<string, unknown>) => void;
}

/**
 * Handles liveness checks without logging or exposing environment secrets or PII.
 */
export function healthHandler(req: HealthRequest, res: HealthResponse): void {
  if (req.method !== "GET") {
    res.status(405).json({ error: "Method Not Allowed" });
    return;
  }

  res.status(200).json({
    status: "ok",
    service: "get-local-address-functions",
    timestamp: new Date().toISOString(),
  });
}

export const health = onRequest(healthHandler);
export const createRegistration = onRequest(createRegistrationHandler());
export const getRegistrationStatus = onRequest(getRegistrationStatusHandler());
export const createRazorpayOrder = onRequest(createRazorpayOrderHandler());
export const verifyRazorpayPayment = onRequest(verifyRazorpayPaymentHandler());
export const razorpayWebhook = onRequest(razorpayWebhookHandler());
export const adminListCustomers = onRequest(adminListCustomersHandler());
export const adminGetCustomer = onRequest(adminGetCustomerHandler());
export const adminUpdateRegistrationStatus = onRequest(
  adminUpdateRegistrationStatusHandler()
);
