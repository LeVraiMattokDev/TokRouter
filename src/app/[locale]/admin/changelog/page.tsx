import type { Metadata } from "next";
import { getLocale, setRequestLocale } from "next-intl/server";
import { ChangelogManager } from "@/components/admin/changelog-manager";
import { getAllChangelogEntries } from "@/lib/changelog-store";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default async function AdminChangelogPage() {
  setRequestLocale(await getLocale());
  const entries = await getAllChangelogEntries();

  return (
    <div className="max-w-4xl">
      <h2 className="mb-2 text-xl font-semibold">Changelog public</h2>
      <p className="mb-8 text-sm leading-relaxed text-muted">
        Contenu de la page /changelog. Une entrée non publiée reste visible ici seulement, ce qui
        permet de préparer une annonce avant sa mise en ligne.
      </p>
      <ChangelogManager entries={entries} />
    </div>
  );
}
