"""Per-bot analytics."""

import uuid

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import current_user, organization_id
from app.db.database import get_db
from app.db.models import User
from app.services.analytics_service import bot_analytics

router = APIRouter(tags=["analytics"])


@router.get("/bots/{bot_id}/analytics")
def analytics(bot_id: uuid.UUID, org_id: uuid.UUID = Depends(organization_id), db: Session = Depends(get_db), user: User = Depends(current_user)) -> dict:
    return {"data": bot_analytics(db, org_id, bot_id, user)}
