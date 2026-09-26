"""Version 1 router."""

from fastapi import APIRouter

from app.api.v1.endpoints import (
    admin,
    analytics,
    auth,
    bots,
    chat,
    conversations,
    health,
    integrations,
    knowledge_base,
    organizations,
    sources,
    usage,
)

api_router = APIRouter()
api_router.include_router(auth.router)
api_router.include_router(organizations.router)
api_router.include_router(bots.router)
api_router.include_router(sources.router)
api_router.include_router(knowledge_base.router)
api_router.include_router(chat.router)
api_router.include_router(conversations.router)
api_router.include_router(integrations.router)
api_router.include_router(analytics.router)
api_router.include_router(usage.router)
api_router.include_router(admin.router)
api_router.include_router(health.router)
