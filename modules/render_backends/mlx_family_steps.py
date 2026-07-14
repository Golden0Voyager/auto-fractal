"""MLX-native vectorized orbit-attractor step functions.

The scalar step functions in :mod:`modules.render_backends.family_steps` use the
standard-library :mod:`math` module, which does not accept
:class:`mlx.core.array` inputs.  This module provides equivalent vectorized
formulas using MLX operations so the MLX render backend can iterate whole
batches of seeds on the GPU/ANE.

``mlx.core`` is lazy-imported inside each step function so this module can be
imported on machines without MLX installed.
"""

from __future__ import annotations

import functools
from collections.abc import Callable
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    import mlx.core as mx


@functools.lru_cache(maxsize=1)
def _mlx_step_functions() -> dict[str, Callable]:
    """Return a mapping of family names to MLX-native step functions."""

    def _clifford_step(  # pragma: no cover
        x: mx.array, y: mx.array, eq: dict[str, float]
    ) -> tuple[mx.array, mx.array]:
        import mlx.core as mx

        a, b, c, d = eq["a"], eq["b"], eq["c"], eq["d"]
        nx = mx.sin(a * y) + c * mx.cos(a * x)
        ny = mx.sin(b * x) + d * mx.cos(b * y)
        return nx, ny

    def _dejong_step(  # pragma: no cover
        x: mx.array, y: mx.array, eq: dict[str, float]
    ) -> tuple[mx.array, mx.array]:
        import mlx.core as mx

        a, b, c, d = eq["a"], eq["b"], eq["c"], eq["d"]
        nx = mx.sin(a * y) - mx.cos(b * x)
        ny = mx.sin(c * x) - mx.cos(d * y)
        return nx, ny

    def _svensson_step(  # pragma: no cover
        x: mx.array, y: mx.array, eq: dict[str, float]
    ) -> tuple[mx.array, mx.array]:
        import mlx.core as mx

        a, b, c, d = eq["a"], eq["b"], eq["c"], eq["d"]
        nx = d * mx.sin(a * x) - mx.sin(b * y)
        ny = c * mx.cos(a * x) + mx.cos(b * y)
        return nx, ny

    def _gumowskimira_step(  # pragma: no cover
        x: mx.array, y: mx.array, eq: dict[str, float]
    ) -> tuple[mx.array, mx.array]:
        import mlx.core as mx

        a, b, c, d = eq["a"], eq["b"], eq["c"], eq["d"]
        denom = mx.abs(d) + x * x
        denom = mx.where(denom < 1e-9, 1e-9, denom)
        f_x = a * x + (c * x * x) / denom
        nx = b * y + f_x
        denom_nx = mx.abs(d) + nx * nx
        denom_nx = mx.where(denom_nx < 1e-9, 1e-9, denom_nx)
        f_nx = a * nx + (c * nx * nx) / denom_nx
        ny = -x + f_nx
        return nx, ny

    def _hopalong_step(  # pragma: no cover
        x: mx.array, y: mx.array, eq: dict[str, float]
    ) -> tuple[mx.array, mx.array]:
        import mlx.core as mx

        a, b, c, d = eq["a"], eq["b"], eq["c"], eq["d"]
        sgn = mx.where(x >= 0.0, 1.0, -1.0)
        nx = y - sgn * mx.sqrt(mx.abs(b * x - c))
        ny = a - x + d
        return nx, ny

    def _ikeda_step(  # pragma: no cover
        x: mx.array, y: mx.array, eq: dict[str, float]
    ) -> tuple[mx.array, mx.array]:
        import mlx.core as mx

        a, b, c, d = eq["a"], eq["b"], eq["c"], eq["d"]
        r2 = x * x + y * y
        denom = r2 + mx.abs(c)
        denom = mx.where(denom < 1e-9, 1e-9, denom)
        t = a - b / denom
        nx = 1.0 + d * (x * mx.cos(t) - y * mx.sin(t))
        ny = d * (x * mx.sin(t) + y * mx.cos(t))
        return nx, ny

    return {
        "clifford": _clifford_step,
        "dejong": _dejong_step,
        "svensson": _svensson_step,
        "gumowskimira": _gumowskimira_step,
        "hopalong": _hopalong_step,
        "ikeda": _ikeda_step,
    }
