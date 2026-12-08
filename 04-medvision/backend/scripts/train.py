"""Fine-tune an ImageNet-pretrained backbone on one MedVision task (PyTorch, MPS).

    uv run python scripts/train.py --task pneumonia
    uv run python scripts/train.py --task all

Writes ``models/<task>/weights.safetensors`` (fp16) and ``models/<task>/metrics.json``,
then builds the feature-space index (embeddings + UMAP + thumbnails).
"""

from __future__ import annotations

import argparse
import copy
import json
import math
import platform
import random
import sys
import time
from datetime import UTC, datetime
from pathlib import Path

import numpy as np
import timm
import torch
import torch.nn.functional as F
from sklearn.metrics import (
    accuracy_score,
    confusion_matrix,
    f1_score,
    precision_recall_fscore_support,
    roc_auc_score,
    roc_curve,
)

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from medvision.config import MODELS_DIR, SEED  # noqa: E402
from medvision.data import load_split  # noqa: E402
from medvision.modeling import (  # noqa: E402
    build_model,
    count_params,
    get_device,
    gpu_augment,
    numpy_to_batch,
    save_weights_fp16,
    to_input,
    weights_path,
)
from medvision.tasks import TASK_ORDER, TASKS, TaskSpec  # noqa: E402


def seed_everything(seed: int) -> torch.Generator:
    random.seed(seed)
    np.random.seed(seed)
    torch.manual_seed(seed)
    if torch.backends.mps.is_available():
        torch.mps.manual_seed(seed)
    gen = torch.Generator()
    gen.manual_seed(seed)
    return gen


def macro_auc(labels: np.ndarray, probs: np.ndarray) -> float:
    if probs.shape[1] == 2:
        return float(roc_auc_score(labels, probs[:, 1]))
    return float(roc_auc_score(labels, probs, multi_class="ovr", average="macro"))


@torch.no_grad()
def evaluate(model: torch.nn.Module, images: torch.Tensor, labels: np.ndarray, task: TaskSpec, bs: int = 256):
    model.eval()
    logits = []
    for i in range(0, images.shape[0], bs):
        logits.append(model(to_input(images[i : i + bs], task)).float().cpu())
    lg = torch.cat(logits)
    probs = torch.softmax(lg, dim=1).numpy()
    loss = float(F.cross_entropy(lg, torch.from_numpy(labels)).item())
    acc = float(accuracy_score(labels, probs.argmax(1)))
    return loss, acc, macro_auc(labels, probs), probs


def roc_points(labels: np.ndarray, probs: np.ndarray, task: TaskSpec, max_points: int = 60) -> list[dict]:
    out = []
    ks = [1] if task.num_classes == 2 else list(range(task.num_classes))
    for k in ks:
        y = (labels == k).astype(int)
        if y.sum() == 0 or y.sum() == len(y):
            continue
        fpr, tpr, _ = roc_curve(y, probs[:, k])
        idx = np.unique(np.linspace(0, len(fpr) - 1, min(max_points, len(fpr))).round().astype(int))
        out.append(
            {
                "label": task.classes[k].key,
                "auc": float(roc_auc_score(y, probs[:, k])),
                "fpr": [round(float(v), 4) for v in fpr[idx]],
                "tpr": [round(float(v), 4) for v in tpr[idx]],
            }
        )
    return out


def measure_latency(model: torch.nn.Module, task: TaskSpec, device: torch.device, runs: int = 60) -> float:
    model.eval()
    x = torch.randn(1, 3, task.input_size, task.input_size, device=device)
    with torch.no_grad():
        for _ in range(10):
            model(x)
        if device.type == "mps":
            torch.mps.synchronize()
        times = []
        for _ in range(runs):
            t0 = time.perf_counter()
            model(x)
            if device.type == "mps":
                torch.mps.synchronize()
            times.append((time.perf_counter() - t0) * 1000)
    return float(np.median(times))


