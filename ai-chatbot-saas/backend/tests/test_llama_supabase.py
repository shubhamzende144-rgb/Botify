"""Llama API client shape and Supabase signup id mapping. No live credentials."""

import uuid

from app.core.config import Settings
from app.core.exceptions import AppError, RateLimitedError
from app.services import auth_service, llm_service
from app.services.llm_service import assistant_text


def test_llama_response_text_is_read_from_completion_message():
    text = assistant_text({"completion_message": {"content": {"text": "Thirty days."}}})
    assert text == "Thirty days."
    assert assistant_text({"choices": [{"message": {"content": "fallback"}}]}) == "fallback"


def test_llama_request_uses_documented_endpoint(monkeypatch):
    settings = Settings(
        llm_provider="llama",
        llm_model="Llama-3.3-8B-Instruct",
        llama_api_key="test-key-not-real",
        llama_api_base="https://api.llama.com/v1",
    )
    monkeypatch.setattr(llm_service, "get_settings", lambda: settings)
    captured: dict = {}

    class Response:
        status_code = 200

        def json(self):
            return {"completion_message": {"content": {"text": "The return window is 30 days."}}}

    def fake_post(url, headers=None, json=None, timeout=None):
        captured["url"] = url
        captured["auth"] = headers["Authorization"]
        captured["body"] = json
        captured["timeout"] = timeout
        return Response()

    monkeypatch.setattr(llm_service.httpx, "post", fake_post)
    answer = llm_service.get_llm().answer(
        "What is the return window?",
        ["The return window is 30 days."],
        "",
        history=[{"role": "user", "content": "earlier question"}],
    )
    assert "30 days" in answer
    assert captured["url"] == "https://api.llama.com/v1/chat/completions"
    assert captured["auth"] == "Bearer test-key-not-real"
    assert captured["body"]["model"] == "Llama-3.3-8B-Instruct"
    assert captured["body"]["messages"][1]["content"] == "earlier question"
    assert "test-key-not-real" not in answer


def test_llama_rate_limit_and_missing_key(monkeypatch):
    missing = Settings(llm_provider="llama", llm_model="Llama-3.3-8B-Instruct", llama_api_key="")
    monkeypatch.setattr(llm_service, "get_settings", lambda: missing)
    try:
        llm_service.get_llm().answer("q", ["context sentence here"], "")
        raise AssertionError("expected missing key")
    except AppError as exc:
        assert exc.status_code == 503

    ollama_name = Settings(llm_provider="llama", llm_model="llama3.2", llama_api_key="test-key-not-real")
    monkeypatch.setattr(llm_service, "get_settings", lambda: ollama_name)
    try:
        llm_service.get_llm().answer("q", ["context sentence here"], "")
        raise AssertionError("expected model rejection")
    except AppError as exc:
        assert exc.status_code == 503

    limited = Settings(llm_provider="llama", llm_model="Llama-3.3-8B-Instruct", llama_api_key="test-key-not-real")
    monkeypatch.setattr(llm_service, "get_settings", lambda: limited)

    class Limited:
        status_code = 429

        def json(self):
            return {}

    monkeypatch.setattr(llm_service.httpx, "post", lambda *args, **kwargs: Limited())
    try:
        llm_service.get_llm().answer("q", ["context sentence here"], "")
        raise AssertionError("expected rate limit")
    except RateLimitedError:
        pass


def test_supabase_signup_uses_remote_user_id(client, monkeypatch):
    remote = "11111111-1111-1111-1111-111111111111"
    current = auth_service.get_settings()
    settings = current.model_copy(
        update={
            "auth_provider": "supabase",
            "supabase_url": "https://project.supabase.co",
            "supabase_anon_key": "anon-test",
            "supabase_service_role_key": "service-role-must-stay-server-side",
        }
    )
    monkeypatch.setattr(auth_service, "get_settings", lambda: settings)
    seen: dict = {}

    class Response:
        status_code = 200

        def json(self):
            return {"user": {"id": remote}}

    def fake_post(url, headers=None, json=None, timeout=None):
        seen["url"] = url
        seen["apikey"] = headers["apikey"]
        seen["body"] = json
        return Response()

    monkeypatch.setattr(auth_service.httpx, "post", fake_post)
    created = client.post(
        "/api/v1/auth/signup",
        json={
            "email": "supabase-owner@example.com",
            "password": "correct-horse",
            "full_name": "Ada",
            "organization_name": "Northwind",
        },
    )
    assert created.status_code == 201, created.text
    assert created.json()["data"]["user"]["id"] == remote
    assert uuid.UUID(created.json()["data"]["user"]["id"])
    assert seen["url"] == "https://project.supabase.co/auth/v1/signup"
    assert seen["apikey"] == "anon-test"
    assert "service-role" not in str(seen)
    assert "service-role-must-stay-server-side" not in created.text
