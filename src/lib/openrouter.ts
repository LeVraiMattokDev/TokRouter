import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { models, providers, usageRecords } from "@/db/schema";
import { decryptSecret } from "./crypto";
import { debitCredits } from "./credits";
import { settleStreamOnDisconnect } from "./stream-billing";
import { getChatBaseCredits, getMarginPercent } from "./settings";

export const OPENROUTER_URL = "https://openrouter.ai/api/v1";

export function openRouterHeaders() {
  return {
    Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`,
    "Content-Type": "application/json",
    "HTTP-Referer": process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000",
    "X-Title": "TokRouter",
  };
}

/**
 * Résout vers quel fournisseur router un modèle : OpenRouter par défaut, ou
 * un fournisseur personnalisé (compatible API OpenAI) si le modèle y est
 * rattaché. C'est le seul point de décision — tout le reste du proxy ignore
 * d'où vient réellement la réponse.
 */
export async function resolveModelUpstream(
  modelId: string,
): Promise<{ baseUrl: string; headers: Record<string, string>; providerName: string }> {
  const [model] = await db
    .select({ providerId: models.providerId })
    .from(models)
    .where(eq(models.id, modelId))
    .limit(1);

  if (model?.providerId) {
    const [provider] = await db
      .select()
      .from(providers)
      .where(and(eq(providers.id, model.providerId), eq(providers.enabled, true)))
      .limit(1);
    if (provider) {
      return {
        baseUrl: provider.baseUrl.replace(/\/+$/, ""),
        headers: {
          Authorization: `Bearer ${decryptSecret(provider.apiKeyEncrypted)}`,
          "Content-Type": "application/json",
        },
        providerName: provider.name,
      };
    }
    // Un modèle explicitement rattaché à un fournisseur ne doit jamais être
    // envoyé à OpenRouter si ce fournisseur a été désactivé ou supprimé.
    // Cette bascule silencieuse enverrait potentiellement le prompt au
    // mauvais tiers et masquerait l'erreur de configuration.
    throw new Error("Le fournisseur configuré pour ce modèle est indisponible.");
  }

  return { baseUrl: OPENROUTER_URL, headers: openRouterHeaders(), providerName: "OpenRouter" };
}

/**
 * Résout un alias API public (`models.apiAlias`) vers l'id réel du modèle.
 * Permet à l'admin d'exposer un modèle sous un nom personnalisé côté API
 * (/api/v1/*) : les appelants externes utilisent l'alias, tout le reste du
 * système (facturation, résolution du fournisseur, catalogue) continue
 * d'utiliser l'id réel en interne, appelé une seule fois ici. Si aucun alias
 * ne correspond, l'id fourni est retourné inchangé — comportement historique
 * préservé pour quiconque appelle déjà avec l'id réel.
 */
export async function resolveModelAlias(requestedId: string): Promise<string> {
  if (!requestedId) return requestedId;
  const [match] = await db
    .select({ id: models.id })
    .from(models)
    .where(eq(models.apiAlias, requestedId))
    .limit(1);
  return match?.id ?? requestedId;
}

export function openAiError(status: number, message: string, code: string) {
  return Response.json(
    { error: { message, type: "invalid_request_error", code, param: null } },
    { status },
  );
}

// ---------------------------------------------------------------------------
// Synchronisation du catalogue de modèles
// ---------------------------------------------------------------------------

type OpenRouterModel = {
  id: string;
  name: string;
  description?: string;
  context_length?: number;
  pricing?: { prompt?: string; completion?: string };
  architecture?: { input_modalities?: string[] };
  supported_parameters?: string[];
};

export function inferModelCategory(model: Pick<OpenRouterModel, "id" | "name">) {
  const text = `${model.id} ${model.name}`.toLowerCase();
  if (/coder|codex|codegen/.test(text)) return "Code";
  if (/reasoner|reasoning|thinking|\bo[134]\b|\br1\b/.test(text)) return "Raisonnement";
  if (/vision|image|multimodal/.test(text)) return "Vision";
  if (/mini|flash|haiku|small|nano/.test(text)) return "Rapide";
  return "Généraliste";
}

/** Seule source de vérité pour "ce modèle accepte-t-il des images ?" :
 *  la donnée `architecture.input_modalities` renvoyée par OpenRouter, jamais
 *  une inférence sur le nom du modèle. */
export function supportsImageInput(model: Pick<OpenRouterModel, "architecture">): boolean {
  return model.architecture?.input_modalities?.includes("image") ?? false;
}

/** Seule source de vérité pour "ce modèle supporte-t-il le function/tool
 *  calling ?" : la donnée `supported_parameters` renvoyée par OpenRouter,
 *  jamais une inférence sur le nom du modèle. */
export function supportsToolCalling(model: Pick<OpenRouterModel, "supported_parameters">): boolean {
  return model.supported_parameters?.includes("tools") ?? false;
}

/** Même règle que vision et tools : seule une capacité explicitement annoncée
 * par le catalogue est exposée. Les variantes d'OpenRouter sont acceptées. */
export function supportsReasoning(model: Pick<OpenRouterModel, "supported_parameters">): boolean {
  const parameters = model.supported_parameters ?? [];
  return parameters.includes("reasoning") || parameters.includes("include_reasoning");
}

export async function syncModels() {
  const res = await fetch(`${OPENROUTER_URL}/models`);
  if (!res.ok) throw new Error(`OpenRouter /models a répondu ${res.status}`);
  const { data } = (await res.json()) as { data: OpenRouterModel[] };

  const rows = data.map((m) => ({
    id: m.id,
    name: m.name,
    description: m.description ?? null,
    contextLength: m.context_length ?? null,
    promptPrice: m.pricing?.prompt ?? null,
    completionPrice: m.pricing?.completion ?? null,
    category: inferModelCategory(m),
    supportsImages: supportsImageInput(m),
    supportsTools: supportsToolCalling(m),
    supportsReasoning: supportsReasoning(m),
    updatedAt: new Date(),
  }));

  for (let i = 0; i < rows.length; i += 100) {
    const chunk = rows.slice(i, i + 100);
    await db
      .insert(models)
      .values(chunk)
      .onConflictDoUpdate({
        target: models.id,
        set: {
          name: sql`excluded.name`,
          description: sql`excluded.description`,
          contextLength: sql`excluded.context_length`,
          promptPrice: sql`excluded.prompt_price`,
          completionPrice: sql`excluded.completion_price`,
          // Une catégorie renseignée par l'admin est toujours prioritaire.
          category: sql`coalesce(${models.category}, excluded.category)`,
          supportsImages: sql`excluded.supports_images`,
          supportsTools: sql`excluded.supports_tools`,
          supportsReasoning: sql`excluded.supports_reasoning`,
          updatedAt: new Date(),
        },
      });
  }
  return rows.length;
}

export async function getEnabledModels() {
  return db
    .select()
    .from(models)
    .where(eq(models.enabled, true))
    .orderBy(models.name);
}

/**
 * Estimation du prix affiché (crédits / million de tokens), à titre
 * informatif pour la page publique. Ne reflète pas forcément le mode de
 * calcul exact de la facturation (voir `calculateCredits`) : quand aucun prix
 * custom n'est défini pour un modèle, la facturation réelle utilise le coût
 * exact retourné par OpenRouter plutôt que le prix catalogue ci-dessous
 * (généralement identique, à d'éventuels ajustements OpenRouter près).
 */
export function estimateDisplayRates(
  model: {
    promptPrice: string | null;
    completionPrice: string | null;
    promptCreditPrice: string | null;
    completionCreditPrice: string | null;
  },
  marginPercent: number,
): { promptRate: number | null; completionRate: number | null } {
  const promptCustom = nullableNumber(model.promptCreditPrice);
  const completionCustom = nullableNumber(model.completionCreditPrice);
  const promptCatalog = nullableNumber(model.promptPrice);
  const completionCatalog = nullableNumber(model.completionPrice);

  const promptRate =
    promptCustom ??
    (promptCatalog !== null
      ? promptCatalog * 1_000_000 * (1 + marginPercent / 100)
      : null);
  const completionRate =
    completionCustom ??
    (completionCatalog !== null
      ? completionCatalog * 1_000_000 * (1 + marginPercent / 100)
      : null);

  return { promptRate, completionRate };
}

function displayNameSql() {
  return sql<string>`coalesce(${models.displayName}, ${models.name})`;
}

export async function getEnabledModelOptions(isPaying: boolean = true) {
  const conditions = [eq(models.enabled, true)];
  if (!isPaying) {
    conditions.push(eq(models.freeTierAccess, true));
  }
  return db
    .select({
      id: models.id,
      // Identifiant à afficher : l'alias public quand il existe, jamais l'id
      // réel du fournisseur (voir models.apiAlias). `id` reste la valeur
      // envoyée à /api/chat, le routage interne est inchangé.
      apiId: sql<string>`coalesce(${models.apiAlias}, ${models.id})`,
      name: displayNameSql(),
      category: models.category,
      supportsImages: models.supportsImages,
      supportsReasoning: models.supportsReasoning,
    })
    .from(models)
    .where(and(...conditions))
    .orderBy(models.category, displayNameSql());
}

// ---------------------------------------------------------------------------
// Proxy chat completions avec facturation
// ---------------------------------------------------------------------------

export type Usage = {
  prompt_tokens?: number;
  completion_tokens?: number;
  cost?: number;
};

/** Vérifie que le modèle est exposé et que l'utilisateur a du solde (> 0).
 *  Le solde de crédits est utilisable avec ou sans abonnement : un
 *  utilisateur non abonné mais disposant de crédits (ex: code de
 *  réclamation) a accès à tous les modèles activés, comme un abonné.
 *  Sans crédits ni abonnement, seuls les modèles marqués "accès gratuit"
 *  restent accessibles (limites gérées par checkFreeTierLimits).
 *  Retourne une erreur au format OpenAI, ou null si tout est bon. */
export async function checkModelAndBalance(
  modelId: string,
  userId: string,
): Promise<Response | null> {
  const [model] = await db
    .select({ id: models.id, freeTierAccess: models.freeTierAccess })
    .from(models)
    .where(and(eq(models.id, modelId), eq(models.enabled, true)))
    .limit(1);
  if (!model) {
    return openAiError(
      404,
      `The model \`${modelId}\` does not exist or is not available.`,
      "model_not_found",
    );
  }
  const { getAccessStatus } = await import("./session");
  const { canSpendFromTeam } = await import("./teams");
  const [{ isPaying, balance }, teamDecision] = await Promise.all([
    getAccessStatus(userId),
    canSpendFromTeam(userId),
  ]);

  // L'équipe paie en priorité : si sa cagnotte couvre la requête, le solde
  // personnel n'a pas à être consulté.
  if (teamDecision?.allowed) return null;

  // L'équipe existe mais ne peut pas payer. On explique laquelle des trois
  // causes s'applique, sinon le message « crédits insuffisants » enverrait
  // un membre plafonné recharger un solde qui n'est pas en cause. On ne
  // refuse toutefois que si la personne n'a pas de quoi payer elle-même.
  if (teamDecision && !isPaying) {
    if (teamDecision.reason === "cap_reached") {
      return openAiError(
        402,
        "Your monthly team spending cap is reached. Ask a team admin to raise it.",
        "insufficient_credits",
      );
    }
    if (teamDecision.reason === "role_cannot_spend") {
      return openAiError(
        403,
        "Your team role does not allow spending the shared credit pool.",
        "subscription_required",
      );
    }
    return openAiError(
      402,
      teamDecision.reason === "team_inactive"
        ? "Your team subscription is not active. Ask the team owner to renew it."
        : "Your team has no credits left. Ask a team admin to top up the shared pool.",
      "insufficient_credits",
    );
  }

  if (!isPaying) {
    if (!model.freeTierAccess) {
      return openAiError(
        403,
        `The model \`${modelId}\` is reserved for subscribed users or credit holders.`,
        "subscription_required",
      );
    }
    return null;
  }
  if (balance <= 0) {
    return openAiError(
      402,
      `Insufficient credits (balance: ${balance.toFixed(2)}). Buy more credits or wait for your next billing cycle.`,
      "insufficient_credits",
    );
  }
  return null;
}

