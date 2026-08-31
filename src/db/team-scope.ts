import { drizzle } from "drizzle-orm/postgres-js";
import { sql } from "drizzle-orm";
import postgres from "postgres";
import * as schema from "./schema";
import { db } from ".";

/**
 * Lecture cloisonnée des données d'équipe.
 *
 * Les statistiques d'une équipe ne doivent jamais pouvoir montrer les lignes
 * d'une autre. Le filtre applicatif ne suffit pas à le garantir : une jointure
 * oubliée et la fuite passe inaperçue — c'est exactement ce qui s'était produit
 * avec le détail par modèle, recoupé par appartenance plutôt que par payeur.
 *
 * On lit donc les statistiques par une connexion dédiée, en lecture seule et
 * `NOBYPASSRLS`, sur laquelle la base applique les politiques posées par
 * `migrations/20260902_team_usage_attribution_and_rls.sql`. Le contexte
 * (`app.team_id`) est posé dans la transaction ; sans lui, les politiques ne
 * rendent aucune ligne. Le refus par défaut est voulu : une lecture qui oublie
 * de se cadrer ne doit rien voir, pas tout voir.
 *
 * Pourquoi une connexion à part plutôt que la RLS sur le rôle applicatif :
 * `usage_records` est lue par les réglages personnels, les limites de la
 * version gratuite, l'administration et la facturation. Forcer la RLS sur le
 * rôle principal ferait retourner zéro ligne à tous ces chemins. Le
 * cloisonnement est donc introduit là où il a du sens, sans mettre le reste en
 * péril.
 */

const globalForRls = globalThis as unknown as {
  rlsClient?: ReturnType<typeof postgres> | null;
};

function rlsClient() {
  if (globalForRls.rlsClient !== undefined) return globalForRls.rlsClient;
  const url = process.env.DATABASE_URL_RLS;
  const client = url ? postgres(url, { max: 5 }) : null;
  globalForRls.rlsClient = client;
  return client;
}

/** La connexion cloisonnée est-elle configurée ? Affiché en maintenance. */
export function teamScopeIsEnforced(): boolean {
  return Boolean(process.env.DATABASE_URL_RLS);
}

export type TeamScopeDiagnostics = {
  /** `DATABASE_URL_RLS` est renseignée. */
  configured: boolean;
  /** Les politiques sont bien posées en base. */
  policiesInstalled: boolean;
  /** Tables sur lesquelles la RLS est active et forcée. */
  protectedTables: string[];
  /**
   * Une lecture **sans** contexte ne rend aucune ligne. C'est la seule preuve
   * qui compte : le reste peut être en place et la garantie inopérante si la
   * connexion utilise un rôle qui contourne la RLS (superutilisateur).
   */
  deniesWithoutContext: boolean | null;
  error: string | null;
};

/**
 * Vérifie que le cloisonnement est réellement opérant, plutôt que simplement
 * configuré. Un rôle superutilisateur contourne toute politique sans le dire :
 * afficher « RLS activée » dans ce cas ferait croire à une protection qui
 * n'existe pas.
 */
export async function teamScopeDiagnostics(): Promise<TeamScopeDiagnostics> {
  const configured = teamScopeIsEnforced();
  const base: TeamScopeDiagnostics = {
    configured,
    policiesInstalled: false,
    protectedTables: [],
    deniesWithoutContext: null,
    error: null,
  };

  try {
    const rows = await db.execute<{ tablename: string }>(sql`
      SELECT c.relname AS tablename
        FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE n.nspname = 'public'
         AND c.relrowsecurity
         AND c.relforcerowsecurity
       ORDER BY c.relname
    `);
    base.protectedTables = [...rows].map((r) => r.tablename);
    base.policiesInstalled = base.protectedTables.length > 0;
  } catch (e) {
    base.error = e instanceof Error ? e.message : String(e);
    return base;
  }

  const client = rlsClient();
  if (!client) return base;

  try {
    // Aucun contexte posé : les politiques doivent rendre zéro ligne.
    const [row] = await client<{ n: number }[]>`SELECT count(*)::int AS n FROM usage_records`;
    base.deniesWithoutContext = Number(row?.n ?? 0) === 0;
  } catch (e) {
    // Un refus d'accès est aussi une forme de cloisonnement, mais il signale
    // un privilège manquant : on le remonte plutôt que de le lire comme un
    // succès.
    base.error = e instanceof Error ? e.message : String(e);
  }
  return base;
}

export type ScopedDb = typeof db;

/**
 * Exécute `fn` avec le contexte d'équipe posé, dans une transaction.
 *
 * Le contexte est posé en `local` : il retombe à la fin de la transaction, et
 * ne peut donc pas fuiter sur la requête suivante qui réutiliserait la même
 * connexion du pool.
 *
 * Sans `DATABASE_URL_RLS`, on retombe sur la connexion applicative : le filtre
 * applicatif s'applique toujours, mais la base ne le garantit plus. C'est un
 * repli assumé pour ne pas rendre les statistiques indisponibles sur une
 * installation qui n'a pas encore créé le rôle.
 */
export async function withTeamScope<T>(
  teamId: string,
  fn: (conn: ScopedDb) => Promise<T>,
): Promise<T> {
  const client = rlsClient();
  if (!client) return fn(db);

  const scoped = drizzle(client, { schema });
  return scoped.transaction(async (tx) => {
    // `set_config(..., true)` = portée transaction.
    await tx.execute(sql`select set_config('app.team_id', ${teamId}, true)`);
    return fn(tx as unknown as ScopedDb);
  });
}
