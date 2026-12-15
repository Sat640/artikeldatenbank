# 🏷️ Artikeldatenbank

Artikelverwaltung für den Laden mit **EAN-Scan**, **Preis- und Margenkalkulation**, **MHD-/Chargenverwaltung** und **Regaletiketten (80 × 34 mm) für den Zebra GK420**.

## Funktionen

- **Login mit Pflicht-Anmeldung.** Ohne Login sieht man nichts. Es gibt keine offene Registrierung, Passwörter werden mit bcrypt gespeichert und nach 5 Fehlversuchen wird der Login für 15 Minuten gesperrt.
- **Rollen:**
  - *Administrator* darf alles.
  - *Mitarbeiter* darf scannen, Artikel anlegen und bearbeiten, Chargen pflegen und Etiketten drucken, aber nichts löschen und keine Benutzer oder Einstellungen ändern.
  - Maximal **5 Benutzer**.
- **EAN scannen** mit USB-/Bluetooth-Handscanner, Handy-/Tablet-Kamera oder per Hand.
  - Ein vorhandener Artikel öffnet sich sofort.
  - Für einen neuen Artikel werden Name, Marke, Inhalt und Bild aus **Open Food Facts** (Lebensmittel) bzw. **Open Beauty Facts** (Kosmetik) vorgeschlagen.
- **Artikeldaten:** EAN, Name, Marke, Warengruppe, Lieferant, Inhalt/Einheit, MwSt (19 / 7 / 0 %), EK netto, Marge, VK brutto, Produktbild, Mindestbestand und MHD-Warnfrist.
- **Warengruppe ist Pflicht:** Ein Klick auf das Feld öffnet die angelegten Warengruppen zur Auswahl. MwSt und Standard-Marge der Warengruppe werden übernommen. Neue Warengruppen legt man unter „Warengruppen“ oder eingeklappt im Auswahlfenster an.
- **Pfand:** 0,25 € (Einweg), 0,08 € (Mehrweg Glas), 0,15 € (Mehrweg) oder ein eigener Betrag. Das Pfand ist nicht im Preis enthalten und steht als „zzgl. 0,25 € Pfand“ auf dem Regaletikett. Der Grundpreis wird ohne Pfand berechnet.
- **MHD direkt beim Anlegen:** Beim neuen Artikel lassen sich MHD, Menge und Charge der ersten Lieferung gleich miterfassen. Das nächste MHD steht auf der Artikelseite und in der Artikelliste.
- **Kalkulation wie im Gewerbe:**
  - Alle Einkaufspreise sind netto. EK netto + Marge (% auf den EK) = VK netto, + MwSt = VK brutto.
  - Beispiel: 1,00 € + 60 % = 1,60 € netto, + 7 % MwSt = 1,71 € brutto.
  - Der VK wird automatisch eingetragen und kann danach beliebig gerundet werden. Die tatsächliche Marge nach dem Runden wird angezeigt.
- **Automatische Produktbilder:**
  - Zuerst wird per EAN gesucht: in Open Food/Beauty/Products Facts und UPCitemdb sowie (mit `SERPER_API_KEY`) in der Google-Bildersuche.
  - Alle Treffer werden nach Passgenauigkeit sortiert (EAN, Marke, Name, Menge, Bildgröße).
  - Die Google-Suche wird höchstens **2× pro Artikel** genutzt, und nur, wenn die kostenlosen Datenbanken nichts Passendes liefern.
  - Sobald Name, Marke und Menge eingetragen sind, wird erneut gesucht. Ein automatisch gewähltes Bild wird dann durch den passenderen Treffer ersetzt. Selbst gewählte Bilder bleiben unangetastet.
  - Bilder werden im Browser aufbereitet: einfarbiger Hintergrund wird entfernt (transparent), das Produkt zugeschnitten und quadratisch in 400–1000 px als WebP gespeichert.
  - Weitere Vorschläge sind anklickbar. Eigene Fotos werden genauso aufbereitet.
- **Grundpreis** nach Preisangabenverordnung, automatisch je 1 kg / 1 l (z. B. 500 ml für 1,00 € ergibt 1 l = 2,00 €).
- **Chargen mit MHD:**
  - Pro Wareneingang Menge, MHD, Los-Nr., Lieferant und EK.
  - **Warnungen** für abgelaufene und bald ablaufende Ware auf der Übersicht und unter „MHD & Chargen“.
