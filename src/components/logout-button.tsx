"use client";

import { authClient } from "@/lib/auth-client";
import { useRouter } from "@/i18n/navigation";

export function LogoutButton({
  label,
  className = "app-inline-action",
}: {
  label: string;
  /** Permet d'aligner le bouton sur ses voisins : dans les Paramètres il doit
   *  ressembler à un `nb-btn`, dans la barre latérale à un lien discret. */
  className?: string;
}) {
  const router = useRouter();
  return (
    <button
      type="button"
      onClick={async () => {
        await authClient.signOut();
        router.push("/");
        router.refresh();
      }}
      className={className}
    >
      {label}
    </button>
  );
}
