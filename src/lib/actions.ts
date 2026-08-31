"use server";

import { randomUUID } from "crypto";
import { rename, unlink, writeFile } from "node:fs/promises";
import { revalidatePath } from "next/cache";
import { and, eq, sql, desc, ne } from "drizzle-orm";
import { db } from "@/db";
import {
  changelogEntries,
  conversations,
  models,
  plans,
  providers,
  subscriptions,
  user as userTable,
  session,
  creditTransactions,
  usageRecords,
  apiKeys,
  creditClaimCodes,
  pinllmPlanEntitlements,
  pinllmReleases,
  subprocessors as subprocessorsTable,
} from "@/db/schema";
import { createApiKey, revokeApiKey, type ApiKeyFormat } from "./api-keys";
import {
  ClaimCodeError,
  generateClaimCode,
  normalizeClaimCode,
  redeemClaimCode,
} from "./claim-codes";
import { grantCredits } from "./credits";
import { encryptSecret } from "./crypto";
import { syncModels } from "./openrouter";
import { isDevMode } from "./dev-mode";
import { getSession, isAdmin, requireUser } from "./session";
import { setSetting } from "./settings";
import { runMaintenance } from "./maintenance";
import { isChangelogType } from "./changelog";
import { isSubprocessorCategory } from "./subprocessors";
import { setLastMaintenanceReport } from "./settings";
import {
  ADMIN_FORCED_PREFIX,
  getStripe,
  isAdminForcedSubscription,
  isStripeResourceMissing,
} from "./stripe";
import {
  assertDocumentationSlug,
  documentationPath,
  getDocumentationFile,
  serializeDocumentationFile,
} from "./documentation";
import {
  assertEdition,
  normalizeFeatureCodes,
  type PinllmEdition,
} from "./pinllm-entitlements";
import {
  isPinllmReleasePlatform,
  isValidReleaseVersion,
  MAX_RELEASE_FILE_BYTES,
  storeReleaseFile,
} from "./pinllm-releases";

async function requireAdmin() {
  if (!(await isAdmin())) throw new Error("FORBIDDEN");
}

// ---------------------------------------------------------------------------
// Admin : droits PinLLM
// ---------------------------------------------------------------------------

/**
 * Crée une nouvelle version de mapping. Les plans TokRouter restent des plans
 * de consommation tant qu'une version active n'est pas créée explicitement.
 */
export async function savePinllmPlanEntitlementAction(input: {
  planId: string;
  edition: PinllmEdition;
  featureCodes: string[];
  enabled: boolean;
}) {
  await requireAdmin();
  assertEdition(input.edition);
  const featureCodes = normalizeFeatureCodes(input.featureCodes);
  const admin = await getSession();

  const [plan] = await db
    .select({ id: plans.id })
    .from(plans)
    .where(eq(plans.id, input.planId))
    .limit(1);
  if (!plan) throw new Error("Plan introuvable");

  await db.transaction(async (tx) => {
    const [latest] = await tx
      .select({ version: pinllmPlanEntitlements.version })
      .from(pinllmPlanEntitlements)
      .where(eq(pinllmPlanEntitlements.planId, input.planId))
      .orderBy(desc(pinllmPlanEntitlements.version))
      .limit(1);

    await tx
      .update(pinllmPlanEntitlements)
      .set({ active: false, updatedAt: new Date() })
      .where(
        and(
          eq(pinllmPlanEntitlements.planId, input.planId),
          eq(pinllmPlanEntitlements.active, true),
        ),
      );

    await tx.insert(pinllmPlanEntitlements).values({
      planId: input.planId,
      edition: input.edition,
      featureCodes,
      version: (latest?.version ?? 0) + 1,
      active: input.enabled,
      createdBy: admin?.user.id ?? null,
      updatedAt: new Date(),
    });
  });

  revalidatePath("/admin/pinllm-entitlements");
  revalidatePath("/admin/plans");
}

// ---------------------------------------------------------------------------
// Admin — versions PinLLM (auto-update)
// ---------------------------------------------------------------------------

