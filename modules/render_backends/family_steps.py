"""Family-specific iteration step functions shared across backends."""

import math
from collections.abc import Callable

StepFn = Callable[[float, float, dict[str, float]], tuple[float, float]]

# Coordinate scaling applied by the CPU renderers before mapping orbit points to
# histogram pixels.  Backends that generate their own pixel coordinates should
# divide raw step outputs by these values to stay visually consistent.
ORBIT_SCALES: dict[str, float] = {
    "clifford": 1.0,
    "dejong": 1.0,
    "svensson": 1.0,
    "gumowskimira": 20.0,
    "hopalong": 25.0,
    "ikeda": 1.0,
}


def clifford_step(x: float, y: float, eq: dict[str, float]) -> tuple[float, float]:
    a, b, c, d = eq["a"], eq["b"], eq["c"], eq["d"]
    nx = math.sin(a * y) + c * math.cos(a * x)
    ny = math.sin(b * x) + d * math.cos(b * y)
    return nx, ny


def dejong_step(x: float, y: float, eq: dict[str, float]) -> tuple[float, float]:
    a, b, c, d = eq["a"], eq["b"], eq["c"], eq["d"]
    nx = math.sin(a * y) - math.cos(b * x)
    ny = math.sin(c * x) - math.cos(d * y)
    return nx, ny


def svensson_step(x: float, y: float, eq: dict[str, float]) -> tuple[float, float]:
    a, b, c, d = eq["a"], eq["b"], eq["c"], eq["d"]
    nx = d * math.sin(a * x) - math.sin(b * y)
    ny = c * math.cos(a * x) + math.cos(b * y)
    return nx, ny


def gumowskimira_step(x: float, y: float, eq: dict[str, float]) -> tuple[float, float]:
    a, b, c, d = eq["a"], eq["b"], eq["c"], eq["d"]
    denom = abs(d) + x * x
    if denom < 1e-9:
        denom = 1e-9
    f_x = a * x + (c * x * x) / denom
    nx = b * y + f_x

    denom_nx = abs(d) + nx * nx
    if denom_nx < 1e-9:
        denom_nx = 1e-9
    f_nx = a * nx + (c * nx * nx) / denom_nx
    ny = -x + f_nx
    return nx, ny


def hopalong_step(x: float, y: float, eq: dict[str, float]) -> tuple[float, float]:
    a, b, c, d = eq["a"], eq["b"], eq["c"], eq["d"]
    sgn = 1.0 if x >= 0.0 else -1.0
    nx = y - sgn * math.sqrt(abs(b * x - c))
    ny = a - x + d
    return nx, ny


def ikeda_step(x: float, y: float, eq: dict[str, float]) -> tuple[float, float]:
    a, b, c, d = eq["a"], eq["b"], eq["c"], eq["d"]
    r2 = x * x + y * y
    denom = r2 + abs(c)
    if denom < 1e-9:
        denom = 1e-9
    t = a - b / denom
    nx = 1.0 + d * (x * math.cos(t) - y * math.sin(t))
    ny = d * (x * math.sin(t) + y * math.cos(t))
    return nx, ny


def ifs_select_transform(r: float, cumsum: tuple[float, ...]) -> int:
    if not cumsum:
        raise ValueError("Empty transform cumsum")
    for i, p in enumerate(cumsum):
        if r < p:
            return i
    return len(cumsum) - 1


def ifs_step(
    x: float,
    y: float,
    transforms: tuple[dict[str, float], ...],
    idx: int,
) -> tuple[float, float]:
    t = transforms[idx]
    nx = t["a"] * x + t["b"] * y + t["e"]
    ny = t["c"] * x + t["d"] * y + t["f"]
    return nx, ny


CUDA_STEP_TEMPLATES: dict[str, str] = {
    "clifford": """
    double nx = sin(a * y) + c * cos(a * x);
    double ny = sin(b * x) + d * cos(b * y);
    x = nx; y = ny;
    """,
    "dejong": """
    double nx = sin(a * y) - cos(b * x);
    double ny = sin(c * x) - cos(d * y);
    x = nx; y = ny;
    """,
    "svensson": """
    double nx = d * sin(a * x) - sin(b * y);
    double ny = c * cos(a * x) + cos(b * y);
    x = nx; y = ny;
    """,
    "gumowskimira": """
    double denom = fabs(d) + x*x;
    if (denom < 1e-9) denom = 1e-9;
    double f_x = a*x + (c*x*x) / denom;
    double nx = b*y + f_x;
    double denom_nx = fabs(d) + nx*nx;
    if (denom_nx < 1e-9) denom_nx = 1e-9;
    double f_nx = a*nx + (c*nx*nx) / denom_nx;
    double ny = -x + f_nx;
    x = nx; y = ny;
    """,
    "hopalong": """
    double sgn = (x >= 0.0) ? 1.0 : -1.0;
    double nx = y - sgn * sqrt(fabs(b*x - c));
    double ny = a - x + d;
    x = nx; y = ny;
    """,
    "ikeda": """
    double r2 = x*x + y*y;
    double denom = r2 + fabs(c);
    if (denom < 1e-9) denom = 1e-9;
    double t = a - b / denom;
    double nx = 1.0 + d * (x*cos(t) - y*sin(t));
    double ny = d * (x*sin(t) + y*cos(t));
    x = nx; y = ny;
    """,
}


def normalize_ifs_probs(transforms: list[dict[str, float]]) -> list[float]:
    if not transforms:
        return []
    probs = [t.get("prob", 0.25) for t in transforms]
    total = sum(probs)
    if total <= 0:
        n = len(transforms)
        return [1.0 / n] * n
    return [p / total for p in probs]
