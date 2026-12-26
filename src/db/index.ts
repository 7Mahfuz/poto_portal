import path from "node:path";
import fs from "node:fs";
import type { PgliteDatabase } from "drizzle-orm/pglite";
import * as schema from "./schema";
import { env } from "@/lib/env";

/**
 * One query API, two backends:
 *  - DATABASE_URL set → Supabase (or any Postgres) through postgres-js
 *  - unset            → PGlite, an embedded Postgres stored in .data/pglite (local demo)
 * Both run the same Drizzle migrations from src/db/migrations.
 */
export type DB = PgliteDatabase<typeof schema>;

type State = { db: DB; ready: Promise<void>; kind: "postgres" | "pglite" };
const g = globalThis as unknown as { __p24db?: State };

const migrationsFolder = path.join(process.cwd(), "src", "db", "migrations");

async function open(): Promise<Omit<State, "ready"> & { migrate: () => Promise<void> }> {
  if (env.databaseUrl) {
    const { default: postgres } = await import("postgres");
    const { drizzle } = await import("drizzle-orm/postgres-js");
    const { migrate } = await import("drizzle-orm/postgres-js/migrator");
    // prepare:false keeps it compatible with Supabase's transaction pooler (port 6543).
    const client = postgres(env.databaseUrl, { prepare: false, max: 5 });
    const db = drizzle(client, { schema });
    return {
      db: db as unknown as DB,
      kind: "postgres",
      migrate: () => migrate(db, { migrationsFolder }),
    };
  }
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  const dir = path.join(process.cwd(), ".data", "pglite");
  fs.mkdirSync(dir, { recursive: true });
  const client = new PGlite(dir);
  const db = drizzle(client, { schema });
  return { db, kind: "pglite", migrate: () => migrate(db, { migrationsFolder }) };
}

function init(): State {
  const state = {} as State;
  state.ready = (async () => {
    const o = await open();
    state.db = o.db;
    state.kind = o.kind;
    if (env.autoMigrate || o.kind === "pglite") {
      await o.migrate();
      const { seedIfEmpty } = await import("./seed");
      await seedIfEmpty(o.db);
    }
  })();
  return state;
}

export async function getDb(): Promise<DB> {
  if (!g.__p24db) g.__p24db = init();
  try {
    await g.__p24db.ready;
  } catch (err) {
    g.__p24db = undefined; // allow a retry on the next request
    throw err;
  }
  return g.__p24db.db;
}

export function dbKind(): "postgres" | "pglite" {
  return env.databaseUrl ? "postgres" : "pglite";
}

export { schema };
