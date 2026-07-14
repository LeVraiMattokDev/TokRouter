import { and, asc, eq } from "drizzle-orm";
import { getLocale, getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { db } from "@/db";
import { documentationPages } from "@/db/schema";

export default async function DocumentationIndexPage() {
  const locale = await getLocale();
  setRequestLocale(locale);
  const t = await getTranslations("docs");
  const pages = await db.select({ slug: documentationPages.slug, title: documentationPages.title, summary: documentationPages.summary }).from(documentationPages).where(and(eq(documentationPages.locale, locale), eq(documentationPages.published, true))).orderBy(asc(documentationPages.sortOrder), asc(documentationPages.title));
  return <main className="mx-auto min-h-screen max-w-4xl px-4 py-12 sm:px-6 sm:py-16"><span className="nb-tag bg-green">{t("badge")}</span><h1 className="mt-4 text-4xl font-black">{t("title")}</h1><p className="mt-3 max-w-2xl font-medium text-muted">{t("subtitle")}</p>{pages.length === 0 ? <div className="nb-card mt-8 p-8 text-center font-medium text-muted">{t("empty")}</div> : <nav className="mt-8 grid gap-3 sm:grid-cols-2">{pages.map((page) => <Link key={page.slug} href={`/docs/${page.slug}`} className="nb-card p-5 hover:-translate-x-0.5 hover:-translate-y-0.5"><h2 className="font-black">{page.title}</h2>{page.summary && <p className="mt-2 text-sm font-medium text-muted">{page.summary}</p>}<span className="mt-4 inline-block text-sm font-bold underline decoration-2">{t("read")}</span></Link>)}</nav>}</main>;
}
