import { desc } from "drizzle-orm";
import { getLocale, setRequestLocale } from "next-intl/server";
import { db } from "@/db";
import { pinllmPlanEntitlements, plans } from "@/db/schema";
import {
  PINLLM_CONTRACT_VERSION,
  PINLLM_FEATURE_CODES,
} from "@/lib/pinllm-entitlements";
import { PinllmEntitlementsManager } from "@/components/admin/pinllm-entitlements-manager";

export default async function PinllmEntitlementsAdminPage() {
  const locale = await getLocale();
  setRequestLocale(locale);

  const [allPlans, mappings] = await Promise.all([
    db.select({ id: plans.id, name: plans.name, active: plans.active }).from(plans).orderBy(plans.sortOrder, plans.name),
    db
      .select({
        id: pinllmPlanEntitlements.id,
        planId: pinllmPlanEntitlements.planId,
        edition: pinllmPlanEntitlements.edition,
        featureCodes: pinllmPlanEntitlements.featureCodes,
        version: pinllmPlanEntitlements.version,
        active: pinllmPlanEntitlements.active,
        updatedAt: pinllmPlanEntitlements.updatedAt,
      })
      .from(pinllmPlanEntitlements)
      .orderBy(desc(pinllmPlanEntitlements.version)),
  ]);

  const latestMappingByPlan = new Map<string, (typeof mappings)[number]>();
  for (const mapping of mappings) {
    if (!latestMappingByPlan.has(mapping.planId)) {
      latestMappingByPlan.set(mapping.planId, mapping);
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <p className="text-xs font-medium uppercase tracking-[0.14em] text-muted">PinLLM contract {PINLLM_CONTRACT_VERSION}</p>
        <h2 className="mt-2 text-2xl font-semibold">Droits PinLLM par plan</h2>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted">
          Aucun plan TokRouter ne donne de licence PinLLM par défaut. Activez une règle explicite pour émettre un entitlement signé.
          Chaque sauvegarde crée une nouvelle version et désactive la précédente.
        </p>
      </div>
      <PinllmEntitlementsManager
        plans={allPlans}
        latestMappings={Object.fromEntries(latestMappingByPlan)}
        featureCodes={[...PINLLM_FEATURE_CODES]}
      />
    </div>
  );
}
