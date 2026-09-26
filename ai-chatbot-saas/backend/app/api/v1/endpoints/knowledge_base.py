"""Knowledge base summary for a bot."""

import uuid

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.deps import current_user, organization_id
from app.db.database import get_db
from app.db.models import Chunk, DataSource, User
from app.services.bot_service import require_bot

router = APIRouter(tags=["knowledge"])


@router.get("/bots/{bot_id}/knowledge")
def knowledge(bot_id: uuid.UUID, org_id: uuid.UUID = Depends(organization_id), db: Session = Depends(get_db), user: User = Depends(current_user)) -> dict:
    bot = require_bot(db, org_id, bot_id, user)
    sources = db.scalar(select(func.count()).select_from(DataSource).where(DataSource.bot_id == bot.id)) or 0
    ready = db.scalar(
        select(func.count()).select_from(DataSource).where(DataSource.bot_id == bot.id, DataSource.status == "ready")
    ) or 0
    errors = db.scalar(
        select(func.count()).select_from(DataSource).where(DataSource.bot_id == bot.id, DataSource.status == "error")
    ) or 0
    chunks = db.scalar(select(func.count()).select_from(Chunk).where(Chunk.bot_id == bot.id)) or 0
    return {"data": {"bot_id": str(bot.id), "sources": sources, "ready": ready, "errors": errors, "chunks": chunks}}
