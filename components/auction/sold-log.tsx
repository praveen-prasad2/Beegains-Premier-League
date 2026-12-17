import { EmptyState } from "@/components/ui/empty-state";
import { formatMoney } from "@/lib/utils";
import type { Player, Team } from "@/types";

export function SoldLog({ players, teamById }: { players: Player[]; teamById: Map<string, Team> }) {
  const done = players
    .filter((p) => p.status === "sold" || p.status === "unsold")
    .sort((a, b) => (b.resolvedAt ?? 0) - (a.resolvedAt ?? 0));

  return (
    <section aria-labelledby="sold-title" className="rounded-[var(--radius-card)] bg-royal p-5">
      <h2 id="sold-title" className="font-display text-xl font-extrabold uppercase italic text-white">
        Sold Players
      </h2>
      {done.length === 0 ? (
        <EmptyState className="mt-4 py-6">No players sold yet.</EmptyState>
      ) : (
        <ol className="mt-4 max-h-96 space-y-2 overflow-y-auto pr-1">
          {done.map((p) => {
            const team = p.soldToTeamId ? teamById.get(p.soldToTeamId) : null;
            return (
              <li key={p.id} className="flex items-center gap-3 rounded-xl bg-ink/50 px-3 py-2.5">
                <span
                  aria-hidden
                  className="size-3 shrink-0 rounded-full ring-1 ring-white/50"
                  style={{ backgroundColor: team?.color ?? "#d0c5e6" }}
                />
                <span className="min-w-0 flex-1 truncate font-semibold text-white">{p.name}</span>
                {p.status === "sold" ? (
                  <span className="text-right text-sm text-mist">
                    {p.acquiredBy === "icon" ? <span className="mr-1 font-bold text-cream">CAPTAIN</span> : null}
                    {team?.name ?? "Team"} · <span className="font-bold text-white">{formatMoney(p.soldPrice)}</span>
                  </span>
                ) : (
                  <span className="text-sm font-semibold text-lilac">Unsold</span>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
