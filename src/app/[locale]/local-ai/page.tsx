import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { ProductPageHero } from "@/components/marketing/product-page";
import { LocalVisual, PrivacyFlowVisual } from "@/components/marketing/product-visuals";
import { MarketingSection } from "@/components/marketing/section";
import { PRODUCT_STATUS } from "@/lib/product-marketing";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return { title: "Local AI | PinLLM + TokRouter", description: locale === "fr" ? "Vision du routage local et cloud avec Ollama, LM Studio, llama.cpp et vLLM. Fonction à venir." : "The local and cloud routing vision for Ollama, LM Studio, llama.cpp, and vLLM. Coming soon.", alternates: { canonical: locale === "fr" ? "/local-ai" : `/${locale}/local-ai` }, openGraph: { title: "Local AI | PinLLM + TokRouter", description: "Cloud when needed. Local when possible.", images: [{ url: "/og.png", width: 1672, height: 941, alt: "Stop choosing AI models. TokRouter + PinLLM." }] }, twitter: { card: "summary_large_image", title: "Local AI", description: "Cloud when needed. Local when possible.", images: ["/og.png"] } };
}

export default async function LocalAiPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const fr = locale === "fr";
  return <main className="marketing-page product-detail-page"><ProductPageHero eyebrow="Local AI" title={fr ? "Le cloud quand nécessaire. Le local quand possible." : "Cloud when needed. Local when possible."} description={fr ? "TokRouter pourra sélectionner une exécution locale pour les tâches simples et réserver les API cloud aux tâches exigeantes. Ollama, LM Studio, llama.cpp et vLLM ne sont pas encore intégrés dans l’application actuelle." : "TokRouter will be able to select local execution for simple tasks and reserve cloud APIs for demanding tasks. Ollama, LM Studio, llama.cpp, and vLLM are not integrated into the current application yet."} status={PRODUCT_STATUS.localRouting} locale={locale} primary={{ href: "/pricing", label: fr ? "Suivre la disponibilité" : "Track availability" }} secondary={{ href: "/tokrouter", label: "TokRouter" }}><LocalVisual locale={locale} /></ProductPageHero><MarketingSection kicker="Local routing" title={fr ? "Une politique, plusieurs lieux d’exécution." : "One policy, multiple execution locations."} description={<p>{fr ? "Le futur mode local devra rendre visible où part chaque requête, quelles données sont envoyées au cloud et quels modèles restent sur la machine." : "A future local mode must make it clear where every request goes, what data is sent to the cloud, and which models remain on the machine."}</p>} status={PRODUCT_STATUS.localRouting} locale={locale}><LocalVisual locale={locale} /></MarketingSection><MarketingSection kicker="Privacy" title={fr ? "Local ne veut pas dire automatiquement privé." : "Local does not automatically mean private."} description={<p>{fr ? "La confidentialité dépendra du flux réel, des outils connectés et des journaux. L’interface devra l’expliquer précisément avant toute annonce de mode privé." : "Privacy will depend on the actual data flow, connected tools, and logs. The interface must explain this precisely before any private-mode claim."}</p>} status={PRODUCT_STATUS.userByok} locale={locale} reverse><PrivacyFlowVisual locale={locale} /></MarketingSection></main>;
}
