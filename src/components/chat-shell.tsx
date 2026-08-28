"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Link, useRouter } from "@/i18n/navigation";
import {
  splitGeneratedFileSegments,
  type MessageSegment,
} from "@/lib/generated-files";

/** Pièce jointe d'un message. `imageUrl` n'est renseignée que pour une image
 *  conservée en base : elle est servie par /api/files/attachments/<id>, jamais
 *  inlinée dans la page. */
export type ChatAttachment = { name: string; imageUrl?: string };
export type ChatMessage = {
  role: string;
  content: string;
  model?: string | null;
  attachments?: ChatAttachment[];
  /** Images produites par le modèle : data URL pendant le streaming, URL
   *  /api/files/images/<id> une fois la conversation rechargée. */
  images?: string[];
};
export type ModelOption = {
  id: string;
  /** Alias public du modèle (models.apiAlias) ou, à défaut, son id réel. */
  apiId: string;
  name: string;
  category: string | null;
  supportsImages: boolean;
  /** Le modèle sait produire des images (models.supportsImageOutput). */
  supportsImageOutput: boolean;
};

/** N'importe quel format d'image (PNG, JPEG, WEBP, GIF…) : le tri se fait
 *  sur le type MIME, jamais sur l'extension ou un format particulier. */
function isImageFile(file: File) {
  return file.type.startsWith("image/");
}

// Types non-image toujours acceptés (convertis en texte, aucun modèle
// vision requis) : sert uniquement à guider le sélecteur de fichiers natif,
// la validation réelle se fait dans handleFiles.
const NON_IMAGE_ACCEPT =
  ".pdf,.txt,.md,.markdown,.csv,.json,.xml,.yaml,.yml,.log,.ts,.tsx,.js,.jsx,.py,.html,.css";

