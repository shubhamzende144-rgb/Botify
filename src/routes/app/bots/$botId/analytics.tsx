import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { fetchAnalytics } from "@/lib/keel/api";
import { errText, when } from "@/lib/keel/format";
import type { Analytics } from "@/lib/keel/types";

export const Route = createFileRoute("/app/bots/$botId/analytics")({ component: AnalyticsPage });

function AnalyticsPage() {
  const { botId } = Route.useParams();
  const [data, setData] = useState<Analytics | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchAnalytics({ data: { botId } })
      .then(setData)
      .catch((err: unknown) => setError(errText(err)));
  }, [botId]);

  if (error) return <p className="text-sm text-destructive">{error}</p>;
  if (!data) return <div className="h-40 animate-pulse rounded-xl bg-muted" />;

  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Metric label="Widget sessions" value={data.widgetSessions} />
        <Metric label="Questions" value={data.messages} />
        <Metric label="Conversations" value={data.conversations} />
        <Metric label="Unanswered" value={data.unanswered} />
        <Metric label="Helpful" value={data.feedbackUp} />
        <Metric label="Not helpful" value={data.feedbackDown} />
        <Metric label="Token estimate" value={data.tokens} />
      </div>
      <section className="rounded-xl border border-border bg-card p-4">
        <h2 className="mb-4 font-medium">Message volume</h2>
        <div className="h-56">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data.series}>
              <CartesianGrid stroke="var(--color-border)" vertical={false} />
              <XAxis dataKey="day" tick={{ fill: "var(--color-muted-foreground)", fontSize: 12 }} tickFormatter={(value: string) => value.slice(5)} />
              <YAxis allowDecimals={false} tick={{ fill: "var(--color-muted-foreground)", fontSize: 12 }} width={32} />
              <Tooltip />
              <Line type="monotone" dataKey="messages" stroke="var(--color-foreground)" strokeWidth={2} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
        <p className="mt-3 text-sm text-muted-foreground">
          Usage {data.used} of {data.limit} messages this month.
          {data.lastWidgetOrigin ? ` Last website chat from ${data.lastWidgetOrigin}.` : ""}
        </p>
      </section>
      <section>
        <h2 className="mb-3 font-medium">Unanswered questions</h2>
        {data.samples.length === 0 ? <p className="text-sm text-muted-foreground">None yet.</p> : null}
        <ul className="divide-y divide-border rounded-xl border border-border">
          {data.samples.map((sample) => (
            <li key={`${sample.createdAt}-${sample.content}`} className="px-4 py-3 text-sm">
              <p>{sample.content}</p>
              <p className="mt-1 text-xs text-muted-foreground">{when(sample.createdAt)}</p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-2 font-display text-3xl tabular-nums">{value}</p>
    </div>
  );
}
