"""Index cleaned text into documents, chunks, and the vector store."""

from __future__ import annotations

import uuid

from sqlalchemy.orm import Session

from app.db.models import Bot, Chunk, DataSource, Document
from app.services.chunking_service import chunk_text
from app.services.embedding_service import get_embedder
from app.services.vector_store_service import get_vector_store


def index_text(
    db: Session,
    *,
    bot: Bot,
    source: DataSource,
    title: str,
    text: str,
    source_url: str | None = None,
) -> Document:
    document = Document(
        organization_id=bot.organization_id,
        bot_id=bot.id,
        source_id=source.id,
        title=title[:400],
        source_url=source_url,
        content=text,
        status="ready",
    )
    db.add(document)
    db.flush()
    pieces = chunk_text(text, bot.chunk_size, bot.chunk_overlap)
    chunks: list[Chunk] = []
    for index, piece in enumerate(pieces):
        chunk = Chunk(
            organization_id=bot.organization_id,
            bot_id=bot.id,
            source_id=source.id,
            document_id=document.id,
            chunk_index=index,
            text=piece,
            token_count=len(piece.split()),
        )
        db.add(chunk)
        chunks.append(chunk)
    db.flush()
    if chunks:
        vectors = get_embedder().embed_documents([chunk.text for chunk in chunks])
        get_vector_store().upsert(db, chunks, vectors)
    return document


def clear_source_documents(db: Session, source: DataSource) -> None:
    get_vector_store().delete_source(db, source.organization_id, source.bot_id, source.id)
    for document in list(source.documents):
        db.delete(document)
    db.flush()


def new_source(db: Session, bot: Bot, kind: str, name: str, config: dict) -> DataSource:
    source = DataSource(
        organization_id=bot.organization_id,
        bot_id=bot.id,
        kind=kind,
        name=name[:240],
        status="processing",
        config=config,
    )
    db.add(source)
    db.flush()
    return source


def finish_source(db: Session, source: DataSource, documents: int, error: str | None = None) -> None:
    source.document_count = documents
    source.status = "error" if error else "ready"
    source.error = error
    db.commit()


def source_ids(source_id: uuid.UUID) -> str:
    return str(source_id)
