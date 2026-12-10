import Link from "next/link";
import { CalendarDays, Gavel, Radio, Shirt, Users } from "lucide-react";
import { getAuctionState, getMatches, getPlayers, getTeams } from "@/lib/data";

export default async function AdminHome() {
  const [teams, players, matches, auction] = await Promise.all([getTeams(), getPlayers(), getMatches(), getAuctionState()]);
  const sold = players.filter((p) => p.status === "sold").length;
  const live = matches.filter((m) => m.status === "live").length;

  const cards = [
    { href: "/admin/auction", icon: Gavel, title: "Run auction", text: `Status: ${auction.status.replace("_", " ")} · ${sold}/${players.length} sold` },
    { href: "/admin/scoring", icon: Radio, title: "Live scoring", text: live ? `${live} match live` : "Score a match ball by ball" },
    { href: "/admin/teams", icon: Shirt, title: "Teams", text: `${teams.length} teams · names and purses` },
    { href: "/admin/players", icon: Users, title: "Players", text: `${players.length} players in the auction pool` },
    { href: "/admin/fixtures", icon: CalendarDays, title: "Fixtures", text: `${matches.length} matches scheduled` },
  ];

  return (
    <div>
      <h1 className="mb-6 font-heading text-5xl text-white">Control room</h1>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map(({ href, icon: Icon, title, text }) => (
          <li key={href}>
            <Link href={href} className="flex h-full gap-4 rounded-[var(--radius-card)] bg-royal p-5 hover:bg-violet">
              <span className="inline-flex size-12 shrink-0 items-center justify-center rounded-xl bg-accent text-ink">
                <Icon className="size-6" aria-hidden />
              </span>
              <span>
                <span className="block font-display text-2xl font-extrabold uppercase italic text-white">{title}</span>
                <span className="text-mist">{text}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
