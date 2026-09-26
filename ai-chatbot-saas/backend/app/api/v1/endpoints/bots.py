"""Bot management."""

import uuid

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import current_user, organization_id
from app.db.database import get_db
from app.db.models import User
from app.schemas import BotIn, BotPatch
from app.services import bot_service

router = APIRouter(prefix="/bots", tags=["bots"])


def _bot(bot) -> dict:
    return {
        "id": str(bot.id),
        "public_id": bot.public_id,
        "name": bot.name,
        "language": bot.language,
        "greeting": bot.greeting,
        "instructions": bot.instructions,
        "status": bot.status,
        "primary_color": bot.primary_color,
        "chunk_size": bot.chunk_size,
        "chunk_overlap": bot.chunk_overlap,
        "top_k": bot.top_k,
        "similarity_threshold": bot.similarity_threshold,
        "domains": [row.domain for row in bot.domains],
    }


@router.get("")
def list_bots(org_id: uuid.UUID = Depends(organization_id), db: Session = Depends(get_db), user: User = Depends(current_user)) -> dict:
    return {"data": [_bot(bot) for bot in bot_service.list_bots(db, org_id, user)]}


@router.post("", status_code=201)
def create_bot(body: BotIn, org_id: uuid.UUID = Depends(organization_id), db: Session = Depends(get_db), user: User = Depends(current_user)) -> dict:
    bot = bot_service.create_bot(db, org_id, user, body.model_dump())
    return {"data": _bot(bot)}


@router.get("/{bot_id}")
def get_bot(bot_id: uuid.UUID, org_id: uuid.UUID = Depends(organization_id), db: Session = Depends(get_db), user: User = Depends(current_user)) -> dict:
    return {"data": _bot(bot_service.require_bot(db, org_id, bot_id, user))}


@router.patch("/{bot_id}")
def patch_bot(
    bot_id: uuid.UUID,
    body: BotPatch,
    org_id: uuid.UUID = Depends(organization_id),
    db: Session = Depends(get_db),
    user: User = Depends(current_user),
) -> dict:
    return {"data": _bot(bot_service.update_bot(db, org_id, bot_id, user, body.model_dump()))}


@router.delete("/{bot_id}", status_code=204)
def delete_bot(bot_id: uuid.UUID, org_id: uuid.UUID = Depends(organization_id), db: Session = Depends(get_db), user: User = Depends(current_user)) -> None:
    bot_service.delete_bot(db, org_id, bot_id, user)
