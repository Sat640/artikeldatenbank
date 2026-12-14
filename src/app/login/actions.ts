"use server";

import { redirect } from "next/navigation";
import {
  createSession,
  destroySession,
  getClientIp,
  recordLoginAttempt,
  verifyCredentials,
} from "@/lib/auth";

export type LoginState = { error?: string };

export async function loginAction(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const username = String(formData.get("username") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  if (!username || !password) return { error: "Bitte Benutzername und Passwort eingeben." };

  const ip = await getClientIp();
  // Keine Sperre nach Fehlversuchen (auf Wunsch entfernt) – Versuche werden nur protokolliert
  const user = await verifyCredentials(username, password);
  await recordLoginAttempt(username, ip, !!user);
  if (!user) return { error: "Benutzername oder Passwort ist falsch." };

  await createSession(user.id);
  redirect("/");
}

export async function logoutAction() {
  await destroySession();
  redirect("/login");
}
