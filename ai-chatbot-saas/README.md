# Botify

Multi-tenant AI website chatbot. A business creates a workspace, adds a bot, indexes public pages and files, and embeds the bot with a public id. Answers come from that bot's material. If the material does not contain the answer, the bot says it could not find it.

The running preview at the repository root is the earlier TypeScript app (Keel). This directory is the separated frontend, FastAPI backend, widget, database, and docs.

## Features

- Email signup, login, logout, profile, and password reset tokens
- Organizations with owner, admin, and member roles
- Platform admin on the first account, or emails in `PLATFORM_ADMIN_EMAILS`
- Bot create, edit, pause, and delete
- Website crawl with robots.txt and SSRF checks
- PDF, DOCX, TXT, MD, and CSV upload
- Chunking, hashing embeddings by default, Chroma when selected
- Public chat API and embeddable widget
- Playground, conversations, analytics, and usage counts
- Encrypted connector records for Postgres, MySQL, Supabase, REST, Shopify, and WooCommerce
- Order lookup only when order number and email both match
- Admin health, users, organizations, and feature flags

## Architecture

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Technology stack

| Area | Choice |
| --- | --- |
| Frontend | React, Vite, TypeScript, Tailwind, React Router, TanStack Query |
| API | Python, FastAPI, Pydantic, SQLAlchemy, Alembic |
| Data | Postgres via `DATABASE_URL`, SQLite for tests |
| Auth | Local JWT. Optional Supabase password grant when configured |
| Vectors | ChromaDB, or a SQLite cosine store |
| Embeddings | Hashing embedder. Optional `sentence-transformers` model `BAAI/bge-small-en-v1.5` |
| LLM | Extractive grounding, or Ollama when `LLM_PROVIDER=ollama` |
| Widget | Vanilla JavaScript |

## Folder structure

```text
frontend/     React dashboard
backend/      FastAPI app, Alembic, pytest
widget/       Embed script
database/     schema, policies, seed
docs/         architecture, API, security, deployment
scripts/      setup, dev, test
```

## Prerequisites

Python 3.10+, Node 22, and optionally Docker and Postgres.

## Installation

```bash
python -m venv backend/.venv
backend/.venv/bin/pip install -r backend/requirements.txt
node widget/build.mjs
npm install --prefix frontend
```

## Environment

Copy `.env.example` to `backend/.env`. Set `JWT_SECRET` and `ENCRYPTION_KEY`.

Server-only: `DATABASE_URL`, `JWT_SECRET`, `ENCRYPTION_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_ANON_KEY`, connector secrets.

Browser-safe: `frontend/.env.example` (`VITE_API_BASE_URL`, `VITE_WIDGET_URL`) only.

## Database

SQLite is created on API startup. For Postgres, set `DATABASE_URL` and run:

```bash
cd backend && alembic upgrade head
```

Or apply `database/schema.sql`.

## Backend

```bash
cd backend && uvicorn app.main:app --host 0.0.0.0 --port 8000
```

## Frontend

```bash
cd frontend && npm run dev
```

The dashboard is at `http://127.0.0.1:5173`.

## Widget

```bash
node widget/build.mjs
```

Host `widget/dist/widget.js`. The install page shows:

```html
<script src="https://YOUR_DOMAIN/widget.js" data-bot-id="PUBLIC_BOT_ID" async></script>
```

## Testing

```bash
cd backend && python -m pytest
cd frontend && npm test
```

Backend tests cover auth, tenant isolation, bot CRUD, upload and retrieval, refusal, rate limits, SSRF, SQL templates, order matching, Chroma filtering, and admin access. Frontend tests cover the embed snippet and the login form.

## Deployment

See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md). Frontend on Vercel. API container on a host with Postgres. Do not commit `.env`.

## API

See [docs/API.md](docs/API.md).

## Security

See [docs/SECURITY.md](docs/SECURITY.md).

## Known limitations

- Default embeddings are a hashing trick, not `BAAI/bge-small-en-v1.5`. Set `EMBEDDING_PROVIDER=sentence-transformers` only after installing that package. Tests do not download model weights.
- Default answers are extractive. Ollama is used only when configured and reachable.
- Password reset email is not sent. Tokens are hidden unless `EXPOSE_RESET_TOKENS=true`.
- Logout revocation is in memory.
- Supabase Auth is optional HTTP calls, not the default, and was not run against a live Supabase project.
- RLS SQL is provided. Isolation that the tests prove is the API membership check.
- Crawl4AI is not used. Crawling is HTTP plus BeautifulSoup, with page and depth caps.
- Shopify and WooCommerce product sync is client code, not a scheduled job. Order lookup against those APIs is not covered by a live store test.
- MySQL driver is not installed by default.
- Quota counts stored chat events for the organization. It does not reset on a calendar month.
- The in-browser preview remains the root TypeScript app. This Python API is started separately on port 8000.

## Implementation status

| Phase | State |
| --- | --- |
| 1. Scaffold, schema, auth, dashboard, bot CRUD | Implemented and covered by pytest and Vitest |
| 2. Crawl, files, chunks, embeddings, Chroma, chat | Implemented. Chroma and hashing retrieval are tested. Neural embeddings and Ollama are optional |
| 3. Widget, snippet, playground, conversations, analytics | Implemented. Widget file is checked for a public bot id. Browser embed was not exercised against a third-party site |
| 4. SQL connectors, Shopify and WooCommerce hosts, order lookup, admin | SQL path and admin are tested. Live Shopify and WooCommerce calls are not |
| 5. Security checks, tests, docs, Docker and CI | Tests pass locally. Workflows are in `.github/workflows` at the repo root so GitHub will run them |
