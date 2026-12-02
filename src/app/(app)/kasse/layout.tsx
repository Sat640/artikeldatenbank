import TestkasseBanner from "@/components/kasse/TestkasseBanner";
import { requireUser } from "@/lib/auth";

export default async function KasseLayout({ children }: { children: React.ReactNode }) {
  await requireUser();
  return (
    <div className="space-y-4">
      <TestkasseBanner />
      {children}
    </div>
  );
}
