import { redirect } from "@/i18n/navigation";

// La page tarifs (/pricing) fait aussi office de page d'abonnement une fois
// connecté : plutôt que deux pages quasi identiques, /subscribe redirige
// vers l'unique page qui gère les deux cas (visiteur anonyme et abonné).
export default async function SubscribePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  redirect({ href: "/pricing", locale });
}
