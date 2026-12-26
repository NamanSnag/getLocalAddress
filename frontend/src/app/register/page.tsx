import type { Metadata } from "next";
import { RegistrationForm } from "@/components/RegistrationForm";
import {
  formatInrFromPaise,
  getRegistrationPricing,
  SITE_CONFIG,
} from "@/lib/siteConfig";

export const metadata: Metadata = {
  title: "Register",
  description:
    "Create your Get Local Address registration to proceed toward Mumbai address activation.",
};

export default function RegisterPage() {
  const pricing = getRegistrationPricing();

  return (
    <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-12">
      <div className="max-w-2xl">
        <p className="text-sm font-semibold uppercase tracking-wider text-sky-700">
          Step 1 of 2 · Registration
        </p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-900">
          Register for a Mumbai Local Address
        </h1>
        <p className="mt-2 text-base text-slate-600">
          Enter your details below to generate your Registration ID and status
          access token.
        </p>
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-[1.5fr_1fr]">
        <RegistrationForm />

        <aside className="space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-6">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-bold text-slate-900">
                Fee Summary
              </h2>
              <span className="rounded-full bg-sky-100 px-2.5 py-0.5 text-xs font-medium text-sky-900">
                INR + GST
              </span>
            </div>
            <dl className="mt-4 space-y-2 text-sm text-slate-700">
              <div className="flex justify-between">
                <dt>Base fee</dt>
                <dd className="font-medium">
                  {formatInrFromPaise(pricing.baseAmountPaise)}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt>GST ({pricing.gstPercent}%)</dt>
                <dd className="font-medium">
                  {formatInrFromPaise(pricing.gstAmountPaise)}
                </dd>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-bold text-slate-900">
                <dt>Total Payable</dt>
                <dd>{formatInrFromPaise(pricing.totalAmountPaise)}</dd>
              </div>
            </dl>
            <p className="mt-3 text-xs text-slate-500">
              Final amount is enforced server-side when creating your Razorpay
              order.
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6">
            <h2 className="text-lg font-bold text-slate-900">
              What Happens Next
            </h2>
            <ul className="mt-3 space-y-2 text-sm text-slate-600">
              <li>
                1. Your registration is saved securely in Cloud Firestore as{" "}
                <span className="font-medium text-slate-900">
                  pending payment
                </span>
                .
              </li>
              <li>
                2. Online Razorpay payment verification activates your Mumbai
                delivery address ({SITE_CONFIG.mumbaiHubPlaceholder.areaNote}).
              </li>
            </ul>
          </div>
        </aside>
      </div>
    </main>
  );
}
