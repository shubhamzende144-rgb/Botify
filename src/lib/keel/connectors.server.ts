import { audit, db, flagOn, requireBot } from "./access.server";
import { decryptJson, encryptJson } from "./crypto.server";
import { AppError } from "./errors";
import { id } from "./ids";
import { replaceCatalog } from "./ingest.server";
import { replaceCatalog as replaceStructuredCatalog } from "./catalog.server";
import type { CatalogInput } from "./catalog";
import { assertResolvedHost } from "./net.server";
import { blockedHostname } from "./ssrf";
import type { IntegrationConfig, IntegrationView } from "./types";

const IDENT = /^[A-Za-z_][A-Za-z0-9_]*$/;
const SENSITIVE = /password|secret|token|ssn|credit|card_number|api_key|cvv/i;

type SecretBag = Record<string, string>;

const PROVIDERS = new Set([
  "postgres",
  "supabase",
  "mysql",
  "rest",
  "shopify",
  "woocommerce",
]);

function quoteIdent(name: string): string {
  if (!IDENT.test(name)) throw new AppError("Invalid table or column name");
  return `"${name.replace(/"/g, "")}"`;
}

function scrub(message: string): string {
  return message.replace(/[a-z+]+:\/\/\S+/gi, "[redacted]").slice(0, 180);
}

async function assertHost(hostname: string) {
  const why = blockedHostname(hostname);
  if (why) throw new AppError(why);
  await assertResolvedHost(hostname);
}

function hostFromUrl(raw: string, protocols: string[]): string {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new AppError("Connection string is invalid");
  }
  if (!protocols.includes(url.protocol)) throw new AppError("Unsupported connection protocol");
  if (!url.hostname) throw new AppError("Connection string is missing a host");
  return url.hostname;
}

export async function listIntegrations(userId: string, botId: string): Promise<IntegrationView[]> {
  await requireBot(userId, botId, false);
  const database = await db();
  const rows = await database<{
    id: string;
    provider: string;
    name: string;
    status: string;
    config: string;
    secret_ciphertext: string | null;
    last_error: string | null;
  }>`
    select id, provider, name, status, config, secret_ciphertext, last_error
    from integrations where bot_id = ${botId}
    order by created_at desc
  `;
  return rows.map((row) => ({
    id: row.id,
    provider: row.provider,
    name: row.name,
    status: row.status,
    config: parseConfig(row.config),
    hasSecret: Boolean(row.secret_ciphertext),
    lastError: row.last_error,
  }));
}

function parseConfig(raw: string): IntegrationConfig {
  try {
    const value = JSON.parse(raw) as Record<string, unknown>;
    const tables = Array.isArray(value.tables) ? value.tables.filter((item) => typeof item === "string") : undefined;
    return {
      shop: typeof value.shop === "string" ? value.shop : undefined,
      siteUrl: typeof value.siteUrl === "string" ? value.siteUrl : undefined,
      baseUrl: typeof value.baseUrl === "string" ? value.baseUrl : undefined,
      path: typeof value.path === "string" ? value.path : undefined,
      tables,
    };
  } catch {
    return {};
  }
}

export async function saveIntegration(
  userId: string,
  input: {
    botId: string;
    id?: string | null;
    provider: string;
    name: string;
    config: Record<string, unknown>;
    secret?: SecretBag | null;
  },
): Promise<IntegrationView> {
  const bot = await requireBot(userId, input.botId, true);
  if (!PROVIDERS.has(input.provider)) throw new AppError("Unknown connector");
  const database = await db();
  if (!(await flagOn(database, "connectors"))) throw new AppError("Connectors are turned off", 403);
  const safeConfig = sanitizeConfig(input.provider, input.config);
  let integrationId = input.id ?? null;
  if (integrationId) {
    const existing = await database<{ id: string; secret_ciphertext: string | null }>`
      select id, secret_ciphertext from integrations
      where id = ${integrationId} and bot_id = ${bot.id}
    `;
    if (!existing[0]) throw new AppError("Connector not found", 404);
    let cipher = existing[0].secret_ciphertext;
    if (input.secret && Object.values(input.secret).some((value) => value.trim())) {
      cipher = await encryptJson(database, input.secret);
    }
    await database`
      update integrations
      set provider = ${input.provider}, name = ${input.name}, config = ${JSON.stringify(safeConfig)},
          secret_ciphertext = ${cipher}, status = 'disconnected', last_error = null, updated_at = now()
      where id = ${integrationId}
    `;
  } else {
    if (!input.secret || !Object.values(input.secret).some((value) => value.trim())) {
      throw new AppError("Credentials are required");
    }
    integrationId = id("int");
    const cipher = await encryptJson(database, input.secret);
    await database`
      insert into integrations (
        id, organization_id, bot_id, provider, name, status, config, secret_ciphertext
      ) values (
        ${integrationId}, ${bot.organizationId}, ${bot.id}, ${input.provider}, ${input.name},
        'disconnected', ${JSON.stringify(safeConfig)}, ${cipher}
      )
    `;
  }
  await audit(database, {
    organizationId: bot.organizationId,
    actorId: userId,
    action: "integration.save",
    target: integrationId,
    detail: input.provider,
  });
  const listed = await listIntegrations(userId, bot.id);
  const view = listed.find((item) => item.id === integrationId);
  if (!view) throw new AppError("Connector not found", 404);
  return view;
}

