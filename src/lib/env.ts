/**
 * Validation de la configuration au démarrage.
 *
 * Sans ce contrôle, une variable manquante en production ne se manifeste qu'à
 * la première requête qui en dépend — un webhook Stripe rejeté, une session
 * qui ne se crée pas — donc après le passage en production, sur un cas
 * particulier, avec un message illisible.
 *
 * Deux niveaux, et la frontière compte :
 *
 * - **Bloquant** : uniquement ce sans quoi aucune page ne peut être servie
 *   (base de données, origine des sessions, secret de session). Le processus
 *   s'arrête, parce qu'il ne pourrait de toute façon rien servir.
 * - **Avertissement** : tout ce qui dégrade une fonctionnalité sans empêcher
 *   le site de fonctionner (Stripe, SMTP, PinLLM, planificateur). Journalisé,
 *   jamais bloquant.
 *
 * Cette frontière n'est pas théorique : une première version rangeait le
 * secret PinLLM — une intégration entièrement optionnelle — parmi les
 * variables obligatoires. Le processus s'est arrêté en boucle sous PM2 et le
 * site entier est tombé, alors que seule `/api/v1/pinllm/*` était concernée.
 * Une fonctionnalité manquante ne doit jamais devenir une panne totale.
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

  // Ne bloquent le démarrage que les variables sans lesquelles AUCUNE page ne
  // peut être servie. Tout le reste dégrade une fonctionnalité et part en
  // avertissement : arrêter un site qui fonctionne parce qu'une intégration
  // optionnelle n'est pas configurée transforme une fonction manquante en
  // panne totale, ce qui est strictement pire que le problème d'origine.
  const required: { name: string; reason: string }[] = [
    { name: "DATABASE_URL", reason: "connexion PostgreSQL — aucune page ne peut être rendue sans elle" },
    { name: "NEXT_PUBLIC_APP_URL", reason: "URL publique utilisée dans les liens et les redirections" },
    { name: "BETTER_AUTH_URL", reason: "origine de confiance : sans elle aucune session ne peut être créée" },
  ];
  for (const { name, reason } of required) {
    if (isBlank(env[name])) problems.push({ variable: name, reason: `manquante — ${reason}` });
  }

  // Un secret de session faible ou laissé à sa valeur d'exemple est une faille
  // ouverte, pas une fonctionnalité manquante : il bloque.
  const value = env.BETTER_AUTH_SECRET;
  const reason = "signature des sessions";
  if (isBlank(value)) {
    problems.push({ variable: "BETTER_AUTH_SECRET", reason: `manquante — ${reason}` });
  } else if (value!.trim().length < MIN_SECRET_LENGTH) {
    problems.push({
      variable: "BETTER_AUTH_SECRET",
      reason: `trop courte (${value!.trim().length} caractères, ${MIN_SECRET_LENGTH} minimum) — ${reason}`,
    });
  } else if (/^replace-with/i.test(value!.trim())) {
    problems.push({ variable: "BETTER_AUTH_SECRET", reason: `valeur d'exemple laissée en place — ${reason}` });
  }

  // Les URL publiques doivent être en HTTPS : un cookie de session marqué
  // `Secure` n'est pas renvoyé sur une origine http://, donc personne ne peut
  // rester connecté.
  for (const name of ["NEXT_PUBLIC_APP_URL", "BETTER_AUTH_URL"]) {
    const url = env[name];
    if (!isBlank(url) && !url!.startsWith("https://")) {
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

  if (isBlank(env.ADMIN_EMAIL)) {
    warnings.push({
      variable: "ADMIN_EMAIL",
      reason: "absente — aucun compte ne recevra le rôle administrateur à l'inscription",
    });
  }
  if (isBlank(env.OPENROUTER_API_KEY)) {
    warnings.push({
      variable: "OPENROUTER_API_KEY",
      reason: "absente — le chat et l'API répondront en erreur, le reste du site fonctionne",
    });
  }
  if (isBlank(env.STRIPE_SECRET_KEY)) {
    warnings.push({
      variable: "STRIPE_SECRET_KEY",
      reason: "absente — aucun paiement ni abonnement possible",
    });
  } else if (env.STRIPE_SECRET_KEY!.startsWith("sk_test_")) {
    warnings.push({
      variable: "STRIPE_SECRET_KEY",
      reason: "clé de test (sk_test_…) utilisée en production",
    });
  }
  if (isBlank(env.STRIPE_WEBHOOK_SECRET)) {
    warnings.push({
      variable: "STRIPE_WEBHOOK_SECRET",
      reason: "absente — les webhooks Stripe seront rejetés, donc aucun crédit accordé après paiement",
    });
  }
  if (env.DEV_MODE === "true") {
    warnings.push({
      variable: "DEV_MODE",
      reason: "à true en production — sans effet (`isDevMode()` le neutralise), mais signale un .env de développement recopié",
    });
  }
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
  // Intégration PinLLM : entièrement optionnelle. Ces secrets ne servent qu'aux
  // routes /api/v1/pinllm/*, qui répondent 503 sans eux. Le reste du site n'en
  // dépend pas — les exiger au démarrage a coûté une panne totale en production.
  if (isBlank(env.PINLLM_ENTITLEMENT_SUBJECT_SECRET)) {
    warnings.push({
      variable: "PINLLM_ENTITLEMENT_SUBJECT_SECRET",
      reason: "absente — /api/v1/pinllm/* répondra 503, le reste du site fonctionne",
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
