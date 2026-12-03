import { eq } from "drizzle-orm";
import { db } from "@/db";
import { images } from "@/db/schema";
import { MIN_KEY_LENGTH, imageSigValid } from "@/lib/apikey";

/**
 * Artikelfoto für die Windows-Kasse (Suche). Statt Login-Cookie eine Signatur aus KASSE_API_KEY,
 * die nur die Synchronisierung (/api/kasse/sync) ausgibt. Rein lesend.
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const key = process.env.KASSE_API_KEY?.trim();
  const id = Number((await params).id);
  if (!key || key.length < MIN_KEY_LENGTH || !Number.isInteger(id) || id <= 0) return new Response("Nicht gefunden", { status: 404 });
  if (!imageSigValid(id, new URL(req.url).searchParams.get("sig"), key)) return new Response("Keine Berechtigung", { status: 403 });
  const [img] = await db.select({ mime: images.mime, data: images.data }).from(images).where(eq(images.id, id)).limit(1);
  if (!img) return new Response("Nicht gefunden", { status: 404 });
  return new Response(new Uint8Array(img.data), {
    headers: {
      "Content-Type": img.mime,
      // Bild-IDs ändern sich bei jedem neuen Foto, daher dauerhaft cachebar
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
