import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { labelFormatsFrom } from "@/lib/labeldata";
import LabelEditor from "@/components/LabelEditor";

export default async function EtikettEditorPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const settings = await getSettings();
  const format = labelFormatsFrom(settings).find((f) => f.id === id);
  if (!format) notFound();
  return <LabelEditor format={format} />;
}
