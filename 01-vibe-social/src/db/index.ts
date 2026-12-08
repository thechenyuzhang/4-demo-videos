import Database from "better-sqlite3";
import { drizzle, type BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import fs from "node:fs";
import path from "node:path";
import * as schema from "./schema";

export type DB = BetterSQLite3Database<typeof schema> & { $client: Database.Database };

function open(): DB {
  // Runtime data lives outside the traced bundle (see turbopackIgnore).
  const file = path.resolve(/*turbopackIgnore: true*/ process.env.DATABASE_PATH ?? "data/vibe.db");
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const sqlite = new Database(file);
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("foreign_keys = ON");
  sqlite.pragma("busy_timeout = 5000");
  const db = drizzle(sqlite, { schema });
  migrate(db, { migrationsFolder: path.resolve(/*turbopackIgnore: true*/ "drizzle") });
  return db;
}

const g = globalThis as unknown as { __vibeDb?: DB };
export const db: DB = g.__vibeDb ?? (g.__vibeDb = open());
export { schema };
