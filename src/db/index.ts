import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";
import { findDatabaseUrl } from "./url";

type DB = PostgresJsDatabase<typeof schema>;

declare global {
  var __adbDb: DB | undefined;
}

let instance: DB | undefined = globalThis.__adbDb;

export function isDatabaseConfigured() {
  return !!findDatabaseUrl();
}

/** Baut die Verbindung erst beim ersten Zugriff auf – so klappt der Build auch ohne Datenbank. */
function getDb(): DB {
  if (instance) return instance;
  const url = findDatabaseUrl();
  if (!url) {
    throw new Error(
      "DATABASE_URL ist nicht gesetzt. Bitte bei Vercel unter Storage eine Neon-Datenbank mit dem Projekt verbinden (bzw. lokal in .env.local eintragen).",
    );
  }
  // prepare:false, damit es auch hinter einem Connection-Pooler (Neon/PgBouncer) funktioniert
  const client = postgres(url, { prepare: false, max: 5, idle_timeout: 20 });
  instance = drizzle(client, { schema });
  if (process.env.NODE_ENV !== "production") globalThis.__adbDb = instance;
  return instance;
}

export const db = new Proxy({} as DB, {
  get(_target, prop) {
    const real = getDb();
    const value = Reflect.get(real, prop, real);
    return typeof value === "function" ? value.bind(real) : value;
  },
});

export { schema };
