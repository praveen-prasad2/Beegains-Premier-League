import Link from "next/link";
import { TeamChip } from "@/components/match/team-chip";
import { EmptyState } from "@/components/ui/empty-state";
import { Table, Td, Th } from "@/components/ui/table";
import { formatNrr, type PointsRow } from "@/lib/points";

/** Playoff spot by table position: 1st straight to the Final, 2nd and 3rd to the Semi-final. */
const QUALIFY = ["Final", "Semi-final", "Semi-final"];

export function PointsTableView({ rows, caption }: { rows: PointsRow[]; caption?: string }) {
  if (rows.length === 0) return <EmptyState>No teams yet.</EmptyState>;
  return (
    <div className="overflow-hidden rounded-[var(--radius-card)] bg-white text-ink">
      <Table>
        {caption ? <caption className="sr-only">{caption}</caption> : null}
        <thead className="bg-violet text-white">
          <tr>
            <Th className="w-10">#</Th>
            <Th>Team</Th>
            <Th className="text-center"><abbr title="Played">P</abbr></Th>
            <Th className="text-center"><abbr title="Won">W</abbr></Th>
            <Th className="text-center"><abbr title="Lost">L</abbr></Th>
            <Th className="text-center"><abbr title="No result">NR</abbr></Th>
            <Th className="text-right"><abbr title="Net run rate">NRR</abbr></Th>
            <Th className="text-right"><abbr title="Points">Pts</abbr></Th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={row.team.id} className="border-t border-ink/10">
              <Td className="font-bold">{i + 1}</Td>
              <Td>
                <Link
                  href={`/teams/${row.team.slug}`}
                  className="flex min-h-11 items-center gap-3 rounded font-semibold hover:underline"
                >
                  <TeamChip initial={row.team.initial} color={row.team.color} logo={row.team.logo} size="sm" />
                  <span className="whitespace-nowrap">{row.team.name}</span>
                  {QUALIFY[i] ? (
                    <span className="whitespace-nowrap rounded-full bg-ink/10 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-ink/80">
                      {QUALIFY[i]}
                    </span>
                  ) : null}
                </Link>
              </Td>
              <Td className="text-center">{row.played}</Td>
              <Td className="text-center">{row.won}</Td>
              <Td className="text-center">{row.lost}</Td>
              <Td className="text-center">{row.noResult}</Td>
              <Td className="text-right">{formatNrr(row.nrr)}</Td>
              <Td className="text-right text-base font-extrabold">{row.points}</Td>
            </tr>
          ))}
        </tbody>
      </Table>
    </div>
  );
}
