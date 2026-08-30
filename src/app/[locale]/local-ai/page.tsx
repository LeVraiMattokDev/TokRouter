import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { ProductPageHero } from "@/components/marketing/product-page";
import { LocalVisual } from "@/components/marketing/product-visuals";
import { PRODUCT_STATUS } from "@/lib/product-marketing";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return { title: "Local AI | PinLLM + TokRouter", description: locale === "fr" ? "Vision du routage local et cloud avec Ollama, LM Studio, llama.cpp et vLLM. Fonction à venir." : "The local and cloud routing vision for Ollama, LM Studio, llama.cpp, and vLLM. Coming soon.", alternates: { canonical: locale === "fr" ? "/local-ai" : `/${locale}/local-ai` }, openGraph: { title: "Local AI | PinLLM + TokRouter", description: "Cloud when needed. Local when possible.", images: [{ url: "/og.png", width: 1672, height: 941, alt: "Stop choosing AI models. TokRouter + PinLLM." }] }, twitter: { card: "summary_large_image", title: "Local AI", description: "Cloud when needed. Local when possible.", images: ["/og.png"] } };
}

export default async function LocalAiPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const fr = locale === "fr";
  return <main className="marketing-page product-detail-page"><ProductPageHero eyebrow="Local AI" title={fr ? "Le cloud quand nécessaire. Le local quand possible." : "Cloud when needed. Local when possible."} description={fr ? "TokRouter pourra sélectionner une exécution locale pour les tâches simples et réserver les API cloud aux tâches exigeantes. Ollama, LM Studio, llama.cpp et vLLM ne sont pas encore intégrés dans l’application actuelle. Le futur mode devra indiquer clairement où part chaque requête et quelles données quittent la machine." : "TokRouter will be able to select local execution for simple tasks and reserve cloud APIs for demanding tasks. Ollama, LM Studio, llama.cpp, and vLLM are not integrated into the current application yet. The future mode must clearly show where each request goes and what data leaves the machine."} status={PRODUCT_STATUS.localRouting} locale={locale} primary={{ href: "/changelog", label: fr ? "Consulter le changelog" : "View the changelog" }} secondary={{ href: "/tokrouter", label: "TokRouter" }}><LocalVisual locale={locale} /></ProductPageHero></main>;
}
