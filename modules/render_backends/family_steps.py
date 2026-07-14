"""Family-specific iteration step functions shared across backends."""

import math
from typing import Callable

StepFn = Callable[[float, float, dict[str, float]], tuple[float, float]]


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
    # f(x) = a*x + (2*(1-a)*x*x)/(1+x*x)
    fx = a * x + (2.0 * (1.0 - a) * x * x) / (1.0 + x * x)
    nx = y + fx
    ny = -x + fx + b * y + c * y * y / (1.0 + d * y * y)
    return nx, ny


def hopalong_step(x: float, y: float, eq: dict[str, float]) -> tuple[float, float]:
    a, b, c = eq["a"], eq["b"], eq["c"]
    nx = y - math.copysign(math.sqrt(abs(b * x - c)), x)
    ny = a - x
    return nx, ny


def ikeda_step(x: float, y: float, eq: dict[str, float]) -> tuple[float, float]:
    a, b, c, d = eq["a"], eq["b"], eq["c"], eq["d"]
    t = c - 6.0 / (1.0 + x * x + y * y)
    nx = a + b * (x * math.cos(t) - y * math.sin(t))
    ny = b * (x * math.sin(t) + y * math.cos(t))
    return nx, ny


def ifs_select_transform(r: float, cumsum: tuple[float, ...]) -> int:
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
    double fx = a * x + (2.0 * (1.0 - a) * x * x) / (1.0 + x * x);
    double nx = y + fx;
    double ny = -x + fx + b * y + c * y * y / (1.0 + d * y * y);
    x = nx; y = ny;
    """,
    "hopalong": """
    double nx = y - (b * x - c >= 0.0 ? 1.0 : -1.0) * sqrt(fabs(b * x - c));
    double ny = a - x;
    x = nx; y = ny;
    """,
    "ikeda": """
    double t = c - 6.0 / (1.0 + x * x + y * y);
    double nx = a + b * (x * cos(t) - y * sin(t));
    double ny = b * (x * sin(t) + y * cos(t));
    x = nx; y = ny;
    """,
}


def normalize_ifs_probs(transforms: list[dict[str, float]]) -> list[float]:
    probs = [t.get("prob", 0.25) for t in transforms]
    total = sum(probs)
    if total <= 0:
        n = len(transforms)
        return [1.0 / n] * n
    return [p / total for p in probs]
