-- Enforce one canonical variant per GTIN. PostgreSQL permits multiple NULL values
-- in a unique index, so variants without a GTIN remain valid.
-- Before applying this migration to an existing database, resolve duplicate
-- non-null GTIN values; the index creation intentionally fails if duplicates remain.

CREATE UNIQUE INDEX "ProductVariant_gtin_key"
ON "ProductVariant"("gtin");