export async function uploadPinllmReleaseAction(formData: FormData) {
  await requireAdmin();
  const admin = await getSession();

  const platform = String(formData.get("platform") ?? "");
  const version = String(formData.get("version") ?? "").trim();
  const notes = String(formData.get("notes") ?? "").trim();
  const signature = String(formData.get("signature") ?? "").trim();
  const file = formData.get("file");

  if (!isPinllmReleasePlatform(platform)) throw new Error("Plateforme invalide.");
  if (!isValidReleaseVersion(version)) throw new Error("Numéro de version invalide (attendu: 1.2.3).");
  if (!signature) throw new Error("La signature (.sig) est requise.");
  if (!(file instanceof File) || file.size === 0) throw new Error("Fichier d'installation requis.");
  if (file.size > MAX_RELEASE_FILE_BYTES) {
    throw new Error(`Fichier trop volumineux (max ${Math.floor(MAX_RELEASE_FILE_BYTES / (1024 * 1024))} Mo).`);
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const stored = await storeReleaseFile(platform, file.name, buffer);

  await db.transaction(async (tx) => {
    await tx
      .update(pinllmReleases)
      .set({ active: false })
      .where(and(eq(pinllmReleases.platform, platform), eq(pinllmReleases.active, true)));

    await tx.insert(pinllmReleases).values({
      platform,
      version,
      notes,
      fileName: stored.fileName,
      storageKey: stored.storageKey,
      fileSize: stored.fileSize,
      signature,
      active: true,
      createdBy: admin?.user.id ?? null,
    });
  });

  revalidatePath("/admin/pinllm-updates");
}

/** Retire une version publiée sans en republier une autre (rollback d'urgence). */
export async function deactivatePinllmReleaseAction(releaseId: string) {
  await requireAdmin();
  await db
    .update(pinllmReleases)
    .set({ active: false })
    .where(eq(pinllmReleases.id, releaseId));
  revalidatePath("/admin/pinllm-updates");
}

// ---------------------------------------------------------------------------
// Clés API
// ---------------------------------------------------------------------------

export async function createApiKeyAction(
  name: string,
  format: ApiKeyFormat = "openai",
) {
  const user = await requireUser();
  const { getAccessStatus } = await import("./session");
  const { isPaying } = await getAccessStatus(user.id);
  if (!isPaying) throw new Error("Vous devez disposer d'un abonnement actif ou d'un solde de crédits pour créer des clés API.");

  const trimmed = name.trim().slice(0, 60) || "Ma clé";
  const { key } = await createApiKey(user.id, trimmed, format);
  revalidatePath("/settings");
  return { key };
}

export async function revokeApiKeyAction(keyId: string) {
  const user = await requireUser();
  await revokeApiKey(user.id, keyId);
  revalidatePath("/settings");
}

// ---------------------------------------------------------------------------
// Conversations
// ---------------------------------------------------------------------------

export async function deleteConversationAction(conversationId: string) {
  const user = await requireUser();
  await db
    .delete(conversations)
    .where(
      and(
        eq(conversations.id, conversationId),
        eq(conversations.userId, user.id),
      ),
    );
  revalidatePath("/chat");
}

// ---------------------------------------------------------------------------
// Admin — modèles
// ---------------------------------------------------------------------------

export async function syncModelsAction() {
  await requireAdmin();
  const count = await syncModels();
  revalidatePath("/admin/models");
  return { count };
}

export async function setModelEnabledAction(modelId: string, enabled: boolean) {
  await requireAdmin();
  await db
    .update(models)
    .set({ enabled, updatedAt: new Date() })
    .where(eq(models.id, modelId));
  revalidatePath("/admin/models");
}

export async function setModelFreeTierAccessAction(modelId: string, freeTierAccess: boolean) {
  await requireAdmin();
  await db
    .update(models)
    .set({ freeTierAccess, updatedAt: new Date() })
    .where(eq(models.id, modelId));
  revalidatePath("/admin/models");
}

function nullablePrice(value: string | number | null | undefined) {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) throw new Error("Prix invalide");
  return n.toFixed(8);
}

export async function updateModelBillingAction(input: {
  modelId: string;
  displayName?: string;
  category?: string;
  promptCreditPrice?: string;
  completionCreditPrice?: string;
  chatBaseCredits?: string;
  supportsImages?: boolean;
  supportsTools?: boolean;
  /** Alias public exposé/accepté par l'API à la place de l'id réel — voir models.apiAlias. Chaîne vide = retire l'alias. */
  apiAlias?: string;
}) {
  await requireAdmin();
  const displayName = input.displayName?.trim().slice(0, 120) || null;
  const category = input.category?.trim().slice(0, 60) || null;
  const [existing] = await db
    .select({ providerId: models.providerId })
    .from(models)
    .where(eq(models.id, input.modelId))
    .limit(1);

  let apiAlias: string | null | undefined;
  if (input.apiAlias !== undefined) {
    apiAlias = input.apiAlias.trim().slice(0, 120) || null;
    if (apiAlias) {
      const [collision] = await db
        .select({ id: models.id })
        .from(models)
        .where(eq(models.apiAlias, apiAlias))
        .limit(1);
      if (collision && collision.id !== input.modelId) {
        throw new Error(`L'alias "${apiAlias}" est déjà utilisé par le modèle "${collision.id}".`);
      }
    }
  }

  await db
    .update(models)
    .set({
      displayName,
      category,
      promptCreditPrice: nullablePrice(input.promptCreditPrice),
      completionCreditPrice: nullablePrice(input.completionCreditPrice),
      chatBaseCredits: nullablePrice(input.chatBaseCredits),
      // Les capacités (vision, tools) d'un modèle synchronisé OpenRouter
      // viennent de données vérifiées (voir syncModels) : seul un modèle de
      // fournisseur personnalisé, qui n'a pas cette donnée, peut être réglé
      // à la main.
      ...(existing?.providerId && input.supportsImages !== undefined
        ? { supportsImages: input.supportsImages }
        : {}),
      ...(existing?.providerId && input.supportsTools !== undefined
        ? { supportsTools: input.supportsTools }
        : {}),
      ...(apiAlias !== undefined ? { apiAlias } : {}),
      updatedAt: new Date(),
    })
    .where(eq(models.id, input.modelId));
  revalidatePath("/admin/models");
  revalidatePath("/chat");
}

export async function deleteCustomModelAction(modelId: string) {
  await requireAdmin();
  const [model] = await db
    .select({ providerId: models.providerId })
    .from(models)
    .where(eq(models.id, modelId))
    .limit(1);
  if (!model) throw new Error("Modèle introuvable");
  // Un modèle synchronisé OpenRouter n'a pas vocation à être supprimé (il
  // réapparaîtrait à la prochaine synchro) : seuls les modèles de
  // fournisseurs personnalisés, ajoutés à la main, sont supprimables.
  if (!model.providerId) {
    throw new Error("Seuls les modèles de fournisseurs personnalisés peuvent être supprimés.");
  }
  await db.delete(models).where(eq(models.id, modelId));
  revalidatePath("/admin/models");
  revalidatePath("/admin/providers");
  revalidatePath("/chat");
}

// ---------------------------------------------------------------------------
// Admin — fournisseurs personnalisés
// ---------------------------------------------------------------------------

function validateProviderInput(input: { name: string; baseUrl: string }) {
  const name = input.name.trim().slice(0, 120);
  if (!name) throw new Error("Nom requis");
  let baseUrl: string;
  try {
    const url = new URL(input.baseUrl.trim());
    if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error();
    baseUrl = url.toString().replace(/\/+$/, "");
  } catch {
    throw new Error("URL de base invalide (ex: https://api.openai.com/v1)");
  }
  return { name, baseUrl };
}

