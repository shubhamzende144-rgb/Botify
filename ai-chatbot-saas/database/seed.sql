-- No passwords or production secrets belong here.
-- The first account created through POST /api/v1/auth/signup becomes the platform admin
-- unless PLATFORM_ADMIN_EMAILS names specific addresses.
insert into feature_flags (key, enabled, description)
values ('catalog_sync', false, 'Allow product catalog sync jobs')
on conflict (key) do nothing;
