/**
 * Demo data for checking the site before match day.
 *
 *   npm run demo         finish the auction with sample prices, then play every
 *                        match ball by ball (league, Semi-final, Final)
 *   npm run demo:clear   undo it: auction back to the start (icon players stay),
 *                        every match back to "upcoming"
 *
 * Teams, players, icon players, fixtures' dates and venues are left alone.
 * Every ball goes through the same law checks as the scoring console.
 */
import { AUCTION_STATE_ID, COLLECTIONS, db, fromDocs, mongoClient } from "../lib/db";
import { initialAuctionState, recomputeTeams } from "../lib/auction";
import { resolveKnockouts } from "../lib/knockouts";
import { decideResult, isFreeHit, summarizeInnings, validateBall } from "../lib/scoring";
import { SEASON } from "../lib/season";
import type { AuctionState, BallEvent, Innings, Match, Player, Team, WicketKind } from "../types";

type Doc = { _id: string; [key: string]: unknown };

// Small seeded RNG so the demo is the same every run.
let seed = 20261217;
const rand = () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};
const pick = <T>(items: T[]): T => items[Math.floor(rand() * items.length)]!;
const shuffle = <T>(items: T[]): T[] => {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
};

async function main() {
  const clear = process.argv.includes("--clear");
  const d = await db();
  const players = fromDocs<Player>(await d.collection<Doc>(COLLECTIONS.players).find({}).toArray());
  let teams = fromDocs<Team>(await d.collection<Doc>(COLLECTIONS.teams).find({}).toArray());
  const matches = fromDocs<Match>(await d.collection<Doc>(COLLECTIONS.matches).find({}).toArray()).sort((a, b) => a.matchNo - b.matchNo);
  const state = (await d.collection<Doc>(COLLECTIONS.auction).findOne({ _id: AUCTION_STATE_ID })) as unknown as AuctionState | null;

  // ------------------------------------------------------------ auction
  const now = Date.now();
  const updatedPlayers = players.map((p): Player => {
    if (p.isIcon) return p;
    return { ...p, status: "pending", soldToTeamId: null, soldPrice: null, acquiredBy: null, resolvedAt: null };
  });
  if (!clear) {
    const draws = [...new Set(updatedPlayers.filter((p) => !p.isIcon).map((p) => p.draw))].sort((a, b) => a - b);
    let t = now - draws.length * 3 * 60_000;
    for (const draw of draws) {
      const pot = shuffle(updatedPlayers.filter((p) => !p.isIcon && p.draw === draw));
      const order = shuffle(teams.map((x) => x.id));
      pot.forEach((p, i) => {
        const teamId = order[i % order.length]!;
        const price = p.basePrice + Math.floor(rand() * 13) * 500; // base .. base + ₹6,000
        Object.assign(p, { status: "sold", soldToTeamId: teamId, soldPrice: price, acquiredBy: "auction", resolvedAt: (t += 60_000) });
      });
    }
  }
  for (const p of updatedPlayers) {
    await d.collection<Doc>(COLLECTIONS.players).updateOne(
      { _id: p.id },
      { $set: { status: p.status, soldToTeamId: p.soldToTeamId ?? null, soldPrice: p.soldPrice ?? null, acquiredBy: p.acquiredBy ?? null, resolvedAt: p.resolvedAt ?? null } },
    );
  }
  teams = recomputeTeams(teams, updatedPlayers);
  for (const team of teams) {
    await d.collection<Doc>(COLLECTIONS.teams).updateOne({ _id: team.id }, { $set: { spent: team.spent, playerIds: team.playerIds } });
  }
  await d.collection<Doc>(COLLECTIONS.bids).deleteMany({});
  const base = initialAuctionState(state?.increment);
  await d.collection<Doc>(COLLECTIONS.auction).replaceOne(
    { _id: AUCTION_STATE_ID },
    {
      ...base,
      timerEnabled: state?.timerEnabled ?? base.timerEnabled,
      timerSeconds: state?.timerSeconds ?? base.timerSeconds,
      onePerDraw: state?.onePerDraw ?? base.onePerDraw,
      status: clear ? "not_started" : "completed",
      updatedAt: now,
    },
    { upsert: true },
  );
  console.log(clear ? "Auction reset (icon players kept)." : "Auction completed with sample prices.");

  // ------------------------------------------------------------ matches
  const blank = (m: Match): Match => ({
    ...m,
    status: "upcoming",
    innings: [],
    result: null,
    ...(m.stage === "league" ? {} : { homeTeamId: null, awayTeamId: null }),
  });
  let all = matches.map(blank);

  if (!clear) {
    const squadOf = (teamId: string) =>
      updatedPlayers
        .filter((p) => p.soldToTeamId === teamId)
        .sort((a, b) => Number(b.isIcon) - Number(a.isIcon) || a.draw - b.draw)
        .map((p) => p.name);

    const playMatch = (m: Match): Match => {
      const tossWinner = rand() < 0.5 ? m.homeTeamId! : m.awayTeamId!;
      const other = tossWinner === m.homeTeamId ? m.awayTeamId! : m.homeTeamId!;
      const first = simulateInnings(m, tossWinner, other, squadOf(tossWinner), squadOf(other), null);
      const target = summarizeInnings(first).runs + 1;
      const second = simulateInnings(m, other, tossWinner, squadOf(other), squadOf(tossWinner), target);
      const played: Match = { ...m, status: "completed", innings: [first, second] };
      return { ...played, result: decideResult(played, teams), updatedAt: Date.now() };
    };

    // League first, then fill and play the playoffs in order.
    all = all.map((m) => (m.stage === "league" && m.homeTeamId && m.awayTeamId ? playMatch(m) : m));
    for (const stage of ["semi", "final"] as const) {
      for (const u of resolveKnockouts(teams, all)) {
        all = all.map((m) => (m.id === u.id ? { ...m, homeTeamId: u.homeTeamId, awayTeamId: u.awayTeamId } : m));
      }
      all = all.map((m) => (m.stage === stage && m.homeTeamId && m.awayTeamId ? playMatch(m) : m));
    }
  }

  for (const m of all) {
    await d.collection<Doc>(COLLECTIONS.matches).updateOne(
      { _id: m.id },
      { $set: { status: m.status, innings: m.innings, result: m.result, homeTeamId: m.homeTeamId, awayTeamId: m.awayTeamId, updatedAt: Date.now() } },
    );
    const label = `${m.label}: ${teams.find((t) => t.id === m.homeTeamId)?.name ?? "TBC"} v ${teams.find((t) => t.id === m.awayTeamId)?.name ?? "TBC"}`;
    const score = m.innings.map((i) => {
      const s = summarizeInnings(i);
      return `${s.runs}/${s.wickets} (${s.overs})`;
    });
    console.log(`${label}${score.length ? ` · ${score.join(" v ")} · ${m.result?.text}` : " · upcoming"}`);
  }
  console.log(clear ? "Demo data cleared." : "Demo data loaded. Open /points-table, /stats and /fixtures to check it.");
}

