"use client";

import { deleteConversationAction } from "@/lib/actions";
import { usePathname, useRouter } from "@/i18n/navigation";

export function DeleteConversationButton({
  conversationId,
}: {
  conversationId: string;
}) {
  const router = useRouter();
  const pathname = usePathname();

  return (
    <button
      aria-label="Supprimer"
      onClick={async () => {
        await deleteConversationAction(conversationId);
        if (pathname === `/chat/${conversationId}`) router.push("/chat");
        router.refresh();
      }}
      className="hidden group-hover:block px-2 font-black text-muted hover:text-red"
    >
      ×
    </button>
  );
}
