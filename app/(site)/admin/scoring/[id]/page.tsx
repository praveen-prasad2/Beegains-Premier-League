import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/admin/page-header";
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
      <Link href="/admin/scoring" className="mb-2 inline-flex min-h-11 items-center gap-2 rounded text-sm font-semibold text-accent hover:underline">
        <ArrowLeft className="size-4" aria-hidden /> All matches
      </Link>
      <PageHeader
        title={`${match.label}: ${sideName(match, "home", map)} v ${sideName(match, "away", map)}`}
        description={`${match.date} · ${match.venue}`}
      />
      <ScoringConsole initial={match} teams={teams} players={players} />
    </div>
  );
}