export async function createProviderAction(input: {
  name: string;
  baseUrl: string;
  apiKey: string;
}) {
  await requireAdmin();
  const { name, baseUrl } = validateProviderInput(input);
  const apiKey = input.apiKey.trim();
  if (!apiKey) throw new Error("Clé API requise");
  const [row] = await db
    .insert(providers)
    .values({ name, baseUrl, apiKeyEncrypted: encryptSecret(apiKey) })
    .returning({ id: providers.id, name: providers.name, baseUrl: providers.baseUrl });
  revalidatePath("/admin/providers");
  return row;
}

export async function updateProviderAction(input: {
  id: string;
  name: string;
  baseUrl: string;
  /** Laisser vide pour conserver la clé actuelle. */
  apiKey?: string;
}) {
  await requireAdmin();
  const { name, baseUrl } = validateProviderInput(input);
  await db
    .update(providers)
    .set({
      name,
      baseUrl,
      ...(input.apiKey?.trim() ? { apiKeyEncrypted: encryptSecret(input.apiKey.trim()) } : {}),
      updatedAt: new Date(),
    })
    .where(eq(providers.id, input.id));
  revalidatePath("/admin/providers");
}

export async function setProviderEnabledAction(id: string, enabled: boolean) {
  await requireAdmin();
  await db.update(providers).set({ enabled, updatedAt: new Date() }).where(eq(providers.id, id));
  revalidatePath("/admin/providers");
}

export async function deleteProviderAction(id: string) {
  await requireAdmin();
  const [stillUsed] = await db
    .select({ id: models.id })
    .from(models)
    .where(eq(models.providerId, id))
    .limit(1);
  if (stillUsed) {
    throw new Error(
      "Des modèles utilisent encore ce fournisseur : supprimez-les ou changez leur fournisseur d'abord.",
    );
  }
  await db.delete(providers).where(eq(providers.id, id));
  revalidatePath("/admin/providers");
}

export async function createCustomModelAction(input: {
  id: string;
  providerId: string;
  name: string;
  category?: string;
  contextLength?: string;
  promptCreditPrice: string;
  completionCreditPrice: string;
  chatBaseCredits?: string;
  supportsImages: boolean;
  supportsTools: boolean;
}) {
  await requireAdmin();
  const id = input.id.trim();
  if (!id) throw new Error("Identifiant de modèle requis (ex: gpt-4o)");
  const name = input.name.trim().slice(0, 120) || id;
  const [provider] = await db
    .select({ id: providers.id })
    .from(providers)
    .where(eq(providers.id, input.providerId))
    .limit(1);
  if (!provider) throw new Error("Fournisseur introuvable");

  // Un modèle de fournisseur personnalisé n'a pas de coût OpenRouter en
  // repli : un tarif crédits explicite est obligatoire pour ne jamais
  // facturer 0 par erreur (voir calculateCredits dans lib/openrouter.ts).
  const promptCreditPrice = nullablePrice(input.promptCreditPrice);
  const completionCreditPrice = nullablePrice(input.completionCreditPrice);
  if (promptCreditPrice === null || completionCreditPrice === null) {
    throw new Error("Les prix d'entrée et de sortie (crédits/M) sont obligatoires pour un modèle personnalisé.");
  }

  const [existing] = await db.select({ id: models.id }).from(models).where(eq(models.id, id)).limit(1);
  if (existing) throw new Error(`L'identifiant "${id}" est déjà utilisé par un autre modèle.`);

  await db.insert(models).values({
    id,
    name,
    category: input.category?.trim().slice(0, 60) || null,
    contextLength: input.contextLength ? Math.round(Number(input.contextLength)) || null : null,
    promptCreditPrice,
    completionCreditPrice,
    chatBaseCredits: nullablePrice(input.chatBaseCredits),
    supportsImages: input.supportsImages,
    supportsTools: input.supportsTools,
    providerId: input.providerId,
    enabled: false,
    freeTierAccess: false,
  });
  revalidatePath("/admin/models");
  revalidatePath("/admin/providers");
}

// ---------------------------------------------------------------------------
// Admin — documentation
// ---------------------------------------------------------------------------

function validateDocumentation(input: {
  title: string;
  slug: string;
  summary: string;
  content: string;
  locale: string;
  sortOrder: number;
}) {
  const title = input.title.trim().slice(0, 120);
  const slug = input.slug.trim().toLowerCase();
  const summary = input.summary.trim().slice(0, 500);
  const content = input.content.trim();
  const locale = input.locale === "en" ? "en" : "fr";
  if (!title) throw new Error("Titre requis");
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    throw new Error("Slug invalide : utilisez des minuscules, chiffres et tirets");
  }
  if (!content) throw new Error("Le contenu est requis");
  if (!Number.isFinite(input.sortOrder)) throw new Error("Ordre invalide");
  return { title, slug, summary, content, locale, sortOrder: Math.round(input.sortOrder) };
}

export async function createDocumentationPageAction(locale: "fr" | "en" = "fr") {
  await requireAdmin();
  const slug = `nouvelle-page-${randomUUID().slice(0, 8)}`;
  const page = {
    id: slug,
    slug,
    locale,
    title: locale === "fr" ? "Nouvelle page" : "New page",
    summary: "",
    content: locale === "fr" ? "# Nouvelle page\n\nÉcrivez votre documentation ici." : "# New page\n\nWrite your documentation here.",
    published: false,
    sortOrder: 0,
  };
  await writeFile(documentationPath(slug), serializeDocumentationFile(page), "utf8");
  revalidatePath("/admin/docs");
  revalidatePath("/docs");
  return page;
}

