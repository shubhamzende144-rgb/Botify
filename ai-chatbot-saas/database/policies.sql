-- Row Level Security for a Supabase deployment where users.id = auth.uid().
-- The FastAPI service connects with a privileged role and enforces tenant checks itself.
-- Enable these policies only for direct client access with the anon or authenticated role.

alter table bots enable row level security;
alter table data_sources enable row level security;
alter table documents enable row level security;
alter table chunks enable row level security;
alter table conversations enable row level security;
alter table messages enable row level security;
alter table integration_credentials enable row level security;

create or replace function app_org_ids()
returns setof uuid
language sql
stable
security definer
set search_path = public
as $$
  select organization_id from organization_members where user_id = auth.uid()
$$;

create policy bots_tenant on bots
  using (organization_id in (select app_org_ids()))
  with check (organization_id in (select app_org_ids()));

create policy sources_tenant on data_sources
  using (organization_id in (select app_org_ids()))
  with check (organization_id in (select app_org_ids()));

create policy documents_tenant on documents
  using (organization_id in (select app_org_ids()))
  with check (organization_id in (select app_org_ids()));

create policy chunks_tenant on chunks
  using (organization_id in (select app_org_ids()))
  with check (organization_id in (select app_org_ids()));

create policy conversations_tenant on conversations
  using (organization_id in (select app_org_ids()))
  with check (organization_id in (select app_org_ids()));

create policy messages_tenant on messages
  using (organization_id in (select app_org_ids()))
  with check (organization_id in (select app_org_ids()));

create policy integrations_tenant on integration_credentials
  using (organization_id in (select app_org_ids()))
  with check (organization_id in (select app_org_ids()));

alter table usage_logs enable row level security;
alter table feedback enable row level security;
alter table api_keys enable row level security;
alter table organizations enable row level security;
alter table organization_members enable row level security;

create policy usage_tenant on usage_logs
  using (organization_id in (select app_org_ids()))
  with check (organization_id in (select app_org_ids()));

create policy feedback_tenant on feedback
  using (organization_id in (select app_org_ids()))
  with check (organization_id in (select app_org_ids()));

create policy api_keys_tenant on api_keys
  using (organization_id in (select app_org_ids()))
  with check (organization_id in (select app_org_ids()));

create policy organizations_tenant on organizations
  using (id in (select app_org_ids()));

create policy members_tenant on organization_members
  using (organization_id in (select app_org_ids()))
  with check (organization_id in (select app_org_ids()));

