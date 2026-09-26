export async function generateAnswer(
  system: string,
  user: string,
): Promise<{ ok: true; text: string } | { ok: false; missingKey: boolean }> {
  const apiKey = process.env.XAI_API_KEY;
  if (!apiKey) return { ok: false, missingKey: true };
  try {
    const res = await fetch("https://api.x.ai/v1/chat/completions", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: "grok-4.5",
        temperature: 0.2,
        max_tokens: 450,
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
      }),
    });
    if (!res.ok) {
      console.error("[keel] model request failed", res.status);
      return { ok: false, missingKey: false };
    }
    const body = (await res.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const text = body.choices?.[0]?.message?.content?.trim() ?? "";
    if (!text) return { ok: false, missingKey: false };
    return { ok: true, text: text.slice(0, 4000) };
  } catch (error) {
    console.error("[keel] model request error", error);
    return { ok: false, missingKey: false };
  }
}