export async function updateDocumentationPageAction(input: {
  id: string;
  title: string;
  slug: string;
  summary: string;
  content: string;
  locale: string;
  published: boolean;
  sortOrder: number;
}) {
  await requireAdmin();
  const values = validateDocumentation(input);
  const oldSlug = assertDocumentationSlug(input.id);
  if (oldSlug !== values.slug && await getDocumentationFile(values.slug)) {
    throw new Error("Ce slug est déjà utilisé");
  }
  if (oldSlug !== values.slug) await rename(documentationPath(oldSlug), documentationPath(values.slug));
  await writeFile(
    documentationPath(values.slug),
    serializeDocumentationFile({ ...values, published: input.published }),
    "utf8",
  );
  revalidatePath("/admin/docs");
  revalidatePath("/docs");
  revalidatePath(`/docs/${values.slug}`);
}

export async function deleteDocumentationPageAction(id: string) {
  await requireAdmin();
  await unlink(documentationPath(id));
  revalidatePath("/admin/docs");
  revalidatePath("/docs");
}

// ---------------------------------------------------------------------------
// Admin — paramètres
// ---------------------------------------------------------------------------

export async function setMarginAction(marginPercent: number) {
  await requireAdmin();
  if (!Number.isFinite(marginPercent) || marginPercent < 0) {
    throw new Error("Marge invalide");
  }
  await setSetting("margin_percent", String(marginPercent));
  revalidatePath("/admin/settings");
}

export async function setTopupRateAction(centsPerCredit: number) {
  await requireAdmin();
  if (!Number.isFinite(centsPerCredit) || centsPerCredit <= 0) {
    throw new Error("Taux invalide");
  }
  await setSetting("topup_cents_per_credit", String(Math.round(centsPerCredit)));
  revalidatePath("/admin/settings");
}

export async function setChatBaseCreditsAction(credits: number) {
  await requireAdmin();
  if (!Number.isFinite(credits) || credits < 0) {
    throw new Error("Prix de base invalide");
  }
  await setSetting("chat_base_credits", credits.toFixed(8));
  revalidatePath("/admin/models");
  revalidatePath("/admin/settings");
}

export async function setFreeTierCharLimitAction(limit: number) {
  await requireAdmin();
  if (!Number.isFinite(limit) || limit < 1) {
    throw new Error("Limite de caractères invalide");
  }
  await setSetting("free_tier_char_limit", String(Math.round(limit)));
  revalidatePath("/admin/settings");
}

export async function setFreeTierMsgLimitAction(limit: number) {
  await requireAdmin();
  if (!Number.isFinite(limit) || limit < 0) {
    throw new Error("Limite de messages invalide");
  }
  await setSetting("free_tier_msg_limit", String(Math.round(limit)));
  revalidatePath("/admin/settings");
}

export async function setApiRateLimitAction(limit: number) {
  await requireAdmin();
  if (!Number.isFinite(limit) || limit < 1) {
    throw new Error("Limite de débit invalide");
  }
  await setSetting("api_rate_limit_per_minute", String(Math.round(limit)));
  revalidatePath("/admin/settings");
  revalidatePath("/models");
}

export async function setStatusIncidentAction(message: string) {
  await requireAdmin();
  await setSetting("status_incident_message", message.trim().slice(0, 500));
  revalidatePath("/admin/settings");
  revalidatePath("/status");
}

// ---------------------------------------------------------------------------
// Admin — changelog public
// ---------------------------------------------------------------------------

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function requireText(value: string, label: string, max = 2000): string {
  const trimmed = value.trim();
  if (trimmed.length === 0) throw new Error(`${label} est obligatoire.`);
  return trimmed.slice(0, max);
}

export type ChangelogInput = {
  entryDate: string;
  type: string;
  titleFr: string;
  titleEn: string;
  descriptionFr: string;
  descriptionEn: string;
  published: boolean;
};

function normalizeChangelogInput(input: ChangelogInput) {
  if (!ISO_DATE.test(input.entryDate)) {
    throw new Error("Date invalide : attendu AAAA-MM-JJ.");
  }
  if (!isChangelogType(input.type)) {
    throw new Error("Type invalide : feature, fix ou breaking.");
  }
  return {
    entryDate: input.entryDate,
    type: input.type,
    titleFr: requireText(input.titleFr, "Le titre français", 200),
    titleEn: requireText(input.titleEn, "Le titre anglais", 200),
    descriptionFr: requireText(input.descriptionFr, "La description française"),
    descriptionEn: requireText(input.descriptionEn, "La description anglaise"),
    published: input.published,
    updatedAt: new Date(),
  };
}

export async function createChangelogEntryAction(input: ChangelogInput) {
  await requireAdmin();
  await db.insert(changelogEntries).values(normalizeChangelogInput(input));
  revalidatePath("/admin/changelog");
  revalidatePath("/changelog");
}

export async function updateChangelogEntryAction(id: string, input: ChangelogInput) {
  await requireAdmin();
  await db
    .update(changelogEntries)
    .set(normalizeChangelogInput(input))
    .where(eq(changelogEntries.id, id));
  revalidatePath("/admin/changelog");
  revalidatePath("/changelog");
}

export async function deleteChangelogEntryAction(id: string) {
  await requireAdmin();
  await db.delete(changelogEntries).where(eq(changelogEntries.id, id));
  revalidatePath("/admin/changelog");
  revalidatePath("/changelog");
}

// ---------------------------------------------------------------------------
// Admin — registre des sous-traitants (/providers)
// ---------------------------------------------------------------------------

export type SubprocessorInput = {
  name: string;
  category: string;
  roleFr: string;
  roleEn: string;
  dataSharedFr: string;
  dataSharedEn: string;
  /** Vide = information non confirmée, affichée « non communiqué ». */
  region: string;
  retentionPolicy: string;
  policyUrl: string;
  sortOrder: number;
};

