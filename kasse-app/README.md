# Kasse (Windows-Programm)

> **Noch ohne TSE:** Bis zur Anbindung einer TSE sind die Bons keine gültigen Kassenbelege; nicht für echte Verkäufe nutzen.

Eigenständiges Kassenprogramm auf Basis von [Tauri 2](https://tauri.app). Die Oberfläche ist React + Tailwind, die Daten liegen in einer lokalen SQLite-Datei (`%APPDATA%\de.singhsmart.testkasse\testkasse.sqlite`).

Download des fertigen Installers und Einrichtung: siehe Abschnitt „Testkasse“ in der [Haupt-README](../README.md).

## Aufbau

| Pfad | Inhalt |
|---|---|
| `src/App.tsx` | Anmeldung, Seiten, Sperren, Hell/Dunkel, Synchronisierung (Start, alle 5 Minuten, Button) |
| `src/ui/` | Seitenleiste (`Shell`), Anmeldung mit PIN (`LoginView`), Bausteine wie Dialog, Meldungen, Umschalter (`ui.tsx`) |
| `src/components/HomeView.tsx` | Start mit Logo, Kacheln und Tageszahlen |
| `src/components/KasseView.tsx`, `KasseDialogs.tsx`, `Numpad.tsx` | Kasse: Schnelltasten, Warenkorb, Rabatte, freier Artikel, Leergut, Parken, Bezahlen |
| `src/components/SearchDialog.tsx` | Artikelsuche: alle Artikel A–Z mit Fotos und Bildschirmtastatur |
| `src/components/BonsView.tsx` | Bonhistorie (Verkauf/Augenbrauen getrennt) mit Filtern, Positionen löschen, Storno und Retoure |
| `src/components/BerichteView.tsx` | X-/Z-Bericht für den Standort, Kassensturz |
| `src/components/KassenbuchView.tsx` | Anfangsbestand, Einlagen, Entnahmen |
| `src/components/StatistikView.tsx` | Kennzahlen und Diagramm |
| `src/components/ArtikelView.tsx` | Artikel aus der Artikeldatenbank |
| `src/components/EinstellungenView.tsx` | alle Einstellungen |
| `src/lib/update.ts`, `src/components/UpdateDialog.tsx`, `src-tauri/src/updater.rs` | Update über GitHub-Releases (prüfen, laden, Prüfsumme, installieren) |
| `src/ui/ServerStatus.tsx` | Anzeige Online (grün) / Offline (rot), Klick synchronisiert |
| `src/lib/system.ts`, `src-tauri/src/system.rs` | PC neu starten / herunterfahren vom Sperrbildschirm |
| `src/lib/zugang.ts`, `src/ui/Passwort.tsx`, `src-tauri/src/windows_start.rs` | Zugangspasswort (Prüfwert), Freischaltung, Löschmodus, Autostart, hohe Priorität |
| `src-tauri/nsis/` | eigene Installer-Vorlage (Passwortseite, Autostart), Seitenbild, Kopfbild |
| `src/lib/datensicherung.ts`, `src-tauri/src/datensicherung.rs` | automatische Sicherung nach jedem Z-Bericht im Programmordner (`Datensicherung`) |
| `src/lib/store.ts` | Verkäufe, Storno/Retoure, Kassenbuch, Z-Berichte, Export, Datensicherung |
| `src/lib/settings.ts`, `src/lib/users.ts` | Einstellungen, Rechte, Benutzer mit PIN |
| `src/lib/db.ts` | SQLite über Tauri (Rust) bzw. sql.js in der Browser-Vorschau, inkl. Migrationen |
| `src-tauri/schema.sql`, `src-tauri/migrations/` | Tabellen der lokalen Datenbank und Änderungen je Version |
| `src-tauri/src/lib.rs` | Rust: SQLite-Zugriff mit Transaktionen, Migrationen, Dateien speichern/öffnen |
| `../src/lib/kasse.ts`, `../src/lib/kassedruck.ts` | Rechenlogik und Bon-Layout, gemeinsam mit der Website |

## Entwickeln

```bash
cd kasse-app
npm install
npm run dev        # Browser-Vorschau auf http://localhost:1420 (Daten im localStorage)
npm run app:dev    # als echtes Fenster (braucht Rust; unter Linux zusätzlich webkit2gtk)
npm run app:build  # Installer bauen (unter Windows: NSIS-.exe)
```

Für die Synchronisierung muss die Website `KASSE_API_KEY` gesetzt haben; lokal z. B. in `.env.local` der Website.
