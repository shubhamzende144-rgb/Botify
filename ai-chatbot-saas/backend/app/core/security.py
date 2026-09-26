"""Password hashing, JWT sessions, and credential encryption."""

from __future__ import annotations

import base64
import hashlib
import hmac
import os
import uuid
from datetime import datetime, timedelta, timezone

import jwt
from cryptography.fernet import Fernet, InvalidToken

from app.core.config import get_settings
from app.core.exceptions import UnauthorizedError

_REVOKED: set[str] = set()
_PBKDF2_ROUNDS = 200_000


def hash_password(password: str) -> str:
    salt = os.urandom(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, _PBKDF2_ROUNDS)
    return f"{salt.hex()}${digest.hex()}"


def verify_password(password: str, stored: str) -> bool:
    try:
        salt_hex, digest_hex = stored.split("$", 1)
        digest = hashlib.pbkdf2_hmac("sha256", password.encode(), bytes.fromhex(salt_hex), _PBKDF2_ROUNDS)
    except (ValueError, TypeError):
        return False
    return hmac.compare_digest(digest.hex(), digest_hex)


def _jwt_key() -> str:
    secret = get_settings().jwt_secret
    if not secret:
        raise UnauthorizedError("JWT_SECRET is not configured")
    return secret


def create_access_token(user_id: str) -> str:
    now = datetime.now(timezone.utc)
    payload = {
        "sub": user_id,
        "jti": str(uuid.uuid4()),
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(hours=get_settings().jwt_ttl_hours)).timestamp()),
    }
    return jwt.encode(payload, _jwt_key(), algorithm="HS256")


def decode_access_token(token: str) -> dict:
    try:
        payload = jwt.decode(token, _jwt_key(), algorithms=["HS256"])
    except jwt.PyJWTError as exc:
        raise UnauthorizedError("Invalid or expired session") from exc
    jti = str(payload.get("jti") or "")
    if not jti or jti in _REVOKED:
        raise UnauthorizedError("Session is no longer valid")
    return payload


def revoke_token(token: str) -> None:
    payload = decode_access_token(token)
    _REVOKED.add(str(payload["jti"]))


def reset_revocations() -> None:
    _REVOKED.clear()


def _fernet() -> Fernet:
    raw = get_settings().encryption_key.encode()
    if not raw:
        raise UnauthorizedError("ENCRYPTION_KEY is not configured")
    try:
        return Fernet(raw)
    except (ValueError, TypeError):
        derived = base64.urlsafe_b64encode(hashlib.sha256(raw).digest())
        return Fernet(derived)


def encrypt_secret(value: str) -> str:
    return _fernet().encrypt(value.encode()).decode()


def decrypt_secret(value: str) -> str:
    try:
        return _fernet().decrypt(value.encode()).decode()
    except InvalidToken as exc:
        raise UnauthorizedError("Stored credential could not be decrypted") from exc