function nullableNumber(value: string | null | undefined): number | null {
  if (value == null || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

function pricedTokens(tokens: number, creditsPerMillion: number) {
  return (tokens / 1_000_000) * creditsPerMillion;
}

export function customModelNeedsExplicitPricing(model: {
  providerId: string | null;
  promptCreditPrice: string | null;
  completionCreditPrice: string | null;
}) {
  return Boolean(
    model.providerId &&
    (nullableNumber(model.promptCreditPrice) === null ||
      nullableNumber(model.completionCreditPrice) === null),
  );
}

export async function getBillingConfigurationError(modelId: string): Promise<string | null> {
  const [model] = await db
    .select({
      providerId: models.providerId,
      promptCreditPrice: models.promptCreditPrice,
      completionCreditPrice: models.completionCreditPrice,
    })
    .from(models)
    .where(eq(models.id, modelId))
    .limit(1);

  if (model && customModelNeedsExplicitPricing(model)) {
    return "Ce modèle personnalisé n'a pas encore de tarif configuré. Contactez l'administrateur.";
  }
  return null;
}

async function calculateCredits(modelId: string, usage: Usage) {
  const margin = await getMarginPercent();
  const globalBaseCredits = await getChatBaseCredits();
  const [model] = await db
    .select({
      promptPrice: models.promptPrice,
      completionPrice: models.completionPrice,
      promptCreditPrice: models.promptCreditPrice,
      completionCreditPrice: models.completionCreditPrice,
      chatBaseCredits: models.chatBaseCredits,
      providerId: models.providerId,
    })
    .from(models)
    .where(eq(models.id, modelId))
    .limit(1);

  const baseCredits = nullableNumber(model?.chatBaseCredits) ?? globalBaseCredits;
  const promptCustom = nullableNumber(model?.promptCreditPrice);
  const completionCustom = nullableNumber(model?.completionCreditPrice);
  const costUsd = usage.cost ?? 0;

  // Un modèle de fournisseur personnalisé n'a jamais de `usage.cost` (c'est
  // une donnée propre à OpenRouter) ni de prix catalogue : sans tarif
  // crédits explicite, on facturerait 0 par erreur plutôt que de débiter le
  // bon montant. On refuse d'exécuter la requête plutôt que sous-facturer en
  // silence — voir la contrainte "aucun débit silencieusement erroné".
  if (
    model &&
    customModelNeedsExplicitPricing({
      providerId: model.providerId,
      promptCreditPrice: model.promptCreditPrice,
      completionCreditPrice: model.completionCreditPrice,
    })
  ) {
    throw new Error(
      `Modèle "${modelId}" rattaché à un fournisseur personnalisé sans tarif crédits configuré (Admin → Modèles).`,
    );
  }

  if (!model || (promptCustom === null && completionCustom === null)) {
    return baseCredits + costUsd * (1 + margin / 100);
  }

  const promptCatalog = nullableNumber(model.promptPrice);
  const completionCatalog = nullableNumber(model.completionPrice);
  if (
    (promptCustom === null && promptCatalog === null) ||
    (completionCustom === null && completionCatalog === null)
  ) {
    return baseCredits + costUsd * (1 + margin / 100);
  }

  const promptRate =
    promptCustom ?? promptCatalog! * 1_000_000 * (1 + margin / 100);
  const completionRate =
    completionCustom ?? completionCatalog! * 1_000_000 * (1 + margin / 100);

  return (
    baseCredits +
    pricedTokens(usage.prompt_tokens ?? 0, promptRate) +
    pricedTokens(usage.completion_tokens ?? 0, completionRate)
  );
}

/** Enregistre l'usage et débite les crédits (coût OpenRouter × (1 + marge)). */
export async function recordUsageAndDebit(opts: {
  userId: string;
  apiKeyId?: string | null;
  source: "web" | "api";
  modelId: string;
  usage: Usage;
}) {
  const { userId, apiKeyId, source, modelId, usage } = opts;
  const costUsd = usage.cost ?? 0;
  const credits = await calculateCredits(modelId, usage);

  // Un accès "gratuit" (non payant, modèle marqué accès gratuit) reste
  // gratuit. Toute autre situation (abonné ou crédits disponibles) débite
  // le solde, y compris sur un modèle à accès gratuit consommé par un
  // utilisateur payant — même règle que pour les abonnés aujourd'hui.
  const { getAccessStatus } = await import("./session");
  const { debitTeamCredits, resolveSpendingAccount } = await import("./teams");
  const [{ isPaying }, [model]] = await Promise.all([
    getAccessStatus(userId),
    db
      .select({ freeTierAccess: models.freeTierAccess })
      .from(models)
      .where(eq(models.id, modelId))
      .limit(1),
  ]);

  // Le payeur est redéterminé selon la même règle que le contrôle d'accès,
  // pour que la cagnotte débitée soit celle qui a autorisé la requête.
  //
  // Il est résolu **avant** d'écrire la ligne d'usage : c'est elle qui porte
  // l'équipe payeuse, et c'est ce qui rend la consommation d'équipe mesurable
  // sans la confondre avec l'activité personnelle des mêmes personnes.
  const account = await resolveSpendingAccount(userId, isPaying);

  await db.insert(usageRecords).values({
    userId,
    teamId: account.kind === "team" ? account.teamId : null,
    modelId,
    apiKeyId: apiKeyId ?? null,
    source,
    promptTokens: usage.prompt_tokens ?? 0,
    completionTokens: usage.completion_tokens ?? 0,
    costUsd: costUsd.toFixed(10),
    creditsCharged: credits.toFixed(8),
  });

  if (account.kind === "team") {
    await debitTeamCredits({
      teamId: account.teamId,
      userId,
      amount: credits,
      description: `${source}:${modelId}`,
    });
    return;
  }

  if (account.kind === "user" || !model?.freeTierAccess) {
    await debitCredits({
      userId,
      amount: credits,
      description: `${source}:${modelId}`,
    });
  }
}

export type CompletionContext = {
  userId: string;
  apiKeyId?: string;
  source: "web" | "api";
  /** Appelé à la fin avec le texte assistant complet (streaming inclus). */
  onFinish?: (fullText: string) => Promise<void> | void;
  /** En-têtes supplémentaires à joindre à la réponse. */
  extraHeaders?: Record<string, string>;
};

type ContentPart = {
  type?: string;
  text?: string;
  image_url?: { url?: string };
  imageUrl?: string;
  url?: string;
};

function collectImageUrls(value: unknown, urls = new Set<string>()): Set<string> {
  if (!value || typeof value !== "object") return urls;
  if (Array.isArray(value)) {
    for (const item of value) collectImageUrls(item, urls);
    return urls;
  }
  const record = value as Record<string, unknown>;
  const direct = [
    typeof record.imageUrl === "string" ? record.imageUrl : null,
    typeof (record.image_url as { url?: unknown } | undefined)?.url === "string"
      ? (record.image_url as { url: string }).url
      : null,
  ];
  for (const url of direct) {
    if (url && (/^https?:\/\//i.test(url) || /^data:image\//i.test(url))) urls.add(url);
  }
  for (const nested of Object.values(record)) collectImageUrls(nested, urls);
  return urls;
}

function contentToMarkdown(content: unknown): string {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  return content.map((part: ContentPart) => {
    if (typeof part === "string") return part;
    if (part?.type === "text" && typeof part.text === "string") return part.text;
    const url = part?.image_url?.url ?? part?.imageUrl ??
      (part?.type?.includes("image") ? part.url : undefined);
    return typeof url === "string" ? `\n\n![Image générée](${url})\n\n` : "";
  }).join("");
}

function appendNewImages(markdown: string, value: unknown, seen: Set<string>) {
  let result = markdown;
  for (const url of collectImageUrls(value)) {
    if (seen.has(url)) continue;
    if (markdown.includes(url)) {
      seen.add(url);
      continue;
    }
    seen.add(url);
    result += `\n\n![Image générée](${url})\n\n`;
  }
  return result;
}

/**
 * Transfère une requête chat/completions au fournisseur du modèle (OpenRouter
 * par défaut, ou un fournisseur personnalisé — voir `resolveModelUpstream`),
 * en interceptant le bloc `usage` pour débiter les crédits de l'utilisateur
 * avec la marge configurée.
 */
export async function forwardChatCompletion(
  body: Record<string, unknown>,
  ctx: CompletionContext,
): Promise<Response> {
  const requestedModelId = typeof body.model === "string" ? body.model : "";
  const modelId = await resolveModelAlias(requestedModelId);
  const accessError = await checkModelAndBalance(modelId, ctx.userId);
  if (accessError) return accessError;

  // Effectué avant tout appel fournisseur : un modèle impossible à facturer
  // ne doit ni consommer l'API amont, ni livrer une réponse gratuite.
  const billingError = await getBillingConfigurationError(modelId);
  if (billingError) return openAiError(503, billingError, "model_pricing_unavailable");

  let upstreamConfig: Awaited<ReturnType<typeof resolveModelUpstream>>;
  try {
    upstreamConfig = await resolveModelUpstream(modelId);
  } catch {
    return openAiError(
      503,
      "Le fournisseur configuré pour ce modèle est indisponible.",
      "model_provider_unavailable",
    );
  }
  const { baseUrl, headers, providerName } = upstreamConfig;
  // `model` est réécrit avec l'id réel : si l'appelant a utilisé un alias
  // public, le fournisseur upstream (OpenRouter ou personnalisé) doit
  // recevoir le véritable identifiant, jamais l'alias.
  const requestBody: Record<string, unknown> = { ...body, model: modelId, usage: { include: true } };
  // Convention standard OpenAI pour recevoir l'usage en fin de flux SSE —
  // OpenRouter l'ignore sans effet de bord, les fournisseurs personnalisés
  // compatibles OpenAI en ont besoin pour renvoyer les tokens exacts.
  if (body.stream === true) {
    requestBody.stream_options = { include_usage: true };
  }

  let upstream: Response;
  try {
    upstream = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers,
      body: JSON.stringify(requestBody),
      signal: AbortSignal.timeout(290_000),
    });
  } catch {
    return openAiError(
      502,
      `The model provider "${providerName}" is temporarily unreachable.`,
      "upstream_unavailable",
    );
  }

  if (!upstream.ok) {
    // 401/403 = notre clé serveur pour ce fournisseur est invalide, pas celle du client
    if (upstream.status === 401 || upstream.status === 403) {
      console.error(
        `${providerName} a refusé la clé serveur (${upstream.status}). Vérifier la configuration et redémarrer le serveur.`,
      );
      return openAiError(
        502,
        `Configuration serveur invalide : la clé du fournisseur "${providerName}" est manquante ou invalide. Contactez l'administrateur.`,
        "upstream_auth_error",
      );
    }
    const text = await upstream.text();
    try {
      return Response.json(JSON.parse(text), { status: upstream.status });
    } catch {
      return openAiError(upstream.status, text.slice(0, 500), "upstream_error");
    }
  }

  const record = (usage: Usage) =>
    recordUsageAndDebit({
      userId: ctx.userId,
      apiKeyId: ctx.apiKeyId,
      source: ctx.source,
      modelId,
      usage,
    });

  // --- Réponse non streamée -------------------------------------------------
  if (body.stream !== true) {
    const json = await upstream.json();
    const usage: Usage | undefined = json.usage;
    if (usage) await record(usage);
    const message = json.choices?.[0]?.message;
    const text = appendNewImages(
      contentToMarkdown(message?.content),
      message?.images ?? message,
      new Set<string>(),
    );
    if (message) message.content = text;
    if (ctx.onFinish) await ctx.onFinish(text);
    // Toujours requestedModelId (ce que l'appelant a demandé, alias inclus),
    // jamais json.model (l'id réel renvoyé par l'upstream) — sinon un alias
    // public serait aussitôt trahi dans la réponse.
    json.model = requestedModelId;
    return Response.json(json, { headers: ctx.extraHeaders });
  }

  // --- Réponse streamée (SSE) ------------------------------------------------
  // Contrairement à un simple passthrough d'octets, chaque ligne `data:` est
  // parsée et reconstruite (avec `model` réécrit vers l'alias demandé) avant
  // d'être renvoyée — nécessaire pour ne jamais laisser fuir l'id réel dans
  // le flux, tout en scannant les événements pour l'usage et le texte final.
  let sseBuffer = "";
  let usage: Usage | null = null;
  let fullText = "";
  const seenImageUrls = new Set<string>();
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();

  const rewriteLine = (line: string): string => {
    const trimmed = line.trim();
    if (!trimmed.startsWith("data:")) return line;
    const data = trimmed.slice(5).trim();
    if (!data || data === "[DONE]") return line;
    try {
      const parsed = JSON.parse(data);
      if (parsed.usage) usage = parsed.usage;
      const deltaObject = parsed.choices?.[0]?.delta;
      if (deltaObject) {
        const delta = appendNewImages(
          contentToMarkdown(deltaObject.content),
          deltaObject.images ?? deltaObject,
          seenImageUrls,
        );
        if (delta) {
          deltaObject.content = delta;
          fullText += delta;
        }
      }
      if (typeof parsed.model === "string") parsed.model = requestedModelId;
      return `data: ${JSON.stringify(parsed)}`;
    } catch {
      // fragment non JSON — renvoyé tel quel, jamais un crash du flux
      return line;
    }
  };

  const transform = new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      sseBuffer += decoder.decode(chunk, { stream: true });
      let idx;
      let output = "";
      while ((idx = sseBuffer.indexOf("\n")) !== -1) {
        output += `${rewriteLine(sseBuffer.slice(0, idx))}\n`;
        sseBuffer = sseBuffer.slice(idx + 1);
      }
      if (output) controller.enqueue(encoder.encode(output));
    },
    async flush(controller) {
      if (sseBuffer) controller.enqueue(encoder.encode(rewriteLine(sseBuffer)));
      try {
        if (usage) await record(usage);
        if (ctx.onFinish) await ctx.onFinish(fullText);
      } catch (err) {
        console.error("Erreur de facturation post-stream:", err);
      }
    },
  });

  // Passe par `settleStreamOnDisconnect` et non par un `pipeThrough` direct :
  // sans lui, un client qui raccroche avant le dernier événement SSE — le seul
  // qui porte l'usage — empêche `flush()` de s'exécuter, et la génération n'est
  // jamais débitée. Voir `src/lib/stream-billing.ts`.
  return new Response(settleStreamOnDisconnect(upstream.body!, transform), {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
      ...ctx.extraHeaders,
    },
  });
}
