"""CORS for the dashboard and for widgets on customer sites.

Dashboard routes only answer origins listed in ALLOWED_ORIGINS.
Public chat routes echo the caller origin and do not allow credentials.
The bot's own domain list still decides whether a message is accepted.
"""

from collections.abc import Iterable

from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import JSONResponse, Response

_PUBLIC_EXACT = {"/health", "/api/v1/health", "/widget.js"}


def is_public_path(path: str) -> bool:
    return path in _PUBLIC_EXACT or path.startswith("/api/v1/chat/")


class OriginPolicyMiddleware(BaseHTTPMiddleware):
    def __init__(self, app, origins: Iterable[str]) -> None:
        super().__init__(app)
        self.origins = {item.rstrip("/") for item in origins if item}

    def _allowed(self, origin: str | None, path: str) -> bool:
        if not origin:
            return False
        if is_public_path(path):
            return True
        return origin.rstrip("/") in self.origins

    async def dispatch(self, request: Request, call_next):
        origin = request.headers.get("origin")
        public = is_public_path(request.url.path)
        allowed = self._allowed(origin, request.url.path)
        if request.method == "OPTIONS" and origin:
            if not allowed:
                return JSONResponse(
                    status_code=403,
                    content={"error": {"code": "origin_denied", "message": "Origin is not allowed"}},
                )
            headers = {
                "Access-Control-Allow-Origin": origin,
                "Vary": "Origin",
                "Access-Control-Allow-Methods": "GET, POST, PATCH, DELETE, OPTIONS",
                "Access-Control-Allow-Headers": "Authorization, Content-Type, X-Organization-Id",
                "Access-Control-Max-Age": "600",
            }
            if not public:
                headers["Access-Control-Allow-Credentials"] = "true"
            return Response(status_code=204, headers=headers)
        response = await call_next(request)
        if allowed and origin:
            response.headers["Access-Control-Allow-Origin"] = origin
            response.headers["Vary"] = "Origin"
            if not public:
                response.headers["Access-Control-Allow-Credentials"] = "true"
        return response
