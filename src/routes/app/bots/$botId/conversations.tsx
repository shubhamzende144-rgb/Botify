import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { fetchConversations } from "@/lib/keel/api";
import { errText, when } from "@/lib/keel/format";
import type { ConversationSummary } from "@/lib/keel/types";

export const Route = createFileRoute("/app/bots/$botId/conversations")({ component: ConversationsPage });

function ConversationsPage() {
  const { botId } = Route.useParams();
  const [rows, setRows] = useState<ConversationSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchConversations({ data: { botId } })
      .then(setRows)
      .catch((err: unknown) => setError(errText(err)));
  }, [botId]);

  if (error) return <p className="text-sm text-destructive">{error}</p>;
  if (!rows) return <div className="h-32 animate-pulse rounded-xl bg-muted" />;

  return (
    <ul className="divide-y divide-border rounded-xl border border-border">
      {rows.length === 0 ? <li className="px-4 py-6 text-sm text-muted-foreground">No conversations yet.</li> : null}
      {rows.map((row) => (
        <li key={row.id}>
          <Link
            to="/app/bots/$botId/conversations/$conversationId"
            params={{ botId, conversationId: row.id }}
            className="block px-4 py-3 hover:bg-accent"
          >
            <p className="text-sm">{row.preview || "Empty conversation"}</p>
            <p className="mt-1 text-xs text-muted-foreground">
              {row.channel} · {when(row.updatedAt)}
            </p>
          </Link>
        </li>
      ))}
    </ul>
  );
}
