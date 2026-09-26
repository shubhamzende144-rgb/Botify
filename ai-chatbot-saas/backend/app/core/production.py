"""Refuse a production process that is still using local defaults."""

from app.core.config import Settings

_WEAK_SECRETS = {
    "",
    "replace-with-a-long-random-string",
    "local-dev-only-change-me",
    "change-me",
}


def production_blockers(settings: Settings) -> list[str]:
    if settings.environment.lower() != "production":
        return []
    blockers: list[str] = []
    if settings.jwt_secret.strip() in _WEAK_SECRETS or len(settings.jwt_secret.strip()) < 32:
        blockers.append("JWT_SECRET must be a random string of at least 32 characters")
    if not settings.encryption_key.strip():
        blockers.append("ENCRYPTION_KEY must be a Fernet key")
    if settings.database_url.startswith("sqlite"):
        blockers.append("DATABASE_URL must be Postgres, not SQLite")
    if not settings.origin_list:
        blockers.append("ALLOWED_ORIGINS must list the dashboard origin")
    return blockers
