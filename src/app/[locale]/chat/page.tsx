import { ChatShell } from "@/components/chat-shell";
import { getEnabledModelOptions } from "@/lib/openrouter";
import { getAccessStatus, getSession } from "@/lib/session";
import { redirect } from "@/i18n/navigation";
import { getLocale } from "next-intl/server";
import { getFreeTierCharLimit } from "@/lib/settings";
import { hasFunding } from "@/lib/teams";

export default async function NewChatPage() {
  const session = await getSession();
  const locale = await getLocale();
  if (!session) redirect({ href: "/login", locale });
  const { isPaying } = await getAccessStatus(session!.user.id);
  // Un membre dont l'équipe paie a droit aux mêmes modèles qu'un abonné.
  const funded = await hasFunding(session!.user.id, isPaying);
  const options = await getEnabledModelOptions(funded);
  const charLimit = await getFreeTierCharLimit();

  return (
    <ChatShell
      initialMessages={[]}
      models={options}
      initialModel={options[0]?.id ?? ""}
      isPaying={funded}
      freeTierCharLimit={charLimit}
    />
  );
}
