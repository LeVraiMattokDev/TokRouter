import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

const docsDirectory = path.join(process.cwd(), "docs");
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export type DocumentationFile = {
  id: string;
  slug: string;
  locale: string;
  title: string;
  summary: string;
  content: string;
  published: boolean;
  sortOrder: number;
};

export function parseFrontmatter(source: string) {
  // Les guides peuvent venir de Git avec des fins de ligne LF ou CRLF.
  // Normaliser ici garde le parseur, le tri par langue et les résumés stables
  // quel que soit l'OS qui a créé le fichier.
  const normalized = source.replace(/\r\n?/g, "\n");
  if (!normalized.startsWith("---\n")) {
    return { metadata: {} as Record<string, unknown>, content: normalized };
  }
  const end = normalized.indexOf("\n---\n", 4);
  if (end === -1) return { metadata: {} as Record<string, unknown>, content: normalized };
  const metadata: Record<string, unknown> = {};
  for (const line of normalized.slice(4, end).split("\n")) {
    const separator = line.indexOf(":");
    if (separator === -1) continue;
    const key = line.slice(0, separator).trim();
    const value = line.slice(separator + 1).trim();
    // JSON.parse dé-quote les chaînes ("Titre" -> Titre) mais transforme aussi
    // `false`/`true`/`7` en valeurs non-string : ne jamais comparer ces champs
    // à une chaîne littérale ensuite (voir `metadataBoolean`).
    try { metadata[key] = JSON.parse(value); } catch { metadata[key] = value; }
  }
  return { metadata, content: normalized.slice(end + 5).trimStart() };
}

/** Lit un champ de frontmatter comme booléen, qu'il ait été parsé en `false`
 *  (JSON) ou soit resté la chaîne `"false"` (valeur non-JSON). */
export function metadataBoolean(value: unknown, defaultValue: boolean): boolean {
  if (typeof value === "boolean") return value;
  if (typeof value === "string") return value !== "false";
  return defaultValue;
}

function metadataString(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}

function firstHeading(content: string) {
  return content.match(/^#\s+(.+)$/m)?.[1]?.trim() ?? "Documentation";
}

function firstParagraph(content: string) {
  return content
    .split(/\n\s*\n/)
    .map((block) => block.trim())
    .find((block) => block && !block.startsWith("#") && !block.startsWith("```"))
    ?.replace(/\n/g, " ")
    .slice(0, 500) ?? "";
}

export function assertDocumentationSlug(slug: string) {
  if (!SLUG_PATTERN.test(slug)) throw new Error("Slug de documentation invalide");
  return slug;
}

export function documentationPath(slug: string) {
  return path.join(docsDirectory, `${assertDocumentationSlug(slug)}.md`);
}

export async function getDocumentationFiles() {
  const filenames = await readdir(docsDirectory);
  const pages = await Promise.all(
    filenames
      .filter((filename) => filename.endsWith(".md") && filename !== "README.md")
      .map(async (filename) => {
        const slug = filename.slice(0, -3);
        const source = await readFile(documentationPath(slug), "utf8");
        const { metadata, content } = parseFrontmatter(source);
        return {
          id: slug,
          slug,
          locale: metadataString(metadata.locale) || "fr",
          title: metadataString(metadata.title) || firstHeading(content),
          summary: metadataString(metadata.summary) || firstParagraph(content),
          content,
          published: metadataBoolean(metadata.published, true),
          sortOrder: Number(metadata.order) || 0,
        } satisfies DocumentationFile;
      }),
  );
  return pages.sort((a, b) => a.sortOrder - b.sortOrder || a.title.localeCompare(b.title, "fr"));
}

export async function getDocumentationFile(slug: string) {
  return (await getDocumentationFiles()).find((page) => page.slug === slug) ?? null;
}

export function serializeDocumentationFile(input: Omit<DocumentationFile, "id">) {
  return [
    "---",
    `title: ${JSON.stringify(input.title)}`,
    `summary: ${JSON.stringify(input.summary)}`,
    `locale: ${JSON.stringify(input.locale)}`,
    `published: ${input.published}`,
    `order: ${input.sortOrder}`,
    "---",
    "",
    input.content.trim(),
    "",
  ].join("\n");
}