/** Play one innings ball by ball. Stops at the overs, all out, or the target. */
function simulateInnings(m: Match, batTeam: string, bowlTeam: string, batters: string[], fielders: string[], target: number | null): Innings {
  const inn: Innings = { battingTeamId: batTeam, bowlingTeamId: bowlTeam, events: [], closed: false, striker: null, nonStriker: null, bowler: null };
  const rules = { oversPerInnings: m.oversPerInnings, maxOversPerBowler: m.maxOversPerBowler ?? SEASON.maxOversPerBowler };
  const order = batters.length >= 2 ? batters : [...batters, "Batter 2", "Batter 3"];
  // Bowlers: the last five of the fielding side, in turn (never two overs in a row).
  const attack = (fielders.length >= 5 ? fielders.slice(-5) : [...fielders, "Bowler A", "Bowler B", "Bowler C"].slice(0, 5)).reverse();
  const keeper = fielders[1] ?? fielders[0] ?? "Keeper";
  let next = 2;
  let striker = order[0]!;
  let nonStriker = order[1]!;
  let t = Date.now() - 3 * 3600_000;

  const done = () => {
    const s = summarizeInnings(inn);
    return s.legalBalls >= rules.oversPerInnings * 6 || s.wickets >= SEASON.wicketsPerInnings || s.wickets >= order.length - 1 || (target !== null && s.runs >= target);
  };

  while (!done()) {
    const s = summarizeInnings(inn);
    const over = Math.floor(s.legalBalls / 6);
    const bowler = attack[over % attack.length]!;
    const free = isFreeHit(inn.events);
    const roll = rand();
    let ball: Omit<BallEvent, "id" | "at">;
    const base = { batter: striker, nonStriker, bowler, wicket: null } as const;

    if (roll < 0.035) ball = { ...base, runs: 0, extra: "wd", extraRuns: rand() < 0.15 ? 5 : 1 };
    else if (roll < 0.045) ball = { ...base, runs: pick([0, 1, 4]), extra: "nb", extraRuns: 1 };
    else if (roll < 0.06) ball = { ...base, runs: 0, extra: pick(["b", "lb"] as const), extraRuns: pick([1, 1, 2, 4]) };
    else if (roll < 0.165 && !free) {
      const kind: WicketKind = pick(["bowled", "caught", "caught", "caught", "lbw", "run out", "stumped"]);
      const fielder = kind === "caught" ? pick(fielders.length ? fielders : ["Fielder"]) : kind === "stumped" ? keeper : kind === "run out" ? pick(fielders.length ? fielders : ["Fielder"]) : undefined;
      const outName = kind === "run out" && rand() < 0.3 ? nonStriker : striker;
      ball = { ...base, runs: kind === "run out" ? pick([0, 1]) : 0, extra: null, extraRuns: 0, wicket: { kind, playerOut: outName, ...(fielder ? { fielder } : {}) } };
    } else {
      const r = rand();
      const runs = r < 0.33 ? 0 : r < 0.66 ? 1 : r < 0.78 ? 2 : r < 0.8 ? 3 : r < 0.93 ? 4 : 6;
      ball = { ...base, runs, extra: null, extraRuns: 0 };
    }

    const err = validateBall(rules, inn, ball);
    if (err) throw new Error(`Demo ball broke a law (${err}). This is a bug in the demo script.`);
    inn.events.push({ ...ball, id: `demo-${inn.battingTeamId}-${inn.events.length}-${Math.floor(rand() * 1e9)}`, at: (t += 25_000) });

    // Strike and new batters, the same way the console does it.
    const legal = ball.extra !== "wd" && ball.extra !== "nb";
    const ran = ball.extra === "wd" ? ball.extraRuns - 1 : ball.extra === "b" || ball.extra === "lb" ? ball.extraRuns : ball.runs;
    const endOfOver = legal && (s.legalBalls + 1) % 6 === 0;
    if (ran % 2 === 1) [striker, nonStriker] = [nonStriker, striker];
    if (endOfOver) [striker, nonStriker] = [nonStriker, striker];
    if (ball.wicket) {
      const incoming = order[next++] ?? `Batter ${next}`;
      if (striker === ball.wicket.playerOut) striker = incoming;
      else nonStriker = incoming;
    }
  }
  return { ...inn, closed: true };
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => (await mongoClient()).close());
