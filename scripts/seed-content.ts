/**
 * Amorce les contenus éditoriaux publics (changelog, registre des
 * sous-traitants) sur une base neuve.
 *
 * Ces contenus se gèrent depuis l'administration une fois créés : ce script
 * ne sert qu'au premier déploiement, pour qu'une instance fraîche n'affiche
 * pas des pages /changelog et /providers vides. Il n'écrit rien si la table
 * contient déjà des lignes — le relancer ne peut donc pas écraser un contenu
 * modifié depuis l'administration.
 *
 * Usage : npm run db:seed-content
 */
export {}; // fait de ce fichier un module : sinon `main` entre en collision
           // avec celui des autres scripts, tous en portée globale.

process.loadEnvFile(".env");

async function main() {
  const { sql } = await import("drizzle-orm");
  const { db } = await import("../src/db");
  const { changelogEntries, subprocessors } = await import("../src/db/schema");
  const { INITIAL_CHANGELOG } = await import("../src/lib/changelog");
  const { INITIAL_SUBPROCESSORS } = await import("../src/lib/subprocessors");

  const [changelogCount] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(changelogEntries);
  if ((changelogCount?.n ?? 0) === 0) {
    await db.insert(changelogEntries).values(
      INITIAL_CHANGELOG.map((entry) => ({
        entryDate: entry.entryDate,
        type: entry.type,
        titleFr: entry.titleFr,
        titleEn: entry.titleEn,
        descriptionFr: entry.descriptionFr,
        descriptionEn: entry.descriptionEn,
        published: true,
      })),
    );
    console.log(`Changelog : ${INITIAL_CHANGELOG.length} entrée(s) créée(s).`);
  } else {
    console.log(`Changelog : ${changelogCount!.n} entrée(s) déjà présente(s), rien à faire.`);
  }

  const [subprocessorCount] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(subprocessors);
  if ((subprocessorCount?.n ?? 0) === 0) {
    await db.insert(subprocessors).values(INITIAL_SUBPROCESSORS);
    console.log(`Sous-traitants : ${INITIAL_SUBPROCESSORS.length} entrée(s) créée(s).`);
    console.log(
      "Complétez région et durée de conservation depuis Admin → Sous-traitants : " +
        "un champ vide s'affiche « non communiqué » sur /providers.",
    );
  } else {
    console.log(
      `Sous-traitants : ${subprocessorCount!.n} entrée(s) déjà présente(s), rien à faire.`,
    );
  }

  process.exit(0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
