import { getLocale, getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { getDocumentationFiles } from "@/lib/documentation";

export default async function DocumentationIndexPage() {
  const locale = await getLocale();
  setRequestLocale(locale);
  const t = await getTranslations("docs");
  const published = (await getDocumentationFiles()).filter((page) => page.published);
  // Priorité stricte à la langue demandée : on ne mélange jamais des pages
  // FR et EN dans le même listing. On ne retombe sur le français que si
  // aucune page n'existe encore dans la langue courante.
  const localizedPages = published.filter((page) => page.locale === locale);
  const usingFallback = localizedPages.length === 0 && locale !== "fr";
  const pages = usingFallback ? published.filter((page) => page.locale === "fr") : localizedPages;
  return <main className="mx-auto min-h-screen max-w-4xl px-4 py-12 sm:px-6 sm:py-16"><span className="nb-tag bg-green">{t("badge")}</span><h1 className="mt-4 text-4xl font-black">{t("title")}</h1><p className="mt-3 max-w-2xl font-medium text-muted">{t("subtitle")}</p>{usingFallback && <p className="mt-4 nb-tag bg-yellow inline-block">{t("fallbackNotice")}</p>}{pages.length === 0 ? <div className="nb-card mt-8 p-8 text-center font-medium text-muted">{t("empty")}</div> : <nav className="mt-8 grid gap-3 sm:grid-cols-2">{pages.map((page) => <Link key={page.slug} href={`/docs/${page.slug}`} className="nb-card p-5 hover:-translate-x-0.5 hover:-translate-y-0.5"><h2 className="font-black">{page.title}</h2>{page.summary && <p className="mt-2 text-sm font-medium text-muted">{page.summary}</p>}<span className="mt-4 inline-block text-sm font-bold underline decoration-2">{t("read")}</span></Link>)}</nav>}</main>;
}
