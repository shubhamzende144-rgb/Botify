# Database

Application rows live in Postgres in production (`DATABASE_URL`) and SQLite by default for local runs and tests. Vectors live in Chroma when `VECTOR_STORE=chroma`, otherwise in a `chunk_vectors` table beside the chunks.

Tables: users, organizations, organization_members, bots, bot_domains, data_sources, documents, chunks, conversations, messages, api_keys, integration_credentials, usage_logs, feedback, audit_logs, feature_flags.

Deleting an organization cascades to its bots, sources, documents, chunks, conversations, and credentials.

Setup:

1. Create a Postgres database.
2. Apply `database/schema.sql`.
3. Optionally apply `database/policies.sql` for Supabase client access.
4. Or, from `backend/`, run `alembic upgrade head` after `DATABASE_URL` is set. The initial revision creates the SQLAlchemy models.

`database/seed.sql` only inserts a feature flag. It does not create users.

Supabase RLS assumes `users.id = auth.uid()`. The FastAPI process uses one database login and does not rely on RLS for isolation. API tests cover cross-tenant access.
