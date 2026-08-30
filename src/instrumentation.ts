/**
 * Point d'entrée exécuté une fois par processus Next, avant le premier
 * traitement de requête. Sert à faire échouer un démarrage mal configuré
 * plutôt qu'à laisser l'instance servir des pages qui casseront plus tard.
 */
export async function register() {
  // Le runtime Edge n'a ni accès complet à process.env au démarrage ni le
  // même cycle de vie : la validation n'a de sens que côté Node.
  if (process.env.NEXT_RUNTIME !== "nodejs") return;

  const { assertProductionEnv } = await import("./lib/env");
  assertProductionEnv();

  // Contrôle du schéma : avertissement seulement, jamais bloquant. Une base en
  // retard sur le code casse le site, mais refuser de démarrer le remplacerait
  // par un site absent — sans les logs qui permettent de comprendre. Volontai-
  // rement non attendu : le démarrage ne doit pas dépendre de la latence, ni
  // de la disponibilité, de la base.
  const { warnOnSchemaGaps } = await import("./lib/schema-check");
  void warnOnSchemaGaps();
}
