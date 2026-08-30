/**
 * Validation de la configuration au démarrage.
 *
 * Sans ce contrôle, une variable manquante en production ne se manifeste qu'à
 * la première requête qui en dépend — un webhook Stripe rejeté, une session
 * qui ne se crée pas, un déchiffrement de clé fournisseur qui échoue — donc
 * après le passage en production, sur un cas particulier, avec un message
 * illisible. `assertProductionEnv` échoue au lancement du processus, avec la
 * liste complète de ce qui manque.
 *
 * Appelé par `src/instrumentation.ts`, avant que le serveur n'accepte du
 * trafic.
 */

/** Longueur minimale d'un secret sérieux (32 octets d'entropie en base64url). */
const MIN_SECRET_LENGTH = 32;

export type EnvProblem = { variable: string; reason: string };

function isBlank(value: string | undefined): boolean {
  return !value || value.trim() === "";
}

/**
 * Contrôle la configuration destinée à un déploiement public.
 *
 * Exporté séparément de `assertProductionEnv` pour rester testable sans
 * manipuler `process.env` du processus de test.
 */
export function collectProductionEnvProblems(
  env: NodeJS.ProcessEnv,
): EnvProblem[] {
  const problems: EnvProblem[] = [];

  const required: { name: string; reason: string }[] = [
    { name: "DATABASE_URL", reason: "connexion PostgreSQL" },
    { name: "NEXT_PUBLIC_APP_URL", reason: "URL publique utilisée dans les liens sortants" },
    { name: "BETTER_AUTH_URL", reason: "origine de confiance pour les sessions" },
    { name: "ADMIN_EMAIL", reason: "attribution du rôle administrateur à l'inscription" },
    { name: "OPENROUTER_API_KEY", reason: "appel aux modèles" },
  ];
  for (const { name, reason } of required) {
    if (isBlank(env[name])) problems.push({ variable: name, reason: `manquante — ${reason}` });
  }

  const secrets: { name: string; reason: string }[] = [
    { name: "BETTER_AUTH_SECRET", reason: "signature des sessions" },
    { name: "PINLLM_ENTITLEMENT_SUBJECT_SECRET", reason: "dérivation des identifiants PinLLM opaques" },
  ];
  for (const { name, reason } of secrets) {
    const value = env[name];
    if (isBlank(value)) {
      problems.push({ variable: name, reason: `manquante — ${reason}` });
    } else if (value!.trim().length < MIN_SECRET_LENGTH) {
      problems.push({
        variable: name,
        reason: `trop courte (${value!.trim().length} caractères, ${MIN_SECRET_LENGTH} minimum) — ${reason}`,
      });
    } else if (/^replace-with/i.test(value!.trim())) {
      problems.push({ variable: name, reason: `valeur d'exemple laissée en place — ${reason}` });
    }
  }

  // Stripe : `isDevMode()` ne peut pas s'activer en production, donc une
  // production sans clé Stripe renvoie une erreur à chaque tentative de
  // paiement. Autant le dire au démarrage.
  if (isBlank(env.STRIPE_SECRET_KEY)) {
    problems.push({
      variable: "STRIPE_SECRET_KEY",
      reason: "manquante — aucun paiement ni abonnement possible en production",
    });
  } else if (env.STRIPE_SECRET_KEY!.startsWith("sk_test_")) {
    problems.push({
      variable: "STRIPE_SECRET_KEY",
      reason: "clé de test (sk_test_…) utilisée en production",
    });
  }
  if (isBlank(env.STRIPE_WEBHOOK_SECRET)) {
    problems.push({
      variable: "STRIPE_WEBHOOK_SECRET",
      reason: "manquante — les webhooks Stripe seront tous rejetés, donc aucun crédit accordé après paiement",
    });
  }

  // `DEV_MODE` est déjà neutralisé par `isDevMode()` en production, mais le
  // laisser à true dans un .env de production signale une configuration
  // copiée depuis le développement : les autres valeurs sont suspectes aussi.
  if (env.DEV_MODE === "true") {
    problems.push({
      variable: "DEV_MODE",
      reason: "à true en production — sans effet, mais signale un .env de développement recopié",
    });
  }

  // Les URL publiques doivent être en HTTPS : un cookie de session marqué
  // `Secure` n'est pas renvoyé sur une origine http://.
  for (const name of ["NEXT_PUBLIC_APP_URL", "BETTER_AUTH_URL"]) {
    const value = env[name];
    if (!isBlank(value) && !value!.startsWith("https://")) {
      problems.push({ variable: name, reason: "doit utiliser https:// en production" });
    }
  }

  return problems;
}

/**
 * Variables optionnelles dont l'absence désactive une fonctionnalité sans
 * empêcher le service de tourner. Signalées en avertissement, jamais en
 * erreur bloquante.
 */
export function collectProductionEnvWarnings(
  env: NodeJS.ProcessEnv,
): EnvProblem[] {
  const warnings: EnvProblem[] = [];

  if (isBlank(env.SMTP_HOST)) {
    warnings.push({
      variable: "SMTP_HOST",
      reason:
        "absente — aucun e-mail ne part : réinitialisation de mot de passe et vérification d'adresse indisponibles",
    });
  }
  if (isBlank(env.PROVIDER_KEY_ENCRYPTION_SECRET)) {
    warnings.push({
      variable: "PROVIDER_KEY_ENCRYPTION_SECRET",
      reason: "absente — impossible d'ajouter un fournisseur personnalisé depuis l'administration",
    });
  }
  if (
    isBlank(env.PINLLM_ENTITLEMENT_PRIVATE_KEY) &&
    isBlank(env.PINLLM_ENTITLEMENT_KEYS_JSON)
  ) {
    warnings.push({
      variable: "PINLLM_ENTITLEMENT_PRIVATE_KEY",
      reason: "absente — les droits PinLLM ne peuvent pas être signés",
    });
  }
  if (isBlank(env.CRON_SECRET)) {
    warnings.push({
      variable: "CRON_SECRET",
      reason:
        "absente — /api/cron/maintenance refuse tout appel : purge des données et synchronisation du catalogue jamais exécutées",
    });
  }

  return warnings;
}

/**
 * Échoue au démarrage si la configuration de production est incomplète.
 * Sans effet hors production : le développement doit rester démarrable avec
 * un `.env` minimal.
 */
export function assertProductionEnv(env: NodeJS.ProcessEnv = process.env) {
  if (env.NODE_ENV !== "production") return;

  for (const { variable, reason } of collectProductionEnvWarnings(env)) {
    console.warn(`[env] ${variable} : ${reason}`);
  }

  const problems = collectProductionEnvProblems(env);
  if (problems.length === 0) return;

  const details = problems
    .map(({ variable, reason }) => `  - ${variable} : ${reason}`)
    .join("\n");
  throw new Error(
    `Configuration de production invalide (${problems.length} problème(s)) :\n${details}\n` +
      "Voir DEPLOYMENT.md. Le processus s'arrête plutôt que de servir une instance partiellement fonctionnelle.",
  );
}
