"""FastAPI application."""

from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse

from app.api.v1.router import api_router
from app.core.config import get_settings
from app.core.cors import OriginPolicyMiddleware
from app.core.exceptions import AppError
from app.core.logging import configure_logging
from app.core.production import production_blockers
from app.db.database import init_db


def widget_file() -> Path | None:
    here = Path(__file__).resolve()
    candidates = [
        here.parents[2] / "widget" / "dist" / "widget.js",
        Path("/app/static/widget.js"),
    ]
    for path in candidates:
        if path.is_file():
            return path
    return None


@asynccontextmanager
async def lifespan(_app: FastAPI):
    configure_logging()
    blockers = production_blockers(get_settings())
    if blockers:
        raise RuntimeError("Production configuration is incomplete: " + "; ".join(blockers))
    init_db()
    yield


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(title=settings.app_name, lifespan=lifespan)
    app.add_middleware(OriginPolicyMiddleware, origins=settings.origin_list)

    @app.exception_handler(AppError)
    async def app_error(_request: Request, exc: AppError) -> JSONResponse:
        return JSONResponse(status_code=exc.status_code, content={"error": {"code": exc.code, "message": exc.message}})

    @app.exception_handler(RequestValidationError)
    async def validation_error(_request: Request, exc: RequestValidationError) -> JSONResponse:
        return JSONResponse(status_code=422, content={"error": {"code": "invalid_request", "message": "Request validation failed"}})

    @app.get("/health")
    def root_health() -> dict:
        return {"data": {"status": "ok"}}

    @app.get("/widget.js")
    def widget_script():
        path = widget_file()
        if path is None:
            return JSONResponse(
                status_code=404,
                content={"error": {"code": "missing_widget", "message": "Widget file is not published"}},
            )
        return FileResponse(
            path,
            media_type="application/javascript",
            headers={"cache-control": "public, max-age=300"},
        )

    app.include_router(api_router, prefix="/api/v1")
    return app


app = create_app()
