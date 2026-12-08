"""FastAPI application: REST + SSE endpoints for the MedVision workstation."""

from __future__ import annotations

import asyncio
import json
import time
import uuid
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from typing import Any, Literal

import anyio
import httpx
from fastapi import FastAPI, File, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, Response
from fastapi.sse import EventSourceResponse
from pydantic import BaseModel, Field

from . import agent as vision_agent
from .config import DISCLAIMER, MODELS_DIR, OLLAMA_BASE_URL, OLLAMA_CHAT_MODEL, WEB_ORIGIN
from .engine import Engine
from .reports import StructuredReport, to_markdown, to_pdf
from .router import ROUTER_PATH
from .service import NotFound, Service
from .store import Store, now_iso
from .tasks import TASK_ORDER, TASKS

MAX_UPLOAD = 25 * 1024 * 1024
STATE: dict[str, Any] = {}


def svc() -> Service:
    return STATE["service"]


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    t0 = time.perf_counter()
    engine = await anyio.to_thread.run_sync(Engine)
    store = Store()
    service = Service(engine, store)
    STATE.update(
        service=service, batches=BatchHub(service), started=now_iso(), load_s=time.perf_counter() - t0
    )
    if not store.list_studies(limit=1):
        await anyio.to_thread.run_sync(service.reset_and_seed)
    yield


