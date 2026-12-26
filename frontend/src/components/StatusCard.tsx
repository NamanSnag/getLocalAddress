import Link from "next/link";
import type { SanitizedRegistrationStatus } from "@/lib/registrationApi";
import { formatInrFromPaise } from "@/lib/siteConfig";

interface StatusCardProps {
  registration: SanitizedRegistrationStatus;
  statusToken?: string | null;
}

function formatLabel(value: string): string {
  return value.replace(/_/g, " ").replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export function StatusCard({ registration, statusToken }: StatusCardProps) {
  return (
    <section
      aria-labelledby="status-summary-heading"
      className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-sky-700">
            Registration Record
          </p>
          <h2
            id="status-summary-heading"
            className="mt-1 text-2xl font-bold text-slate-900"
          >
            {registration.registrationId}
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Registered for {registration.displayName}
          </p>
        </div>

        <span className="rounded-full bg-amber-100 px-3 py-1 text-sm font-semibold text-amber-900">
          {formatLabel(registration.registrationStatus)}
        </span>
      </div>

      {statusToken ? (
        <div className="rounded-xl border border-sky-200 bg-sky-50 p-4 text-sm text-sky-950">
          <p className="font-semibold">Save your Registration ID &amp; Access Token</p>
          <p className="mt-1 text-xs text-sky-900">
            Keep these details private to check your status later on{" "}
            <Link href="/status" className="underline">
              Check Status
            </Link>
            .
          </p>
          <p className="mt-2 break-all rounded-md bg-white px-3 py-2 font-mono text-xs text-slate-800">
            {statusToken}
          </p>
        </div>
      ) : null}

      <dl className="grid gap-4 text-sm sm:grid-cols-2">
        <div className="rounded-xl border border-slate-200 p-4">
          <dt className="text-xs font-medium uppercase text-slate-500">
            Contact (Masked)
          </dt>
          <dd className="mt-1 font-medium text-slate-900">
            {registration.maskedEmail}
          </dd>
          <dd className="mt-0.5 text-slate-700">{registration.maskedPhone}</dd>
        </div>

        <div className="rounded-xl border border-slate-200 p-4">
          <dt className="text-xs font-medium uppercase text-slate-500">
            Payment &amp; Address State
          </dt>
          <dd className="mt-1 font-medium text-slate-900">
            Payment: {formatLabel(registration.paymentStatus)}
          </dd>
          <dd className="mt-0.5 text-slate-700">
            Address: {formatLabel(registration.addressStatus)}
          </dd>
        </div>

        <div className="rounded-xl border border-slate-200 p-4">
          <dt className="text-xs font-medium uppercase text-slate-500">
            Fee Estimate{" "}
            {registration.pricing.isPlaceholder ? "(Placeholder)" : ""}
          </dt>
          <dd className="mt-1 font-semibold text-slate-900">
            {formatInrFromPaise(registration.pricing.totalAmountPaise)}
          </dd>
          <dd className="mt-0.5 text-xs text-slate-600">
            Base {formatInrFromPaise(registration.pricing.baseAmountPaise)} +{" "}
            {registration.pricing.gstPercent}% GST (
            {formatInrFromPaise(registration.pricing.gstAmountPaise)})
          </dd>
        </div>

        <div className="rounded-xl border border-slate-200 p-4">
          <dt className="text-xs font-medium uppercase text-slate-500">
            Mumbai Delivery Address
          </dt>
          <dd className="mt-1 font-medium text-slate-900">
            {registration.mumbaiAddress ??
              "Pending server-verified payment activation"}
          </dd>
        </div>
      </dl>

      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
        <p className="font-semibold text-slate-900">
          Next Step: Razorpay Checkout (Phase 1 Day 4–5)
        </p>
        <p className="mt-1">
          Online payment checkout and server-side HMAC verification will be
          enabled here next. Once payment is verified, your active Mumbai
          delivery address will appear automatically.
        </p>
      </div>
    </section>
  );
}
