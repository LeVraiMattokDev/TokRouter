/**
 * URL publique de l'instance de production. Utilisée dans les contenus
 * publics statiques (exemples de code, documentation) où lire
 * NEXT_PUBLIC_APP_URL donnerait localhost en développement — contrairement
 * aux routes serveur (Stripe, auth), ce contenu est destiné aux visiteurs de
 * la version déployée quel que soit l'environnement de build.
 */
export const SITE_URL = "https://tokrouter.mattok.ch";
export const API_BASE_URL = `${SITE_URL}/api/v1`;
