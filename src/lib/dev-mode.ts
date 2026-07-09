/**
 * Mode développement : Stripe est désactivé. Actif si DEV_MODE=true ou si
 * aucune clé Stripe n'est configurée. Le checkout crée alors un abonnement
 * simulé (crédits accordés immédiatement), les plans sont créés sans produit
 * Stripe et le portail de facturation est masqué.
 */
export function isDevMode(): boolean {
  return process.env.DEV_MODE === "true" || !process.env.STRIPE_SECRET_KEY;
}
