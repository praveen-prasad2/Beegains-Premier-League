"use client";

import { useMemo } from "react";
import { drawProgress, initialAuctionState } from "@/lib/auction";
import { usePoll } from "@/lib/hooks/use-poll";
import type { AuctionState, Player, Team } from "@/types";

export interface AuctionSnapshot {
  state: AuctionState;
  players: Player[];
  teams: Team[];
}

export const AUCTION_POLL_MS = 1000;

/** Live auction state, players and teams (seeded with server data, then polled). */
export function useAuction(initial: AuctionSnapshot, intervalMs = AUCTION_POLL_MS) {
  const { data, error } = usePoll<AuctionSnapshot>("/api/live/auction", initial, intervalMs);

  return useMemo(() => {
    const state: AuctionState = { ...initialAuctionState(), ...data.state };
    const players = [...data.players].sort((a, b) => a.order - b.order);
    const teams = [...data.teams].sort((a, b) => a.name.localeCompare(b.name));
    const current = players.find((p) => p.id === state.currentPlayerId) ?? null;
    return {
      state,
      players,
      teams,
      teamById: new Map(teams.map((t) => [t.id, t])),
      current,
      progress: drawProgress(players, current),
      error,
    };
  }, [data, error]);
}
