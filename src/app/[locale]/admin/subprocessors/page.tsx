import type { Metadata } from "next";
import { getLocale, setRequestLocale } from "next-intl/server";
import { SubprocessorsManager } from "@/components/admin/subprocessors-manager";
import { getSubprocessors } from "@/lib/subprocessors-store";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default async function AdminSubprocessorsPage() {
  setRequestLocale(await getLocale());
  const subprocessors = await getSubprocessors();

  return (
    <div className="max-w-4xl">
      <h2 className="mb-2 text-xl font-semibold">Sous-traitants</h2>
      <p className="mb-8 text-sm leading-relaxed text-muted">
        Registre publié sur /providers et référencé par la politique de confidentialité. Toute
        entreprise qui traite des données pour le compte de TokRouter doit y figurer, avec la
        nature des données transmises.
      </p>
      <SubprocessorsManager subprocessors={subprocessors} />
    </div>
  );
}
