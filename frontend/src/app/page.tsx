import Link from "next/link";
import {
  formatInrFromPaise,
  getRegistrationPricing,
  SITE_CONFIG,
} from "@/lib/siteConfig";

const STEPS = [
  {
    step: "1",
    title: "Register Online",
    description:
      "Submit your contact details to create a registration record and receive a unique Registration ID.",
  },
  {
    step: "2",
    title: "Complete Payment Verification",
    description:
      "Pay the registration fee securely via Razorpay with server-side HMAC signature and webhook verification.",
  },
  {
    step: "3",
    title: "Receive Your Mumbai Address",
    description:
      "Once payment is verified, your Mumbai local delivery address activates for parcel receiving and pickup.",
  },
] as const;

export default function HomePage() {
  const pricing = getRegistrationPricing();

  return (
    <main className="mx-auto max-w-5xl px-4 py-12 sm:px-6 sm:py-16">
      <section className="rounded-2xl border border-slate-200 bg-white p-8 shadow-xs sm:p-10">
        <p className="text-sm font-semibold uppercase tracking-wider text-sky-700">
          Mumbai Local Delivery Address Service
        </p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
          Get a Verified Local Delivery Address in Mumbai
        </h1>
        <p className="mt-4 max-w-2xl text-base leading-relaxed text-slate-600">
          {SITE_CONFIG.tagline} Register online in under two minutes and track
          your activation status anytime.
        </p>

        <div className="mt-8 flex flex-wrap gap-3">
          <Link
            href="/register"
            className="inline-flex min-h-12 items-center justify-center rounded-lg bg-sky-700 px-6 py-3 text-base font-semibold text-white transition-colors hover:bg-sky-800"
          >
            Start Registration
          </Link>
          <Link
            href="/status"
            className="inline-flex min-h-12 items-center justify-center rounded-lg border border-slate-300 bg-white px-6 py-3 text-base font-semibold text-slate-800 transition-colors hover:bg-slate-100"
          >
            Check Registration Status
          </Link>
        </div>
      </section>

      <section aria-labelledby="how-it-works-heading" className="mt-12">
        <h2
          id="how-it-works-heading"
          className="text-2xl font-bold tracking-tight text-slate-900"
        >
          How It Works
        </h2>
        <div className="mt-6 grid gap-6 sm:grid-cols-3">
          {STEPS.map((item) => (
            <div
              key={item.step}
              className="rounded-xl border border-slate-200 bg-white p-6"
            >
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-sky-100 text-sm font-bold text-sky-900">
                {item.step}
              </span>
              <h3 className="mt-4 text-lg font-semibold text-slate-900">
                {item.title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                {item.description}
              </p>
            </div>
          ))}
        </div>
      </section>

      <section
        aria-labelledby="pricing-heading"
        className="mt-12 grid gap-6 sm:grid-cols-2"
      >
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex items-center justify-between gap-2">
            <h2
              id="pricing-heading"
              className="text-xl font-bold text-slate-900"
            >
              Registration Fee
            </h2>
            <span className="rounded-full bg-sky-100 px-2.5 py-1 text-xs font-medium text-sky-900">
              One-Time Setup
            </span>
          </div>
          <dl className="mt-4 space-y-2 text-sm text-slate-700">
            <div className="flex justify-between">
              <dt>Base registration fee</dt>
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
            Amount is enforced server-side when creating your Razorpay order.
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="text-xl font-bold text-slate-900">
            Mumbai Receiving Hub
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-slate-600">
            {SITE_CONFIG.mumbaiHubPlaceholder.areaNote}
          </p>
          <p className="mt-2 text-xs text-slate-500">
            Your exact Mumbai delivery address and customer code are issued only
            after server-side payment verification.
          </p>
        </div>
      </section>
    </main>
  );
}
