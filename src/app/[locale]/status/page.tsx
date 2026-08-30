import type { Metadata } from "next";
import { sql } from "drizzle-orm";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { db } from "@/db";
import { models as modelsTable } from "@/db/schema";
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

async function checkModelCatalog(): Promise<ServiceState> {
  try {
    // La ligne complète vérifie les colonnes utilisées par le chat et le catalogue.
    await db.select().from(modelsTable).limit(1);
    return "operational";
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

function worstState(...states: ServiceState[]): ServiceState {
  return states.reduce<ServiceState>(
    (worst, state) => (STATE_RANK[state] > STATE_RANK[worst] ? state : worst),
    "operational",
  );
}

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

  const [db_, incidentMessage, modelProvider, modelCatalogDatabase] = await Promise.all([
    checkDatabase(),
    getStatusIncidentMessage().catch(() => null),
    checkModelProvider(),
    checkModelCatalog(),
  ]);
  const payments = checkPayments();
  const dashboard = worstState(db_.state, modelCatalogDatabase);
  const api = worstState(dashboard, modelProvider);
  const modelCatalog = worstState(modelCatalogDatabase, modelProvider);
  const checkedAt = statusCheckedAt(locale);

  const services: { key: string; state: ServiceState; note?: string }[] = [
    { key: "api", state: api },
    { key: "auth", state: db_.state },
    { key: "dashboard", state: dashboard },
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
      <h1 className="text-4xl font-semibold tracking-tight">{t("title")}</h1>
      <p className="mt-4 text-muted font-medium leading-relaxed">{t("subtitle")}</p>
      <p className="status-checked-at"><span aria-hidden="true" />{t("lastChecked", { date: checkedAt })}</p>

      <div className={`nb-card p-6 mt-8 ${STATE_COLOR[overall]}`}>
        <p className="font-semibold text-lg">{t(`overall_${overall}`)}</p>
      </div>

      {incidentMessage && (
        <div className="nb-card p-5 mt-4 bg-yellow">
          <p className="text-xs font-semibold uppercase mb-1">{t("incidentBadge")}</p>
          <p className="text-sm font-medium">{incidentMessage}</p>
        </div>
      )}

      <div className="nb-card mt-6 divide-y-2 divide-ink/10">
        {services.map((s) => (
          <div key={s.key} className="flex items-center justify-between gap-3 p-4">
            <div>
              <p className="font-medium">{t(`service_${s.key}`)}</p>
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
