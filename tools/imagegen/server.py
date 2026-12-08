"""Local, OpenAI-compatible image generation sidecar (SDXL-Turbo on Apple MPS).

POST /v1/images/generations  {"prompt", "size", "n", "response_format", "seed", "steps", "negative_prompt"}
GET  /health
"""

from __future__ import annotations

import base64
import io
import logging
import os
import threading
import time

import torch
from diffusers import AutoPipelineForText2Image
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

MODEL_ID = os.environ.get("IMAGEGEN_MODEL", "stabilityai/sdxl-turbo")
ALLOWED_SIZES = {"512x512", "768x512", "512x768", "768x768", "1024x1024"}

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
log = logging.getLogger("imagegen")

device = "mps" if torch.backends.mps.is_available() else "cpu"
dtype = torch.float16 if device == "mps" else torch.float32

log.info("loading %s on %s (%s)", MODEL_ID, device, dtype)
pipe = AutoPipelineForText2Image.from_pretrained(MODEL_ID, torch_dtype=dtype, variant="fp16" if dtype == torch.float16 else None)
pipe = pipe.to(device)
pipe.set_progress_bar_config(disable=True)
lock = threading.Lock()

app = FastAPI(title="local-imagegen")


class GenerationRequest(BaseModel):
    prompt: str = Field(min_length=1, max_length=2000)
    size: str = "512x512"
    n: int = Field(default=1, ge=1, le=4)
    response_format: str = "b64_json"
    seed: int | None = None
    steps: int = Field(default=4, ge=1, le=8)
    negative_prompt: str | None = None
    model: str | None = None  # accepted for OpenAI compatibility, ignored


def _generate(req: GenerationRequest) -> list[str]:
    if req.size not in ALLOWED_SIZES:
        raise HTTPException(400, f"size must be one of {sorted(ALLOWED_SIZES)}")
    width, height = (int(v) for v in req.size.split("x"))
    generator = torch.Generator("cpu").manual_seed(req.seed) if req.seed is not None else None
    with lock:
        t0 = time.perf_counter()
        images = pipe(
            prompt=req.prompt,
            negative_prompt=req.negative_prompt,
            num_inference_steps=req.steps,
            guidance_scale=0.0,
            width=width,
            height=height,
            num_images_per_prompt=req.n,
            generator=generator,
        ).images
        log.info("generated %d x %s in %.2fs: %s", req.n, req.size, time.perf_counter() - t0, req.prompt[:80])
    out = []
    for img in images:
        buf = io.BytesIO()
        img.save(buf, format="PNG")
        out.append(base64.b64encode(buf.getvalue()).decode())
    return out


@app.get("/health")
def health() -> dict:
    return {"ok": True, "model": MODEL_ID, "device": device}


@app.post("/v1/images/generations")
def generations(req: GenerationRequest) -> dict:
    if req.response_format != "b64_json":
        raise HTTPException(400, "only response_format=b64_json is supported")
    data = [{"b64_json": b64} for b64 in _generate(req)]
    return {"created": int(time.time()), "data": data}


# warm up once so the first real request is fast
with lock:
    pipe(prompt="warmup", num_inference_steps=1, guidance_scale=0.0, width=512, height=512)
log.info("ready")
