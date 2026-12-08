"""Modality router: picks the right specialist model for an arbitrary image.

Hand-crafted, resolution-independent appearance features (grey thumbnail, intensity
histogram, colour statistics, edge energy) feed a multinomial logistic regression
trained with scikit-learn. The fitted parameters are stored as plain JSON.
"""

from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

from .config import MODELS_DIR

ROUTER_PATH = MODELS_DIR / "router.json"


def router_features(img: Image.Image) -> np.ndarray:
    rgb = img.convert("RGB").resize((64, 64), Image.Resampling.BILINEAR)
    arr = np.asarray(rgb, dtype=np.float32) / 255.0
    gray_img = rgb.convert("L")
    gray = np.asarray(gray_img, dtype=np.float32) / 255.0
    thumb = np.asarray(gray_img.resize((12, 12), Image.Resampling.BOX), dtype=np.float32).ravel() / 255.0
    hist = np.histogram(gray, bins=16, range=(0, 1))[0].astype(np.float32) / gray.size
    hsv = np.asarray(rgb.convert("HSV"), dtype=np.float32) / 255.0
    sat, hue = hsv[..., 1], hsv[..., 0]
    hue_hist = np.histogram(hue, bins=8, range=(0, 1), weights=sat)[0].astype(np.float32) / gray.size
    rg = arr[..., 0] - arr[..., 1]
    yb = 0.5 * (arr[..., 0] + arr[..., 1]) - arr[..., 2]
    colorfulness = np.sqrt(rg.std() ** 2 + yb.std() ** 2) + 0.3 * np.sqrt(rg.mean() ** 2 + yb.mean() ** 2)
    edges = np.asarray(gray_img.filter(ImageFilter.FIND_EDGES), dtype=np.float32) / 255.0
    border = np.concatenate([gray[:4].ravel(), gray[-4:].ravel(), gray[:, :4].ravel(), gray[:, -4:].ravel()])
    stats = np.array(
        [
            *arr.mean(axis=(0, 1)),
            *arr.std(axis=(0, 1)),
            sat.mean(),
            sat.std(),
            colorfulness,
            (gray < 0.04).mean(),
            (gray > 0.96).mean(),
            edges.mean(),
            edges.std(),
            border.mean(),
            border.std(),
            gray[24:40, 24:40].mean() - gray.mean(),
        ],
        dtype=np.float32,
    )
    return np.concatenate([thumb, hist, hue_hist, stats])


@dataclass
class RouterModel:
    classes: list[str]
    mean: np.ndarray
    scale: np.ndarray
    coef: np.ndarray
    intercept: np.ndarray
    metrics: dict

    @classmethod
    def load(cls, path: Path = ROUTER_PATH) -> RouterModel:
        d = json.loads(path.read_text())
        return cls(
            classes=d["classes"],
            mean=np.asarray(d["mean"], dtype=np.float32),
            scale=np.asarray(d["scale"], dtype=np.float32),
            coef=np.asarray(d["coef"], dtype=np.float32),
            intercept=np.asarray(d["intercept"], dtype=np.float32),
            metrics=d.get("metrics", {}),
        )

    def predict_proba(self, img: Image.Image) -> dict[str, float]:
        x = (router_features(img) - self.mean) / self.scale
        logits = self.coef @ x + self.intercept
        p = np.exp(logits - logits.max())
        p /= p.sum()
        return {c: float(v) for c, v in zip(self.classes, p, strict=True)}
