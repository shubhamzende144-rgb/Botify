"""Retrieve chunks for one bot and generate a grounded answer."""

from __future__ import annotations

import uuid

from sqlalchemy.orm import Session

from app.db.models import Bot, Document
from app.services.embedding_service import get_embedder
from app.services.llm_service import UNANSWERED, get_llm, looks_unanswered
from app.services.vector_store_service import get_vector_store


def answer_question(db: Session, bot: Bot, question: str, history: list[dict] | None = None) -> tuple[str, list[dict], bool]:
    vector = get_embedder().embed_query(question)
    hits = get_vector_store().query(
        db,
        organization_id=bot.organization_id,
        bot_id=bot.id,
        vector=vector,
        top_k=bot.top_k,
        threshold=bot.similarity_threshold,
    )
    citations = []
    for hit in hits:
        document = db.get(Document, uuid.UUID(hit["document_id"])) if _is_uuid(hit.get("document_id")) else None
        citations.append(
            {
                "text": hit["text"][:500],
                "score": hit["score"],
                "title": document.title if document else "",
                "url": document.source_url if document else None,
            }
        )
    answer = get_llm().answer(question, [hit["text"] for hit in hits], bot.instructions, history)
    unanswered = looks_unanswered(answer) or answer == UNANSWERED
    if unanswered:
        answer = UNANSWERED
    return answer, citations, unanswered


def _is_uuid(value: str | None) -> bool:
    if not value:
        return False
    try:
        uuid.UUID(value)
    except ValueError:
        return False
    return True
