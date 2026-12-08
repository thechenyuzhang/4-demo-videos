"""Model construction, (de)serialisation, preprocessing and GPU augmentation."""

from __future__ import annotations

import math
from pathlib import Path

import numpy as np
import timm
import torch
import torch.nn.functional as F
from safetensors.torch import load_file, save_file

from .config import DEVICE, MODELS_DIR
from .tasks import TaskSpec

IMAGENET_MEAN = torch.tensor([0.485, 0.456, 0.406]).view(1, 3, 1, 1)
IMAGENET_STD = torch.tensor([0.229, 0.224, 0.225]).view(1, 3, 1, 1)


def get_device() -> torch.device:
    if DEVICE == "mps" and torch.backends.mps.is_available():
        return torch.device("mps")
    if DEVICE == "cuda" and torch.cuda.is_available():
        return torch.device("cuda")
    return torch.device("cpu")


def build_model(task: TaskSpec, pretrained: bool) -> torch.nn.Module:
    name = task.timm_name if pretrained else task.arch
    return timm.create_model(name, pretrained=pretrained, num_classes=task.num_classes)


def weights_path(task: TaskSpec) -> Path:
    return MODELS_DIR / task.key / "weights.safetensors"


def save_weights_fp16(model: torch.nn.Module, path: Path) -> int:
    path.parent.mkdir(parents=True, exist_ok=True)
    state = {
        k: (v.half() if v.is_floating_point() else v).contiguous().cpu()
        for k, v in model.state_dict().items()
    }
    save_file(state, str(path), metadata={"format": "pt", "dtype": "float16"})
    return path.stat().st_size


def load_trained(task: TaskSpec, device: torch.device) -> torch.nn.Module:
    model = build_model(task, pretrained=False)
    state = load_file(str(weights_path(task)))
    state = {k: (v.float() if v.is_floating_point() else v) for k, v in state.items()}
    model.load_state_dict(state)
    return model.to(device).eval()


def to_input(batch_u8: torch.Tensor, task: TaskSpec) -> torch.Tensor:
    """uint8 [B,C,H,W] (native res, on device) -> normalised float [B,3,S,S]."""
    x = batch_u8.float().div_(255.0)
    if x.shape[1] == 1:
        x = x.expand(-1, 3, -1, -1)
    if x.shape[-1] != task.input_size:
        x = F.interpolate(x, size=(task.input_size, task.input_size), mode="bilinear", align_corners=False)
    return normalize(x)


def normalize(x: torch.Tensor) -> torch.Tensor:
    return (x - IMAGENET_MEAN.to(x.device)) / IMAGENET_STD.to(x.device)


def numpy_to_batch(images: np.ndarray, device: torch.device) -> torch.Tensor:
    """uint8 [N,H,W,C] numpy -> uint8 [N,C,H,W] tensor on device."""
    return torch.from_numpy(np.ascontiguousarray(images.transpose(0, 3, 1, 2))).to(device)


def gpu_augment(batch_u8: torch.Tensor, task: TaskSpec, gen: torch.Generator) -> torch.Tensor:
    """Per-sample random affine + photometric jitter, fully on the accelerator."""
    b = batch_u8.shape[0]
    dev = batch_u8.device
    x = batch_u8.float().div_(255.0)
    if x.shape[1] == 1:
        x = x.expand(-1, 3, -1, -1)

    def rand(lo: float, hi: float) -> torch.Tensor:
        return (torch.rand(b, generator=gen) * (hi - lo) + lo).to(dev)

    angle = rand(-task.max_rotation, task.max_rotation) * math.pi / 180.0
    zoom = rand(0.9, 1.15)
    tx, ty = rand(-0.07, 0.07), rand(-0.07, 0.07)
    cos, sin = torch.cos(angle) / zoom, torch.sin(angle) / zoom
    sx = torch.ones(b, device=dev)
    sy = torch.ones(b, device=dev)
    if task.hflip:
        sx = torch.where(rand(0, 1) < 0.5, -sx, sx)
    if task.vflip:
        sy = torch.where(rand(0, 1) < 0.5, -sy, sy)
    theta = torch.stack(
        [
            torch.stack([cos * sx, -sin * sy, tx], dim=1),
            torch.stack([sin * sx, cos * sy, ty], dim=1),
        ],
        dim=1,
    )
    grid = F.affine_grid(theta, [b, 3, task.input_size, task.input_size], align_corners=False)
    pad = "reflection" if task.color_jitter else "zeros"
    x = F.grid_sample(x, grid, mode="bilinear", padding_mode=pad, align_corners=False)

    bright = rand(0.88, 1.12).view(b, 1, 1, 1)
    contrast = rand(0.85, 1.15).view(b, 1, 1, 1)
    mean = x.mean(dim=(1, 2, 3), keepdim=True)
    x = (x - mean) * contrast + mean * bright
    if task.color_jitter:
        sat = rand(0.85, 1.15).view(b, 1, 1, 1)
        gray = x.mean(dim=1, keepdim=True)
        x = (x - gray) * sat + gray
    else:
        gamma = rand(0.85, 1.15).view(b, 1, 1, 1)
        x = x.clamp(1e-4, 1.0).pow(gamma)
    return normalize(x.clamp_(0.0, 1.0))


def count_params(model: torch.nn.Module) -> int:
    return sum(p.numel() for p in model.parameters())


@torch.no_grad()
def embed_and_predict(
    model: torch.nn.Module, images: np.ndarray, task: TaskSpec, device: torch.device, batch: int = 128
) -> tuple[np.ndarray, np.ndarray]:
    """Return (pre-logit embeddings [N,D], softmax probabilities [N,K])."""
    embs, probs = [], []
    for i in range(0, len(images), batch):
        x = to_input(numpy_to_batch(images[i : i + batch], device), task)
        feats = model.forward_features(x)
        emb = model.forward_head(feats, pre_logits=True)
        logits = model.get_classifier()(emb)
        embs.append(emb.float().cpu())
        probs.append(torch.softmax(logits.float(), dim=1).cpu())
    return torch.cat(embs).numpy(), torch.cat(probs).numpy()
