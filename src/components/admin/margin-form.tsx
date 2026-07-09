"use client";

import { useState } from "react";
import {
  setChatBaseCreditsAction,
  setMarginAction,
  setTopupRateAction,
} from "@/lib/actions";
import { useRouter } from "@/i18n/navigation";

type Labels = {
  marginLabel: string;
  marginHelp: string;
  topupRateLabel: string;
  topupRateHelp: string;
  chatBaseLabel: string;
  chatBaseHelp: string;
};

function SettingField({
  label,
  help,
  initialValue,
  step,
  onSave,
}: {
  label: string;
  help: string;
  initialValue: number;
  step: string;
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
        } finally {
          setBusy(false);
        }
      }}
      className="space-y-2"
    >
      <label className="block text-xs font-bold uppercase">{label}</label>
      <div className="flex items-center gap-3">
        <input
          type="number"
          min="0"
          step={step}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          className="nb-input w-36"
        />
        <button disabled={busy} className="nb-btn bg-green disabled:opacity-50">
          {busy ? "…" : "OK"}
        </button>
        {saved && <span className="nb-tag bg-green text-xs">✓</span>}
      </div>
      <p className="text-xs text-muted font-medium">{help}</p>
    </form>
  );
}

export function PricingSettingsForm({
  initialMargin,
  initialTopupRate,
  initialChatBaseCredits,
  labels,
}: {
  initialMargin: number;
  initialTopupRate: number;
  initialChatBaseCredits: number;
  labels: Labels;
}) {
  return (
    <div className="space-y-8">
      <SettingField
        label={labels.marginLabel}
        help={labels.marginHelp}
        initialValue={initialMargin}
        step="0.1"
        onSave={(v) => setMarginAction(v)}
      />
      <SettingField
        label={labels.chatBaseLabel}
        help={labels.chatBaseHelp}
        initialValue={initialChatBaseCredits}
        step="0.0001"
        onSave={(v) => setChatBaseCreditsAction(v)}
      />
      <SettingField
        label={labels.topupRateLabel}
        help={labels.topupRateHelp}
        initialValue={initialTopupRate}
        step="1"
        onSave={(v) => setTopupRateAction(v)}
      />
    </div>
  );
}
