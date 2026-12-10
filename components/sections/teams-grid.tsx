import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { TeamListDownload } from "@/components/sections/team-list-download";
import { EmptyState } from "@/components/ui/empty-state";
import type { Player, Team } from "@/types";

/** Team cards. With `players`, each card gets a button to download that team's squad as an image. */
export function TeamsGrid({ teams, players }: { teams: Team[]; players?: Player[] }) {
  if (teams.length === 0) return <EmptyState>Teams will be announced soon.</EmptyState>;
  return (
    <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {teams.map((team) => (
        <li key={team.id} className="relative">
          <Link
            href={`/teams/${team.slug}`}
            className="group flex h-full flex-col overflow-hidden rounded-[var(--radius-card)] bg-royal transition-transform hover:-translate-y-1"
          >
            <div
              className="relative flex h-40 items-center justify-center overflow-hidden"
              style={{ backgroundColor: team.color }}
            >
              <span aria-hidden className="absolute -right-6 -top-10 size-36 rotate-12 rounded-3xl bg-white/15" />
              {team.logo ? (
                // eslint-disable-next-line @next/next/no-img-element -- static logo
                <img src={team.logo} alt="" aria-hidden className="relative size-36 object-contain drop-shadow-xl" />
              ) : (
                <span aria-hidden className="font-heading text-8xl text-white">{team.initial}</span>
              )}
            </div>
            <div className="flex flex-1 flex-col p-5">
              <h3 className="font-heading text-3xl text-white">{team.name}</h3>
              <p className="mt-1 text-mist">
                Captain: <span className="font-semibold text-white">{team.captain || "[Captain]"}</span>
              </p>
              <span className="mt-4 inline-flex items-center gap-1.5 font-semibold text-accent">
                View squad
                <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" aria-hidden />
              </span>
            </div>
          </Link>
          {players ? (
            <TeamListDownload
              teams={[team]}
              players={players}
              label={`Download ${team.name} squad`}
              compact
              className="absolute left-3 top-3"
            />
          ) : null}
        </li>
      ))}
    </ul>
  );
}
