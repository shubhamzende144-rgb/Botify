"""Read-only SQL templates. The model never supplies SQL."""

from __future__ import annotations

import re
from typing import Any
from urllib.parse import urlparse

from sqlalchemy import create_engine, text
from sqlalchemy.engine import Engine

from app.core.config import get_settings
from app.core.exceptions import AppError

_IDENT = re.compile(r"^[A-Za-z_][A-Za-z0-9_]*$")

TEMPLATES = {
    "list_rows": "SELECT {columns} FROM {table} LIMIT :limit",
    "order_lookup": "SELECT {columns} FROM {table} WHERE order_number = :order_number AND email = :email LIMIT 1",
}


def assert_identifier(value: str) -> str:
    if not _IDENT.match(value or ""):
        raise AppError("invalid_identifier", "Table and column names must be simple identifiers")
    return value


def authorized_columns(config: dict, table: str) -> list[str]:
    tables = config.get("tables") or {}
    columns = tables.get(table) or []
    if not columns:
        raise AppError("not_authorized", "That table is not authorized")
    return [assert_identifier(column) for column in columns]


def build_sql(template: str, table: str, columns: list[str]) -> str:
    if template not in TEMPLATES:
        raise AppError("invalid_query", "That query template is not allowed")
    table_name = assert_identifier(table)
    safe_columns = [assert_identifier(column) for column in columns]
    if not safe_columns:
        raise AppError("invalid_query", "Select at least one column")
    return TEMPLATES[template].format(table=table_name, columns=", ".join(safe_columns))


def engine_for_url(database_url: str) -> Engine:
    parsed = urlparse(database_url)
    scheme = parsed.scheme.split("+")[0]
    allowed = {"postgresql", "mysql"}
    if get_settings().allow_sqlite_connectors:
        allowed.add("sqlite")
    if scheme not in allowed:
        raise AppError("invalid_database", "Unsupported database URL")
    return create_engine(database_url, pool_pre_ping=True)


def run_template(engine: Engine, sql: str, params: dict[str, Any]) -> list[dict[str, Any]]:
    lowered = sql.lower()
    if any(token in lowered for token in (";", " insert ", " update ", " delete ", " drop ", " alter ", "--")):
        raise AppError("invalid_query", "Only a single read query is allowed")
    with engine.connect() as connection:
        rows = connection.execute(text(sql), params).mappings().all()
    return [dict(row) for row in rows]


def test_connection(database_url: str) -> None:
    engine = engine_for_url(database_url)
    with engine.connect() as connection:
        connection.execute(text("SELECT 1"))
    engine.dispose()
