import { asc } from "drizzle-orm";
import { getTranslations } from "next-intl/server";
import { DocumentationManager } from "@/components/admin/documentation-manager";
import { db } from "@/db";
import { documentationPages } from "@/db/schema";

export default async function AdminDocumentationPage() {
  const t = await getTranslations("admin");
  const pages = await db.select().from(documentationPages).orderBy(asc(documentationPages.locale), asc(documentationPages.sortOrder), asc(documentationPages.title));
  return <DocumentationManager pages={pages} labels={{ newPage: t("newDocPage"), noPages: t("noDocPages"), title: t("docTitle"), slug: t("docSlug"), summary: t("docSummary"), content: t("docContent"), language: t("docLanguage"), published: t("docPublished"), order: t("docOrder"), save: t("save"), delete: t("delete"), deleteConfirm: t("deleteDocConfirm"), previewHint: t("docPreviewHint"), livePreview: t("docLivePreview") }} />;
}
