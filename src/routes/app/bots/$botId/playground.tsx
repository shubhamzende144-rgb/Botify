import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { ChatPanel, type ChatItem } from "@/components/keel/chat-panel";
import { askPlayground, fetchBot, sendFeedback } from "@/lib/keel/api";
import { errText } from "@/lib/keel/format";

export const Route = createFileRoute("/app/bots/$botId/playground")({ component: PlaygroundPage });

function PlaygroundPage() {
  const { botId } = Route.useParams();
  const [greeting, setGreeting] = useState("Ask a question against this bot’s knowledge.");
  const [items, setItems] = useState<ChatItem[]>([]);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [showRetrieved, setShowRetrieved] = useState(false);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    fetchBot({ data: { botId } })
      .then((bot) => setGreeting(bot.greeting))
      .catch((error: unknown) => toast.error(errText(error)));
  }, [botId]);

  async function onSend(message: string) {
    setItems((current) => [...current, { role: "user", content: message }]);
    setPending(true);
    try {
      const result = await askPlayground({
        data: { botId, question: message, conversationId, includeRetrieved: showRetrieved },
      });
      setConversationId(result.conversationId);
      setItems((current) => [
        ...current,
        {
          role: "assistant",
          content: result.answer,
          citations: result.citations,
          retrieved: result.retrieved,
          messageId: result.messageId,
        },
      ]);
    } catch (error) {
      toast.error(errText(error));
      setItems((current) => [
        ...current,
        { role: "assistant", content: errText(error) },
      ]);
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="space-y-3">
      <label className="flex items-center gap-2 text-sm text-muted-foreground">
        <input type="checkbox" checked={showRetrieved} onChange={(event) => setShowRetrieved(event.target.checked)} />
        Show retrieved passages
      </label>
      <ChatPanel
        greeting={greeting}
        items={items}
        pending={pending}
        onSend={(message) => void onSend(message)}
        onFeedback={(messageId, rating) => {
          sendFeedback({ data: { botId, messageId, rating } })
            .then(() => toast.success("Feedback saved"))
            .catch((error: unknown) => toast.error(errText(error)));
        }}
      />
    </div>
  );
}
