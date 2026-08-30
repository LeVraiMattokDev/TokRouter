"use client";

import { useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  createDocumentationPageAction,
  deleteDocumentationPageAction,
  updateDocumentationPageAction,
} from "@/lib/actions";
import { useRouter } from "@/i18n/navigation";

type DocumentationPage = {
  id: string;
  locale: string;
  slug: string;
  title: string;
  summary: string;
  content: string;
  published: boolean;
  sortOrder: number;
};

type Labels = {
  newPage: string;
  noPages: string;
  title: string;
  slug: string;
  summary: string;
  content: string;
  language: string;
  published: string;
  order: string;
  save: string;
  delete: string;
  deleteConfirm: string;
  previewHint: string;
  livePreview: string;
};

export function DocumentationManager({ pages, labels }: { pages: DocumentationPage[]; labels: Labels }) {
  const router = useRouter();
  const [selectedId, setSelectedId] = useState<string | null>(pages[0]?.id ?? null);
  const [busy, setBusy] = useState(false);
  const selected = pages.find((page) => page.id === selectedId) ?? pages[0] ?? null;

  async function create(locale: "fr" | "en") {
    setBusy(true);
    try {
      const page = await createDocumentationPageAction(locale);
      setSelectedId(page.id);
      router.refresh();
    } catch (error) {
      alert(error instanceof Error ? error.message : "Une erreur est survenue.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[260px_minmax(0,1fr)]">
      <aside className="nb-card h-fit p-3">
        <div className="mb-3 flex gap-2">
          {/* Deux créations équivalentes : aucune n'est « l'action principale »,
              elles restent donc neutres toutes les deux. */}
          <button disabled={busy} onClick={() => create("fr")} className="nb-btn flex-1 px-2 py-1.5 text-xs">+ FR</button>
          <button disabled={busy} onClick={() => create("en")} className="nb-btn flex-1 px-2 py-1.5 text-xs">+ EN</button>
        </div>
        <p className="mb-2 px-1 text-xs font-semibold uppercase text-muted">{labels.newPage}</p>
        {pages.length === 0 ? (
          <p className="p-2 text-sm font-medium text-muted">{labels.noPages}</p>
        ) : (
          <div className="space-y-1">
            {pages.map((page) => (
              <button
                key={page.id}
                type="button"
                onClick={() => setSelectedId(page.id)}
                className={`w-full border border-transparent px-2 py-2 text-left text-sm font-medium ${selected?.id === page.id ? "border-ink bg-yellow" : "hover:bg-paper"}`}
              >
                <span className="block truncate">{page.title}</span>
                <span className="mt-0.5 block text-xs font-mono font-medium text-muted">{page.locale.toUpperCase()} · /docs/{page.slug}{page.published ? " · publié" : ""}</span>
              </button>
            ))}
          </div>
        )}
      </aside>

      {selected ? (
        <DocumentationEditor key={selected.id} page={selected} labels={labels} onDeleted={() => { setSelectedId(null); router.refresh(); }} />
      ) : (
        <div className="nb-card flex min-h-64 items-center justify-center p-8 text-center text-muted font-medium">{labels.noPages}</div>
      )}
    </div>
  );
}

function DocumentationEditor({ page, labels, onDeleted }: { page: DocumentationPage; labels: Labels; onDeleted: () => void }) {
  const router = useRouter();
  const [title, setTitle] = useState(page.title);
  const [slug, setSlug] = useState(page.slug);
  const [summary, setSummary] = useState(page.summary);
  const [content, setContent] = useState(page.content);
  const [locale, setLocale] = useState(page.locale);
  const [published, setPublished] = useState(page.published);
  const [sortOrder, setSortOrder] = useState(String(page.sortOrder));
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true);
    try {
      await updateDocumentationPageAction({
        id: page.id,
        title,
        slug,
        summary,
        content,
        locale,
        published,
        sortOrder: Number(sortOrder),
      });
      router.refresh();
    } catch (error) {
      alert(error instanceof Error ? error.message : "Une erreur est survenue.");
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!window.confirm(labels.deleteConfirm)) return;
    setBusy(true);
    try {
      await deleteDocumentationPageAction(page.id);
      onDeleted();
    } catch (error) {
      alert(error instanceof Error ? error.message : "Une erreur est survenue.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={(event) => { event.preventDefault(); void save(); }} className="nb-card p-4 sm:p-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="text-sm font-medium">{labels.title}<input value={title} onChange={(event) => setTitle(event.target.value)} className="nb-input mt-1 w-full" maxLength={120} required /></label>
        <label className="text-sm font-medium">{labels.slug}<input value={slug} onChange={(event) => setSlug(event.target.value.toLowerCase().replace(/\s+/g, "-"))} className="nb-input mt-1 w-full font-mono" pattern="[a-z0-9]+(-[a-z0-9]+)*" required /></label>
        <label className="text-sm font-medium">{labels.language}<select value={locale} onChange={(event) => setLocale(event.target.value)} className="nb-input mt-1 w-full"><option value="fr">Français</option><option value="en">English</option></select></label>
        <label className="text-sm font-medium">{labels.order}<input value={sortOrder} onChange={(event) => setSortOrder(event.target.value)} type="number" className="nb-input mt-1 w-full" /></label>
      </div>
      <label className="mt-4 block text-sm font-medium">{labels.summary}<textarea value={summary} onChange={(event) => setSummary(event.target.value)} className="nb-input mt-1 min-h-20 w-full resize-y" maxLength={500} /></label>
      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <label className="block text-sm font-medium">{labels.content}<textarea value={content} onChange={(event) => setContent(event.target.value)} className="nb-input mt-1 min-h-96 w-full resize-y font-mono text-sm leading-6" required /></label>
        <section className="nb-flat hidden min-w-0 bg-paper p-4 xl:block">
          <p className="mb-3 text-sm font-semibold">{labels.livePreview}</p>
          <div className="prose-chat max-h-[31rem] overflow-y-auto pr-2 text-sm"><ReactMarkdown remarkPlugins={[remarkGfm]}>{content || "_Aucun contenu_"}</ReactMarkdown></div>
        </section>
      </div>
      <p className="mt-2 text-xs font-medium text-muted">{labels.previewHint}</p>
      <label className="mt-4 flex items-center gap-2 text-sm font-medium"><input type="checkbox" checked={published} onChange={(event) => setPublished(event.target.checked)} className="nb-check" /> {labels.published}</label>
      <div className="mt-5 flex flex-wrap gap-3"><button disabled={busy} type="submit" className="nb-btn bg-green">{busy ? "…" : labels.save}</button><button disabled={busy} type="button" onClick={remove} className="nb-btn bg-pink">{labels.delete}</button></div>
    </form>
  );
}
