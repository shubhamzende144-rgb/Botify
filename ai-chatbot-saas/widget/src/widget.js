import { loadConfig, sendChat, sendFeedback } from "./api-client.js";
import { citationNode, messageNode } from "./chat-ui.js";
import "./styles.css";

function boot() {
  const script = document.currentScript || document.querySelector("script[data-bot-id]");
  if (!script) return;
  const botId = script.getAttribute("data-bot-id");
  if (!botId) return;
  const apiBase = (script.getAttribute("data-api") || script.src.replace(/\/widget\.js.*$/, "")).replace(/\/$/, "");
  const button = document.createElement("button");
  button.className = "botify-button";
  button.type = "button";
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
  input.placeholder = "Ask a question";
  const send = document.createElement("button");
  send.type = "submit";
  send.textContent = "Send";
  form.append(input, send);
  panel.append(log, form);
  document.body.append(button, panel);
  let conversationId = null;
  let lastMessageId = null;
  button.addEventListener("click", () => {
    panel.hidden = !panel.hidden;
  });
  loadConfig(apiBase, botId)
    .then((config) => {
      button.style.background = config.color || button.style.background;
      log.append(messageNode("assistant", config.greeting || "Hello"));
      send.style.background = button.style.background;
    })
    .catch(() => log.append(messageNode("assistant", "The bot is unavailable right now.")));
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const message = input.value.trim();
    if (!message) return;
    input.value = "";
    log.append(messageNode("user", message));
    const pending = messageNode("assistant", "…");
    log.append(pending);
    try {
      const data = await sendChat(apiBase, botId, message, conversationId);
      conversationId = data.conversation_id;
      lastMessageId = data.message_id;
      pending.textContent = data.answer;
      (data.citations || []).slice(0, 3).forEach((citation) => log.append(citationNode(citation)));
      if (lastMessageId) {
        const up = document.createElement("button");
        up.type = "button";
        up.textContent = "Helpful";
        const down = document.createElement("button");
        down.type = "button";
        down.textContent = "Not helpful";
        up.onclick = () => sendFeedback(apiBase, botId, lastMessageId, "up");
        down.onclick = () => sendFeedback(apiBase, botId, lastMessageId, "down");
        log.append(up, down);
      }
    } catch (error) {
      pending.textContent = error instanceof Error ? error.message : "Message failed";
    }
  });
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
else boot();
