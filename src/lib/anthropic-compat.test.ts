import { describe, expect, it, vi } from "vitest";
import {
  anthropicToOpenAI,
  createAnthropicStreamTransformer,
  openAIResponseToAnthropic,
  type AnthropicRequest,
} from "./anthropic-compat";

describe("anthropicToOpenAI", () => {
  it("translates a simple text message", () => {
    const body: AnthropicRequest = {
      model: "anthropic/claude-sonnet-4.5",
      messages: [{ role: "user", content: "Bonjour" }],
    };
    const out = anthropicToOpenAI(body);
    expect(out.model).toBe("anthropic/claude-sonnet-4.5");
    expect(out.messages).toEqual([{ role: "user", content: "Bonjour" }]);
  });

  it("hoists the system prompt into a system message", () => {
    const body: AnthropicRequest = {
      model: "m",
      system: "You are helpful.",
      messages: [{ role: "user", content: "hi" }],
    };
    const out = anthropicToOpenAI(body);
    expect((out.messages as unknown[])[0]).toEqual({
      role: "system",
      content: "You are helpful.",
    });
  });

  it("translates tool_use blocks into OpenAI tool_calls", () => {
    const body: AnthropicRequest = {
      model: "m",
      messages: [
        {
          role: "assistant",
          content: [
            { type: "text", text: "Let me check." },
            { type: "tool_use", id: "toolu_1", name: "get_weather", input: { city: "Paris" } },
          ],
        },
      ],
    };
    const out = anthropicToOpenAI(body);
    const msg = (out.messages as Record<string, unknown>[])[0];
    expect(msg.role).toBe("assistant");
    expect(msg.content).toBe("Let me check.");
    expect(msg.tool_calls).toEqual([
      {
        id: "toolu_1",
        type: "function",
        function: { name: "get_weather", arguments: JSON.stringify({ city: "Paris" }) },
      },
    ]);
  });

  it("translates tool_result blocks into a separate tool message", () => {
    const body: AnthropicRequest = {
      model: "m",
      messages: [
        {
          role: "user",
          content: [
            { type: "tool_result", tool_use_id: "toolu_1", content: "22°C" },
          ],
        },
      ],
    };
    const out = anthropicToOpenAI(body);
    expect(out.messages).toEqual([
      { role: "tool", tool_call_id: "toolu_1", content: "22°C" },
    ]);
  });

  it("converts an image block into an OpenAI image_url part", () => {
    const body: AnthropicRequest = {
      model: "m",
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: "What's this?" },
            {
              type: "image",
              source: { type: "base64", media_type: "image/png", data: "AAAA" },
            },
          ],
        },
      ],
    };
    const out = anthropicToOpenAI(body);
    const msg = (out.messages as Record<string, unknown>[])[0];
    expect(msg.content).toEqual([
      { type: "text", text: "What's this?" },
      { type: "image_url", image_url: { url: "data:image/png;base64,AAAA" } },
    ]);
  });

  it("maps tool_choice variants to the OpenAI equivalents", () => {
    const base: AnthropicRequest = { model: "m", messages: [] };
    expect(anthropicToOpenAI({ ...base, tool_choice: { type: "auto" } }).tool_choice).toBe("auto");
    expect(anthropicToOpenAI({ ...base, tool_choice: { type: "any" } }).tool_choice).toBe("required");
    expect(
      anthropicToOpenAI({ ...base, tool_choice: { type: "tool", name: "get_weather" } }).tool_choice,
    ).toEqual({ type: "function", function: { name: "get_weather" } });
  });
});

