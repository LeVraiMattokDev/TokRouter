import { ChatShell } from "@/components/chat-shell";
import { getEnabledModelOptions } from "@/lib/openrouter";
import { getSession, hasActiveSubscription } from "@/lib/session";
import { redirect } from "@/i18n/navigation";
import { getLocale } from "next-intl/server";
import { getFreeTierCharLimit } from "@/lib/settings";

export default async function NewChatPage() {
  const session = await getSession();
  const locale = await getLocale();
  if (!session) redirect({ href: "/login", locale });
  const isSubscribed = await hasActiveSubscription(session!.user.id);
  const options = await getEnabledModelOptions(isSubscribed);
  const charLimit = await getFreeTierCharLimit();

  return (
    <ChatShell
      initialMessages={[]}
      models={options}
      initialModel={options[0]?.id ?? ""}
      isSubscribed={isSubscribed}
      freeTierCharLimit={charLimit}
    />
  );
}
