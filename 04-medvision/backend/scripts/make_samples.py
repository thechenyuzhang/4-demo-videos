"""Curate the committed gallery: ~12 test-set images per task (PNG) + manifest.json.

Picks representative, correctly classified cases spread across confidence ranks for every
class, plus one "疑难" (hard / low-confidence) case per task. Patient metadata is synthetic
and deterministic (seeded) — the source datasets are anonymised.

    uv run python scripts/make_samples.py
"""

from __future__ import annotations

import json
import shutil
import sys
from pathlib import Path

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from medvision.config import SAMPLES_DIR, SEED  # noqa: E402
from medvision.data import BRAIN_CACHE, BRAIN_DIR, load_split  # noqa: E402
from medvision.imaging import pad_to_square  # noqa: E402
from medvision.modeling import embed_and_predict, get_device, load_trained, weights_path  # noqa: E402
from medvision.tasks import TASK_ORDER, TASKS, TaskSpec  # noqa: E402

PER_TASK = 12
SEV_RANK = {"critical": 0, "warning": 1, "benign": 2, "normal": 3}
AGE_RANGE = {"pneumonia": (1, 6), "brain": (19, 74), "derma": (24, 82), "blood": (21, 68)}
AGE_UNIT = {"pneumonia": "岁"}


def pick(
    task: TaskSpec, labels: np.ndarray, probs: np.ndarray, rng: np.random.Generator
) -> list[tuple[int, str]]:
    preds = probs.argmax(1)
    conf = probs.max(1)
    order = sorted(range(task.num_classes), key=lambda k: (SEV_RANK[task.classes[k].severity], k))
    quota = {k: 0 for k in order}
    for i in range(PER_TASK - 1):
        quota[order[i % len(order)]] += 1
    chosen: list[tuple[int, str]] = []
    for k in order:
        cand = np.where((labels == k) & (preds == k))[0]
        cand = cand[np.argsort(-conf[cand])]
        if len(cand) == 0:
            continue
        top = cand[: max(quota[k] * 6, 6)]
        sel = rng.choice(top, size=min(quota[k], len(top)), replace=False)
        chosen += [(int(i), "典型") for i in sorted(sel, key=lambda i: -conf[i])]
    # one hard case: correct but least confident among clinically relevant classes
    relevant = [k for k in order if task.classes[k].severity in ("critical", "warning")] or order
    hard = np.where(np.isin(labels, relevant) & (preds == labels) & (conf < 0.8) & (conf > 0.5))[0]
    if len(hard) == 0:
        hard = np.where(np.isin(labels, relevant) & (preds == labels))[0]
        hard = hard[np.argsort(conf[hard])][:5]
    chosen.append((int(rng.choice(hard)), "疑难"))
    return chosen


def export_image(task: TaskSpec, images: np.ndarray, i: int, files: np.ndarray | None) -> Image.Image:
    if task.key == "brain" and files is not None:
        with Image.open(BRAIN_DIR / str(files[i])) as im:
            img = pad_to_square(im.convert("L"))
            if max(img.size) > 512:
                img = img.resize((512, 512), Image.Resampling.LANCZOS)
            return img.copy()
    arr = images[i]
    return Image.fromarray(arr.squeeze(-1) if arr.shape[-1] == 1 else arr)


def main() -> None:
    device = get_device()
    if SAMPLES_DIR.exists():
        shutil.rmtree(SAMPLES_DIR)
    SAMPLES_DIR.mkdir(parents=True)
    manifest = []
    pid = 1000
    for key in TASK_ORDER:
        task = TASKS[key]
        if not weights_path(task).exists():
            print(f"{key}: no trained weights yet — skipped")
            continue
        rng = np.random.default_rng(SEED + len(key))
        images, labels = load_split(task, "test")
        files = np.load(BRAIN_CACHE)["test_files"] if key == "brain" else None
        model = load_trained(task, device)
        _, probs = embed_and_predict(model, images, task, device)
        (SAMPLES_DIR / key).mkdir()
        for n, (i, difficulty) in enumerate(pick(task, labels, probs, rng), 1):
            sid = f"{key}-{n:02d}"
            img = export_image(task, images, i, files)
            img.save(SAMPLES_DIR / key / f"{sid}.png", optimize=True)
            cls = task.classes[int(labels[i])]
            lo, hi = AGE_RANGE[key]
            pid += int(rng.integers(3, 40))
            manifest.append(
                {
                    "id": sid,
                    "task": key,
                    "file": f"{key}/{sid}.png",
                    "label": cls.key,
                    "label_zh": cls.zh,
                    "severity": cls.severity,
                    "difficulty": difficulty,
                    "test_index": i,
                    "width": img.size[0],
                    "height": img.size[1],
                    "patient": {
                        "id": f"ANON-{pid:04d}",
                        "sex": "男" if rng.random() < 0.5 else "女",
                        "age": f"{int(rng.integers(lo, hi + 1))}{AGE_UNIT.get(key, '岁')}",
                    },
                }
            )
        print(f"{key}: {sum(1 for m in manifest if m['task'] == key)} samples")
    (SAMPLES_DIR / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
