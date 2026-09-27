import assert from "node:assert/strict";
import test from "node:test";
import { assistantText, generateAnswer, llamaEndpoint, llmProvider } from "./llm.server.ts";

const ENV = ["LLM_PROVIDER", "LLAMA_API_KEY", "LLAMA_API_BASE", "LLM_MODEL", "XAI_API_KEY", "GROK_MODEL", "OPENAI_COMPATIBLE_API_KEY", "OPENAI_COMPATIBLE_API_BASE", "OPENAI_COMPATIBLE_MODEL"] as const;

function snapshot() {
  return Object.fromEntries(ENV.map((key) => [key, process.env[key]]));
}

function restore(saved: Record<string, string | undefined>) {
  for (const key of ENV) {
    const value = saved[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
}

test("default provider is grok", () => {
  const saved = snapshot();
  delete process.env.LLM_PROVIDER;
  try {
    assert.equal(llmProvider(), "grok");
  } finally {
    restore(saved);
  }
});

test("llama is selected only by LLM_PROVIDER=llama", () => {
  const saved = snapshot();
  try {
    process.env.LLM_PROVIDER = "llama";
    assert.equal(llmProvider(), "llama");
    process.env.LLM_PROVIDER = "Llama";
    assert.equal(llmProvider(), "llama");
    process.env.LLM_PROVIDER = "grok";
    assert.equal(llmProvider(), "grok");
    process.env.LLM_PROVIDER = "openai";
    assert.equal(llmProvider(), "openai");
  } finally {
    restore(saved);
  }
});

test("llama endpoint comes from LLAMA_API_BASE", () => {
  const saved = snapshot();
  try {
    delete process.env.LLAMA_API_BASE;
    assert.equal(llamaEndpoint(), "https://api.llama.com/v1/chat/completions");
    process.env.LLAMA_API_BASE = "https://example.test/v1/";
    assert.equal(llamaEndpoint(), "https://example.test/v1/chat/completions");
  } finally {
    restore(saved);
  }
});

test("assistant text reads the Llama and OpenAI shapes", () => {
  assert.equal(
    assistantText({ completion_message: { content: { text: "Thirty days." } } }),
    "Thirty days.",
  );
  assert.equal(assistantText({ choices: [{ message: { content: "fallback" } }] }), "fallback");
  assert.equal(assistantText({}), "");
});

test("llama reports a missing key or model without calling the network", async () => {
  const saved = snapshot();
  const original = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = (() => {
    calls += 1;
    throw new Error("network");
  }) as typeof fetch;
  try {
    process.env.LLM_PROVIDER = "llama";
    process.env.LLM_MODEL = "Llama-3.3-8B-Instruct";
    delete process.env.LLAMA_API_KEY;
    const missingKey = await generateAnswer("sys", "user");
    assert.equal(missingKey.ok, false);
    if (!missingKey.ok) assert.equal(missingKey.missingKey, true);

    process.env.LLAMA_API_KEY = "test-key";
    delete process.env.LLM_MODEL;
    const missingModel = await generateAnswer("sys", "user");
    assert.equal(missingModel.ok, false);
    if (!missingModel.ok) assert.equal(missingModel.missingKey, true);
    assert.equal(calls, 0);
  } finally {
    globalThis.fetch = original;
    restore(saved);
  }
});

test("llama request uses the configured endpoint and does not echo the key", async () => {
  const saved = snapshot();
  const original = globalThis.fetch;
  let url = "";
  let auth = "";
  let body = "";
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    url = String(input);
    auth = String(new Headers(init?.headers).get("authorization"));
    body = String(init?.body);
    assert.equal(init?.redirect, "error");
    assert.ok(init?.signal);
    return new Response(
      JSON.stringify({ completion_message: { content: { text: "The return window is 30 days." } } }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  }) as typeof fetch;
  try {
    process.env.LLM_PROVIDER = "llama";
    process.env.LLAMA_API_BASE = "https://example.test/v1";
    process.env.LLM_MODEL = "Llama-3.3-8B-Instruct";
    process.env.LLAMA_API_KEY = "test-key-not-real";
    const result = await generateAnswer("Answer only from context.", "What is the return window?");
    assert.equal(result.ok, true);
    if (result.ok) {
      assert.equal(result.text, "The return window is 30 days.");
      assert.doesNotMatch(result.text, /test-key-not-real/);
    }
    assert.equal(url, "https://example.test/v1/chat/completions");
    assert.equal(auth, "Bearer test-key-not-real");
    const parsed = JSON.parse(body) as { model: string; messages: { role: string; content: string }[] };
    assert.equal(parsed.model, "Llama-3.3-8B-Instruct");
    assert.deepEqual(
      parsed.messages.map((message) => message.role),
      ["system", "user"],
    );
  } finally {
    globalThis.fetch = original;
    restore(saved);
  }
});

test("llama rate limits, API errors, and timeouts do not throw", async () => {
  const saved = snapshot();
  const original = globalThis.fetch;
  process.env.LLM_PROVIDER = "llama";
  process.env.LLAMA_API_KEY = "test-key";
  process.env.LLM_MODEL = "Llama-3.3-8B-Instruct";
  delete process.env.LLAMA_API_BASE;
  try {
    globalThis.fetch = (async () => new Response("slow down", { status: 429 })) as typeof fetch;
    const limited = await generateAnswer("sys", "user");
    assert.deepEqual(limited, { ok: false, missingKey: false });

    globalThis.fetch = (async () => new Response("nope", { status: 500 })) as typeof fetch;
    const failed = await generateAnswer("sys", "user");
    assert.deepEqual(failed, { ok: false, missingKey: false });

    globalThis.fetch = (async () => new Response("unauthorized", { status: 401 })) as typeof fetch;
    const rejected = await generateAnswer("sys", "user");
    assert.deepEqual(rejected, { ok: false, missingKey: true });

    globalThis.fetch = (async () => {
      const error = new Error("timed out");
      error.name = "TimeoutError";
      throw error;
    }) as typeof fetch;
    const timedOut = await generateAnswer("sys", "user");
    assert.deepEqual(timedOut, { ok: false, missingKey: false });
  } finally {
    globalThis.fetch = original;
    restore(saved);
  }
});

test("grok stays the caller when Llama is not selected", async () => {
  const saved = snapshot();
  const original = globalThis.fetch;
  let url = "";
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    url = String(input);
    return new Response(JSON.stringify({ choices: [{ message: { content: "From Grok." } }] }), {
      status: 200,
    });
  }) as typeof fetch;
  try {
    delete process.env.LLM_PROVIDER;
    process.env.XAI_API_KEY = "xai-test";
    process.env.LLAMA_API_KEY = "should-not-be-used";
    const result = await generateAnswer("sys", "user");
    assert.equal(result.ok, true);
    if (result.ok) assert.equal(result.text, "From Grok.");
    assert.equal(url, "https://api.x.ai/v1/chat/completions");
  } finally {
    globalThis.fetch = original;
    restore(saved);
  }
});
