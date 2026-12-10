import Link from "next/link";
import { CalendarDays, ChevronRight, MapPin } from "lucide-react";
import { LiveBadge, Badge } from "@/components/ui/badge";
import { TeamChip } from "@/components/match/team-chip";
import { sideName, sideScore, sideTeam, STATUS_LABEL, type Side } from "@/lib/match-helpers";
import { cn } from "@/lib/utils";
import type { Match, Team } from "@/types";

export function MatchRow({ match, teams, className }: { match: Match; teams: Map<string, Team>; className?: string }) {
  const side = (s: Side) => {
    const team = sideTeam(match, s, teams);
    const score = sideScore(match, s);
    const name = sideName(match, s, teams);
    return (
      <div className="flex items-center gap-3">
        <TeamChip initial={team?.initial ?? name.slice(0, 1)} color={team?.color} logo={team?.logo} size="sm" />
        <span className="min-w-0 flex-1 truncate font-semibold text-white">{name}</span>
        {score ? (
          <span className="tabular-nums text-mist">
            <span className="font-bold text-white">{score.score}</span>{" "}
            <span className="text-xs text-lilac">({score.overs})</span>
          </span>
        ) : null}
      </div>
    );
  };

  return (
    <li>
      <Link
        href={`/matches/${match.id}`}
        className={cn(
          "group block rounded-2xl bg-royal p-4 transition-colors hover:bg-violet sm:p-5",
          match.status === "live" && "ring-2 ring-accent",
          className,
        )}
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <span className="font-display text-lg font-extrabold uppercase italic text-accent">{match.label}</span>
          {match.status === "live" ? (
            <LiveBadge />
          ) : (
            <Badge variant={match.status === "upcoming" ? "outline" : "muted"}>{STATUS_LABEL[match.status]}</Badge>
          )}
        </div>
        <div className="space-y-2">
          {side("home")}
          {side("away")}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-lilac">
          <span className="inline-flex items-center gap-1.5">
            <CalendarDays className="size-3.5" aria-hidden />
            {match.date}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <MapPin className="size-3.5" aria-hidden />
            {match.venue}
          </span>
          <ChevronRight className="ml-auto size-4 text-lilac transition-transform group-hover:translate-x-0.5" aria-hidden />
        </div>
        {match.result ? <p className="mt-2 text-sm font-semibold text-mist">{match.result.text}</p> : null}
      </Link>
    </li>
  );
}
