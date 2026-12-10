import Link from "next/link";
import { Shield, UserRound } from "lucide-react";
import { Logo } from "@/components/layout/logo";
import { MobileNav } from "@/components/layout/mobile-nav";
import { NAV_LINKS } from "@/components/layout/nav-links";
import { Button } from "@/components/ui/button";
import { getSessionUser } from "@/lib/session";
import { SEASON } from "@/lib/season";

export async function SiteHeader() {
  const user = await getSessionUser();
  const account = user
    ? user.role === "admin"
      ? { href: "/admin", label: "Admin", icon: "admin" as const }
      : { href: "/auction", label: user.displayName ?? "My account", icon: "user" as const }
    : { href: "/login", label: "Sign in", icon: "user" as const };

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-ink/95 backdrop-blur supports-[backdrop-filter]:bg-ink/80">
      <div className="container-page flex h-16 items-center gap-4 lg:h-20">
        <Link href="/" className="flex shrink-0 items-center gap-3 rounded-lg" aria-label="BCL home">
          <Logo width={96} height={41} priority className="w-20 lg:w-24" />
          <span className="rounded-full bg-accent px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wider text-ink">
            {SEASON.season}
          </span>
        </Link>

        <nav aria-label="Main" className="ml-auto hidden lg:block">
          <ul className="flex items-center gap-1">
            {NAV_LINKS.map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  className="inline-flex min-h-11 items-center rounded-full px-4 text-sm font-semibold text-mist hover:bg-white/10 hover:text-white"
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div className="ml-auto flex items-center gap-2 lg:ml-2">
          <Link
            href={account.href}
            className="hidden min-h-11 items-center gap-2 rounded-full px-3 text-sm font-semibold text-lilac hover:bg-white/10 hover:text-white sm:inline-flex"
          >
            {account.icon === "admin" ? <Shield className="size-4" aria-hidden /> : <UserRound className="size-4" aria-hidden />}
            <span className="max-w-32 truncate">{account.label}</span>
          </Link>
          <Button asChild size="md" className="hidden sm:inline-flex">
            <Link href="/auction">Live Auction</Link>
          </Button>
          <MobileNav account={account} />
        </div>
      </div>
    </header>
  );
}
