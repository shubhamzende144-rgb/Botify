import { useState } from "react";
import { API_BASE } from "../../services/api";

type Turn = { role: "user" | "assistant"; content: string; citations?: { title?: string; url?: string | null; text: string }[] };

export function ChatPane({ publicId, greeting }: { publicId: string; greeting: string }) {
  const [turns, setTurns] = useState<Turn[]>([{ role: "assistant", content: greeting }]);
  const [text, setText] = useState("");
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [developer, setDeveloper] = useState(false);

  async function send(event: React.FormEvent) {
    event.preventDefault();
    const message = text.trim();
    if (!message || pending) return;
    setText("");
    setError("");
    setTurns((current) => [...current, { role: "user", content: message }]);
    setPending(true);
    try {
      const response = await fetch(`${API_BASE}/api/v1/chat/${publicId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message, conversation_id: conversationId }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload?.error?.message || "Chat failed");
      setConversationId(payload.data.conversation_id);
      setTurns((current) => [
        ...current,
        { role: "assistant", content: payload.data.answer, citations: developer ? payload.data.citations : payload.data.citations },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Chat failed");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex h-[32rem] flex-col rounded-3xl border border-ink/10 bg-white">
      <div className="flex items-center justify-between border-b border-ink/10 px-4 py-3 text-sm">
        <span>Playground</span>
        <label className="flex items-center gap-2 text-ink/70">
          <input type="checkbox" checked={developer} onChange={(event) => setDeveloper(event.target.checked)} />
          Retrieved passages
        </label>
      </div>
      <div className="flex-1 space-y-3 overflow-auto p-4">
        {turns.map((turn, index) => (
          <div key={index} className={turn.role === "user" ? "text-right" : ""}>
            <p className={`inline-block max-w-[90%] rounded-2xl px-3 py-2 text-sm ${turn.role === "user" ? "bg-ink text-paper" : "bg-paper"}`}>
              {turn.content}
            </p>
            {developer &&
              turn.citations?.map((citation, citationIndex) => (
                <p key={citationIndex} className="mt-1 text-left text-xs text-ink/60">
                  {citation.title || "Source"} · {citation.text.slice(0, 180)}
                </p>
              ))}
          </div>
        ))}
        {pending && <p className="text-sm text-ink/50">Looking through the knowledge base…</p>}
        {error && <p className="text-sm text-clay">{error}</p>}
      </div>
      <form className="flex gap-2 border-t border-ink/10 p-3" onSubmit={send}>
        <input className="flex-1 rounded-full border border-ink/15 px-3 py-2" value={text} onChange={(event) => setText(event.target.value)} placeholder="Ask a question" />
        <button className="rounded-full bg-pine px-4 text-sm text-white" type="submit">
          Send
        </button>
      </form>
    </div>
  );
}
