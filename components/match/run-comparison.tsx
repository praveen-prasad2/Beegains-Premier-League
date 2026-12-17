"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { Table, Td, Th } from "@/components/ui/table";
import { runProgress } from "@/lib/scoring";
import { chartColor, oversFromBalls } from "@/lib/utils";
import type { Match, Team } from "@/types";

const PAD = { top: 16, right: 48, bottom: 40, left: 36 };
const CARD = "var(--color-royal)";

/** Both teams' scores ball by ball on one graph, with a dot for each wicket. Shows nothing until a ball is bowled. */
export function RunComparison({ match, teams }: { match: Match; teams: Map<string, Team> }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);
  const [ball, setBall] = useState<number | null>(null);

  const series = match.innings
    .filter((inn) => inn.events.length > 0)
    .map((inn) => {
      const team = teams.get(inn.battingTeamId);
      const points = runProgress(inn);
      return { id: inn.battingTeamId, name: team?.name ?? "Team", color: chartColor(team?.color), points, last: points[points.length - 1]! };
    });
  const hasData = series.length > 0;

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => entry && setWidth(entry.contentRect.width));
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasData]);

  if (!hasData) return null;

  const height = width < 520 ? 260 : 340;
  const maxBalls = Math.max(match.oversPerInnings * 6, ...series.map((s) => s.points.length - 1));
  const top = Math.max(...series.map((s) => s.last.runs), 10);
  const step = [5, 10, 20, 25, 50, 100].find((n) => top / n <= 5) ?? 200;
  const maxRuns = Math.ceil(top / step) * step;
  const x = (b: number) => PAD.left + (b / maxBalls) * (width - PAD.left - PAD.right);
  const y = (r: number) => height - PAD.bottom - (r / maxRuns) * (height - PAD.top - PAD.bottom);

  const overs = Array.from({ length: Math.ceil(maxBalls / 6) }, (_, i) => i + 1);
  const overStep = Math.ceil(overs.length / 10);
  const ends = series.map((s) => y(s.last.runs));
  const labelEnds = ends.length < 2 || Math.abs(ends[0]! - ends[1]!) >= 18;
  const score = (p: { runs: number; wickets: number } | undefined) => (p ? `${p.runs}/${p.wickets}` : "–");

  // Beside the crosshair; on phones, pinned to the opposite edge so it always fits.
  const tooltipAt = (at: number) => {
    const onLeft = at < width / 2;
    if (width < 520) return onLeft ? { right: 0 } : { left: 0 };
    return onLeft ? { left: at + 12 } : { right: width - at + 12 };
  };

  const onPointer = (e: PointerEvent<HTMLDivElement>) => {
    const at = e.clientX - e.currentTarget.getBoundingClientRect().left;
    const b = Math.round(((at - PAD.left) / (width - PAD.left - PAD.right)) * maxBalls);
    setBall(Math.min(Math.max(b, 0), maxBalls));
  };
  const onKey = (e: KeyboardEvent) => {
    const now = ball ?? 0;
    const to = { ArrowLeft: now - 1, ArrowRight: now + 1, Home: 0, End: maxBalls }[e.key];
    if (e.key === "Escape") setBall(null);
    if (to === undefined) return;
    e.preventDefault();
    setBall(Math.min(Math.max(to, 0), maxBalls));
  };

  return (
    <section aria-labelledby="comparison-title" className="rounded-[var(--radius-card)] bg-royal p-5 sm:p-7">
      <h2 id="comparison-title" className="font-heading text-3xl text-white">
        Scoring comparison
      </h2>
      <ul className="mt-3 flex flex-wrap gap-x-6 gap-y-2 text-sm text-mist">
        {series.map((s) => (
          <li key={s.id} className="flex items-center gap-2">
            <span aria-hidden className="h-0.5 w-5 rounded-full" style={{ backgroundColor: s.color }} />
            {s.name} <strong className="text-white">{score(s.last)}</strong>
          </li>
        ))}
        <li className="flex items-center gap-2 text-lilac">
          <span aria-hidden className="size-2.5 rounded-full bg-lilac" /> Wicket
        </li>
      </ul>

      <div
        ref={box}
        className="relative mt-4 touch-pan-y rounded-lg"
        tabIndex={0}
        role="group"
        aria-label="Runs by over. Use the left and right arrow keys to read the score after each ball."
        onPointerMove={onPointer}
        onPointerDown={onPointer}
        onPointerLeave={(e) => e.pointerType === "mouse" && setBall(null)}
        onKeyDown={onKey}
        onFocus={(e) => e.currentTarget.matches(":focus-visible") && setBall((b) => b ?? maxBalls)}
        onBlur={() => setBall(null)}
      >
        <svg width={width} height={height} aria-hidden className="block max-w-full text-xs">
          {Array.from({ length: maxRuns / step + 1 }, (_, i) => i * step).map((r) => (
            <g key={r}>
              <line x1={PAD.left} x2={width - PAD.right} y1={y(r)} y2={y(r)} className="stroke-white/15" />
              <text x={PAD.left - 8} y={y(r)} dy="0.35em" textAnchor="end" className="fill-lilac tabular-nums">
                {r}
              </text>
            </g>
          ))}
          {overs.filter((o) => o % overStep === 0).map((o) => (
            <text key={o} x={x(o * 6)} y={height - PAD.bottom + 18} textAnchor="middle" className="fill-lilac tabular-nums">
              {o}
            </text>
          ))}
          <text x={(PAD.left + width - PAD.right) / 2} y={height - 4} textAnchor="middle" className="fill-lilac">
            Overs
          </text>

          {ball !== null ? <line x1={x(ball)} x2={x(ball)} y1={PAD.top} y2={height - PAD.bottom} className="stroke-white/50" /> : null}

          {series.map((s) => (
            <polyline
              key={s.id}
              points={s.points.map((p, b) => `${x(b)},${y(p.runs)}`).join(" ")}
              fill="none"
              stroke={s.color}
              strokeWidth={2}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          ))}
          {series.map((s) => (
            <g key={s.id} fill={s.color} stroke={CARD} strokeWidth={2}>
              {s.points.map((p, b) =>
                p.wickets > (s.points[b - 1]?.wickets ?? 0) ? <circle key={b} cx={x(b)} cy={y(p.runs)} r={6} /> : null,
              )}
              {ball !== null && s.points[ball] ? <circle cx={x(ball)} cy={y(s.points[ball].runs)} r={5} /> : null}
            </g>
          ))}
          {labelEnds
            ? series.map((s) => (
                <text
                  key={s.id}
                  x={x(s.points.length - 1) + 10}
                  y={y(s.last.runs)}
                  dy="0.35em"
                  stroke={CARD}
                  strokeWidth={4}
                  paintOrder="stroke"
                  className="fill-white text-sm font-bold"
                >
                  {score(s.last)}
                </text>
              ))
            : null}
        </svg>

        {ball !== null ? (
          <div
            role="status"
            className="pointer-events-none absolute top-2 w-max rounded-xl bg-night px-3 py-2 text-sm text-mist shadow-lg"
            style={tooltipAt(x(ball))}
          >
            <p className="text-xs text-lilac">After {oversFromBalls(ball)} overs</p>
            {series.map((s) => (
              <p key={s.id} className="flex items-center gap-2">
                <span aria-hidden className="h-0.5 w-3 rounded-full" style={{ backgroundColor: s.color }} />
                <strong className="text-white">{score(s.points[ball])}</strong> {s.name}
              </p>
            ))}
          </div>
        ) : null}
      </div>

      <details className="mt-3 text-sm text-mist">
        <summary className="flex min-h-11 cursor-pointer items-center font-semibold text-cream">Show over-by-over table</summary>
        <div className="overflow-hidden rounded-xl bg-white text-ink">
          <Table>
            <caption className="sr-only">Score at the end of each over</caption>
            <thead className="bg-mist">
              <tr>
                <Th>Over</Th>
                {series.map((s) => (
                  <Th key={s.id} className="text-right">
                    {s.name}
                  </Th>
                ))}
              </tr>
            </thead>
            <tbody>
              {overs.map((o) => (
                <tr key={o} className="border-t border-ink/10">
                  <Td>{o}</Td>
                  {series.map((s) => {
                    const started = s.points.length - 1 > (o - 1) * 6;
                    return (
                      <Td key={s.id} className="text-right font-semibold tabular-nums">
                        {score(started ? (s.points[o * 6] ?? s.last) : undefined)}
                      </Td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </Table>
        </div>
      </details>
    </section>
  );
}
