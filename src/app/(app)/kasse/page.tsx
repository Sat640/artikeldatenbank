import type { Metadata } from "next";
import Kasse from "@/components/kasse/Kasse";
import { requireUser } from "@/lib/auth";
import { getSettings } from "@/lib/settings";

export const metadata: Metadata = { title: "Testkasse" };

export default async function KassePage() {
  const user = await requireUser();
  const settings = await getSettings();
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="h1">Kasse</h1>
        <span className="text-sm text-gray-500">Kassierer: <strong className="text-gray-800">{user.displayName}</strong></span>
      </div>
      <Kasse shopName={settings.shopName || "Singh's Mart"} />
    </div>
  );
}
