import type { Metadata } from "next";
import { getLocale, getTranslations, setRequestLocale } from "next-intl/server";
import { redirect } from "@/i18n/navigation";
import { getSession } from "@/lib/session";
import { JoinTeamForm } from "@/components/teams/join-team-form";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default async function TeamJoinPage({
  searchParams,
}: {
  searchParams: Promise<{ code?: string }>;
}) {
  const locale = await getLocale();
  setRequestLocale(locale);
  const session = await getSession();
  if (!session) redirect({ href: "/login", locale });

  const t = await getTranslations("teams");
  const { code } = await searchParams;

  return (
    <main className="mx-auto max-w-xl space-y-6 px-4 py-6 sm:px-6 sm:py-10">
      <div>
        <h1 className="text-2xl font-semibold sm:text-3xl">{t("joinTitle")}</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">{t("joinLead")}</p>
      </div>
      <JoinTeamForm
        initialCode={code ?? ""}
        labels={{
          codeLabel: t("joinCodeLabel"),
          codePlaceholder: t("joinCodePlaceholder"),
          submit: t("joinSubmit"),
          success: t("joinSuccess"),
          goToTeam: t("joinGoToTeam"),
          // Six motifs, six messages : « invitation invalide » pour tous
          // laisserait la personne sans aucun moyen de savoir quoi faire.
          errorUnknown: t("joinErrorUnknown"),
          errorUsed: t("joinErrorUsed"),
          errorRevoked: t("joinErrorRevoked"),
          errorExpired: t("joinErrorExpired"),
          errorAlreadyInATeam: t("joinErrorAlreadyInATeam"),
          errorTeamFull: t("joinErrorTeamFull"),
          errorGeneric: t("errorGeneric"),
        }}
      />
    </main>
  );
}
