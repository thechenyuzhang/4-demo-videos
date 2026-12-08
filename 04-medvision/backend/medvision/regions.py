"""Turn a Grad-CAM heatmap into a structured, human-readable region description."""

from __future__ import annotations

from collections import deque
from typing import Any

import numpy as np

from .tasks import TaskSpec

THRESHOLD = 0.5


def _components(mask: np.ndarray) -> int:
    """Count 4-connected components on a coarse grid (cheap BFS)."""
    h, w = mask.shape
    seen = np.zeros_like(mask, dtype=bool)
    count = 0
    for y in range(h):
        for x in range(w):
            if mask[y, x] and not seen[y, x]:
                count += 1
                q = deque([(y, x)])
                seen[y, x] = True
                while q:
                    cy, cx = q.popleft()
                    for ny, nx in ((cy + 1, cx), (cy - 1, cx), (cy, cx + 1), (cy, cx - 1)):
                        if 0 <= ny < h and 0 <= nx < w and mask[ny, nx] and not seen[ny, nx]:
                            seen[ny, nx] = True
                            q.append((ny, nx))
    return count


def _h3(x: float) -> str:
    return "左侧" if x < 0.4 else ("右侧" if x > 0.6 else "中部")


def _v3(y: float) -> str:
    return "上部" if y < 0.4 else ("下部" if y > 0.6 else "中部")


def _location(spec: TaskSpec, cx: float, cy: float, bbox: list[float]) -> tuple[str, str]:
    """Return (anatomical description, plain image-space description)."""
    image_space = f"影像{_v3(cy)}{_h3(cx)}".replace("中部中部", "中央")
    if spec.key == "pneumonia":
        # radiological convention: image left = patient right
        side = "纵隔/肺门中线区" if abs(cx - 0.5) < 0.08 else ("右肺" if cx < 0.5 else "左肺")
        zones = []
        for lo, hi, name in ((0.0, 0.4, "上"), (0.4, 0.65, "中"), (0.65, 1.01, "下")):
            if bbox[1] < hi and bbox[3] > lo:
                zones.append(name)
        zone = "".join(zones[:2]) + "野" if zones else "中野"
        if side.startswith("纵隔"):
            return f"{side}（{zone}水平）", image_space
        return f"患者{side}{zone}（{image_space}）", image_space
    if spec.key == "brain":
        dist = float(np.hypot(cx - 0.5, cy - 0.5))
        rel = "近中线/中央区" if dist < 0.15 else ("周边皮层区" if dist > 0.33 else "旁中央区")
        return f"{image_space}，{rel}", image_space
    if spec.key == "derma":
        dist = float(np.hypot(cx - 0.5, cy - 0.5))
        rel = "病灶中心区域" if dist < 0.18 else "病灶边缘/周边皮肤"
        return f"{rel}（{image_space}）", image_space
    dist = float(np.hypot(cx - 0.5, cy - 0.5))
    rel = "细胞核/胞体中心" if dist < 0.2 else "胞体边缘或背景区域"
    return f"{rel}（{image_space}）", image_space


def describe_region(cam: np.ndarray, spec: TaskSpec) -> dict[str, Any]:
    h, w = cam.shape
    mask = cam >= THRESHOLD
    area = float(mask.mean())
    if not mask.any():
        return {
            "description": "热力图无明显集中区域",
            "image_space": "—",
            "area_pct": 0.0,
            "centroid": [0.5, 0.5],
            "bbox": [0.0, 0.0, 1.0, 1.0],
            "peak": [0.5, 0.5],
            "components": 0,
            "focality": "弥散",
        }
    ys, xs = np.nonzero(mask)
    wts = cam[ys, xs]
    cx, cy = float((xs * wts).sum() / wts.sum() / w), float((ys * wts).sum() / wts.sum() / h)
    bbox = [float(xs.min() / w), float(ys.min() / h), float((xs.max() + 1) / w), float((ys.max() + 1) / h)]
    py, px = np.unravel_index(int(np.argmax(cam)), cam.shape)
    coarse = mask[:: max(1, h // 32), :: max(1, w // 32)]
    comps = _components(coarse)
    focality = "局灶性" if area < 0.12 and comps <= 2 else ("多灶性" if comps >= 3 else "片状/较广泛")
    anatomical, image_space = _location(spec, cx, cy, bbox)
    return {
        "description": anatomical,
        "image_space": image_space,
        "area_pct": round(area * 100, 1),
        "centroid": [round(cx, 3), round(cy, 3)],
        "bbox": [round(v, 3) for v in bbox],
        "peak": [round(px / w, 3), round(py / h, 3)],
        "components": comps,
        "focality": focality,
        "mean_activation": round(float(wts.mean()), 3),
    }
