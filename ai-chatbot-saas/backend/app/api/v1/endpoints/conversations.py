"""Authenticated conversation history."""

import uuid

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import current_user, organization_id
from app.core.exceptions import NotFoundError
from app.db.database import get_db
from app.db.models import Conversation, Message, User
from app.services.bot_service import require_member

router = APIRouter(prefix="/conversations", tags=["conversations"])


@router.get("")
def list_conversations(org_id: uuid.UUID = Depends(organization_id), db: Session = Depends(get_db), user: User = Depends(current_user)) -> dict:
    require_member(db, org_id, user)
    rows = db.scalars(select(Conversation).where(Conversation.organization_id == org_id).order_by(Conversation.created_at.desc())).all()
    return {
        "data": [
            {"id": str(row.id), "bot_id": str(row.bot_id), "visitor_id": row.visitor_id, "created_at": str(row.created_at)}
            for row in rows
        ]
    }


@router.get("/{conversation_id}")
def get_conversation(
    conversation_id: uuid.UUID,
    org_id: uuid.UUID = Depends(organization_id),
    db: Session = Depends(get_db),
    user: User = Depends(current_user),
) -> dict:
    require_member(db, org_id, user)
    row = db.get(Conversation, conversation_id)
    if row is None or row.organization_id != org_id:
        raise NotFoundError("Conversation not found")
    messages = db.scalars(select(Message).where(Message.conversation_id == row.id).order_by(Message.created_at.asc())).all()
    return {
        "data": {
            "id": str(row.id),
            "bot_id": str(row.bot_id),
            "messages": [
                {
                    "id": str(message.id),
                    "role": message.role,
                    "content": message.content,
                    "citations": message.citations,
                    "unanswered": message.unanswered,
                }
                for message in messages
            ],
        }
    }
