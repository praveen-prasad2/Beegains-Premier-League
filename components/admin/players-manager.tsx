"use client";

import { useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { zodResolver } from "@hookform/resolvers/zod";
import { Pencil, Plus } from "lucide-react";
import { DeleteButton } from "@/components/admin/delete-button";
import { PlayerAvatar } from "@/components/auction/player-avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { FieldError, Input, Label, Select } from "@/components/ui/input";
import { deletePlayer, savePlayer } from "@/lib/actions/admin";
import { useActionRunner } from "@/lib/hooks/use-action";
import { playerSchema, type PlayerInput } from "@/lib/schemas";
import { formatMoney } from "@/lib/utils";
import { PLAYER_ROLES, type Player, type Team } from "@/types";

/** Shrink a photo to at most 600px on its longest side, as JPEG (~50–150 KB). */
async function resizePhoto(file: File): Promise<File> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Could not process the photo."))), "image/jpeg", 0.85),
  );
  return new File([blob], "photo.jpg", { type: "image/jpeg" });
}

export function PlayersManager({ players, teams }: { players: Player[]; teams: Team[] }) {
  const [editing, setEditing] = useState<Player | "new" | null>(null);
  const teamName = (id?: string | null) => teams.find((t) => t.id === id)?.name ?? "";
  const nextOrder = players.reduce((max, p) => Math.max(max, p.order), 0) + 1;

  return (
    <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
      <section aria-labelledby="player-list">
        <div className="mb-4 flex items-center justify-between">
          <h2 id="player-list" className="font-display text-2xl font-extrabold uppercase italic text-white">
            Auction pool ({players.length})
          </h2>
          <Button onClick={() => setEditing("new")}>
            <Plus aria-hidden /> Add player
          </Button>
        </div>
        {players.length === 0 ? (
          <EmptyState>No players yet.</EmptyState>
        ) : (
          <ul className="space-y-2">
            {players.map((p) => (
              <li key={p.id} className="flex items-center gap-3 rounded-2xl bg-royal p-3">
                <span className="w-12 shrink-0 text-center text-xs font-bold uppercase text-lilac">
                  {p.isIcon ? "Icon" : `Draw ${p.draw}`}
                </span>
                <PlayerAvatar player={p} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-white">{p.name}</p>
                  <p className="truncate text-xs text-lilac">
                    {p.role} · Base {formatMoney(p.basePrice)}
                    {p.status === "sold" ? ` · ${teamName(p.soldToTeamId)} for ${formatMoney(p.soldPrice)}` : ""}
                  </p>
                </div>
                <Badge variant={p.status === "sold" ? "success" : p.status === "on_block" ? "accent" : "muted"}>
                  {p.status.replace("_", " ")}
                </Badge>
                <Button variant="ghost" size="icon" aria-label={`Edit ${p.name}`} onClick={() => setEditing(p)}>
                  <Pencil />
                </Button>
                <DeleteButton label={p.name} action={() => deletePlayer(p.id)} />
              </li>
            ))}
          </ul>
        )}
      </section>

      {editing ? (
        <PlayerForm
          key={editing === "new" ? "new" : editing.id}
          player={editing === "new" ? null : editing}
          teams={teams}
          nextOrder={nextOrder}
          onDone={() => setEditing(null)}
        />
      ) : null}
    </div>
  );
}

