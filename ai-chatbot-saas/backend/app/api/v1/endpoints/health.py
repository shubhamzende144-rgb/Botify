"""Liveness for the versioned API."""

from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.db.database import get_db
from app.services.embedding_service import get_embedder
from app.services.vector_store_service import get_vector_store

router = APIRouter(tags=["health"])


@router.get("/health")
def health(db: Session = Depends(get_db)) -> dict:
    db.execute(text("SELECT 1"))
    settings = get_settings()
    return {
        "data": {
            "status": "ok",
            "auth_provider": settings.auth_provider,
            "llm_provider": settings.llm_provider,
            "embedding_provider": get_embedder().provider,
            "vector_store": get_vector_store().name(),
            "llama_configured": bool(settings.llama_api_key),
            "supabase_configured": bool(settings.supabase_url and settings.supabase_anon_key),
        }
    }
