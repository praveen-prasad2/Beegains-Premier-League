"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  ArrowLeftRight,
  CheckCircle2,
  CloudRain,
  Flag,
  Keyboard,
  Pencil,
  RotateCcw,
  Square,
  Trash2,
  Undo2,
  UserRound,
} from "lucide-react";
import { Scorecard } from "@/components/match/scorecard";
import { TeamChip } from "@/components/match/team-chip";
import { Badge, LiveBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/input";
import {
  abandonMatch,
  completeMatch,
  endInnings,
  recordBall,
  reopenMatch,
  resetMatch,
  setCrease,
  setQuickResult,
  startInnings,
  undoBall,
  type QuickOutcome,
} from "@/lib/actions/scoring";
import { useActionRunner } from "@/lib/hooks/use-action";
import { usePoll } from "@/lib/hooks/use-poll";
import { STATUS_LABEL } from "@/lib/match-helpers";
import { battersOut, bowlingStatus, chaseInfo, decideResult, isFreeHit, summarizeInnings, thisOver } from "@/lib/scoring";
import { SEASON } from "@/lib/season";
import { cn } from "@/lib/utils";
import { WICKET_KINDS, type ActionResult, type ExtraType, type Innings, type Match, type Player, type Team, type WicketKind } from "@/types";

const EXTRAS: { value: ExtraType; label: string; hint: string }[] = [
  { value: "wd", label: "Wide", hint: "+1, runs = extra runs taken" },
  { value: "nb", label: "No-ball", hint: "+1, runs = off the bat" },
  { value: "b", label: "Bye", hint: "runs taken as byes" },
  { value: "lb", label: "Leg-bye", hint: "runs taken as leg-byes" },
];
const NEEDS_FIELDER: WicketKind[] = ["caught", "run out", "stumped"];

type Panel = "score" | "wicket";

export function ScoringConsole({ initial, teams, players }: { initial: Match; teams: Team[]; players: Player[] }) {
  // Server copy: the latest of the poll and the last action's answer.
  const { data } = usePoll<Match>(`/api/live/matches?id=${encodeURIComponent(initial.id)}`, initial, 4000);
  const [local, setLocal] = useState<Match>(initial);
  const match = (local.updatedAt ?? 0) > (data?.updatedAt ?? 0) ? local : (data ?? local);

  const map = useMemo(() => new Map(teams.map((t) => [t.id, t])), [teams]);
  const { run, pendingKey } = useActionRunner();
  const busy = pendingKey !== null;
  const apply = (r: ActionResult<Match>) => {
    if (r.ok && r.data) setLocal(r.data);
  };

  const inProgress = openInnings(match);
  const summary = inProgress ? summarizeInnings(inProgress) : null;
  const finished = match.status === "completed" || match.status === "abandoned";
  const teamName = (id?: string | null) => (id ? map.get(id)?.name : null) ?? "Team";

  // Squads: sold players, plus any names already used in this match.
  const squads = useMemo(() => {
    const out = new Map<string, string[]>();
    for (const t of teams) {
      const names = players
        .filter((p) => p.status === "sold" && p.soldToTeamId === t.id)
        .sort((a, b) => Number(b.isIcon) - Number(a.isIcon) || a.order - b.order)
        .map((p) => p.name);
      for (const inn of match.innings) {
        for (const e of inn.events) {
          if (inn.battingTeamId === t.id) for (const n of [e.batter, e.nonStriker, e.wicket?.playerOut]) if (n && !names.includes(n)) names.push(n);
          if (inn.bowlingTeamId === t.id) for (const n of [e.bowler, e.wicket?.fielder]) if (n && !names.includes(n)) names.push(n);
        }
      }
      out.set(t.id, names);
    }
    return out;
  }, [teams, players, match.innings]);

  // Ball entry state.
  const [panel, setPanel] = useState<Panel>("score");
  const [extra, setExtra] = useState<ExtraType | null>(null);
  const [wicketKind, setWicketKind] = useState<WicketKind>("bowled");
  const [outEnd, setOutEnd] = useState<"striker" | "nonStriker">("striker");
  const [fielder, setFielder] = useState("");
  const [wicketRuns, setWicketRuns] = useState(0);

  const resetPad = () => {
    setPanel("score");
    setExtra(null);
    setWicketKind("bowled");
    setOutEnd("striker");
    setFielder("");
    setWicketRuns(0);
  };

  const striker = inProgress?.striker ?? "";
  const nonStriker = inProgress?.nonStriker ?? "";
  const bowler = inProgress?.bowler ?? "";

  /** Change who is at the crease: shown at once, saved for the live screen. */
  const updateCrease = (next: { striker?: string; nonStriker?: string; bowler?: string }) => {
    if (!inProgress) return;
    const crease = {
      striker: (next.striker ?? striker) || null,
      nonStriker: (next.nonStriker ?? nonStriker) || null,
      bowler: (next.bowler ?? bowler) || null,
    };
    setLocal({
      ...match,
      updatedAt: Date.now(),
      innings: [...match.innings.slice(0, -1), { ...inProgress, ...crease }],
    });
    run("crease", () => setCrease(match.id, crease), { quiet: true, onSuccess: apply });
  };

  const out = inProgress ? battersOut(inProgress) : new Set<string>();
  const battingSquad = (squads.get(inProgress?.battingTeamId ?? "") ?? []).filter((n) => !out.has(n));
  const bowlingSquad = squads.get(inProgress?.bowlingTeamId ?? "") ?? [];
  const maxOvers = match.maxOversPerBowler ?? SEASON.maxOversPerBowler;
  const bowling = inProgress ? bowlingStatus(inProgress, maxOvers) : null;
  const bowlerBlock = (name: string): string | null => {
    if (!bowling) return null;
    if (bowling.mustBowl) return name === bowling.mustBowl ? null : "finishing an over";
    if (name === bowling.previousBowler) return "bowled the last over";
    if (bowling.bowledOut.has(name)) return `${maxOvers} overs done`;
    return null;
  };
  const freeHit = inProgress ? isFreeHit(inProgress.events) : false;
  const ready = Boolean(striker && nonStriker && bowler) || Boolean(striker && bowler && battingSquad.length <= 1);

  const recordRuns = useCallback(
    (runs: number, wicket?: { kind: WicketKind; playerOut: string; fielder?: string }) => {
      if (!inProgress || !summary || busy) return;
      if (!striker || !bowler) {
        toast.error(!striker ? "Choose the striker first." : "Choose the bowler first.");
        return;
      }
      if ((extra === "b" || extra === "lb") && runs === 0 && !wicket) {
        toast.error("A bye or leg-bye needs at least 1 run.");
        return;
      }
      const ball = {
        batter: striker,
        nonStriker: nonStriker || undefined,
        bowler,
        runs: extra === null || extra === "nb" ? runs : 0,
        extra,
        extraRuns: extra === "wd" ? 1 + runs : extra === "nb" ? 1 : extra === "b" || extra === "lb" ? runs : 0,
        wicket: wicket ? { ...wicket, fielder: wicket.fielder || undefined } : null,
      };
      const legal = extra !== "wd" && extra !== "nb";
      const endOfOver = legal && (summary.legalBalls + 1) % 6 === 0;

      // Strike changes on odd runs, and again at the end of the over.
      let s = striker;
      let o = nonStriker;
      if (runs % 2 === 1) [s, o] = [o, s];
      if (endOfOver) [s, o] = [o, s];
      if (wicket) {
        if (s === wicket.playerOut) s = "";
        if (o === wicket.playerOut) o = "";
      }
      const after = { striker: s || null, nonStriker: o || null, bowler: endOfOver ? null : bowler };

      run("ball", () => recordBall(match.id, ball, after), {
        quiet: true,
        onSuccess: (r) => {
          apply(r as ActionResult<Match>);
          resetPad();
          if (r.ok && r.message && r.message !== "Ball recorded.") toast.info(r.message);
          else if (wicket) toast.success(`${wicket.playerOut} is out. Choose the new batter.`);
          else if (endOfOver) toast.info("End of the over. Choose the next bowler.");
        },
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [inProgress, summary, busy, striker, nonStriker, bowler, extra, match.id],
  );

  // Keyboard: 0-6 score a ball, W opens the wicket panel, U undoes.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (!inProgress || e.metaKey || e.ctrlKey || e.altKey) return;
      if (el && (el.tagName === "INPUT" || el.tagName === "SELECT" || el.tagName === "TEXTAREA")) return;
      if (panel === "score" && /^[0-6]$/.test(e.key) && ready) {
        e.preventDefault();
        recordRuns(Number(e.key));
      } else if (e.key.toLowerCase() === "w") setPanel("wicket");
      else if (e.key === "Escape") resetPad();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [inProgress, panel, ready, recordRuns]);

  const batLine = (name: string) => summary?.batting.find((b) => b.name === name);
  const bowlLine = (name: string) => summary?.bowling.find((b) => b.name === name);
  const firstBatted = match.innings[0]?.battingTeamId;
  const teamsSet = Boolean(match.homeTeamId && match.awayTeamId);
  const chase = chaseInfo(match);
  const preview = match.innings.length === 2 && !inProgress && !finished ? decideResult(match, teams) : null;

  const allowedKinds = WICKET_KINDS.filter((k) => {
    const runOut = k === "run out" || k === "retired out";
    if (runOut) return true;
    if (freeHit) return false;
    if (extra === "nb" || extra === "b" || extra === "lb") return false;
    if (extra === "wd") return k === "stumped" || k === "hit wicket";
    return true;
  });
  const kind = allowedKinds.includes(wicketKind) ? wicketKind : allowedKinds[0]!;
  const canBeNonStriker = kind === "run out" || kind === "retired out";
  const playerOut = outEnd === "nonStriker" && canBeNonStriker && nonStriker ? nonStriker : striker;

  return (
    <div className="space-y-6">
      {/* ------------------------------------------------ scoreboard */}
      <section aria-label="Scoreboard" className="overflow-hidden rounded-[var(--radius-card)] bg-royal">
        <div className="flex flex-wrap items-center gap-3 border-b border-white/10 px-5 py-3">
          {match.status === "live" ? <LiveBadge /> : <Badge variant="outline">{STATUS_LABEL[match.status]}</Badge>}
          <span className="text-sm text-lilac">
            {match.oversPerInnings} overs a side · max {maxOvers} per bowler · {SEASON.wicketsPerInnings} wickets
          </span>
          {freeHit ? <Badge variant="accent">Free hit</Badge> : null}
        </div>
        <div className="grid gap-px bg-white/10 sm:grid-cols-2">
          {[match.homeTeamId, match.awayTeamId].map((id, i) => {
            const team = id ? map.get(id) : null;
            const inn = match.innings.find((x) => x.battingTeamId === id);
            const s = inn ? summarizeInnings(inn) : null;
            const batting = inProgress?.battingTeamId === id;
            return (
              <div key={id ?? i} className={cn("flex items-center gap-4 bg-royal p-5", batting && "bg-violet")}>
                <TeamChip initial={team?.initial ?? "?"} color={team?.color} logo={team?.logo} size="lg" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-white">
                    {team?.name ?? (i === 0 ? match.homePlaceholder : match.awayPlaceholder) ?? "TBC"}
                    {batting ? <span className="ml-2 text-xs font-bold uppercase tracking-wider text-accent">batting</span> : null}
                  </p>
                  <p className="font-heading text-4xl text-white">
                    {s ? `${s.runs}/${s.wickets}` : "—"}
                    {s ? <span className="ml-2 font-sans text-base font-semibold not-italic text-lilac">({s.overs} ov)</span> : null}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
        {inProgress && chase ? (
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 px-5 py-3 text-sm text-mist">
            <span>
              CRR <strong className="text-white">{chase.crr}</strong>
            </span>
            {chase.target ? (
              <>
                <span>
                  Target <strong className="text-white">{chase.target}</strong>
                </span>
                <span>
                  Need <strong className="text-white">{chase.need}</strong> from <strong className="text-white">{chase.ballsLeft}</strong> balls
                </span>
                <span>
                  RRR <strong className="text-white">{chase.rrr}</strong>
                </span>
              </>
            ) : null}
            <span className="flex items-center gap-1.5">
              This over
              {thisOver(inProgress).map((c, i) => (
                <BallChip key={i} code={c} />
              ))}
            </span>
          </div>
        ) : null}
        {match.result ? (
          <p className="bg-accent px-5 py-3 font-bold text-ink">
            <Flag className="mr-2 inline size-4" aria-hidden />
            {match.result.text}
          </p>
        ) : null}
      </section>

      <div className="grid gap-6 xl:grid-cols-[1fr_20rem]">
        <div className="space-y-6">
          {/* ------------------------------------------------ next step */}
          {!teamsSet ? (
            <Step title="Teams not set">
              <p className="text-mist">
                This fixture doesn&apos;t have both teams yet. Playoff teams fill in automatically when the earlier matches have results, or set
                them in <strong className="text-white">Admin → Fixtures</strong>.
              </p>
            </Step>
          ) : finished ? (
            <Step title="Match finished">
              <p className="text-mist">
                The result is posted and the points table is updated. Reopen the match to change it, or reset it to score it again from
                scratch.
              </p>
              <Button variant="outline" disabled={busy} onClick={() => run("reopen", () => reopenMatch(match.id), { onSuccess: (r) => apply(r) })}>
                <RotateCcw aria-hidden /> Reopen match
              </Button>
            </Step>
          ) : inProgress ? null : match.innings.length === 0 ? (
            <Step title="Start the match" description="Who bats first?">
              <div className="flex flex-wrap gap-3">
                {[match.homeTeamId!, match.awayTeamId!].map((id) => (
                  <Button key={id} size="lg" disabled={busy} onClick={() => run(`start-${id}`, () => startInnings(match.id, id), { onSuccess: (r) => apply(r) })}>
                    <TeamChip initial={map.get(id)?.initial ?? "?"} color={map.get(id)?.color} logo={map.get(id)?.logo} size="sm" />
                    {teamName(id)} bat first
                  </Button>
                ))}
              </div>
            </Step>
          ) : match.innings.length === 1 ? (
            <Step
              title="Innings break"
              description={`${teamName(firstBatted)} made ${summarizeInnings(match.innings[0]!).runs}. Target: ${summarizeInnings(match.innings[0]!).runs + 1}.`}
            >
              <div className="flex flex-wrap gap-3">
                {[match.homeTeamId!, match.awayTeamId!]
                  .filter((id) => id !== firstBatted)
                  .map((id) => (
                    <Button key={id} size="lg" disabled={busy} onClick={() => run(`start-${id}`, () => startInnings(match.id, id), { onSuccess: (r) => apply(r) })}>
                      Start chase: {teamName(id)} bat
                    </Button>
                  ))}
                <Button variant="outline" disabled={busy} onClick={() => run("undo", () => undoBall(match.id), { onSuccess: (r) => apply(r) })}>
                  <Undo2 aria-hidden /> Undo last ball
                </Button>
              </div>
            </Step>
          ) : preview ? (
            <Step title="Confirm the result" description="Both innings are done. Check the result and post it.">
              <p className="rounded-2xl bg-ink/50 px-4 py-3 font-heading text-3xl text-accent">{preview.text}</p>
              <div className="flex flex-wrap gap-3">
                <Button size="lg" disabled={busy} onClick={() => run("complete", () => completeMatch(match.id), { onSuccess: (r) => apply(r) })}>
                  <CheckCircle2 aria-hidden /> Post result
                </Button>
                <Button variant="outline" disabled={busy} onClick={() => run("undo", () => undoBall(match.id), { onSuccess: (r) => apply(r) })}>
                  <Undo2 aria-hidden /> Undo last ball
                </Button>
              </div>
            </Step>
          ) : null}

          {/* ------------------------------------------------ crease */}
          {inProgress && summary ? (
            <section aria-labelledby="crease-title" className="rounded-[var(--radius-card)] bg-royal p-5 sm:p-6">
              <div className="mb-4 flex items-center justify-between gap-3">
                <h2 id="crease-title" className="font-display text-xl font-extrabold uppercase italic text-white">
                  At the crease · over {summary.overs}
                </h2>
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={busy || (!striker && !nonStriker)}
                  onClick={() => updateCrease({ striker: nonStriker, nonStriker: striker })}
                >
                  <ArrowLeftRight aria-hidden /> Swap strike
                </Button>
              </div>
              <div className="grid gap-3 md:grid-cols-3">
                <CreaseSlot
                  id="cr-striker"
                  label="Striker"
                  star
                  value={striker}
                  options={battingSquad.filter((n) => n !== nonStriker)}
                  onChange={(v) => updateCrease({ striker: v })}
                  stat={striker ? statBat(batLine(striker)) : null}
                  prompt={!striker ? (summary.wickets > 0 || summary.legalBalls > 0 ? "New batter needed" : "Opening batter") : null}
                />
                <CreaseSlot
                  id="cr-non"
                  label="Non-striker"
                  value={nonStriker}
                  options={battingSquad.filter((n) => n !== striker)}
                  onChange={(v) => updateCrease({ nonStriker: v })}
                  stat={nonStriker ? statBat(batLine(nonStriker)) : null}
                  prompt={!nonStriker ? (summary.legalBalls > 0 ? "New batter needed" : "Opening batter") : null}
                />
                <CreaseSlot
                  id="cr-bowler"
                  label="Bowler"
                  value={bowler}
                  options={bowlingSquad}
                  onChange={(v) => updateCrease({ bowler: v })}
                  disabledReason={bowlerBlock}
                  describe={(n) => {
                    const balls = bowling?.ballsBy.get(n) ?? 0;
                    return `${n} · ${Math.floor(balls / 6)}.${balls % 6} ov`;
                  }}
                  stat={bowler ? statBowl(bowlLine(bowler)) : null}
                  prompt={!bowler ? (summary.legalBalls > 0 ? "Next over: pick a bowler" : "Opening bowler") : null}
                />
              </div>
            </section>
          ) : null}

          {/* ------------------------------------------------ ball pad */}
          {inProgress && summary ? (
            <section aria-labelledby="pad-title" className="rounded-[var(--radius-card)] bg-royal p-5 sm:p-6">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <h2 id="pad-title" className="font-display text-xl font-extrabold uppercase italic text-white">
                  {panel === "wicket" ? "Wicket" : "Next ball"}
                </h2>
                <p className="hidden items-center gap-1.5 text-xs text-lilac sm:flex">
                  <Keyboard className="size-3.5" aria-hidden /> Keys 0–6 score · W wicket · Esc clear
                </p>
              </div>

              {!ready ? (
                <p className="mb-4 rounded-2xl border border-dashed border-lilac/30 px-4 py-3 text-sm text-mist">
                  Choose the {[!striker && "striker", !nonStriker && battingSquad.length > 1 && "non-striker", !bowler && "bowler"].filter(Boolean).join(", ")} above
                  to score the next ball.
                </p>
              ) : null}

              <fieldset className="mb-5">
                <legend className="mb-2 text-xs font-bold uppercase tracking-wider text-lilac">Extra (optional)</legend>
                <div className="flex flex-wrap gap-2">
                  {EXTRAS.map((x) => (
                    <button
                      key={x.value}
                      type="button"
                      aria-pressed={extra === x.value}
                      title={x.hint}
                      onClick={() => setExtra(extra === x.value ? null : x.value)}
                      className={cn(
                        "min-h-11 rounded-full px-4 text-sm font-bold transition-colors",
                        extra === x.value ? "bg-accent text-ink" : "bg-ink/60 text-white hover:bg-ink",
                      )}
                    >
                      {x.label}
                    </button>
                  ))}
                </div>
                {extra ? <p className="mt-2 text-xs text-lilac">{EXTRAS.find((x) => x.value === extra)!.hint}</p> : null}
              </fieldset>

              {panel === "score" ? (
                <>
                  <p className="mb-2 text-xs font-bold uppercase tracking-wider text-lilac">
                    {extra === "wd" ? "Runs taken off the wide" : extra === "b" || extra === "lb" ? "Runs taken" : "Runs off the bat"} · tap to record
                  </p>
                  <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
                    {[0, 1, 2, 3, 4, 5, 6].map((r) => (
                      <button
                        key={r}
                        type="button"
                        disabled={!ready || busy || ((extra === "b" || extra === "lb") && r === 0)}
                        onClick={() => recordRuns(r)}
                        className={cn(
                          "flex h-16 flex-col items-center justify-center rounded-2xl font-heading text-3xl transition-transform enabled:active:scale-95 disabled:opacity-40",
                          r === 4 || r === 6 ? "bg-accent text-ink" : "bg-ink/60 text-white enabled:hover:bg-ink",
                        )}
                      >
                        {r}
                        {r === 4 || r === 6 ? <span className="font-sans text-[10px] font-bold not-italic">{r === 4 ? "FOUR" : "SIX"}</span> : null}
                      </button>
                    ))}
                    <button
                      type="button"
                      disabled={!ready || busy}
                      onClick={() => setPanel("wicket")}
                      className="flex h-16 flex-col items-center justify-center rounded-2xl bg-flame font-heading text-3xl text-white transition-transform enabled:active:scale-95 disabled:opacity-40"
                    >
                      W<span className="font-sans text-[10px] font-bold not-italic">WICKET</span>
                    </button>
                  </div>
                  {pendingKey === "ball" ? <p className="mt-3 text-sm text-lilac">Saving…</p> : null}
                </>
              ) : (
                <div className="space-y-5 rounded-2xl bg-ink/50 p-4">
                  <fieldset>
                    <legend className="mb-2 text-xs font-bold uppercase tracking-wider text-lilac">How out</legend>
                    <div className="flex flex-wrap gap-2">
                      {WICKET_KINDS.map((k) => {
                        const allowed = allowedKinds.includes(k);
                        return (
                          <button
                            key={k}
                            type="button"
                            disabled={!allowed}
                            aria-pressed={kind === k}
                            onClick={() => setWicketKind(k)}
                            className={cn(
                              "min-h-11 rounded-full px-4 text-sm font-bold capitalize disabled:opacity-35",
                              kind === k ? "bg-flame text-white" : "bg-ink/60 text-white enabled:hover:bg-ink",
                            )}
                          >
                            {k}
                          </button>
                        );
                      })}
                    </div>
                    {freeHit || extra ? (
                      <p className="mt-2 text-xs text-lilac">
                        {freeHit ? "Free hit: only run out is possible." : "Some dismissals aren't possible off this extra."}
                      </p>
                    ) : null}
                  </fieldset>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <fieldset>
                      <legend className="mb-2 text-xs font-bold uppercase tracking-wider text-lilac">Batter out</legend>
                      <div className="flex flex-wrap gap-2">
                        {(
                          [
                            ["striker", striker],
                            ["nonStriker", nonStriker],
                          ] as const
                        )
                          .filter(([, n]) => n)
                          .map(([end, n]) => (
                            <button
                              key={end}
                              type="button"
                              disabled={end === "nonStriker" && !canBeNonStriker}
                              aria-pressed={playerOut === n}
                              onClick={() => setOutEnd(end)}
                              className={cn(
                                "min-h-11 rounded-full px-4 text-sm font-bold disabled:opacity-35",
                                playerOut === n ? "bg-white text-ink" : "bg-ink/60 text-white enabled:hover:bg-ink",
                              )}
                            >
                              {n} {end === "striker" ? "★" : ""}
                            </button>
                          ))}
                      </div>
                    </fieldset>
                    {NEEDS_FIELDER.includes(kind) ? (
                      <div>
                        <Label htmlFor="wk-fielder">{kind === "stumped" ? "Wicket-keeper" : kind === "caught" ? "Caught by" : "Run out by"}</Label>
                        <PlayerPicker
                          id="wk-fielder"
                          value={fielder}
                          options={bowlingSquad}
                          onChange={setFielder}
                          placeholder={kind === "caught" ? "Bowler (caught & bowled)" : "Optional"}
                        />
                      </div>
                    ) : null}
                  </div>

                  {kind === "run out" ? (
                    <fieldset>
                      <legend className="mb-2 text-xs font-bold uppercase tracking-wider text-lilac">Runs completed before the run out</legend>
                      <div className="flex gap-2">
                        {[0, 1, 2, 3].map((r) => (
                          <button
                            key={r}
                            type="button"
                            aria-pressed={wicketRuns === r}
                            onClick={() => setWicketRuns(r)}
                            className={cn(
                              "size-11 rounded-full font-heading text-xl",
                              wicketRuns === r ? "bg-accent text-ink" : "bg-ink/60 text-white hover:bg-ink",
                            )}
                          >
                            {r}
                          </button>
                        ))}
                      </div>
                    </fieldset>
                  ) : null}

                  <p className="text-sm text-mist">
                    <strong className="text-white">{playerOut || "Batter"}</strong> {kind}
                    {fielder && NEEDS_FIELDER.includes(kind) ? ` (${fielder})` : ""}, bowler {bowler || "?"}
                    {extra ? ` · ${EXTRAS.find((x) => x.value === extra)!.label.toLowerCase()}` : ""}
                    {kind === "run out" && wicketRuns ? ` · ${wicketRuns} run${wicketRuns === 1 ? "" : "s"} completed` : ""}
                  </p>
                  <div className="flex flex-wrap gap-3">
                    <Button
                      variant="danger"
                      size="lg"
                      disabled={busy || !playerOut}
                      onClick={() =>
                        recordRuns(kind === "run out" ? wicketRuns : 0, {
                          kind,
                          playerOut,
                          fielder: NEEDS_FIELDER.includes(kind) ? fielder : undefined,
                        })
                      }
                    >
                      {pendingKey === "ball" ? "Saving…" : "Record wicket"}
                    </Button>
                    <Button variant="ghost" onClick={resetPad}>
                      Cancel
                    </Button>
                  </div>
                </div>
              )}

              <div className="mt-6 flex flex-wrap gap-3 border-t border-white/15 pt-5">
                <Button
                  variant="outline"
                  disabled={busy}
                  onClick={() => run("undo", () => undoBall(match.id), { onSuccess: (r) => apply(r) })}
                >
                  <Undo2 aria-hidden /> {inProgress.events.length ? "Undo last ball" : "Undo innings start"}
                </Button>
                <Button
                  variant="outline"
                  disabled={busy}
                  onClick={() => {
                    if (window.confirm("End this innings now? (Normally it ends by itself after the last over, all out, or when the target is reached.)")) {
                      run("end", () => endInnings(match.id), { onSuccess: (r) => apply(r) });
                    }
                  }}
                >
                  <Square aria-hidden /> End innings
                </Button>
              </div>
            </section>
          ) : null}
        </div>

        {/* ------------------------------------------------ tools */}
        <aside className="space-y-6">
          <QuickResult match={match} teamName={teamName} busy={busy} onSubmit={(o, note) => run("quick", () => setQuickResult(match.id, o, note), { onSuccess: (r) => apply(r) })} />

          <section aria-labelledby="danger-title" className="rounded-[var(--radius-card)] bg-royal p-5">
            <h2 id="danger-title" className="font-display text-lg font-extrabold uppercase italic text-white">
              Match tools
            </h2>
            <div className="mt-4 grid gap-2">
              {!finished ? (
                <Button
                  variant="outline"
                  disabled={busy || !teamsSet}
                  onClick={() => {
                    if (window.confirm("Mark this match as no result? Each team gets 1 point.")) {
                      run("abandon", () => abandonMatch(match.id), { onSuccess: (r) => apply(r) });
                    }
                  }}
                >
                  <CloudRain aria-hidden /> No result (rain, etc.)
                </Button>
              ) : (
                <Button variant="outline" disabled={busy} onClick={() => run("reopen", () => reopenMatch(match.id), { onSuccess: (r) => apply(r) })}>
                  <RotateCcw aria-hidden /> Reopen match
                </Button>
              )}
              <Button
                variant="danger"
                disabled={busy || (match.status === "upcoming" && match.innings.length === 0 && !match.result)}
                onClick={() => {
                  if (window.confirm("Reset this match? Every ball, both innings and the result are deleted. This can't be undone.")) {
                    run("reset", () => resetMatch(match.id), { onSuccess: (r) => { apply(r); resetPad(); } });
                  }
                }}
              >
                <Trash2 aria-hidden /> Reset match
              </Button>
            </div>
            <p className="mt-3 text-xs text-lilac">Reset clears every ball and the result, so you can score the match again from the start.</p>
          </section>
        </aside>
      </div>

      {/* ------------------------------------------------ scorecard */}
      <section aria-labelledby="preview-title">
        <h2 id="preview-title" className="mb-4 font-display text-2xl font-extrabold uppercase italic text-white">
          Full scorecard
        </h2>
        <Scorecard match={match} teams={map} squads={squads} />
      </section>
    </div>
  );
}

function openInnings(m: Match): Innings | null {
  const inn = m.innings[m.innings.length - 1];
  return inn && !inn.closed ? inn : null;
}

function statBat(line?: { runs: number; balls: number; fours: number; sixes: number }) {
  return line ? `${line.runs} (${line.balls}) · ${line.fours}×4 ${line.sixes}×6` : "0 (0)";
}
function statBowl(line?: { overs: string; maidens: number; runs: number; wickets: number }) {
  return line ? `${line.overs}-${line.maidens}-${line.runs}-${line.wickets}` : "0-0-0-0";
}

function Step({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <section className="space-y-4 rounded-[var(--radius-card)] border-2 border-accent/60 bg-royal p-5 sm:p-6">
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-accent">Next step</p>
        <h2 className="font-heading text-3xl text-white">{title}</h2>
        {description ? <p className="mt-1 text-mist">{description}</p> : null}
      </div>
      {children}
    </section>
  );
}

function BallChip({ code }: { code: string }) {
  return (
    <span
      className={cn(
        "inline-flex h-7 min-w-7 items-center justify-center rounded-full px-1.5 text-xs font-extrabold",
        code === "W" ? "bg-flame text-white" : code === "4" || code === "6" ? "bg-accent text-ink" : "bg-white/15 text-white",
      )}
    >
      {code}
    </span>
  );
}

function CreaseSlot({
  id,
  label,
  star,
  value,
  options,
  onChange,
  stat,
  prompt,
  disabledReason,
  describe,
}: {
  id: string;
  label: string;
  star?: boolean;
  value: string;
  options: string[];
  onChange: (v: string) => void;
  stat: string | null;
  prompt: string | null;
  disabledReason?: (name: string) => string | null;
  describe?: (name: string) => string;
}) {
  return (
    <div className={cn("rounded-2xl p-4", prompt ? "bg-accent/10 ring-2 ring-accent" : "bg-ink/50")}>
      <div className="mb-2 flex items-center justify-between gap-2">
        <Label htmlFor={id} className="mb-0 flex items-center gap-1.5">
          <UserRound className="size-4 text-lilac" aria-hidden />
          {label} {star ? <span className="text-accent">★</span> : null}
        </Label>
        {stat ? <span className="text-xs font-bold tabular-nums text-mist">{stat}</span> : null}
      </div>
      {prompt ? <p className="mb-2 text-xs font-bold text-accent">{prompt}</p> : null}
      <PlayerPicker id={id} value={value} options={options} onChange={onChange} disabledReason={disabledReason} describe={describe} />
    </div>
  );
}

/** Squad dropdown with an "Other name…" escape hatch for players not in the squad. */
function PlayerPicker({
  id,
  value,
  options,
  onChange,
  disabledReason,
  describe = (n) => n,
  placeholder = "Choose…",
}: {
  id: string;
  value: string;
  options: string[];
  onChange: (v: string) => void;
  disabledReason?: (name: string) => string | null;
  describe?: (name: string) => string;
  placeholder?: string;
}) {
  const [typing, setTyping] = useState(false);
  const [text, setText] = useState("");
  if (typing || options.length === 0) {
    return (
      <form
        className="flex min-w-0 gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const name = text.trim();
          if (!name) return;
          onChange(name);
          setText("");
          setTyping(false);
        }}
      >
        <Input id={id} className="min-w-0 flex-1" value={text} onChange={(e) => setText(e.target.value)} placeholder="Player name" maxLength={60} autoFocus={typing} />
        <Button type="submit" size="sm" variant="secondary" disabled={!text.trim()}>
          OK
        </Button>
        {options.length ? (
          <Button type="button" size="sm" variant="ghost" onClick={() => setTyping(false)} aria-label="Back to the list">
            <Pencil aria-hidden />
          </Button>
        ) : null}
      </form>
    );
  }
  const list = value && !options.includes(value) ? [value, ...options] : options;
  return (
    <Select
      id={id}
      value={value}
      onChange={(e) => {
        if (e.target.value === "__other") setTyping(true);
        else onChange(e.target.value);
      }}
    >
      <option value="">{placeholder}</option>
      {list.map((n) => {
        const why = n !== value ? disabledReason?.(n) : null;
        return (
          <option key={n} value={n} disabled={Boolean(why)}>
            {why ? `${n} (${why})` : describe(n)}
          </option>
        );
      })}
      <option value="__other">Other name…</option>
    </Select>
  );
}

function QuickResult({
  match,
  teamName,
  busy,
  onSubmit,
}: {
  match: Match;
  teamName: (id?: string | null) => string;
  busy: boolean;
  onSubmit: (o: QuickOutcome, note: string) => void;
}) {
  const [outcome, setOutcome] = useState<QuickOutcome | "">("");
  const [note, setNote] = useState("");
  const ready = Boolean(match.homeTeamId && match.awayTeamId);
  const options: { value: QuickOutcome; label: string }[] = [
    { value: "home", label: `${teamName(match.homeTeamId)} won` },
    { value: "away", label: `${teamName(match.awayTeamId)} won` },
    { value: "tie", label: "Tie" },
    { value: "noresult", label: "No result" },
  ];
  return (
    <section aria-labelledby="quick-title" className="rounded-[var(--radius-card)] bg-royal p-5">
      <h2 id="quick-title" className="font-display text-lg font-extrabold uppercase italic text-white">
        Quick result
      </h2>
      <p className="mt-1 text-xs text-lilac">Post the result directly, without scoring every ball. Any balls already scored are kept.</p>
      <form
        className="mt-4 space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (!outcome) return;
          const label = options.find((o) => o.value === outcome)!.label;
          if (window.confirm(`Post the result: ${label}?`)) onSubmit(outcome, note);
        }}
      >
        <div className="grid gap-2">
          {options.map((o) => (
            <label
              key={o.value}
              className={cn(
                "flex min-h-11 cursor-pointer items-center gap-3 rounded-xl px-3 text-sm font-semibold",
                outcome === o.value ? "bg-accent text-ink" : "bg-ink/50 text-white hover:bg-ink",
              )}
            >
              <input
                type="radio"
                name="quick-outcome"
                value={o.value}
                checked={outcome === o.value}
                onChange={() => setOutcome(o.value)}
                className="size-4 accent-[#0b1324]"
                disabled={!ready}
              />
              {o.label}
            </label>
          ))}
        </div>
        <div>
          <Label htmlFor="quick-note">Margin or note (optional)</Label>
          <Input id="quick-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. by 12 runs" maxLength={80} />
        </div>
        <Button type="submit" className="w-full" disabled={busy || !outcome || !ready}>
          <CheckCircle2 aria-hidden /> Post result
        </Button>
      </form>
    </section>
  );
}
