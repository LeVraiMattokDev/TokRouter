/**
 * Traduction entre l'API Anthropic Messages (utilisée par Claude Code & co)
 * et le format OpenAI chat/completions (utilisé par OpenRouter).
 * Couvre : system, blocs text / image / tool_use / tool_result, tools,
 * tool_choice, et le streaming SSE au format événementiel d'Anthropic.
 */

import type { Usage } from "./openrouter";

// --------------------------------------------------------------------------
// Types (sous-ensemble utile de l'API Anthropic)
// --------------------------------------------------------------------------

type AnthropicBlock =
  | { type: "text"; text: string }
  | { type: "image"; source: { type: "base64"; media_type: string; data: string } }
  | { type: "tool_use"; id: string; name: string; input: unknown }
  | {
      type: "tool_result";
      tool_use_id: string;
      content?: string | { type: string; text?: string }[];
      is_error?: boolean;
    };

type AnthropicMessage = {
  role: "user" | "assistant";
  content: string | AnthropicBlock[];
};

export type AnthropicRequest = {
  model: string;
  max_tokens?: number;
  system?: string | { type: "text"; text: string }[];
  messages: AnthropicMessage[];
  tools?: { name: string; description?: string; input_schema: unknown }[];
  tool_choice?: { type: "auto" | "any" | "tool"; name?: string };
  temperature?: number;
  top_p?: number;
  stop_sequences?: string[];
  stream?: boolean;
};

type OpenAIMessage = Record<string, unknown>;

export function anthropicError(status: number, type: string, message: string) {
  return Response.json({ type: "error", error: { type, message } }, { status });
}

// --------------------------------------------------------------------------
// Requête : Anthropic → OpenAI
// --------------------------------------------------------------------------

function blockText(
  content?: string | { type: string; text?: string }[],
): string {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  return content
    .map((b) => (b.type === "text" ? (b.text ?? "") : ""))
    .join("\n");
}

export function anthropicToOpenAI(
  body: AnthropicRequest,
): Record<string, unknown> {
  const out: OpenAIMessage[] = [];

  if (body.system) {
    const text =
      typeof body.system === "string"
        ? body.system
        : body.system.map((b) => b.text).join("\n");
    if (text) out.push({ role: "system", content: text });
  }

  for (const msg of body.messages) {
    if (typeof msg.content === "string") {
      out.push({ role: msg.role, content: msg.content });
      continue;
    }

    if (msg.role === "assistant") {
      let text = "";
      const toolCalls: Record<string, unknown>[] = [];
      for (const block of msg.content) {
        if (block.type === "text") text += block.text;
        else if (block.type === "tool_use") {
          toolCalls.push({
            id: block.id,
            type: "function",
            function: {
              name: block.name,
              arguments: JSON.stringify(block.input ?? {}),
            },
          });
        }
      }
      const m: OpenAIMessage = { role: "assistant", content: text || null };
      if (toolCalls.length > 0) m.tool_calls = toolCalls;
      out.push(m);
      continue;
    }

    // Message user : les tool_result deviennent des messages `tool` séparés
    const parts: Record<string, unknown>[] = [];
    for (const block of msg.content) {
      if (block.type === "tool_result") {
        out.push({
          role: "tool",
          tool_call_id: block.tool_use_id,
          content: blockText(block.content) || "(empty)",
        });
      } else if (block.type === "text") {
        parts.push({ type: "text", text: block.text });
      } else if (block.type === "image") {
        parts.push({
          type: "image_url",
          image_url: {
            url: `data:${block.source.media_type};base64,${block.source.data}`,
          },
        });
      }
    }
    if (parts.length > 0) {
      const onlyText = parts.every((p) => p.type === "text");
      out.push({
        role: "user",
        content: onlyText
          ? parts.map((p) => p.text).join("\n")
          : parts,
      });
    }
  }

  const openai: Record<string, unknown> = {
    model: body.model,
    messages: out,
    max_tokens: body.max_tokens,
    temperature: body.temperature,
    top_p: body.top_p,
    stop: body.stop_sequences,
    stream: body.stream === true,
  };

  if (body.tools?.length) {
    openai.tools = body.tools.map((t) => ({
      type: "function",
      function: {
        name: t.name,
        description: t.description,
        parameters: t.input_schema,
      },
    }));
  }
  if (body.tool_choice) {
    openai.tool_choice =
      body.tool_choice.type === "tool"
        ? { type: "function", function: { name: body.tool_choice.name } }
        : body.tool_choice.type === "any"
          ? "required"
          : "auto";
  }

  return openai;
}

