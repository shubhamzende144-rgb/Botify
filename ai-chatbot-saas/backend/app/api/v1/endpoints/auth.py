"""Signup, login, logout, password reset, and profile."""

from typing import Annotated

from fastapi import APIRouter, Depends, Header, Response
from sqlalchemy.orm import Session

from app.api.deps import current_user
from app.core.security import revoke_token
from app.db.database import get_db
from app.db.models import User
from app.schemas import LoginIn, PasswordResetConfirmIn, PasswordResetRequestIn, ProfileIn, SignupIn
from app.services import auth_service

router = APIRouter(prefix="/auth", tags=["auth"])


def _user(user: User) -> dict:
    return {
        "id": str(user.id),
        "email": user.email,
        "full_name": user.full_name,
        "is_platform_admin": user.is_platform_admin,
    }


@router.post("/signup", status_code=201)
def signup(body: SignupIn, db: Session = Depends(get_db)) -> dict:
    user, org, token = auth_service.signup(db, body.email, body.password, body.full_name, body.organization_name)
    return {"data": {"token": token, "user": _user(user), "organization": {"id": str(org.id), "name": org.name, "role": "owner"}}}


@router.post("/login")
def login(body: LoginIn, db: Session = Depends(get_db)) -> dict:
    user, token = auth_service.login(db, body.email, body.password)
    return {"data": {"token": token, "user": _user(user)}}


@router.post("/logout")
def logout(
    response: Response,
    authorization: Annotated[str | None, Header()] = None,
    user: User = Depends(current_user),
) -> dict:
    del user
    if authorization and authorization.lower().startswith("bearer "):
        revoke_token(authorization.split(" ", 1)[1].strip())
    response.delete_cookie("session")
    return {"data": {"ok": True}}


@router.post("/password-reset")
def password_reset(body: PasswordResetRequestIn, db: Session = Depends(get_db)) -> dict:
    token = auth_service.request_password_reset(db, body.email)
    payload: dict = {"ok": True}
    if token:
        payload["reset_token"] = token
    return {"data": payload}


@router.post("/password-reset/confirm")
def password_reset_confirm(body: PasswordResetConfirmIn, db: Session = Depends(get_db)) -> dict:
    auth_service.confirm_password_reset(db, body.token, body.password)
    return {"data": {"ok": True}}


@router.get("/me")
def me(user: User = Depends(current_user)) -> dict:
    return {"data": _user(user)}


@router.patch("/me")
def update_me(body: ProfileIn, db: Session = Depends(get_db), user: User = Depends(current_user)) -> dict:
    updated = auth_service.update_profile(db, user, body.full_name)
    return {"data": _user(updated)}
