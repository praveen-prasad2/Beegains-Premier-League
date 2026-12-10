import { SEASON } from "@/lib/season";

export function StatsStrip({ teams, matches }: { teams: number; matches: number }) {
  const stats = [
    { value: teams || 3, label: "Teams" },
    { value: matches || "[#]", label: "Matches" },
    { value: SEASON.format, label: "Overs" },
    { value: SEASON.dates, label: "Dates" },
  ];
  return (
    <section aria-label="Season at a glance" className="bg-accent text-ink">
      <dl className="container-page grid grid-cols-2 gap-y-6 py-7 sm:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="flex flex-col items-center gap-2 text-center">
            <dt className="order-2 text-xs font-bold uppercase tracking-[0.2em]">{s.label}</dt>
            <dd className="order-1 font-heading text-4xl leading-none sm:text-5xl">{s.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
