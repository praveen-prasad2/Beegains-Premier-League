# BCL – Beegains Cricket League · Season 1

The league website and live player auction for BCL Season 1: fixtures, points table, teams, live scorecards, and a real-time auction that the admin runs, entering every team's bids.

Built with Next.js 15 (App Router), TypeScript, Tailwind CSS v4 and MongoDB, and hosted on Vercel.

---

## 1. Setup

You need **Node.js 20 or newer** and a **MongoDB Atlas** cluster (any tier, including the free M0). Atlas clusters are replica sets, and the auction needs that because it uses transactions.

```bash
npm install
cp .env.example .env.local     # then fill in the values
```

| Variable | What it is |
| --- | --- |
| `MONGODB_URI` | Atlas connection string (Atlas → Connect → Drivers) |
| `MONGODB_DB` | Database for this app. Give BCL its own database (e.g. `bcl-season1`) so it never touches another app's data. |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | The league admin login |
| `ADMIN_SECRET` | Signs login cookies. Use 64 random hex characters: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |

In Atlas → **Network Access**, allow `0.0.0.0/0`. Vercel's servers don't have fixed IP addresses.

## 2. Seed Season 1 data

```bash
npm run seed          # teams, players, fixtures and auction state (also creates indexes)
npm run seed:reset    # the same, and also clears the bid log
```

This loads:

- **Teams:** Super Kings, Knight Riders and Royal Challengers (logos in `public/teams/`), each with a purse of ₹1,00,000.
- **Captains:** Ansar, Ajmal and Safvan. `npm run seed` makes one of them captain of each team at random (`crypto.randomInt`) and prints who went where. They are not auctioned.
- **Auction players:** the 24 other players in 8 draws of 3, in the order of the player list. Base price is ₹5,000 and the increment is ₹500.
- **Fixtures:** Match 1–3, the Semi-final (2nd v 3rd) and the Final (1st v Semi-final winner), 6 overs each, with a maximum of 2 overs per bowler. All on Thursday, 17 December at Strikers Mud Court (no times shown).

Re-running the seed resets auction results and draws the captains again.

**Demo data (for trying out the site):** `npm run demo` copies the live teams, players and auction into a separate database (`bcl-season1-demo`, set in `.env.demo`) and plays every match there ball by ball. `npm run demo:site` runs the site on that copy at http://localhost:3001, and can run beside `npm run dev`. `npm run demo:clear` makes a fresh copy with every match upcoming, for practising scoring. The live database is only read.

## 3. Sign in

Only the admin signs in: go to `/login` and use `ADMIN_EMAIL` / `ADMIN_PASSWORD`. There are no team owner logins and no public sign-up. Everyone else watches without an account.

## 4. Run it

```bash
npm run dev         # http://localhost:3000
npm test            # unit tests (auction rules, laws of cricket, scoring, ratings)
npm run typecheck
npm run build
```

## 5. Deploy to Vercel

1. Push the project to GitHub (`.env.local` is git-ignored: keep it that way) and import it in Vercel.
2. In **Project → Settings → Environment Variables**, add the five variables above for Production (and Preview if you use it).
3. Deploy. Run `npm run seed` once from your machine if you haven't already. It writes straight to Atlas.

**Real-time on Vercel.** Vercel functions can't hold WebSocket connections open, so live views poll small JSON endpoints instead:

| View | Polls | How often |
| --- | --- | --- |
| Auction room | `/api/live/auction` | every 1 s |
| Live match card, scorecard | `/api/live/matches` | every 4–5 s |
| Live screen (`/live`) | `/api/live/screen` | every 3 s |

Polling pauses while the browser tab is hidden. After any action, the person who acted sees the result straight away, and everyone else within about a second. As a guide, 50 people watching a one-hour auction make roughly 180,000 small requests, which fits comfortably in Vercel's free Hobby plan.

---

## Replacing the placeholders

Everything in `[square brackets]` is a placeholder.

