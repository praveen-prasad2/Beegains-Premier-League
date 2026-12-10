import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { LiveScorecard } from "@/components/match/live-scorecard";
import { getMatch, getTeams } from "@/lib/data";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const match = await getMatch((await params).id);
  return { title: match ? `${match.label} scorecard` : "Scorecard" };
}

export default async function MatchPage({ params }: Props) {
  const { id } = await params;
  const [match, teams] = await Promise.all([getMatch(id), getTeams()]);
  if (!match) notFound();

  return (
    <div className="container-page py-10 sm:py-14">
      <Link href="/fixtures" className="mb-4 inline-flex min-h-11 items-center gap-2 rounded font-semibold text-accent hover:underline">
        <ArrowLeft className="size-4" aria-hidden /> All fixtures
      </Link>
      <h1 className="mb-6 font-heading text-5xl text-white sm:text-6xl">{match.label}</h1>
      <LiveScorecard initial={match} teams={teams} />
    </div>
  );
}
