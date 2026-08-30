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
      aria-label="Supprimer la conversation"
      title="Supprimer la conversation"
      onClick={async () => {
        await deleteConversationAction(conversationId);
        if (pathname === `/chat/${conversationId}`) router.push("/chat");
        router.refresh();
      }}
      className="px-2 font-semibold text-muted opacity-0 transition-opacity hover:text-red focus-visible:opacity-100 group-hover:opacity-100 group-focus-within:opacity-100 max-lg:opacity-100"
    >
      ×
    </button>
  );
}
