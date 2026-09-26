"""Request and response models."""

from __future__ import annotations

import uuid
from typing import Literal

from pydantic import BaseModel, Field


class SignupIn(BaseModel):
    email: str = Field(min_length=3, max_length=320)
    password: str = Field(min_length=8, max_length=200)
    full_name: str = Field(default="", max_length=200)
    organization_name: str = Field(min_length=2, max_length=200)


class LoginIn(BaseModel):
    email: str
    password: str


class PasswordResetRequestIn(BaseModel):
    email: str


class PasswordResetConfirmIn(BaseModel):
    token: str
    password: str = Field(min_length=8, max_length=200)


class ProfileIn(BaseModel):
    full_name: str = Field(max_length=200)


class OrganizationIn(BaseModel):
    name: str = Field(min_length=2, max_length=200)


class MemberIn(BaseModel):
    email: str
    role: Literal["admin", "member"] = "member"


class BotIn(BaseModel):
    name: str = Field(min_length=1, max_length=160)
    language: str = "en"
    greeting: str = "Hello. How can I help?"
    instructions: str = ""
    primary_color: str = "#0f766e"
    chunk_size: int = Field(default=800, ge=200, le=2000)
    chunk_overlap: int = Field(default=120, ge=0, le=400)
    top_k: int = Field(default=4, ge=1, le=10)
    similarity_threshold: float = Field(default=0.45, ge=0, le=1)


class BotPatch(BaseModel):
    name: str | None = None
    language: str | None = None
    greeting: str | None = None
    instructions: str | None = None
    status: Literal["active", "paused"] | None = None
    primary_color: str | None = None
    chunk_size: int | None = Field(default=None, ge=200, le=2000)
    chunk_overlap: int | None = Field(default=None, ge=0, le=400)
    top_k: int | None = Field(default=None, ge=1, le=10)
    similarity_threshold: float | None = Field(default=None, ge=0, le=1)
    domains: list[str] | None = None


class WebsiteSourceIn(BaseModel):
    url: str
    max_pages: int = Field(default=8, ge=1, le=30)
    max_depth: int = Field(default=1, ge=0, le=3)


class ChatIn(BaseModel):
    message: str = Field(min_length=1, max_length=4000)
    visitor_id: str = Field(default="", max_length=80)
    conversation_id: uuid.UUID | None = None


class FeedbackIn(BaseModel):
    message_id: uuid.UUID
    rating: Literal["up", "down"]
    comment: str = ""


class IntegrationIn(BaseModel):
    provider: Literal["postgresql", "mysql", "supabase", "rest", "shopify", "woocommerce"]
    config: dict = Field(default_factory=dict)
    secrets: dict = Field(default_factory=dict)


class OrderLookupIn(BaseModel):
    order_number: str = Field(min_length=3, max_length=64)
    email: str


class FlagIn(BaseModel):
    key: str = Field(min_length=2, max_length=80)
    enabled: bool
    description: str = ""
