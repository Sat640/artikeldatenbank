import { Package } from "lucide-react";
import { redirect } from "next/navigation";
import { isDatabaseConfigured } from "@/db";
import DbMissing from "@/components/DbMissing";
import { getCurrentUser, userCount } from "@/lib/auth";
import LoginForm from "./LoginForm";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  if (!isDatabaseConfigured()) return <DbMissing />;
  if (await getCurrentUser()) redirect("/");
  if ((await userCount()) === 0) redirect("/setup");
  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <div className="card w-full max-w-sm">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-md bg-slate-900 text-white"><Package size={22} strokeWidth={1.75} /></div>
          <h1 className="h1">Artikeldatenbank</h1>
          <p className="mt-1 text-sm text-gray-500">Bitte anmelden</p>
        </div>
        <LoginForm />
      </div>
    </main>
  );
}
