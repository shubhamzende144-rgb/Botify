"""Website ingestion."""

from sqlalchemy.orm import Session

from app.connectors.website.crawler import crawl
from app.db.models import Bot, DataSource
from app.services.document_service import clear_source_documents, finish_source, index_text, new_source


def ingest_website(db: Session, bot: Bot, url: str, max_pages: int, max_depth: int, source: DataSource | None = None) -> DataSource:
    created = source or new_source(db, bot, "website", url, {"url": url, "max_pages": max_pages, "max_depth": max_depth})
    if source is not None:
        clear_source_documents(db, created)
    try:
        pages = crawl(url, max_pages=max_pages, max_depth=max_depth)
        for page in pages:
            index_text(db, bot=bot, source=created, title=page.title, text=page.text, source_url=page.url)
        finish_source(db, created, len(pages))
    except Exception as exc:
        finish_source(db, created, 0, str(exc)[:500])
    return created