function PlayerForm({
  player,
  teams,
  nextOrder,
  onDone,
}: {
  player: Player | null;
  teams: Team[];
  nextOrder: number;
  onDone: () => void;
}) {
  const { run, isPending } = useActionRunner();
  const fileRef = useRef<HTMLInputElement>(null);
  const [removePhoto, setRemovePhoto] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<PlayerInput>({
    resolver: zodResolver(playerSchema),
    defaultValues: player
      ? {
          name: player.name,
          role: player.role,
          basePrice: player.basePrice,
          order: player.order,
          draw: player.draw ?? 1,
          isIcon: Boolean(player.isIcon),
          teamId: player.status === "sold" ? (player.soldToTeamId ?? "") : "",
          price: player.soldPrice ?? 0,
        }
      : { name: "", role: "All-rounder", basePrice: 5000, order: nextOrder, draw: 1, isIcon: false, teamId: "", price: 0 },
  });

  return (
    <form
      onSubmit={handleSubmit(async (values) => {
        const fd = new FormData();
        fd.set("name", values.name);
        fd.set("role", values.role);
        fd.set("basePrice", String(values.basePrice));
        fd.set("order", String(values.order));
        fd.set("draw", String(values.draw));
        fd.set("isIcon", String(values.isIcon));
        fd.set("teamId", values.teamId);
        fd.set("price", String(values.price || 0));
        const file = fileRef.current?.files?.[0];
        if (file) {
          try {
            fd.set("photo", await resizePhoto(file));
          } catch {
            toast.error("That photo couldn't be read. Try a JPG or PNG.");
            return;
          }
        }
        if (removePhoto) fd.set("removePhoto", "true");
        run("save", () => savePlayer(player?.id ?? null, fd), { onSuccess: onDone });
      })}
      className="space-y-4 rounded-[var(--radius-card)] bg-royal p-5"
      aria-labelledby="player-form-title"
      noValidate
    >
      <h2 id="player-form-title" className="font-display text-2xl font-extrabold uppercase italic text-white">
        {player ? `Edit ${player.name}` : "New player"}
      </h2>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Label htmlFor="player-name">Name</Label>
          <Input id="player-name" aria-describedby="player-name-error" {...register("name")} />
          <FieldError id="player-name-error" message={errors.name?.message} />
        </div>
        <div>
          <Label htmlFor="player-role">Role</Label>
          <Select id="player-role" {...register("role")}>
            {PLAYER_ROLES.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <Label htmlFor="player-base">Base price (₹)</Label>
          <Input id="player-base" type="number" min={0} aria-describedby="player-base-error" {...register("basePrice", { valueAsNumber: true })} />
          <FieldError id="player-base-error" message={errors.basePrice?.message} />
        </div>
        <div>
          <Label htmlFor="player-order">List order</Label>
          <Input id="player-order" type="number" min={0} aria-describedby="player-order-error" {...register("order", { valueAsNumber: true })} />
          <FieldError id="player-order-error" message={errors.order?.message} />
        </div>
        <div>
          <Label htmlFor="player-draw">Draw number</Label>
          <Input id="player-draw" type="number" min={0} aria-describedby="player-draw-error" {...register("draw", { valueAsNumber: true })} />
          <FieldError id="player-draw-error" message={errors.draw?.message} />
        </div>
        <label className="flex min-h-11 items-center gap-3 self-end text-sm font-semibold text-white">
          <input type="checkbox" className="size-5 accent-[#34d399]" {...register("isIcon")} />
          Icon player (assigned by spin, not auctioned)
        </label>
        <fieldset className="grid gap-4 rounded-2xl border border-lilac/30 p-4 sm:col-span-2 sm:grid-cols-2">
          <legend className="px-1 text-sm font-semibold text-mist">Team (manual correction)</legend>
          <div>
            <Label htmlFor="player-team">Team</Label>
            <Select id="player-team" {...register("teamId")}>
              <option value="">Not in a team</option>
              {teams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="player-price">Price paid (₹)</Label>
            <Input id="player-price" type="number" min={0} {...register("price", { valueAsNumber: true })} />
          </div>
          <p className="text-xs text-lilac sm:col-span-2">
            Normally the auction and icon spin set this. Use it only to fix mistakes: team purses are recalculated on save.
          </p>
        </fieldset>
        <div className="sm:col-span-2">
          <Label htmlFor="player-photo">Photo (JPG, PNG or WebP)</Label>
          <Input
            id="player-photo"
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="file:mr-3 file:rounded-full file:border-0 file:bg-accent file:px-3 file:py-1 file:font-semibold file:text-ink"
          />
        </div>
      </div>
      {player?.photoUrl ? (
        <label className="flex min-h-11 items-center gap-3 text-sm text-mist">
          <input type="checkbox" className="size-5 accent-[#34d399]" checked={removePhoto} onChange={(e) => setRemovePhoto(e.target.checked)} />
          Remove current photo
        </label>
      ) : null}
      <div className="flex gap-3">
        <Button type="submit" disabled={isPending}>
          {isPending ? "Saving…" : "Save player"}
        </Button>
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
