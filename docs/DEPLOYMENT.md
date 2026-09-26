# Deployment

The app deploys as a single web service with Postgres.

Server-only configuration, injected by the host, never committed:

- `DATABASE_URL`
- `XAI_API_KEY` for grounded answers
- `ENCRYPTION_KEY` optional 32-byte base64 key for connector secrets
- Auth client settings provided by the platform

Do not prefix those with `VITE_`. The browser only needs the public origin of this app, which the widget reads from its own script URL.

`npm run build` compiles the app and applies SQL migrations when `DATABASE_URL` is set. Preview without that variable uses embedded Postgres and the same migration files.

Widget file: `public/widget.js`, served at `/widget.js`.
