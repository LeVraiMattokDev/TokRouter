"use client";

import { useState } from "react";
import {
  setChatBaseCreditsAction,
  setMarginAction,
  setTopupRateAction,
  setFreeTierCharLimitAction,
  setFreeTierMsgLimitAction,
  setApiRateLimitAction,
} from "@/lib/actions";
import { useRouter } from "@/i18n/navigation";

type Labels = {
  marginLabel: string;
  marginHelp: string;
  topupRateLabel: string;
  topupRateHelp: string;
  chatBaseLabel: string;
  chatBaseHelp: string;
  freeTierCharLimitLabel: string;
  freeTierCharLimitHelp: string;
  freeTierMsgLimitLabel: string;
  freeTierMsgLimitHelp: string;
  apiRateLimitLabel: string;
  apiRateLimitHelp: string;
  saved: string;
  perCredit: string;
};

function SettingField({
  label,
  help,
  initialValue,
  step,
  unit,
  onSave,
}: {
  label: string;
  help: string;
  initialValue: number;
  step: string;
  unit: string;
  onSave: (value: number) => Promise<void>;
}) {
  const router = useRouter();
  const [value, setValue] = useState(String(initialValue));
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);

  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setSaved(false);
        try {
          await onSave(Number(value));
          setSaved(true);
          router.refresh();
          setTimeout(() => setSaved(false), 2000);
        } finally {
          setBusy(false);
        }
      }}
      className="nb-flat p-4 space-y-3"
    >
      <label className="block text-sm font-semibold">{label}</label>
      <div className="flex flex-wrap items-center gap-2 sm:gap-3">
        <input
          type="number"
          min="0"
          step={step}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          className="nb-input w-full sm:w-36 font-mono"
        />
        <span className="text-xs text-muted font-medium shrink-0">{unit}</span>
        <button
          disabled={busy}
          className="nb-btn bg-green disabled:opacity-50 min-w-[3rem] shrink-0 ml-auto sm:ml-0"
        >
          {busy ? "…" : "OK"}
        </button>
        {saved && (
          <span className="nb-tag bg-green text-xs animate-pulse shrink-0">✓</span>
        )}
      </div>
      <p className="text-xs text-muted font-medium leading-relaxed">{help}</p>
    </form>
  );
}

export function PricingSettingsForm({
  initialMargin,
  initialTopupRate,
  initialChatBaseCredits,
  initialFreeTierCharLimit,
  initialFreeTierMsgLimit,
  initialApiRateLimit,
  labels,
}: {
  initialMargin: number;
  initialTopupRate: number;
  initialChatBaseCredits: number;
  initialFreeTierCharLimit: number;
  initialFreeTierMsgLimit: number;
  initialApiRateLimit: number;
  labels: Labels;
}) {
  return (
    <div className="space-y-5">
      <SettingField
        label={labels.marginLabel}
        help={labels.marginHelp}
        initialValue={initialMargin}
        step="0.1"
        unit="%"
        onSave={(v) => setMarginAction(v)}
      />
      <SettingField
        label={labels.chatBaseLabel}
        help={labels.chatBaseHelp}
        initialValue={initialChatBaseCredits}
        step="0.0001"
        unit={labels.perCredit}
        onSave={(v) => setChatBaseCreditsAction(v)}
      />
      <SettingField
        label={labels.topupRateLabel}
        help={labels.topupRateHelp}
        initialValue={initialTopupRate}
        step="1"
        unit="€ cents"
        onSave={(v) => setTopupRateAction(v)}
      />
      <SettingField
        label={labels.freeTierCharLimitLabel}
        help={labels.freeTierCharLimitHelp}
        initialValue={initialFreeTierCharLimit}
        step="1"
        unit="caractères"
        onSave={(v) => setFreeTierCharLimitAction(v)}
      />
      <SettingField
        label={labels.freeTierMsgLimitLabel}
        help={labels.freeTierMsgLimitHelp}
        initialValue={initialFreeTierMsgLimit}
        step="1"
        unit="messages / jour"
        onSave={(v) => setFreeTierMsgLimitAction(v)}
      />
      <SettingField
        label={labels.apiRateLimitLabel}
        help={labels.apiRateLimitHelp}
        initialValue={initialApiRateLimit}
        step="1"
        unit="req / minute"
        onSave={(v) => setApiRateLimitAction(v)}
      />
    </div>
  );
}
