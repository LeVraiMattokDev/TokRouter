import { asc, desc, gte, sql } from "drizzle-orm";
import { getTranslations } from "next-intl/server";
import { db } from "@/db";
import { models, usageRecords } from "@/db/schema";
import { ModelsManager } from "@/components/admin/models-manager";
import { daysAgo } from "@/lib/dates";

export default async function AdminModelsPage() {
  const t = await getTranslations("admin");
  const since = daysAgo(30);
  const [allModels, usage] = await Promise.all([
    db.select().from(models).orderBy(desc(models.enabled), asc(models.id)),
    db
      .select({
        modelId: usageRecords.modelId,
        requests: sql<number>`count(*)::int`,
        promptTokens: sql<string>`coalesce(sum(${usageRecords.promptTokens}), 0)`,
        completionTokens: sql<string>`coalesce(sum(${usageRecords.completionTokens}), 0)`,
        costUsd: sql<string>`coalesce(sum(${usageRecords.costUsd}), 0)`,
        creditsCharged: sql<string>`coalesce(sum(${usageRecords.creditsCharged}), 0)`,
      })
      .from(usageRecords)
      .where(gte(usageRecords.createdAt, since))
      .groupBy(usageRecords.modelId),
  ]);

  const usageByModel = new Map(usage.map((u) => [u.modelId, u]));

  return (
    <ModelsManager
      models={allModels.map((m) => {
        const u = usageByModel.get(m.id);
        return {
          id: m.id,
          name: m.name,
          displayName: m.displayName,
          category: m.category,
          contextLength: m.contextLength,
          promptPrice: m.promptPrice,
          completionPrice: m.completionPrice,
          promptCreditPrice: m.promptCreditPrice,
          completionCreditPrice: m.completionCreditPrice,
          chatBaseCredits: m.chatBaseCredits,
          enabled: m.enabled,
          freeTierAccess: m.freeTierAccess,
          requests: u?.requests ?? 0,
          promptTokens: Number(u?.promptTokens ?? 0),
          completionTokens: Number(u?.completionTokens ?? 0),
          costUsd: u?.costUsd ?? "0",
          creditsCharged: u?.creditsCharged ?? "0",
        };
      })}
      labels={{
        syncModels: t("syncModels"),
        enabled: t("enabled"),
        freeTierAccess: t("freeTierAccess"),
        save: t("save"),
        displayName: t("displayName"),
        category: t("modelCategory"),
        modelPricingHelp: t("modelPricingHelp"),
      }}
    />
  );
}
