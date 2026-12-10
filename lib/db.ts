// MongoDB connection. Server only (also used by scripts/seed.ts, so this file
// does not import "server-only").
import { MongoClient, type ClientSession, type Db, type Document } from "mongodb";

const uri = process.env.MONGODB_URI;
const dbName = process.env.MONGODB_DB || "bcl-season1";

export const isDbConfigured = Boolean(uri);

// Reuse one client across hot reloads and serverless invocations.
const globalForMongo = globalThis as unknown as { _bclMongo?: Promise<MongoClient> };

export function mongoClient(): Promise<MongoClient> {
  if (!uri) throw new Error("MONGODB_URI is not set.");
  globalForMongo._bclMongo ??= new MongoClient(uri, { maxPoolSize: 10, serverSelectionTimeoutMS: 10_000 }).connect();
  return globalForMongo._bclMongo;
}

export async function db(): Promise<Db> {
  return (await mongoClient()).db(dbName);
}

export const COLLECTIONS = {
  teams: "teams",
  players: "players",
  matches: "matches",
  users: "users",
  auction: "auction", // single document, _id "state"
  bids: "bids",
  photos: "photos",
} as const;

export const AUCTION_STATE_ID = "state";

/** Mongo documents use string _ids; the app uses `id`. */
export function fromDoc<T>(doc: Document | null): T | null {
  if (!doc) return null;
  const { _id, ...rest } = doc;
  return { id: String(_id), ...rest } as T;
}

export function fromDocs<T>(docs: Document[]): T[] {
  return docs.map((d) => fromDoc<T>(d)!);
}

/** Strip `id` and set `_id`, for writing. */
export function toDoc<T extends { id: string }>(value: T): Omit<T, "id"> & { _id: string } {
  const { id, ...rest } = value;
  return { _id: id, ...rest };
}

/** Run `fn` inside a multi-document transaction (Atlas replica sets support this). */
export async function withTransaction<T>(fn: (session: ClientSession, database: Db) => Promise<T>): Promise<T> {
  const client = await mongoClient();
  const database = client.db(dbName);
  const session = client.startSession();
  try {
    let result!: T;
    await session.withTransaction(async () => {
      result = await fn(session, database);
    });
    return result;
  } finally {
    await session.endSession();
  }
}