// --------------------------------------------------------------------------
// Réponse non streamée : OpenAI → Anthropic
// --------------------------------------------------------------------------

function mapStopReason(reason?: string | null): string {
  switch (reason) {
    case "length":
      return "max_tokens";
    case "tool_calls":
      return "tool_use";
    default:
      return "end_turn";
  }
}

type OpenAIResponse = {
  id?: string;
  model?: string;
  choices?: {
    message?: {
      content?: string | null;
      reasoning?: string | null;
      tool_calls?: {
        id?: string;
        function?: { name?: string; arguments?: string };
      }[];
    };
    finish_reason?: string | null;
  }[];
  usage?: Usage;
};

export function openAIResponseToAnthropic(json: OpenAIResponse) {
  const choice = json.choices?.[0];
  const content: unknown[] = [];
  if (choice?.message?.reasoning) {
    content.push({
      type: "thinking",
      thinking: choice.message.reasoning,
      signature: "",
    });
  }
  if (choice?.message?.content) {
    content.push({ type: "text", text: choice.message.content });
  }
  for (const tc of choice?.message?.tool_calls ?? []) {
    let input: unknown = {};
    try {
      input = JSON.parse(tc.function?.arguments || "{}");
    } catch {
      // arguments invalides — objet vide
    }
    content.push({
      type: "tool_use",
      id: tc.id ?? `toolu_${Math.random().toString(36).slice(2)}`,
      name: tc.function?.name ?? "",
      input,
    });
  }

  return {
    id: json.id ?? `msg_${Math.random().toString(36).slice(2)}`,
    type: "message",
    role: "assistant",
    model: json.model,
    content,
    stop_reason: mapStopReason(choice?.finish_reason),
    stop_sequence: null,
    usage: {
      input_tokens: json.usage?.prompt_tokens ?? 0,
      output_tokens: json.usage?.completion_tokens ?? 0,
    },
  };
}

// --------------------------------------------------------------------------
// Streaming : SSE OpenAI → SSE Anthropic (message_start, content_block_*, …)
// --------------------------------------------------------------------------

type StreamChunk = {
  id?: string;
  model?: string;
  choices?: {
    delta?: {
      content?: string | null;
      reasoning?: string | null;
      tool_calls?: {
        index?: number;
        id?: string;
        function?: { name?: string; arguments?: string };
      }[];
    };
    finish_reason?: string | null;
  }[];
  usage?: Usage;
};

