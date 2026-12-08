"""Train the modality router (scikit-learn logistic regression on appearance features).

uv run python scripts/train_router.py
"""

from __future__ import annotations

import json
import sys
import time
from pathlib import Path

import numpy as np
from PIL import Image, ImageEnhance
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, confusion_matrix
from sklearn.preprocessing import StandardScaler

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from medvision.config import SEED  # noqa: E402
from medvision.data import load_split  # noqa: E402
from medvision.router import ROUTER_PATH, router_features  # noqa: E402
from medvision.tasks import TASK_ORDER, TASKS  # noqa: E402

N_TRAIN, N_TEST = 700, 300


def jitter(img: Image.Image, rng: np.random.Generator) -> Image.Image:
    w, h = img.size
    s = rng.uniform(0.8, 1.0)
    cw, ch = int(w * s), int(h * s)
    x0, y0 = rng.integers(0, w - cw + 1), rng.integers(0, h - ch + 1)
    img = img.crop((x0, y0, x0 + cw, y0 + ch)).resize((int(rng.integers(96, 400)),) * 2)
    img = ImageEnhance.Brightness(img).enhance(rng.uniform(0.85, 1.15))
    return ImageEnhance.Contrast(img).enhance(rng.uniform(0.85, 1.15))


def to_pil(arr: np.ndarray) -> Image.Image:
    return Image.fromarray(arr.squeeze(-1) if arr.shape[-1] == 1 else arr)


def main() -> None:
    t0 = time.time()
    rng = np.random.default_rng(SEED)
    xs, ys, xt, yt = [], [], [], []
    for label, key in enumerate(TASK_ORDER):
        task = TASKS[key]
        tr, _ = load_split(task, "train")
        te, _ = load_split(task, "test")
        for i in rng.choice(len(tr), N_TRAIN, replace=False):
            img = to_pil(tr[i])
            xs.append(router_features(img))
            xs.append(router_features(jitter(img, rng)))
            ys += [label, label]
        for i in rng.choice(len(te), N_TEST, replace=False):
            xt.append(router_features(jitter(to_pil(te[i]), rng)))
            yt.append(label)
    X, Y, XT, YT = np.stack(xs), np.array(ys), np.stack(xt), np.array(yt)
    scaler = StandardScaler().fit(X)
    clf = LogisticRegression(C=0.5, max_iter=4000).fit(scaler.transform(X), Y)
    pred = clf.predict(scaler.transform(XT))
    acc = accuracy_score(YT, pred)
    cm = confusion_matrix(YT, pred).tolist()
    payload = {
        "classes": list(TASK_ORDER),
        "features": int(X.shape[1]),
        "mean": scaler.mean_.round(6).tolist(),
        "scale": np.maximum(scaler.scale_, 1e-6).round(6).tolist(),
        "coef": clf.coef_.round(6).tolist(),
        "intercept": clf.intercept_.round(6).tolist(),
        "metrics": {
            "model": "StandardScaler + LogisticRegression (multinomial, C=0.5)",
            "train_samples": int(len(Y)),
            "test_samples": int(len(YT)),
            "test_acc": round(float(acc), 4),
            "confusion": cm,
        },
    }
    ROUTER_PATH.write_text(json.dumps(payload))
    print(f"ROUTER: {X.shape[1]} features · test acc {acc:.4f} · {time.time() - t0:.1f}s\n{np.array(cm)}")


if __name__ == "__main__":
    main()
