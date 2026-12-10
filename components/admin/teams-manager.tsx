"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Pencil, Plus } from "lucide-react";
import { DeleteButton } from "@/components/admin/delete-button";
import { TeamChip } from "@/components/match/team-chip";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { FieldError, Input, Label } from "@/components/ui/input";
import { deleteTeam, saveTeam } from "@/lib/actions/admin";
import { useActionRunner } from "@/lib/hooks/use-action";
import { teamSchema, type TeamInput } from "@/lib/schemas";
import { formatMoney, slugify } from "@/lib/utils";
import type { Team } from "@/types";

const EMPTY: TeamInput = { name: "", slug: "", initial: "", color: "#24324a", captain: "", purse: 1000 };

export function TeamsManager({ teams }: { teams: Team[] }) {
  const [editing, setEditing] = useState<Team | "new" | null>(null);

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_1fr]">
      <section aria-labelledby="team-list">
        <div className="mb-4 flex items-center justify-between">
          <h2 id="team-list" className="font-display text-2xl font-extrabold uppercase italic text-white">
            Teams
          </h2>
          <Button onClick={() => setEditing("new")}>
            <Plus aria-hidden /> Add team
          </Button>
        </div>
        {teams.length === 0 ? (
          <EmptyState>No teams yet. Add one, or run the seed script.</EmptyState>
        ) : (
          <ul className="space-y-3">
            {teams.map((t) => (
              <li key={t.id} className="flex items-center gap-3 rounded-2xl bg-royal p-3">
                <TeamChip initial={t.initial} color={t.color} logo={t.logo} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-white">{t.name}</p>
                  <p className="truncate text-xs text-lilac">
                    Purse {formatMoney(t.purse)} · Spent {formatMoney(t.spent)}
                  </p>
                </div>
                <Button variant="ghost" size="icon" aria-label={`Edit ${t.name}`} onClick={() => setEditing(t)}>
                  <Pencil />
                </Button>
                <DeleteButton label={t.name} action={() => deleteTeam(t.id)} />
              </li>
            ))}
          </ul>
        )}
      </section>

      {editing ? (
        <TeamForm
          key={editing === "new" ? "new" : editing.id}
          team={editing === "new" ? null : editing}
          onDone={() => setEditing(null)}
        />
      ) : null}
    </div>
  );
}

function TeamForm({ team, onDone }: { team: Team | null; onDone: () => void }) {
  const { run, isPending } = useActionRunner();
  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<TeamInput>({
    resolver: zodResolver(teamSchema),
    defaultValues: team
      ? {
          name: team.name,
          slug: team.slug,
          initial: team.initial,
          color: team.color,
          captain: team.captain,
          purse: team.purse,
        }
      : EMPTY,
  });

  const field = (name: keyof TeamInput) => ({
    id: `team-${name}`,
    "aria-invalid": Boolean(errors[name]) || undefined,
    "aria-describedby": errors[name] ? `team-${name}-error` : undefined,
  });

  return (
    <form
      onSubmit={handleSubmit((values) => run("save", () => saveTeam(team?.id ?? null, values), { onSuccess: onDone }))}
      className="space-y-4 rounded-[var(--radius-card)] bg-royal p-5"
      aria-labelledby="team-form-title"
      noValidate
    >
      <h2 id="team-form-title" className="font-display text-2xl font-extrabold uppercase italic text-white">
        {team ? `Edit ${team.name}` : "New team"}
      </h2>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Label htmlFor="team-name">Name</Label>
          <Input
            {...field("name")}
            {...register("name", {
              onChange: (e) => {
                if (!team) {
                  setValue("slug", slugify(e.target.value));
                  setValue("initial", String(e.target.value).replace(/[^A-Za-z]/g, "").slice(0, 1).toUpperCase());
                }
              },
            })}
          />
          <FieldError id="team-name-error" message={errors.name?.message} />
        </div>
        <div>
          <Label htmlFor="team-slug">URL slug</Label>
          <Input {...field("slug")} {...register("slug")} />
          <FieldError id="team-slug-error" message={errors.slug?.message} />
        </div>
        <div>
          <Label htmlFor="team-initial">Initial</Label>
          <Input {...field("initial")} maxLength={3} {...register("initial")} />
          <FieldError id="team-initial-error" message={errors.initial?.message} />
        </div>
        <div>
          <Label htmlFor="team-color">Colour (hex)</Label>
          <Input {...field("color")} {...register("color")} placeholder="#4B1F8C" />
          <FieldError id="team-color-error" message={errors.color?.message} />
        </div>
        <div>
          <Label htmlFor="team-purse">Purse (pts)</Label>
          <Input {...field("purse")} type="number" min={0} {...register("purse", { valueAsNumber: true })} />
          <FieldError id="team-purse-error" message={errors.purse?.message} />
        </div>
        <div>
          <Label htmlFor="team-captain">Captain</Label>
          <Input {...field("captain")} {...register("captain")} />
          <FieldError id="team-captain-error" message={errors.captain?.message} />
        </div>
      </div>
      <p className="text-xs text-lilac">
        Colours should be dark enough for white text. Only the admin signs in: the admin bids for every team.
      </p>
      <div className="flex gap-3">
        <Button type="submit" disabled={isPending}>
          {isPending ? "Saving…" : "Save team"}
        </Button>
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