function sanitizeConfig(provider: string, config: Record<string, unknown>): IntegrationConfig {
  if (provider === "shopify") {
    const shop = String(config.shop ?? "").trim().toLowerCase();
    if (!/^[a-z0-9][a-z0-9-]*\.myshopify\.com$/.test(shop)) {
      throw new AppError("Use a shop domain like store.myshopify.com");
    }
    return { shop };
  }
  if (provider === "woocommerce" || provider === "rest") {
    const siteUrl = String(config.siteUrl ?? config.baseUrl ?? "").trim();
    const url = new URL(siteUrl);
    if (url.protocol !== "https:" && url.protocol !== "http:") throw new AppError("Use an http(s) URL");
    const why = blockedHostname(url.hostname);
    if (why) throw new AppError(why);
    if (provider === "rest") {
      const path = String(config.path ?? "/").trim();
      if (!path.startsWith("/")) throw new AppError("API path must start with /");
      return { baseUrl: url.origin, path: path.slice(0, 200) };
    }
    return { siteUrl: url.origin };
  }
  const tables = Array.isArray(config.tables) ? config.tables.map(String).slice(0, 8) : [];
  return { tables };
}

export async function deleteIntegration(userId: string, integrationId: string) {
  const database = await db();
  const rows = await database<{ id: string; bot_id: string; organization_id: string; name: string }>`
    select id, bot_id, organization_id, name from integrations where id = ${integrationId}
  `;
  const row = rows[0];
  if (!row) throw new AppError("Connector not found", 404);
  await requireBot(userId, row.bot_id, true);
  await database`delete from integrations where id = ${row.id}`;
  await database`delete from catalog_products where bot_id = ${row.bot_id} and integration_id = ${row.id}`;
  await database`
    delete from data_sources
    where bot_id = ${row.bot_id} and kind = 'catalog' and config like ${`%${row.id}%`}
  `;
  await audit(database, {
    organizationId: row.organization_id,
    actorId: userId,
    action: "integration.delete",
    target: row.id,
    detail: row.name,
  });
}

async function loadSecret(userId: string, integrationId: string) {
  const database = await db();
  const rows = await database<{
    id: string;
    bot_id: string;
    organization_id: string;
    provider: string;
    name: string;
    config: string;
    secret_ciphertext: string | null;
  }>`
    select id, bot_id, organization_id, provider, name, config, secret_ciphertext
    from integrations where id = ${integrationId}
  `;
  const row = rows[0];
  if (!row) throw new AppError("Connector not found", 404);
  const bot = await requireBot(userId, row.bot_id, true);
  if (!row.secret_ciphertext) throw new AppError("This connector has no credentials");
  const secret = await decryptJson<SecretBag>(database, row.secret_ciphertext);
  return { database, bot, row, secret, config: parseConfig(row.config) };
}

async function mark(database: Awaited<ReturnType<typeof db>>, idValue: string, status: string, error: string | null) {
  await database`
    update integrations set status = ${status}, last_error = ${error}, updated_at = now()
    where id = ${idValue}
  `;
}

