import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";

export const Route = createFileRoute("/shopify")({ component: ShopifyEmbeddedPage });

type StoreData = {
  shop: string;
  status: string;
  organizationId: string;
  botId: string;
  publicBotId: string | null;
  botName: string;
  botStatus: string;
  catalogCount: number;
  error?: string;
};

function ShopifyEmbeddedPage() {
  const [data, setData] = useState<StoreData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function loadEmbeddedData() {
      try {
        let token = "";
        if (typeof window !== "undefined" && (window as unknown as { shopify?: { idToken?: () => Promise<string> } }).shopify?.idToken) {
          token = await (window as unknown as { shopify: { idToken: () => Promise<string> } }).shopify.idToken();
        }

        const headers: Record<string, string> = { accept: "application/json" };
        if (token) headers.authorization = `Bearer ${token}`;

        const res = await fetch("/api/shopify/data", { headers });
        const body = (await res.json()) as StoreData & { error?: string };

        if (!active) return;
        if (!res.ok || body.error) {
          setError(body.error ?? "Failed to load store integration data");
        } else {
          setData(body);
        }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : "Could not connect to Botify API");
      } finally {
        if (active) setLoading(false);
      }
    }

    loadEmbeddedData();
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <main className="min-h-screen bg-slate-950 p-6 text-slate-100">
        <div className="mx-auto max-w-4xl space-y-4">
          <div className="h-8 w-48 animate-pulse rounded bg-slate-800" />
          <div className="h-48 animate-pulse rounded-xl bg-slate-900" />
        </div>
      </main>
    );
  }

  if (error || !data) {
    return (
      <main className="min-h-screen bg-slate-950 p-6 text-slate-100">
        <div className="mx-auto max-w-xl rounded-xl border border-red-800/50 bg-red-950/30 p-6 text-center">
          <h1 className="text-xl font-semibold text-red-300">Shopify Integration Alert</h1>
          <p className="mt-2 text-sm text-slate-300">{error ?? "Your store is not yet linked to a Botify workspace."}</p>
          <a
            href="/login"
            target="_top"
            className="mt-4 inline-block rounded-md bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-500"
          >
            Open Botify Dashboard & Link Store
          </a>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-950 p-6 text-slate-100">
      <div className="mx-auto max-w-4xl space-y-6">
        <header className="flex items-center justify-between border-b border-slate-800 pb-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-white">Botify AI Assistant</h1>
            <p className="text-xs text-slate-400">Shopify Store: {data.shop}</p>
          </div>
          <span className="rounded-full bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-400 border border-emerald-500/20">
            {data.status === "active" ? "Connected & Active" : data.status}
          </span>
        </header>

        <section className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-5">
            <h2 className="text-sm font-medium text-slate-400">Assigned Chatbot</h2>
            <p className="mt-1 text-lg font-semibold text-slate-100">{data.botName}</p>
            <p className="mt-1 text-xs text-slate-500">Public Bot ID: {data.publicBotId ?? "N/A"}</p>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-5">
            <h2 className="text-sm font-medium text-slate-400">Synced Product Catalog</h2>
            <p className="mt-1 text-lg font-semibold text-slate-100">{data.catalogCount} Products</p>
            <p className="mt-1 text-xs text-slate-500">Auto-synced via Shopify Admin API</p>
          </div>
        </section>

        <section className="rounded-xl border border-slate-800 bg-slate-900/50 p-6">
          <h2 className="text-base font-medium text-slate-200">Widget Embed Code for Your Theme</h2>
          <p className="mt-1 text-xs text-slate-400">
            Paste this snippet into your Shopify Theme (<code className="rounded bg-slate-800 px-1 py-0.5">layout/theme.liquid</code>) right before {"</body>"}:
          </p>
          <pre className="mt-3 overflow-x-auto rounded-lg bg-slate-950 p-3 font-mono text-xs text-emerald-400 border border-slate-800">
            {`<script src="${typeof window !== "undefined" ? window.location.origin : ""}/widget.js" data-bot-id="${data.publicBotId ?? ""}" async></script>`}
          </pre>
        </section>

        <footer className="pt-2 text-center text-xs text-slate-500">
          Managed via Botify SaaS • Connected to {data.shop}
        </footer>
      </div>
    </main>
  );
}
