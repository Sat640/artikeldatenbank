-- Klebeetikett 5 mm (40 Punkte) tiefer drucken: vorhandenen Versatz Y um 40 erhöhen (max. 200)
UPDATE "settings"
SET "value" = (
  SELECT jsonb_agg(
    CASE WHEN f->>'id' = 'klebe'
      THEN jsonb_set(f, '{offsetY}', to_jsonb(LEAST(200, COALESCE((f->>'offsetY')::numeric, 0)::int + 40)))
      ELSE f
    END
  )::text
  FROM jsonb_array_elements("value"::jsonb) AS f
)
WHERE "key" = 'labelFormats' AND "value" LIKE '[%';
