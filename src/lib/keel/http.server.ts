import { captureLead, publicBotConfig, recordFeedback, widgetChat } from "./chat.server.ts";
import { AppError } from "./errors.ts";
import { assertPublicId } from "./ids.ts";
import { answerGenerationConfigured } from "./llm.server.ts";

const VISITOR = /^[a-zA-Z0-9_-]{8,64}$/;

function allowOrigin(request: Request, origin: string | null, permitted: boolean): Headers {
  const headers = new Headers({
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
  });
  if (permitted && origin) {
    headers.set("access-control-allow-origin", origin);
    headers.set("vary", "origin");
    headers.set("access-control-allow-methods", "GET, POST, OPTIONS");
    headers.set("access-control-allow-headers", "content-type");
    headers.set("access-control-max-age", "600");
  }
  if (!origin) headers.set("access-control-allow-origin", new URL(request.url).origin);
  return headers;
}

function json(request: Request, body: unknown, status: number, origin: string | null, permitted = true) {
  return new Response(JSON.stringify(body), {
    status,
    headers: allowOrigin(request, origin, permitted),
  });
}

function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || "unknown";
}

export function publicOptions(request: Request): Response {
  const origin = request.headers.get("origin");
  return new Response(null, { status: 204, headers: allowOrigin(request, origin, true) });
}

export async function publicConfig(request: Request): Promise<Response> {
  const origin = request.headers.get("origin");
  const url = new URL(request.url);
  try {
    const publicBotId = assertPublicId(url.searchParams.get("bot") ?? "");
    const config = await publicBotConfig(publicBotId, origin, url.host);
    if (!config) return json(request, { error: "Bot not found" }, 404, origin);
    return json(request, config, 200, origin);
  } catch (error) {
    const status = error instanceof AppError ? error.status : 400;
    const message = error instanceof Error ? error.message : "Invalid bot";
    return json(request, { error: message }, status, origin);
  }
}

export async function publicChat(request: Request): Promise<Response> {
  const origin = request.headers.get("origin");
  let body: {
    publicBotId?: string;
    message?: string;
    conversationId?: string | null;
    visitorId?: string;
  };
  try {
    const text = await request.text();
    if (text.length > 8000) return json(request, { error: "Message is too large" }, 413, origin);
    body = JSON.parse(text) as typeof body;
  } catch {
    return json(request, { error: "Invalid JSON" }, 400, origin);
  }
  try {
    const publicBotId = assertPublicId(body.publicBotId ?? "");
    const visitorId = body.visitorId ?? "";
    if (!VISITOR.test(visitorId)) return json(request, { error: "Invalid session" }, 400, origin);
    const appHost = new URL(request.url).host;
    const result = await widgetChat({
      publicBotId,
      question: body.message ?? "",
      visitorId,
      conversationId: body.conversationId ?? null,
      origin,
      appHost,
      ip: clientIp(request),
    });
    return json(request, result, 200, origin);
  } catch (error) {
    if (error instanceof AppError) return json(request, { error: error.message }, error.status, origin);
    const msg = error instanceof Error ? error.message : String(error);
    console.error("[keel] public chat", error);
    return json(request, { error: "Something went wrong", _debug: msg }, 500, origin);
  }
}

export async function publicLead(request: Request): Promise<Response> {
  const origin = request.headers.get("origin");
  try {
    const text = await request.text();
    if (text.length > 4000) return json(request, { error: "Request is too large" }, 413, origin);
    const body = JSON.parse(text) as {
      publicBotId?: string;
      email?: string;
      note?: string;
      conversationId?: string | null;
    };
    const publicBotId = assertPublicId(body.publicBotId ?? "");
    const saved = await captureLead({
      publicBotId,
      email: body.email ?? "",
      note: body.note ?? "",
      conversationId: body.conversationId ?? null,
      origin,
      appHost: new URL(request.url).host,
      ip: clientIp(request),
    });
    return json(request, { id: saved.id }, 201, origin);
  } catch (error) {
    if (error instanceof SyntaxError) return json(request, { error: "Invalid JSON" }, 400, origin);
    if (error instanceof AppError) return json(request, { error: error.message }, error.status, origin);
    console.error("[keel] public lead", error);
    return json(request, { error: "Something went wrong" }, 500, origin);
  }
}

export async function publicFeedback(request: Request): Promise<Response> {
  const origin = request.headers.get("origin");
  try {
    const body = (await request.json()) as {
      publicBotId?: string;
      messageId?: string;
      rating?: string;
    };
    const publicBotId = assertPublicId(body.publicBotId ?? "");
    const messageId = body.messageId ?? "";
    if (!/^[a-z][a-z0-9_]{4,80}$/.test(messageId)) {
      return json(request, { error: "Invalid message" }, 400, origin);
    }
    if (body.rating !== "up" && body.rating !== "down") {
      return json(request, { error: "Invalid rating" }, 400, origin);
    }
    await recordFeedback({ publicBotId, messageId, rating: body.rating });
    return json(request, { ok: true }, 200, origin);
  } catch (error) {
    if (error instanceof AppError) return json(request, { error: error.message }, error.status, origin);
    return json(request, { error: "Something went wrong" }, 500, origin);
  }
}

export async function health(): Promise<Response> {
  try {
    const { getSql } = await import("@/lib/db");
    const sql = await getSql();
    const started = Date.now();
    await sql`select 1 as ok`;
    return Response.json({
      ok: true,
      database: "up",
      latencyMs: Date.now() - started,
      aiConfigured: answerGenerationConfigured(),
      retrieval: (process.env.VECTOR_STORE || "bm25").trim().toLowerCase() === "chroma" ? "chroma" : "bm25",
    });
  } catch (error) {
    console.error("[keel] health", error);
    return Response.json({ ok: false, database: "down" }, { status: 503 });
  }
}