export async function testIntegration(userId: string, integrationId: string) {
  const { database, row, secret, config } = await loadSecret(userId, integrationId);
  try {
    if (row.provider === "postgres" || row.provider === "supabase") {
      await withPostgres(secret.connectionString ?? "", async (client) => {
        await client.query("select 1");
      });
    } else if (row.provider === "mysql") {
      await withMysql(secret.connectionString ?? "", async (conn) => {
        await conn.query("select 1");
      });
    } else if (row.provider === "rest") {
      await fetchJson(String(config.baseUrl), String(config.path ?? "/"), secret);
    } else if (row.provider === "shopify") {
      await shopify(String(config.shop), secret.accessToken ?? "", "/products.json?limit=1");
    } else if (row.provider === "woocommerce") {
      await woo(String(config.siteUrl), secret, "/wp-json/wc/v3/products?per_page=1");
    }
    await mark(database, row.id, "connected", null);
    return { ok: true as const };
  } catch (error) {
    const message = error instanceof AppError ? error.message : "Connection failed";
    await mark(database, row.id, "error", message);
    throw error instanceof AppError ? error : new AppError(message);
  }
}

export async function discoverSchema(userId: string, integrationId: string) {
  const { database, row, secret } = await loadSecret(userId, integrationId);
  try {
    if (row.provider === "postgres" || row.provider === "supabase") {
      const tables = await withPostgres(secret.connectionString ?? "", async (client) => {
        const result = await client.query<{
          table_schema: string;
          table_name: string;
          column_name: string;
        }>(
          `select table_schema, table_name, column_name
           from information_schema.columns
           where table_schema not in ('pg_catalog', 'information_schema')
           order by table_schema, table_name, ordinal_position
           limit 400`,
        );
        return groupColumns(result.rows);
      });
      await mark(database, row.id, "connected", null);
      return { tables };
    }
    if (row.provider === "mysql") {
      const tables = await withMysql(secret.connectionString ?? "", async (conn) => {
        const [rows] = await conn.query(
          `select table_schema, table_name, column_name
           from information_schema.columns
           where table_schema = database()
           order by table_name, ordinal_position
           limit 400`,
        );
        return groupColumns(rows as { table_schema: string; table_name: string; column_name: string }[]);
      });
      await mark(database, row.id, "connected", null);
      return { tables };
    }
    throw new AppError("Schema discovery is only available for databases");
  } catch (error) {
    const message = error instanceof AppError ? error.message : "Could not read the schema";
    await mark(database, row.id, "error", message);
    throw error instanceof AppError ? error : new AppError(message);
  }
}

function groupColumns(rows: { table_schema: string; table_name: string; column_name: string }[]) {
  const map = new Map<string, { schema: string; name: string; columns: string[] }>();
  for (const row of rows) {
    if (SENSITIVE.test(row.column_name)) continue;
    const key = `${row.table_schema}.${row.table_name}`;
    const current = map.get(key) ?? { schema: row.table_schema, name: row.table_name, columns: [] };
    current.columns.push(row.column_name);
    map.set(key, current);
  }
  return [...map.values()].slice(0, 40);
}

