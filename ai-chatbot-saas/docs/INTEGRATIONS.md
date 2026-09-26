# Integrations

Create a connector with `POST /api/v1/bots/{bot_id}/integrations`.

```json
{
  "provider": "postgresql",
  "config": {
    "order_table": "orders",
    "tables": { "orders": ["order_number", "email", "status"] }
  },
  "secrets": { "database_url": "postgresql+psycopg://readonly:password@host:5432/shop" }
}
```

`secrets` is encrypted. The response says `"secrets": "stored"` and does not echo the URL.

Supported providers: `postgresql`, `mysql`, `supabase` (a Postgres URL), `rest` (base URL is checked for SSRF), `shopify`, `woocommerce`.

Order lookup, including from chat, runs only when both an order number and an email are present. A matching row is returned. A mismatched email returns nothing. Order rows are not copied into the vector index.

Shopify product fetch and WooCommerce product fetch exist as client functions. They are not scheduled. Catalog text can be indexed with the ingestion service once a sync job supplies it. There is no live store connection in the test suite beyond host checks and the SQL template.

MySQL needs a SQLAlchemy driver such as `mysql+pymysql` installed in the environment. It is not in the default requirements.
