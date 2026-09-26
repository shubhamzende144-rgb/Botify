"""Public chat, conversations, feedback, and origin checks."""

from __future__ import annotations

import re
import uuid
from datetime import datetime, timezone
from urllib.parse import urlparse

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.exceptions import AppError, ForbiddenError, NotFoundError
from app.core.rate_limit import rate_limiter
from app.db.models import Bot, Conversation, Feedback, Message, Organization, UsageLog
from app.services.integration_service import lookup_order_for_bot
from app.services.rag_service import answer_question

_EMAIL = re.compile(r"[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}", re.I)
_ORDER = re.compile(r"\border(?:\s+number|\s+#|\s+no\.?)?\s*#?\s*([A-Z0-9-]{4,})", re.I)


def public_bot(db: Session, public_id: str) -> Bot:
    bot = db.scalar(select(Bot).where(Bot.public_id == public_id))
    if bot is None:
        raise NotFoundError("Bot not found")
    if bot.status != "active":
        raise AppError("bot_paused", "This bot is paused", 403)
    return bot


def assert_origin(bot: Bot, origin: str | None) -> None:
    domains = [row.domain for row in bot.domains]
    if not domains or not origin:
        return
    host = urlparse(origin).hostname or origin
    host = host.lower()
    if host not in domains and not any(host.endswith("." + domain) for domain in domains):
        raise ForbiddenError("This origin is not allowed for the bot")


def chat(db: Session, public_id: str, message: str, visitor_id: str, conversation_id: uuid.UUID | None, origin: str | None, rate_key: str) -> dict:
    bot = public_bot(db, public_id)
    assert_origin(bot, origin)
    org = db.get(Organization, bot.organization_id)
    month_start = datetime.now(timezone.utc).replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    used = db.scalar(
        select(func.count())
        .select_from(UsageLog)
        .where(
            UsageLog.organization_id == bot.organization_id,
            UsageLog.kind == "chat",
            UsageLog.created_at >= month_start,
        )
    ) or 0
    if org is not None and used >= org.monthly_message_quota:
        raise AppError("quota_exceeded", "This workspace has reached its message quota", 402)
    rate_limiter.check(f"{bot.public_id}:{rate_key}")
    conversation = None
    if conversation_id:
        conversation = db.get(Conversation, conversation_id)
        if conversation is None or conversation.bot_id != bot.id:
            raise NotFoundError("Conversation not found")
    if conversation is None:
        conversation = Conversation(organization_id=bot.organization_id, bot_id=bot.id, visitor_id=visitor_id or "visitor")
        db.add(conversation)
        db.flush()
    user_message = Message(conversation_id=conversation.id, organization_id=bot.organization_id, role="user", content=message)
    db.add(user_message)
    prior = db.scalars(
        select(Message).where(Message.conversation_id == conversation.id).order_by(Message.created_at.asc())
    ).all()
    history = [{"role": row.role, "content": row.content} for row in prior if row.role in {"user", "assistant"}][-8:]
    order = _maybe_order(db, bot, message)
    if order is not None:
        answer, citations, unanswered = order
    else:
        answer, citations, unanswered = answer_question(db, bot, message, history)
    assistant = Message(
        conversation_id=conversation.id,
        organization_id=bot.organization_id,
        role="assistant",
        content=answer,
        citations=citations,
        unanswered=unanswered,
    )
    db.add(assistant)
    db.add(UsageLog(organization_id=bot.organization_id, bot_id=bot.id, kind="chat", tokens=len(message.split()) + len(answer.split())))
    db.commit()
    db.refresh(assistant)
    return {
        "conversation_id": str(conversation.id),
        "message_id": str(assistant.id),
        "answer": answer,
        "citations": citations,
        "unanswered": unanswered,
    }


def _maybe_order(db: Session, bot: Bot, message: str) -> tuple[str, list, bool] | None:
    email_match = _EMAIL.search(message)
    order_match = _ORDER.search(message)
    if email_match and order_match:
        result = lookup_order_for_bot(db, bot, order_match.group(1), email_match.group(0))
        if result is None:
            return "I could not find an order matching that number and email.", [], True
        return (
            f"Order {result.get('order_number')} is {result.get('status') or result.get('financial_status') or 'on file'}.",
            [],
            False,
        )
    if email_match or order_match:
        return "To check an order, send both the order number and the email on the order.", [], False
    return None


def add_feedback(db: Session, public_id: str, message_id: uuid.UUID, rating: str, comment: str) -> None:
    bot = public_bot(db, public_id)
    message = db.get(Message, message_id)
    if message is None or message.organization_id != bot.organization_id:
        raise NotFoundError("Message not found")
    db.add(Feedback(organization_id=bot.organization_id, message_id=message.id, rating=rating, comment=comment[:1000]))
    db.commit()
