"""Query helpers scoped by organization."""

from __future__ import annotations

import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.models import Bot, DataSource, IntegrationCredential, OrganizationMember


def membership(db: Session, organization_id: uuid.UUID, user_id: uuid.UUID) -> OrganizationMember | None:
    return db.scalar(
        select(OrganizationMember).where(
            OrganizationMember.organization_id == organization_id,
            OrganizationMember.user_id == user_id,
        )
    )


def bot_for_org(db: Session, organization_id: uuid.UUID, bot_id: uuid.UUID) -> Bot | None:
    return db.scalar(select(Bot).where(Bot.id == bot_id, Bot.organization_id == organization_id))


def source_for_org(db: Session, organization_id: uuid.UUID, source_id: uuid.UUID) -> DataSource | None:
    return db.scalar(select(DataSource).where(DataSource.id == source_id, DataSource.organization_id == organization_id))


def integration_for_org(db: Session, organization_id: uuid.UUID, integration_id: uuid.UUID) -> IntegrationCredential | None:
    return db.scalar(
        select(IntegrationCredential).where(
            IntegrationCredential.id == integration_id,
            IntegrationCredential.organization_id == organization_id,
        )
    )
