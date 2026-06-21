"""Shared Pydantic schemas for auto_fractal parameters."""

from typing import Literal

from pydantic import BaseModel, Field


class CliffordEquations(BaseModel):
    """Clifford attractor equation parameters."""

    a: float = Field(ge=-3.0, le=3.0, default=-1.4)
    b: float = Field(ge=-3.0, le=3.0, default=1.6)
    c: float = Field(ge=-3.0, le=3.0, default=1.0)
    d: float = Field(ge=-3.0, le=3.0, default=0.7)


class RenderSettings(BaseModel):
    """Shared rendering settings."""

    iterations: int = Field(ge=1_000, le=500_000_000, default=10_000_000)
    width: int = Field(ge=64, le=8192, default=1920)
    height: int = Field(ge=64, le=8192, default=1080)
    zoom: float = Field(ge=0.1, le=10.0, default=1.0)
    offset_x: float = Field(default=0.0)
    offset_y: float = Field(default=0.0)
    gamma: float = Field(ge=0.1, le=5.0, default=1.0)
    exposure: float = Field(ge=0.1, le=10.0, default=1.0)
    format: Literal["tiff", "png"] = Field(default="tiff")


class ColorSettings(BaseModel):
    """Color and palette settings."""

    palette: Literal["inferno", "viridis", "plasma", "magma", "custom"] = Field(
        default="inferno"
    )
    background: tuple[float, float, float] = Field(default=(0.0, 0.0, 0.0))


class CliffordParams(BaseModel):
    """Canonical parameter model for Clifford attractor."""

    family: Literal["clifford"] = "clifford"
    version: Literal["1.0.0"] = "1.0.0"
    equations: CliffordEquations = Field(default_factory=CliffordEquations)
    render: RenderSettings = Field(default_factory=RenderSettings)
    color: ColorSettings = Field(default_factory=ColorSettings)
