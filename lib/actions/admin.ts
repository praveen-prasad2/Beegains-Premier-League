"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { Binary, type Db } from "mongodb";
import { COLLECTIONS, db, fromDoc } from "@/lib/db";
import { AuthError, requireAdmin } from "@/lib/session";
import { fixtureSchema, playerSchema, teamSchema, type FixtureInput, type TeamInput } from "@/lib/schemas";
import { errorMessage } from "@/lib/utils";
import { syncTeams } from "@/lib/team-sync";
import type { ActionResult, Player, Team } from "@/types";

class Rejected extends Error {}

type Doc = { _id: string; [key: string]: unknown };
const col = (d: Db, name: string) => d.collection<Doc>(name);

async function run(fn: () => Promise<string>): Promise<ActionResult> {
  try {
    return { ok: true, message: await fn() };
  } catch (err) {
    if (err instanceof Rejected || err instanceof AuthError) return { ok: false, error: err.message };
    if (err && typeof err === "object" && "issues" in err) return { ok: false, error: "Please check the form fields." };
    console.error("[admin]", err);
    return { ok: false, error: errorMessage(err) };
  }
}

function refreshPublic() {
  revalidatePath("/", "layout");
}

// ---------------------------------------------------------------- teams

export async function saveTeam(id: string | null, input: TeamInput) {
  return run(async () => {
    await requireAdmin();
    const values = teamSchema.parse(input);
    const d = await db();
    const teams = col(d, COLLECTIONS.teams);
    const teamId = id ?? values.slug;

    const clash = await teams.findOne({ slug: values.slug, _id: { $ne: teamId } });
    if (clash) throw new Rejected("Another team already uses that slug.");
    const existing = fromDoc<Team>(await teams.findOne({ _id: teamId }));
    if (!id && existing) throw new Rejected("A team with that id already exists.");

    await teams.updateOne(
      { _id: teamId },
      {
        $set: values,
        $setOnInsert: { spent: 0, playerIds: [] },
      },
      { upsert: true },
    );
    refreshPublic();
    return `${values.name} saved.`;
  });
}

export async function deleteTeam(id: string) {
  return run(async () => {
    await requireAdmin();
    const d = await db();
    const team = fromDoc<Team>(await col(d, COLLECTIONS.teams).findOne({ _id: id }));
    if (!team) throw new Rejected("Team not found.");
    if (team.playerIds?.length) throw new Rejected("This team has bought players. Reset the auction first.");
    const inFixture = await col(d, COLLECTIONS.matches).findOne({ $or: [{ homeTeamId: id }, { awayTeamId: id }] });
    if (inFixture) throw new Rejected("This team is in a fixture. Change the fixture first.");
    await col(d, COLLECTIONS.teams).deleteOne({ _id: id });
    await col(d, COLLECTIONS.users).deleteMany({ teamId: id });
    refreshPublic();
    return `${team.name} deleted.`;
  });
}

// ---------------------------------------------------------------- players

const MAX_PHOTO_BYTES = 1024 * 1024; // the browser resizes photos before upload
const PHOTO_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

const photoIdFromUrl = (url?: string | null) => url?.match(/^\/api\/photos\/([\w-]+)$/)?.[1] ?? null;

