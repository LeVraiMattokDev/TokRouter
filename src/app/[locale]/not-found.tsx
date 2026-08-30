import { getLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";

export default async function NotFoundPage() {
  const locale = await getLocale();
  const fr = locale === "fr";
  return (
    <main className="not-found-page">
      <span className="eyebrow">404</span>
      <h1>{fr ? "Cette page n’existe pas." : "This page does not exist."}</h1>
      <p>{fr ? "Le lien est peut-être ancien ou l’adresse contient une erreur. Vous pouvez revenir à l’accueil ou consulter la documentation." : "The link may be outdated or the address may contain a mistake. You can return home or browse the documentation."}</p>
      <div className="hero-actions">
        <Link href="/" className="nb-btn bg-yellow">{fr ? "Retour à l’accueil" : "Back home"}</Link>
        <Link href="/docs" className="nb-btn bg-card">Documentation</Link>
      </div>
    </main>
  );
}
