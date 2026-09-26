"""Knowledge sources: websites, uploads, deletion, and reindex."""

import uuid

from fastapi import APIRouter, Depends, File, UploadFile
from sqlalchemy.orm import Session

from app.api.deps import current_user, organization_id
from app.core.config import get_settings
from app.core.exceptions import AppError, NotFoundError
from app.db.database import get_db
from app.db.models import User
from app.db.repositories import source_for_org
from app.schemas import WebsiteSourceIn
from app.services.bot_service import require_bot
from app.services.crawler_service import ingest_website
from app.services.ingestion_service import ingest_file
from app.workers.ingestion_worker import run as reindex_job

router = APIRouter(tags=["sources"])


def _source(source) -> dict:
    return {
        "id": str(source.id),
        "bot_id": str(source.bot_id),
        "kind": source.kind,
        "name": source.name,
        "status": source.status,
        "error": source.error,
        "document_count": source.document_count,
    }


@router.post("/bots/{bot_id}/sources/website", status_code=201)
def add_website(
    bot_id: uuid.UUID,
    body: WebsiteSourceIn,
    org_id: uuid.UUID = Depends(organization_id),
    db: Session = Depends(get_db),
    user: User = Depends(current_user),
) -> dict:
    bot = require_bot(db, org_id, bot_id, user, write=True)
    source = ingest_website(db, bot, body.url, body.max_pages, body.max_depth)
    return {"data": _source(source)}


@router.post("/bots/{bot_id}/sources/upload", status_code=201)
async def upload(
    bot_id: uuid.UUID,
    file: UploadFile = File(...),
    org_id: uuid.UUID = Depends(organization_id),
    db: Session = Depends(get_db),
    user: User = Depends(current_user),
) -> dict:
    bot = require_bot(db, org_id, bot_id, user, write=True)
    data = await file.read()
    if len(data) > get_settings().max_upload_bytes:
        raise AppError("file_too_large", "File exceeds the upload limit", 413)
    source = ingest_file(db, bot, file.filename or "upload.txt", data)
    return {"data": _source(source)}


@router.get("/bots/{bot_id}/sources")
def list_sources(bot_id: uuid.UUID, org_id: uuid.UUID = Depends(organization_id), db: Session = Depends(get_db), user: User = Depends(current_user)) -> dict:
    bot = require_bot(db, org_id, bot_id, user)
    return {"data": [_source(source) for source in bot.sources]}


@router.delete("/sources/{source_id}", status_code=204)
def delete_source(source_id: uuid.UUID, org_id: uuid.UUID = Depends(organization_id), db: Session = Depends(get_db), user: User = Depends(current_user)) -> None:
    require_bot_from_source = source_for_org(db, org_id, source_id)
    if require_bot_from_source is None:
        raise NotFoundError("Source not found")
    require_bot(db, org_id, require_bot_from_source.bot_id, user, write=True)
    from app.services.document_service import clear_source_documents

    clear_source_documents(db, require_bot_from_source)
    db.delete(require_bot_from_source)
    db.commit()


@router.post("/sources/{source_id}/reindex")
def reindex(source_id: uuid.UUID, org_id: uuid.UUID = Depends(organization_id), db: Session = Depends(get_db), user: User = Depends(current_user)) -> dict:
    source = source_for_org(db, org_id, source_id)
    if source is None:
        raise NotFoundError("Source not found")
    bot = require_bot(db, org_id, source.bot_id, user, write=True)
    updated = reindex_job(db, bot, source)
    return {"data": _source(updated)}
