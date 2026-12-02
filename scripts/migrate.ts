/**
 * Spielt die Datenbank-Migrationen ein. Läuft automatisch beim Build (auch auf Vercel).
 */
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

async function main() {
  const url = process.env.DATABASE_URL ?? process.env.POSTGRES_URL;
  if (!url) {
    console.warn("⚠️  DATABASE_URL nicht gesetzt – Migrationen werden übersprungen.");
    return;
  }
  // Für Migrationen lieber die direkte (nicht gepoolte) Verbindung nutzen, falls vorhanden
  const migrationUrl = process.env.DATABASE_URL_UNPOOLED ?? process.env.POSTGRES_URL_NON_POOLING ?? url;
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
