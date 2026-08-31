-- Candidature pour ouvrir une équipe : une équipe ne se crée plus en libre
-- service, une entreprise postule et un administrateur décide.
--
-- Compatible `npm run db:push`, conservé pour les déploiements qui appliquent
-- le SQL de manière contrôlée.

BEGIN;

CREATE TABLE IF NOT EXISTS "team_applications" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "user_id" text NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
  "company_name" text NOT NULL,
  "company_size" text,
  "use_case" text NOT NULL,
  "status" text NOT NULL DEFAULT 'pending',
  "reviewed_by" text REFERENCES "user"("id") ON DELETE SET NULL,
  "reviewed_at" timestamp,
  "review_note" text,
  -- L'équipe ouverte à l'acceptation. SET NULL et non CASCADE : supprimer une
  -- équipe ne doit pas effacer la trace de la candidature qui l'a ouverte.
  "team_id" uuid REFERENCES "teams"("id") ON DELETE SET NULL,
  "created_at" timestamp NOT NULL DEFAULT now(),
  CONSTRAINT "team_applications_status_check"
    CHECK ("status" IN ('pending', 'approved', 'rejected'))
);

CREATE INDEX IF NOT EXISTS "team_applications_status_idx"
  ON "team_applications"("status", "created_at");

-- Une seule candidature en attente par personne : un formulaire renvoyé deux
-- fois remplirait sinon la file d'attente de doublons.
CREATE UNIQUE INDEX IF NOT EXISTS "team_applications_pending_user_idx"
  ON "team_applications"("user_id")
  WHERE "status" = 'pending';


-- Informations complémentaires demandées au candidat : le nombre de sièges
-- souhaité conditionne la facturation à l'ouverture, le site permet de
-- vérifier rapidement que l'entreprise existe.
ALTER TABLE "team_applications"
  ADD COLUMN IF NOT EXISTS "requested_seats" integer,
  ADD COLUMN IF NOT EXISTS "contact_name" text,
  ADD COLUMN IF NOT EXISTS "website" text;

COMMIT;
