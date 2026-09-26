# Deployment

Frontend: Vercel, using `frontend/vercel.json` so client routes resolve to `index.html`. Set `VITE_API_BASE_URL` and `VITE_WIDGET_URL` at build time. Those values are public.

API: a host that can run the `backend/Dockerfile`, such as Render or Fly. Set `DATABASE_URL`, `JWT_SECRET`, and `ENCRYPTION_KEY`. Point `ALLOWED_ORIGINS` at the frontend origin. Use `VECTOR_STORE=chroma` and a persistent disk for `CHROMA_PERSIST_DIRECTORY` if you want Chroma instead of the SQL vector table.

Database: Supabase Postgres or any Postgres 16. Apply `database/schema.sql` or let the API create tables on startup. Put the service connection string only on the API. Do not ship `SUPABASE_SERVICE_ROLE_KEY` to the browser.

Widget: the API image serves `widget/dist/widget.js` at `/widget.js`. The install page shows:

```html
<script src="https://YOUR_API/widget.js" data-bot-id="PUBLIC_BOT_ID" async></script>
```

`data-api` is optional when the script is hosted on the API origin.

The API refuses to boot when `ENVIRONMENT=production` and `JWT_SECRET`, `ENCRYPTION_KEY`, `DATABASE_URL`, or `ALLOWED_ORIGINS` are still local defaults. SQLite is not accepted in that mode.

Public chat (`/api/v1/chat/`) answers a browser on a customer website. The dashboard does not, unless that site is in `ALLOWED_ORIGINS`. A bot still rejects a message when its saved domain list does not include the site.

Build the API image from this folder, not from `backend/` alone:

```bash
docker build -f backend/Dockerfile .
```

On Vercel, set the project root to `frontend`. Set `VITE_API_BASE_URL` and `VITE_WIDGET_URL` before the build. Do not put `JWT_SECRET`, `DATABASE_URL`, or `ENCRYPTION_KEY` on the frontend project.

Local compose: `docker compose up` in this folder starts Postgres and the API with local-only credentials from `docker-compose.yml`. Those values are for a private machine. Do not reuse them on a shared host.

Ollama is optional. Set `LLM_PROVIDER=ollama` and `OLLAMA_BASE_URL` when a local model is running. If Ollama does not answer, the API falls back to extractive sentences.

This repository was not published to a live host from the workspace. A launch still needs an approved Postgres database, generated secrets, and a frontend build pointed at that API.
