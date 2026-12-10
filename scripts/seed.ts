/**
 * Loads Season 1 placeholder data into MongoDB (MONGODB_DB).
 *
 *   npm run seed          create/overwrite teams, players, fixtures, auction state
 *   npm run seed:reset    same, and also delete the bid log
 *
 * Photos are left alone. Only the admin signs in (ADMIN_EMAIL / ADMIN_PASSWORD).
 *
 * Everything in [square brackets] is a placeholder: edit it here (then re-run)
 * or later in /admin.
 */
import { randomInt } from "node:crypto";
import { AUCTION_STATE_ID, COLLECTIONS, db, mongoClient } from "../lib/db";
import { initialAuctionState } from "../lib/auction";

const PURSE = 100_000; // ₹1,00,000 per team
const BASE_PRICE = 5_000; // ₹5,000 (edit per player in Admin -> Players)
const INCREMENT = 500; // ₹500
const OVERS_PER_INNINGS = 6;
const MAX_OVERS_PER_BOWLER = 2;

// Ids stay team-a/b/c so fixtures keep pointing at the same teams.
const teams = [
  { id: "team-a", name: "Super Kings", slug: "super-kings", initial: "SK", color: "#FDB913", logo: "/teams/super-kings.webp", captain: "[Captain A]" },
  { id: "team-b", name: "Knight Riders", slug: "knight-riders", initial: "KR", color: "#3A225D", logo: "/teams/knight-riders.webp", captain: "[Captain B]" },
  { id: "team-c", name: "Royal Challengers", slug: "royal-challengers", initial: "RC", color: "#D71920", logo: "/teams/royal-challengers.webp", captain: "[Captain C]" },
];

/** Icon players: not auctioned. Each team gets one at random every time the seed runs. */
const ICONS = ["Ansar", "Ajmal", "Safvan"];

/** Fisher-Yates shuffle with a cryptographically secure source. */
function shuffle<T>(items: T[]): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}
const iconTeam = new Map(shuffle(ICONS).map((name, i) => [name, teams[i]!.id]));

/** Auction draws of 3: each team buys one player from each draw. */
const DRAWS = [
  ["Abhishek", "Adarsh", "Sulthan"],
  ["Shafeek", "Sameer", "Shaheen"],
  ["Nishan", "Adil", "Safvan KC"],
  ["Dilshad", "Shimal", "Faris"],
  ["Riyas", "Kiran", "Ameen"],
  ["Jyothish", "Ajnas", "Fuad"],
  ["Cheriyan", "Savad", "Jinan"],
  ["Abhijith", "Asim", "Akhil"],
];

const slug = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
// Photos live in public/players/web/<slug>.webp.
const NO_PHOTO = new Set<string>();
const photo = (name: string) => (NO_PHOTO.has(name) ? null : `/players/web/${slug(name)}.webp`);
const BOWLERS = ["Ansar", "Ajmal", "Safvan", "Riyas", "Kiran", "Ameen"];
const ALL_ROUNDERS = ["Sulthan", "Shafeek", "Sameer", "Nishan", "Adil", "Safvan KC"];
const role = (name: string) => (BOWLERS.includes(name) ? "Bowler" : ALL_ROUNDERS.includes(name) ? "All-rounder" : "Batter");
const base = { role: "Batter", photoUrl: null as string | null, status: "pending", soldToTeamId: null, soldPrice: null, acquiredBy: null, resolvedAt: null };
let order = 0;
const players = [
  ...ICONS.map((name) => ({
    id: `icon-${slug(name)}`,
    name,
    ...base,
    photoUrl: photo(name), role: role(name),
    status: "sold",
    soldToTeamId: iconTeam.get(name)!,
    soldPrice: 0,
    acquiredBy: "icon",
    resolvedAt: Date.now(),
    basePrice: 0,
    draw: 0,
    isIcon: true,
    order: ++order,
  })),
  ...DRAWS.flatMap((names, i) =>
    names.map((name) => ({ id: `player-${slug(name)}`, name, ...base, photoUrl: photo(name), role: role(name), basePrice: BASE_PRICE, draw: i + 1, isIcon: false, order: ++order })),
  ),
];

const fixture = (
  id: string,
  matchNo: number,
  label: string,
  home: string | null,
  away: string | null,
  extra: Record<string, unknown> = {},
) => ({
  id,
  matchNo,
  label,
  stage: "league",
  date: "Thu, 17 Dec",
  time: "",
  venue: "Strikers Mud Court",
  homeTeamId: home,
  awayTeamId: away,
  homePlaceholder: null,
  awayPlaceholder: null,
  oversPerInnings: OVERS_PER_INNINGS,
  maxOversPerBowler: MAX_OVERS_PER_BOWLER,
  status: "upcoming",
  innings: [],
  result: null,
  ...extra,
});

const matches = [
  fixture("match-1", 1, "Match 1", "team-a", "team-b"),
  fixture("match-2", 2, "Match 2", "team-b", "team-c"),
  fixture("match-3", 3, "Match 3", "team-c", "team-a"),
  // Playoffs: 2nd v 3rd in the Semi-final; 1st goes straight to the Final. Teams fill in automatically.
  fixture("semi", 4, "Semi-final", null, null, { stage: "semi", homePlaceholder: "2nd", awayPlaceholder: "3rd" }),
  fixture("final", 5, "Final", null, null, { stage: "final", homePlaceholder: "1st", awayPlaceholder: "Semi-final winner" }),
];

async function main() {
  const reset = process.argv.includes("--reset");
  const d = await db();
  type Doc = { _id: string; [key: string]: unknown };
  const upsert = (name: string, docs: { id: string }[]) =>
    d.collection<Doc>(name).bulkWrite(
      docs.map(({ id, ...rest }) => ({ replaceOne: { filter: { _id: id }, replacement: rest, upsert: true } })),
    );

  await upsert(
    COLLECTIONS.teams,
    teams.map((t) => ({ ...t, ownerUid: null, ownerEmail: null, purse: PURSE, spent: 0, playerIds: players.filter((p) => p.soldToTeamId === t.id).map((p) => p.id) })),
  );
  // Replace the whole player pool (removes old placeholder players).
  await d.collection<Doc>(COLLECTIONS.players).deleteMany({ _id: { $nin: players.map((p) => p.id) } });
  await upsert(COLLECTIONS.players, players);
  await upsert(COLLECTIONS.matches, matches);
  await d
    .collection<Doc>(COLLECTIONS.auction)
    .replaceOne({ _id: AUCTION_STATE_ID }, { ...initialAuctionState(INCREMENT), updatedAt: Date.now() }, { upsert: true });

  if (reset) {
    const { deletedCount } = await d.collection(COLLECTIONS.bids).deleteMany({});
    console.log(`Deleted ${deletedCount} bids`);
  }

  await d.collection(COLLECTIONS.teams).createIndex({ slug: 1 }, { unique: true });
  await d.collection(COLLECTIONS.players).createIndex({ status: 1 });

  for (const t of teams) console.log(`Icon player: ${[...iconTeam].find(([, id]) => id === t.id)![0]} -> ${t.name}`);
  console.log(`Seeded ${teams.length} teams, ${players.length} players, ${matches.length} fixtures and the auction state.`);
  console.log("Next: sign in at /login with ADMIN_EMAIL / ADMIN_PASSWORD.");
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => (await mongoClient()).close());
