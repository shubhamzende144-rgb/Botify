# Database

Schema lives in `migrations/0002_keel.sql`. Auth tables come from `migrations/0001_auth.sql`.

Tenants:

- `organizations`, `organization_members` (`owner`, `admin`, `member`)
- `profiles.platform_role` (`user` or `super_admin`)

Bot data, deleted with the bot or source:

- `bots`, `bot_domains`
- `data_sources`, `documents`, `chunks`
- `conversations`, `messages`, `feedback`
- `integrations` (ciphertext only; plaintext is not selected for the UI)
- `usage_logs`, `audit_logs`, `api_keys`

Platform:

- `feature_flags`, `platform_settings`, `vault_meta`

Chunks store text plus `organization_id`, `bot_id`, `source_id`, `document_id`, `source_url`, and `chunk_index`. There is no vector extension. Deleting a source cascades its documents and chunks.
