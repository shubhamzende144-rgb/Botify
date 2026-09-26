"""Environment-backed settings. No production secrets live in code."""

from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    app_name: str = "Botify"
    environment: str = "development"
    database_url: str = "sqlite:///./data/botify.db"
    jwt_secret: str = ""
    jwt_ttl_hours: int = 12
    encryption_key: str = ""
    auth_provider: str = "local"
    supabase_url: str = ""
    supabase_anon_key: str = ""
    supabase_service_role_key: str = ""
    chroma_persist_directory: str = "./data/chroma"
    chroma_host: str = ""
    chroma_port: int = 8000
    vector_store: str = "sqlite"
    llm_provider: str = "extractive"
    llm_model: str = "llama3.2"
    llama_api_key: str = ""
    llama_api_base: str = "https://api.llama.com/v1"
    ollama_base_url: str = "http://127.0.0.1:11434"
    embedding_provider: str = "hashing"
    embedding_model: str = "BAAI/bge-small-en-v1.5"
    embedding_dim: int = 384
    api_base_url: str = "http://127.0.0.1:8000"
    allowed_origins: str = "http://127.0.0.1:5173,http://localhost:5173"
    rate_limit_per_minute: int = 30
    expose_reset_tokens: bool = False
    allow_sqlite_connectors: bool = False
    platform_admin_emails: str = ""
    max_upload_bytes: int = 8_000_000
    crawl_timeout_seconds: float = 8.0
    default_chunk_size: int = 800
    default_chunk_overlap: int = 120
    default_top_k: int = 4
    default_similarity_threshold: float = 0.45

    @property
    def origin_list(self) -> list[str]:
        return [item.strip() for item in self.allowed_origins.split(",") if item.strip()]

    @property
    def admin_emails(self) -> set[str]:
        return {item.strip().lower() for item in self.platform_admin_emails.split(",") if item.strip()}


@lru_cache
def get_settings() -> Settings:
    return Settings()
