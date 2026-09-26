import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { fetchConversation } from "@/lib/keel/api";
import { errText, when } from "@/lib/keel/format";
import type { ConversationMessage } from "@/lib/keel/types";

export const Route = createFileRoute("/app/bots/$botId/conversations/$conversationId")({
  component: ConversationPage,
});

function ConversationPage() {
  const { conversationId } = Route.useParams();
  const [detail, setDetail] = useState<{
    channel: string;
    origin: string | null;
    messages: ConversationMessage[];
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchConversation({ data: { conversationId } })
      .then((result) => setDetail(result))
      .catch((err: unknown) => setError(errText(err)));
  }, [conversationId]);

  if (error) return <p className="text-sm text-destructive">{error}</p>;
  if (!detail) return <div className="h-32 animate-pulse rounded-xl bg-muted" />;

  const lastAssistant = [...detail.messages].reverse().find((message) => message.role === "assistant");
  const status = !lastAssistant ? "Open" : lastAssistant.unanswered ? "Unanswered" : "Answered";

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        {detail.channel === "widget" ? "On their website" : "Playground"}
        {detail.origin ? ` · ${detail.origin}` : ""} · {status}
      </p>
      {detail.messages.map((message) => (
        <article key={message.id} className="rounded-lg border border-border p-4">
          <p className="text-xs text-muted-foreground">
            {message.role} · {when(message.createdAt)}
            {message.unanswered ? " · unanswered" : ""}
          </p>
          <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed">{message.content}</p>
          {message.citations.length > 0 ? (
            <ul className="mt-2 text-xs text-muted-foreground">
              {message.citations.map((citation) => (
                <li key={`${citation.title}-${citation.url}`}>{citation.title}</li>
              ))}
            </ul>
          ) : null}
        </article>
      ))}
    </div>
  );
}
