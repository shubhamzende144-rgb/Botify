import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { getOverview } from "@/lib/keel/api";
import { errText, when } from "@/lib/keel/format";
import type { Overview } from "@/lib/keel/types";
import { useWorkspace } from "@/components/keel/workspace";

export const Route = createFileRoute("/app/")({ component: OverviewPage });

function OverviewPage() {
  const { workspace, orgId } = useWorkspace();
  const org = workspace.orgs.find((item) => item.id === orgId);
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setData(null);
    getOverview({ data: { orgId } })
      .then(setData)
      .catch((err: unknown) => setError(errText(err)));
  }, [orgId]);

  return (
    <div className="space-y-8">
      <div>
        <p className="text-sm text-muted-foreground">{workspace.displayName}</p>
        <h1 className="mt-1 font-display text-4xl tracking-tight">{org?.name ?? "Workspace"}</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {org?.plan} plan · {org?.role}
        </p>
      </div>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Bots" value={data?.bots} />
        <Stat label="Conversations" value={data?.conversations} />
        <Stat label="Sources ready" value={data?.sourcesReady} />
        <Stat label="Source errors" value={data?.sourcesError} />
      </div>
      <section className="rounded-xl border border-border bg-card p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-medium">Messages this month</h2>
          <p className="font-mono text-sm tabular-nums text-muted-foreground">
            {data ? `${data.used} / ${data.limit}` : "—"}
          </p>
        </div>
        <div className="mt-4 h-2 overflow-hidden rounded-full bg-muted">
          <div
            className="h-full bg-primary"
            style={{ width: data ? `${Math.min(100, (data.used / Math.max(1, data.limit)) * 100)}%` : "0%" }}
          />
        </div>
      </section>
      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-medium">Recent activity</h2>
          <Link to="/app/bots" className="text-sm text-muted-foreground">
            Manage bots
          </Link>
        </div>
        {data && data.activity.length === 0 ? (
          <p className="text-sm text-muted-foreground">No activity yet. Your first bot is ready to edit.</p>
        ) : null}
        <ul className="divide-y divide-border rounded-xl border border-border">
          {data?.activity.map((item) => (
            <li key={`${item.action}-${item.createdAt}-${item.target}`} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
              <span>
                {item.action}
                {item.detail ? <span className="text-muted-foreground"> · {item.detail}</span> : null}
              </span>
              <span className="shrink-0 text-muted-foreground">{when(item.createdAt)}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function Stat({ label, value }: { label: string; value?: number }) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-2 font-display text-4xl tabular-nums">{value ?? "—"}</p>
    </div>
  );
}
