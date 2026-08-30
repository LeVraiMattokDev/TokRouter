-- Correctif critique : plus aucune inscription n'aboutissait.
--
-- `20260830_better_auth_issuer.sql` a ajouté `account.issuer` en NOT NULL sans
-- valeur par défaut, après avoir rempli les lignes existantes. Mais Better
-- Auth ne fournit pas ce champ à l'insertion : son adaptateur Drizzle émet
-- `DEFAULT` pour toute colonne qu'il ne connaît pas. Sans DEFAULT, la valeur
-- insérée est NULL et PostgreSQL rejette la ligne :
--
--   23502 : une valeur NULL viole la contrainte NOT NULL de la colonne
--           « issuer » dans la relation « account »
--
-- Résultat : `POST /api/auth/sign-up/email` répondait 500 à chaque tentative,
-- et le formulaire affichait « Utilisez au moins 8 caractères » — un message
-- de validation trompeur pour une panne serveur. Aucun compte ne pouvait plus
-- être créé.
--
-- Une valeur par défaut fixe ne convient pas : l'émetteur dépend du
-- fournisseur de la ligne. La colonne est donc GÉNÉRÉE à partir de
-- `provider_id`, ce qui reprend mot pour mot la règle de remplissage de la
-- migration précédente (`'local:' || provider_id`) et la rend impossible à
-- oublier. PostgreSQL accepte `INSERT ... VALUES (DEFAULT)` sur une colonne
-- générée, donc l'insertion de Better Auth passe telle quelle.
--
-- Une colonne ordinaire ne peut pas être convertie en colonne générée : il
-- faut la supprimer puis la recréer. C'est sans perte ici, sa valeur étant
-- entièrement dérivée de `provider_id`.

BEGIN;

DROP INDEX IF EXISTS "account_issuer_account_id_idx";

ALTER TABLE "account" DROP COLUMN IF EXISTS "issuer";

ALTER TABLE "account"
  ADD COLUMN "issuer" text
  GENERATED ALWAYS AS ('local:' || "provider_id") STORED NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS "account_issuer_account_id_idx"
  ON "account" ("issuer", "account_id");

COMMIT;
