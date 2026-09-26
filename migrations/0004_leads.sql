-- Visitor emails captured from the public widget. Scoped to a bot and workspace.
create table if not exists leads (
  id text primary key,
  organization_id text not null,
  bot_id text not null references bots (id) on delete cascade,
  conversation_id text references conversations (id) on delete set null,
  email text not null,
  note text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists leads_bot_idx on leads (bot_id, created_at desc);
create index if not exists leads_org_idx on leads (organization_id, created_at desc);
