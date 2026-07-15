export type RetryDecision = { shouldRetry: true; waitMs: number } | { shouldRetry: false };

const DEFAULT_WAIT_SECONDS = 1;

/**
 * Pure : décide si un 429 doit déclencher une relance. Une seule relance
 * automatique (maxAttempts = 2 tentatives au total) — une boucle de retry
 * silencieuse et illimitée en plein milieu d'une chaîne d'appels d'outils
 * serait le mauvais mode d'échec ; mieux vaut rendre la main avec une erreur
 * claire après un seul essai supplémentaire.
 */
export function decideRetry(
  attempt: number,
  error: { status?: number; retryAfterSeconds?: number },
  maxAttempts = 2,
): RetryDecision {
  if (error.status !== 429) return { shouldRetry: false };
  if (attempt >= maxAttempts) return { shouldRetry: false };
  const waitSeconds = error.retryAfterSeconds ?? DEFAULT_WAIT_SECONDS;
  return { shouldRetry: true, waitMs: Math.max(0, waitSeconds * 1000) };
}
