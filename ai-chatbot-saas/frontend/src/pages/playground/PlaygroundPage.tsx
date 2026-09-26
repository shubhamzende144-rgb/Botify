import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { ChatPane } from "../../components/chatbot/ChatPane";
import { api } from "../../services/api";
import type { Bot } from "../../types/models";

export function PlaygroundPage() {
  const bots = useQuery({ queryKey: ["bots"], queryFn: () => api<Bot[]>("/api/v1/bots") });
  const [botId, setBotId] = useState("");
  const selected = bots.data?.find((bot) => bot.id === (botId || bots.data[0]?.id));
  return (
    <div>
      <h1 className="font-serif text-4xl">Playground</h1>
      <select className="mt-4 rounded-full border px-3 py-2" value={selected?.id || ""} onChange={(event) => setBotId(event.target.value)}>
        {bots.data?.map((bot) => <option key={bot.id} value={bot.id}>{bot.name}</option>)}
      </select>
      <div className="mt-4 max-w-2xl">
        {selected ? <ChatPane publicId={selected.public_id} greeting={selected.greeting} /> : <p>Create a bot first.</p>}
      </div>
    </div>
  );
}