/** FormData: name, role, basePrice, order, optional photo (File), optional removePhoto. */
export async function savePlayer(id: string | null, formData: FormData) {
  return run(async () => {
    await requireAdmin();
    const values = playerSchema.parse({
      name: formData.get("name"),
      role: formData.get("role"),
      basePrice: Number(formData.get("basePrice")),
      order: Number(formData.get("order")),
      draw: Number(formData.get("draw")),
      isIcon: formData.get("isIcon") === "true",
      teamId: String(formData.get("teamId") ?? ""),
      price: Number(formData.get("price") ?? 0),
    });
    const d = await db();
    const playerId = id ?? randomUUID();
    const existing = fromDoc<Player>(await col(d, COLLECTIONS.players).findOne({ _id: playerId }));
    if (id && !existing) throw new Rejected("Player not found.");

    let photoUrl = existing?.photoUrl ?? null;
    const oldPhotoId = photoIdFromUrl(photoUrl);
    const photo = formData.get("photo");
    if (photo instanceof File && photo.size > 0) {
      if (!PHOTO_TYPES.has(photo.type)) throw new Rejected("Photo must be a JPG, PNG or WebP image.");
      if (photo.size > MAX_PHOTO_BYTES) throw new Rejected("Photo is too large (max 1 MB after resizing).");
      const photoId = randomUUID();
      await col(d, COLLECTIONS.photos).insertOne({
        _id: photoId,
        playerId,
        contentType: photo.type,
        data: new Binary(Buffer.from(await photo.arrayBuffer())),
        createdAt: Date.now(),
      });
      photoUrl = `/api/photos/${photoId}`;
    } else if (formData.get("removePhoto") === "true") {
      photoUrl = null;
    }
    if (oldPhotoId && photoUrl !== existing?.photoUrl) await col(d, COLLECTIONS.photos).deleteOne({ _id: oldPhotoId });

    if (existing?.status === "on_block" && values.teamId !== (existing.soldToTeamId ?? "")) {
      throw new Rejected("This player is on the block. Finish the lot before changing their team.");
    }
    if (values.teamId && !(await col(d, COLLECTIONS.teams).findOne({ _id: values.teamId }))) {
      throw new Rejected("Team not found.");
    }

    // Manual team assignment (corrections): sold to that team at the given price, or back to pending.
    const { teamId, price, ...fields } = values;
    const wasSold = existing?.status === "sold";
    const assignment = teamId
      ? {
          status: "sold",
          soldToTeamId: teamId,
          soldPrice: price,
          acquiredBy: wasSold && existing?.soldToTeamId === teamId ? (existing.acquiredBy ?? "manual") : "manual",
          resolvedAt: wasSold ? (existing?.resolvedAt ?? Date.now()) : Date.now(),
        }
      : wasSold
        ? { status: "pending", soldToTeamId: null, soldPrice: null, acquiredBy: null, resolvedAt: null }
        : {};

    await col(d, COLLECTIONS.players).updateOne(
      { _id: playerId },
      existing || teamId
        ? { $set: { ...fields, photoUrl, ...assignment } }
        : {
            $set: { ...fields, photoUrl },
            $setOnInsert: { status: "pending", soldToTeamId: null, soldPrice: null, acquiredBy: null, resolvedAt: null },
          },
      { upsert: true },
    );
    await syncTeams(d);
    refreshPublic();
    return `${values.name} saved.`;
  });
}

export async function deletePlayer(id: string) {
  return run(async () => {
    await requireAdmin();
    const d = await db();
    const player = fromDoc<Player>(await col(d, COLLECTIONS.players).findOne({ _id: id }));
    if (!player) throw new Rejected("Player not found.");
    if (player.status === "sold" || player.status === "on_block") {
      throw new Rejected("You can't delete a player who is sold or on the block.");
    }
    await col(d, COLLECTIONS.players).deleteOne({ _id: id });
    await col(d, COLLECTIONS.photos).deleteMany({ playerId: id });
    refreshPublic();
    return `${player.name} deleted.`;
  });
}

// ---------------------------------------------------------------- fixtures

export async function saveFixture(id: string | null, input: FixtureInput) {
  return run(async () => {
    await requireAdmin();
    const v = fixtureSchema.parse(input);
    await col(await db(), COLLECTIONS.matches).updateOne(
      { _id: id ?? randomUUID() },
      {
        $set: {
          ...v,
          homeTeamId: v.homeTeamId || null,
          awayTeamId: v.awayTeamId || null,
          homePlaceholder: v.homePlaceholder || null,
          awayPlaceholder: v.awayPlaceholder || null,
        },
        $setOnInsert: { status: "upcoming", innings: [], result: null },
      },
      { upsert: true },
    );
    refreshPublic();
    return `${v.label} saved.`;
  });
}

export async function deleteFixture(id: string) {
  return run(async () => {
    await requireAdmin();
    await col(await db(), COLLECTIONS.matches).deleteOne({ _id: id });
    refreshPublic();
    return "Fixture deleted.";
  });
}
