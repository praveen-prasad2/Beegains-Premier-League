"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { AlertTriangle, LogIn } from "lucide-react";
import { AdminControls } from "@/components/auction/admin-controls";
import { AuctionComplete } from "@/components/auction/auction-complete";
import { IconPlayers } from "@/components/auction/icon-players";
import { Countdown } from "@/components/auction/countdown";
import { PlayerAvatar } from "@/components/auction/player-avatar";
import { SoldLog } from "@/components/auction/sold-log";
import { TeamPurses } from "@/components/auction/team-purses";
import { TeamPill } from "@/components/match/team-chip";
import { Badge, LiveBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { placeBid } from "@/lib/actions/auction";
import { bidBlocker, maxBid, nextBid } from "@/lib/auction";
import { useActionRunner } from "@/lib/hooks/use-action";
import { useAuction, type AuctionSnapshot } from "@/lib/hooks/use-auction";
import { cn, formatMoney, textOn } from "@/lib/utils";
import type { AuctionStatus, Team, UserRole } from "@/types";

export interface Viewer {
  uid: string;
  role: UserRole;
  teamId?: string | null;
  displayName?: string | null;
}

const STATUS: Record<AuctionStatus, string> = {
  not_started: "Not started",
  live: "Live",
  paused: "Paused",
  completed: "Completed",
};

export function AuctionRoom({
  initial,
  viewer,
  showSettings = false,
}: {
  initial: AuctionSnapshot;
  viewer: Viewer | null;
  /** Extra admin settings (increment, re-queue, reset) on /admin/auction. */
  showSettings?: boolean;
}) {
  const auction = useAuction(initial);
  const { state, players, teams, teamById, current, progress } = auction;
  const isAdmin = viewer?.role === "admin";
  const { run, pendingKey } = useActionRunner();

  // Flash the bid and announce it whenever a new bid lands.
  const [flashKey, setFlashKey] = useState(0);
  const [announcement, setAnnouncement] = useState("");
  const lastBid = useRef<string | null>(null);
  useEffect(() => {
    const top = state.history[state.history.length - 1];
    const id = top?.bidId ?? null;
    if (id && lastBid.current !== null && id !== lastBid.current) {
      setFlashKey((k) => k + 1);
      const team = teamById.get(top!.teamId);
      setAnnouncement(`New bid: ${top!.amount} points by ${team?.name ?? "a team"}.`);
    }
    lastBid.current = id ?? "";
  }, [state.history, teamById]);

  const leading = state.leadingTeamId ? teamById.get(state.leadingTeamId) ?? null : null;
  const amount = current ? nextBid(state, current.basePrice) : null;

  const bid = (team: Team) => {
    if (!current || amount === null) return;
    run(`bid-${team.id}`, () => placeBid({ teamId: team.id, playerId: current.id, expectedBid: amount }));
  };

  return (
    <div className="space-y-6">
      <p className="sr-only" aria-live="polite" aria-atomic>
        {announcement}
      </p>

      <div className="flex flex-wrap items-center gap-3">
        {state.status === "live" ? <LiveBadge /> : <Badge variant="outline">{STATUS[state.status]}</Badge>}
        {state.timerEnabled && state.status === "live" && current ? (
          <Countdown endsAt={state.timerEndsAt} seconds={state.timerSeconds} />
        ) : null}
        <ViewerNote viewer={viewer} />
      </div>

      {auction.error ? (
        <p role="alert" className="flex items-center gap-2 rounded-2xl bg-[#7f1d1d] px-4 py-3 text-white">
          <AlertTriangle className="size-4" aria-hidden /> Live updates are unavailable: {auction.error}
        </p>
      ) : null}

      <IconPlayers players={players} teams={teams} />

      {state.status === "completed" ? (
        <>
          <AuctionComplete players={players} teams={teams} />
          {isAdmin ? <AdminControls state={state} current={null} showSettings={showSettings} /> : null}
        </>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
          <section aria-labelledby="block-title" className="rounded-[var(--radius-card)] bg-royal p-5 sm:p-7">
            <h2 id="block-title" className="font-display text-xl font-extrabold uppercase italic text-white">
              On the block
            </h2>

            {current ? (
              <>
                <div className="mt-5 flex flex-col gap-5 sm:flex-row sm:items-center">
                  <PlayerAvatar player={current} size="xl" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-lilac">
                      {progress
                        ? `Draw ${progress.draw} of ${progress.totalDraws} · player ${progress.index} of ${progress.size}`
                        : null}
                    </p>
                    <p className="font-heading text-5xl break-words text-white sm:text-6xl">{current.name}</p>
                    <p className="mt-1 text-lg text-mist">
                      {current.role} · Base price {formatMoney(current.basePrice)}
                    </p>
                  </div>
                </div>

                <div className="mt-6 rounded-2xl bg-ink/60 p-5">
                  <p className="text-xs font-bold uppercase tracking-[0.2em] text-lilac">Current bid</p>
                  <p
                    key={flashKey}
                    className={cn(
                      "mt-1 inline-block rounded-xl font-heading text-6xl text-white sm:text-7xl",
                      flashKey > 0 && "animate-bid-flash",
                    )}
                  >
                    {state.currentBid === null ? "No bids" : formatMoney(state.currentBid)}
                  </p>
                  <p className="mt-3 flex flex-wrap items-center gap-2 text-mist">
                    {leading ? (
                      <>
                        Leading: <TeamPill name={leading.name} color={leading.color} />
                      </>
                    ) : (
                      "Bidding opens at the base price."
                    )}
                  </p>
                </div>

                <div className="mt-6 grid gap-3 sm:grid-cols-3">
                  {teams.map((team) => {
                    const blocker = bidBlocker(state, current, team, players);
                    const limit = maxBid(team, players, current);
                    const reason = !isAdmin ? "The auctioneer enters bids." : blocker;
                    const describedBy = reason ? `bid-why-${team.id}` : undefined;
                    return (
                      <div key={team.id}>
                        <button
                          type="button"
                          onClick={() => bid(team)}
                          disabled={Boolean(reason) || pendingKey !== null}
                          aria-describedby={describedBy}
                          className="flex min-h-16 w-full flex-col items-center justify-center rounded-2xl px-3 py-2 ring-1 ring-white/30 transition-transform enabled:hover:scale-[1.02] enabled:active:scale-95 disabled:cursor-not-allowed disabled:opacity-45"
                          style={{ backgroundColor: team.color, color: textOn(team.color) }}
                        >
                          <span className="text-xs font-bold uppercase tracking-wider">{team.name}</span>
                          <span className="font-heading text-2xl">
                            {pendingKey === `bid-${team.id}` ? "Bidding…" : `Bid ${formatMoney(amount)}`}
                          </span>
                          <span className="text-[11px] font-semibold opacity-90">Max {formatMoney(Math.max(0, limit))}</span>
                        </button>
                        {reason ? (
                          <p id={describedBy} className="mt-1 text-center text-xs text-lilac">
                            {reason}
                          </p>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              </>
            ) : (
              <p className="mt-4 text-lg text-mist">
                {state.status === "not_started"
                  ? "The auction hasn't started yet. Players come up draw by draw, picked at random within each draw."
                  : "Waiting for the next player…"}
              </p>
            )}

            {isAdmin ? (
              <div className="mt-8 border-t border-white/15 pt-6">
                <AdminControls state={state} current={current} showSettings={showSettings} />
              </div>
            ) : null}
          </section>

          <div className="space-y-6">
            <TeamPurses teams={teams} players={players} leadingTeamId={state.leadingTeamId} />
            <SoldLog players={players} teamById={teamById} />
          </div>
        </div>
      )}
    </div>
  );
}

function ViewerNote({ viewer }: { viewer: Viewer | null }) {
  if (!viewer) {
    return (
      <Link
        href="/login?next=/auction"
        className="ml-auto inline-flex min-h-11 items-center gap-2 rounded-full px-3 text-sm font-semibold text-cream hover:underline"
      >
        <LogIn className="size-4" aria-hidden /> Admin sign in
      </Link>
    );
  }
  const text =
    viewer.role === "admin" ? "You are the auctioneer: you bid for every team." : "You're watching. The auctioneer enters bids.";
  return <p className="ml-auto text-sm text-lilac">{text}</p>;
}
