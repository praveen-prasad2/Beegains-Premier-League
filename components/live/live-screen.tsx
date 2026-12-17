"use client";

import { useEffect, useState } from "react";
import { Maximize, Minimize } from "lucide-react";
import { Logo } from "@/components/layout/logo";
import { TeamChip } from "@/components/match/team-chip";
import { usePoll } from "@/lib/hooks/use-poll";
import { sideName } from "@/lib/match-helpers";
import { formatNrr } from "@/lib/points";
import { matchAwards } from "@/lib/ratings";
import { chaseInfo, isFreeHit, summarizeInnings, thisOver } from "@/lib/scoring";
import { SEASON } from "@/lib/season";
import type { ScreenData } from "@/lib/screen";
import { cn } from "@/lib/utils";
import type { Innings, Match, Team } from "@/types";

/** Full-screen scoreboard for a TV or projector. Refreshes every 3 seconds. */
export function LiveScreen({ initial }: { initial: ScreenData }) {
  const { data, error } = usePoll<ScreenData>("/api/live/screen", initial, 3000);
  const teams = new Map(data.teams.map((t) => [t.id, t]));
  const match = data.live ?? data.recent;

  return (
    <div className="relative flex min-h-dvh flex-col overflow-hidden bg-royal text-white">
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <div className="absolute -right-[12vw] -top-[18vw] size-[42vw] rounded-full border-[3.5vw] border-accent opacity-90" />
        <div className="absolute -bottom-[8vw] -left-[6vw] size-[22vw] rotate-[24deg] rounded-[3vw] bg-accent opacity-60" />
      </div>

      <header className="relative flex items-center gap-[2vw] px-[3vw] pt-[2vw]">
        <Logo width={160} height={68} priority className="w-[9vw] min-w-24" />
        <p className="font-heading text-[2.2vw] leading-none">
          {SEASON.name} <span className="text-cream">· {SEASON.season}</span>
        </p>
        <div className="ml-auto flex items-center gap-[1.5vw]">
          {error ? <span className="rounded-full bg-[#7f1d1d] px-4 py-1 text-[1vw]">Reconnecting…</span> : null}
          <Clock />
          <FullscreenButton />
        </div>
      </header>

      <main className="relative flex flex-1 flex-col justify-center px-[3vw] pb-[2.5vw]">
        {match && data.live ? (
          <LiveBoard match={match} teams={teams} />
        ) : (
          <Between data={data} teams={teams} />
        )}
      </main>
    </div>
  );
}

