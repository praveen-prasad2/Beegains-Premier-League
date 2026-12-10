"use client";

import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp } from "lucide-react";
import { TeamChip } from "@/components/match/team-chip";
import { Label, Select } from "@/components/ui/input";
import { Table, Td, Th } from "@/components/ui/table";
import { average, economy, strikeRate, type PlayerStats } from "@/lib/ratings";
import { cn } from "@/lib/utils";

export type StatsRow = PlayerStats & {
  team: { initial: string; color?: string; logo?: string | null } | null;
};

type Dir = "desc" | "asc";

interface Column {
  key: string;
  label: string;
  /** Full name, for the tooltip and the sort menu. */
  title: string;
  /** Number to sort by; null puts the player at the bottom (e.g. no balls bowled). */
  value: (s: StatsRow) => number | null;
  show: (s: StatsRow) => string;
  /** The direction that means "best first". Economy is best when lowest. */
  best?: Dir;
  bold?: boolean;
}

const oversText = (balls: number) => `${Math.floor(balls / 6)}.${balls % 6}`;

const COLUMNS: Column[] = [
  { key: "rating", label: "MVP", title: "MVP rating", value: (s) => s.rating, show: (s) => s.rating.toFixed(1), bold: true },
  { key: "batting", label: "Bat", title: "Batting points", value: (s) => s.batting, show: (s) => s.batting.toFixed(1) },
  { key: "bowling", label: "Bowl", title: "Bowling points", value: (s) => s.bowling, show: (s) => s.bowling.toFixed(1) },
  { key: "fielding", label: "Field", title: "Fielding points", value: (s) => s.fielding, show: (s) => s.fielding.toFixed(1) },
  { key: "impact", label: "Impact", title: "Match impact points", value: (s) => s.impact, show: (s) => s.impact.toFixed(1) },
  { key: "pom", label: "PoM", title: "Player of the match awards", value: (s) => s.playerOfMatch, show: (s) => (s.playerOfMatch ? String(s.playerOfMatch) : "–") },
  { key: "matches", label: "M", title: "Matches", value: (s) => s.matches, show: (s) => String(s.matches) },
  { key: "runs", label: "Runs", title: "Runs", value: (s) => s.runs, show: (s) => String(s.runs), bold: true },
  { key: "balls", label: "B", title: "Balls faced", value: (s) => s.balls, show: (s) => String(s.balls) },
  { key: "sr", label: "SR", title: "Strike rate", value: (s) => (s.balls ? strikeRate(s) : null), show: (s) => (s.balls ? strikeRate(s).toFixed(1) : "–") },
  { key: "avg", label: "Avg", title: "Batting average", value: (s) => (s.innings ? average(s) : null), show: (s) => (s.innings ? average(s).toFixed(1) : "–") },
  { key: "hs", label: "HS", title: "Highest score", value: (s) => (s.innings ? s.highScore : null), show: (s) => (s.innings ? String(s.highScore) : "–") },
  { key: "fours", label: "4s", title: "Fours", value: (s) => s.fours, show: (s) => String(s.fours) },
  { key: "sixes", label: "6s", title: "Sixes", value: (s) => s.sixes, show: (s) => String(s.sixes) },
  { key: "wickets", label: "W", title: "Wickets", value: (s) => s.wickets, show: (s) => String(s.wickets), bold: true },
  { key: "overs", label: "O", title: "Overs bowled", value: (s) => s.ballsBowled, show: (s) => (s.ballsBowled ? oversText(s.ballsBowled) : "–") },
  { key: "econ", label: "Econ", title: "Economy (lowest first)", value: (s) => (s.ballsBowled ? economy(s) : null), show: (s) => (s.ballsBowled ? economy(s).toFixed(2) : "–"), best: "asc" },
  {
    key: "best",
    label: "Best",
    title: "Best bowling",
    // More wickets first, then fewer runs.
    value: (s) => (s.best ? s.best.wickets * 1000 - s.best.runs : null),
    show: (s) => (s.best ? `${s.best.wickets}/${s.best.runs}` : "–"),
  },
  { key: "maidens", label: "Md", title: "Maiden overs", value: (s) => s.maidens, show: (s) => String(s.maidens) },
  { key: "fieldingDismissals", label: "C+RO", title: "Catches and run outs", value: (s) => s.catches + s.runOuts, show: (s) => String(s.catches + s.runOuts), bold: true },
  { key: "catches", label: "Ct", title: "Catches", value: (s) => s.catches, show: (s) => String(s.catches) },
  { key: "stumpings", label: "St", title: "Stumpings", value: (s) => s.stumpings, show: (s) => String(s.stumpings) },
  { key: "runOuts", label: "RO", title: "Run outs", value: (s) => s.runOuts, show: (s) => String(s.runOuts) },
];

