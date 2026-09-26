import { createFileRoute, Link, Outlet, useRouterState } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { fetchConversations, fetchLeads } from "@/lib/keel/api";
import { errText, when } from "@/lib/keel/format";
import type { ConversationSummary, Lead } from "@/lib/keel/types";

export const Route = createFileRoute("/app/bots/$botId/conversations")({ component: ConversationsPage });

function ConversationsPage() {
  const { botId } = Route.useParams();
  const path = useRouterState({ select: (state) => state.location.pathname });
  const [rows, setRows] = useState<ConversationSummary[] | null>(null);
  const [leads, setLeads] = useState<Lead[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const detail = /\/conversations\/[^/]+/.test(path);

  useEffect(() => {
    if (detail) return;
    fetchConversations({ data: { botId } })
      .then(setRows)
      .catch((err: unknown) => setError(errText(err)));
    fetchLeads({ data: { botId } })
      .then(setLeads)
      .catch((err: unknown) => setError(errText(err)));
  }, [botId, detail]);

  if (detail) return <Outlet />;

  if (error) return <p className="text-sm text-destructive">{error}</p>;
  if (!rows) return <div className="h-32 animate-pulse rounded-xl bg-muted" />;

  return (
    <div className="space-y-8">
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
              {row.channel !== "widget"
                ? "Playground"
                : row.origin && row.origin.includes(window.location.host)
                  ? "Preview"
                  : "On their website"}
              {" · "}
              {row.status === "unanswered" ? "Unanswered" : row.status === "answered" ? "Answered" : "Open"}
              {row.origin && !row.origin.includes(window.location.host) ? ` · ${row.origin}` : ""} · {when(row.updatedAt)}
            </p>
          </Link>
        </li>
      ))}
    </ul>
    <section>
      <h2 className="font-medium">Leads</h2>
      <p className="mt-1 text-sm text-muted-foreground">Emails left in the widget after a chat. They are stored for this bot only.</p>
      {!leads ? <div className="mt-3 h-16 animate-pulse rounded-xl bg-muted" /> : null}
      {leads && leads.length === 0 ? <p className="mt-3 text-sm text-muted-foreground">No leads yet.</p> : null}
      {leads && leads.length > 0 ? (
        <ul className="mt-3 divide-y divide-border rounded-xl border border-border">
          {leads.map((lead) => (
            <li key={lead.id} className="px-4 py-3 text-sm">
              <p>{lead.email}</p>
              {lead.note ? <p className="mt-1 text-muted-foreground">{lead.note}</p> : null}
              <p className="mt-1 text-xs text-muted-foreground">{when(lead.createdAt)}</p>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
    </div>
  );
}
