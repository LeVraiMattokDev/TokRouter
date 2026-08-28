import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { models, providers, usageRecords } from "@/db/schema";
import { decryptSecret } from "./crypto";
import { debitCredits } from "./credits";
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
): Promise<{
  baseUrl: string;
  headers: Record<string, string>;
  providerName: string;
  /** Remonté ici plutôt que par une requête séparée : la ligne du modèle est
   *  déjà chargée, et l'appelant en a besoin pour demander des images. */
  supportsImageOutput: boolean;
}> {
  const [model] = await db
    .select({
      providerId: models.providerId,
      supportsImageOutput: models.supportsImageOutput,
    })
    .from(models)
    .where(eq(models.id, modelId))
    .limit(1);
  const supportsImageOutput = model?.supportsImageOutput ?? false;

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
        supportsImageOutput,
      };
    }
  }

  return {
    baseUrl: OPENROUTER_URL,
    headers: openRouterHeaders(),
    providerName: "OpenRouter",
    supportsImageOutput,
  };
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

/**
 * Capacités d'un modèle telles qu'enregistrées en base (jamais devinées :
 * voir supportsImageInput / supportsImageOutput). Un modèle inconnu est
 * traité comme sans capacité particulière plutôt que de faire échouer
 * l'appel — la vérification d'accès (checkModelAndBalance) reste seule
 * responsable de refuser un modèle inexistant.
 */