export async function syncIntegration(userId: string, integrationId: string, tables?: string[]) {
  const { database, bot, row, secret, config } = await loadSecret(userId, integrationId);
  let docs: { title: string; url: string | null; content: string }[] = [];
  let products: CatalogInput[] = [];
  if (row.provider === "postgres" || row.provider === "supabase" || row.provider === "mysql") {
    const selected = (tables?.length ? tables : (config.tables as string[] | undefined) ?? []).slice(0, 4);
    if (!selected.length) throw new AppError("Choose at least one table");
    const known = await discoverSchema(userId, integrationId);
    for (const label of selected) {
      const table = known.tables.find((item) => `${item.schema}.${item.name}` === label);
      if (!table) throw new AppError("That table is not in the discovered schema");
      const columns = table.columns.filter((column) => !SENSITIVE.test(column)).slice(0, 12);
      if (!columns.length) continue;
      const text = await readTable(row.provider, secret.connectionString ?? "", table.schema, table.name, columns);
      if (text.trim()) docs.push({ title: label, url: null, content: text });
    }
    config.tables = selected;
    await database`
      update integrations set config = ${JSON.stringify(config)}, updated_at = now() where id = ${row.id}
    `;
  } else if (row.provider === "shopify") {
    const shop = String(config.shop);
    let path = "/products.json?limit=50";
    while (path && products.length < 1000) {
      const payload = await shopify(shop, secret.accessToken ?? "", path);
      docs = docs.concat(productsToDocs(payload, "products", shop));
      products = products.concat(shopifyCatalog(payload, shop));
      
      path = "";
      const link = payload._link as string | undefined;
      if (link) {
        const nextMatch = link.match(/<([^>]+)>;\s*rel="next"/);
        if (nextMatch && nextMatch[1]) {
          const nextUrl = new URL(nextMatch[1]);
          path = nextUrl.pathname.replace(/^\/admin\/api\/[^/]+/, "") + nextUrl.search;
        }
      }
    }
  } else if (row.provider === "woocommerce") {
    const payload = await woo(String(config.siteUrl), secret, "/wp-json/wc/v3/products?per_page=50");
    docs = wooProducts(payload);
    products = wooCatalog(payload);
  } else if (row.provider === "rest") {
    const payload = await fetchJson(String(config.baseUrl), String(config.path ?? "/"), secret);
    docs = genericProducts(payload);
    products = genericCatalog(payload);
  }
  if (!docs.length) throw new AppError("The connector returned no products or rows");
  if (products.length) await replaceStructuredCatalog(userId, bot.id, row.id, products);
  const source = await replaceCatalog(database, {
    organizationId: bot.organizationId,
    botId: bot.id,
    name: row.name,
    integrationId: row.id,
    chunkSize: bot.chunkSize,
    chunkOverlap: bot.chunkOverlap,
    docs,
  });
  await mark(database, row.id, "connected", null);
  await audit(database, {
    organizationId: bot.organizationId,
    actorId: userId,
    action: "integration.sync",
    target: row.id,
    detail: `${docs.length} records`,
  });
  return source;
}

async function readTable(
  provider: string,
  connectionString: string,
  schema: string,
  table: string,
  columns: string[],
) {
  const colSql = columns.map(quoteIdent).join(", ");
  const sqlText =
    provider === "mysql"
      ? `select ${colSql} from ${quoteIdent(table)} limit 80`
      : `select ${colSql} from ${quoteIdent(schema)}.${quoteIdent(table)} limit 80`;
  const rows =
    provider === "mysql"
      ? await withMysql(connectionString, async (conn) => {
          const [result] = await conn.query(sqlText);
          return result as Record<string, unknown>[];
        })
      : await withPostgres(connectionString, async (client) => {
          const result = await client.query(sqlText);
          return result.rows as Record<string, unknown>[];
        });
  return rows
    .map((row, index) => {
      const lines = columns.map((column) => `${column}: ${formatCell(row[column])}`);
      return `Row ${index + 1}\n${lines.join("\n")}`;
    })
    .join("\n\n");
}

function formatCell(value: unknown): string {
  if (value == null) return "";
  if (typeof value === "string") return value.slice(0, 240);
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  return JSON.stringify(value).slice(0, 240);
}

export async function lookupOrder(
  userId: string,
  integrationId: string,
  orderNumber: string,
  email: string,
) {
  const database = await db();
  if (!(await flagOn(database, "order_lookup"))) throw new AppError("Order lookup is turned off", 403);
  const { row, secret, config } = await loadSecret(userId, integrationId);
  const order = orderNumber.trim().slice(0, 40);
  const mail = email.trim().toLowerCase();
  if (!order || !mail.includes("@")) throw new AppError("Order number and email are required");
  let summary: string | null = null;
  if (row.provider === "shopify") {
    const name = order.startsWith("#") ? order : `#${order.replace(/^#/, "")}`;
    const payload = await shopify(
      String(config.shop),
      secret.accessToken ?? "",
      `/orders.json?status=any&limit=10&name=${encodeURIComponent(name)}`,
    ) as Record<string, unknown>;
    const orders = (payload.orders ?? []) as Record<string, unknown>[];
    const match = orders.find((item) => String(item.email ?? item.contact_email ?? "").toLowerCase() === mail);
    if (match) summary = describeOrder(match);
  } else if (row.provider === "woocommerce") {
    const payload = await woo(
      String(config.siteUrl),
      secret,
      `/wp-json/wc/v3/orders?search=${encodeURIComponent(order)}&per_page=10`,
    );
    const orders = Array.isArray(payload) ? (payload as Record<string, unknown>[]) : [];
    const match = orders.find((item) => {
      const billing = item.billing as { email?: string } | undefined;
      return String(billing?.email ?? "").toLowerCase() === mail;
    });
    if (match) {
      summary = `Order ${String(match.number ?? order)} is ${String(match.status ?? "unknown")}. Total ${String(match.total ?? "")} ${String(match.currency ?? "")}.`.trim();
    }
  } else {
    throw new AppError("Order lookup is available for Shopify and WooCommerce");
  }
  await audit(database, {
    organizationId: row.organization_id,
    actorId: userId,
    action: "order.lookup",
    target: row.id,
    detail: summary ? "matched" : "no match",
  });
  if (!summary) return { found: false as const, summary: "I could not find an order with that number and email." };
  return { found: true as const, summary };
}

