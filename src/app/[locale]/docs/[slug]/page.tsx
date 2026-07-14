import { and, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { getLocale, setRequestLocale } from "next-intl/server";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Link } from "@/i18n/navigation";
import { db } from "@/db";
import { documentationPages } from "@/db/schema";

export default async function DocumentationPage({ params }: { params: Promise<{ slug: string }> }) {
  const [{ slug }, locale] = await Promise.all([params, getLocale()]);
  setRequestLocale(locale);
  const [page] = await db.select().from(documentationPages).where(and(eq(documentationPages.locale, locale), eq(documentationPages.slug, slug), eq(documentationPages.published, true))).limit(1);
  if (!page) notFound();
  return <main className="mx-auto min-h-screen max-w-3xl px-4 py-12 sm:px-6 sm:py-16"><Link href="/docs" className="text-sm font-bold underline decoration-2 hover:bg-yellow">← Documentation</Link><article className="mt-6"><h1 className="text-4xl font-black">{page.title}</h1>{page.summary && <p className="mt-3 text-lg font-medium text-muted">{page.summary}</p>}<div className="prose-chat mt-8 text-[15px]"><ReactMarkdown remarkPlugins={[remarkGfm]}>{page.content}</ReactMarkdown></div></article></main>;
}
