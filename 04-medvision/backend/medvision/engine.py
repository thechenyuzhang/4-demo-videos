"""Inference engine: routing, classification, Grad-CAM, feature maps and retrieval."""

from __future__ import annotations

import contextlib
import json
import threading
import time
from collections import deque
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import numpy as np
import torch
import torch.nn.functional as F
from PIL import Image

from .config import CACHE_DIR, MODELS_DIR
from .imaging import png_bytes, to_native_array
from .modeling import get_device, load_trained, numpy_to_batch, to_input, weights_path
from .regions import describe_region
from .router import ROUTER_PATH, RouterModel
from .tasks import TASK_ORDER, TASKS, TaskSpec

FMAP_TILE = 52
FMAP_GRID = 4  # 4x4 = 16 channels per layer
CAM_MAX_SIDE = 320


@dataclass
class CaseIndex:
    emb: np.ndarray  # [N,D] float32, L2-normalised
    coords: np.ndarray  # [N,2]
    labels: np.ndarray
    preds: np.ndarray
    conf: np.ndarray
    test_idx: np.ndarray
    meta: dict
    _images: np.ndarray | None = None

    def case_image(self, i: int) -> np.ndarray | None:
        if self._images is None:
            path = CACHE_DIR / f"cases_{self.meta['task']}.npz"
            if not path.exists():
                return None
            with np.load(path) as z:
                self._images = z["images"]
        return self._images[i]


@dataclass
class TaskRuntime:
    spec: TaskSpec
    model: torch.nn.Module
    metrics: dict
    index: CaseIndex | None
    modules: dict[str, torch.nn.Module] = field(default_factory=dict)


@dataclass
class AnalysisArtifacts:
    """Large binary outputs of an analysis (persisted as files next to the study)."""

    pngs: dict[str, bytes]
    embedding: np.ndarray


def _sync(device: torch.device) -> None:
    if device.type == "mps":
        torch.mps.synchronize()


def _minmax(t: torch.Tensor) -> torch.Tensor:
    lo, hi = t.amin(dim=(-2, -1), keepdim=True), t.amax(dim=(-2, -1), keepdim=True)
    return (t - lo) / (hi - lo).clamp_min(1e-6)


def confidence_level(prob: float, agreement: float | None) -> str:
    agree = 1.0 if agreement is None else agreement
    if prob >= 0.9 and agree >= 0.7:
        return "高"
    if prob >= 0.7 and agree >= 0.5:
        return "中"
    return "低"


