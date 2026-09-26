# API

Base path: `/api/v1`. Authenticated routes need `Authorization: Bearer <token>` and `X-Organization-Id`.

| Method | Path | Auth |
| --- | --- | --- |
| POST | /api/v1/auth/signup | no |
| POST | /api/v1/auth/login | no |
| POST | /api/v1/auth/logout | yes |
| POST | /api/v1/auth/password-reset | no |
| POST | /api/v1/auth/password-reset/confirm | no |
| GET, PATCH | /api/v1/auth/me | yes |
| GET, POST | /api/v1/organizations | yes |
| POST | /api/v1/organizations/{id}/members | owner |
| GET, POST | /api/v1/bots | member / admin |
| GET, PATCH, DELETE | /api/v1/bots/{bot_id} | member / admin |
| POST | /api/v1/bots/{bot_id}/sources/website | admin |
| POST | /api/v1/bots/{bot_id}/sources/upload | admin |
| GET | /api/v1/bots/{bot_id}/sources | member |
| DELETE | /api/v1/sources/{source_id} | admin |
| POST | /api/v1/sources/{source_id}/reindex | admin |
| GET | /api/v1/bots/{bot_id}/knowledge | member |
| POST | /api/v1/chat/{public_bot_id} | public bot id |
| GET | /api/v1/chat/{public_bot_id}/config | public bot id |
| POST | /api/v1/chat/{public_bot_id}/feedback | public bot id |
| GET | /api/v1/conversations | member |
| GET | /api/v1/conversations/{id} | member |
| POST, GET | /api/v1/bots/{bot_id}/integrations | admin / member |
| DELETE | /api/v1/integrations/{id} | admin |
| POST | /api/v1/bots/{bot_id}/order-lookup | member |
| GET | /api/v1/bots/{bot_id}/analytics | member |
| GET | /api/v1/bots/{bot_id}/usage | member |
| GET | /api/v1/admin/users | platform admin |
| GET | /api/v1/admin/organizations | platform admin |
| GET | /api/v1/admin/health | platform admin |
| GET, POST | /api/v1/admin/flags | platform admin |
| GET | /health and /api/v1/health | public |

Errors use `{ "error": { "code", "message" } }`. Success uses `{ "data": ... }`.
