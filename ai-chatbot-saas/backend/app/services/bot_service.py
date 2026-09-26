"""Bot CRUD scoped to an organization."""

from __future__ import annotations

import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.exceptions import ForbiddenError, NotFoundError
from app.db.models import AuditLog, Bot, BotDomain, OrganizationMember, User
from app.db.repositories import bot_for_org, membership
from app.utils.ids import public_id


WRITE_ROLES = {"owner", "admin"}


def require_member(db: Session, organization_id: uuid.UUID, user: User, write: bool = False) -> OrganizationMember:
    row = membership(db, organization_id, user.id)
    if row is None:
        raise ForbiddenError("You are not a member of this organization")
    if write and row.role not in WRITE_ROLES:
        raise ForbiddenError("This action requires an owner or admin")
    return row


def require_bot(db: Session, organization_id: uuid.UUID, bot_id: uuid.UUID, user: User, write: bool = False) -> Bot:
    require_member(db, organization_id, user, write)
    bot = bot_for_org(db, organization_id, bot_id)
    if bot is None:
        raise NotFoundError("Bot not found")
    return bot


def create_bot(db: Session, organization_id: uuid.UUID, user: User, data: dict) -> Bot:
    require_member(db, organization_id, user, write=True)
    bot = Bot(organization_id=organization_id, public_id=public_id(), **data)
    db.add(bot)
    db.flush()
    db.add(AuditLog(organization_id=organization_id, actor_id=user.id, action="bot.create", target=str(bot.id)))
    db.commit()
    db.refresh(bot)
    return bot


def list_bots(db: Session, organization_id: uuid.UUID, user: User) -> list[Bot]:
    require_member(db, organization_id, user)
    return list(db.scalars(select(Bot).where(Bot.organization_id == organization_id).order_by(Bot.created_at.desc())))


def update_bot(db: Session, organization_id: uuid.UUID, bot_id: uuid.UUID, user: User, data: dict) -> Bot:
    bot = require_bot(db, organization_id, bot_id, user, write=True)
    domains = data.pop("domains", None)
    for key, value in data.items():
        if value is not None:
            setattr(bot, key, value)
    if domains is not None:
        bot.domains.clear()
        db.flush()
        for domain in domains:
            cleaned = domain.strip().lower()
            if cleaned:
                db.add(BotDomain(bot_id=bot.id, domain=cleaned))
    db.add(AuditLog(organization_id=organization_id, actor_id=user.id, action="bot.update", target=str(bot.id)))
    db.commit()
    db.refresh(bot)
    return bot


def delete_bot(db: Session, organization_id: uuid.UUID, bot_id: uuid.UUID, user: User) -> None:
    bot = require_bot(db, organization_id, bot_id, user, write=True)
    db.delete(bot)
    db.add(AuditLog(organization_id=organization_id, actor_id=user.id, action="bot.delete", target=str(bot_id)))
    db.commit()
