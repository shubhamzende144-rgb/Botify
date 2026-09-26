(() => {
  const style = document.createElement("style");
  style.textContent = ".botify-button {\n  position: fixed;\n  right: 20px;\n  bottom: 20px;\n  z-index: 2147483000;\n  border: 0;\n  border-radius: 999px;\n  width: 56px;\n  height: 56px;\n  color: white;\n  font-size: 22px;\n}\n.botify-panel {\n  position: fixed;\n  right: 20px;\n  bottom: 88px;\n  z-index: 2147483000;\n  width: min(380px, calc(100vw - 24px));\n  height: min(520px, calc(100vh - 120px));\n  display: flex;\n  flex-direction: column;\n  background: #fff;\n  color: #1c1915;\n  border-radius: 20px;\n  box-shadow: 0 16px 50px rgba(0, 0, 0, 0.18);\n  overflow: hidden;\n  font-family: \"Segoe UI\", sans-serif;\n}\n.botify-log { flex: 1; overflow: auto; padding: 12px; display: flex; flex-direction: column; gap: 8px; }\n.botify-msg { max-width: 90%; padding: 8px 10px; border-radius: 14px; font-size: 14px; }\n.botify-user { align-self: flex-end; background: #1c1915; color: #f3efe6; }\n.botify-bot { align-self: flex-start; background: #f3efe6; }\n.botify-form { display: flex; gap: 8px; padding: 10px; border-top: 1px solid #eadfce; }\n.botify-form input { flex: 1; border: 1px solid #ddd; border-radius: 999px; padding: 8px 12px; }\n.botify-form button { border: 0; border-radius: 999px; color: white; padding: 8px 12px; }\n@media (max-width: 640px) {\n  .botify-panel { right: 12px; left: 12px; width: auto; }\n}\n";
  document.head.append(style);
  const script = document.currentScript || document.querySelector("script[data-bot-id]");
  if (!script) return;
  const botId = script.getAttribute("data-bot-id");
  if (!botId) return;
  const apiBase = (script.getAttribute("data-api") || script.src.replace(/\/widget\.js.*$/, "")).replace(/\/$/, "");
  const visitorKey = "botify.visitor";
  const visitor = localStorage.getItem(visitorKey) || `v_${Math.random().toString(36).slice(2)}`;
  localStorage.setItem(visitorKey, visitor);
  const button = document.createElement("button");
  button.className = "botify-button";
  button.type = "button";
  button.setAttribute("aria-label", "Open chat");
  button.textContent = "Chat";
  button.style.background = script.getAttribute("data-color") || "#0f6e56";
  const panel = document.createElement("section");
  panel.className = "botify-panel";
  panel.hidden = true;
  const log = document.createElement("div");
  log.className = "botify-log";
  const form = document.createElement("form");
  form.className = "botify-form";
  const input = document.createElement("input");
  input.setAttribute("aria-label", "Message");
  input.placeholder = "Ask a question";
  const send = document.createElement("button");
  send.type = "submit";
  send.textContent = "Send";
  send.style.background = button.style.background;
  form.append(input, send);
  panel.append(log, form);
  document.body.append(button, panel);
  let conversationId = null;
  const add = (role, text) => {
    const node = document.createElement("div");
    node.className = `botify-msg ${role === "user" ? "botify-user" : "botify-bot"}`;
    node.textContent = text;
    log.append(node);
    log.scrollTop = log.scrollHeight;
    return node;
  };
  button.addEventListener("click", () => {
    panel.hidden = !panel.hidden;
  });
  fetch(`${apiBase}/api/v1/chat/${encodeURIComponent(botId)}/config`)
    .then((response) => response.json())
    .then((payload) => {
      const config = payload.data || {};
      if (config.color) {
        button.style.background = config.color;
        send.style.background = config.color;
      }
      add("assistant", config.greeting || "Hello. How can I help?");
    })
    .catch(() => add("assistant", "The bot is unavailable right now."));
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const message = input.value.trim();
    if (!message) return;
    input.value = "";
    add("user", message);
    const pending = add("assistant", "…");
    try {
      const response = await fetch(`${apiBase}/api/v1/chat/${encodeURIComponent(botId)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message, conversation_id: conversationId, visitor_id: visitor }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload?.error?.message || "Message failed");
      conversationId = payload.data.conversation_id;
      pending.textContent = payload.data.answer;
      (payload.data.citations || []).slice(0, 3).forEach((citation) => {
        if (!citation.url) return;
        const link = document.createElement("a");
        link.href = citation.url;
        link.target = "_blank";
        link.rel = "noreferrer";
        link.className = "botify-msg botify-bot";
        link.textContent = citation.title || citation.url;
        log.append(link);
      });
      if (payload.data.message_id) {
        for (const rating of ["up", "down"]) {
          const vote = document.createElement("button");
          vote.type = "button";
          vote.textContent = rating === "up" ? "Helpful" : "Not helpful";
          vote.addEventListener("click", () => {
            fetch(`${apiBase}/api/v1/chat/${encodeURIComponent(botId)}/feedback`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ message_id: payload.data.message_id, rating }),
            });
          });
          log.append(vote);
        }
      }
    } catch (error) {
      pending.textContent = error instanceof Error ? `${error.message} ` : "Message failed. ";
      const retry = document.createElement("button");
      retry.type = "button";
      retry.textContent = "Retry";
      retry.addEventListener("click", () => {
        input.value = message;
        form.requestSubmit();
      });
      pending.append(retry);
    }
  });
})();
