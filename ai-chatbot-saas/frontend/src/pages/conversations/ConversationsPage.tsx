import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "../../services/api";

type Conversation = { id: string; visitor_id: string };
type Detail = { messages: { id: string; role: string; content: string; unanswered: boolean }[] };

export function ConversationsPage() {
  const list = useQuery({ queryKey: ["conversations"], queryFn: () => api<Conversation[]>("/api/v1/conversations") });
  const [selected, setSelected] = useState("");
  const detail = useQuery({
    queryKey: ["conversation", selected],
    enabled: Boolean(selected),
    queryFn: () => api<Detail>(`/api/v1/conversations/${selected}`),
  });
  return (
    <div className="grid gap-4 md:grid-cols-[240px_1fr]">
      <div>
        <h1 className="font-serif text-3xl">Conversations</h1>
        <ul className="mt-4 space-y-2 text-sm">
          {list.data?.map((item) => (
            <li key={item.id}>
              <button type="button" onClick={() => setSelected(item.id)}>{item.visitor_id || item.id.slice(0, 8)}</button>
            </li>
          ))}
        </ul>
      </div>
      <div className="space-y-2">
        {detail.data?.messages.map((message) => (
          <p key={message.id} className="rounded-2xl bg-white p-3 text-sm">
            <strong>{message.role}</strong> {message.content}
          </p>
        ))}
      </div>
    </div>
  );
}
