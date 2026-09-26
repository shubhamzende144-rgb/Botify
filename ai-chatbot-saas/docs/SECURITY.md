# Security

- Passwords are hashed with PBKDF2-HMAC-SHA256. Sessions are HS256 JWTs. Logout revokes the token id in the API process. Restarting the process forgets that revocation list. Use a shared store before horizontal scaling.
- `JWT_SECRET` and `ENCRYPTION_KEY` are required for real deployments. Connector secrets are Fernet-encrypted and are not returned by the API.
- Every organization query checks membership. A user who is not a member gets 403, including platform admins who are not members of that organization. Platform admin routes are separate.
- Website fetches block localhost, private and link-local addresses, metadata hostnames, credentialed URLs, and ports other than 80 and 443. Redirects are checked again.
- SQL connectors only run two templates: a limited select, and an order lookup that requires both order number and email. Identifiers must match `^[A-Za-z_][A-Za-z0-9_]*$`. The model does not write SQL.
- Shopify hosts must end in `.myshopify.com`. WooCommerce and REST base URLs go through the same public-URL check.
- Retrieved page text is untrusted. The Ollama prompt tells the model to ignore instructions inside it. The default extractive answer only returns sentences that share terms with the question, or the fixed "could not find" sentence.
- Allowed bot domains are enforced when the browser sends `Origin` and the bot has at least one domain.
- Rate limit defaults to 30 chats per public bot and client IP per minute.
- Reset tokens are stored hashed. They are returned by the API only when `EXPOSE_RESET_TOKENS=true`.

Not done: email delivery, durable token revocation, and Supabase login against a live project. `AUTH_PROVIDER=supabase` calls Supabase when URL and anon key are set, and still keeps a local password hash so the API session can be issued.
