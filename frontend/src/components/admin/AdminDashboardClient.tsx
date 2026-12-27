"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
} from "react";
import {
  AdminApiError,
  adminListCustomersRequest,
  type AdminCustomerSummary,
  type AdminStatusFilter,
  type AdminSummaryCounts,
} from "@/lib/adminApi";
import { REGISTRATION_ID_REGEX } from "@/lib/registrationValidation";
import { AdminAuthGuard, type AdminSession } from "./AdminAuthGuard";

function formatBadge(value: string): string {
  return value.replace(/_/g, " ").replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function DashboardContent({ session }: { session: AdminSession }) {
  const router = useRouter();
  const baseId = useId();
  const [statusFilter, setStatusFilter] = useState<AdminStatusFilter>("all");
  const [pageSize, setPageSize] = useState<number>(25);
  const [cursorStack, setCursorStack] = useState<Array<string | null>>([null]);
  const [customers, setCustomers] = useState<AdminCustomerSummary[]>([]);
  const [summary, setSummary] = useState<AdminSummaryCounts>({
    totalCount: 0,
    paidCount: 0,
    pendingPaymentCount: 0,
    activeAddressCount: 0,
  });
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [jumpId, setJumpId] = useState("");
  const [jumpError, setJumpError] = useState<string | null>(null);

  const currentCursor = cursorStack[cursorStack.length - 1] ?? null;
  const requestSeqRef = useRef(0);

  const loadCustomers = useCallback(async () => {
    const reqId = ++requestSeqRef.current;
    setLoading(true);
    setError(null);
    try {
      const token = await session.getFreshIdToken();
      const res = await adminListCustomersRequest(token, {
        limit: pageSize,
        cursor: currentCursor,
        statusFilter,
      });
      if (requestSeqRef.current !== reqId) {
        return;
      }
      setCustomers(res.customers);
      setSummary(res.summary);
      setNextCursor(res.nextCursor);
      setHasMore(res.hasMore);
    } catch (err) {
      if (requestSeqRef.current !== reqId) {
        return;
      }
      setError(
        err instanceof AdminApiError
          ? err.message
          : "Unable to load customer registrations."
      );
    } finally {
      if (requestSeqRef.current === reqId) {
        setLoading(false);
      }
    }
  }, [currentCursor, pageSize, session, statusFilter]);

  useEffect(() => {
    void loadCustomers();
  }, [loadCustomers]);

  function handleJumpSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalized = jumpId.trim().toUpperCase();
    if (!REGISTRATION_ID_REGEX.test(normalized)) {
      setJumpError("Enter a valid Registration ID (e.g. GLA-ABCD2345).");
      return;
    }
    setJumpError(null);
    router.push(`/admin/customers/${normalized}`);
  }

  const filterId = `${baseId}-status-filter`;
  const pageSizeId = `${baseId}-page-size`;
  const jumpInputId = `${baseId}-jump-id`;
  const tableCaptionId = `${baseId}-table-caption`;

  return (
    <main className="mx-auto max-w-6xl space-y-8 px-4 py-10 sm:px-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-sm font-semibold uppercase tracking-wider text-sky-700">
            Operations Overview
          </p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-900">
            Admin Customer Dashboard
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Signed in as{" "}
            <span className="font-medium text-slate-900">
              {session.email ?? "Admin"}
            </span>
          </p>
        </div>

        <button
          type="button"
          onClick={() => void session.signOutAdmin()}
          className="inline-flex min-h-12 items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-100"
        >
          Sign Out
        </button>
      </div>

      <section
        aria-label="Operational Summary"
        className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-semibold uppercase text-slate-500">
            Total Registrations
          </p>
          <p className="mt-2 text-3xl font-bold text-slate-900">
            {summary.totalCount}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-semibold uppercase text-slate-500">
            Paid Customers
          </p>
          <p className="mt-2 text-3xl font-bold text-emerald-700">
            {summary.paidCount}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-semibold uppercase text-slate-500">
            Pending Payment
          </p>
          <p className="mt-2 text-3xl font-bold text-amber-700">
            {summary.pendingPaymentCount}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-semibold uppercase text-slate-500">
            Active Addresses
          </p>
          <p className="mt-2 text-3xl font-bold text-sky-700">
            {summary.activeAddressCount}
          </p>
        </div>
      </section>

      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-wrap items-end gap-4">
            <div className="flex flex-col gap-1">
              <label
                htmlFor={filterId}
                className="text-xs font-semibold uppercase text-slate-600"
              >
                Status Filter
              </label>
              <select
                id={filterId}
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value as AdminStatusFilter);
                  setCursorStack([null]);
                }}
                className="min-h-12 rounded-lg border border-slate-400 bg-white px-3 text-sm text-slate-900"
              >
                <option value="all">All Registrations</option>
                <option value="paid">Paid</option>
                <option value="pending_payment">Pending Payment</option>
              </select>
            </div>

            <div className="flex flex-col gap-1">
              <label
                htmlFor={pageSizeId}
                className="text-xs font-semibold uppercase text-slate-600"
              >
                Page Size
              </label>
              <select
                id={pageSizeId}
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setCursorStack([null]);
                }}
                className="min-h-12 rounded-lg border border-slate-400 bg-white px-3 text-sm text-slate-900"
              >
                <option value={10}>10</option>
                <option value={25}>25</option>
                <option value={50}>50</option>
              </select>
            </div>
          </div>

          <form
            onSubmit={handleJumpSubmit}
            noValidate
            className="flex flex-wrap items-end gap-2"
          >
            <div className="flex flex-col gap-1">
              <label
                htmlFor={jumpInputId}
                className="text-xs font-semibold uppercase text-slate-600"
              >
                Open by Registration ID
              </label>
              <input
                id={jumpInputId}
                type="text"
                placeholder="GLA-ABCD2345"
                value={jumpId}
                onChange={(e) => {
                  setJumpId(e.target.value);
                  setJumpError(null);
                }}
                autoCorrect="off"
                autoCapitalize="characters"
                spellCheck={false}
                className="min-h-12 rounded-lg border border-slate-400 bg-white px-3 text-base text-slate-900"
              />
            </div>
            <button
              type="submit"
              className="inline-flex min-h-12 items-center justify-center rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
            >
              Open
            </button>
          </form>
        </div>

        {jumpError ? (
          <p role="alert" className="text-sm font-medium text-rose-700">
            Error: {jumpError}
          </p>
        ) : null}

        <div aria-live="polite">
          {error ? (
            <div
              role="alert"
              className="rounded-lg border border-rose-300 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-900"
            >
              ! {error}
            </div>
          ) : null}
        </div>

        {loading ? (
          <div
            role="status"
            className="py-8 text-center text-sm text-slate-600"
          >
            Loading customer registrations...
          </div>
        ) : customers.length === 0 ? (
          <div className="py-8 text-center text-sm text-slate-600">
            No customer registrations match this filter.
          </div>
        ) : (
          <div
            tabIndex={0}
            role="region"
            aria-labelledby={tableCaptionId}
            className="overflow-x-auto"
          >
            <table className="w-full min-w-[640px] border-collapse text-left text-sm">
              <caption id={tableCaptionId} className="sr-only">
                Customer registrations list
              </caption>
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-600">
                <tr>
                  <th scope="col" className="px-4 py-3 font-semibold">
                    Registration ID
                  </th>
                  <th scope="col" className="px-4 py-3 font-semibold">
                    Customer
                  </th>
                  <th scope="col" className="px-4 py-3 font-semibold">
                    Phone
                  </th>
                  <th scope="col" className="px-4 py-3 font-semibold">
                    Payment
                  </th>
                  <th scope="col" className="px-4 py-3 font-semibold">
                    Address
                  </th>
                  <th scope="col" className="px-4 py-3 font-semibold">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {customers.map((customer) => (
                  <tr key={customer.registrationId} className="hover:bg-slate-50">
                    <th
                      scope="row"
                      className="whitespace-nowrap px-4 py-3 font-mono text-xs font-semibold text-slate-900"
                    >
                      {customer.registrationId}
                    </th>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">
                        {customer.fullName}
                      </p>
                      <p className="text-xs text-slate-600">{customer.email}</p>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-slate-700">
                      {customer.phone}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-slate-700">
                      {formatBadge(customer.paymentStatus)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-slate-700">
                      {formatBadge(customer.addressStatus)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <Link
                        href={`/admin/customers/${customer.registrationId}`}
                        className="font-semibold text-sky-700 underline hover:text-sky-900"
                      >
                        Manage
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex items-center justify-between border-t border-slate-200 pt-4 text-sm">
          <button
            type="button"
            disabled={cursorStack.length <= 1 || loading}
            onClick={() =>
              setCursorStack((prev) => (prev.length > 1 ? prev.slice(0, -1) : prev))
            }
            className="inline-flex min-h-12 items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2 font-semibold text-slate-800 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Previous
          </button>

          <span className="text-xs text-slate-500">
            Page {cursorStack.length}
          </span>

          <button
            type="button"
            disabled={!hasMore || !nextCursor || loading}
            onClick={() => {
              if (nextCursor) {
                setCursorStack((prev) => [...prev, nextCursor]);
              }
            }}
            className="inline-flex min-h-12 items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2 font-semibold text-slate-800 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Next
          </button>
        </div>
      </section>
    </main>
  );
}

export function AdminDashboardClient() {
  return (
    <AdminAuthGuard>
      {(session) => <DashboardContent session={session} />}
    </AdminAuthGuard>
  );
}
