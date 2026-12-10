"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarDays, ExternalLink, Gavel, LayoutDashboard, Radio, Shirt, Users } from "lucide-react";
import { cn } from "@/lib/utils";

const LINKS = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard },
  { href: "/admin/auction", label: "Auction", icon: Gavel },
  { href: "/admin/scoring", label: "Scoring", icon: Radio },
  { href: "/admin/fixtures", label: "Fixtures", icon: CalendarDays },
  { href: "/admin/teams", label: "Teams", icon: Shirt },
  { href: "/admin/players", label: "Players", icon: Users },
];

/** Vertical sidebar on large screens, a scrolling tab bar on small ones. */
export function AdminNav() {
  const path = usePathname();
  return (
    <nav aria-label="Admin">
      <ul className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1 lg:mx-0 lg:flex-col lg:overflow-visible lg:px-0 lg:pb-0">
        {LINKS.map(({ href, label, icon: Icon }) => {
          const active = href === "/admin" ? path === "/admin" : path.startsWith(href);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-11 items-center gap-3 whitespace-nowrap rounded-xl px-3 text-sm font-semibold transition-colors",
                  active ? "bg-accent text-ink" : "text-mist hover:bg-white/10 hover:text-white",
                )}
              >
                <Icon className="size-4 shrink-0" aria-hidden />
                {label}
              </Link>
            </li>
          );
        })}
        <li className="lg:mt-2 lg:border-t lg:border-white/10 lg:pt-2">
          <Link
            href="/live"
            target="_blank"
            className="flex min-h-11 items-center gap-3 whitespace-nowrap rounded-xl px-3 text-sm font-semibold text-mist hover:bg-white/10 hover:text-white"
          >
            <ExternalLink className="size-4 shrink-0" aria-hidden />
            Live screen
            <span className="sr-only">(opens in a new tab)</span>
          </Link>
        </li>
      </ul>
    </nav>
  );
}
