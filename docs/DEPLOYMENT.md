# Deployment

The app deploys as a single web service with Postgres.

Server-only configuration, injected by the host, never committed:

- `DATABASE_URL`
- `XAI_API_KEY` for Grok answers (the default)
- `LLM_PROVIDER=llama`, `LLAMA_API_KEY`, `LLAMA_API_BASE`, and `LLM_MODEL` only when answers should come from the Llama API instead of Grok
- `ENCRYPTION_KEY` optional 32-byte base64 key for connector secrets
- `VECTOR_STORE` optional. Leave unset for BM25. Set `chroma` with `CHROMA_HOST` or `CHROMA_PERSIST_DIRECTORY` to use the optional vector index. Embeddings stay hashing unless `EMBEDDING_PROVIDER=http`.
- Auth client settings provided by the platform

Do not prefix those with `VITE_`. The browser only needs the public origin of this app, which the widget reads from its own script URL.

`npm run build` compiles the app, copies the embedded Postgres runtime next to the server bundle, and applies SQL migrations when `DATABASE_URL` is set. A host without `DATABASE_URL` uses that embedded database. Production should set `DATABASE_URL`.

Health: `GET /health` returns database status and whether answer generation is configured.

Widget file: `public/widget.js`, served at `/widget.js`. Paste the Install snippet on the customer site. Lock allowed websites before going live.
