import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ChatPanel, type ChatItem } from "@/components/keel/chat-panel";

export const Route = createFileRoute("/c/$publicId")({ component: HostedChat });

function visitorFor(publicId: string) {
  const key = `keel-visitor-${publicId}`;
  const existing = localStorage.getItem(key);
  if (existing && existing.length >= 8) return existing;
  const next = `v${crypto.randomUUID().replace(/-/g, "").slice(0, 20)}`;
  localStorage.setItem(key, next);
  return next;
}

function HostedChat() {
  const { publicId } = Route.useParams();
  const [greeting, setGreeting] = useState("Ask a question.");
  const [name, setName] = useState("Chat");
  const [paused, setPaused] = useState(false);
  const [items, setItems] = useState<ChatItem[]>([]);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch(`/api/public/config?bot=${encodeURIComponent(publicId)}`)
      .then(async (res) => {
        const body = (await res.json()) as { greeting?: string; name?: string; status?: string; error?: string };
        if (!res.ok) throw new Error(body.error ?? "Bot not found");
        setGreeting(body.greeting ?? "Ask a question.");
        setName(body.name ?? "Chat");
        setPaused(body.status === "paused");
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Bot not found"));
  }, [publicId]);

  async function onSend(message: string) {
    setItems((current) => [...current, { role: "user", content: message }]);
    setPending(true);
    try {
      const res = await fetch("/api/public/chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          publicBotId: publicId,
          message,
          conversationId,
          visitorId: visitorFor(publicId),
        }),
      });
      const body = (await res.json()) as {
        error?: string;
        answer?: string;
        citations?: ChatItem["citations"];
        conversationId?: string;
        messageId?: string;
      };
      if (!res.ok || !body.answer) throw new Error(body.error ?? "Could not answer");
      setConversationId(body.conversationId ?? null);
      setItems((current) => [
        ...current,
        { role: "assistant", content: body.answer ?? "", citations: body.citations, messageId: body.messageId },
      ]);
    } catch (err) {
      const text = err instanceof Error ? err.message : "Could not answer";
      setItems((current) => [...current, { role: "assistant", content: text }]);
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="mx-auto min-h-screen max-w-lg bg-background px-4 py-8 text-foreground">
      <p className="font-display text-3xl">{name}</p>
      {error ? <p className="mt-4 text-sm text-destructive">{error}</p> : null}
      {paused ? <p className="mt-4 text-sm text-muted-foreground">This bot is paused.</p> : null}
      {!error ? (
        <div className="mt-6">
          <ChatPanel
            greeting={greeting}
            items={items}
            pending={pending}
            onSend={(message) => void onSend(message)}
            onFeedback={(messageId, rating) => {
              void fetch("/api/public/feedback", {
                method: "POST",
                headers: { "content-type": "application/json" },
                body: JSON.stringify({ publicBotId: publicId, messageId, rating }),
              });
            }}
          />
        </div>
      ) : null}
    </main>
  );
}
