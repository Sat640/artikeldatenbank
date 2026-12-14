import { redirect } from "next/navigation";
import Link from "next/link";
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
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo-singhsmart.png" alt="Singh's Mart – Exotic Food & Cosmetics" width={319} height={101} className="mx-auto h-auto w-64" />
          <h1 className="sr-only">Anmelden</h1>
          <p className="mt-4 text-sm text-gray-500">Bitte anmelden</p>
        </div>
        <LoginForm />
        <div className="mt-4 text-center">
          <Link href="/passwort-vergessen" className="text-sm text-gray-500 hover:text-brand-600 hover:underline">
            Passwort oder Benutzername vergessen?
          </Link>
        </div>
      </div>
    </main>
  );
}