- **Etiketten in zwei Formaten:** Regaletikett und Klebeetikett, jeweils mit eigenem Druckermodell (GK420d / GK420t), eigener Größe (Auswahl gängiger Größen oder frei), Etikettenart, Dunkelheit und Versatz.
  - Das Layout wird für jede Größe berechnet. Der Barcode wird nur gedruckt, wenn er lesbar draufpasst (0,25 mm Modulbreite). Grundpreis und Pfand werden nie abgeschnitten.
  - Pro PC lässt sich festlegen, welcher Drucker welches Format druckt (z. B. GK420d für Klebeetiketten).
  - Beim Drucken wählt man das Format. Die Auswahl wird pro PC gemerkt.
- **Etiketten-Editor** (Einstellungen → „Layout bearbeiten“): Jedes Format lässt sich frei gestalten.
  - Elemente mit der Maus verschieben, über die Ecke vergrößern/verkleinern, Pfeiltasten zum Feinjustieren, Rückgängig.
  - Hinzufügbar sind eigene Texte, Linien und Rahmen sowie Felder wie Preis, Grundpreis, Pfand, Barcode, Datum, Art.-Nr. und EAN.
  - Gespeicherte Layouts gelten für alle Etiketten dieses Formats. „Automatisches Layout“ stellt den Standard wieder her.
- **Excel-Export** (Einstellungen): kompletter Datenbestand als .xlsx mit den Blättern Artikel (inkl. Kalkulation, Bestand, nächstes MHD), Chargen/MHD, Warengruppen, Marken und Lieferanten.
- **Regaletiketten:**
  - Einzeln oder gesammelt drucken.
  - Die Liste „Etiketten offen“ zeigt automatisch alle Artikel, deren Preis oder Daten sich seit dem letzten Druck geändert haben.
- Stammdaten für **Marken, Warengruppen, Lieferanten** (mit Kontakt, Kundennummer, Notizen).
- **Testkasse** (siehe unten): Kasse im Browser und als Windows-Programm, nur für private Tests.

## Technik

Next.js 15 (React 19) · TypeScript · Tailwind CSS · PostgreSQL (Drizzle ORM). Das läuft auf **Vercel** mit **Neon Postgres**. Produktbilder werden verkleinert direkt in der Datenbank gespeichert, du brauchst also keinen zusätzlichen Speicherdienst.

---

## 🚀 Auf Vercel veröffentlichen (Schritt für Schritt)

1. **Vercel-Konto** anlegen unter https://vercel.com (mit dem GitHub-Konto anmelden).
2. **Add New… → Project** wählen und dieses GitHub-Repository `artikeldatenbank` importieren. Noch **nicht** auf Deploy klicken, falls der Knopf schon erscheint (falls doch: kein Problem, der erste Build schlägt nur fehl).
3. **Datenbank anlegen:**
   - Im Projekt auf **Storage → Create Database → Neon (Postgres)** gehen, den kostenlosen Tarif und die Region **Frankfurt (eu-central-1)** wählen.
   - Dann mit dem Projekt verbinden und dabei **Production und Preview** anhaken. Vercel setzt `DATABASE_URL` automatisch.
