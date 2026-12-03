/**
 * Zugriff auf die lokale SQLite-Datenbank.
 * - Im Windows-Programm (Tauri): über die Rust-Befehle `db_select` / `db_batch` (Datei im App-Datenordner).
 * - Im normalen Browser (Entwicklung/Vorschau): sql.js, gespeichert im localStorage.
 */
import schemaSql from "../../src-tauri/schema.sql?raw";

// Migrationen (gleiche Dateien wie im Rust-Teil), sortiert nach Dateiname
const MIGRATIONS = Object.entries(import.meta.glob("../../src-tauri/migrations/*.sql", { query: "?raw", import: "default", eager: true }) as Record<string, string>)
  .sort(([a], [b]) => a.localeCompare(b))
  .map(([, sql]) => sql);

export type Row = Record<string, unknown>;
export type Param = string | number | boolean | null | { $ref: number };
export type Stmt = { sql: string; params?: Param[] };

/** Verweis auf die neue ID aus Anweisung Nr. i desselben Batches */
export const ref = (i: number) => ({ $ref: i });

interface Backend {
  select(sql: string, params: Param[]): Promise<Row[]>;
  batch(statements: Stmt[]): Promise<number[]>;
  kind: "tauri" | "browser";
}

export function isTauri() {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

async function tauriBackend(): Promise<Backend> {
  const { invoke } = await import("@tauri-apps/api/core");
  return {
    kind: "tauri",
    select: (sql, params) => invoke<Row[]>("db_select", { sql, params }),
    batch: (statements) => invoke<number[]>("db_batch", { statements: statements.map((s) => ({ sql: s.sql, params: s.params ?? [] })) }),
  };
}

const STORAGE_KEY = "testkasse-sqlite";

async function browserBackend(): Promise<Backend> {
  const [{ default: initSqlJs }, { default: wasmUrl }] = await Promise.all([
    import("sql.js"),
    import("sql.js/dist/sql-wasm.wasm?url"),
  ]);
  const SQL = await initSqlJs({ locateFile: () => wasmUrl });
  const saved = localStorage.getItem(STORAGE_KEY);
  const db = saved ? new SQL.Database(Uint8Array.from(atob(saved), (c) => c.charCodeAt(0))) : new SQL.Database();
  db.exec(schemaSql);
  const version = Number(db.exec("PRAGMA user_version")[0]?.values[0][0] ?? 0);
  db.exec("PRAGMA foreign_keys = OFF;");
  MIGRATIONS.forEach((sql, i) => {
    if (version < i + 1) db.exec(`BEGIN; ${sql}\nPRAGMA user_version = ${i + 1}; COMMIT;`);
  });
  db.exec("PRAGMA foreign_keys = ON;");

  const persist = () => {
    const bytes = db.export();
    let bin = "";
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    localStorage.setItem(STORAGE_KEY, btoa(bin));
    // export() schaltet Fremdschlüssel wieder aus
    db.exec("PRAGMA foreign_keys = ON;");
  };
  const conv = (p: Param, ids: number[]) => {
    if (p !== null && typeof p === "object") {
      const id = ids[p.$ref];
      if (id === undefined) throw new Error(`Ungültiger Verweis auf Anweisung ${p.$ref}`);
      return id;
    }
    return typeof p === "boolean" ? (p ? 1 : 0) : p;
  };

  return {
    kind: "browser",
    async select(sql, params) {
      const stmt = db.prepare(sql);
      try {
        stmt.bind(params.map((p) => conv(p, [])));
        const rows: Row[] = [];
        while (stmt.step()) rows.push(stmt.getAsObject() as Row);
        return rows;
      } finally {
        stmt.free();
      }
    },
    async batch(statements) {
      const ids: number[] = [];
      db.exec("BEGIN");
      try {
        for (const s of statements) {
          db.run(s.sql, (s.params ?? []).map((p) => conv(p, ids)));
          ids.push(Number(db.exec("SELECT last_insert_rowid()")[0].values[0][0]));
        }
        db.exec("COMMIT");
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
      persist();
      return ids;
    },
  };
}

let backend: Promise<Backend> | null = null;

function getBackend() {
  if (!backend) backend = isTauri() ? tauriBackend() : browserBackend();
  return backend;
}

export async function select<T = Row>(sql: string, params: Param[] = []): Promise<T[]> {
  return (await getBackend()).select(sql, params) as Promise<T[]>;
}

export async function batch(statements: Stmt[]): Promise<number[]> {
  if (!statements.length) return [];
  return (await getBackend()).batch(statements);
}

export async function backendKind() {
  return (await getBackend()).kind;
}
