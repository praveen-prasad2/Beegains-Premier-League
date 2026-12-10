import Link from "next/link";
import { ArrowRight, CalendarDays, Gavel, MonitorPlay, Radio, Trophy } from "lucide-react";
import { MatchAdminList } from "@/components/admin/match-admin-list";
import { PageHeader } from "@/components/admin/page-header";
import { TeamChip } from "@/components/match/team-chip";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { purseLeft } from "@/lib/auction";
import { getAuctionState, getMatches, getPlayers, getTeams, teamMap } from "@/lib/data";
import { sideName } from "@/lib/match-helpers";
import { computePointsTable } from "@/lib/points";
import { formatMoney } from "@/lib/utils";

export default async function AdminHome() {
  const [teams, players, matches, auction] = await Promise.all([getTeams(), getPlayers(), getMatches(), getAuctionState()]);
  const map = teamMap(teams);
  const sold = players.filter((p) => p.status === "sold").length;
  const done = matches.filter((m) => m.status === "completed" || m.status === "abandoned").length;
  const live = matches.find((m) => m.status === "live") ?? null;
  const next = live ?? matches.find((m) => m.status === "upcoming") ?? null;
  const leader = computePointsTable(teams, matches)[0];
  const auctionLabel = { not_started: "Not started", live: "Live", paused: "Paused", completed: "Completed" }[auction.status];

  return (
    <div className="space-y-8">
      <PageHeader
        title="Overview"
        description="Everything for match day in one place."
        actions={
          <Button asChild variant="outline">
            <Link href="/live" target="_blank">
              <MonitorPlay aria-hidden /> Open live screen
            </Link>
          </Button>
        }
      />

      <section aria-label="At a glance" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Tile icon={Gavel} label="Auction" value={auctionLabel} href="/admin/auction" action="Run auction">
          <Progress value={sold} max={players.length} />
          <p className="mt-1 text-xs text-lilac">
            {sold} of {players.length} players sold
          </p>
        </Tile>
        <Tile icon={CalendarDays} label="Matches" value={`${done} / ${matches.length} done`} href="/admin/fixtures" action="Fixtures">
          <Progress value={done} max={matches.length} />
          <p className="mt-1 text-xs text-lilac">{live ? `${live.label} is live` : "No match live"}</p>
        </Tile>
        <Tile icon={Radio} label={live ? "Live now" : "Next match"} value={next ? next.label : "All done"} href={next ? `/admin/scoring/${next.id}` : "/admin/scoring"} action={live ? "Keep scoring" : "Score it"}>
          <p className="text-sm text-mist">{next ? `${sideName(next, "home", map)} v ${sideName(next, "away", map)}` : "Every fixture has a result."}</p>
        </Tile>
        <Tile icon={Trophy} label="Top of the table" value={leader && leader.played ? leader.team.name : "—"} href="/points-table" action="Points table">
          <p className="text-sm text-mist">{leader && leader.played ? `${leader.points} pts from ${leader.played}` : "No results yet"}</p>
        </Tile>
      </section>

      <div className="grid gap-6 xl:grid-cols-[1.5fr_1fr]">
        <section aria-labelledby="matches-title">
          <div className="mb-3 flex items-center justify-between">
            <h2 id="matches-title" className="font-display text-xl font-extrabold uppercase italic text-white">
              Matches
            </h2>
            <Link href="/admin/scoring" className="text-sm font-semibold text-accent hover:underline">
              All scoring
            </Link>
          </div>
          <MatchAdminList matches={matches} teams={teams} />
        </section>

        <section aria-labelledby="teams-title">
          <h2 id="teams-title" className="mb-3 font-display text-xl font-extrabold uppercase italic text-white">
            Teams
          </h2>
          <ul className="space-y-2">
            {teams.map((t) => (
              <li key={t.id} className="flex items-center gap-3 rounded-2xl bg-royal p-3">
                <TeamChip initial={t.initial} color={t.color} logo={t.logo} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-white">{t.name}</p>
                  <p className="text-xs text-lilac">
                    {t.playerIds.length} player{t.playerIds.length === 1 ? "" : "s"} · {formatMoney(purseLeft(t))} left
                  </p>
                </div>
                {auction.leadingTeamId === t.id ? <Badge variant="accent">Leading bid</Badge> : null}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}

function Tile({
  icon: Icon,
  label,
  value,
  href,
  action,
  children,
}: {
  icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  label: string;
  value: string;
  href: string;
  action: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col rounded-[var(--radius-card)] bg-royal p-5">
      <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.15em] text-lilac">
        <Icon className="size-4 text-accent" aria-hidden /> {label}
      </p>
      <p className="mt-2 truncate font-heading text-3xl text-white">{value}</p>
      <div className="mt-2 flex-1">{children}</div>
      <Link href={href} className="mt-4 inline-flex min-h-11 items-center gap-1.5 self-start rounded font-semibold text-accent hover:underline">
        {action} <ArrowRight className="size-4" aria-hidden />
      </Link>
    </div>
  );
}

function Progress({ value, max }: { value: number; max: number }) {
  const pct = max ? Math.round((value / max) * 100) : 0;
  return (
    <div className="h-2 overflow-hidden rounded-full bg-white/10" role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={max}>
      <div className="h-full rounded-full bg-accent" style={{ width: `${pct}%` }} />
    </div>
  );
}
