-- Schéma introduit par la mise en production : anonymisation des comptes et
-- contenus éditoriaux gérés depuis l'administration.
--
-- Pourquoi un fichier SQL alors que `db:push` suffirait techniquement : sur la
-- base de production, `db:push` n'a pas été exécuté avant le déploiement du
-- code correspondant. Résultat observé — le serveur démarre normalement, puis
-- **chaque requête** échoue en 500 :
--
--     severity: 'ERROR', code: '42703', routine: 'errorMissingColumn'
--     ⨯ [Error [APIError]: Failed to get session] { code: 'FAILED_TO_GET_SESSION' }
--
-- `42703` est `undefined_column`. Better Auth sélectionne l'intégralité des
-- colonnes déclarées sur `user` à chaque `getSession()`, y compris
-- `anonymized_at` ; la colonne absente en base fait échouer la requête, et
-- comme la session est résolue sur toutes les pages, le site entier tombe.
-- Une colonne nullable manquante n'est donc pas une dégradation locale : elle
-- rend le site injoignable.
--
-- Ce fichier est intégralement idempotent (`IF NOT EXISTS` partout) : il peut
-- être rejoué sans risque, y compris sur une base déjà à jour par `db:push`.
--
-- À appliquer AVANT (ou immédiatement après) le déploiement, puis recharger le
-- processus : `psql "$DATABASE_URL" -f migrations/20260830_content_and_anonymization.sql`

BEGIN;

-- ---------------------------------------------------------------------------
-- Cycle de vie des comptes
-- ---------------------------------------------------------------------------

-- Échéance de rétention d'un compte supprimé : la suppression est réversible
-- pendant ce délai. Présente depuis une version antérieure sur la plupart des
-- bases ; reprise ici pour que ce fichier suffise seul.
ALTER TABLE "user" ADD COLUMN IF NOT EXISTS "deletion_scheduled_for" timestamp;

-- Date d'anonymisation effective. La ligne `user` n'est jamais supprimée :
-- `credit_transactions` la référence en `on delete cascade` et emporterait les
-- écritures comptables, qui se conservent bien plus longtemps que les données
-- personnelles. Après anonymisation la ligne ne porte plus ni identité, ni
-- adresse e-mail, ni IP.
ALTER TABLE "user" ADD COLUMN IF NOT EXISTS "anonymized_at" timestamp;

-- ---------------------------------------------------------------------------
-- Contenus éditoriaux publics gérés depuis l'administration
--
-- /changelog et le registre des sous-traitants de /providers étaient des
-- constantes TypeScript : publier une entrée demandait un commit et un
-- redéploiement. Sans ces tables, ces deux pages et leurs écrans
-- d'administration échouent en 500 (relation inexistante).
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS "changelog_entries" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  -- Date de publication au format ISO (YYYY-MM-DD), stockée en texte pour
  -- rester identique à ce qui est affiché et saisi en administration.
  "entry_date" text NOT NULL,
  -- feature | fix | breaking
  "type" text NOT NULL,
  "title_fr" text NOT NULL,
  "title_en" text NOT NULL,
  "description_fr" text NOT NULL,
  "description_en" text NOT NULL,
  -- Une entrée non publiée n'est visible qu'en administration : permet de
  -- préparer une annonce avant sa mise en ligne.
  "published" boolean NOT NULL DEFAULT true,
  "created_at" timestamp NOT NULL DEFAULT now(),
  "updated_at" timestamp NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "changelog_entries_date_idx"
  ON "changelog_entries" ("entry_date");

CREATE TABLE IF NOT EXISTS "subprocessors" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "name" text NOT NULL,
  -- payment | ai-inference | hosting | email
  "category" text NOT NULL,
  "role_fr" text NOT NULL,
  "role_en" text NOT NULL,
  "data_shared_fr" text NOT NULL,
  "data_shared_en" text NOT NULL,
  -- Vides tant que l'information contractuelle n'est pas confirmée : la page
  -- publique affiche alors « non communiqué » plutôt qu'une affirmation que
  -- rien ne soutient.
  "region" text NOT NULL DEFAULT '',
  "retention_policy" text NOT NULL DEFAULT '',
  "policy_url" text,
  "sort_order" integer NOT NULL DEFAULT 0,
  "created_at" timestamp NOT NULL DEFAULT now(),
  "updated_at" timestamp NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "subprocessors_sort_idx"
  ON "subprocessors" ("sort_order");

COMMIT;

-- Les deux tables sont créées vides. `npm run db:seed-content` les amorce à
-- partir de `INITIAL_CHANGELOG` et `INITIAL_SUBPROCESSORS` ; il ne fait rien
-- si elles contiennent déjà des lignes.
