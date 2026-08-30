import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { changelogEntries } from "@/db/schema";
import { isChangelogType, type ChangelogEntry } from "./changelog";

/**
 * Lecture du changelog en base.
 *
 * Séparé de `changelog.ts` — qui ne contient que des types et des constantes —
 * parce que les composants client de l'administration importent ces
 * constantes : si le module portait aussi l'accès `db`, le pilote `postgres`
 * se retrouverait dans le bundle du navigateur.
 */

function toEntry(row: typeof changelogEntries.$inferSelect): ChangelogEntry {
  return {
    id: row.id,
    entryDate: row.entryDate,
    type: isChangelogType(row.type) ? row.type : "feature",
    titleFr: row.titleFr,
    titleEn: row.titleEn,
    descriptionFr: row.descriptionFr,
    descriptionEn: row.descriptionEn,
    published: row.published,
  };
}

/** Entrées visibles publiquement, de la plus récente à la plus ancienne. */
export async function getPublishedChangelog(): Promise<ChangelogEntry[]> {
  const rows = await db
    .select()
    .from(changelogEntries)
    .where(eq(changelogEntries.published, true))
    .orderBy(desc(changelogEntries.entryDate), desc(changelogEntries.createdAt));
  return rows.map(toEntry);
}

/** Toutes les entrées, brouillons compris (administration). */
export async function getAllChangelogEntries(): Promise<ChangelogEntry[]> {
  const rows = await db
    .select()
    .from(changelogEntries)
    .orderBy(desc(changelogEntries.entryDate), desc(changelogEntries.createdAt));
  return rows.map(toEntry);
}
