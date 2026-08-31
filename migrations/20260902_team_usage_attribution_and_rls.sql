-- Attribution de la consommation à l'équipe qui l'a payée, et cloisonnement
-- des lectures de statistiques par Row Level Security.
--
-- Deux choses distinctes, dans cet ordre :
--
--  1. `usage_records.team_id` — la correction du défaut. Le détail par modèle
--     était recoupé par « membres de l'équipe », ce qui comptait aussi la
--     consommation personnelle de ces mêmes personnes : une équipe voyait
--     l'activité de la plateforme, pas la sienne. L'appartenance ne dit pas
--     qui a payé ; seule une colonne sur la ligne d'usage le dit.
--
--  2. La RLS — le garde-fou. Elle ne corrige pas le défaut ci-dessus (les
--     lignes fautives appartenaient à des membres légitimes, une politique
--     les aurait laissées passer), mais elle garantit qu'aucune erreur de
--     requête future ne pourra montrer à une équipe les lignes d'une autre :
--     la base refuse, indépendamment du code applicatif.

BEGIN;

-- ---------------------------------------------------------------------------
-- 1. Attribution
-- ---------------------------------------------------------------------------

ALTER TABLE "usage_records"
  ADD COLUMN IF NOT EXISTS "team_id" uuid REFERENCES "teams"("id") ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS "usage_team_idx"
  ON "usage_records" ("team_id", "created_at");

-- Reprise de l'historique. On ne rattache que les lignes qui correspondent
-- **exactement** à un débit d'équipe : même personne, même modèle, même canal,
-- au même instant à deux secondes près. Le reste est laissé à NULL — mieux
-- vaut un historique incomplet qu'un historique inventé.
UPDATE "usage_records" u
   SET "team_id" = c."team_id"
  FROM "credit_transactions" c
 WHERE u."team_id" IS NULL
   AND c."team_id" IS NOT NULL
   AND c."type" = 'usage'
   AND c."user_id" = u."user_id"
   AND c."description" = u."source" || ':' || u."model_id"
   AND c."created_at" BETWEEN u."created_at" - interval '2 seconds'
                          AND u."created_at" + interval '2 seconds';

