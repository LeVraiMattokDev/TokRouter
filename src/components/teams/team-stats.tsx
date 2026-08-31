"use client";

import { useState } from "react";

type Labels = Record<string, string>;

export type MemberSpendRow = {
  userId: string;
  name: string;
  email: string;
  spentLabel: string;
  spent: number;
  requests: number;
  requestsLabel: string;
};

export type ModelUsageRow = {
  modelId: string;
  requestsLabel: string;
  tokensLabel: string;
  creditsLabel: string;
  credits: number;
};

export type MonthPoint = { month: string; monthLabel: string; spent: number; spentLabel: string };

/**
 * Statistiques d'équipe.
 *
 * Une seule figure — l'évolution mensuelle — parce qu'une trajectoire ne se lit
 * pas dans un tableau de six lignes. Le reste est tabulaire : au-delà de
 * quelques membres ou modèles, un tableau reste lisible là où un graphique
 * multiplierait les couleurs sans rien apprendre.
 */
export function TeamStats({
  labels,
  spentThisMonth,
  requestsThisMonth,
  byMember,
  byModel,
  byMonth,
}: {
  labels: Labels;
  spentThisMonth: string;
  requestsThisMonth: string;
  byMember: MemberSpendRow[];
  byModel: ModelUsageRow[];
  byMonth: MonthPoint[];
}) {
  const empty = byMember.length === 0 && byModel.length === 0 && byMonth.length === 0;

  return (
    <section className="nb-card p-5">
      <div className="mb-4">
        <h2 className="font-semibold">{labels.statsHeading}</h2>
        <p className="mt-1 text-sm leading-relaxed text-muted">{labels.statsHint}</p>
      </div>

      {/* Deux nombres de tête — une valeur unique n'est pas un graphique — et
          la tendance à côté, à sa taille : cinq ou six points ne méritent pas
          toute la largeur de la carte, ils y flotteraient. */}
      <div className="grid items-start gap-4 lg:grid-cols-[1fr_auto]">
        {/* Les deux nombres s'empilent en face de la figure : côte à côte tous
            les trois, ils laissaient un vide sous les tuiles, plus courtes. */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
          <StatTile label={labels.statSpent} value={spentThisMonth} accent />
          <StatTile label={labels.statRequests} value={requestsThisMonth} />
        </div>
        {byMonth.length > 1 && <MonthlyTrend points={byMonth} labels={labels} />}
      </div>

      {empty ? (
        <p className="mt-5 text-sm text-muted">{labels.statsEmpty}</p>
      ) : (
        <>
          {byMember.length > 0 && <MemberTable rows={byMember} labels={labels} />}
          {byModel.length > 0 && <ModelTable rows={byModel} labels={labels} />}
        </>
      )}
    </section>
  );
}

function StatTile({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className="nb-flat p-4">
      <p className="text-xs font-medium uppercase tracking-[0.08em] text-muted">{label}</p>
      {/* Chiffres proportionnels : `tabular-nums` est réservé aux colonnes qui
          doivent s'aligner, il rend une valeur isolée inutilement lâche. */}
      <p className={`mt-1 font-mono text-2xl font-medium ${accent ? "text-accent" : ""}`}>
        {value}
      </p>
    </div>
  );
}

/**
 * Évolution mensuelle, série unique.
 *
 * Pas de légende : il n'y a qu'une couleur, le titre dit déjà ce qui est tracé.
 * Aucune valeur n'est écrite en permanence sur les colonnes — une étiquette par
 * point se lit comme du bruit. Les graduations donnent l'échelle, le survol
 * donne le point visé, et le tableau caché rend chaque valeur accessible sans
 * souris.
 */
function MonthlyTrend({ points, labels }: { points: MonthPoint[]; labels: Labels }) {
  const [hovered, setHovered] = useState<number | null>(null);
  const max = Math.max(...points.map((p) => p.spent), 0);
  // La graduation haute réutilise le libellé déjà formaté du point le plus
  // haut : reformater ici donnerait un arrondi différent du reste de l'écran.
  const maxLabel = points.find((p) => p.spent === max)?.spentLabel ?? "0";

  // Une bande d'environ 46 px pour une colonne de 24 px : la colonne occupe un
  // peu plus de la moitié, ce qui la fait lire comme une barre et non comme un
  // trait perdu au milieu du vide.
  const width = Math.min(Math.max(points.length * 46, 200), 340);

  return (
    <figure
      className="nb-flat w-full p-4 lg:w-auto"
      style={{ ["--trend-w" as string]: `${width}px` }}
    >
      <figcaption className="text-xs font-medium uppercase tracking-[0.08em] text-muted">
        {labels.statsTrend}
      </figcaption>

      <div className="mt-3 w-full lg:w-[var(--trend-w)]">
        <div className="flex gap-2">
          {/* Graduations : elles portent les valeurs qu'on n'a pas étiquetées
              directement, donc la grille cesse d'être décorative. */}
          <div
            aria-hidden="true"
            className="flex h-24 flex-col justify-between text-right font-mono text-[9px] leading-none text-muted"
          >
            <span>{maxLabel}</span>
            <span>0</span>
          </div>

          <div className="relative h-24 flex-1">
            {/* Grille en filet d'un pas au-dessus de la surface, jamais en tirets. */}
            <div aria-hidden="true" className="absolute inset-0">
              <div className="absolute inset-x-0 top-0 border-t border-border" />
              <div className="absolute inset-x-0 top-1/2 border-t border-border" />
              <div className="absolute inset-x-0 bottom-0 border-t border-border-strong" />
            </div>

            <div className="relative flex h-full items-end justify-between gap-[2px]">
              {points.map((p, i) => {
                const height =
                  max > 0 ? Math.max((p.spent / max) * 100, p.spent > 0 ? 2 : 0) : 0;
                return (
                  <div
                    key={p.month}
                    className="flex h-full flex-1 flex-col justify-end"
                    onMouseEnter={() => setHovered(i)}
                    onMouseLeave={() => setHovered(null)}
                    onFocus={() => setHovered(i)}
                    onBlur={() => setHovered(null)}
                    tabIndex={0}
                    aria-label={`${p.monthLabel} : ${p.spentLabel}`}
                  >
                    {/* Pas d'étiquette permanente : la tuile « dépensé ce
                        mois-ci » juste à gauche porte déjà la valeur du dernier
                        point, et la graduation haute porte le maximum. */}
                    {hovered === i && (
                      <span className="mb-1 text-center font-mono text-[10px] text-muted">
                        {p.spentLabel}
                      </span>
                    )}
                    <div
                      // Colonne plafonnée : le reste de la bande reste de l'air.
                      // Extrémité arrondie côté donnée, carrée à la ligne de base.
                      className={`mx-auto w-full max-w-[24px] rounded-t ${
                        hovered === i ? "bg-accent-hover" : "bg-accent"
                      }`}
                      style={{ height: `${height}%` }}
                    />
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* L'axe des mois s'aligne sur la zone traçée, pas sur les graduations. */}
        <div className="mt-1.5 flex justify-between gap-[2px] pl-[calc(0.5rem+var(--tick-w))] [--tick-w:1.6rem]">
          {points.map((p) => (
            <span key={p.month} className="flex-1 text-center text-[9px] text-muted">
              {p.monthLabel}
            </span>
          ))}
        </div>
      </div>

      {/* Vue tabulaire : aucune valeur n'est accessible uniquement par survol. */}
      <table className="sr-only">
        <caption>{labels.statsTrend}</caption>
        <thead>
          <tr>
            <th>{labels.colMonth}</th>
            <th>{labels.colSpent}</th>
          </tr>
        </thead>
        <tbody>
          {points.map((p) => (
            <tr key={p.month}>
              <td>{p.monthLabel}</td>
              <td>{p.spentLabel}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

function MemberTable({ rows, labels }: { rows: MemberSpendRow[]; labels: Labels }) {
  const max = Math.max(...rows.map((r) => r.spent), 0);
  return (
    <div className="mt-6">
      <h3 className="text-xs font-medium uppercase tracking-[0.08em] text-muted">
        {labels.statsByMember}
      </h3>
      <div className="mt-2 overflow-x-auto">
        <table className="w-full min-w-[420px] text-sm">
          <thead>
            <tr className="border-b border-border-strong text-left">
              <th className="py-2 font-medium">{labels.colMember}</th>
              <th className="py-2 text-right font-medium">{labels.colRequests}</th>
              <th className="py-2 text-right font-medium">{labels.colSpent}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.userId} className="border-b border-border">
                <td className="py-2 pr-3">
                  <p className="font-medium">{r.name}</p>
                  <p className="text-xs text-muted">{r.email}</p>
                </td>
                <td className="py-2 pr-3 text-right font-mono tabular-nums align-middle">
                  {r.requestsLabel}
                </td>
                <td className="py-2 text-right align-middle">
                  <span className="block font-mono tabular-nums">{r.spentLabel}</span>
                  {/* Jauge de part : sous la valeur qu'elle mesure, et non sous
                      le nom — placée là, elle se lisait comme un soulignement.
                      La piste est un pas plus clair de la même teinte. */}
                  <span
                    aria-hidden="true"
                    className="ml-auto mt-1 block h-1 w-full max-w-[88px] rounded-sm bg-accent-wash"
                  >
                    <span
                      className="block h-1 rounded-sm bg-accent"
                      style={{ width: max > 0 ? `${(r.spent / max) * 100}%` : "0%" }}
                    />
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function ModelTable({ rows, labels }: { rows: ModelUsageRow[]; labels: Labels }) {
  return (
    <div className="mt-6">
      <h3 className="text-xs font-medium uppercase tracking-[0.08em] text-muted">
        {labels.statsByModel}
      </h3>
      <p className="mt-1 text-xs text-muted">{labels.statsByModelHint}</p>
      <div className="mt-2 overflow-x-auto">
        <table className="w-full min-w-[520px] text-sm">
          <thead>
            <tr className="border-b border-border-strong text-left">
              <th className="py-2 font-medium">{labels.colModel}</th>
              <th className="py-2 text-right font-medium">{labels.colRequests}</th>
              <th className="py-2 text-right font-medium">{labels.colTokens}</th>
              <th className="py-2 text-right font-medium">{labels.colCredits}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.modelId} className="border-b border-border">
                <td className="py-2 pr-3 font-mono text-xs">{r.modelId}</td>
                <td className="py-2 pr-3 text-right font-mono tabular-nums">
                  {r.requestsLabel}
                </td>
                <td className="py-2 pr-3 text-right font-mono tabular-nums">{r.tokensLabel}</td>
                <td className="py-2 text-right font-mono tabular-nums">{r.creditsLabel}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
