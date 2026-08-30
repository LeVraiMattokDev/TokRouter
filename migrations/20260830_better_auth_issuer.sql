-- Better Auth 1.7 : l'identité d'un compte est rattachée à son émetteur.
--
-- La table `account` gagne une colonne `issuer` et un index unique
-- (issuer, account_id). Sans elle, toute inscription échoue en 500 :
-- « The field "issuer" does not exist in the "account" Drizzle schema ».
--
-- `npm run db:push` ne peut pas appliquer ce changement seul sur une base déjà
-- peuplée : ajouter une colonne NOT NULL sans valeur par défaut à une table
-- non vide est rejeté par PostgreSQL. Ce fichier ajoute donc la colonne en
-- nullable, remplit les lignes existantes, puis pose la contrainte.
--
-- À appliquer AVANT le déploiement de la version qui embarque Better Auth 1.7.

BEGIN;

ALTER TABLE "account" ADD COLUMN IF NOT EXISTS "issuer" text;

-- Émetteur synthétique des fournisseurs locaux : `local:<providerId>` encodé
-- en URL. Les comptes email/mot de passe utilisent `providerId = 'credential'`,
-- donc `local:credential`. Les fournisseurs OAuth, s'ils sont ajoutés plus
-- tard, utilisent `local:oauth:<providerId>` — aucun n'est configuré ici.
UPDATE "account"
SET "issuer" = 'local:' || "provider_id"
WHERE "issuer" IS NULL;

ALTER TABLE "account" ALTER COLUMN "issuer" SET NOT NULL;

-- Deux comptes ne peuvent pas partager la même identité chez un même émetteur.
CREATE UNIQUE INDEX IF NOT EXISTS "account_issuer_account_id_idx"
  ON "account" ("issuer", "account_id");

COMMIT;