-- ---------------------------------------------------------------------------
-- 2. Cloisonnement des lectures de statistiques
-- ---------------------------------------------------------------------------
--
-- Un rôle dédié, en lecture seule, **sans** droit de contournement. Le rôle
-- applicatif habituel n'est pas touché : tout le code existant continue de
-- fonctionner à l'identique, et seule la lecture des statistiques d'équipe
-- passe par cette connexion restreinte. C'est ce qui rend le changement sûr —
-- activer la RLS sur le rôle principal ferait retourner zéro ligne à tous les
-- chemins qui ne posent pas de contexte (réglages personnels, limites de la
-- version gratuite, tableaux de bord d'administration, facturation).
--
-- Le mot de passe n'est pas fixé ici : voir la note en fin de fichier.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'tokrouter_rls') THEN
    CREATE ROLE tokrouter_rls LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
  ELSE
    ALTER ROLE tokrouter_rls NOSUPERUSER NOBYPASSRLS;
  END IF;
END
$$;

GRANT USAGE ON SCHEMA public TO tokrouter_rls;
GRANT SELECT ON "usage_records", "credit_transactions", "teams", "team_members", "user"
  TO tokrouter_rls;

-- `FORCE` : sans lui, le propriétaire des tables échapperait à ses propres
-- politiques, et la garantie ne vaudrait rien le jour où la connexion des
-- statistiques utiliserait le rôle principal.
ALTER TABLE "usage_records"        ENABLE ROW LEVEL SECURITY;
ALTER TABLE "usage_records"        FORCE  ROW LEVEL SECURITY;
ALTER TABLE "credit_transactions"  ENABLE ROW LEVEL SECURITY;
ALTER TABLE "credit_transactions"  FORCE  ROW LEVEL SECURITY;
ALTER TABLE "teams"                ENABLE ROW LEVEL SECURITY;
ALTER TABLE "teams"                FORCE  ROW LEVEL SECURITY;
ALTER TABLE "team_members"         ENABLE ROW LEVEL SECURITY;
ALTER TABLE "team_members"         FORCE  ROW LEVEL SECURITY;
ALTER TABLE "user"                 ENABLE ROW LEVEL SECURITY;
ALTER TABLE "user"                 FORCE  ROW LEVEL SECURITY;

-- Le rôle applicatif garde un accès complet : les politiques ci-dessous ne
-- visent que `tokrouter_rls`, mais `FORCE` s'applique à tout le monde, il faut
-- donc rendre explicite ce qui était implicite.
DO $$
DECLARE
  app_role text := current_user;
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['usage_records','credit_transactions','teams','team_members','user']
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON %I', t || '_app_full', t);
    EXECUTE format(
      'CREATE POLICY %I ON %I FOR ALL TO %I USING (true) WITH CHECK (true)',
      t || '_app_full', t, app_role);
  END LOOP;
END
$$;

-- Périmètre du rôle de lecture : l'équipe posée dans `app.team_id`. Sans
-- contexte, `current_setting(..., true)` vaut NULL et la comparaison est
-- fausse : aucune ligne. Le refus par défaut est voulu — une lecture qui
-- oublie de poser le contexte ne doit rien voir, pas tout voir.

DROP POLICY IF EXISTS usage_records_team_scope ON "usage_records";
CREATE POLICY usage_records_team_scope ON "usage_records"
  FOR SELECT TO tokrouter_rls
  USING ("team_id"::text = current_setting('app.team_id', true));

DROP POLICY IF EXISTS credit_transactions_team_scope ON "credit_transactions";
CREATE POLICY credit_transactions_team_scope ON "credit_transactions"
  FOR SELECT TO tokrouter_rls
  USING ("team_id"::text = current_setting('app.team_id', true));

DROP POLICY IF EXISTS teams_team_scope ON "teams";
CREATE POLICY teams_team_scope ON "teams"
  FOR SELECT TO tokrouter_rls
  USING ("id"::text = current_setting('app.team_id', true));

DROP POLICY IF EXISTS team_members_team_scope ON "team_members";
CREATE POLICY team_members_team_scope ON "team_members"
  FOR SELECT TO tokrouter_rls
  USING ("team_id"::text = current_setting('app.team_id', true));

-- Les statistiques nomment les gens : il faut donc lire `user`, mais seulement
-- celles et ceux qui appartiennent à l'équipe posée, ou qui figurent dans son
-- ledger (quelqu'un qui a quitté l'équipe garde sa dépense dans les comptes).
DROP POLICY IF EXISTS user_team_scope ON "user";
CREATE POLICY user_team_scope ON "user"
  FOR SELECT TO tokrouter_rls
  USING (
    EXISTS (
      SELECT 1 FROM "team_members" m
       WHERE m."user_id" = "user"."id"
         AND m."team_id"::text = current_setting('app.team_id', true)
    )
    OR EXISTS (
      SELECT 1 FROM "credit_transactions" c
       WHERE c."user_id" = "user"."id"
         AND c."team_id"::text = current_setting('app.team_id', true)
    )
  );

COMMIT;

-- ---------------------------------------------------------------------------
-- À faire une fois, à la main, hors migration
-- ---------------------------------------------------------------------------
--
--   ALTER ROLE tokrouter_rls PASSWORD '<un mot de passe fort>';
--
-- puis renseigner la variable d'environnement :
--
--   DATABASE_URL_RLS=postgresql://tokrouter_rls:<mot de passe>@<hôte>/<base>
--
-- Sans cette variable, la lecture des statistiques retombe sur la connexion
-- applicative habituelle : tout continue de fonctionner, mais la garantie
-- n'est pas active. L'écran Administration → Maintenance le dit explicitement,
-- plutôt que de laisser croire à une protection qui n'existe pas.
