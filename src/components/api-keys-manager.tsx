"use client";

import { useState } from "react";
import { createApiKeyAction, revokeApiKeyAction } from "@/lib/actions";
import { useRouter } from "@/i18n/navigation";

type KeyRow = {
  id: string;
  name: string;
  prefix: string;
  lastUsedAt: string | null;
  revoked: boolean;
};

type Labels = {
  createKey: string;
  keyName: string;
  keyCreated: string;
  revoke: string;
  revoked: string;
  lastUsed: string;
  never: string;
};

export function ApiKeysManager({
  keys,
  labels,
}: {
  keys: KeyRow[];
  labels: Labels;
}) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [newKey, setNewKey] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function create() {
    setLoading(true);
    try {
      const { key } = await createApiKeyAction(name || "Ma clé");
      setNewKey(key);
      setName("");
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={labels.keyName}
          className="nb-input flex-1"
        />
        <button
          onClick={create}
          disabled={loading}
          className="nb-btn disabled:opacity-50"
        >
          {labels.createKey}
        </button>
      </div>

      {newKey && (
        <div className="nb-flat p-3 text-sm">
          <p className="text-muted mb-2">{labels.keyCreated}</p>
          <code className="block break-all font-mono select-all">{newKey}</code>
        </div>
      )}

      <ul className="divide-y-2 divide-ink/15">
        {keys.map((k) => (
          <li key={k.id} className="flex items-center gap-3 py-2.5 text-sm">
            <div className="flex-1 min-w-0">
              <p className="font-medium truncate">
                {k.name}{" "}
                <span className="font-mono text-muted">({k.prefix}…)</span>
              </p>
              <p className="text-xs text-muted">
                {labels.lastUsed}:{" "}
                {k.lastUsedAt
                  ? new Date(k.lastUsedAt).toLocaleString()
                  : labels.never}
              </p>
            </div>
            {k.revoked ? (
              <span className="text-xs text-muted">{labels.revoked}</span>
            ) : (
              <button
                onClick={async () => {
                  await revokeApiKeyAction(k.id);
                  router.refresh();
                }}
                className="text-xs font-bold text-red underline decoration-2"
              >
                {labels.revoke}
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
