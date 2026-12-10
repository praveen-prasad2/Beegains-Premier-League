import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Crown } from "lucide-react";
import { PlayerAvatar } from "@/components/auction/player-avatar";
import { TeamListDownload } from "@/components/sections/team-list-download";
import { EmptyState } from "@/components/ui/empty-state";
import { purseLeft } from "@/lib/auction";
import { getPlayers, getTeamBySlug } from "@/lib/data";
import { formatMoney, textOn } from "@/lib/utils";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const team = await getTeamBySlug((await params).slug);
  return { title: team?.name ?? "Team" };
}

export default async function TeamPage({ params }: Props) {
  const { slug } = await params;
  const [team, players] = await Promise.all([getTeamBySlug(slug), getPlayers()]);
  if (!team) notFound();

  const squad = players.filter((p) => p.status === "sold" && p.soldToTeamId === team.id);

  return (
    <>
      <section className="relative overflow-hidden" style={{ backgroundColor: team.color, color: textOn(team.color) }}>
        <span aria-hidden className="absolute -right-10 -top-16 size-72 rotate-12 rounded-[3rem] bg-white/15" />
        <div className="container-page relative py-10 sm:py-14">
          <Link href="/teams" className="mb-6 inline-flex min-h-11 items-center gap-2 rounded font-semibold hover:underline">
            <ArrowLeft className="size-4" aria-hidden /> All teams
          </Link>
          <div className="flex flex-wrap items-center gap-6">
            {team.logo ? (
              // eslint-disable-next-line @next/next/no-img-element -- static logo
              <img src={team.logo} alt="" aria-hidden className="size-28 object-contain drop-shadow-xl sm:size-36" />
            ) : (
              <span aria-hidden className="flex size-24 items-center justify-center rounded-3xl bg-white/20 font-heading text-7xl">
                {team.initial}
              </span>
            )}
            <div>
              <h1 className="font-heading text-5xl sm:text-7xl">{team.name}</h1>
              <p className="mt-2 flex items-center gap-2 text-lg">
                <Crown className="size-5" aria-hidden /> Captain: <strong>{team.captain || "[Captain]"}</strong>
              </p>
            </div>
          </div>
        </div>
      </section>

      <div className="container-page py-10 sm:py-14">
        <dl className="mb-8 grid grid-cols-3 gap-3 sm:max-w-xl">
          {[
            { label: "Purse", value: formatMoney(team.purse) },
            { label: "Spent", value: formatMoney(team.spent) },
            { label: "Left", value: formatMoney(purseLeft(team)) },
          ].map((s) => (
            <div key={s.label} className="rounded-2xl bg-royal p-4">
              <dt className="text-xs font-bold uppercase tracking-wider text-lilac">{s.label}</dt>
              <dd className="font-heading text-2xl text-white sm:text-3xl">{s.value}</dd>
            </div>
          ))}
        </dl>

        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-heading text-4xl text-white">Squad</h2>
          {squad.length ? <TeamListDownload teams={[team]} players={players} label="Download squad" /> : null}
        </div>
        {squad.length ? (
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {squad.map((p) => (
              <li key={p.id} className="flex items-center gap-4 rounded-2xl bg-royal p-4">
                <PlayerAvatar player={p} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-white">{p.name}</p>
                  <p className="text-sm text-lilac">{p.role}</p>
                </div>
                <p className="text-right">
                  <span className="block text-xs text-lilac">Bought for</span>
                  <span className="font-bold text-white">{formatMoney(p.soldPrice)}</span>
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState>No players bought yet. The squad fills up during the auction.</EmptyState>
        )}
      </div>
    </>
  );
}
