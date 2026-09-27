-- Shopify stores mapping & offline credential storage.
-- Maps canonical myshopify domain to an organization_id and bot_id.

create table if not exists shopify_stores (
  shop text primary key,
  organization_id text not null references organizations (id) on delete cascade,
  bot_id text not null references bots (id) on delete cascade,
  integration_id text references integrations (id) on delete set null,
  access_token_ciphertext text not null,
  scope text not null default 'read_products',
  status text not null default 'active',
  installed_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  uninstalled_at timestamptz
);

create index if not exists shopify_stores_org_idx on shopify_stores (organization_id);
