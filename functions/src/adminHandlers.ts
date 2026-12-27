import {
  FieldValue,
  getFirestore,
  type Query,
} from "firebase-admin/firestore";
import {
  AdminAuthError,
  verifyAdminBearerToken,
  type AdminIdentity,
} from "./adminAuth";
import type {
  AdminAuditLogEntry,
  AdminCustomerDetail,
  AdminCustomerSummary,
  AdminListCustomersInput,
  AdminRegistrationAction,
  AdminStateSnapshot,
  AdminSummaryCounts,
} from "./adminTypes";
import {
  validateAdminGetCustomerInput,
  validateAdminListCustomersInput,
  validateAdminUpdateRegistrationStatusInput,
} from "./adminValidation";
import { formatMumbaiAddress } from "./paymentHandlers";
import {
  applyCors,
  mapSnapshotToRegistrationRecord,
  parseRequestBody,
  toIsoString,
  type HttpRequestLike,
  type HttpResponseLike,
} from "./registrationHandlers";
import type { RegistrationRecord } from "./registrationTypes";

export class InvalidCursorError extends Error {
  constructor() {
    super("Invalid pagination cursor.");
  }
}

export class InvalidStateTransitionError extends Error {
  constructor(message: string) {
    super(message);
  }
}

export interface AdminListResult {
  customers: AdminCustomerSummary[];
  nextCursor: string | null;
  hasMore: boolean;
  summary: AdminSummaryCounts;
}

export interface AdminCustomerDetailResult {
  customer: AdminCustomerDetail;
  recentAuditLogs: AdminAuditLogEntry[];
}

export interface AdminUpdateResult {
  customer: AdminCustomerDetail;
  auditLog: AdminAuditLogEntry;
}

export interface AdminStore {
  listCustomers(input: AdminListCustomersInput): Promise<AdminListResult>;
  getCustomerDetail(
    registrationId: string
  ): Promise<AdminCustomerDetailResult | null>;
  updateRegistrationStatus(params: {
    registrationId: string;
    action: AdminRegistrationAction;
    adminAuditNote: string;
    adminUid: string;
    resolveMumbaiAddress: (registrationId: string) => string;
  }): Promise<AdminUpdateResult | null>;
}

export type VerifyAdminFn = (req: HttpRequestLike) => Promise<AdminIdentity>;

