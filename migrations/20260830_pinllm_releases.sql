-- Versions publiées du client desktop PinLLM (auto-update).
-- Compatible avec `npm run db:push`, mais conservé pour les déploiements qui
-- appliquent le SQL de manière contrôlée avant de relancer PM2.

CREATE TABLE IF NOT EXISTS pinllm_releases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  platform text NOT NULL,
  version text NOT NULL,
  notes text NOT NULL DEFAULT '',
  file_name text NOT NULL,
  storage_key text NOT NULL,
  file_size integer NOT NULL,
  signature text NOT NULL,
  active boolean NOT NULL DEFAULT true,
  created_by text REFERENCES "user"(id) ON DELETE SET NULL,
  created_at timestamp NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS pinllm_releases_platform_idx
  ON pinllm_releases(platform, created_at);

CREATE UNIQUE INDEX IF NOT EXISTS pinllm_releases_platform_active_idx
  ON pinllm_releases(platform)
  WHERE active = true;
