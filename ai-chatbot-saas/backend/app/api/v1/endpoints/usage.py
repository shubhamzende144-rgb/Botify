"""Usage totals for quota displays."""

import uuid

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import current_user, organization_id
from app.db.database import get_db
from app.db.models import User
from app.services.analytics_service import usage

router = APIRouter(tags=["usage"])


@router.get("/bots/{bot_id}/usage")
def bot_usage(bot_id: uuid.UUID, org_id: uuid.UUID = Depends(organization_id), db: Session = Depends(get_db), user: User = Depends(current_user)) -> dict:
    return {"data": usage(db, org_id, bot_id, user)}
