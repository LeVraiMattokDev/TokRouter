/** `N` jours avant maintenant. Centralise le calcul pour rester lisible dans
 *  les composants serveur qui filtrent des enregistrements récents. */
export function daysAgo(days: number): Date {
  return new Date(Date.now() - days * 24 * 3600 * 1000);
}

/** `N` jours après maintenant. */
export function daysFromNow(days: number): Date {
  return new Date(Date.now() + days * 24 * 3600 * 1000);
}