export function toAdminCustomerSummary(
  record: RegistrationRecord
): AdminCustomerSummary {
  return {
    registrationId: record.registrationId,
    fullName: record.fullName,
    email: record.email,
    phone: record.phone,
    registrationStatus: record.registrationStatus,
    paymentStatus: record.paymentStatus,
    addressStatus: record.addressStatus,
    mumbaiAddress: record.mumbaiAddress ?? null,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

export function toAdminCustomerDetail(
  record: RegistrationRecord
): AdminCustomerDetail {
  return {
    ...toAdminCustomerSummary(record),
    notes: record.notes,
    pricing: record.pricing,
    razorpayOrderId: record.razorpayOrderId ?? null,
    razorpayPaymentId: record.razorpayPaymentId ?? null,
    paymentVerifiedVia: record.paymentVerifiedVia ?? null,
    paidAt: record.paidAt ?? null,
  };
}

function mapAuditLogSnapshot(
  id: string,
  data: Record<string, unknown>
): AdminAuditLogEntry {
  return {
    logId: String(data.logId ?? id),
    adminUid: String(data.adminUid ?? ""),
    registrationId: String(data.registrationId ?? ""),
    action: data.action as AdminRegistrationAction,
    previousState: data.previousState as AdminStateSnapshot,
    nextState: data.nextState as AdminStateSnapshot,
    adminAuditNote: String(data.adminAuditNote ?? ""),
    createdAt: toIsoString(data.createdAt),
  };
}

export function createFirestoreAdminStore(): AdminStore {
  const db = getFirestore();

  return {
    async listCustomers({ limit, cursor, statusFilter }) {
      const registrationsCol = db.collection("registrations");

      let query: Query = registrationsCol;
      if (statusFilter !== "all") {
        query = query.where("registrationStatus", "==", statusFilter);
      }
      query = query.orderBy("createdAt", "desc");

      if (cursor) {
        const cursorSnap = await registrationsCol.doc(cursor).get();
        if (!cursorSnap.exists) {
          throw new InvalidCursorError();
        }
        const cursorStatus = cursorSnap.data()?.registrationStatus;
        if (statusFilter !== "all" && cursorStatus !== statusFilter) {
          throw new InvalidCursorError();
        }
        query = query.startAfter(cursorSnap);
      }

      const [pageSnap, totalSnap, paidSnap, pendingSnap, activeAddrSnap] =
        await Promise.all([
          query.limit(limit + 1).get(),
          registrationsCol.count().get(),
          registrationsCol
            .where("registrationStatus", "==", "paid")
            .count()
            .get(),
          registrationsCol
            .where("registrationStatus", "==", "pending_payment")
            .count()
            .get(),
          registrationsCol
            .where("addressStatus", "==", "active")
            .count()
            .get(),
        ]);

      const hasMore = pageSnap.docs.length > limit;
      const pageDocs = hasMore
        ? pageSnap.docs.slice(0, limit)
        : pageSnap.docs;

      const customers = pageDocs.map((docSnap) =>
        toAdminCustomerSummary(
          mapSnapshotToRegistrationRecord(docSnap.id, docSnap.data())
        )
      );
      const nextCursor =
        hasMore && customers.length > 0
          ? customers[customers.length - 1].registrationId
          : null;

      return {
        customers,
        nextCursor,
        hasMore,
        summary: {
          totalCount: totalSnap.data().count,
          paidCount: paidSnap.data().count,
          pendingPaymentCount: pendingSnap.data().count,
          activeAddressCount: activeAddrSnap.data().count,
        },
      };
    },

    async getCustomerDetail(registrationId) {
      const regRef = db.collection("registrations").doc(registrationId);
      const auditQuery = db
        .collection("admin_audit_logs")
        .where("registrationId", "==", registrationId)
        .orderBy("createdAt", "desc")
        .limit(20);

      const [regSnap, auditSnap] = await Promise.all([
        regRef.get(),
        auditQuery.get(),
      ]);
      if (!regSnap.exists || !regSnap.data()) {
        return null;
      }

      const record = mapSnapshotToRegistrationRecord(
        regSnap.id,
        regSnap.data() ?? {}
      );
      const recentAuditLogs = auditSnap.docs.map((docSnap) =>
        mapAuditLogSnapshot(docSnap.id, docSnap.data())
      );

      return {
        customer: toAdminCustomerDetail(record),
        recentAuditLogs,
      };
    },

    async updateRegistrationStatus({
      registrationId,
      action,
      adminAuditNote,
      adminUid,
      resolveMumbaiAddress,
    }) {
      const regRef = db.collection("registrations").doc(registrationId);
      const auditRef = db.collection("admin_audit_logs").doc();

      return db.runTransaction(async (tx) => {
        const regSnap = await tx.get(regRef);
        if (!regSnap.exists || !regSnap.data()) {
          return null;
        }

        const existing = mapSnapshotToRegistrationRecord(
          regSnap.id,
          regSnap.data() ?? {}
        );

        const previousState: AdminStateSnapshot = {
          registrationStatus: existing.registrationStatus,
          paymentStatus: existing.paymentStatus,
          addressStatus: existing.addressStatus,
        };

        let nextState: AdminStateSnapshot;
        let nextMumbaiAddress = existing.mumbaiAddress ?? null;
        let nextVerifiedVia = existing.paymentVerifiedVia ?? null;
        let nextPaidAt = existing.paidAt ?? null;
        const updatePayload: Record<string, unknown> = {
          updatedAt: FieldValue.serverTimestamp(),
        };

        if (action === "suspend_address") {
          if (existing.addressStatus !== "active") {
            throw new InvalidStateTransitionError(
              "Only an active Mumbai address can be suspended."
            );
          }
          nextState = {
            registrationStatus: existing.registrationStatus,
            paymentStatus: existing.paymentStatus,
            addressStatus: "suspended",
          };
          updatePayload.addressStatus = "suspended";
        } else if (action === "reactivate_address") {
          if (
            existing.addressStatus !== "suspended" ||
            existing.paymentStatus !== "paid"
          ) {
            throw new InvalidStateTransitionError(
              "Only a paid registration with a suspended address can be reactivated."
            );
          }
          nextState = {
            registrationStatus: existing.registrationStatus,
            paymentStatus: existing.paymentStatus,
            addressStatus: "active",
          };
          updatePayload.addressStatus = "active";
        } else {
          if (
            existing.paymentStatus === "paid" ||
            existing.registrationStatus === "paid"
          ) {
            throw new InvalidStateTransitionError(
              "Registration is already marked as paid."
            );
          }
          nextMumbaiAddress =
            existing.mumbaiAddress ?? resolveMumbaiAddress(registrationId);
          nextVerifiedVia = "manual_admin";
          nextPaidAt = new Date().toISOString();
          nextState = {
            registrationStatus: "paid",
            paymentStatus: "paid",
            addressStatus: "active",
          };
          updatePayload.registrationStatus = "paid";
          updatePayload.paymentStatus = "paid";
          updatePayload.addressStatus = "active";
          updatePayload.paymentVerifiedVia = "manual_admin";
          updatePayload.mumbaiAddress = nextMumbaiAddress;
          updatePayload.paidAt = FieldValue.serverTimestamp();
        }

        tx.update(regRef, updatePayload);
        tx.set(auditRef, {
          logId: auditRef.id,
          adminUid,
          registrationId,
          action,
          previousState,
          nextState,
          adminAuditNote,
          createdAt: FieldValue.serverTimestamp(),
        });

        const nowIso = new Date().toISOString();
        const updatedRecord: RegistrationRecord = {
          ...existing,
          ...nextState,
          mumbaiAddress: nextMumbaiAddress,
          paymentVerifiedVia: nextVerifiedVia,
          paidAt: nextPaidAt,
          updatedAt: nowIso,
        };

        return {
          customer: toAdminCustomerDetail(updatedRecord),
          auditLog: {
            logId: auditRef.id,
            adminUid,
            registrationId,
            action,
            previousState,
            nextState,
            adminAuditNote,
            createdAt: nowIso,
          },
        };
      });
    },
  };
}

function handleAdminAuthError(
  error: unknown,
  res: HttpResponseLike
): boolean {
  if (error instanceof AdminAuthError) {
    res.status(error.statusCode).json({ error: error.message });
    return true;
  }
  return false;
}

export function adminListCustomersHandler(
  getStore: () => AdminStore = createFirestoreAdminStore,
  verifyAdmin: VerifyAdminFn = (req) => verifyAdminBearerToken(req),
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

    try {
      await verifyAdmin(req);
    } catch (error) {
      if (handleAdminAuthError(error, res)) {
        return;
      }
      res.status(401).json({ error: "Authentication required." });
      return;
    }

    const parsedBody = parseRequestBody(req.body ?? {});
    if (!parsedBody.ok) {
      res.status(400).json({ error: "Invalid JSON payload." });
      return;
    }

    const validation = validateAdminListCustomersInput(parsedBody.value);
    if (!validation.ok) {
      res.status(400).json({ error: validation.error });
      return;
    }

    try {
      const result = await getStore().listCustomers(validation.data);
      res.status(200).json({
        customers: result.customers,
        nextCursor: result.nextCursor,
        hasMore: result.hasMore,
        summary: result.summary,
      });
    } catch (error) {
      if (error instanceof InvalidCursorError) {
        res.status(400).json({ error: error.message });
        return;
      }
      res.status(500).json({ error: "Unable to list customer registrations." });
    }
  };
}

export function adminGetCustomerHandler(
  getStore: () => AdminStore = createFirestoreAdminStore,
  verifyAdmin: VerifyAdminFn = (req) => verifyAdminBearerToken(req),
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

    try {
      await verifyAdmin(req);
    } catch (error) {
      if (handleAdminAuthError(error, res)) {
        return;
      }
      res.status(401).json({ error: "Authentication required." });
      return;
    }

    const parsedBody = parseRequestBody(req.body);
    if (!parsedBody.ok) {
      res.status(400).json({ error: "Invalid JSON payload." });
      return;
    }

    const validation = validateAdminGetCustomerInput(parsedBody.value);
    if (!validation.ok) {
      res.status(400).json({
        error: validation.error,
        fieldErrors: validation.fieldErrors,
      });
      return;
    }

    try {
      const detail = await getStore().getCustomerDetail(
        validation.data.registrationId
      );
      if (!detail) {
        res.status(404).json({ error: "Customer registration not found." });
        return;
      }
      res.status(200).json({
        customer: detail.customer,
        recentAuditLogs: detail.recentAuditLogs,
      });
    } catch {
      res.status(500).json({ error: "Unable to fetch customer details." });
    }
  };
}

