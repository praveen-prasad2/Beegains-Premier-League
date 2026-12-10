"use client";

import Link from "next/link";
import { Menu } from "lucide-react";
import { NAV_LINKS } from "@/components/layout/nav-links";
import { Button } from "@/components/ui/button";
import { Sheet, SheetClose, SheetContent, SheetTrigger } from "@/components/ui/sheet";

export function MobileNav({ account }: { account: { href: string; label: string } }) {
  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Open menu">
          <Menu className="!size-6" />
        </Button>
      </SheetTrigger>
      <SheetContent title="Menu">
        <nav aria-label="Mobile">
          <ul className="flex flex-col gap-1">
            {[...NAV_LINKS, account].map((link) => (
              <li key={link.href}>
                <SheetClose asChild>
                  <Link
                    href={link.href}
                    className="flex min-h-12 items-center rounded-xl px-4 font-display text-xl font-extrabold uppercase italic text-white hover:bg-white/10"
                  >
                    {link.label}
                  </Link>
                </SheetClose>
              </li>
            ))}
          </ul>
        </nav>
        <SheetClose asChild>
          <Button asChild size="lg" className="mt-auto">
            <Link href="/auction">Live Auction</Link>
          </Button>
        </SheetClose>
      </SheetContent>
    </Sheet>
  );
}
