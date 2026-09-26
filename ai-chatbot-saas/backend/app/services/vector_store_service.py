"""Vector storage. SQLite cosine search is the default. Chroma is used when VECTOR_STORE=chroma."""

from __future__ import annotations

import json
import uuid
from typing import Any

from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.db.models import Chunk


def _cosine(left: list[float], right: list[float]) -> float:
    if len(left) != len(right) or not left:
        return 0.0
    return sum(a * b for a, b in zip(left, right))


class VectorStore:
    def upsert(self, db: Session, chunks: list[Chunk], vectors: list[list[float]]) -> None:
        raise NotImplementedError

    def query(
        self,
        db: Session,
        *,
        organization_id: uuid.UUID,
        bot_id: uuid.UUID,
        vector: list[float],
        top_k: int,
        threshold: float,
    ) -> list[dict[str, Any]]:
        raise NotImplementedError

    def delete_source(self, db: Session, organization_id: uuid.UUID, bot_id: uuid.UUID, source_id: uuid.UUID) -> None:
        raise NotImplementedError

    def name(self) -> str:
        return "unknown"


class SqliteVectorStore(VectorStore):
    """Stores vectors in the chunk metadata table `chunk_vectors` created lazily."""

    def __init__(self) -> None:
        self._ready = False

    def _ensure(self, db: Session) -> None:
        if self._ready:
            return
        db.execute(
            __import__("sqlalchemy").text(
                """
                CREATE TABLE IF NOT EXISTS chunk_vectors (
                    chunk_id VARCHAR(36) PRIMARY KEY,
                    organization_id VARCHAR(36) NOT NULL,
                    bot_id VARCHAR(36) NOT NULL,
                    source_id VARCHAR(36) NOT NULL,
                    vector TEXT NOT NULL
                )
                """
            )
        )
        db.commit()
        self._ready = True

    def upsert(self, db: Session, chunks: list[Chunk], vectors: list[list[float]]) -> None:
        self._ensure(db)
        from sqlalchemy import text

        for chunk, vector in zip(chunks, vectors):
            db.execute(text("DELETE FROM chunk_vectors WHERE chunk_id = :id"), {"id": str(chunk.id)})
            db.execute(
                text(
                    """
                    INSERT INTO chunk_vectors (chunk_id, organization_id, bot_id, source_id, vector)
                    VALUES (:chunk_id, :organization_id, :bot_id, :source_id, :vector)
                    """
                ),
                {
                    "chunk_id": str(chunk.id),
                    "organization_id": str(chunk.organization_id),
                    "bot_id": str(chunk.bot_id),
                    "source_id": str(chunk.source_id),
                    "vector": json.dumps(vector),
                },
            )
        db.commit()

    def query(self, db, *, organization_id, bot_id, vector, top_k, threshold):
        self._ensure(db)
        from sqlalchemy import text

        rows = db.execute(
            text(
                """
                SELECT chunk_id, vector FROM chunk_vectors
                WHERE organization_id = :organization_id AND bot_id = :bot_id
                """
            ),
            {"organization_id": str(organization_id), "bot_id": str(bot_id)},
        ).all()
        scored: list[tuple[float, uuid.UUID]] = []
        for chunk_id, raw in rows:
            score = _cosine(vector, json.loads(raw))
            if score >= threshold:
                scored.append((score, uuid.UUID(str(chunk_id))))
        scored.sort(key=lambda item: item[0], reverse=True)
        hits = []
        for score, chunk_id in scored[:top_k]:
            chunk = db.get(Chunk, chunk_id)
            if chunk is None or chunk.bot_id != bot_id or chunk.organization_id != organization_id:
                continue
            hits.append(
                {
                    "chunk_id": str(chunk.id),
                    "text": chunk.text,
                    "score": round(score, 4),
                    "document_id": str(chunk.document_id),
                    "source_id": str(chunk.source_id),
                    "chunk_index": chunk.chunk_index,
                }
            )
        return hits

    def delete_source(self, db, organization_id, bot_id, source_id):
        self._ensure(db)
        from sqlalchemy import text

        db.execute(
            text(
                """
                DELETE FROM chunk_vectors
                WHERE organization_id = :organization_id AND bot_id = :bot_id AND source_id = :source_id
                """
            ),
            {
                "organization_id": str(organization_id),
                "bot_id": str(bot_id),
                "source_id": str(source_id),
            },
        )
        db.commit()

    def name(self) -> str:
        return "sqlite"


