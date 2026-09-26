"""Connector credentials. Secrets are encrypted and never returned."""

import uuid

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import current_user, organization_id
from app.db.database import get_db
from app.db.models import User
from app.schemas import IntegrationIn, OrderLookupIn
from app.services.bot_service import require_bot
from app.services.integration_service import create_integration, delete_integration, list_integrations, lookup_order_for_bot, public_view

router = APIRouter(tags=["integrations"])


@router.post("/bots/{bot_id}/integrations", status_code=201)
def add_integration(
    bot_id: uuid.UUID,
    body: IntegrationIn,
    org_id: uuid.UUID = Depends(organization_id),
    db: Session = Depends(get_db),
    user: User = Depends(current_user),
) -> dict:
    row = create_integration(db, org_id, bot_id, user, body.provider, body.config, body.secrets)
    return {"data": public_view(row)}


@router.get("/bots/{bot_id}/integrations")
def get_integrations(bot_id: uuid.UUID, org_id: uuid.UUID = Depends(organization_id), db: Session = Depends(get_db), user: User = Depends(current_user)) -> dict:
    return {"data": [public_view(row) for row in list_integrations(db, org_id, bot_id, user)]}


@router.delete("/integrations/{integration_id}", status_code=204)
def remove_integration(
    integration_id: uuid.UUID,
    org_id: uuid.UUID = Depends(organization_id),
    db: Session = Depends(get_db),
    user: User = Depends(current_user),
) -> None:
    delete_integration(db, org_id, integration_id, user)


@router.post("/bots/{bot_id}/order-lookup")
def order_lookup(
    bot_id: uuid.UUID,
    body: OrderLookupIn,
    org_id: uuid.UUID = Depends(organization_id),
    db: Session = Depends(get_db),
    user: User = Depends(current_user),
) -> dict:
    bot = require_bot(db, org_id, bot_id, user)
    result = lookup_order_for_bot(db, bot, body.order_number, body.email)
    return {"data": {"order": result}}
