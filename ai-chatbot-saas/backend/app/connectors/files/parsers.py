"""Extract text from uploaded files. Binary formats use pypdf and python-docx."""

from __future__ import annotations

import csv
import io

from app.core.exceptions import AppError


def extract_text(filename: str, data: bytes) -> str:
    name = filename.lower()
    if name.endswith(".txt") or name.endswith(".md"):
        return data.decode("utf-8", errors="replace")
    if name.endswith(".csv"):
        return _csv(data)
    if name.endswith(".pdf"):
        return _pdf(data)
    if name.endswith(".docx"):
        return _docx(data)
    raise AppError("unsupported_file", "Upload a PDF, DOCX, TXT, MD, or CSV file")


def _csv(data: bytes) -> str:
    rows = csv.reader(io.StringIO(data.decode("utf-8", errors="replace")))
    lines = []
    header: list[str] | None = None
    for row in rows:
        if header is None:
            header = row
            continue
        pairs = [f"{header[index] if index < len(header) else 'col'}: {value}" for index, value in enumerate(row)]
        lines.append("; ".join(pairs))
    return "\n".join(lines)


def _pdf(data: bytes) -> str:
    from pypdf import PdfReader

    reader = PdfReader(io.BytesIO(data))
    return "\n".join((page.extract_text() or "") for page in reader.pages)


def _docx(data: bytes) -> str:
    import docx

    document = docx.Document(io.BytesIO(data))
    return "\n".join(paragraph.text for paragraph in document.paragraphs if paragraph.text.strip())
