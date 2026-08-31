/**
 * Adresse réelle du client derrière le proxy inverse.
 *
 * `X-Forwarded-For` se lit **par la droite**, jamais par la gauche. Chaque
 * proxy *ajoute* à la liste l'adresse du pair qu'il voit : la dernière entrée
 * est donc celle écrite par notre propre proxy, la seule que l'appelant ne
 * puisse pas choisir. Toutes les entrées à gauche sont recopiées telles que le
 * client les a envoyées.
 *
 * Lire `split(",")[0]` — la valeur la plus à gauche — revenait donc à faire
 * confiance à une donnée entièrement fabriquée par l'appelant : il suffisait
 * d'envoyer `X-Forwarded-For: 1.2.3.4` en changeant la valeur à chaque requête
 * pour repartir d'un compteur vierge, contourner la limite d'inscription par
 * IP, et au passage enregistrer une adresse arbitraire sur le compte créé.
 */

/**
 * Nombre de proxys de confiance devant l'application (nginx, Caddy, un CDN…).
 * Un seul par défaut, ce qui correspond au déploiement décrit dans
 * `DEPLOYMENT.md`. À augmenter si un CDN est placé devant le proxy — sinon
 * c'est l'adresse du CDN, et non celle du visiteur, qui serait retenue.
 */
export function trustedProxyHops(): number {
  const configured = Number(process.env.TRUSTED_PROXY_HOPS ?? 1);
  return Number.isFinite(configured) && configured >= 1 ? Math.floor(configured) : 1;
}

/**
 * Renvoie `null` quand l'adresse ne peut pas être établie — jamais une valeur
 * de repli. Un repli constant rangerait toutes les requêtes dans le même
 * compteur, ce qui transforme une limite « par IP » en limite globale.
 */
export function clientIp(
  reqHeaders: Pick<Headers, "get">,
  hops = trustedProxyHops(),
): string | null {
  const forwardedFor = reqHeaders.get("x-forwarded-for");
  if (forwardedFor) {
    const chain = forwardedFor
      .split(",")
      .map((hop) => hop.trim())
      .filter(Boolean);
    // Avec N proxys de confiance, la première adresse non falsifiable est la
    // N-ième en partant de la fin. Si la chaîne est plus courte que prévu, on
    // ne retombe pas sur une entrée fournie par le client : on considère que
    // l'adresse est indéterminée.
    const trusted = chain[chain.length - hops];
    if (trusted) return trusted;
  }
  return reqHeaders.get("x-real-ip")?.trim() || null;
}
