# Integrations

Save a connector from Install. The secret is encrypted and is not returned to the browser.

| Provider | Secret | What sync stores |
| --- | --- | --- |
| PostgreSQL / Supabase | connection string | Selected table rows as text, capped |
| MySQL | `mysql://` connection string | Same, read-only |
| Custom API | optional Authorization value and path | JSON products or `data` arrays |
| Shopify | admin access token and `store.myshopify.com` | Product title, description, price, inventory |
| WooCommerce | consumer key and secret | Product name, price, stock, description |

Test checks the connection. Discover lists tables for databases. Sync replaces that connector’s catalog source.

Order lookup works for Shopify and WooCommerce only, and only when the email on the order matches. Private customer fields are not indexed.
