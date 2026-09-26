"""Shared dependencies."""

from __future__ import annotations

import uuid
from typing import Annotated

from fastapi import Depends, Header
from sqlalchemy.orm import Session

from app.core.exceptions import AppError, ForbiddenError, UnauthorizedError
from app.core.security import decode_access_token
from app.db.database import get_db
from app.db.models import User
from app.services.auth_service import user_by_id


def current_user(
    db: Session = Depends(get_db),
    authorization: Annotated[str | None, Header()] = None,
) -> User:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise UnauthorizedError()
    payload = decode_access_token(authorization.split(" ", 1)[1].strip())
    return user_by_id(db, str(payload.get("sub")))


def organization_id(x_organization_id: Annotated[str | None, Header()] = None) -> uuid.UUID:
    if not x_organization_id:
        raise AppError("organization_required", "Send the X-Organization-Id header")
    try:
        return uuid.UUID(x_organization_id)
    except ValueError as exc:
        raise AppError("invalid_organization", "Organization id is invalid") from exc


def platform_admin(user: User = Depends(current_user)) -> User:
    if not user.is_platform_admin:
        raise ForbiddenError("Platform admin access is required")
    return user
