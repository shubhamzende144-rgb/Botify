const VISITOR_KEY = "botify.visitor";

export function visitorId() {
  const existing = localStorage.getItem(VISITOR_KEY);
  if (existing) return existing;
  const created = `v_${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
  localStorage.setItem(VISITOR_KEY, created);
  return created;
}

export async function loadConfig(apiBase, botId) {
  const response = await fetch(`${apiBase}/api/v1/chat/${encodeURIComponent(botId)}/config`);
  if (!response.ok) throw new Error("Bot configuration is unavailable");
  const payload = await response.json();
  return payload.data;
}

export async function sendChat(apiBase, botId, message, conversationId) {
  const response = await fetch(`${apiBase}/api/v1/chat/${encodeURIComponent(botId)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message, conversation_id: conversationId, visitor_id: visitorId() }),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload?.error?.message || "Message failed");
  return payload.data;
}

export async function sendFeedback(apiBase, botId, messageId, rating) {
  await fetch(`${apiBase}/api/v1/chat/${encodeURIComponent(botId)}/feedback`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message_id: messageId, rating }),
  });
}
