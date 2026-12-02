import { Database, FileChartColumn, LayoutGrid, ReceiptText, Server, ShoppingCart, UserCog, type LucideIcon } from "lucide-react";
import type { Settings } from "../lib/store";
import AllgemeinView from "./AllgemeinView";
import DatenbankView from "./DatenbankView";
import type { SyncStatus } from "./KasseView";
import SchnelltastenView from "./SchnelltastenView";
import ScreenHeader from "./ScreenHeader";
import ServerView from "./ServerView";
import VerkaeufeView from "./VerkaeufeView";
import ZBerichtView from "./ZBerichtView";

export type Section = "z" | "bons" | "schnelltasten" | "allgemein" | "server" | "datenbank";

const SECTIONS: { id: Section; label: string; icon: LucideIcon; hint: string }[] = [
  { id: "z", label: "Z-Bericht", icon: FileChartColumn, hint: "X-Vorschau, Tagesabschluss" },
  { id: "bons", label: "Bonhistorie", icon: ReceiptText, hint: "Alle Bons, drucken, löschen" },
  { id: "schnelltasten", label: "Schnelltasten", icon: LayoutGrid, hint: "Buttons auf der Kasse" },
  { id: "allgemein", label: "Kassierer & Bon", icon: UserCog, hint: "Kassierer, Ladenname, Druck" },
  { id: "server", label: "Server", icon: Server, hint: "Verbindung & Synchronisierung" },
  { id: "datenbank", label: "Datenbank", icon: Database, hint: "Artikel & Kennzahlen" },
];

export default function EinstellungenView({
  section,
  onSection,
  openZ,
  onOpenZ,
  onOpenedZ,
  settings,
  syncing,
  syncStatus,
  articleCount,
  storage,
  dataVersion,
  onDataChanged,
  onSaveSettings,
  onSync,
  onHome,
  onKasse,
}: {
  section: Section;
  onSection: (s: Section) => void;
  openZ: number | null;
  onOpenZ: (id: number) => void;
  onOpenedZ: () => void;
  settings: Settings;
  syncing: boolean;
  syncStatus: SyncStatus;
  articleCount: number;
  storage: string;
  dataVersion: number;
  onDataChanged: () => void;
  onSaveSettings: (v: Record<string, string>) => Promise<void>;
  onSync: () => Promise<void>;
  onHome: () => void;
  onKasse: () => void;
}) {
  return (
    <div className="flex h-full flex-col">
      <ScreenHeader title="Einstellungen" onHome={onHome}>
        <button type="button" className="btn btn-primary" onClick={onKasse}>
          <ShoppingCart size={16} /> Zur Kasse
        </button>
      </ScreenHeader>
      <div className="flex min-h-0 flex-1">
        <nav className="w-60 shrink-0 space-y-1 overflow-y-auto border-r border-gray-200 bg-white p-3" aria-label="Einstellungen">
          {SECTIONS.map((s) => {
            const Icon = s.icon;
            const active = s.id === section;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => onSection(s.id)}
                aria-current={active ? "page" : undefined}
                className={`flex w-full items-start gap-3 rounded-md px-3 py-2.5 text-left transition ${active ? "bg-slate-900 text-white" : "text-slate-700 hover:bg-gray-100"}`}
              >
                <Icon size={18} className="mt-0.5 shrink-0" />
                <span>
                  <span className="block text-sm font-semibold">{s.label}</span>
                  <span className={`block text-xs ${active ? "text-slate-300" : "text-gray-500"}`}>{s.hint}</span>
                </span>
              </button>
            );
          })}
        </nav>
        <main className="min-w-0 flex-1 overflow-y-auto p-5">
          {section === "z" && <ZBerichtView shopName={settings.shopName} cashier={settings.cashier} active openId={openZ} onOpened={onOpenedZ} />}
          {section === "bons" && <VerkaeufeView shopName={settings.shopName} active onOpenZ={onOpenZ} />}
          {section === "schnelltasten" && (
            <>
              <h1 className="h1 mb-4">Schnelltasten</h1>
              <SchnelltastenView onChanged={onDataChanged} />
            </>
          )}
          {section === "allgemein" && (
            <>
              <h1 className="h1 mb-4">Kassierer & Bon</h1>
              <AllgemeinView settings={settings} onSave={onSaveSettings} />
            </>
          )}
          {section === "server" && (
            <>
              <h1 className="h1 mb-4">Server</h1>
              <ServerView settings={settings} syncing={syncing} syncStatus={syncStatus} articleCount={articleCount} onSave={onSaveSettings} onSync={onSync} />
            </>
          )}
          {section === "datenbank" && (
            <>
              <h1 className="h1 mb-4">Datenbank</h1>
              <DatenbankView storage={storage} dataVersion={dataVersion} onHotkeysChanged={onDataChanged} />
            </>
          )}
        </main>
      </div>
    </div>
  );
}
