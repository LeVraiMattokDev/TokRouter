import { getTranslations } from "next-intl/server";
import {
  getChatBaseCredits,
  getMarginPercent,
  getTopupCentsPerCredit,
  getFreeTierCharLimit,
  getFreeTierMsgLimit,
  getApiRateLimitPerMinute,
  getStatusIncidentMessage,
} from "@/lib/settings";
import { PricingSettingsForm } from "@/components/admin/margin-form";
import { StatusIncidentForm } from "@/components/admin/status-incident-form";

export default async function AdminSettingsPage() {
  const t = await getTranslations("admin");
  const margin = await getMarginPercent();
  const topupRate = await getTopupCentsPerCredit();
  const chatBaseCredits = await getChatBaseCredits();
  const freeTierCharLimit = await getFreeTierCharLimit();
  const freeTierMsgLimit = await getFreeTierMsgLimit();
  const apiRateLimit = await getApiRateLimitPerMinute();
  const statusIncidentMessage = await getStatusIncidentMessage();

  return (
    <div className="space-y-8 max-w-2xl">
      <section>
        <h2 className="font-black text-lg mb-4">
          <span className="bg-yellow px-2 border-2 border-ink rounded-md inline-block">
            ⚙️ Configuration générale & Tarifs
          </span>
        </h2>
        <div className="nb-card p-6">
          <PricingSettingsForm
            initialMargin={margin}
            initialTopupRate={topupRate}
            initialChatBaseCredits={chatBaseCredits}
            initialFreeTierCharLimit={freeTierCharLimit}
            initialFreeTierMsgLimit={freeTierMsgLimit}
            initialApiRateLimit={apiRateLimit}
            labels={{
              marginLabel: t("marginLabel"),
              marginHelp: t("marginHelp"),
              chatBaseLabel: t("chatBaseLabel"),
              chatBaseHelp: t("chatBaseHelp"),
              topupRateLabel: t("topupRateLabel"),
              topupRateHelp: t("topupRateHelp"),
              freeTierCharLimitLabel: t("freeTierCharLimitLabel"),
              freeTierCharLimitHelp: t("freeTierCharLimitHelp"),
              freeTierMsgLimitLabel: t("freeTierMsgLimitLabel"),
              freeTierMsgLimitHelp: t("freeTierMsgLimitHelp"),
              apiRateLimitLabel: t("apiRateLimitLabel"),
              apiRateLimitHelp: t("apiRateLimitHelp"),
              saved: t("settingsSaved"),
              perCredit: t("perCredit"),
            }}
          />
        </div>
      </section>

      <section>
        <h2 className="font-black text-lg mb-4">
          <span className="bg-pink px-2 border-2 border-ink rounded-md inline-block">
            🚦 Statut public (/status)
          </span>
        </h2>
        <div className="nb-card p-6">
          <StatusIncidentForm
            initialMessage={statusIncidentMessage}
            labels={{
              label: "Message d'incident",
              placeholder: "Ex : Latence élevée sur l'API entre 14h et 15h, en cours de résolution.",
              help: "Affiché en bandeau sur /status tant que ce champ n'est pas vide. Laissez vide en fonctionnement normal.",
              clear: "Effacer (résolu)",
              save: "Publier",
              saved: "Enregistré",
            }}
          />
        </div>
      </section>
    </div>
  );
}
