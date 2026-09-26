"""Test environment. Imports the app only after settings are forced onto SQLite."""

import os

from cryptography.fernet import Fernet

os.environ["DATABASE_URL"] = "sqlite://"
os.environ["JWT_SECRET"] = "test-secret-test-secret-test-secret"
os.environ["ENCRYPTION_KEY"] = Fernet.generate_key().decode()
os.environ["VECTOR_STORE"] = "sqlite"
os.environ["EMBEDDING_PROVIDER"] = "hashing"
os.environ["LLM_PROVIDER"] = "extractive"
os.environ["EXPOSE_RESET_TOKENS"] = "true"
os.environ["ALLOW_SQLITE_CONNECTORS"] = "true"
os.environ["RATE_LIMIT_PER_MINUTE"] = "1000"
os.environ["AUTH_PROVIDER"] = "local"
os.environ["PLATFORM_ADMIN_EMAILS"] = ""

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text

from app.core.rate_limit import rate_limiter
from app.core.security import reset_revocations
from app.db.database import Base, engine
from app.main import app
from app.services.embedding_service import reset_embedder
from app.services.vector_store_service import reset_vector_store


@pytest.fixture()
def client():
    reset_embedder()
    reset_vector_store()
    reset_revocations()
    rate_limiter.reset()
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    with engine.begin() as connection:
        connection.execute(text("DROP TABLE IF EXISTS chunk_vectors"))
    with TestClient(app) as test_client:
        yield test_client


def auth_header(token: str, organization_id: str | None = None) -> dict[str, str]:
    headers = {"Authorization": f"Bearer {token}"}
    if organization_id:
        headers["X-Organization-Id"] = organization_id
    return headers


def signup(client: TestClient, email: str = "owner@example.com", organization: str = "Northwind") -> dict:
    response = client.post(
        "/api/v1/auth/signup",
        json={"email": email, "password": "correct-horse", "full_name": "Ada", "organization_name": organization},
    )
    assert response.status_code == 201, response.text
    return response.json()["data"]
