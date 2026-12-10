import type { Metadata } from "next";
import Link from "next/link";
import { SectionHeading } from "@/components/layout/section-heading";
import { MatchRow } from "@/components/match/match-row";
import { EmptyState } from "@/components/ui/empty-state";
import { getMatches, getTeams, teamMap } from "@/lib/data";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Fixtures" };
export const dynamic = "force-dynamic";

const FILTERS = [
  { key: "all", label: "All" },
  { key: "upcoming", label: "Upcoming" },
  { key: "live", label: "Live" },
  { key: "completed", label: "Completed" },
] as const;

type Props = { searchParams: Promise<{ status?: string }> };

export default async function FixturesPage({ searchParams }: Props) {
  const { status } = await searchParams;
  const active = FILTERS.find((f) => f.key === status)?.key ?? "all";
  const [matches, teams] = await Promise.all([getMatches(), getTeams()]);
  const map = teamMap(teams);
  const shown = matches.filter((m) => {
    if (active === "all") return true;
    if (active === "completed") return m.status === "completed" || m.status === "abandoned";
    return m.status === active;
  });

  return (
    <div className="container-page py-10 sm:py-14">
      <SectionHeading as="h1" eyebrow="Season 1" title="Fixtures" />
      <nav aria-label="Filter fixtures" className="mb-6">
        <ul className="flex flex-wrap gap-2">
          {FILTERS.map((f) => (
            <li key={f.key}>
              <Link
                href={f.key === "all" ? "/fixtures" : `/fixtures?status=${f.key}`}
                aria-current={active === f.key ? "page" : undefined}
                className={cn(
                  "inline-flex min-h-11 items-center rounded-full px-5 text-sm font-bold",
                  active === f.key ? "bg-accent text-ink" : "bg-royal text-mist hover:bg-violet",
                )}
              >
                {f.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      {shown.length ? (
        <ul className="grid gap-4 md:grid-cols-2">
          {shown.map((m) => (
            <MatchRow key={m.id} match={m} teams={map} />
          ))}
        </ul>
      ) : (
        <EmptyState>
          {active === "live" ? "No match is live right now." : active === "all" ? "No fixtures yet." : `No ${active} matches.`}
        </EmptyState>
      )}
    </div>
  );
}
