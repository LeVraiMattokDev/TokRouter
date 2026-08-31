-- Choix du fonds par membre : la cagnotte de l'équipe ou son solde personnel.
--
-- L'autre fonds reste un repli quand le premier ne peut pas payer : le choix
-- désigne qui paie d'habitude, il ne bloque jamais quelqu'un qui a de quoi
-- payer autrement.
--
-- `team` par défaut, ce qui préserve exactement le comportement existant pour
-- les équipes déjà ouvertes.

BEGIN;

ALTER TABLE "team_members"
  ADD COLUMN IF NOT EXISTS "spend_from" text NOT NULL DEFAULT 'team';

ALTER TABLE "team_members"
  DROP CONSTRAINT IF EXISTS "team_members_spend_from_check";
ALTER TABLE "team_members"
  ADD CONSTRAINT "team_members_spend_from_check"
  CHECK ("spend_from" IN ('team', 'personal'));

COMMIT;
