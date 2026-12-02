"use server";

import { revalidatePath } from "next/cache";
import { and, count, eq, ne } from "drizzle-orm";
import { db } from "@/db";
import { sessions, users } from "@/db/schema";
import { hashPassword, MAX_USERS, requireAdmin, requireUser, validatePassword, verifyCredentials } from "@/lib/auth";

export type UState = { error?: string; ok?: string };

const s = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

async function activeAdminCount(excludeId?: number) {
  const [r] = await db
    .select({ n: count() })
    .from(users)
    .where(and(eq(users.role, "admin"), eq(users.active, true), excludeId ? ne(users.id, excludeId) : undefined));
  return r.n;
}

export async function createUser(_p: UState, f: FormData): Promise<UState> {
  await requireAdmin();
  const [{ n }] = await db.select({ n: count() }).from(users);
  if (n >= MAX_USERS) return { error: `Maximal ${MAX_USERS} Benutzer möglich. Bitte zuerst einen Benutzer löschen.` };
  const username = s(f, "username").toLowerCase();
  const displayName = s(f, "displayName") || username;
  const role = s(f, "role") === "admin" ? "admin" : "mitarbeiter";
  const password = String(f.get("password") ?? "");
  if (!/^[a-z0-9._-]{3,32}$/.test(username)) return { error: "Benutzername: 3–32 Zeichen, nur a–z, 0–9, Punkt, Minus, Unterstrich." };
  const pwErr = validatePassword(password);
  if (pwErr) return { error: pwErr };
  const [exists] = await db.select({ id: users.id }).from(users).where(eq(users.username, username));
  if (exists) return { error: "Diesen Benutzernamen gibt es schon." };
  await db.insert(users).values({ username, displayName, role, passwordHash: await hashPassword(password) });
  revalidatePath("/benutzer");
  return { ok: `Benutzer „${username}“ angelegt.` };
}

export async function updateUser(_p: UState, f: FormData): Promise<UState> {
  const me = await requireAdmin();
  const id = Number(f.get("id"));
  const [u] = await db.select().from(users).where(eq(users.id, id));
  if (!u) return { error: "Benutzer nicht gefunden." };
  const displayName = s(f, "displayName") || u.username;
  const role = s(f, "role") === "admin" ? "admin" : "mitarbeiter";
  const active = s(f, "active") === "1";
  const password = String(f.get("password") ?? "");

  if (u.role === "admin" && u.active && (role !== "admin" || !active) && (await activeAdminCount(u.id)) === 0)
    return { error: "Es muss mindestens ein aktiver Administrator bleiben." };
  if (u.id === me.id && !active) return { error: "Du kannst dich nicht selbst deaktivieren." };

  const patch: Partial<typeof users.$inferInsert> = { displayName, role, active };
  if (password) {
    const pwErr = validatePassword(password);
    if (pwErr) return { error: pwErr };
    patch.passwordHash = await hashPassword(password);
  }
  await db.update(users).set(patch).where(eq(users.id, id));
  // Bei Deaktivierung, Rollen- oder Passwortänderung: bestehende Anmeldungen beenden
  if (!active || password || role !== u.role) {
    if (u.id !== me.id) await db.delete(sessions).where(eq(sessions.userId, id));
  }
  revalidatePath("/benutzer");
  return { ok: "Gespeichert." };
}

export async function deleteUser(f: FormData) {
  const me = await requireAdmin();
  const id = Number(f.get("id"));
  if (id === me.id) return;
  const [u] = await db.select().from(users).where(eq(users.id, id));
  if (!u) return;
  if (u.role === "admin" && (await activeAdminCount(u.id)) === 0) return;
  await db.delete(users).where(eq(users.id, id));
  revalidatePath("/benutzer");
}

export async function changeOwnPassword(_p: UState, f: FormData): Promise<UState> {
  const me = await requireUser();
  const current = String(f.get("current") ?? "");
  const next = String(f.get("next") ?? "");
  const next2 = String(f.get("next2") ?? "");
  if (!(await verifyCredentials(me.username, current))) return { error: "Das aktuelle Passwort ist falsch." };
  const pwErr = validatePassword(next);
  if (pwErr) return { error: pwErr };
  if (next !== next2) return { error: "Die neuen Passwörter stimmen nicht überein." };
  await db.update(users).set({ passwordHash: await hashPassword(next) }).where(eq(users.id, me.id));
  return { ok: "Passwort geändert." };
}
