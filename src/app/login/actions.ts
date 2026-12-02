"use server";

import { redirect } from "next/navigation";
import {
  createSession,
  destroySession,
  getClientIp,
  isLoginBlocked,
  recordLoginAttempt,
  verifyCredentials,
} from "@/lib/auth";

export type LoginState = { error?: string };

export async function loginAction(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const username = String(formData.get("username") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  if (!username || !password) return { error: "Bitte Benutzername und Passwort eingeben." };

  const ip = await getClientIp();
  if (await isLoginBlocked(username, ip)) {
    return { error: "Zu viele Fehlversuche. Bitte in 15 Minuten erneut versuchen." };
  }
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
