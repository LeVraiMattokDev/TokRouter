/**
 * Destination de retour after-auth, réduite à un chemin interne sûr.
 *
 * Un paramètre `next` recopié tel quel dans une redirection transforme la
 * page en redirection ouverte : un lien qui porte bien notre domaine amène
 * alors la personne sur un site tiers — typiquement une fausse page de
 * connexion, d'autant plus crédible qu'elle arrive juste après la nôtre.
 *
 * Ne sont acceptés que les chemins absolus internes. Sont refusés :
 * - `//exemple.com` — URL protocol-relative, donc externe malgré son `/` ;
 * - `https://exemple.com`, `javascript:…`, `data:…` — schéma explicite ;
 * - `exemple.com/x` — chemin relatif, résolu contre la page courante ;
 * - une valeur absente ou vide.
 *
 * Le repli est `/pricing` : la page utile juste après une inscription.
 */
export const DEFAULT_AFTER_AUTH = "/pricing";

export function safeNext(raw: string | null | undefined): string {
  if (!raw) return DEFAULT_AFTER_AUTH;
  const value = raw.trim();
  // Un antislash est traité comme un séparateur par plusieurs navigateurs :
  // `/\exemple.com` s'y comporte comme `//exemple.com`.
  if (!value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) {
    return DEFAULT_AFTER_AUTH;
  }
  return value;
}
