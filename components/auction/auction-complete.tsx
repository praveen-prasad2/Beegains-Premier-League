import { PartyPopper } from "lucide-react";
import { TeamChip } from "@/components/match/team-chip";
import { purseLeft } from "@/lib/auction";
import { formatMoney } from "@/lib/utils";
import type { Player, Team } from "@/types";

export function AuctionComplete({ players, teams }: { players: Player[]; teams: Team[] }) {
  const unsold = players.filter((p) => p.status === "unsold");
  return (
    <section aria-labelledby="complete-title" className="space-y-6">
      <div className="flex items-center gap-4 rounded-[var(--radius-card)] bg-accent p-6 text-ink">
        <PartyPopper className="size-10 shrink-0" aria-hidden />
        <div>
          <h2 id="complete-title" className="font-heading text-4xl sm:text-5xl">Auction complete</h2>
          <p className="font-semibold">Here are the final squads for Season 1.</p>
        </div>
      </div>
      <div className="grid gap-5 md:grid-cols-3">
        {teams.map((team) => {
          const squad = players.filter((p) => p.status === "sold" && p.soldToTeamId === team.id);
          return (
            <article key={team.id} className="rounded-[var(--radius-card)] bg-royal p-5">
              <header className="flex items-center gap-3">
                <TeamChip initial={team.initial} color={team.color} logo={team.logo} />
                <div>
                  <h3 className="font-heading text-2xl text-white">{team.name}</h3>
                  <p className="text-xs text-lilac">
                    Spent {formatMoney(team.spent)} · Left {formatMoney(purseLeft(team))}
                  </p>
                </div>
              </header>
              {squad.length ? (
                <ul className="mt-4 space-y-2">
                  {squad.map((p) => (
                    <li key={p.id} className="flex justify-between gap-3 rounded-xl bg-ink/50 px-3 py-2">
                      <span>
                        <span className="font-semibold text-white">{p.name}</span>
                        <span className="block text-xs text-lilac">{p.role}</span>
                      </span>
                      <span className="font-bold text-white">{formatMoney(p.soldPrice)}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-4 text-lilac">No players bought.</p>
              )}
            </article>
          );
        })}
      </div>
      {unsold.length ? (
        <p className="text-mist">
          <span className="font-semibold text-white">Unsold:</span> {unsold.map((p) => p.name).join(", ")}
        </p>
      ) : null}
    </section>
  );
}
