"""Connector safety, order verification, and admin access."""

from sqlalchemy import create_engine, text

from app.connectors.database.sql_connector import assert_identifier, build_sql, run_template
from app.connectors.ecommerce.shopify.client import shop_url
from app.core.exceptions import AppError
from tests.conftest import auth_header, signup

import pytest


def test_sql_templates_reject_injection():
    with pytest.raises(AppError):
        assert_identifier("orders; drop table users")
    with pytest.raises(AppError):
        build_sql("not_a_template", "orders", ["email"])
    sql = build_sql("order_lookup", "orders", ["order_number", "email", "status"])
    assert "drop" not in sql.lower()
    engine = create_engine("sqlite://")
    with engine.begin() as connection:
        connection.execute(text("CREATE TABLE orders (order_number TEXT, email TEXT, status TEXT)"))
        connection.execute(text("INSERT INTO orders VALUES ('A100', 'buyer@example.com', 'shipped')"))
    rows = run_template(engine, sql, {"order_number": "A100", "email": "buyer@example.com"})
    assert rows[0]["status"] == "shipped"
    wrong = run_template(engine, sql, {"order_number": "A100", "email": "other@example.com"})
    assert wrong == []


def test_shopify_host_is_restricted(monkeypatch):
    monkeypatch.setattr("app.connectors.ecommerce.shopify.client.assert_public_url", lambda url: url)
    with pytest.raises(AppError):
        shop_url("http://169.254.169.254", "/")
    with pytest.raises(AppError):
        shop_url("evil.example", "/")
    assert "myshopify.com" in shop_url("northwind.myshopify.com", "/admin/api/2024-10/products.json")


def test_integration_hides_secrets_and_matches_order(client, tmp_path):
    owner = signup(client)
    headers = auth_header(owner["token"], owner["organization"]["id"])
    bot = client.post("/api/v1/bots", headers=headers, json={"name": "Orders"}).json()["data"]
    database = tmp_path / "orders.db"
    engine = create_engine(f"sqlite:///{database}")
    with engine.begin() as connection:
        connection.execute(text("CREATE TABLE orders (order_number TEXT, email TEXT, status TEXT)"))
        connection.execute(text("INSERT INTO orders VALUES ('ORD9', 'buyer@example.com', 'shipped')"))
    created = client.post(
        f"/api/v1/bots/{bot['id']}/integrations",
        headers=headers,
        json={
            "provider": "postgresql",
            "config": {"order_table": "orders", "tables": {"orders": ["order_number", "email", "status"]}},
            "secrets": {"database_url": f"sqlite:///{database}"},
        },
    )
    assert created.status_code == 201, created.text
    assert created.json()["data"]["secrets"] == "stored"
    assert "sqlite" not in created.text
    found = client.post(
        f"/api/v1/bots/{bot['id']}/order-lookup",
        headers=headers,
        json={"order_number": "ORD9", "email": "buyer@example.com"},
    )
    assert found.json()["data"]["order"]["status"] == "shipped"
    missing = client.post(
        f"/api/v1/bots/{bot['id']}/order-lookup",
        headers=headers,
        json={"order_number": "ORD9", "email": "nope@example.com"},
    )
    assert missing.json()["data"]["order"] is None


def test_admin_is_protected(client):
    owner = signup(client)
    outsider = signup(client, "second@example.com", "Second")
    denied = client.get("/api/v1/admin/users", headers=auth_header(outsider["token"]))
    assert denied.status_code == 403
    allowed = client.get("/api/v1/admin/health", headers=auth_header(owner["token"]))
    assert allowed.status_code == 200
    assert allowed.json()["data"]["users"] >= 1
    flagged = client.post(
        "/api/v1/admin/flags",
        headers=auth_header(owner["token"]),
        json={"key": "catalog_sync", "enabled": True, "description": "Product sync"},
    )
    assert flagged.status_code == 200
    health = client.get("/api/v1/health")
    assert health.status_code == 200
    assert client.get("/health").status_code == 200


def test_public_chat_allows_customer_sites_and_dashboard_does_not(client):
    public = client.options(
        "/api/v1/chat/publicbot/config",
        headers={"Origin": "https://shop.example", "Access-Control-Request-Method": "GET"},
    )
    assert public.status_code == 204
    assert public.headers["access-control-allow-origin"] == "https://shop.example"
    assert "access-control-allow-credentials" not in public.headers
    denied = client.options(
        "/api/v1/bots",
        headers={"Origin": "https://evil.example", "Access-Control-Request-Method": "GET"},
    )
    assert denied.status_code == 403
    assert "access-control-allow-origin" not in denied.headers
    widget = client.get("/widget.js")
    assert widget.status_code == 200
    assert "data-bot-id" in widget.text
    assert "service_role" not in widget.text


def test_production_refuses_local_defaults():
    from app.core.config import Settings
    from app.core.production import production_blockers

    blocked = production_blockers(
        Settings(
            environment="production",
            jwt_secret="replace-with-a-long-random-string",
            encryption_key="",
            database_url="sqlite:///./data/botify.db",
            allowed_origins="",
        )
    )
    assert any("JWT_SECRET" in item for item in blocked)
    assert any("ENCRYPTION_KEY" in item for item in blocked)
    assert any("Postgres" in item for item in blocked)
    assert production_blockers(Settings(environment="development")) == []
