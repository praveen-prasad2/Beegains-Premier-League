"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { ArrowLeftRight, CheckCircle2, CloudRain, RotateCcw, Square, Undo2 } from "lucide-react";
import { Scorecard } from "@/components/match/scorecard";
import { Badge, LiveBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/input";
import {
  abandonMatch,
  completeMatch,
  endInnings,
  recordBall,
  reopenMatch,
  setCrease,
  startInnings,
  undoBall,
} from "@/lib/actions/scoring";
import { useActionRunner } from "@/lib/hooks/use-action";
import { usePoll } from "@/lib/hooks/use-poll";
import { STATUS_LABEL } from "@/lib/match-helpers";
import { battersOut, bowlingStatus, isFreeHit, summarizeInnings } from "@/lib/scoring";
import { SEASON } from "@/lib/season";
import { cn } from "@/lib/utils";
import { WICKET_KINDS, type ExtraType, type Match, type Player, type Team, type WicketKind } from "@/types";

const RUNS = [0, 1, 2, 3, 4, 5, 6];
const EXTRAS: { value: ExtraType | null; label: string }[] = [
  { value: null, label: "None" },
  { value: "wd", label: "Wide" },
  { value: "nb", label: "No-ball" },
  { value: "b", label: "Bye" },
  { value: "lb", label: "Leg-bye" },
];

export function ScoringConsole({ initial, teams, players }: { initial: Match; teams: Team[]; players: Player[] }) {
  const { data } = usePoll<Match>(`/api/live/matches?id=${encodeURIComponent(initial.id)}`, initial, 5000);
  const match = data ?? initial;
  const map = new Map(teams.map((t) => [t.id, t]));
  const { run, pendingKey } = useActionRunner();
  const busy = pendingKey !== null;

  const current = match.innings[match.innings.length - 1];
  const inProgress = current && !current.closed ? current : null;
  const summary = inProgress ? summarizeInnings(inProgress) : null;
  const over = match.status === "completed" || match.status === "abandoned";

  const squad = (teamId?: string | null) => {
    const team = teamId ? map.get(teamId) : null;
    const names = players.filter((p) => p.soldToTeamId === teamId).map((p) => p.name);
    if (team?.captain && !names.includes(team.captain)) names.unshift(team.captain);
    return names;
  };

  // Ball entry state (kept between balls).
  const [batter, setBatter] = useState("");
  const [nonStriker, setNonStriker] = useState("");
  const [bowler, setBowler] = useState("");
  const [runs, setRuns] = useState(0);
  const [extra, setExtra] = useState<ExtraType | null>(null);
  const [isWicket, setIsWicket] = useState(false);
  const [wicketKind, setWicketKind] = useState<WicketKind>("bowled");
  const [playerOut, setPlayerOut] = useState("");
  const [fielder, setFielder] = useState("");

  // Load who is at the crease when an innings opens (or the page loads).
  const inningsKey = `${match.innings.length}-${inProgress ? "open" : "closed"}`;
  useEffect(() => {
    if (!inProgress) return;
    setBatter(inProgress.striker ?? "");
    setNonStriker(inProgress.nonStriker ?? "");
    setBowler(inProgress.bowler ?? "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inningsKey]);

  const swapEnds = () => {
    setBatter(nonStriker);
    setNonStriker(batter);
  };

  const submitBall = () => {
    if (!inProgress || !summary) return;
    const ball = {
      batter: batter.trim(),
      nonStriker: nonStriker.trim() || undefined,
      bowler: bowler.trim(),
      runs: extra === null || extra === "nb" ? runs : 0,
      extra,
      extraRuns: extra === "wd" ? 1 + runs : extra === "nb" ? 1 : extra === "b" || extra === "lb" ? runs : 0,
      wicket: isWicket
        ? { kind: wicketKind, playerOut: (playerOut || batter).trim(), fielder: fielder.trim() || undefined }
        : null,
    };
    const legal = extra !== "wd" && extra !== "nb";
    const endOfOver = legal && (summary.legalBalls + 1) % 6 === 0;

    // Rotate the strike on odd runs, and again at the end of the over.
    let striker = batter;
    let other = nonStriker;
    if (runs % 2 === 1) [striker, other] = [other, striker];
    if (endOfOver) [striker, other] = [other, striker];
    if (isWicket) {
      const out = (playerOut || batter).trim();
      if (striker === out) striker = "";
      if (other === out) other = "";
    }
    const after = { striker: striker || null, nonStriker: other || null, bowler: endOfOver ? null : bowler };

    run("ball", () => recordBall(match.id, ball, after), {
      quiet: true,
      onSuccess: (r) => {
        if (r.ok && r.message && r.message !== "Ball recorded.") {
          toast.info(r.message);
        }
        if (endOfOver) setBowler("");
        setBatter(striker);
        setNonStriker(other);
        setRuns(0);
        setExtra(null);
        setIsWicket(false);
        setPlayerOut("");
        setFielder("");
      },
    });
  };

  const out = inProgress ? battersOut(inProgress) : new Set<string>();
  const battingSquad = squad(inProgress?.battingTeamId).filter((n) => !out.has(n));
  const bowlingSquad = squad(inProgress?.bowlingTeamId);
  const maxOvers = match.maxOversPerBowler ?? SEASON.maxOversPerBowler;
  const bowling = inProgress ? bowlingStatus(inProgress, maxOvers) : null;
  const bowlerBlock = (name: string): string | null => {
    if (!bowling) return null;
    if (bowling.mustBowl) return name === bowling.mustBowl ? null : "finishing over";
    if (name === bowling.previousBowler) return "bowled last over";
    if (bowling.bowledOut.has(name)) return `${maxOvers} overs done`;
    return null;
  };
  const freeHit = inProgress ? isFreeHit(inProgress.events) : false;
  const overLabel = (name: string) => {
    const balls = bowling?.ballsBy.get(name) ?? 0;
    return `${Math.floor(balls / 6)}.${balls % 6}`;
  };
  const canStartInnings = !over && !inProgress && match.innings.length < 2 && match.homeTeamId && match.awayTeamId;
  const firstBatted = match.innings[0]?.battingTeamId;

  return (
    <div className="space-y-8">
      <section className="rounded-[var(--radius-card)] bg-violet p-5 sm:p-6" aria-label="Match controls">
        <div className="flex flex-wrap items-center gap-3">
          {match.status === "live" ? <LiveBadge /> : <Badge variant="outline">{STATUS_LABEL[match.status]}</Badge>}
          {summary ? (
            <p className="font-heading text-3xl text-white">
              {map.get(inProgress!.battingTeamId)?.name}: {summary.runs}/{summary.wickets}{" "}
              <span className="text-xl text-lilac">({summary.overs} / {match.oversPerInnings} ov)</span>
            </p>
          ) : null}
          {match.result ? <p className="font-semibold text-white">{match.result.text}</p> : null}
        </div>

        {canStartInnings ? (
          <div className="mt-5">
            <p className="mb-3 text-mist">{match.innings.length === 0 ? "Who bats first?" : "Start the second innings:"}</p>
            <div className="flex flex-wrap gap-3">
              {[match.homeTeamId!, match.awayTeamId!]
                .filter((id) => id !== firstBatted)
                .map((id) => (
                  <Button key={id} size="lg" disabled={busy} onClick={() => run(`start-${id}`, () => startInnings(match.id, id))}>
                    {map.get(id)?.name ?? "Team"} bat
                  </Button>
                ))}
            </div>
          </div>
        ) : null}

        {!match.homeTeamId || !match.awayTeamId ? (
          <p className="mt-4 text-mist">Set both teams on this fixture (Admin → Fixtures) before scoring.</p>
        ) : null}

        <div className="mt-6 flex flex-wrap gap-3 border-t border-white/15 pt-5">
          {!over ? (
            <>
              <Button variant="outline" disabled={busy || !current || current.events.length === 0} onClick={() => run("undo", () => undoBall(match.id))}>
                <Undo2 aria-hidden /> Undo last ball
              </Button>
              <Button variant="outline" disabled={busy || !inProgress} onClick={() => run("end", () => endInnings(match.id))}>
                <Square aria-hidden /> End innings
              </Button>
              <Button
                disabled={busy || match.innings.length < 2}
                onClick={() => {
                  if (window.confirm("Complete the match and post the result?")) run("complete", () => completeMatch(match.id));
                }}
              >
                <CheckCircle2 aria-hidden /> Complete match
              </Button>
              <Button
                variant="ghost"
                disabled={busy}
                onClick={() => {
                  if (window.confirm("Mark this match as no result (1 point each)?")) run("abandon", () => abandonMatch(match.id));
                }}
              >
                <CloudRain aria-hidden /> No result
              </Button>
            </>
          ) : (
            <Button variant="outline" disabled={busy} onClick={() => run("reopen", () => reopenMatch(match.id))}>
              <RotateCcw aria-hidden /> Reopen match
            </Button>
          )}
        </div>
      </section>

      {inProgress ? (
        <form
          aria-labelledby="ball-title"
          className="space-y-5 rounded-[var(--radius-card)] bg-royal p-5 sm:p-6"
          onSubmit={(e) => {
            e.preventDefault();
            submitBall();
          }}
        >
          <h2 id="ball-title" className="font-display text-2xl font-extrabold uppercase italic text-white">
            Record ball {summary ? `· over ${summary.overs}` : ""}
          </h2>
          {freeHit ? (
            <p role="status" className="inline-flex rounded-full bg-accent px-4 py-1 font-bold text-ink">
              FREE HIT: the batter can only be out run out
            </p>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-[1fr_auto_1fr_1fr] sm:items-end">
            <div>
              <Label htmlFor="sc-batter">Striker</Label>
              <PlayerField id="sc-batter" value={batter} onChange={setBatter} options={battingSquad.filter((n) => n !== nonStriker)} required />
            </div>
            <Button type="button" variant="ghost" size="icon" aria-label="Swap striker and non-striker" onClick={swapEnds}>
              <ArrowLeftRight />
            </Button>
            <div>
              <Label htmlFor="sc-non">Non-striker</Label>
              <PlayerField id="sc-non" value={nonStriker} onChange={setNonStriker} options={battingSquad.filter((n) => n !== batter)} />
            </div>
            <div>
              <Label htmlFor="sc-bowler">Bowler</Label>
              <PlayerField
                id="sc-bowler"
                value={bowler}
                onChange={setBowler}
                options={bowlingSquad}
                describe={(n) => {
                  const why = bowlerBlock(n);
                  return why ? `${n} (${why})` : `${n} · ${overLabel(n)} ov`;
                }}
                disabledOption={(n) => Boolean(bowlerBlock(n))}
                required
              />
            </div>
          </div>

          <fieldset>
            <legend className="mb-2 text-sm font-semibold text-mist">Runs {extra === "wd" ? "(run beyond the wide)" : extra === "b" || extra === "lb" ? "(byes run)" : "(off the bat)"}</legend>
            <div className="flex flex-wrap gap-2">
              {RUNS.map((r) => (
                <button
                  key={r}
                  type="button"
                  aria-pressed={runs === r}
                  onClick={() => setRuns(r)}
                  className={cn(
                    "size-12 rounded-full font-heading text-2xl",
                    runs === r ? "bg-accent text-ink" : "bg-ink/60 text-white hover:bg-ink",
                  )}
                >
                  {r}
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset>
            <legend className="mb-2 text-sm font-semibold text-mist">Extra</legend>
            <div className="flex flex-wrap gap-2">
              {EXTRAS.map((x) => (
                <button
                  key={x.label}
                  type="button"
                  aria-pressed={extra === x.value}
                  onClick={() => setExtra(x.value)}
                  className={cn(
                    "min-h-11 rounded-full px-4 text-sm font-bold",
                    extra === x.value ? "bg-accent text-ink" : "bg-ink/60 text-white hover:bg-ink",
                  )}
                >
                  {x.label}
                </button>
              ))}
            </div>
          </fieldset>

          <div className="space-y-3 rounded-2xl bg-ink/50 p-4">
            <label className="flex min-h-11 items-center gap-3 font-semibold text-white">
              <input type="checkbox" className="size-5 accent-[#34d399]" checked={isWicket} onChange={(e) => setIsWicket(e.target.checked)} />
              Wicket on this ball
            </label>
            {isWicket ? (
              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <Label htmlFor="sc-kind">How out</Label>
                  <Select id="sc-kind" value={wicketKind} onChange={(e) => setWicketKind(e.target.value as WicketKind)}>
                    {WICKET_KINDS.map((k) => (
                      <option key={k} value={k}>
                        {k}
                      </option>
                    ))}
                  </Select>
                </div>
                <div>
                  <Label htmlFor="sc-out">Batter out</Label>
                  <Select id="sc-out" value={playerOut || batter} onChange={(e) => setPlayerOut(e.target.value)}>
                    {[batter, nonStriker].filter(Boolean).map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </Select>
                </div>
                <div>
                  <Label htmlFor="sc-fielder">Fielder (optional)</Label>
                  <PlayerField id="sc-fielder" value={fielder} onChange={setFielder} options={bowlingSquad} />
                </div>
              </div>
            ) : null}
          </div>

          <Button type="submit" size="lg" className="w-full sm:w-auto" disabled={busy || !batter.trim() || !bowler.trim()}>
            {pendingKey === "ball" ? "Saving…" : "Record ball"}
          </Button>
          <Button
            type="button"
            variant="outline"
            className="ml-0 w-full sm:ml-3 sm:w-auto"
            disabled={busy}
            onClick={() =>
              run("crease", () =>
                setCrease(match.id, { striker: batter || null, nonStriker: nonStriker || null, bowler: bowler || null }),
              )
            }
          >
            Show on live screen
          </Button>
        </form>
      ) : null}

      <section aria-labelledby="preview-title">
        <h2 id="preview-title" className="mb-4 font-display text-2xl font-extrabold uppercase italic text-white">
          Scorecard
        </h2>
        <Scorecard match={match} teams={map} />
      </section>
    </div>
  );
}

/** A squad dropdown, or a free-text box when no squad is set up yet. */
function PlayerField({
  id,
  value,
  onChange,
  options,
  required,
  describe = (n) => n,
  disabledOption = () => false,
}: {
  id: string;
  value: string;
  onChange: (v: string) => void;
  options: string[];
  required?: boolean;
  describe?: (name: string) => string;
  disabledOption?: (name: string) => boolean;
}) {
  if (options.length === 0) {
    return <Input id={id} value={value} onChange={(e) => onChange(e.target.value)} required={required} />;
  }
  const list = value && !options.includes(value) ? [value, ...options] : options;
  return (
    <Select id={id} value={value} onChange={(e) => onChange(e.target.value)} required={required}>
      <option value="">Choose…</option>
      {list.map((n) => (
        <option key={n} value={n} disabled={n !== value && disabledOption(n)}>
          {describe(n)}
        </option>
      ))}
    </Select>
  );
}
