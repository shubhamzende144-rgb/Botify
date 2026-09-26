"""Local accounts, optional Supabase password grant, and organization membership."""

from __future__ import annotations

import hashlib
import secrets
import uuid
from datetime import datetime, timedelta, timezone

import httpx
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.exceptions import AppError, UnauthorizedError
from app.core.security import create_access_token, hash_password, verify_password
from app.db.models import AuditLog, Organization, OrganizationMember, User


def _normalize_email(email: str) -> str:
    value = email.strip().lower()
    if "@" not in value or len(value) > 320:
        raise AppError("invalid_email", "Enter a valid email address")
    return value


def signup(db: Session, email: str, password: str, full_name: str, organization_name: str) -> tuple[User, Organization, str]:
    email = _normalize_email(email)
    if db.scalar(select(User).where(User.email == email)):
        raise AppError("email_taken", "An account with that email already exists", 409)
    settings = get_settings()
    supabase_id = _supabase_signup(email, password) if settings.auth_provider == "supabase" else None
    user_id = _uuid_or_none(supabase_id)
    user = User(
        id=user_id or uuid.uuid4(),
        email=email,
        password_hash=hash_password(password),
        full_name=full_name.strip(),
        is_platform_admin=email in settings.admin_emails or db.scalar(select(func.count()).select_from(User)) == 0,
        supabase_id=supabase_id,
    )
    db.add(user)
    db.flush()
    org = Organization(name=organization_name.strip(), owner_id=user.id)
    db.add(org)
    db.flush()
    db.add(OrganizationMember(organization_id=org.id, user_id=user.id, role="owner"))
    db.add(AuditLog(organization_id=org.id, actor_id=user.id, action="signup", target=email))
    db.commit()
    db.refresh(user)
    db.refresh(org)
    return user, org, create_access_token(str(user.id))


def login(db: Session, email: str, password: str) -> tuple[User, str]:
    email = _normalize_email(email)
    user = db.scalar(select(User).where(User.email == email))
    if user is None or not verify_password(password, user.password_hash):
        raise UnauthorizedError("Email or password is incorrect")
    if get_settings().auth_provider == "supabase":
        _supabase_login(email, password)
    return user, create_access_token(str(user.id))


def request_password_reset(db: Session, email: str) -> str | None:
    email = _normalize_email(email)
    user = db.scalar(select(User).where(User.email == email))
    if user is None:
        return None
    token = secrets.token_urlsafe(32)
    user.reset_token_hash = hashlib.sha256(token.encode()).hexdigest()
    user.reset_token_expires = datetime.now(timezone.utc) + timedelta(hours=1)
    db.commit()
    if get_settings().expose_reset_tokens:
        return token
    return None


def confirm_password_reset(db: Session, token: str, password: str) -> None:
    digest = hashlib.sha256(token.encode()).hexdigest()
    user = db.scalar(select(User).where(User.reset_token_hash == digest))
    expires = user.reset_token_expires if user else None
    if user is None or expires is None:
        raise AppError("invalid_token", "Reset token is invalid")
    if expires.tzinfo is None:
        expires = expires.replace(tzinfo=timezone.utc)
    if expires < datetime.now(timezone.utc):
        raise AppError("invalid_token", "Reset token is invalid")
    user.password_hash = hash_password(password)
    user.reset_token_hash = None
    user.reset_token_expires = None
    db.commit()


def update_profile(db: Session, user: User, full_name: str) -> User:
    user.full_name = full_name.strip()
    db.commit()
    db.refresh(user)
    return user


def user_by_id(db: Session, user_id: str) -> User:
    try:
        parsed = uuid.UUID(user_id)
    except ValueError as exc:
        raise UnauthorizedError() from exc
    user = db.get(User, parsed)
    if user is None:
        raise UnauthorizedError()
    return user


def supabase_user_id(payload: dict) -> str | None:
    user = payload.get("user") if isinstance(payload.get("user"), dict) else payload
    if not isinstance(user, dict):
        return None
    value = user.get("id")
    if not value:
        return None
    return str(value)


def _uuid_or_none(value: str | None) -> uuid.UUID | None:
    if not value:
        return None
    try:
        return uuid.UUID(value)
    except ValueError:
        return None


def _supabase_signup(email: str, password: str) -> str | None:
    settings = get_settings()
    if not settings.supabase_url or not settings.supabase_anon_key:
        raise AppError("supabase_unconfigured", "Supabase auth is not configured", 503)
    headers = {"apikey": settings.supabase_anon_key, "Content-Type": "application/json"}
    response = httpx.post(
        f"{settings.supabase_url.rstrip('/')}/auth/v1/signup",
        headers=headers,
        json={"email": email, "password": password},
        timeout=15,
    )
    if response.status_code >= 400:
        raise AppError("supabase_rejected", "Supabase rejected the signup", response.status_code)
    return supabase_user_id(response.json())


def _supabase_login(email: str, password: str) -> None:
    settings = get_settings()
    if not settings.supabase_url or not settings.supabase_anon_key:
        raise AppError("supabase_unconfigured", "Supabase auth is not configured", 503)
    response = httpx.post(
        f"{settings.supabase_url.rstrip('/')}/auth/v1/token?grant_type=password",
        headers={"apikey": settings.supabase_anon_key, "Content-Type": "application/json"},
        json={"email": email, "password": password},
        timeout=15,
    )
    if response.status_code >= 400:
        raise UnauthorizedError("Supabase rejected the login")
