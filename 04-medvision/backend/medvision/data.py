"""Dataset access for training / indexing scripts.

Every split is returned as ``(images uint8 [N,H,W,C], labels int64 [N])`` at the task's
native resolution. MedMNIST+ ships as ``.npz`` files; the brain-MRI dataset is an image
folder that we convert once into a cached ``.npz``.
"""

from __future__ import annotations

from pathlib import Path

import numpy as np
from PIL import Image

from .config import CACHE_DIR, RAW_DIR, SEED
from .imaging import pad_to_square
from .tasks import TaskSpec

MEDMNIST_FILES = {
    "pneumonia": "pneumoniamnist_224.npz",
    "derma": "dermamnist_128.npz",
    "blood": "bloodmnist_128.npz",
}
MEDMNIST_URL = "https://zenodo.org/records/10519652/files/{name}?download=1"
BRAIN_HF_REPO = "BJyotibrat/Masoud-Nickparvar-Brain-Tumor-MRI-Dataset"
BRAIN_DIR = RAW_DIR / "brain_mri"
BRAIN_CACHE = CACHE_DIR / "brain_224.npz"
BRAIN_CLASSES = ("glioma", "meningioma", "notumor", "pituitary")


def _ensure_channels(images: np.ndarray) -> np.ndarray:
    return images[..., None] if images.ndim == 3 else images


def build_brain_cache(size: int = 224, val_fraction: float = 0.1) -> Path:
    """Convert the brain MRI image folder into a stratified train/val/test npz."""
    rng = np.random.default_rng(SEED)
    out: dict[str, list] = {
        f"{s}_{k}": [] for s in ("train", "val", "test") for k in ("images", "labels", "files")
    }

    def load(path: Path) -> np.ndarray:
        with Image.open(path) as im:
            img = pad_to_square(im.convert("L")).resize((size, size), Image.Resampling.LANCZOS)
            return np.asarray(img, dtype=np.uint8)

    for split_dir, splits in (("Training", ("train", "val")), ("Testing", ("test",))):
        for label, cls in enumerate(BRAIN_CLASSES):
            files = sorted((BRAIN_DIR / split_dir / cls).glob("*.jpg"))
            if not files:
                raise FileNotFoundError(f"no images in {BRAIN_DIR / split_dir / cls}; run setup.sh first")
            order = rng.permutation(len(files)) if len(splits) == 2 else np.arange(len(files))
            n_val = int(round(len(files) * val_fraction)) if len(splits) == 2 else 0
            for rank, idx in enumerate(order):
                split = "val" if rank < n_val else splits[0]
                f = files[idx]
                out[f"{split}_images"].append(load(f))
                out[f"{split}_labels"].append(label)
                out[f"{split}_files"].append(f"{split_dir}/{cls}/{f.name}")

    arrays = {}
    for s in ("train", "val", "test"):
        arrays[f"{s}_images"] = np.stack(out[f"{s}_images"])
        arrays[f"{s}_labels"] = np.asarray(out[f"{s}_labels"], dtype=np.int64)
        arrays[f"{s}_files"] = np.asarray(out[f"{s}_files"])
    BRAIN_CACHE.parent.mkdir(parents=True, exist_ok=True)
    np.savez(BRAIN_CACHE, **arrays)
    return BRAIN_CACHE


def load_split(task: TaskSpec, split: str) -> tuple[np.ndarray, np.ndarray]:
    """Return images (uint8 [N,H,W,C]) and integer labels for a split."""
    if task.key == "brain":
        if not BRAIN_CACHE.exists():
            build_brain_cache()
        with np.load(BRAIN_CACHE) as z:
            images, labels = z[f"{split}_images"], z[f"{split}_labels"]
    else:
        path = RAW_DIR / "medmnist" / MEDMNIST_FILES[task.key]
        if not path.exists():
            raise FileNotFoundError(f"{path} missing; run setup.sh (or scripts/prepare_data.py) first")
        with np.load(path) as z:
            images, labels = z[f"{split}_images"], z[f"{split}_labels"]
    images = _ensure_channels(np.asarray(images, dtype=np.uint8))
    labels = np.asarray(labels, dtype=np.int64).reshape(-1)
    return images, labels


def dataset_available(task: TaskSpec) -> bool:
    if task.key == "brain":
        return BRAIN_CACHE.exists() or (BRAIN_DIR / "Testing").exists()
    return (RAW_DIR / "medmnist" / MEDMNIST_FILES[task.key]).exists()