def train_task(task: TaskSpec, epochs: int | None = None, limit: int | None = None) -> dict:
    device = get_device()
    gen = seed_everything(SEED)
    epochs = epochs or task.epochs
    print(f"\n=== {task.key}: {task.arch} ({task.timm_name}) on {device} · {epochs} epochs ===", flush=True)

    tr_x, tr_y = load_split(task, "train")
    va_x, va_y = load_split(task, "val")
    te_x, te_y = load_split(task, "test")
    limit = limit or task.train_limit
    if limit and limit < len(tr_y):
        keep = np.sort(np.random.default_rng(SEED).choice(len(tr_y), size=limit, replace=False))
        tr_x, tr_y = tr_x[keep], tr_y[keep]
    print(f"train {len(tr_y)} · val {len(va_y)} · test {len(te_y)} · native {tr_x.shape[1:]}", flush=True)

    tr = numpy_to_batch(tr_x, device)
    va = numpy_to_batch(va_x, device)
    te = numpy_to_batch(te_x, device)
    tr_labels = torch.from_numpy(tr_y).to(device)

    model = build_model(task, pretrained=True).to(device)
    params = count_params(model)
    opt = torch.optim.AdamW(model.parameters(), lr=task.lr, weight_decay=0.05)
    steps_per_epoch = math.ceil(len(tr_y) / task.batch_size)
    total = steps_per_epoch * epochs
    warmup = steps_per_epoch

    def lr_at(step: int) -> float:
        if step < warmup:
            return task.lr * (step + 1) / warmup
        p = (step - warmup) / max(1, total - warmup)
        return 1e-6 + 0.5 * (task.lr - 1e-6) * (1 + math.cos(math.pi * p))

    history: list[dict] = []
    best_score, best_state, best_epoch = -1.0, None, 0
    step = 0
    t_start = time.time()
    for epoch in range(1, epochs + 1):
        model.train()
        t0 = time.time()
        perm = torch.randperm(len(tr_y), generator=gen).to(device)
        loss_sum, correct, seen = 0.0, 0, 0
        for i in range(0, len(tr_y), task.batch_size):
            idx = perm[i : i + task.batch_size]
            if idx.numel() < 2:
                continue
            for g in opt.param_groups:
                g["lr"] = lr_at(step)
            x = gpu_augment(tr[idx], task, gen)
            y = tr_labels[idx]
            logits = model(x)
            loss = F.cross_entropy(logits, y, label_smoothing=0.1)
            opt.zero_grad(set_to_none=True)
            loss.backward()
            opt.step()
            step += 1
            loss_sum += float(loss.detach()) * idx.numel()
            correct += int((logits.argmax(1) == y).sum())
            seen += idx.numel()
        val_loss, val_acc, val_auc, _ = evaluate(model, va, va_y, task)
        rec = {
            "epoch": epoch,
            "train_loss": round(loss_sum / seen, 4),
            "train_acc": round(correct / seen, 4),
            "val_loss": round(val_loss, 4),
            "val_acc": round(val_acc, 4),
            "val_auc": round(val_auc, 4),
            "lr": float(f"{lr_at(step - 1):.3g}"),
            "time_s": round(time.time() - t0, 1),
        }
        history.append(rec)
        score = val_acc + val_auc
        marker = ""
        if score > best_score:
            best_score, best_epoch = score, epoch
            best_state = copy.deepcopy({k: v.detach().clone() for k, v in model.state_dict().items()})
            marker = " *"
        print(
            f"ep {epoch:02d} loss {rec['train_loss']:.4f} acc {rec['train_acc']:.4f} | val loss {val_loss:.4f} "
            f"acc {val_acc:.4f} auc {val_auc:.4f} | {rec['time_s']}s{marker}",
            flush=True,
        )
    train_time = time.time() - t_start

    assert best_state is not None
    model.load_state_dict(best_state)
    size_bytes = save_weights_fp16(model, weights_path(task))
    # evaluate the *saved* fp16 weights so the reported numbers match what ships
    model.load_state_dict(
        {k: (v.half().float() if v.is_floating_point() else v) for k, v in best_state.items()}
    )
    _, test_acc, test_auc, probs = evaluate(model, te, te_y, task)
    preds = probs.argmax(1)
    prec, rec_, f1, support = precision_recall_fscore_support(
        te_y, preds, labels=list(range(task.num_classes)), zero_division=0
    )
    cm = confusion_matrix(te_y, preds, labels=list(range(task.num_classes)))
    latency_mps = measure_latency(model, task, device)
    cpu_model = copy.deepcopy(model).to("cpu")
    latency_cpu = measure_latency(cpu_model, task, torch.device("cpu"), runs=20)

    metrics = {
        "task": task.key,
        "title_zh": task.title_zh,
        "arch": task.arch,
        "pretrained": f"timm/{task.timm_name} (ImageNet-1k)",
        "params": params,
        "input_size": task.input_size,
        "native_size": task.native_size,
        "classes": [{"key": c.key, "en": c.en, "zh": c.zh} for c in task.classes],
        "dataset": {
            "name": task.dataset,
            "source": task.dataset_source,
            "license": task.license,
            "train": int(len(tr_y)),
            "val": int(len(va_y)),
            "test": int(len(te_y)),
            "train_class_counts": np.bincount(tr_y, minlength=task.num_classes).tolist(),
        },
        "train_config": {
            "epochs": epochs,
            "batch_size": task.batch_size,
            "optimizer": "AdamW (wd 0.05)",
            "lr": task.lr,
            "schedule": "1-epoch linear warmup + cosine",
            "loss": "CrossEntropy (label smoothing 0.1)",
            "augment": "GPU affine (rot ±{:.0f}°, zoom, shift{}{}) + {}".format(
                task.max_rotation,
                ", h-flip" if task.hflip else "",
                ", v-flip" if task.vflip else "",
                "brightness/contrast/saturation" if task.color_jitter else "brightness/contrast/gamma",
            ),
            "seed": SEED,
            "device": str(device),
        },
        "history": history,
        "best_epoch": best_epoch,
        "test": {
            "acc": round(test_acc, 4),
            "auc_macro": round(test_auc, 4),
            "f1_macro": round(float(f1_score(te_y, preds, average="macro")), 4),
            "per_class": [
                {
                    "label": task.classes[k].key,
                    "precision": round(float(prec[k]), 4),
                    "recall": round(float(rec_[k]), 4),
                    "f1": round(float(f1[k]), 4),
                    "support": int(support[k]),
                }
                for k in range(task.num_classes)
            ],
            "confusion": cm.tolist(),
            "roc": roc_points(te_y, probs, task),
        },
        "latency": {"mps_ms": round(latency_mps, 2), "cpu_ms": round(latency_cpu, 2), "batch": 1},
        "weights_mb": round(size_bytes / 1e6, 2),
        "train_time_s": round(train_time, 1),
        "env": {
            "torch": torch.__version__,
            "timm": timm.__version__,
            "python": platform.python_version(),
            "machine": platform.machine(),
        },
        "trained_at": datetime.now(UTC).isoformat(timespec="seconds"),
    }
    out = MODELS_DIR / task.key / "metrics.json"
    out.write_text(json.dumps(metrics, ensure_ascii=False, indent=1))
    print(
        f"TEST {task.key}: acc {test_acc:.4f} · macro AUC {test_auc:.4f} · F1 {metrics['test']['f1_macro']:.4f} · "
        f"{latency_mps:.1f} ms/img (mps) · {size_bytes / 1e6:.1f} MB · {train_time / 60:.1f} min",
        flush=True,
    )
    return metrics


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--task", required=True, choices=[*TASK_ORDER, "all"])
    ap.add_argument("--epochs", type=int, default=None, help="override the task's default epoch count")
    ap.add_argument("--limit", type=int, default=None, help="subsample the training split (smoke tests)")
    ap.add_argument("--skip-index", action="store_true", help="do not rebuild the feature-space index")
    args = ap.parse_args()
    keys = TASK_ORDER if args.task == "all" else (args.task,)
    for key in keys:
        train_task(TASKS[key], epochs=args.epochs, limit=args.limit)
        if not args.skip_index:
            from build_index import build_index  # local script module

            build_index(TASKS[key])


if __name__ == "__main__":
    main()
