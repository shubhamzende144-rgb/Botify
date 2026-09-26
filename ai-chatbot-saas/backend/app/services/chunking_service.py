"""Chunking facade so callers do not depend on the helper path."""

from app.utils.chunking import chunk_text

__all__ = ["chunk_text"]