export async function getModelCapabilities(modelId: string): Promise<{
  supportsImages: boolean;
  supportsImageOutput: boolean;
}> {
  const [row] = await db
    .select({
      supportsImages: models.supportsImages,
      supportsImageOutput: models.supportsImageOutput,
    })
    .from(models)
    .where(eq(models.id, modelId))
    .limit(1);
  return {
    supportsImages: row?.supportsImages ?? false,
    supportsImageOutput: row?.supportsImageOutput ?? false,
  };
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
  architecture?: { input_modalities?: string[]; output_modalities?: string[] };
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

/** Seule source de vérité pour "ce modèle sait-il *produire* des images ?" :
 *  la donnée `architecture.output_modalities` renvoyée par OpenRouter, jamais
 *  une inférence sur le nom du modèle. Détermine si la requête part avec
 *  `modalities: ["image", "text"]` (voir forwardChatCompletion). */
export function supportsImageOutput(model: Pick<OpenRouterModel, "architecture">): boolean {
  return model.architecture?.output_modalities?.includes("image") ?? false;
}

/** Seule source de vérité pour "ce modèle supporte-t-il le function/tool
 *  calling ?" : la donnée `supported_parameters` renvoyée par OpenRouter,
 *  jamais une inférence sur le nom du modèle. */
export function supportsToolCalling(model: Pick<OpenRouterModel, "supported_parameters">): boolean {
  return model.supported_parameters?.includes("tools") ?? false;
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
    supportsImageOutput: supportsImageOutput(m),
    supportsTools: supportsToolCalling(m),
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
          supportsImageOutput: sql`excluded.supports_image_output`,
          supportsTools: sql`excluded.supports_tools`,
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
      supportsImageOutput: models.supportsImageOutput,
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
  const { isPaying, balance } = await getAccessStatus(userId);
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
  if (model?.providerId && promptCustom === null && completionCustom === null) {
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
  await db.insert(usageRecords).values({
    userId,
    modelId,
    apiKeyId: apiKeyId ?? null,
    source,
    promptTokens: usage.prompt_tokens ?? 0,
    completionTokens: usage.completion_tokens ?? 0,
    costUsd: costUsd.toFixed(10),
    creditsCharged: credits.toFixed(8),
  });
  // Un accès "gratuit" (non payant, modèle marqué accès gratuit) reste
  // gratuit. Toute autre situation (abonné ou crédits disponibles) débite
  // le solde, y compris sur un modèle à accès gratuit consommé par un
  // utilisateur payant — même règle que pour les abonnés aujourd'hui.
  const { getAccessStatus } = await import("./session");
  const [{ isPaying }, [model]] = await Promise.all([
    getAccessStatus(userId),
    db
      .select({ freeTierAccess: models.freeTierAccess })
      .from(models)
      .where(eq(models.id, modelId))
      .limit(1),
  ]);
  if (isPaying || !model?.freeTierAccess) {
    await debitCredits({
      userId,
      amount: credits,
      description: `${source}:${modelId}`,
    });
  }
}

/** Image produite par le modèle, telle que renvoyée par le fournisseur :
 *  une data URL (`data:image/png;base64,…`). */
export type GeneratedImage = { dataUrl: string };

export type CompletionContext = {
  userId: string;
  apiKeyId?: string;
  source: "web" | "api";
  /** Appelé à la fin avec le texte assistant complet et les images
   *  éventuellement générées par le modèle (streaming inclus). */
  onFinish?: (result: {
    text: string;
    images: GeneratedImage[];
  }) => Promise<void> | void;
  /** En-têtes supplémentaires à joindre à la réponse. */
  extraHeaders?: Record<string, string>;
};

/** Extrait les images d'un `message`/`delta` au format OpenRouter :
 *  `images: [{ type: "image_url", image_url: { url: "data:image/png;base64,…" } }]`.
 *  Tout ce qui n'est pas une data URL est ignoré : on ne stocke, ni ne
 *  réaffiche, jamais une URL distante fournie par un tiers. */
export function extractGeneratedImages(payload: unknown): GeneratedImage[] {
  const images = (payload as { images?: unknown })?.images;
  if (!Array.isArray(images)) return [];
  return images.flatMap((entry) => {
    const url = (entry as { image_url?: { url?: unknown } })?.image_url?.url;
    return typeof url === "string" && url.startsWith("data:image/")
      ? [{ dataUrl: url }]
      : [];
  });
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

  const { baseUrl, headers, providerName, supportsImageOutput: canGenerateImages } =
    await resolveModelUpstream(modelId);
  // `model` est réécrit avec l'id réel : si l'appelant a utilisé un alias
  // public, le fournisseur upstream (OpenRouter ou personnalisé) doit
  // recevoir le véritable identifiant, jamais l'alias.
  const requestBody: Record<string, unknown> = { ...body, model: modelId, usage: { include: true } };
  // Un modèle capable de produire des images n'en renvoie que si la requête
  // le demande explicitement. On ne l'ajoute que pour ces modèles-là (donnée
  // vérifiée, voir supportsImageOutput) : envoyé à un modèle texte, ce champ
  // fait échouer la requête chez certains fournisseurs. Un appelant API qui
  // a déjà fixé `modalities` garde la main.
  if (body.modalities === undefined && canGenerateImages) {
    requestBody.modalities = ["image", "text"];
  }
  // Convention standard OpenAI pour recevoir l'usage en fin de flux SSE —
  // OpenRouter l'ignore sans effet de bord, les fournisseurs personnalisés
  // compatibles OpenAI en ont besoin pour renvoyer les tokens exacts.
  if (body.stream === true) {
    requestBody.stream_options = { include_usage: true };
  }

  const upstream = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers,
    body: JSON.stringify(requestBody),
  });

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
    const text: string = json.choices?.[0]?.message?.content ?? "";
    if (ctx.onFinish) {
      await ctx.onFinish({
        text,
        images: extractGeneratedImages(json.choices?.[0]?.message),
      });
    }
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
  const generatedImages: GeneratedImage[] = [];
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
      const delta = parsed.choices?.[0]?.delta;
      if (typeof delta?.content === "string") fullText += delta.content;
      generatedImages.push(...extractGeneratedImages(delta));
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
        if (ctx.onFinish) await ctx.onFinish({ text: fullText, images: generatedImages });
      } catch (err) {
        console.error("Erreur de facturation post-stream:", err);
      }
    },
  });

  return new Response(upstream.body!.pipeThrough(transform), {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
      ...ctx.extraHeaders,
    },
  });
}
