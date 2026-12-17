"use client";

import { useMemo, useState } from "react";
import { Crown, Search } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import { cn, formatMoney, initials, isTeamCaptain, textOn } from "@/lib/utils";
import type { Player, Team } from "@/types";

type Filter = "all" | "icons" | "unsold" | string; // string = team id

/** Every player as a photo card, with team filters and a name search. */
export function PlayersGallery({ players, teams }: { players: Player[]; teams: Team[] }) {
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const teamById = useMemo(() => new Map(teams.map((t) => [t.id, t])), [teams]);
  const teamOf = (p: Player) => (p.status === "sold" && p.soldToTeamId ? teamById.get(p.soldToTeamId) ?? null : null);
  const isCaptain = (p: Player) => isTeamCaptain(p, teamOf(p));

  const sorted = useMemo(
    () => [...players].sort((a, b) => Number(isCaptain(b)) - Number(isCaptain(a)) || a.draw - b.draw || a.order - b.order),
    [players, teamById],
  );
  const shown = sorted.filter((p) => {
    if (query && !p.name.toLowerCase().includes(query.trim().toLowerCase())) return false;
    if (filter === "icons") return isCaptain(p);
    if (filter === "unsold") return !teamOf(p);
    if (filter !== "all") return teamOf(p)?.id === filter;
    return true;
  });

  const chips: { key: Filter; label: string; count: number; color?: string }[] = [
    { key: "all", label: "All", count: players.length },
    ...teams.map((t) => ({ key: t.id, label: t.name, count: players.filter((p) => teamOf(p)?.id === t.id).length, color: t.color })),
    { key: "icons", label: "Captains", count: players.filter(isCaptain).length },
    { key: "unsold", label: "Not in a team yet", count: players.filter((p) => !teamOf(p)).length },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div role="group" aria-label="Filter players" className="flex flex-wrap gap-2">
          {chips.map((c) => (
            <button
              key={c.key}
              type="button"
              aria-pressed={filter === c.key}
              onClick={() => setFilter(c.key)}
              className={cn(
                "inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-sm font-bold transition-colors",
                filter === c.key ? "bg-accent text-ink" : "bg-royal text-mist hover:bg-violet",
              )}
            >
              {c.color ? <span aria-hidden className="size-2.5 rounded-full ring-1 ring-white/50" style={{ backgroundColor: c.color }} /> : null}
              {c.label}
              <span className={cn("text-xs", filter === c.key ? "text-ink/70" : "text-lilac")}>{c.count}</span>
            </button>
          ))}
        </div>
        <label className="relative block w-full lg:w-72">
          <span className="sr-only">Search players</span>
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-lilac" aria-hidden />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by name"
            className="min-h-11 w-full rounded-full border border-lilac/30 bg-night pl-10 pr-4 text-sm text-white placeholder:text-lilac/70 focus-visible:border-accent focus-visible:outline-2 focus-visible:outline-accent"
          />
        </label>
      </div>

      <p className="text-sm text-lilac" aria-live="polite">
        Showing {shown.length} of {players.length} players
      </p>

      {shown.length === 0 ? (
        <EmptyState>No players match.</EmptyState>
      ) : (
        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {shown.map((p) => (
            <li key={p.id}>
              <PlayerCard player={p} team={teamOf(p)} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function PlayerCard({ player, team }: { player: Player; team: Team | null }) {
  const color = team?.color ?? "#573499";
  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-[var(--radius-card)] bg-royal ring-1 ring-white/5 transition-transform hover:-translate-y-1">
      <div className="relative aspect-[4/5] overflow-hidden" style={{ backgroundColor: color }}>
        {player.photoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- photos are already resized on upload
          <img src={player.photoUrl} alt={player.name} loading="lazy" className="size-full object-cover transition-transform duration-300 group-hover:scale-105" />
        ) : (
          <div className="flex size-full flex-col items-center justify-center gap-2" style={{ color: textOn(color) }}>
            <span aria-hidden className="font-heading text-6xl opacity-90 sm:text-7xl">
              {initials(player.name)}
            </span>
            <span className="text-[11px] font-bold uppercase tracking-wider opacity-70">Photo coming soon</span>
          </div>
        )}
        {team?.logo ? (
          // eslint-disable-next-line @next/next/no-img-element -- small static logo
          <img src={team.logo} alt="" aria-hidden className="absolute bottom-2 right-2 size-12 object-contain drop-shadow-lg" />
        ) : null}
        {isTeamCaptain(player, team) ? (
          <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-accent px-2.5 py-1 text-[11px] font-extrabold uppercase tracking-wider text-ink">
            <Crown className="size-3" aria-hidden /> Captain
          </span>
        ) : null}
      </div>
      <div className="h-1.5" style={{ backgroundColor: color }} aria-hidden />
      <div className="flex flex-1 flex-col p-4">
        <h3 className="truncate font-heading text-2xl text-white">{player.name}</h3>
        <p className="text-sm text-lilac">{player.role}</p>
        <div className="mt-3 flex items-end justify-between gap-2 text-sm">
          <span className="truncate font-semibold text-mist">{team ? team.name : "Not in a team yet"}</span>
          <span className="shrink-0 text-xs text-lilac">
            {team ? (player.soldPrice ? formatMoney(player.soldPrice) : "") : player.isIcon ? "" : `Draw ${player.draw}`}
          </span>
        </div>
      </div>
    </article>
  );
}
