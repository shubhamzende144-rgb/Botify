-- Structured, tenant-scoped product catalog. Source IDs make sync upserts and
-- deletion reconciliation possible without exposing store credentials.
create table if not exists catalog_products (
  id text primary key,
  organization_id text not null references organizations (id) on delete cascade,
  bot_id text not null references bots (id) on delete cascade,
  integration_id text references integrations (id) on delete set null,
  external_id text not null,
  name text not null,
  description text not null default '',
  category text not null default '',
  price numeric,
  currency text not null default '',
  image_url text,
  product_url text,
  variants text not null default '[]',
  availability text not null default 'unknown',
  source_updated_at timestamptz,
  synced_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (bot_id, integration_id, external_id)
);
create index if not exists catalog_products_bot_idx on catalog_products (bot_id, category, availability);
