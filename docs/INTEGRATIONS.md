# Integrations

Save a connector from Install. The secret is encrypted and is not returned to the browser.

| Provider | Secret | What sync stores |
| --- | --- | --- |
| PostgreSQL / Supabase | connection string | Selected table rows as text, capped |
| MySQL | `mysql://` connection string | Same, read-only |
| Custom API | optional Authorization value and path | JSON products or `data` arrays |
| Shopify (Manual) | admin access token and `store.myshopify.com` | Product title, description, price, inventory |
| Shopify (Embedded App) | OAuth authorization code flow (`read_products`) | Automatic store linking, App Bridge JWT session verification, product sync |
| WooCommerce | consumer key and secret | Product name, price, stock, description |

Test checks the connection. Discover lists tables for databases. Sync replaces that connector’s catalog source.

### Shopify Embedded App Integration

1. **OAuth Flow**: Initiated via `/api/shopify/auth?shop=store.myshopify.com`. Verifies domain format, sets a signed state cookie, and redirects to Shopify consent. Callback `/api/shopify/callback` validates timestamp and timing-safe HMAC signature before exchanging code for an offline access token.
2. **App Bridge Session Verification**: Embedded `/shopify` routes authenticate API calls via `Authorization: Bearer <session-token>`, cryptographically verified using `SHOPIFY_API_SECRET` and `SHOPIFY_API_KEY`.
3. **Webhooks & Revocation**: Handled at `/api/shopify/webhooks` with Base64 HMAC validation (`X-Shopify-Hmac-Sha256`). `app/uninstalled` revokes access tokens and marks the store disconnected.

Order lookup works for Shopify and WooCommerce only, and only when the email on the order matches. Private customer fields are not indexed.