4. **Settings → Environment Variables** öffnen und hinzufügen:
   - `SETUP_SECRET` mit einem langen, zufälligen Code (z. B. aus einem Passwort-Generator). Den brauchst du gleich einmal.
   - Für die Windows-Testkasse: `KASSE_API_KEY` mit mindestens 24 zufälligen Zeichen (siehe „Testkasse“).
   - Empfohlen: `SERPER_API_KEY` für die **Google-Bildersuche** (Konto auf https://serper.dev, 2.500 Suchen gratis, keine Kreditkarte). Ohne diesen Schlüssel findet die Bildsuche nur Produkte aus den freien Produktdatenbanken.
     Alternativ geht auch `BRAVE_SEARCH_API_KEY` (Brave Search API).
5. **Deployments → ⋯ → Redeploy** ausführen. Wichtig: Neue Umgebungsvariablen gelten erst nach einem neuen Deployment. Beim Build werden die Datenbanktabellen automatisch angelegt.
6. Die Seite öffnen (`https://dein-projekt.vercel.app`). Du landest auf **Ersteinrichtung**: Dort den `SETUP_SECRET` eingeben und dein Admin-Konto anlegen.
   Danach ist die Einrichtungsseite gesperrt, solange es Benutzer gibt.
7. Unter **Benutzer** die Mitarbeiter anlegen (max. 5 insgesamt).
8. Optional: Unter **Settings → Domains** deine eigene Domain verbinden.

> Zeigt die Seite „Datenbank nicht verbunden“, fehlt `DATABASE_URL` für diese Umgebung. Deployments von anderen Branches als `main` sind bei Vercel „Preview“-Deployments und brauchen die Variable ebenfalls.

> HTTPS ist bei Vercel automatisch aktiv. Das ist auch nötig, damit die **Handy-Kamera** zum Scannen funktioniert.

## 🖨️ Zebra GK420 einrichten (einmal pro Kassen-/Büro-PC)

1. Zebra-Treiber **ZDesigner** installieren und den GK420 per USB anschließen.
2. **Zebra Browser Print** installieren (kostenlos, auf zebra.com nach „Browser Print“ suchen) und starten.
3. Im Browser-Print-Programm den GK420 als **Standarddrucker** wählen.
4. In der Artikeldatenbank unter **Einstellungen → Testetikett** drucken. Beim ersten Mal fragt Browser Print bzw. der Browser, ob die Seite drucken darf: **Erlauben**.
5. Etiketten **kalibrieren**: Drucker an, Feed-Taste gedrückt halten, bis die LED zweimal blinkt, dann loslassen.
6. Wenn der Druck verschoben ist: In den Einstellungen den **Versatz X/Y** anpassen (8 Punkte = 1 mm).

Ohne Browser Print funktioniert **„Über Browser drucken“** über den normalen Windows-Druckdialog (Papier 80 × 34 mm, Ränder „Keine“).
Das Etikett wird in **ZPL** erzeugt (203 dpi, 640 × 272 Punkte) und kann auch als `.zpl`-Datei heruntergeladen werden.

## 📱 Scannen

- **Handscanner (USB/Bluetooth):** Der Cursor steht im Scanfeld, einfach scannen. Der Scanner sendet automatisch „Enter“.
- **Handy/Tablet:** Die Seite im Browser öffnen, „📷 Kamera“ antippen und den Barcode in den Rahmen halten.
  Tipp: Über „Zum Startbildschirm hinzufügen“ fühlt sich die Seite wie eine App an.

---

## 🧾 Testkasse

> **TESTKASSE – kein gültiger Beleg.** Die Kasse ist nur für private Tests unter Freunden gedacht. Sie hat keine TSE, keine Finanzamt-Anbindung und darf nicht für echte Verkäufe genutzt werden. Der Hinweis steht auf dem Kassenbildschirm, auf jedem Bon und auf jedem Z-Bericht.
> Lagerbestand und MHD-Chargen werden durch die Testkasse **nicht** verändert.

### Kasse im Browser (Menü „Kasse“)

- **Kasse** (`/kasse`, alle angemeldeten Benutzer):
  - Artikel per EAN scannen (Handscanner mit Enter oder Handykamera) oder per Name suchen.
  - Warenkorb mit Menge +/−, Position entfernen. Das Pfand wird je Stück automatisch dazugerechnet und mit dem MwSt-Satz des Artikels versteuert.
  - Bezahlen **bar** (Eingabe „gegeben“, Schnellbuttons Passend/5/10/20/50 €, Rückgeld) oder **Karte** (nur als Zahlart, kein Terminal).
  - Danach erscheint der Bon (80 mm) zum Drucken über den Browser. „Neuer Verkauf“ oder einfach weiterscannen. Das Scanfeld hat danach wieder den Fokus.
  - Preise, Pfand und MwSt werden beim Abschluss auf dem Server aus der Datenbank gelesen, nicht vom Gerät übernommen.
- **Verkäufe** (`/kasse/verkaeufe`): alle Bons mit Nr., Zeit, Kassierer, Summe, Zahlart und Z-Status. Bon ansehen/drucken, einzelnen Verkauf löschen. Administratoren können **alle Testverkäufe löschen** (optional mit allen Z-Berichten); Bon- und Z-Nummern beginnen danach wieder bei 1.
- **Z-Bericht** (`/kasse/z-bericht`): X-Vorschau des offenen Zeitraums, dann „Z-Bericht erstellen“. Der Bericht schließt alle offenen Verkäufe ab und speichert eine Momentaufnahme: Zeitraum, Bon-Anzahl (erste/letzte Nr.), Artikelanzahl, Umsatz, je MwSt-Satz Netto/MwSt/Brutto, Pfand, Bar/Karte, Umsatz je Kassierer und Top-10-Artikel. Alte Z-Berichte lassen sich ansehen und drucken; löschen dürfen nur Administratoren (die Verkäufe werden dann wieder offen).

**Bondrucker:** Auf der Website-Testkasse im Druckdialog den 80-mm-Bondrucker wählen, Ränder „Keine“, Skalierung 100 %. Die Windows-Kasse druckt direkt (siehe unten).

### Windows-Programm (`kasse-app/`)

Die Kasse gibt es auch als eigenes Windows-Programm. Es arbeitet mit einer eigenen SQLite-Datenbank auf dem PC und läuft deshalb auch ohne Internet.

> **Noch ohne TSE:** Ab Version 0.4 zeigt das Windows-Programm keinen Testkassen-Hinweis mehr auf Bon, Z-Bericht und Bildschirm. Eine TSE ist aber noch nicht angebunden. Bis dahin sind die Bons keine gültigen Kassenbelege und das Programm darf nicht für echte Verkäufe genutzt werden. Die Kasse auf der Website bleibt als Testkasse gekennzeichnet.

- **Anmeldung mit PIN:** Jeder Kassierer meldet sich mit Namen und PIN an. Rollen *Administrator* und *Kassierer*, Rechte für Kassierer einstellbar (Rabatte, Höchstrabatt, Preis ändern, Storno, Retoure, Kassenbuch, Z-Bericht, Statistik …). Sperren per Knopf oder F12, automatische Sperre nach einstellbarer Zeit. Beim ersten Start ist die PIN **0000** – bitte unter *Einstellungen → Mein Konto* ändern.
- **Vollbild:** Das Programm startet im Vollbild. F11 schaltet um, „Beenden“ in der Seitenleiste schließt das Programm.
- **Modernes Design** mit Seitenleiste (Start, Bons, Berichte, Kassenbuch, Statistik, Artikel, Server, Einstellungen), Hell- und Dunkelmodus und wählbarer Schriftgröße.
- **Start:** Logo, Kacheln *Kasse*, *Server*, *Datenbank* und die Tageszahlen (Umsatz, Bons, Ø Bon, Kassenbestand). Die Kasse wird nur hier über die Kachel gestartet.
- **Im Verkaufsbildschirm** gibt es keine Seitenleiste. Unten links führt **Home** zur Startseite – erst nach Eingabe der PIN („Zurück zur Kasse“ geht ohne PIN).
- **Kasse:**
  - Links Funktionstasten und Schnelltasten (frei einstellbar, mit Gruppen-Reitern, Farben und drei Größen).
  - **Suchen (Lupe, F2):** öffnet ein großes Fenster mit Bildschirmtastatur (Buchstaben und Zahlen). Ohne Suchbegriff zeigt es **alle Artikel alphabetisch** (erst Zahlen, dann A–Z, mit Buchstaben-Überschriften); beim Tippen wird die Liste eingegrenzt. Die Artikel erscheinen mit **Artikelfoto** von der Website; ein Tipp legt den Artikel in den Warenkorb. Fotos gibt es nur in der Suche, nicht auf den Schnelltasten.
  - Rechts der Warenkorb, die Summe und der Nummernblock mit BAR und KARTE; unten eine Leiste mit Kassierer, Verbindungsanzeige, Uhrzeit und Datum.
  - **Bon löschen:** blaugrüner Knopf mit Listen-Symbol unten links in der Fußleiste (ohne Text). Er leert den aktuellen Bon nach einer Sicherheitsabfrage („Aktuellen Bon löschen?“).
  - **Online/Offline:** Oben rechts (und unten in der Kassen-Leiste) zeigt ein grüner Punkt **„Online“**, wenn die Verbindung zum Server steht, ein roter Punkt **„Offline“**, wenn nicht. Ein Klick darauf synchronisiert die Artikel sofort von Hand.
  - Funktionen: Rabatt auf eine Position oder den ganzen Bon (Prozent oder Betrag), Preis ändern, freier Artikel mit MwSt-Wahl, Leergut-Rücknahme, Bon parken (ein Klick, ohne Notiz), letzten Bon nachdrucken.
  - **Geparkte Bons:** Fenster mit allen geparkten Bons; ein Klick zeigt rechts Betrag und Artikel mit den Knöpfen *Abkassieren*, *Bearbeiten* (weiter scannen) und *Löschen*.
  - Bezahlen bar (mit Schnellbeträgen und Rückgeld), mit Karte oder gemischt (Teil Karte, Rest bar). Negative Summen (z. B. Leergut) werden ausgezahlt.
  - **Beträge wie an der Kasse:** Ziffern laufen in die Cent-Stellen, `1010` ergibt **10,10 €**, `500` ergibt 5,00 €. Das gilt für alle Betragsfelder (gegeben, Kartenbetrag, freier Artikel, Preis, Leergut, Rabatt in €, Kassenbuch, Zählen).
  - **Nach dem Abschluss** (bar oder Karte) wird der Bon ohne Vorschau sofort auf dem Bondrucker gedruckt und die **Kassenschublade** geht auf. Auf dem Bildschirm steht groß das Rückgeld. Optional geht die Kasse nach einstellbarer Zeit (2–60 s) automatisch zurück zum Verkauf.
  - Tastenkürzel F2–F9 und F12 (Übersicht unter *Einstellungen → Tastenkürzel*).
- **Augenbrauen-Kasse (eigene Kasse für Beauty-Services):** Unten links in der Fußleiste zwischen **Verkauf** und **Augenbrauen** wechseln. In der Augenbrauen-Kasse wird nichts gescannt; es gibt **einen Button „Augenbrauen“** mit frei eingegebenem Preis, immer **19 % MwSt**: Preis über den Nummernblock eintippen (`700` = 7,00 €, `500` = 5,00 €) und auf **Augenbrauen** tippen. Jede Buchung wird eine eigene Zeile auf dem Bon. Bezahlt wird wie gewohnt bar, mit Karte oder gemischt. Es kommt ein **kompakter Service-Bon** mit dem Namen der Kasse und dem Hinweis „Bitte diesen Bon beim Personal einlösen.“ (Layout unter *Einstellungen → Augenbrauen-Bon*).
  - **Gemeinsamer Nummernkreis:** Verkauf und Augenbrauen zählen ihre Bons zusammen lückenlos weiter (1, 2, 3, …). In der Bonhistorie werden die Augenbrauen-Bons getrennt angezeigt (Reiter *Verkauf*, *Augenbrauen*, *Alle Kassen*). Wird ein Bon gelöscht (nur Testdaten), rücken alle folgenden Bons beider Bereiche nach.
  - **Bargeld:** Beide Bereiche nutzen dieselbe Schublade; Kassenbuch, Kassensturz und Soll-Bestand gelten für beide zusammen.
- **Bonhistorie:** Zeigt ohne gewähltes Datum nur die Bons seit dem letzten Z-Bericht; ältere Bons erscheinen, wenn bei „Von“/„Bis“ ein Tag gewählt wird (oder „Heute“). Ein Klick auf einen Bon zeigt seine **Positionen** (lückenlos nummeriert). Löschen ist versteckt: Auf der **Startseite ganz unten links** (erst nach dem Herunterscrollen sichtbar) liegt ein kleines graues Feder-Symbol ohne Text. Nach Eingabe des Zugangspassworts ist der **Löschmodus** an (das Symbol wird etwas dunkler), ein weiterer Klick schaltet ihn aus; beim Sperren geht er von selbst aus. Nur im Löschmodus lassen sich einzelne Positionen ohne Rückfrage löschen: Die übrigen rücken auf, Summe, Zahlung und betroffene Z-Berichte werden neu berechnet; wird die letzte Position gelöscht, verschwindet der ganze Bon. Auch ein ganzer Bon wird ohne Rückfrage gelöscht, die folgenden Bons rücken nach, damit die Nummern lückenlos bleiben (nur für Testdaten – echte Verkäufe stornieren). Filter nach Kasse, Zeitraum, Kassierer, Zahlart, Art und Status, Suche nach Bon-Nr., EAN oder Artikel, Detailansicht mit Druck, **Storno** (ganzer Bon) und **Retoure** (einzelne Mengen), Export als CSV.
- **Berichte:** Ein gemeinsamer Z-Bericht für den ganzen Standort (Verkauf und Augenbrauen zusammen, mit „Umsatz je Kasse“). X-Bericht, Kassensturz mit Zählprotokoll (Scheine und Münzen), Z-Bericht mit Kassenbestand (Soll, gezählt, Differenz), Stornos und Rabatten, Liste aller Z-Berichte, CSV-Export. Nach dem Z-Bericht (und ggf. der Frage nach dem Anfangsbestand) wird die Kasse **sofort gesperrt**; weiter geht es nur mit PIN. Am Sperrbildschirm gibt es **„PC neu starten“** und **„PC herunterfahren“** (mit Rückfrage). Top-Artikel, Umsatz je Kassierer und der Ersteller stehen nicht auf dem Z-Bericht (die Auswertung je Artikel und Kassierer gibt es unter *Statistik*).
- **Kassenbuch:** Anfangsbestand, Einlagen und Entnahmen mit Grund, Soll-Bestand und Zwischenzählung.
- **Statistik:** Umsatz, Bons, Ø Bon, Artikel, Stornos; Umsatz je Stunde bzw. Tag als Diagramm oder Tabelle; Top-10-Artikel, Zahlarten, Kassierer, MwSt; Zeiträume von heute bis eigener Zeitraum.
- **Artikel:** alle synchronisierten Artikel mit Suche, Filtern, Sortierung und Stern für Schnelltasten.
- **Einstellungen:** Mein Konto, Darstellung, Tastenkürzel, Geschäft (Name, Straße, PLZ/Ort, Telefon, E-Mail, Steuernummer, USt-IdNr. – stehen automatisch oben auf jedem Bon, mit Vorschau), Kasse & Zahlung, Schnelltasten, Bon & Druck (Bondrucker direkt oder Druckdialog, Drucker, Papierbreite, Abschneiden, Testdruck, automatisch/nachfragen/nie, Kopien, Kassenschublade, automatisch zurück zum Verkauf), Bon-Layout, Augenbrauen-Bon, Z-Bericht-Layout, Benutzer & Rechte, Server, Daten & Sicherung (Datensicherung erstellen/einspielen, CSV-Export, Testdaten löschen), Über.
- **Bon-Layout und Z-Bericht-Layout:** Bausteine von oben nach unten (z. B. Ladenname, Firmendaten, Freitext, Artikel, Summe, Zahlung, MwSt-Tabelle, Kassenbestand, Trennlinien) verschieben, bearbeiten, löschen und hinzufügen, mit Live-Vorschau.
- Die Artikel (EAN, Name, Marke, VK brutto, MwSt, Pfand, Foto) werden von der Website geholt: beim Start, alle 5 Minuten und per „Jetzt synchronisieren“. Ohne Internet wird mit dem letzten Stand weitergearbeitet.
- Verkäufe und Z-Berichte bleiben auf dem PC. Das Programm schreibt nichts in die Artikeldatenbank zurück.
- **Bondrucker:** Bons und Z-Berichte gehen ohne Dialog direkt an den Bondrucker (ESC/POS: Epson TM, Bixolon, Star im ESC/POS-Modus und die meisten 58/80-mm-Drucker). Die Kassenschublade hängt am Drucker und wird über ihn geöffnet. Wahlweise geht der Druck weiter über den Windows-Druckdialog.

**Bondrucker und Schublade einrichten:**

1. Den Bondrucker mit dem Windows-Treiber des Herstellers installieren (er muss unter *Windows-Einstellungen → Drucker* erscheinen). Die Schublade per Kabel am Drucker anschließen.
2. In der Kasse unter **Einstellungen → Bon & Druck** die Druckart **„Bondrucker direkt“** und den Drucker wählen (ohne Auswahl wird der Windows-Standarddrucker genommen).
3. Papierbreite wählen (80 mm oder 58 mm) und **Testdruck** sowie **Schublade testen** drücken. Erscheint statt „€“ ein falsches Zeichen, den Zeichensatz PC437 wählen.
4. Unter *Nach dem Verkauf* festlegen: Bon automatisch drucken, Schublade bei jedem Verkauf oder nur bei Barzahlung, automatisch zurück zum Verkauf nach … Sekunden.

**Installer herunterladen (ohne GitHub-Anmeldung):**

- Neueste Version, der Link bleibt immer gleich: **https://github.com/Sat640/artikeldatenbank/releases/latest/download/Testkasse-Setup.exe**
- Alle Versionen: **https://github.com/Sat640/artikeldatenbank/releases**

Die Datei herunterladen und starten. Erscheint im Browser eine Warnung zum Download, „Beibehalten“ wählen.

**Installation (eigener Installer mit Passwort):**

1. *Kasse installieren* – schlichtes Seitenbild mit Logo.
2. *Passwort:* Ohne das **Zugangspasswort** geht es nicht weiter. Im Code steht nur ein Prüfwert (SHA-256, 20 000-mal wiederholt, siehe `kasse-app/src/lib/zugang.ts`), nie das Passwort selbst. Geprüft wird über Windows PowerShell.
3. Speicherort, Installation, *Fertig* mit „Kasse starten“.

Nach der Installation startet die Kasse **bei jedem Einschalten des PCs automatisch** (Eintrag „Testkasse“ unter `HKCU\…\Run`) und läuft mit **hoher Priorität**. Ausschalten unter *Einstellungen → Kasse & Zahlung → Mit Windows starten*; ein Update schaltet ihn dann nicht wieder ein.

Wurde die Kasse ohne Passwortseite installiert (z. B. über ein Update von 0.11 oder älter), fragt sie **beim ersten Start einmal** nach dem Zugangspasswort. Die Freischaltung gilt danach dauerhaft für dieses Windows-Benutzerkonto (Datei `freischaltung` im Datenordner).

**Automatische Sicherung nach jedem Z-Bericht:** Im Programmordner der Kasse (bei der normalen Installation `%LOCALAPPDATA%\Testkasse\Datensicherung`) legt die Kasse nach jedem Z-Bericht ab:

- `Datenbank\Kasse_Z-0007_<Datum>.sqlite` – komplette Datenbank (alle Verkäufe, Z-Berichte, Kassenbuch, Benutzer, Artikel, Einstellungen)
- `Datenbank\Kasse_Z-0007_<Datum>.json` – dieselben Daten zum Einspielen unter *Einstellungen → Daten & Sicherung → Sicherung einspielen*
- `Z-Berichte\Z-Bericht-0007_<Datum>.html` – jeder Z-Bericht zum Ansehen und Drucken
- `Z-Berichte.csv` und `Bons.csv` – Übersicht aller Z-Berichte und aller Bons (mit Artikeln)

Der Ordner bleibt bei Updates und beim Deinstallieren erhalten. Den Pfad und „Jetzt sichern“ gibt es unter *Einstellungen → Daten & Sicherung*. Gegen einen PC-Defekt hilft nur eine Kopie woanders: den Ordner ab und zu auf einen USB-Stick kopieren.

Die Installer-Vorlage liegt in `kasse-app/src-tauri/nsis/installer.nsi` (Tauri-Vorlage aus tauri-cli 2.13.0 mit markierten Ergänzungen „KASSE:“) zusammen mit Seitenbild und Kopfbild. Wird Tauri aktualisiert, die Vorlage mit der neuen Tauri-Version abgleichen.

Jede neue Versionsnummer wird beim Bauen automatisch als Release `kasse-v…` veröffentlicht. Die Installer der einzelnen Läufe gibt es außerdem für angemeldete Nutzer unter **Actions → „Testkasse Windows-Installer“ → Lauf öffnen → Artifacts**.

Der Installer wird bei jeder Änderung an `kasse-app/` neu gebaut. Über **Actions → Testkasse Windows-Installer → Run workflow** lässt er sich auch von Hand bauen. Wird ein Tag `kasse-v…` (z. B. `kasse-v0.1.0`) gepusht, erscheint der Installer zusätzlich unter **Releases**.

**Updates (ab Version 0.10.0 automatisch):**

1. Beim Start fragt die Kasse bei GitHub nach der neuesten Version (Release `kasse-v…`). Ist sie neuer, erscheint **„Update erforderlich“**.
2. **„Herunterladen und installieren“** lädt `Testkasse-Setup.exe` aus dem neuesten Release, prüft die Prüfsumme (SHA-256) und startet den Installer im Update-Modus. Die Kasse schließt sich, aktualisiert sich und startet von selbst neu.
3. **Alle Daten bleiben erhalten** (Verkäufe, Z-Berichte, Kassenbuch, Benutzer und PINs, Schnelltasten, Layouts und alle Einstellungen). Vorher legt die Kasse automatisch eine Datensicherung im Datenordner unter `Sicherungen` ab.
4. Ohne Internet erscheint kein Hinweis. Schlägt der Download fehl, kann man es erneut versuchen oder vorerst mit der alten Version weiterarbeiten.
5. Von Hand: *Einstellungen → Über → Nach Updates suchen*.
6. **Während die Kasse läuft**, schaut sie alle 30 Minuten nach. Gibt es eine neue Version, erscheint oben rechts (und auf dem Sperrbildschirm) der Knopf **„Kasse neu starten · Update …“**. Ein Klick lädt das Update, die Kasse startet neu – am besten zwischen zwei Kunden.

Neue Version veröffentlichen: Versionsnummer in `kasse-app/package.json`, `kasse-app/package-lock.json`, `kasse-app/src-tauri/tauri.conf.json` und `kasse-app/src-tauri/Cargo.toml` erhöhen und pushen. Der Workflow baut den Installer und veröffentlicht das Release; alle Kassen bieten das Update beim nächsten Start an.

**Einmalig von Version 0.9.0 oder älter:** Diese Versionen können sich noch nicht selbst aktualisieren. Die Kasse schließen, die neueste Version über den Link oben herunterladen (**Testkasse-Setup.exe**) und starten; der Installer ersetzt die alte Version, alle Daten bleiben erhalten. Nur beim **Deinstallieren** fragt Windows, ob auch die App-Daten gelöscht werden sollen – dort den Haken **nicht** setzen. Die installierte Version steht unten auf dem Anmeldebildschirm („Kassensystem · Version …“).

**Windows-Warnung beim ersten Start:** Das Programm ist nicht signiert, deshalb zeigt Windows „Der Computer wurde durch Windows geschützt“ (SmartScreen).

1. Auf **„Weitere Informationen“** klicken.
2. Dann auf **„Trotzdem ausführen“** klicken.

Erscheint beim Download im Browser eine Warnung, dort „Beibehalten“ wählen. Die Warnung kommt nur beim ersten Start.

**Einrichten:**

1. Bei Vercel die Umgebungsvariable `KASSE_API_KEY` setzen (mind. 24 zufällige Zeichen) und neu deployen.
2. In der Testkasse auf **Server** klicken und die Website-Adresse (z. B. `https://dein-projekt.vercel.app`) sowie denselben Schlüssel eintragen. Dann **„Speichern und synchronisieren“** klicken.
3. Mit PIN **0000** anmelden, unter **Einstellungen → Mein Konto** die PIN ändern und unter **Einstellungen → Benutzer & Rechte** die Kassierer mit eigener PIN anlegen.
4. Unter **Einstellungen → Schnelltasten** (oder in der **Datenbank** mit dem Stern) die Artikel-Buttons für die Kasse festlegen.

Die Schnittstelle `GET /api/kasse/sync` braucht den Header `Authorization: Bearer <KASSE_API_KEY>` und liefert nur aktive Artikel mit Preis.

---

## Lokal entwickeln

```bash
npm install
cp .env.example .env.local   # DATABASE_URL auf eine lokale PostgreSQL-DB setzen
npm run db:migrate
npm run dev                  # http://localhost:3000
```

Weitere Befehle:

```bash
npm test             # Tests für Kalkulation, Grundpreis, ZPL und Testkasse
npm run typecheck
npm run lint
npm run db:generate  # nach Änderungen an src/db/schema.ts neue Migration erzeugen
```

### Projektstruktur

| Pfad | Inhalt |
|---|---|
| `src/db/schema.ts` | Datenbanktabellen |
| `drizzle/` | SQL-Migrationen (werden beim Build automatisch eingespielt) |
| `src/lib/auth.ts` | Login, Sessions, Rollen, Brute-Force-Schutz |
| `src/lib/calc.ts` | Marge, MwSt, Grundpreis |
| `src/lib/productsources.ts` | Produktdatenbanken und Bildsuche |
| `src/lib/imageprep.ts` | Hintergrund entfernen, zuschneiden, quadratisch ausgeben |
| `src/lib/label.ts` | Etikettenformate und Layout für jede Größe (ZPL + HTML-Vorschau) |
| `src/lib/zebra.ts` | Druck über Zebra Browser Print |
| `src/app/(app)/` | Alle Seiten hinter dem Login |
| `src/app/api/lookup` | EAN-Abfrage (eigene DB → Open Food Facts → Open Beauty Facts) |
| `src/lib/kasse.ts` | Rechenlogik der Testkasse (Cent-Beträge, Pfand, MwSt, Rückgeld, Z-Bericht) – auch von `kasse-app/` genutzt |
| `src/lib/kassedruck.ts` | Bon und Z-Bericht als 80-mm-HTML – auch von `kasse-app/` genutzt |
| `src/app/(app)/kasse/` | Kasse, Verkäufe, Z-Bericht (Website) |
| `src/app/api/kasse/sync` | Artikel für die Windows-Kasse (Bearer-Schlüssel) |
| `kasse-app/` | Windows-Testkasse (Tauri, SQLite) |
