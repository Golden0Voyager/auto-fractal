"""CPU render backend wrapping existing family offline renderers."""

from collections.abc import Callable
from typing import Any

import numpy as np
from models.schemas import FractalParams

from modules.clifford.offline import render_clifford
from modules.dejong.offline import render_dejong
from modules.gumowskimira.offline import render_gumowskimira
from modules.hopalong.offline import render_hopalong
from modules.ifs.offline import render_ifs
from modules.ikeda.offline import render_ikeda
from modules.lsystem.offline import render_lsystem
from modules.svensson.offline import render_svensson

_FAMILY_RENDERERS: dict[str, Any] = {
    "clifford": render_clifford,
    "dejong": render_dejong,
    "svensson": render_svensson,
    "gumowskimira": render_gumowskimira,
    "hopalong": render_hopalong,
    "ikeda": render_ikeda,
}


class CPUBackend:
    """CPU backend using existing Numba/NumPy family renderers."""

    name = "cpu"

    def is_available(self) -> bool:
        return True

    def render(
        self,
        params: FractalParams,
        progress_callback: Callable[[float], None] | None = None,
    ) -> np.ndarray:
        if params.family == "lsystem":
            return render_lsystem(
                axiom=params.axiom,
                rules=[r.model_dump() for r in params.rules],
                iterations=params.iterations,
                angle=params.angle,
                step_length=params.step_length,
                starting_angle=params.starting_angle,
                draw_symbols=params.draw_symbols,
                push_pop_symbols=params.push_pop_symbols,
                turn_symbols=params.turn_symbols.model_dump(),
                width=params.output_recipe.width,
                height=params.output_recipe.height,
                zoom=params.view.zoom,
                offset_x=params.view.offset_x,
                offset_y=params.view.offset_y,
                gamma=params.view.gamma,
                exposure=params.view.exposure,
                color=params.color.model_dump(),
                progress_callback=progress_callback,
            )

        if params.family == "ifs":
            return render_ifs(
                transforms=[t.model_dump() for t in params.transforms],
                width=params.output_recipe.width,
                height=params.output_recipe.height,
                iterations=params.iterations,
                zoom=params.view.zoom,
                offset_x=params.view.offset_x,
                offset_y=params.view.offset_y,
                progress_callback=progress_callback,
            )

        if params.family not in _FAMILY_RENDERERS:
            raise ValueError(f"Unknown attractor family: {params.family}")

        render_fn = _FAMILY_RENDERERS[params.family]
        return render_fn(
            a=params.equations.a,
            b=params.equations.b,
            c=params.equations.c,
            d=params.equations.d,
            width=params.output_recipe.width,
            height=params.output_recipe.height,
            iterations=params.output_recipe.iterations,
            zoom=params.view.zoom,
            offset_x=params.view.offset_x,
            offset_y=params.view.offset_y,
            progress_callback=progress_callback,
        )
