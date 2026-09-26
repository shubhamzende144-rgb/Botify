"""Platform admin views. Callers must already be platform admins."""

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.db.models import Bot, DataSource, FeatureFlag, Organization, UsageLog, User
from app.services.embedding_service import get_embedder
from app.services.vector_store_service import get_vector_store


def users(db: Session) -> list[dict]:
    rows = db.scalars(select(User).order_by(User.created_at.desc())).all()
    return [{"id": str(row.id), "email": row.email, "full_name": row.full_name, "is_platform_admin": row.is_platform_admin} for row in rows]


def organizations(db: Session) -> list[dict]:
    rows = db.scalars(select(Organization).order_by(Organization.created_at.desc())).all()
    return [{"id": str(row.id), "name": row.name, "plan": row.plan, "quota": row.monthly_message_quota} for row in rows]


def health(db: Session) -> dict:
    return {
        "status": "ok",
        "users": db.scalar(select(func.count()).select_from(User)) or 0,
        "organizations": db.scalar(select(func.count()).select_from(Organization)) or 0,
        "bots": db.scalar(select(func.count()).select_from(Bot)) or 0,
        "sources": db.scalar(select(func.count()).select_from(DataSource)) or 0,
        "chat_events": db.scalar(select(func.count()).select_from(UsageLog).where(UsageLog.kind == "chat")) or 0,
        "vector_store": get_vector_store().name(),
        "embedding_provider": get_embedder().provider,
        "errors": db.scalar(select(func.count()).select_from(DataSource).where(DataSource.status == "error")) or 0,
    }


def set_flag(db: Session, key: str, enabled: bool, description: str) -> FeatureFlag:
    row = db.scalar(select(FeatureFlag).where(FeatureFlag.key == key))
    if row is None:
        row = FeatureFlag(key=key, enabled=enabled, description=description)
        db.add(row)
    else:
        row.enabled = enabled
        row.description = description or row.description
    db.commit()
    db.refresh(row)
    return row


def flags(db: Session) -> list[FeatureFlag]:
    return list(db.scalars(select(FeatureFlag).order_by(FeatureFlag.key)))
