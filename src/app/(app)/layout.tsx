import { requireUser } from "@/lib/auth";
import Nav from "@/components/Nav";
import { isDatabaseConfigured } from "@/db";
import DbMissing from "@/components/DbMissing";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  if (!isDatabaseConfigured()) return <DbMissing />;
  const user = await requireUser();
  return (
    <div className="min-h-screen">
      <Nav user={{ displayName: user.displayName, role: user.role }} />
      <div className="lg:pl-60">
        <main className="mx-auto max-w-7xl p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
