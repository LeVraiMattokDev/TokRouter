import { getTranslations } from "next-intl/server";
import {
  getChatBaseCredits,
  getMarginPercent,
  getTopupCentsPerCredit,
} from "@/lib/settings";
import { PricingSettingsForm } from "@/components/admin/margin-form";

export default async function AdminSettingsPage() {
  const t = await getTranslations("admin");
  const margin = await getMarginPercent();
  const topupRate = await getTopupCentsPerCredit();
  const chatBaseCredits = await getChatBaseCredits();

  return (
    <div className="nb-card p-6 max-w-md">
      <PricingSettingsForm
        initialMargin={margin}
        initialTopupRate={topupRate}
        initialChatBaseCredits={chatBaseCredits}
        labels={{
          marginLabel: t("marginLabel"),
          marginHelp: t("marginHelp"),
          chatBaseLabel: t("chatBaseLabel"),
          chatBaseHelp: t("chatBaseHelp"),
          topupRateLabel: t("topupRateLabel"),
          topupRateHelp: t("topupRateHelp"),
        }}
      />
    </div>
  );
}
