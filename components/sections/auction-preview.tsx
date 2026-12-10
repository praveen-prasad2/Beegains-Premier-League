"use client";

import Link from "next/link";
import { ArrowRight, Gavel } from "lucide-react";
import { LiveBadge, Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PlayerAvatar } from "@/components/auction/player-avatar";
import { TeamPill } from "@/components/match/team-chip";
import { useAuction, type AuctionSnapshot } from "@/lib/hooks/use-auction";
import { formatMoney } from "@/lib/utils";

export function AuctionPreview({ initial }: { initial: AuctionSnapshot }) {
  const { state, players, teamById, current, progress } = useAuction(initial, 3000);
  const sold = players.filter((p) => p.status === "sold").length;
  const leading = state.leadingTeamId ? teamById.get(state.leadingTeamId) : null;

  const statusText = {
    not_started: "The auction hasn't started yet. The auctioneer takes bids for every player, live.",
    live: "Bidding is happening right now. Jump in and watch every bid land.",
    paused: "The auctioneer has paused the auction. It will resume shortly.",
    completed: "The auction is done. See where every player went.",
  }[state.status];

  return (
    <section aria-labelledby="auction-title" className="bg-royal">
      <div className="container-page grid items-center gap-8 py-14 sm:py-20 lg:grid-cols-[1fr_1.1fr]">
        <div>
          <p className="mb-2 text-xs font-bold uppercase tracking-[0.2em] text-accent">Player Auction</p>
          <h2 id="auction-title" className="font-heading text-5xl text-white sm:text-6xl">
            Live auction room
          </h2>
          <p className="mt-4 max-w-lg text-lg text-mist">{statusText}</p>
          <dl className="mt-6 flex gap-8">
            <div>
              <dt className="text-xs font-bold uppercase tracking-wider text-lilac">Players</dt>
              <dd className="font-heading text-4xl text-white">{players.length}</dd>
            </div>
            <div>
              <dt className="text-xs font-bold uppercase tracking-wider text-lilac">Sold</dt>
              <dd className="font-heading text-4xl text-white">{sold}</dd>
            </div>
            <div>
              <dt className="text-xs font-bold uppercase tracking-wider text-lilac">Purse / team</dt>
              <dd className="font-heading text-4xl text-white">{formatMoney(initial.teams[0]?.purse ?? 100000)}</dd>
            </div>
          </dl>
          <Button asChild size="lg" className="mt-8">
            <Link href="/auction">
              <Gavel aria-hidden />
              Enter the Auction Room
              <ArrowRight aria-hidden />
            </Link>
          </Button>
        </div>

        <div className="rounded-[var(--radius-card)] bg-violet p-6">
          <div className="mb-5 flex items-center justify-between">
            <p className="font-display text-xl font-extrabold uppercase italic text-white">On the block</p>
            {state.status === "live" ? <LiveBadge /> : <Badge variant="outline">{state.status.replace("_", " ")}</Badge>}
          </div>
          {current ? (
            <div className="flex items-center gap-5">
              <PlayerAvatar player={current} size="lg" />
              <div className="min-w-0">
                <p className="text-sm text-lilac">{progress ? `Draw ${progress.draw} of ${progress.totalDraws}` : "Icon player"}</p>
                <p className="truncate font-heading text-4xl text-white">{current.name}</p>
                <p className="text-mist">{current.role} · Base {formatMoney(current.basePrice)}</p>
                <p className="mt-3 flex flex-wrap items-center gap-2 text-lg">
                  <span className="font-heading text-3xl text-accent">
                    {state.currentBid === null ? "No bids" : formatMoney(state.currentBid)}
                  </span>
                  {leading ? <TeamPill name={leading.name} color={leading.color} /> : null}
                </p>
              </div>
            </div>
          ) : (
            <p className="text-mist">
              {state.status === "completed" ? "All lots are done." : "The first player will appear here when bidding opens."}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
