/**
 * Mode développement : Stripe est désactivé hors production lorsque DEV_MODE
 * est explicitement activé ou qu'aucune clé Stripe n'est configurée. Une
 * instance de production ne doit jamais créer d'abonnement simulé : une
 * configuration Stripe absente doit provoquer une erreur visible.
 */
export function isDevMode(): boolean {
  return (
    process.env.NODE_ENV !== "production" &&
    (process.env.DEV_MODE === "true" || !process.env.STRIPE_SECRET_KEY)
  );
}
