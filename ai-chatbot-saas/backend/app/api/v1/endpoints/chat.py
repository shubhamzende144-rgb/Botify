"""Public chat. The path uses the public bot id, never a secret."""

from typing import Annotated

from fastapi import APIRouter, Depends, Header, Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.exceptions import NotFoundError
from app.db.database import get_db
from app.db.models import Bot
from app.schemas import ChatIn, FeedbackIn
from app.services import chat_service

router = APIRouter(tags=["chat"])


@router.get("/chat/{public_bot_id}/config")
def config(public_bot_id: str, db: Session = Depends(get_db)) -> dict:
    bot = db.scalar(select(Bot).where(Bot.public_id == public_bot_id))
    if bot is None:
        raise NotFoundError("Bot not found")
    return {
        "data": {
            "public_id": bot.public_id,
            "name": bot.name,
            "greeting": bot.greeting,
            "color": bot.primary_color,
            "status": bot.status,
        }
    }


@router.post("/chat/{public_bot_id}")
def chat(
    public_bot_id: str,
    body: ChatIn,
    request: Request,
    db: Session = Depends(get_db),
    origin: Annotated[str | None, Header()] = None,
) -> dict:
    result = chat_service.chat(
        db,
        public_bot_id,
        body.message,
        body.visitor_id,
        body.conversation_id,
        origin,
        request.client.host if request.client else "unknown",
    )
    return {"data": result}


@router.post("/chat/{public_bot_id}/feedback")
def feedback(public_bot_id: str, body: FeedbackIn, db: Session = Depends(get_db)) -> dict:
    chat_service.add_feedback(db, public_bot_id, body.message_id, body.rating, body.comment)
    return {"data": {"ok": True}}
