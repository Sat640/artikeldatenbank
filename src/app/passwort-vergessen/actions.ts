"use server";

import { redirect } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { loginAttempts, sessions, users } from "@/db/schema";
import { createSession, hashPassword, validatePassword } from "@/lib/auth";
import { keysMatch } from "@/lib/apikey";

/** Wiederherstellungscode: RESET_SECRET, sonst der Einrichtungs-Code SETUP_SECRET */
function resetSecret() {
  return process.env.RESET_SECRET?.trim() || process.env.SETUP_SECRET?.trim() || "";
}

async function codeOk(code: string) {
  const secret = resetSecret();
  const ok = !!secret && keysMatch(code.trim(), secret);
  // falscher Code: kurz warten, damit Ausprobieren mühsam bleibt
  if (!ok) await new Promise((r) => setTimeout(r, 1000));
  return ok;
}

export type ResetUser = { username: string; displayName: string; role: string; active: boolean };
export type CheckState = { error?: string; users?: ResetUser[] };

export async function checkResetCode(code: string): Promise<CheckState> {
  if (!resetSecret()) return { error: "Auf dem Server ist kein Wiederherstellungscode hinterlegt." };
  if (!(await codeOk(String(code ?? "")))) return { error: "Der Wiederherstellungscode ist falsch." };
  const list = await db
    .select({ username: users.username, displayName: users.displayName, role: users.role, active: users.active })
    .from(users)
    .orderBy(asc(users.username));
  return { users: list };
}

export async function resetPassword(input: { code: string; username: string; password: string; password2: string }): Promise<{ error?: string }> {
  if (!(await codeOk(String(input.code ?? "")))) return { error: "Der Wiederherstellungscode ist falsch." };
  const username = String(input.username ?? "").trim().toLowerCase();
  const pwErr = validatePassword(String(input.password ?? ""));
  if (pwErr) return { error: pwErr };
  if (input.password !== input.password2) return { error: "Die Passwörter stimmen nicht überein." };

  const [u] = await db.select({ id: users.id }).from(users).where(eq(users.username, username)).limit(1);
  if (!u) return { error: "Diesen Benutzer gibt es nicht." };
  await db.update(users).set({ passwordHash: await hashPassword(input.password), active: true }).where(eq(users.id, u.id));
  // alte Anmeldungen beenden, Fehlversuche vergessen
  await db.delete(sessions).where(eq(sessions.userId, u.id));
  await db.delete(loginAttempts).where(eq(loginAttempts.username, username));
  await createSession(u.id);
  redirect("/?passwort=neu");
}
