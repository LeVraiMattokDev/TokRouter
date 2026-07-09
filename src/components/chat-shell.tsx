"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { useRouter } from "@/i18n/navigation";

export type ChatMessage = { role: string; content: string; attachments?: string[] };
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
  const [files, setFiles] = useState<File[]>([]);
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const convIdRef = useRef<string | undefined>(conversationId);
  const abortRef = useRef<AbortController | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  async function send() {
    const content = input.trim();
    if ((!content && files.length === 0) || streaming) return;
    const filesToSend = files;
    setError(null);
    setInput("");
    setFiles([]);
    if (fileInputRef.current) fileInputRef.current.value = "";
    setMessages((m) => [
      ...m,
      {
        role: "user",
        content:
          content ||
          `Fichier${filesToSend.length > 1 ? "s" : ""} joint${filesToSend.length > 1 ? "s" : ""}: ${filesToSend
            .map((file) => file.name)
            .join(", ")}`,
        attachments: filesToSend.map((file) => file.name),
      },
      { role: "assistant", content: "" },
    ]);
    setStreaming(true);

    const controller = new AbortController();
    abortRef.current = controller;
    const isNewConversation = !convIdRef.current;

    try {
      const formData = new FormData();
      if (convIdRef.current) formData.set("conversationId", convIdRef.current);
      formData.set("model", model);
      formData.set("content", content);
      for (const file of filesToSend) formData.append("files", file);

      const res = await fetch("/api/chat", {
        method: "POST",
        body: formData,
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
          router.replace(`/chat/${newConvId}`);
        }
      }

      if (!res.body) {
        throw new Error("EMPTY_RESPONSE");
      }

      const reader = res.body.getReader();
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
      if ((err as Error).name === "AbortError") {
        setMessages((m) => {
          const last = m[m.length - 1];
          if (last?.role === "assistant" && !last.content) {
            return m.slice(0, -1);
          }
          return m;
        });
      } else {
        setError("Erreur de connexion");
        setMessages((m) => {
          const last = m[m.length - 1];
          if (last?.role === "assistant" && !last.content) {
            return m.slice(0, -1);
          }
          return m;
        });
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
      <header className="flex flex-wrap items-center gap-3 border-b-2 border-ink bg-card px-4 py-3">
        <div className="flex items-center gap-2">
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
        </div>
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
                    <p>{m.content}</p>
                    {m.attachments && m.attachments.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1">
                        {m.attachments.map((name) => (
                          <span key={name} className="nb-tag bg-card text-xs">
                            Fichier · {name}
                          </span>
                        ))}
                      </div>
                    )}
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
          className="max-w-3xl mx-auto space-y-2"
        >
          {files.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {files.map((file) => (
                <button
                  key={`${file.name}-${file.size}`}
                  type="button"
                  onClick={() =>
                    setFiles((current) =>
                      current.filter((item) => item !== file),
                    )
                  }
                  className="nb-tag bg-pink text-xs"
                  title={t("removeFile")}
                >
                  Fichier · {file.name} ×
                </button>
              ))}
            </div>
          )}
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              ref={fileInputRef}
              type="file"
              multiple
              className="hidden"
              onChange={(e) => {
                const selected = Array.from(e.target.files ?? []);
                setFiles((current) => [...current, ...selected].slice(0, 8));
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="nb-btn bg-yellow px-3"
            >
              {t("attachFile")}
            </button>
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
              className="nb-input min-w-0 flex-1 resize-none px-4 py-3"
            />
            {streaming ? (
              <button
                type="button"
                onClick={stop}
                className="nb-btn bg-pink px-5"
              >
                {t("stop")}
              </button>
            ) : (
              <button
                type="submit"
                disabled={!input.trim() && files.length === 0}
                className="nb-btn bg-blue px-5 disabled:opacity-40"
              >
                {t("send")}
              </button>
            )}
          </div>
        </form>
      </footer>
    </div>
  );
}
