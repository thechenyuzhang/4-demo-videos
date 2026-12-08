"""Re-measure single-image inference latency (MPS vs CPU) for all trained models and
update ``models/<task>/metrics.json`` in place. Median of N runs after warm-up.

Usage: ``uv run scripts/bench_latency.py [--runs 60]``
"""

from __future__ import annotations

import argparse
import json
import os
import sys
from pathlib import Path

import torch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from medvision.config import MODELS_DIR  # noqa: E402
from medvision.modeling import get_device, load_trained, weights_path  # noqa: E402
from medvision.tasks import TASK_ORDER, TASKS  # noqa: E402

sys.path.insert(0, str(Path(__file__).resolve().parent))
from train import measure_latency  # noqa: E402


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--runs", type=int, default=60)
    args = ap.parse_args()
    device = get_device()
    for key in TASK_ORDER:
        spec = TASKS[key]
        if not weights_path(spec).exists():
            continue
        model = load_trained(spec, device)
        mps = measure_latency(model, spec, device, runs=args.runs)
        cpu = measure_latency(
            load_trained(spec, torch.device("cpu")), spec, torch.device("cpu"), runs=max(10, args.runs // 3)
        )
        path = MODELS_DIR / key / "metrics.json"
        metrics = json.loads(path.read_text())
        metrics["latency"] = {
            "mps_ms": round(mps, 2),
            "cpu_ms": round(cpu, 2),
            "batch": 1,
            "cpu_threads": torch.get_num_threads(),
            "load_avg_1m": round(os.getloadavg()[0], 1),
        }
        path.write_text(json.dumps(metrics, ensure_ascii=False, indent=1))
        print(f"{key:10s} mps {mps:6.2f} ms · cpu {cpu:7.2f} ms · ×{cpu / mps:.1f}")


if __name__ == "__main__":
    main()
