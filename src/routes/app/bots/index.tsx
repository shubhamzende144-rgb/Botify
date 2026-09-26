import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { fetchBots } from "@/lib/keel/api";
import { errText } from "@/lib/keel/format";
import type { Bot } from "@/lib/keel/types";
import { useWorkspace } from "@/components/keel/workspace";
import { Badge, statusTone } from "@/components/ui/badge";

export const Route = createFileRoute("/app/bots/")({ component: BotsPage });

function BotsPage() {
  const { orgId } = useWorkspace();
  const [bots, setBots] = useState<Bot[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setBots(null);
    fetchBots({ data: { orgId } })
      .then(setBots)
      .catch((err: unknown) => setError(errText(err)));
  }, [orgId]);

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-4xl tracking-tight">Bots</h1>
          <p className="mt-2 text-sm text-muted-foreground">Each bot has its own knowledge and public id.</p>
        </div>
        <Link to="/app/bots/new" className="inline-flex h-11 items-center rounded-sm bg-primary px-4 text-sm font-medium text-primary-foreground">
          New bot
        </Link>
      </div>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      <div className="grid gap-3">
        {bots?.length === 0 ? <p className="text-sm text-muted-foreground">No bots in this workspace yet.</p> : null}
        {bots?.map((bot) => (
          <Link
            key={bot.id}
            to="/app/bots/$botId"
            params={{ botId: bot.id }}
            className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-4 hover:bg-accent"
          >
            <div>
              <p className="font-medium">{bot.name}</p>
              <p className="mt-1 font-mono text-xs text-muted-foreground">{bot.publicId}</p>
            </div>
            <Badge tone={statusTone(bot.status)}>{bot.status}</Badge>
          </Link>
        ))}
        {!bots && !error ? <div className="h-24 animate-pulse rounded-xl bg-muted" /> : null}
      </div>
    </div>
  );
}
