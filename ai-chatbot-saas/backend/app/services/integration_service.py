"""Encrypted connector credentials and verified order lookup."""

from __future__ import annotations

import json
import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.connectors.database.sql_connector import (
    authorized_columns,
    build_sql,
    engine_for_url,
    run_template,
    test_connection,
)
from app.connectors.ecommerce.shopify.client import lookup_order as shopify_lookup
from app.connectors.ecommerce.shopify.client import shop_url
from app.connectors.ecommerce.woocommerce.client import lookup_order as woo_lookup
from app.core.exceptions import AppError, NotFoundError
from app.core.security import decrypt_secret, encrypt_secret
from app.db.models import Bot, IntegrationCredential, User
from app.db.repositories import integration_for_org
from app.services.bot_service import require_bot, require_member
from app.utils.ssrf import assert_public_url


def create_integration(db: Session, organization_id: uuid.UUID, bot_id: uuid.UUID, user: User, provider: str, config: dict, secrets: dict) -> IntegrationCredential:
    bot = require_bot(db, organization_id, bot_id, user, write=True)
    _validate(provider, config, secrets)
    row = IntegrationCredential(
        organization_id=organization_id,
        bot_id=bot.id,
        provider=provider,
        status="connected",
        config=_public_config(config),
        encrypted_secrets=encrypt_secret(json.dumps(secrets)),
    )
    try:
        _test(provider, config, secrets)
    except Exception as exc:
        row.status = "error"
        row.error = str(exc)[:300]
    db.add(row)
    db.commit()
    db.refresh(row)
    return row


def list_integrations(db: Session, organization_id: uuid.UUID, bot_id: uuid.UUID, user: User) -> list[IntegrationCredential]:
    require_bot(db, organization_id, bot_id, user)
    return list(
        db.scalars(
            select(IntegrationCredential).where(
                IntegrationCredential.organization_id == organization_id,
                IntegrationCredential.bot_id == bot_id,
            )
        )
    )


def delete_integration(db: Session, organization_id: uuid.UUID, integration_id: uuid.UUID, user: User) -> None:
    require_member(db, organization_id, user, write=True)
    row = integration_for_org(db, organization_id, integration_id)
    if row is None:
        raise NotFoundError("Integration not found")
    db.delete(row)
    db.commit()


def lookup_order_for_bot(db: Session, bot: Bot, order_number: str, email: str) -> dict | None:
    rows = list(
        db.scalars(
            select(IntegrationCredential).where(
                IntegrationCredential.bot_id == bot.id,
                IntegrationCredential.status == "connected",
            )
        )
    )
    for row in rows:
        secrets = json.loads(decrypt_secret(row.encrypted_secrets) or "{}")
        if row.provider in {"postgresql", "mysql", "supabase"}:
            table = (row.config or {}).get("order_table")
            if not table or not secrets.get("database_url"):
                continue
            columns = authorized_columns(row.config, table)
            sql = build_sql("order_lookup", table, columns)
            engine = engine_for_url(secrets["database_url"])
            try:
                found = run_template(engine, sql, {"order_number": order_number, "email": email})
            finally:
                engine.dispose()
            if found:
                found[0]["order_number"] = found[0].get("order_number", order_number)
                return found[0]
        if row.provider == "shopify":
            return shopify_lookup(row.config.get("shop", ""), secrets.get("token", ""), order_number, email)
        if row.provider == "woocommerce":
            return woo_lookup(row.config.get("site_url", ""), secrets.get("key", ""), secrets.get("secret", ""), order_number, email)
    return None


def public_view(row: IntegrationCredential) -> dict:
    return {
        "id": str(row.id),
        "provider": row.provider,
        "status": row.status,
        "config": row.config,
        "error": row.error,
        "secrets": "stored",
    }


def _public_config(config: dict) -> dict:
    hidden = {"password", "token", "secret", "database_url", "api_key"}
    return {key: value for key, value in config.items() if key.lower() not in hidden}


def _validate(provider: str, config: dict, secrets: dict) -> None:
    if provider == "shopify":
        shop_url(str(config.get("shop") or ""), "/")
        if not secrets.get("token"):
            raise AppError("missing_secret", "Shopify token is required")
    elif provider == "woocommerce":
        assert_public_url(str(config.get("site_url") or ""))
    elif provider == "rest":
        assert_public_url(str(config.get("base_url") or ""))
    elif provider in {"postgresql", "mysql", "supabase"}:
        if not secrets.get("database_url"):
            raise AppError("missing_secret", "database_url is required")


def _test(provider: str, config: dict, secrets: dict) -> None:
    if provider in {"postgresql", "mysql", "supabase"}:
        test_connection(secrets["database_url"])
    elif provider == "rest":
        assert_public_url(str(config.get("base_url")))
