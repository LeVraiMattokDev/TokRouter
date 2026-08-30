"use client";

import { useEffect } from "react";
import { useLocale } from "next-intl";
import { Link } from "@/i18n/navigation";

export default function RouteError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  const locale = useLocale();
  const fr = locale === "fr";

  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="route-error-page" role="alert">
      <span className="eyebrow">TokRouter</span>
      <h1>{fr ? "Cette partie du service est indisponible." : "This part of the service is unavailable."}</h1>
      <p>
        {fr
          ? "Une dépendance ou une opération serveur a échoué. Vos données n’ont pas été modifiées. Réessayez ou consultez le statut du service."
          : "A dependency or server operation failed. Your data was not changed. Try again or check the service status."}
      </p>
      <div className="hero-actions">
        <button type="button" className="nb-btn bg-yellow" onClick={() => retry()}>
          {fr ? "Réessayer" : "Try again"}
        </button>
        <Link href="/status" className="nb-btn bg-card">{fr ? "Voir le statut" : "View status"}</Link>
        <Link href="/" className="text-link">{fr ? "Retour à l’accueil" : "Back home"}</Link>
      </div>
    </main>
  );
}
