import { notFound } from "next/navigation";
import { getLocale, getTranslations, setRequestLocale } from "next-intl/server";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Link } from "@/i18n/navigation";
import { getDocumentationFile } from "@/lib/documentation";

export default async function DocumentationPage({ params }: { params: Promise<{ slug: string }> }) {
  const [{ slug }, locale] = await Promise.all([params, getLocale()]);
  setRequestLocale(locale);
  const t = await getTranslations("docs");
  const page = await getDocumentationFile(slug);
  // On accepte toujours un lien direct vers une page qui n'existe pas encore
  // dans la langue courante (ex: ancien favori), mais on le signale au lieu
  // de laisser croire que le contenu a été traduit.
  if (!page || !page.published || (page.locale !== locale && page.locale !== "fr")) notFound();
  const isUntranslated = page.locale !== locale;
  return (
    <main className="mx-auto min-h-screen max-w-3xl px-4 py-12 sm:px-6 sm:py-16">
      <Link href="/docs" className="text-sm font-bold underline decoration-2 hover:bg-yellow">← Documentation</Link>
      {isUntranslated && (
        <p className="mt-4 nb-tag bg-yellow inline-block">{t("fallbackNotice")}</p>
      )}
      <article className="mt-6">
        <div className="prose-chat text-[15px]">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{page.content}</ReactMarkdown>
        </div>
      </article>
    </main>
  );
}
