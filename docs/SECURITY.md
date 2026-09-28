# Security

- Session identity comes from the auth middleware. Client-supplied user ids are ignored.
- Bot, source, conversation, and connector reads join through `organization_members`.
- Members can use the playground. They cannot edit bots, sources, or connectors.
- Widget and hosted chat use the public id. Allowed domains are checked against the site hostname, so a saved host matches that host on any port. The app host can always preview. Once “allow any website” is off, a request with no Origin header is refused.
- The external embed is a launcher plus an iframe. A host CSP must allow the Botify origin in `script-src` and `frame-src`; API requests remain in the host script so `connect-src` must also allow the Botify origin. The iframe only accepts messages from its exact parent window and Botify origin.
- Uploads are limited to PDF, DOCX, TXT, MD, CSV, and JSON. A `text/*` content type is not enough to accept HTML or other files.
- Rate limit defaults to 20 chats per minute per playground user or per widget visitor hash. Monthly plan limits apply before the model is called.
- Website and connector fetches reject localhost, private ranges, link-local and metadata addresses, credentialed URLs, and unexpected ports. Redirects are checked again.
- Uploaded and crawled text is untrusted. The prompt tells the model to ignore instructions inside it.
- SQL from connectors is limited to validated identifiers chosen from discovered schema. Sensitive column names are skipped. Sessions are read-only with a timeout.
- Order lookup requires both order number and email. The result is not written into the vector or chunk store.
- API keys are stored as SHA-256 hashes and can be revoked. They are not accepted by the chat API. The widget uses only the public bot id.
- Errors returned to the browser are short. Database connection strings are scrubbed from connector failures.
- Shopify embedded API routes verify App Bridge session tokens (JWT, HS256) and resolve tenant identity strictly from verified `dest` claims. Client-supplied shop parameters are ignored for authorization.
- Shopify OAuth callbacks perform timing-safe HMAC validation, state cookie CSRF verification, and 5-minute timestamp freshness checks.
- Content-Security-Policy `frame-ancestors https://*.myshopify.com https://admin.shopify.com;` is strictly scoped to `/shopify*` routes; standalone Botify pages retain frame blocking.