app = FastAPI(title="智影 MedVision API", version="1.0.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[WEB_ORIGIN, "http://127.0.0.1:4400"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(NotFound)
async def not_found(_req: Request, exc: NotFound) -> JSONResponse:
    return JSONResponse({"detail": str(exc)}, status_code=404)


# ---------------------------------------------------------------------- system
_ollama_cache: dict[str, Any] = {"t": 0.0, "value": None}


async def ollama_status() -> dict[str, Any]:
    if time.time() - _ollama_cache["t"] < 8 and _ollama_cache["value"] is not None:
        return _ollama_cache["value"]
    try:
        async with httpx.AsyncClient(timeout=1.5) as client:
            r = await client.get(f"{OLLAMA_BASE_URL}/api/tags")
            names = [m["name"] for m in r.json().get("models", [])]
            value = {"ok": OLLAMA_CHAT_MODEL in names, "model": OLLAMA_CHAT_MODEL, "reachable": True}
    except Exception:
        value = {"ok": False, "model": OLLAMA_CHAT_MODEL, "reachable": False}
    _ollama_cache.update(t=time.time(), value=value)
    return value


@app.get("/api/health")
async def health() -> dict[str, Any]:
    s = svc()
    lat = list(s.engine.recent_latency)
    return {
        "ok": True,
        "device": s.engine.device.type,
        "models": [k for k in TASK_ORDER if k in s.engine.tasks],
        "router": s.engine.router is not None,
        "ollama": await ollama_status(),
        "studies": len(s.store.list_studies(limit=1000)),
        "avg_latency_ms": round(sum(lat) / len(lat), 2) if lat else None,
        "started": STATE["started"],
        "load_s": round(STATE["load_s"], 2),
        "disclaimer": DISCLAIMER,
    }


@app.post("/api/admin/reset")
async def reset() -> dict[str, Any]:
    vision_agent.reset_history()
    result = await anyio.to_thread.run_sync(svc().reset_and_seed)
    return {"ok": True, **result}


# ---------------------------------------------------------------------- tasks / models
@app.get("/api/tasks")
async def tasks() -> list[dict[str, Any]]:
    s = svc()
    return [
        {
            "key": k,
            "title": TASKS[k].title_zh,
            "title_en": TASKS[k].title_en,
            "modality": TASKS[k].modality,
            "modality_zh": TASKS[k].modality_zh,
            "body_part": TASKS[k].body_part,
            "arch": TASKS[k].arch,
            "available": k in s.engine.tasks,
            "classes": [
                {"key": c.key, "zh": c.zh, "en": c.en, "severity": c.severity} for c in TASKS[k].classes
            ],
        }
        for k in TASK_ORDER
    ]


@app.get("/api/models")
async def models() -> dict[str, Any]:
    s = svc()
    cards = []
    for k in TASK_ORDER:
        if k not in s.engine.tasks:
            continue
        rt = s.engine.tasks[k]
        metrics_path = MODELS_DIR / k / "metrics.json"  # re-read: bench_latency.py may have updated it
        metrics = json.loads(metrics_path.read_text()) if metrics_path.exists() else rt.metrics
        cards.append(
            {
                **metrics,
                "modality": rt.spec.modality,
                "modality_zh": rt.spec.modality_zh,
                "index": rt.index.meta if rt.index else None,
                "severity": {c.key: c.severity for c in rt.spec.classes},
            }
        )
    router = json.loads(ROUTER_PATH.read_text())["metrics"] if ROUTER_PATH.exists() else None
    return {"models": cards, "router": router}


@app.get("/api/tasks/{task}/embedding")
async def embedding(task: str) -> dict[str, Any]:
    if task not in svc().engine.tasks:
        raise HTTPException(404, f"task {task} not available")
    return svc().engine.embedding_payload(task)


@app.get("/api/tasks/{task}/sprite.webp")
async def sprite(task: str) -> FileResponse:
    path = MODELS_DIR / task / "sprite.webp"
    if task not in TASKS or not path.exists():
        raise HTTPException(404, "sprite not found")
    return FileResponse(path, media_type="image/webp", headers={"Cache-Control": "public, max-age=3600"})


@app.get("/api/tasks/{task}/cases/{case}.png")
async def case_png(task: str, case: int) -> Response:
    if task not in svc().engine.tasks:
        raise HTTPException(404, "task not available")
    png = await anyio.to_thread.run_sync(svc().engine.case_png, task, case)
    if png is None:
        raise HTTPException(404, "case image unavailable (run setup.sh to download datasets)")
    return Response(png, media_type="image/png", headers={"Cache-Control": "public, max-age=3600"})


# ---------------------------------------------------------------------- samples
@app.get("/api/samples")
async def samples() -> list[dict[str, Any]]:
    return svc().samples


@app.get("/api/samples/{sample_id}.png")
async def sample_png(sample_id: str) -> FileResponse:
    return FileResponse(
        svc().sample_path(sample_id),
        media_type="image/png",
        headers={"Cache-Control": "public, max-age=86400"},
    )


# ---------------------------------------------------------------------- studies
class NewStudy(BaseModel):
    sample_id: str


class AnalyzeRequest(BaseModel):
    task: str = "auto"


@app.get("/api/studies")
async def list_studies() -> list[dict[str, Any]]:
    return svc().store.list_studies()


@app.post("/api/studies")
async def create_study(body: NewStudy) -> dict[str, Any]:
    return await anyio.to_thread.run_sync(svc().create_from_sample, body.sample_id)


async def _read_upload(file: UploadFile) -> bytes:
    data = await file.read()
    if not data:
        raise HTTPException(400, "空文件")
    if len(data) > MAX_UPLOAD:
        raise HTTPException(413, "文件过大（上限 25 MB）")
    return data


@app.post("/api/studies/upload")
async def upload_study(file: UploadFile = File(...)) -> dict[str, Any]:
    data = await _read_upload(file)
    try:
        return await anyio.to_thread.run_sync(svc().create_from_upload, data, file.filename or "upload.png")
    except (OSError, ValueError) as exc:
        raise HTTPException(415, f"无法识别的图像格式：{exc}") from exc


@app.get("/api/studies/{study_id}")
async def get_study(study_id: str) -> dict[str, Any]:
    return svc().get(study_id)


@app.delete("/api/studies/{study_id}")
async def delete_study(study_id: str) -> dict[str, Any]:
    svc().get(study_id)
    svc().store.delete_study(study_id)
    vision_agent.reset_history(study_id)
    return {"ok": True}


@app.get("/api/studies/{study_id}/image.png")
async def study_image(study_id: str) -> FileResponse:
    svc().get(study_id)
    return FileResponse(svc().image_path(study_id), media_type="image/png")


@app.get("/api/studies/{study_id}/thumb.png")
async def study_thumb(study_id: str) -> FileResponse:
    svc().get(study_id)
    return FileResponse(svc().artifact_path(study_id, "thumb"), media_type="image/png")


@app.get("/api/studies/{study_id}/artifacts/{name}.png")
async def study_artifact(study_id: str, name: str) -> FileResponse:
    if not name.replace("_", "").isalnum():
        raise HTTPException(400, "bad artifact name")
    path = svc().artifact_path(study_id, name)
    if not path.exists():
        raise HTTPException(404, "artifact not found")
    return FileResponse(path, media_type="image/png", headers={"Cache-Control": "public, max-age=86400"})


@app.post("/api/studies/{study_id}/analyze")
async def analyze(study_id: str, body: AnalyzeRequest) -> dict[str, Any]:
    svc().get(study_id)
    task = None if body.task == "auto" else body.task
    await anyio.to_thread.run_sync(svc().analyze, study_id, task)
    return svc().get(study_id)


# ---------------------------------------------------------------------- reports
class ReportEdit(BaseModel):
    findings: str | None = None
    impression: str | None = None
    recommendations: list[str] | None = None


class FinalizeRequest(BaseModel):
    signed_by: str = Field(default="李明（主治医师）", max_length=40)


def _report(study_id: str) -> StructuredReport:
    st = svc().get(study_id)
    if not st["report"]:
        raise HTTPException(404, "该检查尚无报告")
    return StructuredReport.model_validate(st["report"])


@app.post("/api/studies/{study_id}/report/template")
async def template_report(study_id: str) -> dict[str, Any]:
    rep = await anyio.to_thread.run_sync(svc().template_report, study_id)
    return svc().save_report(study_id, rep)


@app.put("/api/studies/{study_id}/report")
async def edit_report(study_id: str, body: ReportEdit) -> dict[str, Any]:
    rep = _report(study_id)
    if rep.status == "final":
        raise HTTPException(409, "报告已签发，请先撤回后再修改")
    if body.findings is not None:
        rep.findings = body.findings
    if body.impression is not None:
        rep.impression = body.impression
    if body.recommendations is not None:
        rep.recommendations = [r for r in body.recommendations if r.strip()]
    rep.generated_by = "edited"
    rep.updated_at = now_iso()
    return svc().save_report(study_id, rep)


@app.post("/api/studies/{study_id}/report/finalize")
async def finalize_report(study_id: str, body: FinalizeRequest) -> dict[str, Any]:
    rep = _report(study_id)
    rep.status = "final"
    rep.signed_by = body.signed_by
    rep.signed_at = now_iso()[:16].replace("T", " ")
    rep.updated_at = now_iso()
    return svc().save_report(study_id, rep)


@app.post("/api/studies/{study_id}/report/reopen")
async def reopen_report(study_id: str) -> dict[str, Any]:
    rep = _report(study_id)
    rep.status, rep.signed_by, rep.signed_at = "draft", None, None
    rep.updated_at = now_iso()
    return svc().save_report(study_id, rep)


@app.get("/api/studies/{study_id}/report.md")
async def report_md(study_id: str) -> Response:
    md = to_markdown(_report(study_id))
    return Response(
        md,
        media_type="text/markdown; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="MedVision-{study_id}.md"'},
    )


@app.get("/api/studies/{study_id}/report.pdf")
async def report_pdf(study_id: str) -> Response:
    rep = _report(study_id)
    s = svc()
    pdf = await anyio.to_thread.run_sync(
        lambda: to_pdf(rep, s.image_path(study_id), s.artifact_path(study_id, "cam_overlay"))
    )
    return Response(
        pdf,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="MedVision-{study_id}.pdf"'},
    )


# ---------------------------------------------------------------------- agent
class ChatRequest(BaseModel):
    study_id: str
    message: str = Field(min_length=1, max_length=2000)
    compare_id: str | None = None


@app.post("/api/agent/chat", response_class=EventSourceResponse)
async def agent_chat(body: ChatRequest) -> AsyncIterator[dict[str, Any]]:
    svc().get(body.study_id)
    async for event in vision_agent.chat_stream(svc(), body.study_id, body.message.strip(), body.compare_id):
        yield event


@app.get("/api/agent/history/{study_id}")
async def agent_history(study_id: str) -> list[dict[str, Any]]:
    return svc().store.get_chat(study_id)


@app.delete("/api/agent/history/{study_id}")
async def clear_history(study_id: str) -> dict[str, Any]:
    svc().store.clear_chat(study_id)
    vision_agent.reset_history(study_id)
    return {"ok": True}


# ---------------------------------------------------------------------- batch
class BatchHub:
    """In-memory fan-out of batch progress events (late subscribers get a replay)."""

    def __init__(self, service: Service) -> None:
        self.service = service
        self.logs: dict[str, list[dict[str, Any]]] = {}
        self.subs: dict[str, list[asyncio.Queue[dict[str, Any]]]] = {}

    def publish(self, batch_id: str, event: dict[str, Any]) -> None:
        self.logs.setdefault(batch_id, []).append(event)
        for q in self.subs.get(batch_id, []):
            q.put_nowait(event)

    async def run(self, batch_id: str, study_ids: list[str], task: str | None) -> None:
        store = self.service.store
        store.set_batch_status(batch_id, "running")
        self.publish(batch_id, {"type": "start", "total": len(study_ids)})
        t0 = time.perf_counter()
        for i, sid in enumerate(study_ids):
            self.publish(batch_id, {"type": "item_start", "index": i, "study_id": sid})
            try:
                await anyio.to_thread.run_sync(self.service.analyze, sid, task)
                st = self.service.get(sid)
                self.publish(batch_id, {"type": "item_done", "index": i, "study": _batch_row(st)})
            except Exception as exc:  # keep the queue moving
                self.publish(
                    batch_id, {"type": "item_error", "index": i, "study_id": sid, "message": str(exc)[:200]}
                )
            await asyncio.sleep(0.12)  # let the UI breathe; inference itself is ~10-60 ms/img
        store.set_batch_status(batch_id, "done")
        self.publish(batch_id, {"type": "done", "ms": round((time.perf_counter() - t0) * 1000)})

    async def stream(self, batch_id: str) -> AsyncIterator[dict[str, Any]]:
        q: asyncio.Queue[dict[str, Any]] = asyncio.Queue()
        for ev in self.logs.get(batch_id, []):
            q.put_nowait(ev)
        self.subs.setdefault(batch_id, []).append(q)
        try:
            while True:
                ev = await q.get()
                yield ev
                if ev["type"] == "done":
                    return
        finally:
            self.subs[batch_id].remove(q)


def _batch_row(st: dict[str, Any]) -> dict[str, Any]:
    a = st.get("analysis") or {}
    return {
        "id": st["id"],
        "filename": st["filename"],
        "thumb_url": st["thumb_url"],
        "status": st["status"],
        "ground_truth": st.get("ground_truth"),
        "task": a.get("task"),
        "modality_zh": a.get("modality_zh"),
        "router_conf": a.get("router_conf"),
        "top": a.get("top"),
        "flag": a.get("flag"),
        "confidence_level": a.get("confidence_level"),
        "latency_ms": (a.get("latency") or {}).get("inference_ms"),
        "region": (a.get("region") or {}).get("description"),
    }


class BatchRequest(BaseModel):
    sample_ids: list[str] = Field(min_length=1, max_length=64)
    task: str = "auto"


def _start_batch(study_ids: list[str], task: str) -> dict[str, Any]:
    batch_id = f"B-{uuid.uuid4().hex[:6].upper()}"
    svc().store.create_batch(batch_id, study_ids)
    hub: BatchHub = STATE["batches"]
    hub.publish(batch_id, {"type": "queued", "total": len(study_ids), "study_ids": study_ids})
    asyncio.get_running_loop().create_task(hub.run(batch_id, study_ids, None if task == "auto" else task))
    return {"batch_id": batch_id, "study_ids": study_ids}


@app.post("/api/batch")
async def create_batch(body: BatchRequest) -> dict[str, Any]:
    batch_id_hint = f"B-{uuid.uuid4().hex[:6].upper()}"
    ids = []
    for sid in body.sample_ids:
        st = await anyio.to_thread.run_sync(lambda s=sid: svc().create_from_sample(s, batch_id=batch_id_hint))
        ids.append(st["id"])
    out = _start_batch(ids, body.task)
    for sid in ids:
        svc().store.update_study(sid, batch_id=out["batch_id"])
    return out


@app.post("/api/batch/upload")
async def create_batch_upload(
    files: list[UploadFile] = File(...),
    task: Literal["auto", "pneumonia", "brain", "derma", "blood"] = "auto",
) -> dict[str, Any]:
    if not files or len(files) > 64:
        raise HTTPException(400, "请选择 1-64 张图像")
    ids = []
    for f in files:
        data = await _read_upload(f)
        try:
            st = await anyio.to_thread.run_sync(
                lambda d=data, n=f.filename: svc().create_from_upload(
                    d, n or "upload.png", batch_id="pending"
                )
            )
        except (OSError, ValueError):
            continue
        ids.append(st["id"])
    if not ids:
        raise HTTPException(415, "没有可识别的图像")
    out = _start_batch(ids, task)
    for sid in ids:
        svc().store.update_study(sid, batch_id=out["batch_id"])
    return out


@app.get("/api/batch")
async def list_batches() -> list[dict[str, Any]]:
    return svc().store.list_batches()


@app.get("/api/batch/{batch_id}")
async def get_batch(batch_id: str) -> dict[str, Any]:
    b = svc().store.get_batch(batch_id)
    if not b:
        raise HTTPException(404, "batch not found")
    rows = []
    for sid in b["study_ids"]:
        st = svc().store.get_study(sid)
        if st:
            rows.append(_batch_row(st))
    return {**b, "items": rows}


@app.get("/api/batch/{batch_id}/events", response_class=EventSourceResponse)
async def batch_events(batch_id: str) -> AsyncIterator[dict[str, Any]]:
    if not svc().store.get_batch(batch_id):
        raise HTTPException(404, "batch not found")
    hub: BatchHub = STATE["batches"]
    async for ev in hub.stream(batch_id):
        yield ev
