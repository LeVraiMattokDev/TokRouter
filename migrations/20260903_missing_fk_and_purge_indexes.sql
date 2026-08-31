-- Index manquants relevés à l'audit. Le schéma versionné les porte désormais
-- (src/db/schema.ts) ; ce fichier existe pour les poser sur une base déjà en
-- service, ce que `drizzle-kit push` ne saurait pas faire sans verrouiller les
-- tables concernées.
--
-- `CONCURRENTLY` est indispensable ici : `usage_records` et
-- `credit_transactions` sont les deux tables qui grossissent en continu, et un
-- CREATE INDEX ordinaire y prend un verrou qui bloque toute écriture — donc
-- toute requête facturée — le temps de la construction.
--
-- À exécuter HORS transaction (psql -f, pas dans un BEGIN/COMMIT) :
-- `CREATE INDEX CONCURRENTLY` est refusé à l'intérieur d'un bloc transactionnel.
-- En cas d'échec, l'index reste en état « invalid » : le supprimer puis relancer.

-- Clé étrangère non indexée. Postgres n'indexe pas automatiquement le côté
-- référençant : chaque `DELETE FROM api_keys …` doit alors parcourir toute la
-- table pour honorer `on delete set null`. Le cas le plus coûteux n'est pas la
-- révocation manuelle mais `verifyApiKey`, qui supprime les clés d'un compte
-- devenu non payant — sur le chemin d'une requête d'API.
CREATE INDEX CONCURRENTLY IF NOT EXISTS usage_api_key_idx
  ON usage_records (api_key_id);

-- Purge de rétention (`src/lib/maintenance.ts`) : le filtre porte sur la seule
-- date, alors que tous les index existants commencent par l'utilisateur, le
-- modèle ou l'équipe. Sans celui-ci, chaque passage de maintenance relit
-- intégralement les deux plus grosses tables.
CREATE INDEX CONCURRENTLY IF NOT EXISTS usage_created_at_idx
  ON usage_records (created_at);

CREATE INDEX CONCURRENTLY IF NOT EXISTS credit_tx_created_at_idx
  ON credit_transactions (created_at);

-- Tables de Better Auth : `user_id` y est une clé étrangère non indexée, lue à
-- chaque requête authentifiée (relecture de session) et parcourue par la
-- cascade lors d'une suppression de compte.
CREATE INDEX CONCURRENTLY IF NOT EXISTS session_user_idx
  ON session (user_id);

CREATE INDEX CONCURRENTLY IF NOT EXISTS account_user_idx
  ON account (user_id);
