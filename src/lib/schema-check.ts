/**
 * Détection d'un schéma de base en retard sur le code déployé.
 *
 * Ce projet applique son schéma avec `drizzle-kit push` plutôt qu'avec un
 * historique de migrations : rien dans le code ne garantit donc qu'une base
 * donnée porte bien les colonnes que le code lit. Quand l'étape est oubliée,
 * la panne est brutale et illisible :
 *
 *     severity: 'ERROR', code: '42703', routine: 'errorMissingColumn'
 *     ⨯ [Error [APIError]: Failed to get session]
 *
 * Better Auth sélectionne toutes les colonnes déclarées sur `user` à chaque
 * `getSession()`, et la session est résolue sur toutes les pages : une seule
 * colonne nullable absente met le site entier en 500. Pendant ce temps la
 * sonde `/api/health` répondait `200`, parce qu'un `select 1` réussit
 * parfaitement sur une base au schéma périmé.
 *
 * D'où ce contrôle, à deux endroits et sans jamais bloquer le démarrage :
 *
 * - au boot, un avertissement nommant précisément ce qui manque et le fichier
 *   à appliquer — la ligne qui aurait transformé une panne d'une heure en
 *   correction d'une minute ;
 * - dans `/api/health`, pour que la supervision voie la dérive au lieu d'un
 *   `200` mensonger.
 *
 * Les colonnes attendues sont **dérivées du schéma Drizzle**, jamais
 * recopiées : une liste tenue à la main aurait cessé d'être à jour au premier
 * champ ajouté, c'est-à-dire précisément dans le cas qu'elle doit détecter.
 */

import { getTableColumns, sql } from "drizzle-orm";
import { db } from "@/db";
import { account, changelogEntries, pinllmReleases, subprocessors, user } from "@/db/schema";

const CONTENT_MIGRATION = "migrations/20260830_content_and_anonymization.sql";
const ISSUER_MIGRATION = "migrations/20260830_better_auth_issuer.sql";
const PINLLM_RELEASES_MIGRATION = "migrations/20260830_pinllm_releases.sql";

/**
 * Tables dont **toutes** les colonnes sont contrôlées.
 *
 * Réservé à celles qui sont lues sur toutes les pages : leur dérive n'est
 * jamais une dégradation locale, c'est une panne totale. Le reste du schéma
 * n'est pas contrôlé ici — Drizzle en est la source de vérité, et vérifier
 * chaque table à chaque appel transformerait la sonde en coût inutile.
 */
const FULLY_CHECKED = [
  {
    table: user,
    name: "user",
    impact: "toutes les pages échouent en 500 (« Failed to get session »)",
  },
  {
    table: account,
    name: "account",
    impact: "toute inscription et toute connexion par mot de passe échouent",
  },
] as const;

/** Tables dont seule l'existence est contrôlée. */
const REQUIRED_TABLES = [
  {
    name: changelogEntries,
    table: "changelog_entries",
    impact: "/changelog et Admin → Changelog échouent en 500",
    migration: CONTENT_MIGRATION,
  },
  {
    name: subprocessors,
    table: "subprocessors",
    impact: "/providers et Admin → Sous-traitants échouent en 500",
    migration: CONTENT_MIGRATION,
  },
  {
    name: pinllmReleases,
    table: "pinllm_releases",
    // Panne silencieuse côté client : l'endpoint de mise à jour est interrogé
    // par chaque installation de PinLLM, jamais par un humain qui verrait
    // l'erreur. Sans cette table, tout le parc cesse de recevoir les mises à
    // jour sans que rien ne le signale ici.
    impact:
      "/api/v1/pinllm/updates/latest.json et Admin → PinLLM · Updates échouent en 500 (plus aucune mise à jour distribuée)",
    migration: PINLLM_RELEASES_MIGRATION,
  },
] as const;

/**
 * Fichier SQL qui crée une colonne donnée, quand il en existe un dédié.
 *
 * Sert uniquement à orienter la personne qui lit les logs. Une colonne
 * ajoutée plus tard et absente de cette table retombe sur `db:push`, qui est
 * de toute façon la procédure normale.
 */
const COLUMN_MIGRATIONS: Record<string, string> = {
  "user.anonymized_at": CONTENT_MIGRATION,
  "user.deletion_scheduled_for": CONTENT_MIGRATION,
  "account.issuer": ISSUER_MIGRATION,
};

const DEFAULT_REMEDIATION = "npm run db:push";

export type SchemaGap = {
  /** `user.anonymized_at` ou `changelog_entries` selon le cas. */
  object: string;
  /** Ce qui casse sans lui, en clair, pour la personne qui lit les logs. */
  impact: string;
  /** Correctif à appliquer. */
  migration: string;
};

