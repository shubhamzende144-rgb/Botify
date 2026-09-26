# Architecture

Botify is a multi-tenant website chatbot. An organization owns bots. A bot owns sources, chunks, conversations, and encrypted connector credentials. Visitors talk to a public bot id. That id is not a secret.

```text
React dashboard  --->  FastAPI /api/v1  --->  PostgreSQL or SQLite
widget.js        --->  public chat API  --->  vector store (SQLite cosine or Chroma)
                                         --->  extractive answers, or Ollama when configured
```

Tenant checks happen in the API from the authenticated user and `X-Organization-Id`. Public chat resolves only `public_id`, then filters vectors by `organization_id` and `bot_id`.

The repository also contains the earlier Keel preview app at the workspace root. That app is the in-browser product. This folder is the Python and React split requested for the SaaS layout.
