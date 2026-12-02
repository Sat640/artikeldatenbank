import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

const url = process.env.DATABASE_URL ?? process.env.POSTGRES_URL;

declare global {
  var __pgClient: ReturnType<typeof postgres> | undefined;
}

function createClient() {
  if (!url) {
    throw new Error(
      "DATABASE_URL ist nicht gesetzt. Bitte in .env.local bzw. in den Vercel-Umgebungsvariablen eintragen.",
    );
  }
  // prepare:false, damit es auch hinter einem Connection-Pooler (Neon/PgBouncer) funktioniert
  return postgres(url, { prepare: false, max: 5, idle_timeout: 20 });
}

const client = globalThis.__pgClient ?? createClient();
if (process.env.NODE_ENV !== "production") globalThis.__pgClient = client;

export const db = drizzle(client, { schema });
export { schema };
