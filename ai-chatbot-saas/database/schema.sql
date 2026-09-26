-- PostgreSQL schema for Botify. The API also creates these tables through SQLAlchemy.
create extension if not exists "pgcrypto";

create table if not exists users (
  id uuid primary key default gen_random_uuid(),
  email varchar(320) not null unique,
  password_hash varchar(256) not null,
  full_name varchar(200) not null default '',
  is_platform_admin boolean not null default false,
  reset_token_hash varchar(128),
  reset_token_expires timestamptz,
  supabase_id varchar(64) unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists organizations (
  id uuid primary key default gen_random_uuid(),
  name varchar(200) not null,
  owner_id uuid not null references users(id),
  plan varchar(40) not null default 'free',
  monthly_message_quota integer not null default 1000,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists organization_members (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  user_id uuid not null references users(id) on delete cascade,
  role varchar(20) not null default 'member',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, user_id)
);

create table if not exists bots (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  public_id varchar(32) not null unique,
  name varchar(160) not null,
  language varchar(16) not null default 'en',
  greeting text not null default 'Hello. How can I help?',
  instructions text not null default '',
  status varchar(20) not null default 'active',
  primary_color varchar(20) not null default '#0f766e',
  chunk_size integer not null default 800,
  chunk_overlap integer not null default 120,
  top_k integer not null default 4,
  similarity_threshold double precision not null default 0.45,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists bots_org_idx on bots (organization_id);

create table if not exists bot_domains (
  id uuid primary key default gen_random_uuid(),
  bot_id uuid not null references bots(id) on delete cascade,
  domain varchar(255) not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (bot_id, domain)
);

create table if not exists data_sources (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  bot_id uuid not null references bots(id) on delete cascade,
  kind varchar(40) not null,
  name varchar(240) not null,
  status varchar(40) not null default 'pending',
  config jsonb not null default '{}',
  error text,
  document_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists documents (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  bot_id uuid not null references bots(id) on delete cascade,
  source_id uuid not null references data_sources(id) on delete cascade,
  title varchar(400) not null default '',
  source_url text,
  content text not null default '',
  status varchar(40) not null default 'pending',
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists chunks (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  bot_id uuid not null references bots(id) on delete cascade,
  source_id uuid not null references data_sources(id) on delete cascade,
  document_id uuid not null references documents(id) on delete cascade,
  chunk_index integer not null,
  text text not null,
  token_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists chunks_bot_idx on chunks (bot_id);

create table if not exists conversations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  bot_id uuid not null references bots(id) on delete cascade,
  visitor_id varchar(80) not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references conversations(id) on delete cascade,
  organization_id uuid not null references organizations(id) on delete cascade,
  role varchar(20) not null,
  content text not null,
  citations jsonb not null default '[]',
  unanswered boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists api_keys (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  name varchar(120) not null,
  prefix varchar(16) not null,
  key_hash varchar(128) not null,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists integration_credentials (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  bot_id uuid not null references bots(id) on delete cascade,
  provider varchar(40) not null,
  status varchar(40) not null default 'pending',
  config jsonb not null default '{}',
  encrypted_secrets text not null default '',
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists usage_logs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  bot_id uuid references bots(id) on delete set null,
  kind varchar(40) not null,
  tokens integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists feedback (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations(id) on delete cascade,
  message_id uuid not null references messages(id) on delete cascade,
  rating varchar(20) not null,
  comment text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists audit_logs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid references organizations(id) on delete cascade,
  actor_id uuid references users(id) on delete set null,
  action varchar(80) not null,
  target varchar(200) not null default '',
  metadata jsonb not null default '{}',
  created_at timestamptz not null default now()
);

create table if not exists feature_flags (
  id uuid primary key default gen_random_uuid(),
  key varchar(80) not null unique,
  enabled boolean not null default false,
  description varchar(300) not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
