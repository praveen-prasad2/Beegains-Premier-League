import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { TeamChip } from "@/components/match/team-chip";
import { Badge, LiveBadge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { sideName, sideScore, sideTeam, STATUS_LABEL } from "@/lib/match-helpers";
import { cn } from "@/lib/utils";
import type { Match, Team } from "@/types";

const STAGE: Record<Match["stage"], string> = { league: "League", semi: "Semi-final", final: "Final" };

/** Matches with scores and a clear next action for the scorer. */
export function MatchAdminList({ matches, teams }: { matches: Match[]; teams: Team[] }) {
  const map = new Map(teams.map((t) => [t.id, t]));
  if (matches.length === 0) return <EmptyState>No fixtures yet. Add them in Fixtures.</EmptyState>;
  return (
    <ul className="space-y-2">
      {matches.map((m) => {
        const ready = Boolean(m.homeTeamId && m.awayTeamId);
        const action =
          m.status === "live" ? "Continue scoring" : m.status === "upcoming" ? (ready ? "Start scoring" : "Teams TBC") : "Review";
        return (
          <li key={m.id}>
            <Link
              href={`/admin/scoring/${m.id}`}
              className={cn(
                "flex items-center gap-4 rounded-2xl bg-royal p-4 transition-colors hover:bg-violet",
                m.status === "live" && "ring-2 ring-flame",
              )}
            >
              <div className="w-20 shrink-0">
                <p className="font-heading text-xl text-white">{m.label.replace("Match ", "M")}</p>
                <p className="text-[11px] font-bold uppercase tracking-wider text-lilac">{STAGE[m.stage]}</p>
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                {(["home", "away"] as const).map((side) => {
                  const team = sideTeam(m, side, map);
                  const score = sideScore(m, side);
                  const won = m.result?.winnerTeamId && m.result.winnerTeamId === team?.id;
                  return (
                    <p key={side} className="flex items-center gap-2 text-sm">
                      {team ? <TeamChip initial={team.initial} color={team.color} logo={team.logo} size="sm" className="size-6" /> : null}
                      <span className={cn("truncate", won ? "font-bold text-white" : "text-mist")}>{sideName(m, side, map)}</span>
                      {score ? (
                        <span className="ml-auto shrink-0 tabular-nums text-white">
                          {score.score} <span className="text-xs text-lilac">{score.overs}</span>
                        </span>
                      ) : null}
                    </p>
                  );
                })}
                {m.result ? <p className="text-xs font-semibold text-accent">{m.result.text}</p> : null}
              </div>
              <div className="hidden shrink-0 flex-col items-end gap-2 sm:flex">
                {m.status === "live" ? <LiveBadge /> : <Badge variant="muted">{STATUS_LABEL[m.status]}</Badge>}
                <span className="text-xs font-semibold text-accent">{action}</span>
              </div>
              <ChevronRight className="size-5 shrink-0 text-lilac" aria-hidden />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