function describeOrder(order: Record<string, unknown>): string {
  const fulfillments = Array.isArray(order.fulfillments) ? (order.fulfillments as Record<string, unknown>[]) : [];
  const tracking = fulfillments
    .map((item) => item.tracking_number)
    .filter((value) => typeof value === "string" && value)
    .join(", ");
  return [
    `Order ${String(order.name ?? "")}`,
    `Payment: ${String(order.financial_status ?? "unknown")}`,
    `Fulfillment: ${String(order.fulfillment_status ?? "unfulfilled")}`,
    tracking ? `Tracking: ${tracking}` : "",
  ]
    .filter(Boolean)
    .join(". ");
}

async function withPostgres<T>(connectionString: string, fn: (client: import("pg").Client) => Promise<T>): Promise<T> {
  if (!connectionString.trim()) throw new AppError("A Postgres connection string is required");
  const host = hostFromUrl(connectionString, ["postgres:", "postgresql:"]);
  await assertHost(host);
  const pg = await import("pg");
  const client = new pg.Client({
    connectionString,
    connectionTimeoutMillis: 8000,
    statement_timeout: 8000,
    query_timeout: 8000,
  });
  try {
    await client.connect();
    await client.query("set default_transaction_read_only = on");
    return await fn(client);
  } catch (error) {
    throw mapDbError(error);
  } finally {
    await client.end().catch(() => undefined);
  }
}

async function withMysql<T>(
  connectionString: string,
  fn: (conn: import("mysql2/promise").Connection) => Promise<T>,
): Promise<T> {
  if (!connectionString.trim()) throw new AppError("A MySQL connection string is required");
  const host = hostFromUrl(connectionString, ["mysql:"]);
  await assertHost(host);
  const mysql = await import("mysql2/promise");
  const conn = await mysql.createConnection({ uri: connectionString, connectTimeout: 8000 });
  try {
    return await fn(conn);
  } catch (error) {
    throw mapDbError(error);
  } finally {
    await conn.end().catch(() => undefined);
  }
}

function mapDbError(error: unknown): AppError {
  if (error instanceof AppError) return error;
  const message = error instanceof Error ? scrub(error.message) : "Connection failed";
  if (/auth|password|access denied/i.test(message)) return new AppError("The database rejected those credentials");
  if (/timeout|enotfound|econnrefused|could not resolve|not allowed/i.test(message)) {
    return new AppError("Could not reach that database");
  }
  console.error("[keel] connector error", error);
  return new AppError("Could not complete that database request");
}

async function fetchJson(base: string, path: string, secret: SecretBag) {
  const url = new URL(path, base);
  await assertHost(url.hostname);
  const headers: Record<string, string> = { accept: "application/json" };
  if (secret.headerName && secret.headerValue) {
    if (!/^[A-Za-z0-9-]{1,40}$/.test(secret.headerName)) {
      throw new AppError("Header name is invalid");
    }
    headers[secret.headerName] = secret.headerValue;
  }
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const res = await fetch(url, { headers, signal: ctrl.signal, redirect: "manual" });
    if (res.status >= 300 && res.status < 400) throw new AppError("Redirects are not followed for API connectors");
    if (!res.ok) throw new AppError(`The API returned ${res.status}`);
    return (await res.json()) as Record<string, unknown> & unknown[];
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError("Could not reach that API");
  } finally {
    clearTimeout(timer);
  }
}

