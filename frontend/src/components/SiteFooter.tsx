import Link from "next/link";
import { SITE_CONFIG } from "@/lib/siteConfig";

export function SiteFooter() {
  return (
    <footer className="border-t border-slate-200 bg-white">
      <div className="mx-auto grid max-w-5xl gap-6 px-4 py-8 text-sm text-slate-600 sm:grid-cols-2 sm:px-6">
        <div>
          <p className="font-semibold text-slate-900">
            {SITE_CONFIG.brandName}
          </p>
          <p className="mt-1">{SITE_CONFIG.tagline}</p>
          <p className="mt-2 text-xs text-slate-500">
            {SITE_CONFIG.mumbaiHubPlaceholder.label} —{" "}
            {SITE_CONFIG.mumbaiHubPlaceholder.areaNote} (Placeholder until final
            client details).
          </p>
        </div>

        <div className="flex flex-col gap-2 sm:items-end">
          <p className="font-medium text-slate-800">
            Support (Placeholder): {SITE_CONFIG.supportPlaceholder.email}
          </p>
          <p className="text-xs text-slate-500">
            {SITE_CONFIG.supportPlaceholder.hours}
          </p>
          <div className="mt-1 flex gap-4">
            <Link href="/register" className="underline hover:text-slate-900">
              Register
            </Link>
            <Link href="/status" className="underline hover:text-slate-900">
              Check Status
            </Link>
            <Link href="/admin" className="underline hover:text-slate-900">
              Admin
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
