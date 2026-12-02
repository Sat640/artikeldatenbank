"use server";

import { redirect } from "next/navigation";
import { timingSafeEqual } from "crypto";
import { db } from "@/db";
import { users } from "@/db/schema";
import { createSession, hashPassword, userCount, validatePassword } from "@/lib/auth";

export type SetupState = { error?: string };

function safeEqual(a: string, b: string) {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

export async function setupAction(_prev: SetupState, formData: FormData): Promise<SetupState> {
  const secret = process.env.SETUP_SECRET;
  if (!secret) return { error: "SETUP_SECRET ist nicht gesetzt." };
  if ((await userCount()) > 0) redirect("/login");

  const given = String(formData.get("secret") ?? "");
  const username = String(formData.get("username") ?? "").trim().toLowerCase();
  const displayName = String(formData.get("displayName") ?? "").trim() || username;
  const password = String(formData.get("password") ?? "");
  const password2 = String(formData.get("password2") ?? "");

  if (!safeEqual(given, secret)) return { error: "Der Einrichtungs-Code ist falsch." };
  if (!/^[a-z0-9._-]{3,32}$/.test(username))
    return { error: "Benutzername: 3–32 Zeichen, nur a–z, 0–9, Punkt, Minus, Unterstrich." };
  const pwErr = validatePassword(password);
  if (pwErr) return { error: pwErr };
  if (password !== password2) return { error: "Die Passwörter stimmen nicht überein." };

  const [u] = await db
    .insert(users)
    .values({ username, displayName, passwordHash: await hashPassword(password), role: "admin" })
    .returning({ id: users.id });
  await createSession(u.id);
  redirect("/");
}