/** Ligne d'`information_schema.columns` telle que lue par ce module. */
export type ColumnRow = { table_name: string; column_name: string };

/**
 * `42P01 undefined_table` : la table n'existe pas parce que la migration n'a
 * pas été appliquée, ce qui n'est pas une panne mais une étape de déploiement
 * oubliée. Le distinguer d'une vraie erreur permet d'afficher la consigne
 * exacte au lieu d'une page d'erreur opaque — et surtout de ne pas rendre une
 * page d'administration inaccessible pour une table qu'on y crée justement.
 */
export function isMissingTableError(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const code = (error as { code?: unknown }).code;
  if (code === "42P01") return true;
  // node-postgres remonte parfois l'erreur d'origine sous `cause`.
  const cause = (error as { cause?: unknown }).cause;
  return cause !== undefined && isMissingTableError(cause);
}

/** Tables interrogées. Exporté pour que le test couvre la requête réelle. */
export function checkedTableNames(): string[] {
  return [...new Set([...FULLY_CHECKED.map((t) => t.name), ...REQUIRED_TABLES.map((t) => t.table)])];
}

/**
 * Compare les objets attendus à ce que la base porte réellement.
 *
 * Séparé de l'accès base pour rester testable : c'est toute la logique, et
 * elle n'a besoin que d'une liste de colonnes.
 */
export function findGapsIn(rows: ColumnRow[]): SchemaGap[] {
  const present = new Set(rows.map((r) => `${r.table_name}.${r.column_name}`));
  const existingTables = new Set(rows.map((r) => r.table_name));
  const gaps: SchemaGap[] = [];

  for (const { table, name, impact } of FULLY_CHECKED) {
    // Une table critique entièrement absente : inutile d'énumérer chacune de
    // ses colonnes, le diagnostic est la table.
    if (!existingTables.has(name)) {
      gaps.push({ object: name, impact, migration: DEFAULT_REMEDIATION });
      continue;
    }
    for (const column of Object.values(getTableColumns(table))) {
      const object = `${name}.${column.name}`;
      if (present.has(object)) continue;
      gaps.push({ object, impact, migration: COLUMN_MIGRATIONS[object] ?? DEFAULT_REMEDIATION });
    }
  }

  for (const { table, impact, migration } of REQUIRED_TABLES) {
    if (!existingTables.has(table)) gaps.push({ object: table, impact, migration });
  }

  return gaps;
}

/**
 * Lit le schéma réel et retourne ce qui manque.
 *
 * Une seule requête sur `information_schema`, sans rien lire des données : le
 * contrôle reste utilisable depuis une sonde de santé non authentifiée. Lève
 * si la base est injoignable — l'appelant décide quoi en faire.
 */
export async function findSchemaGaps(): Promise<SchemaGap[]> {
  const names = checkedTableNames();
  const rows = (await db.execute(sql`
    select table_name, column_name
    from information_schema.columns
    where table_schema = current_schema()
      and table_name in (${sql.join(
        names.map((name) => sql`${name}`),
        sql`, `,
      )})
  `)) as unknown as ColumnRow[];

  return findGapsIn([...rows]);
}

/**
 * Journalise la dérive de schéma au démarrage, sans jamais l'empêcher.
 *
 * Le choix du niveau est délibéré. Un schéma en retard casse effectivement le
 * site, mais refuser de démarrer ne le répare pas : cela remplace un site
 * cassé par un site absent, et supprime au passage les logs qui permettent de
 * comprendre. La leçon vient de la panne provoquée par une validation
 * d'environnement trop stricte (voir `env.ts`) — on avertit, on n'arrête pas.
 *
 * Une base injoignable n'est pas traitée ici : c'est le rôle de
 * `/api/health`, et le démarrage doit rester possible avant que la base ne
 * soit prête.
 */
export async function warnOnSchemaGaps(): Promise<void> {
  let gaps: SchemaGap[];
  try {
    gaps = await findSchemaGaps();
  } catch (error) {
    console.warn(
      "[schema] contrôle du schéma impossible (base injoignable au démarrage) :",
      error instanceof Error ? error.message : error,
    );
    return;
  }

  if (gaps.length === 0) return;

  console.warn(
    `[schema] la base est en retard sur le code déployé (${gaps.length} objet(s) manquant(s)) :`,
  );
  for (const gap of gaps) {
    console.warn(`[schema]   - ${gap.object} : ${gap.impact}`);
  }
  const remediations = [...new Set(gaps.map((gap) => gap.migration))];
  console.warn(`[schema] appliquez ${remediations.join(", ")}, puis rechargez le processus.`);
}
