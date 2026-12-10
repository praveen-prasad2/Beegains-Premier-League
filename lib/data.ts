import "server-only";
import { cache } from "react";
import { AUCTION_STATE_ID, COLLECTIONS, db, fromDoc, fromDocs, isDbConfigured } from "@/lib/db";
import { initialAuctionState } from "@/lib/auction";
import type { AuctionState, Match, Player, Team } from "@/types";

/*
 * Server-side reads for Server Components and the live API routes. When the
 * database is not configured they return empty data, so the site still
 * renders its empty states on a fresh checkout.
 */

async function readAll<T>(name: string): Promise<T[]> {
  if (!isDbConfigured) return [];
  try {
    return fromDocs<T>(await (await db()).collection(name).find({}).toArray());
  } catch (err) {
    console.error(`[data] failed to read ${name}`, err);
    return [];
  }
}

export const getTeams = cache(async () =>
  (await readAll<Team>(COLLECTIONS.teams)).sort((a, b) => a.name.localeCompare(b.name)),
);

export const getPlayers = cache(async () =>
  (await readAll<Player>(COLLECTIONS.players)).sort((a, b) => a.order - b.order),
);

export const getMatches = cache(async () =>
  (await readAll<Match>(COLLECTIONS.matches)).sort((a, b) => a.matchNo - b.matchNo),
);

export const getMatch = cache(async (id: string): Promise<Match | null> => {
  if (!isDbConfigured) return null;
  return fromDoc<Match>(await (await db()).collection(COLLECTIONS.matches).findOne({ _id: id as never }));
});

export const getTeamBySlug = cache(async (slug: string): Promise<Team | null> => {
  const teams = await getTeams();
  return teams.find((t) => t.slug === slug) ?? null;
});

export const getAuctionState = cache(async (): Promise<AuctionState> => {
  if (!isDbConfigured) return initialAuctionState();
  const doc = await (await db()).collection(COLLECTIONS.auction).findOne({ _id: AUCTION_STATE_ID as never });
  if (!doc) return initialAuctionState();
  const { _id, ...state } = doc;
  return { ...initialAuctionState(), ...(state as Partial<AuctionState>) };
});

export function teamMap(teams: Team[]): Map<string, Team> {
  return new Map(teams.map((t) => [t.id, t]));
}
