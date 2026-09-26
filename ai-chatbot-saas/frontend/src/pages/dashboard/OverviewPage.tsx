import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Stat } from "../../components/dashboard/Stats";
import { api } from "../../services/api";
import type { Bot } from "../../types/models";

export function OverviewPage() {
  const bots = useQuery({ queryKey: ["bots"], queryFn: () => api<Bot[]>("/api/v1/bots") });
  const conversations = useQuery({ queryKey: ["conversations"], queryFn: () => api<{ id: string }[]>("/api/v1/conversations") });
  const bot = bots.data?.[0];
  const knowledge = useQuery({
    queryKey: ["knowledge", bot?.id],
    enabled: Boolean(bot),
    queryFn: () => api<{ ready: number; errors: number; chunks: number }>(`/api/v1/bots/${bot?.id}/knowledge`),
  });
  return (
    <div>
      <h1 className="font-serif text-4xl">Overview</h1>
      <div className="mt-6 grid gap-3 sm:grid-cols-3">
        <Stat label="Bots" value={bots.data?.length ?? "–"} />
        <Stat label="Conversations" value={conversations.data?.length ?? "–"} />
        <Stat label="Ready sources" value={knowledge.data?.ready ?? "–"} />
      </div>
      <p className="mt-6 text-sm text-ink/70">
        {knowledge.data ? `${knowledge.data.chunks} indexed chunks. ${knowledge.data.errors} sources reported an error.` : "Create a bot to start indexing."}
      </p>
      <Link className="mt-4 inline-block text-sm text-pine" to="/app/bots">
        Manage bots
      </Link>
    </div>
  );
}