| What | Where |
| --- | --- |
| Logo | Put the white wordmark at `public/bcl-logo.png`. Until then a "BCL" text wordmark is shown. |
| Format, dates, intro line | `lib/season.ts` |
| Players per side, all-out wickets | `SEASON.playersPerSide` / `SEASON.wicketsPerInnings` in `lib/season.ts` (default 9 a side, all out at 8) |
| Teams, players, fixtures | **Admin** screens, or edit `scripts/seed.ts` and re-run `npm run seed` |
| Overs per innings, overs per bowler | Per fixture in **Admin → Fixtures** (seed default: 6 overs, 2 per bowler) |

Note: `npm run seed` overwrites teams, players, fixtures and the auction state. Run it before the auction, not after.

---

## How the auction works

**Anyone can watch `/auction`. Only the admin can bid**: the auctioneer enters each team's bids as they are called from the floor.

### 1. Captains (before the auction)

There is no draw for captains on auction day. Each team already has its captain, assigned at random by `npm run seed`, and the auction page shows them in a **Captains** strip. Re-running the seed draws them again. **Reset auction** leaves the captains with their teams. To move one by hand, use **Admin → Players**.

### 2. Draws

The 24 players are in 8 draws of 3. The auction runs draw by draw, and within a draw the next player is picked at random. With **One player per team per draw** on (the default), a team that has bought a player in the current draw can't bid again until the next draw. That way each of the 3 teams ends up with one player from every draw: 1 captain + 8 = 9 players.

### 3. Bidding

Every rule is enforced on the server inside a MongoDB transaction (`lib/actions/auction.ts`), using pure functions in `lib/auction.ts`:

- The first bid is the player's base price. Each later bid is the current bid plus the increment.
- A team cannot bid when the auction is not live, when it already leads, or when it has already bought in this draw.
- **Purse reserve:** a team can't bid so much that it couldn't afford the base price in each draw it still needs. The bid buttons show each team's **Max** bid.
- **Stale bids are rejected.** The client sends the amount its button showed (`expectedBid`). If another bid landed first, the server refuses with "The bid has moved to X". When two bids race, MongoDB retries the second one, which then fails that check, so two bids can't both win.
- **Hammer — Sold!** adds the player to the leading team, adds the price to `spent`, logs the sale and opens the next lot.
- **Unsold** is allowed only while there are no bids. **Next player** skips a player with no bids and puts them back in the queue.
- **Undo last bid** restores the previous bid. The bid stays in the `bids` log, marked `undone`.
- **Pause/Resume**, plus an optional **countdown timer** (default 10 s) that resets on every bid. When it reaches zero, the admin still decides whether to hammer; nothing is sold automatically.
- On **Admin → Run auction** you can also change the increment and auction rules, put unsold players back in the queue, and reset the whole auction.
- **Manual corrections:** in **Admin → Players** you can assign any player to a team at a price, or change their draw or captain status.
- When no players are left, the room shows **Auction complete** with the final squads.

## Live scoring

Under **Admin → Live scoring**, pick a match, choose who bats, then record each ball. The ball form has the runs, extras (wide, no-ball, bye, leg-bye) and wicket type. Batters and bowler are chosen from the two squads. Strike rotates automatically on odd runs and at the end of each over.

The server checks each ball against the laws of cricket (`validateBall` in `lib/scoring.ts`):

- A bowler must finish the over, can't bowl two overs in a row, and can bowl at most the fixture's overs-per-bowler limit.
- A no-ball gives a **free hit**, which carries over if the next ball is a wide. On a free hit the batter can only be run out.
- Off a wide the batter can only be stumped, run out or out hit wicket. Off a no-ball, bye or leg-bye, only run out.
- Only the striker can be dismissed, except by a run out. A batter who is out can't come back.

An innings closes on its own after 6 overs, at 8 wickets (all out with 9 a side), or when the target is passed. **Complete match** posts the result. **No result** gives 1 point each.

The match stores only the raw ball events. Scorecards, the ball-by-ball feed, the points table and the player ratings are calculated from them, so they never go out of sync.

**Points table:** win 2, tie or no result 1, loss 0. The table is sorted by points, then net run rate. A side that is bowled out counts its full 6 overs for NRR, and the Semi-final and Final are not counted.

