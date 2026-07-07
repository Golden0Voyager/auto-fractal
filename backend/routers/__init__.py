"""API routers package."""

from routers.agent import router as agent_router
from routers.animation import router as animation_router
from routers.render import router as render_router
from routers.snapshots import router as snapshots_router
from routers.visual_anchors import router as visual_anchors_router

__all__ = [
    "agent_router",
    "animation_router",
    "render_router",
    "snapshots_router",
    "visual_anchors_router",
]
