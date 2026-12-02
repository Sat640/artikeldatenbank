import "server-only";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { createHash, randomBytes } from "crypto";
import bcrypt from "bcryptjs";
import { and, eq, gt, sql, count } from "drizzle-orm";
import { db } from "@/db";
import { sessions, users, loginAttempts, type User } from "@/db/schema";

export const SESSION_COOKIE = "adb_session";
const SESSION_DAYS = 7;
export const MAX_USERS = 5;

export type SessionUser = Pick<User, "id" | "username" | "displayName" | "role">;

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function hashPassword(pw: string) {
  return bcrypt.hash(pw, 12);
}

export function validatePassword(pw: string): string | null {
  if (pw.length < 8) return "Das Passwort muss mindestens 8 Zeichen lang sein.";
  if (pw.length > 200) return "Das Passwort ist zu lang.";
  return null;
}

export async function getClientIp() {
  const h = await headers();
  return (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "unbekannt").trim();
}

export async function createSession(userId: number) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  await db.insert(sessions).values({ id: hashToken(token), userId, expiresAt });
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) {
    await db.delete(sessions).where(eq(sessions.id, hashToken(token)));
  }
  jar.delete(SESSION_COOKIE);
}

/** Liefert den angemeldeten Benutzer oder null. */
export async function getCurrentUser(): Promise<SessionUser | null> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const rows = await db
    .select({
      id: users.id,
      username: users.username,
      displayName: users.displayName,
      role: users.role,
      active: users.active,
      expiresAt: sessions.expiresAt,
    })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.id, hashToken(token)), gt(sessions.expiresAt, new Date())))
    .limit(1);
  const row = rows[0];
  if (!row || !row.active) return null;
  return { id: row.id, username: row.username, displayName: row.displayName, role: row.role };
}

/** Für Seiten & Server Actions: leitet zum Login um, wenn niemand angemeldet ist. */
export async function requireUser(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

export async function requireAdmin(): Promise<SessionUser> {
  const user = await requireUser();
  if (user.role !== "admin") redirect("/?fehler=keine-berechtigung");
  return user;
}

// ---- Schutz gegen Passwort-Ausprobieren ----
const WINDOW_MIN = 15;
const MAX_FAILS_PER_USER = 5;
const MAX_FAILS_PER_IP = 20;

export async function isLoginBlocked(username: string, ip: string) {
  const since = sql`now() - interval '${sql.raw(String(WINDOW_MIN))} minutes'`;
  const [byUser] = await db
    .select({ n: count() })
    .from(loginAttempts)
    .where(
      and(
        eq(loginAttempts.username, username),
        eq(loginAttempts.success, false),
        gt(loginAttempts.createdAt, since),
      ),
    );
  const [byIp] = await db
    .select({ n: count() })
    .from(loginAttempts)
    .where(
      and(eq(loginAttempts.ip, ip), eq(loginAttempts.success, false), gt(loginAttempts.createdAt, since)),
    );
  return byUser.n >= MAX_FAILS_PER_USER || byIp.n >= MAX_FAILS_PER_IP;
}

export async function recordLoginAttempt(username: string, ip: string, success: boolean) {
  await db.insert(loginAttempts).values({ username, ip, success });
  // alte Einträge gelegentlich aufräumen
  if (Math.random() < 0.05) {
    await db.delete(loginAttempts).where(sql`${loginAttempts.createdAt} < now() - interval '7 days'`);
    await db.delete(sessions).where(sql`${sessions.expiresAt} < now()`);
  }
}

let _dummy: string | null = null;
function dummyHash() {
  if (!_dummy) _dummy = bcrypt.hashSync("kein-benutzer-vorhanden", 12);
  return _dummy;
}

export async function verifyCredentials(username: string, password: string) {
  const [user] = await db.select().from(users).where(eq(users.username, username)).limit(1);
  // Auch bei unbekanntem Benutzer hashen, damit die Antwortzeit nichts verrät
  const hash = user?.passwordHash ?? dummyHash();
  const ok = await bcrypt.compare(password, hash);
  if (!user || !ok || !user.active) return null;
  return user;
}

export async function userCount() {
  const [r] = await db.select({ n: count() }).from(users);
  return r.n;
}
