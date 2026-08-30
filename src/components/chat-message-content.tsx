"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { ExportFormat } from "@/lib/file-intent";

const EXTENSIONS: Record<string, string> = {
  html: "html", css: "css", javascript: "js", js: "js", jsx: "jsx", typescript: "ts",
  ts: "ts", tsx: "tsx", json: "json", markdown: "md", md: "md", python: "py", py: "py",
  bash: "sh", shell: "sh", sh: "sh", sql: "sql", xml: "xml", svg: "svg", yaml: "yml",
  yml: "yml", java: "java", c: "c", cpp: "cpp", csharp: "cs", go: "go", rust: "rs",
  ruby: "rb", php: "php", swift: "swift", kotlin: "kt", text: "txt", plaintext: "txt",
};

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function filenameForCode(source: string, language: string) {
  const hint = source.split("\n", 1)[0]?.match(/^(?:\/\/|#|<!--)\s*(?:file|filename)\s*:\s*([^\s>]+).*$/i)?.[1];
  if (hint) return hint.replace(/[\\/:*?"<>|]/g, "-");
  return `fichier.${EXTENSIONS[language] ?? "txt"}`;
}

export function detectPreviewLanguage(source: string, language: string) {
  const normalized = language.toLowerCase().trim();
  const aliases: Record<string, string> = {
    htm: "html",
    markup: "html",
    xhtml: "html",
    node: "javascript",
  };
  const declared = aliases[normalized] ?? normalized;
  if (["html", "css", "javascript", "js", "svg"].includes(declared)) return declared;

  const trimmed = source.trim();
  if (/^<svg\b[\s\S]*<\/svg>$/i.test(trimmed)) return "svg";
  if (
    /<!doctype\s+html/i.test(trimmed) ||
    /<html\b[\s\S]*<\/html>/i.test(trimmed) ||
    /<(?:head|body|main|section|article|div|form|nav)\b[^>]*>[\s\S]*<\/(?:head|body|main|section|article|div|form|nav)>/i.test(trimmed)
  ) return "html";
  return declared;
}

export function normalizeHtmlArtifacts(markdown: string) {
  const documentMatch = markdown.match(/(?:<!doctype\s+html[^>]*>\s*)?<html\b[\s\S]*<\/html>/i);
  if (!documentMatch) return markdown;
  const fencesBeforeDocument = markdown.slice(0, documentMatch.index).match(/```/g)?.length ?? 0;
  if (fencesBeforeDocument % 2 === 1) return markdown;
  return markdown.replace(documentMatch[0], `\n\n\`\`\`html\n${documentMatch[0]}\n\`\`\`\n\n`);
}

const previewRuntime = `<script>(()=>{const memoryStorage=()=>{const values=new Map();return{get length(){return values.size},key:index=>Array.from(values.keys())[index]??null,getItem:key=>values.has(String(key))?values.get(String(key)):null,setItem:(key,value)=>values.set(String(key),String(value)),removeItem:key=>values.delete(String(key)),clear:()=>values.clear()}};for(const name of ["localStorage","sessionStorage"]){try{void window[name].length}catch{Object.defineProperty(window,name,{value:memoryStorage(),configurable:true})}}})();</script>`;

export function previewDocument(source: string, language: string) {
  const csp = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data: blob: https:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'none'; font-src data:">`;
  if (language === "html") {
    if (/<head[\s>]/i.test(source)) return source.replace(/<head([^>]*)>/i, `<head$1>${csp}${previewRuntime}`);
    return `<!doctype html><html><head>${csp}${previewRuntime}</head><body>${source}</body></html>`;
  }
  if (language === "svg") return `<!doctype html><html><head>${csp}<style>body{margin:0;display:grid;place-items:center;min-height:100vh}svg{max-width:100%;height:auto}</style></head><body>${source}</body></html>`;
  if (language === "css") return `<!doctype html><html><head>${csp}<style>${source}</style></head><body><main><h1>Aperçu CSS</h1><p>Un paragraphe de démonstration avec <a href="#">un lien</a>.</p><button>Bouton</button><div class="card">Élément .card</div></main></body></html>`;
  return `<!doctype html><html><head>${csp}</head><body><pre id="output">Le JavaScript est exécuté dans une iframe isolée.</pre><script>const original=console.log;console.log=(...args)=>{document.getElementById('output').textContent+='\n'+args.map(String).join(' ');original(...args)};try{${source}\n}catch(error){document.getElementById('output').textContent+='\nErreur : '+error.message}</script></body></html>`;
}

function CodeArtifact({ source, language }: { source: string; language: string }) {
  const t = useTranslations("chat");
  const [copied, setCopied] = useState(false);
  const [previewOverride, setPreviewOverride] = useState<boolean | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const previewPanelRef = useRef<HTMLDivElement>(null);
  const normalizedLanguage = detectPreviewLanguage(source, language);
  const canPreview = ["html", "css", "javascript", "js", "svg"].includes(normalizedLanguage);
  const preview = previewOverride ?? normalizedLanguage === "html";
  const filename = filenameForCode(source, normalizedLanguage);

  useEffect(() => {
    const updateFullscreenState = () => setIsFullscreen(document.fullscreenElement === previewPanelRef.current);
    document.addEventListener("fullscreenchange", updateFullscreenState);
    return () => document.removeEventListener("fullscreenchange", updateFullscreenState);
  }, []);

  async function copy() {
    await navigator.clipboard.writeText(source);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1_500);
  }

  async function toggleFullscreen() {
    if (document.fullscreenElement) {
      await document.exitFullscreen();
      return;
    }
    await previewPanelRef.current?.requestFullscreen();
  }

  return (
    <div className={`code-artifact ${preview ? "has-preview" : ""}`}>
      <div className="code-artifact-toolbar">
        <div className="min-w-0">
          <span className="font-mono text-xs font-semibold">{filename}</span>
          <span className="ml-2 text-[10px] uppercase text-white/65">{normalizedLanguage || "code"}</span>
        </div>
        <div className="flex shrink-0 flex-wrap gap-1.5">
          {canPreview && (
            <button type="button" onClick={() => setPreviewOverride(!preview)} className="code-action">
              {preview ? t("closePreview") : t("previewCode")}
            </button>
          )}
          <button type="button" onClick={copy} className="code-action">{copied ? t("copied") : t("copyCode")}</button>
          <button type="button" onClick={() => downloadBlob(new Blob([source], { type: "text/plain;charset=utf-8" }), filename)} className="code-action">
            {t("downloadCode")}
          </button>
        </div>
      </div>
      <div className="code-artifact-body">
        <div className="code-source-panel">
          <pre><code className={`language-${normalizedLanguage}`}>{source}</code></pre>
        </div>
        {preview && (
          <div ref={previewPanelRef} className="code-preview-panel">
            <div className="code-preview-toolbar">
              <span>{t("isolatedPreview")}</span>
              <button type="button" onClick={toggleFullscreen} className="preview-action">
                {isFullscreen ? t("exitFullscreen") : t("fullscreenPreview")}
              </button>
            </div>
            <iframe
              title={`${t("previewCode")} ${filename}`}
              sandbox="allow-scripts"
              srcDoc={previewDocument(source, normalizedLanguage)}
              className="code-preview-frame"
            />
          </div>
        )}
      </div>
    </div>
  );
}

function GeneratedImage({ src, alt }: { src?: string; alt?: string }) {
  const t = useTranslations("chat");
  if (!src) return null;
  return (
    <figure className="generated-image-card">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={alt || t("generatedImage")} loading="lazy" />
      <figcaption>
        <span className="text-xs font-medium">{alt || t("generatedImage")}</span>
        <a href={src} target="_blank" rel="noreferrer" className="nb-btn bg-yellow px-3 py-1 text-xs">
          {t("openImage")}
        </a>
      </figcaption>
    </figure>
  );
}

export function ChatMessageContent({ content }: { content: string }) {
  const normalizedContent = normalizeHtmlArtifacts(content);
  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      components={{
        pre: ({ children }: { children?: ReactNode }) => <>{children}</>,
        code: ({ className, children }: { className?: string; children?: ReactNode }) => {
          const source = String(children ?? "").replace(/\n$/, "");
          const language = className?.match(/language-([\w-]+)/)?.[1] ?? "";
          if (!language && !source.includes("\n")) return <code>{children}</code>;
          return <CodeArtifact source={source} language={language || "text"} />;
        },
        img: ({ src, alt }) => <GeneratedImage src={typeof src === "string" ? src : undefined} alt={alt} />,
      }}
    >
      {normalizedContent}
    </ReactMarkdown>
  );
}

export function MessageActions({
  content,
  title,
  requestedFormat,
}: {
  content: string;
  title: string;
  requestedFormat?: ExportFormat | null;
}) {
  const t = useTranslations("chat");
  const [copied, setCopied] = useState(false);
  const [exporting, setExporting] = useState<string | null>(null);
  const [exportError, setExportError] = useState(false);

  async function copy() {
    await navigator.clipboard.writeText(content);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1_500);
  }

  async function exportMessage(format: string) {
    setExporting(format);
    setExportError(false);
    try {
      const response = await fetch("/api/export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content, title, format }),
      });
      if (!response.ok) throw new Error("EXPORT_FAILED");
      const disposition = response.headers.get("content-disposition") ?? "";
      const filename = disposition.match(/filename="([^"]+)"/)?.[1] ?? `reponse-tokrouter.${format}`;
      downloadBlob(await response.blob(), filename);
    } catch {
      setExportError(true);
    } finally {
      setExporting(null);
    }
  }

  return (
    <>
      {requestedFormat && (
        <div className="generated-file-card">
          <span className="generated-file-type">{requestedFormat.toUpperCase()}</span>
          <span className="min-w-0 flex-1">
            <strong className="block text-sm">{t("generatedFileReady", { format: requestedFormat.toUpperCase() })}</strong>
            <span className="block text-xs font-medium text-muted">{t("generatedFileHelp")}</span>
          </span>
          <button
            type="button"
            disabled={Boolean(exporting)}
            onClick={() => exportMessage(requestedFormat)}
            className="nb-btn bg-green px-3 py-1.5 text-xs disabled:opacity-50"
          >
            {exporting === requestedFormat ? t("exporting") : t("downloadGeneratedFile", { format: requestedFormat.toUpperCase() })}
          </button>
        </div>
      )}
      <div className="message-actions">
        <button type="button" onClick={copy}>{copied ? t("copied") : t("copyAnswer")}</button>
        <details>
          <summary>{exporting ? t("exporting") : t("exportAnswer")}</summary>
          <div className="message-export-menu">
            {["pdf", "docx", "md", "txt", "html"].map((format) => (
              <button key={format} type="button" disabled={Boolean(exporting)} onClick={() => exportMessage(format)}>
                {format.toUpperCase()}
              </button>
            ))}
          </div>
        </details>
        {exportError && <span className="font-medium text-red">{t("exportFailed")}</span>}
      </div>
    </>
  );
}
