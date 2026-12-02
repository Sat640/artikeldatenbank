"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  LayoutDashboard,
  ScanLine,
  Package,
  CalendarClock,
  Tags,
  FolderTree,
  BadgeCheck,
  Truck,
  Users,
  Settings,
  LogOut,
  Menu,
  X,
  ShoppingCart,
  ReceiptText,
  FileChartColumn,
  type LucideIcon,
} from "lucide-react";
import { logoutAction } from "@/app/login/actions";

type Item = { href: string; label: string; icon: LucideIcon; admin?: boolean; section?: string };

const ITEMS: Item[] = [
  { href: "/", label: "Übersicht", icon: LayoutDashboard },
  { href: "/scan", label: "Scannen", icon: ScanLine },
  { href: "/artikel", label: "Artikel", icon: Package },
  { href: "/mhd", label: "MHD & Chargen", icon: CalendarClock },
  { href: "/etiketten", label: "Etiketten drucken", icon: Tags },
  { href: "/kasse", label: "Kasse", icon: ShoppingCart, section: "Kasse" },
  { href: "/kasse/verkaeufe", label: "Verkäufe", icon: ReceiptText },
  { href: "/kasse/z-bericht", label: "Z-Bericht", icon: FileChartColumn },
  { href: "/stammdaten/warengruppen", label: "Warengruppen", icon: FolderTree, section: "Stammdaten" },
  { href: "/stammdaten/marken", label: "Marken", icon: BadgeCheck },
  { href: "/lieferanten", label: "Lieferanten", icon: Truck },
  { href: "/benutzer", label: "Benutzer", icon: Users, admin: true, section: "Verwaltung" },
  { href: "/einstellungen", label: "Einstellungen", icon: Settings, admin: true },
];

export default function Nav({ user }: { user: { displayName: string; role: string } }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const matches = (href: string) => (href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/"));
  // Bei verschachtelten Einträgen (z. B. /kasse und /kasse/verkaeufe) ist nur der genaueste aktiv
  const activeHref = ITEMS.filter((i) => matches(i.href)).sort((a, b) => b.href.length - a.href.length)[0]?.href;
  const isActive = (href: string) => href === activeHref;
  const items = ITEMS.filter((i) => !i.admin || user.role === "admin");

  const links = (
    <nav className="flex flex-col gap-0.5">
      {items.map((i) => {
        const Icon = i.icon;
        return (
          <div key={i.href}>
            {i.section && (
              <div className="mt-5 mb-1 px-3 text-[11px] font-semibold tracking-wider text-slate-500 uppercase">{i.section}</div>
            )}
            <Link
              href={i.href}
              onClick={() => setOpen(false)}
              className={`flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition ${
                isActive(i.href) ? "bg-white/10 text-white" : "text-slate-300 hover:bg-white/5 hover:text-white"
              }`}
            >
              <Icon size={17} strokeWidth={1.75} />
              {i.label}
            </Link>
          </div>
        );
      })}
    </nav>
  );

  const userBox = (
    <div className="border-t border-white/10 pt-3">
      <Link href="/konto" onClick={() => setOpen(false)} className="block rounded-md px-3 py-2 hover:bg-white/5">
        <div className="text-sm font-semibold text-white">{user.displayName}</div>
        <div className="text-xs text-slate-400">{user.role === "admin" ? "Administrator" : "Mitarbeiter"} · Mein Konto</div>
      </Link>
      <form action={logoutAction}>
        <button className="mt-1 flex w-full items-center gap-3 rounded-md px-3 py-2 text-left text-sm text-slate-300 hover:bg-white/5 hover:text-white">
          <LogOut size={17} strokeWidth={1.75} />
          Abmelden
        </button>
      </form>
    </div>
  );

  const brand = (
    <div className="leading-tight">
      <div className="text-[15px] font-semibold tracking-tight text-white">Artikeldatenbank</div>
      <div className="text-[11px] tracking-wider text-slate-400 uppercase">Warenwirtschaft</div>
    </div>
  );

  return (
    <>
      {/* Mobil: Kopfzeile */}
      <header className="sticky top-0 z-30 flex items-center justify-between bg-slate-900 px-4 py-3 lg:hidden print:hidden">
        <Link href="/">{brand}</Link>
        <div className="flex items-center gap-2">
          <Link href="/scan" className="btn btn-primary btn-sm">
            <ScanLine size={15} /> Scannen
          </Link>
          <button className="rounded-md p-1.5 text-slate-200 hover:bg-white/10" onClick={() => setOpen((o) => !o)} aria-label="Menü">
            {open ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </header>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden" onClick={() => setOpen(false)}>
          <div className="absolute inset-0 bg-black/40" />
          <div
            className="absolute top-0 right-0 flex h-full w-72 flex-col justify-between overflow-y-auto bg-slate-900 p-3"
            onClick={(e) => e.stopPropagation()}
          >
            {links}
            {userBox}
          </div>
        </div>
      )}
      {/* Desktop: Seitenleiste */}
      <aside className="fixed inset-y-0 left-0 hidden w-60 flex-col justify-between overflow-y-auto bg-slate-900 p-3 lg:flex print:hidden">
        <div>
          <Link href="/" className="mb-4 block px-3 py-3">{brand}</Link>
          {links}
        </div>
        {userBox}
      </aside>
    </>
  );
}
