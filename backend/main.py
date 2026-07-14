"""FastAPI application entry point for auto_fractal."""

from contextlib import asynccontextmanager

from config import settings
from database import init_database
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from routers import (
    agent_router,
    animation_router,
    colab,
    render_router,
    snapshots_router,
    visual_anchors_router,
)
from services.queue import animation_queue, render_queue


@asynccontextmanager
async def lifespan(app: FastAPI):  # noqa: ARG001
    """Application lifespan manager."""
    init_database()
    render_queue.recover_jobs()
    animation_queue.recover_jobs()
    yield


app = FastAPI(
    title="auto_fractal",
    description="《溯源与异化》分形生成艺术后端",
    version="0.1.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(visual_anchors_router)
app.include_router(snapshots_router)
app.include_router(render_router)
app.include_router(animation_router)
app.include_router(agent_router)
app.include_router(colab.router)


@app.get("/health")
async def health_check() -> dict[str, str]:
    """Health check endpoint."""
    return {"status": "ok"}


@app.get("/")
async def root() -> dict[str, str]:
    """Root endpoint."""
    return {"message": "auto_fractal backend is running"}
