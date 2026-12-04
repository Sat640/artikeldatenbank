-- 0.9: Kassenbereiche (Verkauf, Augenbrauen). Alle Bereiche teilen sich den lückenlosen Nummernkreis
-- (Bon-Nr. = id) und den Z-Bericht; der Bereich dient nur der getrennten Anzeige und dem Bon-Layout.
ALTER TABLE sales ADD COLUMN register TEXT NOT NULL DEFAULT 'verkauf';
CREATE INDEX IF NOT EXISTS sales_register_idx ON sales (register);
