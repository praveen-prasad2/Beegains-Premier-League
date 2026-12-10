"use client";

import { useState } from "react";
import { Gavel, Pause, Play, RotateCcw, SkipForward, Timer, Undo2, XCircle, ListRestart, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import {
  hammerSold,
  markPlayerUnsold,
  nextPlayer,
  requeueUnsold,
  resetAuction,
  setAuctionRules,
  setIncrement,
  setTimer,
  startAuction,
  togglePause,
  undoBid,
} from "@/lib/actions/auction";
import { useActionRunner } from "@/lib/hooks/use-action";
import type { AuctionState, Player } from "@/types";

export function AdminControls({
  state,
  current,
  showSettings,
}: {
  state: AuctionState;
  current: Player | null;
  showSettings: boolean;
}) {
  const { run, pendingKey } = useActionRunner();
  const busy = pendingKey !== null;
  const hasBid = state.currentBid !== null;
  const running = state.status === "live" || state.status === "paused";
  const canStart = !running || !current;
  const [increment, setIncrementValue] = useState(String(state.increment));
  const [seconds, setSeconds] = useState(String(state.timerSeconds));

  const label = (key: string, text: string) => (pendingKey === key ? "Working…" : text);

  return (
    <div className="space-y-5">
      <h3 className="text-xs font-bold uppercase tracking-[0.2em] text-accent">Auctioneer controls</h3>

      {canStart ? (
        <Button size="lg" className="w-full sm:w-auto" disabled={busy} onClick={() => run("start", startAuction)}>
          <Play aria-hidden />
          {label("start", state.status === "not_started" ? "Start auction" : "Continue with waiting players")}
        </Button>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          <Button size="lg" disabled={busy || !hasBid} onClick={() => run("sold", hammerSold)} className="sm:col-span-2">
            <Gavel aria-hidden />
            {label("sold", "Hammer — Sold!")}
          </Button>
          <Button variant="outline" disabled={busy || hasBid} onClick={() => run("unsold", markPlayerUnsold)}>
            <XCircle aria-hidden />
            {label("unsold", "Unsold")}
          </Button>
          <Button variant="outline" disabled={busy || hasBid} onClick={() => run("next", nextPlayer)}>
            <SkipForward aria-hidden />
            {label("next", "Next player")}
          </Button>
          <Button variant="outline" disabled={busy} onClick={() => run("pause", togglePause)}>
            {state.status === "paused" ? <Play aria-hidden /> : <Pause aria-hidden />}
            {label("pause", state.status === "paused" ? "Resume" : "Pause")}
          </Button>
          <Button variant="outline" disabled={busy || !hasBid} onClick={() => run("undo", undoBid)}>
            <Undo2 aria-hidden />
            {label("undo", "Undo last bid")}
          </Button>
        </div>
      )}

      <div className="flex flex-wrap items-end gap-3 rounded-2xl bg-ink/50 p-4">
        <label className="flex min-h-11 cursor-pointer items-center gap-3 font-semibold text-white">
          <input
            type="checkbox"
            className="size-5 accent-[#34d399]"
            checked={state.timerEnabled}
            disabled={busy}
            onChange={(e) => run("timer", () => setTimer(e.target.checked, Number(seconds)))}
          />
          <Timer className="size-4" aria-hidden />
          Countdown timer
        </label>
        <div className="w-24">
          <Label htmlFor="timer-seconds" className="text-xs">Seconds</Label>
          <Input
            id="timer-seconds"
            type="number"
            min={3}
            max={120}
            value={seconds}
            onChange={(e) => setSeconds(e.target.value)}
            onBlur={() => {
              if (Number(seconds) !== state.timerSeconds) run("timer", () => setTimer(state.timerEnabled, Number(seconds)));
            }}
          />
        </div>
        <p className="text-xs text-lilac">Resets on every bid. When it hits zero, you decide: hammer or keep going.</p>
      </div>

      {showSettings ? (
        <div className="grid gap-4 rounded-2xl bg-ink/50 p-4 sm:grid-cols-2">
          <form
            className="flex items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              run("increment", () => setIncrement(Number(increment)));
            }}
          >
            <div className="flex-1">
              <Label htmlFor="increment">Bid increment (₹)</Label>
              <Input id="increment" type="number" min={1} value={increment} onChange={(e) => setIncrementValue(e.target.value)} />
            </div>
            <Button type="submit" variant="secondary" disabled={busy}>
              Save
            </Button>
          </form>
          <form
            className="flex flex-wrap items-end gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              const onePerDraw = (e.currentTarget.elements.namedItem("onePerDraw") as HTMLInputElement).checked;
              run("rules", () => setAuctionRules({ onePerDraw }));
            }}
          >
            <label className="flex min-h-11 items-center gap-2 text-sm font-semibold text-white">
              <input name="onePerDraw" type="checkbox" defaultChecked={state.onePerDraw} className="size-5 accent-[#34d399]" />
              One player per team per draw
            </label>
            <Button type="submit" variant="secondary" disabled={busy}>
              Save rules
            </Button>
          </form>
          <div className="flex flex-wrap items-end gap-2 sm:col-span-2">
            <Button variant="outline" disabled={busy} onClick={() => run("requeue", requeueUnsold)}>
              <ListRestart aria-hidden />
              {label("requeue", "Re-queue unsold")}
            </Button>
          </div>
        </div>
      ) : null}
      <div className="flex flex-wrap items-center gap-3 border-t border-white/15 pt-4">
        <Button
          variant="danger"
          disabled={busy}
          onClick={() => {
            if (window.confirm("Reset the whole auction? Every sale is undone and all purses are refilled. Icon players stay with their teams.")) {
              run("reset", resetAuction);
            }
          }}
        >
          <Trash2 aria-hidden />
          {label("reset", "Reset auction")}
        </Button>
        {!showSettings ? (
          <p className="flex items-center gap-2 text-xs text-lilac">
            <RotateCcw className="size-3.5" aria-hidden />
            Increment and re-queue are on the admin auction screen.
          </p>
        ) : null}
      </div>
    </div>
  );
}
