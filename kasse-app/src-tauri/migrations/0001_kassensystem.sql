-- Kassensystem 0.5: Benutzer mit PIN, Kassenbuch, geparkte Bons, Rabatte, Storno/Retoure, gemischte Zahlung.
-- Läuft genau einmal (PRAGMA user_version), Fremdschlüssel sind dabei ausgeschaltet.

-- sales neu aufbauen (Zahlart "gemischt" erlauben, neue Spalten); Bon-Zähler merken
CREATE TEMP TABLE _bon_seq AS SELECT seq FROM sqlite_sequence WHERE name = 'sales';
CREATE TABLE sales_neu (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at TEXT NOT NULL,
  cashier TEXT NOT NULL,
  user_id INTEGER,
  payment TEXT NOT NULL CHECK (payment IN ('bar', 'karte', 'gemischt')),
  total INTEGER NOT NULL,
  card_amount INTEGER NOT NULL DEFAULT 0,
  given INTEGER,
  change INTEGER,
  discount INTEGER NOT NULL DEFAULT 0,
  kind TEXT NOT NULL DEFAULT 'verkauf' CHECK (kind IN ('verkauf', 'storno', 'retoure')),
  ref_sale_id INTEGER,
  cancelled_by INTEGER,
  note TEXT,
  z_report_id INTEGER REFERENCES z_reports (id) ON DELETE SET NULL
);
INSERT INTO sales_neu (id, created_at, cashier, payment, total, card_amount, given, change, z_report_id)
  SELECT id, created_at, cashier, payment, total, CASE WHEN payment = 'karte' THEN total ELSE 0 END, given, change, z_report_id FROM sales;
DROP TABLE sales;
ALTER TABLE sales_neu RENAME TO sales;
UPDATE sqlite_sequence SET seq = MAX(seq, COALESCE((SELECT seq FROM _bon_seq), 0)) WHERE name = 'sales';
DROP TABLE _bon_seq;
CREATE INDEX IF NOT EXISTS sales_z_idx ON sales (z_report_id);
CREATE INDEX IF NOT EXISTS sales_created_idx ON sales (created_at);

ALTER TABLE sale_items ADD COLUMN discount INTEGER NOT NULL DEFAULT 0;
ALTER TABLE sale_items ADD COLUMN discount_pct REAL;

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  pin_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'kassierer' CHECK (role IN ('admin', 'kassierer')),
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS cash_movements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at TEXT NOT NULL,
  cashier TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('anfang', 'einlage', 'entnahme')),
  amount INTEGER NOT NULL,
  note TEXT,
  z_report_id INTEGER REFERENCES z_reports (id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS cash_movements_z_idx ON cash_movements (z_report_id);

CREATE TABLE IF NOT EXISTS parked_sales (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at TEXT NOT NULL,
  cashier TEXT NOT NULL,
  note TEXT,
  data TEXT NOT NULL
);
