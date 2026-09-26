"""Embedding providers.

The default hashing embedder is deterministic and offline. Set
EMBEDDING_PROVIDER=sentence-transformers to use BAAI/bge-small-en-v1.5 when that
package is installed.
"""

from __future__ import annotations

import hashlib
import math
import re

from app.core.config import get_settings

_TOKEN = re.compile(r"[a-z0-9]+")


class EmbeddingService:
    def __init__(self) -> None:
        settings = get_settings()
        self.provider = settings.embedding_provider
        self.model_name = settings.embedding_model
        self.dim = settings.embedding_dim
        self._model = None
        if self.provider == "sentence-transformers":
            try:
                from sentence_transformers import SentenceTransformer
            except ImportError as exc:
                raise RuntimeError(
                    "sentence-transformers is not installed. Use EMBEDDING_PROVIDER=hashing or install the package."
                ) from exc
            self._model = SentenceTransformer(self.model_name)
            self.dim = int(self._model.get_sentence_embedding_dimension())

    def embed_documents(self, texts: list[str]) -> list[list[float]]:
        if not texts:
            return []
        if self._model is not None:
            vectors = self._model.encode(texts, normalize_embeddings=True)
            return [list(map(float, row)) for row in vectors]
        return [self._hash(text) for text in texts]

    def embed_query(self, text: str) -> list[float]:
        return self.embed_documents([text])[0]

    def _hash(self, text: str) -> list[float]:
        vector = [0.0] * self.dim
        tokens = _TOKEN.findall(text.lower())
        if not tokens:
            return vector
        for token in tokens:
            digest = hashlib.sha256(token.encode()).digest()
            number = int.from_bytes(digest[:8], "big")
            index = number % self.dim
            sign = 1.0 if digest[8] & 1 else -1.0
            vector[index] += sign
        norm = math.sqrt(sum(value * value for value in vector)) or 1.0
        return [value / norm for value in vector]


_service: EmbeddingService | None = None


def get_embedder() -> EmbeddingService:
    global _service
    if _service is None:
        _service = EmbeddingService()
    return _service


def reset_embedder() -> None:
    global _service
    _service = None
