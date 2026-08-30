import { Readable } from "node:stream";
import { NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { pinllmReleases } from "@/db/schema";
import { releaseFileExists, releaseFileStream } from "@/lib/pinllm-releases";

export const dynamic = "force-dynamic";

/**
 * Sert le binaire d'une release. Volontairement pas restreint à `active`:
 * un téléchargement démarré via latest.json doit pouvoir se terminer même
 * si une nouvelle version est publiée entre-temps.
 */
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const [release] = await db
    .select()
    .from(pinllmReleases)
    .where(eq(pinllmReleases.id, id))
    .limit(1);

  if (!release || !(await releaseFileExists(release.storageKey))) {
    return new Response("Not found", { status: 404 });
  }

  const stream = releaseFileStream(release.storageKey);
  return new Response(Readable.toWeb(stream) as ReadableStream, {
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Length": String(release.fileSize),
      "Content-Disposition": `attachment; filename="${release.fileName.replace(/"/g, "")}"`,
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
