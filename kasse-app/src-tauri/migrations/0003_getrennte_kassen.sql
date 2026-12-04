-- Kasse 0.9: getrennte Kassen (Verkauf, Augenbrauen) mit eigenen Bon- und Z-Nummern.
-- id bleibt die interne Nummer; bon_no bzw. z_no ist die Nummer innerhalb der Kasse.
ALTER TABLE sales ADD COLUMN register TEXT NOT NULL DEFAULT 'verkauf';
ALTER TABLE sales ADD COLUMN bon_no INTEGER;
UPDATE sales SET bon_no = id;
CREATE UNIQUE INDEX IF NOT EXISTS sales_register_bon_idx ON sales (register, bon_no);

ALTER TABLE z_reports ADD COLUMN register TEXT NOT NULL DEFAULT 'verkauf';
ALTER TABLE z_reports ADD COLUMN z_no INTEGER;
UPDATE z_reports SET z_no = id;
CREATE UNIQUE INDEX IF NOT EXISTS z_reports_register_no_idx ON z_reports (register, z_no);
