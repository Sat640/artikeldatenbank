import { eq } from "drizzle-orm";
import { db } from "@/db";
import { images } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await getCurrentUser())) return new Response("Nicht angemeldet", { status: 401 });
  const id = Number((await params).id);
  if (!id) return new Response("Nicht gefunden", { status: 404 });
  const [img] = await db.select().from(images).where(eq(images.id, id)).limit(1);
  if (!img) return new Response("Nicht gefunden", { status: 404 });
  return new Response(new Uint8Array(img.data), {
    headers: {
      "Content-Type": img.mime,
      "Cache-Control": "private, max-age=31536000, immutable",
    },
  });
}