export function adminUpdateRegistrationStatusHandler(
  getStore: () => AdminStore = createFirestoreAdminStore,
  verifyAdmin: VerifyAdminFn = (req) => verifyAdminBearerToken(req),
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

    let admin: AdminIdentity;
    try {
      admin = await verifyAdmin(req);
    } catch (error) {
      if (handleAdminAuthError(error, res)) {
        return;
      }
      res.status(401).json({ error: "Authentication required." });
      return;
    }

    const parsedBody = parseRequestBody(req.body);
    if (!parsedBody.ok) {
      res.status(400).json({ error: "Invalid JSON payload." });
      return;
    }

    const validation = validateAdminUpdateRegistrationStatusInput(
      parsedBody.value
    );
    if (!validation.ok) {
      res.status(400).json({
        error: validation.error,
        fieldErrors: validation.fieldErrors,
      });
      return;
    }

    try {
      const result = await getStore().updateRegistrationStatus({
        registrationId: validation.data.registrationId,
        action: validation.data.action,
        adminAuditNote: validation.data.adminAuditNote,
        adminUid: admin.uid,
        resolveMumbaiAddress: (id) => formatMumbaiAddress(id, env),
      });

      if (!result) {
        res.status(404).json({ error: "Customer registration not found." });
        return;
      }

      res.status(200).json({
        customer: result.customer,
        auditLog: result.auditLog,
      });
    } catch (error) {
      if (error instanceof InvalidStateTransitionError) {
        res.status(409).json({ error: error.message });
        return;
      }
      res
        .status(500)
        .json({ error: "Unable to update registration status right now." });
    }
  };
}
