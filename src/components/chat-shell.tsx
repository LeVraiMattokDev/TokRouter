"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Link, useRouter } from "@/i18n/navigation";
import { ChatMessageContent, MessageActions } from "@/components/chat-message-content";
import { detectRequestedExportFormat, removeFalseFileLimitation } from "@/lib/file-intent";

export type ChatMessage = { role: string; content: string; model?: string | null; attachments?: string[] };
export type ModelOption = {
  id: string;
  /** Alias public du modèle (models.apiAlias) ou, à défaut, son id réel. */
  apiId: string;
  name: string;
  category: string | null;
  supportsImages: boolean;
  canGenerateImages: boolean;
};

/** N'importe quel format d'image (PNG, JPEG, WEBP, GIF…) : le tri se fait
 *  sur le type MIME, jamais sur l'extension ou un format particulier. */
function isImageFile(file: File) {
  return file.type.startsWith("image/");
}

// Types non-image toujours acceptés (convertis en texte, aucun modèle
// vision requis) : sert uniquement à guider le sélecteur de fichiers natif,
// la validation réelle se fait dans handleFiles.
const MAX_FILE_BYTES = 20 * 1024 * 1024;
const MAX_TOTAL_BYTES = 40 * 1024 * 1024;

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
  const [imageGeneration, setImageGeneration] = useState(false);
  const [draggingFiles, setDraggingFiles] = useState(false);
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

  const modelSupportsImages = models.find((m) => m.id === model)?.supportsImages ?? false;
  const canGenerateImages = models.find((m) => m.id === model)?.canGenerateImages ?? false;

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
    if (!models.find((m) => m.id === next)?.canGenerateImages) setImageGeneration(false);
  }

  // Ajoute des fichiers sélectionnés, en retirant les images si le modèle
  // actuel ne les supporte pas (PDF/texte restent toujours acceptés).
  function handleFiles(selected: File[]) {
    if (selected.length === 0) return;
    const sizeAccepted = selected.filter((file) => file.size <= MAX_FILE_BYTES);
    const accepted = modelSupportsImages ? sizeAccepted : sizeAccepted.filter((f) => !isImageFile(f));
    const rejectedCount = sizeAccepted.length - accepted.length;
    if (sizeAccepted.length !== selected.length) {
      setError(t("fileTooLarge"));
      setErrorCode("invalid_file");
    }
    if (accepted.length > 0) {
      const merged = [...files];
      for (const file of accepted) {
        if (!merged.some((item) => item.name === file.name && item.size === file.size)) merged.push(file);
      }
      if (merged.length > 8) {
        setError(t("tooManyFiles"));
        setErrorCode("too_many_files");
      }
      const limited = merged.slice(0, 8);
      let total = 0;
      const withinTotalLimit = limited.filter((file) => {
        total += file.size;
        return total <= MAX_TOTAL_BYTES;
      });
      if (withinTotalLimit.length !== limited.length) {
        setError(t("filesTotalTooLarge"));
        setErrorCode("attachments_too_large");
      }
      setFiles(withinTotalLimit);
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
        attachments: filesToSend.map((file) => file.name),
      },
      { role: "assistant", content: "", model },
    ]);
    setStreaming(true);

    const controller = new AbortController();
    abortRef.current = controller;
    const isNewConversation = !convIdRef.current;
    let assistantText = "";

    try {
      const formData = new FormData();
      if (convIdRef.current) formData.set("conversationId", convIdRef.current);
      formData.set("model", model);
      formData.set("content", content);
      formData.set("imageGeneration", String(imageGeneration));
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
            : (data?.error?.message ?? (res.status === 402 ? t("noCredits") : t("genericError")));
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
                  model,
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
        setError(t("connectionError"));
        setErrorCode("connection_error");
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
      // Navigation vers l'URL de la conversation SEULEMENT après le stream
      if (isNewConversation && convIdRef.current) {
        router.replace(`/chat/${convIdRef.current}`);
      }
      // Nettoie le message assistant vide si le stream n'a rien produit
      if (!assistantText) {
        setMessages((m) => {
          const last = m[m.length - 1];
          if (last?.role === "assistant" && !last.content) {
            return m.slice(0, -1);
          }
          return m;
        });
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
    <div className="app-chat-shell h-full flex flex-col">
      <header className="app-chat-header flex items-center gap-3 border-b border-ink bg-card px-3 py-2.5 sm:px-4 sm:py-3">
        <button
          type="button"
          aria-label={t("openMenu")}
          className="lg:!hidden nb-btn bg-yellow px-3 py-1.5 cursor-pointer font-medium shrink-0"
          onClick={() => {
            const toggle = document.getElementById("sidebar-toggle") as HTMLInputElement | null;
            if (toggle) toggle.checked = !toggle.checked;
          }}
        >
          ☰
        </button>
        <p className="min-w-0 flex-1 truncate text-sm font-semibold sm:text-base">
          {title || t("newChat")}
        </p>
      </header>

      <div
        className="app-chat-scroll flex-1 overflow-y-auto"
        role="log"
        aria-live="polite"
        aria-relevant="additions text"
        aria-busy={streaming}
      >
        {messages.length === 0 ? (
          // `h-full` + `justify-center` centrait l'accueil mais, dès que son
          // contenu dépassait la hauteur disponible (mobile), il débordait des
          // deux côtés : le titre passait sous l'en-tête, hors d'atteinte du
          // défilement. `min-h-full` + marges automatiques centrent quand il y
          // a la place et laissent défiler normalement sinon.
          <div className="app-chat-empty flex min-h-full flex-col items-center px-4 py-8 text-center">
            <div className="my-auto w-full max-w-xl">
              <h2 className="text-3xl font-semibold">{t("emptyTitle")}</h2>
              <p className="mx-auto mt-3 max-w-md font-medium text-muted">{t("emptySubtitle")}</p>
              <div className="app-start-steps mt-6 grid gap-2 text-left sm:grid-cols-3">
                {(["startStepAsk", "startStepAttach", "startStepUse"] as const).map((key, index) => (
                  <div key={key} className="nb-flat p-3 text-sm">
                    <span className="app-step-number" aria-hidden="true">{index + 1}</span>
                    <p className="font-medium">{t(key)}</p>
                  </div>
                ))}
              </div>
              {/* Une simple pile `flex-wrap` centrée produisait des lignes de
                  largeurs très inégales : la grille garde des propositions
                  alignées et cliquables sur toute leur largeur. */}
              <div className="app-suggestions mt-7 grid w-full gap-2 text-left sm:grid-cols-2">
                {(t.raw("suggestions") as unknown as string[]).map((s: string) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => {
                      setInput(s);
                      // focus the textarea
                      textareaRef.current?.focus();
                    }}
                    className="app-suggestion"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="app-message-list mx-auto max-w-3xl space-y-6 px-4 py-6">
            {messages.map((m, i) => {
              const requestedFormat = m.role === "assistant"
                ? detectRequestedExportFormat(messages[i - 1]?.content ?? "")
                : null;
              const renderedContent = requestedFormat ? removeFalseFileLimitation(m.content) : m.content;
              return (
                <div
                  key={i}
                  className={m.role === "user" ? "flex justify-end" : ""}
                >
                {m.role === "user" ? (
                  <div className="app-message-user max-w-[80%] nb-flat bg-blue/12 px-4 py-2.5 whitespace-pre-wrap font-medium">
                    <p>{m.content}</p>
                    {m.model && <span className="nb-tag mt-2 bg-card text-[10px]">{modelName(m.model, models)}</span>}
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
                  <div className="app-message-assistant">
                    {m.model && <span className="nb-tag mb-2 text-[10px]">{modelName(m.model, models)}</span>}
                    <div className="prose-chat text-[15px]">
                    {renderedContent ? (
                      <>
                        <ChatMessageContent content={renderedContent} />
                        <MessageActions
                          content={renderedContent}
                          title={title || t("newChat")}
                          requestedFormat={requestedFormat}
                        />
                      </>
                    ) : (
                      <span className="thinking-bubble" role="status">
                        <span className="sr-only">{t("thinking")}</span>
                      </span>
                    )}
                    </div>
                  </div>
                )}
                </div>
              );
            })}
            <div ref={bottomRef} />
          </div>
        )}
      </div>

      <footer className="app-chat-composer-region bg-paper px-3 pb-3 pt-2 sm:px-4 sm:pb-4">
        {error && (
          <div role="alert" className="max-w-3xl mx-auto mb-3 nb-flat bg-pink px-4 py-2.5 text-sm font-medium flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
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
          <div
            className={`app-chat-composer nb-card bg-card p-2 sm:p-2.5 space-y-2 transition-shadow ${draggingFiles ? "ring-2 ring-blue" : ""}`}
            onDragEnter={(event) => { event.preventDefault(); setDraggingFiles(true); }}
            onDragOver={(event) => event.preventDefault()}
            onDragLeave={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget as Node)) setDraggingFiles(false);
            }}
            onDrop={(event) => {
              event.preventDefault();
              setDraggingFiles(false);
              handleFiles(Array.from(event.dataTransfer.files));
            }}
          >
            {files.length > 0 && (
              <div className="flex flex-wrap gap-2 px-1 pt-1">
                {files.map((file) => (
                  <SelectedFileChip
                    key={`${file.name}-${file.size}`}
                    file={file}
                    onClick={() => setFiles((current) => current.filter((item) => item !== file))}
                    removeLabel={t("removeFile")}
                  />
                ))}
              </div>
            )}
            <div className="flex items-end gap-2">
              <input
                ref={fileInputRef}
                type="file"
                multiple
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
                +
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
                  disabled={
                    models.length === 0 ||
                    (!input.trim() && files.length === 0) ||
                    (!isPaying && input.length > freeTierCharLimit)
                  }
                  className="nb-btn bg-blue px-5 disabled:opacity-40 shrink-0"
                >
                  {t("send")}
                </button>
              )}
            </div>
            <div className="flex items-center justify-between gap-2 px-1">
              {/* Sans modèle activé, le `select` était une pastille vide de
                  20 px, sans indication de ce qui manquait. */}
              {models.length === 0 ? (
                <p className="app-model-missing">{t("noModelsAvailable")}</p>
              ) : (
                <div className="app-model-field min-w-0">
                  <label htmlFor="chat-model">{t("model")}</label>
                  <select
                    id="chat-model"
                    value={model}
                    onChange={(e) => handleModelChange(e.target.value)}
                    disabled={streaming}
                    className="app-model-select"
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
              )}
              {!isPaying && (
                <span
                  className={`shrink-0 text-xs font-medium font-mono ${
                    input.length > freeTierCharLimit
                      ? "bg-pink px-1.5 py-0.5 text-ink"
                      : "text-muted"
                  }`}
                >
                  {input.length} / {freeTierCharLimit}
                </span>
              )}
            </div>
            <div className="app-chat-tools flex flex-wrap items-center gap-2 border-t border-ink/20 px-1 pt-2">
              <span className="text-xs font-medium text-muted">{t("toolsLabel")}</span>
              <button
                type="button"
                disabled={!canGenerateImages || streaming}
                onClick={() => setImageGeneration((value) => !value)}
                aria-pressed={imageGeneration}
                className={`nb-tag text-xs disabled:cursor-not-allowed disabled:opacity-40 ${imageGeneration ? "bg-yellow" : "bg-paper"}`}
                title={canGenerateImages ? t("imageModeHelp") : t("imageModeUnavailable")}
              >
                {imageGeneration ? t("imageModeOn") : t("imageMode")}
              </button>
              {/* Glisser-déposer : sans objet sur un écran tactile. */}
              <span className="hidden text-xs text-muted sm:inline">{t("dropFilesHint")}</span>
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

function SelectedFileChip({
  file,
  onClick,
  removeLabel,
}: {
  file: File;
  onClick: () => void;
  removeLabel: string;
}) {
  const [preview] = useState<string | null>(() => isImageFile(file) ? URL.createObjectURL(file) : null);
  useEffect(() => {
    return () => { if (preview) URL.revokeObjectURL(preview); };
  }, [preview]);

  const extension = file.name.includes(".") ? file.name.split(".").pop()?.toUpperCase() : "FILE";
  const size = file.size >= 1024 * 1024
    ? `${(file.size / (1024 * 1024)).toFixed(1)} Mo`
    : `${Math.max(1, Math.round(file.size / 1024))} Ko`;

  return (
    <button type="button" onClick={onClick} className="selected-file" title={removeLabel}>
      {preview ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={preview} alt="" />
      ) : (
        <span className="selected-file-kind">{extension}</span>
      )}
      <span className="min-w-0 text-left">
        <span className="block max-w-44 truncate font-medium">{file.name}</span>
        <span className="block text-[10px] opacity-65">{size}</span>
      </span>
      <span aria-hidden="true" className="font-semibold">×</span>
    </button>
  );
}
