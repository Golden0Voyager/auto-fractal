"""API routers package."""

from routers.agent import router as agent_router
from routers.animation import router as animation_router
from routers.params import router as params_router
from routers.render import router as render_router

__all__ = ["agent_router", "animation_router", "params_router", "render_router"]