async function shopify(shop: string, token: string, path: string) {
  if (!token) throw new AppError("Shopify access token is required");
  await assertHost(shop);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  const apiVersion = process.env.SHOPIFY_API_VERSION?.trim() || "2025-01";
  try {
    const res = await fetch(`https://${shop}/admin/api/${apiVersion}${path}`, {
      signal: ctrl.signal,
      headers: { "X-Shopify-Access-Token": token, accept: "application/json" },
    });
    if (res.status === 401 || res.status === 403) throw new AppError("Shopify rejected the access token");
    if (!res.ok) throw new AppError(`Shopify returned ${res.status}`);
    const linkHeader = res.headers.get("Link");
    const data = (await res.json()) as Record<string, unknown>;
    return { ...data, _link: linkHeader };
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError("Could not reach Shopify");
  } finally {
    clearTimeout(timer);
  }
}

async function woo(site: string, secret: SecretBag, path: string) {
  const key = secret.consumerKey ?? "";
  const pass = secret.consumerSecret ?? "";
  if (!key || !pass) throw new AppError("WooCommerce consumer key and secret are required");
  const url = new URL(path, site);
  await assertHost(url.hostname);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: {
        accept: "application/json",
        authorization: `Basic ${Buffer.from(`${key}:${pass}`).toString("base64")}`,
      },
    });
    if (res.status === 401 || res.status === 403) throw new AppError("WooCommerce rejected the credentials");
    if (!res.ok) throw new AppError(`WooCommerce returned ${res.status}`);
    return (await res.json()) as unknown;
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError("Could not reach WooCommerce");
  } finally {
    clearTimeout(timer);
  }
}

function productsToDocs(payload: Record<string, unknown>, key: string, shopDomain?: string) {
  const products = Array.isArray(payload[key]) ? (payload[key] as Record<string, unknown>[]) : [];
  return products.slice(0, 50).map((product) => {
    const variants = Array.isArray(product.variants) ? (product.variants as Record<string, unknown>[]) : [];
    const prices = variants
      .map((variant) => `${String(variant.title ?? "Default")}: ${String(variant.price ?? "")} in stock ${String(variant.inventory_quantity ?? "unknown")}`)
      .join("\n");
    const body = String(product.body_html ?? "").replace(/<[^>]+>/g, " ");
    const handle = String(product.handle ?? product.id ?? "").trim();
    const productUrl = shopDomain && handle ? safeRemoteUrl(`https://${shopDomain}/products/${handle}`) : null;
    return {
      title: String(product.title ?? "Product"),
      url: productUrl,
      content: `${String(product.title ?? "")}\n${body}\n${prices}`.trim(),
    };
  });
}

