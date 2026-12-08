"""Image helpers shared by training, inference and the API."""

from __future__ import annotations

import base64
import io

import numpy as np
from PIL import Image, ImageOps

from .tasks import TaskSpec

MAX_STORE_SIDE = 1024


def pad_to_square(img: Image.Image, fill: int | tuple[int, int, int] = 0) -> Image.Image:
    w, h = img.size
    if w == h:
        return img
    side = max(w, h)
    canvas = Image.new(img.mode, (side, side), fill)
    canvas.paste(img, ((side - w) // 2, (side - h) // 2))
    return canvas


def open_image(data: bytes) -> Image.Image:
    """Decode an uploaded image, honour EXIF orientation and normalise the mode."""
    img = Image.open(io.BytesIO(data))
    img = ImageOps.exif_transpose(img)
    if img.mode in ("I;16", "I;16B", "I", "F"):
        arr = np.asarray(img, dtype=np.float32)
        lo, hi = np.percentile(arr, [0.5, 99.5])
        arr = np.clip((arr - lo) / max(hi - lo, 1e-6) * 255.0, 0, 255).astype(np.uint8)
        img = Image.fromarray(arr, mode="L")
    elif img.mode in ("RGBA", "LA", "P", "CMYK", "YCbCr", "1"):
        img = img.convert("RGB")
    if img.mode == "RGB" and is_grayscale(img):
        img = img.convert("L")
    if max(img.size) > MAX_STORE_SIDE:
        img.thumbnail((MAX_STORE_SIDE, MAX_STORE_SIDE), Image.Resampling.LANCZOS)
    return img


def is_grayscale(img: Image.Image, tol: float = 3.0) -> bool:
    if img.mode == "L":
        return True
    arr = np.asarray(img.convert("RGB").resize((64, 64)), dtype=np.float32)
    return float(np.abs(arr[..., 0] - arr[..., 1]).mean() + np.abs(arr[..., 1] - arr[..., 2]).mean()) < tol


def to_native_array(img: Image.Image, task: TaskSpec) -> np.ndarray:
    """Convert a PIL image to the task's native dataset format: uint8 [H,W,C]."""
    img = img.convert("L") if task.channels == 1 else img.convert("RGB")
    if task.pad_to_square:
        img = pad_to_square(img)
    img = img.resize((task.native_size, task.native_size), Image.Resampling.LANCZOS)
    arr = np.asarray(img, dtype=np.uint8)
    return arr[..., None] if arr.ndim == 2 else arr


def png_bytes(arr_or_img: np.ndarray | Image.Image, optimize: bool = False) -> bytes:
    img = arr_or_img if isinstance(arr_or_img, Image.Image) else Image.fromarray(np.squeeze(arr_or_img))
    buf = io.BytesIO()
    img.save(buf, format="PNG", optimize=optimize)
    return buf.getvalue()


def data_url(png: bytes) -> str:
    return "data:image/png;base64," + base64.b64encode(png).decode("ascii")


def thumbnail(img: Image.Image, side: int = 160) -> Image.Image:
    t = img.copy()
    t.thumbnail((side, side), Image.Resampling.LANCZOS)
    return t


# Colour maps (anchor colours, linearly interpolated to a 256-entry LUT) — mirrored in the web client.
COLORMAPS: dict[str, list[tuple[int, int, int]]] = {
    "inferno": [
        (0, 0, 4),
        (40, 11, 84),
        (101, 21, 110),
        (159, 42, 99),
        (212, 72, 66),
        (245, 125, 21),
        (250, 193, 39),
        (252, 255, 164),
    ],
    "jet": [(0, 0, 131), (0, 60, 170), (5, 255, 255), (255, 255, 0), (250, 0, 0), (128, 0, 0)],
    "cyan": [(5, 7, 13), (8, 51, 68), (14, 116, 144), (34, 211, 238), (165, 243, 252), (255, 255, 255)],
}


def lut(name: str) -> np.ndarray:
    anchors = np.asarray(COLORMAPS.get(name, COLORMAPS["inferno"]), dtype=np.float32)
    xs = np.linspace(0, 1, len(anchors))
    t = np.linspace(0, 1, 256)
    return np.stack([np.interp(t, xs, anchors[:, c]) for c in range(3)], axis=1).astype(np.uint8)


def overlay(img: Image.Image, cam_u8: np.ndarray, cmap: str = "jet", alpha: float = 0.45) -> Image.Image:
    base = img.convert("RGB")
    heat = Image.fromarray(lut(cmap)[cam_u8]).resize(base.size, Image.Resampling.BILINEAR)
    a = (
        np.asarray(Image.fromarray(cam_u8).resize(base.size, Image.Resampling.BILINEAR), dtype=np.float32)
        / 255.0
    )
    a = np.clip(a * 1.4, 0, 1)[..., None] * alpha
    out = np.asarray(base, dtype=np.float32) * (1 - a) + np.asarray(heat, dtype=np.float32) * a
    return Image.fromarray(out.clip(0, 255).astype(np.uint8))
