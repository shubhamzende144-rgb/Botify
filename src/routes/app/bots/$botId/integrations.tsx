import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { toast } from "sonner";
import {
  checkIntegration,
  dropIntegration,
  fetchAnalytics,
  fetchBot,
  fetchIntegrations,
  findOrder,
  fetchCatalog,
  importCatalogCsv,
  readSchema,
  saveDomains,
  syncCatalog,
  upsertIntegration,
} from "@/lib/keel/api";
import { errText } from "@/lib/keel/format";
import { embedSnippet } from "@/lib/keel/widget";
import type { Analytics, Bot, IntegrationView, ProductCard } from "@/lib/keel/types";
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

const platforms = ["HTML", "WordPress", "Shopify", "Next.js", "React"] as const;

function InstallPage() {
  const { botId } = Route.useParams();
  const [bot, setBot] = useState<Bot | null>(null);
  const [stats, setStats] = useState<Analytics | null>(null);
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
  const [platform, setPlatform] = useState<(typeof platforms)[number]>("HTML");
  const [catalog, setCatalog] = useState<ProductCard[]>([]);

  const snippet = useMemo(() => {
    if (!bot || typeof window === "undefined") return "";
    return embedSnippet(window.location.origin, bot.publicId);
  }, [bot]);

  async function load() {
    const [nextBot, nextItems, nextStats] = await Promise.all([
      fetchBot({ data: { botId } }),
      fetchIntegrations({ data: { botId } }),
      fetchAnalytics({ data: { botId } }).catch(() => null),
    ]);
    setBot(nextBot);
    setDomains(nextBot.domains.join("\n"));
    setItems(nextItems);
    setStats(nextStats);
    setCatalog(await fetchCatalog({ data: { botId } }));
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

  const installed = (stats?.widgetSessions ?? 0) > 0;
  const guide = platformGuide(platform);

  return (
    <div className="space-y-8">
      <section className="rounded-xl border border-border bg-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-medium">Embed snippet</h2>
          <Badge tone={installed ? "ok" : "warn"}>{installed ? "Receiving website chats" : "Waiting for first chat"}</Badge>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          Public bot id {bot.publicId}. Paste this on a site you already have. It is not a secret and it does not create a new website.
        </p>
        <pre className="mt-3 overflow-x-auto rounded-lg bg-background p-3 font-mono text-xs">{snippet}</pre>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button
            type="button"
            variant="secondary"
            onClick={() => navigator.clipboard.writeText(snippet).then(() => toast.success("Copied"))}
          >
            Copy code
          </Button>
        </div>
        <p className="mt-4 text-sm text-muted-foreground">
          {installed
            ? `${stats?.widgetSessions} website conversation${stats?.widgetSessions === 1 ? "" : "s"}${stats?.lastWidgetOrigin ? ` · last from ${stats.lastWidgetOrigin}` : ""}.`
            : "No website conversation yet. The preview below uses this app, so it does not count as installed."}
          {bot.status === "paused" ? " This bot is paused, so visitors cannot send messages." : ""}
        </p>
        <iframe
          title="Widget preview"
          className="mt-4 h-[640px] w-full rounded-lg border border-border bg-[#d9d4cc]"
          sandbox="allow-scripts allow-same-origin allow-forms"
          srcDoc={`<!doctype html><html><body style="margin:0;background:#d9d4cc;font-family:sans-serif"><p style="padding:24px;color:#222">Your existing website</p><script src="${window.location.origin}/widget.js" data-bot-id="${bot.publicId}" async></script></body></html>`}
        />
      </section>

      <section className="space-y-3">
        <h2 className="font-medium">Where to paste it</h2>
        <div className="flex flex-wrap gap-2">
          {platforms.map((item) => (
            <Button key={item} type="button" size="sm" variant={item === platform ? "primary" : "secondary"} onClick={() => setPlatform(item)}>
              {item}
            </Button>
          ))}
        </div>
        <p className="text-sm text-muted-foreground">{guide}</p>
      </section>

      <section className="space-y-3">
        <h2 className="font-medium">Allowed websites</h2>
        <p className="text-sm text-muted-foreground">
          New bots accept every website so the snippet works immediately. Turn that off and list hosts such as shop.example.com when you want to lock it. You can register more than one site. This app can always preview the bot.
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
          placeholder={"shop.example.com\nwww.example.com"}
        />
        <p className="text-sm text-muted-foreground">
          {bot.allowAllOrigins
            ? "Any website can open this bot."
            : bot.domains.length
              ? `Locked to ${bot.domains.join(", ")}.`
              : "No websites registered yet. Only this app can use the bot until you add one."}
        </p>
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
                toast.success("Websites saved");
              })
              .catch((error: unknown) => toast.error(errText(error)));
          }}
        >
          Save websites
        </Button>
      </section>

      <section className="space-y-4">
        <h2 className="font-medium">Product catalog</h2>
        <p className="text-sm text-muted-foreground">Import a CSV with name plus optional id, description, category, price, currency, image URL, product URL, variants, and availability. Imported rows replace the prior CSV catalog for this bot.</p>
        <Input type="file" accept=".csv,text/csv" onChange={(event) => { const file = event.target.files?.[0]; if (!file) return; const reader = new FileReader(); reader.onload = () => importCatalogCsv({ data: { botId, csv: String(reader.result ?? "") } }).then(async (result) => { toast.success(`${result.imported} products imported`); await load(); }).catch((error: unknown) => toast.error(errText(error))); reader.readAsText(file); }} />
        {catalog.length ? <ul className="grid gap-2 md:grid-cols-2">{catalog.map((product) => <li key={product.id} className="rounded-lg border border-border p-3 text-sm"><p className="font-medium">{product.name}</p><p className="text-muted-foreground">{product.price ? `${product.price} ${product.currency}` : "Price unavailable"} · {product.availability}</p></li>)}</ul> : <p className="text-sm text-muted-foreground">No structured products yet.</p>}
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

function platformGuide(platform: (typeof platforms)[number]): string {
  if (platform === "WordPress") {
    return "Appearance, then a header and footer plugin such as WPCode, and paste the script into the footer. Do not paste it inside a post. A child theme's footer.php, just before </body>, also works.";
  }
  if (platform === "Shopify") {
    return "Online Store, Themes, Edit code, layout/theme.liquid. Paste the script immediately before </body>. It then shows on every page of that theme.";
  }
  if (platform === "Next.js") {
    return `In the root layout, import Script from next/script and render it inside body with strategy="afterInteractive". Copy the src and data-bot-id from the snippet above onto that Script tag.`;
  }
  if (platform === "React") {
    return "Open the site's index.html (Vite or Create React App) and paste the script before </body>. Do not import the widget into a React component. It mounts itself and stays clear of the page styles.";
  }
  return "Paste the script before </body> on each page, or once in a shared layout. The button sits at the bottom corner and opens the chat panel.";
}
