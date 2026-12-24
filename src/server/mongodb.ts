import "server-only";
import { MongoClient, type Db } from "mongodb";

/**
 * Shared MongoDB connection for the private admin dashboard and contact form.
 * Server-side only: the URI never reaches the browser (no NEXT_PUBLIC_ prefix).
 */
const globalForMongo = globalThis as typeof globalThis & {
  mongoClientPromise?: Promise<MongoClient>;
};

export function isMongoConfigured(): boolean {
  return Boolean(process.env.MONGODB_URI?.trim());
}

export function mongoDatabaseName(): string {
  return process.env.MONGODB_DB?.trim() || "portfolio";
}

function getMongoClient(): Promise<MongoClient> {
  const uri = process.env.MONGODB_URI?.trim();
  if (!uri) {
    throw new Error("MONGODB_URI is not configured");
  }

  if (!globalForMongo.mongoClientPromise) {
    const client = new MongoClient(uri, {
      serverSelectionTimeoutMS: 6000,
      connectTimeoutMS: 6000,
      maxPoolSize: 10,
      retryWrites: true,
      appName: "saif-portfolio",
    });
    const connection = client.connect();
    globalForMongo.mongoClientPromise = connection;
    void connection.catch(() => {
      if (globalForMongo.mongoClientPromise === connection) {
        delete globalForMongo.mongoClientPromise;
      }
    });
  }
  return globalForMongo.mongoClientPromise;
}

/** Returns the configured database, or throws when MONGODB_URI is missing. */
export async function getMongoDb(): Promise<Db> {
  const client = await getMongoClient();
  return client.db(mongoDatabaseName());
}

/** Lightweight connectivity check used by admin settings. */
export async function pingMongo(): Promise<{ configured: boolean; ok: boolean }> {
  if (!isMongoConfigured()) return { configured: false, ok: false };
  try {
    const db = await getMongoDb();
    await db.command({ ping: 1 });
    return { configured: true, ok: true };
  } catch {
    return { configured: true, ok: false };
  }
}
