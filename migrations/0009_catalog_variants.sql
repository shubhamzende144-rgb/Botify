-- Add extra fields to catalog_products
alter table catalog_products add column if not exists tags text not null default '[]';
alter table catalog_products add column if not exists collections text not null default '[]';
alter table catalog_products add column if not exists metadata text not null default '{}';
alter table catalog_products add column if not exists vendor text not null default '';

-- Create catalog_variants
create table if not exists catalog_variants (
  id text primary key,
  product_id text not null references catalog_products (id) on delete cascade,
  external_id text not null,
  title text not null,
  sku text not null default '',
  price numeric,
  compare_at_price numeric,
  currency text not null default '',
  inventory_quantity integer not null default 0,
  availability text not null default 'unknown',
  size text not null default '',
  color text not null default '',
  options text not null default '{}',
  image_url text,
  product_url text,
  metadata text not null default '{}',
  synced_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (product_id, external_id)
);

create index if not exists catalog_variants_product_idx on catalog_variants (product_id);
