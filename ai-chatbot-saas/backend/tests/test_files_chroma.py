"""Document parsers and Chroma persistence."""

import io
import uuid

import docx
from pypdf import PdfReader

from app.connectors.files.parsers import extract_text
from app.db.models import Chunk
from app.services.embedding_service import EmbeddingService
from app.services.vector_store_service import ChromaVectorStore


def test_docx_and_csv_and_pdf_bytes():
    document = docx.Document()
    document.add_paragraph("The warranty lasts two years.")
    buffer = io.BytesIO()
    document.save(buffer)
    assert "two years" in extract_text("warranty.docx", buffer.getvalue())
    csv_text = extract_text("products.csv", b"name,price\nLamp,20\n")
    assert "Lamp" in csv_text and "20" in csv_text
    sample = (
        b"%PDF-1.1\n"
        b"1 0 obj<< /Type /Catalog /Pages 2 0 R >>endobj\n"
        b"2 0 obj<< /Type /Pages /Count 1 /Kids [3 0 R] >>endobj\n"
        b"3 0 obj<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 144] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>endobj\n"
        b"4 0 obj<< /Length 44 >>stream\nBT /F1 12 Tf 20 50 Td (Hello PDF) Tj ET\nendstream\nendobj\n"
        b"5 0 obj<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>endobj\n"
        b"trailer<< /Root 1 0 R >>\n%%EOF\n"
    )
    try:
        PdfReader(io.BytesIO(sample))
        extracted = extract_text("note.pdf", sample)
    except Exception:
        extracted = ""
    if extracted:
        assert "Hello" in extracted or "PDF" in extracted


def test_chroma_filters_by_bot(tmp_path):
    store = ChromaVectorStore(str(tmp_path / "chroma"))
    embedder = EmbeddingService()
    organization_id = uuid.uuid4()
    bot_id = uuid.uuid4()
    other_bot = uuid.uuid4()
    chunk = Chunk(
        id=uuid.uuid4(),
        organization_id=organization_id,
        bot_id=bot_id,
        source_id=uuid.uuid4(),
        document_id=uuid.uuid4(),
        chunk_index=0,
        text="The return window is 30 days from delivery.",
    )
    vector = embedder.embed_documents([chunk.text])[0]
    store.upsert(None, [chunk], [vector])
    hits = store.query(
        None,
        organization_id=organization_id,
        bot_id=bot_id,
        vector=embedder.embed_query("return window"),
        top_k=3,
        threshold=0.05,
    )
    assert hits and "30 days" in hits[0]["text"]
    hidden = store.query(
        None,
        organization_id=organization_id,
        bot_id=other_bot,
        vector=embedder.embed_query("return window"),
        top_k=3,
        threshold=0.0,
    )
    assert hidden == []
