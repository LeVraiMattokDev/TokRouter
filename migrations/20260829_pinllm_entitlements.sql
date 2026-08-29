-- PinLLM signed-entitlement contract.
-- Compatible avec `npm run db:push`, mais conservé pour les déploiements qui
-- appliquent le SQL de manière contrôlée avant de relancer PM2.

ALTER TABLE models
  ADD COLUMN IF NOT EXISTS supports_reasoning boolean NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS pinllm_plan_entitlements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id uuid NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
  edition text NOT NULL,
  feature_codes text[] NOT NULL DEFAULT '{}',
  version integer NOT NULL,
  active boolean NOT NULL DEFAULT true,
  created_by text REFERENCES "user"(id) ON DELETE SET NULL,
  created_at timestamp NOT NULL DEFAULT now(),
  updated_at timestamp NOT NULL DEFAULT now(),
  CONSTRAINT pinllm_plan_entitlements_edition_check CHECK (edition IN ('free', 'pro', 'team')),
  CONSTRAINT pinllm_plan_entitlements_plan_version_unique UNIQUE (plan_id, version)
);

CREATE UNIQUE INDEX IF NOT EXISTS pinllm_plan_entitlements_one_active_idx
  ON pinllm_plan_entitlements(plan_id)
  WHERE active = true;

CREATE TABLE IF NOT EXISTS pinllm_entitlement_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_id text NOT NULL,
  key_id text NOT NULL,
  status text NOT NULL,
  edition text NOT NULL,
  mapping_version integer,
  issued_at timestamp NOT NULL,
  expires_at timestamp NOT NULL,
  created_at timestamp NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS pinllm_entitlement_audit_subject_idx
  ON pinllm_entitlement_audit_logs(subject_id, created_at);

CREATE INDEX IF NOT EXISTS pinllm_entitlement_audit_key_idx
  ON pinllm_entitlement_audit_logs(key_id, created_at);

