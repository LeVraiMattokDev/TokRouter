import type { MetadataRoute } from "next";
import { getDocumentationFiles } from "@/lib/documentation";
import { routing } from "@/i18n/routing";
import { SITE_URL } from "@/lib/site";

/** URL absolue pour un chemin donné dans une locale donnée, cohérente avec
 *  `localePrefix: "as-needed"` (fr = pas de préfixe, en = /en). */
function urlFor(pathname: string, locale: string): string {
  const prefix = locale === routing.defaultLocale ? "" : `/${locale}`;
  return `${SITE_URL}${prefix}${pathname}`;
}

function alternates(pathname: string) {
  return Object.fromEntries(
    routing.locales.map((locale) => [locale, urlFor(pathname, locale)]),
  );
}

const STATIC_PATHS = [
  "",
  "/pinllm",
  "/tokrouter",
  "/pincode",
  "/developers",
  "/teams",
  "/local-ai",
  "/pricing",
  "/models",
  "/docs",
  "/about",
  "/changelog",
  "/status",
  "/providers",
  "/support-the-project",
  "/legal/terms",
  "/legal/sale",
  "/legal/privacy",
];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const staticEntries: MetadataRoute.Sitemap = routing.locales.flatMap((locale) =>
    STATIC_PATHS.map((pathname) => ({
      url: urlFor(pathname, locale),
      alternates: { languages: alternates(pathname) },
    })),
  );

  const docs = (await getDocumentationFiles()).filter((page) => page.published);
  const docEntries: MetadataRoute.Sitemap = docs.map((page) => ({
    url: urlFor(`/docs/${page.slug}`, page.locale),
    alternates: {
      languages: {
        [page.locale]: urlFor(`/docs/${page.slug}`, page.locale),
      },
    },
    lastModified: undefined,
  }));

  return [...staticEntries, ...docEntries];
}
