import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "../../services/api";
import type { Bot } from "../../types/models";
import { buildSnippet } from "../../utils/snippet";

const providers = ["postgresql", "mysql", "supabase", "rest", "shopify", "woocommerce"] as const;

type Integration = { id: string; provider: string; status: string; secrets: string; error?: string | null };

export function IntegrationsPage() {
  const queryClient = useQueryClient();
  const bots = useQuery({ queryKey: ["bots"], queryFn: () => api<Bot[]>("/api/v1/bots") });
  const [botId, setBotId] = useState("");
  const [provider, setProvider] = useState<(typeof providers)[number]>("postgresql");
  const [secret, setSecret] = useState("");
  const [extra, setExtra] = useState("");
  const [shop, setShop] = useState("");
  const [orderNumber, setOrderNumber] = useState("");
  const [email, setEmail] = useState("");
  const [orderText, setOrderText] = useState("");
  const [formError, setFormError] = useState("");
  const selected = bots.data?.find((bot) => bot.id === (botId || bots.data[0]?.id));
  const integrations = useQuery({
    queryKey: ["integrations", selected?.id],
    enabled: Boolean(selected),
    queryFn: () => api<Integration[]>(`/api/v1/bots/${selected?.id}/integrations`),
  });
  const save = useMutation({
    mutationFn: () => {
      if (!selected) throw new Error("Choose a bot");
      const config =
        provider === "shopify"
          ? { shop }
          : provider === "woocommerce"
            ? { site_url: shop }
            : provider === "rest"
              ? { base_url: shop }
              : {};
      const secrets =
        provider === "shopify"
          ? { token: secret }
          : provider === "woocommerce"
            ? { key: secret, secret: extra }
            : provider === "postgresql" || provider === "mysql" || provider === "supabase"
              ? { database_url: secret }
              : { token: secret };
      return api<Integration>(`/api/v1/bots/${selected.id}/integrations`, {
        method: "POST",
        body: JSON.stringify({ provider, config, secrets }),
      });
    },
    onSuccess: (row) => {
      setSecret("");
      setFormError(row.status === "error" ? row.error || "The connector was saved with an error." : "");
      queryClient.invalidateQueries({ queryKey: ["integrations", selected?.id] });
    },
    onError: (error: Error) => setFormError(error.message),
  });

  return (
    <div className="max-w-2xl">
      <h1 className="font-serif text-4xl">Install</h1>
      <select className="mt-4 rounded-full border px-3 py-2" value={selected?.id || ""} onChange={(event) => setBotId(event.target.value)}>
        {bots.data?.map((bot) => (
          <option key={bot.id} value={bot.id}>{bot.name}</option>
        ))}
      </select>
      {selected && (
        <>
          <p className="mt-4 text-sm">Public bot id: {selected.public_id}</p>
          <pre className="mt-3 overflow-auto rounded-2xl bg-ink p-4 text-xs text-paper">{buildSnippet(selected.public_id)}</pre>
          <p className="mt-3 text-sm text-ink/70">Allowed domains: {selected.domains.join(", ") || "any origin until you set domains on the bot"}</p>
        </>
      )}
      <h2 className="mt-8 font-serif text-2xl">Connectors</h2>
      <ul className="mt-2 space-y-2 text-sm">
        {integrations.data?.map((item) => (
          <li key={item.id} className="flex items-center justify-between gap-3">
            <span>
              {item.provider} · {item.status} · secrets {item.secrets}
              {item.error ? <span className="block text-clay">{item.error}</span> : null}
            </span>
            <button
              type="button"
              className="text-clay"
              onClick={async () => {
                await api(`/api/v1/integrations/${item.id}`, { method: "DELETE" });
                queryClient.invalidateQueries({ queryKey: ["integrations", selected?.id] });
              }}
            >
              Delete
            </button>
          </li>
        ))}
        {!integrations.data?.length && <li className="text-ink/60">No connectors yet.</li>}
      </ul>
      <form
        className="mt-4 space-y-2"
        onSubmit={(event) => {
          event.preventDefault();
          setFormError("");
          save.mutate();
        }}
      >
        <select className="w-full rounded-xl border px-3 py-2" value={provider} onChange={(event) => setProvider(event.target.value as typeof provider)}>
          {providers.map((item) => (
            <option key={item} value={item}>{item}</option>
          ))}
        </select>
        {(provider === "shopify" || provider === "woocommerce" || provider === "rest") && (
          <input className="w-full rounded-xl border px-3 py-2" value={shop} onChange={(event) => setShop(event.target.value)} placeholder={provider === "shopify" ? "store.myshopify.com" : "https://shop.example"} required />
        )}
        <input className="w-full rounded-xl border px-3 py-2" type="password" value={secret} onChange={(event) => setSecret(event.target.value)} placeholder={provider === "postgresql" || provider === "mysql" || provider === "supabase" ? "Connection string" : provider === "woocommerce" ? "Consumer key" : "Secret"} required autoComplete="off" />
        {provider === "woocommerce" ? (
          <input className="w-full rounded-xl border px-3 py-2" type="password" value={extra} onChange={(event) => setExtra(event.target.value)} placeholder="Consumer secret" required autoComplete="off" />
        ) : null}
        <button className="rounded-full bg-pine px-4 py-2 text-sm text-white" type="submit" disabled={save.isPending || !selected}>
          Save connector
        </button>
        {formError ? <p className="text-sm text-clay">{formError}</p> : null}
        {save.isSuccess && !formError ? <p className="text-sm text-pine">Saved. Secrets stay on the server.</p> : null}
      </form>
      <form
        className="mt-6 space-y-2"
        onSubmit={async (event) => {
          event.preventDefault();
          if (!selected) return;
          setOrderText("");
          try {
            const result = await api<{ order: Record<string, string> | null }>(`/api/v1/bots/${selected.id}/order-lookup`, {
              method: "POST",
              body: JSON.stringify({ order_number: orderNumber, email }),
            });
            setOrderText(result.order ? JSON.stringify(result.order) : "No matching order.");
          } catch (error) {
            setOrderText(error instanceof Error ? error.message : "Lookup failed");
          }
        }}
      >
        <h2 className="font-serif text-2xl">Order lookup</h2>
        <p className="text-sm text-ink/70">Requires a connected store and both the order number and the email on the order.</p>
        <input className="w-full rounded-xl border px-3 py-2" value={orderNumber} onChange={(event) => setOrderNumber(event.target.value)} placeholder="Order number" minLength={3} required />
        <input className="w-full rounded-xl border px-3 py-2" type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="Email on the order" required />
        <button className="rounded-full border px-4 py-2 text-sm" type="submit" disabled={!selected}>Look up</button>
        {orderText ? <p className="text-sm">{orderText}</p> : null}
      </form>
    </div>
  );
}
