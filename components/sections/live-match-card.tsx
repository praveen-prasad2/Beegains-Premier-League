"use client";

import Link from "next/link";
import { MapPin } from "lucide-react";
import { Badge, LiveBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { TeamChip } from "@/components/match/team-chip";
import { usePoll } from "@/lib/hooks/use-poll";
import { sideName, sideScore, sideTeam, type Side } from "@/lib/match-helpers";
import type { Match, Team } from "@/types";

/** Shows the live match in real time, or the next fixture when nothing is live. */
export function LiveMatchCard({
  initialLive,
  nextMatch,
  teams,
}: {
  initialLive: Match | null;
  nextMatch: Match | null;
  teams: Team[];
}) {
  const live = usePoll<Match | null>("/api/live/matches?live=1", initialLive, 5000);
  const match = live.data ?? nextMatch;
  const map = new Map(teams.map((t) => [t.id, t]));
  const isLive = match?.status === "live";

  if (!match) {
    return (
      <div className="relative rounded-[var(--radius-card)] bg-white p-6 text-ink shadow-2xl">
        <p className="font-heading text-3xl">Fixtures coming soon</p>
        <p className="mt-2 text-ink/80">The Season 1 schedule will be announced here.</p>
      </div>
    );
  }

  const side = (s: Side) => {
    const team = sideTeam(match, s, map);
    const name = sideName(match, s, map);
    const score = sideScore(match, s);
    return (
      <div className="flex items-center gap-3 py-3">
        <TeamChip initial={team?.initial ?? name.slice(0, 1)} color={team?.color} logo={team?.logo} />
        <span className="min-w-0 flex-1 truncate text-lg font-bold">{name}</span>
        {score ? (
          <span className="text-right tabular-nums">
            <span className="block font-heading text-3xl">{score.score}</span>
            <span className="text-xs font-semibold text-ink/70">{score.overs}</span>
          </span>
        ) : (
          <span className="text-sm font-semibold text-ink/70">Yet to bat</span>
        )}
      </div>
    );
  };

  return (
    <article
      aria-label={isLive ? "Live match" : "Next match"}
      className="relative rounded-[var(--radius-card)] bg-white p-5 text-ink shadow-2xl sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        {isLive ? (
          <LiveBadge className="bg-ink text-white" />
        ) : (
          <Badge className="bg-ink text-white">Next match</Badge>
        )}
        <p className="flex items-center gap-1.5 text-sm font-semibold text-ink/80">
          <span className="font-extrabold text-ink">{match.label}</span>
          <span aria-hidden>·</span>
          <MapPin className="size-3.5" aria-hidden />
          {match.venue}
        </p>
      </div>
      <div className="mt-3 divide-y divide-ink/10">
        {side("home")}
        {side("away")}
      </div>
      <p className="mt-2 text-sm text-ink/80">
        {match.result?.text ?? (isLive ? "Match in progress" : match.date)}
      </p>
      <Button asChild variant="secondary" size="lg" className="mt-4 w-full">
        <Link href={`/matches/${match.id}`}>Open Full Scorecard</Link>
      </Button>
    </article>
  );
}
