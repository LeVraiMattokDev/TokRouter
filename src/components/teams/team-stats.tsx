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
  lastActiveLabel: string;
};

export type ModelUsageRow = {
  modelId: string;
  requestsLabel: string;
  tokensLabel: string;
  creditsLabel: string;
  credits: number;
};

export type MonthPoint = { month: string; monthLabel: string; spent: number; spentLabel: string };
export type DayPoint = { day: string; dayLabel: string; requests: number; creditsLabel: string };
export type SourceRow = { source: string; label: string; requests: number; requestsLabel: string };
export type IdleRow = { userId: string; name: string; email: string; joinedLabel: string };

/**
 * Statistiques d'équipe.
 *
 * Trois questions, dans cet ordre : combien ça coûte, à quel rythme on s'en
 * sert, et qui s'en sert. Les figures sont réservées à ce qui est une
 * trajectoire — l'activité quotidienne et la dépense mensuelle ; le reste est
 * tabulaire, parce qu'au-delà de quelques lignes un graphique multiplierait les
 * couleurs sans rien apprendre.
 */
export function TeamStats({
  labels,
  spentThisMonth,
  requestsThisMonth,
  activeMembersLabel,
  avgCostLabel,
  byMember,
  byModel,
  byMonth,
  byDay,
  bySource,
  idle,
}: {
  labels: Labels;
  spentThisMonth: string;
  requestsThisMonth: string;
  activeMembersLabel: string;
  avgCostLabel: string;
  byMember: MemberSpendRow[];
  byModel: ModelUsageRow[];
  byMonth: MonthPoint[];
  byDay: DayPoint[];
  bySource: SourceRow[];
  idle: IdleRow[];
}) {
  const empty = byMember.length === 0 && byModel.length === 0;
  const hasActivity = byDay.some((d) => d.requests > 0);

  return (
    <section className="nb-card p-5">
      <div className="mb-4">
        <h2 className="font-semibold">{labels.statsHeading}</h2>
        <p className="mt-1 text-sm leading-relaxed text-muted">{labels.statsHint}</p>
      </div>

      {/* Quatre nombres de tête : ce que ça coûte, à quel volume, par combien
          de personnes, et à quel prix unitaire. Les trois premiers seuls
          laissaient croire qu'une hausse de dépense était une hausse d'usage. */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile label={labels.statSpent} value={spentThisMonth} accent />
        <StatTile label={labels.statRequests} value={requestsThisMonth} />
        <StatTile label={labels.statActiveMembers} value={activeMembersLabel} />
        <StatTile label={labels.statAvgCost} value={avgCostLabel} />
      </div>

      {(hasActivity || byMonth.length > 1) && (
        <div className="mt-4 grid items-start gap-4 lg:grid-cols-[1fr_auto]">
          {hasActivity ? (
            <DailyActivity points={byDay} labels={labels} />
          ) : (
            <div />
          )}
          {byMonth.length > 1 && <MonthlyTrend points={byMonth} labels={labels} />}
        </div>
      )}

      {bySource.length > 0 && <SourceSplit rows={bySource} labels={labels} />}

      {empty ? (
        <p className="mt-5 text-sm text-muted">{labels.statsEmpty}</p>
      ) : (
        <>
          {byMember.length > 0 && <MemberTable rows={byMember} labels={labels} />}
          {byModel.length > 0 && <ModelTable rows={byModel} labels={labels} />}
        </>
      )}

      {idle.length > 0 && <IdleSeats rows={idle} labels={labels} />}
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
 * Activité jour par jour.
 *
 * Trente colonnes : on n'étiquette que les extrémités, sinon l'axe devient une
 * bouillie illisible. Les jours creux sont tracés à zéro et non sautés — une
 * série qui omet les trous transforme deux pics distants de trois semaines en
 * une progression continue.
 */
function DailyActivity({ points, labels }: { points: DayPoint[]; labels: Labels }) {
  const [hovered, setHovered] = useState<number | null>(null);
  const max = Math.max(...points.map((p) => p.requests), 0);

  return (
    <figure className="nb-flat w-full p-4">
      <figcaption className="text-xs font-medium uppercase tracking-[0.08em] text-muted">
        {labels.statsActivity}
      </figcaption>

      <div className="mt-3 flex gap-2">
        <div
          aria-hidden="true"
          className="flex h-20 flex-col justify-between text-right font-mono text-[9px] leading-none text-muted"
        >
          <span>{max}</span>
          <span>0</span>
        </div>
        <div className="relative h-20 flex-1">
          <div aria-hidden="true" className="absolute inset-0">
            <div className="absolute inset-x-0 top-0 border-t border-border" />
            <div className="absolute inset-x-0 top-1/2 border-t border-border" />
            <div className="absolute inset-x-0 bottom-0 border-t border-border-strong" />
          </div>
          <div className="relative flex h-full items-end justify-between gap-px">
            {points.map((p, i) => {
              const height =
                max > 0 ? Math.max((p.requests / max) * 100, p.requests > 0 ? 3 : 0) : 0;
              return (
                <div
                  key={p.day}
                  className="flex h-full flex-1 flex-col justify-end"
                  onMouseEnter={() => setHovered(i)}
                  onMouseLeave={() => setHovered(null)}
                  onFocus={() => setHovered(i)}
                  onBlur={() => setHovered(null)}
                  tabIndex={0}
                  aria-label={`${p.dayLabel} : ${p.requests}`}
                >
                  <div
                    className={`w-full rounded-t ${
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

      {/* Seules les bornes sont étiquetées ; le point survolé s'annonce à
          droite plutôt que sur la colonne, trop étroite pour porter un texte. */}
      <div className="mt-1.5 flex items-baseline justify-between pl-[calc(0.5rem+1.6rem)] text-[9px] text-muted">
        <span>{points[0]?.dayLabel}</span>
        <span className="font-mono">
          {hovered !== null
            ? `${points[hovered].dayLabel} · ${points[hovered].requests} · ${points[hovered].creditsLabel}`
            : ""}
        </span>
        <span>{points[points.length - 1]?.dayLabel}</span>
      </div>

      <table className="sr-only">
        <caption>{labels.statsActivity}</caption>
        <thead>
          <tr>
            <th>{labels.colDay}</th>
            <th>{labels.colRequests}</th>
            <th>{labels.colCredits}</th>
          </tr>
        </thead>
        <tbody>
          {points.map((p) => (
            <tr key={p.day}>
              <td>{p.dayLabel}</td>
              <td>{p.requests}</td>
              <td>{p.creditsLabel}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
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

/**
 * Chat contre API : une seule barre segmentée plutôt que deux camemberts.
 * Sur deux ou trois catégories, la comparaison de longueurs se lit
 * instantanément là où des secteurs demandent un effort.
 */
function SourceSplit({ rows, labels }: { rows: SourceRow[]; labels: Labels }) {
  const total = rows.reduce((s, r) => s + r.requests, 0);
  if (total === 0) return null;

  return (
    <div className="mt-6">
      <h3 className="text-xs font-medium uppercase tracking-[0.08em] text-muted">
        {labels.statsSource}
      </h3>
      <div
        aria-hidden="true"
        className="mt-2 flex h-2 w-full overflow-hidden rounded-sm bg-accent-wash"
      >
        {rows.map((r, i) => (
          <span
            key={r.source}
            className={i === 0 ? "block bg-accent" : "block bg-accent-hover"}
            style={{ width: `${(r.requests / total) * 100}%` }}
          />
        ))}
      </div>
      <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted">
        {rows.map((r, i) => (
          <li key={r.source} className="flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className={`inline-block h-2 w-2 rounded-sm ${
                i === 0 ? "bg-accent" : "bg-accent-hover"
              }`}
            />
            <span>{r.label}</span>
            <span className="font-mono tabular-nums">{r.requestsLabel}</span>
          </li>
        ))}
      </ul>
    </div>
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
        <table className="w-full min-w-[520px] text-sm">
          <thead>
            <tr className="border-b border-border-strong text-left">
              <th className="py-2 font-medium">{labels.colMember}</th>
              <th className="py-2 text-right font-medium">{labels.colLastActive}</th>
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
                <td className="py-2 pr-3 text-right text-xs text-muted align-middle">
                  {r.lastActiveLabel}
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

/**
 * Sièges payés que personne n'utilise. C'est l'indicateur le plus actionnable
 * du lot : il se traduit directement en sièges à retirer, ou en gens à
 * accompagner. Masqué quand la liste est vide, pour ne pas meubler.
 */
function IdleSeats({ rows, labels }: { rows: IdleRow[]; labels: Labels }) {
  return (
    <div className="mt-6 border-t border-border pt-4">
      <h3 className="text-xs font-medium uppercase tracking-[0.08em] text-muted">
        {labels.statsIdle}
      </h3>
      <p className="mt-1 text-xs leading-relaxed text-muted">{labels.statsIdleHint}</p>
      <ul className="mt-2 space-y-1 text-sm">
        {rows.map((r) => (
          <li key={r.userId} className="flex flex-wrap items-baseline gap-x-2">
            <span className="font-medium">{r.name}</span>
            <span className="text-xs text-muted">{r.email}</span>
            <span className="text-xs text-muted">· {r.joinedLabel}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
