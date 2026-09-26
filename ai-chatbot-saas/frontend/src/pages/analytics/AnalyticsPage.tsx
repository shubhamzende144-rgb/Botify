import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Stat } from "../../components/dashboard/Stats";
import { api } from "../../services/api";
import type { Bot } from "../../types/models";

export function AnalyticsPage() {
  const bots = useQuery({ queryKey: ["bots"], queryFn: () => api<Bot[]>("/api/v1/bots") });
  const [botId, setBotId] = useState("");
  const selected = botId || bots.data?.[0]?.id || "";
  const stats = useQuery({
    queryKey: ["analytics", selected],
    enabled: Boolean(selected),
    queryFn: () =>
      api<{ conversations: number; messages: number; unanswered: number; tokens: number; feedback: number }>(
        `/api/v1/bots/${selected}/analytics`,
      ),
  });
  const usage = useQuery({
    queryKey: ["usage", selected],
    enabled: Boolean(selected),
    queryFn: () => api<{ bot_id: string; tokens: number; messages: number }>(`/api/v1/bots/${selected}/usage`),
  });
  return (
    <div>
      <h1 className="font-serif text-4xl">Analytics</h1>
      <select className="mt-4 rounded-full border px-3 py-2" value={selected} onChange={(event) => setBotId(event.target.value)}>
        {bots.data?.map((bot) => <option key={bot.id} value={bot.id}>{bot.name}</option>)}
      </select>
      <div className="mt-6 grid gap-3 sm:grid-cols-3">
        <Stat label="Conversations" value={stats.data?.conversations ?? "–"} />
        <Stat label="Questions" value={stats.data?.messages ?? "–"} />
        <Stat label="Unanswered" value={stats.data?.unanswered ?? "–"} />
        <Stat label="Tokens" value={stats.data?.tokens ?? "–"} />
        <Stat label="Feedback" value={stats.data?.feedback ?? "–"} />
        <Stat label="Usage messages" value={usage.data?.messages ?? "–"} />
      </div>
    </div>
  );
}
