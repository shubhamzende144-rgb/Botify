(() => {
  const script = document.currentScript;
  if (!(script instanceof HTMLScriptElement)) return;

  const botId = script.dataset.botId;
  if (!botId) return;

  const widgetOrigin = new URL(script.src, window.location.href).origin;
  const frameUrl = `${widgetOrigin}/widget-frame.html?bot=${encodeURIComponent(botId)}`;
  const accent = /^#[0-9a-fA-F]{6}$/.test(script.dataset.color || "") ? script.dataset.color : "#111111";
  const host = document.createElement("div");
  host.setAttribute("data-keel-widget", botId);
  host.style.setProperty("display", "block", "important");
  const shadow = host.attachShadow({ mode: "open" });
  const style = document.createElement("style");
  style.textContent = `
    :host { all: initial; display: block !important; }
    .launch { position: fixed; right: 20px; bottom: 20px; z-index: 2147483000; width: 60px; height: 60px; border: 0; border-radius: 999px; background: ${accent}; color: #fff; cursor: pointer; box-shadow: 0 10px 30px rgba(0,0,0,.22); font: 650 14px system-ui,sans-serif; }
    .panel { position: fixed; right: 20px; bottom: 92px; z-index: 2147483000; display: none; width: min(380px, calc(100vw - 24px)); height: min(560px, calc(100dvh - 112px)); border: 0; border-radius: 22px; background: transparent; box-shadow: 0 18px 60px rgba(0,0,0,.22); }
    .panel.open { display: block; }
    iframe { display: block; width: 100%; height: 100%; border: 0; border-radius: inherit; background: transparent; }
    @media (max-width: 640px) { .panel.open { inset: 0; width: 100vw; height: 100dvh; } .launch { right: 14px; bottom: 14px; } }
  `;
  shadow.append(style);

  const launch = document.createElement("button");
  launch.className = "launch";
  launch.type = "button";
  launch.setAttribute("aria-label", "Open chat");
  launch.textContent = "Chat";

  const panel = document.createElement("div");
  panel.className = "panel";
  const frame = document.createElement("iframe");
  frame.title = "Chat assistant";
  frame.src = frameUrl;
  panel.append(frame);
  shadow.append(launch, panel);

  let visitor = localStorage.getItem(`keel-visitor-${botId}`);
  if (!visitor || visitor.length < 8) {
    visitor = `v${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`.replace(/[^a-z0-9]/g, "").slice(0, 24);
    localStorage.setItem(`keel-visitor-${botId}`, visitor);
  }

  const trustedMessage = (event) => event.source === frame.contentWindow && event.origin === widgetOrigin;
  const send = (message) => frame.contentWindow?.postMessage(message, widgetOrigin);

  launch.addEventListener("click", () => {
    const open = !panel.classList.contains("open");
    panel.classList.toggle("open", open);
    if (open) send({ type: "keel:open" });
  });

  window.addEventListener("message", async (event) => {
    if (!trustedMessage(event) || !event.data || event.data.type !== "keel:request") return;
    const request = event.data;
    if (request.action === "close") {
      panel.classList.remove("open");
      return;
    }
    if (request.action !== "config" && request.action !== "chat") return;
    try {
      const response = await fetch(
        request.action === "config"
          ? `${widgetOrigin}/api/public/config?bot=${encodeURIComponent(botId)}`
          : `${widgetOrigin}/api/public/chat`,
        request.action === "config"
          ? { headers: { accept: "application/json" } }
          : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...request.payload, publicBotId: botId, visitorId: visitor }) },
      );
      const body = await response.json();
      send({ type: "keel:response", requestId: request.requestId, ok: response.ok, body });
    } catch {
      send({ type: "keel:response", requestId: request.requestId, ok: false, body: { error: "The assistant could not be reached." } });
    }
  });

  document.body.append(host);
})();
