"use client";

import { useState } from "react";
import { EmptyState } from "@/components/ui/empty-state";
import { Table, Td, Th } from "@/components/ui/table";
import { ballFeed, describeBall, fallOfWickets, summarizeInnings } from "@/lib/scoring";
import { cn } from "@/lib/utils";
import type { Match, Team } from "@/types";

function strikeRate(runs: number, balls: number) {
  return balls ? ((runs / balls) * 100).toFixed(1) : "–";
}

export function Scorecard({
  match,
  teams,
  squads,
}: {
  match: Match;
  teams: Map<string, Team>;
  /** Team id -> player names, to list who did not bat. */
  squads?: Map<string, string[]>;
}) {
  const [tab, setTab] = useState(Math.max(0, match.innings.length - 1));
  const active = Math.min(tab, Math.max(0, match.innings.length - 1));

  if (match.innings.length === 0) {
    return <EmptyState>The scorecard appears here once the first ball is bowled.</EmptyState>;
  }

  const innings = match.innings[active]!;
  const s = summarizeInnings(innings);
  const feed = ballFeed(innings).reverse();
  const fow = fallOfWickets(innings);
  const batted = new Set(s.batting.map((b) => b.name));
  const didNotBat = (squads?.get(innings.battingTeamId) ?? []).filter((n) => !batted.has(n));
  const teamName = (id: string) => teams.get(id)?.name ?? "Team";

  return (
    <div className="space-y-6">
      <div role="tablist" aria-label="Innings" className="flex flex-wrap gap-2">
        {match.innings.map((inn, i) => {
          const sum = summarizeInnings(inn);
          return (
            <button
              key={i}
              role="tab"
              type="button"
              id={`inn-tab-${i}`}
              aria-selected={i === active}
              aria-controls={`inn-panel-${i}`}
              onClick={() => setTab(i)}
              className={cn(
                "min-h-11 rounded-full px-5 text-sm font-bold",
                i === active ? "bg-accent text-ink" : "bg-royal text-mist hover:bg-violet",
              )}
            >
              {teamName(inn.battingTeamId)} {sum.runs}/{sum.wickets} ({sum.overs})
            </button>
          );
        })}
      </div>

      <div role="tabpanel" id={`inn-panel-${active}`} aria-labelledby={`inn-tab-${active}`} className="grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        <div className="space-y-6">
          <div className="overflow-hidden rounded-[var(--radius-card)] bg-white text-ink">
            <Table>
              <caption className="bg-violet px-4 py-3 text-left font-display text-lg font-extrabold uppercase italic text-white">
                {teamName(innings.battingTeamId)} batting
              </caption>
              <thead className="bg-mist">
                <tr>
                  <Th>Batter</Th>
                  <Th className="text-right">R</Th>
                  <Th className="text-right">B</Th>
                  <Th className="text-right">4s</Th>
                  <Th className="text-right">6s</Th>
                  <Th className="text-right">SR</Th>
                </tr>
              </thead>
              <tbody>
                {s.batting.map((b) => (
                  <tr key={b.name} className="border-t border-ink/10">
                    <Td>
                      <span className="font-semibold">{b.name}</span>
                      <span className="block text-xs text-ink/70">{b.dismissal}</span>
                    </Td>
                    <Td className="text-right font-bold">{b.runs}</Td>
                    <Td className="text-right">{b.balls}</Td>
                    <Td className="text-right">{b.fours}</Td>
                    <Td className="text-right">{b.sixes}</Td>
                    <Td className="text-right">{strikeRate(b.runs, b.balls)}</Td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="border-t-2 border-ink/20">
                <tr>
                  <Td>
                    Extras <span className="text-xs text-ink/70">(wd {s.extras.wd}, nb {s.extras.nb}, b {s.extras.b}, lb {s.extras.lb})</span>
                  </Td>
                  <Td className="text-right font-bold">{s.extras.total}</Td>
                  <Td colSpan={4} />
                </tr>
                <tr className="bg-mist">
                  <Td className="font-extrabold">Total</Td>
                  <Td colSpan={5} className="text-right font-extrabold">
                    {s.runs}/{s.wickets} ({s.overs} ov)
                  </Td>
                </tr>
              </tfoot>
            </Table>
            {didNotBat.length ? (
              <p className="border-t border-ink/10 px-4 py-3 text-sm">
                <span className="font-bold">Did not bat:</span> {didNotBat.join(", ")}
              </p>
            ) : null}
            {fow.length ? (
              <p className="border-t border-ink/10 px-4 py-3 text-sm">
                <span className="font-bold">Fall of wickets:</span>{" "}
                {fow.map((f) => `${f.score} (${f.player}, ${f.over} ov)`).join(" · ")}
              </p>
            ) : null}
          </div>

          <div className="overflow-hidden rounded-[var(--radius-card)] bg-white text-ink">
            <Table>
              <caption className="bg-violet px-4 py-3 text-left font-display text-lg font-extrabold uppercase italic text-white">
                {teamName(innings.bowlingTeamId)} bowling
              </caption>
              <thead className="bg-mist">
                <tr>
                  <Th>Bowler</Th>
                  <Th className="text-right">O</Th>
                  <Th className="text-right">M</Th>
                  <Th className="text-right">R</Th>
                  <Th className="text-right">W</Th>
                  <Th className="text-right">Econ</Th>
                </tr>
              </thead>
              <tbody>
                {s.bowling.map((b) => (
                  <tr key={b.name} className="border-t border-ink/10">
                    <Td className="font-semibold">{b.name}</Td>
                    <Td className="text-right">{b.overs}</Td>
                    <Td className="text-right">{b.maidens}</Td>
                    <Td className="text-right">{b.runs}</Td>
                    <Td className="text-right font-bold">{b.wickets}</Td>
                    <Td className="text-right">{b.economy}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </div>
        </div>

        <section aria-labelledby="feed-title" className="rounded-[var(--radius-card)] bg-royal p-5">
          <h2 id="feed-title" className="font-display text-xl font-extrabold uppercase italic text-white">
            Ball by ball
          </h2>
          {feed.length === 0 ? (
            <p className="mt-3 text-lilac">No balls yet.</p>
          ) : (
            <ol className="mt-4 max-h-[36rem] space-y-2 overflow-y-auto pr-1" aria-live="polite">
              {feed.map(({ event, label, code }) => (
                <li key={event.id} className="flex items-start gap-3 rounded-xl bg-ink/50 px-3 py-2.5">
                  <span className="w-10 shrink-0 pt-1 text-xs font-bold tabular-nums text-lilac">{label}</span>
                  <span
                    className={cn(
                      "inline-flex h-8 min-w-8 shrink-0 items-center justify-center rounded-full px-2 text-sm font-extrabold",
                      code === "W" ? "bg-flame text-white" : event.runs >= 4 ? "bg-accent text-ink" : "bg-white/15 text-white",
                    )}
                  >
                    {code}
                  </span>
                  <span className={cn("text-sm", event.wicket ? "font-semibold text-white" : "text-mist")}>{describeBall(event)}</span>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </div>
  );
}
