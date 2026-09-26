-- Keel application schema. Tenant data is scoped by organization_id.
-- Access control is enforced in server functions; do not expose these tables
-- to the browser.

create table if not exists profiles (
  user_id text primary key,
  display_name text not null default '',
  platform_role text not null default 'user',
  created_at timestamptz not null default now()
);

create table if not exists organizations (
  id text primary key,
  name text not null,
  slug text not null unique,
  plan text not null default 'starter',
  monthly_message_limit integer not null default 2000,
  created_by text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists organization_members (
  id text primary key,
  organization_id text not null references organizations (id) on delete cascade,
  user_id text not null,
  role text not null,
  created_at timestamptz not null default now(),
  unique (organization_id, user_id)
);

create index if not exists organization_members_user_idx
  on organization_members (user_id);

create table if not exists bots (
  id text primary key,
  organization_id text not null references organizations (id) on delete cascade,
  public_id text not null unique,
  name text not null,
  language text not null default 'en',
  greeting text not null,
  instructions text not null default '',
  status text not null default 'active',
  accent text not null default '#ecece8',
  chunk_size integer not null default 900,
  chunk_overlap integer not null default 120,
  top_k integer not null default 5,
  similarity_threshold double precision not null default 0.35,
  allow_all_origins boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists bots_org_idx on bots (organization_id);

create table if not exists bot_domains (
  id text primary key,
  bot_id text not null references bots (id) on delete cascade,
  domain text not null,
  unique (bot_id, domain)
);

create table if not exists data_sources (
  id text primary key,
  organization_id text not null references organizations (id) on delete cascade,
  bot_id text not null references bots (id) on delete cascade,
  kind text not null,
  name text not null,
  status text not null default 'pending',
  config text not null default '{}',
  error text,
  document_count integer not null default 0,
  chunk_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists data_sources_bot_idx on data_sources (bot_id);

create table if not exists documents (
  id text primary key,
  organization_id text not null,
  bot_id text not null,
  source_id text not null references data_sources (id) on delete cascade,
  title text not null,
  source_url text,
  content text not null,
  created_at timestamptz not null default now()
);

create index if not exists documents_source_idx on documents (source_id);
create index if not exists documents_bot_idx on documents (bot_id);

create table if not exists chunks (
  id text primary key,
  organization_id text not null,
  bot_id text not null,
  source_id text not null,
  document_id text not null references documents (id) on delete cascade,
  chunk_index integer not null,
  content text not null,
  source_url text,
  title text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists chunks_bot_idx on chunks (bot_id);

create table if not exists conversations (
  id text primary key,
  organization_id text not null,
  bot_id text not null references bots (id) on delete cascade,
  visitor_id text not null,
  channel text not null default 'playground',
  origin text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists conversations_bot_idx on conversations (bot_id, updated_at desc);

create table if not exists messages (
  id text primary key,
  conversation_id text not null references conversations (id) on delete cascade,
  organization_id text not null,
  bot_id text not null,
  role text not null,
  content text not null,
  citations text not null default '[]',
  retrieved text not null default '[]',
  unanswered boolean not null default false,
  token_estimate integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists messages_bot_created_idx on messages (bot_id, created_at);
create index if not exists messages_conversation_idx on messages (conversation_id, created_at);

create table if not exists feedback (
  id text primary key,
  message_id text not null references messages (id) on delete cascade,
  organization_id text not null,
  bot_id text not null,
  rating text not null,
  created_at timestamptz not null default now()
);

create index if not exists feedback_bot_idx on feedback (bot_id);

create table if not exists usage_logs (
  id text primary key,
  organization_id text not null,
  bot_id text,
  kind text not null,
  units integer not null default 1,
  created_at timestamptz not null default now()
);

create index if not exists usage_org_created_idx on usage_logs (organization_id, created_at);

create table if not exists audit_logs (
  id text primary key,
  organization_id text,
  actor_id text,
  action text not null,
  target text,
  detail text,
  created_at timestamptz not null default now()
);

create index if not exists audit_org_idx on audit_logs (organization_id, created_at desc);

create table if not exists integrations (
  id text primary key,
  organization_id text not null references organizations (id) on delete cascade,
  bot_id text not null references bots (id) on delete cascade,
  provider text not null,
  name text not null,
  status text not null default 'disconnected',
  config text not null default '{}',
  secret_ciphertext text,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists integrations_bot_idx on integrations (bot_id);

create table if not exists api_keys (
  id text primary key,
  organization_id text not null references organizations (id) on delete cascade,
  name text not null,
  key_prefix text not null,
  key_hash text not null,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists api_keys_org_idx on api_keys (organization_id);

create table if not exists feature_flags (
  key text primary key,
  enabled boolean not null default false,
  description text not null default ''
);

create table if not exists platform_settings (
  key text primary key,
  value text not null
);

create table if not exists vault_meta (
  id integer primary key,
  key_b64 text not null
);

insert into feature_flags (key, enabled, description) values
  ('public_widget', true, 'Allow embedded widgets to request answers'),
  ('website_crawl', true, 'Allow public website ingestion'),
  ('connectors', true, 'Allow database and commerce connectors'),
  ('order_lookup', true, 'Allow verified order status lookups')
on conflict (key) do nothing;

insert into platform_settings (key, value) values
  ('chat_rate_per_minute', '20'),
  ('max_crawl_pages', '12')
on conflict (key) do nothing;