function normalizeSubprocessorInput(input: SubprocessorInput) {
  if (!isSubprocessorCategory(input.category)) {
    throw new Error("Catégorie invalide : payment, ai-inference, hosting ou email.");
  }
  const policyUrl = input.policyUrl.trim();
  if (policyUrl && !/^https:\/\//.test(policyUrl)) {
    throw new Error("L'URL de la politique doit commencer par https://.");
  }
  return {
    name: requireText(input.name, "Le nom", 200),
    category: input.category,
    roleFr: requireText(input.roleFr, "Le rôle en français", 500),
    roleEn: requireText(input.roleEn, "Le rôle en anglais", 500),
    dataSharedFr: requireText(input.dataSharedFr, "Les données partagées (français)"),
    dataSharedEn: requireText(input.dataSharedEn, "Les données partagées (anglais)"),
    region: input.region.trim().slice(0, 500),
    retentionPolicy: input.retentionPolicy.trim().slice(0, 500),
    policyUrl: policyUrl || null,
    sortOrder: Number.isFinite(input.sortOrder) ? Math.round(input.sortOrder) : 0,
    updatedAt: new Date(),
  };
}

export async function createSubprocessorAction(input: SubprocessorInput) {
  await requireAdmin();
  await db.insert(subprocessorsTable).values(normalizeSubprocessorInput(input));
  revalidatePath("/admin/subprocessors");
  revalidatePath("/providers");
}

export async function updateSubprocessorAction(id: string, input: SubprocessorInput) {
  await requireAdmin();
  await db
    .update(subprocessorsTable)
    .set(normalizeSubprocessorInput(input))
    .where(eq(subprocessorsTable.id, id));
  revalidatePath("/admin/subprocessors");
  revalidatePath("/providers");
}

export async function deleteSubprocessorAction(id: string) {
  await requireAdmin();
  await db.delete(subprocessorsTable).where(eq(subprocessorsTable.id, id));
  revalidatePath("/admin/subprocessors");
  revalidatePath("/providers");
}

// ---------------------------------------------------------------------------
// Admin — conservation des données et maintenance
// ---------------------------------------------------------------------------

/**
 * Durées de conservation. La politique de confidentialité publique lit les
 * mêmes réglages : modifier une durée ici change à la fois ce qui est annoncé
 * et ce qui est réellement purgé.
 */
export async function setRetentionMonthsAction(input: {
  conversationMonths: number;
  usageMonths: number;
  technicalMonths: number;
  billingMonths: number;
}) {
  await requireAdmin();
  const entries: [string, number][] = [
    ["retention_conversation_months", input.conversationMonths],
    ["retention_usage_months", input.usageMonths],
    ["retention_technical_months", input.technicalMonths],
    ["retention_billing_months", input.billingMonths],
  ];
  for (const [key, value] of entries) {
    if (!Number.isFinite(value) || value < 1 || value > 600) {
      throw new Error("Durée invalide : indiquez un nombre de mois entre 1 et 600.");
    }
    await setSetting(key, String(Math.round(value)));
  }
  revalidatePath("/admin/maintenance");
  revalidatePath("/legal/privacy");
}

/**
 * Lance immédiatement les travaux de maintenance. Le planificateur externe
 * (`/api/cron/maintenance`) reste le déclencheur normal ; ce bouton sert à
 * vérifier le comportement et à rattraper un planificateur en panne.
 */
export async function runMaintenanceAction() {
  await requireAdmin();
  const report = await runMaintenance();
  await setLastMaintenanceReport(report);
  revalidatePath("/admin/maintenance");
  revalidatePath("/admin/users");
  revalidatePath("/admin/models");
  return report;
}

// ---------------------------------------------------------------------------
// Admin — plans (crée aussi le produit + prix Stripe)
// ---------------------------------------------------------------------------

export async function createPlanAction(input: {
  name: string;
  description?: string;
  priceEuros: number;
  creditsPerMonth: number;
}) {
  await requireAdmin();
  const { name, description, priceEuros, creditsPerMonth } = input;
  if (!name.trim() || priceEuros <= 0 || creditsPerMonth <= 0) {
    throw new Error("Plan invalide");
  }

  // Mode dev : pas de produit Stripe, identifiants factices
  let stripeProductId = `dev_product_${Date.now()}`;
  let stripePriceId = `dev_price_${Date.now()}`;
  if (!isDevMode()) {
    const product = await getStripe().products.create({
      name: `TokRouter — ${name.trim()}`,
      description: description?.trim() || undefined,
    });
    const price = await getStripe().prices.create({
      product: product.id,
      unit_amount: Math.round(priceEuros * 100),
      currency: "eur",
      recurring: { interval: "month" },
    });
    stripeProductId = product.id;
    stripePriceId = price.id;
  }

  await db.insert(plans).values({
    name: name.trim(),
    description: description?.trim() || null,
    priceCents: Math.round(priceEuros * 100),
    creditsPerMonth: creditsPerMonth.toFixed(8),
    stripeProductId,
    stripePriceId,
  });
  revalidatePath("/admin/plans");
  revalidatePath("/subscribe");
  revalidatePath("/pricing");
}

export async function setPlanActiveAction(planId: string, active: boolean) {
  await requireAdmin();
  await db.update(plans).set({ active }).where(eq(plans.id, planId));
  revalidatePath("/admin/plans");
  revalidatePath("/subscribe");
  revalidatePath("/pricing");
}

