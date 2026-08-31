-- Équipes : facturation au siège, cagnotte de crédits commune, rôles,
-- invitations par lien à usage unique et journal d'audit.
--
-- `npm run db:push` sait appliquer ces ajouts (tables neuves et colonnes
-- nullable ou avec défaut), mais ce fichier existe pour les déploiements qui
-- appliquent le SQL de manière contrôlée avant de relancer PM2.

BEGIN;

-- Un plan sert désormais soit un abonnement personnel, soit une offre
-- d'équipe. Pour `kind = 'team'`, price_cents et credits_per_month
-- s'entendent PAR SIÈGE.
ALTER TABLE "plans"
  ADD COLUMN IF NOT EXISTS "kind" text NOT NULL DEFAULT 'individual';

ALTER TABLE "plans"
  DROP CONSTRAINT IF EXISTS "plans_kind_check";
ALTER TABLE "plans"
  ADD CONSTRAINT "plans_kind_check" CHECK ("kind" IN ('individual', 'team'));

CREATE TABLE IF NOT EXISTS "teams" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "name" text NOT NULL,
  -- RESTRICT et non CASCADE : supprimer la personne qui possède une équipe
  -- effacerait silencieusement l'équipe, ses membres et sa cagnotte. Le
  -- transfert de propriété doit être un geste explicite.
  "owner_id" text NOT NULL REFERENCES "user"("id") ON DELETE RESTRICT,
  "plan_id" uuid REFERENCES "plans"("id"),
  "stripe_customer_id" text,
  "stripe_subscription_id" text UNIQUE,
  "status" text NOT NULL DEFAULT 'inactive',
  "current_period_end" timestamp,
  "cancel_at_period_end" boolean NOT NULL DEFAULT false,
  "seats" integer NOT NULL DEFAULT 1,
  "credit_balance" numeric(16, 8) NOT NULL DEFAULT 0,
  "created_at" timestamp NOT NULL DEFAULT now(),
  "updated_at" timestamp NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "teams_owner_idx" ON "teams"("owner_id");

CREATE TABLE IF NOT EXISTS "team_members" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "team_id" uuid NOT NULL REFERENCES "teams"("id") ON DELETE CASCADE,
  "user_id" text NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
  "role" text NOT NULL DEFAULT 'member',
  "monthly_cap_credits" numeric(16, 8),
  "created_at" timestamp NOT NULL DEFAULT now(),
  CONSTRAINT "team_members_role_check"
    CHECK ("role" IN ('owner', 'admin', 'member', 'viewer'))
);

CREATE UNIQUE INDEX IF NOT EXISTS "team_members_team_user_idx"
  ON "team_members"("team_id", "user_id");

-- Une personne n'appartient qu'à une seule équipe : sans cette contrainte,
-- « quelle cagnotte débiter ? » n'aurait pas de réponse déterministe.
CREATE UNIQUE INDEX IF NOT EXISTS "team_members_user_idx"
  ON "team_members"("user_id");

CREATE TABLE IF NOT EXISTS "team_invites" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "team_id" uuid NOT NULL REFERENCES "teams"("id") ON DELETE CASCADE,
  -- Jamais le code en clair : la base seule ne doit pas suffire à rejoindre
  -- une équipe, même discipline que les clés API.
  "code_hash" text NOT NULL UNIQUE,
  "code_prefix" text NOT NULL,
  "role" text NOT NULL DEFAULT 'member',
  "created_by" text REFERENCES "user"("id") ON DELETE SET NULL,
  "expires_at" timestamp NOT NULL,
  "used_at" timestamp,
  "used_by" text REFERENCES "user"("id") ON DELETE SET NULL,
  "revoked_at" timestamp,
  "created_at" timestamp NOT NULL DEFAULT now(),
  CONSTRAINT "team_invites_role_check"
    CHECK ("role" IN ('admin', 'member', 'viewer'))
);

CREATE INDEX IF NOT EXISTS "team_invites_team_idx"
  ON "team_invites"("team_id", "created_at");

CREATE TABLE IF NOT EXISTS "team_audit_logs" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "team_id" uuid NOT NULL REFERENCES "teams"("id") ON DELETE CASCADE,
  "actor_id" text REFERENCES "user"("id") ON DELETE SET NULL,
  "action" text NOT NULL,
  "target" text,
  "created_at" timestamp NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "team_audit_team_idx"
  ON "team_audit_logs"("team_id", "created_at");

-- Le ledger reste unique. Une écriture d'équipe garde son `user_id` : on sait
-- ainsi qui a consommé sur la cagnotte commune, ce qui rend le plafond
-- mensuel par membre calculable sans table d'usage parallèle.
ALTER TABLE "credit_transactions"
  ADD COLUMN IF NOT EXISTS "team_id" uuid REFERENCES "teams"("id") ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS "credit_tx_team_idx"
  ON "credit_transactions"("team_id", "created_at");
CREATE INDEX IF NOT EXISTS "credit_tx_team_member_idx"
  ON "credit_transactions"("team_id", "user_id", "created_at");

COMMIT;