class Engine:
    def __init__(self) -> None:
        self.device = get_device()
        self.lock = threading.Lock()
        self.tasks: dict[str, TaskRuntime] = {}
        self.router: RouterModel | None = RouterModel.load() if ROUTER_PATH.exists() else None
        self.recent_latency: deque[float] = deque(maxlen=50)
        for key in TASK_ORDER:
            spec = TASKS[key]
            if not weights_path(spec).exists():
                continue
            model = load_trained(spec, self.device)
            metrics = json.loads((MODELS_DIR / key / "metrics.json").read_text())
            self.tasks[key] = TaskRuntime(
                spec=spec,
                model=model,
                metrics=metrics,
                index=self._load_index(key),
                modules=dict(model.named_modules()),
            )
        self._warmup()

    # ------------------------------------------------------------------ loading
    @staticmethod
    def _load_index(key: str) -> CaseIndex | None:
        path = MODELS_DIR / key / "index.npz"
        if not path.exists():
            return None
        with np.load(path) as z:
            emb = z["emb"].astype(np.float32)
            return CaseIndex(
                emb=emb / np.linalg.norm(emb, axis=1, keepdims=True).clip(1e-8),
                coords=z["coords"].astype(np.float32),
                labels=z["labels"].astype(np.int64),
                preds=z["preds"].astype(np.int64),
                conf=z["conf"].astype(np.float32),
                test_idx=z["test_idx"],
                meta=json.loads((MODELS_DIR / key / "index_meta.json").read_text()),
            )

    def _warmup(self) -> None:
        for rt in self.tasks.values():
            x = torch.zeros(1, 3, rt.spec.input_size, rt.spec.input_size, device=self.device)
            with torch.no_grad():
                for _ in range(3):
                    rt.model(x)
        _sync(self.device)
        # one full pass per model (forward + Grad-CAM backward) so the first real request
        # does not pay for MPS kernel compilation
        rng = np.random.default_rng(0)
        probe = Image.fromarray(rng.integers(40, 200, (256, 256, 3), dtype=np.uint8))
        for key in self.tasks:
            with contextlib.suppress(Exception):  # warm-up must never block startup
                self._analyze(probe, key)
        self.recent_latency.clear()

    # ------------------------------------------------------------------ routing
    def route(self, img: Image.Image) -> dict[str, float]:
        if self.router is None:
            return {k: 1.0 / len(self.tasks) for k in self.tasks}
        probs = self.router.predict_proba(img)
        return {k: round(v, 4) for k, v in probs.items() if k in self.tasks}

    # ------------------------------------------------------------------ analysis
    def analyze(
        self, img: Image.Image, task_key: str | None = None
    ) -> tuple[dict[str, Any], AnalysisArtifacts]:
        with self.lock:
            return self._analyze(img, task_key)

    def _analyze(self, img: Image.Image, task_key: str | None) -> tuple[dict[str, Any], AnalysisArtifacts]:
        t_start = time.perf_counter()
        router = self.route(img)
        auto = task_key is None or task_key == "auto"
        key = max(router, key=lambda k: router[k]) if auto else str(task_key)
        rt = self.tasks[key]
        spec, model = rt.spec, rt.model

        native = to_native_array(img, spec)
        x = to_input(numpy_to_batch(native[None], self.device), spec)

        # 1) pure inference latency (what a deployed classifier would cost); one untimed pass
        #    first so an idle GPU has ramped up — standard warm benchmarking practice
        with torch.no_grad():
            model(x)
        _sync(self.device)
        t0 = time.perf_counter()
        with torch.no_grad():
            model(x)
        _sync(self.device)
        infer_ms = (time.perf_counter() - t0) * 1000
        self.recent_latency.append(infer_ms)

        # 2) instrumented pass: activations + gradients for Grad-CAM / feature maps
        t1 = time.perf_counter()
        acts: dict[str, torch.Tensor] = {}
        hook_layers = {*spec.feature_layers, spec.cam_layer, spec.cam_layer_fine}

        def make_hook(name: str):
            def hook(_m: torch.nn.Module, _i: Any, out: torch.Tensor) -> None:
                if out.requires_grad:
                    out.retain_grad()
                acts[name] = out

            return hook

        handles = [rt.modules[n].register_forward_hook(make_hook(n)) for n in hook_layers]
        try:
            model.zero_grad(set_to_none=True)
            with torch.enable_grad():
                feats = model.forward_features(x)
                emb_t = model.forward_head(feats, pre_logits=True)
                logits = model.get_classifier()(emb_t)
                probs_t = torch.softmax(logits.float(), dim=1)[0]
                top = int(probs_t.argmax())
                logits[0, top].backward()
        finally:
            for h in handles:
                h.remove()

        probs = probs_t.detach().cpu().numpy()
        emb = emb_t.detach().float().cpu().numpy()[0]
        emb = emb / max(float(np.linalg.norm(emb)), 1e-8)

        cams = {
            "deep": self._gradcam(acts[spec.cam_layer], spec, img.size),
            "fine": self._gradcam(acts[spec.cam_layer_fine], spec, img.size),
        }
        cam_ms = (time.perf_counter() - t1) * 1000
        fmaps = [self._feature_grid(acts[name]) for name in spec.feature_layers]
        model.zero_grad(set_to_none=True)

        region = describe_region(cams["deep"][0], spec)
        neighbors, vote, agreement = self._neighbors(rt, emb, k=8)
        projection = self._project(rt, emb)

        top_cls = spec.classes[top]
        prob_list = [
            {"key": c.key, "en": c.en, "zh": c.zh, "prob": round(float(p), 4), "severity": c.severity}
            for c, p in zip(spec.classes, probs, strict=True)
        ]
        critical_prob = sum(
            float(p) for c, p in zip(spec.classes, probs, strict=True) if c.severity == "critical"
        )
        flag = top_cls.severity if top_cls.severity in ("critical", "warning") else "normal"
        if flag == "normal" and critical_prob >= 0.25:
            flag = "warning"
        total_ms = (time.perf_counter() - t_start) * 1000
        m = rt.metrics
        result: dict[str, Any] = {
            "task": key,
            "task_title": spec.title_zh,
            "modality": spec.modality,
            "modality_zh": spec.modality_zh,
            "auto": auto,
            "router": router,
            "router_conf": round(router.get(key, 0.0), 4),
            "model": {
                "arch": spec.arch,
                "params": m["params"],
                "test_acc": m["test"]["acc"],
                "test_auc": m["test"]["auc_macro"],
                "input": f"{spec.input_size}×{spec.input_size}",
            },
            "probs": prob_list,
            "top": {**prob_list[top], "note": top_cls.note},
            "flag": flag,
            "confidence_level": confidence_level(float(probs[top]), agreement),
            "neighbor_agreement": agreement,
            "latency": {
                "inference_ms": round(infer_ms, 2),
                "gradcam_ms": round(cam_ms, 1),
                "total_ms": round(total_ms, 1),
                "device": self.device.type,
            },
            "cam_layers": {
                "deep": {
                    "layer": spec.cam_layer,
                    "grid": "×".join(map(str, acts[spec.cam_layer].shape[-2:])),
                },
                "fine": {
                    "layer": spec.cam_layer_fine,
                    "grid": "×".join(map(str, acts[spec.cam_layer_fine].shape[-2:])),
                },
            },
            "region": region,
            "feature_maps": [
                {
                    "layer": name,
                    "label": f"Stage {i + 1}",
                    "shape": list(acts[name].shape[1:]),
                    "channels": ch,
                }
                for i, (name, (_png, ch)) in enumerate(zip(spec.feature_layers, fmaps, strict=True))
            ],
            "projection": projection,
            "neighbors": neighbors,
            "neighbor_vote": vote,
        }
        pngs = {"cam_deep": png_bytes(cams["deep"][1]), "cam_fine": png_bytes(cams["fine"][1])}
        for i, (png, _ch) in enumerate(fmaps):
            pngs[f"fmap_{i}"] = png
        return result, AnalysisArtifacts(pngs=pngs, embedding=emb.astype(np.float32))

    def _gradcam(
        self, act: torch.Tensor, spec: TaskSpec, size: tuple[int, int]
    ) -> tuple[np.ndarray, np.ndarray]:
        """Return (cam in [0,1] at image aspect [h,w], uint8 PNG array)."""
        grad = act.grad
        a = act.detach().float()
        if grad is None:
            cam = a.mean(dim=1, keepdim=True)
        else:
            w = grad.detach().float().mean(dim=(2, 3), keepdim=True)
            cam = (w * a).sum(dim=1, keepdim=True)
        cam = F.relu(cam)
        s = spec.input_size
        # bicubic upsampling gives smooth, rounded saliency blobs instead of bilinear "diamonds"
        cam = F.interpolate(cam, size=(s, s), mode="bicubic", align_corners=False)[0, 0].clamp_min(0)
        cam = cam / cam.max().clamp_min(1e-8)
        w_img, h_img = size
        if spec.pad_to_square and w_img != h_img:
            side = max(w_img, h_img)
            x0 = int(round((side - w_img) / 2 / side * s))
            y0 = int(round((side - h_img) / 2 / side * s))
            cam = cam[y0 : s - y0 if y0 else s, x0 : s - x0 if x0 else s]
        scale = CAM_MAX_SIDE / max(w_img, h_img)
        out_w, out_h = max(8, round(w_img * scale)), max(8, round(h_img * scale))
        cam = F.interpolate(cam[None, None], size=(out_h, out_w), mode="bilinear", align_corners=False)[0, 0]
        cam_np = cam.clamp(0, 1).cpu().numpy()
        return cam_np, (cam_np * 255).astype(np.uint8)

    @staticmethod
    def _feature_grid(act: torch.Tensor) -> tuple[bytes, list[int]]:
        a = act.detach().float()[0]  # [C,h,w]
        score = a.abs().mean(dim=(1, 2)) * a.std(dim=(1, 2))
        n = FMAP_GRID * FMAP_GRID
        idx = torch.argsort(score, descending=True)[:n]
        maps = _minmax(a[idx])
        maps = F.interpolate(maps[None], size=(FMAP_TILE, FMAP_TILE), mode="nearest")[0]
        gap = 2
        side = FMAP_GRID * FMAP_TILE + (FMAP_GRID - 1) * gap
        grid = torch.zeros(side, side, device=a.device)
        for k in range(len(idx)):
            r, c = divmod(k, FMAP_GRID)
            y, x = r * (FMAP_TILE + gap), c * (FMAP_TILE + gap)
            grid[y : y + FMAP_TILE, x : x + FMAP_TILE] = maps[k]
        arr = (grid.clamp(0, 1).cpu().numpy() * 255).astype(np.uint8)
        return png_bytes(arr), [int(i) for i in idx.cpu()]

    # ------------------------------------------------------------------ retrieval
    def _neighbors(
        self, rt: TaskRuntime, emb: np.ndarray, k: int
    ) -> tuple[list[dict], dict[str, int], float | None]:
        if rt.index is None:
            return [], {}, None
        sims = rt.index.emb @ emb
        # skip the query itself when the image is one of the indexed test cases (curated samples are)
        order = [i for i in np.argsort(-sims)[: k + 3] if sims[i] < 0.9995][:k]
        out = []
        for rank, i in enumerate(order, 1):
            lab = rt.spec.classes[int(rt.index.labels[i])]
            pred = rt.spec.classes[int(rt.index.preds[i])]
            out.append(
                {
                    "rank": rank,
                    "case": int(i),
                    "label": lab.key,
                    "label_zh": lab.zh,
                    "pred": pred.key,
                    "similarity": round(float(sims[i]), 4),
                    "severity": lab.severity,
                }
            )
        vote: dict[str, int] = {}
        for n in out:
            vote[n["label"]] = vote.get(n["label"], 0) + 1
        top_label = max(vote, key=lambda key: vote[key])
        return out, vote, round(vote[top_label] / len(out), 3)

    def _project(
        self, rt: TaskRuntime, emb: np.ndarray, k: int = 10, tau: float = 0.05
    ) -> list[float] | None:
        if rt.index is None:
            return None
        sims = rt.index.emb @ emb
        order = np.argsort(-sims)[:k]
        w = np.exp((sims[order] - sims[order].max()) / tau)
        w /= w.sum()
        xy = (rt.index.coords[order] * w[:, None]).sum(axis=0)
        return [round(float(xy[0]), 4), round(float(xy[1]), 4)]

    def similar(
        self, task_key: str, emb: np.ndarray, k: int = 8
    ) -> tuple[list[dict], dict[str, int], float | None]:
        return self._neighbors(self.tasks[task_key], emb, k)

    # ------------------------------------------------------------------ explorer data
    def embedding_payload(self, task_key: str) -> dict[str, Any]:
        rt = self.tasks[task_key]
        if rt.index is None:
            return {"task": task_key, "points": [], "meta": None}
        idx = rt.index
        return {
            "task": task_key,
            "classes": [
                {"key": c.key, "zh": c.zh, "en": c.en, "severity": c.severity} for c in rt.spec.classes
            ],
            "points": [
                [round(float(x), 4), round(float(y), 4), int(lab), int(pr), round(float(cf), 3)]
                for (x, y), lab, pr, cf in zip(idx.coords, idx.labels, idx.preds, idx.conf, strict=True)
            ],
            "meta": idx.meta,
        }

    def case_png(self, task_key: str, case: int) -> bytes | None:
        rt = self.tasks[task_key]
        if rt.index is None or not 0 <= case < len(rt.index.labels):
            return None
        arr = rt.index.case_image(case)
        if arr is None:
            return None
        return png_bytes(arr)

    def sprite_path(self, task_key: str) -> Path:
        return MODELS_DIR / task_key / "sprite.webp"