export async function updatePlanAction(input: {
  planId: string;
  name: string;
  description?: string;
  priceEuros: number;
  creditsPerMonth: number;
  active: boolean;
}) {
  await requireAdmin();
  const name = input.name.trim();
  const description = input.description?.trim() || null;
  if (!name || input.priceEuros <= 0 || input.creditsPerMonth <= 0) {
    throw new Error("Plan invalide");
  }

  const [plan] = await db
    .select()
    .from(plans)
    .where(eq(plans.id, input.planId))
    .limit(1);
  if (!plan) throw new Error("Plan introuvable");

  const nextPriceCents = Math.round(input.priceEuros * 100);
  let stripeProductId = plan.stripeProductId;
  let stripePriceId = plan.stripePriceId;

  if (!isDevMode()) {
    let productMissing = false;
    try {
      await getStripe().products.update(plan.stripeProductId, {
        name: `TokRouter — ${name}`,
        description: description || undefined,
        active: input.active,
      });
    } catch (err) {
      if (!isStripeResourceMissing(err)) throw err;
      // Le produit référencé n'existe plus côté Stripe (ex : identifiant issu
      // d'un autre mode test/live) : on recrée le produit et le prix à neuf.
      productMissing = true;
    }

    if (productMissing) {
      const product = await getStripe().products.create({
        name: `TokRouter — ${name}`,
        description: description || undefined,
      });
      const price = await getStripe().prices.create({
        product: product.id,
        unit_amount: nextPriceCents,
        currency: plan.currency,
        recurring: { interval: "month" },
      });
      stripeProductId = product.id;
      stripePriceId = price.id;
    } else {
      let priceValid = false;
      if (nextPriceCents === plan.priceCents) {
        try {
          const price = await getStripe().prices.retrieve(plan.stripePriceId);
          priceValid = price.active && price.product === plan.stripeProductId;
        } catch (err) {
          if (!isStripeResourceMissing(err)) throw err;
        }
      }
      if (!priceValid) {
        const price = await getStripe().prices.create({
          product: plan.stripeProductId,
          unit_amount: nextPriceCents,
          currency: plan.currency,
          recurring: { interval: "month" },
        });
        stripePriceId = price.id;
      }
    }
  }

  await db
    .update(plans)
    .set({
      name,
      description,
      priceCents: nextPriceCents,
      creditsPerMonth: input.creditsPerMonth.toFixed(8),
      active: input.active,
      stripeProductId,
      stripePriceId,
    })
    .where(eq(plans.id, input.planId));
  revalidatePath("/admin/plans");
  revalidatePath("/subscribe");
  revalidatePath("/pricing");
}

export async function deletePlanAction(planId: string) {
  await requireAdmin();
  const [[plan], [usage]] = await Promise.all([
    db.select().from(plans).where(eq(plans.id, planId)).limit(1),
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(subscriptions)
      .where(eq(subscriptions.planId, planId)),
  ]);
  if (!plan) throw new Error("Plan introuvable");
  if (usage.n > 0) {
    throw new Error("Impossible de supprimer un plan avec des abonnements");
  }

  if (!isDevMode()) {
    try {
      await getStripe().products.update(plan.stripeProductId, { active: false });
    } catch (err) {
      // Le produit n'existe déjà plus côté Stripe : rien à désactiver.
      if (!isStripeResourceMissing(err)) throw err;
    }
  }

  await db.delete(plans).where(eq(plans.id, planId));
  revalidatePath("/admin/plans");
  revalidatePath("/subscribe");
  revalidatePath("/pricing");
}

// ---------------------------------------------------------------------------
// Admin — utilisateurs
// ---------------------------------------------------------------------------

export async function setUserRoleAction(userId: string, role: "user" | "admin") {
  await requireAdmin();
  const session = await getSession();
  if (session?.user.id === userId) throw new Error("Impossible sur soi-même");
  await db.update(userTable).set({ role }).where(eq(userTable.id, userId));
  revalidatePath("/admin/users");
}

export async function updateUserAction(input: {
  userId: string;
  name: string;
  email: string;
}) {
  await requireAdmin();
  const name = input.name.trim();
  const email = input.email.trim().toLowerCase();
  if (!name || name.length > 100) throw new Error("Nom invalide");
  if (!/^\S+@\S+\.\S+$/.test(email)) throw new Error("Adresse e-mail invalide");

  const [target] = await db
    .select({ id: userTable.id, email: userTable.email })
    .from(userTable)
    .where(eq(userTable.id, input.userId))
    .limit(1);
  if (!target) throw new Error("Utilisateur introuvable");

  const [emailOwner] = await db
    .select({ id: userTable.id })
    .from(userTable)
    .where(and(eq(userTable.email, email), ne(userTable.id, input.userId)))
    .limit(1);
  if (emailOwner) throw new Error("Cette adresse e-mail est déjà utilisée");

  await db
    .update(userTable)
    .set({
      name,
      email,
      // Une adresse modifiée par un admin doit être vérifiée à nouveau.
      emailVerified: target.email === email ? undefined : false,
      updatedAt: new Date(),
    })
    .where(eq(userTable.id, input.userId));
  revalidatePath("/admin/users");
}

/**
 * Désactivation réversible (14 jours) partagée par la suppression admin et la
 * suppression en self-service : coupe la facturation Stripe, révoque les
 * sessions et les clés API, sans jamais effacer les données immédiatement.
 */
