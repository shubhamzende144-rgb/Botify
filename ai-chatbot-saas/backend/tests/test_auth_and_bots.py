"""Authentication, roles, and bot CRUD."""

from tests.conftest import auth_header, signup


def test_signup_login_logout_and_reset(client):
    created = signup(client)
    token = created["token"]
    me = client.get("/api/v1/auth/me", headers=auth_header(token))
    assert me.status_code == 200
    assert me.json()["data"]["is_platform_admin"] is True

    logged = client.post("/api/v1/auth/login", json={"email": "owner@example.com", "password": "correct-horse"})
    assert logged.status_code == 200
    bad = client.post("/api/v1/auth/login", json={"email": "owner@example.com", "password": "nope-nope"})
    assert bad.status_code == 401

    reset = client.post("/api/v1/auth/password-reset", json={"email": "owner@example.com"})
    token_reset = reset.json()["data"]["reset_token"]
    confirmed = client.post("/api/v1/auth/password-reset/confirm", json={"token": token_reset, "password": "new-password"})
    assert confirmed.status_code == 200
    assert client.post("/api/v1/auth/login", json={"email": "owner@example.com", "password": "new-password"}).status_code == 200

    logout = client.post("/api/v1/auth/logout", headers=auth_header(token))
    assert logout.status_code == 200
    assert client.get("/api/v1/auth/me", headers=auth_header(token)).status_code == 401


def test_validation_and_member_cannot_create_bot(client):
    short = client.post(
        "/api/v1/auth/signup",
        json={"email": "a@b.co", "password": "short", "organization_name": "X"},
    )
    assert short.status_code == 422
    owner = signup(client)
    member = signup(client, "member@example.com", "Other")
    added = client.post(
        f"/api/v1/organizations/{owner['organization']['id']}/members",
        headers=auth_header(owner["token"]),
        json={"email": "member@example.com", "role": "member"},
    )
    assert added.status_code == 201
    denied = client.post(
        "/api/v1/bots",
        headers=auth_header(member["token"], owner["organization"]["id"]),
        json={"name": "Nope"},
    )
    assert denied.status_code == 403


def test_bot_crud_and_tenant_isolation(client):
    owner = signup(client)
    other = signup(client, "other@example.com", "Other Co")
    headers = auth_header(owner["token"], owner["organization"]["id"])
    created = client.post("/api/v1/bots", headers=headers, json={"name": "Support", "greeting": "Hi"})
    assert created.status_code == 201
    bot = created.json()["data"]
    assert bot["public_id"].startswith("bot_")
    patched = client.patch(
        f"/api/v1/bots/{bot['id']}",
        headers=headers,
        json={"status": "paused", "domains": ["example.com"]},
    )
    assert patched.json()["data"]["status"] == "paused"
    assert patched.json()["data"]["domains"] == ["example.com"]
    leaked = client.get(
        "/api/v1/bots",
        headers=auth_header(other["token"], owner["organization"]["id"]),
    )
    assert leaked.status_code == 403
    assert client.delete(f"/api/v1/bots/{bot['id']}", headers=headers).status_code == 204
    assert client.get(f"/api/v1/bots/{bot['id']}", headers=headers).status_code == 404
