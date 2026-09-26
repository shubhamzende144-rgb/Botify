# Deployment

The app deploys as a single web service with Postgres.

Server-only configuration, injected by the host, never committed:

- `DATABASE_URL`
- `XAI_API_KEY` for grounded answers
- `ENCRYPTION_KEY` optional 32-byte base64 key for connector secrets
- Auth client settings provided by the platform

Do not prefix those with `VITE_`. The browser only needs the public origin of this app, which the widget reads from its own script URL.

`npm run build` compiles the app, copies the embedded Postgres runtime next to the server bundle, and applies SQL migrations when `DATABASE_URL` is set. A host without `DATABASE_URL` uses that embedded database. Production should set `DATABASE_URL`.

Health: `GET /health` returns database status and whether answer generation is configured.

Widget file: `public/widget.js`, served at `/widget.js`. Paste the Install snippet on the customer site. Lock allowed websites before going live.
