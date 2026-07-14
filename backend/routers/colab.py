"""Colab notebook generation endpoint."""

import json
from pathlib import Path

from fastapi import APIRouter
from models.schemas import FractalParams
from pydantic import BaseModel

router = APIRouter(prefix="/api/v1/colab")


class NotebookResponse(BaseModel):
    notebook: str


_NOTEBOOK_TEMPLATE = (Path(__file__).parent.parent.parent / "notebooks" / "auto_fractal_colab_render.ipynb").read_text()


@router.post("/notebook", response_model=NotebookResponse)
async def generate_notebook(params: FractalParams) -> NotebookResponse:
    """Generate a Colab notebook pre-filled with the given params."""
    notebook = json.loads(_NOTEBOOK_TEMPLATE)
    # Inject params JSON into the load-params cell.
    for cell in notebook["cells"]:
        if cell["cell_type"] == "code" and "PARAMS_JSON" in "\n".join(cell["source"]):
            cell["source"] = [
                "import json",
                f"PARAMS_JSON = '''{params.model_dump_json()}'''",
                "params_dict = json.loads(PARAMS_JSON)",
            ]
            break
    return NotebookResponse(notebook=json.dumps(notebook))