function safeRemoteUrl(value: unknown): string | null { try { const url = new URL(String(value ?? "")); return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : null; } catch { return null; } }
function shopifyCatalog(payload: Record<string, unknown>, shopDomain?: string): CatalogInput[] {
  return ((payload.products as Record<string, unknown>[] | undefined) ?? []).map((p) => {
    const handle = String(p.handle ?? p.id ?? "").trim();
    const productUrl = shopDomain && handle ? safeRemoteUrl(`https://${shopDomain}/products/${handle}`) : null;
    
    // Parse options to understand what option1, option2, option3 map to
    const options = Array.isArray(p.options) ? p.options as Record<string, unknown>[] : [];
    let sizeOptionPosition: string | null = null;
    let colorOptionPosition: string | null = null;
    
    options.forEach(opt => {
      const name = String(opt.name ?? "").toLowerCase();
      const pos = `option${opt.position}`;
      if (name.includes("size")) sizeOptionPosition = pos;
      else if (name.includes("color") || name.includes("colour") || name.includes("shade")) colorOptionPosition = pos;
    });

    const vs = Array.isArray(p.variants) ? p.variants as Record<string, unknown>[] : [];
    const first = vs[0] ?? {};
    
    const structuredVariants = vs.map(v => {
      const vOptions: Record<string, string> = {};
      options.forEach(opt => {
        const name = String(opt.name ?? "");
        const pos = `option${opt.position}`;
        if (v[pos]) vOptions[name] = String(v[pos]);
      });
      
      const vSize = sizeOptionPosition && v[sizeOptionPosition] ? String(v[sizeOptionPosition]) : undefined;
      const vColor = colorOptionPosition && v[colorOptionPosition] ? String(v[colorOptionPosition]) : undefined;
      const vQty = Number(v.inventory_quantity ?? 0);
      
      return {
        externalId: String(v.id ?? v.sku ?? v.title),
        title: String(v.title ?? ""),
        sku: String(v.sku ?? ""),
        price: v.price === undefined ? null : Number(v.price),
        compareAtPrice: v.compare_at_price === undefined || v.compare_at_price === null ? null : Number(v.compare_at_price),
        inventoryQuantity: vQty,
        availability: vQty > 0 ? "in_stock" : "out_of_stock",
        size: vSize,
        color: vColor,
        options: vOptions,
        imageUrl: safeRemoteUrl((p.image as {src?:unknown}|undefined)?.src),
        productUrl,
      };
    });

    return {
      externalId: String(p.id ?? p.handle ?? p.title),
      name: String(p.title ?? "Product"),
      description: String(p.body_html ?? "").replace(/<[^>]+>/g, " "),
      category: String(p.product_type ?? ""),
      vendor: String(p.vendor ?? ""),
      tags: String(p.tags ?? "").split(",").map(t => t.trim()).filter(Boolean),
      price: first.price === undefined ? null : Number(first.price),
      currency: "",
      imageUrl: safeRemoteUrl((p.image as {src?:unknown}|undefined)?.src),
      productUrl,
      variants: vs.map(v => String(v.title ?? "")).filter(Boolean),
      structuredVariants,
      availability: vs.some(v => Number(v.inventory_quantity ?? 0) > 0) ? "in_stock" : "out_of_stock"
    };
  });
}
function wooCatalog(payload: unknown): CatalogInput[] { return (Array.isArray(payload)?payload:[]).slice(0,50).map((p:Record<string,unknown>) => ({ externalId:String(p.id??p.sku??p.name),name:String(p.name??"Product"),description:String(p.description??"").replace(/<[^>]+>/g," "),category:Array.isArray(p.categories)?String((p.categories[0] as {name?:unknown}|undefined)?.name??""):"",price:p.price===undefined?null:Number(p.price),currency:String(p.currency??""),imageUrl:safeRemoteUrl((Array.isArray(p.images)?p.images[0] as {src?:unknown}:undefined)?.src),productUrl:safeRemoteUrl(p.permalink),variants:[],availability:String(p.stock_status??"unknown") })); }
function genericCatalog(payload: unknown): CatalogInput[] { const list=Array.isArray(payload)?payload:Array.isArray((payload as {products?:unknown[]})?.products)?(payload as {products:unknown[]}).products:Array.isArray((payload as {data?:unknown[]})?.data)?(payload as {data:unknown[]}).data:[]; return list.slice(0,50).flatMap((item,index)=>{if(!item||typeof item!=="object")return [];const p=item as Record<string,unknown>;const n=String(p.name??p.title??"");if(!n)return [];return [{externalId:String(p.id??p.sku??index),name:n,description:String(p.description??""),category:String(p.category??""),price:p.price===undefined?null:Number(p.price),currency:String(p.currency??""),imageUrl:safeRemoteUrl(p.image_url??p.image),productUrl:safeRemoteUrl(p.product_url??p.url??p.link),variants:Array.isArray(p.variants)?p.variants.map(String):[],availability:String(p.availability??p.stock_status??"unknown")}];}); }

function wooProducts(payload: unknown) {
  const products = Array.isArray(payload) ? (payload as Record<string, unknown>[]) : [];
  return products.slice(0, 50).map((product) => ({
    title: String(product.name ?? "Product"),
    url: typeof product.permalink === "string" ? product.permalink : null,
    content: `${String(product.name ?? "")}\n${String(product.price ?? "")}\nStock ${String(product.stock_status ?? "")}\n${String(product.description ?? "").replace(/<[^>]+>/g, " ")}`.trim(),
  }));
}

function genericProducts(payload: unknown) {
  const list = Array.isArray(payload)
    ? payload
    : Array.isArray((payload as { products?: unknown[] }).products)
      ? (payload as { products: unknown[] }).products
      : Array.isArray((payload as { data?: unknown[] }).data)
        ? (payload as { data: unknown[] }).data
        : [];
  return list.slice(0, 50).map((item, index) => {
    const record: Record<string, unknown> =
      item && typeof item === "object" ? (item as Record<string, unknown>) : { value: item };
    const lines = Object.entries(record)
      .filter(([key]) => !SENSITIVE.test(key))
      .slice(0, 16)
      .map(([key, value]) => `${key}: ${formatCell(value)}`);
    const url = typeof record.url === "string" ? record.url : null;
    const title = String(record.name ?? record.title ?? `Item ${index + 1}`);
    return { title, url, content: lines.join("\n") };
  });
}
