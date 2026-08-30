import { NextRequest } from "next/server";
import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { pinllmReleases } from "@/db/schema";
import {
  compareReleaseVersions,
  isValidReleaseVersion,
  releasePlatformFromTauri,
} from "@/lib/pinllm-releases";
import {
  checkPinllmUpdateRateLimit,
  rateLimitHeaders,
} from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

/**
 * Manifeste consommé par tauri-plugin-updater (`plugins.updater.endpoints`
 * dans PinLLM). Endpoint public et non authentifié — c'est un identifiant
 * de mise à jour logicielle, pas un droit commercial (voir
 * /api/v1/pinllm/entitlements pour ça). 204 = pas de mise à jour, ce que
 * l'updater interprète comme "à jour", jamais une erreur.
 */
export async function GET(req: NextRequest) {
  const forwardedFor = req.headers.get("x-forwarded-for");
  const ip = forwardedFor ? forwardedFor.split(",")[0].trim() : (req.headers.get("x-real-ip") ?? "unknown");
  const rateLimit = await checkPinllmUpdateRateLimit(`pinllm-update:${ip}`);
  if (!rateLimit.allowed) {
    return new Response(null, { status: 429, headers: rateLimitHeaders(rateLimit) });
  }

  const { searchParams } = req.nextUrl;
  const target = searchParams.get("target") ?? "";
  const arch = searchParams.get("arch") ?? "";
  const currentVersion = searchParams.get("current_version") ?? "";
  const platform = releasePlatformFromTauri(target, arch);

  if (!isValidReleaseVersion(currentVersion)) {
    return new Response(null, { status: 204, headers: rateLimitHeaders(rateLimit) });
  }

  const [release] = await db
    .select()
    .from(pinllmReleases)
    .where(and(eq(pinllmReleases.platform, platform), eq(pinllmReleases.active, true)))
    .orderBy(desc(pinllmReleases.createdAt))
    .limit(1);

  if (!release || compareReleaseVersions(release.version, currentVersion) <= 0) {
    return new Response(null, { status: 204, headers: rateLimitHeaders(rateLimit) });
  }

  return Response.json(
    {
      version: release.version,
      notes: release.notes,
      pub_date: release.createdAt.toISOString(),
      // Origine tirée de la configuration, jamais de la requête : derrière le
      // reverse proxy, `req.nextUrl.origin` vaut l'hôte interne (PinLLM
      // téléchargerait depuis `localhost`), et l'en-tête `Host` est fourni par
      // l'appelant — un manifeste renverrait alors une URL de téléchargement
      // choisie par lui. Même source que les redirections Stripe.
      url: new URL(
        `/api/v1/pinllm/updates/download/${release.id}`,
        process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000",
      ).toString(),
      signature: release.signature,
    },
    { headers: { ...rateLimitHeaders(rateLimit), "Cache-Control": "public, max-age=60" } },
  );
}
