import { Crown } from "lucide-react";
import { TeamChip } from "@/components/match/team-chip";
import { teamIcon } from "@/lib/auction";
import type { Player, Team } from "@/types";

/** Each team's captain: the team's Captain field (Admin -> Teams), else its icon player. */
export function IconPlayers({ players, teams }: { players: Player[]; teams: Team[] }) {
  if (!teams.some((t) => t.captain?.trim()) && !players.some((p) => p.isIcon)) return null;
  return (
    <section aria-label="Captains" className="flex flex-wrap items-center gap-x-6 gap-y-3 rounded-2xl bg-royal px-4 py-3">
      <span className="text-xs font-bold uppercase tracking-[0.2em] text-accent">Captains</span>
      {teams.map((t) => (
        <span key={t.id} className="flex items-center gap-2 text-sm text-mist">
          <TeamChip initial={t.initial} color={t.color} logo={t.logo} size="sm" />
          <span>
            <span className="flex items-center gap-1 font-semibold text-white">
              <Crown className="size-3.5 text-accent" aria-hidden />
              {t.captain?.trim() || teamIcon(players, t.id)?.name || "Not assigned"}
            </span>
            <span className="text-xs">{t.name}</span>
          </span>
        </span>
      ))}
    </section>
  );
}
