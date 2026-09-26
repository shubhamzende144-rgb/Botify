"""Reindex a source. The API calls this inline so a separate queue is optional."""

from sqlalchemy.orm import Session

from app.db.models import Bot, DataSource
from app.services.ingestion_service import reindex_source


def run(db: Session, bot: Bot, source: DataSource) -> DataSource:
    return reindex_source(db, bot, source)
