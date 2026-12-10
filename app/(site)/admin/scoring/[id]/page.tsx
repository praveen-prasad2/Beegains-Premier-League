import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { ScoringConsole } from "@/components/admin/scoring-console";
import { getMatch, getPlayers, getTeams, teamMap } from "@/lib/data";
import { sideName } from "@/lib/match-helpers";

export default async function ScoreMatchPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [match, teams, players] = await Promise.all([getMatch(id), getTeams(), getPlayers()]);
  if (!match) notFound();
  const map = teamMap(teams);
  return (
    <div>
      <Link href="/admin/scoring" className="mb-4 inline-flex min-h-11 items-center gap-2 rounded font-semibold text-accent hover:underline">
        <ArrowLeft className="size-4" aria-hidden /> All matches
      </Link>
      <h1 className="mb-6 font-heading text-4xl text-white sm:text-5xl">
        {match.label}: {sideName(match, "home", map)} vs {sideName(match, "away", map)}
      </h1>
      <ScoringConsole initial={match} teams={teams} players={players} />
    </div>
  );
}
