"""Build the feature-space index for a trained task.

Computes penultimate-layer embeddings of a stratified test-set subset, fits UMAP (cosine)
for the 2-D explorer, measures kNN separability, writes a thumbnail sprite and caches the
full-resolution case images for similar-case retrieval.

    uv run python scripts/build_index.py --task brain
"""

from __future__ import annotations

import argparse
import json
import sys
import time
from pathlib import Path

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from medvision.config import CACHE_DIR, MODELS_DIR, SEED  # noqa: E402
from medvision.data import load_split  # noqa: E402
from medvision.modeling import embed_and_predict, get_device, load_trained  # noqa: E402
from medvision.tasks import TASK_ORDER, TASKS, TaskSpec  # noqa: E402

MAX_POINTS = 1200
TILE = 64
SPRITE_COLS = 40


def stratified_subset(labels: np.ndarray, n_max: int, seed: int) -> np.ndarray:
    if len(labels) <= n_max:
        return np.arange(len(labels))
    rng = np.random.default_rng(seed)
    classes, counts = np.unique(labels, return_counts=True)
    # proportional allocation with a floor so rare classes stay visible
    alloc = np.maximum(np.minimum(counts, 40), np.floor(counts / counts.sum() * n_max)).astype(int)
    while alloc.sum() > n_max:
        alloc[np.argmax(alloc)] -= 1
    picked = [
        rng.choice(np.where(labels == c)[0], size=a, replace=False)
        for c, a in zip(classes, alloc, strict=True)
    ]
    return np.sort(np.concatenate(picked))


def knn_accuracy(emb: np.ndarray, labels: np.ndarray, k: int = 10) -> float:
    sims = emb @ emb.T
    np.fill_diagonal(sims, -np.inf)
    nn = np.argpartition(-sims, k, axis=1)[:, :k]
    votes = labels[nn]
    pred = np.array([np.bincount(v, minlength=labels.max() + 1).argmax() for v in votes])
    return float((pred == labels).mean())


def build_index(task: TaskSpec) -> dict:
    import umap  # heavy import (numba) — only needed offline

    t0 = time.time()
    device = get_device()
    model = load_trained(task, device)
    images, labels = load_split(task, "test")
    subset = stratified_subset(labels, MAX_POINTS, SEED)
    images, labels = images[subset], labels[subset]
    emb, probs = embed_and_predict(model, images, task, device)
    emb = emb / np.linalg.norm(emb, axis=1, keepdims=True).clip(1e-8)

    reducer = umap.UMAP(n_neighbors=20, min_dist=0.15, metric="cosine", random_state=SEED, n_jobs=1)
    coords = reducer.fit_transform(emb).astype(np.float32)
    coords -= coords.mean(axis=0)
    coords /= np.abs(coords).max()

    preds = probs.argmax(1)
    out_dir = MODELS_DIR / task.key
    np.savez_compressed(
        out_dir / "index.npz",
        emb=emb.astype(np.float16),
        coords=coords,
        labels=labels.astype(np.int16),
        preds=preds.astype(np.int16),
        conf=probs.max(1).astype(np.float16),
        test_idx=subset.astype(np.int32),
    )

    rows = int(np.ceil(len(images) / SPRITE_COLS))
    sprite = Image.new("RGB", (SPRITE_COLS * TILE, rows * TILE), (5, 7, 13))
    for i, arr in enumerate(images):
        im = Image.fromarray(arr.squeeze(-1) if arr.shape[-1] == 1 else arr).convert("RGB")
        im = im.resize((TILE, TILE), Image.Resampling.LANCZOS)
        sprite.paste(im, ((i % SPRITE_COLS) * TILE, (i // SPRITE_COLS) * TILE))
    sprite.save(out_dir / "sprite.webp", format="WEBP", quality=72, method=6)

    np.savez(CACHE_DIR / f"cases_{task.key}.npz", images=images)

    knn = knn_accuracy(emb, labels)
    meta = {
        "task": task.key,
        "points": int(len(labels)),
        "dim": int(emb.shape[1]),
        "tile": TILE,
        "cols": SPRITE_COLS,
        "umap": {"n_neighbors": 20, "min_dist": 0.15, "metric": "cosine", "random_state": SEED},
        "knn10_acc": round(knn, 4),
        "subset_of_test": int(len(load_split(task, "test")[1])),
        "projection": "kNN barycentric projection onto the fitted UMAP layout (k=10, cosine)",
    }
    (out_dir / "index_meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=1))
    print(
        f"INDEX {task.key}: {len(labels)} pts · dim {emb.shape[1]} · kNN@10 acc {knn:.4f} · {time.time() - t0:.1f}s"
    )
    return meta


def build_case_cache(task: TaskSpec) -> bool:
    """Rebuild only the similar-case image cache from a committed index (no model, no UMAP)."""
    index = MODELS_DIR / task.key / "index.npz"
    out = CACHE_DIR / f"cases_{task.key}.npz"
    if not index.exists():
        return False
    if out.exists():
        return True
    with np.load(index) as z:
        test_idx = z["test_idx"]
    images, _ = load_split(task, "test")
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    np.savez(out, images=images[test_idx])
    print(f"CASES {task.key}: {len(test_idx)} images → {out.name}")
    return True


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--task", required=True, choices=[*TASK_ORDER, "all"])
    ap.add_argument("--cases-only", action="store_true", help="only rebuild data/cache/cases_<task>.npz")
    args = ap.parse_args()
    for key in TASK_ORDER if args.task == "all" else (args.task,):
        if args.cases_only:
            build_case_cache(TASKS[key])
        else:
            build_index(TASKS[key])


if __name__ == "__main__":
    main()
