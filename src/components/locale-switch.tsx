"use client";

import { Link, usePathname } from "@/i18n/navigation";

export function LocaleSwitch({ locale }: { locale: string }) {
  const pathname = usePathname();
  const french = locale === "fr";
  const documentationSlugs: Record<string, string> = {
    "/docs/demarrer": "/docs/getting-started",
    "/docs/utiliser-le-chat": "/docs/using-the-chat",
    "/docs/choisir-un-modele": "/docs/choosing-a-model",
    "/docs/connecter-api": "/docs/connect-the-api",
    "/docs/cles-api-et-securite": "/docs/api-keys-and-security",
    "/docs/credits-et-facturation": "/docs/credits-and-billing",
    "/docs/gestion-des-erreurs": "/docs/error-handling",
    "/docs/depannage": "/docs/troubleshooting",
    "/docs/droits-pinllm": "/docs/pinllm-entitlements",
  };
  const reverseDocumentationSlugs = Object.fromEntries(
    Object.entries(documentationSlugs).map(([frPath, enPath]) => [enPath, frPath]),
  );
  const translatedPathname = french
    ? documentationSlugs[pathname] ?? pathname
    : reverseDocumentationSlugs[pathname] ?? pathname;

  return (
    <Link
      href={translatedPathname}
      locale={french ? "en" : "fr"}
      className="locale-switch"
      aria-label={french ? "Switch to English" : "Passer en français"}
    >
      {french ? "EN" : "FR"}
    </Link>
  );
}
