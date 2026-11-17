"""Shared contracts for offline render backends."""

from collections.abc import Callable
from dataclasses import dataclass
from typing import Protocol

import numpy as np
from models.schemas import FractalParams


class DeviceNotAvailableError(RuntimeError):
    """Raised when a requested render device cannot be used."""


class GPUMemoryError(RuntimeError):
    """Raised when a GPU cannot allocate the requested render buffers."""


@dataclass(frozen=True)
class BackendAvailability:
    """Runtime availability details for an optional render backend."""

    available: bool
    detail: str
    device_count: int = 0


class RenderBackend(Protocol):
    """Interface implemented by every offline rendering backend."""

    name: str

    def is_available(self) -> bool:
        """Return whether this backend can render on the current machine."""
        ...

    def render(
        self,
        params: FractalParams,
        progress_callback: Callable[[float], None] | None = None,
    ) -> np.ndarray:
        """Render canonical parameters to an image or density histogram."""
        ...
