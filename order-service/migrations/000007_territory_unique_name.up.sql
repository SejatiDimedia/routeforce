-- Add case-insensitive unique index on territory name
CREATE UNIQUE INDEX IF NOT EXISTS uq_territory_name_lower ON territory (LOWER(TRIM(name)));
