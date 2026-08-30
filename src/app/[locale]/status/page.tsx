import type { Metadata } from "next";
import { sql } from "drizzle-orm";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { db } from "@/db";
import { isDevMode } from "@/lib/dev-mode";
import { getStatusIncidentMessage } from "@/lib/settings";
import { statusCheckedAt } from "@/lib/dates";

// Les checks (DB, fournisseur de modèles) sont réels mais coûtent une requête
// réseau/DB : on les rafraîchit au maximum une fois par minute plutôt qu'à
// chaque visite, cette page étant publique et non authentifiée.
export const revalidate = 60;

type ServiceState = "operational" | "degraded" | "down" | "maintenance";

async function checkDatabase(): Promise<{ state: ServiceState; latencyMs: number | null }> {
  const start = Date.now();
  try {
    await db.execute(sql`select 1`);
    return { state: "operational", latencyMs: Date.now() - start };
  } catch {
    return { state: "down", latencyMs: null };
  }
}

function checkPayments(): ServiceState {
  if (isDevMode()) return "maintenance";
  return process.env.STRIPE_SECRET_KEY ? "operational" : "down";
}

async function checkModelProvider(): Promise<ServiceState> {
  try {
    const res = await fetch("https://openrouter.ai/api/v1/models", {
      signal: AbortSignal.timeout(5000),
      next: { revalidate: 60 },
    });
    return res.ok ? "operational" : "degraded";
  } catch {
    return "down";
  }
}

const STATE_RANK: Record<ServiceState, number> = {
  operational: 0,
  maintenance: 1,
  degraded: 2,
  down: 3,
};

const STATE_COLOR: Record<ServiceState, string> = {
  operational: "bg-green",
  maintenance: "bg-yellow",
  degraded: "bg-yellow",
  down: "bg-pink",
};

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "status" });
  return { title: `${t("title")} — TokRouter`, description: t("subtitle") };
}

export default async function StatusPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("status");

  const [db_, incidentMessage, modelProvider] = await Promise.all([
    checkDatabase(),
    getStatusIncidentMessage().catch(() => null),
    checkModelProvider(),
  ]);
  const payments = checkPayments();
  // Le dashboard/API dépendent de la même base : si elle répond, l'app répond
  // (le simple fait de rendre cette page le confirme déjà).
  const app = db_.state;
  const modelCatalog =
    STATE_RANK[db_.state] > STATE_RANK[modelProvider] ? db_.state : modelProvider;
  const checkedAt = statusCheckedAt(locale);

  const services: { key: string; state: ServiceState; note?: string }[] = [
    { key: "api", state: app },
    { key: "auth", state: app },
    { key: "dashboard", state: app },
    { key: "database", state: db_.state, note: db_.latencyMs !== null ? `${db_.latencyMs} ms` : undefined },
    { key: "payments", state: payments, note: t("paymentsConfigNote") },
    { key: "models", state: modelCatalog },
    { key: "provider", state: modelProvider },
  ];

  const overall = services.reduce<ServiceState>(
    (worst, s) => (STATE_RANK[s.state] > STATE_RANK[worst] ? s.state : worst),
    "operational",
  );

  return (
    <div className="min-h-screen max-w-3xl mx-auto px-4 py-16 sm:px-6">
      <span className="nb-tag bg-blue mb-4 inline-block">{t("badge")}</span>
      <h1 className="text-4xl font-black tracking-tight">{t("title")}</h1>
      <p className="mt-4 text-muted font-medium leading-relaxed">{t("subtitle")}</p>
      <p className="status-checked-at"><span aria-hidden="true" />{t("lastChecked", { date: checkedAt })}</p>

      <div className={`nb-card p-6 mt-8 ${STATE_COLOR[overall]}`}>
        <p className="font-black text-lg">{t(`overall_${overall}`)}</p>
      </div>

      {incidentMessage && (
        <div className="nb-card p-5 mt-4 bg-yellow">
          <p className="text-xs font-black uppercase mb-1">{t("incidentBadge")}</p>
          <p className="text-sm font-medium">{incidentMessage}</p>
        </div>
      )}

      <div className="nb-card mt-6 divide-y-2 divide-ink/10">
        {services.map((s) => (
          <div key={s.key} className="flex items-center justify-between gap-3 p-4">
            <div>
              <p className="font-bold">{t(`service_${s.key}`)}</p>
              {s.note && <p className="text-xs text-muted font-medium mt-0.5">{s.note}</p>}
            </div>
            <span className={`nb-tag ${STATE_COLOR[s.state]}`}>{t(`state_${s.state}`)}</span>
          </div>
        ))}
      </div>

      <p className="mt-6 text-xs text-muted font-medium leading-relaxed">{t("footnote")}</p>
    </div>
  );
}
