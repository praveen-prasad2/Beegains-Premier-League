import { NextResponse } from "next/server";
import type { Binary } from "mongodb";
import { COLLECTIONS, db, isDbConfigured } from "@/lib/db";

/** Serves a player photo stored in MongoDB. Photo ids are unique per upload, so they cache forever. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isDbConfigured || !/^[\w-]+$/.test(id)) return new NextResponse(null, { status: 404 });
  const photo = await (await db())
    .collection<{ _id: string; contentType: string; data: Binary }>(COLLECTIONS.photos)
    .findOne({ _id: id });
  if (!photo) return new NextResponse(null, { status: 404 });
  return new NextResponse(new Uint8Array(photo.data.buffer), {
    headers: {
      "Content-Type": photo.contentType,
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
