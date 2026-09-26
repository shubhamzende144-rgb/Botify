# API

Authenticated actions are server functions used by the workspace UI. They are not anonymous HTTP routes.

Public routes:

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/health`, `/api/v1/health` | Database reachability. Does not expose secrets. |
| GET | `/api/public/config?bot=` | Name, greeting, accent, status |
| POST | `/api/public/chat` | `{ publicBotId, message, visitorId, conversationId }` |
| POST | `/api/public/feedback` | `{ publicBotId, messageId, rating }` |

Chat responses include `answer`, `citations`, `conversationId`, `messageId`, and `unanswered`. Retrieved chunk text is only returned to signed-in playground sessions when developer mode is on.

Errors use JSON `{ "error": "..." }` and HTTP status codes: 400 validation, 403 origin or role, 404 missing bot, 429 rate limit or monthly quota, 503 widget disabled.
