import { getTranslations } from "next-intl/server";
import { getMarginPercent, getTopupCentsPerCredit } from "@/lib/settings";
import { PricingSettingsForm } from "@/components/admin/margin-form";

export default async function AdminSettingsPage() {
  const t = await getTranslations("admin");
  const margin = await getMarginPercent();
  const topupRate = await getTopupCentsPerCredit();

  return (
    <div className="nb-card p-6 max-w-md">
      <PricingSettingsForm
        initialMargin={margin}
        initialTopupRate={topupRate}
        labels={{
          marginLabel: t("marginLabel"),
          marginHelp: t("marginHelp"),
          topupRateLabel: t("topupRateLabel"),
          topupRateHelp: t("topupRateHelp"),
        }}
      />
    </div>
  );
}
