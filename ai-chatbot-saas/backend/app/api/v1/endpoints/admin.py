"""Platform admin routes."""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import platform_admin
from app.db.database import get_db
from app.db.models import User
from app.schemas import FlagIn
from app.services import admin_service

router = APIRouter(prefix="/admin", tags=["admin"])


@router.get("/users")
def users(db: Session = Depends(get_db), admin: User = Depends(platform_admin)) -> dict:
    del admin
    return {"data": admin_service.users(db)}


@router.get("/organizations")
def organizations(db: Session = Depends(get_db), admin: User = Depends(platform_admin)) -> dict:
    del admin
    return {"data": admin_service.organizations(db)}


@router.get("/health")
def admin_health(db: Session = Depends(get_db), admin: User = Depends(platform_admin)) -> dict:
    del admin
    return {"data": admin_service.health(db)}


@router.get("/flags")
def flags(db: Session = Depends(get_db), admin: User = Depends(platform_admin)) -> dict:
    del admin
    rows = admin_service.flags(db)
    return {"data": [{"key": row.key, "enabled": row.enabled, "description": row.description} for row in rows]}


@router.post("/flags")
def set_flag(body: FlagIn, db: Session = Depends(get_db), admin: User = Depends(platform_admin)) -> dict:
    del admin
    row = admin_service.set_flag(db, body.key, body.enabled, body.description)
    return {"data": {"key": row.key, "enabled": row.enabled, "description": row.description}}