async function scheduleAccountDeletion(userId: string) {
  const [activeSubscription] = await db
    .select()
    .from(subscriptions)
    .where(
      and(
        eq(subscriptions.userId, userId),
        sql`${subscriptions.status} in ('active', 'trialing')`,
      ),
    )
    .limit(1);

  // On arrête aussi la facturation : désactiver un compte ne doit jamais
  // laisser un abonnement Stripe se renouveler en arrière-plan.
  if (
    activeSubscription &&
    !isDevMode() &&
    !isAdminForcedSubscription(activeSubscription.stripeSubscriptionId)
  ) {
    await getStripe().subscriptions.cancel(activeSubscription.stripeSubscriptionId);
  }

  const deletionScheduledFor = new Date();
  deletionScheduledFor.setDate(deletionScheduledFor.getDate() + 14);

  await db.transaction(async (tx) => {
    await tx
      .update(userTable)
      .set({ deletionScheduledFor, updatedAt: new Date() })
      .where(eq(userTable.id, userId));
    await tx.delete(session).where(eq(session.userId, userId));
    await tx
      .update(apiKeys)
      .set({ revokedAt: new Date() })
      .where(eq(apiKeys.userId, userId));
    if (activeSubscription) {
      await tx
        .update(subscriptions)
        .set({ status: "canceled", cancelAtPeriodEnd: true, updatedAt: new Date() })
        .where(eq(subscriptions.id, activeSubscription.id));
    }
  });

  return deletionScheduledFor;
}

export async function scheduleUserDeletionAction(userId: string) {
  await requireAdmin();
  const currentSession = await getSession();
  if (currentSession?.user.id === userId) {
    throw new Error("Impossible de supprimer son propre compte");
  }

  const [target] = await db
    .select({ id: userTable.id, role: userTable.role })
    .from(userTable)
    .where(eq(userTable.id, userId))
    .limit(1);
  if (!target) throw new Error("Utilisateur introuvable");
  if (target.role === "admin") {
    throw new Error("Retirez d'abord le rôle administrateur de ce compte");
  }

  await scheduleAccountDeletion(userId);
  revalidatePath("/admin/users");
}

/**
 * Suppression de compte demandée par l'utilisateur lui-même (RGPD, droit à
 * l'effacement) : même mécanisme réversible (14 jours) que la désactivation
 * admin, pour ne garder qu'un seul chemin de suppression dans le code.
 */
export async function deleteOwnAccountAction() {
  const user = await requireUser();
  if (user.role === "admin") {
    throw new Error(
      "Retirez d'abord votre rôle administrateur avant de supprimer votre compte.",
    );
  }

  // Une équipe sans propriétaire est une impasse : lui seul peut transférer la
  // propriété, changer d'offre ou résilier (`teamCan.manageBilling` et
  // `manageTeam` exigent « owner »). Son compte anonymisé au bout de 14 jours,
  // l'équipe gardait sa cagnotte, ses membres et surtout son abonnement Stripe
  // actif, que plus personne n'avait le droit d'arrêter. Même logique que le
  // garde sur le rôle administrateur juste au-dessus : on refuse et on dit quoi
  // faire d'abord, plutôt que de laisser créer une situation irréparable.
  const { getTeamMembership } = await import("./teams");
  const membership = await getTeamMembership(user.id);
  if (membership?.role === "owner") {
    throw new Error(
      `Vous êtes propriétaire de l'équipe « ${membership.teamName} ». Transférez la propriété à un autre membre, ou supprimez l'équipe, avant de supprimer votre compte.`,
    );
  }

  const deletionScheduledFor = await scheduleAccountDeletion(user.id);
  revalidatePath("/settings");
  return { deletionScheduledFor: deletionScheduledFor.toISOString() };
}

export async function restoreUserAction(userId: string) {
  await requireAdmin();
  const [target] = await db
    .select({ deletionScheduledFor: userTable.deletionScheduledFor })
    .from(userTable)
    .where(eq(userTable.id, userId))
    .limit(1);
  if (!target) throw new Error("Utilisateur introuvable");
  if (!target.deletionScheduledFor || target.deletionScheduledFor <= new Date()) {
    throw new Error("La période de restauration de 14 jours est expirée");
  }
  await db
    .update(userTable)
    .set({ deletionScheduledFor: null, updatedAt: new Date() })
    .where(eq(userTable.id, userId));
  revalidatePath("/admin/users");
}

export async function adjustCreditsAction(userId: string, amount: number) {
  await requireAdmin();
  if (!Number.isFinite(amount) || amount === 0) throw new Error("Montant invalide");
  await grantCredits({
    userId,
    amount,
    type: "adjustment",
    description: "Ajustement manuel (admin)",
  });
  revalidatePath("/admin/users");
}

export async function resetCreditsAction(userId: string) {
  await requireAdmin();
  const [user] = await db
    .select()
    .from(userTable)
    .where(eq(userTable.id, userId))
    .limit(1);
  if (!user) throw new Error("Utilisateur introuvable");
  const balance = Number(user.creditBalance);
  if (balance === 0) return;
  await grantCredits({
    userId,
    amount: -balance,
    type: "adjustment",
    description: "Remise à zéro (admin)",
  });
  revalidatePath("/admin/users");
}

export async function getUserLogsAction(userId: string) {
  await requireAdmin();

  // 1. Sessions (IP / User Agent)
  const sessionsList = await db
    .select({
      ipAddress: session.ipAddress,
      userAgent: session.userAgent,
      createdAt: session.createdAt,
    })
    .from(session)
    .where(eq(session.userId, userId))
    .orderBy(desc(session.createdAt))
    .limit(10);

  // 2. Usage (Request logs)
  const usageList = await db
    .select({
      id: usageRecords.id,
      modelId: usageRecords.modelId,
      source: usageRecords.source,
      promptTokens: usageRecords.promptTokens,
      completionTokens: usageRecords.completionTokens,
      creditsCharged: usageRecords.creditsCharged,
      createdAt: usageRecords.createdAt,
    })
    .from(usageRecords)
    .where(eq(usageRecords.userId, userId))
    .orderBy(desc(usageRecords.createdAt))
    .limit(10);

  // 3. Transactions (Credit history)
  const transactionsList = await db
    .select({
      id: creditTransactions.id,
      amount: creditTransactions.amount,
      type: creditTransactions.type,
      description: creditTransactions.description,
      createdAt: creditTransactions.createdAt,
    })
    .from(creditTransactions)
    .where(eq(creditTransactions.userId, userId))
    .orderBy(desc(creditTransactions.createdAt))
    .limit(10);

  return {
    sessions: sessionsList.map(s => ({
      ipAddress: s.ipAddress ?? "—",
      userAgent: s.userAgent ?? "—",
      createdAt: s.createdAt.toISOString(),
    })),
    usage: usageList.map(u => ({
      id: u.id,
      modelId: u.modelId,
      source: u.source,
      tokens: u.promptTokens + u.completionTokens,
      creditsCharged: Number(u.creditsCharged).toFixed(4),
      createdAt: u.createdAt.toISOString(),
    })),
    transactions: transactionsList.map(t => ({
      id: t.id,
      amount: Number(t.amount).toFixed(4),
      type: t.type,
      description: t.description ?? "—",
      createdAt: t.createdAt.toISOString(),
    })),
  };
}

