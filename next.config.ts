import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin();

const isProduction = process.env.NODE_ENV === "production";

/**
 * Content-Security-Policy.
 *
 * `script-src` autorise `'unsafe-inline'` : l'aperçu de code du chat est une
 * iframe `srcdoc`, et une iframe `srcdoc` hérite de la CSP du document parent.
 * Une politique par nonce empêcherait donc le JavaScript prévisualisé de
 * s'exécuter — c'est-à-dire la fonctionnalité elle-même. Le contenu affiché
 * est déjà isolé par `sandbox="allow-scripts"` (origine opaque : ni cookies,
 * ni accès au DOM parent) et par sa propre CSP interne, voir
 * `previewDocument` dans `src/components/chat-message-content.tsx`.
 * Passer à une CSP par nonce suppose d'abord de déplacer cet aperçu vers une
 * route dédiée servie avec sa propre politique.
 *
 * Le reste est verrouillé : aucun script tiers, aucun `object`/`embed`,
 * aucune soumission de formulaire vers une autre origine, aucun encadrement
 * de la page par un site tiers.
 */
const contentSecurityPolicy = [
  "default-src 'self'",
  // `unsafe-eval` en développement seulement : React s'en sert pour
  // reconstruire les piles d'appel et alimenter les outils de débogage. Il
  // n'y recourt jamais en production, où la directive n'est donc pas émise.
  `script-src 'self' 'unsafe-inline'${isProduction ? "" : " 'unsafe-eval'"}`,
  // Next et React posent des styles en ligne (chargement des polices,
  // masquage progressif) : un nonce sur les styles casserait le premier rendu.
  "style-src 'self' 'unsafe-inline'",
  // `data:` et `blob:` : images générées par les modèles et aperçus de
  // pièces jointes construits côté navigateur. `https:` couvre les URL
  // d'images renvoyées par les fournisseurs.
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  "connect-src 'self'",
  // Aperçu de code : iframe `srcdoc`, donc même origine.
  "frame-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  ...(isProduction ? ["upgrade-insecure-requests"] : []),
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: contentSecurityPolicy },
  // Redondant avec `frame-ancestors` pour les navigateurs anciens.
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // Aucune de ces API n'est utilisée par l'application.
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()",
  },
  { key: "X-DNS-Prefetch-Control", value: "on" },
  // Isole l'origine des fenêtres ouvertes et des ressources chargées
  // ailleurs : limite les fuites entre onglets (Spectre, tabnabbing).
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
];

const nextConfig: NextConfig = {
  turbopack: {
    root: process.cwd(),
  },
  // Le numéro de version de Next dans les en-têtes n'apporte rien au client
  // et facilite le ciblage d'une faille connue.
  poweredByHeader: false,
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "cdn.buymeacoffee.com" },
    ],
  },
  experimental: {
    // Server Action par défaut à 1 Mo — trop petit pour uploader un
    // installeur PinLLM (voir uploadPinllmReleaseAction). Doit rester
    // synchronisé avec MAX_RELEASE_FILE_BYTES (src/lib/pinllm-releases.ts).
    serverActions: {
      bodySizeLimit: "300mb",
    },
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          ...securityHeaders,
          // HSTS uniquement en production : l'imposer en développement
          // épinglerait `localhost` en HTTPS dans le navigateur du
          // développeur, durablement et pour tous ses projets.
          ...(isProduction
            ? [
                {
                  key: "Strict-Transport-Security",
                  value: "max-age=63072000; includeSubDomains; preload",
                },
              ]
            : []),
        ],
      },
      {
        // Les réponses de l'API ne doivent jamais être mises en cache par un
        // intermédiaire : elles dépendent de la clé API de l'appelant.
        source: "/api/:path*",
        headers: [
          { key: "Cache-Control", value: "no-store" },
          { key: "X-Robots-Tag", value: "noindex" },
        ],
      },
      {
        // Seule exception au `no-store` ci-dessus : le binaire d'installation
        // PinLLM. Il ne dépend d'aucune clé API (route publique), il est
        // immuable — une version publiée est identifiée par un id qui ne
        // désigne jamais un autre fichier — et il pèse plusieurs centaines de
        // Mo : le laisser en `no-store` ferait retélécharger l'installeur
        // entier à chaque reprise et interdirait tout cache CDN.
        // Doit rester APRÈS `/api/:path*` : à clé d'en-tête égale, c'est la
        // dernière règle qui correspond qui gagne.
        source: "/api/v1/pinllm/updates/download/:id",
        headers: [
          { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
        ],
      },
    ];
  },
};

export default withNextIntl(nextConfig);
