"use client";

import { authClient } from "@/lib/auth-client";
import { useRouter } from "@/i18n/navigation";

export function LogoutButton({ label }: { label: string }) {
  const router = useRouter();
  return (
    <button
      onClick={async () => {
        await authClient.signOut();
        router.push("/");
        router.refresh();
      }}
      className="font-bold hover:bg-pink px-1"
    >
      {label}
    </button>
  );
}
