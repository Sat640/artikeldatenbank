import { NextResponse, type NextRequest } from "next/server";

// /api/kasse/sync prüft selbst einen geheimen Schlüssel (Bearer), /api/kasse/bild eine Signatur daraus
const PUBLIC_PATHS = ["/login", "/setup", "/api/kasse/sync", "/api/kasse/bild"];

/**
 * Erste Schutzschicht: Ohne Session-Cookie kommt man nur auf Login/Setup.
 * Die eigentliche Prüfung (gültige, nicht abgelaufene Session) passiert serverseitig
 * in jeder Seite / Aktion / API-Route über requireUser().
 */
export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(p + "/"))) {
    return NextResponse.next();
  }
  const hasSession = req.cookies.has("adb_session");
  if (!hasSession) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "Nicht angemeldet" }, { status: 401 });
    }
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  // Logo muss auch ohne Anmeldung (auf der Login-Seite) erreichbar sein
  matcher: ["/((?!_next/static|_next/image|favicon.ico|robots.txt|logo-singhsmart.png).*)"],
};
