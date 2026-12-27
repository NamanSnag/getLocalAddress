"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import type { SanitizedRegistrationStatus } from "@/lib/registrationApi";
import { formatInrFromPaise } from "@/lib/siteConfig";

interface StatusCardProps {
  registration: SanitizedRegistrationStatus;
  statusToken?: string | null;
  isPaying?: boolean;
  paymentFeedback?: { type: "error" | "info"; message: string } | null;
  onStartPayment?: () => void;
}

function formatLabel(value: string): string {
  return value.replace(/_/g, " ").replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function getBadgeStyle(status: string): string {
  if (status === "paid" || status === "active") {
    return "bg-emerald-100 text-emerald-900";
  }
  if (status === "failed") {
    return "bg-rose-100 text-rose-900";
  }
  return "bg-amber-100 text-amber-900";
}

export function StatusCard({
  registration,
  statusToken,
  isPaying = false,
  paymentFeedback = null,
  onStartPayment,
}: StatusCardProps) {
  const addressId = useId();
  const [copyMessage, setCopyMessage] = useState("");
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastCopyMessageRef = useRef("");

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  async function handleCopyAddress() {
    if (!registration.mumbaiAddress) {
      return;
    }

    if (copyTimerRef.current) {
      clearTimeout(copyTimerRef.current);
    }

    let nextMessage = "Copied";
    try {
      await navigator.clipboard.writeText(registration.mumbaiAddress);
    } catch {
      nextMessage = "Copy failed";
    }

    if (nextMessage === lastCopyMessageRef.current) {
      nextMessage += "\u00A0";
    }
    lastCopyMessageRef.current = nextMessage;
    setCopyMessage(nextMessage);

    copyTimerRef.current = setTimeout(() => {
      setCopyMessage("");
    }, 2000);
  }

  const totalFormatted = formatInrFromPaise(
    registration.pricing.totalAmountPaise
  );
  const isPaidAndActive =
    registration.paymentStatus === "paid" &&
    registration.addressStatus === "active" &&
    Boolean(registration.mumbaiAddress);
  const isPaidAndSuspended =
    registration.paymentStatus === "paid" &&
    registration.addressStatus === "suspended";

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

        <span
          className={`rounded-full px-3 py-1 text-sm font-semibold ${getBadgeStyle(
            registration.registrationStatus
          )}`}
        >
          {formatLabel(registration.registrationStatus)}
        </span>
      </div>

      {statusToken ? (
        <div className="rounded-xl border border-sky-200 bg-sky-50 p-4 text-sm text-sky-950">
          <p className="font-semibold">
            Save your Registration ID &amp; Access Token
          </p>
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

      {isPaidAndActive ? (
        <div className="space-y-3 rounded-xl border border-emerald-300 bg-emerald-50 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-emerald-800">
                Active Mumbai Delivery Address
              </p>
              <p
                id={addressId}
                className="mt-1 text-base font-semibold text-slate-900"
              >
                {registration.mumbaiAddress}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopyAddress}
                className="inline-flex min-h-12 items-center justify-center rounded-lg border border-emerald-700 bg-white px-4 py-2 text-sm font-semibold text-emerald-900 transition-colors hover:bg-emerald-100"
              >
                Copy Address
              </button>
              <span
                role="status"
                className="min-w-14 text-xs font-semibold text-emerald-900"
              >
                {copyMessage}
              </span>
            </div>
          </div>
          <p className="text-xs text-emerald-900">
            Use this exact suite code and Mumbai address when placing orders for
            receiving at the hub.
          </p>
        </div>
      ) : isPaidAndSuspended ? (
        <div
          role="status"
          className="space-y-2 rounded-xl border border-rose-300 bg-rose-50 p-5"
        >
          <p className="text-xs font-semibold uppercase tracking-wide text-rose-800">
            Mumbai Delivery Address Suspended
          </p>
          <p className="text-sm text-rose-950">
            Your registration payment is complete, but your Mumbai delivery
            address is temporarily suspended. Please contact support for
            assistance.
          </p>
        </div>
      ) : (
        <div className="space-y-4 rounded-xl border border-slate-200 bg-slate-50 p-5">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Complete Payment to Activate Mumbai Address
            </h3>
            <p className="mt-1 text-sm text-slate-600">
              Pay {totalFormatted} securely via Razorpay. Your Mumbai delivery
              address activates automatically once our server verifies the
              payment signature.
            </p>
          </div>

          <div aria-live="polite">
            {paymentFeedback ? (
              <div
                role={paymentFeedback.type === "error" ? "alert" : "status"}
                className={`rounded-lg border px-4 py-3 text-sm font-medium ${
                  paymentFeedback.type === "error"
                    ? "border-rose-300 bg-rose-50 text-rose-900"
                    : "border-amber-300 bg-amber-50 text-amber-950"
                }`}
              >
                {paymentFeedback.message}
              </div>
            ) : null}
          </div>

          {onStartPayment && statusToken ? (
            <button
              type="button"
              disabled={isPaying}
              onClick={onStartPayment}
              className="inline-flex min-h-12 w-full items-center justify-center rounded-lg bg-sky-700 px-6 py-3 text-base font-semibold text-white transition-colors hover:bg-sky-800 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
            >
              {isPaying
                ? "Processing Payment..."
                : registration.paymentStatus === "failed"
                  ? `Retry Payment (${totalFormatted})`
                  : `Pay ${totalFormatted} & Activate Address`}
            </button>
          ) : null}
        </div>
      )}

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
            Registration Fee
            {registration.pricing.isPlaceholder ? " (Provisional)" : ""}
          </dt>
          <dd className="mt-1 font-semibold text-slate-900">
            {totalFormatted}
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
              (isPaidAndSuspended
                ? "Suspended — please contact support"
                : "Pending server-verified payment activation")}
          </dd>
        </div>
      </dl>
    </section>
  );
}
