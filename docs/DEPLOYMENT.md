# Deployment

The app deploys as a single web service with Postgres.

Server-only configuration, injected by the host, never committed:

- `DATABASE_URL`
- `XAI_API_KEY` for Grok answers (the default)
- `LLM_PROVIDER=llama`, `LLAMA_API_KEY`, `LLAMA_API_BASE`, and `LLM_MODEL` only when answers should come from the Llama API instead of Grok
- `LLM_PROVIDER=openai`, `OPENAI_COMPATIBLE_API_BASE`, `OPENAI_COMPATIBLE_API_KEY`, and `OPENAI_COMPATIBLE_MODEL` for an explicitly selected OpenAI-compatible `/chat/completions` provider
- `ENCRYPTION_KEY` optional 32-byte base64 key for connector secrets
- `SHOPIFY_API_KEY`, `SHOPIFY_API_SECRET`, `SHOPIFY_APP_URL`, `SHOPIFY_SCOPES` (default `read_products`), and `SHOPIFY_API_VERSION` (default `2025-01`) for Shopify Embedded App OAuth & session verification
- `VECTOR_STORE` optional. Leave unset for BM25. Set `chroma` with `CHROMA_HOST` or `CHROMA_PERSIST_DIRECTORY` to use the optional vector index. Embeddings stay hashing unless `EMBEDDING_PROVIDER=http`.
- Auth client settings provided by the platform

Do not prefix those with `VITE_`. The browser only needs the public origin of this app, which the widget reads from its own script URL.

`npm run build` compiles the Vercel output, copies the embedded Postgres runtime next to that server bundle, and applies SQL migrations when `DATABASE_URL` is set. A host without `DATABASE_URL` uses that embedded database. Production should set `DATABASE_URL`.

## Render

Use one web service from this repository. Do not add a second backend.

- Build command: `npm run build:render`
- Start command: `npm start`

`build:render` sets `NITRO_PRESET=render-com`, which is Nitro's Node server preset for Render (`node-server` plus static files). The default `npm run build` stays on the Vercel preset. `npm start` applies pending SQL migrations when `DATABASE_URL` is set, then listens on `0.0.0.0` and Render's `PORT`.

Set these on the Render service, not in Git and not as `VITE_` variables:

- `DATABASE_URL` — Render Postgres connection string
- `BETTER_AUTH_URL` — exactly `https://botify-x03q.onrender.com` (no path, no trailing slash)
- `BETTER_AUTH_SECRET` — a long random session secret
- `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` — Google Cloud web client. The authorized redirect URI is `https://botify-x03q.onrender.com/api/auth/callback/google`. Google does not use the Grok broker.
- `XAI_API_KEY` while Grok is the provider
- `LLM_PROVIDER=llama`, `LLAMA_API_KEY`, `LLAMA_API_BASE`, and `LLM_MODEL` only when answers should come from Llama

Leave `LLM_PROVIDER` unset to keep Grok. `VITE_AUTH_ENABLED` does not need to be set; auth stays on unless it is exactly `false`.

Health: `GET /health` returns database status and whether answer generation is configured.

Widget file: `public/widget.js`, served at `/widget.js`. Paste the Install snippet on the customer site. Lock allowed websites before going live.
