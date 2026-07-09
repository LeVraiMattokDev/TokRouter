import { ChatShell } from "@/components/chat-shell";
import { getEnabledModels } from "@/lib/openrouter";

export default async function NewChatPage() {
  const models = await getEnabledModels();
  const options = models.map((m) => ({ id: m.id, name: m.name }));

  return (
    <ChatShell
      initialMessages={[]}
      models={options}
      initialModel={options[0]?.id ?? ""}
    />
  );
}
