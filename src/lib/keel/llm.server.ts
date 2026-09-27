const LLAMA_BASE = "https://api.llama.com/v1";
const TIMEOUT_MS = 20_000;

export type GenerateResult = { ok: true; text: string } | { ok: false; missingKey: boolean };

export function llmProvider(): "grok" | "llama" | "openai" {
  const provider = (process.env.LLM_PROVIDER || "grok").trim().toLowerCase();
  if (provider === "llama") return "llama";
  if (provider === "openai") return "openai";
  return "grok";
}

export function llamaEndpoint(): string {
  const base = (process.env.LLAMA_API_BASE || LLAMA_BASE).trim().replace(/\/$/, "");
  return `${base}/chat/completions`;
}

export function answerGenerationConfigured(): boolean {
  if (llmProvider() === "llama") {
    return Boolean(process.env.LLAMA_API_KEY?.trim() && process.env.LLM_MODEL?.trim());
  }
  if (llmProvider() === "openai") {
    return Boolean(
      process.env.OPENAI_COMPATIBLE_API_KEY?.trim() &&
        process.env.OPENAI_COMPATIBLE_API_BASE?.trim() &&
        process.env.OPENAI_COMPATIBLE_MODEL?.trim(),
    );
  }
  return Boolean(process.env.XAI_API_KEY?.trim());
}

export function assistantText(payload: unknown): string {
  if (!payload || typeof payload !== "object") return "";
  const body = payload as Record<string, unknown>;
  const message = body.completion_message;
  if (message && typeof message === "object") {
    const content = (message as { content?: unknown }).content;
    if (typeof content === "string") return content.trim();
    if (content && typeof content === "object" && typeof (content as { text?: unknown }).text === "string") {
      return (content as { text: string }).text.trim();
    }
  }
  const choices = body.choices;
  if (Array.isArray(choices) && choices[0] && typeof choices[0] === "object") {
    const content = (choices[0] as { message?: { content?: unknown } }).message?.content;
    if (typeof content === "string") return content.trim();
  }
  return "";
}

export async function generateAnswer(system: string, user: string): Promise<GenerateResult> {
  if (llmProvider() === "llama") return llamaAnswer(system, user);
  if (llmProvider() === "openai") return openAiCompatibleAnswer(system, user);
  return grokAnswer(system, user);
}

async function openAiCompatibleAnswer(system: string, user: string): Promise<GenerateResult> {
  const apiKey = process.env.OPENAI_COMPATIBLE_API_KEY?.trim();
  const base = process.env.OPENAI_COMPATIBLE_API_BASE?.trim().replace(/\/$/, "");
  const model = process.env.OPENAI_COMPATIBLE_MODEL?.trim();
  if (!apiKey || !base || !model) return { ok: false, missingKey: true };
  return complete({
    provider: "openai-compatible",
    url: `${base}/chat/completions`,
    apiKey,
    body: { model, temperature: 0.2, max_tokens: 450, messages: [{ role: "system", content: system }, { role: "user", content: user }] },
  });
}

async function grokAnswer(system: string, user: string): Promise<GenerateResult> {
  const apiKey = process.env.XAI_API_KEY?.trim();
  if (!apiKey) return { ok: false, missingKey: true };
  return complete({
    provider: "grok",
    url: "https://api.x.ai/v1/chat/completions",
    apiKey,
    body: {
      model: process.env.GROK_MODEL?.trim() || "grok-4.5",
      temperature: 0.2,
      max_tokens: 450,
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
    },
  });
}

async function llamaAnswer(system: string, user: string): Promise<GenerateResult> {
  const apiKey = process.env.LLAMA_API_KEY?.trim();
  const model = process.env.LLM_MODEL?.trim();
  if (!apiKey || !model) return { ok: false, missingKey: true };
  return complete({
    provider: "llama",
    url: llamaEndpoint(),
    apiKey,
    body: {
      model,
      temperature: 0.2,
      max_completion_tokens: 600,
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
    },
  });
}

async function complete(input: {
  provider: string;
  url: string;
  apiKey: string;
  body: unknown;
}): Promise<GenerateResult> {
  try {
    const res = await fetch(input.url, {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${input.apiKey}`,
      },
      body: JSON.stringify(input.body),
    });
    if (res.status === 401 || res.status === 403) {
      console.error(`[keel] ${input.provider} rejected the API key`, res.status);
      return { ok: false, missingKey: true };
    }
    if (res.status === 429) {
      console.error(`[keel] ${input.provider} rate limited`);
      return { ok: false, missingKey: false };
    }
    if (!res.ok) {
      console.error(`[keel] ${input.provider} request failed`, res.status);
      return { ok: false, missingKey: false };
    }
    const text = assistantText(await res.json()).slice(0, 4000);
    if (!text) return { ok: false, missingKey: false };
    return { ok: true, text };
  } catch (error) {
    const name = error instanceof Error ? error.name : "Error";
    console.error(`[keel] ${input.provider} request error`, name);
    return { ok: false, missingKey: false };
  }
}
