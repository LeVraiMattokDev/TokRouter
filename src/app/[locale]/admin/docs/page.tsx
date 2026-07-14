import { getTranslations } from "next-intl/server";
import { DocumentationManager } from "@/components/admin/documentation-manager";
import { getDocumentationFiles } from "@/lib/documentation";

export default async function AdminDocumentationPage() {
  const t = await getTranslations("admin");
  const pages = await getDocumentationFiles();
  return <DocumentationManager pages={pages} labels={{ newPage: t("newDocPage"), noPages: t("noDocPages"), title: t("docTitle"), slug: t("docSlug"), summary: t("docSummary"), content: t("docContent"), language: t("docLanguage"), published: t("docPublished"), order: t("docOrder"), save: t("save"), delete: t("delete"), deleteConfirm: t("deleteDocConfirm"), previewHint: t("docPreviewHint"), livePreview: t("docLivePreview") }} />;
}
