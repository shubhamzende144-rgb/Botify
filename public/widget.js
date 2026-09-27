(() => {
  const script = document.currentScript;
  if (!(script instanceof HTMLScriptElement)) return;
  const botId = script.dataset.botId;
  if (!botId) return;
  const origin = new URL(script.src, window.location.href).origin;

  const host = document.createElement("div");
  host.setAttribute("data-keel-widget", botId);
  host.style.setProperty("display", "block", "important");
  const shadow = host.attachShadow({ mode: "open" });
  const style = document.createElement("style");
  style.textContent = `
    :host { all: initial; display: block !important; }
    * { box-sizing: border-box; font-family: Figtree, ui-sans-serif, system-ui, sans-serif; }
    .launch, .panel { position: fixed; z-index: 2147483000; }
    .launch {
      right: 20px; bottom: 20px; width: 60px; height: 60px; border: 0; border-radius: 999px;
      background: var(--accent, #111111); color: var(--on, #fff); cursor: pointer;
      box-shadow: 0 10px 30px rgba(0,0,0,.22); display: grid; place-items: center;
    }
    .launch.left { right: auto; left: 20px; }
    .launch svg { width: 28px; height: 28px; fill: currentColor; }
    .panel {
      right: 20px; bottom: 92px; width: min(var(--w, 380px), calc(100vw - 24px));
      height: min(var(--h, 560px), calc(100dvh - 112px));
      display: none; flex-direction: column; overflow: hidden; border-radius: 22px;
      background: var(--bg, #fff); color: var(--ink, #161616);
      box-shadow: 0 18px 60px rgba(0,0,0,.22); border: 1px solid var(--line, #ece7df);
    }
    .panel.left { right: auto; left: 20px; }
    .panel.open { display: flex; }
    .panel.min { height: auto; }
    .panel.min .log, .panel.min .form, .panel.min .welcome { display: none; }
    .head { display: flex; align-items: center; gap: 10px; padding: 14px; background: var(--accent, #111); color: var(--on, #fff); }
    .avatar { width: 36px; height: 36px; border-radius: 999px; background: rgba(255,255,255,.18); object-fit: cover; display: grid; place-items: center; overflow: hidden; flex: none; }
    .avatar img { width: 100%; height: 100%; object-fit: cover; }
    .titles { min-width: 0; flex: 1; }
    .titles strong { display: block; font-size: 15px; }
    .welcome { margin: 2px 0 0; font-size: 12px; opacity: .85; }
    .head button { background: transparent; color: inherit; border: 0; cursor: pointer; font-size: 16px; width: 32px; height: 32px; }
    .log { flex: 1; overflow: auto; padding: 14px; display: flex; flex-direction: column; gap: 10px; background: var(--bg, #fff); }
    .msg { max-width: 86%; padding: 10px 12px; border-radius: 16px; font-size: 14px; line-height: 1.45; white-space: pre-wrap; }
    .msg.user { align-self: flex-end; background: var(--accent, #111); color: var(--on, #fff); border-bottom-right-radius: 4px; }
    .msg.assistant { align-self: flex-start; background: var(--bubble, #f4f1ea); color: var(--ink, #161616); border-bottom-left-radius: 4px; }
    .src { font-size: 12px; }
    .src a { color: inherit; }
    .rate { display: flex; gap: 8px; }
    .rate button, .retry { border: 0; background: transparent; color: var(--muted, #6d675f); cursor: pointer; font-size: 12px; }
    .typing { display: flex; gap: 4px; padding: 12px; }
    .typing i { width: 6px; height: 6px; border-radius: 99px; background: var(--muted, #6d675f); animation: blink 1s infinite; }
    .typing i:nth-child(2) { animation-delay: .15s; }
    .typing i:nth-child(3) { animation-delay: .3s; }
    @keyframes blink { 50% { opacity: .25; } }
    .form { display: flex; gap: 8px; padding: 10px; border-top: 1px solid var(--line, #ece7df); background: var(--bg, #fff); }
    .form input { flex: 1; min-width: 0; height: 44px; border-radius: 999px; border: 1px solid var(--line, #ddd); background: transparent; color: inherit; padding: 0 14px; }
    .form button { height: 44px; border: 0; border-radius: 999px; background: var(--accent, #111); color: var(--on, #fff); padding: 0 14px; font-weight: 650; cursor: pointer; }
    .lead { display: flex; gap: 8px; align-items: center; }
    .lead input { flex: 1; min-width: 0; height: 40px; border-radius: 999px; border: 1px solid var(--line, #ddd); background: transparent; color: inherit; padding: 0 12px; }
    .lead button { height: 40px; border: 0; border-radius: 999px; background: var(--accent, #111); color: var(--on, #fff); padding: 0 12px; cursor: pointer; font-size: 13px; }
    @media (max-width: 640px) {
      .panel.open { right: 0; left: 0; bottom: 0; width: 100vw; height: 100dvh; border-radius: 0; }
      .panel.open.min { height: auto; }
      .launch { right: 14px; bottom: 14px; }
      .launch.left { left: 14px; right: auto; }
    }
    @media (prefers-reduced-motion: reduce) { .typing i { animation: none; } }
  `;
  shadow.append(style);

  const launch = document.createElement("button");
  launch.className = "launch";
  launch.type = "button";
  launch.setAttribute("aria-label", "Open chat");
  const panel = document.createElement("section");
  panel.className = "panel";
  panel.innerHTML = `
    <div class="head">
      <div class="avatar" data-avatar></div>
      <div class="titles"><strong data-name>Chat</strong><p class="welcome" data-welcome hidden></p></div>
      <button type="button" data-min aria-label="Minimize">–</button>
      <button type="button" data-close aria-label="Close">×</button>
    </div>
    <div class="log"></div>
    <form class="form"><input name="q" aria-label="Message" placeholder="Write a message" maxlength="2000" /><button type="submit">Send</button></form>
  `;
  shadow.append(launch, panel);
  document.body.append(host);

  const log = panel.querySelector(".log");
  const title = panel.querySelector("[data-name]");
  const welcome = panel.querySelector("[data-welcome]");
  const avatar = panel.querySelector("[data-avatar]");
  const form = panel.querySelector("form");
  const input = panel.querySelector("input");
  if (!log || !title || !welcome || !avatar || !form || !input) return;

  const icons = {
    chat: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8A2.5 2.5 0 0 1 17.5 16H9l-4.2 3.2A.8.8 0 0 1 3.5 18.6V5.5Z"/></svg>',
    help: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 13.2a1.1 1.1 0 1 1 0 2.2 1.1 1.1 0 0 1 0-2.2Zm1.1-3.3-.4.2v1.2h-1.6v-2l1.1-.6a1.6 1.6 0 1 0-2.2-1.5H8.4a3.2 3.2 0 1 1 4.7 2.7Z"/></svg>',
    message: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6.2A2.2 2.2 0 0 1 6.2 4h11.6A2.2 2.2 0 0 1 20 6.2v7.6a2.2 2.2 0 0 1-2.2 2.2H8.2L4.4 19.4A.7.7 0 0 1 3.2 18.8V6.2Z"/></svg>',
  };

  const visitorKey = `keel-visitor-${botId}`;
  let visitor = localStorage.getItem(visitorKey);
  if (!visitor || visitor.length < 8) {
    visitor = `v${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`.replace(/[^a-z0-9]/g, "").slice(0, 24);
    localStorage.setItem(visitorKey, visitor);
  }
  let conversationId = sessionStorage.getItem(`keel-conv-${botId}`);
  let busy = false;
  let lastMessage = "";

  function paint(config) {
    const accent = /^#[0-9a-fA-F]{6}$/.test(config.accent || "") ? config.accent : "#111111";
    const dark = config.theme === "dark";
    const onAccent = readableInk(accent);
    const rootStyle = shadow.host.style;
    rootStyle.setProperty("--accent", accent);
    rootStyle.setProperty("--on", onAccent);
    panel.style.setProperty("--accent", accent);
    panel.style.setProperty("--on", onAccent);
    panel.style.setProperty("--w", `${Number(config.width) || 380}px`);
    panel.style.setProperty("--h", `${Number(config.height) || 560}px`);
    panel.style.setProperty("--bg", dark ? "#161616" : "#ffffff");
    panel.style.setProperty("--ink", dark ? "#f6f3ee" : "#161616");
    panel.style.setProperty("--bubble", dark ? "#242424" : "#f4f1ea");
    panel.style.setProperty("--line", dark ? "#2c2c2c" : "#ece7df");
    panel.style.setProperty("--muted", dark ? "#b7b1a8" : "#6d675f");
    launch.style.background = accent;
    launch.style.color = onAccent;
    launch.classList.toggle("left", config.position === "left");
    panel.classList.toggle("left", config.position === "left");
    launch.innerHTML = icons[config.icon] || icons.chat;
    title.textContent = config.name || "Chat";
    if (config.welcome) {
      welcome.hidden = false;
      welcome.textContent = config.welcome;
    }
    avatar.textContent = (config.name || "C").slice(0, 1).toUpperCase();
    if (config.logoUrl && /^https:\/\//.test(config.logoUrl)) {
      const img = document.createElement("img");
      img.alt = "";
      img.src = config.logoUrl;
      img.addEventListener("error", () => img.remove());
      avatar.textContent = "";
      avatar.append(img);
    }
  }

  function readableInk(hex) {
    const value = parseInt(hex.slice(1), 16);
    const r = (value >> 16) & 255;
    const g = (value >> 8) & 255;
    const b = value & 255;
    const luminance = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
    return luminance > 0.62 ? "#161616" : "#ffffff";
  }

  function add(role, text, citations, messageId, products) {
    const wrap = document.createElement("div");
    const msg = document.createElement("p");
    msg.className = `msg ${role}`;
    msg.textContent = text;
    wrap.append(msg);
    if (citations && citations.length) {
      const src = document.createElement("div");
      src.className = "src";
      citations.forEach((item) => {
        const line = document.createElement("div");
        if (item.url) {
          const link = document.createElement("a");
          link.href = item.url;
          link.target = "_blank";
          link.rel = "noreferrer";
          link.textContent = item.title || item.url;
          line.append(link);
        } else line.textContent = item.title || "Source";
        src.append(line);
      });
      wrap.append(src);
    }
    if (products && products.length) {
      const cards = document.createElement("div");
      cards.className = "src";
      products.forEach((product) => {
        const card = document.createElement("div");
        card.style.cssText = "margin-top:8px;padding:10px;border:1px solid var(--line,#ddd);border-radius:10px";
        if (product.imageUrl && /^https?:\/\//.test(product.imageUrl)) { const image = document.createElement("img"); image.src = product.imageUrl; image.alt = product.name || "Product"; image.loading = "lazy"; image.referrerPolicy = "no-referrer"; image.style.cssText = "display:block;width:100%;max-height:150px;object-fit:contain;margin-bottom:8px;border-radius:6px"; card.append(image); }
        const title = document.createElement("strong"); title.textContent = product.name || "Product"; card.append(title);
        if (product.price) { const price = document.createElement("div"); price.textContent = `${product.price}${product.currency ? ` ${product.currency}` : ""}`; card.append(price); }
        if (product.availability) { const status = document.createElement("div"); status.textContent = product.availability; card.append(status); }
        if (product.productUrl && /^https?:\/\//.test(product.productUrl)) { const link = document.createElement("a"); link.href = product.productUrl; link.target = "_blank"; link.rel = "noreferrer"; link.textContent = "View product"; link.style.display = "inline-block"; link.style.marginTop = "6px"; card.append(link); }
        cards.append(card);
      });
      wrap.append(cards);
    }
    if (messageId) {
      const rate = document.createElement("div");
      rate.className = "rate";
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
          button.disabled = true;
        });
        rate.append(button);
      });
      wrap.append(rate);
    }
    log.append(wrap);
    log.scrollTop = log.scrollHeight;
    return wrap;
  }

  function typing(on) {
    const existing = log.querySelector(".typing");
    if (!on) {
      existing?.remove();
      return;
    }
    if (existing) return;
    const node = document.createElement("div");
    node.className = "typing";
    node.innerHTML = "<i></i><i></i><i></i>";
    log.append(node);
    log.scrollTop = log.scrollHeight;
  }

  fetch(`${origin}/api/public/config?bot=${encodeURIComponent(botId)}`)
    .then((res) => res.json())
    .then((body) => {
      if (body.error) throw new Error(body.error);
      paint(body);
      add("assistant", body.greeting || "Ask a question.");
      if (body.status === "paused") add("assistant", "This bot is paused.");
    })
    .catch((error) => add("assistant", error instanceof Error && error.message ? error.message : "The assistant could not be loaded."));

  launch.addEventListener("click", () => {
    panel.classList.add("open");
    panel.classList.remove("min");
    input.focus();
  });
  panel.querySelector("[data-close]")?.addEventListener("click", () => panel.classList.remove("open", "min"));
  panel.querySelector("[data-min]")?.addEventListener("click", () => panel.classList.toggle("min"));

  async function sendMessage(message) {
    if (!message || busy) return;
    lastMessage = message;
    add("user", message);
    busy = true;
    typing(true);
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
      typing(false);
      add("assistant", body.answer || "I could not find the answer in the knowledge base.", body.citations || [], body.messageId, body.products || []);
      if (body.unanswered) offerLead(message);
    } catch (error) {
      typing(false);
      const wrap = add("assistant", error instanceof Error ? error.message : "Could not send that message.");
      const retry = document.createElement("button");
      retry.type = "button";
      retry.className = "retry";
      retry.textContent = "Retry";
      retry.addEventListener("click", () => {
        wrap.remove();
        sendMessage(lastMessage);
      });
      wrap.append(retry);
    } finally {
      busy = false;
    }
  }

  function offerLead(question) {
    if (log.querySelector(".lead")) return;
    const box = document.createElement("form");
    box.className = "lead";
    const field = document.createElement("input");
    field.type = "email";
    field.required = true;
    field.maxLength = 160;
    field.placeholder = "Email for a follow-up";
    field.setAttribute("aria-label", "Email");
    const button = document.createElement("button");
    button.type = "submit";
    button.textContent = "Send";
    box.append(field, button);
    box.addEventListener("submit", (event) => {
      event.preventDefault();
      const email = field.value.trim();
      if (!email) return;
      button.disabled = true;
      fetch(`${origin}/api/public/lead`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          publicBotId: botId,
          email,
          note: question.slice(0, 500),
          conversationId,
        }),
      })
        .then(async (res) => {
          const payload = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(payload.error || "Could not save");
          box.replaceWith(Object.assign(document.createElement("p"), { className: "src", textContent: "Saved. The team can see this email." }));
        })
        .catch((error) => {
          button.disabled = false;
          add("assistant", error instanceof Error ? error.message : "Could not save that email.");
        });
    });
    log.append(box);
    log.scrollTop = log.scrollHeight;
  }

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const message = input.value.trim();
    input.value = "";
    sendMessage(message);
  });
})();
