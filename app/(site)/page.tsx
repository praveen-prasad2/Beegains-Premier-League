import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { SectionHeading } from "@/components/layout/section-heading";
import { MatchRow } from "@/components/match/match-row";
import { PointsTableView } from "@/components/match/points-table-view";
import { AuctionPreview } from "@/components/sections/auction-preview";
import { Hero } from "@/components/sections/hero";
import { StatsStrip } from "@/components/sections/stats-strip";
import { TeamsGrid } from "@/components/sections/teams-grid";
import { EmptyState } from "@/components/ui/empty-state";
import { getAuctionState, getMatches, getPlayers, getTeams, teamMap } from "@/lib/data";
import { computePointsTable } from "@/lib/points";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [teams, matches, players, auction] = await Promise.all([
    getTeams(),
    getMatches(),
    getPlayers(),
    getAuctionState(),
  ]);
  const map = teamMap(teams);
  const live = matches.find((m) => m.status === "live") ?? null;
  const next = matches.find((m) => m.status === "upcoming") ?? matches[matches.length - 1] ?? null;
  const table = computePointsTable(teams, matches);

  return (
    <>
      <Hero live={live} next={next} teams={teams} />
      <StatsStrip teams={teams.length} matches={matches.length} />
      <AuctionPreview initial={{ state: auction, players, teams }} />

      <section aria-label="Fixtures and points table" className="bg-ink">
        <div className="container-page grid gap-12 py-16 sm:py-20 lg:grid-cols-2">
          <div>
            <SectionHeading eyebrow="Season 1" title="Fixtures" id="fixtures-title">
              <Link href="/fixtures" className="inline-flex min-h-11 items-center gap-1.5 rounded font-semibold text-accent hover:underline">
                All fixtures <ArrowRight className="size-4" aria-hidden />
              </Link>
            </SectionHeading>
            {matches.length ? (
              <ul className="space-y-3" aria-labelledby="fixtures-title">
                {matches.map((m) => (
                  <MatchRow key={m.id} match={m} teams={map} />
                ))}
              </ul>
            ) : (
              <EmptyState>Fixtures will be announced soon.</EmptyState>
            )}
          </div>
          <div>
            <SectionHeading eyebrow="Standings" title="Points Table">
              <Link href="/points-table" className="inline-flex min-h-11 items-center gap-1.5 rounded font-semibold text-accent hover:underline">
                Full table <ArrowRight className="size-4" aria-hidden />
              </Link>
            </SectionHeading>
            <PointsTableView rows={table} caption="Season 1 points table" />
            <p className="mt-3 text-sm text-lilac">Win 2 pts · Tie or no result 1 pt · Sorted by points, then net run rate.</p>
          </div>
        </div>
      </section>

      <section aria-labelledby="teams-title" className="bg-royal">
        <div className="container-page py-16 sm:py-20">
          <SectionHeading eyebrow="Three franchises" title="Teams" id="teams-title" />
          <TeamsGrid teams={teams} />
        </div>
      </section>
    </>
  );
}
