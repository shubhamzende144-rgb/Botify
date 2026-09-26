import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { toast } from "sonner";
import {
  checkIntegration,
  dropIntegration,
  fetchBot,
  fetchIntegrations,
  findOrder,
  readSchema,
  saveDomains,
  syncCatalog,
  upsertIntegration,
} from "@/lib/keel/api";
import { errText } from "@/lib/keel/format";
import type { Bot, IntegrationView } from "@/lib/keel/types";
import { Badge, statusTone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/field";

export const Route = createFileRoute("/app/bots/$botId/integrations")({ component: InstallPage });

const providers = [
  { id: "postgres", label: "PostgreSQL" },
  { id: "supabase", label: "Supabase Postgres" },
  { id: "mysql", label: "MySQL" },
  { id: "rest", label: "Custom product API" },
  { id: "shopify", label: "Shopify" },
  { id: "woocommerce", label: "WooCommerce" },
] as const;

function InstallPage() {
  const { botId } = Route.useParams();
  const [bot, setBot] = useState<Bot | null>(null);
  const [domains, setDomains] = useState("");
  const [items, setItems] = useState<IntegrationView[]>([]);
  const [provider, setProvider] = useState<(typeof providers)[number]["id"]>("postgres");
  const [name, setName] = useState("Catalog");
  const [primary, setPrimary] = useState("");
  const [secretA, setSecretA] = useState("");
  const [secretB, setSecretB] = useState("");
  const [tables, setTables] = useState<string[]>([]);
  const [picked, setPicked] = useState<string[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [orderNumber, setOrderNumber] = useState("");
  const [email, setEmail] = useState("");
  const [orderResult, setOrderResult] = useState("");

  const snippet = useMemo(() => {
    if (!bot || typeof window === "undefined") return "";
    return `<script\n  src="${window.location.origin}/widget.js"\n  data-bot-id="${bot.publicId}"\n  async>\n</script>`;
  }, [bot]);

  async function load() {
    const [nextBot, nextItems] = await Promise.all([
      fetchBot({ data: { botId } }),
      fetchIntegrations({ data: { botId } }),
    ]);
    setBot(nextBot);
    setDomains(nextBot.domains.join("\n"));
    setItems(nextItems);
  }

  useEffect(() => {
    load().catch((error: unknown) => toast.error(errText(error)));
  }, [botId]);

  async function saveConnector(event: FormEvent) {
    event.preventDefault();
    if (!bot) return;
    try {
      const config =
        provider === "shopify"
          ? { shop: primary }
          : provider === "woocommerce"
            ? { siteUrl: primary }
            : provider === "rest"
              ? { baseUrl: primary, path: secretB || "/" }
              : {};
      const secret =
        provider === "shopify"
          ? { accessToken: secretA }
          : provider === "woocommerce"
            ? { consumerKey: secretA, consumerSecret: secretB }
            : provider === "rest"
              ? { headerName: "Authorization", headerValue: secretA }
              : { connectionString: secretA };
      const saved = await upsertIntegration({
        data: { botId, id: null, provider, name, config, secret },
      });
      setActiveId(saved.id);
      setSecretA("");
      setSecretB("");
      toast.success("Connector saved. Credentials stay on the server.");
      await load();
    } catch (error) {
      toast.error(errText(error));
    }
  }

  if (!bot) return <div className="h-40 animate-pulse rounded-xl bg-muted" />;

  return (
    <div className="space-y-8">
      <section className="rounded-xl border border-border bg-card p-4">
        <h2 className="font-medium">Embed snippet</h2>
        <p className="mt-1 text-sm text-muted-foreground">Public bot id {bot.publicId}. This is not a secret.</p>
        <pre className="mt-3 overflow-x-auto rounded-lg bg-background p-3 font-mono text-xs">{snippet}</pre>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button
            type="button"
            variant="secondary"
            onClick={() => navigator.clipboard.writeText(snippet).then(() => toast.success("Copied"))}
          >
            Copy snippet
          </Button>
          <a className="inline-flex h-11 items-center px-3 text-sm text-muted-foreground" href={`/c/${bot.publicId}`} target="_blank" rel="noreferrer">
            Open hosted chat
          </a>
        </div>
        <iframe
          title="Widget preview"
          className="mt-4 h-80 w-full rounded-lg border border-border bg-background"
          sandbox="allow-scripts allow-same-origin allow-forms"
          srcDoc={`<!doctype html><html><body style="margin:0;background:#d9d9d4;font-family:sans-serif"><p style="padding:24px;color:#222">Your website</p><script src="${window.location.origin}/widget.js" data-bot-id="${bot.publicId}" async></script></body></html>`}
        />
      </section>
      <section className="space-y-3">
        <h2 className="font-medium">Allowed domains</h2>
        <p className="text-sm text-muted-foreground">
          Leave this empty and allow every origin, or list hosts such as example.com. The app itself can always preview the bot.
        </p>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={bot.allowAllOrigins}
            onChange={(event) => setBot({ ...bot, allowAllOrigins: event.target.checked })}
          />
          Allow any website
        </label>
        <textarea
          value={domains}
          onChange={(event) => setDomains(event.target.value)}
          className="min-h-24 w-full rounded-md border border-border bg-background p-3 font-mono text-xs"
          placeholder="example.com"
        />
        <Button
          type="button"
          onClick={() => {
            saveDomains({
              data: { botId, domains: domains.split(/\n/).map((line) => line.trim()).filter(Boolean) },
            })
              .then(async (saved) => {
                const { saveBot } = await import("@/lib/keel/api");
                const next = await saveBot({
                  data: {
                    botId,
                    name: saved.name,
                    language: saved.language,
                    greeting: saved.greeting,
                    instructions: saved.instructions,
                    accent: saved.accent,
                    chunkSize: saved.chunkSize,
                    chunkOverlap: saved.chunkOverlap,
                    topK: saved.topK,
                    similarityThreshold: saved.similarityThreshold,
                    allowAllOrigins: bot.allowAllOrigins,
                    status: saved.status,
                  },
                });
                setBot(next);
                toast.success("Domains saved");
              })
              .catch((error: unknown) => toast.error(errText(error)));
          }}
        >
          Save domains
        </Button>
      </section>
      <section className="space-y-4">
        <h2 className="font-medium">Connectors</h2>
        <p className="text-sm text-muted-foreground">
          Database reads are limited to tables you select. Shopify and WooCommerce can sync products. Order lookup
          requires the order number and the email on the order, and it is not stored in the knowledge base.
        </p>
        <ul className="space-y-2">
          {items.map((item) => (
            <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border px-3 py-3">
              <div>
                <p className="text-sm font-medium">{item.name}</p>
                <p className="text-xs text-muted-foreground">{item.provider}</p>
                {item.lastError ? <p className="text-xs text-warn">{item.lastError}</p> : null}
              </div>
              <div className="flex items-center gap-2">
                <Badge tone={statusTone(item.status)}>{item.status}</Badge>
                <Button type="button" size="sm" variant="secondary" onClick={() => setActiveId(item.id)}>
                  Use
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="danger"
                  onClick={() =>
                    dropIntegration({ data: { integrationId: item.id } })
                      .then(load)
                      .catch((error: unknown) => toast.error(errText(error)))
                  }
                >
                  Delete
                </Button>
              </div>
            </li>
          ))}
        </ul>
        <form className="grid gap-3 rounded-xl border border-border p-4" onSubmit={saveConnector}>
          <div className="grid gap-3 md:grid-cols-2">
            <div className="space-y-2">
              <Label>Type</Label>
              <Select value={provider} onChange={(event) => setProvider(event.target.value as typeof provider)}>
                {providers.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Name</Label>
              <Input value={name} onChange={(event) => setName(event.target.value)} />
            </div>
          </div>
          <Label>
            {provider === "shopify"
              ? "Shop domain"
              : provider === "rest" || provider === "woocommerce"
                ? "Site URL"
                : "Shown only as a label. Put the connection string in the secret field."}
          </Label>
          {(provider === "shopify" || provider === "rest" || provider === "woocommerce") && (
            <Input value={primary} onChange={(event) => setPrimary(event.target.value)} placeholder={provider === "shopify" ? "store.myshopify.com" : "https://example.com"} />
          )}
          <Label>{provider === "shopify" ? "Admin access token" : provider === "woocommerce" ? "Consumer key" : provider === "rest" ? "Authorization header value" : "Connection string"}</Label>
          <Input type="password" value={secretA} onChange={(event) => setSecretA(event.target.value)} autoComplete="off" />
          {(provider === "woocommerce" || provider === "rest") && (
            <>
              <Label>{provider === "woocommerce" ? "Consumer secret" : "Products path"}</Label>
              <Input value={secretB} onChange={(event) => setSecretB(event.target.value)} autoComplete="off" placeholder={provider === "rest" ? "/products" : ""} />
            </>
          )}
          <Button type="submit">Save connector</Button>
        </form>
        {activeId ? (
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() =>
                checkIntegration({ data: { integrationId: activeId } })
                  .then(() => toast.success("Connection succeeded"))
                  .catch((error: unknown) => toast.error(errText(error)))
              }
            >
              Test
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() =>
                readSchema({ data: { integrationId: activeId } })
                  .then((result) => {
                    setTables(result.tables.map((table) => `${table.schema}.${table.name}`));
                    toast.success("Schema loaded");
                  })
                  .catch((error: unknown) => toast.error(errText(error)))
              }
            >
              Discover tables
            </Button>
            <Button
              type="button"
              onClick={() =>
                syncCatalog({ data: { integrationId: activeId, tables: picked } })
                  .then(() => toast.success("Catalog indexed"))
                  .catch((error: unknown) => toast.error(errText(error)))
              }
            >
              Sync into knowledge
            </Button>
          </div>
        ) : null}
        {tables.length > 0 ? (
          <div className="grid gap-2">
            {tables.map((table) => (
              <label key={table} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={picked.includes(table)}
                  onChange={(event) =>
                    setPicked((current) =>
                      event.target.checked ? [...current, table] : current.filter((item) => item !== table),
                    )
                  }
                />
                {table}
              </label>
            ))}
          </div>
        ) : null}
        {activeId ? (
          <form
            className="grid gap-3 md:grid-cols-[1fr_1fr_auto]"
            onSubmit={(event) => {
              event.preventDefault();
              findOrder({ data: { integrationId: activeId, orderNumber, email } })
                .then((result) => setOrderResult(result.summary))
                .catch((error: unknown) => toast.error(errText(error)));
            }}
          >
            <Input value={orderNumber} onChange={(event) => setOrderNumber(event.target.value)} placeholder="Order number" />
            <Input value={email} onChange={(event) => setEmail(event.target.value)} placeholder="Email on the order" />
            <Button type="submit" variant="secondary">
              Look up order
            </Button>
            {orderResult ? <p className="md:col-span-3 text-sm text-muted-foreground">{orderResult}</p> : null}
          </form>
        ) : null}
      </section>
    </div>
  );
}