describe("openAIResponseToAnthropic", () => {
  it("translates plain text content and token usage", () => {
    const out = openAIResponseToAnthropic({
      id: "chatcmpl-1",
      model: "openai/gpt-4o-mini",
      choices: [{ message: { content: "Hi there" }, finish_reason: "stop" }],
      usage: { prompt_tokens: 10, completion_tokens: 5 },
    });
    expect(out.content).toEqual([{ type: "text", text: "Hi there" }]);
    expect(out.usage).toEqual({ input_tokens: 10, output_tokens: 5 });
    expect(out.stop_reason).toBe("end_turn");
  });

  it("maps finish_reason to Anthropic stop_reason", () => {
    const withLength = openAIResponseToAnthropic({ choices: [{ finish_reason: "length" }] });
    expect(withLength.stop_reason).toBe("max_tokens");
    const withTools = openAIResponseToAnthropic({ choices: [{ finish_reason: "tool_calls" }] });
    expect(withTools.stop_reason).toBe("tool_use");
  });

  it("translates OpenAI tool_calls into tool_use blocks with parsed input", () => {
    const out = openAIResponseToAnthropic({
      choices: [
        {
          message: {
            tool_calls: [
              { id: "call_1", function: { name: "get_weather", arguments: '{"city":"Paris"}' } },
            ],
          },
          finish_reason: "tool_calls",
        },
      ],
    });
    expect(out.content).toEqual([
      { type: "tool_use", id: "call_1", name: "get_weather", input: { city: "Paris" } },
    ]);
  });

  it("falls back to an empty object when tool_call arguments are invalid JSON", () => {
    const out = openAIResponseToAnthropic({
      choices: [
        { message: { tool_calls: [{ id: "call_1", function: { name: "f", arguments: "{not json" } }] } },
      ],
    });
    expect((out.content[0] as { input: unknown }).input).toEqual({});
  });
});

describe("createAnthropicStreamTransformer", () => {
  async function runTransformer(sseLines: string[], onDone: (usage: unknown) => void) {
    const transformer = createAnthropicStreamTransformer({
      model: "m",
      onDone: async (usage) => {
        onDone(usage);
      },
    });
    const writer = transformer.writable.getWriter();
    const reader = transformer.readable.getReader();
    const encoder = new TextEncoder();
    const decoder = new TextDecoder();
    const events: string[] = [];

    const readAll = (async () => {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        events.push(decoder.decode(value));
      }
    })();

    for (const line of sseLines) {
      await writer.write(encoder.encode(line));
    }
    await writer.close();
    await readAll;
    return events.join("");
  }

  it("streams text deltas and closes the block on finish", async () => {
    const onDone = vi.fn();
    const output = await runTransformer(
      [
        `data: ${JSON.stringify({ id: "1", choices: [{ delta: { content: "Hel" } }] })}\n\n`,
        `data: ${JSON.stringify({ choices: [{ delta: { content: "lo" }, finish_reason: "stop" }] })}\n\n`,
        `data: [DONE]\n\n`,
      ],
      onDone,
    );
    expect(output).toContain("message_start");
    expect(output).toContain('"text_delta","text":"Hel"');
    expect(output).toContain('"text_delta","text":"lo"');
    expect(output).toContain("message_stop");
  });

  it("calls onDone exactly once, with the final usage — never charging twice for one stream", async () => {
    const onDone = vi.fn();
    await runTransformer(
      [
        `data: ${JSON.stringify({ choices: [{ delta: { content: "hi" } }] })}\n\n`,
        `data: ${JSON.stringify({ choices: [{ finish_reason: "stop" }], usage: { prompt_tokens: 3, completion_tokens: 1, cost: 0.002 } })}\n\n`,
      ],
      onDone,
    );
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(onDone).toHaveBeenCalledWith({ prompt_tokens: 3, completion_tokens: 1, cost: 0.002 });
  });

  it("calls onDone with null usage when the provider never sent one (still exactly once)", async () => {
    const onDone = vi.fn();
    await runTransformer([`data: ${JSON.stringify({ choices: [{ delta: { content: "hi" } }] })}\n\n`], onDone);
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(onDone).toHaveBeenCalledWith(null);
  });

  it("streams tool_use deltas keyed by tool index", async () => {
    const onDone = vi.fn();
    const output = await runTransformer(
      [
        `data: ${JSON.stringify({
          choices: [{ delta: { tool_calls: [{ index: 0, id: "call_1", function: { name: "get_weather", arguments: "" } }] } }],
        })}\n\n`,
        `data: ${JSON.stringify({
          choices: [{ delta: { tool_calls: [{ index: 0, function: { arguments: '{"city":"Paris"}' } }] } }],
        })}\n\n`,
      ],
      onDone,
    );
    expect(output).toContain('"tool_use","id":"call_1","name":"get_weather"');
    expect(output).toContain('"input_json_delta","partial_json":"{\\"city\\":\\"Paris\\"}"');
  });
});
