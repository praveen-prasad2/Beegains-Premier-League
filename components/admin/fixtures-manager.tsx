"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Pencil, Plus } from "lucide-react";
import { DeleteButton } from "@/components/admin/delete-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { FieldError, Input, Label, Select } from "@/components/ui/input";
import { deleteFixture, saveFixture } from "@/lib/actions/admin";
import { useActionRunner } from "@/lib/hooks/use-action";
import { sideName, STATUS_LABEL } from "@/lib/match-helpers";
import { fixtureSchema, type FixtureInput } from "@/lib/schemas";
import type { Match, Team } from "@/types";

export function FixturesManager({ matches, teams }: { matches: Match[]; teams: Team[] }) {
  const [editing, setEditing] = useState<Match | "new" | null>(null);
  const map = new Map(teams.map((t) => [t.id, t]));
  const nextNo = matches.reduce((max, m) => Math.max(max, m.matchNo), 0) + 1;

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_1fr]">
      <section aria-labelledby="fixture-list">
        <div className="mb-4 flex items-center justify-between">
          <h2 id="fixture-list" className="font-display text-2xl font-extrabold uppercase italic text-white">
            Fixtures
          </h2>
          <Button onClick={() => setEditing("new")}>
            <Plus aria-hidden /> Add fixture
          </Button>
        </div>
        {matches.length === 0 ? (
          <EmptyState>No fixtures yet.</EmptyState>
        ) : (
          <ul className="space-y-2">
            {matches.map((m) => (
              <li key={m.id} className="flex items-center gap-3 rounded-2xl bg-royal p-3">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-white">
                    {m.label}: {sideName(m, "home", map)} vs {sideName(m, "away", map)}
                  </p>
                  <p className="truncate text-xs text-lilac">
                    {m.date} · {m.venue} · {m.oversPerInnings} overs
                  </p>
                </div>
                <Badge variant="muted">{STATUS_LABEL[m.status]}</Badge>
                <Button variant="ghost" size="icon" aria-label={`Edit ${m.label}`} onClick={() => setEditing(m)}>
                  <Pencil />
                </Button>
                <DeleteButton label={m.label} action={() => deleteFixture(m.id)} />
              </li>
            ))}
          </ul>
        )}
      </section>

      {editing ? (
        <FixtureForm
          key={editing === "new" ? "new" : editing.id}
          match={editing === "new" ? null : editing}
          teams={teams}
          nextNo={nextNo}
          onDone={() => setEditing(null)}
        />
      ) : null}
    </div>
  );
}

function FixtureForm({
  match,
  teams,
  nextNo,
  onDone,
}: {
  match: Match | null;
  teams: Team[];
  nextNo: number;
  onDone: () => void;
}) {
  const { run, isPending } = useActionRunner();
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<FixtureInput>({
    resolver: zodResolver(fixtureSchema),
    defaultValues: match
      ? {
          matchNo: match.matchNo,
          label: match.label,
          stage: match.stage,
          date: match.date,
          time: match.time,
          venue: match.venue,
          homeTeamId: match.homeTeamId ?? "",
          awayTeamId: match.awayTeamId ?? "",
          homePlaceholder: match.homePlaceholder ?? "",
          awayPlaceholder: match.awayPlaceholder ?? "",
          oversPerInnings: match.oversPerInnings,
          maxOversPerBowler: match.maxOversPerBowler ?? 2,
        }
      : {
          matchNo: nextNo,
          label: `Match ${nextNo}`,
          stage: "league",
          date: "Thu, 17 Dec",
          time: "",
          venue: "Strikers Mud Court",
          homeTeamId: "",
          awayTeamId: "",
          homePlaceholder: "",
          awayPlaceholder: "",
          oversPerInnings: 6,
          maxOversPerBowler: 2,
        },
  });

  const teamSelect = (name: "homeTeamId" | "awayTeamId", label: string) => (
    <div>
      <Label htmlFor={`fx-${name}`}>{label}</Label>
      <Select id={`fx-${name}`} aria-describedby={`fx-${name}-error`} {...register(name)}>
        <option value="">To be decided</option>
        {teams.map((t) => (
          <option key={t.id} value={t.id}>
            {t.name}
          </option>
        ))}
      </Select>
      <FieldError id={`fx-${name}-error`} message={errors[name]?.message} />
    </div>
  );

  const text = (name: "label" | "date" | "time" | "venue" | "homePlaceholder" | "awayPlaceholder", label: string) => (
    <div>
      <Label htmlFor={`fx-${name}`}>{label}</Label>
      <Input id={`fx-${name}`} aria-describedby={`fx-${name}-error`} {...register(name)} />
      <FieldError id={`fx-${name}-error`} message={errors[name]?.message} />
    </div>
  );

  return (
    <form
      onSubmit={handleSubmit((values) => run("save", () => saveFixture(match?.id ?? null, values), { onSuccess: onDone }))}
      className="space-y-4 rounded-[var(--radius-card)] bg-royal p-5"
      aria-labelledby="fixture-form-title"
      noValidate
    >
      <h2 id="fixture-form-title" className="font-display text-2xl font-extrabold uppercase italic text-white">
        {match ? `Edit ${match.label}` : "New fixture"}
      </h2>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Label htmlFor="fx-matchNo">Match no.</Label>
          <Input id="fx-matchNo" type="number" min={1} {...register("matchNo", { valueAsNumber: true })} />
        </div>
        {text("label", "Label")}
        <div>
          <Label htmlFor="fx-stage">Stage</Label>
          <Select id="fx-stage" {...register("stage")}>
            <option value="league">League (counts for points)</option>
            <option value="semi">Semi-final</option>
            <option value="final">Final</option>
          </Select>
        </div>
        <div>
          <Label htmlFor="fx-overs">Overs per innings</Label>
          <Input id="fx-overs" type="number" min={1} max={50} {...register("oversPerInnings", { valueAsNumber: true })} />
        </div>
        <div>
          <Label htmlFor="fx-maxovers">Max overs per bowler</Label>
          <Input id="fx-maxovers" type="number" min={1} max={50} {...register("maxOversPerBowler", { valueAsNumber: true })} />
        </div>
        {text("date", "Date")}
        <div className="sm:col-span-2">{text("venue", "Venue")}</div>
        {teamSelect("homeTeamId", "Home team")}
        {teamSelect("awayTeamId", "Away team")}
        {text("homePlaceholder", "Home label if undecided (e.g. 1st)")}
        {text("awayPlaceholder", "Away label if undecided (e.g. 2nd)")}
      </div>
      <div className="flex gap-3">
        <Button type="submit" disabled={isPending}>
          {isPending ? "Saving…" : "Save fixture"}
        </Button>
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