export function ChatShell({
  conversationId,
  title,
  initialMessages,
  models,
  initialModel,
  isPaying = false,
  freeTierCharLimit = 100,
}: {
  conversationId?: string;
  title?: string;
  initialMessages: ChatMessage[];
  models: ModelOption[];
  initialModel: string;
  isPaying?: boolean;
  freeTierCharLimit?: number;
}) {
  const t = useTranslations("chat");
  const router = useRouter();

  // Restaure le dernier modèle utilisé (nouvelle conversation seulement)
  const resolvedModel = (() => {
    if (conversationId) return initialModel;
    try {
      const stored = localStorage.getItem("tokrouter_last_model");
      if (stored && models.some((m) => m.id === stored)) return stored;
    } catch { /* localStorage indisponible */ }
    return initialModel;
  })();

  const [messages, setMessages] = useState<ChatMessage[]>(initialMessages);
  const [model, setModel] = useState(resolvedModel);
  const [input, setInput] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const convIdRef = useRef<string | undefined>(conversationId);
  const abortRef = useRef<AbortController | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const inputId = useId();

  const modelGroups = models.reduce<Record<string, ModelOption[]>>((groups, option) => {
    const category = option.category?.trim() || t("otherModels");
    (groups[category] ??= []).push(option);
    return groups;
  }, {});

  const selectedModel = models.find((m) => m.id === model);
  const modelSupportsImages = selectedModel?.supportsImages ?? false;
  const modelGeneratesImages = selectedModel?.supportsImageOutput ?? false;

  // Persiste le modèle choisi
  function handleModelChange(next: string) {
    setModel(next);
    try { localStorage.setItem("tokrouter_last_model", next); } catch { /* */ }
    // Les PDF et fichiers texte restent valables pour tout modèle ; seules
    // les images requièrent un modèle vision, on ne retire donc que celles-ci
    // si le nouveau modèle ne les supporte pas.
    if (!models.find((m) => m.id === next)?.supportsImages) {
      setFiles((current) => current.filter((f) => !isImageFile(f)));
    }
  }

  // Ajoute des fichiers sélectionnés, en retirant les images si le modèle
  // actuel ne les supporte pas (PDF/texte restent toujours acceptés).
  function handleFiles(selected: File[]) {
    if (selected.length === 0) return;
    const accepted = modelSupportsImages ? selected : selected.filter((f) => !isImageFile(f));
    const rejectedCount = selected.length - accepted.length;
    if (accepted.length > 0) {
      setFiles((current) => [...current, ...accepted].slice(0, 8));
    }
    if (rejectedCount > 0) {
      setError(t("imagesNotSupported", { model: modelName(model, models) }));
      setErrorCode(null);
    }
  }

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  async function send() {
    const content = input.trim();
    if ((!content && files.length === 0) || streaming) return;
    if (!isPaying && input.length > freeTierCharLimit) {
      setError(`Message trop long. La version gratuite est limitée à ${freeTierCharLimit} caractères.`);
      setErrorCode("message_too_long");
      return;
    }
    const filesToSend = files;
    setError(null);
    setErrorCode(null);
    setInput("");
    if (textareaRef.current) textareaRef.current.style.height = "auto";
    setFiles([]);
    if (fileInputRef.current) fileInputRef.current.value = "";
    setMessages((m) => [
      ...m,
      {
        role: "user",
        model,
        content:
          content ||
          `Fichier${filesToSend.length > 1 ? "s" : ""} joint${filesToSend.length > 1 ? "s" : ""}: ${filesToSend
            .map((file) => file.name)
            .join(", ")}`,
        attachments: filesToSend.map((file) => ({
          name: file.name,
          // Aperçu local en attendant le rechargement de la conversation, qui
          // servira ensuite l'image depuis /api/files/attachments/<id>.
          imageUrl: isImageFile(file) ? URL.createObjectURL(file) : undefined,
        })),
      },
      { role: "assistant", content: "", model },
    ]);
    setStreaming(true);

    const controller = new AbortController();
    abortRef.current = controller;
    const isNewConversation = !convIdRef.current;
    let assistantText = "";
    // Images produites par le modèle pendant ce tour : affichées tout de suite
    // via leur data URL, avant même d'être enregistrées côté serveur.
    const assistantImages: string[] = [];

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
        const code = data?.error?.code;
        // Messages serveur déjà traduits, on utilise t("noCredits") seulement
        // en fallback pour les 402 sans message explicite.
        const message =
          res.status === 402 && code === "subscription_required"
            ? t("subscriptionRequired")
            : (data?.error?.message ?? (res.status === 402 ? t("noCredits") : "Erreur"));
        setError(message);
        setErrorCode(code ?? null);
        setMessages((m) => m.slice(0, -1));
        return;
      }

      const newConvId = res.headers.get("X-Conversation-Id");
      if (newConvId) {
        convIdRef.current = newConvId;
      }

      if (!res.body) {
        throw new Error("EMPTY_RESPONSE");
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      assistantText = "";
      assistantImages.length = 0;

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
            const delta = parsed.choices?.[0]?.delta;
            const chunk = typeof delta?.content === "string" ? delta.content : "";
            const images = extractDeltaImages(delta);
            if (!chunk && images.length === 0) continue;
            assistantText += chunk;
            assistantImages.push(...images);
            setMessages((m) => {
              const copy = [...m];
              copy[copy.length - 1] = {
                role: "assistant",
                content: assistantText,
                model,
                images: [...assistantImages],
              };
              return copy;
            });
          } catch {
            // fragment incomplet
          }
        }
      }
    } catch (err) {
      if ((err as Error).name !== "AbortError") {
        setError("Erreur de connexion");
        setErrorCode("connection_error");
      }
      setMessages(dropEmptyAssistant);
    } finally {
      setStreaming(false);
      abortRef.current = null;
      // Navigation vers l'URL de la conversation SEULEMENT après le stream
      if (isNewConversation && convIdRef.current) {
        router.replace(`/chat/${convIdRef.current}`);
      }
      // Nettoie le message assistant vide si le stream n'a rien produit
      // (ni texte, ni image).
      if (!assistantText && assistantImages.length === 0) {
        setMessages(dropEmptyAssistant);
      }
      // Met à jour la sidebar (titre / ordre des conversations) et le solde
      router.refresh();
    }
  }

  function stop() {
    abortRef.current?.abort();
  }

  function resizeTextarea(element: HTMLTextAreaElement) {
    element.style.height = "auto";
    element.style.height = `${Math.min(element.scrollHeight, 180)}px`;
  }

  return (
    <div className="h-full flex flex-col">
      <header className="flex items-center gap-3 border-b-2 border-ink bg-card px-3 py-2.5 sm:px-4 sm:py-3">
        <label
          htmlFor="sidebar-toggle"
          aria-label={t("openMenu")}
          className="lg:!hidden nb-btn bg-yellow px-3 py-1.5 cursor-pointer font-bold shrink-0"
        >
          ☰
        </label>
        <p className="min-w-0 flex-1 truncate text-sm font-black sm:text-base">
          {title || t("newChat")}
        </p>
      </header>

      <div className="flex-1 overflow-y-auto">
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center px-4 py-8 text-center">
            <div className="w-full max-w-xl">
              <h2 className="text-3xl font-black">{t("emptyTitle")}</h2>
              <p className="mx-auto mt-3 max-w-md font-medium text-muted">{t("emptySubtitle")}</p>
            </div>
            <div className="mt-7 flex max-w-xl flex-wrap justify-center gap-2">
              {(t.raw("suggestions") as unknown as string[]).map((s: string) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => {
                    setInput(s);
                    // focus the textarea
                    textareaRef.current?.focus();
                  }}
                  className="nb-tag bg-card px-3 py-1.5 text-sm hover:bg-yellow focus-visible:outline-3 focus-visible:outline-blue focus-visible:outline-offset-2"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="mx-auto max-w-3xl space-y-6 px-4 py-6">
            {messages.map((m, i) => (
              <div
                key={i}
                className={m.role === "user" ? "flex justify-end" : ""}
              >
                {m.role === "user" ? (
                  <div className="max-w-[80%] nb-flat bg-blue/12 px-4 py-2.5 whitespace-pre-wrap font-medium">
                    <p>{m.content}</p>
                    {m.model && <span className="nb-tag mt-2 bg-card text-[10px]">{modelName(m.model, models)}</span>}
                    {m.attachments && m.attachments.length > 0 && (
                      <div className="mt-2 space-y-2">
                        <div className="flex flex-wrap gap-1">
                          {m.attachments.map((attachment) => (
                            <span key={attachment.name} className="nb-tag bg-card text-xs">
                              Fichier · {attachment.name}
                            </span>
                          ))}
                        </div>
                        {m.attachments.some((attachment) => attachment.imageUrl) && (
                          <div className="flex flex-wrap gap-2">
                            {m.attachments
                              .filter((attachment) => attachment.imageUrl)
                              .map((attachment) => (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  key={attachment.imageUrl}
                                  src={attachment.imageUrl}
                                  alt={attachment.name}
                                  className="max-h-48 w-auto border-2 border-ink"
                                />
                              ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ) : (
                  <div>
                    {m.model && <span className="nb-tag mb-2 bg-blue text-[10px]">{modelName(m.model, models)}</span>}
                    <div className="prose-chat text-[15px]">
                    {m.content ? (
                      <AssistantContent
                        content={m.content}
                        labels={{
                          generatedFile: t("generatedFile"),
                          download: t("downloadFile"),
                          generating: t("generatingFile"),
                          error: t("downloadError"),
                        }}
                      />
                    ) : m.images?.length ? null : (
                      <span className="thinking-bubble" />
                    )}
                    </div>
                    {m.images && m.images.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-2">
                        {m.images.map((src, index) => (
                          // Une image générée n'a pas de description : l'alt
                          // reprend le rang de l'image dans la réponse.
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            key={`${src.slice(0, 64)}-${index}`}
                            src={src}
                            alt={t("generatedImageAlt", { index: index + 1 })}
                            className="max-h-96 w-auto border-2 border-ink"
                          />
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}
            <div ref={bottomRef} />
          </div>
        )}
      </div>

      <footer className="bg-paper px-3 pb-3 pt-2 sm:px-4 sm:pb-4">
        {error && (
          <div className="max-w-3xl mx-auto mb-3 nb-flat bg-pink px-4 py-2.5 text-sm font-bold flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <span>{error}</span>
            {(errorCode === "daily_limit_reached" || errorCode === "insufficient_credits" || errorCode === "subscription_required" || errorCode === "message_too_long") && (
              <Link
                href={errorCode === "insufficient_credits" ? "/settings" : "/pricing"}
                className="nb-btn bg-yellow text-xs py-1.5 px-3 shrink-0 text-center"
              >
                {errorCode === "insufficient_credits" ? t("rechargeCta") : t("upgradeCta")}
              </Link>
            )}
          </div>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
          className="mx-auto max-w-3xl"
        >
          <div className="nb-card bg-card p-2 sm:p-2.5 space-y-2 transition-shadow focus-within:[box-shadow:5px_5px_0_var(--blue)]">
            {files.length > 0 && (
              <div className="flex flex-wrap gap-2 px-1 pt-1">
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
            <div className="flex items-end gap-2">
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept={modelSupportsImages ? undefined : NON_IMAGE_ACCEPT}
                className="hidden"
                onChange={(e) => {
                  handleFiles(Array.from(e.target.files ?? []));
                  e.target.value = "";
                }}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                aria-label={t("attachFileAria")}
                title={modelSupportsImages ? t("attachFile") : t("attachFileNoImages")}
                className="nb-btn shrink-0 bg-yellow px-3 text-base"
              >
                📎
              </button>
              <label htmlFor={inputId} className="sr-only">
                {t("placeholder")}
              </label>
              <textarea
                id={inputId}
                ref={textareaRef}
                value={input}
                rows={1}
                onChange={(e) => {
                  setInput(e.target.value);
                  resizeTextarea(e.target);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    send();
                  }
                }}
                placeholder={t("placeholder")}
                className="min-w-0 flex-1 resize-none border-0 bg-transparent px-2 py-2 leading-6 focus:outline-none"
              />
              {streaming ? (
                <button
                  type="button"
                  onClick={stop}
                  className="nb-btn bg-pink px-5 shrink-0"
                >
                  {t("stop")}
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={(!input.trim() && files.length === 0) || (!isPaying && input.length > freeTierCharLimit)}
                  className="nb-btn bg-blue px-5 disabled:opacity-40 shrink-0"
                >
                  {t("send")}
                </button>
              )}
            </div>
            <div className="flex items-center justify-between gap-2 px-1">
              <div className="min-w-0">
                <label htmlFor="chat-model" className="sr-only">{t("model")}</label>
                <select
                  id="chat-model"
                  value={model}
                  onChange={(e) => handleModelChange(e.target.value)}
                  disabled={streaming || models.length === 0}
                  className="min-w-0 max-w-[60vw] rounded-md border-2 border-ink bg-paper px-2 py-1 text-xs font-bold sm:max-w-xs"
                >
                  {Object.entries(modelGroups).map(([category, options]) => (
                    <optgroup key={category} label={category}>
                      {options.map((option) => (
                        <option key={option.id} value={option.id}>
                          {option.name} — {option.apiId}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </div>
              {modelGeneratesImages && (
                <span className="nb-tag bg-green text-[10px] shrink-0">
                  {t("imageGenerationTag")}
                </span>
              )}
              {!isPaying && (
                <span
                  className={`shrink-0 text-xs font-bold font-mono ${
                    input.length > freeTierCharLimit
                      ? "bg-pink px-1.5 py-0.5 text-ink"
                      : "text-muted"
                  }`}
                >
                  {input.length} / {freeTierCharLimit}
                </span>
              )}
            </div>
          </div>
        </form>
      </footer>
    </div>
  );
}

function modelName(id: string, models: ModelOption[]) {
  return models.find((model) => model.id === id)?.name ?? id;
}

/** Images d'un événement SSE (`delta.images`), au format OpenRouter. Seules
 *  les data URLs sont retenues : jamais une URL distante arbitraire. */
function extractDeltaImages(delta: unknown): string[] {
  const images = (delta as { images?: unknown })?.images;
  if (!Array.isArray(images)) return [];
  return images.flatMap((entry) => {
    const url = (entry as { image_url?: { url?: unknown } })?.image_url?.url;
    return typeof url === "string" && url.startsWith("data:image/") ? [url] : [];
  });
}

/** Retire le message assistant en attente lorsqu'il n'a rien reçu. */
function dropEmptyAssistant(current: ChatMessage[]) {
  const last = current[current.length - 1];
  const empty = last?.role === "assistant" && !last.content && !last.images?.length;
  return empty ? current.slice(0, -1) : current;
}

/**
 * Réponse de l'assistant : du Markdown, entrecoupé des fichiers que le modèle
 * a produits (blocs `tokfile`, voir lib/generated-files.ts) rendus comme des
 * cartes de téléchargement plutôt que comme des pavés de code.
 */
function AssistantContent({
  content,
  labels,
}: {
  content: string;
  labels: { generatedFile: string; download: string; generating: string; error: string };
}) {
  const segments: MessageSegment[] = splitGeneratedFileSegments(content);
  return (
    <>
      {segments.map((segment, index) =>
        segment.type === "text" ? (
          <ReactMarkdown key={index} remarkPlugins={[remarkGfm]}>
            {segment.text}
          </ReactMarkdown>
        ) : (
          <GeneratedFileCard
            key={index}
            filename={segment.filename}
            content={segment.content}
            complete={segment.complete}
            labels={labels}
          />
        ),
      )}
    </>
  );
}

function GeneratedFileCard({
  filename,
  content,
  complete,
  labels,
}: {
  filename: string;
  content: string;
  complete: boolean;
  labels: { generatedFile: string; download: string; generating: string; error: string };
}) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  // Le fichier est fabriqué à la demande à partir du texte du message : rien
  // n'est stocké côté serveur, le téléchargement correspond toujours à ce qui
  // est affiché.
  async function download() {
    setBusy(true);
    setFailed(false);
    try {
      const res = await fetch("/api/files/render", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ filename, content }),
      });
      if (!res.ok) throw new Error("RENDER_FAILED");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      // Révoquer immédiatement annule le téléchargement sur certains
      // navigateurs : on laisse le temps au transfert de démarrer.
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="my-3 nb-flat bg-yellow px-4 py-3 flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0">
        <p className="text-xs font-bold uppercase">{labels.generatedFile}</p>
        <p className="truncate font-mono text-sm font-bold">{filename}</p>
        {failed && <p className="text-xs font-bold text-pink">{labels.error}</p>}
      </div>
      {complete ? (
        <button
          type="button"
          onClick={download}
          disabled={busy}
          className="nb-btn bg-card px-3 py-1.5 text-sm disabled:opacity-50"
        >
          {busy ? "…" : `⬇ ${labels.download}`}
        </button>
      ) : (
        <span className="text-xs font-bold">{labels.generating}</span>
      )}
    </div>
  );
}
