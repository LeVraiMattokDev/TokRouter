import { ChatShell } from "@/components/chat-shell";
import { getEnabledModelOptions } from "@/lib/openrouter";

export default async function NewChatPage() {
  const options = await getEnabledModelOptions();

  return (
    <ChatShell
      initialMessages={[]}
      models={options}
      initialModel={options[0]?.id ?? ""}
    />
  );
}