export async function forceUserPlanAction(
  userId: string,
  planId: string | null,
) {
  await requireAdmin();

  if (!planId) {
    // Delete the subscription to set it to "None"
    await db.delete(subscriptions).where(eq(subscriptions.userId, userId));
    await db.delete(apiKeys).where(eq(apiKeys.userId, userId));
  } else {
    const [plan] = await db.select().from(plans).where(eq(plans.id, planId)).limit(1);
    if (!plan) throw new Error("Plan introuvable");

    const oneMonthFromNow = new Date();
    oneMonthFromNow.setMonth(oneMonthFromNow.getMonth() + 1);

    // Check if subscription exists
    const [sub] = await db
      .select()
      .from(subscriptions)
      .where(eq(subscriptions.userId, userId))
      .limit(1);

    if (sub) {
      await db
        .update(subscriptions)
        .set({
          planId,
          status: "active",
          cancelAtPeriodEnd: false,
          currentPeriodEnd: oneMonthFromNow,
          updatedAt: new Date(),
        })
        .where(eq(subscriptions.id, sub.id));
    } else {
      await db.insert(subscriptions).values({
        userId,
        planId,
        stripeSubscriptionId: `${ADMIN_FORCED_PREFIX}${randomUUID()}`,
        status: "active",
        cancelAtPeriodEnd: false,
        currentPeriodEnd: oneMonthFromNow,
      });
    }

    // Crédite immédiatement les crédits mensuels du plan attribué.
    await grantCredits({
      userId,
      amount: Number(plan.creditsPerMonth),
      description: `Crédits mensuels — plan ${plan.name} (attribué par un admin)`,
      ref: `admin_force:${userId}:${planId}:${Date.now()}`,
    });
  }

  revalidatePath("/admin/users");
}

// ---------------------------------------------------------------------------
// Admin — codes de réclamation de crédits
// ---------------------------------------------------------------------------

export async function createClaimCodeAction(input: {
  code?: string;
  credits: number;
  maxRedemptions?: number | null;
  expiresInDays?: number | null;
}) {
  await requireAdmin();
  const admin = await getSession();

  if (!Number.isFinite(input.credits) || input.credits <= 0) {
    throw new Error("Montant de crédits invalide");
  }

  let maxRedemptions: number | null = null;
  if (input.maxRedemptions != null) {
    if (!Number.isFinite(input.maxRedemptions) || input.maxRedemptions < 1) {
      throw new Error("Limite de réclamations invalide");
    }
    maxRedemptions = Math.round(input.maxRedemptions);
  }

  let expiresAt: Date | null = null;
  if (input.expiresInDays != null) {
    if (!Number.isFinite(input.expiresInDays) || input.expiresInDays <= 0) {
      throw new Error("Durée d'expiration invalide");
    }
    expiresAt = new Date(Date.now() + input.expiresInDays * 24 * 3600 * 1000);
  }

  const requestedCode = input.code?.trim() ? normalizeClaimCode(input.code) : null;
  if (requestedCode && !/^[A-Z0-9-]{4,40}$/.test(requestedCode)) {
    throw new Error("Code invalide : lettres, chiffres et tirets uniquement (4 à 40 caractères)");
  }

  const credits = input.credits.toFixed(8);
  const createdBy = admin?.user.id ?? null;

  for (let attempt = 0; attempt < 5; attempt++) {
    const code = requestedCode ?? generateClaimCode();
    const inserted = await db
      .insert(creditClaimCodes)
      .values({ code, credits, maxRedemptions, expiresAt, createdBy })
      .onConflictDoNothing({ target: creditClaimCodes.code })
      .returning({ id: creditClaimCodes.id, code: creditClaimCodes.code });
    if (inserted.length > 0) {
      revalidatePath("/admin/claim-codes");
      return { code: inserted[0].code };
    }
    if (requestedCode) throw new Error("Ce code existe déjà");
  }
  throw new Error("Impossible de générer un code unique, réessayez");
}

export async function setClaimCodeActiveAction(codeId: string, active: boolean) {
  await requireAdmin();
  await db
    .update(creditClaimCodes)
    .set({ active })
    .where(eq(creditClaimCodes.id, codeId));
  revalidatePath("/admin/claim-codes");
}

export async function deleteClaimCodeAction(codeId: string) {
  await requireAdmin();
  await db.delete(creditClaimCodes).where(eq(creditClaimCodes.id, codeId));
  revalidatePath("/admin/claim-codes");
}

// ---------------------------------------------------------------------------
// Utilisateur — réclamation d'un code de crédits
// ---------------------------------------------------------------------------

export async function redeemClaimCodeAction(rawCode: string) {
  const currentUser = await requireUser();
  try {
    const { credits } = await redeemClaimCode(currentUser.id, rawCode);
    revalidatePath("/settings");
    return { credits };
  } catch (err) {
    if (err instanceof ClaimCodeError) throw err;
    throw new Error("Impossible de réclamer ce code pour le moment");
  }
}