function LiveBoard({ match, teams }: { match: Match; teams: Map<string, Team> }) {
  const inn = match.innings[match.innings.length - 1];
  const chase = chaseInfo(match);
  const batting = inn ? teams.get(inn.battingTeamId) : undefined;
  const bowling = inn ? teams.get(inn.bowlingTeamId) : undefined;
  const s = inn ? summarizeInnings(inn) : null;
  const first = match.innings.length === 2 ? summarizeInnings(match.innings[0]!) : null;

  return (
    <div className="grid gap-[1.6vw]">
      <div className="flex items-center gap-[1.2vw]">
        <span className="inline-flex items-center gap-[0.6vw] rounded-full bg-white px-[1.2vw] py-[0.4vw] text-[1.4vw] font-extrabold text-ink">
          <span className="size-[0.9vw] animate-live-pulse rounded-full bg-flame" /> LIVE
        </span>
        <p className="text-[1.6vw] font-semibold text-mist">
          {match.label} · {match.venue} · {match.oversPerInnings} overs
        </p>
      </div>

      {!inn || !s ? (
        <p className="font-heading text-[5vw]">
          {sideName(match, "home", teams)} vs {sideName(match, "away", teams)}: starting soon
        </p>
      ) : (
        <>
          {/* Main score */}
          <div className="grid items-center gap-[2vw] rounded-[2vw] bg-ink/70 p-[2vw] backdrop-blur md:grid-cols-[1fr_auto]">
            <div className="flex items-center gap-[1.5vw]">
              <TeamChip initial={batting?.initial ?? "?"} color={batting?.color} logo={batting?.logo} className="size-[7vw] rounded-[1.4vw] text-[5vw]" />
              <div className="min-w-0">
                <p className="text-[1.4vw] font-bold uppercase tracking-[0.2em] text-cream">Batting</p>
                <p className="truncate font-heading text-[4.4vw]">{batting?.name}</p>
              </div>
            </div>
            <div className="text-right">
              <p className="font-heading text-[10vw] leading-[0.85] tabular-nums">
                {s.runs}/{s.wickets}
              </p>
              <p className="text-[2vw] font-semibold text-mist">
                {s.overs} / {match.oversPerInnings} ov · CRR {chase?.crr}
              </p>
            </div>
          </div>

          {/* Chase / first-innings strip */}
          <div className="rounded-[1.4vw] bg-accent px-[2vw] py-[1vw] text-ink">
            {chase?.target ? (
              <p className="font-heading text-[2.8vw] leading-tight">
                {chase.need === 0
                  ? `${batting?.name} have reached the target`
                  : `${batting?.name} need ${chase.need} run${chase.need === 1 ? "" : "s"} from ${chase.ballsLeft} ball${chase.ballsLeft === 1 ? "" : "s"}`}
                <span className="ml-[1.5vw] text-[1.8vw]">
                  Target {chase.target} · RRR {chase.rrr}
                </span>
              </p>
            ) : (
              <p className="font-heading text-[2.8vw] leading-tight">
                {bowling?.name} to bowl next · first innings
              </p>
            )}
          </div>

          <div className="grid gap-[1.6vw] md:grid-cols-[1.3fr_1fr_1fr]">
            <Batters inn={inn} />
            <Bowler inn={inn} />
            <div className="rounded-[1.4vw] bg-ink p-[1.4vw]">
              <p className="text-[1.2vw] font-bold uppercase tracking-[0.2em] text-lilac">This over</p>
              <div className="mt-[0.8vw] flex flex-wrap gap-[0.6vw]">
                {thisOver(inn).map((code, i) => (
                  <span
                    key={i}
                    className={cn(
                      "inline-flex h-[3.4vw] min-w-[3.4vw] items-center justify-center rounded-full px-[0.6vw] text-[1.6vw] font-extrabold",
                      code === "W" ? "bg-flame text-white" : code === "4" || code === "6" ? "bg-cream text-ink" : "bg-white/15",
                    )}
                  >
                    {code}
                  </span>
                ))}
              </div>
              {isFreeHit(inn.events) ? (
                <p className="mt-[1vw] inline-block rounded-full bg-accent px-[1vw] py-[0.3vw] font-heading text-[1.8vw] text-ink">
                  FREE HIT
                </p>
              ) : null}
              {first ? (
                <p className="mt-[1vw] text-[1.3vw] text-mist">
                  {bowling?.name}: {first.runs}/{first.wickets} ({first.overs})
                </p>
              ) : null}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function Batters({ inn }: { inn: Innings }) {
  const s = summarizeInnings(inn);
  const line = (name: string | null | undefined, onStrike: boolean) => {
    if (!name) return <p className="text-[1.6vw] text-lilac">{onStrike ? "New batter" : "—"}</p>;
    const b = s.batting.find((x) => x.name === name);
    const sr = b && b.balls ? ((b.runs / b.balls) * 100).toFixed(0) : "–";
    return (
      <div className="flex items-baseline justify-between gap-[1vw]">
        <p className="truncate text-[2vw] font-bold">
          {name}
          {onStrike ? <span className="text-cream"> *</span> : null}
        </p>
        <p className="shrink-0 tabular-nums">
          <span className="font-heading text-[2.6vw]">{b?.runs ?? 0}</span>
          <span className="text-[1.4vw] text-mist"> ({b?.balls ?? 0}) · 4s {b?.fours ?? 0} · 6s {b?.sixes ?? 0} · SR {sr}</span>
        </p>
      </div>
    );
  };
  return (
    <div className="space-y-[0.6vw] rounded-[1.4vw] bg-ink p-[1.4vw]">
      <p className="text-[1.2vw] font-bold uppercase tracking-[0.2em] text-lilac">Batting</p>
      {line(inn.striker, true)}
      {line(inn.nonStriker, false)}
    </div>
  );
}

function Bowler({ inn }: { inn: Innings }) {
  const s = summarizeInnings(inn);
  const name = inn.bowler ?? inn.events[inn.events.length - 1]?.bowler ?? null;
  const b = name ? s.bowling.find((x) => x.name === name) : undefined;
  return (
    <div className="rounded-[1.4vw] bg-ink p-[1.4vw]">
      <p className="text-[1.2vw] font-bold uppercase tracking-[0.2em] text-lilac">Bowling</p>
      {name ? (
        <>
          <p className="mt-[0.4vw] truncate text-[2vw] font-bold">{name}</p>
          <p className="font-heading text-[2.6vw] tabular-nums">
            {b ? `${b.wickets}-${b.runs}` : "0-0"}
            <span className="ml-[0.8vw] text-[1.4vw] font-sans font-normal not-italic text-mist">
              {b?.overs ?? "0.0"} ov · Econ {b?.economy ?? "0.00"}
            </span>
          </p>
        </>
      ) : (
        <p className="mt-[0.4vw] text-[1.6vw] text-lilac">New over</p>
      )}
    </div>
  );
}

function Between({ data, teams }: { data: ScreenData; teams: Map<string, Team> }) {
  const awards = data.recent ? matchAwards(data.recent) : [];
  return (
    <div className="grid gap-[2vw] lg:grid-cols-[1.2fr_1fr]">
      <div className="space-y-[2vw]">
        {data.recent?.result ? (
          <div className="rounded-[2vw] bg-ink p-[2vw]">
            <p className="text-[1.4vw] font-bold uppercase tracking-[0.2em] text-cream">Result · {data.recent.label}</p>
            <p className={cn("mt-[0.5vw] font-heading leading-tight", awards.length ? "text-[3vw]" : "text-[4vw]")}>{data.recent.result.text}</p>
            <p className="mt-[0.5vw] text-[1.6vw] text-mist">
              {data.recent.innings
                .map((i) => {
                  const s = summarizeInnings(i);
                  return `${teams.get(i.battingTeamId)?.name}: ${s.runs}/${s.wickets} (${s.overs})`;
                })
                .join("  ·  ")}
            </p>
            {awards.length ? (
              <ul className="mt-[1.2vw] grid grid-cols-2 gap-[0.8vw]">
                {awards.map((a) => {
                  const t = teams.get(a.teamId);
                  return (
                    <li key={a.key} className={cn("flex items-center gap-[0.9vw] rounded-[1vw] p-[0.9vw]", a.key === "mvp" ? "bg-accent text-ink" : "bg-royal")}>
                      <TeamChip initial={t?.initial ?? "?"} color={t?.color} logo={t?.logo} className="size-[3.4vw] rounded-[0.8vw] text-[2vw]" />
                      <div className="min-w-0">
                        <p className={cn("text-[1vw] font-bold uppercase tracking-[0.15em]", a.key !== "mvp" && "text-cream")}>{a.title}</p>
                        <p className="truncate font-heading text-[2vw] leading-tight">{a.name}</p>
                        <p className="truncate text-[1.1vw] font-semibold">{a.detail}</p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : null}
          </div>
        ) : null}
        {data.next ? (
          <div className={cn("rounded-[2vw] bg-accent text-ink", awards.length ? "p-[1.4vw]" : "p-[2vw]")}>
            <p className="text-[1.4vw] font-bold uppercase tracking-[0.2em]">Up next · {data.next.label}</p>
            <p className={cn("mt-[0.5vw] font-heading leading-none", awards.length ? "text-[3vw]" : "text-[5vw]")}>
              {sideName(data.next, "home", teams)} <span className="text-[0.6em]">vs</span> {sideName(data.next, "away", teams)}
            </p>
            <p className="mt-[0.8vw] text-[1.8vw] font-semibold">
              {data.next.date} · {data.next.venue}
            </p>
          </div>
        ) : !data.recent ? (
          <p className="font-heading text-[5vw]">Match day is coming</p>
        ) : null}
      </div>

      <div className="rounded-[2vw] bg-white p-[1.6vw] text-ink">
        <p className="mb-[0.8vw] font-heading text-[2.6vw]">Points Table</p>
        <table className="w-full text-[1.6vw] tabular-nums">
          <thead>
            <tr className="text-left text-[1.1vw] uppercase tracking-wider text-ink/80">
              <th className="py-[0.4vw]">Team</th>
              <th className="text-center">P</th>
              <th className="text-center">W</th>
              <th className="text-center">L</th>
              <th className="text-right">NRR</th>
              <th className="text-right">Pts</th>
            </tr>
          </thead>
          <tbody>
            {data.table.map((r) => {
              const t = teams.get(r.teamId);
              return (
                <tr key={r.teamId} className="border-t border-ink/10">
                  <td className="py-[0.6vw]">
                    <span className="flex items-center gap-[0.8vw] font-bold">
                      <TeamChip initial={t?.initial ?? "?"} color={t?.color} logo={t?.logo} className="size-[2.6vw] rounded-[0.6vw] text-[1.6vw]" />
                      {t?.name}
                    </span>
                  </td>
                  <td className="text-center">{r.played}</td>
                  <td className="text-center">{r.won}</td>
                  <td className="text-center">{r.lost}</td>
                  <td className="text-right">{formatNrr(r.nrr)}</td>
                  <td className="text-right font-extrabold">{r.points}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Clock() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const id = window.setInterval(() => setNow(new Date()), 10_000);
    return () => window.clearInterval(id);
  }, []);
  return (
    <span className="font-heading text-[2vw] tabular-nums">
      {now ? now.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }) : ""}
    </span>
  );
}

function FullscreenButton() {
  const [full, setFull] = useState(false);
  useEffect(() => {
    const on = () => setFull(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", on);
    return () => document.removeEventListener("fullscreenchange", on);
  }, []);
  return (
    <button
      type="button"
      aria-label={full ? "Exit full screen" : "Full screen"}
      onClick={() => (full ? document.exitFullscreen() : document.documentElement.requestFullscreen())}
      className="inline-flex size-11 items-center justify-center rounded-full bg-white/10 hover:bg-white/20"
    >
      {full ? <Minimize className="size-5" /> : <Maximize className="size-5" />}
    </button>
  );
}
