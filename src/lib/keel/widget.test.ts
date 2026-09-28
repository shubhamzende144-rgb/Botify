import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { embedSnippet, hostAllowed, sanitizeWidget } from "./widget.ts";

test("embed snippet uses only the public bot id", () => {
  const snippet = embedSnippet("https://botify.example", "bot_abc123");
  assert.match(snippet, /data-bot-id="bot_abc123"/);
  assert.match(snippet, /src="https:\/\/botify\.example\/widget\.js"/);
  assert.doesNotMatch(snippet, /secret|service_role|api[_-]?key/i);
});

test("widget file is isolated and does not embed secrets", () => {
  const source = readFileSync(new URL("../../../public/widget.js", import.meta.url), "utf8");
  assert.match(source, /attachShadow/);
  assert.match(source, /data-bot-id|dataset\.botId/);
  assert.match(source, /widget-frame\.html/);
  assert.match(source, /postMessage/);
  assert.match(source, /event\.source === frame\.contentWindow/);
  assert.match(source, /event\.origin === widgetOrigin/);
  assert.match(source, /display.*block.*important/);
  assert.doesNotMatch(source, /service_role|SUPABASE_SERVICE|DATABASE_URL/);
});

test("iframe UI uses the parent bridge for public API calls", () => {
  const source = readFileSync(new URL("../../../public/widget-frame.html", import.meta.url), "utf8");
  assert.match(source, /keel:request/);
  assert.match(source, /keel:response/);
  assert.match(source, /location\.origin/);
  assert.match(source, /targetOrigin/);
  assert.match(source, /parentOrigin \|\| "\*"/);
  assert.match(source, /publicBotId/);
});

test("domains block other websites unless the owner allows every origin", () => {
  const locked = { allowAll: false, domains: ["shop.example"], appHost: "botify.example" };
  assert.equal(hostAllowed({ ...locked, originHost: "shop.example" }), true);
  assert.equal(hostAllowed({ ...locked, originHost: "Shop.Example" }), true);
  assert.equal(hostAllowed({ ...locked, originHost: "evil.example" }), false);
  assert.equal(hostAllowed({ ...locked, originHost: "notshop.example" }), false);
  assert.equal(hostAllowed({ ...locked, originHost: "shop.example:8443" }), true);
  assert.equal(hostAllowed({ ...locked, originHost: "botify.example" }), true);
  assert.equal(hostAllowed({ ...locked, originHost: null }), false);
  assert.equal(hostAllowed({ ...locked, allowAll: true, originHost: "evil.example" }), true);
  assert.equal(hostAllowed({ ...locked, allowAll: true, originHost: null }), true);
});

test("widget settings fall back to a safe look", () => {
  const look = sanitizeWidget({
    welcome: "  Hello there  ",
    logoUrl: "http://insecure.example/logo.png",
    position: "left",
    theme: "dark",
    icon: "help",
    width: 999,
    height: 10,
  });
  assert.equal(look.welcome, "Hello there");
  assert.equal(look.logoUrl, "");
  assert.equal(look.position, "left");
  assert.equal(look.theme, "dark");
  assert.equal(look.icon, "help");
  assert.equal(look.width, 440);
  assert.equal(look.height, 420);
});

test("assertPublicId accepts public IDs and internal bot IDs", async () => {
  const { assertPublicId } = await import("./ids.ts");
  assert.equal(assertPublicId("2pvgn5jemz62"), "2pvgn5jemz62");
  assert.equal(assertPublicId("bot_2pvgn5jemz62"), "bot_2pvgn5jemz62");
  assert.throws(() => assertPublicId("short"), /Invalid bot id/);
  assert.throws(() => assertPublicId("invalid!id!format"), /Invalid bot id/);
});

test("public config bot parameter validation enforces public IDs and internal bot IDs", async () => {
  const { assertPublicId } = await import("./ids.ts");

  // Valid 12-char public bot ID (e.g., storefront widget)
  assert.equal(assertPublicId("2pvgn5jemz62"), "2pvgn5jemz62");

  // Valid internal bot ID (e.g., bot_0123456789abcdef)
  assert.equal(assertPublicId("bot_0123456789abcdef"), "bot_0123456789abcdef");

  // Missing / empty bot ID throws
  assert.throws(() => assertPublicId(""), /Invalid bot id/);

  // Short or malformed bot ID throws
  assert.throws(() => assertPublicId("bad"), /Invalid bot id/);
  assert.throws(() => assertPublicId("invalid!id!format"), /Invalid bot id/);
});
