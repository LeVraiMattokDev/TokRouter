export type ApiErrorBody = {
  error?: { message?: string; type?: string; code?: string };
};

/** Reprend la forme d'erreur déjà renvoyée par `openAiError()` côté serveur — pas de nouvelle taxonomie d'erreur inventée côté CLI. */
export class TokRouterApiError extends Error {
  readonly status: number;
  readonly type: string;
  readonly code: string;
  /** Présent uniquement sur un 429 — secondes à attendre avant de relancer (voir api/retry.ts). */
  readonly retryAfterSeconds?: number;

  constructor(status: number, body: ApiErrorBody, retryAfterSeconds?: number) {
    super(body.error?.message ?? `TokRouter a répondu ${status}`);
    this.name = "TokRouterApiError";
    this.status = status;
    this.type = body.error?.type ?? "api_error";
    this.code = body.error?.code ?? "unknown_error";
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export type ChatCompletionMessage = {
  role: "system" | "user" | "assistant" | "tool";
  content: string | null;
  tool_calls?: Array<{ id: string; type: "function"; function: { name: string; arguments: string } }>;
  tool_call_id?: string;
  name?: string;
};

export type ApiToolSpec = {
  type: "function";
  function: { name: string; description: string; parameters: unknown };
};

export type ChatCompletionRequest = {
  model: string;
  messages: ChatCompletionMessage[];
  tools?: ApiToolSpec[];
  tool_choice?: unknown;
  stream?: boolean;
};

export type RateLimitStatus = {
  limit: number;
  remaining: number;
  resetAt: Date;
};

function parseRateLimitStatus(headers: Headers): RateLimitStatus | null {
  const limit = Number(headers.get("x-ratelimit-limit"));
  const remaining = Number(headers.get("x-ratelimit-remaining"));
  const resetSeconds = Number(headers.get("x-ratelimit-reset"));
  if (!Number.isFinite(limit) || !Number.isFinite(remaining) || !Number.isFinite(resetSeconds)) return null;
  return { limit, remaining, resetAt: new Date(resetSeconds * 1000) };
}

function parseRetryAfter(headers: Headers): number | undefined {
  const raw = headers.get("retry-after");
  if (raw === null) return undefined;
  const seconds = Number(raw);
  return Number.isFinite(seconds) ? seconds : undefined;
}

export type ApiClientOptions = {
  apiKey: string;
  baseUrl: string;
  /** Injectable pour les tests — jamais de vrai appel réseau dans la suite `vitest` du CLI. */
  fetchImpl?: typeof fetch;
  /** Appelé après chaque réponse (succès ou 429) qui porte des en-têtes de rate-limit — alimente la barre de statut. */
  onRateLimitUpdate?: (status: RateLimitStatus) => void;
};

export class ApiClient {
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly fetchImpl: typeof fetch;
  private readonly onRateLimitUpdate?: (status: RateLimitStatus) => void;

  constructor(opts: ApiClientOptions) {
    this.apiKey = opts.apiKey;
    this.baseUrl = opts.baseUrl.replace(/\/+$/, "");
    this.fetchImpl = opts.fetchImpl ?? fetch;
    this.onRateLimitUpdate = opts.onRateLimitUpdate;
  }

  private async handleResponse(res: Response): Promise<Response> {
    const rateLimitStatus = parseRateLimitStatus(res.headers);
    if (rateLimitStatus) this.onRateLimitUpdate?.(rateLimitStatus);

    if (!res.ok) {
      let parsedBody: ApiErrorBody = {};
      try {
        parsedBody = (await res.json()) as ApiErrorBody;
      } catch {
        // Corps non-JSON (ex: erreur d'un proxy en amont) — on garde un message générique plutôt que de planter sur le .json().
      }
      throw new TokRouterApiError(res.status, parsedBody, res.status === 429 ? parseRetryAfter(res.headers) : undefined);
    }

    return res;
  }

  async postChatCompletion(body: ChatCompletionRequest, init?: { signal?: AbortSignal }): Promise<Response> {
    const res = await this.fetchImpl(`${this.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify(body),
      signal: init?.signal,
    });
    return this.handleResponse(res);
  }

  async getCatalog(init?: { signal?: AbortSignal }): Promise<Response> {
    const res = await this.fetchImpl(`${this.baseUrl}/models/catalog`, {
      headers: { Authorization: `Bearer ${this.apiKey}` },
      signal: init?.signal,
    });
    return this.handleResponse(res);
  }
}