class _ExplicitEmbedding:
    """Keeps Chroma from downloading a default ONNX model. Callers pass vectors."""

    def name(self) -> str:
        return "explicit"

    def __call__(self, input):  # noqa: A002 - Chroma requires this parameter name
        return [[0.0] * 384 for _ in input]

    @staticmethod
    def build_from_config(_config):
        return _ExplicitEmbedding()

    def get_config(self) -> dict:
        return {}


class ChromaVectorStore(VectorStore):
    def __init__(self, path: str, host: str = "", port: int = 8000) -> None:
        import chromadb

        if host:
            self._client = chromadb.HttpClient(host=host, port=port)
        else:
            self._client = chromadb.PersistentClient(path=path)

    def _collection(self, bot_id: uuid.UUID):
        return self._client.get_or_create_collection(
            name=f"bot_{bot_id.hex}",
            metadata={"hnsw:space": "cosine"},
            embedding_function=_ExplicitEmbedding(),
        )

    def upsert(self, db: Session, chunks: list[Chunk], vectors: list[list[float]]) -> None:
        if not chunks:
            return
        collection = self._collection(chunks[0].bot_id)
        collection.upsert(
            ids=[str(chunk.id) for chunk in chunks],
            embeddings=vectors,
            documents=[chunk.text for chunk in chunks],
            metadatas=[
                {
                    "organization_id": str(chunk.organization_id),
                    "bot_id": str(chunk.bot_id),
                    "source_id": str(chunk.source_id),
                    "document_id": str(chunk.document_id),
                    "chunk_index": chunk.chunk_index,
                }
                for chunk in chunks
            ],
        )

    def query(self, db, *, organization_id, bot_id, vector, top_k, threshold):
        collection = self._collection(bot_id)
        if collection.count() == 0:
            return []
        result = collection.query(
            query_embeddings=[vector],
            n_results=min(top_k, collection.count()),
            where={"$and": [{"organization_id": str(organization_id)}, {"bot_id": str(bot_id)}]},
        )
        hits = []
        ids = (result.get("ids") or [[]])[0]
        docs = (result.get("documents") or [[]])[0]
        metas = (result.get("metadatas") or [[]])[0]
        distances = (result.get("distances") or [[]])[0]
        for chunk_id, text, meta, distance in zip(ids, docs, metas, distances):
            # Chroma cosine distance is 1 - cosine similarity for cosine space.
            score = 1 - float(distance) if distance is not None else 0.0
            if score < threshold:
                continue
            if str(meta.get("organization_id")) != str(organization_id) or str(meta.get("bot_id")) != str(bot_id):
                continue
            hits.append(
                {
                    "chunk_id": chunk_id,
                    "text": text,
                    "score": round(score, 4),
                    "document_id": str(meta.get("document_id")),
                    "source_id": str(meta.get("source_id")),
                    "chunk_index": int(meta.get("chunk_index") or 0),
                }
            )
        return hits

    def delete_source(self, db, organization_id, bot_id, source_id):
        collection = self._collection(bot_id)
        collection.delete(
            where={"$and": [{"source_id": str(source_id)}, {"organization_id": str(organization_id)}]}
        )

    def name(self) -> str:
        return "chroma"


_store: VectorStore | None = None


def get_vector_store() -> VectorStore:
    global _store
    if _store is None:
        settings = get_settings()
        if settings.vector_store == "chroma":
            _store = ChromaVectorStore(
                settings.chroma_persist_directory,
                host=settings.chroma_host,
                port=settings.chroma_port,
            )
        else:
            _store = SqliteVectorStore()
    return _store


def reset_vector_store() -> None:
    global _store
    _store = None
