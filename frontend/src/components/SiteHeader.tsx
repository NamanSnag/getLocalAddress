"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { SITE_CONFIG } from "@/lib/siteConfig";

const NAV_ITEMS = [
  { href: "/", label: "Home" },
  { href: "/register", label: "Register" },
  { href: "/status", label: "Check Status" },
] as const;

export function SiteHeader() {
  const pathname = usePathname();

  return (
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <Link
          href="/"
          className="inline-flex min-h-12 items-center text-lg font-bold tracking-tight text-slate-900"
        >
          {SITE_CONFIG.brandName}
        </Link>

        <nav aria-label="Primary">
          <ul className="flex flex-wrap items-center gap-2">
            {NAV_ITEMS.map((item) => {
              const isActive =
                item.href === "/"
                  ? pathname === "/"
                  : pathname === item.href ||
                    pathname.startsWith(`${item.href}/`);

              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={isActive ? "page" : undefined}
                    className={`inline-flex min-h-12 items-center rounded-lg px-3.5 py-2 text-sm transition-colors ${
                      isActive
                        ? "border-b-2 border-sky-700 bg-sky-50 font-semibold text-sky-900"
                        : "font-medium text-slate-700 hover:bg-slate-100 hover:text-slate-950"
                    }`}
                  >
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      </div>
    </header>
  );
}
