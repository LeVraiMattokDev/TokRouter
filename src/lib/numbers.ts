/**
 * Convention de nombres du site, à un seul endroit.
 *
 * TokRouter est une offre suisse : `src/lib/dates.ts` formate déjà les dates
 * en `fr-CH` / `en-CH`, et la page de tarifs faisait de même pour les
 * montants. Les autres pages formataient avec la locale brute (`fr`), qui est
 * la convention française. Résultat visible en production : la page Tarifs
 * affichait « 1.99 € » pendant que la page Modèles affichait « 0,18 » — deux
 * séparateurs décimaux différents sur le même site, dans la même langue.
 *
 * Le suisse romand utilise le point décimal. C'est donc `fr-CH` qui fait foi,
 * et plus aucune page ne choisit seule.
 */
export function numberLocale(locale: string): string {
  return locale === "fr" ? "fr-CH" : "en-CH";
}

/** Nombre décimal à nombre de décimales fixe (soldes, prix unitaires). */
export function formatNumber(
  value: number,
  locale: string,
  fractionDigits: number,
): string {
  return value.toLocaleString(numberLocale(locale), {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  });
}
