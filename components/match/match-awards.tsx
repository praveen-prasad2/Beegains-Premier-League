import { TeamChip } from "@/components/match/team-chip";
import { matchAwards } from "@/lib/ratings";
import { cn } from "@/lib/utils";
import type { Match, Team } from "@/types";

/** MVP, best batter, best bowler and best fielder of a finished match. Shows nothing until there is a result. */
export function MatchAwards({ match, teams }: { match: Match; teams: Map<string, Team> }) {
  const awards = matchAwards(match);
  if (awards.length === 0) return null;
  return (
    <section aria-labelledby="awards-title">
      <h2 id="awards-title" className="mb-4 font-heading text-3xl text-white">
        Match awards
      </h2>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {awards.map((a) => {
          const team = teams.get(a.teamId);
          const mvp = a.key === "mvp";
          return (
            <li key={a.key} className={cn("rounded-[var(--radius-card)] p-5", mvp ? "bg-accent text-ink" : "bg-royal text-white")}>
              <p className={cn("text-xs font-bold uppercase tracking-[0.2em]", !mvp && "text-cream")}>{a.title}</p>
              <div className="mt-3 flex items-center gap-3">
                <TeamChip initial={team?.initial ?? "?"} color={team?.color} logo={team?.logo} />
                <div className="min-w-0">
                  <p className="truncate font-heading text-3xl">{a.name}</p>
                  <p className={cn("text-sm", mvp ? "font-semibold" : "text-mist")}>{a.detail}</p>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
