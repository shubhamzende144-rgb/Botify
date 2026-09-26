"""Conversation counts, unanswered questions, and token usage."""

from __future__ import annotations

import uuid

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.db.models import Conversation, Feedback, Message, UsageLog, User
from app.services.bot_service import require_bot


def bot_analytics(db: Session, organization_id: uuid.UUID, bot_id: uuid.UUID, user: User) -> dict:
    require_bot(db, organization_id, bot_id, user)
    conversations = db.scalar(select(func.count()).select_from(Conversation).where(Conversation.bot_id == bot_id)) or 0
    messages = db.scalar(
        select(func.count())
        .select_from(Message)
        .join(Conversation, Conversation.id == Message.conversation_id)
        .where(Conversation.bot_id == bot_id, Message.role == "user")
    ) or 0
    unanswered = db.scalar(
        select(func.count())
        .select_from(Message)
        .join(Conversation, Conversation.id == Message.conversation_id)
        .where(Conversation.bot_id == bot_id, Message.role == "assistant", Message.unanswered.is_(True))
    ) or 0
    tokens = db.scalar(select(func.coalesce(func.sum(UsageLog.tokens), 0)).where(UsageLog.bot_id == bot_id)) or 0
    feedback = db.scalar(
        select(func.count())
        .select_from(Feedback)
        .join(Message, Message.id == Feedback.message_id)
        .join(Conversation, Conversation.id == Message.conversation_id)
        .where(Conversation.bot_id == bot_id)
    ) or 0
    return {
        "conversations": conversations,
        "messages": messages,
        "unanswered": unanswered,
        "tokens": int(tokens),
        "feedback": feedback,
    }


def usage(db: Session, organization_id: uuid.UUID, bot_id: uuid.UUID, user: User) -> dict:
    stats = bot_analytics(db, organization_id, bot_id, user)
    return {"bot_id": str(bot_id), "tokens": stats["tokens"], "messages": stats["messages"]}
