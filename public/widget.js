(() => {
  const script = document.currentScript;
  if (!(script instanceof HTMLScriptElement)) return;
  const botId = script.dataset.botId;
  if (!botId) return;
  const origin = new URL(script.src, window.location.href).origin;

  const root = document.createElement("div");
  root.setAttribute("data-keel-widget", botId);
  const style = document.createElement("style");
  style.textContent = `
    .keel-launch, .keel-panel, .keel-panel * { box-sizing: border-box; font-family: Figtree, ui-sans-serif, system-ui, sans-serif; }
    .keel-launch { position: fixed; right: 16px; bottom: 16px; z-index: 2147483000; height: 52px; padding: 0 16px; border: 0; border-radius: 999px; background: #ecece8; color: #121316; font-size: 14px; font-weight: 600; cursor: pointer; }
    .keel-panel { position: fixed; right: 16px; bottom: 80px; z-index: 2147483000; width: min(380px, calc(100vw - 24px)); height: min(560px, calc(100dvh - 108px)); display: none; flex-direction: column; background: #141518; color: #f3f3f1; border: 1px solid #2a2b30; border-radius: 18px; overflow: hidden; }
    .keel-panel.open { display: flex; }
    .keel-head { display: flex; align-items: center; justify-content: space-between; padding: 14px 14px 10px; border-bottom: 1px solid #2a2b30; }
    .keel-head strong { font-family: Newsreader, Georgia, serif; font-size: 20px; font-weight: 500; }
    .keel-head button, .keel-rate button { background: transparent; color: #9b9ba3; border: 0; cursor: pointer; font-size: 12px; }
    .keel-log { flex: 1; overflow: auto; padding: 14px; display: flex; flex-direction: column; gap: 12px; }
    .keel-msg { font-size: 14px; line-height: 1.45; white-space: pre-wrap; }
    .keel-msg.user { align-self: flex-end; max-width: 85%; }
    .keel-src { font-size: 12px; color: #9b9ba3; }
    .keel-src a { color: #f3f3f1; }
    .keel-form { display: flex; gap: 8px; padding: 10px; border-top: 1px solid #2a2b30; }
    .keel-form input { flex: 1; min-width: 0; height: 44px; border-radius: 8px; border: 1px solid #2a2b30; background: #0c0d0f; color: #f3f3f1; padding: 0 10px; }
    .keel-form button { height: 44px; border: 0; border-radius: 8px; background: #ecece8; color: #121316; padding: 0 12px; font-weight: 600; cursor: pointer; }
    @media (max-width: 640px) {
      .keel-panel { right: 0; bottom: 0; width: 100vw; height: 100dvh; border-radius: 0; }
      .keel-launch { right: 12px; bottom: 12px; }
    }
  `;
  document.head.appendChild(style);
  document.body.appendChild(root);

  const launch = document.createElement("button");
  launch.className = "keel-launch";
  launch.type = "button";
  launch.textContent = "Chat";
  const panel = document.createElement("div");
  panel.className = "keel-panel";
  panel.innerHTML = `
    <div class="keel-head"><strong>Chat</strong><button type="button" data-close>Close</button></div>
    <div class="keel-log"></div>
    <form class="keel-form"><input name="q" placeholder="Ask a question" maxlength="2000" /><button type="submit">Send</button></form>
  `;
  root.append(launch, panel);
  const log = panel.querySelector(".keel-log");
  const title = panel.querySelector("strong");
  const form = panel.querySelector("form");
  const input = panel.querySelector("input");
  if (!log || !title || !form || !input) return;

  const visitorKey = `keel-visitor-${botId}`;
  let visitor = localStorage.getItem(visitorKey);
  if (!visitor || visitor.length < 8) {
    visitor = `v${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`.replace(/[^a-z0-9]/g, "").slice(0, 24);
    localStorage.setItem(visitorKey, visitor);
  }
  let conversationId = sessionStorage.getItem(`keel-conv-${botId}`);
  let busy = false;

  function add(role, text, citations, messageId) {
    const wrap = document.createElement("div");
    const msg = document.createElement("p");
    msg.className = `keel-msg ${role}`;
    msg.textContent = text;
    wrap.appendChild(msg);
    if (citations && citations.length) {
      const src = document.createElement("div");
      src.className = "keel-src";
      citations.forEach((item) => {
        const line = document.createElement("div");
        if (item.url) {
          const link = document.createElement("a");
          link.href = item.url;
          link.target = "_blank";
          link.rel = "noreferrer";
          link.textContent = item.title || item.url;
          line.appendChild(link);
        } else {
          line.textContent = item.title || "Source";
        }
        src.appendChild(line);
      });
      wrap.appendChild(src);
    }
    if (messageId) {
      const rate = document.createElement("div");
      rate.className = "keel-rate";
      ["up", "down"].forEach((rating) => {
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = rating === "up" ? "Helpful" : "Not helpful";
        button.addEventListener("click", () => {
          fetch(`${origin}/api/public/feedback`, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ publicBotId: botId, messageId, rating }),
          }).catch(() => undefined);
        });
        rate.appendChild(button);
      });
      wrap.appendChild(rate);
    }
    log.appendChild(wrap);
    log.scrollTop = log.scrollHeight;
  }

  fetch(`${origin}/api/public/config?bot=${encodeURIComponent(botId)}`)
    .then((res) => res.json())
    .then((body) => {
      title.textContent = body.name || "Chat";
      add("assistant", body.greeting || "Ask a question.");
      if (body.status === "paused") add("assistant", "This bot is paused.");
    })
    .catch(() => add("assistant", "The assistant could not be loaded."));

  launch.addEventListener("click", () => panel.classList.toggle("open"));
  panel.querySelector("[data-close]")?.addEventListener("click", () => panel.classList.remove("open"));
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const message = input.value.trim();
    if (!message || busy) return;
    input.value = "";
    add("user", message);
    busy = true;
    try {
      const res = await fetch(`${origin}/api/public/chat`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ publicBotId: botId, message, visitorId: visitor, conversationId }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "Could not answer");
      conversationId = body.conversationId || conversationId;
      if (conversationId) sessionStorage.setItem(`keel-conv-${botId}`, conversationId);
      add("assistant", body.answer || "I could not find the answer in the knowledge base.", body.citations || [], body.messageId);
    } catch (error) {
      add("assistant", error instanceof Error ? error.message : "Could not send that message. Try again.");
    } finally {
      busy = false;
    }
  });
})();
