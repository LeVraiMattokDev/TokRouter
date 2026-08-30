"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  deactivatePinllmReleaseAction,
  uploadPinllmReleaseAction,
} from "@/lib/actions";

type Release = {
  id: string;
  platform: string;
  version: string;
  notes: string;
  fileName: string;
  fileSize: number;
  active: boolean;
  createdAt: string;
};

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`;
}

export function PinllmReleasesManager({
  platforms,
  releases,
}: {
  platforms: string[];
  releases: Release[];
}) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingId, setPendingId] = useState<string | null>(null);

  async function submit(formData: FormData) {
    setUploading(true);
    setError(null);
    try {
      await uploadPinllmReleaseAction(formData);
      formRef.current?.reset();
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Impossible de publier cette version.");
    } finally {
      setUploading(false);
    }
  }

  async function deactivate(id: string) {
    setPendingId(id);
    try {
      await deactivatePinllmReleaseAction(id);
      router.refresh();
    } finally {
      setPendingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <form ref={formRef} action={submit} className="nb-card space-y-4 p-5">
        <h3 className="font-semibold">Publier une nouvelle version</h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-medium">
            Plateforme
            <select name="platform" className="nb-input mt-1 w-full" defaultValue={platforms[0]}>
              {platforms.map((platform) => (
                <option key={platform} value={platform}>
                  {platform}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm font-medium">
            Version
            <input name="version" type="text" placeholder="0.2.0" required className="nb-input mt-1 w-full" />
          </label>
        </div>
        <label className="block text-sm font-medium">
          Notes de version
          <textarea name="notes" rows={3} className="nb-input mt-1 w-full" placeholder="Correctifs, nouveautés…" />
        </label>
        <label className="block text-sm font-medium">
          Installeur (.exe / .msi)
          <input
            name="file"
            type="file"
            accept=".exe,.msi"
            required
            className="nb-input mt-1 w-full"
          />
        </label>
        <label className="block text-sm font-medium">
          Contenu du fichier de signature (.sig)
          <textarea
            name="signature"
            rows={3}
            required
            className="nb-input mt-1 w-full font-mono text-xs"
            placeholder="untrusted comment: signature from tauri secret key…"
          />
        </label>
        {error && <p className="text-sm font-medium text-red">{error}</p>}
        <button type="submit" className="nb-btn bg-blue" disabled={uploading}>
          {uploading ? "Publication…" : "Publier"}
        </button>
      </form>

      <div className="space-y-3">
        {releases.map((release) => (
          <div key={release.id} className="nb-card flex flex-wrap items-center justify-between gap-3 p-4">
            <div>
              <p className="font-semibold">
                {release.platform} · v{release.version}{" "}
                {release.active && <span className="nb-tag bg-green ml-1 px-1.5 py-0 text-[10px]">active</span>}
              </p>
              <p className="mt-1 text-xs text-muted">
                {release.fileName} · {formatBytes(release.fileSize)} · {release.createdAt}
              </p>
              {release.notes && <p className="mt-1 text-xs text-muted">{release.notes}</p>}
            </div>
            {release.active && (
              <button
                type="button"
                className="nb-btn bg-red shrink-0"
                disabled={pendingId === release.id}
                onClick={() => void deactivate(release.id)}
              >
                Retirer
              </button>
            )}
          </div>
        ))}
        {releases.length === 0 && (
          <div className="nb-card p-6 text-sm text-muted">Aucune version publiée pour l&apos;instant.</div>
        )}
      </div>
    </div>
  );
}
