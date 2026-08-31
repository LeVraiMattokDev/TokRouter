import Link from "next/link";

export type TeamUsageRow = {
  teamId: string;
  name: string;
  status: string;
  balance: string;
  seats: number;
  memberCount: number;
  activeMembers: number;
  requests: number;
  requestsLabel: string;
  credits: number;
  creditsLabel: string;
  lastActiveLabel: string;
  href: string;
};

/**
 * Une ligne par équipe, pour voir d'un coup d'œil laquelle travaille et
 * laquelle dort.
 *
 * Deux colonnes portent l'essentiel du jugement : « actifs / sièges » dit si
 * l'équipe utilise ce qu'elle paie, et la dernière activité dit si elle est
 * encore vivante. Une équipe à 1/12 sièges actifs depuis trois semaines n'a pas
 * un problème de volume, elle a un problème d'adoption — et les deux se
 * traitent différemment.
 */
export function AdminTeamsUsage({ rows, windowDays }: { rows: TeamUsageRow[]; windowDays: number }) {
  if (rows.length === 0) {
    return <p className="text-sm text-muted">Aucune équipe pour l’instant.</p>;
  }

  const maxCredits = Math.max(...rows.map((r) => r.credits), 0);

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[820px] text-sm">
        <thead>
          <tr className="border-b border-border-strong text-left">
            <th className="py-2 font-medium">Équipe</th>
            <th className="py-2 text-right font-medium">Actifs / sièges</th>
            <th className="py-2 text-right font-medium">Requêtes ({windowDays} j)</th>
            <th className="py-2 text-right font-medium">Crédits ({windowDays} j)</th>
            <th className="py-2 text-right font-medium">Cagnotte</th>
            <th className="py-2 text-right font-medium">Dernière activité</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            // Un siège occupé sans activité est un siège facturé pour rien :
            // c'est le seul cas qu'on souligne, parce qu'il appelle une action.
            const idle = r.activeMembers === 0 && r.memberCount > 0;
            return (
              <tr key={r.teamId} className="border-b border-border">
                <td className="py-2 pr-3">
                  <Link href={r.href} className="font-medium underline-offset-2 hover:underline">
                    {r.name}
                  </Link>
                  <p className="text-xs text-muted">{r.status}</p>
                </td>
                <td
                  className={`py-2 pr-3 text-right font-mono tabular-nums ${
                    idle ? "text-muted" : ""
                  }`}
                >
                  {r.activeMembers} / {r.seats}
                </td>
                <td className="py-2 pr-3 text-right font-mono tabular-nums">{r.requestsLabel}</td>
                <td className="py-2 pr-3 text-right align-middle">
                  <span className="block font-mono tabular-nums">{r.creditsLabel}</span>
                  <span
                    aria-hidden="true"
                    className="ml-auto mt-1 block h-1 w-full max-w-[80px] rounded-sm bg-accent-wash"
                  >
                    <span
                      className="block h-1 rounded-sm bg-accent"
                      style={{
                        width: maxCredits > 0 ? `${(r.credits / maxCredits) * 100}%` : "0%",
                      }}
                    />
                  </span>
                </td>
                <td className="py-2 pr-3 text-right font-mono tabular-nums">{r.balance}</td>
                <td className="py-2 text-right text-xs text-muted">{r.lastActiveLabel}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
