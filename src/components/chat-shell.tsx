"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { useRouter } from "@/i18n/navigation";

export type ChatMessage = { role: string; content: string };
export type ModelOption = { id: string; name: string };

export function ChatShell({
  conversationId,
  initialMessages,
  models,
  initialModel,
}: {
  conversationId?: string;
  initialMessages: ChatMessage[];
  models: ModelOption[];
  initialModel: string;
}) {
  const t = useTranslations("chat");
  const router = useRouter();
  const [messages, setMessages] = useState<ChatMessage[]>(initialMessages);
  const [model, setModel] = useState(initialModel);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const convIdRef = useRef<string | undefined>(conversationId);
  const abortRef = useRef<AbortController | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  async function send() {
    const content = input.trim();
    if (!content || streaming) return;
    setError(null);
    setInput("");
    setMessages((m) => [
      ...m,
      { role: "user", content },
      { role: "assistant", content: "" },
    ]);
    setStreaming(true);

    const controller = new AbortController();
    abortRef.current = controller;
    const isNewConversation = !convIdRef.current;

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          conversationId: convIdRef.current,
          model,
          content,
        }),
        signal: controller.signal,
      });

      if (!res.ok) {
        const data = await res.json().catch(() => null);
        const message =
          res.status === 402
            ? t("noCredits")
            : (data?.error?.message ?? "Erreur");
        setError(message);
        setMessages((m) => m.slice(0, -1));
        return;
      }

      const newConvId = res.headers.get("X-Conversation-Id");
      if (newConvId) {
        convIdRef.current = newConvId;
        if (isNewConversation) {
          window.history.replaceState(null, "", `/chat/${newConvId}`);
        }
      }

      const reader = res.body!.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let assistantText = "";

      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let idx;
        while ((idx = buffer.indexOf("\n")) !== -1) {
          const line = buffer.slice(0, idx).trim();
          buffer = buffer.slice(idx + 1);
          if (!line.startsWith("data:")) continue;
          const data = line.slice(5).trim();
          if (!data || data === "[DONE]") continue;
          try {
            const parsed = JSON.parse(data);
            const delta = parsed.choices?.[0]?.delta?.content;
            if (typeof delta === "string" && delta) {
              assistantText += delta;
              setMessages((m) => {
                const copy = [...m];
                copy[copy.length - 1] = {
                  role: "assistant",
                  content: assistantText,
                };
                return copy;
              });
            }
          } catch {
            // fragment incomplet
          }
        }
      }
    } catch (err) {
      if ((err as Error).name !== "AbortError") {
        setError("Erreur de connexion");
      }
    } finally {
      setStreaming(false);
      abortRef.current = null;
      // Met à jour la sidebar (titre / ordre des conversations) et le solde
      router.refresh();
    }
  }

  function stop() {
    abortRef.current?.abort();
  }

  return (
    <div className="h-full flex flex-col">
      <header className="flex items-center gap-3 border-b-2 border-ink bg-card px-4 py-3">
        <label className="text-xs font-bold uppercase">{t("model")}</label>
        <select
          value={model}
          onChange={(e) => setModel(e.target.value)}
          className="nb-input py-1.5 text-sm font-medium max-w-md"
        >
          {models.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
      </header>

      <div className="flex-1 overflow-y-auto">
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-4">
            <h2 className="text-3xl font-black">{t("emptyTitle")}</h2>
            <p className="mt-3 font-medium text-muted">{t("emptySubtitle")}</p>
          </div>
        ) : (
          <div className="max-w-3xl mx-auto px-4 py-6 space-y-6">
            {messages.map((m, i) => (
              <div
                key={i}
                className={m.role === "user" ? "flex justify-end" : ""}
              >
                {m.role === "user" ? (
                  <div className="max-w-[80%] nb-flat bg-yellow px-4 py-2.5 whitespace-pre-wrap font-medium">
                    {m.content}
                  </div>
                ) : (
                  <div className="prose-chat text-[15px]">
                    {m.content ? (
                      <ReactMarkdown remarkPlugins={[remarkGfm]}>
                        {m.content}
                      </ReactMarkdown>
                    ) : (
                      <span className="text-muted animate-pulse">…</span>
                    )}
                  </div>
                )}
              </div>
            ))}
            <div ref={bottomRef} />
          </div>
        )}
      </div>

      <footer className="border-t-2 border-ink bg-card px-4 py-4">
        {error && (
          <p className="max-w-3xl mx-auto mb-3 nb-flat bg-pink px-3 py-2 text-sm font-bold">
            {error}
          </p>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
          className="max-w-3xl mx-auto flex gap-2"
        >
          <textarea
            value={input}
            rows={1}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                send();
              }
            }}
            placeholder={t("placeholder")}
            className="nb-input flex-1 resize-none px-4 py-3"
          />
          {streaming ? (
            <button type="button" onClick={stop} className="nb-btn bg-pink px-5">
              {t("stop")}
            </button>
          ) : (
            <button
              type="submit"
              disabled={!input.trim()}
              className="nb-btn bg-blue px-5 disabled:opacity-40"
            >
              {t("send")}
            </button>
          )}
        </form>
      </footer>
    </div>
  );
}
