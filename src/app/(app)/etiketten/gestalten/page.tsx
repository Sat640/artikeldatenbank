import { desc } from "drizzle-orm";
import { db } from "@/db";
import { labelTemplates } from "@/db/schema";
import { getSettings } from "@/lib/settings";
import { labelFormatsFrom } from "@/lib/labeldata";
import { sanitizeLayout } from "@/lib/label";
import { sanitizeContent } from "@/lib/customlabel";
import CustomLabelStudio, { type TemplateRow } from "@/components/CustomLabelStudio";

function parse(json: string): unknown {
  try {
    return JSON.parse(json);
  } catch {
    return null;
  }
}

export default async function EtikettenGestaltenPage() {
  const [settings, rows] = await Promise.all([getSettings(), db.select().from(labelTemplates).orderBy(desc(labelTemplates.updatedAt))]);
  const templates: TemplateRow[] = rows.map((r) => ({
    id: r.id,
    name: r.name,
    widthMm: Number(r.widthMm),
    heightMm: Number(r.heightMm),
    baseFormatId: r.baseFormatId,
    content: sanitizeContent(parse(r.content)),
    layout: sanitizeLayout(parse(r.layout)) ?? [],
  }));
  return <CustomLabelStudio formats={labelFormatsFrom(settings)} templates={templates} />;
}
