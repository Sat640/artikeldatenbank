/** Benutzer der Kasse mit PIN-Anmeldung */
import { batch, select } from "./db";
import { getSetting } from "./settings";
import { sha256 } from "./sha256";

export type Role = "admin" | "kassierer";
export type User = { id: number; name: string; role: Role; active: boolean };
type UserRow = { id: number; name: string; pin_hash: string; role: Role; active: number };

export const ROLE_LABEL: Record<Role, string> = { admin: "Administrator", kassierer: "Kassierer" };
export const DEFAULT_PIN = "0000";

const toUser = (r: UserRow): User => ({ id: r.id, name: r.name, role: r.role, active: !!r.active });

export function validPin(pin: string) {
  return /^\d{4,8}$/.test(pin);
}

export function hashPin(pin: string, salt?: string) {
  const s = salt ?? Array.from({ length: 16 }, () => Math.floor(Math.random() * 16).toString(16)).join("");
  return `${s}$${sha256(`${s}:${pin}`)}`;
}

export function checkPin(pin: string, stored: string) {
  const [salt, hash] = stored.split("$");
  return !!salt && !!hash && hashPin(pin, salt) === stored;
}

export async function listUsers(includeInactive = true): Promise<User[]> {
  const rows = await select<UserRow>(`SELECT * FROM users ${includeInactive ? "" : "WHERE active = 1"} ORDER BY role = 'admin' DESC, name COLLATE NOCASE`);
  return rows.map(toUser);
}

/**
 * Beim ersten Start: Benutzer anlegen. Bisherige Kassierer-Namen werden übernommen,
 * der erste wird Administrator. Alle starten mit PIN 0000.
 */
let ensuring: Promise<void> | null = null;

export function ensureUsers() {
  ensuring ??= createInitialUsers();
  return ensuring;
}

async function createInitialUsers() {
  const [r] = await select<{ n: number }>("SELECT count(*) AS n FROM users");
  if (r.n > 0) return;
  const legacy = (await getSetting("cashiers")) ?? "";
  const names = legacy
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 20);
  const list = names.length ? names : ["Admin"];
  const now = new Date().toISOString();
  // jede Zeile nur, wenn bis dahin genau i Benutzer existieren (schützt vor doppeltem Anlegen)
  await batch(
    list.map((name, i) => ({
      sql: "INSERT INTO users (name, pin_hash, role, active, created_at) SELECT ?, ?, ?, 1, ? WHERE (SELECT count(*) FROM users) = ?",
      params: [name, hashPin(DEFAULT_PIN), i === 0 ? "admin" : "kassierer", now, i],
    })),
  );
}

/** Anmeldung: richtige PIN → Benutzer, sonst null */
export async function login(userId: number, pin: string): Promise<User | null> {
  const [r] = await select<UserRow>("SELECT * FROM users WHERE id = ? AND active = 1", [userId]);
  if (!r || !checkPin(pin, r.pin_hash)) return null;
  return toUser(r);
}

export async function saveUser(u: { id?: number; name: string; role: Role; active: boolean; pin?: string }) {
  const name = u.name.trim().slice(0, 40);
  if (!name) throw new Error("Bitte einen Namen eingeben.");
  if (u.pin !== undefined && u.pin !== "" && !validPin(u.pin)) throw new Error("Die PIN muss aus 4 bis 8 Ziffern bestehen.");
  // mindestens ein aktiver Administrator muss bleiben
  if (u.id && (u.role !== "admin" || !u.active)) {
    const [r] = await select<{ n: number }>("SELECT count(*) AS n FROM users WHERE role = 'admin' AND active = 1 AND id != ?", [u.id]);
    if (r.n === 0) throw new Error("Es muss mindestens ein aktiver Administrator bleiben.");
  }
  if (u.id) {
    await batch([
      { sql: "UPDATE users SET name = ?, role = ?, active = ? WHERE id = ?", params: [name, u.role, u.active ? 1 : 0, u.id] },
      ...(u.pin ? [{ sql: "UPDATE users SET pin_hash = ? WHERE id = ?", params: [hashPin(u.pin), u.id] }] : []),
    ]);
  } else {
    if (!u.pin) throw new Error("Bitte eine PIN vergeben.");
    await batch([
      {
        sql: "INSERT INTO users (name, pin_hash, role, active, created_at) VALUES (?, ?, ?, ?, ?)",
        params: [name, hashPin(u.pin), u.role, u.active ? 1 : 0, new Date().toISOString()],
      },
    ]);
  }
}

export async function deleteUser(id: number) {
  const [r] = await select<{ n: number }>("SELECT count(*) AS n FROM users WHERE role = 'admin' AND active = 1 AND id != ?", [id]);
  const [me] = await select<UserRow>("SELECT * FROM users WHERE id = ?", [id]);
  if (me?.role === "admin" && r.n === 0) throw new Error("Der letzte Administrator kann nicht gelöscht werden.");
  await batch([{ sql: "DELETE FROM users WHERE id = ?", params: [id] }]);
}

export async function changeOwnPin(userId: number, oldPin: string, newPin: string) {
  const [r] = await select<UserRow>("SELECT * FROM users WHERE id = ?", [userId]);
  if (!r || !checkPin(oldPin, r.pin_hash)) throw new Error("Die bisherige PIN ist falsch.");
  if (!validPin(newPin)) throw new Error("Die neue PIN muss aus 4 bis 8 Ziffern bestehen.");
  await batch([{ sql: "UPDATE users SET pin_hash = ? WHERE id = ?", params: [hashPin(newPin), userId] }]);
}