export function StatsTable({ rows }: { rows: StatsRow[] }) {
  const [sort, setSort] = useState<{ key: string; dir: Dir }>({ key: "rating", dir: "desc" });
  const column = COLUMNS.find((c) => c.key === sort.key) ?? COLUMNS[0]!;

  const sorted = useMemo(() => {
    const sign = sort.dir === "desc" ? -1 : 1;
    return [...rows].sort((a, b) => {
      const va = column.value(a);
      const vb = column.value(b);
      if (va === null && vb === null) return a.name.localeCompare(b.name);
      if (va === null) return 1;
      if (vb === null) return -1;
      return (va - vb) * sign || b.rating - a.rating || a.name.localeCompare(b.name);
    });
  }, [rows, column, sort.dir]);

  const choose = (key: string) => {
    const col = COLUMNS.find((c) => c.key === key)!;
    const best = col.best ?? "desc";
    setSort((s) => (s.key === key ? { key, dir: s.dir === "desc" ? "asc" : "desc" } : { key, dir: best }));
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-3">
        <div className="w-full sm:w-72">
          <Label htmlFor="stats-sort">Sort by</Label>
          <Select
            id="stats-sort"
            value={sort.key}
            onChange={(e) => {
              const col = COLUMNS.find((c) => c.key === e.target.value)!;
              setSort({ key: col.key, dir: col.best ?? "desc" });
            }}
          >
            {COLUMNS.map((c) => (
              <option key={c.key} value={c.key}>
                {c.key === "econ" ? "Best economy" : c.key === "best" ? "Best bowling" : `Most ${c.title.toLowerCase()}`}
              </option>
            ))}
          </Select>
        </div>
        <p className="pb-2 text-sm text-lilac">Or tap any column heading. Tap again to flip the order.</p>
      </div>

      <div className="overflow-hidden rounded-[var(--radius-card)] bg-white text-ink">
        <Table>
          <caption className="sr-only">
            All player stats and ratings, sorted by {column.title} ({sort.dir === "desc" ? "highest" : "lowest"} first)
          </caption>
          <thead className="bg-violet text-white">
            <tr>
              <Th className="sticky left-0 z-10 bg-violet">Player</Th>
              {COLUMNS.map((c) => {
                const active = c.key === sort.key;
                return (
                  <Th
                    key={c.key}
                    className={cn("p-0 text-right", active && "bg-accent text-ink")}
                    aria-sort={active ? (sort.dir === "desc" ? "descending" : "ascending") : undefined}
                  >
                    <button
                      type="button"
                      title={`Sort by ${c.title}`}
                      onClick={() => choose(c.key)}
                      className="inline-flex min-h-11 w-full items-center justify-end gap-1 px-3 py-3 font-bold uppercase tracking-wider hover:underline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-white"
                    >
                      {c.label}
                      {active ? (
                        sort.dir === "desc" ? <ArrowDown className="size-3.5" aria-hidden /> : <ArrowUp className="size-3.5" aria-hidden />
                      ) : null}
                    </button>
                  </Th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {sorted.map((s, i) => (
              <tr key={s.name} className="border-t border-ink/10">
                <Td className="sticky left-0 z-10 bg-white">
                  <span className="flex items-center gap-2 whitespace-nowrap font-semibold">
                    <span className="w-5 text-xs text-ink/50">{i + 1}</span>
                    <TeamChip initial={s.team?.initial ?? "?"} color={s.team?.color} logo={s.team?.logo} size="sm" />
                    {s.name}
                  </span>
                </Td>
                {COLUMNS.map((c) => (
                  <Td
                    key={c.key}
                    className={cn("text-right", c.bold && "font-bold", c.key === sort.key && "bg-accent/15 font-extrabold")}
                  >
                    {c.show(s)}
                  </Td>
                ))}
              </tr>
            ))}
          </tbody>
        </Table>
      </div>
    </div>
  );
}
