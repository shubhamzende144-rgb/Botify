import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildSnippet } from "../src/utils/snippet";

describe("embed snippet", () => {
  it("uses the public bot id and no secret", () => {
    const snippet = buildSnippet("bot_abc123", "https://cdn.example/widget.js");
    expect(snippet).toContain('data-bot-id="bot_abc123"');
    expect(snippet).not.toMatch(/api[_-]?key|service_role|SUPABASE_SERVICE/i);
    const widget = readFileSync("../widget/dist/widget.js", "utf8");
    expect(widget).toContain("data-bot-id");
    expect(widget).not.toMatch(/service_role|SUPABASE_SERVICE/);
  });
});