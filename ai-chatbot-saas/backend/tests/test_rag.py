"""Ingestion, retrieval, refusal, and rate limits."""

from app.connectors.website.crawler import crawl
from app.core.rate_limit import rate_limiter
from app.services.llm_service import build_messages
from app.utils.chunking import chunk_text
from app.utils.ssrf import assert_public_url
from tests.conftest import auth_header, signup

import pytest
from app.core.exceptions import AppError


def _bot(client):
    owner = signup(client)
    headers = auth_header(owner["token"], owner["organization"]["id"])
    bot = client.post("/api/v1/bots", headers=headers, json={"name": "Desk", "similarity_threshold": 0.05}).json()["data"]
    return owner, headers, bot


def test_chunking_and_ssrf():
    parts = chunk_text("alpha " * 200, size=200, overlap=40)
    assert len(parts) > 1
    assert chunk_text("   ") == []
    with pytest.raises(AppError):
        assert_public_url("http://127.0.0.1/admin")
    with pytest.raises(AppError):
        assert_public_url("http://169.254.169.254/latest/meta-data")
    with pytest.raises(AppError):
        assert_public_url("http://10.1.1.1/")
    messages = build_messages("hi", "context", "")
    assert "untrusted" in messages[0]["content"]


def test_upload_answers_and_refuses(client):
    _owner, headers, bot = _bot(client)
    upload = client.post(
        f"/api/v1/bots/{bot['id']}/sources/upload",
        headers=headers,
        files={"file": ("policy.txt", b"The return window is 30 days from delivery. Shipping is free over 50 dollars.", "text/plain")},
    )
    assert upload.status_code == 201, upload.text
    assert upload.json()["data"]["status"] == "ready"
    knowledge = client.get(f"/api/v1/bots/{bot['id']}/knowledge", headers=headers)
    assert knowledge.json()["data"]["chunks"] >= 1

    answered = client.post(f"/api/v1/chat/{bot['public_id']}", json={"message": "What is the return window?"})
    assert answered.status_code == 200, answered.text
    body = answered.json()["data"]
    assert "30 days" in body["answer"]
    assert body["unanswered"] is False
    assert body["citations"]

    refused = client.post(f"/api/v1/chat/{bot['public_id']}", json={"message": "What is the CEO favorite planet?"})
    assert refused.json()["data"]["unanswered"] is True
    assert "could not find" in refused.json()["data"]["answer"].lower()

    blocked = client.post(
        f"/api/v1/bots/{bot['id']}/sources/website",
        headers=headers,
        json={"url": "http://127.0.0.1/secret"},
    )
    assert blocked.status_code == 201
    assert blocked.json()["data"]["status"] == "error"


def test_rate_limit(client):
    _owner, _headers, bot = _bot(client)
    rate_limiter.per_minute_override = 2
    assert client.post(f"/api/v1/chat/{bot['public_id']}", json={"message": "hello there friend"}).status_code == 200
    assert client.post(f"/api/v1/chat/{bot['public_id']}", json={"message": "hello there friend"}).status_code == 200
    limited = client.post(f"/api/v1/chat/{bot['public_id']}", json={"message": "hello there friend"})
    assert limited.status_code == 429


def test_crawler_respects_robots_and_duplicates():
    pages = {
        "https://shop.example/": ("<html><title>Home</title><body><p>Return items within 30 days.</p><a href='/about'>About</a><a href='/secret'>Secret</a></body></html>", "text/html"),
        "https://shop.example/about": ("<html><title>About</title><body><p>We sell lamps.</p></body></html>", "text/html"),
        "https://shop.example/secret": ("<html><title>Secret</title><body><p>Hidden</p></body></html>", "text/html"),
        "https://shop.example/robots.txt": ("User-agent: *\nDisallow: /secret\n", "text/plain"),
    }

    def fetch(url: str):
        body, content_type = pages.get(url, ("missing", "text/plain"))
        return (200 if url in pages else 404, body, content_type)

    found = crawl("https://shop.example/", max_pages=5, max_depth=1, fetch=fetch, validate=False)
    urls = [page.url for page in found]
    assert "https://shop.example/" in urls
    assert "https://shop.example/about" in urls
    assert all("/secret" not in url for url in urls)