**Playoffs:** 1st in the table goes straight to the Final. 2nd and 3rd play the Semi-final, and its winner meets 1st in the Final. The teams fill in automatically: when the last league match is completed (or marked no result), and again when the Semi-final finishes. If the Semi-final is tied or has no result, 2nd goes through. A playoff that has already started is never changed, and the admin can still set teams by hand in **Admin → Fixtures**.

**Player ratings (`/stats`):** MVP rating = Batting + Bowling + Fielding + Match impact, worked out from every completed and live match (`lib/ratings.ts`, which documents every value). One point is worth about 10 runs.

- Batting: 1 per 10 runs, plus strike rate against the team's rate, share of the team total, and runs made under pressure.
- Bowling: each wicket is worth a value based on the batter's position and runs made, plus multiple wickets, maidens, partnerships broken, and economy against the match's run rate.
- Fielding: 20% of the wicket value for a catch or stumping; the full value for a run out.
- Match impact: a share of the points for the winning side (more in a close finish), the winning runs, the last wicket, and player of the match (MVP, picked from the winning side).

The `/stats` page explains the rules and can sort the table by any column.

## Live score screen (`/live`)

Open `/live` on the TV or projector at the ground and press the full-screen button. It has no site header and scales to any screen size. While a match is live it shows:

- the batting team's score, overs and run rate;
- the chase target, with runs needed from balls left and the required rate;
- both batters, with `*` on the striker;
- the bowler's figures;
- this over's balls, and a free-hit flag.

Between matches it shows the last result, the next fixture and the points table. In the scoring console, **Show on live screen** updates the batters and bowler shown before the next ball.

## Security model

- Every write goes through server actions, which check the signed-in user's role first. The browser never talks to MongoDB, and the connection string stays on the server.
- **Admin login:** `ADMIN_EMAIL` / `ADMIN_PASSWORD`, compared in constant time.
- **Sessions:** an httpOnly cookie signed with HMAC-SHA256 using `ADMIN_SECRET`, valid for 5 days. The admin is the only account.
- Failed logins are delayed slightly to slow down password guessing.
- Player photos are resized in the browser (max 600 px), stored in the `photos` collection and served from `/api/photos/<id>`.

## Database collections

`teams`, `players`, `matches`, `auction` (one document, `_id: "state"`), `bids`, `photos`. Documents use string `_id`s such as `team-a`.

## Project structure

```
app/                    routes: /, /auction, /fixtures, /matches/[id], /points-table,
                        /teams, /teams/[slug], /login, /admin/*,
                        /api/live/* (polling), /api/photos/[id]
components/
  ui/                   base components (button, card, badge, input, sheet, table…)
  layout/               header, mobile nav, footer, logo
  sections/             landing page sections
  auction/              auction room, admin controls, purses, sold log, countdown
  match/                scorecard, match row, points table, team chips
  admin/                CRUD managers, scoring console
lib/
  auction.ts            pure auction rules (unit tested)
  scoring.ts, points.ts scorecard and points table maths (unit tested)
  schemas.ts            Zod schemas
  actions/              server actions (auction, admin CRUD, scoring)
  db.ts                 MongoDB connection and transactions
  auth.ts, session.ts   password hashing, signed session cookies
  hooks/                polling hooks for live views
  data.ts               server-side reads
scripts/                seed.ts
tests/                  Vitest unit tests
types/                  shared document types
```

## Troubleshooting

- **"Cannot find native binding" or "An Application Control policy has blocked this file" when running tests (Windows).** Windows Smart App Control blocks some unsigned native binaries. `package.json` already replaces Rollup with its WebAssembly build (`overrides.rollup`) to avoid this. If it still happens, delete `node_modules` and `package-lock.json`, then run `npm install` again.
- **Can't connect to MongoDB from Vercel.** In Atlas → Network Access, allow `0.0.0.0/0`.
- **"Transaction numbers are only allowed on a replica set member".** The auction needs a replica set. Atlas clusters are replica sets, but a plain local `mongod` is not.
- **Everyone was signed out after deploying.** You changed `ADMIN_SECRET`. That signs out every session, which is by design.
