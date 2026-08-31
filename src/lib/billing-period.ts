/**
 * « Cette source paie-t-elle, à cet instant ? »
 *
 * Règle unique, partagée par l'accès aux équipes (`src/lib/teams.ts`) et par
 * l'émission des droits PinLLM (`src/lib/pinllm-entitlements.ts`). Les deux
 * l'avaient écrite chacun de leur côté ; deux copies d'une règle de
 * facturation finissent toujours par diverger, et le jour où elles divergent
 * quelqu'un garde des droits qu'il ne paie plus.
 *
 * Ce module est volontairement **pur et sans dépendance** : `src/db` ouvre un
 * client Postgres au chargement, donc toute politique importée par les tests
 * sans base doit rester en dehors de cette chaîne d'imports.
 *
 * `at` est explicite plutôt que lu depuis `Date.now()` pour que les tests
 * soient déterministes et qu'un document signé puisse être évalué à sa date
 * d'émission plutôt qu'à celle de sa lecture.
 */
export const PAYING_STATUSES = ["active", "trialing"] as const;

export function isPayingPeriod(
  status: string,
  currentPeriodEnd: Date | null,
  at: number = Date.now(),
): boolean {
  if (!(PAYING_STATUSES as readonly string[]).includes(status)) return false;
  // Pas d'échéance connue : on ne coupe pas l'accès sur une absence de donnée.
  return currentPeriodEnd === null || currentPeriodEnd.getTime() > at;
}
