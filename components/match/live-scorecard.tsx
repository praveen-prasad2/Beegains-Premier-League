"use client";

import { LiveBadge, Badge } from "@/components/ui/badge";
import { MatchAwards } from "@/components/match/match-awards";
import { TeamChip } from "@/components/match/team-chip";
import { RunComparison } from "@/components/match/run-comparison";
import { Scorecard } from "@/components/match/scorecard";
import { usePoll } from "@/lib/hooks/use-poll";
import { sideName, sideScore, sideTeam, STATUS_LABEL, type Side } from "@/lib/match-helpers";
import type { Match, Team } from "@/types";

/** Match header + scorecard, refreshed every few seconds while the match is live. */
export function LiveScorecard({ initial, teams }: { initial: Match; teams: Team[] }) {
  const isOver = initial.status === "completed" || initial.status === "abandoned";
  const { data } = usePoll<Match>(isOver ? null : `/api/live/matches?id=${encodeURIComponent(initial.id)}`, initial, 4000);
  const match = data ?? initial;
  const map = new Map(teams.map((t) => [t.id, t]));

  const side = (s: Side) => {
    const team = sideTeam(match, s, map);
    const name = sideName(match, s, map);
    const score = sideScore(match, s);
    return (
      <div className="flex items-center gap-4">
        <TeamChip initial={team?.initial ?? name.slice(0, 1)} color={team?.color} logo={team?.logo} size="lg" />
        <div className="min-w-0 flex-1">
          <p className="truncate font-heading text-3xl text-white sm:text-4xl">{name}</p>
        </div>
        <p className="text-right">
          {score ? (
            <>
              <span className="block font-heading text-4xl text-white">{score.score}</span>
              <span className="text-sm text-lilac">{score.overs}</span>
            </>
          ) : (
            <span className="text-lilac">Yet to bat</span>
          )}
        </p>
      </div>
    );
  };

  return (
    <div className="space-y-8">
      <section aria-label="Match summary" className="rounded-[var(--radius-card)] bg-royal p-5 sm:p-7">
        <div className="mb-5 flex flex-wrap items-center gap-3">
          {match.status === "live" ? <LiveBadge /> : <Badge variant="outline">{STATUS_LABEL[match.status]}</Badge>}
          <p className="text-sm text-mist">
            {match.date} · {match.venue} · {match.oversPerInnings} overs a side
          </p>
        </div>
        <div className="space-y-4">
          {side("home")}
          {side("away")}
        </div>
        {match.result ? (
          <p className="mt-5 rounded-xl bg-accent px-4 py-2 font-bold text-ink">{match.result.text}</p>
        ) : null}
      </section>
      <MatchAwards match={match} teams={map} />
      <RunComparison match={match} teams={map} />
      <Scorecard match={match} teams={map} />
    </div>
  );
}