export function createAnthropicStreamTransformer(opts: {
  model: string;
  onDone: (usage: Usage | null) => Promise<void> | void;
}): TransformStream<Uint8Array, Uint8Array> {
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  let buffer = "";
  let started = false;
  let blockIndex = -1;
  let blockType: "text" | "tool" | "thinking" | null = null;
  let currentToolIndex: number | null = null;
  let finishReason: string | null = null;
  let usage: Usage | null = null;

  const emit = (
    controller: TransformStreamDefaultController<Uint8Array>,
    event: string,
    data: unknown,
  ) => {
    controller.enqueue(
      encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`),
    );
  };

  const closeBlock = (
    controller: TransformStreamDefaultController<Uint8Array>,
  ) => {
    if (blockType !== null) {
      if (blockType === "thinking") {
        emit(controller, "content_block_delta", {
          type: "content_block_delta",
          index: blockIndex,
          delta: { type: "signature_delta", signature: "" },
        });
      }
      emit(controller, "content_block_stop", {
        type: "content_block_stop",
        index: blockIndex,
      });
      blockType = null;
      currentToolIndex = null;
    }
  };

  const ensureStarted = (
    controller: TransformStreamDefaultController<Uint8Array>,
    chunk: StreamChunk,
  ) => {
    if (started) return;
    started = true;
    emit(controller, "message_start", {
      type: "message_start",
      message: {
        id: chunk.id ?? `msg_${Math.random().toString(36).slice(2)}`,
        type: "message",
        role: "assistant",
        // Toujours opts.model (ce que l'appelant a demandé, alias inclus),
        // jamais chunk.model (l'id réel renvoyé par l'upstream) — sinon un
        // alias public serait aussitôt trahi dans la réponse.
        model: opts.model,
        content: [],
        stop_reason: null,
        stop_sequence: null,
        usage: { input_tokens: 0, output_tokens: 0 },
      },
    });
  };

  const handleChunk = (
    controller: TransformStreamDefaultController<Uint8Array>,
    chunk: StreamChunk,
  ) => {
    ensureStarted(controller, chunk);
    if (chunk.usage) usage = chunk.usage;
    const choice = chunk.choices?.[0];
    if (!choice) return;
    if (choice.finish_reason) finishReason = choice.finish_reason;
    const delta = choice.delta;
    if (!delta) return;

    if (typeof delta.reasoning === "string" && delta.reasoning.length > 0) {
      if (blockType !== "thinking") {
        closeBlock(controller);
        blockIndex++;
        blockType = "thinking";
        emit(controller, "content_block_start", {
          type: "content_block_start",
          index: blockIndex,
          content_block: { type: "thinking", thinking: "", signature: "" },
        });
      }
      emit(controller, "content_block_delta", {
        type: "content_block_delta",
        index: blockIndex,
        delta: { type: "thinking_delta", thinking: delta.reasoning },
      });
    }

    if (typeof delta.content === "string" && delta.content.length > 0) {
      if (blockType !== "text") {
        closeBlock(controller);
        blockIndex++;
        blockType = "text";
        emit(controller, "content_block_start", {
          type: "content_block_start",
          index: blockIndex,
          content_block: { type: "text", text: "" },
        });
      }
      emit(controller, "content_block_delta", {
        type: "content_block_delta",
        index: blockIndex,
        delta: { type: "text_delta", text: delta.content },
      });
    }

    for (const tc of delta.tool_calls ?? []) {
      const tcIndex = tc.index ?? 0;
      if (blockType !== "tool" || currentToolIndex !== tcIndex) {
        closeBlock(controller);
        blockIndex++;
        blockType = "tool";
        currentToolIndex = tcIndex;
        emit(controller, "content_block_start", {
          type: "content_block_start",
          index: blockIndex,
          content_block: {
            type: "tool_use",
            id: tc.id ?? `toolu_${Math.random().toString(36).slice(2)}`,
            name: tc.function?.name ?? "",
            input: {},
          },
        });
      }
      if (tc.function?.arguments) {
        emit(controller, "content_block_delta", {
          type: "content_block_delta",
          index: blockIndex,
          delta: {
            type: "input_json_delta",
            partial_json: tc.function.arguments,
          },
        });
      }
    }
  };

  return new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      buffer += decoder.decode(chunk, { stream: true });
      let idx;
      while ((idx = buffer.indexOf("\n")) !== -1) {
        const line = buffer.slice(0, idx).trim();
        buffer = buffer.slice(idx + 1);
        if (!line.startsWith("data:")) continue;
        const data = line.slice(5).trim();
        if (!data || data === "[DONE]") continue;
        try {
          handleChunk(controller, JSON.parse(data) as StreamChunk);
        } catch {
          // fragment non JSON — ignoré
        }
      }
    },
    async flush(controller) {
      if (!started) {
        // Aucun chunk reçu : émettre un message vide cohérent
        ensureStarted(controller, {});
      }
      closeBlock(controller);
      const u = usage as Usage | null;
      emit(controller, "message_delta", {
        type: "message_delta",
        delta: {
          stop_reason: mapStopReason(finishReason),
          stop_sequence: null,
        },
        usage: {
          input_tokens: u?.prompt_tokens ?? 0,
          output_tokens: u?.completion_tokens ?? 0,
        },
      });
      emit(controller, "message_stop", { type: "message_stop" });
      try {
        await opts.onDone(usage);
      } catch (err) {
        console.error("Erreur de facturation post-stream (anthropic):", err);
      }
    },
  });
}
