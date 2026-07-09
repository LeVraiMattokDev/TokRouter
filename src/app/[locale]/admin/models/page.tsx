import { asc, desc } from "drizzle-orm";
import { getTranslations } from "next-intl/server";
import { db } from "@/db";
import { models } from "@/db/schema";
import { ModelsManager } from "@/components/admin/models-manager";

export default async function AdminModelsPage() {
  const t = await getTranslations("admin");
  const allModels = await db
    .select()
    .from(models)
    .orderBy(desc(models.enabled), asc(models.id));

  return (
    <ModelsManager
      models={allModels.map((m) => ({
        id: m.id,
        name: m.name,
        contextLength: m.contextLength,
        promptPrice: m.promptPrice,
        completionPrice: m.completionPrice,
        enabled: m.enabled,
      }))}
      labels={{ syncModels: t("syncModels"), enabled: t("enabled") }}
    />
  );
}
