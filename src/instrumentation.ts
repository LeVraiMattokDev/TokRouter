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
}
