"""Organizations and membership."""

import uuid

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import current_user, organization_id
from app.core.exceptions import AppError, ForbiddenError, NotFoundError
from app.db.database import get_db
from app.db.models import Organization, OrganizationMember, User
from app.db.repositories import membership
from app.schemas import MemberIn, OrganizationIn
from app.services.bot_service import require_member

router = APIRouter(prefix="/organizations", tags=["organizations"])


def _org(org: Organization, role: str) -> dict:
    return {"id": str(org.id), "name": org.name, "plan": org.plan, "role": role, "quota": org.monthly_message_quota}


@router.get("")
def list_organizations(db: Session = Depends(get_db), user: User = Depends(current_user)) -> dict:
    rows = db.scalars(select(OrganizationMember).where(OrganizationMember.user_id == user.id)).all()
    data = []
    for row in rows:
        org = db.get(Organization, row.organization_id)
        if org:
            data.append(_org(org, row.role))
    return {"data": data}


@router.post("", status_code=201)
def create_organization(body: OrganizationIn, db: Session = Depends(get_db), user: User = Depends(current_user)) -> dict:
    org = Organization(name=body.name.strip(), owner_id=user.id)
    db.add(org)
    db.flush()
    db.add(OrganizationMember(organization_id=org.id, user_id=user.id, role="owner"))
    db.commit()
    db.refresh(org)
    return {"data": _org(org, "owner")}


@router.post("/{org_id}/members", status_code=201)
def add_member(
    org_id: uuid.UUID,
    body: MemberIn,
    db: Session = Depends(get_db),
    user: User = Depends(current_user),
) -> dict:
    actor = membership(db, org_id, user.id)
    if actor is None or actor.role != "owner":
        raise ForbiddenError("Only the owner can add members")
    target = db.scalar(select(User).where(User.email == body.email.strip().lower()))
    if target is None:
        raise NotFoundError("No user with that email")
    if membership(db, org_id, target.id):
        raise AppError("already_member", "That user is already a member", 409)
    db.add(OrganizationMember(organization_id=org_id, user_id=target.id, role=body.role))
    db.commit()
    return {"data": {"email": target.email, "role": body.role}}


@router.get("/current")
def current(org_id: uuid.UUID = Depends(organization_id), db: Session = Depends(get_db), user: User = Depends(current_user)) -> dict:
    row = require_member(db, org_id, user)
    org = db.get(Organization, org_id)
    if org is None:
        raise NotFoundError("Organization not found")
    return {"data": _org(org, row.role)}
