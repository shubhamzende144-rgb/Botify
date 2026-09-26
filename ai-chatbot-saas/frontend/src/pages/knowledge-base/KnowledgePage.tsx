import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "../../services/api";
import type { Bot, Source } from "../../types/models";

export function KnowledgePage() {
  const queryClient = useQueryClient();
  const bots = useQuery({ queryKey: ["bots"], queryFn: () => api<Bot[]>("/api/v1/bots") });
  const [botId, setBotId] = useState("");
  const selected = botId || bots.data?.[0]?.id || "";
  const sources = useQuery({
    queryKey: ["sources", selected],
    enabled: Boolean(selected),
    queryFn: () => api<Source[]>(`/api/v1/bots/${selected}/sources`),
  });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["sources", selected] });
  const website = useMutation({
    mutationFn: (url: string) => api(`/api/v1/bots/${selected}/sources/website`, { method: "POST", body: JSON.stringify({ url, max_pages: 5, max_depth: 1 }) }),
    onSuccess: refresh,
  });

  return (
    <div>
      <h1 className="font-serif text-4xl">Knowledge</h1>
      <select className="mt-4 rounded-full border px-3 py-2" value={selected} onChange={(event) => setBotId(event.target.value)}>
        {bots.data?.map((bot) => (
          <option key={bot.id} value={bot.id}>{bot.name}</option>
        ))}
      </select>
      <form className="mt-4 flex gap-2" onSubmit={(event) => { event.preventDefault(); const form = new FormData(event.currentTarget); website.mutate(String(form.get("url"))); }}>
        <input name="url" className="flex-1 rounded-full border px-3 py-2" placeholder="https://example.com" required />
        <button className="rounded-full bg-ink px-4 text-sm text-paper" type="submit">Index site</button>
      </form>
      <form
        className="mt-3"
        onSubmit={async (event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          await api(`/api/v1/bots/${selected}/sources/upload`, { method: "POST", body: form });
          refresh();
        }}
      >
        <input name="file" type="file" accept=".pdf,.docx,.txt,.md,.csv" required />
        <button className="ml-2 rounded-full bg-pine px-4 py-2 text-sm text-white" type="submit">Upload</button>
      </form>
      <ul className="mt-6 space-y-2">
        {sources.data?.map((source) => (
          <li key={source.id} className="rounded-2xl bg-white p-3 text-sm">
            <div className="flex justify-between">
              <span>{source.name}</span>
              <span>{source.status} · {source.document_count} docs</span>
            </div>
            {source.error && <p className="mt-1 text-clay">{source.error}</p>}
            <button className="mt-2 text-pine" type="button" onClick={async () => { await api(`/api/v1/sources/${source.id}/reindex`, { method: "POST" }); refresh(); }}>Re-index</button>
            <button className="ml-3 text-clay" type="button" onClick={async () => { await api(`/api/v1/sources/${source.id}`, { method: "DELETE" }); refresh(); }}>Delete</button>
          </li>
        ))}
      </ul>
    </div>
  );
}
