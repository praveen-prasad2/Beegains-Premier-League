import Link from "next/link";
import { Gavel } from "lucide-react";
import { Logo } from "@/components/layout/logo";
import { LiveMatchCard } from "@/components/sections/live-match-card";
import { Button } from "@/components/ui/button";
import { SEASON } from "@/lib/season";
import type { Match, Team } from "@/types";

export function Hero({ live, next, teams }: { live: Match | null; next: Match | null; teams: Team[] }) {
  return (
    <section aria-labelledby="hero-title" className="relative overflow-hidden bg-violet">
      {/* Decorative blocks; they never sit behind text (contrast). */}
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <div className="absolute -bottom-24 right-[30%] hidden size-56 rotate-[24deg] rounded-[2.5rem] bg-accent lg:block" />
        <div className="absolute bottom-16 right-6 size-24 -rotate-12 rounded-3xl bg-flame lg:right-10" />
      </div>

      <div className="container-page relative grid items-center gap-10 py-12 sm:py-16 lg:grid-cols-[1.15fr_1fr] lg:gap-16 lg:py-24">
        <div>
          <p className="inline-flex rounded-full border border-mist/40 bg-ink/40 px-4 py-1.5 text-xs font-bold uppercase tracking-[0.18em] text-mist">
            {SEASON.season} · {SEASON.edition}
          </p>
          <Logo width={280} height={112} priority className="mt-6 block w-48 sm:w-64" />
          <h1 id="hero-title" className="mt-6 font-heading text-5xl text-white sm:text-7xl xl:text-8xl">
            Beegains Cricket League
          </h1>
          <p className="mt-5 max-w-xl text-lg text-mist">{SEASON.intro}</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button asChild size="lg">
              <Link href="/auction">
                <Gavel aria-hidden />
                Enter the Auction
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link href="/fixtures">View Fixtures</Link>
            </Button>
          </div>
        </div>

        <div className="relative mx-auto w-full max-w-md lg:max-w-none">
          {/* Orange ring behind the card only, on two-column layouts. */}
          <div
            aria-hidden
            className="pointer-events-none absolute -right-28 top-1/2 hidden size-[30rem] -translate-y-1/2 rounded-full border-[3.25rem] border-accent lg:block"
          />
          <div className="relative">
            <LiveMatchCard initialLive={live} nextMatch={next} teams={teams} />
          </div>
        </div>
      </div>
    </section>
  );
}
