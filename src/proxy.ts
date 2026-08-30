import createMiddleware from "next-intl/middleware";
import { NextResponse, type NextRequest } from "next/server";
import { routing } from "./i18n/routing";

const intlMiddleware = createMiddleware(routing);

export default function proxy(request: NextRequest) {
  // Next 16.3 peut repasser dans Proxy après la réécriture interne / -> /fr.
  // next-intl a déjà résolu la locale et posé cet en-tête : laisser alors la
  // requête atteindre l'App Router évite une boucle / <-> /fr.
  if (request.headers.has("x-next-intl-locale")) return NextResponse.next();
  return intlMiddleware(request);
}

export const config = {
  // Tout sauf les routes API, les internes Next et les fichiers statiques
  matcher: "/((?!api|trpc|_next|_vercel|.*\\..*).*)",
};
