# Testkasse (Windows-Programm)

> **TESTKASSE – kein gültiger Beleg.** Nur für private Tests. Keine TSE, keine echten Verkäufe.

Eigenständiges Kassenprogramm auf Basis von [Tauri 2](https://tauri.app). Die Oberfläche ist React + Tailwind, die Daten liegen in einer lokalen SQLite-Datei (`%APPDATA%\de.singhsmart.testkasse\testkasse.sqlite`).

Download des fertigen Installers und Einrichtung: siehe Abschnitt „Testkasse“ in der [Haupt-README](../README.md).

## Aufbau

| Pfad | Inhalt |
|---|---|
| `src/App.tsx` | Bildschirme (Start, Kasse, Server, Datenbank, Einstellungen), Synchronisierung (Start, alle 5 Minuten, Button) |
| `src/components/StartView.tsx` | Startbildschirm mit Logo und Kacheln |
| `src/components/KasseView.tsx`, `Numpad.tsx` | Kassenbildschirm: Schnelltasten, Warenkorb, Nummernblock, Fußleiste |
| `src/components/EinstellungenView.tsx` | Einstellungen: Z-Bericht, Bonhistorie, Schnelltasten, Kassierer & Bon, Server, Datenbank |
| `src/lib/store.ts` | Verkäufe, Z-Berichte, Artikel in SQLite |
| `src/lib/sync.ts` | Abruf von `/api/kasse/sync` der Artikeldatenbank |
| `src/lib/db.ts` | SQLite über Tauri (Rust) bzw. sql.js in der Browser-Vorschau |
| `src-tauri/schema.sql` | Tabellen der lokalen Datenbank |
| `src-tauri/src/lib.rs` | Rust: SQLite-Zugriff mit Transaktionen |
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
