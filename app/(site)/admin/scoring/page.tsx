import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { Badge, LiveBadge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { getMatches, getTeams, teamMap } from "@/lib/data";
import { sideName, STATUS_LABEL } from "@/lib/match-helpers";

export default async function AdminScoringPage() {
  const [matches, teams] = await Promise.all([getMatches(), getTeams()]);
  const map = teamMap(teams);
  return (
    <div>
      <h1 className="mb-2 font-heading text-5xl text-white">Live scoring</h1>
      <p className="mb-6 text-mist">Pick a match to score it ball by ball. The scorecard and points table update for everyone instantly.</p>
      {matches.length === 0 ? (
        <EmptyState>No fixtures yet.</EmptyState>
      ) : (
        <ul className="space-y-3">
          {matches.map((m) => (
            <li key={m.id}>
              <Link href={`/admin/scoring/${m.id}`} className="flex min-h-16 items-center gap-4 rounded-2xl bg-royal p-4 hover:bg-violet">
                <span className="flex-1">
                  <span className="block font-semibold text-white">
                    {m.label}: {sideName(m, "home", map)} vs {sideName(m, "away", map)}
                  </span>
                  <span className="text-sm text-lilac">{m.date} · {m.venue}</span>
                </span>
                {m.status === "live" ? <LiveBadge /> : <Badge variant="muted">{STATUS_LABEL[m.status]}</Badge>}
                <ChevronRight className="size-5 text-lilac" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
