import { TeamChip } from "@/components/match/team-chip";
import { EmptyState } from "@/components/ui/empty-state";
import { SEASON } from "@/lib/season";
import { purseLeft } from "@/lib/auction";
import { cn, formatMoney } from "@/lib/utils";
import type { Player, Team } from "@/types";

export function TeamPurses({
  teams,
  players,
  leadingTeamId,
}: {
  teams: Team[];
  players: Player[];
  leadingTeamId: string | null;
}) {
  return (
    <section aria-labelledby="purses-title" className="rounded-[var(--radius-card)] bg-royal p-5">
      <h2 id="purses-title" className="font-display text-xl font-extrabold uppercase italic text-white">
        Team Purses
      </h2>
      {teams.length === 0 ? <EmptyState className="mt-4 py-6">No teams yet.</EmptyState> : null}
      <ul className="mt-4 space-y-3">
        {teams.map((team) => {
          const bought = players.filter((p) => p.status === "sold" && p.soldToTeamId === team.id).length;
          const left = purseLeft(team);
          const pct = team.purse ? Math.max(0, Math.min(100, (left / team.purse) * 100)) : 0;
          return (
            <li
              key={team.id}
              className={cn("rounded-2xl bg-ink/50 p-3", leadingTeamId === team.id && "ring-2 ring-accent")}
            >
              <div className="flex items-center gap-3">
                <TeamChip initial={team.initial} color={team.color} logo={team.logo} size="sm" />
                <span className="flex-1 font-semibold text-white">{team.name}</span>
                <span className="text-right">
                  <span className="block font-heading text-2xl text-white">{formatMoney(left)}</span>
                  <span className="text-xs text-lilac">
                    {bought} / {SEASON.playersPerSide} players
                  </span>
                </span>
              </div>
              <div
                className="mt-2 h-2 overflow-hidden rounded-full bg-white/10"
                role="meter"
                aria-label={`${team.name} purse left`}
                aria-valuemin={0}
                aria-valuemax={team.purse}
                aria-valuenow={left}
              >
                <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: team.color }} />
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
