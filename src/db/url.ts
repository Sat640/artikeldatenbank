/**
 * Findet die Datenbank-URL. Vercel/Neon setzt je nach Einrichtung DATABASE_URL, POSTGRES_URL
 * oder dieselben Namen mit Präfix (z. B. STORAGE_DATABASE_URL).
 */
export function findDatabaseUrl(kind: "pooled" | "direct" = "pooled"): string | undefined {
  const env = process.env;
  if (kind === "direct") {
    const direct =
      env.DATABASE_URL_UNPOOLED ??
      env.POSTGRES_URL_NON_POOLING ??
      Object.entries(env).find(([k, v]) => v && /(^|_)(DATABASE_URL_UNPOOLED|POSTGRES_URL_NON_POOLING)$/.test(k))?.[1];
    if (direct) return direct;
  }
  return (
    env.DATABASE_URL ||
    env.POSTGRES_URL ||
    Object.entries(env).find(([k, v]) => v && /(^|_)(DATABASE_URL|POSTGRES_URL)$/.test(k) && /^postgres(ql)?:\/\//.test(v))?.[1] ||
    undefined
  );
}
