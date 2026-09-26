# Keel

The in-browser app in this repository. The separated FastAPI, React, and widget project is in [ai-chatbot-saas/README.md](ai-chatbot-saas/README.md).

Multi-tenant website chatbot. A workspace owns bots, knowledge, conversations, and usage. Visitors get answers from that bot’s indexed pages and files, or a clear statement when the material does not contain the answer.

This app is the running product: React, TanStack Start, Postgres, and Grok. Retrieval is BM25 over chunk rows in Postgres. The embeddable widget calls the public bot id and never includes a secret.

## What you can do

- Sign in with email, Google, or X
- Create workspaces with owner, admin, and member roles
- Create, pause, and delete bots
- Add text, PDF, DOCX, TXT, MD, CSV, or a public website
- Test answers in the playground, with optional retrieved passages
- Install the widget and restrict domains
- Connect Postgres, Supabase, MySQL, a product API, Shopify, or WooCommerce
- Look up an order only when the order number and email match
- Review conversations, feedback, and usage
- Platform admin (first account): plans, flags, rate limits, ingestion errors

## Honest limits

- No separate vector database. Search is lexical BM25.
- Grok writes the answer when an API key is present. Without it, the playground shows the retrieved passages and says generation is unavailable.
- Password-reset email is not sent. Signed-in email users can change a password in Settings.
- Crawling blocks localhost, private addresses, metadata endpoints, credentialed URLs, and ports other than 80 and 443. `robots.txt` is respected. A blocked crawl is saved as an error on the source so the reason stays visible.
- Once a bot is locked to specific websites, the hostname must match. A saved host also matches that host on another port. Requests with no Origin header are refused. The app itself can still preview the bot.
- API keys are hashed and shown once. No route accepts them. The widget uses only the public bot id.
- Database connectors use explicit tables and columns. The model never writes SQL.
- Order records are not copied into the knowledge base.
- Scanned PDFs without a text layer cannot be indexed.
- Credential encryption uses `ENCRYPTION_KEY` when set (32-byte base64). Otherwise a key is created in the database. Prefer a dedicated key in production.

## Public HTTP

- `GET /health` and `GET /api/v1/health`
- `GET /api/public/config?bot=PUBLIC_ID`
- `POST /api/public/chat`
- `POST /api/public/feedback`

Widget:

```html
<script src="https://YOUR_DOMAIN/widget.js" data-bot-id="PUBLIC_BOT_ID" async></script>
```

Workspace actions use the signed-in session. Every query checks organization membership.

More detail is in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), [docs/API.md](docs/API.md), [docs/DATABASE.md](docs/DATABASE.md), [docs/SECURITY.md](docs/SECURITY.md), [docs/INTEGRATIONS.md](docs/INTEGRATIONS.md), and [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).
