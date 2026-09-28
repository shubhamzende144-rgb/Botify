-- Workspace invitations schema for team invitation flow.

create table if not exists workspace_invitations (
  id text primary key,
  organization_id text not null references organizations (id) on delete cascade,
  email text not null,
  role text not null,
  token_hash text not null unique,
  invited_by text not null references "user" (id) on delete cascade,
  status text not null default 'pending',
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists workspace_invitations_org_idx on workspace_invitations (organization_id);
create index if not exists workspace_invitations_email_idx on workspace_invitations (email);
create index if not exists workspace_invitations_hash_idx on workspace_invitations (token_hash);
create index if not exists workspace_invitations_org_status_idx on workspace_invitations (organization_id, status);
