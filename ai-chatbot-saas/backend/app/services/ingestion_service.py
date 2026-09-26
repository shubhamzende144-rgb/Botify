"""File and catalog ingestion."""

from sqlalchemy.orm import Session

from app.connectors.files.parsers import extract_text
from app.db.models import Bot, DataSource
from app.services.document_service import clear_source_documents, finish_source, index_text, new_source


def ingest_file(db: Session, bot: Bot, filename: str, data: bytes) -> DataSource:
    source = new_source(db, bot, "file", filename, {"filename": filename})
    try:
        text = extract_text(filename, data)
        if not text.strip():
            raise ValueError("No text could be extracted")
        source.config = {**(source.config or {}), "text": text[:200_000]}
        index_text(db, bot=bot, source=source, title=filename, text=text)
        finish_source(db, source, 1)
    except Exception as exc:
        finish_source(db, source, 0, str(exc)[:500])
    return source


def ingest_catalog(db: Session, bot: Bot, name: str, text: str, source: DataSource | None = None) -> DataSource:
    created = source or new_source(db, bot, "catalog", name, {"name": name})
    if source is not None:
        clear_source_documents(db, created)
    try:
        index_text(db, bot=bot, source=created, title=name, text=text)
        finish_source(db, created, 1)
    except Exception as exc:
        finish_source(db, created, 0, str(exc)[:500])
    return created


def reindex_source(db: Session, bot: Bot, source: DataSource) -> DataSource:
    if source.kind == "website":
        config = source.config or {}
        from app.services.crawler_service import ingest_website

        return ingest_website(
            db,
            bot,
            str(config.get("url")),
            int(config.get("max_pages") or 8),
            int(config.get("max_depth") or 1),
            source,
        )
    if source.kind == "file":
        body = str((source.config or {}).get("text") or "")
        clear_source_documents(db, source)
        if not body.strip():
            finish_source(db, source, 0, "Original file text is no longer available. Upload it again.")
            return source
        index_text(db, bot=bot, source=source, title=source.name, text=body)
        finish_source(db, source, 1)
        return source
    finish_source(db, source, source.document_count, "This source type cannot be reindexed automatically")
    return source
