/** `N` jours avant maintenant. Centralise le calcul pour rester lisible dans
 *  les composants serveur qui filtrent des enregistrements récents. */
export function daysAgo(days: number): Date {
  return new Date(Date.now() - days * 24 * 3600 * 1000);
}

/** `N` jours après maintenant. */
export function daysFromNow(days: number): Date {
  return new Date(Date.now() + days * 24 * 3600 * 1000);
}

export function statusCheckedAt(locale: string): string {
  return new Intl.DateTimeFormat(locale === "fr" ? "fr-CH" : "en-CH", {
    dateStyle: "medium",
    timeStyle: "medium",
    timeZone: "Europe/Zurich",
  }).format(new Date());
}

export type ConversationGroupLabels = {
  today: string;
  yesterday: string;
  last7Days: string;
  older: string;
};

/** Regroupe des éléments datés en buckets façon "Aujourd'hui / Hier / 7
 *  derniers jours / Plus ancien" (sidebar du chat). Purement cosmétique :
 *  calculé sur l'heure du serveur, pas celle du visiteur. */
export function groupConversationsByDate<T extends { updatedAt: Date }>(
  items: T[],
  labels: ConversationGroupLabels,
): { label: string; items: T[] }[] {
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const startOfYesterday = new Date(startOfToday);
  startOfYesterday.setDate(startOfYesterday.getDate() - 1);
  const startOf7DaysAgo = new Date(startOfToday);
  startOf7DaysAgo.setDate(startOf7DaysAgo.getDate() - 7);

  const today: T[] = [];
  const yesterday: T[] = [];
  const last7Days: T[] = [];
  const older: T[] = [];

  for (const item of items) {
    if (item.updatedAt >= startOfToday) today.push(item);
    else if (item.updatedAt >= startOfYesterday) yesterday.push(item);
    else if (item.updatedAt >= startOf7DaysAgo) last7Days.push(item);
    else older.push(item);
  }

  return [
    { label: labels.today, items: today },
    { label: labels.yesterday, items: yesterday },
    { label: labels.last7Days, items: last7Days },
    { label: labels.older, items: older },
  ].filter((group) => group.items.length > 0);
}
