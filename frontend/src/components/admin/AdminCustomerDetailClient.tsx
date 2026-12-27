"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useId, useState } from "react";
import {
  AdminApiError,
  adminGetCustomerRequest,
  adminUpdateRegistrationStatusRequest,
  type AdminAuditLogEntry,
  type AdminCustomerDetail,
  type AdminRegistrationAction,
} from "@/lib/adminApi";
import { formatInrFromPaise } from "@/lib/siteConfig";
import { AdminAuthGuard, type AdminSession } from "./AdminAuthGuard";

function formatBadge(value: string): string {
  return value.replace(/_/g, " ").replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function CustomerDetailContent({ session }: { session: AdminSession }) {
  const params = useParams<{ id: string }>();
  const noteId = useId();
  const rawId = typeof params.id === "string" ? params.id : "";
  const registrationId = rawId.trim().toUpperCase();

  const [customer, setCustomer] = useState<AdminCustomerDetail | null>(null);
  const [auditLogs, setAuditLogs] = useState<AdminAuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [auditNote, setAuditNote] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [updatingAction, setUpdatingAction] =
    useState<AdminRegistrationAction | null>(null);

  const loadCustomer = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const token = await session.getFreshIdToken();
      const res = await adminGetCustomerRequest(token, registrationId);
      setCustomer(res.customer);
      setAuditLogs(res.recentAuditLogs);
    } catch (err) {
      setError(
        err instanceof AdminApiError
          ? err.message
          : "Unable to load customer details."
      );
    } finally {
      setLoading(false);
    }
  }, [registrationId, session]);

  useEffect(() => {
    void loadCustomer();
  }, [loadCustomer]);

  async function handleAction(action: AdminRegistrationAction) {
    if (updatingAction || !customer) {
      return;
    }

    const trimmedNote = auditNote.trim();
    if (trimmedNote.length < 5 || trimmedNote.length > 500) {
      setActionError("Audit note must be between 5 and 500 characters.");
      setActionSuccess(null);
      return;
    }

    setUpdatingAction(action);
    setActionError(null);
    setActionSuccess(null);

    try {
      const token = await session.getFreshIdToken();
      const res = await adminUpdateRegistrationStatusRequest(token, {
        registrationId: customer.registrationId,
        action,
        adminAuditNote: trimmedNote,
      });
      setCustomer(res.customer);
      setAuditLogs((prev) => [res.auditLog, ...prev]);
      setAuditNote("");
      setActionSuccess(`Updated status via "${formatBadge(action)}".`);
    } catch (err) {
      setActionError(
        err instanceof AdminApiError
          ? err.message
          : "Unable to update customer status."
      );
    } finally {
      setUpdatingAction(null);
    }
  }

  return (
    <main className="mx-auto max-w-4xl space-y-8 px-4 py-10 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Link
          href="/admin"
          className="text-sm font-semibold text-sky-700 underline hover:text-sky-900"
        >
          ← Back to Admin Dashboard
        </Link>

        <button
          type="button"
          onClick={() => void session.signOutAdmin()}
          className="inline-flex min-h-12 items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-100"
        >
          Sign Out
        </button>
      </div>

      {loading ? (
        <div
          role="status"
          className="rounded-2xl border border-slate-200 bg-white p-8 text-sm text-slate-600"
        >
          Loading customer {registrationId}...
        </div>
      ) : error || !customer ? (
        <div
          role="alert"
          className="rounded-2xl border border-rose-300 bg-rose-50 p-6 text-sm font-medium text-rose-900"
        >
          ! {error ?? "Customer registration not found."}
        </div>
      ) : (
        <>
          <section className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 sm:p-8">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-sky-700">
                  Customer Record
                </p>
                <h1 className="mt-1 text-2xl font-bold text-slate-900">
                  {customer.registrationId} · {customer.fullName}
                </h1>
              </div>
              <span className="rounded-full bg-slate-100 px-3 py-1 text-sm font-semibold text-slate-900">
                {formatBadge(customer.addressStatus)}
              </span>
            </div>

            <dl className="grid gap-4 text-sm sm:grid-cols-2">
              <div className="rounded-xl border border-slate-200 p-4">
                <dt className="text-xs font-semibold uppercase text-slate-500">
                  Contact
                </dt>
                <dd className="mt-1 font-medium text-slate-900">
                  {customer.email}
                </dd>
                <dd className="mt-0.5 text-slate-700">{customer.phone}</dd>
                {customer.notes ? (
                  <dd className="mt-2 text-xs text-slate-600">
                    Notes: {customer.notes}
                  </dd>
                ) : null}
              </div>

              <div className="rounded-xl border border-slate-200 p-4">
                <dt className="text-xs font-semibold uppercase text-slate-500">
                  Payment &amp; Pricing
                </dt>
                <dd className="mt-1 font-medium text-slate-900">
                  {formatBadge(customer.paymentStatus)} (
                  {formatInrFromPaise(customer.pricing.totalAmountPaise)})
                </dd>
                <dd className="mt-0.5 text-xs text-slate-600">
                  Order: {customer.razorpayOrderId ?? "—"} · Payment:{" "}
                  {customer.razorpayPaymentId ?? "—"}
                </dd>
                <dd className="mt-0.5 text-xs text-slate-600">
                  Verified via: {customer.paymentVerifiedVia ?? "—"}
                </dd>
              </div>

              <div className="rounded-xl border border-slate-200 p-4 sm:col-span-2">
                <dt className="text-xs font-semibold uppercase text-slate-500">
                  Mumbai Delivery Address ({formatBadge(customer.addressStatus)})
                </dt>
                <dd className="mt-1 font-medium text-slate-900">
                  {customer.mumbaiAddress ?? "Not yet assigned"}
                </dd>
              </div>
            </dl>
          </section>

          <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 sm:p-8">
            <h2 className="text-lg font-bold text-slate-900">
              Admin Status Actions
            </h2>
            <p className="text-sm text-slate-600">
              Every action requires an audit note and writes an immutable entry
              to <code className="text-xs">admin_audit_logs</code>.
            </p>

            <div aria-live="polite">
              {actionError ? (
                <div
                  role="alert"
                  className="rounded-lg border border-rose-300 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-900"
                >
                  ! {actionError}
                </div>
              ) : actionSuccess ? (
                <div
                  role="status"
                  className="rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900"
                >
                  {actionSuccess}
                </div>
              ) : null}
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor={noteId}
                className="text-sm font-semibold text-slate-900"
              >
                Admin Audit Note (5–500 characters)
              </label>
              <textarea
                id={noteId}
                rows={3}
                maxLength={500}
                value={auditNote}
                onChange={(e) => {
                  setAuditNote(e.target.value);
                  setActionError(null);
                }}
                aria-invalid={actionError ? "true" : "false"}
                className="w-full rounded-lg border border-slate-400 bg-white px-3.5 py-2.5 text-base text-slate-900"
              />
            </div>

            <div className="flex flex-wrap gap-3">
              {customer.addressStatus === "active" ? (
                <button
                  type="button"
                  disabled={updatingAction !== null}
                  onClick={() => void handleAction("suspend_address")}
                  className="inline-flex min-h-12 items-center justify-center rounded-lg border border-rose-700 bg-rose-50 px-5 py-2.5 text-sm font-semibold text-rose-900 hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {updatingAction === "suspend_address"
                    ? "Suspending..."
                    : "Suspend Address"}
                </button>
              ) : null}

              {customer.addressStatus === "suspended" &&
              customer.paymentStatus === "paid" ? (
                <button
                  type="button"
                  disabled={updatingAction !== null}
                  onClick={() => void handleAction("reactivate_address")}
                  className="inline-flex min-h-12 items-center justify-center rounded-lg bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {updatingAction === "reactivate_address"
                    ? "Reactivating..."
                    : "Reactivate Address"}
                </button>
              ) : null}

              {customer.paymentStatus !== "paid" ? (
                <button
                  type="button"
                  disabled={updatingAction !== null}
                  onClick={() => void handleAction("manual_mark_paid")}
                  className="inline-flex min-h-12 items-center justify-center rounded-lg bg-sky-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-sky-800 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {updatingAction === "manual_mark_paid"
                    ? "Updating..."
                    : "Mark Paid & Activate Address"}
                </button>
              ) : null}
            </div>
          </section>

          <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 sm:p-8">
            <h2 className="text-lg font-bold text-slate-900">
              Recent Audit Logs
            </h2>
            {auditLogs.length === 0 ? (
              <p className="text-sm text-slate-600">
                No admin audit actions recorded yet.
              </p>
            ) : (
              <ul className="space-y-3 text-sm">
                {auditLogs.map((entry) => (
                  <li
                    key={entry.logId}
                    className="rounded-xl border border-slate-200 bg-slate-50 p-4"
                  >
                    <p className="font-semibold text-slate-900">
                      {formatBadge(entry.action)} ·{" "}
                      <span className="font-mono text-xs text-slate-600">
                        {entry.previousState.addressStatus} →{" "}
                        {entry.nextState.addressStatus}
                      </span>
                    </p>
                    <p className="mt-1 text-slate-700">{entry.adminAuditNote}</p>
                    <p className="mt-1 text-xs text-slate-500">
                      Admin UID: {entry.adminUid} ·{" "}
                      {entry.createdAt ?? "Just now"}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </main>
  );
}

export function AdminCustomerDetailClient() {
  return (
    <AdminAuthGuard>
      {(session) => <CustomerDetailContent session={session} />}
    </AdminAuthGuard>
  );
}
