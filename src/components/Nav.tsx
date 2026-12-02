"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { logoutAction } from "@/app/login/actions";

type Item = { href: string; label: string; icon: string; admin?: boolean };

const ITEMS: Item[] = [
  { href: "/", label: "Übersicht", icon: "🏠" },
  { href: "/scan", label: "Scannen", icon: "📷" },
  { href: "/artikel", label: "Artikel", icon: "📦" },
  { href: "/mhd", label: "MHD & Chargen", icon: "⏰" },
  { href: "/etiketten", label: "Etiketten drucken", icon: "🏷️" },
  { href: "/stammdaten/warengruppen", label: "Warengruppen", icon: "🗂️" },
  { href: "/stammdaten/marken", label: "Marken", icon: "™️" },
  { href: "/lieferanten", label: "Lieferanten", icon: "🚚" },
  { href: "/benutzer", label: "Benutzer", icon: "👥", admin: true },
  { href: "/einstellungen", label: "Einstellungen", icon: "⚙️", admin: true },
];

export default function Nav({ user }: { user: { displayName: string; role: string } }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));
  const items = ITEMS.filter((i) => !i.admin || user.role === "admin");

  const links = (
    <nav className="flex flex-col gap-0.5">
      {items.map((i) => (
        <Link
          key={i.href}
          href={i.href}
          onClick={() => setOpen(false)}
          className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition ${
            isActive(i.href) ? "bg-brand-600 text-white" : "text-gray-700 hover:bg-gray-100"
          }`}
        >
          <span className="w-5 text-center">{i.icon}</span>
          {i.label}
        </Link>
      ))}
    </nav>
  );

  const userBox = (
    <div className="border-t border-gray-200 pt-3">
      <Link href="/konto" onClick={() => setOpen(false)} className="block rounded-lg px-3 py-2 hover:bg-gray-100">
        <div className="text-sm font-semibold text-gray-900">{user.displayName}</div>
        <div className="text-xs text-gray-500">{user.role === "admin" ? "Administrator" : "Mitarbeiter"} · Mein Konto</div>
      </Link>
      <form action={logoutAction}>
        <button className="mt-1 w-full rounded-lg px-3 py-2 text-left text-sm text-red-600 hover:bg-red-50">↩ Abmelden</button>
      </form>
    </div>
  );

  return (
    <>
      {/* Mobil: Kopfzeile */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-gray-200 bg-white px-4 py-3 lg:hidden print:hidden">
        <Link href="/" className="font-bold">🏷️ Artikeldatenbank</Link>
        <div className="flex items-center gap-2">
          <Link href="/scan" className="btn btn-primary btn-sm">📷 Scan</Link>
          <button className="btn btn-sm" onClick={() => setOpen((o) => !o)} aria-label="Menü">☰</button>
        </div>
      </header>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden" onClick={() => setOpen(false)}>
          <div className="absolute inset-0 bg-black/30" />
          <div className="absolute top-0 right-0 flex h-full w-72 flex-col justify-between overflow-y-auto bg-white p-3" onClick={(e) => e.stopPropagation()}>
            {links}
            {userBox}
          </div>
        </div>
      )}
      {/* Desktop: Seitenleiste */}
      <aside className="fixed inset-y-0 left-0 hidden w-60 flex-col justify-between border-r border-gray-200 bg-white p-3 lg:flex print:hidden">
        <div>
          <Link href="/" className="mb-4 flex items-center gap-2 px-3 py-2 text-lg font-bold">🏷️ Artikeldatenbank</Link>
          {links}
        </div>
        {userBox}
      </aside>
    </>
  );
}
