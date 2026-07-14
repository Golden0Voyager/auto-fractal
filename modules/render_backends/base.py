"""Base types and exceptions for render backends."""

from collections.abc import Callable
from typing import Protocol, runtime_checkable

import numpy as np
from models.schemas import FractalParams


class DeviceNotAvailableError(RuntimeError):
    """Raised when a requested GPU/MLX backend is not available."""


class GPUMemoryError(RuntimeError):
    """Raised when a GPU backend runs out of memory."""


@runtime_checkable
class RenderBackend(Protocol):
    """Protocol for offline render backends."""

    @property
    def name(self) -> str:
        """Human-readable backend name."""
        ...

    def is_available(self) -> bool:
        """Return True if this backend can run on the current machine."""
        ...

    def render(
        self,
        params: FractalParams,
        progress_callback: Callable[[float], None] | None = None,
    ) -> np.ndarray:
        """Render a fractal and return the raw rendered image data.

        The exact dtype and shape are family-specific (e.g. a ``uint32``
        density histogram for orbit families, or an RGB array for L-Systems).
        """
        ...
