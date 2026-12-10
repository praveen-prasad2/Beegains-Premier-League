import type { Metadata } from "next";
import { SectionHeading } from "@/components/layout/section-heading";
import { TeamChip } from "@/components/match/team-chip";
import { EmptyState } from "@/components/ui/empty-state";
import { Table, Td, Th } from "@/components/ui/table";
import { getMatches, getPlayers, getTeams } from "@/lib/data";
import { average, computePlayerStats, economy, strikeRate, type PlayerStats } from "@/lib/ratings";

export const metadata: Metadata = { title: "Player Stats & Ratings" };
export const dynamic = "force-dynamic";

export default async function StatsPage() {
  const [matches, players, teams] = await Promise.all([getMatches(), getPlayers(), getTeams()]);
  const stats = computePlayerStats(matches);
  const teamOf = (name: string) => {
    const p = players.find((x) => x.name === name);
    return teams.find((t) => t.id === p?.soldToTeamId) ?? null;
  };

  const topRuns = [...stats].filter((s) => s.runs > 0).sort((a, b) => b.runs - a.runs || strikeRate(b) - strikeRate(a)).slice(0, 5);
  const topWickets = [...stats].filter((s) => s.wickets > 0).sort((a, b) => b.wickets - a.wickets || economy(a) - economy(b)).slice(0, 5);

  const Leader = ({ title, rows, value }: { title: string; rows: PlayerStats[]; value: (s: PlayerStats) => string }) => (
    <section className="rounded-[var(--radius-card)] bg-royal p-5">
      <h2 className="font-display text-xl font-extrabold uppercase italic text-white">{title}</h2>
      {rows.length ? (
        <ol className="mt-3 space-y-2">
          {rows.map((s, i) => {
            const t = teamOf(s.name);
            return (
              <li key={s.name} className="flex items-center gap-3 rounded-xl bg-ink/50 px-3 py-2">
                <span className="w-5 text-sm font-bold text-lilac">{i + 1}</span>
                <TeamChip initial={t?.initial ?? "?"} color={t?.color} logo={t?.logo} size="sm" />
                <span className="flex-1 truncate font-semibold text-white">{s.name}</span>
                <span className="font-heading text-2xl text-accent">{value(s)}</span>
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="mt-3 text-lilac">No data yet.</p>
      )}
    </section>
  );

  return (
    <div className="container-page py-10 sm:py-14">
      <SectionHeading as="h1" eyebrow="Season 1" title="Player Stats & Ratings" />
      {stats.length === 0 ? (
        <EmptyState>Stats appear once the first match is played.</EmptyState>
      ) : (
        <div className="space-y-8">
          <div className="grid gap-5 md:grid-cols-3">
            <Leader title="Most runs" rows={topRuns} value={(s) => String(s.runs)} />
            <Leader title="Most wickets" rows={topWickets} value={(s) => String(s.wickets)} />
            <Leader title="Top rated (MVP)" rows={stats.slice(0, 5)} value={(s) => String(s.rating)} />
          </div>

          <div className="overflow-hidden rounded-[var(--radius-card)] bg-white text-ink">
            <Table>
              <caption className="sr-only">All player stats and ratings</caption>
              <thead className="bg-violet text-white">
                <tr>
                  <Th>Player</Th>
                  <Th className="text-right"><abbr title="Rating points">Rating</abbr></Th>
                  <Th className="text-right"><abbr title="Matches">M</abbr></Th>
                  <Th className="text-right">Runs</Th>
                  <Th className="text-right"><abbr title="Balls faced">B</abbr></Th>
                  <Th className="text-right"><abbr title="Strike rate">SR</abbr></Th>
                  <Th className="text-right"><abbr title="Average">Avg</abbr></Th>
                  <Th className="text-right"><abbr title="Highest score">HS</abbr></Th>
                  <Th className="text-right">4s</Th>
                  <Th className="text-right">6s</Th>
                  <Th className="text-right"><abbr title="Wickets">W</abbr></Th>
                  <Th className="text-right"><abbr title="Overs">O</abbr></Th>
                  <Th className="text-right"><abbr title="Economy">Econ</abbr></Th>
                  <Th className="text-right">Best</Th>
                  <Th className="text-right"><abbr title="Catches">Ct</abbr></Th>
                </tr>
              </thead>
              <tbody>
                {stats.map((s) => {
                  const t = teamOf(s.name);
                  return (
                    <tr key={s.name} className="border-t border-ink/10">
                      <Td>
                        <span className="flex items-center gap-2 whitespace-nowrap font-semibold">
                          <TeamChip initial={t?.initial ?? "?"} color={t?.color} logo={t?.logo} size="sm" />
                          {s.name}
                        </span>
                      </Td>
                      <Td className="text-right font-extrabold">{s.rating}</Td>
                      <Td className="text-right">{s.matches}</Td>
                      <Td className="text-right font-bold">{s.runs}</Td>
                      <Td className="text-right">{s.balls}</Td>
                      <Td className="text-right">{s.balls ? strikeRate(s).toFixed(1) : "–"}</Td>
                      <Td className="text-right">{s.innings ? average(s).toFixed(1) : "–"}</Td>
                      <Td className="text-right">{s.innings ? s.highScore : "–"}</Td>
                      <Td className="text-right">{s.fours}</Td>
                      <Td className="text-right">{s.sixes}</Td>
                      <Td className="text-right font-bold">{s.wickets}</Td>
                      <Td className="text-right">{s.ballsBowled ? `${Math.floor(s.ballsBowled / 6)}.${s.ballsBowled % 6}` : "–"}</Td>
                      <Td className="text-right">{s.ballsBowled ? economy(s).toFixed(2) : "–"}</Td>
                      <Td className="text-right">{s.best ? `${s.best.wickets}/${s.best.runs}` : "–"}</Td>
                      <Td className="text-right">{s.catches}</Td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          </div>
        </div>
      )}

      <details className="mt-8 max-w-3xl rounded-2xl bg-royal p-5 text-mist">
        <summary className="min-h-11 cursor-pointer font-semibold text-white">How ratings are calculated</summary>
        <ul className="mt-3 list-disc space-y-1 pl-5 text-sm">
          <li>Batting: 1 per run, +1 per four, +2 per six, +8 for 25 runs, +16 for 50, −2 for a duck. Strike rate (min 6 balls): 200+ +6, 150–199 +4, under 100 −4.</li>
          <li>Bowling: 25 per wicket (not run outs), +8 if bowled or lbw, +8 for 2 wickets, +16 for 3+, +12 per maiden. Economy (min 1 over): under 6 +6, 6–7.99 +4, 12+ −4.</li>
          <li>Fielding: 8 per catch, 12 per stumping, 6 per run out. Playing: 4 per match.</li>
        </ul>
      </details>
    </div>
  );
}
