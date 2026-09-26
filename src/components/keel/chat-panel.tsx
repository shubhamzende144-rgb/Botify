import { useState, type FormEvent } from "react";
import type { Citation, RetrievedChunk } from "@/lib/keel/types";
import { Button } from "@/components/ui/button";

export type ChatItem = {
  role: "user" | "assistant";
  content: string;
  citations?: Citation[];
  retrieved?: RetrievedChunk[];
  messageId?: string;
};

export function ChatPanel({
  greeting,
  items,
  pending,
  onSend,
  onFeedback,
}: {
  greeting: string;
  items: ChatItem[];
  pending: boolean;
  onSend: (message: string) => void;
  onFeedback?: (messageId: string, rating: "up" | "down") => void;
}) {
  const [text, setText] = useState("");

  return (
    <div className="flex h-[32rem] flex-col rounded-xl border border-border bg-card">
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
        <p className="text-sm text-muted-foreground">{greeting}</p>
        {items.map((item, index) => (
          <div key={`${item.role}-${index}`} className={item.role === "user" ? "ml-8" : "mr-8"}>
            <p className="text-xs text-muted-foreground">{item.role === "user" ? "Visitor" : "Keel"}</p>
            <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed">{item.content}</p>
            {item.citations && item.citations.length > 0 ? (
              <ul className="mt-2 space-y-1">
                {item.citations.map((citation) => (
                  <li key={`${citation.title}-${citation.url}`} className="text-xs text-muted-foreground">
                    {citation.url ? (
                      <a className="underline" href={citation.url} target="_blank" rel="noreferrer">
                        {citation.title}
                      </a>
                    ) : (
                      citation.title
                    )}
                  </li>
                ))}
              </ul>
            ) : null}
            {item.retrieved && item.retrieved.length > 0 ? (
              <ul className="mt-2 space-y-2">
                {item.retrieved.map((chunk) => (
                  <li key={`${chunk.title}-${chunk.score}`} className="rounded-md border border-border p-2 text-xs text-muted-foreground">
                    <span className="font-mono tabular-nums">{chunk.score}</span> {chunk.snippet}
                  </li>
                ))}
              </ul>
            ) : null}
            {item.messageId && onFeedback ? (
              <div className="mt-2 flex gap-2">
                <button type="button" className="text-xs text-muted-foreground" onClick={() => onFeedback(item.messageId!, "up")}>
                  Helpful
                </button>
                <button type="button" className="text-xs text-muted-foreground" onClick={() => onFeedback(item.messageId!, "down")}>
                  Not helpful
                </button>
              </div>
            ) : null}
          </div>
        ))}
        {pending ? <p className="text-sm text-muted-foreground">Looking through the knowledge base…</p> : null}
      </div>
      <form
        className="flex gap-2 border-t border-border p-3"
        onSubmit={(event: FormEvent) => {
          event.preventDefault();
          const next = text.trim();
          if (!next || pending) return;
          setText("");
          onSend(next);
        }}
      >
        <input
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder="Ask a question"
          className="h-11 min-w-0 flex-1 rounded-sm border border-border bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
        <Button type="submit" disabled={pending}>
          Send
        </Button>
      </form>
    </div>
  );
}
