import { eq, sql } from "drizzle-orm";
import { getTranslations } from "next-intl/server";
import { db } from "@/db";
import { models, providers } from "@/db/schema";
import { ProvidersManager } from "@/components/admin/providers-manager";

export default async function AdminProvidersPage() {
  const t = await getTranslations("admin");

  const rows = await db
    .select({
      id: providers.id,
      name: providers.name,
      baseUrl: providers.baseUrl,
      enabled: providers.enabled,
      modelCount: sql<number>`count(${models.id})::int`,
    })
    .from(providers)
    .leftJoin(models, eq(models.providerId, providers.id))
    .groupBy(providers.id)
    .orderBy(providers.createdAt);

  return (
    <div className="space-y-6">
      <div className="nb-card p-4 bg-blue">
        <p className="text-sm font-medium">{t("providersIntro")}</p>
      </div>
      <ProvidersManager
        providers={rows}
        labels={{
          createProvider: t("createProvider"),
          providerName: t("providerName"),
          providerNamePlaceholder: t("providerNamePlaceholder"),
          baseUrl: t("providerBaseUrl"),
          apiKey: t("providerApiKey"),
          apiKeyPlaceholder: t("providerApiKeyPlaceholder"),
          apiKeyEditPlaceholder: t("providerApiKeyEditPlaceholder"),
          create: t("createProvider"),
          enabled: t("enabled"),
          edit: t("editUser"),
          save: t("save"),
          cancel: t("cancel"),
          delete: t("delete"),
          deleteConfirm: t("deleteProviderConfirm"),
          modelCount: t("providerModelCount"),
          noProviders: t("noProviders"),
          keyStoredNote: t("providerKeyStoredNote"),
        }}
      />
    </div>
  );
}
