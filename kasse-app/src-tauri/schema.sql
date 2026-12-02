-- Lokale Datenbank der Testkasse (SQLite). Wird bei jedem Start ausgeführt, daher IF NOT EXISTS.
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

-- Kopie der Artikel aus der Artikeldatenbank (nur lesend synchronisiert)
CREATE TABLE IF NOT EXISTS articles (
  id INTEGER PRIMARY KEY,
  ean TEXT,
  name TEXT NOT NULL,
  brand TEXT,
  price INTEGER NOT NULL,          -- Cent, VK brutto
  deposit INTEGER NOT NULL DEFAULT 0, -- Cent, Pfand je Stück
  vat_rate INTEGER NOT NULL,
  active INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS articles_ean_idx ON articles (ean);

CREATE TABLE IF NOT EXISTS z_reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT, -- Z-Nr.
  created_at TEXT NOT NULL,
  created_by TEXT,
  period_from TEXT,
  period_to TEXT NOT NULL,
  summary TEXT NOT NULL                 -- Momentaufnahme als JSON
);

CREATE TABLE IF NOT EXISTS sales (
  id INTEGER PRIMARY KEY AUTOINCREMENT, -- Bon-Nr.
  created_at TEXT NOT NULL,
  cashier TEXT NOT NULL,
  payment TEXT NOT NULL CHECK (payment IN ('bar', 'karte')),
  total INTEGER NOT NULL,
  given INTEGER,
  change INTEGER,
  z_report_id INTEGER REFERENCES z_reports (id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS sales_z_idx ON sales (z_report_id);

CREATE TABLE IF NOT EXISTS sale_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sale_id INTEGER NOT NULL REFERENCES sales (id) ON DELETE CASCADE,
  article_id INTEGER,
  ean TEXT,
  name TEXT NOT NULL,
  quantity INTEGER NOT NULL,
  unit_price INTEGER NOT NULL,
  deposit INTEGER NOT NULL DEFAULT 0,
  vat_rate INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS sale_items_sale_idx ON sale_items (sale_id);
