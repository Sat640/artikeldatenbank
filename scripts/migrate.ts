/**
 * Spielt die Datenbank-Migrationen ein. Läuft automatisch beim Build (auch auf Vercel).
 */
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { findDatabaseUrl } from "../src/db/url";

async function main() {
  if (!findDatabaseUrl()) {
    console.warn(
      "⚠️  Keine Datenbank verbunden (DATABASE_URL fehlt) – Migrationen werden übersprungen.\n" +
        "   Bei Vercel: Storage → Neon verbinden (für Production UND Preview) und danach neu deployen.",
    );
    return;
  }
  // Für Migrationen lieber die direkte (nicht gepoolte) Verbindung nutzen, falls vorhanden
  const migrationUrl = findDatabaseUrl("direct")!;
  const client = postgres(migrationUrl, { max: 1, prepare: false, onnotice: () => {} });
  try {
    await migrate(drizzle(client), { migrationsFolder: "./drizzle" });
    console.log("✅ Datenbank-Migrationen eingespielt.");
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error("❌ Migration fehlgeschlagen:", err);
  process.exit(1);
});
