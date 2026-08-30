-- Provider registry and enriched model catalog.
-- Idempotent so it can be applied safely before restarting the application.

CREATE TABLE IF NOT EXISTS providers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  base_url text NOT NULL,
  api_key_encrypted text NOT NULL,
  enabled boolean NOT NULL DEFAULT true,
  created_at timestamp NOT NULL DEFAULT now(),
  updated_at timestamp NOT NULL DEFAULT now()
);

ALTER TABLE models ADD COLUMN IF NOT EXISTS display_name text;
ALTER TABLE models ADD COLUMN IF NOT EXISTS api_alias text;
ALTER TABLE models ADD COLUMN IF NOT EXISTS category text;
ALTER TABLE models ADD COLUMN IF NOT EXISTS prompt_credit_price numeric(16, 8);
ALTER TABLE models ADD COLUMN IF NOT EXISTS completion_credit_price numeric(16, 8);
ALTER TABLE models ADD COLUMN IF NOT EXISTS chat_base_credits numeric(16, 8);
ALTER TABLE models ADD COLUMN IF NOT EXISTS supports_images boolean NOT NULL DEFAULT false;
ALTER TABLE models ADD COLUMN IF NOT EXISTS supports_tools boolean NOT NULL DEFAULT false;
ALTER TABLE models ADD COLUMN IF NOT EXISTS supports_reasoning boolean NOT NULL DEFAULT false;
ALTER TABLE models ADD COLUMN IF NOT EXISTS provider_id uuid;

CREATE UNIQUE INDEX IF NOT EXISTS models_api_alias_unique ON models(api_alias);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'models_provider_id_providers_id_fk'
  ) THEN
    ALTER TABLE models
      ADD CONSTRAINT models_provider_id_providers_id_fk
      FOREIGN KEY (provider_id)
      REFERENCES providers(id)
      ON DELETE SET NULL;
  END IF;
END
$$;
