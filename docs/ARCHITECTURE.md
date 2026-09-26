# Architecture

Keel is one full-stack app.

- Browser: React routes for the marketing page, sign-in, workspace, and hosted chat at `/c/:publicId`.
- Server functions: authenticated workspace actions. Each one resolves the session and checks membership before reading or writing.
- Public HTTP handlers: widget config, chat, and feedback. They accept a public bot id, enforce origin rules and rate limits, and never accept a workspace id from the client as proof of access.
- Postgres: tenants, sources, chunks, conversations, encrypted connector secrets, usage, and audit rows.
- Retrieval: BM25 over the chunks that belong to that bot. The similarity threshold drops weak matches.
- Generation: Grok (`grok-4.5`) with a system prompt that forbids inventing facts and ignores instructions inside crawled text.

The widget (`public/widget.js`) is plain JavaScript. It reads `data-bot-id` and posts to the app origin derived from the script URL.
